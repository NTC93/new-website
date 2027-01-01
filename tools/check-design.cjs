// Verify shared design CSS and responsive rendering on generated preview pages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve('site');
const css = fs.readFileSync(path.join(root,'club-enhancements.css'),'utf8');
const hash = crypto.createHash('sha256').update(css).digest('hex').slice(0,12);
assert.match(css,/--ntc-font:/);
assert.match(css,/--ntc-heading-1:/);
assert.ok(!/@font-face\s*\{|@import\s+url/i.test(css),'No external font imports in shared design CSS');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
  try {
    let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    let file=path.resolve(root,'.'+pathname);
    if(file!==root&&!file.startsWith(root+path.sep)) throw Error('invalid path');
    if(fs.existsSync(file)&&fs.statSync(file).isDirectory()) file=path.join(file,'index.html');
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()||file.endsWith('.php')) {res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
  } catch {res.writeHead(404);res.end();}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({headless:true});
    const origin='http://127.0.0.1:'+server.address().port;
    const routes=['/','/matchcenter/','/mannschaften/','/jugend/','/jugendteams/','/trainingskonzept/','/termine/','/news/','/beitraege/','/ntc-informationen/','/sponsoren/','/gastronomie/','/anfahrt/','/tennishalle/','/vorstand/'];
    const widths=[320,390,768,1280,1440];
    const overflows=[];
    let checked=0;
    for(const width of widths){
      const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      for(const route of routes){
        const file=path.join(root,route.slice(1),'index.html');
        if(!fs.existsSync(file)){console.log('Route not generated:',route);continue;}
        const page=await ctx.newPage();
        const response=await page.goto(origin+route,{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200,route);
        await page.locator('link[href="/club-enhancements.css?v='+hash+'"]').waitFor({state:'attached'});
        const instagram='https://www.instagram.com/neuenhagenertc93/';
        const socialNav=page.locator('header #nav > a.nav-instagram');
        const socialFooter=page.locator('footer .footlinks > a.foot-instagram');
        for(const link of [socialNav,socialFooter]){
          assert.equal(await link.count(),1,route+' Instagram link');
          assert.equal(await link.getAttribute('href'),instagram);
          assert.equal(await link.getAttribute('target'),'_blank');
          assert.match(await link.getAttribute('rel'),/\bnoopener\b/);
          assert.equal(await link.locator('svg[aria-hidden="true"]').count(),1);
        }
        if(width>=1101) assert.ok(await socialNav.isVisible(),route+' desktop Instagram link');
        else {
          await page.locator('header .menu').click();
          assert.ok(await socialNav.isVisible(),route+' mobile Instagram link');
          await page.locator('header .menu').click();
        }
        assert.ok(await socialFooter.isVisible(),route+' footer Instagram link');
        const s=await page.evaluate(()=>{
          const style=getComputedStyle(document.body);
          return {nav:!!document.querySelector('body>header>.nav'),font:style.fontFamily,size:style.fontSize,
            width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
            hasMain:!!document.querySelector('main')};
        });
        if(route==='/'){
          const layout=await page.evaluate(()=>{const card=document.querySelector('[data-matchcenter="home"] .match-shell'),link=card.querySelector('.match-link'),a=card.getBoundingClientRect(),b=link.getBoundingClientRect();return {inside:b.left>=a.left-1&&b.right<=a.right+1&&b.top>=a.top&&b.bottom<=a.bottom,buttons:document.querySelectorAll('.hero-controls button').length}});
          assert.ok(layout.inside,'Matchcenter link outside card at '+width);assert.equal(layout.buttons,3,'Duplicate hero animation controls');
          // Verify the live slider at every responsive width, not just its first (drone) frame.
          const slides=await page.locator('.hero .slides > .slide').count();
          let photos=0;
          for(let i=0;i<slides;i++){
            const item=await page.evaluate(()=>{
              const hero=document.querySelector('.hero'),slide=hero.querySelector('.slides > .slide.active');
              if(!slide)return null;
              const photo=slide.matches('img')?slide:slide.querySelector('.hero-event-photo');
              const bounds=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
              return {tag:slide.tagName,hasPhoto:!!photo,
                fit:getComputedStyle(photo||slide).objectFit,position:getComputedStyle(photo||slide).objectPosition,
                frame:photo?bounds(photo):null,hero:bounds(hero)};
            });
            assert.ok(item,'Missing active hero slide at '+width);
            if(item.hasPhoto){
              photos++;
              assert.equal(item.fit,'cover','Photo must remain full-bleed at '+width);
              assert.notEqual(item.position,'50% 55%','Old lower crop still active at '+width);
              assert.ok(item.frame.width>0&&item.frame.height>0,'Missing photo area at '+width);
              assert.ok(item.frame.left>=item.hero.left-1&&item.frame.right<=item.hero.right+1&&item.frame.top>=item.hero.top-1&&item.frame.bottom<=item.hero.bottom+1,'Photo area outside hero at '+width);
              assert.ok(item.frame.width>=item.hero.width-1&&item.frame.height>=item.hero.height-1,'Existing full-size hero layout changed at '+width);
            }else{
              if(item.tag==='VIDEO'){assert.equal(item.fit,'cover','Drone layout changed at '+width);assert.equal(item.position,'50% 50%','Drone crop changed at '+width);}
            }
            await page.locator('#next').click();
          }
          assert.ok(photos>=1,'No still photos verified at '+width);
        }
        if(route==='/jugend/'){
          const actions=await page.evaluate(()=>{
            const button=(selector)=>{
              const a=document.querySelector(selector);
              if(!a)return null;
              const css=getComputedStyle(a);
              return {arrow:a.textContent.includes('↗'),radius:css.borderTopLeftRadius,height:a.getBoundingClientRect().height};
            };
            return {
              training:button('.detail-mast .detail-action[href="/trainingskonzept/"]'),
              contact:button('.youth-contact .detail-action[href="/anfahrt/"]'),
              booking:button('header .booking[href^="https://ntc93v8.ebusy.de/"]')
            };
          });
          for(const [name,action] of Object.entries(actions)){
            assert.ok(action,'Missing '+name+' action at '+width);
            assert.equal(action.arrow,name==='booking',name+' arrow at '+width);
            assert.equal(action.radius,'6px',name+' radius at '+width);
            if(name!=='booking'||action.height>0) assert.ok(action.height>=44,name+' height at '+width);
          }
        }
        if(s.nav){assert.match(s.font,/Segoe UI/);assert.equal(s.size,'16px',route+' '+width);}
        assert.ok(s.hasMain,route+' missing main');
        if(s.scroll>s.width+2) overflows.push({route,width,scroll:s.scroll});
        checked++;
        await page.close();
      }
      await ctx.close();
    }
    assert.ok(checked>=widths.length*10,'Insufficient representative pages');
    console.log('Responsive computed typography and cache hash verified:',checked,'page/viewport combinations.');
    // Report pre-existing or new overflow transparently rather than masking it with overflow:hidden.
    if(overflows.length) console.log('::warning::Horizontal overflow requires visual review: '+JSON.stringify(overflows));
    else console.log('No document-level horizontal overflow on sampled routes.');
  } finally {if(browser)await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
