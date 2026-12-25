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
  // Photos must keep their entire original frame. Do not apply this layout to the fixed drone or the calendar illustration.
  root.classList.toggle('hero-photo-safe',item.element.tagName==='IMG'||!!item.element.querySelector('.hero-event-photo'));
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