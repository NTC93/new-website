<?php
declare(strict_types=1);
require_once __DIR__.'/private/sponsoring-lib.php';
// Called ONLY by the existing authenticated admin controller after CSRF verification.
function sp_admin(PDO $db,array $u,int $uid,string $action):never{
 if($u['role']!=='admin')stop(403,'Keine Berechtigung.');
 try{sp_schema($db);}catch(Throwable $x){stop(503,'Sponsoring-Datenbank nicht verfügbar.');}
 $err='';$cat=sp_catalog();$states=['new'=>'Neu','review'=>'In Prüfung','offer'=>'Angebot','won'=>'Vertrag','closed'=>'Abgeschlossen'];
 try{
  if($action==='sp_settings'){
   $brochure=sp_input('brochure',700);if(!sp_url($brochure))throw new InvalidArgumentException('Ungültige Broschüren-URL.');
   sp_stmt($db,'UPDATE ntc_sp_settings SET enabled=?,brochure=? WHERE id=1',[(int)isset($_POST['enabled']),$brochure]);
   audit($uid,'sponsoring_settings','Freigabe/Broschüre');redirect('/admin/?area=sponsoring&saved=1');
  }
  if($action==='sp_request'){
   $status=sp_input('status',24);if(!isset($states[$status]))throw new InvalidArgumentException('Ungültiger Status.');
   sp_stmt($db,'UPDATE ntc_sp_requests SET status=? WHERE id=?',[$status,(int)sp_input('id',20)]);audit($uid,'sponsoring_request','Status');redirect('/admin/?area=sponsoring&saved=1');
  }
  if($action==='sp_partner'){
   $id=(int)sp_input('id',20);$company=sp_input('company',200);$logo=sp_input('logo',700);$website=sp_input('website',700);$category=sp_input('category',40);
   if(!$company||!sp_url($logo)||!sp_url($website)||!in_array($category,['Hauptpartner','Premiumpartner','Vereinspartner','Turnier- & Förderpartner'],true))throw new InvalidArgumentException('Unternehmensdaten prüfen.');
   $args=[$company,$logo,$website,$category,(int)isset($_POST['published'])];
   if($id)sp_stmt($db,'UPDATE ntc_sp_partners SET company=?,logo=?,website=?,category=?,published=? WHERE id=?',[...$args,$id]);else sp_stmt($db,'INSERT INTO ntc_sp_partners(company,logo,website,category,published) VALUES(?,?,?,?,?)',$args);
   audit($uid,'sponsoring_partner','Partnerdaten');redirect('/admin/?area=sponsoring&saved=1');
  }
  if($action==='sp_booking'){
   $id=(int)sp_input('id',20);$p=(int)sp_input('partner',20);$code=sp_input('code',20);$target=sp_input('target',180);$season=(int)sp_input('season',4);$start=sp_input('start',10);$end=sp_input('end',10);$net=sp_input('net',12);$status=sp_input('status',24);$creative=sp_input('creative',700);$note=sp_input('note',1000);
   if(!isset($cat[$code])||!sp_stmt($db,'SELECT id FROM ntc_sp_partners WHERE id=?',[$p])->fetchColumn()||!sp_date($start)||!sp_date($end)||$end<$start||$season<2026||$season>2100||!preg_match('/^\d{1,7}(?:[.,]\d{1,2})?$/D',$net)||!in_array($status,['draft','active','ended'],true)||!sp_url($creative))throw new InvalidArgumentException('Vertrag prüfen.');
   $needsTarget=false;$courtClass='';foreach(sp_resources($code) as $r)if(preg_match('/^A0[136]-([SPH])$/D',$r,$m)){$needsTarget=true;$courtClass=$m[1];}
   if($needsTarget&&$status==='active'&&!in_array($target,['S'=>['1','2','3','6','7'],'P'=>['4','5'],'H'=>['H1','H2']][$courtClass],true))throw new InvalidArgumentException('Platznummer passend zur Preiskategorie eintragen: 1–7 bzw. H1/H2.');
   if(str_starts_with($code,'NR')&&$code!=='NR02'&&$status==='active'&&!preg_match('/^[a-z0-9][a-z0-9-]{0,179}$/D',$target))throw new InvalidArgumentException('Eindeutigen Turnier-Slug eintragen (für alle Buchungen identisch).');
   if($code==='NR02')$target='lk-serie';
   if($status==='active'&&!isset($_POST['checked']))throw new InvalidArgumentException('Bestand, Werbefläche, Turnierzuordnung und Vertrag manuell prüfen und bestätigen.');
   $candidate=['id'=>$id,'code'=>$code,'target'=>$target,'season'=>$season,'start_on'=>$start,'end_on'=>$end];
   if((int)sp_stmt($db,"SELECT GET_LOCK('ntc93_sp_bookings',5)")->fetchColumn()!==1)throw new RuntimeException('lock');
   try{
    if($status==='active'&&($conflict=sp_conflict($candidate,sp_stmt($db,"SELECT * FROM ntc_sp_bookings WHERE status='active'")->fetchAll(PDO::FETCH_ASSOC))))throw new InvalidArgumentException($conflict);
    $cents=(int)round((float)str_replace(',','.',$net)*100);$args=[$p,$code,$target,$season,$start,$end,$cents,$status,$creative,$note];
    if($id)sp_stmt($db,'UPDATE ntc_sp_bookings SET partner_id=?,code=?,target=?,season=?,start_on=?,end_on=?,net_cents=?,status=?,creative=?,note=? WHERE id=?',[...$args,$id]);else sp_stmt($db,'INSERT INTO ntc_sp_bookings(partner_id,code,target,season,start_on,end_on,net_cents,status,creative,note) VALUES(?,?,?,?,?,?,?,?,?,?)',$args);
   }finally{sp_stmt($db,"SELECT RELEASE_LOCK('ntc93_sp_bookings')");}
   audit($uid,'sponsoring_booking',$code);redirect('/admin/?area=sponsoring&saved=1');
  }
 }catch(InvalidArgumentException $x){$err=$x->getMessage();}catch(Throwable $x){error_log('NTC sponsorship admin unavailable');$err='Speichern nicht möglich. Bitte erneut versuchen.';}
 $settings=sp_settings($db);$partners=sp_stmt($db,'SELECT * FROM ntc_sp_partners ORDER BY company')->fetchAll(PDO::FETCH_ASSOC);$bookings=sp_stmt($db,'SELECT * FROM ntc_sp_bookings ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
 $requests=sp_stmt($db,'SELECT * FROM ntc_sp_requests ORDER BY id DESC LIMIT 200')->fetchAll(PDO::FETCH_ASSOC);
 $opts=static function(array $map,$current):string{$s='';foreach($map as $v=>$label)$s.='<option value="'.e($v).'"'.((string)$v===(string)$current?' selected':'').'>'.e($label).'</option>';return $s;};
 $field=static fn($name,$label,$value='',$type='text')=>'<label>'.e($label).'<input type="'.e($type).'" name="'.e($name).'" value="'.e($value).'"></label>';
 $actionForm=static fn($a)=>'<form method="post" action="?area=sponsoring">'.csrf().'<input type="hidden" name="action" value="'.e($a).'">';
 $body=($err?'<p class="error">'.e($err).'</p>':'').(isset($_GET['saved'])?'<p class="panel">Gespeichert.</p>':'').'<div class="stats"><div class="panel stat"><small>Anfragen (letzte 200)</small><strong>'.count($requests).'</strong></div><div class="panel stat"><small>Partner</small><strong>'.count($partners).'</strong></div><div class="panel stat"><small>Vertragspositionen</small><strong>'.count($bookings).'</strong></div></div>';
 $body.='<section class="panel"><h2>Freigabe & Broschüre</h2><p>Preise sind Entwurf. Öffentliche Freigabe erst nach Vorstandsbeschluss, Datenschutzprüfung und Prüfung der digitalen Leistungen. PDF über die bestehende Medienbibliothek hochladen und URL eintragen.</p>'.$actionForm('sp_settings').'<label><input type="checkbox" name="enabled"'.($settings['enabled']?' checked':'').'> Sponsoringseite, Anfragen und Feed freigeben</label>'.$field('brochure','PDF-URL',$settings['brochure']).'<button>Speichern</button></form><p><a href="/sponsoring/" target="_blank" rel="noopener">Vorschau öffnen</a></p></section>';
 $body.='<section class="panel"><h2>Eingegangene Anfragen</h2><p>Neue Anfragen hier regelmäßig prüfen; keine automatische E-Mail-Benachrichtigung in dieser Version.</p>';
 foreach($requests as $r){$q=json_decode($r['quote_json'],true)?:[];$selection=json_decode($r['selection'],true)?:[];$body.='<details><summary>#'.(int)$r['id'].' · '.e($r['company']).' · '.e($states[$r['status']]??$r['status']).' · '.e($r['created_at']).'</summary><p>'.e($r['contact']).' · '.e($r['email']).'</p><p>'.nl2br(e($r['message'])).'</p><p>'.e(implode(', ',$selection)).' · '.(int)$r['years'].' Jahr(e) · '.e(sp_money((int)($q['first']??0))).' erstes Jahr (Richtwert)</p>'.$actionForm('sp_request').'<input type="hidden" name="id" value="'.(int)$r['id'].'"><label>Status<select name="status">'.$opts($states,$r['status']).'</select></label><button>Speichern</button></form></details>';}
 $body.='</section><section class="panel"><h2>Partner</h2><p>Nur ausdrücklich freigegebene Partner mit aktiver Vertragslaufzeit erscheinen im neuen öffentlichen Feed. Bestehende CMS-Sponsoren bleiben unverändert.</p>';
 $category=array_combine(['Hauptpartner','Premiumpartner','Vereinspartner','Turnier- & Förderpartner'],['Hauptpartner','Premiumpartner','Vereinspartner','Turnier- & Förderpartner']);
 foreach(array_merge([['id'=>0,'company'=>'','logo'=>'','website'=>'','category'=>'Vereinspartner','published'=>0]],$partners) as $p){$body.='<details'.(!$p['id']?' open':'').'><summary>'.e($p['company']?:'Neuen Partner anlegen').'</summary>'.$actionForm('sp_partner').'<input type="hidden" name="id" value="'.(int)$p['id'].'">'.$field('company','Unternehmen',$p['company']).$field('logo','Logo-URL',$p['logo']).$field('website','Website',$p['website']).'<label>Kategorie<select name="category">'.$opts($category,$p['category']).'</select></label><label><input type="checkbox" name="published"'.($p['published']?' checked':'').'> Öffentliche Logo-Präsenz freigeben</label><button>Speichern</button></form></details>';}
 $body.='</section><section class="panel"><h2>Vertragspositionen & Werbeflächen</h2><p>Für Pakete die Komponenten mit erfassen; Platin individuell als einzelne Positionen abbilden. Bei Aktivierung werden bekannte Kapazitäts- und Namenskonflikte geprüft. Bestandsverträge aus dem bisherigen CMS müssen vorher abgeglichen werden. Vertragswert netto als vereinbarter Positionsbetrag; keine Rechnungsstellung.</p>';
 $pmap=array_column($partners,'company','id');$cmap=[];foreach($cat as $c=>$m)$cmap[$c]=$c.' · '.$m['title'];$bstate=['draft'=>'Entwurf','active'=>'Aktiv','ended'=>'Beendet'];
 if(!$partners)$body.='<p>Zuerst einen Partner anlegen.</p>';else foreach(array_merge([['id'=>0,'partner_id'=>0,'code'=>'CD1','target'=>'','season'=>2027,'start_on'=>'2027-01-01','end_on'=>'2027-12-31','net_cents'=>9900,'status'=>'draft','creative'=>'','note'=>'']],$bookings) as $b){$body.='<details'.(!$b['id']?' open':'').'><summary>'.e($b['id']?($pmap[$b['partner_id']]??'?').' · '.$b['code'].' · '.$b['status']:'Neue Vertragsposition').'</summary>'.$actionForm('sp_booking').'<input type="hidden" name="id" value="'.(int)$b['id'].'"><label>Partner<select name="partner">'.$opts($pmap,$b['partner_id']).'</select></label><label>Modul<select name="code">'.$opts($cmap,$b['code']).'</select></label>'.$field('target','Platznummer / Turnier-Slug / sonstiger Bezug',$b['target']).$field('season','Turnier-Sponsoringjahr',$b['season'],'number').$field('start','Beginn (inkl.)',$b['start_on'],'date').$field('end','Ende (inkl.)',$b['end_on'],'date').$field('net','Vereinbarter Nettobetrag',number_format($b['net_cents']/100,2,',','')).$field('creative','Werbemittel-URL (öffentlich, optional)',$b['creative']).$field('note','Interne Notiz',$b['note']).'<label>Status<select name="status">'.$opts($bstate,$b['status']).'</select></label><label><input type="checkbox" name="checked"> Verfügbarkeit, Altverträge und Vertrag manuell abgeglichen</label><button>Speichern</button></form></details>';}
 shell('Sponsoring',$body.'</section>',$u);
}
