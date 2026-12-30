'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
async function play(b,w){
  const full=[390,1440].includes(w),large=[1440,320].includes(w),h=w===844?390:w===320?740:w===390?844:960;
  const url=host?host+'.wheel'+(large?'.24':''):pathToFileURL(resolve(dir,'index.html')).href+'#wheel';
  const touch=w<=850;
  const p=await b.newPage({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,reducedMotion:w===320?'reduce':'no-preference'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());p.setDefaultTimeout(18000);
  const read=s=>p.textContent(s);
  const wait=async(s,t,timeout=35000)=>p.locator(s).filter({hasText:t}).waitFor({timeout});
  const hit=async(s,t)=>{
    const el=t?p.locator(s).filter({hasText:t}):p.locator(s);
    await el[touch?'tap':'click']();
  };
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
    await p.screenshot({path:resolve(dir,(host?'host':'desk')+w+'-'+name+'.jpg'),quality:88});
  };
  const idle=()=>p.locator('#seeking').waitFor({state:'hidden',timeout:55000});
  const jump=async title=>{await hit('#jump button',title);await idle()};
  const time=large?'04:43':'05:24';
  const last=large?'08:38':'06:59';
  try{
    await p.goto(url);await wait('#nowTitle','Give up');
    if(large&&!host)await hit('#watchOther');
    assert.equal(await read('#runtime'),last);
    assert.equal(await read('#clock'),'00:00');
    assert.equal(await read('#speed'),'8×');
    assert(!await p.isVisible('#drawFront'));
    assert(await p.locator('#take').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight));
    await shot('opening');
    await hit('#guide');await wait('#body','The arrows');await hit('#ok');
    await hit('#bothSidesView');assert.equal(await read('#bothSidesView'),'Field view');
    await hit('#bothSidesView');
    await hit('#guideLines');assert.equal(await p.getAttribute('#guideLines','aria-pressed'),'false');
    await hit('#guideLines');await hit('[data-sector=A]');await hit('#fit');
    await hit('#go');await wait('#clock',/^00:0[2-9]/);await hit('#go');
    const stopped=await read('#clock');assert.notEqual(stopped,'00:00');
    await hit('#jump button','Return');await hit('#leaveSeek');
    await idle();assert.equal(await read('#clock'),stopped);
    await hit('#reset');await idle();assert.equal(await read('#clock'),'00:00');
    if(full){
      await hit('#go');await wait('#nowTitle','Turn at',65000);await shot('turn');
      await wait('#nowTitle','arsenal bell',130000);await shot('alarm');
      await wait('#nowTitle','Back to',95000);await shot('counter');
      await wait('#go','Replay',120000);
      assert.equal(await read('#clock'),last);
      assert.match(await read('#nowStory'),/2 of 3/);assert.equal(await p.locator('#roundTrip [data-in]').count(),4);
      assert(!await p.isVisible('#debrief'));await shot('finish');
      await hit('#take','Try the return');await idle();
    }else{
      await jump('Turn east');await shot('turn');
      await p.locator('#scrub').press('Home');await idle();assert.equal(await read('#clock'),'00:00');
      await jump('Arsenal');await shot('alarm');await jump('Return');
    }
    assert.equal(await read('#clock'),time);assert(await p.isVisible('#decision'));await shot('decision');
    await hit('#take');assert.equal(await read('#clock'),time);
    assert(!await p.isVisible('#show'));assert(await p.isVisible('#drawFront'));
    assert.equal(await read('#status'),'Paused');assert.equal(await read('#speed'),'1×');
    await hit('#completeWheel');await shot('player');
    if(full){
      for(let i=0;i<3;i++)await hit('#speed');
      await hit('#go');
      if(large){
        await wait('#report','head start',70000);
        assert.equal(await read('#status'),'Paused');
        await hit('#retake');await hit('#go');
      }
      await wait('#status','Victory',105000);
      assert.equal(await read('#clock'),last);await shot('victory');
      await hit('#next');await wait('#heading','horse');assert.match(await read('#body'),/Tank 2 · full circuit/);await hit('#ok');
    }
    await hit('#reset');await hit('#watchWheel');await hit('#watchOther');
    assert.equal(await read('#runtime'),large?'06:59':'08:38');
    await hit('#routeBook');await wait('#atlasTitle','Two Bells');
    assert.equal(await p.locator('[data-filed]').count(),0);
    await hit('#followRoute');await wait('#routeName','First Light');
    assert(!await p.isVisible('#show'));
    assert.deepEqual(errors,[]);
    console.log(w,'choice at',time,full?'complete film and manual return '+last:'jumps and orders','cancel, change, rewind, exit passed');
  }catch(e){
    await shot('failed').catch(()=>{});
    console.error(w,e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,260),errors.slice(0,2),await read('#clock').catch(()=>'?'));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{for(const w of process.argv.slice(3).map(Number))await play(b,w)}
  finally{await b.close()}
})();
