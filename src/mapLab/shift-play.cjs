'use strict';
// The entire input sequence uses visible controls. An ordinary playthrough
// takes about two minutes at 4× speed. No game state is injected.
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const folder=resolve(process.argv[2]);
const url=process.env.LAB_URL?process.env.LAB_URL+'.shift':pathToFileURL(resolve(folder,'index.html')).href;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{
  const errors=[];
  await Promise.all((process.argv.includes('--through')?[1440]:[390,1440,320]).map(async width=>{
    const phone=width<700,open=width===1440;
    const p=await b.newPage({isMobile:phone,hasTouch:phone,viewport:{width,height:phone?844:942},
      reducedMotion:width===320?'reduce':'no-preference'});
    p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
    const hit=async(sel,filter)=>{
      const x=filter?p.locator(sel).filter({hasText:filter}):p.locator(sel);
      if(phone)await x.tap();else await x.click();
    };
    const group=n=>hit('#groups button',n),to=n=>hit('#targets button',n);
    const shot=async name=>{
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:resolve(folder,name+width+'.jpg'),quality:89});
    };
    await p.goto(url);
    if(!process.env.LAB_URL){await hit('[data-id=yard]');await hit('#linked')}
    await p.locator('#shiftList').waitFor();
    assert.equal(await p.locator('#shiftList button').count(),6);
    await hit('#guide');await hit('#ok');
    await hit('#roll');assert.equal(await p.locator('.passenger').count(),6);
    assert.equal(await p.locator('.life').count(),6);await hit('#ok');
    await group('Line');await to('Line box');
    if(open){await group('Watch');await to('Parcel gate')}
    await shot('sun');
    await hit('#speed');await hit('#speed');await hit('#go');
    await p.locator('#manual').waitFor({timeout:40000});
    if(open)await p.locator('#report').filter({hasText:'wedged'}).waitFor({timeout:35000});
    await hit('#manual');await p.locator('#next').waitFor();
    assert.match(await p.textContent('#losses'),open?/Gate open/:/Gate shut/);
    await hit('#roll');assert.match(await p.innerText('#body'),/HILL CLEAR/);await hit('#ok');
    await hit('#next');await shot('moon');
    const initial=await p.innerText('#shiftList');
    assert(!/NaN/.test(await p.innerText('body')));
    assert.equal(await p.locator('#targets button').filter({hasText:'Parcel'}).count(),Number(open));
    await hit('#speed');await hit('#speed');
    if(open){
      for(const pair of ['Brake','Line','Watch']){await group(pair);await to('Lower stop')}
      await hit('#go');
    }else{
      await group('Line');await to('Drain walk');await hit('#append');
      await to('Switchback');await to('Lower stop');await hit('#go');
      await p.locator('#recall').waitFor({timeout:95000});
      await hit('#recall');
      assert.equal(await p.textContent('#status'),'Paused');
      assert.equal(await p.textContent('#undo'),'Undo order (6)');
      await hit('#go');
    }
    await p.locator('#debrief').waitFor({timeout:100000});
    const safe=await p.locator('#shiftList button[data-state=Safe]').count();
    const lost=await p.locator('#shiftList button[data-state=Lost]').count();
    assert.equal(safe+lost,6);
    assert.equal(safe,open?3:6);
    await shot('return');
    await hit('#roll');assert.equal(await p.locator('.passenger.Safe').count(),safe);
    assert.equal(await p.locator('.passenger.Lost').count(),lost);
    assert.match(await p.innerText('#body'),open?/spell Rina Sol/:/fare he owes/);
    await p.screenshot({path:resolve(folder,'roll'+width+'.jpg'),quality:90});
    if(process.argv.includes('--through')){
      await hit('#body button','Take these tickets');
      return require('./last-play.cjs')(b,width,errors,p);
    }
    await hit('#ok');
    await hit('#again');
    assert.equal(await p.textContent('#clock'),'00:00');
    assert.equal(await p.innerText('#shiftList'),initial);
    assert.equal(await p.locator('#targets button').filter({hasText:'Parcel'}).count(),Number(open));
    console.log(width,open?'parcel dash':'drain walk and recall',safe,'home. Retry kept receipt.');
    await p.close();
  }));
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,400));process.exitCode=1});
