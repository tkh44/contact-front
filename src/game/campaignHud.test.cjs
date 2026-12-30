'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {crossingSites, crossingStatus} = require('./campaignHud.js');
const {objectiveLabel} = require('./commandPlan.js');

test('Siversk HUD keeps the assigned crossing first and farm optional for each ruleset',()=>{
  assert.equal(crossingSites(null),null);
  assert.equal(crossingSites({chapter:3}),null);
  for (const fuel of [1,2]) {
    const old = {chapter:2,fuel};
    const relief = {...old,relief:true};
    const first = fuel===1 ? 'vl6' : 'vl1';
    assert.deepEqual(crossingSites(old),[first,fuel===1 ? 'vl4' : 'vl2','vl7']);
    assert.deepEqual(crossingSites(relief),[first,'vl3','vl7']);
    assert.equal(objectiveLabel(5,relief),'Trestle');
    const empty = {id:first,owner:'orelia',guarded:false,contested:false};
    assert.equal(crossingStatus(old,empty),'Guard');
    assert.equal(crossingStatus(relief,empty),'Secure');
    assert.equal(crossingStatus(relief,{...empty,enemyPresent:true}),'Clear');
    assert.equal(crossingStatus(relief,{...empty,contested:true}),'Clear');
    assert.equal(crossingStatus(relief,{id:'vl3',owner:'severia'}),'Relieve');
    assert.equal(crossingStatus(relief,{...empty,id:'vl7'}),'Bonus');
  }
});

test('hidden Siversk markers leave ordinary move orders alone',()=>{
  const {markObjective} = require('./objectiveOrders.js');
  const state = {phase:'battle',campaign:{chapter:2,fuel:1,relief:true},
    vls:Array.from({length:7},(_,i)=>({id:'vl'+(i+1),x:i*50,z:0,radius:20}))};
  const aim = x=>markObjective(state,{cmd:'ORDER_UNITS',orderType:'MOVE',x,z:0}).objectiveId;
  assert.equal(aim(0),undefined);
  assert.equal(aim(100),'vl3');
  assert.equal(aim(250),'vl6');
  assert.equal(aim(300),'vl7');
  delete state.campaign;
  assert.equal(aim(0),'vl1');
});
