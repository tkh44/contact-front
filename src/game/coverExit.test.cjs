const {test} = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {createGameState, stepGameState, createReplayRecorder, SIM_TICK_RATE} = require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {soloRules}=require('./soloRules.js');

function drill(battlefieldVersion=soloRules('orchard').battlefieldVersion,role="otf_rifle") {
  const opts={battlefieldVersion,autoStartBattle:true,oreliaLoadout:[role],severiaLoadout:['sga_rifle']};
  const state=createGameState(opts);
  const [a,b]=state.units;
  for (const [unit,z] of [[a,85],[b,30]]) {
    Object.assign(unit,{x:0,z,y:getElevationAt(0,z),holdFire:unit===b,spottedByOrelia:true,spottedBySeveria:true});
  }
  const order=orderType=>({cmd:'ORDER_UNITS',faction:a.faction,unitIds:[a.id],orderType,x:0,z:-50});
  return {state,a,b,order,opts};
}

test('advance stops between bursts, releases a lost contact, and preserves recorded rules',()=>{
  for (const v of [7,8]) {
    const {state,a,b,order,opts}=drill(v);
    assert.equal(createReplayRecorder(opts).initialOpts.battlefieldVersion,v);
    a.autoTargetId=b.id;
    a.weaponCooldown=.1;
    stepGameState(state,[order('ATTACK_MOVE')]);
    assert.equal(a.speed,0);
    for(let i=0;i<8;i++) {
      a.weaponCooldown=.6;
      stepGameState(state,[]);
    }
    assert.equal(a.speed===0,v===8);
    b.x=320;
    for(let i=0;i<SIM_TICK_RATE;i++) stepGameState(state,[]);
    assert.ok(a.speed>0);
  }
});

test('brief pin recovery stays down, but a fresh move is immediately actionable',()=>{
  const {state,a,order}=drill();
  a.holdFire=true;
  stepGameState(state,[order('MOVE')]);
  a.suppression=62;
  stepGameState(state,[]);
  assert.equal(a.moraleState,'Pinned');
  assert.equal(a.speed,0);
  for(let i=0;i<5;i++) {
    a.suppression=56;
    stepGameState(state,[]);
    assert.equal(a.moraleState,'Cowering');
    assert.equal(a.speed,0);
  }
  stepGameState(state,[{...order('MOVE'),x:10}]);
  assert.ok(a.speed>0);
});

test('longer carbine bursts stay in cover while a target remains engageable',()=>{
  for (const role of ['otf_engineer','otf_atgm']) {
    const {state,a,b,order}=drill(8,role);
    a.autoTargetId=b.id;
    a.weaponCooldown=.1;
    stepGameState(state,[order('ATTACK_MOVE')]);
    for(let i=0;i<45;i++) {
      a.weaponCooldown=.96;
      stepGameState(state,[]);
      assert.equal(a.speed,0,role);
    }
  }
});
