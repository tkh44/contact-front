// node scripts/qa/field-cadence.cjs [http://localhost:4173/play/] [--cpu=3]
// Chrome's slowdown affects the page. Dedicated worker speed depends on the
// host. These are delivered scene callbacks, not physical display presents.
'use strict';
const assert = require('node:assert/strict');
const {parseArgs} = require('node:util');
const {chromium} = require('playwright');
const {values,positionals} = parseArgs({allowPositionals:true,options:{cpu:{type:'string',default:'1'}}});
const rate = Number(values.cpu);
assert.ok(Number.isFinite(rate) && rate >= 1);
const url = new URL(positionals[0] || 'http://127.0.0.1:4173/play/');
url.searchParams.set('map','laurelgate');
url.searchParams.set('quality','full');

async function field(browser) {
  const page = await browser.newPage({viewport:{width:1920,height:1080}});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
    if (m.type()==='error'||m.text().includes('returning to the main thread')) errors.push(m.text());
  });
  page.on('response',r=>{if (r.status()>=400) errors.push(r.status()+' '+r.url());});
  await page.addInitScript(()=>{
    window.battleTicks = [];
    window.Worker = class extends Worker {
      constructor(source,options) {
        super(source,options);
        if (options?.name?.startsWith('battle-')) this.addEventListener('message',({data})=>{
          if (data.type==='frame') window.battleTicks.push(data.frame.tick);
        });
      }
    };
  });
  await page.goto(url.href);
  await page.click('#place-battle');
  await page.evaluate(()=>window.__ironCrossingGame.getRenderer().whenReady());
  await page.click('#btn-start-battle-now');
  await page.waitForFunction(()=>window.battleTicks.length>=12);
  await page.locator('#platoon .squad').first().click();
  const scene = page.workers().find(w=>w.url().includes('sceneWorker-'));
  assert.ok(scene, 'Serve a packaged game with the scene worker enabled');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  await scene.evaluate(()=>{
    const raf = self.requestAnimationFrame.bind(self);
    const ctx = OffscreenCanvasRenderingContext2D.prototype;
    const clear = ctx.clearRect;
    self.hudFrames = 0;
    ctx.clearRect = function(...args) {
      if (args[2]===1920 && args[3]===1080) self.hudFrames++;
      return clear.apply(this,args);
    };
    self.frames = [];
    self.requestAnimationFrame = cb=>raf(ts=>{
      const start = performance.now();
      cb(ts);
      self.frames.push([start,performance.now()-start]);
    });
  });

  const samples = [];
  for (const [x,z,height] of [[-300,-180,95],[-300,0,165],[-310,10,350],[20,10,140]]) {
    await page.evaluate(args=>window.__ironCrossingGame.getRenderer().framePosition(...args),[x,z,height,0]);
    await page.waitForTimeout(400);
    const first = await page.evaluate(()=>window.battleTicks.length);
    await scene.evaluate(()=>{self.frames=[];self.hudFrames=0;});
    await page.waitForTimeout(3000);
    const {frames,hudFrames} = await scene.evaluate(()=>({frames:self.frames,hudFrames:self.hudFrames}));
    const result = await page.evaluate(async first=>{
      const game = window.__ironCrossingGame;
      const diagnostics = await game.getRenderer().getDiagnostics();
      return {diagnostics, ticks:window.battleTicks.slice(first),focus:game.getRenderer().getCameraFocus()};
    },first);
    const {diagnostics,ticks,focus} = result;
    assert.ok(frames.length>1 && ticks.length>1, 'scene or battle stalled');
    assert.ok(ticks.every((t,i)=>!i||t===ticks[i-1]+1),'missed battle tick');
    assert.equal(diagnostics.error,0);
    assert.ok(diagnostics.calls>0 && diagnostics.tick>=ticks[0]);
    assert.ok(Math.hypot(focus.x-x,focus.z-z,focus.height-height)<1,'camera moved');
    assert.ok(hudFrames>0,'HUD failed to update');
    assert.ok(await page.locator('.battle-hud-overlay-canvas').isVisible(),'HUD disappeared');
    const dt = frames.slice(1).map(([t],i)=>t-frames[i][0]).sort((a,b)=>a-b);
    const fps = 1000*dt.length/(frames.at(-1)[0]-frames[0][0]);
    samples.push({x,z,cameraHeight:height,hudFrames,frames:frames.length,fps:+fps.toFixed(2),
      p95ms:+dt[Math.floor(dt.length*.95)].toFixed(2),
      callbackMs:+(frames.reduce((s,[,v])=>s+v,0)/frames.length).toFixed(2),
      firstTick:ticks[0],lastTick:ticks.at(-1),sceneTick:diagnostics.tick,renderer:diagnostics.renderer,
      glError:diagnostics.error,width:diagnostics.width,height:diagnostics.height,pixelRatio:diagnostics.pixelRatio});
  }
  console.log(JSON.stringify({url:url.href,mainThreadSlowdown:rate,samples,errors}));
  // Check a real queued move outside the sample window to keep its marker and
  // the pause transition from influencing the measured empty terrain.
  await page.click('#btn-hud-pause');
  await page.locator('#platoon .squad').first().click();
  await page.waitForTimeout(650);
  await page.mouse.click(1110,510,{button:'right'});
  await page.waitForFunction(()=>document.body.innerText.toLowerCase().includes('1 planned'));
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.querySelector('#platoon .squad small')?.innerText==='MOVE');
  assert.deepEqual(errors,[]);
  assert.ok(samples.every(s=>s.fps>=58),'expected near 60 fps at all four views');
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']});
  try { await field(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
