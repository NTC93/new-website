<?php
declare(strict_types=1);
// Isolated regression tests for the real server-side sanitizer.
function safe_url(string $s):bool{return ($s!==''&&str_starts_with($s,'/')&&!str_starts_with($s,'//')&&!preg_match('/[\x00-\x20\\\\]/',$s))||(filter_var($s,FILTER_VALIDATE_URL)!==false&&in_array(parse_url($s,PHP_URL_SCHEME),['http','https'],true));}
function e($s):string{return htmlspecialchars((string)$s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
require __DIR__.'/../site/admin/editor.php';
function check($cond,string $msg):void{if(!$cond)throw new RuntimeException($msg);}
$html=editorial_html('<h2>Vereinsbericht</h2><p><strong>Fett</strong> <em>Kursiv</em></p><ul><li>Eintrag</li></ul><img src="/admin/?media=12" alt="Tennis" onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">Unsicher</a><iframe src="https://example.com"></iframe><a href="/termine/">Termine</a>');
check(str_contains($html,'<h2>Vereinsbericht</h2>'),'heading lost');
check(str_contains($html,'<strong>Fett</strong>'),'bold lost');
check(str_contains($html,'<em>Kursiv</em>'),'italic lost');
check(str_contains($html,'/admin/?media=12'),'uploaded image lost');
check(str_contains($html,'href="/termine/"'),'internal link lost');
check(!preg_match('/onerror|javascript:|<script|<iframe|alert\(/i',$html),'unsafe markup survived');
$unicode=editorial_html('<p>Grüße aus Neuenhagen – schön!</p>');
check(str_contains(html_entity_decode($unicode,ENT_QUOTES,'UTF-8'),'Grüße aus Neuenhagen – schön!'),'UTF-8 damaged');
$fields=editorial_field('body','Text','Beitrag','news',[]);
check(str_contains($fields,'name="body_html"')&&str_contains($fields,'id="editor-mount"'),'visual editor field missing');
$media=editorial_field('image','Bild','','news',[]);
check(str_contains($media,'data-media-pick="image"')&&str_contains($media,'data-media-upload="image"'),'media picker missing');
echo "CMS editorial sanitizer and shared form controls verified.\n";
