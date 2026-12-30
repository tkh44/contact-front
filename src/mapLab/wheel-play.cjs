'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]);
const hosted=process.env.LAB_URL;
async function play(b,width){
  const phone=width<700,n=width===320?0:phone?18:24;
  const p=await b.newPage({viewport:{width,height:phone?844:970},hasTouch:phone,isMobile:phone,
    reducedMotion:width===320?'reduce':'no-preference'});
  p.setDefaultTimeout(13000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const hit=async(sel,text)=>{
    const el=text?p.locator(sel).filter({hasText:text}):p.locator(sel);
    if(phone)await el.tap();else await el.click();
  };
  const read=sel=>p.textContent(sel);
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    if(!await p.isVisible('#dialog'))await p.evaluate(()=>scrollTo(0,0));
    await p.screenshot({path:resolve(dir,name+width+'.jpg'),quality:88});
  };
  const wait=async(sel,text)=>p.locator(sel).filter({hasText:text}).waitFor({state:sel==='#title'?'attached':'visible',timeout:130000});
  const restore=async key=>{
    await hit('#backToYard');await hit('#body button',key);
    await p.locator('#dialog').waitFor({state:'hidden',timeout:30000});
    await wait('#go','Start');
  };
  try{
    const url=hosted?hosted+'.estate'+(n?'.'+n:''):require('node:url').pathToFileURL(resolve(dir,'index.html')).href;
    await p.goto(url);
    if(!hosted){
      await hit('#estate');
      if(n)await p.selectOption('#size',String(n));
    }
    await wait('#title','Fort Veyra Estate');assert.equal(await p.inputValue('#size'),String(n));
    await p.waitForTimeout(1900);
    await shot('estate');await hit('#intercept');await shot('plan');
    assert.equal(await p.locator('#body canvas').count(),1);
    await hit('#body button','Strike bay 1');
    await shot('raid');await hit('#undo');
    await hit('#fit');
    if(n===18){
      await hit('#council');await p.selectOption('#body select','1');
      await hit('#body button','Plot the retreat');
    }else await hit('#sketch');
    await shot('plot');
    assert.match(await read('#undo'),new RegExp(String(n===24?9:n===18?7:6)));
    if(!n){
      await hit('#intercept');await hit('#body button','Strike bay 1');await hit('#fit');
    }
    for(let i=0;i<3;i++)await hit('#speed');
    await hit('#go');
    if(n===18){
      await wait('#feedback','Paused at the stables');
      await hit('[data-sector=B]');await shot('stables');
      await hit('#fit');await hit('#go');
      await wait('#feedback','Engines running');
      await hit('[data-sector=D]');await shot('alarm');
      const then=await read('#clock');
      await restore('Arsenal alarm');assert.equal(await read('#clock'),then);
      await hit('#go');
    }
    await wait('#feedback','Drill paused');
    await shot('recall');
    if(n===24){
      await hit('#retake');await restore('Switchboard');
    }
    await hit(n?'#relieve':'#retake');
    await shot('counter');await hit('#go');await wait('#status','Victory');
    const t=await read('#clock');
    await hit('#next');await shot('rubbing');
    const expected=n===18?'Captured':n===24?'Disabled':'stone bridge';
    assert.ok((await read('#body')).includes(expected));
    await hit('#body button','Break the Line');
    await wait('#title','Laurel Gate');
    assert.equal(await p.isVisible('#wheelDesk'),false);
    await hit('#beforeGate');
    assert.equal(await p.locator('#body select').count(),1);
    assert.ok((await read('#body')).includes(expected));await shot('carbon');
    await p.selectOption('#body select','breach');
    await hit('#body button','Set field orders');await hit('#beforeGate');
    assert.ok((await read('#body')).includes(expected));
    await hit('#body button','Try a practice count');
    assert.equal(await p.locator('#body select').count(),2);
    await hit('#body button','Restore Veyra return');await hit('#ok');
    assert.match(await read('#towState'),n?/Citadel/:/waiting/);
    assert.deepEqual(errors,[]);
    console.log(width,n||14,t,expected,'Veyra recovered in 07');
  }catch(e){
    await shot('fail').catch(()=>{});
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
