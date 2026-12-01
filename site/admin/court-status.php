<?php
declare(strict_types=1);
// Operational status only: never infer weather, bookings or reopening.
function court_catalog():array{
 $r=[];for($i=1;$i<=7;$i++)$r['out-'.$i]=['label'=>'Platz '.$i,'group'=>'outdoor'];
 for($i=1;$i<=2;$i++)$r['hall-'.$i]=['label'=>'Hallenplatz '.$i,'group'=>'indoor'];return $r;
}
function court_labels():array{return ['unknown'=>'Nicht gemeldet','open'=>'Bespielbar','limited'=>'Eingeschränkt','closed'=>'Gesperrt'];}
function court_schema(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS cms_court_status (court_id VARCHAR(24) PRIMARY KEY,status VARCHAR(16) NOT NULL DEFAULT 'unknown',note VARCHAR(500) NOT NULL DEFAULT '',valid_until DATETIME NULL,updated_at DATETIME NOT NULL,updated_by BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_facility_notice (id TINYINT UNSIGNED PRIMARY KEY,note VARCHAR(500) NOT NULL DEFAULT '',valid_until DATETIME NULL,updated_at DATETIME NOT NULL,updated_by BIGINT UNSIGNED NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function court_effective(array $row,int $now):array{
 $expired=!empty($row['valid_until'])&&strtotime($row['valid_until'])<=$now;
 if($expired){$row['status']='unknown';$row['note']='Status abgelaufen – neue Prüfung erforderlich.';$row['valid_until']=null;}
 if(!isset(court_labels()[$row['status']]))$row['status']='unknown';
 $row['expired']=$expired;return $row;
}
function court_iso(?string $date):?string{return $date?date(DATE_ATOM,strtotime($date)):null;}
// Read only the sanitized projection from the existing ClubDisplay adapter.
function court_ebusy_validate(mixed $d,int $now):?array{
 if(!is_array($d)||($d['version']??null)!==1||($d['status']??'')!=='ok'||!is_array($d['courts']??null)||count($d['courts'])!==9)return null;
 $f=is_string($d['fetched_at']??null)?strtotime($d['fetched_at']):false;
 if($f===false||$f<$now-120||$f>$now+10)return null;
 $map=[];$catalog=court_catalog();
 foreach($d['courts'] as $c){
  if(!is_array($c)||!is_string($c['id']??null)||!isset($catalog[$c['id']])||isset($map[$c['id']])||!in_array($c['status']??null,['clear','closed','unknown'],true))return null;
  $reason=in_array($c['reason']??null,['Witterung','Winterbetrieb','Platzpflege / Wartung','Sperrung in eBuSy'],true)?$c['reason']:'Sperrung in eBuSy';
  $until=is_string($c['until']??null)?strtotime($c['until']):false;
  $status=$c['status'];
  if($status==='closed'&&($until===false||$until<=$now))$status='unknown';
  $map[$c['id']]=['status'=>$status,'reason'=>$status==='closed'?$reason:'','until'=>$status==='closed'?date('Y-m-d H:i:s',$until):null];
 }
 return ['courts'=>$map,'fetched_at'=>date(DATE_ATOM,$f)];
}
function court_ebusy():?array{
 $file=__DIR__.'/private/court-ebusy-cache.lock';
 $lock=@fopen($file,'c+');if(!$lock)return null;
 if(!flock($lock,LOCK_EX|LOCK_NB)){fclose($lock);return null;}
 try{
  $now=time();$cache=json_decode((string)stream_get_contents($lock),true);
  if(!is_array($cache)||($cache['retry_at']??0)<=$now){
   $body='';$raw=null;
   if(function_exists('curl_init')){
    $ch=curl_init('https://clubdisplay.ntc93.de/ebusy-court-status.php');
    curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>15,CURLOPT_HTTPHEADER=>['Accept: application/json'],CURLOPT_WRITEFUNCTION=>static function($ch,$chunk)use(&$body){if(strlen($body)+strlen($chunk)>24000)return 0;$body.=$chunk;return strlen($chunk);}]);
    $ok=curl_exec($ch);$code=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
    if($ok&&$code===200)$raw=json_decode($body,true);
   }
   $cache=['retry_at'=>time()+30,'data'=>court_ebusy_validate($raw,time())?$raw:null];
   rewind($lock);ftruncate($lock,0);fwrite($lock,json_encode($cache));fflush($lock);
  }
  return court_ebusy_validate($cache['data']??null,time());
 }finally{flock($lock,LOCK_UN);fclose($lock);}
}
function court_merge(array $manual,?array $auto,int $now):array{
 $m=court_effective($manual,$now);$a=$auto['status']??'unknown';
 $source='manual';$label=court_labels()[$m['status']];
 // A physical restriction always wins over a manual release.
 if($a==='closed'){
  $manualRestriction=in_array($m['status'],['closed','limited'],true);
  $note=$auto['reason'];
  if($manualRestriction&&$m['note']!=='')$note.=' · '.$m['note'];
  $m['status']='closed';$m['note']=$note;$label='Gesperrt';$source=$manualRestriction?'both':'ebusy';
  if(!$manualRestriction)$m['valid_until']=$auto['until'];
  elseif($m['valid_until']!==null&&strtotime($auto['until'])>strtotime($m['valid_until']))$m['valid_until']=$auto['until'];
 }elseif($m['expired']||in_array($m['status'],['closed','limited','open'],true)){
  // An expired manual restriction is never automatically released.
  if($a==='unknown'&&$m['status']==='open')$m['note']=trim($m['note'].' · eBuSy-Status nicht verfügbar',' ·');
 }elseif(($manual['status']??'unknown')==='auto'||($m['status']==='unknown'&&$m['note']==='')){
  $source=$a==='clear'?'ebusy':'unknown';
  $m['status']=$a==='clear'?'open':'unknown';
  $m['note']='';$m['valid_until']=null;
  $label=$a==='clear'?'Keine eBuSy-Sperre':'Nicht gemeldet';
 }
 return $m+['source'=>$source,'label_status'=>$label];
}
function court_data():array{
 $rows=[];foreach(run('SELECT court_id,status,note,valid_until,updated_at FROM cms_court_status') as $r)$rows[$r['court_id']]=$r;
 $sync=court_ebusy();$now=time();$courts=[];$last=null;
 foreach(court_catalog() as $key=>$info){
  $manual=$rows[$key]??['status'=>'auto','note'=>'','valid_until'=>null,'updated_at'=>null];$r=court_merge($manual,$sync['courts'][$key]??null,$now);
  $courts[]=['id'=>$key]+$info+['status'=>$r['status'],'label_status'=>$r['label_status'],'note'=>$r['note'],'valid_until'=>court_iso($r['valid_until']),'updated_at'=>court_iso($r['updated_at']),'expired'=>$r['expired'],'source'=>$r['source'],'ebusy_status'=>$sync['courts'][$key]['status']??'unknown'];
  if($r['updated_at']&&($last===null||$r['updated_at']>$last))$last=$r['updated_at'];
 }
 $n=run('SELECT note,valid_until,updated_at FROM cms_facility_notice WHERE id=1')->fetch();
 $notice=null;
 if($n){if($last===null||$n['updated_at']>$last)$last=$n['updated_at'];if($n['note']!==''&&(!$n['valid_until']||strtotime($n['valid_until'])>$now))$notice=['text'=>$n['note'],'valid_until'=>court_iso($n['valid_until'])];}
 return ['version'=>1,'timezone'=>'Europe/Berlin','courts'=>$courts,'notice'=>$notice,'updated_at'=>court_iso($last),'ebusy'=>['status'=>$sync?'ok':'unavailable','fetched_at'=>$sync['fetched_at']??null]];
}
function court_deadline(string $s,int $now):?string{
 if($s==='')return null;
 $d=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$s);
 if(!$d||$d->format('Y-m-d\TH:i')!==$s||$d->getTimestamp()<=$now)throw new RuntimeException('Bitte einen gültigen zukünftigen Zeitpunkt angeben.');
 return $d->format('Y-m-d H:i:s');
}
function court_input(array $p,int $now):array{
 $str=static fn($k)=>is_string($p[$k]??null)?trim($p[$k]):'';
 $status=$str('status');$note=$str('note');
 if($status==='auto')return ['auto','',null];
 if(!isset(court_labels()[$status]))throw new RuntimeException('Ungültiger Platzstatus.');
 if(strlen($note)>500)throw new RuntimeException('Der Hinweis ist zu lang.');
 if(in_array($status,['closed','limited'],true)&&$note==='')throw new RuntimeException('Bitte einen Sperrgrund bzw. eine Einschränkung angeben.');
 return [$status,$note,$status==='unknown'?null:court_deadline($str('until'),$now)];
}
function court_targets(string $target):array{
 $all=court_catalog();if(isset($all[$target]))return [$target];
 if(!in_array($target,['outdoor','indoor','all'],true))throw new RuntimeException('Ungültige Platzauswahl.');
 return array_keys(array_filter($all,static fn($c)=>$target==='all'||$c['group']===$target));
}
function court_options(string $selected):string{
 $s='';foreach(['auto'=>'Automatisch aus eBuSy']+court_labels() as $key=>$label)$s.='<option value="'.e($key).'"'.($key===$selected?' selected':'').'>'.e($label).'</option>';return $s;
}
function court_editor_fields(string $status,string $note,?string $until):string{
 return '<label>Status<select name="status">'.court_options($status).'</select></label><label>Grund / öffentlicher Hinweis<input name="note" maxlength="500" value="'.e($note).'" placeholder="z. B. Regen, Platzpflege, Frost"></label><label>Gültig bis (optional)<input type="datetime-local" name="until" value="'.e($until?substr($until,0,16):'').'"></label>';
}
function court_admin(int $uid,array $u,string $action):never{
 global $db;
 court_schema($db);$err='';
 if($action==='court_save'||$action==='facility_save'){
  try{
   if($_SERVER['REQUEST_METHOD']!=='POST')throw new RuntimeException('Ungültige Anfrage.');
   if($action==='court_save'){
    $target=is_string($_POST['target']??null)?$_POST['target']:'';
    $ids=court_targets($target);
    if(count($ids)>1&&($_POST['confirm_bulk']??'')!=='1')throw new RuntimeException('Bitte die Sammeländerung ausdrücklich bestätigen.');
    [$status,$note,$until]=court_input($_POST,time());
    $db->beginTransaction();
    foreach($ids as $id)run('INSERT INTO cms_court_status(court_id,status,note,valid_until,updated_at,updated_by) VALUES(?,?,?,?,NOW(),?) ON DUPLICATE KEY UPDATE status=VALUES(status),note=VALUES(note),valid_until=VALUES(valid_until),updated_at=NOW(),updated_by=VALUES(updated_by)',[$id,$status,$note,$until,$uid]);
    audit($uid,'Platzstatus geändert',$target.' · '.($status==='auto'?'Automatisch aus eBuSy':court_labels()[$status]));$db->commit();
   }else{
    $note=is_string($_POST['note']??null)?trim($_POST['note']):'';
    if(strlen($note)>500)throw new RuntimeException('Hinweis zu lang.');
    $until=$note!==''?court_deadline(is_string($_POST['until']??null)?$_POST['until']:'',time()):null;
    run('INSERT INTO cms_facility_notice(id,note,valid_until,updated_at,updated_by) VALUES(1,?,?,NOW(),?) ON DUPLICATE KEY UPDATE note=VALUES(note),valid_until=VALUES(valid_until),updated_at=NOW(),updated_by=VALUES(updated_by)',[$note,$until,$uid]);
    audit($uid,'Anlagenhinweis geändert','Öffentlicher Hinweis');
   }
   redirect('?area=courts&saved=1');
  }catch(Throwable $ex){if($db->inTransaction())$db->rollBack();$err=$ex instanceof RuntimeException&&!($ex instanceof PDOException)?$ex->getMessage():'Speichern fehlgeschlagen.';}
 }
 $data=court_data();$manualRows=[];foreach(run('SELECT court_id,status,note,valid_until,updated_at FROM cms_court_status') as $m)$manualRows[$m['court_id']]=$m;$body=($err?'<p class="error">'.e($err).'</p>':'').(isset($_GET['saved'])?'<p class="panel">Platz- und Anlagenstatus gespeichert.</p>':'');
 $body.='<p>eBuSy-Sperren werden automatisch übernommen. Manuelle Einschränkungen bleiben möglich. Eine manuelle Freigabe kann eine aktive eBuSy-Sperre nicht aufheben. „Keine eBuSy-Sperre“ ist keine geprüfte Platzfreigabe. Abgelaufene manuelle Meldungen müssen erneut geprüft oder bewusst auf Automatik gestellt werden.</p><section class="panel"><h2>Anlagenhinweis</h2><form method="post" action="?area=courts">'.csrf().'<input type="hidden" name="action" value="facility_save"><label>Öffentlicher Hinweis zur gesamten Anlage<textarea name="note" maxlength="500" rows="3">'.e($data['notice']['text']??'').'</textarea></label><label>Gültig bis (optional)<input type="datetime-local" name="until" value="'.e(substr($data['notice']['valid_until']??'',0,16)).'"></label><button>Hinweis speichern (leer = entfernen)</button></form></section>';
 $body.='<p class="panel"><strong>eBuSy:</strong> '.($data['ebusy']['status']==='ok'?'Synchronisiert · '.e(date('d.m.Y H:i',strtotime($data['ebusy']['fetched_at']))):'Derzeit nicht verfügbar – manuelle Meldungen bleiben erhalten').'</p>';
 $body.='<section class="panel"><h2>Sammeländerung</h2><form method="post" action="?area=courts">'.csrf().'<input type="hidden" name="action" value="court_save"><label>Bereich<select name="target"><option value="outdoor">Alle 7 Außenplätze</option><option value="indoor">Beide Hallenplätze</option><option value="all">Gesamte Anlage (9 Plätze)</option></select></label>'.court_editor_fields('auto','',null).'<label class="reg-check"><input type="checkbox" name="confirm_bulk" value="1" required> Status aller ausgewählten Plätze überschreiben</label><button>Ausgewählte Plätze aktualisieren</button></form></section>';
 foreach(['outdoor'=>'Außenplätze','indoor'=>'Tennishalle'] as $group=>$label){
  $body.='<h2>'.e($label).'</h2><div class="court-admin-grid">';
  foreach($data['courts'] as $c){if($c['group']!==$group)continue;$m=$manualRows[$c['id']]??['status'=>'auto','note'=>'','valid_until'=>null];
   $body.='<section class="panel court-admin-card"><h3>'.e($c['label']).'</h3><span class="court-admin-badge court-'.e($c['status']).'">'.e($c['label_status']).'</span><p class="muted">Quelle: '.e(['manual'=>'Manuell','ebusy'=>'eBuSy','both'=>'eBuSy + manuell','unknown'=>'Nicht verfügbar'][$c['source']]??'Unbekannt').($c['note']?' · '.e($c['note']):'').'</p>'.($c['expired']?'<p class="muted">Letzte Meldung abgelaufen.</p>':'').'<form method="post" action="?area=courts">'.csrf().'<input type="hidden" name="action" value="court_save"><input type="hidden" name="target" value="'.e($c['id']).'">'.court_editor_fields($m['status'],$c['expired']?'':$m['note'],$c['expired']?null:($m['valid_until']?str_replace(' ','T',$m['valid_until']):null)).'<button class="secondary">Platz speichern</button></form><small class="muted">'.($c['updated_at']?'Zuletzt geändert: '.e(date('d.m.Y H:i',strtotime($c['updated_at']))):'Noch keine Meldung').'</small></section>';
  }
  $body.='</div>';
 }
 $body.='<p><a href="/#platzstatus" target="_blank" rel="noopener">Öffentliche Anzeige ansehen ↗</a></p>';
 shell('Platz- und Anlagenstatus',$body,$u);
}
