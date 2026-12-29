// node scripts/qa/flight.cjs http://127.0.0.1:8787 [capture directory]
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=process.argv[2] || 'https://contact-front-solo.tkh.workers.dev';
const out=process.argv[3];
async function inspect(browser,width,height) {
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<1000});
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  const capture=async name=>{
    await page.waitForTimeout(150);
    if(out) await page.screenshot({path:path.join(out,width+'-'+name+'.jpg'),quality:91});
  };
  try {
    const click=s=>page.locator(s).click();
    const seek=async t=>{
      await page.locator('input').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('input'))},t);
      await page.waitForFunction(t=>document.querySelector('#clock').innerText.startsWith(t.toFixed(1)),t);
    };
    await page.goto(new URL('/aircraft/',base).href);
    await page.waitForSelector('[data-view=iso][aria-pressed=true]');
    await capture('inspect');
    assert.ok(!requests.some(u=>u.endsWith('/field.webp')));
    const before=await page.locator('canvas').screenshot();
    await click('[data-view=below]');
    assert.notDeepEqual(before,await page.locator('canvas').screenshot());
    await page.selectOption('#side','severia');
    await click('#fly');
    await click('#sound');
    await seek(1.75);
    assert.match(await page.textContent('#status'),/1 \/ 2 · Cannon/);
    await click('#wide');
    await seek(4.2);
    assert.match(await page.textContent('#status'),/2 \/ 2 · Cannon/);
    await capture('wide');
    await click('#play');
    await page.waitForFunction(()=>+document.querySelector('input').value>4.3);
    await click('[data-kind=jet]');
    await seek(.95);
    assert.match(await page.textContent('#status'),/Release/);
    await click('#wide');
    await capture('strike');
    await click('#return');
    await click('[data-view=iso]');
    assert.equal(await page.textContent('h1'),'Fast mover');
    await page.goto(new URL('/aircraft/?flight=jet&demo=1',base).href);
    await page.waitForSelector('#play');
    await click('#restart');
    await page.selectOption('#speed','1');
    await page.waitForFunction(()=>document.querySelector('#play').textContent==='Replay');
    await click('#play');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#fly');
    assert.ok(await page.evaluate(()=>!window.__ironCrossingGame &&
      document.documentElement.scrollWidth<=innerWidth && !document.querySelector('canvas').getContext('webgl2').getError()));
    assert.deepEqual(requests.filter(u=>/^\/(runtime|play)\/|\.glb$/.test(u)),[]);
    assert.deepEqual(errors,[]);
    console.log(width,height,'aircraft passed');
  } finally {await page.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome-stable',
    args:['--mute-audio','--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']});
  try {
    const results=await Promise.allSettled([[1920,1080],[1280,720],[390,844],[844,390],[360,740]].map(size=>inspect(b,...size)));
    for(const r of results) if(r.status==='rejected') throw r.reason;
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
