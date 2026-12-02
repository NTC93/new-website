<?php
require __DIR__.'/../site/admin/clubdisplay-feed.php';
function ck($v,$msg){if(!$v)throw new RuntimeException($msg);}
$now=new DateTimeImmutable('2026-12-02 12:00:00',new DateTimeZone('Europe/Berlin'));
$seed=[['kind'=>'news','slug'=>'old','title'=>'Original','publish_at'=>'2026-11-19 00:00:00','data'=>['body'=>'Old','source_path'=>'/old/','private'=>'never']],['kind'=>'news','slug'=>'archive','title'=>'Archive','publish_at'=>'2026-11-21 00:00:00','data'=>['body'=>'x']],['kind'=>'news','slug'=>'fallback','title'=>'Fallback','publish_at'=>'2026-11-15 00:00:00','data'=>['image'=>'/media/test.jpg']],['kind'=>'pages','slug'=>'secret','title'=>'Not news','data'=>[]]];
$news=[['slug'=>'old','title'=>'Edited','publish_at'=>'2026-11-19 00:00:00','state'=>'draft','data'=>'{"body":"Published edit","source_path":"/old/","private":"never"}'],['slug'=>'archive','title'=>'Archive','state'=>'archived','data'=>'{}','publish_at'=>'2026-11-21 00:00:00'],['slug'=>'future','title'=>'Future','state'=>'published','data'=>'{"body":"Scheduled"}','publish_at'=>'2027-01-01 00:00:00'],['slug'=>'new','title'=>'News','state'=>'published','data'=>'{"body":"New"}','publish_at'=>'2026-12-01 00:00:00']];
$events=[['slug'=>'multi','title'=>'Open','data'=>['date'=>'2027-06-15','end_date'=>'2027-06-20','time'=>'','registration_token'=>'secret']],['slug'=>'past','title'=>'Past','data'=>['date'=>'2026-11-01']]];
$f=cd_public_feed($events,$news,$seed,'https://neu.ntc93.de',$now);
ck(array_column($f['posts'],'id')===['new','old','fallback'],'Published merge, archived and future exclusion');
ck($f['posts'][1]['title']==='Edited'&&$f['posts'][1]['url']==='https://neu.ntc93.de/old/','Published edit and canonical URL');
ck(count($f['events'])===1&&$f['events'][0]['data']['end_date']==='2027-06-20','Event range');
ck(!str_contains(json_encode($f),'private')&&!str_contains(json_encode($f),'registration_token'),'No private fields');
echo "ClubDisplay public feed tests OK\n";
