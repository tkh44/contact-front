// Exercise a real cold-start race. Keep the simulation bundle unavailable
// through pause and resume, then check that the order survives worker handoff.
'use strict';
const assert = require('node:assert/strict');
const {session, settings} = require('./player.cjs');

async function check() {
  const {run,browser,close,errors} = await session(settings([
    'laurelgate', '--base', process.argv[2] || 'http://127.0.0.1:4173/play/'
  ]));
  const page = browser.contexts()[0].pages()[0];
  let release, requests = 0;
  const cold = new Promise(resolve => { release = resolve; });
  try {
    await page.route('**/runtime/liveWorker-*', async route => {
      requests++;
      await cold;
      await route.continue().catch(()=>{}); // Pause discards speculative boots.
    });
    for (const action of ['click #place-battle','click #btn-start-battle-now','wait 120',
      'click #btn-hud-pause','expect paused','squad 1','wait 200','right 740 340','expect 1 planned']) await run(action);
    assert.ok(requests, 'simulation worker must be waiting for its script');
    const tick = () => page.evaluate(()=>window.__ironCrossingGame.getState().tick);
    const before = await tick();
    await run('key Space');
    await page.waitForFunction(()=>document.querySelector('#platoon .squad small')?.innerText==='MOVE',
      null,{timeout:400});
    assert.equal(await tick(),before+1,'commit just one order tick before the worker can boot');
    release();
    await page.waitForFunction(t=>window.__ironCrossingGame.getState().tick>t+6,before);
    assert.ok(page.workers().some(w=>w.url().includes('/liveWorker-')), 'simulation worker restarted');
    await run('click #btn-hud-briefing');
    await run('click #save-battle');
    await page.waitForSelector('#continue-battle');
    const count = await page.evaluate(()=>{
      const save = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.includes('.solo.'))));
      return save.history.frames.flatMap(f=>f[1]).filter(c=>c.cmd==='ORDER_UNITS' &&
        c.faction===save.history.initialOpts.playerFaction).length;
    });
    assert.equal(count,1);
    assert.deepEqual(errors,[]);
    console.log('PASS cold worker, one acknowledged MOVE, live simulation restored');
  } finally {release(); await close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
