const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync('site/hero.js','utf8');
async function test(reduced,blocked){
 const dom=new JSDOM('<section class="hero"><div class="slides"><video class="slide active" data-src="/media/drone.mp4" poster="/media/poster.jpg"></video><img class="slide"></div><div class="hero-controls"><span id="count"></span><button id="prev"></button><button id="next"></button><button id="pause"></button></div><div id="photoCaption"></div><h1 id="slideTitle"></h1><p id="slideText"></p><a id="slideLink"></a></section>',{url:'https://neu.ntc93.de/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,video=w.document.querySelector('video');let playing=false,plays=0,pauses=0;
 w.matchMedia=()=>({matches:reduced,addEventListener(){}});
 Object.defineProperty(video,'paused',{get:()=>!playing});
 video.play=()=>{plays++;if(blocked&&plays===1)return Promise.reject(Error('autoplay blocked'));playing=true;return Promise.resolve()};
 video.pause=()=>{pauses++;playing=false};
 w.setTimeout=()=>1;w.clearTimeout=()=>{};
 w.eval(script);
 // Allow the cross-realm play() promise rejection to settle before user interaction.
 await new Promise(resolve=>setImmediate(resolve));
 assert(video.classList.contains('active'),'Drone is first even with reduced motion');
 const play=w.document.querySelector('#pause');assert(!play.hidden);assert.equal(w.document.querySelectorAll('.hero-controls button').length,3);
 if(reduced){assert.equal(plays,0);play.click();assert.equal(plays,1)}
 else if(blocked){assert.equal(plays,1);assert.equal(play.textContent,'▶');assert.equal(play.getAttribute('aria-pressed'),'true');play.click();assert.equal(plays,2)}
 else{assert.equal(plays,1);assert.equal(pauses,0);assert(playing)}
 assert(video.muted&&video.playsInline&&video.getAttribute('src')==='/media/drone.mp4');
 assert.equal(play.textContent,'Ⅱ');play.click();assert(!playing);assert.equal(play.textContent,'▶');play.click();assert(playing);
 w.document.querySelector('#next').click();assert(!play.hidden);assert(!playing);
 dom.window.close();
}
(async()=>{await test(false,false);await test(true,false);await test(false,true);console.log('Drone header playback verified: automatic, reduced-motion manual start, autoplay refusal recovery and slide switch')})().catch(e=>{console.error(e);process.exitCode=1});


// Berlin midnight rotation, stable same-day selection and full pool coverage.
function rotationAt(when){
 const pics=Array.from({length:12},(_,i)=>'<img class="slide" data-cms-slug="photo-'+i+'" src="/media/photo-'+i+'.jpg">');
 const dom=new JSDOM('<section class="hero"><div class="slides"><video class="slide active" data-cms-slug="drone"></video>'+pics.slice(0,4).join('')+'<template data-hero-photo-pool>'+pics.slice(4).join('')+'</template></div><div class="hero-controls"><span id="count"></span><button id="prev"></button><button id="next"></button><button id="pause"></button></div><div id="photoCaption"></div><h1 id="slideTitle"></h1><p id="slideText"></p><a id="slideLink"></a></section>',{url:'https://neu.ntc93.de/',runScripts:'outside-only'});
 const w=dom.window,Native=w.Date;
 w.Date=class extends Native{constructor(...a){super(...(a.length?a:[when]))}};
 w.matchMedia=()=>({matches:true,addEventListener(){}});w.setInterval=()=>0;
 w.eval(script);
 const slides=[...w.document.querySelectorAll('.hero .slide')];
 assert.equal(slides.length,5);assert.equal(slides[0].dataset.cmsSlug,'drone');
 assert(slides[0].classList.contains('active'));
 const keys=slides.slice(1).map(s=>s.dataset.cmsSlug);
 assert.equal(new Set(keys).size,4);w.close();return keys;
}
const before=rotationAt('2026-12-15T22:59:00Z');
assert.deepEqual(before,rotationAt('2026-12-15T09:00:00Z'));
assert.notDeepEqual(before,rotationAt('2026-12-15T23:00:00Z'));
const seen=new Set();
for(let i=1;i<=12;i++)for(const p of rotationAt('2026-12-'+String(i).padStart(2,'0')+'T12:00:00Z'))seen.add(p);
assert.equal(seen.size,12);
console.log('Daily hero pool verified: Berlin midnight, four unique photos, full rotation, fixed drone');
