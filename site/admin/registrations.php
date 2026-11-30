<?php
declare(strict_types=1);
function reg_schema(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS cms_event_registration(event_id BIGINT UNSIGNED PRIMARY KEY, token CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE, enabled TINYINT NOT NULL DEFAULT 1, deadline DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_event_participants(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,event_id BIGINT UNSIGNED NOT NULL,name VARCHAR(160) NOT NULL,email VARCHAR(254) NOT NULL,email_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,note VARCHAR(1000) NOT NULL DEFAULT '',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY one_email(event_id,email_key)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_registration_attempts(fingerprint CHAR(64) PRIMARY KEY,tries INT NOT NULL,window_start INT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function reg_get(int $id):?array{return run('SELECT * FROM cms_event_registration WHERE event_id=?',[$id])->fetch()?:null;}
function reg_open(array $r):bool{return !empty($r['enabled'])&&($r['state']??'')!=='archived'&&(empty($r['deadline'])||strtotime($r['deadline'])>=time());}
function reg_deadline(string $v):?string{
 if($v==='')return null;
 $d=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$v);
 if(!$d||$d->format('Y-m-d\TH:i')!==$v)throw new RuntimeException('Anmeldeschluss ungültig.');
 return $d->format('Y-m-d H:i:s');
}
function reg_save(int $id,bool $enabled,string $deadline):void{
 $old=reg_get($id);if(!$old&&!$enabled)return;
 $d=reg_deadline($deadline);
 if($old)run('UPDATE cms_event_registration SET enabled=?,deadline=? WHERE event_id=?',[(int)$enabled,$d,$id]);
 else run('INSERT INTO cms_event_registration(event_id,token,enabled,deadline) VALUES(?,?,1,?)',[$id,bin2hex(random_bytes(32)),$d]);
}
function reg_fields(?array $r):string{
 return '<fieldset class="registration-settings"><legend>Interne Terminanmeldung</legend><p>Der Einladungslink erscheint nicht im öffentlichen Kalender.</p><input type="hidden" name="reg_present" value="1"><label class="reg-check"><input type="checkbox" name="reg_enabled" value="1"'.(!empty($r['enabled'])?' checked':'').'> Anmeldeseite aktivieren</label><label>Anmeldeschluss (optional)<input type="datetime-local" name="reg_deadline" value="'.e(empty($r['deadline'])?'':str_replace(' ','T',substr($r['deadline'],0,16))).'"></label><p class="muted">Der Link wird beim Speichern erzeugt, auch bei einem Entwurf. Name und E-Mail sind Pflichtfelder.</p></fieldset>';
}
function reg_count(int $id):int{return (int)run('SELECT COUNT(*) FROM cms_event_participants WHERE event_id=?',[$id])->fetchColumn();}
function reg_panel(int $id,?array $r,string $state):string{
 if(!$r)return '';
 $host=strtolower((string)($_SERVER['HTTP_HOST']??''));
 $url=($host==='ntc93.de'||$host==='www.ntc93.de'?'https://ntc93.de':'https://neu.ntc93.de').'/anmeldung.php?k='.$r['token'];
 $n=reg_count($id);
 return '<section class="panel"><h2>Interne Anmeldungen · '.$n.'</h2><p>'.(reg_open($r+['state'=>$state])?'Geöffnet':'Geschlossen').'</p><label>Einladungslink<input readonly value="'.e($url).'"></label><div class="actions"><a class="button secondary" href="'.e($url).'" target="_blank" rel="noopener noreferrer">Anmeldeseite öffnen ↗</a><a class="button" href="?area=registrations&amp;id='.$id.'">Anmeldungen ansehen ('.$n.')</a></div><p class="muted">Nur intern weitergeben. Jede Person mit dem Link kann das Formular öffnen.</p></section>';
}
