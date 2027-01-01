// Run against the assembled site in a clean browser. Never use a player's profile.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=new URL('/two-bells/',process.argv[2]||'http://127.0.0.1:4761/').href;
const errors=[];
async function check(browser){
  const context=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  context.setDefaultTimeout(10000);
  context.on('page',p=>{
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    p.on('requestfailed',r=>errors.push(r.url()));
  });
  async function open(){
    const p=await context.newPage();
    await p.goto(base);
    await p.locator('#atlas').waitFor();
    assert.equal(new URL(p.url()).pathname,'/two-bells/');
    assert.equal(await p.locator('#legList button').count(),10);
    assert(await p.evaluate(()=>view3D.isWebGL&&view3D.canvas.isConnected));
    assert.equal(await p.locator('canvas.landscape').count(),1);
    return p;
  }
  let p=await open();
  assert.equal(new URL(p.url()).hash,'#campaign');
  assert.equal(await p.textContent('.startTime'),'Day 1 · Starts at 5:35 AM');
  await p.click('#zoomMore');
  assert.equal(await p.getAttribute('#mapWindow','data-zoomed'),'true');
  await p.click('#zoomAll');
  assert.equal(await p.getAttribute('#mapWindow','data-zoomed'),'false');
  // Exercise actual dossier artwork, both plans and the annotation toggle.
  for(const leg of await p.locator('#legList button').all()){
    await leg.click();
    await p.click('.intelToggle');
    await p.click('#chosenLeg .reconCard');
    for(let i=0;i<2;i++){
      await p.locator('.reconTools button').nth(i).click();
      await p.evaluate(()=>Promise.all([...document.querySelectorAll('.reconFull img')].map(img=>img.decode())));
    }
    await p.getByRole('button',{name:'Ink',exact:true}).click();
    assert.equal(await p.locator('#reconViewer img:visible').count(),1);
    await p.keyboard.press('Escape');
  }
  // Looking ahead never deploys a different mission under a preview.
  assert.equal(await p.textContent('.startTime'),'Day 2 · Starts at 7:25 AM');
  assert.equal(await p.textContent('#followRoute'),'Back to First Light');
  await p.click('#followRoute');
  assert(await p.isVisible('#atlas'));
  assert.equal(await p.textContent('#followRoute'),'Start mission');
  await p.click('#followRoute');
  await p.locator('#atlas').waitFor({state:'hidden'});
  // The visible terrain and the order hit surface must stay registered
  // when orders open and close. A sidebar would shrink one or both.
  for(const expanded of [true,false,true]){
    const toggle=p.locator('#orderPanel');
    if(await toggle.getAttribute('aria-expanded')!==String(expanded)) await toggle.click();
    assert.equal(await p.isVisible('#desk'),expanded);
    for(const layer of ['canvas.landscape','#field']){
      assert.deepEqual(await p.locator(layer).boundingBox(),{x:0,y:0,...p.viewportSize()},layer);
    }
    assert(await p.evaluate(()=>{
      const [x,y]=point(game.sites.W.x,game.sites.W.z);
      return document.elementFromPoint(x,y)===document.querySelector('#field');
    }),'First objective must be clickable through the HUD');
  }
  const error=await p.evaluate(()=>{
    const {x,z}=game.sites.W,[sx,sy]=point(x,z),[wx,wz]=world(sx,sy);
    return Math.hypot(x-wx,z-wz);
  });
  assert(error<.5,'Low wall picking error '+error);
  // Advance the real battle in ticks rather than waiting on the animation clock.
  const outcome=await p.evaluate(()=>{
    const send=(wing,route,mode='MOVE')=>{
      const ids=game.inPlay(wing).map(u=>u.id);
      for(const [i,k] of [...route].entries()){
        const v=game.sites[k];
        if(!game.command(ids,v.x,v.z,mode,!!i))throw Error('Order rejected at '+k);
      }
    };
    const until=done=>{while(!game.result&&!done()&&game.s.tick<9000)game.step()};
    send(0,'W');until(()=>game.phase===1);
    send(1,'M','SMOKE');until(()=>game.phase===2);
    send(3,'HS');until(()=>game.manual);game.action();game.step();
    for(let i=0;i<5;i++)send(i,'J');
    until(()=>game.result);hud();
    return [game.result,game.s.tick];
  });
  assert.equal(outcome[0],'Victory');
  await p.click('#next');
  await p.getByRole('button',{name:/Follow the tankers/}).click();
  assert.match(await p.textContent('#routeName'),/Fuel Run/);
  await p.waitForLoadState('networkidle');
  await p.close();
  p=await open();
  assert.match(await p.textContent('#filing'),/^1 of 10/);
  assert.match(await p.textContent('#chosenLeg h3'),/Fuel Run/);
  await p.click('#longRoute');
  assert.match(await p.textContent('#filing'),/^0 of 10/);
  await p.waitForLoadState('networkidle');
  await p.close();
  p=await open();
  assert.equal(new URL(p.url()).hash,'#long');
  await p.click('#usualRoute');
  assert.match(await p.textContent('#filing'),/^1 of 10/);
  // A failed write cannot erase the last durable save.
  await p.evaluate(()=>{
    Storage.prototype.setItem=()=>{throw new Error('Quota exceeded')};
    keepBook([]);showAtlas();
  });
  assert.match(await p.textContent('#filing'),/Storage unavailable/);
  await p.waitForLoadState("networkidle");
  await p.reload();
  assert.match(await p.textContent('#filing'),/^1 of 10/);
  await context.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}));
  await p.waitForLoadState("networkidle");
  await p.reload();
  assert.match(await p.textContent('#filing'),/Storage unavailable/);
  await p.click('#followRoute');
  assert.match(await p.textContent('#routeName'),/First Light/);
  await p.waitForLoadState("networkidle");
  await context.close();
  assert.deepEqual(errors,[]);
  console.log('Passed',base,outcome,'chapter filing, reopen, independent routes, quota and blocked storage');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome',
    args:process.platform==='linux'?['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']:[]});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
