/* Check the actual Matchcenter script with fixed Berlin-local match times. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync('site/matchcenter.js','utf8');
async function main(){
 const date='2026-11-28';
 const matches=Array.from({length:7},(_,i)=>({date,time:'10:00',start_at:date+'T10:00:00+01:00',team:'Test '+i,opponent:'Gast '+i,home:true,score:null,league:'Test'}));
 matches.push({date,time:'17:00',start_at:date+'T17:00:00+01:00',team:'Später',opponent:'Gast',home:true,score:null});
 matches.push({date,time:'10:00',start_at:date+'T10:00:00+01:00',team:'Mit Ergebnis',opponent:'Gast',home:false,score:[4,2],result_first_seen:'2026-11-26T15:01:00+01:00'});
 for(let i=0;i<8;i++)matches.push({date:'2026-11-27',time:'10:00',start_at:'2026-11-27T10:00:00+01:00',team:'Ergebnis '+i,opponent:'Gast',home:true,score:[4,2],league:'Test'});
 const dom=new JSDOM('<div data-matchcenter="home"><div><h3>Termine</h3><div data-fixtures></div></div><div data-results></div></div>',{url:'https://neu.ntc93.de/',runScripts:'outside-only'});
 const w=dom.window;
 let now=Date.parse(date+'T15:00:00+01:00');
 const RealDate=w.Date;
 w.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}};
 w.AbortSignal=globalThis.AbortSignal;
 w.fetch=async()=>({ok:true,json:async()=>({matches,updated:new Date().toISOString()})});
 const timers=[];w.setInterval=(cb,ms)=>{timers.push({cb,ms});return 1};
 try{
  w.eval(script);
  await new Promise(resolve=>setTimeout(resolve,30));
  const fixtures=w.document.querySelector('[data-fixtures]'),results=w.document.querySelector('[data-results]');
  assert.equal(fixtures.querySelectorAll('.match-running').length,7,'All running matches must be displayed');
  assert.equal(fixtures.querySelectorAll('.match-row').length,7,'Left column expands to seven');
  assert.equal(results.querySelectorAll('.match-row').length,7,'Right column expands to seven when results exist');
  assert.equal(w.document.querySelector('[data-live-fixtures]'),null,'No separate live section');
  assert(fixtures.querySelector('.match-running .match-status').textContent==='Laufend','Compact live label');
  assert.equal(results.querySelectorAll('.match-new-tag').length,1,'New score marked even before six-hour match duration ends');
  assert(results.querySelector('.match-new-tag').closest('.match-row').textContent.includes('Mit Ergebnis'));
  now=Date.parse(date+'T15:01:00+01:00');
  const expiry=timers.find(t=>t.ms===15000);assert(expiry);expiry.cb();
  assert.equal(results.querySelectorAll('.match-new-tag').length,0,'NEW label disappears at exactly 48 hours without page reload');
  now=Date.parse(date+'T16:00:00+01:00');
  const clock=timers.find(t=>t.ms===15000);assert(clock);clock.cb();
  assert.equal(fixtures.querySelectorAll('.match-running').length,0,'Live status disappears at six-hour boundary');
  assert.equal(results.querySelectorAll('.match-row').length,5,'Return to five latest results when no matches are running');
  assert(results.querySelectorAll('.match-ended').length>=4,'Ended matches enter results');
  assert(results.textContent.includes('Ergebnis offen'));
  assert(fixtures.textContent.includes('Später'));
  assert.equal(fixtures.querySelectorAll('.match-row').length,1,'Do not fill with invented matches');
  console.log('Matchcenter status DOM verified: running, 6-hour transition, open scores, later fixtures');
 }finally{w.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
