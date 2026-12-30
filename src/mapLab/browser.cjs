'use strict';
// Real, visible controls only. Optional LAB_URL selects a sealed review.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const address=process.env.LAB_URL||pathToFileURL(resolve(process.argv[2],'index.html')).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{
    const errors=[];
    for(const width of [390,1440,320]){
      const phone=width<700;
      const p=await browser.newPage({viewport:{width,height:phone?844:900},hasTouch:phone,isMobile:phone});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('dialog',d=>d.accept());p.setDefaultTimeout(10000);
      const press=async sel=>phone?p.locator(sel).tap():p.locator(sel).click();
      for(const [id,title] of Object.entries({veyra:'Fort Veyra',orchard:'Orchard Vale',yard:'Bell Yard',plain:'Harvest Plain'})){
        if(process.env.LAB_URL){
          await p.goto('about:blank');await p.goto(address+'.'+id);
        }else{
          if(id==='veyra')await p.goto(address);
          await press('[data-id="'+id+'"]');
        }
        await p.locator('#go').waitFor();
        assert.equal(await p.locator('#title').textContent(),title);
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
        await press('#guide');await press('#ok');
        await press('#closer');await press('#fit');
        if(id==='veyra'){
          const box=await p.locator('#field').boundingBox();
          const x=box.x+box.width/2,y=box.y+box.height/2;
          if(phone)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
          assert.match(await p.locator('#feedback').textContent(),/Blocked/);
          await press('#groups button:nth-child(2)');
          await press('#targets button:nth-child(2)');
          await press('#groups button:first-child');
        }
        if(id==='yard')await press('#groups button:nth-child(2)');
        await press(id==='veyra'?'#targets button:nth-child(2)':'#targets button:first-child');
        assert.match(await p.locator('#feedback').textContent(),/queued/);
        await press('#speed');await press('#speed');await press('#go');
        assert.equal(await p.locator('#status').textContent(),'Live');
        if(id==='orchard')await p.locator('#groups button:nth-child(2)').waitFor();
        else await p.getByText('00:00',{exact:true}).waitFor({state:'hidden'});
        await press('#go');assert.equal(await p.locator('#status').textContent(),'Paused');
        await press('#reset');
        assert.equal(await p.locator('#clock').textContent(),'00:00');
      }
      console.log(width,'four trials passed');await p.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.replace(/#[\w-]{30,}/g,'#…').slice(0,440));process.exitCode=1});
