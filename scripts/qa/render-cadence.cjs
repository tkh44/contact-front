'use strict';
// Diagnostic only. Use a disposable page and count actual world submissions,
// not RAF callbacks, shadow draws or the composer's fullscreen passes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function check(browser, url) {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('console', message=>{if(message.type()==='error') errors.push(message.text());});
  await page.goto(url.href);
  await page.click('#place-battle');
  await page.click('#btn-start-battle-now');
  await page.waitForTimeout(1000);
  await page.click('#btn-hud-pause');
  await page.mouse.move(680,320);
  await page.waitForFunction(()=>{
    const r=window.__ironCrossingGame?.getRenderer();
    return r?.timeScale===0 && r.composer && !r._modelSettles?.length;
  });
  await page.evaluate(async()=>{
    const game=window.__ironCrossingGame, r=game.getRenderer();
    await Promise.allSettled([...r._gltfPromises.values()]);
    let world=0, hud=0;
    const draw=r.renderer.render, overlay=r._renderHudOverlay;
    r.renderer.render=function(scene,...args) {
      if(scene===r.scene) world++;
      return draw.call(this,scene,...args);
    };
    r._renderHudOverlay=function(...args) {
      hud++;
      return overlay.apply(this,args);
    };
    window.readCadence=()=>({
      world,hud,tick:game.getState().tick,ms:performance.now(),
      x:r.camTarget.x,z:r.camTarget.z,gl:r.renderer.getContext().getError()
    });
  });
  await page.waitForTimeout(2000);
  async function sample(){
    const a=await page.evaluate(()=>window.readCadence());
    await page.waitForTimeout(2000);
    const b=await page.evaluate(()=>window.readCadence());
    assert.equal(a.gl|b.gl,0);
    return {ms:Math.round(b.ms-a.ms),world:b.world-a.world,hud:b.hud-a.hud,
      ticks:b.tick-a.tick,travel:Math.round(Math.hypot(b.x-a.x,b.z-a.z))};
  }
  const still=await sample();
  await page.keyboard.down('d');
  const pan=await sample();
  await page.keyboard.up('d');
  await page.click('#btn-hud-pause');
  const live=await sample();
  console.table({still,pan,live});
  assert.equal(still.ticks,0);
  assert.equal(pan.ticks,0);
  assert.ok(still.hud>0 && still.world<still.hud,'Paused HUD should update independently');
  assert.ok(pan.travel>0 && pan.world>still.world,'Pan must wake the camera');
  assert.ok(live.ticks>0 && live.world>still.world,'Resume must wake the battle');
  assert.deepEqual(errors,[]);
}

(async()=>{
  const url=new URL(process.argv[2] || 'http://127.0.0.1:4173/play/');
  url.searchParams.set('map','siversk');
  // The counters monkey-patch Three and the HUD in this page's JS realm.
  url.searchParams.set('renderWorker','0');
  console.log('Cadence diagnostic uses the main-thread renderer');
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']
  });
  try { await check(browser,url); } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
