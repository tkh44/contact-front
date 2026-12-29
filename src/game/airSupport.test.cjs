'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,
  computeStateHash,SIM_TICK_RATE:hz}=require('./simCore.js');
const {airPlan,gunPoint}=require('./airSupport.js');
const {MAP_BOUNDS}=require('./mapData.js');

const options={
  seed:2026,battlefieldVersion:3,autoStartBattle:true,
  oreliaLoadout:['otf_rifle','otf_mortar_he','otf_mortar_smoke'],
  severiaLoadout:['sga_rifle','sga_mortar_he','sga_mortar_smoke']
};
function call(faction,{x,z},flight,axis=0,strikeKind='he') {
  return {cmd:'CALL_OFFMAP',faction,strikeKind,x,z,flight,axis};
}
function advance(state,end) {
  const hits=[];
  while (state.tick<end && !state.done) {
    stepGameState(state,[]);
    for (const e of state.events) if (e.type==='EXPLOSION') hits.push({...e,tick:state.tick});
  }
  assert.equal(state.tick,end);
  return hits;
}

test('legacy calls retain the original mortar timing and battle hashes, even with extra flight fields',()=>{
  // Reference: Siversk at 289c2ce, seed 2026, same call without flight/axis.
  for (const [battlefieldVersion,hash] of [[1,'0x8BBA757C'],[2,'0xDE3C23A1']]) {
    const state=createGameState({...options,battlefieldVersion});
    stepGameState(state,[call('orelia',state.units[1],'strafe',2)]);
    assert.equal(state.pendingStrikes[0].flight,undefined);
    assert.deepEqual(advance(state,240).map(e=>e.tick),[102,127,154,179,200]);
    assert.equal(computeStateHash(state),hash);
  }
});

test('both flight types share charges and cooldown, while smoke remains independent',()=>{
  const state=createGameState(options);
  const a=state.offmap.severia,b=state.offmap.orelia;
  const jet=call('severia',state.units[0],'jet');
  const guns={...jet,flight:'strafe'};
  const smoke={...guns,strikeKind:'smoke'};
  assert.deepEqual([a.he,a.smoke,b.he,b.smoke],[2,3,3,3]);
  stepGameState(state,[guns,jet,smoke,smoke]);
  assert.deepEqual([a.he,a.smoke,b.he,b.smoke],[1,2,3,3]);
  assert.deepEqual(state.pendingStrikes.map(s=>s.flight),['strafe',undefined]);
  assert.deepEqual(state.events.filter(e=>e.type==='OFFMAP_CALLED').map(e=>e.caliberMm),[30,120]);
  advance(state,4*hz+1);
  assert.ok(state.smokes.length>0 && a.heCooldown>0 && !a.smokeCooldown);
  stepGameState(state,[jet,smoke]);
  assert.deepEqual([a.he,a.smoke],[1,1]);
  advance(state,6*hz+1);
  stepGameState(state,[jet]);
  assert.equal(a.he,0);
  assert.equal(state.pendingStrikes.at(-1).flight,'jet');
  advance(state,13*hz);
  stepGameState(state,[guns,jet]);
  assert.equal(a.he,0);
  assert.deepEqual(state.pendingStrikes,[]);
});

for (const [side,arrival,count,caliber,radius] of [['orelia',102,5,82,15],['severia',126,4,120,22]]) {
  test(side+' default HE calls a jet with the original blast footprint and a compact impact sequence',()=>{
    const state=createGameState(options);
    const target=state.units.find(u=>u.faction!==side);
    const {x,z}=target;
    stepGameState(state,[call(side,target)]);
    const [strike]=state.pendingStrikes;
    assert.equal(strike.flight,'jet');
    assert.equal(strike.impactTick,arrival);
    const hits=advance(state,arrival+74);
    assert.equal(hits.length,count);
    hits.forEach((e,i)=>{
      assert.deepEqual([e.tick,e.flight,e.caliberMm,e.radius],[arrival+i*10,'jet',caliber,radius]);
      assert.ok(Math.hypot(e.x-x,e.z-z)<=16);
    });
    assert.ok(target.hp<target.maxHp && target.suppression>0);
    assert.equal(state.craters.length,count);
    assert.equal(state.pendingStrikes[0].shellsLeft,0);
    assert.deepEqual(advance(state,arrival+75),[]);
    assert.deepEqual(state.pendingStrikes,[]);
  });
}

test('a rotated gun run walks 48 m across the target, damages and suppresses without shell craters',()=>{
  const state=createGameState(options);
  const target=state.units[1],{x,z}=target;
  stepGameState(state,[call('orelia',target,'strafe',2)]);
  const hits=advance(state,176);
  assert.equal(hits.length,13);
  hits.forEach((e,i)=>{
    assert.deepEqual([e.tick,e.kind,e.radius,e.caliberMm],[102+3*i,'strafe',6,30]);
    assert.ok(Math.hypot(e.x-(x-24+i*4),e.z-z)<=1.6);
  });
  assert.equal(state.craters.length,0);
  assert.ok(target.hp<target.maxHp && target.suppression>0);
  assert.equal(state.units[0].hp,state.units[0].maxHp);
  assert.equal(state.pendingStrikes[0].shellsLeft,0);
  advance(state,177);
  assert.deepEqual(state.pendingStrikes,[]);
});

test('all eight axes keep the full gun run and its scatter and blast radius inside map edges',()=>{
  const {minX,maxX,minZ,maxZ}=MAP_BOUNDS;
  for (const x of [minX,maxX]) for (const z of [minZ,maxZ]) for (let axis=0;axis<8;axis++) {
    const a=airPlan('orelia',x,z,true,axis),b=airPlan('severia',x,z,true,axis);
    const start=gunPoint(a,0),end=gunPoint(a,12);
    assert.ok(Math.abs(Math.hypot(start.x-end.x,start.z-end.z)-48)<1e-8);
    assert.ok(Math.hypot(a.dx+b.dx,a.dz+b.dz)<1e-8);
    for (const p of [start,end]) {
      assert.ok(p.x>=minX+7.6 && p.x<=maxX-7.6 && p.z>=minZ+7.6 && p.z<=maxZ-7.6);
    }
  }
});

test('replay restores overlapping flights mid-run, resumes their exact impacts and rewinds',()=>{
  const state=createGameState(options),rec=createReplayRecorder(options);
  const commands=[call('orelia',state.units[1],'strafe',3),call('severia',state.units[0],'jet')];
  rec.record(1,commands);
  stepGameState(state,commands);
  advance(state,129);
  const hash=computeStateHash(state),pending=structuredClone(state.pendingStrikes);
  assert.deepEqual(pending.map(s=>s.shellsLeft),[3,3]);
  const hits=advance(state,240);
  const tape=JSON.parse(JSON.stringify(rec.finalize(state)));
  const mid=stepReplayPlayback(tape,129);
  assert.deepEqual(mid.pendingStrikes,pending);
  assert.equal(computeStateHash(mid),hash);
  mid.pendingStrikes[0].axis++;
  assert.notEqual(computeStateHash(mid),hash);
  mid.pendingStrikes[0].axis--;
  assert.deepEqual(advance(mid,240),hits);
  assert.equal(computeStateHash(mid),tape.finalHash);
  const rewind=stepReplayPlayback(tape,129,mid);
  assert.deepEqual(rewind.pendingStrikes,pending);
  assert.equal(computeStateHash(stepReplayPlayback(tape,240,rewind)),tape.finalHash);
});
