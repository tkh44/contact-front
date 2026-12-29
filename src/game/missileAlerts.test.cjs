'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { missileThreat, missileSmokeHint, drawMissileWarnings } = require('./missileAlerts.js');
const { createMixer } = require('../../scripts/render_audio.cjs');
const side = 'orelia';
const target = {id:'t', alive:true, isVehicle:true, faction:side, x:0, y:2, z:0, smokeCharges:2, smokeCooldown:0};
const missile = {id:'p', attackerId:'g', targetUnitId:'t', kind:'atgm', faction:'severia',
  x:0, y:3.5, z:-105, vx:0, vz:70, speed:70, warned:true};

test('only a warned vehicle crew sees a missile, never rockets, shells or enemy warnings',()=>{
  for (const patch of [{warned:false}, {kind:'gun'}, {kind:'rocket'}, {targetUnitId:'other'}, {faction:side}]) {
    assert.equal(missileThreat([{...missile,...patch}],target,side),null);
  }
  assert.equal(missileThreat([missile],target,'severia'),null);
  assert.equal(missileThreat([missile],{...target,alive:false},side),null);
  assert.equal(missileThreat([missile],{...target,isVehicle:false},side),null);
});

test('nearest inbound threat wins over coasting rounds, with map bearing and live flight time',()=>{
  const p = {...missile,id:'east',x:35,z:0};
  const lost = {...missile,guidanceLost:true};
  for (const other of [missile,lost]) {
    const threat = missileThreat([other,p],target,side);
    assert.equal(threat.bearing,'E');
    assert.equal(threat.time,'0.5s');
    assert.equal(threat.id,'east');
  }
  assert.deepEqual(missileThreat([lost],target,side),{id:'p',lost:true});
  const restored = missileThreat([missile],target,side);
  assert.equal(restored.bearing,'N');
  assert.equal(restored.time,'1.5s');
  assert.equal(missileThreat([{...missile,x:-105}],target,side).bearing,'NW');
});

test('G is reserved for a selected, ready vehicle with no pending smoke order',()=>{
  const pending = [{cmd:'POP_UNIT_SMOKE',unitIds:['t']}];
  assert.equal(missileSmokeHint(target,[],true,false),'G smoke');
  assert.equal(missileSmokeHint(target,[],false,false),'Select for smoke');
  assert.equal(missileSmokeHint(target,pending,true,false),'Smoke queued');
  assert.equal(missileSmokeHint(target,[],true,true),'');
  assert.equal(missileSmokeHint({...target,smokeCharges:0},[],true,false),'No smoke');
  assert.equal(missileSmokeHint({...target,smokeCooldown:1.2},[],true,false),'Smoke in 2s');
});

test('direction is projected next to the hull, rotates with the camera and vanishes on loss',()=>{
  const state = {phase:'battle',units:[target],projectiles:[{...missile}]};
  const root = {visible:true,position:target};
  const view = {playerFaction:side,selectedUnitIds:new Set(['t']),_unitRecords:new Map([['t',{root}]]),
    worldToScreen:(x,y,z)=>({x:200-z,y:200+x,visible:true})};
  const tags=[],rotations=[];
  const ctx = new Proxy({rotate:yaw=>rotations.push(yaw)}, {get:(obj,k)=>obj[k] || (()=>{})});
  drawMissileWarnings(view,ctx,state,tags,400,400);
  assert.deepEqual(rotations,[0]);
  assert.equal(tags[0].label,'MISSILE · N · 1.5s · G SMOKE');
  state.projectiles[0].guidanceLost=true;
  drawMissileWarnings(view,ctx,state,tags,400,400);
  assert.equal(tags[1].label,'MISSILE · TRACK LOST');
  assert.deepEqual(rotations,[0]);
  root.visible=false;
  drawMissileWarnings(view,ctx,state,tags,400,400);
  assert.equal(tags.length,2);
});

test('a hidden launch shows no flash, trail or projectile even with a warning',async()=>{
  const { BattleRenderer } = require('./battleRenderer.js');
  const { Group } = await import('three');
  const gun = {root:{visible:false},unitData:{id:'g',alive:true,entranceContact:true,faction:'severia',spottedByOrelia:false}};
  const r=Object.assign(Object.create(BattleRenderer.prototype),{
    playerFaction:side, vfxGroup:new Group(), _unitRecords:new Map([['g',gun]]),
    _projectileRecords:new Map(), _consumedEvents:new WeakSet()
  });
  r._initVfxShaders();
  const puffs=[];
  r._spawnContrailPuff=point=>puffs.push(point.z);
  r._spawnMuzzleStarburst=()=>assert.fail('hidden launcher flashed');
  const launch = {type:'ATGM_LAUNCH', unitId:'g', faction:'severia', projectileId:'p'};
  const p = {...missile};
  const state = {projectiles:[p]};
  r.consumeEvents([launch]);
  r._syncLiveProjectiles(state);
  assert.equal(r.vfxGroup.children.length,0);
  gun.root.visible=true;
  r.consumeEvents([{...launch}]); // root visibility can lag spotting by a frame
  r._syncLiveProjectiles(state);
  assert.equal(r.vfxGroup.children.length,0);
  gun.unitData.spottedByOrelia=true;
  r._syncLiveProjectiles(state);
  p.z+=6;
  r._syncLiveProjectiles(state);
  assert.equal(r.vfxGroup.children.length,1);
  assert.deepEqual(puffs,[-103.5,-102,-100.5,-99]);
  r._syncLiveProjectiles(state);
  assert.equal(puffs.length,4,'pause does not emit more smoke');
  gun.root.visible=false;
  r._syncLiveProjectiles(state);
  assert.equal(r.vfxGroup.children.length,0);
});

test('crew alarm is private, directional and rate limited, loss uses a quieter single cue',()=>{
  const a=createMixer(), sounds=[];
  a.updateMovement([target,{...target,id:'enemy',faction:'severia',spottedByOrelia:true}],side,{x:0,z:0,height:60,yaw:0},true);
  a._play=(kind,level,pan,delay)=>sounds.push({kind,level,pan,delay});
  const e={type:'MISSILE_WARNING',unitId:'t',faction:side,bearing:Math.PI/2};
  a.consumeEvents([{...e,faction:'severia',unitId:'enemy'}]);
  assert.equal(sounds.length,0);
  a.consumeEvents([e,{...e}]);
  assert.deepEqual(sounds.map(s=>s.kind),['alert','alert']);
  assert.ok(sounds[0].pan>0 && sounds[1].delay>0);
  a.consumeEvents([{...e,type:'GUIDANCE_LOST'}]);
  assert.equal(sounds.length,3);
  assert.ok(sounds[2].level<sounds[0].level);
});

test('hull warning supersedes only the corresponding incoming label, never the chart',()=>{
  const { drawEngagements } = require('./fieldMap.js');
  const foe={id:'g',x:0,z:-145,faction:'severia',alive:true,modelKey:'atgm',
    spottedByOrelia:true,autoTargetId:target.id,firingRevealTicks:6};
  const state={units:[target,foe],projectiles:[missile]};
  const ctx=new Proxy({}, {get:()=>()=>{}});
  const tags=[];
  const project=u=>({x:100,y:u.z+100,visible:true});
  const draw=chart=>drawEngagements(ctx,state,[target],project,(p,text)=>tags.push(text),200,200,chart);
  draw(false);
  assert.equal(tags.length,0);
  draw(true);
  assert.match(tags[0],/INCOMING/);
  state.projectiles=[];
  draw(false);
  assert.match(tags[1],/INCOMING/);
});

test('AT gun, light rocket and sustained guided launch have distinct reports',()=>{
  const a=createMixer(), sounds=[];
  a.updateMovement([target],side,{x:0,z:0,height:60,yaw:0},true);
  a._report=kind=>sounds.push(kind);
  const event={unitId:'t',faction:side};
  a.consumeEvents([{...event,type:'CREW_FIRE',weapon:'gun'}]);
  a.consumeEvents([{...event,type:'MUZZLE_FLASH',weaponKind:'atgm'}]);
  a.consumeEvents([{...event,type:'ATGM_LAUNCH'}]);
  // The guided voice now contains its own exhaust tail. A separate
  // smoke layer would play the tail twice and spend another voice.
  assert.deepEqual(sounds,['fieldgun','rocket','guided']);
  const {synthesizeSound}=require('./combatAudio.js');
  assert.ok(synthesizeSound(sounds[2]).length > 1.5*synthesizeSound(sounds[1]).length);
});
