<?php
declare(strict_types=1);
// Shared, server-side content sanitization and editorial controls.
function editorial_url(string $value,bool $image=false):bool {
 if(!safe_url($value)||$value==='')return false;
 if($image){
  if(str_starts_with($value,'/media/')&&!str_contains($value,'..'))return true;
  if(preg_match('~^/admin/\?media=[1-9][0-9]*$~D',$value))return true;
  return str_starts_with($value,'https://');
 }
 return true;
}
function editorial_html(string $raw):string {
 if(strlen($raw)>1000000)throw new RuntimeException('Formatierter Inhalt zu lang.');
 if(!class_exists('DOMDocument'))throw new RuntimeException('HTML-Editor benötigt die PHP-DOM-Erweiterung.');
 $dom=new DOMDocument('1.0','UTF-8');
 $prior=libxml_use_internal_errors(true);
 try{$dom->loadHTML('<?xml encoding="UTF-8"><div id="ntc-editor-root">'.$raw.'</div>',LIBXML_NONET|LIBXML_NOERROR|LIBXML_NOWARNING);}
 finally{libxml_clear_errors();libxml_use_internal_errors($prior);}
 $root=$dom->getElementById('ntc-editor-root');if(!$root)return '';
 $allowed=['p','div','br','strong','b','em','i','u','s','h2','h3','h4','ul','ol','li','blockquote','a','img','figure','figcaption','hr','table','thead','tbody','tr','th','td','span'];
 $drop=['script','style','iframe','object','embed','form','input','button','svg','math','template','link','meta','base','textarea','select','video','audio'];
 $clean=function(DOMNode $parent)use(&$clean,$allowed,$drop){
  foreach(iterator_to_array($parent->childNodes) as $node){
   if($node instanceof DOMText)continue;
   if(!($node instanceof DOMElement)){$parent->removeChild($node);continue;}
   $tag=strtolower($node->tagName);
   if(in_array($tag,$drop,true)){$parent->removeChild($node);continue;}
   $clean($node);
   if(!in_array($tag,$allowed,true)){
    while($node->firstChild)$parent->insertBefore($node->firstChild,$node);
    $parent->removeChild($node);continue;
   }
   $attrs=[];foreach($node->attributes as $attr)$attrs[$attr->name]=$attr->value;
   foreach(array_keys($attrs) as $key)$node->removeAttribute($key);
   if($tag==='a'&&isset($attrs['href'])&&editorial_url($attrs['href']))$node->setAttribute('href',$attrs['href']);
   if($tag==='img'){
    if(!isset($attrs['src'])||!editorial_url($attrs['src'],true)){$parent->removeChild($node);continue;}
    $node->setAttribute('src',$attrs['src']);$node->setAttribute('alt',(function_exists('mb_substr')?mb_substr($attrs['alt']??'',0,240):substr($attrs['alt']??'',0,240)));
    $node->setAttribute('loading','lazy');
   }
  }
 };
 $clean($root);$out='';foreach($root->childNodes as $child)$out.=$dom->saveHTML($child);
 return $out;
}
function editorial_field(string $k,string $label,string $v,string $kind,array $data):string {
 $name='field['.e($k).']';
 if($k==='body'&&$kind!=='settings'){
  $rich=(string)($data['body_html']??'');
  return '<div class="editor-field"><label for="editor-body">'.e($label).'</label><textarea id="editor-body" name="'.$name.'" rows="12">'.e($v).'</textarea><textarea hidden name="body_html" id="editor-html">'.e($rich).'</textarea><input type="hidden" name="rich_editor" value="0" id="rich-editor-active"><div id="editor-mount"></div></div>';
 }
 if(in_array($k,['image','gallery','link'],true)){
  $type=$k==='gallery'?'gallery':($k==='image'?'image':'file');
  $input=$k==='gallery'?'<textarea rows="4" name="'.$name.'" data-media-target>'.e($v).'</textarea>':'<input name="'.$name.'" value="'.e($v).'" data-media-target>';
  return '<div class="media-field"><label>'.e($label).$input.'</label><div class="media-field-tools"><button type="button" class="secondary" data-media-pick="'.e($type).'">Aus Mediathek wählen</button><button type="button" class="secondary" data-media-upload="'.e($type).'">Datei hochladen</button></div><div class="media-field-preview" data-media-preview></div></div>';
 }
 $inputType=in_array($k,['date','end_date'],true)?'date':($k==='email'?'email':'text');
 return '<label>'.e($label).(in_array($k,['intro','teaser','seo','body'],true)?'<textarea name="'.$name.'" rows="3">'.e($v).'</textarea>':'<input type="'.$inputType.'" name="'.$name.'" value="'.e($v).'">').'</label>';
}
