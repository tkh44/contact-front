// Exercise real GPU and input ownership on both sides of a renderer handoff.
'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const url = new URL(process.argv[2] || 'http://127.0.0.1:4173/play/');
url.searchParams.set('map','laurelgate');

async function exercise(browser, mode) {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
  if (mode==='blocked') await page.addInitScript(()=>{
    window.Worker = class extends Worker {
      constructor(url,options) {
        if (options?.name?.startsWith('scene-')) throw Error('Scene blocked by test');
        super(url,options);
      }
    };
  });
  await page.goto(url.href);
  await page.click('#place-battle');
  await page.click('#btn-start-battle-now');
  await page.waitForFunction(()=>window.__ironCrossingGame.getState().tick>15);
  const started = await page.evaluate(()=>!!window.__ironCrossingGame.getRenderer().worker);
  assert.equal(started, mode!=='blocked');
  if (mode==='interrupted') await page.evaluate(()=>{
    window.__ironCrossingGame.getRenderer().worker.dispatchEvent(new MessageEvent('messageerror'));
  });
  await page.setViewportSize({width:1480,height:870});
  await page.waitForFunction(async()=>{
    const r = window.__ironCrossingGame.getRenderer();
    return (await r.getDiagnostics()).width===1480;
  });
  await page.click('#btn-hud-pause');
  await page.locator('#platoon .squad').first().click();
  await page.mouse.click(740,340,{button:'right'});
  await page.waitForFunction(()=>document.body.innerText.toLowerCase().includes('1 planned'));
  const result = await page.evaluate(async()=>{
    const r = window.__ironCrossingGame.getRenderer();
    return {worker:!!r.worker,error:(await r.getDiagnostics()).error,
      overlays:document.querySelectorAll('.battle-hud-overlay-canvas').length};
  });
  assert.deepEqual(result,{worker:mode==='resize',error:0,overlays:1});
  assert.deepEqual(errors,[]);
  console.log(mode,result);
  await page.close();
}

(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--mute-audio']});
  try {
    for (const mode of ['blocked','interrupted','resize']) await exercise(b,mode);
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
