'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,computeStateHash,stepGameState,createReplayRecorder,
  stepReplayPlayback,SIM_TICK_RATE:hz}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');
const {getElevationAt,isWaterAt}=require('./mapData.js');

const plan=s=>computeAiCommands(s,'severia');
const pair=s=>plan(s).filter(c=>c.aiObjectiveId);
const scoutOrder=s=>plan(s).find(c=>c.orderType==='SNEAK');
const opts=fuel=>({seed:2028,autoStartBattle:true,campaign:{chapter:2,fuel}});
function place(u,x,z) {
  Object.assign(u,{x,z,y:getElevationAt(x,z)});
}
function setup(fuel,side) {
  const s=createGameState(opts(fuel));
  s.tick=1833;
  s.timeSec=s.tick/hz;
  const x=fuel===1 ? -312 : 0;
  const find=type=>s.units.find(u=>u.typeId===type);
  place(find('sga_tank'),x+7,-111);
  place(find('sga_rifle'),x-18,-113);
  place(find('sga_scout'),x+side*12,-119);
  for (const [i,u] of s.units.slice(0,2).entries()){
    place(u,x+side*(18+i*4),48);
    u.spottedBySeveria=true;
    u.lastKnownPos.severia={x:u.x,z:u.z,tick:s.tick-33};
  }
  return {s,x};
}

for (const fuel of [1,2]) {
  const goal=fuel===1?'vl6':'vl2';
  test(goal+' confirmed pressure shifts both infantry cover and armored support',()=>{
    for (const side of [-1,1]) {
      const {s,x}=setup(fuel,side);
      const hash=computeStateHash(s);
      const orders=pair(s);
      assert.equal(hash,computeStateHash(s));
      assert.equal(orders.length,2);
      assert.equal(orders[0].aiObjectiveId,goal);
      assert.equal(Math.sign(orders[0].x-x),side);
      assert.ok(orders[1].z<=orders[0].z-18);
      assert.ok(orders.every(o=>o.z<0 && !isWaterAt(o.x,o.z)));
      const units=orders.map(o=>s.units.find(u=>u.id===o.unitIds[0]));
      assert.deepEqual(units.map(u=>!!u.isVehicle),[false,true]);
      stepGameState(s,orders);
      assert.ok(units.every(u=>u.waypoints.length));
      assert.equal(s.events.find(e=>e.type==='AI_REGROUP_COUNTERATTACK').unitIds.length,2);
    }
  });
  test(goal+' a fading sighting only sends a scout to cover and never tracks hidden movement',()=>{
    const {s}=setup(fuel,1);
    const contacts=s.units.slice(0,2);
    for (const u of contacts) u.spottedBySeveria=false;
    const old=plan(s);
    assert.ok(scoutOrder(s));
    assert.equal(pair(s).length,0);
    assert.ok(!old.some(o=>o.targetUnitId || o.strikeKind==='he'));
    for (const u of contacts) {
      place(u,180,-110);
      u.waypoints=[{x:120,z:-20}];
      u.alive=false;
    }
    assert.deepEqual(plan(s),old);
    for (const u of contacts) u.lastKnownPos.severia.tick=s.tick-4*hz;
    assert.equal(scoutOrder(s),undefined);
  });
  test(goal+' a lone sighting cannot retask an idle mixed reserve or cancel a queued maneuver',()=>{
    const {s}=setup(fuel,1);
    s.units[1].spottedBySeveria=false;
    assert.equal(pair(s).length,0);
    s.units[1].spottedBySeveria=true;
    s.units.find(u=>u.typeId==='sga_tank').waypoints.push({x:75,z:-88},{x:55,z:-131});
    assert.equal(pair(s).length,0);
  });
}

test('campaign decisions ignore pending enemy strikes but still avoid duplicating friendly ones',()=>{
  const {s}=setup(2,1);
  const normal=plan(s);
  const strike=normal.find(c=>c.strikeKind==='he');
  assert.ok(strike);
  s.pendingStrikes.push({...strike,faction:'orelia'});
  assert.deepEqual(plan(s),normal);
  s.pendingStrikes.push({...strike});
  assert.ok(!plan(s).some(c=>c.strikeKind==='he'));
});

test('a live foot-route patrol responds in formation and playback reproduces the battle',()=>{
  const initial=opts(1),s=createGameState(initial),rec=createReplayRecorder(initial);
  let used=false;
  for (let i=0;i<70*hz && !s.done;i++) {
    const orders=[...computeAiCommands(s,'orelia'),...plan(s)];
    if (orders.filter(c=>c.aiObjectiveId==='vl6').length===2) used=true;
    rec.record(s.tick+1,orders);
    stepGameState(s,orders);
  }
  assert.ok(used);
  const replay=JSON.parse(JSON.stringify(rec.finalize(s)));
  assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),replay.finalHash);
});
