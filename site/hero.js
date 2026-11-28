/* Shared homepage slider with editable CMS slides and native fallback. */
(()=>{
 const hero=document.querySelector('.hero .slides');if(!hero)return;
 const root=hero.closest('.hero'),pause=root.querySelector('#pause'),prev=root.querySelector('#prev'),next=root.querySelector('#next');
 const motion=matchMedia('(prefers-reduced-motion: reduce)'),saveData=!!navigator.connection?.saveData;
 const defaults=[...hero.querySelectorAll('.slide')].map((element,i)=>({slug:element.dataset.cmsSlug||'slider-'+(i+1),element,title:element.dataset.title||'',body:element.dataset.body||'',button:element.dataset.button||'Weitere Informationen',link:element.dataset.link||'/',caption:element.dataset.caption||element.getAttribute('alt')||'',position:i}));
 let slides=[...defaults],index=0,paused=motion.matches,timer;
 const safe=v=>{try{if(!v)return '';const u=new URL(v,location.origin);return ['http:','https:'].includes(u.protocol)&&!['ntc93.com','www.ntc93.com'].includes(u.hostname.toLowerCase())?u.href:''}catch{return ''}};
 function media(){for(const item of slides){const s=item.element;if(s.tagName!=='VIDEO')continue;s.pause();if(item===slides[index]&&!paused&&!document.hidden&&!saveData&&!motion.matches){s.muted=true;s.playsInline=true;if(!s.src&&s.dataset.src)s.src=s.dataset.src;s.play().catch(()=>{})}}}
 function show(n){
  if(!slides.length)return;
  index=(n+slides.length)%slides.length;
  slides.forEach((s,i)=>{s.element.classList.toggle('active',i===index);s.element.setAttribute('aria-hidden',String(i!==index))});
  const item=slides[index];root.querySelector('#count').textContent=String(index+1).padStart(2,'0')+' / '+String(slides.length).padStart(2,'0');
  root.querySelector('#photoCaption').textContent=item.caption;
  root.querySelector('#slideTitle').textContent=item.title;root.querySelector('#slideText').textContent=item.body;
  const a=root.querySelector('#slideLink'),link=safe(item.link);a.hidden=!link;if(link){a.href=link;a.textContent=item.button+' ↗'}
  media()
 }
 function schedule(){clearTimeout(timer);media();if(slides.length>1&&!paused&&!document.hidden)timer=setTimeout(()=>{show(index+1);schedule()},slides[index]?.element.tagName==='VIDEO'?16000:6500)}
 function state(){pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-pressed',String(paused));pause.setAttribute('aria-label',paused?'Bildwechsel fortsetzen':'Bildwechsel pausieren');for(const b of [pause,prev,next])b.hidden=slides.length<=1;schedule()}
 prev.onclick=()=>{show(index-1);schedule()};next.onclick=()=>{show(index+1);schedule()};pause.onclick=()=>{paused=!paused;state()};document.addEventListener('visibilitychange',schedule);
 motion.addEventListener?.('change',()=>{paused=motion.matches;state()});
 function update(changes){
  if(!Array.isArray(changes)||!changes.length)return;
  const bySlug=new Map(defaults.map(x=>[x.slug,{...x}]));
  for(const entry of changes){
   if(entry.state==='archived'){bySlug.delete(entry.slug);continue}
   const d=entry.data||{},old=bySlug.get(entry.slug),image=safe(d.image),video=safe(d.video);
   let element=old?.element;
   if(video){element=document.createElement('video');element.className='slide drone-slide';element.dataset.src=video;element.preload='none';element.muted=true;element.loop=true;element.playsInline=true;if(image)element.poster=image}
   else if(image){element=document.createElement('img');element.className='slide';element.src=image;element.alt=d.caption||entry.title}
   if(!element)continue;
   bySlug.set(entry.slug,{slug:entry.slug,element,title:entry.title,body:d.body||'',button:d.button||'Weitere Informationen',link:d.link||'',caption:d.caption||entry.title,position:Number(entry.position)||0});
  }
  const fresh=[...bySlug.values()].sort((a,b)=>a.position-b.position);
  if(!fresh.length)return; // never leave a broken empty homepage hero
  for(const s of slides)if(s.element.tagName==='VIDEO')s.element.pause();
  slides=fresh;hero.replaceChildren(...slides.map(s=>s.element));show(0);state()
 }
 document.addEventListener('ntc-cms-slides',e=>update(e.detail));
 const first=motion.matches||saveData?slides.findIndex(s=>s.element.tagName!=='VIDEO'):0;
 show(Math.max(0,first));state();
 if(window.ntcCmsSlides)update(window.ntcCmsSlides)
})();