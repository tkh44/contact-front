'use strict';
// Browser inputs only. Read the local renderer to cross-check the screenshots.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {registeredMaps}=require('./deployment-audit.cjs');

const [base='http://127.0.0.1:4956/',out=path.join(os.homedir(),'.local/share/contact-front-ops/persistent-war/plan-views')]=process.argv.slice(2);
const plans=['plan_main','plan_west','plan_east'];

function inspect({map,side}) {
  const game=window.__ironCrossingGame;
  const r=game.getRenderer(),s=game.getState();
  if(s.phase!=='deploy'||s.mapId!==(map==='siversk'?'map01':map)||r.playerFaction!==side) throw Error('Wrong map, side or phase');
  const canvas=document.querySelector('#game-battle-canvas').getBoundingClientRect();
  const panels=[];
  for(const el of document.querySelectorAll('#convoy-panel,.hud-cluster,.field-coach,#platoon,.game-hud-inspector,.game-hud-minimap,.game-hud-cmdwrap,.game-deploy-bar,#deploy-detail')) {
    const {x,y,width:w,height:h}=el.getBoundingClientRect();
    if(w&&h&&el.checkVisibility({opacityProperty:true,visibilityProperty:true})) {
      panels.push({name:el.id||el.className,x:x-canvas.x,y:y-canvas.y,w,h});
    }
  }
  const covered=({x,y,w=0,h=0})=>{
    const hits=panels.filter(p=>x<p.x+p.w&&x+w>p.x&&y<p.y+p.h&&y+h>p.y).map(p=>p.name);
    if(!(x>=0&&x+w<=canvas.width&&y>=0&&y+h<=canvas.height)) hits.push('offscreen');
    return hits;
  };
  const units=s.units.filter(u=>u.faction===side&&u.alive&&!u.isConvoy&&!u.carrierId).map(({id})=>{
    const rec=r._unitRecords.get(id);
    if(!rec?.root.visible) return {id,issues:['invisible'],warnings:[]};
    // Same point used by the plate renderer. Include displaced squad formations.
    const p=rec.displayCenter||rec.root.position;
    const {x,y,visible}=r.worldToScreen(p.x,p.y+1,p.z);
    const issues=visible?covered({x,y}):['clipped'];
    const hit=r._plateHits.find(h=>h.rec.id===id);
    const plate=hit&&{x:hit.x,y:hit.y,w:hit.w,h:hit.h};
    const warnings=plate?covered(plate):['no plate'];
    return {id,x,y,issues,plate,warnings};
  });
  if(!units.length||!panels.length) throw Error('Empty deployment');
  const gl=r.renderer.getContext();
  return {units,panels,glError:gl.getError(),renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)};
}

async function capture(browser,spec,results,errors) {
  const {map,side,width}=spec;
  const key=[map,side,width].join('-');
  const page=await browser.newPage({viewport:{width,height:width*9/16}});
  const fail=msg=>errors.push(key+' '+msg);
  page.on('pageerror',e=>fail(e.message));
  page.on('console',m=>{if(m.type()==='error'||/WebGL: (INVALID|CONTEXT_LOST)/i.test(m.text())) fail(m.text());});
  page.on('response',r=>{if(r.status()>=400) fail(r.status()+' '+r.url());});
  page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED') fail(r.failure()?.errorText+' '+r.url());});
  try {
    // This audit compares DOM panel bounds with private scene and plate records.
    await page.goto(new URL('?map='+map+'&renderWorker=0',base).href);
    if(side==='severia') await page.click('[data-side=severia]');
    await page.click('#place-battle');
    await page.waitForSelector('#btn-start-battle-now');
    for(const plan of plans) {
      const selector='[data-deploy-preset="'+plan+'"]';
      if(plan!=='plan_main') {
        await page.click('#deploy-formations summary');
        await page.click(selector);
      }
      await page.mouse.move(width/2,100);
      await page.waitForSelector(selector+'[aria-pressed=true]');
      await page.waitForFunction(()=>window.__ironCrossingGame?.getRenderer()?._plateHits?.length);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
      const metrics=await page.evaluate(inspect,spec);
      const shot=key+'-'+plan+'.jpg';
      await page.screenshot({path:path.join(out,shot),type:'jpeg',quality:92});
      results.push({...spec,plan,shot,...metrics});
      if(metrics.glError) fail('WebGL error '+metrics.glError);
      const issues=metrics.units.filter(u=>u.issues.length||u.warnings.length);
      console.log(shot,metrics.units.length,issues.map(u=>u.id+' '+u.issues.join('/')+' '+u.warnings.join('/')).join(', '));
    }
  } catch(e) {
    console.error(key,e.message);
    fail(e.message);
    await page.screenshot({path:path.join(out,key+'-failure.jpg')}).catch(()=>{});
  } finally {await page.close();}
}

async function main() {
  fs.mkdirSync(out,{recursive:true});
  const executablePath=process.env.CHROME_BIN||['/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(p=>fs.existsSync(p));
  const browser=await chromium.launch({executablePath,args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface','--disable-dev-shm-usage','--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  const queue=[],results=[],errors=[];
  for(const width of [1280,1920]) for(const map of registeredMaps()) for(const side of map==='axle'?['orelia']:['orelia','severia']) queue.push({map,side,width});
  const expected=queue.length*plans.length;
  try {
    await Promise.all(Array.from({length:3},async()=>{while(queue.length) await capture(browser,queue.shift(),results,errors);}));
  } finally {await browser.close();}
  const units=results.flatMap(r=>r.units);
  const summary={renderer:'main-thread',expected,views:results.length,centers:units.length,blocked:units.filter(u=>u.issues.length).length,plateWarnings:units.filter(u=>u.warnings.length).length,errors};
  fs.writeFileSync(path.join(out,'views.json'),JSON.stringify({summary,results},null,2));
  console.log(out,summary);
  if(summary.blocked||errors.length||results.length!==expected) process.exitCode=1;
}

main().catch(e=>{console.error(e);process.exitCode=1;});
