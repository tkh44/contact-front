'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL;
const url=host?host+'.road':pathToFileURL(resolve(dir,'index.html')).href+'#road';
async function test(b,width){
  const touch=width<=850,north=width===390||width===844;
  const page=await b.newPage({viewport:{width,height:width===844?390:touch?844:960},
    isMobile:touch,hasTouch:touch,reducedMotion:width===320?'reduce':'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  page.setDefaultTimeout(15000);
  const item=(sel,text)=>text?page.locator(sel).filter({hasText:text}):page.locator(sel);
  const tap=(sel,text)=>item(sel,text)[touch?'tap':'click']();
  const expect=(sel,t,timeout=25000)=>item(sel,t).waitFor({timeout});
  const act=t=>expect('#act',t);
  const read=s=>item(s).textContent();
  const send=async(w,k)=>{
    await tap('#groups button',w);await tap('#targets button',k);
  };
  const pause=()=>tap('#go');
  const capture=async name=>{
    await page.evaluate(()=>scrollTo(0,0));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.screenshot({path:resolve(dir,(host?'host':'local')+width+'-'+name+'.jpg'),quality:86});
  };
  const choose=n=>page.getAttribute(n,'aria-pressed');
  try{
    await page.goto(url);await act('red gate');
    assert(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length}));
    assert.equal(await choose('#road'),'true');
    await tap('#full');assert.equal(await choose('#road'),'false');
    await tap('#road');await tap('#reset');assert.equal(await choose('#road'),'true');
    await tap('#guide');await expect('#body','either signal');await tap('#ok');
    await capture('gate');
    await tap('#targets button','Low wall');
    await tap('#speed');await tap('#speed');await pause();
    await act('Mill House');await pause();
    await tap('#groups button','Machine gun');await tap('[data-mode=SMOKE]');await tap('#targets button','Mill window');
    await pause();await act('White sheets');await pause();
    assert.equal(await item('#groups button').count(),4);
    await send('Tank','Hives');await tap('#append');await tap('#targets button','Sheets');
    await pause();await expect('#manual','Wave');await tap('#manual');await pause();
    assert.equal(await item('#groups button').count(),6);
    await capture('wagon');
    await tap('#speed');assert.equal(await read('#speed'),'8×');
    if(process.env.LATE){
      await pause();await act('The Junction');await pause();await capture('sign');
    }
    console.log(width,await read('#clock'),'taking command');
    const exit=north?'North road':'Platform',first=north?'Tank':'Command';
    const guard=async(name,k=exit)=>{
      await tap('#hillPost');await expect('#heading','Guard the hill');
      await tap('[aria-label="'+name+' to '+k+'"]');
    };
    await tap('#hillPost');await capture('roster');await tap('#ok');
    await guard(first);await tap('#undo');assert(await item('#undo').isDisabled());
    if(process.env.RADIO){
      for(const u of ['Rifles','Machine gun','Scouts','Tank','Command'])await send(u,'Junction');
      await pause();await expect('#dialog[open] .radioStatus','No guard assigned',45000);
      assert.equal(await read('#status'),'Paused');assert.match(await read('#junctionTime'),/Clear/);
      const call=await read('#clock');
      await capture('radio');
      assert.equal(await read('#clock'),call);
      await tap('#body button','Keep waiting');await expect('#status','Live');
      await page.waitForFunction(c=>document.querySelector('#clock').textContent!==c,call);
      await pause();assert.equal(await read('#status'),'Paused');
      await tap('#hillPost');
      await tap('#body button','radio calls');
      await expect('#body button','calls · Off');await tap('#ok');
      await tap('#hillPost');await expect('#body button','calls · Off');
      await tap('#body button','radio calls');await expect('#body button','calls · On');
      const ready=await item('.guardRow button[aria-label$="North road"]').evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-label')));
      const name=(ready.find(n=>n.startsWith('Tank'))||ready[0]).split(' to ')[0];
      await tap('[aria-label="'+name+' to North road"]');assert.equal(await read('#status'),'Paused');
      await tap('#undo');assert(await item('#undo').isDisabled());
      if(process.env.RADIO==='dark'){
        for(const u of ['Rifles','Machine gun','Scouts','Tank','Command']){
          if(await item('#groups button',u).count())await send(u,'Low wall');
        }
        await pause();await expect('#dialog[open] .radioStatus','Both signals out',45000);
        await capture('lost-junction');await tap('#body button','Find the Junction');
        assert.equal(await choose('#frame'),'false');
        assert.equal(await read('#status'),'Paused');
        console.log(width,await read('#clock'),'lost both flags, camera found Junction');
        assert.deepEqual(errors,[]);return;
      }
      await guard(name,'North road');await capture('relief');
      console.log(width,'First tanker at',call,'sent',name,'after waiting, muting and undo');
      await pause();
      await expect('#debrief:visible, #dialog[open] .radioStatus',null,45000);
      console.log(width,await read('#status'),await read('#clock'),await read('#report'));
      if(await item('#dialog').isVisible()){
        await capture('second-call');
        if((await read('#heading')).includes('went dark')){
          await tap('#body button','Find the Junction');
          assert.equal(await choose('#frame'),'false');
          assert.equal(await read('#status'),'Paused');
        }else await tap('#ok');
      }
      await tap('#againRoad');await tap('#body button','Before the wagon');await expect('#manual','Wave');
      assert.equal(await read('#status'),'Paused');
      assert.equal(await item('#groups button').count(),4);assert.deepEqual(errors,[]);
      return;
    }
    let last='';
    const attack=async()=>{
      await tap('#hillPost');
      const rows=await item('.guardRow').evaluateAll(els=>els.map(e=>({
        name:e.firstChild.firstChild.textContent,state:e.querySelector('small').textContent,
        ready:!!e.querySelector('button')
      })));
      const eligible=rows.filter(r=>r.ready&&!/pinned|cowering|stopped|contested/.test(r.state));
      const free=eligible.filter(r=>r.name!==last);
      const stalled=rows.find(r=>r.ready&&r.state.includes('stopped'));
      const next=free.find(r=>r.name===first)||free.find(r=>r.name==='Command')||free.find(r=>r.name==='Rifles')||free[0]||eligible[0]||stalled;
      await tap('#ok');
      const marching=eligible.find(r=>/^(To |At [PN])/.test(r.state));
      const clear=(await read('#junctionTime')).includes('Clear');
      const posted=marching||next;
      if(!clear){
        for(const r of rows){
          if(!r.ready||r===posted||r.name==='Mortar'&&rows.filter(x=>x.ready).length>2)continue;
          await send(r.name,'Junction');
        }
      }
      if(!marching&&posted){
        const reroute=last?(north?'Platform':'North road'):exit;
        await guard(posted.name,reroute);last=posted.name;
        console.log(width,await read('#clock'),'guard',last,reroute);
      }
    };
    await attack();await capture('orders');await pause();
    for(let i=0;i<5;i++){
      if(await item('#debrief:visible, #dialog[open] .radioStatus').waitFor({timeout:9250}).then(()=>true,()=>false)){
        if(await item('#debrief').isVisible())break;
        await tap('#ok');await attack();await pause();continue;
      }
      if(await read('#status')==='Live'){
        await pause();await capture('hill');
        await attack();await pause();
      }
    }
    if(!await item('#debrief').waitFor({timeout:12000}).then(()=>true,()=>false)||await read('#status')==='Withdrawal'){
      console.log(width,await read('#clock'),'retrying initial signal',await read('#status'));
      if(await item('#dialog').isVisible())await tap('#ok');
      await tap('#againRoad');await tap('#body button','Before the wagon');await expect('#manual','Wave');
      assert.equal(await read('#status'),'Paused');
      assert.equal(await item('#groups button').count(),4);await tap('#manual');
      await guard('Tank','North road');
      for(const u of ['Rifles','Machine gun','Scouts','Command'])await send(u,'Junction');
      await pause();
    }
    await expect('#debrief','tankers',55000);await capture('end');
    assert.equal(await read('#status'),'Victory');
    assert.match(await read('#hillPost'),/North road|Platform/);
    const sign=await read('#clock');
    console.log(width,await read('#clock'),await read('#message'));
    await tap('#next');await expect('#body','blue glass');await capture('slip');
    if(north){
      await tap('#body button','Follow the tankers');await expect('#pumps');
      assert.equal(await item('#hillSignals').isVisible(),false);
    }else{
      await tap('#ok');await tap('#againRoad');
      const checkpoint=(await item('#body button','The Junction').textContent()).slice(0,5);
      assert(checkpoint<=sign);
      await tap('#body button','The Junction');await act('The Junction');
      assert.equal(await read('#clock'),checkpoint);assert.equal(await read('#status'),'Paused');
      assert.equal(await choose('#road'),'true');
      await tap('#againRoad');await tap('#body button','Before the wagon');await expect('#manual','Wave');
      assert.equal(await item('#groups button').count(),4);await tap('#manual');
      assert.equal(await item('#groups button').count(),6);
      await tap('#reset');assert.equal(await choose('#road'),'true');
      await tap('#full');assert.equal(await choose('#road'),'false');
    }
    assert.deepEqual(errors,[]);
    console.log(width,north?'Followed the tankers':'Restored the signal and returned to First Light');
  }catch(e){
    await capture('error').catch(()=>{});
    console.error(width,await read('#clock'),await read('#report'),errors.slice(0,3),e.message.replace(/#[A-Za-z0-9_-]{25,}/g,'#…').slice(0,270));process.exitCode=1;
  }finally{await page.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{for(const w of process.argv.slice(3).map(Number))await test(b,w)}
  finally{await b.close()}
})();
