(() => {
const root=document.querySelector('[data-matchcenter]');
const full=root?.dataset.matchcenter==='full', source='https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/clubMeetings?club=36381';
const q=s=>root.querySelector(s),el=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e};
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let data=null,mode='all',pending=false,lastCheck=0,renderKey='',renderDay='',statusKey='';
const berlinClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const SIX_HOURS=6*60*60*1000,NEW_WINDOW=48*60*60*1000;
const starts=new Map();
function berlinStart(m){
 if(typeof m.start_at==='string'&&/[+-]\d{2}:\d{2}$/.test(m.start_at)){const instant=Date.parse(m.start_at);if(Number.isFinite(instant))return instant}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(m.date||'')||!/^\d{1,2}:\d{2}$/.test(m.time||''))return null;
 const key=m.date+'T'+m.time;if(starts.has(key))return starts.get(key);
 const [y,mo,d]=m.date.split('-').map(Number),[h,mi]=m.time.split(':').map(Number);
 if(h>23||mi>59)return null;
 const wall=Date.UTC(y,mo-1,d,h,mi);let instant=wall;
 // Convert the Berlin local start into an actual UTC instant, including DST.
 for(let i=0;i<3;i++){
  const p=Object.fromEntries(berlinClock.formatToParts(new Date(instant)).map(x=>[x.type,x.value]));
  const observed=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour%24,+p.minute,+p.second);
  const correction=wall-observed;if(!correction)break;instant+=correction;
 }
 starts.set(key,instant);return instant;
}
function normalizeScore(m){
 const score=m.score;
 if(!Array.isArray(score)||score.length!==2)return m;
 const total=score[0]+score[1],expected=m.expected_points;
 const partial=['interrupted','postponed','in_progress','partial'].includes(m.status)||[1,2,4,5,7,8].includes(total)||(Number.isInteger(expected)&&total>0&&total<expected);
 if(!partial)return m;
 return {...m,status:['interrupted','postponed'].includes(m.status)?m.status:'partial',interim_score:m.interim_score||score,score:null,result_first_seen:null};
}
window.ntcNormalizeMatchScore=normalizeScore;
function datedContinuation(m){return ['interrupted','postponed'].includes(m.status)&&/^\d{4}-\d{2}-\d{2}$/.test(m.rescheduled_date||'')}
function scheduledMatch(m){
 if(!datedContinuation(m))return m;
 const date=m.rescheduled_date,time=m.rescheduled_time||null;
 return {...m,date,time,start_at:m.date===date&&m.time===time?m.start_at:null}
}
function state(m,now,day){
 if(m.status==='cancelled')return 'cancelled';
 if(['interrupted','postponed'].includes(m.status)){
  if(!datedContinuation(m))return m.status;
  const next=scheduledMatch(m),start=berlinStart(next);
  if(next.date>day||start!==null&&now<start)return 'upcoming';
  if(m.live_confirmed===true&&start!==null&&now<start+SIX_HOURS)return 'running';
  if(start===null&&next.date===day)return 'upcoming';
  return m.status;
 }
 if(m.status==='partial'||m.status==='in_progress'||Array.isArray(m.interim_score))return m.live_confirmed===true?'running':'partial';
 if(Array.isArray(m.score)&&m.score.some(n=>n>0))return 'scored';
 const start=berlinStart(m);
 if(start===null)return m.date<day?'ended':'upcoming';
 if(now<start)return 'upcoming';
 return now<start+SIX_HOURS?'running':'ended';
}
function isNew(m,now=Date.now()){if(['interrupted','postponed','cancelled','in_progress','partial'].includes(m.status))return false;if(!Array.isArray(m.score)||!m.score.some(n=>n>0)||!m.result_first_seen)return false;const at=Date.parse(m.result_first_seen);return Number.isFinite(at)&&now>=at&&now-at<NEW_WINDOW}
function currentStates(now=Date.now(),day=localDay()){return data?data.matches.map(m=>state(m,now,day)+(isNew(m,now)?':new':'')).join('|'):''}
function updateClock(){
 if(!data)return;
 const day=localDay();if(day!==renderDay||currentStates(Date.now(),day)!==statusKey)display();
}
function dateLabel(m){const d=scheduledMatch(m).date.split('-');return d[2]+'.'+d[1]+'.'+(full?d[0]:'')}
function germanDate(d){return d?String(d).split('-').reverse().join('.'):''}
function continuation(m){return m.rescheduled_date?'Nachholtermin: '+germanDate(m.rescheduled_date)+(m.rescheduled_time?' · '+m.rescheduled_time+' Uhr':''):'Nachholtermin noch offen'}
function historyNote(m){
 const original=m.original_date||(!datedContinuation(m)&&m.status==='interrupted'?m.date:'');
 const note=m.status==='interrupted'?(original?'abgebrochen am '+germanDate(original):'abgebrochen'):(original?'verlegt vom '+germanDate(original):'verlegt');
 return note+(datedContinuation(m)?'':' · Nachholtermin offen');
}
function external(a,url){a.href=url;a.target='_blank';a.rel='noopener noreferrer'}
let reportDialog=null,reportTrigger=null,oldOverflow='';
function reportOutcome(p){return Array.isArray(p)&&p.length===2?(p[0]>p[1]?'win':p[0]<p[1]?'loss':'draw'):'draw'}
function setOutcome(value){const parts=String(value).split(':');if(parts.length!==2)return 'draw';const nums=parts.map(p=>p.trim().match(/^\[?(\d+)/)?.[1]);return nums.every(n=>n!==undefined)?reportOutcome(nums.map(Number)):'draw'}
function makeDialog(){
 const dialog=el('dialog','mc-report');dialog.setAttribute('aria-labelledby','mc-report-title');
 const bar=el('div','mc-report-bar'),title=el('h2','','Spielbericht');title.id='mc-report-title';
 const close=el('button','mc-report-close','×');close.type='button';close.setAttribute('aria-label','Spielbericht schließen');close.addEventListener('click',()=>dialog.close());
 bar.append(title,close);const content=el('div','mc-report-content');dialog.append(bar,content);document.body.append(dialog);
 dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});
 dialog.addEventListener('close',()=>{document.body.style.overflow=oldOverflow;if(reportTrigger?.isConnected)reportTrigger.focus();else root?.querySelector('.match-result-button')?.focus();reportTrigger=null});
 return dialog
}
function showReport(m,trigger){
 m=normalizeScore(m);
 if(!reportDialog)reportDialog=makeDialog();
 const content=reportDialog.querySelector('.mc-report-content');content.replaceChildren();
 const scheduled=scheduledMatch(m),groupReport=m.groupReport===true,ownSide=groupReport?m.groupOwnSide:(m.home?'home':'away'),neutral=groupReport&&!ownSide;
 const colorFor=values=>neutral?'draw':groupReport&&ownSide==='away'?reportOutcome([...values].reverse()):reportOutcome(values);
 const meta=el('div','mc-report-meta',[germanDate(scheduled.date),scheduled.time?scheduled.time+' Uhr':'',m.league,groupReport?'Gruppenspiel':m.home?'Heimspiel':'Auswärtsspiel'].filter(Boolean).join(' · '));
 const scoreboard=el('div','mc-report-scoreboard');
 const our=el('div','mc-report-team'+(!groupReport||ownSide==='home'?' ntc':''));our.append(el('small','',groupReport?'Heim'+(ownSide==='home'?' · NTC 93':''):m.home?'Heim · NTC 93':'Auswärts · NTC 93'),el('strong','',m.team));
 const other=el('div','mc-report-team '+(groupReport&&ownSide==='away'?'ntc':'opponent'));other.append(el('small','',groupReport?'Gast'+(ownSide==='away'?' · NTC 93':''):m.home?'Auswärts':'Heim'),el('strong','',m.opponent));
 const provisional=Array.isArray(m.provisional_score)&&!m.score;
 const scored=Array.isArray(m.score)&&m.score.some(n=>n>0)&&!['interrupted','postponed','in_progress','partial','cancelled'].includes(m.status),orient=values=>m.home?values:[...values].reverse(),result=scored?orient(m.score).join(':'):Array.isArray(m.interim_score)?orient(m.interim_score).join(':'):provisional?orient(m.provisional_score).join(':'):'–';
 const score=el('div','mc-report-total'+(scored?' '+colorFor(m.score):' interim'),result);
 const totalBlock=el('div','mc-report-total-block');totalBlock.append(el('small','mc-report-score-label',provisional?'Vorläufiges Gesamtergebnis':scored?'Gesamtergebnis':Array.isArray(m.interim_score)?'Zwischenstand':'Gesamtergebnis'),score);
 scoreboard.append(m.home?our:other,totalBlock,m.home?other:our);content.append(meta,scoreboard);
 if(!scored){const label=provisional?'Laut Spielbogen · in nuLiga noch nicht bestätigt':m.status==='interrupted'?'Unterbrochen · '+continuation(m):m.status==='postponed'?'Verschoben · '+continuation(m):m.status==='cancelled'?'Abgesagt':Array.isArray(m.interim_score)?'Zwischenstand · noch kein Endergebnis':'Das Endergebnis wurde bei nuLiga noch nicht eingetragen.';content.append(el('p','mc-report-empty',label));if(m.interim_sets||m.interim_games)content.append(el('p','mc-report-meta',[m.interim_sets?'Sätze: '+(m.home?m.interim_sets:m.interim_sets.split(':').reverse().join(':')):'',m.interim_games?'Spiele: '+(m.home?m.interim_games:m.interim_games.split(':').reverse().join(':')):''].filter(Boolean).join(' · ')))}
 if(!m.details?.sections?.length)content.append(el('p','mc-report-empty','Die Einzelergebnisse sind noch nicht verfügbar oder konnten nicht übernommen werden.'));
 else{
  for(const section of m.details.sections){
   if(!Array.isArray(section.games)||!section.games.length)continue;
   const group=el('section','mc-report-section'),head=el('div','mc-report-section-head');
   head.append(el('h3','',section.kind==='Doppel'?'Doppelspiele':'Einzelspiele'));
   const total=section.games.reduce((a,g)=>Array.isArray(g.point)?[a[0]+g.point[0],a[1]+g.point[1]]:a,[0,0]);const subtotal=el('div','mc-report-subtotal-block');subtotal.append(el('small','mc-report-score-label',section.kind==='Doppel'?'Doppelergebnis':'Einzelergebnis'),el('strong','mc-report-subtotal '+(scored?colorFor(total):'interim'),orient(total).join(':')));head.append(subtotal);group.append(head);
   const labels=el('div','mc-game-labels');labels.append(el('span','',groupReport?'Heim':m.home?'NTC 93':'Heim'),el('span','','Satzstände'),el('span','',groupReport?'Gast':m.home?'Gast':'NTC 93'));group.append(labels);
   section.games.forEach((g,i)=>{
    const line=el('div','mc-game'),left=el('div','mc-game-side left '+(ownSide==='home'?'ntc':'opponent')),right=el('div','mc-game-side right '+(ownSide==='away'?'ntc':'opponent')),middle=el('div','mc-game-middle');
    const names=(node,value)=>{const list=Array.isArray(value)?value:String(value||'–').split(' / ');for(const n of list){const raw=String(n||'–'),lk=raw.match(/\s*\(LK\s+(\d{1,2}(?:[.,]\d{1,2})?)\)/i);const player=el('span','mc-player-entry');player.append(el('span','mc-player-name',lk?raw.replace(lk[0],'').trim():raw));if(lk)player.append(el('small','mc-player-lk','LK '+lk[1]));node.append(player)}};
    names(left,m.home?g.ntc:g.opponent);names(right,m.home?g.opponent:g.ntc);
    if(Array.isArray(g.point)){const p=orient(g.point),outcome=reportOutcome(g.point);if(p[0]>p[1])left.classList.add('winner');else if(p[0]<p[1])right.classList.add('winner');if(ownSide)(ownSide==='home'?left:right).classList.add('ntc-'+colorFor(g.point))}
    middle.append(el('small','',String(i+1)+'. '+section.kind));
    const setline=el('div','mc-game-sets');
    for(const set of Array.isArray(g.sets)?g.sets:[]){setline.append(el('span','mc-set '+(scored||Array.isArray(g.point)&&g.point.some(n=>n>0)?(neutral?'draw':groupReport&&ownSide==='away'?setOutcome(String(set).split(':').reverse().join(':')):setOutcome(set)):'interim'),m.home?set:String(set).split(':').reverse().join(':')))}
    if(!setline.children.length)setline.append(el('span','','–'));
    middle.append(setline);if(Array.isArray(g.point)){const p=orient(g.point),point=el('span','mc-game-point '+(g.point.some(n=>n>0)?colorFor(g.point):'interim'),p.join(':'));point.setAttribute('aria-label','Matchpunkte '+p.join(' zu '));middle.append(point)}line.append(left,middle,right);group.append(line);
   });content.append(group);
  }
  content.append(el('p','mc-report-note','Spielbericht in Heim-Gast-Reihenfolge: Heim links, Gast rechts.'));
 }
 const foot=el('div','mc-report-foot');foot.append(el('span','','Quelle: nuLiga / TVBB'));
 if(m.report&&!m.hideOriginalReport){const a=el('a','','Original-Spielbericht ↗');external(a,m.report);foot.append(a)}
 content.append(foot);
 reportTrigger=trigger;oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
 reportDialog.showModal();reportDialog.querySelector('.mc-report-close').focus();
}
// Shared by the Matchcenter and every team detail page.
window.ntcShowMatchReport=showReport;
if(!root)return;
function row(m,status,now=Date.now()){
 const scheduled=scheduledMatch(m),rescheduled=['interrupted','postponed'].includes(m.status);
 const result=status==='scored'||status==='ended'||status==='interrupted'||status==='postponed'||status==='cancelled'||status==='partial'||(rescheduled&&!!(m.details||m.interim_score))||(status==='running'&&!!(m.details||m.interim_score));
 const a=el(result?'button':'a','match-row'+(status==='running'?' match-running':status==='ended'?' match-ended':'')+(result?' match-result-button':'')+(['interrupted','postponed','cancelled'].includes(status)?' match-'+status:''));
 if(result){a.type='button';a.setAttribute('aria-haspopup','dialog');a.setAttribute('aria-label','Spielbericht: '+m.team+' '+(m.home?'gegen ':'bei ')+m.opponent);a.addEventListener('click',()=>showReport(m,a))}
 else external(a,m.report||source);
 const info=el('div','match-info'),meta=el('span','match-meta');
 const day=el('time','match-date',dateLabel(m));day.dateTime=scheduled.date;
 meta.append(day,el('span','match-location',m.home?'Heim':'Auswärts'),el('span','match-league',m.league||''));
 if(status==='scored'&&isNew(m,now)){const tag=el('span','match-new-tag','NEU');tag.title='Ergebnis innerhalb der letzten 48 Stunden erstmals übernommen';meta.append(tag)}
 const opponent=el('span','match-opponent',(m.home?'gg. ':'bei ')+(m.opponent||''));
 opponent.title=opponent.textContent;
 meta.title=[dateLabel(m),m.home?'Heim':'Auswärts',m.league].filter(Boolean).join(' · ');
 info.append(meta,el('strong','match-team',m.team),opponent);
 if(rescheduled){const note=el('span','match-history',historyNote(m));note.title=note.textContent;info.append(note);a.classList.add('match-has-history')}
 a.append(info);
 if(status==='scored'){const score=m.score;const c=score[0]>score[1]?'win':score[0]===score[1]?'draw':'loss';const badge=el('div','match-score '+c,score.join(':'));badge.setAttribute('aria-label',(c==='win'?'Sieg':c==='loss'?'Niederlage':'Unentschieden')+' '+score.join(' zu '));a.append(badge)}
 else if(['interrupted','postponed','cancelled'].includes(status)){
  const t=el('div','match-status delayed');t.append(el('strong','',status==='interrupted'?'Unterbrochen':status==='postponed'?'Verschoben':'Abgesagt'));if(Array.isArray(m.interim_score))t.append(el('span','match-interim',m.interim_score.join(':')),el('small','','Zwischenstand'));a.append(t);
 }
 else if(status==='partial'){
  const t=el('div','match-status awaiting has-interim');
  if(Array.isArray(m.interim_score))t.append(el('strong','match-interim-label','Zwischenstand'),el('span','match-interim',m.interim_score.join(':')));
  else t.append(el('strong','','Spiel offen'));
  t.title='Unvollständiges Ergebnis; kein bestätigter Live-Status';a.append(t);
 }
 else if(status==='running'){
  const t=el('div','match-status live'+(Array.isArray(m.interim_score)?' has-interim':''));const label=el('strong','match-live-label','Laufend');label.prepend(el('span','match-live-dot'));t.append(label);if(Array.isArray(m.interim_score)){label.textContent='Zwischenstand';label.classList.add('match-interim-label');t.append(el('span','match-interim',m.interim_score.join(':')))}else if(scheduled.time)t.append(el('small','','seit '+scheduled.time+' Uhr'));t.title='Seit '+(scheduled.time||'angesetztem Beginn')+' Uhr · Status anhand der angesetzten Spielzeit (6 Stunden)';a.append(t);
 }
 else if(status==='ended'&&Array.isArray(m.provisional_score)){
  const t=el('div','match-status awaiting has-interim');t.append(el('strong','match-interim-label','Vorläufig'),el('span','match-interim',m.provisional_score.join(':')));t.title='Gesamtergebnis laut Spielbogen; in nuLiga noch nicht bestätigt';a.append(t);
 }
 else if(status==='ended'){
  const t=el('div','match-status awaiting');t.append(el('strong','','Beendet'),el('small','','Ergebnis offen'));t.title='Spielzeit abgelaufen; Ergebnis bei nuLiga noch nicht eingetragen';a.append(t);
 }
 else{const t=el('div','match-time');t.append(el('strong','',scheduled.time||'–'),el('span','',scheduled.time?'Uhr':'offen'));if(Array.isArray(m.interim_score))t.append(el('span','match-interim',m.interim_score.join(':')),el('small','match-interim-label','Zwischenstand'));a.append(t)}
 return a;
}
function renderStats(rows,team){
 const target=q('[data-match-stats]');if(!target)return;
 let wins=0,draws=0,losses=0,open=0,cancelled=0;
 for(const {match:m,status} of rows){
  if(status==='cancelled'){cancelled++;continue;}
  if(status!=='scored'){open++;continue;}
  if(m.score[0]>m.score[1])wins++;
  else if(m.score[0]<m.score[1])losses++;
  else draws++;
 }
 const completed=wins+draws+losses,total=completed+open;
 const metrics=[['total','Begegnungen',total],['win','Siege',wins],['draw','Remis',draws],['loss','Niederlagen',losses],['open','Offen',open],['rate','Siegquote',completed?Math.round(wins/completed*100)+' %':'–']];
 const heading=el('div','match-stats-heading');
 heading.append(el('strong','','Bilanz'),el('span','',[team||'Alle Mannschaften',mode==='home'?'Heim':mode==='away'?'Auswärts':'Alle Begegnungen'].join(' · ')));
 const grid=el('div','match-stats-grid');
 for(const [key,label,value] of metrics){
  const cell=el('div','match-stat stat-'+key);cell.dataset.stat=key;
  cell.append(el('strong','match-stat-value',String(value)),el('span','match-stat-label',label));
  if(key==='open')cell.title='Noch nicht abgeschlossen: kommende, laufende, verlegte, unterbrochene Spiele und ausstehende Endergebnisse';
  if(key==='rate')cell.title='Siege geteilt durch Begegnungen mit Endergebnis; offene Spiele nicht berücksichtigt';
  grid.append(cell);
 }
 const bar=el('div','match-stats-bar');bar.setAttribute('aria-hidden','true');
 for(const [cls,n] of [['win',wins],['draw',draws],['loss',losses],['open',open]]){
  if(n){const segment=el('span','stat-'+cls);segment.style.flexGrow=String(n);bar.append(segment);}
 }
 const note=el('p','match-stats-note','Alle verfügbaren Begegnungen der Auswahl · Siegquote nur aus Endergebnissen'+(cancelled?' · '+cancelled+' abgesagt (nicht gewertet)':''));
 target.replaceChildren(heading,grid,bar,note);
}
function display(){
 if(!data)return;
 const today=localDay(),now=Date.now();renderDay=today;statusKey=currentStates(now,today);
 const team=q('[data-team]')?.value||'',matches=data.matches.filter(m=>(mode==='all'||(mode==='home'?m.home===true:m.home===false))&&(!team||m.team===team));
 const rows=matches.map(m=>({match:m,status:state(m,now,today)}));
 renderStats(rows,team);
 const order=(a,b)=>{const x=scheduledMatch(a.match),y=scheduledMatch(b.match);return (x.date+(x.time||'')).localeCompare(y.date+(y.time||''))};
 // Partial results belong to the result column until a confirmed continuation
 // becomes an upcoming fixture. Never list the same encounter in both columns.
 const waitingResult=x=>x.status==='partial'||x.status==='interrupted'||(x.status==='postponed'&&Array.isArray(x.match.interim_score));
 const results=rows.filter(x=>x.status==='scored'||x.status==='ended'||x.status==='cancelled'||waitingResult(x)).sort((a,b)=>{const aNew=isNew(a.match,now),bNew=isNew(b.match,now);if(aNew!==bNew)return bNew-aNew;if(aNew&&bNew){const delta=Date.parse(b.match.result_first_seen)-Date.parse(a.match.result_first_seen);if(delta)return delta}return order(b,a)});
 const running=rows.filter(x=>x.status==='running').sort(order);
 const delayed=rows.filter(x=>x.status==='postponed'&&!waitingResult(x)).sort(order);
 const upcoming=rows.filter(x=>x.status==='upcoming').sort(order);
 const fixturesBox=q('[data-fixtures]');
 const oldLive=q('[data-live-fixtures]');if(oldLive)oldLive.remove();
 const fixturesHeading=fixturesBox?.parentElement?.querySelector('h3');if(fixturesHeading)fixturesHeading.textContent='Punktspiele';
 const limit=Math.max(5,running.length+delayed.length);
 for(const [target,rows,isResult] of [['[data-results]',results,true],['[data-fixtures]',[...running,...upcoming,...delayed],false]]){
  const box=q(target);if(!box)continue;
  const visible=full?rows:isResult?rows.slice(0,limit):[...running,...upcoming.slice(0,Math.max(0,limit-running.length-delayed.length)),...delayed];
  const fragment=document.createDocumentFragment();
  for(const x of visible)fragment.append(row(x.match,x.status,now));
  if(!visible.length)fragment.append(el('p','match-empty',isResult?'Keine Ergebnisse vorhanden.':'Keine weiteren kommenden Begegnungen im aktuellen Zeitraum.'));
  box.replaceChildren(fragment);
 }
}
function updateTeams(){
 const select=q('[data-team]');if(!select)return;
 const selected=select.value;
 const teams=[...new Set(data.matches.map(m=>m.team))].sort((a,b)=>a.localeCompare(b,'de',{numeric:true}));
 if(JSON.stringify([...select.options].map(x=>x.value).filter(Boolean))===JSON.stringify(teams))return;
 const initial=[...select.options].find(x=>!x.value)||el('option','','Alle Mannschaften');initial.value='';
 select.replaceChildren(initial);
 for(const team of teams){const option=el('option','',team);option.value=team;select.append(option)}
 select.value=teams.includes(selected)?selected:'';
}
function updateStamp(stale=false){
 const target=q('[data-updated]');if(!target)return;
 if(!data){target.textContent='Daten zurzeit nicht verfügbar · direkt bei nuLiga ansehen';return}
 const stamp=new Date(data.updated);
 target.textContent=(Number.isNaN(stamp.getTime())?'Quelle: nuLiga':'Datenstand: '+new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Berlin'}).format(stamp)+' Uhr · nuLiga')+(stale?' · Aktualisierung vorübergehend nicht verfügbar':' · automatische Aktualisierung');
}
async function load(force=false){
 if(pending||(!force&&Date.now()-lastCheck<15000))return;
 pending=true;lastCheck=Date.now();
 try{
  const response=await fetch('/matches.json?refresh='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('data unavailable');
  const next=await response.json();
  if(!Array.isArray(next.matches)||!next.matches.length)throw Error('empty data');
  next.matches=next.matches.map(normalizeScore);
  const nextKey=JSON.stringify(next.matches);
  const changed=nextKey!==renderKey||renderDay!==localDay();
  data=next;renderKey=nextKey;updateStamp();
  if(changed){starts.clear();updateTeams();display()}else updateClock();
 }catch(e){
  updateStamp(true);
  if(data){updateClock();return}
  const stats=q('[data-match-stats]');if(stats)stats.replaceChildren(el('p','match-stats-loading','Bilanz derzeit nicht verfügbar.'));
  for(const target of ['[data-results]','[data-fixtures]']){
   const box=q(target);if(!box)continue;
   const a=el('a','match-empty','Begegnungen bei nuLiga öffnen ↗');external(a,source);box.replaceChildren(a);
  }
 }finally{pending=false}
}
q('[data-team]')?.addEventListener('change',display);
root.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;root.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));display()}));
load(true);
// Refresh without reloading the page, resetting filters or interrupting the hero.
setInterval(()=>load(true),5*60*1000);
// Update the time-dependent status independently of the nuLiga data refresh.
setInterval(updateClock,15000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updateClock();load()}});
window.addEventListener('focus',()=>{updateClock();load()});
window.addEventListener('online',()=>load(true));
})();