'use strict';
const {chromium}=require('playwright');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
async function test(b,screen){
  const [width,height]=screen.split('x').map(Number);
  const many=[320,844,1440].includes(width),touch=width<900;
  const p=await b.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:width===320?'reduce':'no-preference'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const url=(host?host+'.turn':pathToFileURL(resolve(dir,'index.html')).href+'#turn')+(many?'.24':'');
  const el=(s,t)=>t?p.locator(s).filter({hasText:t}):p.locator(s);
  const read=s=>el(s).textContent();
  const tap=(s,t)=>el(s,t)[touch?'tap':'click']();
  const wait=(s,t,timeout=24000)=>el(s,t).waitFor({timeout});
  p.setDefaultTimeout(12000);
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    if(await el('#walk').isVisible())assert(await el('#walk').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await p.screenshot({path:resolve(dir,(host?'private':'local')+screen+name+'.jpg'),quality:92});
  };
  try{
    await p.goto(url);await wait('#walk');assert.equal(await read('#walkName'),'Fort Veyra');
    assert.equal(await p.inputValue('#size'),many?'24':'18');
    assert(await el('#walkTrace').isHidden());await shot('fort');
    for(const [x,z,key] of [[-412,-409,'COURT'],[406,-413,'ARSENAL'],[-427,419,'STABLES'],[405,419,'GARDENS']]){
      const photo=el('#contactSheet'),box=await photo.boundingBox();
      await photo[touch?'tap':'click']({position:{x:box.width*(x+720)/1440,y:box.height*(z+720)/1440}});
      assert.match(await read('#walkIndex'),new RegExp(key));
      assert(await el('#walkTrace').isVisible());
      if(key==='STABLES')assert.match(await read('#walkRoute'),/2.36 km/);
      if(key==='GARDENS')assert.match(await read('#walkRoute'),/2.45 km/);
    }
    await shot('turn');await tap('#walkClear');assert(await el('#walkTrace').isHidden());
    await tap('#walkChoices button','Gardens');await tap('#walkPlans','Plot this plan');
    const count=await read('#undo');assert(count.includes(many?'11':'9'));
    await shot('orders');await tap('#walkGround');
    await tap('#walkChoices button','Stables');assert(await el('#walkPlans').isHidden());
    assert(await el('#walkTrace').isHidden());await tap('#walkDone');
    assert.equal(await read('#undo'),count);assert.equal(await read('#clock'),'00:00');
    if(!process.env.FULL){
      await tap('#reset');await tap('#council');await tap('#body button','Take the fountain walk');
      assert.equal(await read('#undo'),count);assert.deepEqual(errors,[]);
      console.log(screen,count,'four quarters, both openings agree');return;
    }
    for(let i=0;i<3;i++)await tap('#speed');
    await tap('#go');await wait('#feedback','Drill paused',155000);
    assert.equal(await read('#clock'),many?'04:44':'06:55');await shot('recall');
    const time=await read('#clock');
    await tap('#walkGround');await tap('#walkChoices button','Arsenal');
    await tap('#walkDone');assert.equal(await read('#clock'),time);
    console.log(screen,'recall at',time);
    if(many){
      await tap('#relieve');await tap('#backToYard');await tap('#body button','Switchboard');
      await el('#dialog').waitFor({state:'hidden',timeout:65000});assert.equal(await read('#clock'),time);
      await tap('#retake');
    }else await tap('#relieve');
    await tap('#go');await wait('#debrief',/victory/i,110000);await shot('back');
    console.log(screen,await read('#clock'),await read('#losses'));
    assert.equal(await read('#clock'),many?'06:03':'09:41');
    await tap('#next');await wait('#body','Break the Line');await shot('letter');
    await tap('#body button','Break the Line');await wait('#passDesk');
    assert(await el('#walkGround').isHidden());assert.deepEqual(errors,[]);
  }catch(e){
    await shot('error').catch(()=>{});
    console.error(screen,errors.slice(0,2),await read('#clock').catch(()=>'?'),e.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,250));process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{for(const size of process.argv.slice(3))await test(browser,size)}
 finally{await browser.close()}
})();
