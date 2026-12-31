// Rebuild the 3D campaign reconnaissance plates from a running solo build.
// Pass the directory containing a fresh review-check.cjs middle.json.
'use strict';
const {chromium}=require('playwright');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {resolve}=require('node:path');
const dest=resolve(__dirname,'plates');
const source=resolve(process.argv[2]);
async function capture(browser){
  const page=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('/two-bells/',process.env.BASE||'http://127.0.0.1:4761/').href);
  const rows=JSON.parse(readFileSync(resolve(source,'middle.json')));
  if(!await page.evaluate(r=>r.length===10&&validBook(r),rows))throw Error('Need ten valid mission reports');
  mkdirSync(dest,{recursive:true});
  await page.click('#followRoute');
  await page.addStyleTag({content:'#camera{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;border:0!important;z-index:100}#camera>:not(.landscape){visibility:hidden}'});
  const frames={};
  for(const [i,row] of rows.entries()){
    await page.setViewportSize({width:1440,height:row.key==='estate'?1440:960});
    const {key,url,frame}=await page.evaluate(async({i,rows})=>{
      journey.rows=rows.slice(0,i);
      openLeg();
      const r=view3D;
      if(!r?.isWebGL)throw Error('No WebGL terrain');
      r.unitsGroup.visible=false;r.previewGroup.visible=false;
      r._cameraPitch=()=>Math.PI/2-.000001;
      await r.whenReady();
      r.resize();
      r.frame(0,0,1440/(engine.land.frame[0]*2),facing(),innerWidth,innerHeight);
      r.renderer.setPixelRatio(1);r.renderer.setSize(innerWidth,innerHeight,false);
      r.renderer.render(r.scene,r.activeCamera);
      const sites=Object.fromEntries(Object.entries(game.sites).map(([code,v])=>
        [code,[...r.point(v.x,v.z).map(Math.round),v.name]]));
      return {key:id,url:r.canvas.toDataURL('image/webp',.89),frame:{width:innerWidth,height:innerHeight,sites}};
    },{i,rows});
    if(key!==row.key||!url.startsWith('data:image/webp;')||errors.length)throw Error('Bad capture '+key+' '+errors);
    writeFileSync(resolve(dest,key+'.webp'),Buffer.from(url.split(',')[1],'base64'));
    frames[key]=frame;
    console.log('Captured',key,frame.width,frame.height);
  }
  writeFileSync(resolve(dest,'sites.json'),JSON.stringify(frames,null,2)+'\n');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']});
  try{await capture(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
