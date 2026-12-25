'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const { createGameState, stepGameState } = require('./simCore.js');
const { openingOrders } = require('./openingOrders.js');

test('Gorge Breach keeps both assault teams and the officer off the tank approach', () => {
  const state = createGameState({ seed: 2026, autoStartBattle: true });
  const orders = openingOrders(state, 'orelia', 'gorge_breach', [], new Set());
  const route = unit => orders.filter(c => c.unitIds.includes(unit.id));
  const engineer = state.units.find(u => u.typeId === 'otf_engineer');
  assert.equal(route(engineer).at(-1).objectiveId, 'vl1');

  const foot = state.units.filter(u => u.typeId === 'otf_command' || u.typeId === 'otf_breach');
  assert.equal(foot.length, 3);
  for (const unit of foot) {
    const legs = route(unit);
    assert.ok(legs.some(c => c.z < -50 && c.orderType === 'FAST_MOVE'));
    assert.equal(legs.at(-1).orderType, 'ATTACK_MOVE');
    assert.equal(legs.at(-1).objectiveId, 'vl3');
  }
  const armor = route(state.units.find(u => u.typeId === 'otf_tank'));
  assert.ok(armor.every(c => Math.abs(c.z) < 20));
  assert.equal(armor.at(-1).objectiveId, 'vl3');
  stepGameState(state, orders);
  assert.ok(!state.events.some(e => e.type === 'ORDER_REJECTED'));
});

test('Gorge Breach preserves an existing engineer order and still sends both breach teams to the Arch', () => {
  const state = createGameState({ seed: 2027, autoStartBattle: true });
  const engineer = state.units.find(u => u.typeId === 'otf_engineer');
  const orders = openingOrders(state, 'orelia', 'gorge_breach', [], new Set([engineer.id]));
  assert.ok(orders.every(c => !c.unitIds.includes(engineer.id)));
  const arch = orders.find(c => c.objectiveId === 'vl3');
  for (const u of state.units.filter(u => u.typeId === 'otf_breach')) assert.ok(arch.unitIds.includes(u.id));
});
