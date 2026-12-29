// Run against the built site with Playwright and Chrome. Dispatch real touch
// input through Chromium, including the transition from one finger to two.
'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [base,out] = process.argv.slice(2);
if (out) fs.mkdirSync(out,{recursive:true});
const capture = (p,name)=>out && p.screenshot({path:path.join(out,name+'.jpg'),quality:90});
const pose = p=>p.evaluate(()=>window.__ironCrossingGame.getRenderer().getCameraFocus());
const ground = (p,x,y)=>p.evaluate(([x,y])=>{
  const r=window.__ironCrossingGame.getRenderer();
  return r.screenToWorld(x,y);
},[x,y]);
const dist = (a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

async function exercise(browser,map,width,height) {
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.context().grantPermissions(['clipboard-read','clipboard-write']);
  const faults=[];
  p.on('pageerror',e=>faults.push(e.message));
  p.on('response',r=>{if(r.status()>=400)faults.push(r.url());});
  p.on('console',m=>{if(m.type()==='error')faults.push(m.text());});
  p.setDefaultTimeout(20000);
  const session=await p.context().newCDPSession(p);
  const send=(type,...points)=>session.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(([x,y],id)=>({x,y,id:id+1}))
  });
  const x=Math.round(width*.58),y=Math.round(height*.46);
  const pair=(radius,angle=0)=>[-1,1].map(sign=>[
    x+sign*radius*Math.cos(angle),y+sign*radius*Math.sin(angle)
  ]);
  async function pinch() {
    await send('touchStart',pair(42)[0]);
    await send('touchStart',...pair(42));
    for(let d=48;d<=84;d+=6) await send('touchMove',...pair(d,(d-42)/100));
    await send('touchEnd');
  }
  if (map==='orchard') {
    await p.goto(base+'/');
    await p.waitForSelector('.touch-guide');
    await capture(p,'mobile-home');
  }
  await p.goto(base+'/play/?map='+map+'&explore=1');
  await p.waitForSelector('canvas[data-explorer=ready]');
  const before=await pose(p);
  const hit=await ground(p,x,y);
  await pinch();
  const after=await pose(p);
  const drift=dist(hit,await ground(p,x,y));
  console.log(map,width,height,'pinch',after.height,'rotation',after.yaw,'drift',drift);
  assert.ok(Math.abs(after.height-before.height/2)<2);
  assert.ok(Math.abs(after.yaw-.375)<.025);
  assert.ok(drift<1.5);
  await send('touchStart',...pair(84));
  await send('touchMove',...pair(42));
  await send('touchEnd');
  assert.ok(Math.abs((await pose(p)).height-before.height)<3);
  await send('touchStart',[x,y]);
  await send('touchMove',[x+45,y+25]);
  await send('touchEnd');
  assert.ok(dist(before,await pose(p))>3);
  assert.equal(await p.locator('.explore-actions').isVisible(),false);
  assert.equal(await p.evaluate(()=>visualViewport.scale),1);
  await capture(p,map+'-pan');
  await p.touchscreen.tap(x,y);
  await p.waitForSelector('[data-reset]');
  await capture(p,map+'-controls');
  const copied=await pose(p);
  await p.tap('[data-copy]');
  await p.waitForFunction(()=>document.querySelector('[data-copy]').textContent==='Copied');
  const url=await p.evaluate(()=>navigator.clipboard.readText());
  assert.equal(new URL(url).searchParams.get('map'),map);
  await p.tap('[data-reset]');
  assert.deepEqual(await pose(p),before);
  await send('touchStart',...pair(50));
  await send('touchCancel');
  await p.touchscreen.tap(x,y);
  await p.tap('[data-exit]');
  await p.waitForSelector('#place-battle');
  await capture(p,map+'-brief');
  const link=p.locator('.mobile-explore:visible,.explore-link:visible');
  const box=await link.boundingBox();
  assert.ok(box.y>=0 && box.y+box.height<=height);
  await link.tap({trial:true});
  await p.goto(url);
  await p.waitForSelector('canvas[data-explorer=ready]');
  const restored=await pose(p);
  for (const key of ['height','x','z','yaw']) assert.ok(Math.abs(copied[key]-restored[key])<.001);
  await p.touchscreen.tap(x,y);
  await p.tap('[data-maps]');
  assert.equal(await p.locator('.explore-maps a:visible').count(),4);
  await capture(p,map+'-maps');
  if (map==='orchard') {
    await p.tap('.explore-maps a:has-text("Laurel Gate")');
    await p.waitForURL(/map=laurelgate/);
    await p.waitForSelector('canvas[data-explorer=ready]');
    assert.equal(await p.evaluate(()=>localStorage.getItem('contact-front.last-map')),'orchard');
  }
  assert.deepEqual(faults,[]);
  await p.close();
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
   args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan',
     '--disable-vulkan-surface','--disable-gpu-watchdog','--mute-audio']});
 try {
   await exercise(b,'orchard',390,844);
   await exercise(b,'axle',844,390);
   await exercise(b,'laurelgate',412,915);
   await exercise(b,'siversk',932,430);
 } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
