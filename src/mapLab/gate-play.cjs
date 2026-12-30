'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]),hosted=process.env.LAB_URL;
const url=hosted?hosted+'.gate':require('node:url').pathToFileURL(resolve(dir,'index.html')).href;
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
    await p.goto(url);
    if(!hosted)await hit('[data-id=gate]');
    await p.locator('#beforeGate').waitFor();
    assert.equal(await p.locator('nav [aria-pressed=true]').count(),1);
    assert.equal(await p.locator('#groups button').count(),5);
    await shot('lodge');
    await hit('#lookBack');assert.equal(await p.locator('#body canvas').count(),2);
    await shot('paired');await hit('#ok');await hit('#beforeGate');
    const settings=p.locator('#body select');
    await settings.nth(0).selectOption('breach');await settings.nth(1).selectOption('2');
    await hit('#body button','Set field orders');
    assert.match(await read('#towState'),/Citadel/);
    await hit('#groups button','Attached');
    assert.match(await read('#teams'),/Crane · OTF Breach/);
    await hit('#beforeGate');await settings.nth(0).selectOption('mortar');await settings.nth(1).selectOption('1');
    await hit('#body button','Set field orders');assert.match(await read('#towState'),/waiting/);
    await hit('[data-mode=BOMB]');await hit('#targets button','Citadel');
    await hit('#undo');
    await hit(road?'#mainRoad':'#bothSides');await shot('paths');
    for(let i=0;i<3;i++)await hit('#speed');
    await hit('#go');
    await p.locator('#againArch').waitFor({timeout:40000});
    await shot('fight');
    await p.locator('#status').filter({hasText:'Victory'}).waitFor({timeout:95000});
    const roof=await read('#lodgeState');
    console.log(width,road?'road':'wings',await read('#clock'),roof);
    assert.equal(roof,road?'Lodge · 0 / 360':'Lodge · 219 / 360');
    await shot('held');await hit('#next');
    assert.match(await read('#body'),road?/PLATFORM LOADING/:/AID STATION OPEN/);
    assert.match(await read('#body'),/I cleared Bell Yard/);
    assert.equal(await p.locator('#body canvas').count(),2);await shot('correct');
    await hit('#ok');await hit('#againArch');await hit('#body button','Retry arch');
    await p.locator('#dialog').waitFor({state:'hidden',timeout:35000});
    assert.equal(await read('#status'),'Paused');
    assert.match(await read('#guardArch'),/Held/);
    await shot('retryGate');console.log(width,'arch retry',await read('#clock'));
    await hit('[data-id=anne]');assert.equal(await read('#title'),'Saint Anne');
    assert(!await p.isVisible('#passDesk'));assert.deepEqual(errors,[]);
  }catch(e){
    await shot('failedGate').catch(()=>{});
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
