<?php
declare(strict_types=1);
require __DIR__.'/../site/admin/registrations.php';
function verify(bool $ok):void{if(!$ok)throw new RuntimeException('Registration test failed');}
verify(reg_form_values('event','3','','')===[3,'','']);
verify(reg_form_values('doubles','99','paired','Partner Name')===[2,'paired','Partner Name']);
verify(reg_form_values('doubles','99','solo','Ignored')===[1,'solo','']);
foreach([['event','0','',''],['event','100','',''],['doubles','1','',''],['doubles','1','paired','']] as $v){$failed=false;try{reg_form_values(...$v);}catch(RuntimeException $e){$failed=true;}verify($failed);}
echo "Registration count and doubles validation passed\n";
