'use strict';
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
async function check(browser,w,h){
  const phone=w<=850;
  const p=await browser.newPage({hasTouch:phone,isMobile:phone,viewport:{width:w,height:h},reducedMotion:'reduce'});
  p.setDefaultTimeout(10000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const read=s=>p.textContent(s);
  const hit=async(s,t)=>{
    const b=t?p.locator(s).filter({hasText:t}):p.locator(s);
    await b[phone?'tap':'click']();
  };
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
    await p.screenshot({path:resolve(dir,(host?'web':'desk')+w+'-'+name+'.jpg'),quality:86});
  };
  const point=async(x,z,fort)=>{
    const f=await p.locator('#field').boundingBox();
    const scale=Math.min(f.width/(fort?1440:960),f.height/(fort?1440:640));
    return [f.x+f.width/2+scale*x,f.y+f.height/2+scale*z];
  };
  const drag=async(fort,a,b,button='left')=>{
    const first=await point(...a,fort),last=await point(...b,fort);
    if(phone){
      await p.touchscreen.tap(...first);await p.touchscreen.tap(...last);
    }else{
      await p.mouse.move(...first);await p.mouse.down({button});
      await p.mouse.move(...last,{steps:7});await p.mouse.up({button});
    }
  };
  try{
    await p.goto(host?host+'.estate.24':pathToFileURL(resolve(dir,'index.html')).href);
    await p.locator('#estate').waitFor({timeout:30000});
    if(!host){await hit('#estate');await p.selectOption('#size','24')}
    assert.equal(await p.inputValue('#size'),'24');
    await hit('#drawFront');await hit('#frontAll');
    assert.equal(await p.locator('#frontGroups button[aria-pressed=true]').count(),6);
    await drag(true,[-450,0],[450,0]);
    assert.match(await read('#frontReport'),/blocked/);
    assert(await p.isDisabled('#sendFront'));await shot('keep');
    await drag(true,[-480,410],[-170,410]);
    assert(await p.isEnabled('#sendFront'),await read('#frontReport'));
    const d=await read('#frontReport');await hit('#reverseFront');assert.notEqual(d,await read('#frontReport'));
    await hit('#ranks');assert(await p.isDisabled('#sendFront'));await hit('#ranks');
    await hit('#frontMode');
    await hit('#across button','Gardens');
    await shot('gardens');await hit('#sendFront');
    assert.equal(await read('#undo'),'Undo order (1)');
    await hit('#drawFront');await hit('#frontAll');await hit('#frontAppend');await hit('#across button','Arsenal');
    await hit('#sendFront');assert.equal(await read('#undo'),'Undo order (2)');
    await hit('#undo');assert.equal(await read('#undo'),'Undo order (1)');
    await hit('#undo');assert(await p.isDisabled('#undo'));
    await hit('#drawFront');await hit('#discardFront');assert(await p.isDisabled('#undo'));
    await hit('[data-id=plain]');await p.selectOption('#size','24');
    if(phone)await hit('#drawFront');else await p.locator('#board').scrollIntoViewIfNeeded();
    await drag(false,[-225,35],[225,35],phone?'left':'right');
    await hit('#frontAll');await hit('#ranks');await shot('wheat');
    assert(await p.isEnabled('#sendFront'),await read('#frontReport'));
    await hit('#sendFront');assert.equal(await read('#undo'),'Undo order (1)');
    await hit('#go');await p.locator('#clock').filter({hasText:'00:02'}).waitFor();
    await hit('#drawFront');assert.equal(await read('#status'),'Paused');
    await hit('#frontAll');await hit('#across button','Racecourse');await hit('#sendFront');
    assert.equal(await read('#undo'),'Undo order (1)');
    await hit('#undo');await hit('#go');await hit('#go');
    if(w===390||w===1440){
      await p.selectOption('#size','18');
      await hit('#drawFront');await hit('#frontGroups button','Center');
      await hit('#ranks');await hit('#across button','Terraces');await hit('#sendFront');
      await hit('#groups button','East');await hit('#drawFront');await hit('#frontGroups button','Mobile');
      await hit('#ranks');await hit('#across button','Racecourse');await hit('#sendFront');
      assert.equal(await read('#undo'),'Undo order (2)');
      for(let i=0;i<3;i++)await hit('#speed');
      await shot('ends');await hit('#go');
      await p.locator('#dustRetry').waitFor({timeout:60000});
      await p.locator('#go').filter({hasText:'Start'}).waitFor();
      await shot('contact');await hit('#go');
      await p.locator('#debrief').waitFor({timeout:90000});
      assert.equal(await read('#status'),'Victory');
      assert.equal(await read('#clock'),'01:57');
      console.log(w,'two front orders at 18, victory at',await read('#clock'));
    }
    assert.deepEqual(errors,[]);
    console.log(w,h,'24 across both fields, keep blocked, turn, post, add, undo, resume');
  }catch(e){
    await shot('failed').catch(()=>{});
    console.error(w,e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,230),errors.slice(0,2));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{for(const [w,h] of [[1440,960],[390,844],[320,740],[844,390],[1024,768]])await check(b,w,h)}
 finally{await b.close()}
})();
