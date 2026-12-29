// Usage: node scripts/qa/hudPreferences.cjs http://127.0.0.1:4173/play/ /tmp/contact-hud
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const [base,out]=process.argv.slice(2);
if(out) fs.mkdirSync(out,{recursive:true});

async function test(browser,width,height,map) {
  const p=await browser.newPage({viewport:{width,height}});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  const shot=label=>out && p.screenshot({path:path.join(out,map+'-'+label+'.jpg'),quality:90});
  const choose=(pref,value)=>p.click(`[data-pref="${pref}"][value="${value}"]`);
  const hud=p.locator('#game-hud-layer');
  const roster=p.locator('#platoon');
  const quiet=()=>p.evaluate(()=>window.__ironCrossingGame.getRenderer().quietLabels);
  const url=new URL(base);
  url.searchParams.set('map',map);
  url.hash='play';
  try {
    await p.goto(url.href);
    await p.click('#place-battle');
    if(map==='axle') {
      await shot('deployment');
      assert.ok(await p.locator('#convoy-panel').isHidden());
      assert.ok(await p.locator('#btn-start-battle-now').isVisible());
    }
    await p.click('#btn-start-battle-now');
    await p.waitForFunction(()=>window.__ironCrossingGame.getState().tick>=2);
    if (map==='axle') await p.waitForSelector('#convoy-panel');
    await p.click('#btn-hud-pause');
    const normal=(await roster.boundingBox()).width;
    await shot('original');
    for(const scale of ['90','110']) {
      await p.click('#btn-hud-briefing');
      await choose('scale',scale);
      await choose('roster','narrow');
      await choose('labels',scale==='90'?'compact':'focus');
      if(scale==='110') await shot('settings');
      await p.click('#btn-close-briefing');
      assert.equal(await hud.getAttribute('data-scale'),scale);
      assert.ok((await roster.boundingBox()).width<normal);
      assert.equal(await quiet(),scale==='110');
      const r=await hud.boundingBox();
      assert.ok(Math.abs(r.width-width)<2 && Math.abs(r.height-height)<2);
      await p.locator('.squad:enabled').last().click();
      await p.locator('.squad:enabled').first().click();
      await p.waitForSelector('.squad[aria-pressed="true"]');
      await p.click('#btn-hud-style');
      await p.click('#btn-hud-style');
      await shot(scale);
      for(const selector of ['#btn-hud-briefing','#btn-hud-pause','.game-hud-minimap','.game-hud-cmdbar']) {
        const box=await p.locator(selector).boundingBox();
        assert.ok(box && box.x>=0 && box.x+box.width<=width && box.y>=0 && box.y+box.height<=height,selector);
      }
    }
    await p.keyboard.press('Shift+l');
    assert.equal(await quiet(),false);
    await p.reload();
    await p.waitForSelector('#place-battle');
    assert.equal(await hud.getAttribute('data-scale'),'110');
    assert.equal(await hud.getAttribute('data-roster-width'),'narrow');
    assert.equal(await quiet(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS',map,width,height);
  } catch(e) {
    await shot('failed');
    console.error(errors);
    throw e;
  } finally {await p.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan',
      '--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']});
  try {
    await test(browser,1280,720,'axle');
    await test(browser,1280,720,'siversk');
    await test(browser,1920,1080,'laurelgate');
    await test(browser,1280,720,'orchard');
  } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1;});
