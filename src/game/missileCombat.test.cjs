'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,repairEstimate,SIM_TICK_RATE:hz}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

function lane(opts={}, launchers=1) {
  const state=createGameState({seed:2026,autoStartBattle:true,oreliaLoadout:['otf_tank'],
    severiaLoadout:Array(launchers).fill('sga_atgm'),...opts});
  const [tank,...guns]=state.units;
  for (const [index,u] of state.units.entries()) {
    const x=index>1 ? 3 : 0,z=index?-70:70,yaw=index?0:Math.PI;
    Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:!index,hullYaw:yaw,targetFacingYaw:yaw,turretYaw:yaw});
  }
  return {state,tank,guns};
}
const smoke=tank=>({cmd:'POP_UNIT_SMOKE',faction:tank.faction,unitIds:[tank.id]});
const drive=tank=>({cmd:'ORDER_UNITS',faction:tank.faction,orderType:'FAST_MOVE',unitIds:[tank.id],x:0,z:-110});
function run(s,steps,orders=[]) {
  const events=[];
  for(let i=0;i<steps;i++) {
    stepGameState(s,i===0?orders:[]);
    for(const e of s.events) events.push({...e,tick:s.tick});
  }
  return events;
}
const launches=events=>events.filter(e=>e.type==='ATGM_LAUNCH');

test('automatic launchers reserve one shot, wait on a hit and re-engage a surviving tank',()=>{
  const {state,tank}=lane({},2);
  // Shorten the lane to exercise a clean hit rather than a long-range miss.
  tank.z=38; tank.y=getElevationAt(0,38);
  const events=run(state,hz*6);
  const shots=launches(events);
  const firstHit=events.find(e=>e.type==='HULL_DAMAGE');
  assert.equal(shots.length,2);
  assert.ok(shots[1].tick-firstHit.tick>=hz);
  assert.notEqual(shots[0].unitId,shots[1].unitId);
  assert.ok(tank.alive);
});

test('two explicitly directed teams can still fire together',()=>{
  const {state,tank,guns}=lane({},2);
  run(state,1);
  const shots=launches(run(state,3,[{cmd:'ORDER_UNITS',unitIds:guns.map(u=>u.id),
    faction:'severia',orderType:'FIRE',targetUnitId:tank.id,x:tank.x,z:tank.z}]));
  assert.equal(shots.length,2);
  assert.equal(shots[0].tick,shots[1].tick);
});

test('a second launcher can acquire another vehicle instead of duplicating the shot',()=>{
  const {state,tank}=lane({},2);
  const flank=structuredClone(tank);
  Object.assign(flank,{id:'orelia_42',x:0,z:62,y:getElevationAt(0,62)});
  state.units.push(flank);
  const shots=launches(run(state,hz*4));
  assert.deepEqual(new Set(shots.map(e=>e.targetUnitId)),new Set([tank.id,flank.id]));
});

test('a single warning identifies the threatened vehicle, then quick smoke breaks guidance',()=>{
  const {state,tank}=lane();
  const events=run(state,2*hz,[drive(tank)]);
  const alarms=events.filter(e=>e.type==='MISSILE_WARNING');
  assert.equal(alarms.length,1);
  const [alarm]=alarms;
  assert.equal(alarm.unitId,tank.id);
  assert.equal(alarm.faction,tank.faction);
  assert.ok(alarm.eta>1 && alarm.eta<2);
  assert.equal(alarm.smokeReady,true);
  assert.ok(Math.cos(alarm.bearing)<-.98);
  assert.equal(alarm.attackerId,undefined);
  assert.equal(state.projectiles[0].warned,true);
  const copy=JSON.parse(JSON.stringify(state));
  const position=tank.z;
  const after=run(state,3*hz,[smoke(tank)]);
  assert.ok(state.smokes[0].z<position);
  assert.equal(after.filter(e=>e.type==='GUIDANCE_LOST').length,1);
  assert.equal(after.filter(e=>e.type==='MISSILE_WARNING').length,0);
  assert.deepEqual(run(copy,3*hz,[smoke(tank)]),after);
  assert.equal(computeStateHash(copy),computeStateHash(state));
});

test('an unseen distant launch gives no omniscient warning, then an approaching round is detected',()=>{
  const {state,tank}=lane();
  tank.sightRange=20;
  const events=run(state,53);
  assert.equal(launches(events).length,1);
  assert.equal(events.some(e=>e.type==='MISSILE_WARNING'),false);
  assert.equal(run(state,2*hz).filter(e=>e.type==='MISSILE_WARNING').length,1);
});

test('a pinned crew cannot spend its missile on a designated contact',()=>{
  const {state,tank,guns:[gun]}=lane();
  run(state,1);
  gun.suppression=85;
  gun.moraleState='Pinned';
  const events=run(state,3,[{cmd:'ORDER_UNITS',unitIds:[gun.id],faction:'severia',
    orderType:'FIRE',targetUnitId:tank.id,x:tank.x,z:tank.z}]);
  assert.equal(launches(events).length,0);
  assert.equal(gun.atgmAmmo,gun.maxAtgmAmmo);
});

test('prior recordings keep perfect pursuit and simultaneous fire through a late screen',()=>{
  const tape=createReplayRecorder({autoStartBattle:true}).initialOpts;
  assert.equal(tape.missileVersion,2);
  const {missileVersion,...old}=tape;
  const {state,tank}=lane({ruleset:old.ruleset,combatVersion:2,garrisonVersion:2,relayVersion:2},2);
  assert.equal(state.missileVersion,1);
  const first=run(state,2*hz,[drive(tank)]);
  assert.equal(launches(first).length,2);
  assert.equal(first.some(e=>e.type==='MISSILE_WARNING'),false);
  run(state,2*hz,[smoke(tank)]);
  assert.equal(tank.immobilized,true);
  assert.equal(tank.damagedComponent,undefined);
});

test('engineers can repair a component alone above the hull repair ceiling',()=>{
  const {state,tank,guns:[crew,enemy]}=lane({oreliaLoadout:['otf_tank','otf_engineer']});
  enemy.holdFire=true;
  Object.assign(crew,{x:tank.x+4,z:tank.z,y:tank.y,holdFire:true,repairParts:3});
  tank.damagedComponent='engine';
  const hp=tank.hp;
  assert.equal(repairEstimate(crew,tank).seconds,1);
  const events=run(state,hz);
  assert.equal(crew.repairParts,0);
  assert.equal(tank.hp,hp);
  assert.equal(tank.damagedComponent,null);
  assert.equal(events.filter(e=>e.type==='COMPONENT_RESTORED' && e.component==='engine').length,1);
});
