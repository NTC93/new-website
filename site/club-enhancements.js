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
  const mount=document.querySelector('[data-map-mount]');
  const placeholder=mount?.querySelector('.arrival-map-card');
  if(mount&&placeholder){
    const load=placeholder.querySelector('[data-load-map]');
    load?.addEventListener('click',()=>{
      const iframe=document.createElement('iframe');
      iframe.title='Karte der Tennisanlage des Neuenhagener TC 93';
      iframe.src='https://maps.google.com/maps?q='+encodeURIComponent('Neuenhagener TC 93 e.V., Hildesheimer Straße 11-13, 15366 Neuenhagen bei Berlin, Deutschland')+'&z=16&output=embed';
      iframe.loading='lazy';iframe.referrerPolicy='no-referrer';iframe.allowFullscreen=true;
      const stop=document.createElement('button');stop.type='button';stop.className='map-disable';stop.textContent='Karte deaktivieren';
      stop.addEventListener('click',()=>{mount.replaceChildren(placeholder);mount.classList.remove('map-loaded');load.focus()},{once:true});
      mount.replaceChildren(iframe,stop);mount.classList.add('map-loaded');stop.focus();
    });
  }
})();
/* Short homepage weather, using the same data source as ClubDisplay. */
(()=>{
 const root=document.querySelector('.ntc-weather');if(!root)return;
 const values=root.querySelector('[data-weather-values]'),icon=root.querySelector('[data-weather-icon]'),stamp=root.querySelector('[data-weather-time]');
 const labels={'clear-day':'Sonnig','clear-night':'Klar','partly-cloudy-day':'Teilweise bewölkt','partly-cloudy-night':'Teilweise bewölkt',cloudy:'Bewölkt',fog:'Nebel',wind:'Windig',rain:'Regen',sleet:'Schneeregen',snow:'Schnee',hail:'Hagel',thunderstorm:'Gewitter',unknown:''};
 const cloud='<path d="M17 43a11 11 0 0 1 0-22 16 16 0 0 1 30-2 12 12 0 0 1 2 24Z" fill="#e1eaf0" stroke="#7894a4" stroke-width="2.5" stroke-linejoin="round"/>';
 const sun='<g stroke="#d89c22" stroke-width="2.5" stroke-linecap="round"><circle cx="32" cy="31" r="13" fill="#f7cf62"/><path d="M32 5v7m0 38v7M6 31h7m38 0h7M13 12l5 5m28 28 5 5m0-38-5 5M18 45l-5 5"/></g>';
 const moon='<path d="M45 10a24 24 0 1 0 9 38A25 25 0 0 1 45 10Z" fill="#f4d57d" stroke="#bb9650" stroke-width="2.5"/>';
 const rain='<path d="m22 48-4 9m15-9-4 9m15-9-4 9" stroke="#408ac2" stroke-width="3" stroke-linecap="round"/>';
 const snow='<g stroke="#6b9db9" stroke-width="2.2" stroke-linecap="round"><path d="M20 47v12m-5-9 10 6m0-6-10 6M43 47v12m-5-9 10 6m0-6-10 6"/></g>';
 const fog='<path d="M10 49h43M15 56h34" stroke="#839baa" stroke-width="3" stroke-linecap="round"/>';
 const wind='<path d="M8 32h37q12 0 9-9M6 41h31q12 0 9 10M13 23h21" stroke="#7894a4" stroke-width="3" stroke-linecap="round"/>';
 const flash='<path d="m33 39-9 12h10l-4 11 15-17H34l5-6" fill="#eeb43e" stroke="#ba8627" stroke-width="1.5"/>';
 const hail='<g fill="#a8c9da" stroke="#759cb4" stroke-width="1.5"><circle cx="21" cy="53" r="3"/><circle cx="34" cy="57" r="3"/><circle cx="46" cy="51" r="3"/></g>';
 const art={'clear-day':sun,'clear-night':moon,'partly-cloudy-day':'<g transform="translate(-9 -10) scale(.8)">'+sun+'</g><g transform="translate(6 9)">'+cloud+'</g>','partly-cloudy-night':'<g transform="translate(-8 -10) scale(.75)">'+moon+'</g><g transform="translate(6 9)">'+cloud+'</g>',cloudy:cloud,fog:cloud+fog,wind, rain:cloud+rain,sleet:cloud+rain+snow,snow:cloud+snow,hail:cloud+hail,thunderstorm:cloud+flash,unknown:cloud};
 function draw(kind){icon.innerHTML='<svg viewBox="0 0 64 64" fill="none" focusable="false" aria-hidden="true">'+(Object.hasOwn(art,kind)?art[kind]:art.unknown)+'</svg>'}
 const number=new Intl.NumberFormat('de-DE',{maximumFractionDigits:0});
 const clock=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'});
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;return n};
 let busy=false;
 function unavailable(){draw('unknown');values.replaceChildren(el('span','','Wetter derzeit nicht verfügbar'));stamp.textContent='';}
 async function refresh(){
  if(busy)return;busy=true;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),30000);
  try{
   const r=await fetch('/weather-summary.php',{cache:'no-store',credentials:'omit',signal:abort.signal});
   if(!r.ok)throw Error('weather');const d=await r.json();
   if(d.version!==1||!['ok','stale'].includes(d.status)||!Number.isFinite(d.temperature)||!Number.isFinite(Date.parse(d.time)))throw Error('weather');
   const label=Object.hasOwn(labels,d.icon)?labels[d.icon]:'';
   draw(d.icon);
   values.replaceChildren(el('strong','ntc-weather-temp',number.format(d.temperature)+' °C'));
   if(label)values.append(el('span','ntc-weather-condition',label));
   if(Number.isFinite(d.wind))values.append(el('span','ntc-weather-wind','Wind '+number.format(d.wind)+' km/h'));
   stamp.textContent=(d.status==='stale'?'Älterer Stand · ':'')+(d.observed?'Messwert ':'Prognose ')+clock.format(new Date(d.time))+' Uhr';
  }catch{unavailable()}finally{clearTimeout(timer);busy=false}
 }
 refresh();setInterval(()=>{if(!document.hidden)refresh()},600000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();


/* Compact sticky navigation without changing the document's reserved height. */
(()=>{
 const header=document.querySelector('body > header');
 if(!header||!header.querySelector('.nav')||header.dataset.fixedNavReady==='true')return;
 header.dataset.fixedNavReady='true';
 const spacer=document.createElement('div');spacer.className='ntc-nav-spacer';spacer.setAttribute('aria-hidden','true');
 header.after(spacer);
 document.documentElement.classList.add('ntc-fixed-nav');
 let pending=false;
 function sync(){
  pending=false;
  const y=Math.max(0,window.scrollY||0);
  // Hysteresis prevents flicker near the threshold; do not close an open menu.
  if(y>=95)header.classList.add('ntc-nav-compact');
  else if(y<=30)header.classList.remove('ntc-nav-compact');
 }
 function queue(){if(!pending){pending=true;requestAnimationFrame(sync)}}
 window.addEventListener('scroll',queue,{passive:true});
 window.addEventListener('resize',queue,{passive:true});
 window.addEventListener('pageshow',sync);
 sync();
})();


/* Outdoor booking shortcut: calendar-based season in Europe/Berlin. */
(()=>{
 const link=document.querySelector('.quick-inner [data-summer-booking]');
 if(!link)return;
 const start=Number(link.dataset.startMonth),end=Number(link.dataset.endMonth);
 const monthFormat=new Intl.DateTimeFormat('en-GB',{month:'numeric',timeZone:'Europe/Berlin'});
 function sync(){
  const month=Number(monthFormat.format(new Date()));
  const visible=start<=end?month>=start&&month<=end:month>=start||month<=end;
  for(const item of document.querySelectorAll('[data-summer-booking]'))item.hidden=!visible;
  link.parentElement.classList.toggle('has-summer-booking',visible);
 }
 sync();
 window.addEventListener('pageshow',sync);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
 setInterval(sync,600000);
})();
