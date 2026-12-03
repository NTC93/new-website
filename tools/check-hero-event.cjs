const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('site/index.html','utf8'),script=fs.readFileSync('site/cms-public.js','utf8');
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
  v.setInterval=()=>0;
  v.fetch=async url=>({ok:rows!==null,json:async()=>({items:String(url).includes('public=events')?(rows||[]):[]})});
  v.eval(script);await new Promise(r=>setTimeout(r,35));
  const card=d.querySelector('[data-hero-event]');assert(card&&card.closest('.hero'));
  assert.equal(card.hidden,!expected,now);assert.equal(card.closest('.hero').classList.contains('has-next-event'),!!expected);
  if(expected){assert.equal(card.querySelector('[data-hero-event-title]').textContent,expected);assert.equal(new URL(card.href).searchParams.get('slug'),expected.toLowerCase());if(expected==='Arbeitseinsatz')assert(card.textContent.includes('Voraussichtlich'))}
  else assert(!card.hasAttribute('href'));
  dom.window.close();
 }console.log('Hero event: Berlin midnight, seven-day window, end time, cancellation, multi-day, tentative, empty and unavailable feeds verified');
})().catch(e=>{console.error(e);process.exitCode=1});
