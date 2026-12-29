// Use disposable profiles only. Track the real worker port so a silent local
// fallback cannot be counted as a successful worker test.
'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || 'http://127.0.0.1:4173/play/');

async function exercise(browser, map) {
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('response', r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url());});
  page.on('console', m=>{if(m.type()==='error') errors.push(m.text());});
  await page.addInitScript(()=>{
    const stats=window.probe={frames:0,mode:'',sent:0,boots:0,interrupted:0,failed:0};
    window.Worker=class extends Worker {
      constructor(url,options) {
        super(url,options);
        this.live=options?.name?.startsWith('battle-');
        if(!this.live) return;
        stats.boots++;
        this.addEventListener('message',e=>{
          if(e.data.type==='frame') stats.frames++;
        });
      }
      postMessage(data,...rest) {
        if(this.live && data.type==='step'){
          stats.sent++;
          if(data.commands.length && stats.mode==='interrupt'){
            stats.mode='';
            stats.interrupted++;
            // A pause before the first reply must keep the order editable.
            queueMicrotask(()=>document.getElementById('btn-hud-pause').click());
          } else if(data.commands.length && stats.mode==='fail') {
            stats.mode='';
            stats.failed++;
            queueMicrotask(()=>this.dispatchEvent(new MessageEvent('messageerror')));
            return;
          }
        }
        return super.postMessage(data,...rest);
      }
    };
  });
  try {
    const url=new URL(base);
    url.searchParams.set('map',map);
    await page.goto(url.href);
    await page.click('#place-battle');
    await page.click('#btn-start-battle-now');
    await page.waitForFunction(()=>window.probe.frames>=10);
    const tick=()=>page.evaluate(()=>window.__ironCrossingGame.getState().tick);
    const pause=()=>page.click('#btn-hud-pause');
    const order=async action=>{
      await page.locator('#platoon .squad').first().click();
      await page.mouse.click(740,340,{button:'right'});
      await page.waitForFunction(()=>document.body.innerText.toLowerCase().includes('1 planned'));
      await page.evaluate(m=>{window.probe.mode=m;},action);
      await pause();
    };
    await pause();
    const before=await tick();
    await order('interrupt');
    await page.waitForFunction(()=>window.probe.interrupted===1);
    await page.waitForTimeout(180);
    assert.equal(await tick(),before);
    assert.match((await page.innerText('body')).toLowerCase(),/1 planned/);
    const frames=await page.evaluate(()=>window.probe.frames);
    await pause();
    await page.waitForFunction(last=>window.probe.frames>last+10,frames);
    await pause();
    const midway=await tick();
    await order('fail');
    await page.waitForFunction(n=>window.probe.failed===1 && window.__ironCrossingGame.getState().tick>n+10,midway);
    await page.click('#btn-hud-briefing');
    const saved=await tick();
    await page.click('#save-battle');
    await page.waitForSelector('#continue-battle');
    const check=await page.evaluate(()=>{
      const key=Object.keys(localStorage).find(k=>k.includes('.solo.'));
      const entry=JSON.parse(localStorage.getItem(key));
      return {count:entry.history.frames.flatMap(f=>f[1]).filter(c=>
        c.faction===entry.history.initialOpts.playerFaction && c.cmd==='ORDER_UNITS').length,
        pending:entry.plan.commands.length,...window.probe};
    });
    assert.equal(check.count,2);
    assert.equal(check.pending,0);
    await page.click('#continue-battle');
    await page.waitForSelector('#btn-hud-pause');
    assert.equal(await tick(),saved,'checkpoint must pass replay verification');
    await pause();
    await page.waitForFunction(last=>window.probe.frames>last+5,check.frames);
    assert.deepEqual(errors,[]);
    console.log(map,{...check,saved,resumed:await tick()});
  } finally { await page.close(); }
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan',
      '--enable-features=Vulkan','--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']});
  try { for(const map of ['siversk','laurelgate']) await exercise(b,map); }
  finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
