// Run against the packaged site in a clean Chrome profile. Redirect stdout to
// a file to compare repeated samples without capturing frames mid-measurement.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=new URL(process.argv[2]||'http://127.0.0.1:4173/play/');
url.searchParams.set('map','orchard');
url.searchParams.set('stress','1');
const viewport=process.argv.includes('--1080p') ? {width:1920,height:1080} :
  process.argv.includes('--720p') ? {width:1280,height:720} : {width:1440,height:900};
const uncapped=process.argv.includes('--uncapped');
const cpu=Number(process.argv.find(arg=>arg.startsWith('--cpu='))?.slice(6)??1);
assert.ok(Number.isFinite(cpu) && cpu>=1 && cpu<=20,'Use --cpu=3 for a 3× Chrome CPU slowdown');
const runs=Number(process.argv.slice(3).find(arg=>!arg.startsWith('--'))||1);
assert.ok(Number.isSafeInteger(runs) && runs>0);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:[...(uncapped ? ['--disable-frame-rate-limit','--disable-gpu-vsync'] : []),
      '--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--mute-audio']});
  try {
    const page=await browser.newPage({viewport});
    const cdp=cpu>1?await page.context().newCDPSession(page):null;
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error') errors.push(e.text());});
    page.on('response',r=>{if(r.status()>=400) errors.push([r.status(),r.url()]);});
    await page.addInitScript(()=>localStorage.setItem('contact-front.last-map','axle'));
    await page.goto(url.href);
    for (let i=0;i<runs;i++) {
      if (i) await page.click('[data-restart]');
      // Keep initial asset loading at normal speed. Match our original
      // trace by attaching at tick three, then retain it for warm repeats.
      if (cdp && !i) {
        await page.waitForFunction(()=>window.__ironCrossingGame?.getState().tick>=3);
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
      }
      await page.waitForSelector('.stress-result:visible',{timeout:120000});
      const result=await page.evaluate(async()=>{
        const g=window.__ironCrossingGame;
        return {data:g.getBenchmark(),map:localStorage.getItem('contact-front.last-map'),
          gl:await g.getRenderer().getDiagnostics()};
      });
      const {data}=result;
      console.log(JSON.stringify({...data,uncapped,cpu,gl:result.gl}));
      assert.equal(result.map,'axle');
      assert.equal(result.gl.error,0);
      assert.equal(result.gl.tick,data.ticks);
      assert.equal(data.renderWorker,url.searchParams.get('renderWorker')!=='0');
      assert.equal(data.tracers,1257);
      assert.equal(data.explosions,76);
      if (url.searchParams.get('quality')==='full') {
        assert.equal(data.width,viewport.width);
        assert.equal(data.height,viewport.height);
      }
      assert.equal(data.interruptions,0);
      assert.equal(data.ticks,900);
      assert.equal(data.workerTicks,data.ticks);
      assert.equal(data.hash,'0x799AF72E');
      assert.equal(data.views.length,3);
      assert.ok(data.views.every(v=>v.frames && v.calls && v.p95ms && v.triangles));
      assert.deepEqual(errors,[]);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
