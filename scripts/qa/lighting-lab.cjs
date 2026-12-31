// Run only against a local --lighting-lab build. Capture is separate from
// timing because screenshot readback and camera overrides perturb both tails.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const args=process.argv.slice(2);
const option=(name,def)=>args.find(s=>s.startsWith('--'+name+'='))?.slice(name.length+3)??def;
const base=new URL(option('url','http://127.0.0.1:4763/'));
const capture=option('capture','');
const modes=option('modes','stock,skip,field,cascade').split(',');
const runs=Number(option('runs','2'));
const viewport=args.includes('--720p')?{width:1280,height:720}:{width:1920,height:1080};
const uncapped=!capture&&!args.includes('--capped');
assert(Number.isSafeInteger(runs)&&runs>=1);
assert(modes.every(m=>['stock','skip','field','cascade'].includes(m)));
if(capture)fs.mkdirSync(capture,{recursive:true});

async function check(mode,flash=false){
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--mute-audio',
      ...(uncapped?['--disable-frame-rate-limit','--disable-gpu-vsync']:[])]});
  try{
    const p=await b.newPage({viewport});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,1000))});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    const url=new URL(base);
    url.search=new URLSearchParams({map:'orchard',stress:'1',quality:'full',lighting:mode});
    if(flash)url.searchParams.set('lightFixture','1');
    if(capture)await p.addInitScript(()=>{
      // Pause at the first playable instant, before the first orders.
      const observer=new MutationObserver(()=>{
        const el=document.querySelector('[data-pause]:enabled');
        if(el){observer.disconnect();el.click()}
      });
      observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
    });
    await p.goto(url.href);
    const inspect=async()=>{
      const diag=await p.evaluate(()=>window.__ironCrossingGame.getRenderer().getDiagnostics());
      assert.deepEqual(errors,[]);
      assert.equal(diag.lighting,mode,'Use a lab build with a working scene worker');
      assert.equal(diag.error,0);
      assert.equal(diag.width,viewport.width);
      assert.equal(diag.height,viewport.height);
      if(['field','cascade'].includes(mode))assert(diag.fieldFrames>0);
      return diag;
    };
    if(capture){
      await p.waitForFunction(()=>document.querySelector('[data-pause]')?.textContent==='Resume');
      await p.addStyleTag({content:'.stress-strip{visibility:hidden}'});
      for(const height of [50,102,415]){
        await p.evaluate(h=>window.__ironCrossingGame.getRenderer().framePosition(0,0,h,0),height);
        await p.waitForTimeout(650);
        const diag=await inspect();
        assert.equal(diag.tick,0);
        const name=[mode,flash?'flash':'quiet',height].join('-')+'.png';
        await p.screenshot({path:path.join(capture,name)});
        console.log(name,diag.tick,diag.lighting);
      }
      return;
    }
    for(let run=1;run<=runs;run++){
      if(run>1)await p.click('[data-restart]');
      await p.waitForSelector('.stress-result:visible',{timeout:120000});
      const result=await p.evaluate(()=>window.__ironCrossingGame.getBenchmark());
      const gl=await inspect();
      for(const [key,value] of Object.entries({ticks:900,workerTicks:900,hash:'0x799AF72E',
        tracers:1257,explosions:76,interruptions:0,renderWorker:true}))assert.equal(result[key],value,key);
      assert.equal(gl.tick,900);
      assert.equal(result.views.length,3);
      assert(result.views.every(v=>v.frames&&v.calls&&v.p95ms&&v.triangles));
      console.log(JSON.stringify({mode,run,uncapped,...result,gl}));
    }
  }finally{await b.close()}
}
(async()=>{
  for(const mode of modes){
    await check(mode);
    if(capture)await check(mode,true);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
