const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const items=[['2099-04-24','2099-04-24',['24. Apr'],'2099'],['2099-06-15','2099-06-20',['15.–20. Jun'],'2099'],['2099-06-30','2099-07-02',['30. Jun –','02. Jul'],'2099'],['2099-12-31','2100-01-02',['31. Dez –','02. Jan'],'2099–2100']];
(async()=>{for(const compact of ['full','compact']){
 const dom=new JSDOM('<main><div data-club-events="'+compact+'"></div></main>',{url:'https://neu.ntc93.de/termine/',runScripts:'outside-only'});
 const v=dom.window;
 v.fetch=async()=>({ok:true,json:async()=>({items:items.map(([date,end_date],i)=>({slug:'test-'+i,title:'Test '+i,data:{date,end_date}}))})});
 v.eval(fs.readFileSync('site/cms-public.js','utf8'));
 v.document.dispatchEvent(new v.Event('DOMContentLoaded'));
 await new Promise(r=>setTimeout(r,35));
 const rows=[...v.document.querySelectorAll('.club-event-date')];
 assert.equal(rows.length,items.length);
 rows.forEach((row,i)=>{assert.deepEqual([...row.querySelectorAll('.event-date-main')].map(e=>e.textContent),items[i][2]);assert.equal(row.querySelector('.event-date-year').textContent,items[i][3]);const weekday=row.querySelector('.event-date-weekday');if(i===0){assert.equal(weekday.textContent,'Freitag');assert.equal(row.firstElementChild,weekday)}else assert.equal(weekday,null)});
 dom.window.close();
}console.log('Single-day, multi-day, cross-month and cross-year event date badges verified')})().catch(e=>{console.error(e);process.exitCode=1});
