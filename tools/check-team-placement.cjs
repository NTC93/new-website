/* DOM regression check using the actual imported teams.json and generated page. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const data=JSON.parse(fs.readFileSync('site/teams.json','utf8'));
const html=fs.readFileSync('site/mannschaften/team/index.html','utf8');
const script=fs.readFileSync('site/teams.js','utf8');
const reportScript=fs.readFileSync('site/matchcenter.js','utf8');
const ids=new Set();
for(const team of data.teams){
 assert(!ids.has(team.id),'Duplicate team detail ID: '+team.id+' '+team.name);
 ids.add(team.id);
}
async function main(){
 let tested=0;
 for(const team of data.teams.filter(t=>t.rounds?.some(r=>r.matches?.length))){
  const fixed=fs.readFileSync('site/mannschaften/team/'+team.id+'/index.html','utf8');
  const staticDOM=new JSDOM(fixed);
  const staticSummary=staticDOM.window.document.querySelector('#platzierungsspiele');
  assert(staticSummary,'Static placement summary missing: '+team.name);
  for(const m of team.rounds.flatMap(r=>r.matches||[])){
   assert(staticSummary.textContent.includes(m.opponent),'Static opponent missing: '+m.opponent);
   if(Array.isArray(m.score))assert(staticSummary.textContent.includes((m.home?m.score:[...m.score].reverse()).join(':')),'Static score missing: '+team.name);
  }
  staticDOM.window.close();
  const dom=new JSDOM(fixed,{url:'https://neu.ntc93.de/mannschaften/team/'+team.id+'/',runScripts:'outside-only'});
  const w=dom.window;
  try{
   w.fetch=async()=>({ok:true,json:async()=>data});
   w.AbortSignal=globalThis.AbortSignal;
   w.setInterval=()=>0;
   w.eval(reportScript);w.eval(script);
   await new Promise(resolve=>setTimeout(resolve,30));
   const root=w.document.querySelector('[data-team-portal="detail"]');
   assert(root?.querySelector('h1')?.textContent===team.name,'Wrong detail selected: '+team.name);
   const summary=root.querySelector('#platzierungsspiele');
   assert(summary&&!summary.hidden,'Placement summary missing: '+team.name);
   const expected=team.rounds.flatMap(r=>r.matches||[]);
   const rounds=[...summary.querySelectorAll('.tp-placement-group')];assert.equal(rounds.length,team.rounds.length);
   w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
   w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};
   team.rounds.forEach((r,i)=>{
    const rows=[...rounds[i].querySelectorAll('.tp-group-schedule tbody tr')];
    assert.equal(rows.length,Array.isArray(r.group_matches)?r.group_matches.length:r.matches.length);
    for(const m of r.matches){assert(rows.some(row=>row.textContent.includes(m.opponent)),'Missing placement opponent '+m.opponent)}
    for(const button of rounds[i].querySelectorAll('.tp-report-button')){button.click();assert(w.document.querySelector('.mc-report[open]'));w.document.querySelector('.mc-report-close').click()}
   });
   const legend=[...root.querySelectorAll(':scope > .tp-section .tp-arrow-legend-item')];
   assert.deepEqual(legend.map(e=>e.textContent),['Aufstiegsplatz','Aufstieg','Abstiegsplatz','Abstieg']);
   assert.deepEqual(legend.map(e=>e.querySelector('.tp-rank-arrow').className),['tp-rank-arrow up outlined','tp-rank-arrow up filled','tp-rank-arrow down outlined','tp-rank-arrow down filled']);
   const regular=root.querySelector(':scope > .tp-group-fixtures');
   assert(regular,'Regular group fixtures missing: '+team.name);
   assert.equal(regular.querySelectorAll('tbody tr').length,Array.isArray(team.group_matches)?team.group_matches.length:team.matches.filter(m=>!m.placement).length);
   assert(!root.querySelector('.tp-fixtures'),'Duplicate NTC-only fixture list');
   assert(regular.compareDocumentPosition(summary)&w.Node.DOCUMENT_POSITION_FOLLOWING);
   const overview=new JSDOM('<div data-team-portal="overview"></div>',{url:'https://neu.ntc93.de/mannschaften/?saison='+encodeURIComponent(team.season),runScripts:'outside-only'});
   try{
    const ow=overview.window;ow.fetch=async()=>({ok:true,json:async()=>data});ow.AbortSignal=globalThis.AbortSignal;ow.setInterval=()=>0;ow.eval(script);
    await new Promise(resolve=>setTimeout(resolve,30));
    const card=[...ow.document.querySelectorAll('.tp-card')].find(a=>a.getAttribute('href')==='/mannschaften/team/'+team.id+'/');
    assert(card,'Team card missing: '+team.name);
    assert(!card.querySelector('.tp-card-placement,.tp-round-label'),'Additional rounds must not be shown in team cards');
    for(const m of expected)assert(!card.textContent.includes(m.opponent),'Placement opponent leaked into card');
   }finally{overview.window.close()}
   console.log('Placement DOM verified: separate detail section, clean group games and compact overview:',team.name,team.id,expected.length);
   tested+=expected.length;
  }finally{w.close()}
 }
 // Check a scored team in every listed season, including older seasons.
 for(const season of data.seasons){
  const team=data.teams.find(t=>t.season===season&&t.matches.some(m=>Array.isArray(m.score)&&m.score.some(Boolean)));
  if(!team){console.log('No finished group matches in season:',season);continue}
  const page=fs.readFileSync('site/mannschaften/team/'+team.id+'/index.html','utf8');
  const dom=new JSDOM(page,{url:'https://neu.ntc93.de/mannschaften/team/'+team.id+'/',runScripts:'outside-only'});
  const w=dom.window;
  try{
   assert(w.document.querySelector('script[src^="/matchcenter.js"]'),'Shared renderer asset missing');
   assert(w.document.querySelector('link[href^="/matchcenter.css"]'),'Shared report style missing');
   w.fetch=async()=>({ok:true,json:async()=>data});w.AbortSignal=globalThis.AbortSignal;w.setInterval=()=>0;
   w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
   w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};
   w.eval(reportScript);w.eval(script);await new Promise(resolve=>setTimeout(resolve,30));
   const buttons=[...w.document.querySelectorAll('[data-team-portal] > .tp-group-fixtures .tp-report-button')];
   assert(buttons.length,'Expected clickable group reports in '+season);
   for(const button of buttons){
    button.click();const dialog=w.document.querySelector('.mc-report[open]');assert(dialog);
    assert(dialog.querySelector('.mc-report-meta').textContent.includes(season),'Season missing from report');
    assert(!dialog.querySelector('.mc-report-foot a'),'No external match report link');
    dialog.querySelector('.mc-report-close').click();
   }
   console.log('Team report overlays verified:',season,buttons.length);
  }finally{w.close()}
 }
 console.log('Placement fixtures rendered and verified:',tested);
}
main().catch(e=>{console.error(e);process.exitCode=1});
