'use strict';
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]);
const url=process.env.LAB_URL?process.env.LAB_URL+'.last':pathToFileURL(resolve(dir,'index.html')).href;
async function play(b,width,errors,existing=null){
  const phone=width<700,back=width===390;
  const p=existing||await b.newPage({isMobile:phone,hasTouch:phone,viewport:{width,height:phone?844:960},reducedMotion:width===320?'reduce':'no-preference'});
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  p.on('crash',()=>errors.push('Renderer crashed '+width));
  p.setDefaultTimeout(10000);
  const hit=async (sel,filter)=>{
    let b=p.locator(sel);
    if(filter)b=b.filter({hasText:filter});
    await b[phone?'tap':'click']();
  };
  const shot=async tag=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    await p.evaluate(()=>scrollTo(0,0));
    await p.screenshot({path:resolve(dir,tag+width+'.jpg'),quality:85});
  };
  const value=sel=>p.textContent(sel);
  const check=async(sel,ms)=>{
    try{
      const until=Date.now()+ms;
      while(true){
        const ready=p.locator(sel);
        const stalled=p.locator('#repair:enabled:visible');
        await p.locator(sel+':visible').or(stalled).or(p.locator('#debrief:visible')).first().waitFor({timeout:Math.max(100,until-Date.now())});
        if(await ready.isVisible())break;
        if(await p.locator('#debrief').isVisible()||Date.now()>until)throw Error('Stopped');
        console.log(width,await value('#clock'),await value('#repair'));
        await hit('#repair');
      }
    }
    catch{await shot('problem');throw Error([width,sel,await value('#clock'),await value('#goal'),await value('#report')].join(' '))}
  };
  if(!existing)await p.goto(url);
  if(!existing&&!process.env.LAB_URL){await hit('[data-id=orchard]');await hit('#homeward')}
  await check('#manifest',15000);
  await hit('#guide');await hit('#ok');
  await hit('#manifest');
  assert.equal(await p.locator('.ticketRow').count(),26);
  if(existing)assert.match(await value('#body'),/3 tickets punched/);
  await p.locator('.ticketRow select').first().selectOption('Heath');
  assert.match(await value('#body'),/Heath leads/);
  await p.locator('.ticketRow select').first().selectOption('Bison');
  await hit('#body button','Accept departures');
  if(back)await hit('#rear');
  await hit('#plot');await shot('opening');
  for(let i=0;i<3;i++)await hit('#speed');
  assert.equal(await value('#speed'),'8×');
  await hit('#go');
  await check('#manual',80000);
  assert.equal(await value('#status'),'Paused');
  assert.equal(await p.locator('#groups button').count(),3);
  await shot('link');
  const departure=await value('#clock');
  await hit('#manual');
  await check('#manual',60000);
  assert.match(await value('#manual'),/Six/);
  await shot('six');
  const bus=await value('#clock');
  await hit('#manual');await check('#come',60000);
  await hit('#locate');await hit('#fit');await shot('finish');
  await hit('#come');await check('#debrief',80000);
  await shot('ending');
  assert.match(await value('#result'),/LAST POST|DISTINCTION/);
  console.log(width,back?'rear':'junction',departure,bus,await value('#clock'),await value('#message'));
  await hit('#next');assert.match(await value('#body'),/tea on the counter/);
  assert.match(await value('#body'),/The tea is cold/);
  if(existing){
    assert.equal(await p.locator('.fareTray .stamped').count(),3);
    assert.deepEqual(await p.locator('.fareTray .unused strong').allTextContents(),['Rina Sol','Olek Penn','Eda Moss']);
    await shot('joint');console.log('Bell Yard through to Last Post · 3 names carried');
  }
  await hit('#dialog .close');
  if(width!==320){
    await hit('#retry');
    const target=phone?'Column linkup':'District Six';
    await hit('#body button',target);
    await p.locator('#dialog').waitFor({state:'hidden',timeout:45000});
    assert.equal(await value('#clock'),phone?'01:40':bus);
    assert.equal(await value('#status'),'Paused');
    assert.equal(await p.locator('#debrief').isVisible(),false);
    console.log(width,target,'retry ok');
  }
  await p.close();
}
module.exports=play;
if(require.main===module)(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{
   const errors=[];
   const widths=process.argv.slice(3).map(Number);
   const status=await Promise.allSettled((widths.length?widths:[1440,320]).map(w=>play(b,w,errors)));
   if(!widths.length)status.push(...await Promise.allSettled([play(b,390,errors)]));
   for(const r of status)if(r.status==='rejected')errors.push(r.reason.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,200));
   if(errors.length)throw Error(JSON.stringify(errors));
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,640));process.exitCode=1});
