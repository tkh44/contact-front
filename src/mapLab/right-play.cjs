'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]),hosted=process.env.LAB_URL;
const url=width=>hosted?hosted+(width===390?'.right':'.gate'):require('node:url').pathToFileURL(resolve(dir,'index.html')).href;
async function play(b,width){
  const phone=width<700,road=!phone;
  const p=await b.newPage({viewport:{width,height:phone?844:960},hasTouch:phone,isMobile:phone,
    reducedMotion:width===320?'reduce':'no-preference'});
  p.setDefaultTimeout(16000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const hit=async(sel,text)=>{
    const button=text?p.locator(sel).filter({hasText:text}):p.locator(sel);
    if(phone)await button.tap();else await button.click();
  };
  const read=sel=>p.textContent(sel);
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    if(!await p.isVisible('#dialog'))await p.evaluate(()=>scrollTo(0,0));
    await p.screenshot({path:resolve(dir,name+width+'.jpg'),quality:89});
  };
  try{
    await p.goto(url(width));
    if(!hosted)await hit('[data-id=gate]');
    const fast=async()=>{for(let i=0;i<3;i++)await hit('#speed')};
    const wait=(sel,text,timeout=75000)=>p.locator(sel).filter({hasText:text}).waitFor({timeout});
    if(width===390){
      if(!hosted)await hit('#reverse');
    }else{
      await hit(road?'#mainRoad':'#bothSides');await fast();await hit('#go');
      await wait('#status','Victory',120000);
      await hit('#next');await hit('#body button','Hold this ground at dawn');
    }
    await p.locator('#exitDesk').waitFor();
    assert.match(await read('#ground'),width===390?/Practice/:road?/From 07 · Platform/:/From 07 · Warm room/);
    await shot('initial');await hit('#go');await shot('escort');
    const pick=p.locator('#body select');
    await pick.nth(2).selectOption('Pine');
    assert(await p.isDisabled('#body button.full'));
    await pick.nth(2).selectOption('Saw');
    if(width!==390)await pick.nth(3).selectOption('now');
    await hit('#body button.full');await hit('#reserveOrder');await shot('line');
    await fast();await hit('#go');
    const signal=async text=>{
      await wait('#manual',text);
      assert.equal(await read('#status'),'Paused');await hit('#manual');
    };
    await signal('Send both ambulances');
    if(width===390)await signal('Release late escort');
    await signal('Send District Six');
    await p.locator('#fold').waitFor({timeout:90000});await shot('atSix');
    if(width===390){
      await hit('#backAt');await hit('#body button','Six clear');
      await p.locator('#dialog').waitFor({state:'hidden',timeout:45000});
    }
    assert.equal(await read('#status'),'Paused');
    await hit('#tailboard');assert.equal(await pick.first().inputValue(),'Heath');
    await hit('#body button','Take the tailboard');await hit('#fold');
    for(let i=0;i<8;i++){
      await wait('#status',/Victory|Paused|Withdrawal/,90000);
      if(await read('#status')!=='Paused')break;
      await hit('#tools');
    }
    assert.equal(await read('#status'),'Victory');
    console.log(width,await read('#ground'),await read('#clock'),await read('#message'));
    await hit('#next');await shot('lastOut');
    await hit('#body button','Take this column to Orchard');await hit('#manifest');
    assert.match(await read('#body'),/HEATH FIRST/);assert.match(await read('#body'),/Pine · walked ahead/);
    await shot('firstIn');await hit('#ok');
    await hit('#closePlan');await shot('wall');
    if(width!==390){
      await fast();await hit('#go');
      for(const key of ['#manual','#manual','#come','#debrief']){
        const target=p.locator(key+':visible');
        for(let n=0;n<12;n++){
          await target.or(p.locator('#repair:enabled:visible')).first().waitFor({timeout:100000});
          if(await target.isVisible())break;
          await hit('#repair');
        }
        if(key!=='#debrief')await hit(key);
      }
      assert.match(await read('#result'),/DISTINCTION/);await shot('through');
      console.log(width,'Orchard',await read('#clock'),await read('#message'));
      await hit('#next');assert.match(await read('#body'),/The tea is cold/);await hit('#dialog .close');
    }
    await hit('[data-id=anne]');
    assert(!await p.isVisible('#exitDesk'));assert.deepEqual(errors,[]);
  }catch(e){
    await shot('failedDawn').catch(()=>{});
    throw Error([width,await read('#clock'),await read('#report'),...errors,e.message.slice(0,180)].join(' '));
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{
    const widths=process.argv.slice(3).map(Number);
    for(const w of widths.length?widths:[390,1440,320]){
      try{await play(b,w)}catch(e){console.error(e.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,350));process.exitCode=1}
    }
  }finally{await b.close()}
})();
