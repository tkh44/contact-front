'use strict';
// Give orders through the same controls that a reviewer sees.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]);
const hosted=process.env.LAB_URL;
const url=width=>hosted?hosted+(width===390?'.plain':'.plain.24'):require('node:url').pathToFileURL(resolve(dir,'index.html')).href;
async function play(b,width){
  const phone=width<700;
  const plan=width===320?'Once round':'Draw them west';
  const p=await b.newPage({viewport:{width,height:phone?844:960},hasTouch:phone,isMobile:phone,
    reducedMotion:width===320?'reduce':'no-preference'});
  p.setDefaultTimeout(13000);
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
  const wait=async(sel,text)=>p.locator(sel).filter({hasText:text}).waitFor({state:['#title','#status'].includes(sel)?'attached':'visible',timeout:75000});
  try{
    await p.goto(url(width));
    if(!hosted){
      await hit('[data-id=plain]');
      if(width!==390)await p.selectOption('#size','24');
    }
    await wait('#title','Harvest Plain');
    await wait('#plainWatch',width===390?'12 teams':'24 teams');
    await p.waitForTimeout(1700);
    await shot('plain');
    if(!phone){
      await hit('#staging');await hit('#groups button','Center');
      const f=p.locator('#field'),{width:w,height:h}=await f.boundingBox();
      const r=Math.min(w/960,h/640);
      await f.click({position:{x:w/2,y:h/2}});
      assert.match(await read('#startLine'),/No room/);
      const stake=()=>f.click({position:{x:w/2-342*r,y:h/2+176*r}});
      await stake();await wait('#startLine','Center in place');
      await hit('#undoPad');assert.equal(await p.isVisible('#undoPad'),false);
      await stake();await shot('deployment');
      await hit('#staging');
    }
    await hit('#playbook');await shot('plans');await hit('#body button',plan);
    await shot('routes');
    for(let i=0;i<3;i++)await hit('#speed');
    assert.equal(await read('#speed'),'8×');await hit('#go');
    await wait('#plainWatch',width===320?'→ E':'→ W');
    await wait('#go','Start');await shot('signal');
    const first=await read('#clock');
    if(width!==320){
      await hit('#swing');await hit('#dustRetry');await hit('#body button','Restore first signal');
      await p.locator('#dialog').waitFor({state:'hidden',timeout:24000});
      assert.equal(await read('#clock'),first);
      await hit('#swing');await shot('turn');
    }
    await hit('#go');
    await wait('#status','Victory');await shot('district');
    await hit('#next');assert.equal(await p.locator('canvas.raceSlip').count(),1);
    await wait('#body','horse');
    const pair=width===390?'Linnet':'Finch';
    assert.ok((await read('#body')).includes(pair));await shot('card');
    await hit('#body button','Across the River');await wait('#title','Siversk');
    assert.equal(await p.isVisible('#plainDesk'),false);
    await hit('[data-id=orchard]');await hit('#homeward');await hit('#manifest');
    await wait('#body','From Harvest Plain');
    assert.ok((await read('#body')).includes(pair));await shot('districtRoll');
    assert.deepEqual(errors,[]);
    console.log(width,plan,first,pair,'arrived in 10');
  }catch(e){
    await shot('failedHarvest').catch(()=>{});
    throw Error([width,await read('#clock'),await read('#report'),...errors,e.message.slice(0,145)].join(' '));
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
