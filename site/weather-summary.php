<?php
declare(strict_types=1);
// Compact public weather derived exclusively from the existing ClubDisplay feed.
function ntc_weather_summary(mixed $raw,int $now):array{
 $unavailable=['version'=>1,'status'=>'unavailable'];
 if(!is_array($raw)||!in_array($raw['status']??null,['ok','stale'],true)||!is_array($raw['current']??null))return $unavailable;
 $c=$raw['current'];$stamp=$c['time']??null;$fetched=$raw['fetchedAt']??null;
 $observed=($raw['observed']??false)===true;
 if(!is_int($stamp)||!is_int($fetched)||$fetched>$now+60||$fetched<$now-10800||abs($now-$stamp)>($observed?10800:7200)||($observed&&$stamp>$now+60))return $unavailable;
 $temp=$c['temperature']??null;
 if(!is_int($temp)&&!is_float($temp)||!is_finite((float)$temp)||$temp< -60||$temp>60)return $unavailable;
 $wind=$c['wind']??null;
 if((!is_int($wind)&&!is_float($wind))||!is_finite((float)$wind)||$wind<0||$wind>250)$wind=null;
 $icon=$c['icon']??'unknown';
 if(!in_array($icon,['clear-day','clear-night','partly-cloudy-day','partly-cloudy-night','cloudy','fog','wind','rain','sleet','snow','hail','thunderstorm','unknown'],true))$icon='unknown';
 return ['version'=>1,'status'=>$raw['status']==='stale'||$now-$fetched>900?'stale':'ok','location'=>'Neuenhagen bei Berlin','temperature'=>round((float)$temp,1),'wind'=>$wind===null?null:round((float)$wind),'icon'=>$icon,'time'=>gmdate('Y-m-d\TH:i:s\Z',$stamp),'fetched_at'=>gmdate('Y-m-d\TH:i:s\Z',$fetched),'observed'=>$observed,'source'=>'DWD / Bright Sky via ClubDisplay'];
}
function ntc_weather_load():array{
 $unavailable=['version'=>1,'status'=>'unavailable'];
 $file=sys_get_temp_dir().'/ntc-weather-summary-'.hash('sha256',__DIR__).'.lock';
 $lock=@fopen($file,'c+');if(!$lock)return $unavailable;
 if(!flock($lock,LOCK_EX|LOCK_NB)){fclose($lock);return $unavailable;}
 try{
  $cache=json_decode((string)stream_get_contents($lock),true);$now=time();
  if(!is_array($cache)||($cache['retry_at']??0)<=$now){
   $body='';$raw=null;
   if(function_exists('curl_init')){
    $ch=curl_init('https://clubdisplay.ntc93.de/weather.php');
    curl_setopt_array($ch,[CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>27,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json'],CURLOPT_WRITEFUNCTION=>static function($ch,$chunk)use(&$body){if(strlen($body)+strlen($chunk)>100000)return 0;$body.=$chunk;return strlen($chunk);}]);
    $ok=curl_exec($ch);$code=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
    if($ok&&$code===200)$raw=json_decode($body,true);
   }
   $safe=ntc_weather_summary($raw,time());
   // On transient errors keep a still-valid previous measurement, explicitly stale.
   if($safe['status']==='unavailable'&&is_array($cache['raw']??null)){
    $old=$cache['raw'];$old['status']='stale';
    if(ntc_weather_summary($old,time())['status']!=='unavailable')$raw=$old;
   }
   $cache=['retry_at'=>time()+($safe['status']==='unavailable'?60:120),'raw'=>$raw];
   rewind($lock);ftruncate($lock,0);fwrite($lock,json_encode($cache));fflush($lock);
  }
  return ntc_weather_summary($cache['raw']??null,time());
 }finally{flock($lock,LOCK_UN);fclose($lock);}
}
if(defined('NTC_WEATHER_TEST'))return;
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
if(($_SERVER['REQUEST_METHOD']??'')!=='GET'){http_response_code(405);exit;}
$out=ntc_weather_load();
if($out['status']==='unavailable')http_response_code(503);
echo json_encode($out,JSON_INVALID_UTF8_SUBSTITUTE|JSON_UNESCAPED_UNICODE);
