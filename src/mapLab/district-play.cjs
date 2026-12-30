'use strict';
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
async function test(browser,width){
  const large=width===1440||width===844,wide=width===320||width===844;
  const url=(host?host+'.farm':pathToFileURL(resolve(dir,'index.html')).href+'#farm')+(large?'.24':'');
  const touch=width<900,height=width===844?390:touch?844:960;
  const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:wide?'reduce':'no-preference'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  p.setDefaultTimeout(14000);
  const el=(s,t)=>t?p.locator(s).filter({hasText:t}):p.locator(s);
  const tap=(s,t)=>el(s,t)[touch?'tap':'click']();
  const wait=(s,t,timeout=60000)=>el(s,t).waitFor({timeout});
  const read=s=>p.textContent(s);
  const picture=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    await p.screenshot({path:resolve(dir,(host?'web':'lab')+width+'-'+name+'.jpg'),quality:91});
  };
  try{
    await p.goto(url);await wait('#battleRide',null,20000);
    assert.equal(await p.inputValue('#size'),large?'24':'18');
    await picture('field');await tap('#guide');await wait('#body','45 continuous');await tap('#ok');
    await tap('#battleRide');for(let i=0;i<3;i++)await tap('#speed');
    await tap('#go');await wait('#dustRetry');await wait('#go','Start');await tap('#go');
    await wait('#farmControl');await wait('#go','Start');await picture('card');
    const at=await read('#clock');
    assert.equal(at,large?'01:28':'02:06');
    await tap('#coverF');await wait('#undo','(1)');await tap('#undo');await tap('#toMission');
    if(process.env.LOSE){
      await tap('#bothF');await tap('#go');
      for(let i=0;i<10;i++){
        await wait('#go',/Start|Ended/);
        if(await read('#status')!=='Paused')break;
        for(const id of ['#finchF','#wickF'])if((await read(id)).includes('Stopped'))await tap(id);
        await tap('#go');
      }
      assert.equal(await read('#status'),'Withdrawal');await picture('cut');
      await tap('#again');await wait('#go','Start');await wait('#farmControl');
      assert.equal(await read('#clock'),at);
    }
    await tap('#coverF');await tap(wide?'#wideF':'#bothF');await picture('routes');
    await tap('#go');
    let stops=0;
    for(let j=0;j<10;j++){
      await wait('#go',/Start|Ended/,100000);
      if(await read('#status')!=='Paused')break;
      const idle=el('#rideDesk button[data-wait]');
      assert(await idle.count());
      await picture('stop'+stops);stops++;
      while(await idle.count())await idle.first()[touch?'tap':'click']();
      await tap('#go');
    }
    const final=await read('#clock');
    assert.equal(await read('#status'),'Victory');await picture('return');
    assert.equal(final,large?wide?'05:23':'04:42':wide?'05:52':'05:01');
    await tap('#next');await wait('#body','to Orchard');await picture('slip');
    if(process.env.RETRY){
      await tap('#ok');await tap('#retryF');await wait('#go','Start');await wait('#farmControl');
      assert.equal(await read('#clock'),at);
      assert.equal(await p.isDisabled('#undo'),true);
    }else{
      await tap('#body button','10 · See');await wait('#body','From Harvest Plain');
      await wait('#body','Finch · 3');await wait('#body','Wick · 11');await picture('last');
      await tap('#ok');assert.equal(await read('#title'),'Orchard Vale · Last Post');
    }
    assert.deepEqual(errors,[]);
    console.log(width,large?24:18,at,wide?'lanes':'straight',stops,'stops',final,process.env.RETRY?'restored':'carried 14 to Last Post');
  }catch(e){
    await picture('failed').catch(()=>{});
    console.error(width,e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,230),errors.slice(0,2),await read('#clock').catch(()=>'?'));process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{for(const w of process.argv.slice(3).map(Number))await test(b,w)}
 finally{await b.close()}
})();
