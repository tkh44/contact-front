'use strict';
// All game actions use the visible UI. No time manipulation, direct state
// access or injected commands. Pausing is left entirely to the player.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]);
const url=process.env.LAB_URL?process.env.LAB_URL+'.light':pathToFileURL(resolve(dir,'index.html')).href;
async function play(b,width){
  const phone=width<700;
  const smoke=process.env.LIGHT_PLAN?process.env.LIGHT_PLAN==='smoke':width===390||width>=1000;
  const p=await b.newPage({viewport:{width,height:phone?844:960},hasTouch:phone,isMobile:phone,
    reducedMotion:width===320?'reduce':'no-preference'});
  p.setDefaultTimeout(9000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  p.on('crash',()=>console.log(width,'renderer crashed'));
  const hit=async (sel,text)=>{
    const button=text?p.locator(sel).filter({hasText:text}):p.locator(sel);
    if(phone)await button.tap();else await button.click();
  };
  const count=sel=>p.locator(sel).count();
  const read=sel=>p.textContent(sel);
  const act=async name=>p.locator('#act').filter({hasText:name}).waitFor({timeout:33000});
  const go=()=>hit('#go'),group=n=>hit('#groups button',n),order=n=>hit('#targets button',n);
  const shot=async name=>{
    await p.evaluate(()=>scrollTo(0,0));
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    await p.screenshot({path:resolve(dir,name+width+'.jpg'),quality:88});
  };
  try{
    await p.goto(url);
    if(!process.env.LAB_URL){await hit('[data-id=orchard]');await hit('#full')}
    await act('red gate');
    assert.equal(await count('#targets button'),1);
    assert.equal(await count('#modes button:visible'),0);
    await hit('#guide');
    assert.match(await read('#body'),/FOREIGN COIN/);
    await hit('#ok');await shot('start');
    await order('Low wall');
    await hit('#speed');await hit('#speed');await go();
    await act('Mill House');await go();await shot('window');
    assert.equal(await count('#groups button'),2);
    if(smoke){
      await group('Machine gun');await hit('[data-mode=SMOKE]');await order('Mill window');
    }else{
      await group('Machine gun');await order('Apple tree');
      await group('Rifles');await order('Apple tree');
    }
    await go();await act('White sheets');await go();await shot('sheets');
    assert.equal(await count('#groups button'),4);
    await hit('#closer');assert.equal(await p.getAttribute('#frame','aria-pressed'),'false');
    await hit('#frame');assert.equal(await p.getAttribute('#frame','aria-pressed'),'true');
    if(!smoke){await group('Scouts');await order('Ditch')}
    await group('Tank');await order('Hives');await hit('#append');await order('Sheets');
    await go();
    await p.locator('#manual').waitFor({timeout:26000});
    await hit('#manual');
    await act('survey wagon');await go();await shot('junction');
    assert.equal(await count('#groups button'),6);
    console.log(width,'full battle',await read('#clock'));
    const march=async()=>{
      for(const n of ['Rifles','Machine gun','Scouts','Tank','Command']){
        const loc=p.locator('#groups button').filter({hasText:n});
        if(await loc.count()){await group(n);await order('Junction')}
      }
    };
    await march();await go();
    if(!smoke){
      await p.locator('[data-mode=SMOKE]:enabled').waitFor();
      await hit('[data-mode=SMOKE]');await order('Junction');
    }
    for(let i=0;i<5;i++){
      const finished=await p.locator('#debrief').waitFor({timeout:14000}).then(()=>true,()=>false);
      if(finished)break;
      if((await read('#status'))==='Live'){await go();await march();await go()}
    }
    await shot('lightEnd');
    if(await read('#status')==='Withdrawal'){
      console.log(width,'Withdrawal. Testing recovery from sign.');
      await hit('#again');
      await p.locator('#dialog').waitFor({state:'hidden',timeout:18000});
      await act('The Junction');
      assert.equal(await read('#status'),'Paused');
      await shot('withdrawn');
      throw Error('Withdrawal. Direct retry restored the crossing.');
    }
    assert.match(await read('#message'),/Three tankers/);
    assert(await p.locator('#debrief').isVisible());
    console.log(width,await read('#clock'),await read('#losses'));
    await hit('#reviewLight');
    assert.match(await read('#body'),/THREE LOADS DISPATCHED/);
    await shot('dispatch');
    await hit('#ok');
    await hit('details summary','Field reports');
    const rolls=await p.locator('#log li').filter({hasText:'Roll at crossing'}).allTextContents();
    assert.equal(rolls.length,2);
    const expected=rolls[phone?1:0].split(' · ')[1].split(', ');
    await hit('details summary','Field reports');
    await hit('#againRoad');
    const key=phone?'White sheets':'The Junction';
    await hit('#body button',key);await p.locator('#dialog').waitFor({state:'hidden',timeout:30000});
    assert.equal(await read('#status'),'Paused');
    await act(key);
    const restored=await p.locator('#groups button').allInnerTexts();
    assert.deepEqual(restored,expected);
    console.log(width,'on duty',restored.join(', '));
    await shot('lightRetry');
    console.log(width,'retry',key,await read('#clock'));
    assert.deepEqual(errors,[]);
  }catch(e){
    if(p.isClosed())throw Error(width+' closed · '+e.message.slice(0,160));
    await shot('failed').catch(()=>{});
    throw Error([width,await read('#clock'),await read('#act'),await read('#report'),...errors,e.message.slice(0,145)].join(' '));
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{
   const widths=process.argv.slice(3).map(Number);
   const out=[];
   for(const w of widths.length?widths:[320,1440,390])out.push(...await Promise.allSettled([play(b,w)]));
   for(const o of out)if(o.status==='rejected'){
     console.error(o.reason.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,360));process.exitCode=1;
   }
 }finally{await b.close()}
})();
