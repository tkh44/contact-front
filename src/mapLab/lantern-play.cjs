'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
const base=host?host+'.lamp':pathToFileURL(resolve(dir,'index.html')).href+'#lamp';
async function test(b,width){
  const touch=width<=850,shut=width===320,early=width!==844;
  const page=await b.newPage({viewport:{width,height:width===844?390:touch?844:960},
    isMobile:touch,hasTouch:touch,reducedMotion:shut?'reduce':'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  page.setDefaultTimeout(9000);
  const item=(sel,text)=>text?page.locator(sel).filter({hasText:text}):page.locator(sel);
  const tap=(sel,text)=>item(sel,text)[touch?'tap':'click']();
  const expect=(sel,t,timeout=18000)=>item(sel,t).waitFor({timeout});
  const read=s=>item(s).textContent();
  const photo=name=>({path:resolve(dir,(host?'host':'local')+width+'-'+name+'.jpg'),quality:90});
  const capture=async name=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.screenshot(photo(name));
  };
  try{
    await page.goto(base+(shut?'.1':early?'':'.23'));
    await expect('#lampBox');await capture('station');
    await tap('#clockHelp');await expect('#body','36 seconds');await tap('#ok');
    await item('#advanceLamp').press('End');
    await expect('#sweepTime','+36s');assert.equal(await read('#clock'),'00:00');
    await tap('#liveLamp');await expect('#sweepTime','36s sweep');
    if(shut){
      assert(await item('#leadPair').isHidden());await expect('#sweepState','Gate shut');
    }else{
      await expect('#leadPair',early?'00:20':'00:23');
      await tap('#leadPair');await tap('#undo');
      assert(await item('#leadPair').isVisible());
      await tap('#toMission');
    }
    for(const gap of shut?[0]:early?[20,23]:[23]){
      if(gap){
        await tap(gap===20?'#atTwenty':'#atLater');await capture('forecast'+gap);
        await tap('#leadPair');
      }else await tap('#byDrain');
      for(let i=0;i<3;i++)await tap('#speed');
      assert.equal(await read('#speed'),'8×');
      await tap('#go');
      if(gap){
        await expect('#followPair');await expect('#go','Start');
        assert.equal(await read('#clock'),'00:'+gap);
        await capture('held'+gap);await tap('#followPair');
        await expect('#undo','(4)');await tap('#go');
      }
      await expect('#losses',(gap===20?'5':'6')+' of 6',100000);
      await capture('bus'+gap);await tap('#next');
      await expect('#body',gap===20?'both time cards':'counted five');
      assert.equal(await item('#body .passenger.Safe').count(),gap===20?5:6);
      if(gap===20)await expect('#body .passenger.Lost','Petar Ilan');
      await capture('roll'+gap);await item('#body canvas').screenshot(photo('night'+gap));
      console.log(width,gap,await read('#clock'),await read('#losses'));
      if(gap===20)await tap('#body button','Try the same night');
      else{await tap('#ok');await tap('#again')}
      await expect('#lampBox');assert.equal(await read('#clock'),'00:00');
      assert.equal(await item('#shiftList [data-state=Lost]').count(),0);
    }
    assert.deepEqual(errors,[]);
  }catch(e){
    await capture('error').catch(()=>{});
    console.error(width,errors.slice(0,3),e.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,270));process.exitCode=1;
  }finally{await page.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{for(const w of process.argv.slice(3).map(Number))await test(b,w)}
  finally{await b.close()}
})();
