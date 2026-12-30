'use strict';
// Give orders through the same controls that a reviewer sees.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]);
const hosted=process.env.LAB_URL;
const url=width=>hosted?hosted+(width===320?'.siversk':'.anne'):require('node:url').pathToFileURL(resolve(dir,'index.html')).href;
async function play(b,width){
  const phone=width<700;
  const plan=width===320?'west':phone?'east':'cover';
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
  const move=async(w,v)=>{await hit('#groups button',w);await hit('#targets button',v)};
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    if(!await p.isVisible('#dialog'))await p.evaluate(()=>scrollTo(0,0));
    await p.screenshot({path:resolve(dir,name+width+'.jpg'),quality:89});
  };
  const run=()=>hit('#go');
  const send=(n,job)=>hit('#truck'+n+' [data-job='+job+']');
  const wait=async(sel,text)=>p.locator(sel).filter({hasText:text}).waitFor({state:sel==='#title'?'attached':'visible',timeout:52000});
  try{
    await p.goto(url(width));
    if(width!==320){
      if(!hosted)await hit('[data-id=anne]');
      await wait('#report','finish telling');
      await shot('fork');
      await hit('#radio');assert.match(await read('#body'),/MILL BEND/);await hit('#ok');
      await send(2,'west');await hit('#undo');assert.match(await read('#truck2 small'),/Ready/);
      if(plan==='cover')await send(1,'fix');
      await move('Lark',plan==='east'?'East Silos':plan==='west'?'Mill Bend':'West Depot');
      await move('Finch',plan==='west'?'West Depot':'Cottage');
      for(const w of ['Otter','Kestrel'])await move(w,plan==='west'?'West Depot':'East Silos');
      if(plan!=='west')await send(2,'east');
      if(plan==='east')await send(3,'east');
      await shot('marked');
      for(let i=0;i<3;i++)await hit('#speed');
      assert.equal(await read('#speed'),'8×');await run();
      if(plan!=='east'){
        await wait('#clock',/^01:[34]/);await run();await shot('patrol');
        if(plan==='cover'){
          assert.match(await read('#truck1 small'),/Stopped/);
          await send(1,'west');
        }else{
          await send(2,'west');await send(3,'west');
        }
        await run();
      }
      await wait('#status','Victory');await shot('receipt');
      await hit('#next');
      assert.match(await read('#body'),/grease pencil|quartermaster/i);
      if(plan==='cover')assert.match(await read('#body'),/be sick/);
      await hit('#body button',plan==='east'?'Siversk':'Mountain service');
      assert.match(await read('#body'),plan==='east'?/SECOND CARRIER/:/GENERATOR/);
      await shot('quartermaster');
      await hit('#body button','Inspect the crossing');
    }else if(!hosted)await hit('[data-id=siversk]');
    await wait('#title','Siversk');
    await hit('#allocation');await shot('print');
    assert.equal(await p.locator('canvas.shopPrint').count(),1);
    if(width===320){
      await hit('#body button','One load');
      assert.equal(await p.locator('#groups button').filter({hasText:'East'}).textContent(),'East3 / 3');
    }else{
      assert.match(await read('#body'),/SIGNED AT SAINT ANNE/);
      await hit('#body button','One load');await hit('#allocation');await hit('#body button','Use Saint Anne order');
    }
    assert.match(await read('#spanWire'),width===390?/Steel Span/:/Rail Trestle/);
    await shot('river');
    await hit('#groups button','Center');await hit('#targets button','Rail Trestle');
    assert.match(await read('#feedback'),/trestle is broken/);
    await hit(width===390?'#rush':'#square');await shot('plans');
    for(let i=0;i<3;i++)await hit('#speed');await run();
    await p.locator('#interrupt').waitFor({timeout:60000});
    assert.equal(await read('#status'),'Paused');await shot('firstCall');
    const first=await read('#clock');
    assert.match(await read('#report'),width===390?/shop/:/take the board/);
    if(width!==390){
      await hit('#decide');await hit('#undo');
      await hit('#interrupt');await hit('#body button','Retry first call');
      await p.locator('#dialog').waitFor({state:'hidden',timeout:30000});
      assert.equal(await read('#clock'),first);
      await hit('#decide');
    }
    await run();await wait('#status','Victory');await shot('wires');
    assert.match(await read('#spanWire'),/Connected/);assert.match(await read('#flatWire'),/Connected/);
    console.log(width,first,await read('#clock'),await read('#spanWire'));
    await hit('#next');await shot('operator');
    assert.match(await read('#body'),/Fourteen hundred hours/);
    await hit('#body button','Answer Bell Yard');await wait('#title','Bell Yard');
    await hit('#roll');assert.match(await read('#body'),width===1440?/Generator running/:/One hand lamp/);await hit('#ok');
    await move('Line','Line box');await hit('#speed');await hit('#speed');await run();
    await p.locator('#manual').waitFor({timeout:46000});await hit('#manual');await p.locator('#next').waitFor();
    await hit('#next');await shot('shelter');
    await hit('#roll');assert.match(await read('#body'),width===1440?/Generator running/:/One hand lamp/);
    await hit('#ok');assert.deepEqual(errors,[]);
    console.log(width,'shelter through both visits',width===1440?'lit':'hand lamp');
  }catch(e){
    await shot('failedRiver').catch(()=>{});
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
