/* DOM regression check using the actual imported teams.json and generated page. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const data=JSON.parse(fs.readFileSync('site/teams.json','utf8'));
const html=fs.readFileSync('site/mannschaften/team/index.html','utf8');
const script=fs.readFileSync('site/teams.js','utf8');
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
   if(Array.isArray(m.score))assert(staticSummary.textContent.includes(m.score.join(':')),'Static score missing: '+team.name);
  }
  staticDOM.window.close();
  const dom=new JSDOM(fixed,{url:'https://neu.ntc93.de/mannschaften/team/'+team.id+'/',runScripts:'outside-only'});
  const w=dom.window;
  try{
   w.fetch=async()=>({ok:true,json:async()=>data});
   w.AbortSignal=globalThis.AbortSignal;
   w.setInterval=()=>0;
   w.eval(script);
   await new Promise(resolve=>setTimeout(resolve,30));
   const root=w.document.querySelector('[data-team-portal="detail"]');
   assert(root?.querySelector('h1')?.textContent===team.name,'Wrong detail selected: '+team.name);
   const summary=root.querySelector('#platzierungsspiele');
   assert(summary&&!summary.hidden,'Placement summary missing: '+team.name);
   const rows=[...summary.querySelectorAll('.tp-placement-match')];
   const expected=team.rounds.flatMap(r=>r.matches||[]);
   assert.equal(rows.length,expected.length,'Wrong placement count: '+team.name);
   expected.forEach((m,i)=>{
    assert(rows[i].textContent.includes(m.opponent),'Missing placement opponent: '+team.name+' '+m.opponent);
    if(Array.isArray(m.score))assert.equal(rows[i].querySelector('.tp-score')?.textContent,m.score.join(':'),'Missing placement score: '+team.name);
   });
   const regular=root.querySelector('.tp-fixtures');
   assert(regular,'Regular group fixtures missing: '+team.name);
   assert.equal(regular.querySelectorAll('tbody tr').length,team.matches.filter(m=>!m.placement).length,'Group fixtures must exclude additional rounds');
   assert(!regular.querySelector('.tp-placement-row'),'Placement row leaked into group fixtures');
   assert(!regular.querySelector('thead').textContent.includes('Runde / Spiel'),'Extra phase column leaked into group fixtures');
   assert(regular.compareDocumentPosition(summary)&w.Node.DOCUMENT_POSITION_FOLLOWING,'Additional games must follow regular group games');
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
 console.log('Placement fixtures rendered and verified:',tested);
}
main().catch(e=>{console.error(e);process.exitCode=1});
