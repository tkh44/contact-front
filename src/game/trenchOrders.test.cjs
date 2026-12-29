'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,projectRoutes,computeStateHash,createReplayRecorder,stepReplayPlayback}=require('./simCore.js');
const {groundOrder}=require('./movementPreview.js');
const {EARTHWORKS,earthworkAt,earthworkPoint,traverse}=require('./earthworks.js');
const {trenchSpots,trenchAtPointer}=require('./trenchOrders.js');
const w=EARTHWORKS[2];
const at=t=>earthworkPoint(w,t,traverse(w,t));
const opts={battlefieldVersion:2,seed:2026,autoStartBattle:true,
  oreliaLoadout:['otf_scout','otf_rifle','otf_rifle','otf_tank'],severiaLoadout:['sga_scout']};
const order=(state,group,p,extra={})=>groundOrder(state,{cmd:'ORDER_UNITS',orderType:'MOVE',
  faction:'orelia',unitIds:group.map(u=>u.id),...p,...extra});

test('an explicit right-click on the parapet orders occupation without extending cover',()=>{
  const state=createGameState(opts), [team,,,tank]=state.units;
  const lip=earthworkPoint(w,0,2.35);
  assert.equal(earthworkAt(lip.x,lip.z,state),null);
  assert.equal(order(state,[team],lip).trenchId,w.id);
  for (const extra of [{targetUnitId:'severia_1'},{buildingId:'b'},{orderType:'ATTACK_MOVE'}])
    assert.equal(order(state,[team],lip,extra).trenchId,undefined);
  assert.equal(order(state,[team,tank],lip).trenchId,undefined);
  assert.equal(trenchAtPointer({...state,battlefieldVersion:1},lip),null);
  const crater=EARTHWORKS.find(w=>w.kind==='crater');
  assert.equal(trenchAtPointer(state,crater),null);
});

test('scouts advance through each traverse in cover and leave it on a normal move',()=>{
  const state=createGameState(opts), [team]=state.units;
  Object.assign(team,{x:26,z:99});
  const first=order(state,[team],at(-10));
  stepGameState(state,[first]);
  while(team.waypoints.length && state.tick<320) stepGameState(state);
  assert.equal(team.waypoints.length,0);
  const move=order(state,[team],at(10),{facingYaw:1.25});
  const preview=projectRoutes(state,[move]).get(team.id);
  assert.ok(preview.length>=8);
  stepGameState(state,[move]);
  while (team.waypoints.length && state.tick<800) {
    assert.equal(earthworkAt(team.x,team.z,state),w);
    assert.ok(team.soldiers.every(s=>s.coverKind==='trench' && earthworkAt(s.worldX,s.worldZ,state)===w));
    stepGameState(state);
  }
  assert.equal(team.waypoints.length,0);
  assert.equal(team.x,preview.at(-1).x);
  assert.equal(team.targetFacingYaw,1.25);
  assert.ok(team.cover>=.78);
  stepGameState(state,[order(state,[team],{x:35,z:110})]);
  while(team.waypoints.length && state.tick<1200) stepGameState(state);
  assert.ok(team.soldiers.every(s=>s.coverKind!=='trench'));
});

test('friendly reservations exclude overlaps, hostile teams never change the preview',()=>{
  const state=createGameState(opts), [scout,rifle,other,,enemy]=state.units;
  const cmd=order(state,[scout,rifle],at(-10));
  const before=projectRoutes(state,[cmd]);
  Object.assign(enemy,at(4));
  assert.deepEqual(projectRoutes(state,[cmd]),before);
  const all=[scout,rifle].flatMap(u=>trenchSpots(w,before.get(u.id).at(-1),u.soldiers.length));
  for (const p of all) for (const q of all) if (p!==q) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>1.3);
  stepGameState(state,[cmd,order(state,[other],at(0))]);
  assert.ok(state.events.some(e=>e.reason==='TRENCH_FULL' && e.unitId===other.id));
  assert.equal(other.waypoints.length,0);
});

test('queued trench entry and traverse replay deterministically',()=>{
  const state=createGameState(opts), [team]=state.units;
  const commands=[order(state,[team],at(-8)),order(state,[team],at(9),{queue:true})];
  const recorder=createReplayRecorder(opts);recorder.record(1,commands);
  stepGameState(state,commands);
  while(state.tick<5600 && team.waypoints.length && !state.done) stepGameState(state);
  const replay=stepReplayPlayback(recorder.toJSON(),state.tick);
  assert.equal(computeStateHash(replay),computeStateHash(state));
  assert.equal(earthworkAt(team.x,team.z,state),w);
  assert.ok(team.x>w.x+7);
});
