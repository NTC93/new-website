<?php
declare(strict_types=1);
// Shared sponsorship catalog, private storage and pricing. No credentials in source.
function sp_catalog():array {
 static $result=null;
 if($result===null){$raw=json_decode(file_get_contents(dirname(__DIR__,2).'/sponsoring/catalog.json'),true,512,JSON_THROW_ON_ERROR);$result=array_column($raw['modules'],null,'code');}
 return $result;
}
function sp_money(?int $p):string{return $p===null?'individuell':number_format($p/100,2,',','.').' €';}
function sp_parts(string $code):array {
 $m=sp_catalog()[$code]??null;
 return $m?($m['parts']??[$code]):[];
}
function sp_quote(array $codes,int $years):array{
 $catalog=sp_catalog();$discount=[1=>0,2=>5,3=>10,5=>15][$years]??null;
 if($discount===null||count($codes)>60||count($codes)!==count(array_unique($codes,SORT_STRING)))throw new InvalidArgumentException('Ungültige Auswahl.');
 $used=[];$annual=0;$packages=0;$once=0;$individual=false;$minimum=false;$packCount=0;$cd=0;
 foreach($codes as $code){
  if(!is_string($code)||!isset($catalog[$code]))throw new InvalidArgumentException('Unbekanntes Werbemodul.');
  $m=$catalog[$code];if($m['kind']==='package')$packCount++;
  foreach(sp_parts($code) as $part){
   if(isset($used[$part]))throw new InvalidArgumentException('Eine Leistung ist bereits im ausgewählten Paket enthalten.');
   $used[$part]=true;
   if(preg_match('/^CD[1-4]$/D',$part))$cd++;
  }
  $minimum=$minimum||!empty($m['minimum']);
  if($m['price']===null){$individual=true;continue;}
  $cents=(int)$m['price']*100;
  if($m['kind']==='annual')$annual+=$cents;elseif($m['kind']==='package')$packages+=$cents;else $once+=$cents;
 }
 if($packCount>1||$cd>1||isset($used['W1'])&&count($codes)>1)throw new InvalidArgumentException('Bitte nur ein Kombipaket, eine CD-Stufe und W1 nur einzeln auswählen.');
 if(isset($used['NR01'],$used['NR02']))throw new InvalidArgumentException('LK-Serienrechte und Einzelrechte bitte nicht gemeinsam auswählen.');
 $rebate=intdiv($annual*$discount+50,100);$year=$annual-$rebate+$packages;
 return ['annual'=>$year,'once'=>$once,'rebate'=>$rebate,'first'=>$year+$once,'term_total'=>$year*$years+$once,'individual'=>$individual,'minimum'=>$minimum];
}
function sp_schema(PDO $db):void{
 $db->exec("CREATE TABLE IF NOT EXISTS ntc_sp_requests (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, company VARCHAR(200) NOT NULL, contact VARCHAR(160) NOT NULL, email VARCHAR(254) NOT NULL, message TEXT NOT NULL, selection TEXT NOT NULL, years TINYINT NOT NULL, quote_json TEXT NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'new', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS ntc_sp_partners (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, company VARCHAR(200) NOT NULL, logo VARCHAR(700) NOT NULL DEFAULT '', website VARCHAR(700) NOT NULL DEFAULT '', category VARCHAR(40) NOT NULL DEFAULT 'Vereinspartner', published TINYINT NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS ntc_sp_bookings (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, partner_id BIGINT UNSIGNED NOT NULL, code VARCHAR(20) NOT NULL, target VARCHAR(180) NOT NULL DEFAULT '', season SMALLINT UNSIGNED NOT NULL, start_on DATE NOT NULL, end_on DATE NOT NULL, net_cents INT UNSIGNED NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'draft', creative VARCHAR(700) NOT NULL DEFAULT '', note VARCHAR(1000) NOT NULL DEFAULT '', KEY active_span(status,start_on,end_on), KEY partner(partner_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("CREATE TABLE IF NOT EXISTS ntc_sp_settings (id TINYINT PRIMARY KEY, enabled TINYINT NOT NULL DEFAULT 0, brochure VARCHAR(700) NOT NULL DEFAULT '') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
 $db->exec("INSERT IGNORE INTO ntc_sp_settings(id) VALUES(1)");
 $db->exec("CREATE TABLE IF NOT EXISTS ntc_sp_limits (fingerprint CHAR(64) PRIMARY KEY, tries INT NOT NULL, window_start INT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function sp_url(string $v):bool{
 if($v==='')return true;
 if(str_contains($v,chr(92))||preg_match('/[\x00-\x20]/',$v))return false;
 if(str_starts_with($v,'/'))return !str_starts_with($v,'//');
 return filter_var($v,FILTER_VALIDATE_URL)!==false&&in_array(parse_url($v,PHP_URL_SCHEME),['https','http'],true);
}
function sp_date(string $s):bool{$d=DateTimeImmutable::createFromFormat('!Y-m-d',$s);return $d&&$d->format('Y-m-d')===$s;}
function sp_input(string $key,int $max=1000):string{
 $v=$_POST[$key]??'';if(!is_string($v)||strlen($v)>$max||!preg_match('//u',$v)||str_contains($v,"\0"))throw new InvalidArgumentException('Ungültiges Feld.');
 return trim($v);
}
function sp_stmt(PDO $db,string $sql,array $args=[]):PDOStatement{$q=$db->prepare($sql);$q->execute($args);return $q;}
function sp_settings(PDO $db):array{return sp_stmt($db,'SELECT enabled,brochure FROM ntc_sp_settings WHERE id=1')->fetch(PDO::FETCH_ASSOC)?:['enabled'=>0,'brochure'=>''];}
function sp_resources(string $code):array {
 $out=sp_parts($code);
 foreach($out as $part)if(str_starts_with($part,'A06-')){$suffix=substr($part,-1);$out[]='A01-'.$suffix;$out[]='A03-'.$suffix;}
 return array_unique($out);
}
function sp_conflict(array $candidate,array $existing):?string{
 $catalog=sp_catalog();$resources=sp_resources($candidate['code']);$counts=[];
 foreach($existing as $row){
  if((int)($row['id']??0)===(int)($candidate['id']??0)&&!empty($candidate['id']))continue;
  if(($row['status']??'')!=='active')continue;
  $other=sp_resources($row['code']);$sameSeason=(int)$row['season']===(int)$candidate['season'];
  if($sameSeason&&preg_match('/^NR0[12]$/',$candidate['code'])&&preg_match('/^NR0[12]$/',$row['code'])&&($candidate['code']==='NR02'||$row['code']==='NR02'||$candidate['target']===$row['target']))return 'LK-Namensrecht bereits vergeben (Einzel/Serie).';
  if($sameSeason&&str_starts_with($candidate['code'],'NR')&&$candidate['code']===$row['code']&&$candidate['target']===$row['target'])return 'Namensrecht bereits vergeben.';
  if($row['start_on']>$candidate['end_on']||$row['end_on']<$candidate['start_on'])continue;
  foreach(array_intersect($resources,$other) as $r){
   $counts[$r]=($counts[$r]??0)+1;
   if(preg_match('/^A0[136]-[SPH]$/D',$r)&&$candidate['target']!==''&&$candidate['target']===$row['target'])return 'Diese Platz-Werbefläche überschneidet sich.';
  }
 }
 foreach($counts as $r=>$n)if(!empty($catalog[$r]['cap'])&&$n>=(int)$catalog[$r]['cap'])return 'Kapazität für '.$r.' ausgeschöpft.';
 return null;
}
function sp_feed(PDO $db):array{
 if(!sp_settings($db)['enabled'])return ['version'=>1,'enabled'=>false,'partners'=>[],'campaigns'=>[]];
 $rows=sp_stmt($db,"SELECT p.id,p.company,p.logo,p.website,p.category,b.code,b.target,b.start_on,b.end_on,b.creative FROM ntc_sp_partners p JOIN ntc_sp_bookings b ON b.partner_id=p.id WHERE p.published=1 AND b.status='active' AND CURRENT_DATE BETWEEN b.start_on AND b.end_on ORDER BY p.id,b.id")->fetchAll(PDO::FETCH_ASSOC);
 $partners=[];$campaigns=[];
 foreach($rows as $r){
  $id=(int)$r['id'];$partners[$id]=['id'=>$id,'name'=>$r['company'],'logo'=>$r['logo'],'website'=>$r['website'],'category'=>$r['category']];
  foreach(sp_parts($r['code']) as $part)if(preg_match('/^CD[1-7]$/D',$part))$campaigns[]=['partner_id'=>$id,'module'=>$part,'creative'=>$r['creative'],'start'=>$r['start_on'],'end'=>$r['end_on']];
 }
 return ['version'=>1,'enabled'=>true,'partners'=>array_values($partners),'campaigns'=>$campaigns];
}
