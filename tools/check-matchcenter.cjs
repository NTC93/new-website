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
 const scored=matches.find(m=>m.team==='Mit Ergebnis');
 scored.details={sections:[
  {kind:'Einzel',games:Array.from({length:4},(_,i)=>({ntc:'NTC Einzelspieler '+(i+1),opponent:'Heim Einzelspieler '+(i+1),point:i<3?[1,0]:[0,1],sets:i<3?['6:4','6:2']:['2:6','4:6']}))},
  {kind:'Doppel',games:[{ntc:'NTC Doppelspieler A / NTC Doppelspieler B',opponent:'Heim Doppelspieler A / Heim Doppelspieler B',point:[1,0],sets:['6:4','4:6','10:8']},{ntc:'NTC Doppelspieler C / NTC Doppelspieler D',opponent:'Heim Doppelspieler C / Heim Doppelspieler D',point:[0,1],sets:['3:6','4:6']}]}
 ]};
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
  const liveStatus=fixtures.querySelector('.match-running .match-status');
  assert.equal(liveStatus.querySelector('.match-live-label').textContent,'Laufend');
  assert(liveStatus.querySelector('.match-live-dot'),'Green live indicator');
  assert.equal(liveStatus.querySelector('small').textContent,'seit 10:00 Uhr');
  assert.equal(results.querySelectorAll('.match-new-tag').length,1,'New score marked even before six-hour match duration ends');
  assert(results.querySelector('.match-new-tag').closest('.match-row').textContent.includes('Mit Ergebnis'));
  // jsdom does not implement native modal methods; exercise the real renderer.
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};
  results.querySelector('.match-new-tag').closest('.match-row').click();
  const report=w.document.querySelector('.mc-report');
  assert(report?.hasAttribute('open'),'Result opens an in-page dialog');
  const games=[...report.querySelectorAll('.mc-game')];assert.equal(games.length,6,'Every singles and doubles match is listed');
  assert.equal(games[0].querySelector('.left .mc-player-name').textContent,'Heim Einzelspieler 1');
  assert.equal(games[0].querySelector('.right .mc-player-name').textContent,'NTC Einzelspieler 1');
  assert.deepEqual([...games[4].querySelectorAll('.right .mc-player-name')].map(e=>e.textContent),['NTC Doppelspieler A','NTC Doppelspieler B']);
  assert.deepEqual([...games[4].querySelectorAll('.left .mc-player-name')].map(e=>e.textContent),['Heim Doppelspieler A','Heim Doppelspieler B']);
  assert.equal(games[4].querySelector('.mc-game-point').textContent,'0:1');
  assert.equal(games[4].querySelector('.mc-game-sets').textContent,'4:66:48:10');
  assert.equal(report.querySelector('.mc-report-total').textContent,'2:4');
  assert.equal(report.querySelector('.mc-report-total-block .mc-report-score-label').textContent,'Gesamtergebnis');
  assert.deepEqual([...report.querySelectorAll('.mc-report-subtotal-block .mc-report-score-label')].map(e=>e.textContent),['Einzelergebnis','Doppelergebnis']);
  report.querySelector('.mc-report-close').click();
  console.log('Report overlay verified: all six matches, every name, match points, set scores and home-away order');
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
