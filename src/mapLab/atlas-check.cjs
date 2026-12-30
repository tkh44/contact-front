'use strict';
// A fresh tab for each layout. Exercise cancellation both ways.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]);
const hosted=process.env.LAB_URL;
const address=hosted?hosted+'.campaign':pathToFileURL(resolve(dir,'index.html')).href+'#campaign';
const keys=['light','anne','plain','siversk','shift','estate','gate','dusk','right','last'];
async function page(b,w,h){
  const phone=w<=850;
  const p=await b.newPage({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
  const errors=[];let allow=false;
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>allow?d.accept():d.dismiss());
  p.setDefaultTimeout(12000);
  const read=s=>p.textContent(s);
  const click=async(s,t)=>{
    const el=t?p.locator(s).filter({hasText:t}):p.locator(s);
    if(phone)await el.tap();else await el.click();
  };
  const visual=async name=>{
    const widths=await p.evaluate(()=>['html','body','#atlas','#itinerary','#district','#legList'].map(s=>{
      const n=document.querySelector(s);return [s,n.scrollWidth,n.clientWidth];
    }));
    for(const [s,r,c] of widths)assert(r<=c+1,s+' overflow '+r+' > '+c);
    await p.screenshot({path:resolve(dir,name+w+'.jpg'),quality:86});
  };
  try{
    await p.goto(address);
    await p.locator('#atlas').waitFor({timeout:30000});await visual('route');
    assert.equal(await p.locator('#legList button').count(),10);
    for(const [ix,key] of keys.entries()){
      await click('#legList [data-key='+key+']');
      assert.equal(await p.locator('#legList [aria-pressed=true]').count(),1);
      assert.match(await read('#chosenLeg h3'),new RegExp('^'+String(ix+1).padStart(2,'0')));
    }
    await click('#towns button:nth-child(5)');
    assert.match(await read('#chosenLeg h3'),/Two Bells/);
    await click('#towns button:nth-child(5)');
    assert.match(await read('#chosenLeg h3'),/Walking Shift/);
    await click('#chosenLeg button','day shift');
    await p.locator('#shiftList').waitFor();
    await click('#routeBook');await click('#followRoute');await p.locator('#act').waitFor();
    await click('#targets button','Low wall');await click('#routeBook');
    const recorded=await read('#undo');
    await click('#legList [data-key=estate]');await visual('wheel');
    await click('#chosenLeg button','Practice 06');assert(await p.isVisible('#atlas'));
    await click('#atlasClose');assert.equal(await read('#undo'),recorded);
    await click('#routeBook');await click('#legList [data-key=estate]');
    allow=true;await click('#chosenLeg button','Practice 06');
    assert.equal(await p.inputValue('#size'),'18');assert(await p.isVisible('#wheelDesk'));
    await click('#routeBook');await click('#followRoute');assert.equal(await read('#clock'),'00:00');
    assert.equal(await p.locator('#targets button').count(),1);
    await visual('reset');
    allow=false;
    await click('#targets button','Low wall');await click('#routeBook');
    await click('#longRoute');
    assert.equal(await p.getAttribute('#usualRoute','aria-pressed'),'true');
    allow=true;await click('#longRoute');
    assert.equal(await p.getAttribute('#longRoute','aria-pressed'),'true');
    assert.match(await read('#chosenLeg'),/hill/);await visual('long');
    await p.reload();await p.locator('#atlas').waitFor();
    assert.equal(await p.getAttribute('#longRoute','aria-pressed'),'true');
    for(const [key,n,size] of [['plain','03','18'],['estate','06','24']]){
      await click('#legList [data-key='+key+']');await click('#chosenLeg button','Practice '+n);
      assert.equal(await p.inputValue('#size'),size);
      if(key==='plain')assert(await p.isVisible('#battleRide'));
      await click('#routeBook');
    }
    await click('#followRoute');assert.equal(await p.getAttribute('#road','aria-pressed'),'true');
    await click('#routeBook');await click('#usualRoute');await click('#followRoute');
    assert.equal(await p.getAttribute('#road','aria-pressed'),'false');
    assert.deepEqual(errors,[]);
    console.log(w,h,'all ten entries, both shift markers, practice escape and return');
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{for(const [w,h] of [[320,740],[390,844],[844,390],[851,850],[1280,720],[1440,960]])await page(b,w,h)}
 finally{await b.close()}
})().catch(e=>{console.error(e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,320));process.exitCode=1});
