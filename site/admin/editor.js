/* Local, dependency-free WYSIWYG editor and media library. */
(()=>{
 const mount=document.querySelector('#editor-mount'),body=document.querySelector('#editor-body'),html=document.querySelector('#editor-html');
 const form=mount?.closest('form')||document.querySelector('[data-media-target]')?.closest('form')||document.querySelector('form input[name=slug]')?.closest('form');
 if(!form)return;
 const token=form.querySelector('input[name=csrf]')?.value;
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const btn=(text,action)=>{const b=node('button','secondary',text);b.type='button';b.addEventListener('click',action);return b};
 const url=value=>{try{const u=new URL(value,location.origin);return value&&['http:','https:'].includes(u.protocol)&&!/^https?:\/\/(?:www\.)?ntc93\.com(?:\/|$)/i.test(u.href)?(u.origin===location.origin?u.pathname+u.search+u.hash:u.href):''}catch{return ''}};
 let area=null,savedRange=null,receiver=null;
 const allowed=new Set(['P','DIV','BR','STRONG','B','EM','I','U','S','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','A','IMG','FIGURE','FIGCAPTION','HR','TABLE','THEAD','TBODY','TR','TH','TD','SPAN']);
 function clean(source){
  const parsed=new DOMParser().parseFromString(source,'text/html'),out=document.createDocumentFragment();
  function visit(parent,into){
   for(const c of parent.childNodes){
    if(c.nodeType===3){into.append(document.createTextNode(c.textContent));continue}
    if(c.nodeType!==1||['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','SVG','MATH','TEMPLATE'].includes(c.tagName))continue;
    if(!allowed.has(c.tagName)){visit(c,into);continue}
    const e=node(c.tagName.toLowerCase());
    if(c.tagName==='IMG'){const src=url(c.getAttribute('src'));if(!src)continue;e.setAttribute('src',src);e.alt=c.getAttribute('alt')||'';}
    if(c.tagName==='A'){const href=url(c.getAttribute('href'));if(href)e.setAttribute('href',href)}
    visit(c,e);into.append(e)
   }
  }visit(parsed.body,out);return out
 }
 function selection(){const sel=getSelection();if(area&&sel.rangeCount&&area.contains(sel.anchorNode)&&area.contains(sel.focusNode))savedRange=sel.getRangeAt(0).cloneRange()}
 function restore(){area.focus();if(savedRange&&area.contains(savedRange.commonAncestorContainer)){const sel=getSelection();sel.removeAllRanges();sel.addRange(savedRange)}}
 function sync(){if(area){body.value=area.innerText||area.textContent||'';html.value=area.innerHTML;document.querySelector('#rich-editor-active').value='1'}}
 function insert(n){restore();const sel=getSelection();if(sel.rangeCount&&area.contains(sel.anchorNode)){const range=sel.getRangeAt(0);range.deleteContents();const last=n.nodeType===11?n.lastChild:n;if(!last)return;range.insertNode(n);range.setStartAfter(last);range.collapse(true);sel.removeAllRanges();sel.addRange(range)}else area.append(n);selection();sync()}
 const dialog=node('dialog','media-dialog');document.body.append(dialog);
 let filter='image',page=1,request=0;
 const close=()=>dialog.close();
 const head=node('div','media-dialog-head');head.append(node('h2','','Medien auswählen'),btn('Schließen ×',close));
 const tabs=node('div','media-dialog-tabs'),search=node('input');search.type='search';search.placeholder='Dateiname oder Alternativtext suchen';search.setAttribute('aria-label','Medien suchen');
 const file=node('input');file.type='file';file.multiple=true;
 const alt=node('input');alt.placeholder='Alternativtext (Bildbeschreibung)';alt.setAttribute('aria-label','Alternativtext');
 const status=node('p','muted');status.setAttribute('role','status');
 const grid=node('div','media-select-grid'),pager=node('div','actions');
 const upload=node('div','editor-upload');upload.append(file,alt,btn('Dateien hochladen',async()=>{
  if(!file.files.length)return;
  status.textContent='Upload läuft …';
  const uploaded=[];
  try{for(const f of file.files){const d=new FormData();d.append('action','editor_upload');d.append('csrf',token);d.append('file',f);d.append('alt',alt.value);const r=await fetch('/admin/',{method:'POST',body:d,credentials:'same-origin'});const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||'Upload fehlgeschlagen');uploaded.push(j.item)}
   file.value='';status.textContent=uploaded.length+' Datei(en) hochgeladen.';if(uploaded.length===1){receiver(uploaded[0]);close()}else{page=1;load()}
  }catch(e){status.textContent=e.message||'Upload fehlgeschlagen.';load()}
 }));
 dialog.append(head,upload,search,status,grid,pager);
 async function load(){
  const current=++request;grid.replaceChildren();pager.replaceChildren();status.textContent='Medien werden geladen …';
  try{const r=await fetch('/admin/?editor_media=1&type='+encodeURIComponent(filter)+'&q='+encodeURIComponent(search.value)+'&p='+page,{cache:'no-store'});const j=await r.json();if(current!==request)return;if(!r.ok||!j.ok)throw Error(j.error||'Medien nicht verfügbar');
   status.textContent=j.total+' Dateien · Seite '+page+' von '+j.pages;
   for(const m of j.items){const b=btn('',()=>{receiver(m);close()});b.className='media-select-item';if(m.mime.startsWith('image/')){const im=node('img');im.src=url(m.url);im.alt=m.alt||'';im.loading='lazy';b.append(im)}else b.append(node('span','media-file-icon','PDF / Datei'));b.append(node('span','',m.name));grid.append(b)}
   if(page>1)pager.append(btn('← Zurück',()=>{page--;load()}));if(page<j.pages)pager.append(btn('Weiter →',()=>{page++;load()}))
  }catch(e){if(current===request)status.textContent=e.message||'Medien nicht verfügbar.'}
 }
 let timer;search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{page=1;load()},250)});
 function open(kind,fn,uploadFirst=false){selection();receiver=fn;filter=kind==='file'?'all':'image';file.accept=filter==='image'?'image/jpeg,image/png,image/webp,image/gif':'image/jpeg,image/png,image/webp,image/gif,application/pdf';search.value='';page=1;dialog.showModal();load();if(uploadFirst)file.focus()}
 function preview(field){
  const target=field.querySelector('[data-media-target]'),box=field.querySelector('[data-media-preview]');box.replaceChildren();
  for(const s of target.value.split(/\n/).map(x=>x.trim()).filter(Boolean)){const u=url(s);if(!u)continue;const a=node('a','');a.href=u;a.target='_blank';a.rel='noopener noreferrer';if(field.querySelector('[data-media-pick]').dataset.mediaPick==='file'){a.textContent='Datei ansehen ↗'}else{const im=node('img');im.src=u;im.alt='Bildvorschau';a.append(im)}box.append(a)}
 }
 for(const field of form.querySelectorAll('.media-field')){
  const target=field.querySelector('[data-media-target]'),pick=field.querySelector('[data-media-pick]'),up=field.querySelector('[data-media-upload]'),kind=pick.dataset.mediaPick;
  const choose=m=>{if(kind==='gallery'){target.value=[...new Set([...target.value.split('\n').filter(Boolean),m.url])].join('\n')}else target.value=m.url;preview(field)};
  pick.addEventListener('click',()=>open(kind,choose));up.addEventListener('click',()=>open(kind,choose,true));target.addEventListener('change',()=>preview(field));preview(field)
 }
 if(mount&&body&&html){
  const toolbar=node('div','editor-toolbar');toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','Textformatierung');
  area=node('div','rich-editor');area.contentEditable='true';area.setAttribute('role','textbox');area.setAttribute('aria-multiline','true');area.setAttribute('aria-label','Formatierter Inhalt');
  if(html.value)area.append(clean(html.value));else for(const p of body.value.split(/\n\s*\n/)){const e=node('p');e.textContent=p;area.append(e)}
  const cmd=(name,value)=>{restore();document.execCommand('styleWithCSS',false,false);document.execCommand(name,false,value);selection();sync()};
  for(const [label,command,value] of [['Absatz','formatBlock','p'],['Überschrift','formatBlock','h2'],['Zwischentitel','formatBlock','h3'],['Fett','bold'],['Kursiv','italic'],['Unterstreichen','underline'],['Aufzählung','insertUnorderedList'],['Nummerierung','insertOrderedList'],['Zitat','formatBlock','blockquote'],['Rückgängig','undo'],['Wiederholen','redo'],['Format löschen','removeFormat']]){
   const b=btn(label,()=>cmd(command,value));b.addEventListener('mousedown',e=>e.preventDefault());toolbar.append(b)
  }
  toolbar.append(btn('Link',()=>{selection();const input=prompt('Linkadresse (https:// oder interner Pfad)');if(!input||!url(input))return;restore();const sel=getSelection();if(sel.isCollapsed){const a=node('a','',input);a.href=input;insert(a)}else cmd('createLink',input)}));
  toolbar.append(btn('Bild einfügen',()=>open('image',m=>{const im=node('img');im.src=m.url;im.alt=m.alt||'';insert(im)})));
  toolbar.append(btn('Bild hochladen',()=>open('image',m=>{const im=node('img');im.src=m.url;im.alt=m.alt||'';insert(im)},true)));
  const count=node('div','editor-wordcount muted');function recount(){sync();count.textContent=(area.innerText||area.textContent||'').trim().split(/\s+/).filter(Boolean).length+' Wörter'}
  const source=btn('HTML-Ansicht',()=>{if(area.hidden){area.replaceChildren(clean(html.value));area.hidden=false;html.hidden=true;source.textContent='HTML-Ansicht';recount()}else{sync();area.hidden=true;html.hidden=false;html.rows=12;source.textContent='Visueller Editor'}});toolbar.append(source);
  area.addEventListener('input',recount);area.addEventListener('keyup',selection);area.addEventListener('mouseup',selection);document.addEventListener('selectionchange',selection);
  area.addEventListener('paste',e=>{e.preventDefault();const p=e.clipboardData;const h=p?.getData('text/html');if(h)insert(clean(h));else insert(document.createTextNode(p?.getData('text/plain')||''))});
  area.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer?.files.length)open('image',m=>{const im=node('img');im.src=m.url;im.alt=m.alt||'';insert(im)},true)});
  body.hidden=true;mount.append(toolbar,area,count);document.querySelector('#rich-editor-active').value='1';recount();
  form.addEventListener('submit',()=>{if(!area.hidden)sync();else{area.replaceChildren(clean(html.value));body.value=area.textContent;html.value=area.innerHTML}})
 }
 const title=form.querySelector('[name=title]'),slug=form.querySelector('[name=slug]');
 if(title&&slug&&!slug.value){let manual=false;slug.addEventListener('input',()=>manual=true);title.addEventListener('input',()=>{if(!manual)slug.value=title.value.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,180)})}
})();