const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { CommandPlan, situation } = require('./commandPlan.js');

test('undo restores projected smoke, fire discipline and the previous order for each squad', () => {
  const plan = new CommandPlan();
  const unit = {id:'one', smokeCharges:1, smokeCooldown:0, holdFire:true, waypoints:[]};
  const add = (cmd, fields = {}) => plan.add({cmd, unitIds:['one'], ...fields});
  add('ORDER_UNITS', {orderType:'ATTACK_MOVE', queue:true});
  assert.equal(plan.project(unit).hold, false, 'Queue on an idle unit starts immediately');
  plan.undo();
  add('ORDER_UNITS', {orderType:'MOVE'});
  add('ORDER_UNITS', {orderType:'ATTACK_MOVE', queue:true});
  add('POP_UNIT_SMOKE');
  assert.deepEqual(plan.project(unit), {smoke:false, hold:true, order:'ATTACK_MOVE'});
  assert.equal(plan.project({...unit, id:'two'}).smoke, true);
  plan.undo();
  plan.undo();
  assert.deepEqual(plan.project(unit), {smoke:true, hold:true, order:'MOVE'});
  add('ORDER_UNITS', {orderType:'ASSAULT'});
  assert.equal(plan.project(unit).hold, false);
  assert.equal(unit.holdFire, true);
  assert.equal(plan.drain().length, 2);
  assert.equal(plan.starts.length, 0);
  assert.equal(plan.commands.length, 0);
});

test('a mixed formation receives two instructions that undo together', () => {
  const plan = new CommandPlan();
  plan.add({cmd:'CALL_OFFMAP', strikeKind:'smoke'});
  plan.add({cmd:'ORDER_UNITS', unitIds:['one'], orderType:'GARRISON'});
  plan.add({cmd:'ORDER_UNITS', unitIds:['two'], orderType:'MOVE'}, true);
  assert.equal(plan.starts.length, 2);
  plan.undo();
  assert.deepEqual(plan.drain(), [{cmd:'CALL_OFFMAP', strikeKind:'smoke'}]);
});

test('territory and ticket drain reflect the chosen side even when the ticket leader differs', () => {
  const state = {factions:{orelia:{score:25, tickets:50}, severia:{score:20, tickets:500}}};
  assert.equal(situation(state, 'orelia').flow, 'Enemy losing tickets');
  assert.equal(situation(state, 'severia').territory, '20–25 pts');
  assert.equal(situation(state, 'severia').flow, 'Losing tickets');
  state.factions.orelia.score = 20;
  assert.equal(situation(state, 'orelia').flow, 'No ticket drain');
});

test('a live tick acknowledges only dispatched orders and preserves undo boundaries', () => {
  const plan = new CommandPlan();
  plan.add({cmd:'BOARD'});
  plan.add({cmd:'ORDER_UNITS'},true);
  const sent = plan.commands.slice();
  plan.add({cmd:'DISEMBARK'});
  plan.add({cmd:'ORDER_UNITS'},true);
  plan.add({cmd:'RALLY'});
  assert.deepEqual(plan.drain(sent.length),sent);
  assert.deepEqual(plan.starts,[0,2]);
  plan.drain(0);
  plan.undo();
  assert.deepEqual(plan.group(0),[{cmd:'DISEMBARK'},{cmd:'ORDER_UNITS'}]);
  plan.undo();
  assert.deepEqual(plan.commands,[]);
});
