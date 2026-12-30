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
      let decline=false;
      p.on('dialog',d=>decline?d.dismiss():d.accept());p.setDefaultTimeout(10000);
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
      for(const id of ['plain','veyra']){
        if(process.env.LAB_URL){
          await p.goto('about:blank');await p.goto(address+'.'+id+'.24');
          await p.locator('#size').waitFor();
          assert.equal(await p.inputValue('#size'),'24');
        }else await press('[data-id="'+id+'"]');
        for(const size of [14,18,24]){
          await p.selectOption('#size',String(size));
          assert.equal(await p.locator('#groups button').count(),({14:4,18:5,24:6})[size]-(id==='plain'?1:0));
          assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
        }
        await press('#guide');await press('#body summary');
        assert.equal(await p.inputValue('#body select'),'24');
        assert.equal(await p.locator('.stat b').first().textContent(),id==='plain'?'8 / 8':'2 / 8');
        await p.selectOption('#body select','14');
        assert.equal(await p.locator('.stat b').first().textContent(),id==='plain'?'6 / 8':'8 / 8');
        assert(await p.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
        await press('#ok');assert.equal(await p.inputValue('#size'),'24');
        if(id==='plain')continue;
        const dest=n=>press('#targets button:nth-child('+n+')');
        await press('#groups button:nth-child(2)');
        await dest(2);await press('#append');await dest(3);await dest(4);
        assert.equal(await p.innerText('#undo'),'Undo order (3)');
        await press('#undo');assert.equal(await p.innerText('#undo'),'Undo order (2)');
        await dest(4);await press('#groups button:first-child');
        assert.equal(await p.getAttribute('#append','aria-pressed'),'false');
        await press('[data-mode="SMOKE"]');await dest(1);
        assert.equal(await p.innerText('#undo'),'Undo order (4)');
        await press('#undo');await dest(2);
        await press('#go');await p.getByText('00:00',{exact:true}).waitFor({state:'hidden'});
        decline=true;await p.selectOption('#size','18');decline=false;
        assert.equal(await p.inputValue('#size'),'24');
        assert.equal(await p.textContent('#status'),'Paused');
        assert(await p.isDisabled('#undo'));
        await press('#reset');assert.equal(await p.inputValue('#size'),'24');
        assert.equal(await p.innerText('#clock'),'00:00');
        if(!phone){
          await p.keyboard.press('6');
          assert.equal(await p.getAttribute('#groups button:last-child','aria-pressed'),'true');
        }
      }
      console.log(width,'four trials, three sizes, canceled switch and route edits passed');await p.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e.message.replace(/#[\w-]{30,}/g,'#…').slice(0,440));process.exitCode=1});
