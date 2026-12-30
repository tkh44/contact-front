'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
async function survey(browser,width,height){
  const phone=width<=850;
  const p=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const hit=s=>p.locator(s)[phone?'tap':'click']();
  try{
    await p.goto(host?host+'.estate.24':pathToFileURL(resolve(dir,'index.html')).href);
    if(!host){await hit('#estate');await p.selectOption('#size','24')}
    await p.locator('#sector').waitFor();
    const canvas=p.locator('#field');
    const capture=async name=>{
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.equal(await p.textContent('#clock'),'00:00');
      assert(await p.isDisabled('#undo'));
      await canvas.screenshot({path:resolve(dir,(host?'web':'lab')+width+'-fort-'+name+'.jpg'),quality:95});
      // Compare only the visible field, omitting the focus ring on buttons.
      return canvas.evaluate(c=>c.toDataURL());
    };
    const whole=await capture('court');
    const views=new Set([whole]);
    for(const key of 'ABCD'){
      await hit('[data-sector='+key+']');
      views.add(await capture(key));
    }
    assert.equal(views.size,5);
    await hit('#fit');
    assert((await capture('again'))===whole,'Fit did not reproduce the view');
    assert.deepEqual(errors,[]);
    console.log(width,'four different views, restored exact overview. No order given.');
  }catch(e){
    console.error(width,e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,210),errors.slice(0,3));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{for(const [w,h] of [[1440,960],[390,844],[844,390],[320,740]])await survey(b,w,h)}
  finally{await b.close()}
})();
