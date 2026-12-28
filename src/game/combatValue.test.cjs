const test = require('node:test');
const assert = require('node:assert/strict');
const {lane,optics,packages}=require('../../scripts/combat_trials.cjs');
const {AREA_FIRE_SECONDS,getUnitDefinition,createReplayRecorder,SIM_TICK_RATE}=require('./simCore.js');

test('deliberate rifle fire buys a pin in one mission against occupied cover without an instant rout',()=>{
  for(const seed of [2026,9945,17864,25783]) for(const side of ['orelia','severia']){
    for(const terrain of ['trench','flat']){
      const focused=lane(seed,side,terrain,'area');
      const direct=lane(seed,side,terrain,'direct');
      assert.ok(focused.pin>6 && focused.pin<AREA_FIRE_SECONDS);
      assert.ok(focused.firstMissionPeak<86);
      assert.ok(focused.damage<direct.damage && focused.losses===0);
      assert.deepEqual(direct,lane(seed,side,terrain,'direct',{ruleset:3,mortarVersion:2}));
    }
    assert.deepEqual(lane(seed,side,'open','area'),lane(seed,side,'open','area',{ruleset:3,mortarVersion:2}));
  }
});

test('old saves and re-recorded battles preserve the pressure of their original fire orders',()=>{
  const fresh=createReplayRecorder({}).toJSON().initialOpts;
  const resumed=createReplayRecorder({ruleset:3}).toJSON().initialOpts;
  assert.equal(fresh.combatVersion,2);
  assert.equal(resumed.combatVersion,1);
  assert.equal(lane(2026,'orelia','trench','area',resumed).pin,null);
  assert.ok(lane(2026,'orelia','trench','area',fresh).pin<AREA_FIRE_SECONDS);
});

test('tank comparison replaces exactly 340 points in each roster',()=>{
  for(const list of Object.values(packages))
    assert.equal(list.reduce((total,id)=>total+getUnitDefinition(id).cost,0),340);
});

test('offline optics trial isolates a temporary spotting loss from the existing four-second stun',()=>{
  const solo=optics(180);
  assert.ok(solo.seenBefore && solo.seenAfter && solo.arc==='direct');
  assert.ok(solo.afterStun>=6*SIM_TICK_RATE);
  for(const control of [optics(120),optics(180,true),optics(180,false,5)]){
    assert.ok(control.seenBefore && control.seenAfter);
    assert.equal(control.blindTicks,0);
  }
});
