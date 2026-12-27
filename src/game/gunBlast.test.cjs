'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,fireSolution}=require('./simCore.js');
const {crewPanel}=require('./crewPanel.js');
const {unitLabel}=require('./unitPlates.js');

function pit(options={}) {
  const state=createGameState({seed:2855186821,autoStartBattle:true,...options});
  const gun=state.units.find(u=>u.variant==='at_gun');
  const tube=state.units.find(u=>u.typeId==='otf_mortar_medium');
  state.units=[gun,tube];
  gun.holdFire=tube.holdFire=true;
  gun.weaponYaw=gun.hullYaw=gun.targetFacingYaw=-.84;
  return {state,gun,tube};
}

function hit({state,tube},x,z,typeId=tube.typeId,smoke=false) {
  state.projectiles.push({kind:'mortar',typeId,faction:tube.faction,attackerId:tube.id,
    ttl:1,durationTicks:1,radius:15,aimX:x,aimZ:z,startX:tube.x,startY:0,startZ:tube.z,arc:40,endY:0,smoke});
  stepGameState(state);
}

// Two observed salvos into T5, preserving the interval between impacts.
// Isolate the gun so other orders, rifle hits and reserve rolls cannot affect it.
function salvos(options) {
  const target=pit(options);
  const {state,gun}=target;
  const rounds=new Map([[1,[172.523,-12.420]],[109,[167.518,-7.336]],
    [1240,[175.401,-13.826]],[1348,[166.964,-7.931]]]);
  const events=[];
  for (let tick=1; tick<=1349; tick++) {
    if(rounds.has(tick)) hit(target,...rounds.get(tick));
    else stepGameState(state);
    events.push(...state.events);
  }
  return {gun,events,state};
}

test('repeated near bursts pin the T5 crew and knock out the gun without deleting survivors',()=>{
  const {gun,events,state}=salvos();
  assert.ok(events.some(e=>e.type==='MORALE_CHANGE' && e.unitId===gun.id && e.moraleState==='Pinned'));
  assert.equal(events.filter(e=>e.type==='GUN_ABANDONED').length,1);
  assert.equal(gun.gunIntegrity,0);
  assert.equal(gun.abandoned,true);
  assert.ok(gun.aliveCount>0 && gun.aliveCount<4);
  assert.equal(fireSolution(state,gun,{x:0,z:0}).reason,'CREW_ABANDONED');
  assert.equal(unitLabel(gun),'Gun crew');
  assert.match(crewPanel(state,gun),/Gun knocked out/);
  assert.equal(computeStateHash(state),computeStateHash(salvos().state));
});

test('earlier recordings retain the old single-casualty draw and undamaged gun',()=>{
  const opts=createReplayRecorder({autoStartBattle:true,seed:2855186821}).initialOpts;
  assert.equal(opts.gunBlastVersion,2);
  delete opts.gunBlastVersion;
  const {gun,state}=salvos(opts);
  assert.equal(state.gunBlastVersion,1);
  assert.equal(gun.gunIntegrity,undefined);
  assert.equal(gun.aliveCount,4);
  assert.equal(gun.abandoned,false);
  assert.ok(Math.abs(gun.hp-354.7)<.1);
});

test('smoke and fragments outside the core do not damage the weapon',()=>{
  const target=pit(),{gun}=target;
  hit(target,169,-10,'otf_mortar_medium',true);
  assert.equal(gun.hp,400);
  hit(target,177,-10);
  assert.equal(gun.gunIntegrity,undefined);
  assert.ok(gun.hp<400 && gun.hp>380);
});

test('light hits accumulate, integrity affects the replay hash, and a direct medium hit disables a fresh gun',()=>{
  const target=pit(),{gun,state}=target;
  hit(target,169,-10,'otf_mortar_light');
  assert.equal(gun.gunIntegrity,40);
  assert.match(crewPanel(state,gun),/Gun 40%/);
  const hash=computeStateHash(state);
  gun.gunIntegrity++;
  assert.notEqual(hash,computeStateHash(state));
  gun.gunIntegrity--;
  hit(target,169,-10,'otf_mortar_light');
  assert.equal(gun.gunIntegrity,0);
  const medium=pit();
  hit(medium,169,-10);
  assert.equal(medium.gun.gunIntegrity,0);
  assert.ok(medium.gun.aliveCount>0);
});

test('off-map HE can disable a friendly gun and does not credit friendly casualties as kills',()=>{
  const {state,gun}=pit();
  state.pendingStrikes.push({strikeKind:'he',faction:gun.faction,x:gun.x,z:gun.z,
    caliberMm:120,scatter:0,radius:22,shellsLeft:1,nextShellTick:1});
  stepGameState(state);
  assert.equal(gun.gunIntegrity,0);
  assert.equal(state.factions[gun.faction].stats.killsInfantry,0);
  assert.ok(gun.aliveCount<4);
});
