const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const script=fs.readFileSync('site/teams.js','utf8'),reportScript=fs.readFileSync('site/matchcenter.js','utf8');
const data=JSON.parse(fs.readFileSync('site/teams.json','utf8'));
(async()=>{
 const t={id:'1234567890abcdef',name:'Herren 30',season:'Winter 2026/27',category:'Senioren',group:'Testgruppe',group_url:'https://tvbb.liga.nu/',table:[{name:'NTC',own:true,rank:1}],matches:[],rounds:[],group_matches:[
 {date:'2027-01-03',time:'10:00',home:'NTC',away:'Gast',own_home:true,score:[4,2]},
 {date:'2027-01-03',time:'12:00',home:'Club A',away:'Club B',score:[2,4],details:{sections:[{kind:'Einzel',games:[{ntc:'Spieler A',opponent:'Spieler B',sets:['4:6','3:6'],point:[0,1]}]}]},report:'https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/meetingReport?meeting=123'},
 {date:'2027-01-04',home:'Club C',away:'NTC',own_away:true,status:'interrupted',interim_score:[3,2]},
 {date:'2027-01-05',home:'Club D',away:'Club E',score:null}
 ]};
 for(const mode of ['detail','standings']){
  const dom=new JSDOM('<div data-team-portal="'+mode+'" data-team-id="'+t.id+'"></div>',{url:'https://neu.ntc93.de/mannschaften/team/'+t.id+'/',runScripts:'outside-only'});
  const w=dom.window;try{
   w.fetch=async()=>({ok:true,json:async()=>({teams:[t],seasons:[t.season]})});w.AbortSignal=globalThis.AbortSignal;w.setInterval=()=>0;
   w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))};w.eval(reportScript);w.eval(script);await new Promise(r=>setTimeout(r,30));
   const d=w.document,section=d.querySelector('.tp-group-fixtures'),rows=[...section.querySelectorAll('tbody tr')];
   assert.equal(rows.length,4);assert(rows[1].textContent.includes('Club A')&&rows[1].textContent.includes('Club B'));assert.equal(rows[1].querySelector('.tp-score').textContent,'2:4');
   assert(!rows[1].querySelector('a'));assert(!rows[1].querySelector('.tp-score.win,.tp-score.loss'));assert(!d.querySelector('.tp-fixtures'));
   rows[1].querySelector('button').click();const report=d.querySelector('.mc-report[open]');assert(report);
   assert.equal(report.querySelector('.mc-report-total').textContent,'2:4');assert(report.querySelector('.mc-report-total.draw'));
   assert(report.querySelector('.mc-game-side.left').textContent.includes('Spieler A'));assert(report.querySelector('.mc-game-side.right').textContent.includes('Spieler B'));
   assert(!report.querySelector('.mc-report-foot a'));assert(!report.querySelector('.mc-report-scoreboard').textContent.includes('NTC 93'));
   report.querySelector('.mc-report-close').click();
   assert(rows[0].classList.contains('tp-own-group-match'));assert(rows[2].querySelector('.tp-group-own-name').textContent==='NTC');assert(rows[2].textContent.includes('Zwischenstand'));assert(rows[3].textContent.includes('Offen'));
   assert(section.previousElementSibling.querySelector('.tp-table'),'Group schedule immediately follows standings');
  }finally{w.close()}
 }
 let complete=0,foreign=0;
 for(const t of data.teams){
  if(!Array.isArray(t.group_matches))continue;
  complete++;
  foreign+=t.group_matches.filter(m=>!m.own_home&&!m.own_away).length;
  const dom=new JSDOM(fs.readFileSync('site/mannschaften/team/'+t.id+'/index.html','utf8'));
  try{assert.equal(dom.window.document.querySelectorAll('[data-team-portal] > .tp-group-fixtures .tp-group-schedule tbody tr').length,t.group_matches.length,'Static group schedule count: '+t.name)}finally{dom.window.close()}
 }
 if(data.teams.some(t=>t.status==='ok'&&!t.placement))assert(complete>0&&foreign>0,'Expected complete nuLiga group schedules with non-NTC fixtures');
 console.log('Complete group schedules verified on detail and standings views; imported teams:',complete,'non-NTC fixtures:',foreign);
})().catch(e=>{console.error(e);process.exitCode=1});
