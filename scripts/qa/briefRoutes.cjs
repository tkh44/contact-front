'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const [base,out]=process.argv.slice(2);
if(out) fs.mkdirSync(out,{recursive:true});

async function review(browser,map) {
  const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.goto(base+'?map='+map);
  for (const side of map==='axle'?['orelia']:['orelia','severia']) {
    if(side==='severia') await p.click('[data-side=severia]');
    const tasks=p.locator('[data-task]');
    await tasks.first().waitFor();
    assert.equal(await tasks.count(),3);
    for (const task of await tasks.all()) {
      await task.click();
      const id=await task.getAttribute('data-task');
      const line=p.locator('.route-trace');
      assert.equal(await line.count(),1);
      assert.equal(await line.getAttribute('d'),await p.locator('[data-lane="'+id+'"]').getAttribute('d'));
      assert.equal(await line.evaluate(l=>getComputedStyle(l).animationName),'brief-route');
      assert.equal(await p.locator('.map-site[aria-pressed=true]').getAttribute('data-site'),id);
      assert.ok(await p.locator('.recon-tip').isVisible());
      if (map==='laurelgate' && side==='severia' && id==='4')
        assert.match(await p.locator('.recon-tip').innerText(),/Break enemy control/);
    }
    await p.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await p.locator('.route-trace').evaluate(l=>getComputedStyle(l).animationName),'none');
    if(out) await p.screenshot({path:path.join(out,map+'-'+side+'.jpg')});
    await tasks.last().click();
    assert.equal(await p.locator('.route-trace,.recon-ink .faint').count(),0);
    await p.emulateMedia({reducedMotion:'no-preference'});
    console.log('PASS',map,side);
  }
  assert.deepEqual(errors,[]);
  await p.close();
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome-stable',
    args:['--enable-gpu','--use-gl=angle','--use-angle=vulkan','--disable-vulkan-surface','--mute-audio']});
  try {for(const map of ['orchard','axle','siversk','laurelgate']) await review(b,map);}
  finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
