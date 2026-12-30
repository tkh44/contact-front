// Run against the standalone file and a fresh middle.json, never a player profile.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

async function check(browser,dir){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  const url=pathToFileURL(resolve(dir,'index.html')).href;
  const hit=selector=>page.locator(selector).click();
  await page.goto(url+'#wheel.24');
  assert.equal(await page.textContent('#routeName'),'The Wheel   /   24 teams');

  // Reproduce a 10 fps 8× stretch, then return to 1×. No spare simulation
  // ticks should be run on top of the normal three ticks in the next 100 ms.
  assert.equal(await page.evaluate(()=>{
    const raf=window.requestAnimationFrame;
    window.requestAnimationFrame=()=>0;
    try{
      playing=true;
      for(let i=0;i<5;i++)loop(lastTick+100);
      const start=game.s.tick;
      rate=1;loop(lastTick+100);
      return game.s.tick-start;
    }finally{playing=false;window.requestAnimationFrame=raf}
  }),3);

  await page.goto(url+'?practice#road');
  const wall=await page.evaluate(()=>{
    const v=siteLabels.find(a=>a.v.id==='W'),r=field.getBoundingClientRect();
    return [r.left+v.x,r.top+v.y];
  });
  for(const button of ['middle','right'])await page.mouse.click(...wall,{button});
  assert.equal(await page.evaluate(()=>game.orders.length),0);
  await page.mouse.click(...wall);
  assert.equal(await page.evaluate(()=>game.orders.length),1);
  await hit('#routeBook');await hit('#followRoute');
  assert.equal(new URL(page.url()).hash,'#campaign');
  await page.reload();
  assert.equal(await page.getAttribute('#usualRoute','aria-pressed'),'true');
  assert(await page.isVisible('#atlas'));

  // Force a field construction failure after the user confirms a restart.
  const rows=require(resolve(dir,'middle.json')).slice(0,3);
  const result=await page.evaluate(rows=>{
    keepBook(rows);
    const launch=openLeg;
    try{
      openLeg=()=>{throw Error('Injected field error')};
      againFrom(1);
      return [journey.rows,JSON.parse(sessionStorage.getItem(journey.key))];
    }finally{openLeg=launch}
  },rows);
  assert.deepEqual(result,[rows,rows]);
  assert.match(await page.textContent('#filing'),/previous results/);
  await page.evaluate(()=>againFrom(1));
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem(journey.key)).length),1);

  await page.goto(url+'?damage#farm');
  const text=await page.evaluate(()=>{
    const u=game.blue().find(v=>v.isVehicle);
    selectWing(game.wings.findIndex(w=>w.ids.includes(u.id)),u.id);
    u.hp=u.maxHp*.42;hud();
    return document.querySelector('#teams [aria-pressed=true]').textContent;
  });
  assert.match(text,/42%/);
  await hit('[data-mode=SMOKE]');
  await hit('#targets button:first-child');
  assert(await page.isDisabled('[data-mode=SMOKE]'));
  await hit('#undo');
  assert(await page.isEnabled('[data-mode=SMOKE]'));
  const stranded=await page.evaluate(()=>{
    openMap('right');
    game.confirm(['Pine','Saw'],['Pine','Saw']);
    const tank=game.blue().find(u=>u.isVehicle);
    tank.immobilized=true;
    selectWing(game.wings.findIndex(w=>w.ids.includes(tank.id)),tank.id);
    order(12,6);
    return document.querySelector('#feedback').textContent;
  });
  assert.match(stranded,/Immobilized/);
  assert.deepEqual(errors,[]);
  console.log('PASS replay size, clock, pointer input, refresh, rollback, live armor and smoke queue');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{await check(browser,resolve(process.argv[2]))}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
