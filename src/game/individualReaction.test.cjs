'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,stepReplayPlayback,createReplayRecorder}=require('./simCore.js');
const {updateIndividualReactions}=require('./individualReaction.js');
const {updateSquadMicroCover}=require('./microCover.js');
const {incomingFire}=require('./incomingFire.js');
const options={autoStartBattle:true,battlefieldVersion:1,seed:2026,
  oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_support']};

function exposed() {
  const state=createGameState(options);
  const [u]=state.units;
  state.units=[u];
  state.props=[];
  state.forests=[];
  state.buildings=[];
  u.soldiers=u.soldiers.slice(0,4);
  Object.assign(u,{aliveCount:4,hullYaw:Math.PI,x:230,z:245,microCoverCache:null,speed:0});
  updateSquadMicroCover(state,u);
  const exposed=u.soldiers[3];
  assert.ok(u.soldiers.every(s=>!s.inMicroCover));
  const x=exposed.worldX,z=exposed.worldZ;
  // A new sandbag station beside the exposed rifleman, beyond his
  // neighbour. The squad leader must not move the whole line to take it.
  state.props.push({kind:'sandbags',x:x-2,z:z-2.5,radius:1,cover:.66});
  state.tick=3;
  incomingFire(state,u,{faction:'severia',x:230,z:145},18,{x,z});
  return {state,u,exposed};
}

test('exposed soldiers move under their own power and shelter starts on arrival',()=>{
  const {state,u,exposed:s}=exposed();
  const watch=u.soldiers[0],initial=[watch.worldX,watch.worldZ];
  let steps=0;
  for(let i=0;i<45;i++) {
    const x=s.worldX,z=s.worldZ;
    updateSquadMicroCover(state,u);
    updateIndividualReactions(state,u);
    const d=Math.hypot(s.worldX-x,s.worldZ-z);
    assert.ok(d<=.075001);
    if(d>0) steps++;
    if(s.reaction==='shelter') {
      assert.equal(s.animStance,'crawl');
      assert.ok(!s.inMicroCover);
    }
    assert.equal(watch.reaction,'watch');
    assert.deepEqual([watch.worldX,watch.worldZ],initial);
    state.tick++;
  }
  // After the shock passes, the unhurt file spreads its watch again.
  assert.ok(u.soldiers.some(o=>o.coverYaw!==watch.coverYaw));
  assert.ok(steps>=10);
  assert.equal(s.inMicroCover,true);
  assert.equal(s.coverKind,'sandbag');
  assert.equal(s.coverQuality,'high');
  state.tick=94;
  updateSquadMicroCover(state,u);
  updateIndividualReactions(state,u);
  assert.ok(u.soldiers.every(o=>!o.reaction && !o.shelter));
});

test('reactions never drag crew members, passengers, marching troops or garrisons out of station',()=>{
  for(const lock of [{speed:3},{carrierId:'a'},{boardTargetId:'a'},{garrisonBuildingId:'shed'},
    {crewWeapon:'mg'},{crewWeapon:'mortar'},{crewWeapon:'gun'},{moraleState:'Routed'}]) {
    const {state,u,exposed:s}=exposed();
    const original=[s.worldX,s.worldZ];
    Object.assign(u,lock);
    updateIndividualReactions(state,u);
    assert.ok(!s.reaction);
    assert.deepEqual([s.worldX,s.worldZ],original);
  }
});

test('actual opposing bursts call left and right even after automatic weapons track their target',()=>{
  for(const battlefieldVersion of [undefined,1]) {
    const state=createGameState({...options,battlefieldVersion});
    for(const [i,u] of state.units.entries())Object.assign(u,
      {x:70+i*53,z:225,hullYaw:Math.PI,targetFacingYaw:Math.PI,microCoverCache:null});
    const calls=[];
    let independent=false,returned=false;
    for(let i=0;i<125;i++) {
      stepGameState(state,[]);
      const [team]=state.units;
      if(team.soldiers.some(s=>s.reaction==='duck') && team.soldiers.some(s=>s.reaction==='watch')) {
        independent=true;
        for(const e of state.events) if(e.type==='MUZZLE_FLASH' && e.unitId===team.id) {
          assert.equal(team.soldiers[e.soldierIndex].reaction,'watch');
          returned=true;
        }
      }
      for(const e of state.events) if(e.type==='CONTACT_DIRECTION') calls.push([e.faction,e.direction]);
    }
    assert.deepEqual(calls,battlefieldVersion?[['severia','left'],['orelia','right']]:[]);
    assert.equal(independent,!!battlefieldVersion);
    assert.equal(returned,!!battlefieldVersion);
  }
});

test('live contact on the Siversk approach replays exactly from the command tape',()=>{
  const state=createGameState(options);
  const tape=createReplayRecorder(options);
  const orders=state.units.map(u=>({cmd:'ORDER_UNITS',faction:u.faction,orderType:'ATTACK_MOVE',
    unitIds:[u.id],x:0,z:0}));
  tape.record(1,orders);
  for(let i=0;i<1900;i++) stepGameState(state,i===0?orders:[]);
  assert.ok(state.units.every(u=>u.incomingFire));
  const replay=JSON.parse(JSON.stringify(tape.finalize(state)));
  assert.equal(replay.initialOpts.battlefieldVersion,1);
  const restored=stepReplayPlayback(replay,state.tick);
  assert.equal(computeStateHash(restored),computeStateHash(state));
  assert.deepEqual(restored.units.map(u=>u.incomingFire),state.units.map(u=>u.incomingFire));
});
