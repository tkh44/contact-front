// node scripts/qa/explore.cjs http://127.0.0.1:4173 /tmp/contact-front-explore
'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [base,output] = process.argv.slice(2);
const maps = ['siversk','orchard','axle','laurelgate'];
if (output) fs.mkdirSync(output,{recursive:true});
const shot = async (p,name) => output && p.screenshot({path:path.join(output,name+'.jpg'),quality:92});

async function check(browser) {
  const faults=[];
  const page=async width=>{
    const p=await browser.newPage({viewport:{width,height:width*9/16}});
    p.setDefaultTimeout(18000);
    p.on('pageerror',e=>faults.push(e.message));
    p.on('response',r=>{if(r.status()>=400) faults.push([r.status(),r.url()]);});
    p.on('console',m=>{if(m.type()==='error') faults.push(m.text());});
    return p;
  };
  const landing=await page(1280);
  await landing.goto(base+'/');
  await landing.waitForSelector('#explore');
  await shot(landing,'landing');
  assert.ok((await landing.locator('#explore').getAttribute('href')).endsWith('&explore=1'));
  await landing.close();

  await Promise.all(maps.map(async(map,i)=>{
    const p=await page(i%2 ? 1920 : 1280);
    const start=base+'/play/?map='+map;
    const ready='canvas[data-explorer="ready"]';
    const camera=()=>p.evaluate(()=>window.__ironCrossingGame.getRenderer().getCameraFocus());
    await p.goto(start+'&explore=1&x=35&z=-12&height=175&yaw=0.1');
    await p.waitForSelector(ready);
    assert.equal(await p.locator('body').innerText(),'');
    assert.equal(await p.locator('#game-hud-layer,#game-briefing-modal').count(),0);
    const data=await p.evaluate(()=>{
      const game=window.__ironCrossingGame, r=game.getRenderer(), s=game.getState();
      return [s.tick,s.units.length,r._unitRecords.size,r._vlRecords.size,r.vlsGroup.visible,
        r.previewGroup.visible,r.isWebGL,r.renderer.getContext().getError(),localStorage.getItem('contact-front.last-map')];
    });
    assert.deepEqual(data,[0,0,0,0,false,false,true,0,null]);
    const initial=await camera();
    assert.equal(initial.x,35);assert.equal(initial.z,-12);assert.equal(initial.height,175);
    await shot(p,map);
    for (const button of ['left','right']) {
      await p.mouse.move(505,356);
      await p.mouse.down({button});
      await p.mouse.move(627,364,{steps:5});
      await p.mouse.up({button});
    }
    await p.mouse.wheel(0,-220);
    await p.waitForFunction(()=>{
      const {x,height,yaw}=window.__ironCrossingGame.getRenderer().getCameraFocus();
      return Math.abs(x-35)>1 && height<170 && Math.abs(yaw-.1)>.1;
    });
    await p.keyboard.press('Home');
    await p.waitForFunction(()=>window.__ironCrossingGame.getRenderer().camHeight===175);
    await p.evaluate(()=>window.__ironCrossingGame.explore({x:0,z:0,height:70,yaw:-.3}));
    assert.equal((await camera()).height,70);
    await shot(p,map+'-detail');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.explore-link');
    assert.equal(p.url(),start);
    await shot(p,map+'-brief');
    await p.click('.explore-link');
    await p.waitForSelector(ready);
    assert.equal((await camera()).height,285);
    console.log('PASS',map);
    await p.close();
  }));
  assert.deepEqual(faults,[]);
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan',
      '--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']});
  try{await check(b);}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
