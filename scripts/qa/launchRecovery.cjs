'use strict';
// After npm run build:solo. Intercept all browser requests locally. No deployment,
// player profile or storage access needed to simulate a retired entry file.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.resolve(__dirname, '../../dist-solo/index.html'), 'utf8');
const url = 'https://example.test/play/?campaign=hq&map=orchard';
async function simulate(browser, failures, blockStorage = false) {
  const p = await browser.newPage();
  p.setDefaultTimeout(5500);
  const faults = [];
  p.on('pageerror', e => faults.push(e.message));
  if (blockStorage) await p.addInitScript(() => Object.defineProperty(window,'sessionStorage',{
    get() { throw new Error('storage disabled'); }
  }));
  let requests = 0;
  const resources = [];
  await p.route('**/*', async route => {
    const request = route.request();
    if (request.isNavigationRequest()) return route.fulfill({contentType:'text/html', body:html});
    if (request.resourceType() === 'script' && /\/runtime\/app-.*\.js$/.test(new URL(request.url()).pathname)) {
      resources.push(request.url());
      if (++requests <= failures) return route.fulfill({status:404,body:'Unavailable'});
      return route.fulfill({contentType:'text/javascript',body:'document.body.dataset.ready = "true"'});
    }
    return route.fulfill({status:204});
  });
  await p.goto(url);
  if (failures > 2 || blockStorage) {
    const retry = p.getByRole('button',{name:'Try again'});
    await retry.waitFor();
    assert.equal(requests, failures);
    await p.keyboard.press('Escape');
    assert.ok(await retry.isVisible());
    await retry.click();
  }
  await p.waitForSelector('body[data-ready=true]');
  await p.waitForSelector('#launch-failure',{state:'detached'});
  assert.equal(p.url(),url);
  assert.equal(requests,failures + 1);
  if (failures>=2) {
    assert.equal(resources[0],resources[1]);
    assert.equal(new URL(resources[2]).pathname,new URL(resources[1]).pathname);
    assert.ok(new URL(resources[2]).searchParams.has('retry'));
  }
  if (!blockStorage) assert.equal(await p.evaluate(()=>sessionStorage.getItem('contact-front.launch-retry')),null);
  assert.deepEqual(faults,[]);
  await p.close();
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome-stable'});
  try {
    for (const failures of [0,1,2,3]) await simulate(browser,failures);
    await simulate(browser,1,true);
    console.log('PASS clean launch, interrupted release, cached 404, bounded retry, storage unavailable');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e); process.exitCode=1;});
