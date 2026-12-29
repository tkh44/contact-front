'use strict';
// Run with Playwright available and the site served locally:
// node scripts/qa/persistentWar.cjs http://127.0.0.1:4173 /tmp/war-review
// Separate temporary contexts use synthetic chapter results. Never read a
// player's profile or write progress to a shared browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
require('../../src/game/runSimCli.js');
const {newCampaign,finishCampaign,missionDefs,campaignKey} = require('../../src/game/campaign.js');
const {buildings} = require('../../src/game/laurelGateData.js');
const base = new URL(process.argv[2] || 'http://127.0.0.1:4173');
const out = process.argv[3];
if (out) fs.mkdirSync(out,{recursive:true});

function start(chapter) {
  let run = newCampaign();
  for (let i=0;i<chapter;i++) {
    run=finishCampaign(run,{done:true,winner:'orelia',campaign:{chapter:i},
      convoy:{delivered:chapter===2?1:2},buildings:buildings.map(b=>({id:b.id,hp:b.maxHp})),
      units:run.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,
        aliveCount:u.soldiers-Number(i===0 && u.typeId==='otf_rifle')}))});
  }
  run.revision='test-'+chapter;
  return run;
}

async function verify(browser) {
  const errors=[];
  const capture=(p,i,scene)=>out && p.screenshot({path:path.join(out,scene+i+'.jpg'),quality:90});
  const pages=await Promise.all(missionDefs.map(async({mapId},i)=>{
    const p=await browser.newPage({viewport:i%2?{width:1920,height:1080}:{width:1280,height:720}});
    p.setDefaultTimeout(35000);
    const fail = (...detail) => {
      errors.push([i,...detail]);
      console.error('Chapter', i+1, ...detail);
    };
    p.on('pageerror',e=>fail(e.message));
    p.on('response',r=>{
      if (r.request().isNavigationRequest() || r.request().resourceType()==='script') {
        console.log('Chapter',i+1,r.status(),r.url(),r.headers()['cf-ray'] || 'local');
      }
      if (r.status()>=400) fail(r.status(),r.url());
    });
    p.on('requestfailed',r=>fail(r.url(),r.failure()?.errorText));
    p.on('console',m=>{
      if (m.type()==='error'||(m.type()==='warning'&&/WebGL/i.test(m.text())&&!/ReadPixels/.test(m.text()))) fail(m.text());
    });
    if (i) await p.addInitScript(([key,data])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
    },[campaignKey,start(i)]);
    await p.waitForTimeout(i*400);
    const started=Date.now();
    try {
      await p.goto(new URL('/play/?campaign=hq&map='+mapId,base).href,{waitUntil:'domcontentloaded'});
      await p.waitForSelector('[data-launch]');
      console.log('Chapter',i+1,'HQ ready in',Date.now()-started,'ms');
    } catch (e) {
      console.error('Chapter',i+1,'HQ unavailable',p.url());
      if (out) await p.screenshot({path:path.join(out,'failed-hq'+i+'.jpg'),timeout:2500}).catch(()=>{});
      throw e;
    }
    await p.evaluate(async()=>{
      const renderer=window.__ironCrossingGame.getRenderer();
      await Promise.all([...renderer._gltfPromises.values()]);
      await document.fonts.ready;
    });
    await capture(p,i,'hq');
    await p.click('[data-route-map]');
    await p.waitForSelector('.op-map[open]');
    assert.equal(await p.locator('[data-stop][aria-pressed=true]').getAttribute('data-stop'),String(i));
    if(i===2)assert.match(await p.innerText('.op-intel'),/Rail Trestle/);
    await capture(p,i,'map');
    await p.click('[data-orders]');
    await p.click('[data-records]');
    assert.equal(await p.locator('.hq-chapter').count(),i);
    await capture(p,i,'records');
    await p.click('[data-roster]');
    await p.locator('.hq-team summary').first().click();
    await p.waitForSelector('.hq-team[open] .hq-people');
    await capture(p,i,'roll');
    await p.click('[data-launch]');
    await p.waitForFunction(i=>window.__ironCrossingGame.getState().campaign?.chapter===i,i);
    return p;
  }));
  await Promise.all(pages.map(async(p,i)=>{
    await p.waitForSelector('#game-deploy-bar');
    assert.equal(await p.evaluate(()=>window.__ironCrossingGame.getState().tick),0);
    await capture(p,i,'deployment');
    await p.click('#btn-start-battle-now');
    await p.waitForFunction(()=>window.__ironCrossingGame.getState().tick>=15);
  }));
  const sample=()=>Promise.all(pages.map(p=>p.evaluate(()=>{
    const game=window.__ironCrossingGame;
    const s=game.getState(),gl=game.getRenderer().renderer.getContext();
    return {chapter:s.campaign.chapter,tick:s.tick,error:gl.getError(),hidden:document.hidden,
      renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)};
  })));
  const before=await sample();
  await pages[0].waitForTimeout(4500);
  const after=await sample();
  await Promise.all(pages.map((p,i)=>capture(p,i,'field')));
  console.table(after);
  for(const [i,s] of after.entries()) {
    assert.ok(s.chapter===i && s.tick>before[i].tick && !s.hidden && !s.error && !before[i].error);
    assert.match(s.renderer,/Vulkan/);
  }
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']
  });
  try {await verify(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
