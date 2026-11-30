<?php
declare(strict_types=1);
require __DIR__.'/../site/admin/court-status.php';
date_default_timezone_set('Europe/Berlin');
function check(bool $ok):void{if(!$ok)throw new RuntimeException('Court status test failed');}
check(count(court_catalog())===9);
check(count(court_targets('outdoor'))===7);
check(count(court_targets('indoor'))===2);
check(count(court_targets('all'))===9);
$now=strtotime('2026-11-30 12:00:00');
check(court_effective(['status'=>'closed','note'=>'Regen','valid_until'=>'2026-11-30 11:00:00'],$now)['status']==='unknown');
check(court_effective(['status'=>'closed','note'=>'Regen','valid_until'=>null],$now)['status']==='closed');
check(court_input(['status'=>'open','note'=>'','until'=>'2026-12-01T10:00'],$now)===['open','','2026-12-01 10:00:00']);
foreach([['status'=>'closed','note'=>''],['status'=>'invalid'],['status'=>'open','until'=>'2026-11-30T11:00']] as $p){$failed=false;try{court_input($p,$now);}catch(RuntimeException $e){$failed=true;}check($failed);}
echo "Court status rules passed\n";
