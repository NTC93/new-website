const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const script=fs.readFileSync('site/club-enhancements.js','utf8');
for(const [height,scroll,max] of [[900,30,100],[900,120,2000],[900,1,2]]){
 const dom=new JSDOM('<html><body><main>Beiträge</main></body></html>',{runScripts:'outside-only'});
 const w=dom.window;let y=0,clicked;
 Object.defineProperty(w,'innerHeight',{value:height});
 Object.defineProperty(w.document.documentElement,'scrollHeight',{value:height+max});
 Object.defineProperty(w,'scrollY',{get:()=>y});
 w.matchMedia=()=>({matches:false,addEventListener(){}});
 w.requestAnimationFrame=cb=>{cb();return 1};
 w.scrollTo=options=>{clicked=options;y=0;w.dispatchEvent(new w.Event('scroll'))};
 w.eval(script);
 const button=w.document.querySelector('.ntc-back-top');
 assert(button&&!button.classList.contains('is-visible'));
 y=scroll;w.dispatchEvent(new w.Event('scroll'));
 assert(button.classList.contains('is-visible'),'Visible on short as well as long scrollable pages');
 button.click();assert.equal(clicked.top,0);assert(!button.classList.contains('is-visible'));
 dom.window.close();
}
console.log('Back-to-top verified on short and long pages, including click to top.');
