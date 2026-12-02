<?php
declare(strict_types=1);
require __DIR__.'/../site/admin/private/sponsoring-lib.php';
function ck($ok,$msg){if(!$ok)throw new RuntimeException($msg);}
$q=sp_quote(['A01-P','CD2','NR01'],3);ck($q['annual']===89010 && $q['once']===25000 && $q['first']===114010,'annual vs once');
$q=sp_quote(['P04'],5);ck($q['annual']===129000 && $q['rebate']===0,'no package rebate');
ck(sp_quote(['M01','NR03'],1)['individual']&&sp_quote(['NR03'],1)['minimum'],'individual / minimum');
foreach([['P02','CD2'],['CD1','CD4'],['W1','CD2'],['NR01','NR02'],['bad']] as $bad){try{sp_quote($bad,1);throw new RuntimeException('invalid selection accepted');}catch(InvalidArgumentException $x){}}
$base=['id'=>1,'status'=>'active','season'=>2027,'start_on'=>'2027-01-01','end_on'=>'2027-12-31','target'=>'4'];
ck(sp_conflict(array_merge($base,['id'=>2,'code'=>'A06-P']),[array_merge($base,['code'=>'A01-P'])])!==null,'court overlap');
ck(sp_conflict(array_merge($base,['id'=>2,'code'=>'NR01','target'=>'lk-april']),[array_merge($base,['code'=>'NR02','target'=>'lk-serie'])])!==null,'series conflict');
ck(sp_conflict(array_merge($base,['id'=>2,'code'=>'TP03']),[array_merge($base,['code'=>'TP03'])])===null,'multiple TP');
ck(sp_conflict(array_merge($base,['id'=>2,'code'=>'W3']),[array_merge($base,['code'=>'W3'])])!==null,'exclusive web partner');
echo "Sponsoring pricing and availability checks passed\n";
