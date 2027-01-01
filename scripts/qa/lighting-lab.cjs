// Lighting runs need a local --lighting-lab build. --check-ground also works
// against the packaged game. Capture is separate from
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
const directGround=args.includes('--direct-ground');
const omit=option('omit','none');
assert(['none','terrain','foliage','shadows'].includes(omit));
const runs=Number(option('runs','2'));
const viewport=args.includes('--720p')?{width:1280,height:720}:{width:1920,height:1080};
const uncapped=!capture&&!args.includes('--capped');
assert(Number.isSafeInteger(runs)&&runs>=1);
assert(modes.every(m=>['stock','skip','field','cascade'].includes(m)));
if(capture)fs.mkdirSync(capture,{recursive:true});

function launch(uncapped){
  return chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--mute-audio',
      ...(uncapped?['--disable-frame-rate-limit','--disable-gpu-vsync']:[])]});
}

// Run both paths in the same animation frame. This avoids comparing different
// positions of wind, smoke, rotating props and the river at two wall times.
async function checkGround(visibility=false) {
  const poses={
    siversk:[[75,-202,52],[250,71,50],[-290,0,220],[0,0,470]],
    laurelgate:[[0,0,100],[-100,80,50],[0,0,480]],
    axle:[[0,0,80],[0,0,480]],
    orchard:[[0,0,50],[-284,-187,68],[0,0,460]]
  };
  const browser=await launch(false);
  try {
    for(const [map,views] of Object.entries(poses)) {
      const page=await browser.newPage({viewport});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1000))});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
      const url=new URL(base);
      url.search=new URLSearchParams({map,explore:'1',quality:'full'});
      await page.goto(url.href);
      await page.waitForSelector('canvas[data-explorer="ready"]');
      await page.evaluate(()=>window.__ironCrossingGame.getRenderer().whenReady());
      for(const pose of views) {
        await page.evaluate(pos=>window.__ironCrossingGame.getRenderer().framePosition(...pos,0),pose);
        await page.waitForTimeout(250);
        const result=await page.evaluate(visibility=>{
          const r=window.__ironCrossingGame.getRenderer(), gl=r.renderer.getContext();
          const cache=r._groundCache, direct=r.terrainMesh.material;
          r._ensurePostProcessing();
          r.renderPass.camera=r.activeCamera;
          function draw() {
            r.composer.render();
            const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
            gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            return pixels;
          }
          r.composer.render();
          const before=draw();
          // With the clock frozen, re-submit all terrain, static cells and
          // real trees. Keep the original shaders, ordering and shadow cache.
          const restore=[];
          if(visibility){
            const bypass=(object,name,value)=>{
              const original=object[name];
              restore.push(()=>{object[name]=original});
              object[name]=value;
            };
            // Restoring a CPU array alone leaves its compacted prefix on
            // the GPU. Upload the entire reference, then invalidate the
            // index again so the next normal draw rebinds its own stream.
            const upload=attribute=>{
              if(!attribute)return;
              attribute.clearUpdateRanges();
              attribute.needsUpdate=true;
            };
            const index=r.terrainMesh.geometry.index;
            upload(index);
            restore.push(()=>upload(index));
            bypass(r.terrainMesh,'onBeforeRender',()=>{});
            for(const root of [r.worldGroup,r.forestsGroup,r.propsGroup]){
              root.traverse(mesh=>{
                if(!mesh.isInstancedMesh)return;
                if(mesh.userData.battlefieldCells){
                  upload(mesh.instanceMatrix);
                  upload(mesh.instanceColor);
                  bypass(mesh,'onBeforeRender',()=>{});
                }
                if(/^(Trunk_|Canopy_|orchard-)/.test(mesh.name))
                  bypass(mesh,'intersectsFrustum',()=>true);
              });
            }
          }
          let after;
          try {
            if(!visibility) for(let i=0;i<7;i++)cache.prepare(r.renderer,r.activeCamera,r.composer.readBuffer);
            if(!visibility && r.terrainMesh.material===direct)throw Error('Cache was never used');
            after=draw();
          } finally {
            cache.restore();
            for(const undo of restore)undo();
          }
          let peak=0, sum=0;
          for(let i=0;i<before.length;i++) {
            const delta=Math.abs(before[i]-after[i]);
            peak=Math.max(peak,delta);
            sum+=delta*delta;
          }
          return {error:gl.getError(),peak,rms:Math.sqrt(sum/before.length),bytes:before.length};
        },visibility);
        console.log(JSON.stringify({map,pose,...result}));
        assert.deepEqual(errors,[]);
        assert.equal(result.bytes,viewport.width*viewport.height*4);
        assert.equal(result.error,0);
        if(visibility)assert.equal(result.peak,0,'Visibility changed a pixel');
        else assert(result.peak<=2 && result.rms<0.2,'Terrain material mismatch');
        if(capture)await page.screenshot({path:path.join(capture,map+'-'+pose.join('_')+'.png')});
      }
      await page.close();
    }
  } finally {await browser.close()}
}

async function check(mode,flash=false){
  const b=await launch(uncapped);
  try{
    const p=await b.newPage({viewport});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,1000))});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    const url=new URL(base);
    url.search=new URLSearchParams({map:'orchard',stress:'1',quality:'full',lighting:mode,omit});
    if(directGround)url.searchParams.set('directGround','1');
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
      assert.equal(diag.omit,omit);
      assert.equal(diag.directGround,directGround);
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
      for(const [key,value] of Object.entries({ticks:900,workerTicks:900,hash:'0x02E15D19',
        tracers:1198,explosions:72,interruptions:0,renderWorker:true}))assert.equal(result[key],value,key);
      assert.equal(gl.tick,900);
      assert.equal(result.views.length,3);
      assert(result.views.every(v=>v.frames&&v.calls&&v.p95ms&&v.triangles));
      console.log(JSON.stringify({mode,run,uncapped,...result,gl}));
    }
  }finally{await b.close()}
}
(async()=>{
  if(args.includes('--check-visibility'))return checkGround(true);
  if(args.includes('--check-ground'))return checkGround();
  for(const mode of modes){
    await check(mode);
    if(capture)await check(mode,true);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
