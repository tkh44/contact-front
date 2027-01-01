'use strict';
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=resolve(process.argv[2]),host=process.env.LAB_URL,all=process.env.CAPTURE;
const defaults=['320x568','320x740','390x844','568x320','667x375','740x360','844x390','768x1024','851x600','915x412','1024x768','1280x720','1440x960','1920x1080'];
const shotKey=host?'review':'local';
const locally=pathToFileURL(resolve(dir,'index.html')).href;
async function check(b,size){
  const [width,height]=size.split('x').map(Number),phone=width<=850;
  const p=await b.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,reducedMotion:'reduce'});
  const errors=[],warnings=[];
  p.on('pageerror',err=>errors.push(err.message));p.on('dialog',d=>d.accept());
  p.setDefaultTimeout(8000);
  const hit=async(sel,word)=>{
    const b=word?p.locator(sel).filter({hasText:word}):p.locator(sel);
    await b[phone?'tap':'click']();
  };
  const shot=name=>p.screenshot({path:resolve(dir,shotKey+size+'-'+name+'.jpg'),quality:85});
  const read=s=>p.textContent(s);
  const area=async(name,log=false)=>{
    const data=await p.evaluate(()=>{
      const $=s=>document.querySelector(s);
      const r=s=>$(s).getBoundingClientRect();
      const field=r('#field'),book=r('aside');
      const page=document.documentElement;
      const overlay=document.body.hasAttribute('data-run');
      const misplaced=overlay&&(field.x!==0||field.y!==0||field.width!==innerWidth||field.height!==innerHeight||
        document.elementFromPoint(innerWidth/2,innerHeight/2)?.id!=='field');
      const clips=[...document.querySelectorAll('header button,main button:not(#debrief button),#goal,#title,#act,#trip,#feedback,#tally,select')]
        .filter(b=>b.clientWidth>0&&(b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2))
        .map(b=>b.id||b.textContent.slice(0,22));
      const overflow=['header','header nav','aside','#board','#quick'].filter(s=>$(s).clientWidth&&$(s).scrollWidth>$(s).clientWidth+2);
      return {overlay,misplaced,field:[field.left,field.top,field.width,field.height].map(v=>Math.round(v)),book:Math.floor(book.height),clips,overflow,
        delta:[page.scrollWidth-innerWidth,page.scrollHeight-innerHeight],scroll:[scrollX,scrollY],
        visible:['#clock','#go','#field'].every(s=>r(s).top>=0&&r(s).bottom<=innerHeight+1),
        cover:Math.max(0,Math.min(field.right,book.right)-Math.max(field.left,book.left))*Math.max(0,Math.min(field.bottom,book.bottom)-Math.max(field.top,book.top))};
    });
    if(data.delta.some(v=>v>1)||data.scroll.some(Boolean)||data.misplaced||(!data.overlay&&data.cover)||!data.visible||data.field[3]<135||data.book<90||data.clips.length||data.overflow.length){
      warnings.push(name+' '+JSON.stringify(data));
      if(warnings.length<3)await shot(name+'-check');
    }
    if(log||all)await shot(name);
    return data.field;
  };
  const reach=async(id,where)=>{
    await hit(id);await p.locator(id+'[aria-current]').waitFor();
    const reachable=await p.evaluate(sel=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const a=rect('aside'),t=rect(sel);
      return t.bottom>=a.top+22&&t.top<a.bottom-22;
    },where);
    if(!reachable)warnings.push('cannot reach '+where);
  };
  try{
    await p.goto(host?host+'.estate.24':locally);
    await p.locator('#estate').waitFor({timeout:24000});
    if(!host){await hit('#estate');await p.selectOption('#size','24')}
    await p.locator('#quick').waitFor();
    const original=await area('fort',true);
    await reach('#toGroups','#groups');await hit('#groups button','Armor');
    await reach('#toTargets','#targets');
    assert.match(await read('#orderLabel'),/Armor.*Move/);
    await hit('#targets button','Stables');
    assert.match(await read('#undo'),/\(1\)/);
    assert.deepEqual(await area('command',true),original);
    await hit('#undo');assert(await p.isDisabled('#undo'));
    await reach('#toTeams','#individual');await hit('#teams button:first-child');
    assert.equal(await p.locator('#teams button[aria-pressed=true]').count(),1);
    assert.match(await read('#orderLabel'),/Armor.*One team/);
    assert.deepEqual(await area('detail'),original);
    await reach('#toMission','.brief');
    await reach('#toGroups','#groups');
    await hit('#drawFront');await hit('#frontAll');await hit('#across button','Gardens');
    await area('drawing');
    await hit('#discardFront');assert.deepEqual(await area('after'),original);
    if(!phone){
      await p.locator('#toGroups').press('Enter');
      assert(await p.locator('#groups button:first-child').evaluate(b=>b===document.activeElement));
      await p.locator('#toTargets').press('Enter');
      assert(await p.locator('#targets button:first-child').evaluate(b=>b===document.activeElement));
      await p.keyboard.press('Enter');assert.match(await read('#undo'),/1/);
      await hit('#undo');
    }
    await hit('#guide');await p.locator('#dialog').waitFor();
    await hit('#ok');
    for(const [name,sel] of [['orchard','[data-id=orchard]'],['road','#road'],['last','#homeward'],['fuel','[data-id=anne]'],['plain','[data-id=plain]'],['river','[data-id=siversk]'],['yard','[data-id=yard]'],['shift','#linked'],['gate','[data-id=gate]'],['right','#reverse']]){
      await hit(sel);await area(name);
      if(name==='road'){
        assert(!await p.isVisible('#quick'));await hit('#targets button','Low wall');
        await hit('#speed');await hit('#speed');await hit('#go');
        await p.locator('#quick').waitFor();await hit('#go');
        await reach('#toGroups','#groups');await area('window');
      }
      if(name==='shift'&&[320,844,1440].includes(width)){
        const field=await area('firstBell');
        await hit('#toGroups');await hit('#groups button','Line');
        await hit('#toTargets');await hit('#targets button','Line box');
        await hit('#speed');await hit('#speed');await hit('#go');
        await p.locator('#toMission[data-call]').waitFor({timeout:30000});
        await hit('#go');
        assert.equal(await read('#toMission'),'Signal');
        await hit('#toMission');
        const visible=await p.locator('#manual').evaluate(el=>{
          const r=el.getBoundingClientRect();
          const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return top===el;
        });
        assert(visible,'Send car hidden behind other controls');
        assert.deepEqual(await area('signal',true),field);
        await hit('#manual');await p.locator('#debrief').waitFor();
        assert.equal(await read('#toMission'),'Mission');
      }
      if(name==='plain'){
        await p.selectOption('#size','24');
        await hit('#staging');
        assert(!await p.isVisible('#toTargets')&&!await p.isVisible('#toTeams'));
        await hit('#staging');
        await reach('#toGroups','#groups');await area('army',true);
        await hit('#drawFront');await area('line');await hit('#discardFront');
      }
    }
    await hit('#routeBook');await hit('#followRoute');
    await p.locator('#act').waitFor();await area('campaign');
    assert.deepEqual(errors,[]);
    if(warnings.length)throw Error(warnings.join('\n'));
    console.log(size,'OK',original.slice(2).join('×'),'full field, command, undo, individual, both fronts, eleven entries, campaign');
  }catch(e){
    await shot('error').catch(()=>{});
    console.error(size,e.message.replace(/#[\w-]{25,}/g,'#…').slice(0,1300),errors.slice(0,2));
    process.exitCode=1;
  }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 const sizes=process.argv.slice(3);
 try{for(const size of sizes.length?sizes:defaults)await check(b,size)}
 finally{await b.close()}
})();
