'use strict';
// Load a signed-off local simulation result into a separate test context.
// This checks reopening after refresh. journey-play covers the first reading.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const dir=resolve(process.argv[2]);
const host=process.env.LAB_URL;
const address=host?host+'.campaign':pathToFileURL(resolve(dir,'index.html')).href+'#campaign';
async function run(b,w,h){
  const phone=w<=850;
  const rows=require(resolve(dir,w===390||w===1280?'rush.json':'drain.json'));
  const p=await b.newPage({viewport:{width:w,height:h},hasTouch:phone,isMobile:phone});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(9000);
  const click=async(s,t)=>{
    const item=t?p.locator(s).filter({hasText:t}):p.locator(s);
    await item[phone?'tap':'click']();
  };
  const shot=async n=>{
    const widths=await p.evaluate(()=>['html','#dialog','#body','.farePage'].map(s=>{
      const e=document.querySelector(s);return [s,e.scrollWidth,e.clientWidth];
    }));
    for(const [name,r,c] of widths)assert(r<=c+1,name+' overflow '+r+' of '+c);
    await p.screenshot({path:resolve(dir,(host?'remote':'local')+w+'-'+n+'.jpg'),quality:88});
  };
  const read=s=>p.textContent(s);
  try{
    const preview=host?host+'.fare':pathToFileURL(resolve(dir,'index.html')).href+'#fare';
    await p.goto(preview);
    await p.locator('.fareOptions').waitFor({timeout:30000});
    await shot('preview');
    assert.equal(await p.locator('.stamped').count(),6);
    await click('.fareOptions button','Parcel');
    assert.equal(await p.locator('.unused').count(),3);
    await click('.turnFare');assert.match(await read('.fareLead'),/Swift/);
    await click('.fareOptions button','Switchback');assert.match(await read('.fareLead'),/Dove/);
    await click('.fareEnd button','Campaign map');assert(await p.isVisible('#atlas'));
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('contact-front.review.two-bells.1')),null);
    await p.goto('about:blank');
    await p.addInitScript(rows=>{
      if(location.href==='about:blank')return;
      const key='contact-front.review.two-bells.1';
      if(!sessionStorage.getItem(key))sessionStorage.setItem(key,JSON.stringify(rows));
    },rows);
    await p.goto(preview);
    await p.locator('.fareOptions').waitFor({timeout:30000});
    await click('.fareOptions button','Parcel');
    await click('.fareOptions button','Switchback');
    await click('.fareEnd button','Campaign map');
    assert.deepEqual(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('contact-front.review.two-bells.1'))),rows);
    await p.goto('about:blank');await p.goto(address);await p.locator('#atlas').waitFor({timeout:30000});
    assert.equal(await p.locator('[data-filed]').count(),10);
    await click('#chosenLeg button','Read the ending');
    await shot('gate');
    assert.equal(await p.locator('.fareTray .stamped').count(),rows[7].parcel.filter(t=>t.state==='Safe').length);
    assert.deepEqual(await p.locator('.unused strong').allTextContents(),rows[7].parcel.filter(t=>t.state==='Lost').map(t=>t.name));
    const first=await read('.fareNote');
    for(const [i,t] of rows[7].parcel.entries()){
      await click('.fareTray button',t.name);assert((await read('.fareNote')).includes(t.name));
      if(i===5)await shot('ticket');
      await click('.fareTray button',t.name);assert.equal(await read('.fareNote'),first);
    }
    await click('.turnFare');await shot('name');
    const roll=rows[9].parcel.roll;
    assert((await read('.fareLead')).includes(roll.teams.at(-1).call));
    await click('.fareList summary');
    assert.equal(await p.locator('.fareList .fareRow').count(),roll.teams.length);
    await click('.turnFare');await shot('aisle');
    await click('.turnFare');await shot('road');assert.match(await read('#body'),/One foot still here/);
    await click('.fareEnd button','Previous');assert.match(await read('#heading'),/racecourse/);
    await click('.fareEnd button','Campaign map');assert(await p.isVisible('#atlas'));assert(!await p.isVisible('#dialog'));
    await click('#chosenLeg button','Read the ending');assert.equal(await read('.fareNote'),first);
    await click('#dialog .close');await click('#atlasClose');await click('#guide');
    assert.equal(await p.getAttribute('#dialog','data-fare'),null);
    assert.deepEqual(errors,[]);
    assert.deepEqual(await p.evaluate(()=>JSON.parse(sessionStorage.getItem('contact-front.review.two-bells.1'))),rows);
    console.log(w,h,roll.teams.at(-1).call,roll.teams.length,'home, 6 notes, 4 pages and repeat passed');
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
  try{for(const [w,h] of [[390,844],[1440,960],[320,740],[844,390],[1280,720]])await run(b,w,h)}
  finally{await b.close()}
})().catch(e=>{console.error(e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,300));process.exitCode=1});
