<?php
declare(strict_types=1);
ini_set('display_errors','0');header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
require_once dirname(__DIR__).'/admin/private/sponsoring-lib.php';
try{$c=require dirname(__DIR__).'/admin/private/config.php';$db=new PDO($c['dsn'],$c['db_user'],$c['db_password']??'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);sp_schema($db);echo json_encode(sp_feed($db),JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);}catch(Throwable $x){http_response_code(503);echo '{"version":1,"status":"unavailable","partners":[],"campaigns":[]}';}
