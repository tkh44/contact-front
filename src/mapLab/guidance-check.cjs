// Run against an assembled site. Drive both First Light routes with the same
// pointer gestures a player uses, with no injected orders or simulation steps.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=new URL('/two-bells/',process.argv[2]||'http://127.0.0.1:4761/');
async function play(browser,route){
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.setDefaultTimeout(20000);
  try{
    await p.goto(new URL('#'+route,base).href);
    await p.click('#followRoute');
    await p.waitForSelector('canvas.landscape');
    await p.click('#speed');await p.click('#speed');
    await p.click('#cueDismiss');
    assert(!await p.isVisible('#fieldCue'));
    await p.click('#coachToggle');
    await p.click('#orderPanel');
    assert(!await p.isVisible('#desk'));
    await p.click('#orderPanel');
    await p.waitForSelector('#desk');
    const wall=await p.evaluate(()=>{
      const bounds=document.getElementById('field').getBoundingClientRect();
      const [x,y]=point(game.sites.W.x,game.sites.W.z);
      return {x:x+bounds.x,y:y+bounds.y};
    });
    await p.mouse.click(wall.x,wall.y,{button:'right'});
    async function tip(pattern){
      const button=p.locator('#cueAction');
      await button.waitFor({timeout:90000});
      assert.equal(await p.textContent('#status'),'Paused');
      assert.match(await button.textContent(),pattern);
      await button.click();
    }
    await tip(/Start/);
    await tip(/Select smoke/);await tip(/mill window/);await tip(/Start/);
    await tip(/Select the tank/);await tip(/to the hives/);
    await tip(/waypoint/);await tip(/sheets/);await tip(/Start/);
    await tip(/Wave the truck/);
    if(route==='long'){
      await tip(/Select the tank/);await tip(/north road/);
    }
    const count=route==='long'?4:5;
    await tip(new RegExp('Send '+count+' teams'));
    await p.click('#undo');
    await tip(new RegExp('Send '+count+' teams'));
    await tip(/Start/);
    await p.locator('#status').filter({hasText:'Victory'}).waitFor({timeout:120000});
    assert.deepEqual(errors,[]);
    console.log(route,'Victory',await p.textContent('#clock'));
  }finally{await p.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome',
    args:['--mute-audio','--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']});
  try{for(const route of ['campaign','long'])await play(browser,route)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
