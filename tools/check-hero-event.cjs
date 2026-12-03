const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('site/index.html','utf8'),script=fs.readFileSync('site/cms-public.js','utf8'),slider=fs.readFileSync('site/hero.js','utf8');
const item=(slug,date,more={})=>({slug:slug.toLowerCase(),title:slug,data:{date,...more}});
(async()=>{
 const events=[item('Brunch','2026-12-06',{time:'11:00–15:00',status:'Bestätigt'}),item('Absage','2026-12-07',{status:'Abgesagt'}),item('Arbeitseinsatz','2026-12-19',{status:'Voraussichtlich'})];
 for(const [now,rows,expected] of [
 ['2026-11-28T22:59:00Z',events,null],
 ['2026-11-28T23:00:00Z',events,'Brunch'],
 ['2026-12-03T17:31:00Z',events,'Brunch'],
 ['2026-12-06T13:59:00Z',events,'Brunch'],
 ['2026-12-06T14:00:00Z',events,null],
 ['2026-12-12T12:00:00Z',events,'Arbeitseinsatz'],
 ['2026-12-03T12:00:00Z',[item('Mehrtag','2026-12-01',{end_date:'2026-12-04'})],'Mehrtag'],
 ['2026-12-03T12:00:00Z',[],null],
 ['2026-12-03T12:00:00Z',null,null]
 ]){
  const dom=new JSDOM(html,{url:'https://neu.ntc93.de/',runScripts:'outside-only'});
  const v=dom.window,d=v.document,Native=v.Date;v.Date=class extends Native{constructor(...a){super(...(a.length?a:[now]))}};
  v.setInterval=()=>0;v.matchMedia=()=>({matches:true,addEventListener(){}});
  v.fetch=async url=>({ok:rows!==null,json:async()=>({items:String(url).includes('public=events')?(rows||[]):[]})});
  const original=d.querySelectorAll('.hero .slide').length;
  v.eval(slider);v.eval(script);await new Promise(r=>setTimeout(r,35));
  assert(!d.querySelector('.hero-next-event'),'No separate card');
  const slide=d.querySelector('[data-event-slide]');
  assert.equal(!!slide,!!expected,now);assert.equal(d.querySelectorAll('.hero .slide').length,original+(expected?1:0));
  if(expected){
   assert(slide.classList.contains('active'));assert.equal(d.querySelector('#slideTitle').textContent,expected);
   assert.equal(new URL(d.querySelector('#slideLink').href).searchParams.get('slug'),expected.toLowerCase());
   if(expected==='Arbeitseinsatz')assert(d.querySelector('.hero-inner .eyebrow').textContent.includes('Voraussichtlich'));
   d.querySelector('#next').click();assert(!slide.classList.contains('active'));
   d.querySelector('#prev').click();assert(slide.classList.contains('active'));
   // CMS slide edits must not delete the automatic event slide.
   d.dispatchEvent(new v.CustomEvent('ntc-cms-slides',{detail:[{slug:'new-cms',title:'CMS',position:99,data:{image:'/media/test.jpg'}}]}));
   assert(d.querySelector('[data-event-slide]')===slide&&slide.classList.contains('active'));
   d.dispatchEvent(new v.CustomEvent('ntc-hero-event',{detail:null}));
   assert(!d.querySelector('[data-event-slide]'));assert(!d.querySelector('.hero').classList.contains('hero-event-active'));
   assert.equal(d.querySelectorAll('.hero .slide').length,original+1);
  }
  dom.window.close();
 }console.log('Hero event: Berlin midnight, seven-day window, end time, cancellation, multi-day, tentative, empty and unavailable feeds verified');
})().catch(e=>{console.error(e);process.exitCode=1});
