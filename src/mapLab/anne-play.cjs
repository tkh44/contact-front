'use strict';
// Give orders through the same controls that a reviewer sees.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]);
const hosted=process.env.LAB_URL;
const url=hosted?hosted+'.anne':require('node:url').pathToFileURL(resolve(dir,'index.html')).href;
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
  const wait=async(sel,text)=>p.locator(sel).filter({hasText:text}).waitFor({timeout:52000});
  try{
    await p.goto(url);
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
    console.log(width,plan,await read('#clock'),await read('#truck1 small'),await read('#truck2 small'),await read('#truck3 small'));
    await hit('#ok');await hit('#forkRetry');await hit('#body button','Retry approach');
    await p.locator('#dialog').waitFor({state:'hidden',timeout:24000});
    assert.equal(await read('#status'),'Paused');
    assert.match(await read('#goal'),/0\/2/);
    await shot('forkRetry');console.log(width,'approach',await read('#clock'));
    await hit('[data-id=plain]');assert.equal(await read('#title'),'Harvest Plain');
    assert(!await p.isVisible('#pumps'));assert.deepEqual(errors,[]);
  }catch(e){
    await shot('failedAnne').catch(()=>{});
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
