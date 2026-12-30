'use strict';
// Requires the unbundled project served locally plus Playwright and ffmpeg.
// node scripts/qa/audioPhase.cjs http://127.0.0.1:4173 /tmp/mix
// Render the actual field bus, decoded speech, panners and compressor in
// Chromium. All positions and event times are controlled listening fixtures.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');

async function mix(side) {
  const {CombatAudio,SOUND_RATE}=await import('/src/game/combatAudio.js');
  const {RadioVoice}=await import('/src/game/radioVoice.js');
  const {RadioChatter}=await import('/src/game/radioChatter.js');
  const {getRiverSample}=await import('/src/game/mapData.js');
  let seed=1963;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ctx=new OfflineAudioContext(2,30*SOUND_RATE,SOUND_RATE);
  // Offline contexts suspend for scheduling. Mixer should see the same
  // running clock as in the live game between events.
  const proxy=new Proxy(ctx,{get(t,k){
    if(k==='state') return 'running';
    return typeof t[k]==='function'?t[k].bind(t):t[k];
  }});
  window.AudioContext=class {constructor(){return proxy;}};
  const audio=new CombatAudio();
  audio.unlock();
  const speech=audio._speech=new RadioVoice(proxy,audio.compressor);
  await speech.prepare(side);
  await Promise.all([speech.prepareContact(side),speech.prepareFlight(side)]);
  if (!speech.contact) throw Error('Missing contact speech bank');
  const radio=new RadioChatter();
  const team={id:side+'_4',alive:true,faction:side,x:-56,z:210};
  const hq={id:side+'_1',alive:true,isOfficer:true,faction:side,x:0,z:180};
  const tank={id:side+'_2',alive:true,isVehicle:true,faction:side,x:12,y:1,z:210,speed:0};
  const state={phase:'battle',playerFaction:side,units:[team,hq,tank]};
  const camera={x:0,z:210,height:45,yaw:0};
  const bank=getRiverSample(0,0);
  const room={id:'room',x:-12,z:212,width:14,depth:8,yaw:0};
  const fire=(x,z,extra={},buildings=[])=>audio.consumeEvents([
    {type:'MUZZLE_FLASH',weaponKind:'mg',x,z,faction:side,...extra}
  ],buildings);
  const advance=n=>{
    if(n===400) tank.towingId='tow';
    if(n===480) delete tank.towingId;
    if(n>=400 && n<480) {tank.speed=2.9; tank.x-=.145;}
    else if(n>=480) tank.speed=0;
    if(n>=500) Object.assign(camera,{x:bank.cx+23,z:bank.cz+21,yaw:Math.PI/2});
    audio.updateMovement(state.units,side,camera,n<590);
    radio.advance(.05);
    if(n===10 || n===182) {
      team.x=n===10?-56:56;
      radio.consumeEvents([{type:'CONTACT_DIRECTION',direction:n===10?'left':'right',
        unitId:team.id,faction:side}],state);
    }
    if(n===138) fire(-8,211);
    if(n===211) fire(8,211,{coax:true});
    if(n===236) fire(8,211,{roof:true});
    if(n===265) fire(-12,212,{weaponKind:'rifle'},[room]);
    if(n===285) fire(-12,60,{weaponKind:'rifle'});
    if(n===306 || n===325) {
      const x=n===306?-110:110;
      audio.consumeEvents([{type:'TRACER',fromX:x,fromZ:211,toX:-x,toZ:211,
        faction:side,weaponKind:n===306?'rifle':'cannon_125mm',caliberMm:n===306?5.56:125}],[]);
    }
    if(n===352) {
      audio.playExplosion({x:4,z:210});
      audio.consumeEvents([{type:'BUILDING_DAMAGED',x:4,z:210,stage:3}],[]);
    }
    if(n===357 || n===380) fire(-18,210,{weaponKind:'rifle'});
    if(n===400 || n===480) audio.consumeEvents([{type:n===400?'TOW_START':'TOW_END',
      x:tank.x,z:tank.z,unitId:tank.id,faction:side}],[]);
  };
  advance(0);
  const stops=Array.from({length:590},(_,n)=>ctx.suspend((n+1)/20));
  const finished=ctx.startRendering();
  for(const [i,stop] of stops.entries()) { await stop;advance(i+1);await ctx.resume(); }
  const rendered=await finished;
  const stereo=new Int16Array(rendered.length*2);
  const balance=[];
  let peak=0,tail=0;
  for(let c=0;c<2;c++) {
    const samples=rendered.getChannelData(c);
    for(let i=0;i<samples.length;i++) {
      const x=samples[i];
      peak=Math.max(peak,Math.abs(x));
      if(i>SOUND_RATE*29.7) tail=Math.max(tail,Math.abs(x));
      stereo[i*2+c]=Math.round(x*32767);
    }
    balance.push([[.65,1.45],[2.3,4.3],[9.35,10.1]].map(([a,b])=>
      samples.subarray(a*SOUND_RATE,b*SOUND_RATE).reduce((sum,x)=>sum+x*x,0)));
  }
  const bytes=new Uint8Array(stereo.buffer);
  let raw='';
  for(let i=0;i<bytes.length;i+=32768) raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return {peak,tail,rate:SOUND_RATE,balance,data:btoa(raw)};
}

(async()=>{
  const base=process.argv[2],output=process.argv[3];
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome-stable'});
  try {
    for(const side of ['orelia','severia']) {
      const page=await browser.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/mix-check*',r=>r.fulfill({contentType:'text/html',body:'<title>Sound check</title>'}));
      await page.goto(new URL('/mix-check?map=siversk',base).href);
      const {data,...stats}=await page.evaluate(mix,side);
      const [l,r]=stats.balance;
      console.log(side,stats);
      assert.deepEqual(errors,[]);
      assert(stats.peak>0 && stats.peak<1 && stats.tail===0);
      assert(l[0]>1.4*r[0] && r[2]>1.4*l[2],'local calls favor their speakers');
      assert(Math.abs(l[1]/r[1]-1)<.1,'check-in stays centered');
      execFileSync('ffmpeg',['-loglevel','error','-y','-f','s16le','-ar',String(stats.rate),
        '-ac','2','-i','pipe:0',path.join(output,side+'.wav')],{input:Buffer.from(data,'base64')});
      fs.writeFileSync(path.join(output,side+'.json'),JSON.stringify(stats,null,2));
      await page.close();
    }
  } finally {await browser.close();}
})();
