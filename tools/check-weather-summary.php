<?php
declare(strict_types=1);
define('NTC_WEATHER_TEST',true);
require __DIR__.'/../site/weather-summary.php';
function weather_check(bool $ok):void{if(!$ok)throw new RuntimeException('Weather summary test failed');}
$now=1796112000;
$fixture=['status'=>'ok','fetchedAt'=>$now-60,'observed'=>true,'current'=>['time'=>$now-600,'temperature'=>3.2,'wind'=>12.3,'icon'=>'cloudy','private'=>'SECRET'],'hourly'=>[['secret'=>'SECRET']]];
$v=ntc_weather_summary($fixture,$now);
weather_check($v['status']==='ok'&&$v['temperature']===3.2&&$v['wind']===12.0&&$v['observed']===true&&$v['icon']==='cloudy');
weather_check(!str_contains(json_encode($v),'SECRET'));
$fixture['status']='stale';weather_check(ntc_weather_summary($fixture,$now)['status']==='stale');
$fixture['current']['time']=$now-10801;weather_check(ntc_weather_summary($fixture,$now)['status']==='unavailable');
$fixture['current']['time']=$now+1800;$fixture['observed']=false;weather_check(ntc_weather_summary($fixture,$now)['observed']===false);
weather_check(ntc_weather_summary(null,$now)['status']==='unavailable');
echo "Weather projection and freshness tests passed\n";
