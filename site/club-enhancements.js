/* Accessible sponsor carousel and consent-based map. */
(() => {
  // Back to top: tennis-ball control, shared by every public page.
  if(!document.querySelector('.ntc-back-top')){
    const button=document.createElement('button');
    button.type='button';
    button.className='ntc-back-top';
    button.setAttribute('aria-label','Nach oben');
    button.title='Nach oben';
    button.tabIndex=-1;
    button.setAttribute('aria-hidden','true');
    button.innerHTML='<svg class="ntc-top-ball" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="22.5" fill="#e5d94b"/><path d="M8 8c14 8 14 24 0 32M40 8c-14 8-14 24 0 32" fill="none" stroke="#fffde8" stroke-width="2.6" stroke-linecap="round"/><circle cx="24" cy="24" r="22.5" fill="none" stroke="#fffde8" stroke-opacity=".5" stroke-width="1"/></svg><svg class="ntc-top-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5m-6 6 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    document.body.append(button);
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let ticking=false;
    const sync=()=>{
      ticking=false;
      const scrollable=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
      // Short information pages must not require more scrolling than is possible.
      const threshold=Math.min(120,Math.max(1,scrollable*.25));
      const visible=scrollable>0&&window.scrollY>=threshold;
      button.classList.toggle('is-visible',visible);
      button.tabIndex=visible?0:-1;
      button.setAttribute('aria-hidden',String(!visible));
      if(!visible){button.classList.remove('is-launching');if(document.activeElement===button){const target=document.querySelector('header .brand')||document.querySelector('header a')||document.querySelector('main');if(target){if(!target.matches('a,button,[tabindex]'))target.tabIndex=-1;target.focus({preventScroll:true})}}}
    };
    const onScroll=()=>{if(!ticking){ticking=true;requestAnimationFrame(sync)}};
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll,{passive:true});
    window.addEventListener('pageshow',onScroll);
    button.addEventListener('click',()=>{
      if(!motion.matches){button.classList.remove('is-launching');void button.offsetWidth;button.classList.add('is-launching')}
      window.scrollTo({top:0,behavior:motion.matches?'instant':'smooth'});
    });
    button.addEventListener('animationend',e=>{if(e.animationName==='ntc-ball-launch')button.classList.remove('is-launching')});
    sync();
  }
  const track=document.querySelector('.sponsor-band .sponsor-track');
  if(track){
    const pause=document.querySelector('[data-sponsor-pause]');
    const prev=document.querySelector('[data-sponsor-prev]');
    const next=document.querySelector('[data-sponsor-next]');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let stopped=reduced.matches, hovering=false, focused=false, pressed=false, visible=true;
    let direction=1,last=0,fraction=track.scrollLeft,resumeAt=0, edgeUntil=0,ignoreScrollUntil=0;
    track.classList.add('sponsor-auto');
    function overflow(){return track.scrollWidth-track.clientWidth>3}
    function update(){
      const available=overflow();
      for(const b of [pause,prev,next])if(b)b.hidden=!available;
      if(pause){pause.textContent=stopped?'▶':'Ⅱ';pause.setAttribute('aria-label',stopped?'Automatischen Logowechsel starten':'Automatischen Logowechsel pausieren');pause.setAttribute('aria-pressed',String(stopped));}
    }
    function defer(){resumeAt=performance.now()+2400;fraction=track.scrollLeft;edgeUntil=0}
    track.addEventListener('pointerenter',()=>hovering=true);
    track.addEventListener('pointerleave',()=>{hovering=false;defer()});
    track.addEventListener('focusin',()=>focused=true);
    track.addEventListener('focusout',e=>{if(!track.contains(e.relatedTarget)){focused=false;defer()}});
    track.addEventListener('pointerdown',()=>{pressed=true;defer()},{passive:true});
    window.addEventListener('pointerup',()=>{pressed=false;defer()},{passive:true});
    window.addEventListener('pointercancel',()=>{pressed=false;defer()},{passive:true});
    track.addEventListener('wheel',defer,{passive:true});
    if(pause)pause.addEventListener('click',()=>{stopped=!stopped;defer();resumeAt=0;update()});
    for(const [b,d] of [[prev,-1],[next,1]])if(b)b.addEventListener('click',()=>{defer();track.scrollBy({left:d*Math.max(120,track.clientWidth*.55),behavior:reduced.matches?'auto':'smooth'});direction=d;resumeAt=performance.now()+3000});
    reduced.addEventListener('change',()=>{stopped=reduced.matches;update()});
    if('ResizeObserver'in window)new ResizeObserver(()=>{fraction=track.scrollLeft;update()}).observe(track);
    new MutationObserver(()=>{fraction=track.scrollLeft;update()}).observe(track,{childList:true});
    if('IntersectionObserver'in window)new IntersectionObserver(es=>{visible=es[0].isIntersecting;fraction=track.scrollLeft},{threshold:0.01}).observe(track);
    function frame(t){
      const dt=Math.min(50,t-(last||t));last=t;
      const max=Math.max(0,track.scrollWidth-track.clientWidth);
      if(!stopped&&!hovering&&!focused&&!pressed&&visible&&!document.hidden&&max>3&&t>=resumeAt&&t>=edgeUntil){
        // Native scroll preserves manual swiping, real links and keyboard navigation.
        fraction=Math.max(0,Math.min(max,fraction+direction*dt*.026));
        ignoreScrollUntil=t+80;track.scrollLeft=Math.round(fraction);
        if(fraction>=max||fraction<=0){direction=fraction>=max?-1:1;edgeUntil=t+900}
      }else if(t<resumeAt||hovering||focused||pressed||stopped||!visible){fraction=track.scrollLeft}
      requestAnimationFrame(frame);
    }
    track.addEventListener('scroll',()=>{if(performance.now()>ignoreScrollUntil){fraction=track.scrollLeft;resumeAt=performance.now()+1700}},{passive:true});
    update();requestAnimationFrame(frame);
  }
  const load=document.querySelector('[data-load-map]');
  if(load)load.addEventListener('click',()=>{
    const mount=document.querySelector('[data-map-mount]');
    if(!mount)return;
    const iframe=document.createElement('iframe');
    iframe.title='Karte der Tennisanlage des Neuenhagener TC 93';
    iframe.src='https://maps.google.com/maps?q='+encodeURIComponent('Neuenhagener TC 93 e.V., Hildesheimer Straße 11-13, 15366 Neuenhagen bei Berlin, Deutschland')+'&z=16&output=embed';
    iframe.loading='lazy';iframe.referrerPolicy='no-referrer';iframe.allowFullscreen=true;
    mount.replaceChildren(iframe);
    mount.classList.add('map-loaded');
  },{once:true});
})();
/* Short homepage weather, using the same data source as ClubDisplay. */
(()=>{
 const root=document.querySelector('.ntc-weather');if(!root)return;
 const values=root.querySelector('[data-weather-values]'),icon=root.querySelector('[data-weather-icon]'),stamp=root.querySelector('[data-weather-time]');
 const kinds={'clear-day':['☀','Sonnig'],'clear-night':['☾','Klar'],'partly-cloudy-day':['⛅','Teilweise bewölkt'],'partly-cloudy-night':['☁','Teilweise bewölkt'],cloudy:['☁','Bewölkt'],fog:['≋','Nebel'],wind:['≋','Windig'],rain:['☂','Regen'],sleet:['❄','Schneeregen'],snow:['❄','Schnee'],hail:['❄','Hagel'],thunderstorm:['ϟ','Gewitter'],unknown:['☁','']};
 const number=new Intl.NumberFormat('de-DE',{maximumFractionDigits:0});
 const clock=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'});
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;return n};
 let busy=false;
 function unavailable(){icon.textContent='☁';values.replaceChildren(el('span','','Wetter derzeit nicht verfügbar'));stamp.textContent='';}
 async function refresh(){
  if(busy)return;busy=true;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),30000);
  try{
   const r=await fetch('/weather-summary.php',{cache:'no-store',credentials:'omit',signal:abort.signal});
   if(!r.ok)throw Error('weather');const d=await r.json();
   if(d.version!==1||!['ok','stale'].includes(d.status)||!Number.isFinite(d.temperature)||!Number.isFinite(Date.parse(d.time)))throw Error('weather');
   const [symbol,label]=kinds[d.icon]||kinds.unknown;
   icon.textContent=symbol;
   values.replaceChildren(el('strong','ntc-weather-temp',number.format(d.temperature)+' °C'));
   if(label)values.append(el('span','ntc-weather-condition',label));
   if(Number.isFinite(d.wind))values.append(el('span','ntc-weather-wind','Wind '+number.format(d.wind)+' km/h'));
   stamp.textContent=(d.status==='stale'?'Älterer Stand · ':'')+(d.observed?'Messwert ':'Prognose ')+clock.format(new Date(d.time))+' Uhr · DWD / Bright Sky';
  }catch{unavailable()}finally{clearTimeout(timer);busy=false}
 }
 refresh();setInterval(()=>{if(!document.hidden)refresh()},600000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();
