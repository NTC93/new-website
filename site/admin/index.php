<?php
declare(strict_types=1);
// No configuration or secrets in Git; the local config is provisioned separately.
ini_set('display_errors','0');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; img-src 'self' https:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
date_default_timezone_set('Europe/Berlin');
$configFile=__DIR__.'/private/config.php';
function e($s): string {return htmlspecialchars((string)$s, ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function stop(int $status,string $msg): never {http_response_code($status);echo e($msg);exit;}
if (!is_file($configFile)) {stop(503,'NTC Redaktionssystem – Datenbank noch nicht eingerichtet.');}
$c=require $configFile;
if (!is_array($c)||empty($c['dsn'])||empty($c['db_user']))stop(503,'Konfiguration fehlt.');
try {
 $db=new PDO($c['dsn'],$c['db_user'],$c['db_password']??'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
 $db->exec("SET time_zone = ".$db->quote(date('P')));
 $db->exec("CREATE TABLE IF NOT EXISTS cms_users (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, login VARCHAR(100) NOT NULL UNIQUE, name VARCHAR(150) NOT NULL, password_hash VARCHAR(255) NOT NULL, role ENUM('admin','editor','author') NOT NULL, active TINYINT NOT NULL DEFAULT 1, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_entries (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, kind VARCHAR(32) NOT NULL, slug VARCHAR(180) NOT NULL, title VARCHAR(240) NOT NULL, data LONGTEXT NOT NULL, state ENUM('draft','published','archived') NOT NULL DEFAULT 'draft', published_data LONGTEXT NULL, published_title VARCHAR(240) NULL, publish_at DATETIME NULL, position INT NOT NULL DEFAULT 0, owner_id BIGINT UNSIGNED NOT NULL, updated_by BIGINT UNSIGNED NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE KEY kind_slug(kind,slug), KEY public_entries(kind,state,publish_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_revisions (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, entry_id BIGINT UNSIGNED NOT NULL, actor_id BIGINT UNSIGNED NOT NULL, snapshot LONGTEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY entry_history(entry_id,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_media (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(240) NOT NULL, mime VARCHAR(80) NOT NULL, bytes MEDIUMBLOB NOT NULL, alt VARCHAR(240) NOT NULL, owner_id BIGINT UNSIGNED NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_log (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, actor_id BIGINT UNSIGNED NOT NULL, action VARCHAR(80) NOT NULL, detail VARCHAR(240) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_import_runs (fingerprint CHAR(64) PRIMARY KEY, entry_count INT NOT NULL, media_count INT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_import_media (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, url VARCHAR(700) NOT NULL UNIQUE, name VARCHAR(240) NOT NULL, mime VARCHAR(80) NOT NULL, alt VARCHAR(240) NOT NULL, size BIGINT UNSIGNED NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS cms_attempts (fingerprint CHAR(64) PRIMARY KEY, tries INT NOT NULL, window_start INT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
} catch(Throwable $ex){error_log('NTC CMS database unavailable');stop(503,'Datenbankverbindung nicht verfügbar.');}
function run(string $sql,array $p=[]): PDOStatement {global $db;$q=$db->prepare($sql);$q->execute($p);return $q;}
function jsonout($v): never {header('Content-Type: application/json; charset=utf-8');echo json_encode($v,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
$types=[
 'pages'=>['Unterseiten',['path'=>'URL-Pfad','intro'=>'Einleitung','body'=>'Inhalt (Text, Absätze)','image'=>'Bild-URL','seo'=>'Meta-Beschreibung','gallery'=>'Bilder (eine URL pro Zeile)']],
 'news'=>['Nachrichten',['teaser'=>'Kurztext','body'=>'Artikeltext','image'=>'Bild-URL','category'=>'Kategorie','gallery'=>'Weitere Bilder (eine URL pro Zeile)']],
 'events'=>['Termine',['image'=>'Titelbild','gallery'=>'Bildergalerie','date'=>'Beginn (JJJJ-MM-TT)','end_date'=>'Enddatum inkl. (JJJJ-MM-TT, optional)','time'=>'Beginn (HH:MM)','end_time'=>'Endzeit (HH:MM, optional)','venue'=>'Ort','body'=>'Beschreibung','link'=>'Weiterführender Link','status'=>'Terminstatus (Bestätigt / Voraussichtlich)']],
 'sponsors'=>['Sponsoren',['image'=>'Logo-URL','link'=>'Website','body'=>'Beschreibung','category'=>'Sponsorenkategorie']],
 'slides'=>['Startseiten-Slider',['image'=>'Bild / Videovorschaubild','video'=>'Video-URL (optional)','caption'=>'Bildunterschrift','body'=>'Untertitel','link'=>'Ziel-URL','button'=>'Buttontext']],
 'teams'=>['Mannschaften',['path'=>'Interne Mannschaftsdetailseite','category'=>'Altersklasse','body'=>'Beschreibung','image'=>'Mannschaftsfoto','link'=>'nuLiga-Link','gallery'=>'Bilder (eine URL pro Zeile)']],
 'people'=>['Vorstand & Trainer',['path'=>'Zielseite (z. B. /vorstand/ oder /trainer/)','category'=>'Bereich','role'=>'Funktion','body'=>'Profil','image'=>'Porträt','email'=>'E-Mail']],
 'documents'=>['Dokumente',['path'=>'Zielseite (z. B. /mitglieder/)','category'=>'Bereich','link'=>'Dokument-URL','body'=>'Beschreibung']],
 'notices'=>['Hinweise',['image'=>'Bild','body'=>'Hinweistext','link'=>'Weitere Informationen']],
 'menus'=>['Navigation',['category'=>'Hauptbereich','link'=>'Ziel-URL']],
 'settings'=>['Website-Einstellungen',['body'=>'Wert','link'=>'URL']]
];
$long=['intro','body','teaser','seo','gallery'];

/* One-time seed of the previously published club events. INSERT IGNORE preserves
   subsequent editorial edits, archived entries and existing slugs. */
$eventSeed=json_decode('[{"slug":"ntc-geburtstagsbrunch-2026","title":"NTC-Geburtstagsbrunch","data":{"date":"2026-12-06","time":"11:00–15:00","venue":"Clubhaus NTC 93","body":"Brunchbuffet für 20 € pro Person inklusive Sektempfang. Verbindliche Anmeldung mit Personenzahl an info@ntc93.de erforderlich.","link":"/33-jahre-ntc-und-ein-brunch-zum-anstossen/","status":"Bestätigt"}},{"slug":"arbeitseinsatz-tennishalle-2026-12","title":"Arbeitseinsatz Tennishalle","data":{"date":"2026-12-19","end_date":"","time":"10:00","end_time":"16:00","venue":"Tennishalle NTC 93","body":"Der Arbeitseinsatz in der Tennishalle findet am Samstag, 19. Dezember 2026, von 10 bis 16 Uhr statt. Der Termin ist bestätigt.","link":"/fit-fuer-den-winter-unsere-halle-ist-bereit/","status":"Bestätigt"}},{"slug":"neuenhagener-nk4-cup-2026-12-29","title":"NK4 Tour Special @ Neuenhagener TC 93 e.V.","data":{"date":"2026-12-29","end_date":"","time":"12:00","end_time":"18:00","venue":"Tennishalle NTC 93, Hildesheimer Straße 11/13, 15366 Neuenhagen","body":"Jahresabschluss-Highlight beim Neuenhagener TC am 29.12.! 🎾🔥\n\nZum großen NK4-Turnier am Dienstag, den 29. Dezember, erwartet euch bei uns auf der Anlage ein besonderes Highlight: Nicolas Kiefer wird persönlich zur Begrüßung vor Ort sein! Nutzt die Chance für gemeinsame Fotos, Autogramme, einen lockeren Plausch und den ein oder anderen Profi-Tipp vom Spielfeldrand.\n\nDer Fahrplan für Dienstag, den 29.12.2026:\n\n🧒 Jugend (U12–U16): 12:00–18:00 Uhr\n🧑 Erwachsene (Damen/Herren & 40er): 12:00–18:00 Uhr\n✅ Mindestens 2 Matches garantiert!\n\nSo bist du dabei:\n\n1️⃣ Kostenlos auf nk4tour.com registrieren (du bekommst danach eine Mail mit deinem persönlichen Link für alle Turniere).\n\n2️⃣ Über den Link das Turnier beim Neuenhagener TC auswählen & anmelden.\n\n📩 Schon registriert? Einfach deinen persönlichen Link aus der Bestätigungsmail öffnen, das Turnier auswählen und direkt anmelden!\n\n🚨 Meldeschluss: Montag, den 28.12.2026, um 09:00 Uhr!\n\nStartgebühr: Erwachsene 35 €, Kinder und Jugendliche 25 €. Eine Vereinsmitgliedschaft ist nicht erforderlich.\n\nKonkurrenzen: Mädchen und Jungen U12, U14 und U16, Damen, Damen 40, Herren und Herren 40.\n\nGespielt wird auf zwei Hallenplätzen mit Advantage Red Court (sandplatzähnliche Spieleigenschaften). Bitte normale, saubere Sandplatzschuhe mitbringen. Veranstalter: Tennis-Schiri.de.\n\n📣 Sagt euren Teamkolleginnen, Freundinnen und Bekannten Bescheid!\n🔄 Nachricht gerne in euren Trainingsgruppen weiterleiten!","link":"https://www.nk4tour.com/de/turniere/details/?turnier_id=63","status":"Bestätigt"}},{"slug":"arbeitseinsatz-tennishalle-2027-02-06","title":"Arbeitseinsatz Halle","data":{"date":"2027-02-06","end_date":"","time":"10:00","end_time":"12:00","venue":"Tennishalle NTC 93","body":"Geplanter Arbeitseinsatz in der Tennishalle.","link":"","status":"Voraussichtlich"}},{"slug":"aufschlag-2027","title":"AUFSCHLAG 2027 - Saisonausblick","data":{"date":"2027-02-17","end_date":"","time":"18:00","end_time":"","venue":"Clubhaus NTC","body":"Ausblick auf die Tennissaison 2027.","link":"","status":"Bestätigt"}},{"slug":"regelworkshop-2027","title":"Tennis-Regelworkshop","data":{"date":"2027-03-04","end_date":"","time":"19:00","end_time":"","venue":"Clubhaus NTC 93","body":"Regelwissen und Praxis, Dauer ca. 2–2,5 Stunden. NTC-Mitglieder und berechtigte Angehörige kostenlos; Gäste bis 31.01.2027 15 €, danach 25 €.","link":"https://tennis-schiri.de/turniere/","status":"Bestätigt"}},{"slug":"arbeitseinsatz-tennishalle-2027-03-13","title":"Arbeitseinsatz Halle","data":{"date":"2027-03-13","end_date":"","time":"10:00","end_time":"12:00","venue":"Tennishalle NTC 93","body":"Geplanter Arbeitseinsatz in der Tennishalle.","link":"","status":"Voraussichtlich"}},{"slug":"indoor-mixed-2027","title":"Indoor-Mixed-LK-Turnier","data":{"date":"2027-03-27","end_date":"","time":"","end_time":"","venue":"Tennishalle NTC 93","body":"Mixed 40 Doppel und Mixed Aktive Doppel, LK 1,0–25,0. Meldeschluss 25.03.2027, 18 Uhr; Auslosung 19 Uhr.","link":"https://tennis-schiri.de/turniere/","status":"Bestätigt"}},{"slug":"jahreshauptversammlung-2027","title":"Jahreshauptversammlung 2027","data":{"date":"2027-04-12","end_date":"","time":"18:30","end_time":"","venue":"Bürgerhaus Neuenhagen","body":"Die Jahreshauptversammlung 2027 des NTC 93 findet am Montag, den 12. April 2027, um 18:30 Uhr statt. Die offizielle Einladung mit der Tagesordnung erhalten die Mitglieder rechtzeitig vor der Veranstaltung.","link":"","status":"Bestätigt"}},{"slug":"lk-neuenhagen-2027-04-24","title":"LK-Turnier Neuenhagen","data":{"date":"2027-04-24","end_date":"","time":"","end_time":"","venue":"NTC 93, Hildesheimer Straße 11–13, Neuenhagen","body":"Outdoor, Sand. Ausschreibung und Konkurrenzen folgen.","link":"https://tennis-schiri.de/turniere/","status":"Bestätigt"}},{"slug":"lk-neuenhagen-2027-04-25","title":"LK-Turnier Neuenhagen","data":{"date":"2027-04-25","end_date":"","time":"","end_time":"","venue":"NTC 93, Hildesheimer Straße 11–13, Neuenhagen","body":"Outdoor, Sand. Ausschreibung und Konkurrenzen folgen.","link":"https://tennis-schiri.de/turniere/","status":"Bestätigt"}},{"slug":"neuenhagen-open-2027","title":"22. Neuenhagen Open (A4)","data":{"date":"2027-06-15","end_date":"2027-06-20","time":"","end_time":"","venue":"NTC 93, Hildesheimer Straße 11–13, Neuenhagen","body":"DTB-Ranglistenturnier A4 auf Sand. Ausschreibung und Anmeldung folgen.","link":"https://tennis-schiri.de/turniere/termin.html?id=turnier-neuenhagen-open-2027","status":"Bestätigt"}},{"slug":"neuenhagen-senior-open-2027","title":"10. Neuenhagen Senior Open (S3)","data":{"date":"2027-06-18","end_date":"2027-06-23","time":"","end_time":"","venue":"NTC 93, Hildesheimer Straße 11–13, Neuenhagen","body":"DTB-Ranglistenturnier S3 auf Sand. Ausschreibung und Anmeldung folgen.","link":"https://tennis-schiri.de/turniere/","status":"Bestätigt"}}]',true);
$firstAdmin=(int)run("SELECT COALESCE(MIN(id),0) FROM cms_users WHERE role='admin'")->fetchColumn();
if($firstAdmin){
 foreach($eventSeed as $event){
  $payload=json_encode($event['data'],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
  run("INSERT IGNORE INTO cms_entries(kind,slug,title,data,state,published_data,published_title,publish_at,position,owner_id,updated_by) VALUES('events',?,?,?,'published',?,?,NOW(),0,?,?)",[$event['slug'],$event['title'],$payload,$payload,$event['title'],$firstAdmin,$firstAdmin]);
  // Confirm the previously tentative hall work assignment once; retain other editorial fields.
  if($event['slug']==='arbeitseinsatz-tennishalle-2026-12'){
   $previous='Voraussichtlicher Termin. Die Uhrzeit und endgültige Bestätigung stehen noch aus.';
   $body=$event['data']['body'];
   $set="JSON_SET(%s,'$.time','10:00','$.end_time','16:00','$.status','Bestätigt','$.body',IF(JSON_UNQUOTE(JSON_EXTRACT(%s,'$.body'))=?, ?, COALESCE(JSON_UNQUOTE(JSON_EXTRACT(%s,'$.body')),?)))";
   $draft=sprintf($set,'data','data','data');
   $public=sprintf($set,'published_data','published_data','published_data');
   run("UPDATE cms_entries SET data=$draft,published_data=$public WHERE kind='events' AND slug=? AND state='published' AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.date'))='2026-12-19' AND JSON_UNQUOTE(JSON_EXTRACT(published_data,'$.date'))='2026-12-19' AND (JSON_UNQUOTE(JSON_EXTRACT(published_data,'$.status'))='Voraussichtlich' OR COALESCE(JSON_UNQUOTE(JSON_EXTRACT(published_data,'$.time')),'')='')",[$previous,$body,$body,$previous,$body,$body,$event['slug']]);
  }
  // Update either previously deployed original NK4 version, preserving independent editorial edits and the stable calendar UID.
  if($event['slug']==='neuenhagener-nk4-cup-2026-12-29'){
   foreach(['{"date":"2026-12-29","end_date":"","time":"12:00","end_time":"18:00","venue":"Tennishalle NTC 93, Hildesheimer Straße 11/13, 15366 Neuenhagen","body":"Der Neuenhagener NK4-Cup findet auf zwei Plätzen in unserer Tennishalle statt. Ein besonderes Highlight: Nicolas Kiefer wird vor Ort sein.\n\nKonkurrenzen: Mädchen U12, U14 und U16, Damen, Damen 40 sowie Jungen U12, U14 und U16, Herren und Herren 40.\n\nHallenbelag: Advantage Red Court mit sandplatzähnlichen Spieleigenschaften. Bitte normale, saubere Sandplatzschuhe mitbringen.\n\nVeranstalter: Tennis-Schiri.de. Informationen und Anmeldung über die NK4 Tour.","link":"https://www.nk4tour.com/de/turniere/details/?turnier_id=63","status":"Bestätigt"}','{"date":"2026-12-29","end_date":"","time":"12:00","end_time":"18:00","venue":"Tennishalle NTC 93, Hildesheimer Straße 11/13, 15366 Neuenhagen","body":"Der Neuenhagener NK4-Cup findet auf zwei Plätzen in unserer Tennishalle statt. Ein besonderes Highlight: Nicolas Kiefer wird vor Ort sein.\n\nKonkurrenzen: Mädchen U12, U14 und U16, Damen, Damen 40 sowie Jungen U12, U14 und U16, Herren und Herren 40.\n\nHallenbelag: Advantage Red Court mit sandplatzähnlichen Spieleigenschaften. Bitte normale, saubere Sandplatzschuhe mitbringen.\n\nVeranstalter: Tennis-Schiri.de. Informationen und Anmeldung über die NK4 Tour.\n\nMeldeschluss: Montag, 28.12.2026, 09:00 Uhr (Ortszeit).\nStartgebühr: Erwachsene 35 €, Kinder und Jugendliche 25 €.\n\nDie Registrierung auf der NK4-Tour-Website ist kostenlos. Eine Vereinsmitgliedschaft ist nicht erforderlich. Nach der Registrierung erhältst du per E-Mail einen persönlichen Link für die Turnieranmeldung. Für jede Anmeldung folgt eine E-Mail mit der Zahlungsaufforderung.","link":"https://www.nk4tour.com/de/turniere/details/?turnier_id=63","status":"Bestätigt"}'] as $previous){
    $before=json_encode(json_decode($previous,true,512,JSON_THROW_ON_ERROR),JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    run("UPDATE cms_entries SET title=?,published_title=?,data=?,published_data=? WHERE kind='events' AND slug=? AND state='published' AND title=? AND published_title=? AND BINARY data=BINARY ? AND BINARY published_data=BINARY ?",[$event['title'],$event['title'],$payload,$payload,$event['slug'],'Neuenhagener NK4-Cup','Neuenhagener NK4-Cup',$before,$before]);
   }
   // Also upgrade the immediately preceding published version without touching edited entries.
   $before=json_encode(json_decode('{"date":"2026-12-29","end_date":"","time":"12:00","end_time":"18:00","venue":"Tennishalle NTC 93, Hildesheimer Straße 11/13, 15366 Neuenhagen","body":"Das Jahresabschluss-Turnier der NK4 Tour findet auf zwei Plätzen in unserer Tennishalle statt.\n\nSpecial Guest: Nicolas Kiefer live vor Ort! Kiwi kommt persönlich zur Begrüßung und zum Turnierstart. Freut euch auf gemeinsame Fotos, Autogramme und Profi-Einblicke am Spielfeldrand.\n\nKonkurrenzen: Mädchen U12, U14 und U16, Damen, Damen 40 sowie Jungen U12, U14 und U16, Herren und Herren 40.\n\nHallenbelag: Advantage Red Court mit sandplatzähnlichen Spieleigenschaften. Bitte normale, saubere Sandplatzschuhe mitbringen.\n\nVeranstalter: Tennis-Schiri.de. Informationen und Anmeldung über die NK4 Tour.\n\nMeldeschluss: Montag, 28.12.2026, 09:00 Uhr (Ortszeit).\nStartgebühr: Erwachsene 35 €, Kinder und Jugendliche 25 €.\n\nDie Registrierung auf der NK4-Tour-Website ist kostenlos. Eine Vereinsmitgliedschaft ist nicht erforderlich. Nach der Registrierung erhältst du per E-Mail einen persönlichen Link für die Turnieranmeldung. Für jede Anmeldung folgt eine E-Mail mit der Zahlungsaufforderung.","link":"https://www.nk4tour.com/de/turniere/details/?turnier_id=63","status":"Bestätigt"}',true,512,JSON_THROW_ON_ERROR),JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
   run("UPDATE cms_entries SET data=?,published_data=? WHERE kind='events' AND slug=? AND state='published' AND title=? AND published_title=? AND BINARY data=BINARY ? AND BINARY published_data=BINARY ?",[$payload,$payload,$event['slug'],$event['title'],$event['title'],$before,$before]);
  }
 }
}

$mediaId=(int)($_GET['media']??0);
if ($mediaId>0) {
 // Media is an explicitly public library; no private documents or member records.
 $m=run('SELECT mime,bytes FROM cms_media WHERE id=?',[$mediaId])->fetch();
 if(!$m)stop(404,'Datei nicht gefunden.');
 header('Content-Type: '.$m['mime']);if($m['mime']==='application/pdf')header('Content-Disposition: attachment; filename="NTC-Dokument.pdf"');header('Cache-Control: public, max-age=86400');echo $m['bytes'];exit;
}

/* Subscribable RFC 5545 feed, using only publicly published events.
   Event slugs are immutable after publication and form stable calendar UIDs. */
if(isset($_GET['calendar'])){
 $rows=[];
 if(!$firstAdmin){$rows=$eventSeed;}
 else{
  foreach(run("SELECT slug,published_title AS title,published_data AS data,updated_at FROM cms_entries WHERE kind='events' AND state!='archived' AND published_data IS NOT NULL AND publish_at<=NOW()") as $row){
   $row['data']=json_decode($row['data'],true)??[];$rows[]=$row;
  }
 }
 function ics_escape(string $v):string{return str_replace(["\\","\r\n","\r","\n",",",";"],["\\\\","\\n","\\n","\\n","\\,","\\;"],$v);}
 function ics_line(string $v):string{
  $parts=preg_split('//u',$v,-1,PREG_SPLIT_NO_EMPTY);if($parts===false)return '';
  $out='';$line='';
  foreach($parts as $c){if(strlen($line)+strlen($c)>75){$out.=$line."\r\n";$line=' ';}$line.=$c;}
  return $out.$line."\r\n";
 }
 function ics_date($value):?DateTimeImmutable{
  if(!is_string($value)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$value))return null;
  $date=DateTimeImmutable::createFromFormat('!Y-m-d',$value,new DateTimeZone('Europe/Berlin'));
  return $date&&$date->format('Y-m-d')===$value?$date:null;
 }
 $lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//NTC 93//Vereinstermine//DE','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:NTC 93 - Vereinstermine','X-WR-TIMEZONE:Europe/Berlin','REFRESH-INTERVAL;VALUE=DURATION:PT4H','X-PUBLISHED-TTL:PT4H'];
 foreach($rows as $row){
  $d=$row['data'];$start=ics_date($d['date']??null);if(!$start)continue;
  $end=ics_date($d['end_date']??null)??$start;if($end<$start)$end=$start;
  $uid=hash('sha256','ntc93-event:'.$row['slug']).'@ntc93.de';
  $stamp=isset($row['updated_at'])?(new DateTimeImmutable($row['updated_at'],new DateTimeZone('Europe/Berlin')))->setTimezone(new DateTimeZone('UTC'))->format('Ymd\THis\Z'):'20261127T000000Z';
  $lines[]='BEGIN:VEVENT';$lines[]='UID:'.$uid;$lines[]='DTSTAMP:'.$stamp;
  $startTime='';$endTime='';
  if(preg_match('/^([01]\d|2[0-3]):([0-5]\d)(?:\s*[–-]\s*((?:[01]\d|2[0-3]):[0-5]\d))?/',(string)($d['time']??''),$m)){
   $startTime=$m[1].':'.$m[2];$endTime=$m[3]??'';
  }
  if(preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D',(string)($d['end_time']??'')))$endTime=$d['end_time'];
  if($startTime!==''){
   [$h,$m]=array_map('intval',explode(':',$startTime));
   $st=$start->setTime($h,$m)->setTimezone(new DateTimeZone('UTC'));
   $lines[]='DTSTART:'.$st->format('Ymd\THis\Z');
   if($endTime!==''){
    [$h,$m]=array_map('intval',explode(':',$endTime));$et=$end->setTime($h,$m)->setTimezone(new DateTimeZone('UTC'));
    if($et>$st)$lines[]='DTEND:'.$et->format('Ymd\THis\Z');
   }
  }else{
   $lines[]='DTSTART;VALUE=DATE:'.$start->format('Ymd');
   $lines[]='DTEND;VALUE=DATE:'.$end->modify('+1 day')->format('Ymd');
  }
  $lines[]='SUMMARY:'.ics_escape((string)$row['title']);
  $lines[]='LOCATION:'.ics_escape((string)($d['venue']??''));
  $description=(string)($d['body']??'');
  if(!empty($d['status'])&&$d['status']!=='Bestätigt')$description.="\nStatus: ".$d['status'];
  $lines[]='DESCRIPTION:'.ics_escape($description);
  $lines[]='STATUS:'.(stripos((string)($d['status']??''),'voraussichtlich')!==false?'TENTATIVE':'CONFIRMED');
  // Calendar subscriptions link to our detail page, never directly to an external site.
  $host=strtolower((string)($_SERVER['HTTP_HOST']??''));
  $origin=$host==='neu.ntc93.de'?'https://neu.ntc93.de':'https://ntc93.de';
  $lines[]='URL:'.$origin.'/termine/detail/?slug='.rawurlencode((string)$row['slug']);
  $lines[]='END:VEVENT';
 }
 $lines[]='END:VCALENDAR';
 header('Content-Type: text/calendar; charset=utf-8');
 header('Content-Disposition: inline; filename="ntc93-termine.ics"');
 header('Cache-Control: public, max-age=300');
 foreach($lines as $line)echo ics_line($line);
 exit;
}

require_once __DIR__.'/court-status.php';
if (isset($_GET['public'])) {
 $kind=(string)$_GET['public'];
 if($kind==='clubdisplay'){
  require_once __DIR__.'/clubdisplay-feed.php';
  try{
   $events=$firstAdmin?run("SELECT slug,published_title AS title,published_data AS data,publish_at FROM cms_entries WHERE kind='events' AND state!='archived' AND published_data IS NOT NULL AND publish_at<=NOW()")->fetchAll():$eventSeed;
   // Read only the published snapshot, never draft data or registration records.
   $news=run("SELECT slug,published_title AS title,published_data AS data,publish_at,state FROM cms_entries WHERE kind='news'")->fetchAll();
   $seedFile=__DIR__.'/private/content-seed.json';
   $seed=is_file($seedFile)?json_decode(file_get_contents($seedFile),true,512,JSON_THROW_ON_ERROR):null;
   if(!$news&&!is_array($seed))throw new RuntimeException('News seed unavailable');
   $origin=strtolower((string)($_SERVER['HTTP_HOST']??''))==='neu.ntc93.de'?'https://neu.ntc93.de':'https://ntc93.de';
   jsonout(cd_public_feed($events,$news,$seed['entries']??[],$origin,new DateTimeImmutable('now',new DateTimeZone('Europe/Berlin'))));
  }catch(Throwable $ex){error_log('NTC ClubDisplay public feed unavailable');http_response_code(503);jsonout(['version'=>1,'status'=>'unavailable']);}
 }
 if($kind==='court-status'){try{court_schema($db);jsonout(court_data());}catch(Throwable $ex){http_response_code(503);jsonout(['error'=>'Platzstatus derzeit nicht verfügbar']);}}
 if($kind==='managed'){
  $result=[];
  foreach(run("SELECT kind,slug,published_title AS title,published_data AS data,publish_at,position,state FROM cms_entries WHERE published_data IS NOT NULL AND publish_at<=NOW() ORDER BY position ASC,publish_at DESC,id DESC") as $row){
   if(!in_array($row['kind'],['pages','news','sponsors','slides','teams','people','documents','menus','settings'],true))continue;
   $row['data']=json_decode($row['data'],true)??[];
   // Imported content is preserved in the static layout until it is explicitly edited.
   if($row['state']!=='archived'&&!empty($row['data']['imported_original']))continue;
   $result[]=$row;
  }
  jsonout(['items'=>$result]);
 }
 if(!in_array($kind,['news','events','sponsors','notices'],true))stop(404,'Unbekannter Bereich.');
 if(!isset($types[$kind]))stop(404,'Unbekannter Bereich.');
 $q=run("SELECT slug,published_title AS title,published_data AS data,publish_at,position FROM cms_entries WHERE kind=? AND state!='archived' AND published_data IS NOT NULL AND publish_at<=NOW() ORDER BY position ASC,publish_at DESC,id DESC",[$kind]);
 $out=[];foreach($q as $row){$row['data']=json_decode($row['data'],true)??[];if(in_array($kind,['news','sponsors'],true)&&(!empty($row['data']['imported_original'])||!empty($row['data']['source_path'])))continue;$out[]=$row;}
 if($kind==='events'&&!$firstAdmin)jsonout(['items'=>$eventSeed]);
 jsonout(['items'=>$out]);
}
// A dedicated, alphanumeric cookie name avoids collisions with older sessions.
// Lax permits opening the administration from external links; POST still requires CSRF.
ini_set('session.use_only_cookies','1');
ini_set('session.use_strict_mode','1');
session_name('NTC93ADMIN');
session_set_cookie_params(['lifetime'=>0,'path'=>'/admin/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
if(!session_start()){error_log('NTC CMS: session_start failed');stop(503,'Die Anmeldung ist vorübergehend nicht verfügbar. Bitte versuche es erneut.');}
if(!isset($_SESSION['csrf']))$_SESSION['csrf']=bin2hex(random_bytes(32));
function csrf(): string{return '<input type="hidden" name="csrf" value="'.e($_SESSION['csrf']).'">';}
function redirect(string $to='/admin/'): never {header('Location: '.$to, true,303);exit;}
function audit(int $uid,string $action,string $detail): void {run('INSERT INTO cms_log(actor_id,action,detail) VALUES(?,?,?)',[$uid,$action,substr($detail,0,240)]);}
function strong_password(string $s):bool{return strlen($s)>=14 && strlen($s)<=200;}
function valid_login(string $s):bool{return preg_match('/^[a-zA-Z0-9._@+-]{3,100}$/D',$s)===1;}
function safe_url(string $s):bool{return $s==='' || (str_starts_with($s,'/')&&!str_starts_with($s,'//')&&!str_contains($s,'\\')&&!preg_match('/[\x00-\x20]/',$s)) || (filter_var($s,FILTER_VALIDATE_URL)!==false && in_array(parse_url($s,PHP_URL_SCHEME),['http','https'],true));}
require_once __DIR__.'/editor.php';
require_once __DIR__.'/registrations.php';
function shell(string $title,string $content,?array $u=null): never {global $types;
 header('Content-Type: text/html; charset=utf-8');
 echo '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.e($title).' | NTC Redaktion</title><link rel="stylesheet" href="/admin/admin.css"><script src="/admin/editor.js" defer></script></head><body>';
 if($u){echo '<aside class="side"><a class="brand" href="/admin/"><strong>NTC 93</strong><small>Redaktion & Verwaltung</small></a><nav><a href="/admin/">Übersicht</a>';foreach($types as $key=>$t)echo '<a href="?area='.e($key).'">'.e($t[0]).'</a>';echo '<a href="?area=media">Medienbibliothek</a><a href="?area=matchcenter">Matchcenter</a>';if($u['role']!=='author')echo '<a href="?area=courts">Platz- &amp; Anlagenstatus</a>';if($u['role']==='admin')echo '<a href="?area=sponsoring">Sponsoring &amp; Werbung</a><a href="?area=contact">Kontaktformular</a><a href="?area=users">Benutzer & Rechte</a><a href="?area=log">Änderungsprotokoll</a>';echo '</nav><a class="public" href="/" target="_blank" rel="noopener noreferrer">Website ansehen ↗</a></aside><main><header><div><span class="overline">NTC 93 · REDAKTION</span><h1>'.e($title).'</h1></div><form method="post">'.csrf().'<input type="hidden" name="action" value="logout"><span>'.e($u['name']).' · '.e($u['role']).'</span> <button class="secondary">Abmelden</button></form></header>';}
 else echo '<main class="auth"><p><a href="/">← Zur Website</a></p><h1>'.e($title).'</h1>';
 echo $content.'</main></body></html>';exit;
}
$err=isset($_GET['session_expired'])?'Die Sitzung ist abgelaufen. Bitte melde dich erneut an.':'';$action=is_string($_POST['action']??null)?$_POST['action']:'';
$count=(int)run('SELECT COUNT(*) FROM cms_users')->fetchColumn();
if($_SERVER['REQUEST_METHOD']==='POST' && (!is_string($_POST['csrf']??null)||!hash_equals($_SESSION['csrf'],$_POST['csrf']))){
 if($action==='editor_upload'){http_response_code(403);jsonout(['ok'=>false,'error'=>'Sitzung abgelaufen. Bitte erneut anmelden.']);}
 // Never process an invalid POST, including login. Recover with a fresh GET.
 error_log('NTC CMS: CSRF rejected; action='.($action==='login'?'login':'other').'; cookie='.(isset($_COOKIE[session_name()])?'present':'absent'));
 redirect('/admin/?session_expired=1');
}
if($count===0){
 if(empty($c['setup_token'])||strlen((string)$c['setup_token'])<32)stop(503,'Sicherer Einrichtungsschlüssel fehlt.');
 if($action==='setup'){
  $login=trim((string)($_POST['login']??''));$name=trim((string)($_POST['name']??''));$pw=(string)($_POST['password']??'');
  if(!hash_equals((string)$c['setup_token'],(string)($_POST['token']??''))||!valid_login($login)||!strong_password($pw)||$name==='')$err='Einrichtung fehlgeschlagen. Schlüssel, Name und Passwort prüfen (mind. 14 Zeichen).';
  else{
   // Serialize the one-time setup so a second request cannot create another administrator.
   $lock=(int)run("SELECT GET_LOCK('ntc93_cms_initial_setup',5)")->fetchColumn();
   if($lock!==1)stop(503,'Einrichtung vorübergehend gesperrt.');
   try{if((int)run('SELECT COUNT(*) FROM cms_users')->fetchColumn()!==0)redirect();
    run('INSERT INTO cms_users(login,name,password_hash,role) VALUES(?,?,?,?)',[$login,$name,password_hash($pw,PASSWORD_DEFAULT),'admin']);}
   finally{run("SELECT RELEASE_LOCK('ntc93_cms_initial_setup')");}
   redirect();
  }
 }
 shell('NTC Redaktionssystem einrichten',($err?'<p class="error">'.e($err).'</p>':'').'<p>Erstes Administratorkonto mit dem privaten Einrichtungsschlüssel anlegen.</p><form method="post">'.csrf().'<input type="hidden" name="action" value="setup"><label>Einrichtungsschlüssel<input type="password" name="token" required autocomplete="off"></label><label>Name<input name="name" required></label><label>Benutzername<input name="login" required></label><label>Passwort (mind. 14 Zeichen)<input name="password" type="password" required minlength="14" autocomplete="new-password"></label><button>Konto anlegen</button></form>');
}
if($action==='login'){
 $login=trim((string)($_POST['login']??''));$pw=(string)($_POST['password']??'');
 $fp=hash('sha256',($_SERVER['REMOTE_ADDR']??'').'|'.strtolower($login));$now=time();
 run('INSERT IGNORE INTO cms_attempts(fingerprint,tries,window_start) VALUES(?,0,?)',[$fp,$now]);
 run('UPDATE cms_attempts SET tries=0,window_start=? WHERE fingerprint=? AND window_start<?',[$now,$fp,$now-900]);
 run('UPDATE cms_attempts SET tries=tries+1 WHERE fingerprint=?',[$fp]);
 $tries=(int)run('SELECT tries FROM cms_attempts WHERE fingerprint=?',[$fp])->fetchColumn();
 $u=run('SELECT * FROM cms_users WHERE login=? AND active=1',[$login])->fetch();
 if($tries<=8 && $u && password_verify($pw,$u['password_hash'])){
  run('DELETE FROM cms_attempts WHERE fingerprint=?',[$fp]);session_regenerate_id(true);$_SESSION['uid']=(int)$u['id'];$_SESSION['last']=time();$_SESSION['csrf']=bin2hex(random_bytes(32));redirect();
 }
 $err='Anmeldung fehlgeschlagen oder vorübergehend gesperrt.';
}
if(isset($_SESSION['uid']) && time()-(int)($_SESSION['last']??0)>3600)unset($_SESSION['uid']);
$u=isset($_SESSION['uid'])?run('SELECT * FROM cms_users WHERE id=? AND active=1',[(int)$_SESSION['uid']])->fetch():false;
if(!$u&&(isset($_GET['editor_media'])||$action==='editor_upload')){http_response_code(401);jsonout(['ok'=>false,'error'=>'Bitte erneut anmelden.']);}
if(!$u)shell('Anmeldung',($err?'<p class="error">'.e($err).'</p>':'').'<form method="post" action="/admin/">'.csrf().'<input type="hidden" name="action" value="login"><label>Benutzername<input name="login" required autocomplete="username"></label><label>Passwort<input type="password" name="password" required autocomplete="current-password"></label><button>Anmelden</button></form>');
$_SESSION['last']=time();$uid=(int)$u['id'];$admin=$u['role']==='admin';$publish=$u['role']!=='author';
$importMessage='';
if($admin && $_SERVER['REQUEST_METHOD']==='GET' && is_file(__DIR__.'/import-content.php')){require_once __DIR__.'/import-content.php';$importMessage=import_website_seed($uid);}

if($action==='logout'){$_SESSION=[];session_destroy();redirect();}
$area=(string)($_GET['area']??'');$id=(int)($_GET['id']??0);
if($area==='sponsoring'||str_starts_with($action,'sp_')){require_once __DIR__.'/sponsoring.php';sp_admin($db,$u,$uid,$action);}
if($area==='courts'||in_array($action,['court_save','facility_save'],true)){
 if(!$publish)stop(403,'Keine Berechtigung.');
 court_admin($uid,$u,$action);
}
if($publish&&($area==='events'||$area==='registrations'||$action==='registration_delete'||($action==='save'&&($_POST['kind']??'')==='events'))){try{reg_schema($db);}catch(Throwable $ex){stop(503,'Terminanmeldung vorübergehend nicht verfügbar.');}}
if($area==='registrations'||$action==='registration_delete'){
 if(!$publish)stop(403,'Keine Berechtigung.');
 $event=$action==='registration_delete'?(int)($_POST['event_id']??0):$id;
 $ev=run("SELECT id,title,state FROM cms_entries WHERE id=? AND kind='events'",[$event])->fetch();
 if(!$ev||!($reg=reg_get($event)))stop(404,'Anmeldung nicht gefunden.');
 if($action==='registration_delete'){
  if(($_POST['confirm']??'')!=='1')stop(400,'Löschen bitte bestätigen.');
  run('DELETE FROM cms_event_participants WHERE event_id=? AND id=?',[$event,(int)($_POST['participant']??0)]);
  audit($uid,'Terminanmeldung gelöscht','Termin-ID '.$event);redirect('?area=registrations&id='.$event);
 }
 $body='<a class="back" href="?area=events&amp;id='.$event.'">← Zum Termin</a>'.reg_panel($event,$reg,$ev['state']).'<section class="panel"><h2>Teilnehmerliste</h2><div class="reg-table"><table><thead><tr><th>Name</th><th>E-Mail</th><th>Personen</th><th>Doppelpartner / Status</th><th>Bemerkung</th><th>Anmeldung am</th><th>Verwaltung</th></tr></thead><tbody>';
 foreach(run('SELECT id,name,email,note,created_at,person_count,partner_status,partner_name FROM cms_event_participants WHERE event_id=? ORDER BY created_at,id',[$event]) as $p)$body.='<tr><td>'.e($p['name']).'</td><td>'.e($p['email']).'</td><td>'.(int)$p['person_count'].'</td><td>'.e($p['partner_status']==='paired'?$p['partner_name']:($p['partner_status']==='solo'?'Ohne Partner – Partner gesucht':'–')).'</td><td>'.nl2br(e($p['note'])).'</td><td>'.e($p['created_at']).'</td><td><form method="post">'.csrf().'<input type="hidden" name="action" value="registration_delete"><input type="hidden" name="event_id" value="'.$event.'"><input type="hidden" name="participant" value="'.(int)$p['id'].'"><label class="reg-check"><input type="checkbox" name="confirm" value="1" required> Bestätigen</label><button class="secondary">Löschen</button></form></td></tr>';
 $body.='</tbody></table></div><p class="muted">Personenbezogene Daten nur zur Terminorganisation verwenden und löschen, sobald sie nicht mehr benötigt werden.</p></section>';
 shell('Anmeldungen: '.$ev['title'],$body,$u);
}
if(in_array($area,['users','log','settings','menus','contact'],true)&&!$admin)stop(403,'Keine Berechtigung.');
if($action==='contact_save'&&!$admin)stop(403,'Keine Berechtigung.');
if($area==='contact'||$action==='contact_save'){
 if(!is_file(__DIR__.'/private/contact-routing.php'))stop(503,'Kontaktformular wird eingerichtet.');
 require_once __DIR__.'/private/contact-routing.php';
 try{
  contact_init($db);
  if($action==='contact_save'){
   $values=[];
   foreach(contact_defaults() as $key=>$v){
    if($key==='general')continue;
    $raw=$_POST['recipient'][$key]??null;
    if(!is_string($raw))throw new RuntimeException('Bitte alle Empfängerfelder prüfen.');
    $address=trim($raw);
    if($address!==''&&!contact_address($address))throw new RuntimeException('Ungültige E-Mail-Adresse bei '.$v[0].'.');
    $values[$key]=$address;
   }
   $db->beginTransaction();
   foreach($values as $key=>$address)run('INSERT INTO cms_contact_routes(route_key,recipient) VALUES(?,?) ON DUPLICATE KEY UPDATE recipient=VALUES(recipient)',[$key,$address]);
   audit($uid,'Kontaktformular: Empfänger geändert','Funktionsadressen');
   $db->commit();redirect('?area=contact&saved=1');
  }
 }catch(Throwable $ex){if($db->inTransaction())$db->rollBack();$err=$ex instanceof RuntimeException&&!($ex instanceof PDOException)?$ex->getMessage():'Kontakt-Einstellungen konnten nicht gespeichert werden.';}
 $body=($err?'<p class="error">'.e($err).'</p>':'').(isset($_GET['saved'])?'<p class="panel">Empfänger gespeichert.</p>':'').'<div class="panel"><h2>Weiterleitung der Anfragen</h2><p>Jede Anfrage geht an <strong>info@ntc93.de</strong>. Die hier eingetragene Adresse erhält eine zusätzliche Kopie. Ein leeres Feld bedeutet: nur Info.</p><form method="post" action="?area=contact">'.csrf().'<input type="hidden" name="action" value="contact_save">';
 foreach(contact_routes($db) as $key=>$v){if($key==='general')continue;$body.='<label>'.e($v[0]).'<input type="email" name="recipient['.e($key).']" value="'.e($v[1]).'" maxlength="254"></label>';}
 $body.='<button>Empfänger speichern</button></form></div><div class="panel"><h2>Versand</h2><p>Absender: info@ntc93.de. Antworten gehen direkt an die angegebene E-Mail-Adresse des Besuchers. Anfragen werden nicht zusätzlich im CMS gespeichert.</p><a href="/anfahrt/#kontaktformular" target="_blank" rel="noopener">Kontaktformular öffnen ↗</a></div>';
 shell('Kontaktformular',$body,$u);
}
if(isset($_GET['editor_media'])){
 $page=max(1,(int)($_GET['p']??1));$search=substr(trim((string)($_GET['q']??'')),0,150);$image=($_GET['type']??'')==='image';
 $filter=$image?" AND mime LIKE 'image/%'":"";
 $params=['%'.$search.'%','%'.$search.'%','%'.$search.'%','%'.$search.'%'];
 $sql="SELECT CONCAT('/admin/?media=',id) AS url,name,mime,alt,0 AS origin,id FROM cms_media WHERE (name LIKE ? OR alt LIKE ?)".$filter." UNION ALL SELECT url,name,mime,alt,1 AS origin,id FROM cms_import_media WHERE (name LIKE ? OR alt LIKE ?)".$filter;
 $total=(int)run('SELECT COUNT(*) FROM ('.$sql.') AS allmedia',$params)->fetchColumn();
 $pages=max(1,(int)ceil($total/36));$page=min($page,$pages);
 $items=run('SELECT url,name,mime,alt FROM ('.$sql.') AS allmedia ORDER BY origin ASC,id DESC LIMIT 36 OFFSET '.(($page-1)*36),$params)->fetchAll();
 jsonout(['ok'=>true,'items'=>$items,'total'=>$total,'pages'=>$pages]);
}
if($action==='editor_upload'){
 $f=$_FILES['file']??null;$allowed=['image/jpeg','image/png','image/webp','image/gif','application/pdf'];
 $error='';
 if(!$f||!is_int($f['error'])||$f['error']!==UPLOAD_ERR_OK||$f['size']>5*1024*1024||!is_uploaded_file($f['tmp_name']))$error='Datei fehlt oder größer als 5 MB.';
 else{
  $mime=(new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
  $size=$mime!=='application/pdf'?@getimagesize($f['tmp_name']):false;
  if(!in_array($mime,$allowed,true)||($mime!=='application/pdf'&&(!$size||$size[0]*$size[1]>40000000))||($mime==='application/pdf'&&file_get_contents($f['tmp_name'],false,null,0,5)!=='%PDF-'))$error='Dateityp oder Bildgröße nicht zulässig.';
  else try{
   $name=substr(basename($f['name']),0,240);$alt=substr(trim((string)($_POST['alt']??'')),0,240);
   run('INSERT INTO cms_media(name,mime,bytes,alt,owner_id) VALUES(?,?,?,?,?)',[$name,$mime,file_get_contents($f['tmp_name']),$alt,$uid]);$mid=(int)$db->lastInsertId();
   audit($uid,'Medium hochgeladen',$name);jsonout(['ok'=>true,'item'=>['url'=>'/admin/?media='.$mid,'name'=>$name,'mime'=>$mime,'alt'=>$alt]]);
  }catch(Throwable $ex){error_log('NTC editor upload failed');$error='Upload konnte nicht gespeichert werden.';}
 }
 http_response_code(400);jsonout(['ok'=>false,'error'=>$error]);
}
if($action==='restore_revision'){
 $eid=(int)($_POST['id']??0);$rid=(int)($_POST['revision']??0);$kind=(string)($_POST['kind']??'');
 if(!isset($types[$kind])||(!$admin&&in_array($kind,['settings','menus'],true)))stop(403,'Keine Berechtigung.');
 $db->beginTransaction();
 try{
  $old=run('SELECT * FROM cms_entries WHERE id=? AND kind=? FOR UPDATE',[$eid,$kind])->fetch();
  if(!$old||(!$publish&&(int)$old['owner_id']!==$uid))throw new RuntimeException('Keine Berechtigung.');
  $rev=run('SELECT snapshot FROM cms_revisions WHERE id=? AND entry_id=?',[$rid,$eid])->fetch();
  if(!$rev)throw new RuntimeException('Version fehlt.');
  $snap=json_decode($rev['snapshot'],true,512,JSON_THROW_ON_ERROR);
  run('INSERT INTO cms_revisions(entry_id,actor_id,snapshot) VALUES(?,?,?)',[$eid,$uid,json_encode($old,JSON_UNESCAPED_UNICODE)]);
  run("UPDATE cms_entries SET title=?,data=?,state=IF(state='archived','archived','draft'),updated_by=? WHERE id=?",[$snap['title'],$snap['data'],$uid,$eid]);
  audit($uid,'Version als Entwurf wiederhergestellt',$snap['title']);$db->commit();redirect('?area='.rawurlencode($kind).'&id='.$eid);
 }catch(Throwable $ex){$db->rollBack();stop(400,'Version konnte nicht wiederhergestellt werden.');}
}
if($action==='save' || $action==='archive'){
 $kind=(string)($_POST['kind']??'');$eid=(int)($_POST['id']??0);
 if(!isset($types[$kind])||(!$admin&&in_array($kind,['settings','menus'],true)))stop(403,'Keine Berechtigung.');
 $db->beginTransaction();
 try {
  $old=$eid?run('SELECT * FROM cms_entries WHERE id=? AND kind=? FOR UPDATE',[$eid,$kind])->fetch():null;
  if($eid&&!$old)throw new RuntimeException('Eintrag fehlt.');
  if($old&&!$publish&&(int)$old['owner_id']!==$uid)throw new RuntimeException('Keine Berechtigung.');
  if($old)run('INSERT INTO cms_revisions(entry_id,actor_id,snapshot) VALUES(?,?,?)',[$eid,$uid,json_encode($old,JSON_UNESCAPED_UNICODE)]);
  if($action==='archive'){
   if(!$publish||!$old)throw new RuntimeException('Keine Berechtigung.');
   run("UPDATE cms_entries SET state='archived',updated_by=? WHERE id=?",[$uid,$eid]);audit($uid,'archiviert',$old['title']);
  }else{
   $title=trim((string)($_POST['title']??''));$slug=trim((string)($_POST['slug']??''));$position=(int)($_POST['position']??0);
   if($title===''||strlen($title)>240||!preg_match('/^[a-z0-9][a-z0-9-]{0,179}$/D',$slug))throw new RuntimeException('Titel oder URL-Kürzel ungültig.');
   $data=$old?(json_decode($old['data'],true)??[]):[];
   if($old&&!isset($data['original_title'])&&!empty($data['imported_original'])){
    $data['original_title']=$old['title'];
    $data['original_image']=$data['image']??'';
    $data['original_link']=$data['link']??'';
    $data['original_category']=$data['category']??'';
   }
   foreach($types[$kind][1] as $k=>$label){$v=trim((string)($_POST['field'][$k]??''));if(strlen($v)>2000000)throw new RuntimeException('Inhalt zu lang.');if(in_array($k,['image','link','path','video'],true)&&!safe_url($v))throw new RuntimeException('Ungültige URL.');$data[$k]=$v;}
   if(isset($types[$kind][1]['body'])&&$kind!=='settings'&&($_POST['rich_editor']??'')==='1'){
    $data['body_html']=editorial_html((string)($_POST['body_html']??''));
   }
   unset($data['imported_original']);
   $payload=json_encode($data,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
   $doPublish=$publish&&($_POST['intent']??'')==='publish';
   if($old&&$old['published_data']!==null&&$slug!==$old['slug'])throw new RuntimeException('URL-Kürzel bereits veröffentlichter Inhalte nicht ändern.');
   $when=null;if($doPublish){$when=trim((string)($_POST['publish_at']??''));if($when==='')$when=date('Y-m-d H:i:s');else{$dt=DateTimeImmutable::createFromFormat('Y-m-d\TH:i',$when);if(!$dt)throw new RuntimeException('Ungültiges Veröffentlichungsdatum.');$when=$dt->format('Y-m-d H:i:s');}}
   if(!$old){run("INSERT INTO cms_entries(kind,slug,title,data,state,published_data,published_title,publish_at,position,owner_id,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)",[$kind,$slug,$title,$payload,$doPublish?'published':'draft',$doPublish?$payload:null,$doPublish?$title:null,$when,$position,$uid,$uid]);$eid=(int)$db->lastInsertId();}
   elseif($doPublish){run("UPDATE cms_entries SET slug=?,title=?,data=?,state='published',published_data=?,published_title=?,publish_at=?,position=?,updated_by=? WHERE id=?",[$slug,$title,$payload,$payload,$title,$when,$position,$uid,$eid]);}
   else{run("UPDATE cms_entries SET slug=?,title=?,data=?,state=IF(state='archived','archived','draft'),position=?,updated_by=? WHERE id=?",[$slug,$title,$payload,$position,$uid,$eid]);}
   if($kind==='events'&&$publish&&($_POST['reg_present']??'')==='1')reg_save($eid,($_POST['reg_enabled']??'')==='1',is_string($_POST['reg_deadline']??null)?$_POST['reg_deadline']:'',is_string($_POST['reg_mode']??null)?$_POST['reg_mode']:'event');
    audit($uid,$doPublish?'veröffentlicht':'gespeichert',$title);
  }
  $db->commit();redirect('?area='.rawurlencode($kind).($kind==='events'&&$action==='save'?'&id='.$eid:''));
 }catch(Throwable $ex){$db->rollBack();$err=$ex instanceof RuntimeException&&!($ex instanceof PDOException)?$ex->getMessage():'Speichern fehlgeschlagen (z. B. doppeltes URL-Kürzel).';$area=$kind;$id=$eid;}
}
if($action==='media_edit'&&$publish){
 $mid=(int)($_POST['id']??0);$name=trim((string)($_POST['name']??''));$alt=trim((string)($_POST['alt']??''));
 if($mid<1||$name===''||strlen($name)>240||strlen($alt)>240)stop(400,'Dateiname oder Alternativtext ungültig.');
 run('UPDATE cms_media SET name=?,alt=? WHERE id=?',[$name,$alt,$mid]);audit($uid,'Medium bearbeitet',$name);redirect('?area=media');
}
if($action==='media_delete'&&$admin){
 $mid=(int)($_POST['id']??0);
 if($mid<1)stop(400,'Medium ungültig.');
 // Retain images referenced by existing drafts, published content or revision history.
 $pattern='%media='.$mid.'%';
 $uses=(int)run('SELECT COUNT(*) FROM cms_entries WHERE data LIKE ? OR published_data LIKE ?',[$pattern,$pattern])->fetchColumn()
      +(int)run('SELECT COUNT(*) FROM cms_revisions WHERE snapshot LIKE ?',[$pattern])->fetchColumn();
 if($uses)stop(409,'Dieses Medium wird noch in Inhalten oder früheren Versionen verwendet.');
 run('DELETE FROM cms_media WHERE id=?',[$mid]);audit($uid,'Medium gelöscht',(string)$mid);redirect('?area=media');
}
if($action==='user_edit'&&$admin){
 $target=(int)($_POST['id']??0);$name=trim((string)($_POST['name']??''));$role=(string)($_POST['role']??'');$pw=(string)($_POST['password']??'');
 if($target<1||$name===''||strlen($name)>150||!in_array($role,['author','editor','admin'],true)||($pw!==''&&!strong_password($pw)))stop(400,'Benutzerdaten ungültig.');
 if($target===$uid&&$role!=='admin')stop(403,'Eigene Administratorrechte können nicht entfernt werden.');
 if($pw!=='')run('UPDATE cms_users SET name=?,role=?,password_hash=? WHERE id=?',[$name,$role,password_hash($pw,PASSWORD_DEFAULT),$target]);
 else run('UPDATE cms_users SET name=?,role=? WHERE id=?',[$name,$role,$target]);
 audit($uid,'Benutzer bearbeitet',(string)$target);redirect('?area=users');
}
if($action==='user_create'&&$admin){
 $login=trim((string)($_POST['login']??''));$name=trim((string)($_POST['name']??''));$pw=(string)($_POST['password']??'');$role=(string)($_POST['role']??'');
 if(!valid_login($login)||!strong_password($pw)||$name===''||!in_array($role,['admin','editor','author'],true))$err='Benutzerdaten ungültig.';
 else try{run('INSERT INTO cms_users(login,name,password_hash,role) VALUES(?,?,?,?)',[$login,$name,password_hash($pw,PASSWORD_DEFAULT),$role]);audit($uid,'Benutzer angelegt',$login);redirect('?area=users');}catch(Throwable){$err='Benutzer konnte nicht angelegt werden.';}
}
if($action==='user_toggle'&&$admin){$target=(int)($_POST['id']??0);if($target!==$uid){run('UPDATE cms_users SET active=1-active WHERE id=?',[$target]);audit($uid,'Benutzerstatus geändert',(string)$target);}redirect('?area=users');}
if($action==='password'){
 $pw=(string)($_POST['password']??'');
 if(!password_verify((string)($_POST['current']??''),$u['password_hash'])||!strong_password($pw))$err='Passwort nicht geändert.';
 else{run('UPDATE cms_users SET password_hash=? WHERE id=?',[password_hash($pw,PASSWORD_DEFAULT),$uid]);audit($uid,'Passwort geändert','');redirect();}
}
if($action==='upload'){
 $f=$_FILES['file']??null;$allowed=['image/jpeg','image/png','image/webp','image/gif','application/pdf'];
 if(!$f||$f['error']!==UPLOAD_ERR_OK||$f['size']>5*1024*1024||!is_uploaded_file($f['tmp_name']))$err='Datei fehlt oder größer als 5 MB.';
 else{
  $mime=(new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
  if(!in_array($mime,$allowed,true)||($mime!=='application/pdf'&&!@getimagesize($f['tmp_name'])))$err='Dateiformat nicht zulässig.';
  else{run('INSERT INTO cms_media(name,mime,bytes,alt,owner_id) VALUES(?,?,?,?,?)',[substr(basename($f['name']),0,240),$mime,file_get_contents($f['tmp_name']),substr((string)($_POST['alt']??''),0,240),$uid]);audit($uid,'Medium hochgeladen',basename($f['name']));redirect('?area=media');}
 }
 $area='media';
}
$msg=($err?'<p class="error">'.e($err).'</p>':'').($importMessage?'<div class="panel">'.e($importMessage).'</div>':'');
if(isset($types[$area])){
 [$label,$fields]=$types[$area];$record=$id?run('SELECT * FROM cms_entries WHERE id=? AND kind=?',[$id,$area])->fetch():null;
 if($id&&!$record)stop(404,'Eintrag fehlt.');
 if($record&&!$publish&&(int)$record['owner_id']!==$uid)stop(403,'Keine Berechtigung.');
 if($record&&isset($_GET['preview'])){
  $d=json_decode($record['data'],true)??[];
  $preview='<article class="panel rich-editor"><h1>'.e($record['title']).'</h1>';
  if(!empty($d['teaser']))$preview.='<p>'.e($d['teaser']).'</p>';
  if(!empty($d['image'])&&editorial_url($d['image'],true))$preview.='<img src="'.e($d['image']).'" alt="'.e($record['title']).'">';
  $preview.=isset($d['body_html'])?editorial_html((string)$d['body_html']):nl2br(e($d['body']??''));
  foreach(preg_split('/\R/',(string)($d['gallery']??'')) as $image)if(editorial_url(trim($image),true))$preview.='<img src="'.e(trim($image)).'" alt="">';
  $preview.='</article><p class="muted">Vorschau des gespeicherten Entwurfs – nicht öffentlich.</p>';
  shell('Vorschau',$preview,$u);
 }
 if(isset($_GET['edit'])||$record||$err){
  $data=json_decode($record['data']??'{}',true)??[];
  if($err&&$action==='save'){
   foreach($fields as $k=>$label)if(isset($_POST['field'][$k])&&is_string($_POST['field'][$k]))$data[$k]=$_POST['field'][$k];
   if(isset($_POST['body_html'])&&is_string($_POST['body_html']))$data['body_html']=$_POST['body_html'];
   $record=$record?:[];$record['title']=(string)($_POST['title']??'');$record['slug']=(string)($_POST['slug']??'');$record['position']=(int)($_POST['position']??0);
  }
  $form='<a class="back" href="?area='.e($area).'">← Zur Übersicht</a><form method="post" class="panel">'.csrf().'<input type="hidden" name="action" value="save"><input type="hidden" name="kind" value="'.e($area).'"><input type="hidden" name="id" value="'.(int)($record['id']??0).'"><label>Titel<input name="title" value="'.e($record['title']??'').'" required maxlength="240"></label><label>URL-Kürzel (klein, Bindestriche)<input name="slug" value="'.e($record['slug']??'').'" required pattern="[a-z0-9][a-z0-9-]*" maxlength="180"></label>';
  foreach($fields as $k=>$l)$form.=editorial_field($k,$l,(string)($data[$k]??''),$area,$data);
   if($area==='events'&&$publish){$reg=!empty($record['id'])?reg_get((int)$record['id']):null;$form.=reg_fields($reg);}
  if(!empty($data['source_path'])&&safe_url($data['source_path']))$form.='<p class="muted">Importierte Website: <a href="'.e($data['source_path']).'" target="_blank" rel="noopener">Bestehenden Inhalt ansehen ↗</a></p>';
  $form.='<label>Reihenfolge<input type="number" name="position" value="'.(int)($record['position']??0).'"></label>';
  if($publish)$form.='<label>Veröffentlichen ab (leer = sofort)<input type="datetime-local" name="publish_at" value="'.e(isset($record['publish_at'])?str_replace(' ','T',substr($record['publish_at'],0,16)):'').'"></label>';
  $form.='<div class="actions"><button name="intent" value="draft" class="secondary">Entwurf speichern</button>'.($publish?'<button name="intent" value="publish">Veröffentlichen</button>':'').'</div></form>';
  if(!empty($record['id'])&&$area==='events'&&$publish)$form.=reg_panel((int)$record['id'],$reg,$record['state']??'draft');
   if(!empty($record['id'])&&$area==='pages'&&empty($data['source_path']))$form.='<p class="muted">Öffentliche Seitenadresse nach Veröffentlichung: <input readonly value="'.e('/redaktion/?kind=pages&slug='.$record['slug']).'"></p>';
  if(!empty($record['id'])){$preview='?area='.rawurlencode($area).'&id='.$id.'&preview=1';$form.='<p><a class="button secondary" href="'.e($preview).'" target="_blank" rel="noopener">Vorschau des gespeicherten Entwurfs ↗</a></p>';}
  if(!empty($record['id'])&&$publish){$form.='<form method="post" class="panel">'.csrf().'<input type="hidden" name="kind" value="'.e($area).'"><input type="hidden" name="id" value="'.$id.'"><button class="secondary" name="action" value="archive">Archivieren / Veröffentlichung zurückziehen</button></form>';}
  if(!empty($record['id'])){$hist=run('SELECT r.id,r.created_at,u.name FROM cms_revisions r JOIN cms_users u ON u.id=r.actor_id WHERE entry_id=? ORDER BY r.id DESC LIMIT 15',[$id]);$form.='<div class="panel"><h2>Versionsverlauf</h2>';foreach($hist as $h)$form.='<form class="revision-row" method="post">'.csrf().'<input type="hidden" name="action" value="restore_revision"><input type="hidden" name="kind" value="'.e($area).'"><input type="hidden" name="id" value="'.$id.'"><input type="hidden" name="revision" value="'.(int)$h['id'].'"><span>'.e($h['created_at']).' · '.e($h['name']).'</span><button class="secondary">Als Entwurf wiederherstellen</button></form>';$form.='</div>';}
  shell($label.' bearbeiten',$msg.$form,$u);
 }

 $search=trim((string)($_GET['q']??''));
 $page=max(1,(int)($_GET['p']??1));
 $where='kind=?'.($publish?'':' AND owner_id=?');$params=$publish?[$area]:[$area,$uid];
 $status=(string)($_GET['status']??'');if(in_array($status,['draft','published','archived'],true)){$where.=' AND state=?';$params[]=$status;}
 if($search!==''){$where.=' AND title LIKE ?';$params[]='%'.$search.'%';}
 $total=(int)run('SELECT COUNT(*) FROM cms_entries WHERE '.$where,$params)->fetchColumn();
 $pages=max(1,(int)ceil($total/50));$page=min($page,$pages);$offset=($page-1)*50;
 $list=run('SELECT id,title,state,published_data IS NOT NULL AS live,publish_at,updated_at FROM cms_entries WHERE '.$where.' ORDER BY '.($area==='news'?'publish_at DESC,':'').'updated_at DESC,id DESC LIMIT 50 OFFSET '.$offset,$params);
 $body=$msg.'<a class="button" href="?area='.e($area).'&edit=1">+ Neu anlegen</a><div class="panel"><form method="get"><input type="hidden" name="area" value="'.e($area).'"><label>Einträge durchsuchen<input name="q" value="'.e($search).'" placeholder="Titel"></label><label>Status<select name="status"><option value="">Alle</option>'.($status==='draft'?'<option value="draft" selected>Entwürfe</option>':'<option value="draft">Entwürfe</option>').($status==='published'?'<option value="published" selected>Veröffentlicht / geplant</option>':'<option value="published">Veröffentlicht / geplant</option>').($status==='archived'?'<option value="archived" selected>Archiviert</option>':'<option value="archived">Archiviert</option>').'</select></label><button class="secondary">Suchen</button></form><p>'.$total.' Einträge · Seite '.$page.' von '.$pages.'</p><table><thead><tr><th>Titel</th><th>Status</th><th>Veröffentlicht</th></tr></thead><tbody>';
 foreach($list as $row){$badge='';if($area==='events'&&$publish&&reg_get((int)$row['id'])){$stats=reg_stats((int)$row['id']);$badge=' <a class="reg-count" href="?area=registrations&amp;id='.(int)$row['id'].'">'.$stats['registrations'].' Anmeldungen · '.$stats['persons'].' Personen</a>';}$body.='<tr><td><a href="?area='.e($area).'&id='.$row['id'].'">'.e($row['title']).'</a>'.$badge.'</td><td>'.e($row['state']==='archived'?'Archiviert':($row['state']==='draft'?($row['live']?'Entwurf · frühere Version online':'Entwurf'):'Veröffentlicht / geplant')).'</td><td>'.e($row['publish_at']&&$row['publish_at']!=='2000-01-01 00:00:00'?substr($row['publish_at'],0,10):'–').'</td></tr>';}
 $body.='</tbody></table><div class="actions">';
 foreach([['← Zurück',$page-1],['Weiter →',$page+1]] as [$navLabel,$n])if($n>=1&&$n<=$pages)$body.='<a class="button secondary" href="?area='.e($area).'&q='.rawurlencode($search).'&status='.rawurlencode($status).'&p='.$n.'">'.e($navLabel).'</a>';
 $body.='</div><p class="muted">Importierte Inhalte und eigene redaktionelle Einträge. Keine vertraulichen Mitgliederdaten oder Zugangsdaten eintragen.</p></div>';
 shell($label,$body,$u);

}
if($area==='media'){
 $body=$msg.'<form class="panel" method="post" enctype="multipart/form-data">'.csrf().'<input type="hidden" name="action" value="upload"><p>Öffentliche Website-Medien, max. 5 MB. Keine vertraulichen Dokumente hochladen.</p><label>Datei (JPG, PNG, WebP, GIF, PDF)<input type="file" name="file" required></label><label>Alternativtext<input name="alt"></label><button>Hochladen</button></form><div class="media-grid">';
 foreach(run('SELECT id,name,mime,alt FROM cms_media ORDER BY id DESC LIMIT 200') as $m){
  $url='/admin/?media='.$m['id'];$body.='<div class="panel">'.(str_starts_with($m['mime'],'image/')?'<img src="'.e($url).'" alt="'.e($m['alt']).'">':'<a href="'.e($url).'">PDF öffnen</a>').'<strong>'.e($m['name']).'</strong><label>Medien-URL<input readonly value="'.e($url).'"></label>';
  if($publish)$body.='<form method="post">'.csrf().'<input type="hidden" name="id" value="'.(int)$m['id'].'"><label>Dateiname<input name="name" required value="'.e($m['name']).'"></label><label>Alternativtext<input name="alt" value="'.e($m['alt']).'"></label><button name="action" value="media_edit" class="secondary">Speichern</button>'.($admin?'<button name="action" value="media_delete" class="secondary">Löschen (wenn unbenutzt)</button>':'').'</form>';
  $body.='</div>';
 }
 $body.='</div><div class="panel"><h2>Importierte Website-Medien</h2>';
 $q=trim((string)($_GET['q']??''));$page=max(1,(int)($_GET['p']??1));
 $where=$q!==''?' WHERE name LIKE ? OR alt LIKE ?':'';$params=$q!==''?['%'.$q.'%','%'.$q.'%']:[];
 $total=(int)run('SELECT COUNT(*) FROM cms_import_media'.$where,$params)->fetchColumn();$pages=max(1,(int)ceil($total/60));$page=min($page,$pages);
 $body.='<form method="get"><input type="hidden" name="area" value="media"><label>Medien durchsuchen<input name="q" value="'.e($q).'"></label><button class="secondary">Suchen</button></form><p>'.$total.' Dateien · Seite '.$page.' von '.$pages.'</p></div><div class="media-grid">';
 foreach(run('SELECT * FROM cms_import_media'.$where.' ORDER BY id LIMIT 60 OFFSET '.(($page-1)*60),$params) as $m){$url=$m['url'];$body.='<div class="panel">'.(str_starts_with($m['mime'],'image/')?'<img loading="lazy" src="'.e($url).'" alt="'.e($m['alt']).'">':'<a href="'.e($url).'" target="_blank" rel="noopener">Datei öffnen ↗</a>').'<strong>'.e($m['name']).'</strong><label>Medien-URL<input readonly value="'.e($url).'"></label></div>';}
 $body.='</div><div class="actions">';
 foreach([['← Zurück',$page-1],['Weiter →',$page+1]] as [$label,$n])if($n>=1&&$n<=$pages)$body.='<a class="button secondary" href="?area=media&q='.rawurlencode($q).'&p='.$n.'">'.e($label).'</a>';
 shell('Medienbibliothek',$body.'</div>',$u);
}
if($area==='users'){
 $body=$msg.'<div class="panel"><h2>Benutzer anlegen</h2><form method="post">'.csrf().'<input type="hidden" name="action" value="user_create"><label>Name<input name="name" required></label><label>Benutzername<input name="login" required></label><label>Rolle<select name="role"><option value="author">Autor – Entwürfe</option><option value="editor">Redaktion – Veröffentlichung</option><option value="admin">Administrator</option></select></label><label>Passwort (mind. 14 Zeichen)<input name="password" type="password" required minlength="14" autocomplete="new-password"></label><button>Benutzer anlegen</button></form></div><div class="panel"><table>';
 foreach(run('SELECT id,login,name,role,active FROM cms_users ORDER BY id') as $m){
  $options='';foreach(['author'=>'Autor','editor'=>'Redaktion','admin'=>'Administrator'] as $value=>$label)$options.='<option value="'.$value.'"'.($m['role']===$value?' selected':'').'>'.$label.'</option>';
  $body.='<tr><td>'.e($m['login']).'<br>'.($m['active']?'Aktiv':'Gesperrt').'</td><td><form method="post">'.csrf().'<input type="hidden" name="id" value="'.(int)$m['id'].'"><label>Name<input name="name" value="'.e($m['name']).'" required></label><label>Rolle<select name="role">'.$options.'</select></label><label>Neues Passwort (optional)<input name="password" type="password" minlength="14" autocomplete="new-password"></label><button name="action" value="user_edit" class="secondary">Speichern</button></form></td><td>'.($m['id']!=$uid?'<form method="post">'.csrf().'<input type="hidden" name="id" value="'.(int)$m['id'].'"><button class="secondary" name="action" value="user_toggle">Status ändern</button></form>':'').'</td></tr>';
 }
 shell('Benutzer & Rechte',$body.'</table></div>',$u);
}
if($area==='log'){
 $body='<div class="panel"><table><tr><th>Zeit</th><th>Benutzer</th><th>Aktion</th><th>Inhalt</th></tr>';foreach(run('SELECT l.*,u.name FROM cms_log l JOIN cms_users u ON l.actor_id=u.id ORDER BY l.id DESC LIMIT 200') as $m)$body.='<tr><td>'.e($m['created_at']).'</td><td>'.e($m['name']).'</td><td>'.e($m['action']).'</td><td>'.e($m['detail']).'</td></tr>';shell('Änderungsprotokoll',$body.'</table></div>',$u);
}
if($area==='matchcenter'){
 $data=json_decode(@file_get_contents(dirname(__DIR__).'/matches.json')?:'{}',true);
 shell('Matchcenter','<div class="panel"><h2>nuLiga-Datenimport</h2><p>Datenstand: '.e($data['updated']??'Noch nicht verfügbar').'</p><p>Begegnungen: '.count($data['matches']??[]).'</p><p>Aktualisierung über den GitHub-Workflow tagsüber alle 30 Minuten vorgesehen. Ergebnisse werden nicht manuell überschrieben.</p><a class="button" href="/matchcenter/">Matchcenter öffnen ↗</a></div>',$u);
}
$body=$msg.'<div class="stats">';if($publish)$body.='<a class="panel stat" href="?area=courts"><small>Platz- &amp; Anlagenstatus</small><strong>9</strong><span>7 Außenplätze · 2 Hallenplätze</span></a>';
foreach($types as $k=>$t){if(!$admin&&in_array($k,['settings','menus'],true))continue;$n=(int)run('SELECT COUNT(*) FROM cms_entries WHERE kind=?',[$k])->fetchColumn();$drafts=(int)run('SELECT COUNT(*) FROM cms_entries WHERE kind=? AND state=?',[$k,'draft'])->fetchColumn();$body.='<a class="panel stat" href="?area='.e($k).'"><small>'.e($t[0]).'</small><strong>'.$n.'</strong><span>Einträge · '.$drafts.' Entwürfe</span></a>';}
$totalMedia=(int)run('SELECT COUNT(*) FROM cms_media')->fetchColumn()+(int)run('SELECT COUNT(*) FROM cms_import_media')->fetchColumn();
$body.='<a class="panel stat" href="?area=media"><small>Medienbibliothek</small><strong>'.$totalMedia.'</strong><span>Dateien</span></a>';
$body.='</div><div class="panel"><h2>Mein Konto</h2><form method="post">'.csrf().'<input type="hidden" name="action" value="password"><label>Aktuelles Passwort<input type="password" name="current" required autocomplete="current-password"></label><label>Neues Passwort<input type="password" name="password" required minlength="14" autocomplete="new-password"></label><button>Passwort ändern</button></form></div><p class="muted">Website-Inhalte und Medien werden beim Aufruf durch einen Administrator aus dem geschützten Import übernommen. Redaktionelle Inhalte, Bilder und Termine werden über das CMS veröffentlicht. Funktionale Bereiche wie Matchcenter, Buchung und Kontaktformular behalten ihre eigene Datenlogik. Änderungen an strukturellen Seiten erscheinen als redaktionelle Ergänzungen.</p>';
shell('Übersicht',$body,$u);
