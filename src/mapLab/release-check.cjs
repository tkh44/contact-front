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
    assert.equal(await p.locator('#legList button').count(),10);
    return p;
  }
  let p=await open();
  assert.equal(new URL(p.url()).hash,'#campaign');
  await p.click('#followRoute');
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
  await p.close();
  p=await open();
  assert.match(await p.textContent('#filing'),/^1 of 10/);
  assert.match(await p.textContent('#chosenLeg h3'),/Fuel Run/);
  await p.click('#longRoute');
  assert.match(await p.textContent('#filing'),/^0 of 10/);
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
  await p.reload();
  assert.match(await p.textContent('#filing'),/^1 of 10/);
  await context.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}));
  await p.reload();
  assert.match(await p.textContent('#filing'),/Storage unavailable/);
  await p.click('#followRoute');
  assert.match(await p.textContent('#routeName'),/First Light/);
  await context.close();
  assert.deepEqual(errors,[]);
  console.log('Passed',base,outcome,'chapter filing, reopen, independent routes, quota and blocked storage');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
