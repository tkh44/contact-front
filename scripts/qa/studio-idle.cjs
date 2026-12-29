// Start the source server first. --baseline profiles the previous continuous loop.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = new URL(process.env.ART_URL || 'http://127.0.0.1:4173');
const baseline = process.argv.includes('--baseline');

async function check(browser) {
  const page = await browser.newPage({viewport:{width:1360,height:820}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  await page.goto(url.pathname === '/' ? new URL('/#studio3d', url).href : url.href);
  await page.waitForFunction(() => window.__studio3d?._metrics);
  await page.evaluate(() => {
    const v=window.__studio3d;
    if (!v.isWebGL) throw Error('WebGL2 required');
    const stats=window.studioStats={ frames:0, shadows:0, draws:0 };
    const gl=v.renderer.getContext();
    for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      const draw=gl[name].bind(gl);
      gl[name]=(...args)=>{stats.draws++; return draw(...args);};
    }
    const render=v._renderScene.bind(v);
    v._renderScene=()=>{
      stats.frames++;
      render();
    };
    // Count actual renders into the sun depth target, not the shadow setting.
    const set=v.renderer.setRenderTarget.bind(v.renderer);
    v.renderer.setRenderTarget=(target,...args)=>{
      if (target && target===v.sun.shadow.map) stats.shadows++;
      return set(target,...args);
    };
  });
  const reset=()=>page.evaluate(()=>Object.assign(window.studioStats,{frames:0,shadows:0,draws:0}));
  async function measure(label,ms) {
    await page.waitForTimeout(ms);
    const stats=await page.evaluate(()=>window.studioStats);
    console.log(label,ms+'ms',stats);
    return stats;
  }
  const patch=state=>page.evaluate(s=>window.__studio3d.setState(s),state);
  async function asset(id) {
    await patch({asset:id,autoRotate:false});
    await page.waitForFunction(id=>window.__studio3d.state.asset===id && window.__studio3d._metrics, id);
  }
  await asset('tank');
  await page.waitForTimeout(500);
  await reset();
  const idle=await measure('still tank',2000);
  if (!baseline) assert.equal(idle.frames,0);
  const canvas=page.locator('#studio-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  const x=box.x+box.width*.5, y=box.y+box.height*.5;
  await reset();
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+105,y-38,{steps:10});
  await page.mouse.up();
  await page.mouse.wheel(0,-160);
  const orbit=await measure('orbit and zoom',600);
  assert.ok(orbit.frames>1);
  if (!baseline) assert.equal(orbit.shadows,0);
  if (!baseline) await page.waitForFunction(()=>window.__studio3d._raf===null);
  await reset();
  if (!baseline) assert.equal((await measure('settled',600)).frames,0);
  await patch({autoRotate:true});
  await reset();
  const spin=await measure('rotating',800);
  assert.ok(spin.frames>1 && spin.shadows>1);
  await page.evaluate(()=>window.__studio3d.setActive(false));
  await reset();
  assert.equal((await measure('suspended',250)).frames,0);
  await page.evaluate(()=>window.__studio3d.setActive(true));
  assert.ok((await measure('resumed',350)).frames>1);
  await patch({autoRotate:false});
  await page.setViewportSize({width:1280,height:720});
  await patch({cameraPreset:'side',renderMode:'cc2'});
  await page.waitForTimeout(250);
  await patch({cameraPreset:'iso',renderMode:'studio'});
  await reset();
  await page.evaluate(()=>window.__studio3d.triggerGunfireBurst());
  assert.ok((await measure('gunfire',500)).frames>1);
  await asset('field');
  await reset();
  assert.ok((await measure('soldier',600)).frames>1);
  await asset('officer_drone');
  await reset();
  assert.ok((await measure('drone',600)).frames>1);
  await asset('tank');
  await page.waitForTimeout(400);
  await reset();
  await page.evaluate(()=>window.__studio3d.triggerArtilleryBlast());
  assert.ok((await measure('blast',600)).frames>1);
  await asset('forest');
  await reset();
  await patch({canopyFade:true});
  assert.ok(await page.evaluate(()=>window.studioStats.shadows>0 &&
    window.__studio3d._activeCanopyMeshes.every(m=>!m.castShadow)));
  await asset('bridge');
  if (!baseline) await page.waitForFunction(()=>window.__studio3d._raf===null);
  await page.waitForTimeout(450);
  await reset();
  const bridge=await measure('still bridge',1000);
  if (!baseline) assert.equal(bridge.frames,0);
  assert.equal(await page.evaluate(()=>window.__studio3d.renderer.getContext().getError()),0);
  // Match the synchronous preview exporter. The canvas must already contain
  // a model, and a fresh shadow pass must agree with its cached equivalent.
  assert.ok(await page.evaluate(()=>{
    const v=window.__studio3d;
    v.setCameraPreset('iso');
    const pixels=v.canvas.toDataURL();
    v._renderScene();
    return pixels.length>10000 && pixels===v.canvas.toDataURL();
  }));
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface','--mute-audio']});
  try { await check(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
