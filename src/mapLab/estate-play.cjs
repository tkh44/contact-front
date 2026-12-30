// Play the complete review exercise using only the on-screen controls.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const address=process.env.LAB_URL?process.env.LAB_URL+'.estate':pathToFileURL(resolve(process.argv[2],'index.html')).href;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 const errors=[];
 try{
  await Promise.all([390,1440,320].map(async width=>{
    const phone=width<700;
    const p=await b.newPage({viewport:{width,height:phone?844:960},isMobile:phone,hasTouch:phone});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',d=>d.accept());p.setDefaultTimeout(12000);
    const press=sel=>phone?p.tap(sel):p.click(sel);
    await p.goto(address);
    if(!process.env.LAB_URL)await press('#estate');
    await p.getByText('Fort Veyra Estate',{exact:true}).waitFor({state:'attached'});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    await press('#guide');await press('#body summary');
    await p.selectOption('#body select','24');
    assert.equal(await p.locator('.stat b').last().textContent(),'8 / 8');
    assert(await p.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await press('#ok');
    await p.selectOption('#size','24');
    await press('#sketch');
    assert.equal(await p.innerText('#undo'),'Undo order (9)');
    for(const v of 'ABCD')await press('[data-sector="'+v+'"]');
    await press('#fit');
    await press('#compact');assert.equal(await p.inputValue('#size'),'24');
    await p.selectOption('#size','0');await press('#estate');
    await press('#sketch');assert.equal(await p.innerText('#undo'),'Undo order (6)');
    for(let i=0;i<3;i++)await press('#speed');
    assert.equal(await p.innerText('#speed'),'8×');
    await press('#go');
    await p.locator('#feedback').filter({hasText:'Drill paused'}).waitFor({timeout:105000});
    assert.equal(await p.textContent('#status'),'Paused');
    console.log(width,'recall',await p.textContent('#clock'));
    await press('#groups button:first-child');await press('#targets button:first-child');
    await press('#go');await p.locator('#debrief').waitFor({timeout:30000});
    assert.equal(await p.textContent('#result'),'VICTORY');
    console.log(width,await p.textContent('#losses'));
    await press('#again');assert.equal(await p.textContent('#clock'),'00:00');
    await p.close();
  }));
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.replace(/#[\w-]{30,}/g,'#…').slice(0,430));process.exitCode=1});
