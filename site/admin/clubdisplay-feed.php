<?php
declare(strict_types=1);
// Only public, explicitly selected fields. No registration tokens, accounts, drafts or booking details.
function cd_feed_fields($raw,array $keys):array {
 $d=is_array($raw)?$raw:json_decode((string)$raw,true);
 if(!is_array($d))return [];
 $out=[];foreach($keys as $k)if(isset($d[$k])&&is_string($d[$k]))$out[$k]=$d[$k];
 return $out;
}
function cd_feed_slug($v):bool{return is_string($v)&&preg_match('/^[a-z0-9][a-z0-9-]{0,179}$/D',$v)===1;}
function cd_feed_day($v):bool{
 if(!is_string($v)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$v))return false;
 [$y,$m,$d]=array_map('intval',explode('-',$v));return checkdate($m,$d,$y);
}
function cd_feed_post(array $r,string $origin):?array{
 if(!cd_feed_slug($r['slug']??null)||!is_string($r['title']??null)||trim($r['title'])==='')return null;
 $d=cd_feed_fields($r['data']??null,['teaser','body','body_html','image','gallery','source_path']);
 $url=$origin.'/redaktion/?slug='.rawurlencode($r['slug']);
 $path=$d['source_path']??'';
 if(preg_match('~^/[a-zA-Z0-9][a-zA-Z0-9/_%-]*/$~D',$path)&&!str_contains($path,'..')&&!str_contains($path,'//'))$url=$origin.$path;
 unset($d['source_path']);
 return ['id'=>$r['slug'],'title'=>$r['title'],'date'=>$r['publish_at'],'url'=>$url,'data'=>$d];
}
function cd_public_feed(array $events,array $news,array $seed,string $origin,DateTimeImmutable $now):array{
 $today=$now->format('Y-m-d');$posts=[];$out=[];
 foreach($seed as $r){
  if(($r['kind']??'')!=='news'||!cd_feed_slug($r['slug']??null))continue;
  if($p=cd_feed_post($r,$origin))$posts[$p['id']]=$p;
 }
 // Database entries take precedence, including archived or unpublished records.
 // An existing published snapshot remains visible during editing of a draft.
 foreach($news as $r){
  if(!cd_feed_slug($r['slug']??null))continue;
  unset($posts[$r['slug']]);
  if(($r['state']??'')==='archived'||empty($r['publish_at'])||empty($r['data']))continue;
  if($p=cd_feed_post($r,$origin))$posts[$p['id']]=$p;
 }
 $posts=array_values(array_filter($posts,static function($p)use($now){
  if(!is_string($p['date']??null)||!preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/D',$p['date']))return false;
  try{return new DateTimeImmutable($p['date'],$now->getTimezone())<=$now;}catch(Throwable){return false;}
 }));
 usort($posts,static fn($a,$b)=>strcmp($b['date'],$a['date'])?:strcmp($a['id'],$b['id']));
 foreach($events as $r){
  if(!cd_feed_slug($r['slug']??null)||!is_string($r['title']??null)||trim($r['title'])==='')continue;
  $d=cd_feed_fields($r['data']??null,['date','end_date','time','end_time','venue','status']);
  if(!cd_feed_day($d['date']??null))continue;
  $end=cd_feed_day($d['end_date']??null)?max($d['date'],$d['end_date']):$d['date'];
  if($end<$today)continue;
  $d['end_date']=$end;
  $out[]=['id'=>$r['slug'],'title'=>$r['title'],'url'=>$origin.'/termine/detail/?slug='.rawurlencode($r['slug']),'data'=>$d];
 }
 usort($out,static fn($a,$b)=>strcmp($a['data']['date'],$b['data']['date'])?:strcmp($a['data']['time']??'',$b['data']['time']??'')?:strcmp($a['id'],$b['id']));
 return ['version'=>1,'status'=>'ok','source'=>'ntc-cms','origin'=>$origin,'timezone'=>'Europe/Berlin','generated_at'=>$now->format(DATE_ATOM),'events'=>$out,'posts'=>array_slice($posts,0,3)];
}
