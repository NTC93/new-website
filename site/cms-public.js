/* Published CMS content is additive until the existing website migration is complete. */
(() => {
 const path=location.pathname.replace(/\/?$/,'/');
 const $=(s,r=document)=>r.querySelector(s);
 const make=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=String(text);return x};
 const safe=(url)=>{try{if(!url)return '';const u=new URL(url,location.origin);return ['http:','https:'].includes(u.protocol)&&!['ntc93.com','www.ntc93.com'].includes(u.hostname.toLowerCase())?u.href:''}catch{return ''}};
 const img=(src,cls,alt='')=>{if(!safe(src))return null;const el=make('img',cls);el.src=safe(src);el.alt=alt;el.loading='lazy';el.decoding='async';return el};
 const date=(v)=>{if(!v)return '';const m=String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'.'+m[2]+'.'+m[1]:String(v)};
 async function items(kind){try{const r=await fetch('/admin/?public='+encodeURIComponent(kind),{credentials:'omit',cache:'no-cache'});if(!r.ok)return [];const data=await r.json();return Array.isArray(data.items)?data.items:[]}catch{return []}}
 function eventLink(item){return '/termine/detail/?slug='+encodeURIComponent(item.slug)}
 function articleLink(item){return '/redaktion/?slug='+encodeURIComponent(item.slug)}
 function paragraphs(parent,body){for(const p of String(body||'').split(/\n\s*\n/).filter(Boolean)){const el=make('p','',p);el.style.whiteSpace='pre-line';parent.append(el)}}
 function rich(parent,d){
  if(typeof d.body_html!=='string'){paragraphs(parent,d.body);return}
  const parsed=new DOMParser().parseFromString(d.body_html,'text/html');
  const allow=new Set(['P','DIV','BR','STRONG','B','EM','I','U','S','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','A','IMG','FIGURE','FIGCAPTION','HR','TABLE','THEAD','TBODY','TR','TH','TD','SPAN']);
  function visit(source,target){for(const c of source.childNodes){
   if(c.nodeType===3){target.append(document.createTextNode(c.textContent));continue}
   if(c.nodeType!==1||['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','SVG','MATH','TEMPLATE'].includes(c.tagName))continue;
   if(!allow.has(c.tagName)){visit(c,target);continue}
   const x=make(c.tagName.toLowerCase());
   if(c.tagName==='IMG'){const src=safe(c.getAttribute('src'));if(!src)continue;x.src=src;x.alt=c.getAttribute('alt')||'';x.loading='lazy';x.className='cms-inline-image'}
   if(c.tagName==='A'){const href=safe(c.getAttribute('href'));if(href)x.href=href}
   visit(c,x);target.append(x)
  }}
  visit(parsed.body,parent)
 }
 function gallery(parent,d){
  const urls=[...new Set(String(d.gallery||'').split(/\n/).map(x=>x.trim()).filter(x=>x&&x!==d.image))].filter(x=>!String(d.body_html||'').includes(x));
  const grid=make('div','cms-gallery article-gallery');for(const u of urls){const im=img(u,'cms-gallery-image','');if(im)grid.append(im)}
  if(grid.children.length){const section=make('section','cms-gallery-section');section.append(make('h2','','Bildergalerie'),grid);parent.append(section)}
 }
 async function news(){const list=await items('news');if(!list.length)return;
 if(path==='/'){const box=$('.news');if(!box)return;const rows=[...box.querySelectorAll('.newsrow')];for(const item of list.slice(0,3).reverse()){const a=make('a','newsrow');a.href=articleLink(item);const photo=img(item.data.image,'home-thumb')||make('span','home-thumb fallback','NTC');const d=make('div');d.append(make('time','',date(item.publish_at)),make('strong','',item.title));a.append(photo,d,make('span','arrow','↗'));box.insertBefore(a,box.querySelector('.newsrow'))}const all=[...box.querySelectorAll('.newsrow')];all.slice(3).forEach(n=>n.remove())}
 if(path==='/news/'){const grid=$('.archive-grid');if(!grid)return;for(const item of list.slice().reverse()){const a=make('a','archive-item');a.href=articleLink(item);const photo=img(item.data.image,'archive-img')||make('span','archive-img archive-placeholder','NTC');const copy=make('div');copy.append(make('time','',date(item.publish_at)),make('h2','',item.title),make('p','',item.data.teaser||''),make('span','archive-read','Weiterlesen →'));a.append(photo,copy);grid.prepend(a)}document.dispatchEvent(new Event('ntc-news-updated'))}
 }
 async function article(){const root=$('#cms-article');if(!root)return;const slug=new URLSearchParams(location.search).get('slug');const kind=new URLSearchParams(location.search).get('kind')==='pages'?'pages':'news';const row=(await items(kind==='pages'?'managed':'news')).find(x=>x.slug===slug&&(kind!=='pages'||x.kind==='pages'&&x.state!=='archived'));root.replaceChildren();if(!row){root.append(make('h1','','Nachricht nicht verfügbar'),make('p','','Die Meldung wurde nicht veröffentlicht oder ist nicht mehr verfügbar.'));return}
 document.title=row.title+' | NTC 93';const dateEl=make('p','article-date',date(row.publish_at));const title=make('h1','pagetitle',row.title);root.append(dateEl,title);const lead=make('p','cms-lead',row.data.teaser||'');if(row.data.teaser)root.append(lead);const photo=img(row.data.image,'cms-article-image',row.title);if(photo)root.append(photo);const body=make('div','content');rich(body,row.data);root.append(body);gallery(root,row.data)}
 async function sponsors(){const box=$('.sponsor-grid')||$('.sponsor-track');if(!box)return;const list=await items('sponsors');try{const r=await fetch('/sponsoring/feed.php',{credentials:'omit',cache:'no-cache'});if(r.ok){const feed=await r.json();if(feed.enabled&&Array.isArray(feed.partners)){for(const p of feed.partners){if(!p.logo||typeof p.name!=='string')continue;list.push({title:p.name,data:{image:p.logo,link:p.website}})}}if(feed.enabled||location.hostname==='neu.ntc93.de'){const target=$('.sponsor-head-actions')||box.parentElement;if(target&&!target.querySelector('[data-sponsoring-link]')){const a=make('a','sponsor-link','Sponsor werden →');a.href='/sponsoring/';a.dataset.sponsoringLink='true';target.append(a)}}}}catch{}for(const item of list){const image=img(item.data.image,'',item.title);if(!image)continue;if([...box.querySelectorAll('img')].some(x=>x.src===image.src))continue;const link=safe(item.data.link);const el=make(link?'a':'div','sponsor-logo');if(link)el.href=link;el.append(image);box.append(el)}}
 async function notices(){const list=await items('notices');if(!list.length)return;const main=$('main');if(!main)return;const box=make('section','cms-notices');box.setAttribute('aria-label','Aktuelle Hinweise');for(const item of list){const el=make('div','cms-notice');el.append(make('strong','',item.title));const photo=img(item.data.image,'cms-notice-image',item.title);if(photo)el.append(photo);const copy=make('div','cms-rich');rich(copy,item.data);el.append(copy);const link=safe(item.data.link);if(link){const a=make('a','','Weitere Informationen ↗');a.href=link;el.append(a)}box.append(el)}const target=$('#ntc-info-notices');if(target)target.replaceChildren(box);else main.prepend(box)}


 function initEventCalendar(target,today){
  const toolbar=$('[data-event-view-toolbar]'),panel=$('#event-month-panel'),list=$('#event-list-panel');
  if(!toolbar||!panel||!list)return null;
  const grid=$('[data-calendar-grid]',panel),title=$('[data-calendar-title]',panel),detail=$('[data-calendar-day]',panel);
  if(!grid||!title||!detail)return null;
  const civil=s=>new Date(s+'T12:00:00Z');
  const iso=d=>d.toISOString().slice(0,10);
  const valid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(civil(s).getTime())&&iso(civil(s))===s;
  const monthDate=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric',timeZone:'UTC'});
  const fullDate=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  let current=civil(today.slice(0,7)+'-01'),selected=today,items=[],mode='list';
  function update(rows){
   items=rows.filter(x=>x&&x.data&&valid(x.data.date)&&typeof x.title==='string'&&typeof x.slug==='string'&&/^[a-z0-9][a-z0-9-]{0,179}$/.test(x.slug)).map(x=>({...x,data:{...x.data,end_date:valid(x.data.end_date)&&x.data.end_date>=x.data.date?x.data.end_date:x.data.date}})).sort((a,b)=>a.data.date.localeCompare(b.data.date)||String(a.data.time||'').localeCompare(String(b.data.time||''))||a.title.localeCompare(b.title,'de'));
   if(mode==='month')render();
  }
  function matches(day){return items.filter(x=>x.data.date<=day&&x.data.end_date>=day)}
  function kind(item){const s=String(item.data.status||'').toLowerCase();return /abgesagt|cancelled|absage/.test(s)?' cancelled':/voraussichtlich|vorläufig/.test(s)?' tentative':''}
  function time(item){const d=item.data;return String(d.time||'')+(d.end_time?'–'+d.end_time:'')}
  function drawDetail(){
   detail.replaceChildren(make('h3','',fullDate.format(civil(selected))));
   const rows=matches(selected);
   if(!rows.length){detail.append(make('p','event-day-empty','Keine Vereinstermine an diesem Tag.'));return;}
   for(const item of rows){
    const row=make('div','event-day-row'+kind(item)),a=make('a','',item.title);a.href=eventLink(item);
    const d=item.data;
    const period=d.date===d.end_date?'':date(d.date)+' – '+date(d.end_date);
    row.append(a,make('span','',[period,time(item),d.venue,d.status&&d.status!=='Bestätigt'?d.status:''].filter(Boolean).join(' · ')||'Termin ansehen'));
    detail.append(row);
   }
  }
  function selectDay(day){
   selected=day;
   if(day.slice(0,7)!==iso(current).slice(0,7)){current=civil(day.slice(0,7)+'-01');render();return;}
   grid.querySelectorAll('[data-calendar-date]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.calendarDate===selected)));
   drawDetail();
  }
  function render(){
   title.textContent=monthDate.format(current);
   const start=new Date(current),offset=(start.getUTCDay()+6)%7;
   start.setUTCDate(start.getUTCDate()-offset);
   const last=new Date(current);last.setUTCMonth(last.getUTCMonth()+1,0);
   const count=Math.ceil((offset+last.getUTCDate())/7)*7;
   grid.replaceChildren();
   for(let i=0;i<count;i++){
    const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);
    const day=iso(d),outside=d.getUTCMonth()!==current.getUTCMonth(),rows=matches(day);
    const cell=make('div','event-calendar-cell'+(outside?' outside':'')+(day===today?' today':''));
    const btn=make('button','event-calendar-date',d.getUTCDate());btn.type='button';btn.dataset.calendarDate=day;
    btn.setAttribute('aria-label',fullDate.format(d)+', '+rows.length+' '+(rows.length===1?'Termin':'Termine'));
    btn.setAttribute('aria-pressed',String(day===selected));if(day===today)btn.setAttribute('aria-current','date');
    btn.addEventListener('click',()=>selectDay(day));cell.append(btn);
    const links=make('div','event-calendar-links');
    for(const item of rows){
     const a=make('a','event-calendar-entry'+kind(item),item.title);a.href=eventLink(item);
     a.title=[item.title,time(item),item.data.status].filter(Boolean).join(' · ');
     if(item.data.date===day&&time(item))a.prepend(make('small','',time(item)+' '));
     links.append(a);
    }
    cell.append(links);
    if(rows.length){const dots=make('span','event-calendar-dots',rows.length>3?'••• +':'•'.repeat(rows.length));dots.setAttribute('aria-hidden','true');cell.append(dots);}
    grid.append(cell);
   }
   drawDetail();
  }
  function move(amount){current=new Date(current);current.setUTCMonth(current.getUTCMonth()+amount);selected=iso(current);render()}
  toolbar.querySelectorAll('[data-event-view]').forEach(b=>b.addEventListener('click',()=>{
   mode=b.dataset.eventView;
   list.hidden=mode!=='list';panel.hidden=mode!=='month';
   toolbar.querySelectorAll('[data-event-view]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.eventView===mode)));
   if(mode==='month')render();
  }));
  panel.querySelectorAll('[data-calendar-step]').forEach(b=>b.addEventListener('click',()=>move(Number(b.dataset.calendarStep))));
  $('[data-calendar-today]',panel).addEventListener('click',()=>{current=civil(today.slice(0,7)+'-01');selected=today;render()});
  toolbar.hidden=false;
  // The rendered fallback is available immediately, including when the CMS cannot be reached.
  update([...target.querySelectorAll('[data-event-date]')].map(r=>({slug:new URL(r.querySelector('.club-event-title').href,location.origin).searchParams.get('slug'),title:r.querySelector('.club-event-title').textContent,data:{date:r.dataset.eventDate,end_date:r.dataset.eventEnd,venue:r.querySelector('.club-event-meta')?.textContent||'',status:r.querySelector('.club-event-status')?.textContent||''}})));
  return {update};
 }

 // Independent promotion in the hero. Use Berlin civil dates rather than UTC day boundaries.
 const heroEvent=$('[data-hero-event]');
 const berlinDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'});
 const berlinTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const dayLabel=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
 const shortDate=new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'short',timeZone:'UTC'});
 const civil=s=>new Date(s+'T12:00:00Z');
 const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(civil(s).getTime())&&civil(s).toISOString().slice(0,10)===s;
 const validTime=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(s||''));
 let heroRows=[],heroRefreshBusy=false;
 function renderHeroEvent(){
  if(!heroEvent)return;
  const now=new Date(),today=berlinDay.format(now),time=berlinTime.format(now),limit=civil(today);
  limit.setUTCDate(limit.getUTCDate()+7);const last=limit.toISOString().slice(0,10);
  const candidates=heroRows.filter(x=>x&&x.data&&validDay(x.data.date)&&typeof x.title==='string'&&x.title.trim()&&typeof x.slug==='string'&&/^[a-z0-9][a-z0-9-]{0,179}$/.test(x.slug)&&!/absag|abgesagt|entfällt|entfaellt|cancel/i.test(String(x.data.status||''))).map(x=>{
   const d=x.data,range=String(d.time||'').trim().match(/^((?:[01]\d|2[0-3]):[0-5]\d)(?:\s*[–—-]\s*((?:[01]\d|2[0-3]):[0-5]\d))?/u);
   return {...x,start:d.date,end:validDay(d.end_date)&&d.end_date>=d.date?d.end_date:d.date,startTime:range?.[1]||'',endTime:validTime(d.end_time)?d.end_time:range?.[2]||''};
  }).filter(x=>x.start<=last&&x.end>=today&&!(x.end===today&&x.endTime&&time>=x.endTime)).sort((a,b)=>a.start.localeCompare(b.start)||a.startTime.localeCompare(b.startTime)||a.title.localeCompare(b.title,'de'));
  const next=candidates[0];
  heroEvent.hidden=!next;heroEvent.closest('.hero')?.classList.toggle('has-next-event',!!next);
  if(!next){heroEvent.removeAttribute('href');return;}
  const tentative=/voraussichtlich|vorläufig/i.test(String(next.data.status||''));
  const label=next.start<today?'Laufender Termin':next.start===today?'Heute':'Nächster Termin';
  const dateText=next.start===next.end?dayLabel.format(civil(next.start)):shortDate.format(civil(next.start))+' – '+shortDate.format(civil(next.end));
  const when=next.startTime?next.startTime+(next.endTime&&next.start===next.end?'–'+next.endTime:'')+' Uhr':'';
  $('[data-hero-event-kicker]',heroEvent).textContent=label+(tentative?' · Voraussichtlich':'');
  $('[data-hero-event-title]',heroEvent).textContent=next.title;
  $('[data-hero-event-meta]',heroEvent).textContent=[dateText,when].filter(Boolean).join(' · ');
  heroEvent.href=eventLink(next);heroEvent.setAttribute('aria-label',label+': '+next.title+', '+dateText+(when?', '+when:'')+(tentative?', voraussichtlich':'')+'. Details ansehen');
 }
 function setHeroEvents(rows){if(heroEvent){heroRows=rows;renderHeroEvent()}}
 async function refreshHeroEvent(){
  if(!heroEvent||heroRefreshBusy)return;heroRefreshBusy=true;
  try{const r=await fetch('/admin/?public=events',{credentials:'omit',cache:'no-cache'});if(!r.ok)throw Error('events unavailable');const p=await r.json();if(!Array.isArray(p.items))throw Error('invalid events');setHeroEvents(p.items)}
  catch{setHeroEvents([])}finally{heroRefreshBusy=false}
 }
 if(heroEvent){
  setInterval(renderHeroEvent,60000);
  setInterval(refreshHeroEvent,300000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){renderHeroEvent();refreshHeroEvent()}});
 }
 async function events(){
  const target=$('[data-club-events]');if(!target)return;
  const compact=target.dataset.clubEvents==='compact';
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const calendar=compact?null:initEventCalendar(target,today);
  // Remove expired fallback rows even when the CMS is temporarily unavailable.
  target.querySelectorAll('[data-event-date]').forEach(x=>{if((x.dataset.eventEnd||x.dataset.eventDate)<today)x.remove()});
  try{
   const response=await fetch('/admin/?public=events',{credentials:'omit',cache:'no-cache'});
   if(!response.ok)throw Error('CMS unavailable');
   const payload=await response.json();if(!Array.isArray(payload.items))throw Error('Invalid event list');
   setHeroEvents(payload.items);
   calendar?.update(payload.items);
   const upcoming=payload.items.filter(x=>x.data&&typeof x.data.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.data.date)&&(x.data.end_date||x.data.date)>=today).sort((a,b)=>a.data.date.localeCompare(b.data.date)||String(a.data.time||'').localeCompare(String(b.data.time||'')));
   target.replaceChildren();
   for(const item of (compact?upcoming.slice(0,4):upcoming)){
    const row=make('article','club-event');row.dataset.eventDate=item.data.date;row.dataset.eventEnd=item.data.end_date||item.data.date;
    const start=item.data.date,end=item.data.end_date||start;
    const months=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
    const label=v=>v.slice(8)+'. '+months[Number(v.slice(5,7))-1];
    let dates=[label(start)],year=start.slice(0,4);
    if(end>start){
     if(end.slice(0,7)===start.slice(0,7))dates=[start.slice(8)+'.–'+end.slice(8)+'. '+months[Number(start.slice(5,7))-1]];
     else{dates=[label(start)+' –',label(end)];if(end.slice(0,4)!==year)year+='–'+end.slice(0,4)}
    }
    const dt=make('div','club-event-date'+(dates.length>1?' date-spanning':''));
    if(end===start)dt.append(make('span','event-date-weekday',new Intl.DateTimeFormat('de-DE',{weekday:'long',timeZone:'UTC'}).format(new Date(start+'T12:00:00Z'))));
    for(const text of dates)dt.append(make('strong','event-date-main',text));
    dt.append(make('span','event-date-year',year));
    const copy=make('div','club-event-copy'),heading=make('h3'),title=make('a','club-event-title',item.title);title.href=eventLink(item);heading.append(title);copy.append(heading);
    if(item.data.status&&item.data.status.toLowerCase()!=='bestätigt')copy.append(make('span','club-event-status',item.data.status));
    const time=item.data.time?(item.data.time+(item.data.end_time?'–'+item.data.end_time:'')+(item.data.time.includes('Uhr')?'':' Uhr')):'';
    const meta=[time,item.data.venue].filter(Boolean).join(' · ');
    if(meta)copy.append(make('p','club-event-meta',meta));
    if(!compact){const intro=String(item.data.body||'').trim();if(intro)copy.append(make('p','',intro.length>220?intro.slice(0,217)+'…':intro));}
    const linkEl=make('a','club-event-more','Details →');linkEl.href=eventLink(item);copy.append(linkEl);
    row.append(dt,copy);target.append(row)
   }
  }catch{setHeroEvents([]);if(calendar){try{const r=await fetch('/event-fallback.json',{cache:'no-cache'});if(r.ok){const j=await r.json();if(Array.isArray(j.items))calendar.update(j.items)}}catch{}}}
  if(!target.children.length)target.append(make('p','club-event-empty','Zurzeit sind keine weiteren Vereinstermine eingetragen.'));
 }

 async function eventDetail(){
  const root=$('#club-event-detail');if(!root)return;
  const slug=new URLSearchParams(location.search).get('slug');
  if(!slug||!/^[a-z0-9][a-z0-9-]{0,179}$/.test(slug)){root.replaceChildren(make('h1','','Termin nicht gefunden'));return}
  let list=[],fallback=false;
  try{
   const r=await fetch('/admin/?public=events',{credentials:'omit',cache:'no-store'});
   if(!r.ok)throw Error('CMS unavailable');
   const j=await r.json();if(!Array.isArray(j.items))throw Error('Invalid event list');list=j.items;
  }catch{
   try{const r=await fetch('/event-fallback.json',{cache:'no-cache'});if(!r.ok)throw Error();const j=await r.json();list=Array.isArray(j.items)?j.items:[];fallback=true}catch{}
  }
  const item=list.find(x=>x.slug===slug);root.replaceChildren();
  const back=make('a','textlink','← Alle Termine');back.href='/termine/';root.append(back);
  if(!item||!item.data){root.append(make('h1','pagetitle','Termin nicht verfügbar'),make('p','','Dieser Termin ist derzeit nicht veröffentlicht oder konnte nicht geladen werden.'));return}
  const d=item.data;document.title=item.title+' | NTC 93';
  const heading=make('div','club-event-detail-heading');heading.append(make('div','detail-kicker','Vereinstermine'),make('h1','',item.title));
  if(d.status)heading.append(make('span','club-event-status',d.status));
  root.append(heading);
  const meta=make('dl','club-event-detail-meta');
  const field=(label,value)=>{if(!value)return;const box=make('div');box.append(make('dt','',label),make('dd','',value));meta.append(box)};
  field('Datum',date(d.date)+(d.end_date&&d.end_date!==d.date?' – '+date(d.end_date):''));
  field('Uhrzeit',d.time?d.time+(d.end_time?' – '+d.end_time:'')+(d.time.includes('Uhr')?'':' Uhr'):'');
  field('Ort',d.venue);root.append(meta);
  const cover=img(d.image,'cms-article-image',item.title);if(cover)root.append(cover);
  if(d.body||d.body_html){const body=make('div','content club-event-detail-body');rich(body,d);root.append(body)}gallery(root,d);
  if(fallback)root.append(make('p','club-event-foot','Aktuell wird der zuletzt mit der Website veröffentlichte Terminstand angezeigt.'));
  const url=safe(d.link);
  if(url){
   const u=new URL(url,location.origin);
   if(u.pathname!=='/termine/detail/'||u.origin!==location.origin){
    const actions=make('div','club-event-detail-actions'),a=make('a','detail-action','Weitere Informationen / Ausschreibung →');
    a.href=url;
    if(!['ntc93.de','www.ntc93.de','neu.ntc93.de',location.hostname].includes(u.hostname.toLowerCase())){a.target='_blank';a.rel='noopener noreferrer';a.textContent='Weitere Informationen / Ausschreibung ↗'}
    actions.append(a);root.append(actions);
   }
  }
 }
 // Managed changes update the corresponding original content rather than
 // creating duplicate articles. Unedited imports keep their native layout.
 const pathOf=value=>{if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value,location.origin);return u.origin===location.origin?u.pathname.replace(/\/?$/,'/'):''}catch{return ''}};
 const matchesLink=(a,value)=>value&&safe(a.getAttribute('href'))===safe(value);
 function managedBody(item,heading=true){
  const block=make('section','cms-managed-content content');
  if(heading)block.append(make('h2','',item.title));
  if(item.data.intro)block.append(make('p','cms-lead',item.data.intro));
  const cover=img(item.data.image,'cms-article-image',item.title);if(cover)block.append(cover);
  rich(block,item.data);gallery(block,item.data);
  const target=safe(item.data.link);if(target){const a=make('a','detail-action','Weitere Informationen ↗');a.href=target;block.append(a)}
  return block
 }
 // Old manually edited CMS content must not reintroduce the legacy typo.
 function fixFundingSpelling(value){return value.replace(/[Ff]örderngskonzept/g,m=>(m[0]==='F'?'F':'f')+'örderungskonzept')}
 function fixFundingText(){
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
  while(n=walker.nextNode()){if(!n.parentElement?.closest('script,style,textarea'))n.nodeValue=fixFundingSpelling(n.nodeValue)}
  document.title=fixFundingSpelling(document.title);
 }
 async function managed(){
  const list=await items('managed');if(!list.length)return;
  const main=$('main');
  for(const item of list){
   const d=item.data||{},archived=item.state==='archived',sourcePath=pathOf(d.source_path||d.path||'');
   if(item.kind==='news'&&d.source_path){
    if(path===sourcePath&&main){
     if(archived){main.replaceChildren(make('h1','pagetitle','Meldung nicht verfügbar'));continue}
     const heading=$('.article-heading',main),reading=$('.article-reading',main);
     if(heading){const h=$('h1',heading);if(h)h.textContent=item.title}
     if(reading)reading.replaceChildren(managedBody(item,false));
     document.title=item.title+' | NTC 93';
    }
    for(const a of document.querySelectorAll('.newsrow,.archive-item')){
     if(pathOf(a.getAttribute('href'))!==sourcePath)continue;
     if(archived){a.remove();continue}
     const title=a.querySelector('h2,strong');if(title)title.textContent=item.title;
     const p=a.querySelector('p');if(p)p.textContent=d.teaser||'';
     if(d.image){const photo=img(d.image,a.classList.contains('newsrow')?'home-thumb':'archive-img',item.title);const old=a.querySelector('img,.home-thumb,.archive-img');if(photo&&old)old.replaceWith(photo)}
    }
   }
   if(item.kind==='pages'&&d.source_path&&sourcePath===path&&main){
    const special=path==='/'||['/ntc-informationen/','/news/','/termine/','/matchcenter/','/anfahrt/','/sponsoren/','/vorstand/','/trainer/','/mannschaften/','/damen/','/herren/','/seniorinnen/','/senioren/','/jugendteams/','/mixed-doppel/','/termine/detail/','/redaktion/'].includes(path)||path.startsWith('/mannschaften/team/');
    if(special){if(!archived)main.append(managedBody(item));continue}
    const crumbs=main.querySelector('.breadcrumbs');
    if(archived){main.replaceChildren(make('h1','pagetitle','Seite nicht verfügbar'));continue}
    const title=make('h1','pagetitle',item.title);main.replaceChildren();if(crumbs)main.append(crumbs);main.append(title,managedBody(item,false));document.title=item.title+' | NTC 93';
    const meta=$('meta[name=description]');if(meta&&d.seo)meta.content=d.seo;
   }
   if(item.kind==='sponsors'){
    for(const tile of document.querySelectorAll('.sponsor-grid .sponsor-logo,.sponsor-track .sponsor-logo')){
     const old=tile.querySelector('img');
     if(!old||!(d.original_image&&safe(old.getAttribute('src'))===safe(d.original_image)||old.alt===(d.original_title||item.title)))continue;
     if(archived){tile.remove();continue}
     const photo=img(d.image,'',item.title);if(photo)old.replaceWith(photo);
     const href=safe(d.link);
     if(href){if(tile.tagName==='A')tile.href=href;else{const a=make('a','sponsor-logo');a.href=href;while(tile.firstChild)a.append(tile.firstChild);tile.replaceWith(a)}}
     else if(tile.tagName==='A'){const div=make('div','sponsor-logo');while(tile.firstChild)div.append(tile.firstChild);tile.replaceWith(div)}
    }
   }
   if(item.kind==='people'&&main&&(sourcePath?path===sourcePath:path===(/trainer/i.test(d.category||'')?'/trainer/':'/vorstand/'))){
    const existing=[...main.querySelectorAll('.person')].find(x=>x.querySelector('h3')?.textContent.trim()===(d.original_title||item.title));
    if(archived){existing?.remove();continue}
    const card=make('div','person'),photo=img(d.image,'',item.title),copy=make('div');if(photo)card.append(photo);
    copy.append(make('h3','',item.title));if(d.role)copy.append(make('p','',d.role));rich(copy,d);
    if(d.email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)){const a=make('a','',d.email);a.href='mailto:'+d.email;copy.append(a)}
    card.append(copy);if(existing)existing.replaceWith(card);else main.append(card)
   }
   if(item.kind==='documents'&&main&&(sourcePath?sourcePath===path:path==='/mitglieder/')){
    const prior=[...main.querySelectorAll('a[href]')].filter(a=>matchesLink(a,d.original_link||d.link));
    if(archived){prior.forEach(a=>a.remove());continue}
    const href=safe(d.link);if(!href)continue;
    if(prior.length)prior.forEach(a=>{a.href=href;a.textContent=item.title});else{const section=make('section','cms-managed-content');const a=make('a','detail-action',item.title+' ↗');a.href=href;section.append(a);rich(section,d);main.append(section)}
   }
   if(item.kind==='teams'&&main&&sourcePath&&sourcePath===path&&!archived)main.append(managedBody(item));
   if(item.kind==='menus'){
    const nav=$('#nav');if(!nav)continue;
    const anchors=[...nav.querySelectorAll('a[href]')];
    const old=anchors.find(a=>a.textContent.trim()===(d.original_title||item.title)&&(!d.original_link||matchesLink(a,d.original_link)))||anchors.find(a=>matchesLink(a,d.original_link||d.link)&&a.textContent.trim()===item.title);
    if(archived){old?.remove();continue}
    const href=safe(d.link);if(!href)continue;
    const group=[...nav.querySelectorAll('.nav-group')].find(g=>g.querySelector('.nav-trigger')?.textContent.trim()===d.category);
    const target=group?.querySelector('.nav-dropdown')||nav;
    const a=old||make('a','');a.href=href;a.textContent=item.title;
    if(!old||d.category!==d.original_category)target.append(a);
   }
   if(item.kind==='settings'&&!archived){
    if(item.slug==='vereinsname'&&d.body){const name=$('footer .foot strong');if(name)name.textContent=d.body;const brand=$('header .brand small');if(brand)brand.textContent=d.body}
    if(item.slug==='anschrift'&&d.body){const address=$('.foot-address-link');if(address)address.textContent=d.body}
    if(item.slug==='platzbuchung'&&safe(d.link)){const a=$('header .booking');if(a)a.href=safe(d.link)}
   }
  }
  fixFundingText();
  document.dispatchEvent(new Event('ntc-news-updated'));
  document.dispatchEvent(new CustomEvent('ntc-cms-slides',{detail:list.filter(x=>x.kind==='slides')}));
 }
 if(path==='/termine/detail/')eventDetail();
 if(path==='/redaktion/')article();if(path==='/'||path==='/ntc-informationen/')notices();if(path==='/'||path==='/termine/')events();Promise.all([path==='/'||path==='/news/'?news():null,path==='/'||path==='/sponsoren/'?sponsors():null]).finally(managed);
})();