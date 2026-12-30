'use strict';
// A complete campaign by tapping or clicking the field controls. Reloading
// checks the actual tab's receipts without writing anything into the client.
const {chromium}=require('playwright');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]);
const width=Number(process.argv[3]||390),phone=width<750;
const hosted=process.env.LAB_URL;
const long=process.argv.includes('--long'),route=long?'long':'campaign';
const url=hosted?hosted+'.'+route:pathToFileURL(resolve(dir,'index.html')).href+'#'+route;
async function play(b){
  const p=await b.newPage({viewport:{width,height:phone?844:960},isMobile:phone,hasTouch:phone,
    reducedMotion:width===320?'reduce':'no-preference'});
  let accept=false;
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>accept?d.accept():d.dismiss());
  p.setDefaultTimeout(15000);
  const loc=(s,t)=>t?p.locator(s).filter({hasText:t}):p.locator(s);
  const read=s=>p.textContent(s);
  const hit=async(s,t)=>phone?loc(s,t).tap():loc(s,t).click();
  const wait=(s,t,timeout=140000)=>loc(s,t).waitFor({timeout});
  const go=()=>hit('#go'),group=n=>hit('#groups button',n),to=n=>hit('#targets button',n);
  const move=async(n,k)=>{await group(n);await to(k)};
  const fast=async(times=3)=>{for(let i=0;i<times;i++)await hit('#speed')};
  const shot=async name=>{
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    if(!await p.isVisible('dialog[open]'))await p.evaluate(()=>scrollTo(0,0));
    await p.screenshot({path:resolve(dir,(hosted?'host':'local')+(long?'long':'')+width+'-'+name+'.jpg'),quality:87});
  };
  const atlas=async n=>{
    await wait('#atlas',null,30000);
    assert.equal(await p.locator('#legList button[data-filed]').count(),n);
    assert.equal(await p.getAttribute('#longRoute','aria-pressed'),String(long));
    assert.equal(await p.locator('#towns button').count(),7);
    assert.equal(await p.locator('#legList button').count(),10);
    assert.deepEqual(errors,[]);
  };
  const checkReading=async n=>{
    if(!process.argv.includes('--read'))return;
    await hit('#readStory');await wait('#storyTitle',null,9000);
    await p.selectOption('#editions','3');
    assert.equal(await p.locator('#leafNav button').count(),n);
    if(phone)await p.selectOption('#turnTo',String(n-1));
    else await hit('#leafNav button:nth-child('+n+')');
    assert.match(await read('#fieldStamp'),/Your report/);
    const note=await read('#ordersReceived');
    if(long&&n===3)assert.match(await read('#reading'),/brakes seen to/);
    if(long&&n===6&&process.argv.includes('--circuit'))assert.match(await read('#reading'),/Tank 2/);
    if(n===8)assert.match(note,phone?/6 of 6/:/3 of 6/);
    if(n===10)assert.match(await read('#reading'),phone?/on wages/:/Rina Sol/);
    await shot('book'+n);await hit('#backToAtlas');await atlas(n);
    assert((await read('#chosenLeg')).includes(note));
    console.log('Read without changing',n,'filed chapters');
  };
  const start=async n=>{
    const stamp=String(n).padStart(2,'0')+'   /';
    await wait('#routeName',stamp,20000);
    if(n>1&&[3,4,6,7,8,9,10].includes(n)){
      await p.reload();await atlas(n-1);await checkReading(n-1);await shot('atlas'+n);await hit('#followRoute');await wait('#routeName',stamp,20000);
    }
    assert.equal(await p.isVisible('header nav'),false);
    assert.equal(await read('#clock'),'00:00');
    console.log('Opening',await read('#routeName'));await shot('start'+n);
  };
  const done=async(n,label)=>{
    await wait('#next');assert.equal(await read('#status'),'Victory');
    console.log('Victory',n,await read('#clock'),await read('#losses'));
    await hit('#next');await wait('#dialog',null,5000);await shot('receipt'+n);
    if(label)await hit('#body button',label);
    assert.deepEqual(errors,[]);
  };
  try{
    await p.goto(url);await atlas(0);await shot('route');
    if(long){
      await hit('#usualRoute');await wait('#routeSummary','12 teams');
      assert.equal(await p.getAttribute('#longRoute','aria-pressed'),'false');
      await hit('#longRoute');await atlas(0);
    }
    await hit('#towns button:nth-child(6)');assert.match(await read('#chosenLeg'),/The Wheel/);
    await hit('#followRoute');await start(1);
    await to('Low wall');await fast(2);await go();
    await wait('#act','Mill House');await go();
    await group('Rook');await hit('[data-mode=SMOKE]');await to('Mill window');await go();
    await wait('#act','White sheets');await go();
    await move('Bison','Hives');await hit('#append');await to('Sheets');await go();
    await wait('#manual');await hit('#manual');
    await wait('#act','survey wagon');await go();
    const march=async()=>{
      for(const name of ['Lark','Rook','Finch','Bison','Kestrel']){
        if(await loc('#groups button',name).count())await move(name,'Junction');
      }
    };
    if(long){
      await hit('#hillPost');await hit('[aria-label="Bison to North road"]');
      for(const name of ['Lark','Rook','Finch','Kestrel'])await move(name,'Junction');
      await shot('hill');
    }else await march();
    await go();
    for(let i=0;i<5;i++){
      // Victory is recorded when the tankers start moving. During
      // the closing shot orders are locked and the slip is still hidden.
      await wait('#debrief:visible, #dialog[open] .radioStatus',null,14000).catch(e=>{
        if(e.name!=='TimeoutError')throw e;
      });
      if(await read('#status')==='Live')await go();
      if(await read('#status')!=='Paused')break;
      if(await p.isVisible('#dialog .radioStatus'))await hit('#ok');
      if(long){
        const post=['Lark','Kestrel','Finch','Rook','Bison'][i];
        await hit('#hillPost');
        const choice=loc('[aria-label="'+post+' to North road"]');
        if(await choice.isVisible())await hit('[aria-label="'+post+' to North road"]');
        else await hit('#ok');
      }else await march();
      await go();
    }
    await done(1,'Follow the tankers');
    await start(2);
    const send=(i,job)=>hit('#truck'+i+' [data-job='+job+']');
    if(phone)await send(1,'fix');
    await move('Lark',phone?'West Depot':'East Silos');
    await move('Finch','Cottage');await move('Otter','East Silos');await move('Kestrel','East Silos');
    await send(2,'east');if(!phone)await send(3,'east');
    await fast();await go();
    if(phone){
      await wait('#clock',/^01:[34]/);await go();await send(1,'west');await go();
    }
    await done(2,phone?'Mountain service':'Siversk');
    await hit('#body button','Open Country');await start(3);
    if(long){
      assert.equal(await p.inputValue('#size'),'18');
      await hit('#battleRide');await fast();await go();
      await wait('#dustRetry');await wait('#go','Start');await go();
      await wait('#farmControl');await wait('#go','Start');
      await hit('#coverF');await hit('#wideF');await shot('farm');await go();
      await done(3);
      assert.equal(await loc('#body button','10 · See').count(),0);
      assert.match(await read('#body'),/Finch · 3/);
      await hit('#body button','Across the River');
    }else{
      await hit('#playbook');await hit('#body button',phone?'Draw them west':'Once round');
      await fast();await go();await wait('#dustRetry');await wait('#go','Start');
      if(phone)await hit('#swing');
      await go();await done(3,'Across the River');
    }
    await start(4);await hit('#allocation');
    assert.match(await read('#body'),/SIGNED AT SAINT ANNE/);
    assert.equal(await p.locator('#body button').count(),0);await hit('#ok');
    await hit(phone?'#square':'#rush');await fast();await go();
    await wait('#interrupt');if(phone)await hit('#decide');
    await go();await done(4,'Answer Bell Yard');
    await start(5);await hit('#roll');
    assert.match(await read('#body'),phone?/Generator running/:/One hand lamp/);await hit('#ok');
    await move('Line','Line box');if(!phone)await move('Watch','Parcel gate');
    await fast(2);await go();await wait('#manual');
    if(!phone)await wait('#report','wedged');
    await hit('#manual');await done(5,'Fort Veyra');
    await start(6);assert.equal(await p.inputValue('#size'),long?'24':'18');
    await hit('#sketch');await fast();await go();await wait('#relieve');
    if(long&&process.argv.includes('--circuit')){
      await hit('#completeWheel');await go();await wait('#retake');
      await hit('#retake');await go();await done(6);
      assert.match(await read('#body'),/Tank 2 · full circuit/);
      await hit('#body button','Break the Line');
    }else{
      await hit('#relieve');await go();await done(6,'Break the Line');
    }
    await start(7);assert.match(await read('#towState'),/Citadel/);
    await hit('#bothSides');await fast();await go();
    await done(7,'Find the shift');
    await start(8);await hit('#roll');
    assert.match(await read('#body'),phone?/Generator running/:/One hand lamp/);await hit('#ok');
    await fast(2);
    if(phone){
      await move('Line','Drain walk');await hit('#append');await to('Switchback');await to('Lower stop');
      await go();await wait('#recall');await hit('#recall');await shot('recall');await go();
    }else{
      for(const name of ['Brake','Line','Watch'])await move(name,'Lower stop');
      await go();
    }
    await done(8,'Back to the pass');
    await start(9);assert.match(await read('#ground'),/From 07/);
    await go();await p.locator('#body select').nth(3).selectOption('now');
    await hit('#body button.full');await hit('#reserveOrder');await fast();await go();
    for(const signal of ['Send both ambulances','Send District Six']){
      await wait('#manual',signal);await hit('#manual');
    }
    await wait('#fold');await hit('#tailboard');await hit('#body button','Take the tailboard');await hit('#fold');
    for(let i=0;i<8;i++){
      await wait('#status',/Victory|Paused|Withdrawal/);
      if(await read('#status')!=='Paused')break;
      await hit('#tools');
    }
    await done(9,'Take this column');
    await start(10);await hit('#manifest');
    assert.match(await read('#body'),/From Harvest Plain/);assert.match(await read('#body'),/FROM THE PASS/);
    assert.match(await read('#body'),phone?/6 tickets punched/:/3 tickets punched/);
    await hit('#ok');await hit('#closePlan');await fast();await go();
    for(const key of ['#manual','#manual','#come','#debrief']){
      const target=p.locator(key+':visible');
      for(let n=0;n<12;n++){
        await target.or(p.locator('#repair:enabled:visible')).first().waitFor({timeout:120000});
        if(await target.isVisible())break;
        await hit('#repair');
      }
      if(key==='#manual'&&await p.isVisible('#hedge')){
        await hit('#hedge');assert(await p.isDisabled('#hedge'));
        await hit('#undo');assert(!await p.isDisabled('#hedge'));await hit('#hedge');
        await shot('pullback');
      }
      if(key!=='#debrief')await hit(key);
    }
    await done(10);assert.match(await read('#body'),/The tea is cold/);
    assert.equal(await p.locator('.fareTray .stamped').count(),phone?6:3);
    await hit('.turnFare');await shot('lastGuard');assert.match(await read('.fareLead'),/closes the red gate/);
    await hit('.turnFare');await hit('.turnFare');assert.match(await read('#body'),/One foot still here/);
    if(long)assert.match(await read('#body'),/Three loads clear/);
    await hit('#body button','Campaign report');await atlas(10);await checkReading(10);await shot('closed');
    if(long){
      await hit('#usualRoute');await wait('#routeSummary','12 teams');
      assert.equal(await p.locator('#legList button[data-filed]').count(),0);
      await p.reload();await wait('#routeSummary','12 teams');
      await hit('#longRoute');await atlas(10);
    }
    await p.reload();await atlas(10);await hit('#legList button[data-key=shift]');
    await hit('#chosenLeg button','Restart here');await atlas(10);
    accept=true;await hit('#chosenLeg button','Restart here');await start(5);
    await hit('#routeBook');await atlas(4);await checkReading(4);console.log('Log intact, cancelled and confirmed rollback passed');
  }catch(e){
    await shot('failed').catch(()=>{});
    console.error('Error',e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,230),errors.slice(0,2));
    console.error(await read('#routeName').catch(()=>'?'),await read('#clock').catch(()=>'?'),await read('#report').catch(()=>'?'));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{await play(b)}finally{await b.close()}
})();
