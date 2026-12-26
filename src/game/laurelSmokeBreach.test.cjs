'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const { createGameState, stepGameState } = require('./simCore.js');
const { computeAiCommands } = require('./aiCommander.js');

test('Smoke breach splits the rifles and delivers ATGM overwatch before the ridge fight', () => {
  const state = createGameState({ seed: 2027, autoStartBattle: true });
  const team = state.units.find(u => u.typeId === 'otf_atgm');
  const carrier = state.units.find(u => u.typeId === 'otf_ifv');
  const rifles = state.units.filter(u => u.typeId === 'otf_rifle');
  const ridge = state.vls[1];
  const rifleGoals = new Map();
  let embarked = false;
  let rides = 0;
  while (!state.done && state.timeSec < 120 && ridge.owner !== 'orelia') {
    const orders = computeAiCommands(state, 'orelia', { doctrine: 'smoke_breach' });
    for (const order of orders) {
      if (order.orderType === 'RIDE' && order.unitIds.includes(team.id)) rides++;
      if (!order.objectiveId) continue;
      for (const rifle of rifles) {
        if (order.unitIds.includes(rifle.id)) rifleGoals.set(rifle.id, order.objectiveId);
      }
    }
    stepGameState(state, [...orders, ...computeAiCommands(state, 'severia')]);
    embarked ||= team.carrierId === carrier.id;
    if (embarked && !team.carrierId) break;
  }
  assert.deepEqual([...rifleGoals.values()].sort(), ['vl2', 'vl4']);
  assert.equal(rides, 1);
  assert.ok(embarked && team.alive && !team.carrierId);
  assert.ok(Math.hypot(team.x - ridge.x, team.z - ridge.z) < 120);
  assert.notEqual(ridge.owner, 'orelia');
});
