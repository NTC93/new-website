/* Shared homepage slider with editable CMS slides and native fallback. */
(()=>{
 const hero=document.querySelector('.hero .slides');if(!hero)return;
 const root=hero.closest('.hero'),pause=root.querySelector('#pause'),prev=root.querySelector('#prev'),next=root.querySelector('#next');
 const motion=matchMedia('(prefers-reduced-motion: reduce)'),saveData=!!navigator.connection?.saveData;
 const poolTemplate=hero.querySelector('template[data-hero-photo-pool]');
 const defaults=[...hero.querySelectorAll('.slide'),...Array.from(poolTemplate?.content.querySelectorAll('.slide')||[])].map((element,i)=>({slug:element.dataset.cmsSlug||'slider-'+(i+1),element,title:element.dataset.title||'',body:element.dataset.body||'',button:element.dataset.button||'Weitere Informationen',link:element.dataset.link||'/',caption:element.dataset.caption||element.getAttribute('alt')||'',position:i,rotating:element.tagName==='IMG'}));
 const dayNumber=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=k=>Number(parts.find(p=>p.type===k).value);return Math.floor(Date.UTC(part('year'),part('month')-1,part('day'))/86400000)};
 function dailySlides(items,day=dayNumber()){
  const pool=items.filter(s=>s.rotating&&s.element.tagName==='IMG'),fixed=items.filter(s=>!pool.includes(s));
  if(pool.length<=4)return [...fixed.filter(s=>s.element.tagName==='VIDEO'),...pool,...fixed.filter(s=>s.element.tagName!=='VIDEO')];
  // Fixed chronological rotation: a different window of four images each
  // Berlin day, identical on all devices and independent of page reloads.
  const start=((day*5)%pool.length+pool.length)%pool.length;
  const photos=Array.from({length:4},(_,i)=>pool[(start+i)%pool.length]);
  return [...fixed.filter(s=>s.element.tagName==='VIDEO'),...photos,...fixed.filter(s=>s.element.tagName!=='VIDEO')];
 }
 const eyebrow=root.querySelector('.hero-inner .eyebrow'),defaultEyebrow=eyebrow?.textContent||'Neuenhagener TC 93 e.V.';
 let regular=[...defaults],eventSlide=null,eventKey='',rotationDay=dayNumber(),slides=dailySlides(defaults,rotationDay),index=0,paused=motion.matches||saveData,timer,playing=null,attempt=0,manualVideo=null;
 hero.replaceChildren(...slides.map(s=>s.element));
 // Editorial crop data for reviewed team/group photos. Coordinates
 // refer to the unchanged original photograph; no layout or image file changes.
 // Each horizontal interval includes a little clearance around a visible head.
 const reviewedGroupCrops=[
  {file:'news/nk4-2026-12-29/gruppe.jpg',vertical:[.412,.62],preferredY:.58,heads:[[.04,.12],[.165,.235],[.285,.36],[.367,.43],[.42,.489],[.46,.53],[.56,.63],[.68,.754],[.806,.875],[.906,.975]]},
  {file:'1000217277.jpg',vertical:[.30,.46],heads:[[.179,.233],[.265,.314],[.337,.387],[.393,.441],[.442,.493],[.523,.576],[.610,.662],[.682,.736]]},
  {file:'IMG-20230909-WA0004.jpg',vertical:[.30,.51],heads:[[.133,.183],[.221,.268],[.267,.310],[.308,.355],[.350,.391],[.393,.435],[.436,.477],[.476,.520],[.519,.561],[.557,.601],[.598,.644],[.645,.689],[.688,.728],[.725,.770],[.770,.811],[.805,.854]]}
 ];
 const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 // On a narrow screen it may be impossible to fit the whole group into a
 // full-bleed crop. Favor a crop with complete visible heads over one that
 // cuts a head at either edge, and show as many complete heads as possible.
 function completeHeadStart(span,heads,preferred){
  const max=1-span,ideal=clamp(max*preferred,0,max);
  const candidates=[0,max,ideal];
  for(const [lo,hi] of heads)candidates.push(clamp(lo,0,max),clamp(hi,0,max),clamp(lo-span,0,max),clamp(hi-span,0,max));
  let best=ideal,bestScore=-Infinity;
  for(const start of candidates){
   const end=start+span;let full=0,partial=0;
   for(const [lo,hi] of heads){
    if(start<=lo+1e-6&&end>=hi-1e-6)full++;
    else if(end>lo+1e-6&&start<hi-1e-6)partial++;
   }
   const score=full-100*partial-Math.abs(start-ideal)*.01;
   if(score>bestScore){bestScore=score;best=start}
  }
  return best;
 }
 function positionReviewedPhoto(photo){
  if(!photo||photo.tagName!=='IMG')return;
  const src=photo.getAttribute('src')||photo.dataset.src||'';
  const review=reviewedGroupCrops.find(x=>src.split(/[?#]/)[0].endsWith(x.file));
  if(!review)return;
  const w=photo.naturalWidth,h=photo.naturalHeight,bw=photo.clientWidth,bh=photo.clientHeight;
  if(!w||!h||!bw||!bh)return;
  const ratio=bw/bh,original=w/h;
  let x=50,y=25;
  if(ratio>original){
   const span=original/ratio,max=1-span;
   const lower=Math.max(0,review.vertical[1]-span),upper=Math.min(max,review.vertical[0]);
   const start=lower<=upper?clamp(max*(review.preferredY??.28),lower,upper):clamp((review.vertical[0]+review.vertical[1]-span)/2,0,max);
   y=max>1e-6?100*start/max:50;
  }else if(ratio<original){
   const span=ratio/original,max=1-span;
   x=max>1e-6?100*completeHeadStart(span,review.heads,.5)/max:50;
  }
  photo.style.objectPosition=x.toFixed(2)+'% '+y.toFixed(2)+'%';
 }
 hero.addEventListener('load',e=>positionReviewedPhoto(e.target),true);
 window.addEventListener('resize',()=>{const el=slides[index]?.element;positionReviewedPhoto(el?.tagName==='IMG'?el:el?.querySelector('.hero-event-photo'))});
 const safe=v=>{try{if(!v)return '';const u=new URL(v,location.origin);return ['http:','https:'].includes(u.protocol)&&!['ntc93.com','www.ntc93.com'].includes(u.hostname.toLowerCase())?u.href:''}catch{return ''}};
 function media(force=false){
  const active=slides[index]?.element;
  for(const item of slides){const s=item.element;if(s.tagName==='VIDEO'&&s!==active&&!s.paused)s.pause()}
  if(active?.tagName!=='VIDEO'){
   if(playing){attempt++;playing=null}manualVideo=null;return
  }
  const allowed=!document.hidden&&(force||manualVideo===active||(!paused&&!motion.matches&&!saveData));
  if(!allowed){if(playing===active){attempt++;playing=null}if(!active.paused)active.pause();return}
  if(playing===active&&!force)return;
  const n=++attempt;playing=active;
  active.defaultMuted=true;active.muted=true;active.playsInline=true;
  active.setAttribute('muted','');active.setAttribute('playsinline','');
  if(!active.getAttribute('src')&&active.dataset.src)active.setAttribute('src',active.dataset.src);
  const rejected=()=>{if(attempt!==n)return;playing=null;manualVideo=null;paused=true;clearTimeout(timer);renderControls()};
  try{Promise.resolve(active.play()).catch(rejected)}catch{rejected()}
 }
 function show(n){
  if(!slides.length)return;
  const nextIndex=(n+slides.length)%slides.length;
  if(nextIndex!==index){manualVideo=null;attempt++;playing=null}
  index=nextIndex;
  slides.forEach((s,i)=>{s.element.classList.toggle('active',i===index);s.element.setAttribute('aria-hidden',String(i!==index))});
  const item=slides[index];
  for(const candidate of [item,slides[(index+1)%slides.length]])if(candidate?.element.tagName==='IMG'&&!candidate.element.getAttribute('src')&&candidate.element.dataset.src)candidate.element.src=candidate.element.dataset.src;
  root.classList.toggle('hero-event-active',!!item.event);
  positionReviewedPhoto(item.element.tagName==='IMG'?item.element:item.element.querySelector('.hero-event-photo'));
  if(eyebrow)eyebrow.textContent=item.event?item.kicker:defaultEyebrow;root.querySelector('#count').textContent=String(index+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0');
  root.querySelector('#photoCaption').textContent=item.caption;
  root.querySelector('#slideTitle').textContent=item.title;root.querySelector('#slideText').textContent=item.body;
  const a=root.querySelector('#slideLink'),link=safe(item.link);a.hidden=!link;if(link){a.href=link;a.textContent=item.button+' ↗'}
  renderControls();media()
 }
 function schedule(){clearTimeout(timer);media();if(slides.length>1&&!paused&&!document.hidden)timer=setTimeout(()=>{show(index+1);schedule()},slides[index]?.element.tagName==='VIDEO'?16000:slides[index]?.event?8500:6500)}
 function renderControls(){pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-pressed',String(paused));pause.setAttribute('aria-label',paused?'Animation fortsetzen':'Animation pausieren');pause.title=paused?'Animation fortsetzen':'Animation pausieren';for(const b of [prev,next])b.hidden=slides.length<=1;pause.hidden=slides.length<=1&&slides[index]?.element.tagName!=='VIDEO'}
 function state(){renderControls();schedule()}
 prev.onclick=()=>{show(index-1);schedule()};next.onclick=()=>{show(index+1);schedule()};pause.onclick=()=>{paused=!paused;manualVideo=null;if(!paused){const active=slides[index]?.element;if(active?.tagName==='VIDEO')manualVideo=active}state()};document.addEventListener('visibilitychange',schedule);
 motion.addEventListener?.('change',()=>{paused=motion.matches||saveData;manualVideo=null;state()});
 function rebuild(preferEvent=false){
  const previous=slides[index],daily=dailySlides(regular,rotationDay),fresh=eventSlide?[eventSlide,...daily]:daily;
  if(!fresh.length)return;
  for(const s of slides)if(s.element.tagName==='VIDEO'&&!s.element.paused)s.element.pause();
  attempt++;playing=null;manualVideo=null;
  slides=fresh;hero.replaceChildren(...slides.map(s=>s.element));
  const keep=slides.findIndex(s=>s.slug===previous?.slug);
  index=preferEvent&&eventSlide?0:Math.max(0,keep);
  show(index);state();
 }
 function updateEvent(value){
  const key=JSON.stringify(value||null);
  if(eventKey===key)return;
  eventKey=key;
  const previous=eventSlide?.slug;
  eventSlide=null;
  if(value&&typeof value.title==='string'&&typeof value.slug==='string'){
   const element=document.createElement('div');element.className='slide hero-event-slide';element.dataset.eventSlide=value.slug;
   // An event-specific locally hosted image is optional. Otherwise use a branded calendar graphic.
   const image=safe(value.image);
   if(image&&new URL(image).origin===location.origin){
    const im=document.createElement('img');im.className='hero-event-photo';im.src=image;im.alt='';im.decoding='async';element.append(im);
   }else{
    const art=document.createElement('div');art.className='hero-event-art';art.setAttribute('aria-hidden','true');
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 120 120');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','3');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');
    for(const [tag,attrs] of [['rect',{x:17,y:25,width:86,height:78,rx:9}],['path',{d:'M37 15v20m46-20v20M17 48h86M37 65h12m22 0h12M37 83h12m22 0h12'}]]){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);icon.append(node)}
    const date=document.createElement('span');date.textContent=value.dateLabel||'';art.append(icon,date);element.append(art);
   }
   eventSlide={slug:'automatic-event:'+value.slug,element,title:value.title,body:value.body||'',button:'Zum Termin',link:value.link,caption:'Veranstaltungen beim NTC 93',kicker:value.kicker||'Nächster Termin',event:true};
  }
  if(eventSlide||previous)rebuild(!!eventSlide&&previous!==eventSlide.slug);
 }
 function update(changes){
  if(!Array.isArray(changes)||!changes.length)return;
  const bySlug=new Map(defaults.map(x=>[x.slug,{...x}]));
  for(const entry of changes){
   if(entry.state==='archived'){bySlug.delete(entry.slug);continue}
   const d=entry.data||{},old=bySlug.get(entry.slug),image=safe(d.image),video=safe(d.video);
   let element=old?.element;
   if(video){element=document.createElement('video');element.className='slide drone-slide';element.dataset.src=video;element.preload='metadata';element.defaultMuted=true;element.muted=true;element.loop=true;element.playsInline=true;if(image)element.poster=image}
   else if(image&&(!element||element.tagName!=='IMG'||safe(element.getAttribute('src')||element.dataset.src)!==image)){element=document.createElement('img');element.className='slide';element.dataset.src=image;element.decoding='async';element.alt=d.caption||entry.title}
   if(!element)continue;
   bySlug.set(entry.slug,{slug:entry.slug,element,title:entry.title,body:d.body||'',button:d.button||'Weitere Informationen',link:d.link||'',caption:d.caption||entry.title,position:Number(entry.position)||0,rotating:!!old?.rotating});
  }
  const fresh=[...bySlug.values()].sort((a,b)=>a.position-b.position);
  if(!fresh.length)return; // never leave a broken empty homepage hero
  regular=fresh;rebuild()
 }
 function refreshDay(){const day=dayNumber();if(day!==rotationDay){rotationDay=day;rebuild()}}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay()});
 setInterval(refreshDay,60000);
 document.addEventListener('ntc-cms-slides',e=>update(e.detail));
 show(0);state();
 if(window.ntcCmsSlides)update(window.ntcCmsSlides);
 document.addEventListener('ntc-hero-event',e=>updateEvent(e.detail));
 if(window.ntcHeroEvent)updateEvent(window.ntcHeroEvent)
})();