// Five independent browser contexts share one GPU. This checks correctness
// under contention. Use orchard-stress.cjs separately for frame timings.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4173/play/');
url.searchParams.set('map','orchard');
url.searchParams.set('stress','1');
const dir = process.argv[3];
if (dir) fs.mkdirSync(dir,{recursive:true});

async function demo(browser,errors,width,height,i) {
  const p = await browser.newPage({viewport:{width,height},hasTouch:i>2,isMobile:i>2});
  p.on('pageerror',e=>errors.push([i,e.message]));
  p.on('console',e=>{ if (e.type()==='error') errors.push([i,e.text()]); });
  p.on('response',r=>{ if (r.status()>=400) errors.push([i,r.status(),r.url()]); });
  p.on('requestfailed',r=>{ if (r.failure()?.errorText!=='net::ERR_ABORTED') errors.push([i,r.url(),r.failure()]); });
  const snap=stage=>dir && p.screenshot({path:dir+'/'+stage+'-'+width+'.png'});
  const reach=t=>p.waitForFunction(min=>window.__ironCrossingGame?.getState()?.tick>=min,t,{timeout:90000});
  await p.goto(url.href);
  await reach(6);
  if (i===1) {
    await p.click('[data-pause]');
    const tick=()=>p.evaluate(()=>window.__ironCrossingGame.getState().tick);
    const first=await tick();
    await p.waitForTimeout(380);
    assert.equal(first,await tick());
    await p.click('[data-pause]');
    await p.click('[data-sound]');
    await p.waitForTimeout(850);
    await p.click('[data-sound]');
  }
  if (i===2) {
    await p.click('[data-restart]');
    await p.click('[data-loop]');
  }
  if (i===0||i===3) await snap('line');
  await reach(370);
  if (i===0) await snap('junction');
  await reach(645);
  if (i===0) await snap('overview');
  await p.waitForSelector('.stress-result:visible',{timeout:90000});
  const data=await p.evaluate(async()=>{
    const g=window.__ironCrossingGame;
    return {...g.getBenchmark(),gl:(await g.getRenderer().getDiagnostics()).error};
  });
  console.log(width,height,data.hash,data.workerTicks,data.interruptions,data.fps,data.ticksPerSecond,data.gl);
  assert.equal(data.hash,'0x02E15D19');
  assert.ok(data.renderWorker);
  assert.equal(data.workerTicks,900);
  assert.equal(data.gl,0);
  if (i===0||i>2) await snap('result');
  if (i===0) {
    const dl=p.waitForEvent('download');
    await p.click('[data-save]');
    const read=JSON.parse(fs.readFileSync(await (await dl).path(),'utf8'));
    assert.equal(read.hash,data.hash);
    assert.equal(read.views.length,3);
  }
  if (i===2) {
    await p.waitForFunction(()=>window.__ironCrossingGame.getState().tick>0 && window.__ironCrossingGame.getState().tick<300);
    await p.click('[data-loop]');
  }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--mute-audio']});
  const errors=[];
  try {
    const views=[[1440,900],[1280,720],[1920,1080],[390,844],[844,390]];
    await Promise.all(views.map(([width,height],i)=>demo(browser,errors,width,height,i)));
    assert.deepEqual(errors,[]);
    console.log('PASS five simultaneous battles');
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e); process.exitCode=1;});
