'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createMixer}=require('../../scripts/render_audio.cjs');
const {synthesizeSound}=require('./combatAudio.js');
const {driveLoad}=require('./vehicleAudio.js');
const {riverBed}=require('./riverAudio.js');
const {getRiverSample}=require('./mapData.js');
const {RadioChatter}=require('./radioChatter.js');
const cam={x:0,z:210,height:45,yaw:0};

test('roof and coax bursts retain independent timing and samples in a simultaneous volley',()=>{
  const audio=createMixer();
  audio.updateMovement([],'orelia',cam,true);
  const sounds=[];
  audio._play=(kind,gain,pan,delay)=>sounds.push({kind,delay});
  audio.consumeEvents([{roof:true},{coax:true},{}].map((extra,i)=>({
    type:'MUZZLE_FLASH',x:i,z:210,weaponKind:'mg',...extra
  })),[]);
  const cadence=kind=>sounds.filter(s=>s.kind===kind).slice(0,2).map(s=>s.delay)
    .reduce((a,b)=>b-a);
  assert.ok(cadence('roofMG')>.1 && cadence('coaxMG')<.09 && cadence('mg')<.08);
  for (const kind of ['coaxMG','roofMG']) {
    const pcm=synthesizeSound(kind);
    assert.ok(pcm.every(x=>Number.isFinite(x) && Math.abs(x)<1));
    assert.ok(pcm.some(x=>Math.abs(x)>.1));
    assert.notDeepEqual(pcm.slice(0,320),synthesizeSound('mg').slice(0,320));
  }
  audio.dispose();
});

test('shout pans with the friendly speaker and camera, independent of the enemy direction',()=>{
  const audio=createMixer(),pans=[];
  audio.updateMovement([],'orelia',cam,true);
  audio._speech={transmit(m,c,pan){pans.push(pan);return 1;},stop(){},dispose(){}};
  const shout=(direction,yaw)=>{
    audio.ctx.advance(audio.ctx.currentTime+2);
    audio.setListener(0,210,45,yaw);
    audio.playRadioChatter('danger',{category:'CONTACT_DIRECTION',x:-45,z:210,direction});
  };
  shout('left',0);shout('right',0);shout('right',Math.PI);
  assert.ok(pans[0]<0 && pans[0]===pans[1] && pans[2]>0);
  audio.dispose();
});

test('a broken HQ cannot answer a valid contact report',()=>{
  const radio=new RadioChatter({emitGlobal:false});
  const team={id:'orelia_3',faction:'orelia',alive:true,x:12,z:43};
  const hq={...team,id:'orelia_2',isOfficer:true,moraleState:'Routed'};
  const state={phase:'battle',units:[team,hq],playerFaction:'orelia'};
  const call={type:'CONTACT_DIRECTION',faction:team.faction,unitId:team.id,direction:'right'};
  radio.consumeEvents([call],state);
  assert.equal(radio.entries[0].checkIn,undefined);
  hq.moraleState='Stable';
  radio.advance(10);
  radio.consumeEvents([call],state);
  assert.equal(radio.entries.at(-1).checkIn,3);
});

test('a tow increases load and only audible friendly cable work produces a clank',()=>{
  const voice={chassis:{surface:{resistance:0},grade:0},speed:3};
  assert.ok(driveLoad(voice,3,false,true).load>driveLoad(voice,3,false).load);
  const audio=createMixer();
  audio.updateMovement([],'orelia',cam,true);
  const sounds=[];
  audio._play=(kind,gain)=>{if(gain>0)sounds.push(kind);};
  const hook={type:'TOW_START',x:3,z:210,faction:'orelia'};
  audio.consumeEvents([{...hook,faction:'severia'},{...hook,reason:'blocked'}]);
  assert.equal(sounds.length,0);
  audio.consumeEvents([hook]);
  assert.deepEqual(sounds,['shift','suspension']);
  audio.dispose();
});

test('a physical river stays on its bearing until the listener turns',()=>{
  const nearest=getRiverSample(0,0);
  if(!nearest) return assert.equal(riverBed(0,0,0,1),null);
  const pos=[nearest.cx+18,nearest.cz+31];
  const a=riverBed(...pos,0,1),b=riverBed(...pos,0,-1);
  assert.ok(a.pan!==0 && Math.abs(a.pan+b.pan)<.001 && a.level===b.level);
});
