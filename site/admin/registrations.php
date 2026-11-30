<?php
declare(strict_types=1);
// Add columns without dropping existing registrations. Compatible with MySQL and MariaDB.
function reg_add_column(PDO $db,string $table,string $column,string $definition):void{
 $q=$db->query("SHOW COLUMNS FROM ".$table." LIKE ".$db->quote($column));
 if($q->fetch())return;
 try{$db->exec("ALTER TABLE ".$table." ADD COLUMN ".$column." ".$definition);}
 catch(PDOException $ex){if((int)($ex->errorInfo[1]??0)!==1060)throw $ex;}
}
function reg_schema(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS cms_event_registration(event_id BIGINT UNSIGNED PRIMARY KEY, token CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, enabled TINYINT NOT NULL DEFAULT 1, deadline DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_event_participants(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,event_id BIGINT UNSIGNED NOT NULL,name VARCHAR(160) NOT NULL,email VARCHAR(254) NOT NULL,email_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,note VARCHAR(1000) NOT NULL DEFAULT '',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY one_email(event_id,email_key)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_registration_attempts(fingerprint CHAR(64) PRIMARY KEY,tries INT NOT NULL,window_start INT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 reg_add_column($db,'cms_event_registration','form_mode',"VARCHAR(16) NOT NULL DEFAULT 'event'");
 reg_add_column($db,'cms_event_participants','person_count','SMALLINT UNSIGNED NOT NULL DEFAULT 1');
 reg_add_column($db,'cms_event_participants','partner_status',"VARCHAR(16) NOT NULL DEFAULT ''");
 reg_add_column($db,'cms_event_participants','partner_name',"VARCHAR(160) NOT NULL DEFAULT ''");
}
function reg_get(int $id):?array{return run('SELECT * FROM cms_event_registration WHERE event_id=?',[$id])->fetch()?:null;}
function reg_open(array $r):bool{return !empty($r['enabled'])&&($r['state']??'')!=='archived'&&(empty($r['deadline'])||strtotime($r['deadline'])>=time());}
function reg_deadline(string $v):?string{
 if($v==='')return null;
 $d=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$v);
 if(!$d||$d->format('Y-m-d\TH:i')!==$v)throw new RuntimeException('Anmeldeschluss ungültig.');
 return $d->format('Y-m-d H:i:s');
}
function reg_save(int $id,bool $enabled,string $deadline,string $mode='event'):void{
 $old=reg_get($id);if(!$old&&!$enabled)return;
 if(!in_array($mode,['event','doubles'],true))throw new RuntimeException('Anmeldeart ungültig.');
 if($old&&($old['form_mode']??'event')!==$mode&&reg_count($id)>0)throw new RuntimeException('Die Anmeldeart kann nicht geändert werden, solange Anmeldungen vorhanden sind.');
 $d=reg_deadline($deadline);
 if($old)run('UPDATE cms_event_registration SET enabled=?,deadline=?,form_mode=? WHERE event_id=?',[(int)$enabled,$d,$mode,$id]);
 else run('INSERT INTO cms_event_registration(event_id,token,enabled,deadline,form_mode) VALUES(?,?,1,?,?)',[$id,bin2hex(random_bytes(32)),$d,$mode]);
}
function reg_form_values(string $mode,string $count,string $status,string $partner):array{
 if($mode==='doubles'){
  if(!in_array($status,['paired','solo'],true))throw new RuntimeException('Bitte wähle, ob du mit oder ohne Doppelpartner teilnimmst.');
  $partner=trim($partner);
  if($status==='paired'&&($partner===''||strlen($partner)>160))throw new RuntimeException('Bitte gib den Vor- und Nachnamen deines Doppelpartners an.');
  return [$status==='paired'?2:1,$status,$status==='paired'?$partner:''];
 }
 if(!preg_match('/^(?:[1-9]|[1-9][0-9])$/D',$count))throw new RuntimeException('Bitte gib die Anzahl der Personen an (1–99, dich eingeschlossen).');
 return [(int)$count,'',''];
}
function reg_stats(int $id):array{
 $r=run("SELECT COUNT(*) AS registrations,COALESCE(SUM(person_count),0) AS persons,COALESCE(SUM(CASE WHEN partner_status='paired' THEN 1 ELSE 0 END),0) AS pairs,COALESCE(SUM(CASE WHEN partner_status='solo' THEN 1 ELSE 0 END),0) AS solo FROM cms_event_participants WHERE event_id=?",[$id])->fetch();
 return array_map('intval',$r);
}
function reg_fields(?array $r):string{
 return '<fieldset class="registration-settings"><legend>Interne Terminanmeldung</legend><p>Der Einladungslink erscheint nicht im öffentlichen Kalender.</p><input type="hidden" name="reg_present" value="1"><label class="reg-check"><input type="checkbox" name="reg_enabled" value="1"'.(!empty($r['enabled'])?' checked':'').'> Anmeldeseite aktivieren</label><label>Anmeldeart<select name="reg_mode"><option value="event"'.(($r['form_mode']??'event')==='event'?' selected':'').'>Veranstaltung – Anzahl Personen</option><option value="doubles"'.(($r['form_mode']??'event')==='doubles'?' selected':'').'>Doppelturnier – mit oder ohne Partner</option></select></label><p class="muted">Bei Doppelturnieren zählt ein festes Doppel als zwei Personen. Ohne Partner zählt eine Person.</p><label>Anmeldeschluss (optional)<input type="datetime-local" name="reg_deadline" value="'.e(empty($r['deadline'])?'':str_replace(' ','T',substr($r['deadline'],0,16))).'"></label><p class="muted">Der Link wird beim Speichern erzeugt, auch bei einem Entwurf. Name und E-Mail sind Pflichtfelder.</p></fieldset>';
}
function reg_count(int $id):int{return (int)run('SELECT COUNT(*) FROM cms_event_participants WHERE event_id=?',[$id])->fetchColumn();}
function reg_panel(int $id,?array $r,string $state):string{
 if(!$r)return '';
 $host=strtolower((string)($_SERVER['HTTP_HOST']??''));
 $url=($host==='ntc93.de'||$host==='www.ntc93.de'?'https://ntc93.de':'https://neu.ntc93.de').'/anmeldung.php?k='.$r['token'];
 $stats=reg_stats($id);$n=$stats['registrations'];$summary=$n.' Anmeldungen · '.$stats['persons'].' Personen';if(($r['form_mode']??'event')==='doubles')$summary.=' · '.$stats['pairs'].' Doppel · '.$stats['solo'].' ohne Partner';
 return '<section class="panel"><h2>Interne Anmeldungen</h2><p class="reg-count">'.e($summary).'</p><p>'.(reg_open($r+['state'=>$state])?'Geöffnet':'Geschlossen').'</p><label>Einladungslink<input readonly value="'.e($url).'"></label><div class="actions"><a class="button secondary" href="'.e($url).'" target="_blank" rel="noopener noreferrer">Anmeldeseite öffnen ↗</a><a class="button" href="?area=registrations&amp;id='.$id.'">Anmeldungen ansehen ('.$n.')</a></div><p class="muted">Nur intern weitergeben. Jede Person mit dem Link kann das Formular öffnen.</p></section>';
}
