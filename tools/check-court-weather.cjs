const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync('site/index.html','utf8');
const dom=new JSDOM(html,{url:'https://neu.ntc93.de/',runScripts:'outside-only'});
const {window:w}=dom;
const root=w.document.querySelector('#platzstatus'),groups=root.querySelector('[data-court-groups]'),weather=root.querySelector('.ntc-weather');
assert.deepEqual([...groups.children].map(n=>n.dataset.courtGroup||n.className),['outdoor','ntc-weather','indoor']);
const courts=[...Array.from({length:7},(_,i)=>({id:'out-'+(i+1),group:'outdoor',label:'Platz '+(i+1),status:'closed'})),...Array.from({length:2},(_,i)=>({id:'hall-'+(i+1),group:'indoor',label:'Hallenplatz '+(i+1),status:'open'}))];
const links=[...groups.querySelectorAll('.court-group-book a')];assert.equal(links.length,2);assert.equal(links[0].closest('[data-court-group]').dataset.courtGroup,'outdoor');assert.equal(links[1].closest('[data-court-group]').dataset.courtGroup,'indoor');const checkLinks=()=>assert.deepEqual([...groups.querySelectorAll('.court-group-book a')],links);
let fail=false;
w.fetch=async()=>({ok:!fail,json:async()=>({version:1,courts})});
w.AbortSignal.timeout=()=>undefined;
Object.defineProperty(w.document,'hidden',{value:false,configurable:true});
w.eval(fs.readFileSync('site/court-status.js','utf8'));
(async()=>{try{await new Promise(r=>setTimeout(r,25));assert.equal(groups.querySelectorAll('.court-tile').length,9);assert.equal(groups.children[1],weather);checkLinks();fail=true;w.document.dispatchEvent(new w.Event('visibilitychange'));await new Promise(r=>setTimeout(r,25));assert.equal(groups.querySelectorAll('.court-unavailable').length,2);assert.equal(groups.children[1],weather);checkLinks();fail=false;w.document.dispatchEvent(new w.Event('visibilitychange'));await new Promise(r=>setTimeout(r,25));assert.equal(groups.querySelectorAll('.court-tile').length,9);assert.equal(groups.children[1],weather);checkLinks();console.log('Facility weather tile survives refresh, failure and recovery');}finally{w.close()}})().catch(e=>{console.error(e);process.exitCode=1});

for(const [date,expected] of [['2027-03-31T21:59:00Z',false],['2027-03-31T22:00:00Z',true],['2027-07-01T10:00:00Z',true],['2027-10-31T22:59:00Z',true],['2027-10-31T23:00:00Z',false]]){
 const d=new JSDOM(html,{url:'https://neu.ntc93.de/',runScripts:'outside-only'});
 const v=d.window,NativeDate=v.Date;
 v.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[date]))}};
 const source=fs.readFileSync('site/club-enhancements.js','utf8');
 v.eval(source.slice(source.indexOf('/* Outdoor booking shortcut:')));
 const link=v.document.querySelector('[data-summer-booking]');
 assert.equal(!link.hidden,expected,date);
 const outdoor=v.document.querySelector('[data-court-group="outdoor"] .court-group-book');
 const indoor=v.document.querySelector('[data-court-group="indoor"] .court-group-book');
 assert.equal(!outdoor.hidden,expected,date+' outdoor');
 assert.equal(indoor.hidden,false,date+' indoor');
 assert.equal(link.parentElement.classList.contains('has-summer-booking'),expected,date);
 d.window.close();
}
console.log('Seasonal quick link verified at summer boundaries in Berlin time');
