'use strict';
// Each process owns one disposable browser. All game input travels through
// Chromium mouse, keyboard or touch input. Observations come from the UI and pixels.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const readline=require('node:readline');
const {parseArgs}=require('node:util');
const help=`npm run playtest -- [orchard|axle|siversk|laurelgate] [--base URL] [--show]
  [--mode briefing|campaign|explore] [--phone] [--size WIDTHxHEIGHT] [--out DIR] [--trace]
  [--replay FILE.json] (local build) | camera free|follow|director
  One command per line. Pipe a file for a repeatable run.
  look | controls | shot | errors | help | quit
  click #id or exact label | squad N | add N | wait MS | expect visible text
  left X Y | right X Y | queue X Y | double X Y | hover X Y
  drag X Y X2 Y2 [left|right|middle] | wheel X Y DELTA
  key Space | key Shift+b | hold w MS
  --phone (390x844) enables tap X Y | pan X Y X2 Y2 | swipe X Y X2 Y2
  pinch X Y START_RADIUS END_RADIUS [TWIST_DEGREES]`;

function settings(args) {
  const {positionals,values:v}=parseArgs({args,allowPositionals:true,options:{
    show:{type:'boolean'},trace:{type:'boolean'},help:{type:'boolean'},
    replay:{type:'string'},out:{type:'string'},size:{type:'string'},phone:{type:'boolean'},
    base:{type:'string',default:'https://contact-front-solo.tkh.workers.dev/play/'},
    mode:{type:'string',default:'briefing'}
  }});
  if (v.help) return;
  const [map='orchard']=positionals;
  if (positionals.length>1 || !require('../../src/game/battlefieldCatalog.mjs').findBattlefield(map)) throw Error('Unknown map');
  if (!['briefing','campaign','explore'].includes(v.mode)) throw Error('Unknown mode');
  v.size ??= v.phone ? '390x844' : '1280x720';
  const [width,height]=v.size.split('x').map(Number);
  if (!/^\d+x\d+$/.test(v.size) || width<320 || height<320 || Math.max(width,height)>4096) throw Error('Invalid viewport');
  const url=new URL(v.base);
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw Error('Expected HTTP(S) game address');
  if(v.replay) {
    if(v.mode!=='briefing' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname))
      throw Error('Use a local --base game page in briefing mode for file imports');
    if(!/\.json$/i.test(v.replay) || !fs.statSync(v.replay).isFile() || fs.statSync(v.replay).size>8*1024*1024)
      throw Error('Expected a Contact Front replay JSON file up to 8 MiB');
    const source=JSON.parse(fs.readFileSync(v.replay,'utf8'));
    if(source?.format!=='contact-front-replay-v1' || (source.initialOpts?.mapId??'siversk')!==map)
      throw Error('Choose the map of the recorded battle');
  }
  url.searchParams.set('map',map);
  if (v.mode==='campaign') url.searchParams.set('campaign','hq');
  if (v.mode==='explore') url.searchParams.set('explore','1');
  const out=v.out ? path.resolve(v.out) : fs.mkdtempSync(path.join(os.tmpdir(),'cf-player-'));
  if (v.out) fs.mkdirSync(out,{mode:0o700});
  return {...v,viewport:{width,height},url:url.href,out};
}

// Validate the entire gesture before sending a single finger down. Touch
// IDs remain stable as the pair turns. CDP delivers actual Chromium input.
async function gesture(cdp,frames) {
  const send=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  try {
    await send('touchStart',frames[0].slice(0,1));
    if (frames[0].length>1) await send('touchStart',frames[0]);
    for (const points of frames.slice(1)) {
      await new Promise(resolve=>setTimeout(resolve,16));
      await send('touchMove',points);
    }
    await send('touchEnd');
  } catch (error) {
    await send('touchCancel').catch(()=>{});
    throw error;
  }
}

function launchBrowser(cfg={}) {
  const executablePath=process.env.CHROME_BIN || ['/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(p=>fs.existsSync(p));
  return chromium.launch({headless:!cfg.show,executablePath,
    args:['--mute-audio',...(process.platform==='linux' && !process.env.CF_DEFAULT_GPU ?
      ['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']:[])]});
}

async function session(cfg,sharedBrowser) {
  const {out,viewport}=cfg;
  const file=name=>path.join(out,name);
  const log=(name,row)=>fs.appendFileSync(file(name),JSON.stringify(row)+'\n');
  const errors=[];
  const start=Date.now();
  function fault(kind,detail) {
    const item={ms:Date.now()-start,kind,detail};
    errors.push(item);
    log('errors.jsonl',item);
    console.error(JSON.stringify(item));
  }
  const browser=sharedBrowser || await launchBrowser(cfg);
  let context;
  const dispose=()=>sharedBrowser ? context?.close() : browser.close();
  try {
    const phone=Boolean(cfg.phone);
    context=await browser.newContext({viewport,deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone});
    if (cfg.trace) await context.tracing.start({screenshots:true,snapshots:true});
    const page=await context.newPage();
    const touch=phone ? await context.newCDPSession(page) : null;
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>fault('page',e.stack||e.message));
    page.on('crash',()=>fault('crash',page.url()));
    page.on('console',m=>{
      if (m.type()==='error' || (m.type()==='warning' && /WebGL/i.test(m.text()) && !/ReadPixels/.test(m.text()))) fault(m.type(),m.text());
    });
    page.on('response',r=>{if(r.status()>=400) fault('http',r.status()+' '+r.url());});
    page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED') fault('network',r.url()+' '+r.failure()?.errorText);});
    let seq=0;
    async function shot(){
      const dest=file(String(++seq).padStart(4,'0')+'.png');
      await page.screenshot({path:dest,timeout:10000,scale:'css'});
      return dest;
    }
    async function look(){
      const text=await page.locator('body').innerText();
      return {url:page.url(),text:text.replace(/[ \t]+/g,' ').replace(/\n+/g,' | ').slice(0,4000),errors:errors.length};
    }
    const mouse=page.mouse, kb=page.keyboard;
    async function perform(line) {
      const [cmd,...args]=line.split(/\s+/);
      const rest=args.join(' ');
      const [x,y,x2,y2]=args.map(Number);
      function check(ok){if(!ok) throw Error('Invalid arguments for '+cmd);}
      const point=(x,y)=>check(x>=0 && y>=0 && x<viewport.width && y<viewport.height);
      const duration=t=>check(Number.isInteger(t) && t>=0 && t<=60000);
      async function held(key,action) {
        await kb.down(key);
        try {await action();} finally {await kb.up(key);}
      }
      switch (cmd) {
        case 'help': return help;
        case 'look': return look();
        case 'errors': return errors;
        case 'shot': return shot();
        case 'camera':
          check(['free','follow','director'].includes(rest));
          await page.locator('#replay-camera').selectOption(rest);
          break;
        case 'controls': return page.locator('select:visible, button:visible, a:visible, summary:visible, input:visible').evaluateAll(nodes=>nodes.map(el=>{
          const rect=el.getBoundingClientRect();
          return {label:(el.innerText||el.getAttribute('aria-label')||el.title||'').replace(/\s+/g,' ').trim(),
            id:el.id||undefined,disabled:el.disabled||undefined,
            at:[Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)]};
        }));
        case 'click': {
          check(rest);
          const id=/^#[\w-]+$/.test(rest);
          let el=id ? page.locator(rest) : page.getByText(rest,{exact:true}).filter({visible:true});
          // The selected squad's action buttons can include a shortcut in
          // the same line as the label. Never guess from a partial match.
          if (!id && !await el.count()) {
            const caption=rest.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
            const buttons=page.locator('button:visible:has(kbd)')
              .filter({hasText:new RegExp('^\\s*(?:⇧?[A-Z]\\s*)?'+caption+'\\s*$')});
            if (await buttons.count()) el=buttons;
          }
          await el.click();
          break;
        }
        case 'squad':case 'add': {
          check(args.length===1 && Number.isInteger(x) && x>0);
          await page.locator('#platoon .squad').nth(x-1).click({modifiers:cmd==='add'?['Shift']:[]});
          break;
        }
        case 'key': check(args.length===1); await kb.press(rest); break;
        case 'hold': check(args.length===2);duration(y);await held(args[0],()=>page.waitForTimeout(y));break;
        case 'wait': check(args.length===1);duration(x);await page.waitForTimeout(x);break;
        case 'expect':
          check(rest);
          await page.waitForFunction(t=>document.body.innerText.toLowerCase().includes(t.toLowerCase()),rest);
          break;
        case 'tap':case 'swipe':case 'pan':case 'pinch': {
          if (!touch) throw Error('Use --phone for touch commands');
          point(x,y);
          if (cmd==='tap') {
            check(args.length===2);
            await page.touchscreen.tap(x,y);
            break;
          }
          const pinch=cmd==='pinch';
          const twist=Number(args[4]??0);
          if (pinch) {
            check([4,5].includes(args.length) && x2>=6 && y2>=6 && Math.abs(twist)<=180);
          } else {
            check(args.length===4);
            point(x2,y2);
          }
          const frames=Array.from({length:17},(_,i)=>{
            const t=i/16;
            if (!pinch) return [{id:1,x:x+t*(x2-x),y:y+t*(y2-y)}];
            const radius=x2+t*(y2-x2),angle=t*twist*Math.PI/180;
            return [-1,1].map((sign,j)=>{
              const px=x+sign*radius*Math.cos(angle),py=y+sign*radius*Math.sin(angle);
              point(px,py);
              return {id:j+1,x:px,y:py};
            });
          });
          await gesture(touch,frames);
          break;
        }
        case 'wheel':
          point(x,y);check(args.length===3 && Number.isFinite(x2));await mouse.move(x,y);await mouse.wheel(0,x2);break;
        case 'drag': {
          const button=args[4]||'left';
          point(x,y);point(x2,y2);check(args.length<=5 && ['left','middle','right'].includes(button));
          await mouse.move(x,y);await mouse.down({button});
          try {await mouse.move(x2,y2,{steps:14});} finally {await mouse.up({button});}
          break;
        }
        case 'hover':case 'left':case 'right':case 'queue':case 'double':
          point(x,y);check(args.length===2);
          if(cmd==='hover') await mouse.move(x,y);
          else if(cmd==='queue') await held('Shift',()=>mouse.click(x,y,{button:'right'}));
          else if(cmd==='double') await mouse.dblclick(x,y);
          else await mouse.click(x,y,{button:cmd});
          break;
        default: throw Error('Unknown command. Type help');
      }
      return 'ok';
    }
    async function run(line) {
      const ms=Date.now()-start;
      fs.appendFileSync(file('steps.txt'),line+'\n');
      try {
        const result=await perform(line);
        log('events.jsonl',{ms,line,result});
        return result;
      } catch(e) {
        const image=await shot().catch(()=>null);
        log('events.jsonl',{ms,line,error:e.message,image});
        throw Error(e.message+'\nFailure capture '+image);
      }
    }
    async function close() {
      try {if(cfg.trace) await context.tracing.stop({path:file('trace.zip')});}
      finally {await dispose();}
    }
    log('events.jsonl',{url:cfg.url,viewport,phone,version:browser.version()});
    console.log(JSON.stringify({out,url:cfg.url,viewport,phone}));
    try {
      await page.goto(cfg.url,{waitUntil:'domcontentloaded',timeout:40000});
      await page.waitForSelector(cfg.mode==='campaign'?'[data-launch]':cfg.mode==='explore'?'canvas[data-explorer=ready]':'#place-battle',{timeout:40000});
      await page.evaluate(()=>document.fonts.ready);
      if (cfg.replay) {
        await page.locator('[data-choice=replay]').click();
        const input=page.locator('#replay-file-input');
        await input.waitFor();
        if(new URL(page.url()).origin!==new URL(cfg.url).origin) throw Error('Unexpected origin for replay input');
        await input.setInputFiles(cfg.replay);
        try { await page.waitForSelector('#replay-play',{timeout:40000}); }
        catch(e) { throw Error(await page.locator('#replay-message').textContent().catch(()=>'') || e.message); }
      }
    } catch(e) {
      await shot().catch(()=>{});
      await close();
      throw e;
    }
    return {run,close,errors,browser,page};
  } catch(e) {await dispose();throw e;}
}

async function main(){
  const cfg=settings(process.argv.slice(2));
  if(!cfg) return console.log(help);
  const s=await session(cfg);
  try {
    const rl=readline.createInterface({input:process.stdin,terminal:false});
    s.browser.once('disconnected',()=>rl.close());
    console.log('Ready. Type help for controls.');
    for await(const input of rl) {
      const line=input.trim();
      if(!line || line.startsWith('//')) continue;
      if(line==='quit') break;
      try {console.log(JSON.stringify(await s.run(line)));}
      catch(e) {
        if(!process.stdin.isTTY) throw e;
        console.error(e.message);
      }
    }
    if(s.errors.length) process.exitCode=1;
  } finally {await s.close();}
}
// A playtest must catch any layout that pushes the map into a page column.
async function checkBattleViewport(page) {
  const assert=require('node:assert/strict');
  const {width,height}=page.viewportSize();
  const bounds=await page.locator('#game-battle-canvas').boundingBox();
  assert.deepEqual(bounds,{x:0,y:0,width,height},'Battlefield should fill the viewport');
  assert.ok(await page.locator('#btn-hud-pause').isVisible(),'Battle controls should overlay the map');
}

module.exports={settings,session,launchBrowser,checkBattleViewport};
if(require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1;});
