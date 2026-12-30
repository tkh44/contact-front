'use strict';
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
const url=host?host+'.book':pathToFileURL(resolve(dir,'index.html')).href+'#book';
const {chapters}=require(resolve(dir,'journey.cjs'));
const names=['Orchard Vale','Saint Anne','Harvest Plain','Siversk','Bell Yard · Day','Fort Veyra Estate','Laurel Gate','Bell Yard · Night','Laurel Gate · Dawn','Orchard Vale · Last Post'];
async function test(b,w){
  const h=w===844?390:w===320?740:w<600?844:960;
  const phone=w<=850,part=w===844||w===320;
  const p=await b.newPage({viewport:{width:w,height:h},hasTouch:phone,isMobile:phone,reducedMotion:part?'reduce':'no-preference'});
  p.setDefaultTimeout(10000);
  const el=s=>p.locator(s),text=s=>p.textContent(s);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.dismiss());
  const tap=s=>el(s)[phone?'tap':'click']();
  const turn=async n=>{
    if(await el('#turnTo').isVisible())await p.selectOption('#turnTo',String(n));
    else await tap('#leafNav button:nth-child('+(n+1)+')');
    assert((await text('#fieldStamp')).includes(chapters[n][2]));
  };
  const shot=async name=>{
    await p.screenshot({path:resolve(dir,(host?'site':'desk')+w+'-'+name+'.jpg'),quality:93});
  };
  const check=async()=>{
    const spills=await p.evaluate(()=>[...document.querySelectorAll('#folio,#mast,#turnPage,#leafScroll,#leaf,#reading,#playReport')]
      .flatMap(e=>e.clientWidth+1<e.scrollWidth?[e.id]:[]));
    assert.deepEqual(spills,[]);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
    assert(await el('#storyField').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight+1));
  };
  try{
    await p.goto(url+(part?'.8':''));
    await el('#folio').waitFor({timeout:22000});await check();
    assert((await text('#storyTitle')).includes(part?'last row':'fifth bolt'));
    assert.equal(await el('#editions option').count(),3);
    if(!part){
      await tap('#nextLeaf');assert((await text('#chapterStamp')).includes('Saint Anne'));
      await tap('#priorLeaf');assert(await p.isDisabled('#priorLeaf'));
    }
    for(const i of [0,1,2]){
      await p.selectOption('#editions',String(i));
      for(const n of part?[0,5,7,9]:[0,1,2,3,4,5,6,7,8,9]){
        await turn(n);await check();
        assert.equal(await el('#leafScroll').evaluate(e=>e.scrollTop),0);
        assert(!/undefined|NaN|null/.test(await text('#reading')));
        if(n===7)assert((await text('#ordersReceived')).includes([5,6,3][i]+' of 6'));
        if(n===9)assert((await text('#reading')).includes(['Petar Ilan','on wages','Rina Sol'][i]));
        if(!i||n===7)await shot('page'+i+'-'+n);
      }
    }
    await tap('#nextLeaf');
    await el('#atlas').waitFor();
    assert.equal(await el('#legList [data-filed]').count(),0);
    await tap('#readStory');await p.selectOption('#editions','0');
    for(const j of part?[5,7]:names.keys()){
      await turn(j);await tap('#storyField');
      assert.equal(await el('#folio').isVisible(),false);
      assert.equal(await text('#title'),names[j]);assert.equal(await text('#clock'),'00:00');
      await tap('#routeBook');await tap('#readStory');
    }
    if(!part)for(const [n,exercise,sel,content] of [
      [0,'road','#road[aria-pressed=true]',''],
      [2,'farm','#rideDesk','District ride'],[2,'company','#rideDesk','District ride'],
      [5,'film','#watchOther','24'],[5,'fullFilm','#watchOther','18'],
      [7,'lamp','#leadPair','00:20'],[7,'later','#leadPair','00:23'],
      [9,'fare','#heading','The fare box']
    ]){
      await turn(n);await tap('[data-exercise='+exercise+']');await el(sel).waitFor();
      if(content)assert((await text(sel)).includes(content));
      if(exercise==='fare')await tap('#dialog .close');
      if(exercise==='company'||exercise==='farm')assert.equal(await p.inputValue('#size'),exercise==='farm'?'18':'24');
      await tap('#routeBook');await tap('#readStory');
    }
    if(w===1440){
      await tap('#priorLeaf');await p.keyboard.press('ArrowLeft');
      assert((await text('#chapterStamp')).includes('Bell Yard'));
      await p.keyboard.press('Escape');await el('#atlas').waitFor();
      await tap('#readStory');
    }
    await p.selectOption('#editions','1');await turn(7);await tap('#storyField');
    assert.equal(await text('#sweepState'),'Gate shut');
    await tap('#byDrain');await tap('#routeBook');await tap('#readStory');
    await turn(0);await tap('#storyField');assert(await p.isVisible('#folio'));
    await tap('#backToAtlas');await tap('#atlasClose');
    assert.equal(await text('#title'),'Bell Yard · Night');assert.equal(await text('#undo'),'Undo order (9)');
    assert.deepEqual(errors,[]);
    console.log(w,part?'12 pages + 2 fields':'30 pages + 10 fields and 8 exercises','closed gate and cancel intact');
  }catch(e){
    await shot('failed').catch(()=>{});
    console.error(w,e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,225),errors.slice(0,2));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{for(const w of process.argv.slice(3).map(Number))await test(b,w)}finally{await b.close()}
})();
