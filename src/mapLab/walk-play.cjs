'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
async function test(b,screen){
  const [width,height]=screen.split('x').map(Number),touch=width<900;
  const p=await b.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  const extra=width===390||width===1440?'.24':'';
  const url=(host?host+'.walk':pathToFileURL(resolve(dir,'index.html')).href+'#walk')+extra;
  p.setDefaultTimeout(9000);
  const loc=(s,t)=>t?p.locator(s).filter({hasText:t}):p.locator(s);
  const hit=(s,t)=>loc(s,t)[touch?'tap':'click']();
  const read=s=>loc(s).textContent();
  const capture=async n=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    assert(await loc('#walk').evaluate(d=>d.scrollWidth-d.clientWidth<=1));
    await p.screenshot({path:resolve(dir,(host?'remote':'local')+screen+n+'.jpg'),quality:92});
  };
  try{
    await p.goto(url);await loc('#walk').waitFor({timeout:20000});
    assert(await p.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length}));
    assert.equal(await p.inputValue('#size'),extra?'24':'18');
    assert.equal(await read('#clock'),'00:00');
    await capture('open');
    const photo=loc('#contactSheet');
    for(const [x,z,title] of [[-259,-67,'Behind the press'],[-15,-185,'Four silver roofs'],[-6,236,'Two wheel tracks'],[259,-58,'The inside ditch']]){
      const rect=await photo.boundingBox();
      await photo[touch?'tap':'click']({position:{x:rect.width*(.5+x/960),y:rect.height*(.5+z/640)}});
      assert.equal(await read('#walkTitle'),title);
      assert(await loc('#walkMark').isVisible());
    }
    await capture('detail');
    await hit('#walkClear');assert(await loc('#walkMark').isHidden());
    await hit('#walkChoices button','Terraces');await capture('west');
    await p.keyboard.press('3');await p.keyboard.press('Space');
    assert.equal(await read('#status'),'Paused');
    if(width===390||width===1440){
      await hit('#walkChoices button','Racecourse');await hit('#walkPlans','Plot this plan');
    }else{
      await hit('#walkClear');await hit('#walkPlans');await hit('#body button','Once round');
    }
    assert.match(await read('#feedback'),/Once round/);
    const undo=await read('#undo');assert.match(undo,/\d/);
    await hit('#walkGround');assert(await loc('#walkPlans').isHidden());
    await hit('#walkChoices button','Farm road');await hit('#walkDone');
    assert.equal(await read('#undo'),undo);assert.equal(await read('#clock'),'00:00');
    await hit('#go');await loc('#clock').filter({hasText:'00:01'}).waitFor();
    await hit('#walkGround');assert.equal(await read('#status'),'Paused');
    const t=await read('#clock');await hit('#walkChoices button','Elevator');await p.keyboard.press('Escape');
    assert(await loc('#walk').isHidden());assert.equal(await read('#clock'),t);
    assert.deepEqual(errors,[]);
    console.log(screen,extra||'18',undo,t,'paused and restored');
  }catch(e){
    console.error(screen,errors.slice(0,2),e.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,240));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{for(const size of process.argv.slice(3))await test(b,size)}
 finally{await b.close()}
})();
