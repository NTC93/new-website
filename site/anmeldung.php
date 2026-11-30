<?php
declare(strict_types=1);
ini_set('display_errors','0');date_default_timezone_set('Europe/Berlin');
header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex, nofollow, noarchive');header('Cache-Control: no-store, private');header('Referrer-Policy: no-referrer');header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
require_once __DIR__.'/admin/registrations.php';
function e($s):string{return htmlspecialchars((string)$s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function page(string $title,string $body,int $status=200):never{
 http_response_code($status);echo '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'.e($title).' | NTC 93</title><link rel="stylesheet" href="/registration.css"></head><body><main><div class="brand">NEUENHAGENER TC 93 E. V.</div><h1>'.e($title).'</h1>'.$body.'</main></body></html>';exit;
}
function unavailable():never{page('Anmeldung nicht verfügbar','<p>Dieser Einladungslink ist ungültig oder die Anmeldung ist geschlossen.</p>',404);}
function run(string $sql,array $p=[]):PDOStatement{global $db;$q=$db->prepare($sql);$q->execute($p);return $q;}
$token=is_string($_GET['k']??null)?$_GET['k']:'';
if(!preg_match('/^[a-f0-9]{64}$/D',$token))unavailable();
try{
 $cfg=__DIR__.'/admin/private/config.php';if(!is_file($cfg))throw new RuntimeException();
 $c=require $cfg;$db=new PDO($c['dsn'],$c['db_user'],$c['db_password']??'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
 $db->exec("SET time_zone = ".$db->quote(date('P')));reg_schema($db);
 $row=run("SELECT r.*,e.title,e.data,e.state FROM cms_event_registration r JOIN cms_entries e ON e.id=r.event_id AND e.kind='events' WHERE r.token=?",[$token])->fetch();
 if(!$row||!reg_open($row))unavailable();
 ini_set('session.use_only_cookies','1');ini_set('session.use_strict_mode','1');session_name('NTC93REGISTRATION');
 session_set_cookie_params(['lifetime'=>0,'path'=>'/anmeldung.php','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
 if(!session_start())throw new RuntimeException();
 if(!isset($_SESSION['csrf']))$_SESSION['csrf']=bin2hex(random_bytes(32));
 $name=$email=$note=$error='';
 if($_SERVER['REQUEST_METHOD']==='POST'){
  $str=static fn($k)=>is_string($_POST[$k]??null)?trim($_POST[$k]):'';
  $name=$str('name');$email=$str('email');$note=$str('note');
  if(!hash_equals($_SESSION['csrf'],$str('csrf')))$error='Bitte sende das Formular erneut.';
  elseif($str('website')!==''||$name===''||strlen($name)>160||strlen($email)>254||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($note)>1000||$str('privacy')!=='1')$error='Bitte gib deinen Namen und eine gültige E-Mail-Adresse an und bestätige den Datenschutzhinweis.';
  else{
   $db->beginTransaction();
   $current=run("SELECT r.*,e.state FROM cms_event_registration r JOIN cms_entries e ON e.id=r.event_id WHERE r.token=? FOR UPDATE",[$token])->fetch();
   if(!$current||!reg_open($current)){$db->rollBack();unavailable();}
   $fp=hash_hmac('sha256',(string)($_SERVER['REMOTE_ADDR']??''),$token);$now=time();
   run('DELETE FROM cms_registration_attempts WHERE window_start<?',[$now-900]);
   run('INSERT INTO cms_registration_attempts(fingerprint,tries,window_start) VALUES(?,1,?) ON DUPLICATE KEY UPDATE tries=tries+1',[$fp,$now]);
   if((int)run('SELECT tries FROM cms_registration_attempts WHERE fingerprint=?',[$fp])->fetchColumn()>20){$db->commit();page('Bitte versuche es später erneut','<p>Zu viele Anmeldeversuche.</p>',429);}
   run('INSERT INTO cms_event_participants(event_id,name,email,email_key,note) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id',[(int)$row['event_id'],$name,$email,hash('sha256',strtolower($email)),$note]);$db->commit();
   $_SESSION['registered_event']=(int)$row['event_id'];header('Location: /anmeldung.php?k='.$token,true,303);exit;
  }
 }
 if(($_SESSION['registered_event']??null)===(int)$row['event_id']){unset($_SESSION['registered_event']);page('Vielen Dank!','<p class="success">Deine Anmeldung für <strong>'.e($row['title']).'</strong> ist eingegangen. Falls du dich bereits angemeldet hast, bleibt deine ursprüngliche Anmeldung bestehen.</p><p>Bei Rückfragen oder Änderungen wende dich an den Verein.</p>');}
 $d=json_decode($row['data'],true)??[];$meta=[];
 if(!empty($d['date'])&&preg_match('/^\d{4}-\d{2}-\d{2}$/D',$d['date']))$meta[]=date('d.m.Y',strtotime($d['date']));
 if(!empty($d['end_date'])&&$d['end_date']!==($d['date']??'')&&preg_match('/^\d{4}-\d{2}-\d{2}$/D',$d['end_date']))$meta[]='bis '.date('d.m.Y',strtotime($d['end_date']));
 if(!empty($d['time']))$meta[]=$d['time'].' Uhr';if(!empty($d['venue']))$meta[]=$d['venue'];
 $body=($meta?'<p class="meta">'.e(implode(' · ',$meta)).'</p>':'').(!empty($d['body'])?'<p>'.nl2br(e($d['body'])).'</p>':'').(!empty($row['deadline'])?'<p>Anmeldeschluss: '.e(date('d.m.Y, H:i',strtotime($row['deadline']))).' Uhr</p>':'');
 $body.='<h2>Deine Anmeldung</h2>'.($error?'<p class="error" role="alert">'.e($error).'</p>':'').'<form method="post" action="/anmeldung.php?k='.e($token).'"><input type="hidden" name="csrf" value="'.e($_SESSION['csrf']).'"><div class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div><label>Vor- und Nachname *<input name="name" required maxlength="160" autocomplete="name" value="'.e($name).'"></label><label>E-Mail-Adresse *<input type="email" name="email" required maxlength="254" autocomplete="email" value="'.e($email).'"></label><label>Bemerkung (optional)<textarea name="note" maxlength="1000" rows="3">'.e($note).'</textarea></label><p class="privacy">Der NTC 93 verarbeitet die Angaben zur Organisation dieses Termins. Nur berechtigte Vereinsverantwortliche haben Zugriff auf die Anmeldungen. <a href="/datenschutz/" target="_blank" rel="noopener noreferrer">Datenschutzerklärung</a></p><label class="check"><input type="checkbox" name="privacy" value="1" required> Ich habe den Datenschutzhinweis zur Kenntnis genommen. *</label><button>Verbindlich anmelden</button></form>';
 page($row['title'],$body);
}catch(Throwable $ex){if(isset($db)&&$db->inTransaction())$db->rollBack();error_log('NTC registration error');page('Anmeldung vorübergehend nicht verfügbar','<p>Bitte versuche es später erneut oder wende dich an den Verein.</p>',503);}
