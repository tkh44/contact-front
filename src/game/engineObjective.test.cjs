'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const { advanceObjectives } = require('./engine/objectives.js');
const { stepVictoryLocationsAndWinConditions: evaluate } = require('./missionOutcome.js');
const { createGameState, seekCoverPoints } = require('./simCore.js');

function match() {
  return createGameState({ seed: 2026, autoStartBattle: true,
    oreliaLoadout: ['otf_scout'], severiaLoadout: ['sga_scout'] });
}

function resolve(state) {
  evaluate(state, {
    query(x, z, r, out) {
      out.length = 0;
      state.units.forEach((unit, row) => {
        if (Math.abs(x - unit.x) <= r && Math.abs(z - unit.z) <= r) out.push(row);
      });
    }
  });
}

test('two-sided capture uses indexed rows, keeps hysteresis and observes each change in order', () => {
  const log = [];
  const points = [64, -64, 20, -19, 99, -99].map((capture, x) =>
    ({ x, z: 0, capture, owner: x === 2 ? 'A' : x === 3 ? 'B' : null }));
  const index = {
    query(x, z, r, out) {
      out.length = 0;
      if (x === 0 || x === 1) out.push(x, x + 2);
      if (x >= 4) out.push(x);
    }
  };
  advanceObjectives(log, points, [2, -2, -1, 1, 3, -3, -100], index, 1, {
    positive: 'A', negative: 'B', take: 65, lose: 20,
    baseRate: 1, unitRate: 1, contestRate: 1,
    range: () => 1, presence: (_, point, strength) => strength,
    observe: (log, point, previous, before) => log.push([before, point.capture, point.owner, point.contested])
  });
  assert.deepEqual(log, [
    [64, 65, 'A', true], [-64, -65, 'B', true], [20, 20, 'A', false],
    [-19, -19, null, false], [99, 100, 'A', false], [-99, -100, 'B', false]
  ]);
});

test('Siversk bank defenders can capture from their trench and leave a replayable event', () => {
  const state = match();
  const unit = state.units[0], flag = state.vls.find(v => v.id === 'vl6');
  const { x, z } = seekCoverPoints(state, [unit], flag.x, flag.z).get(unit.id);
  assert.ok(Math.abs(z - flag.z) > flag.radius);
  Object.assign(unit, { x, z, waypoints: [], speed: 0 });
  flag.capture = 64.99;
  resolve(state);
  assert.equal(flag.owner, 'orelia');
  assert.equal(state.controlHistory.at(-1).id, flag.id);
  assert.equal(state.events.at(-1).type, 'VL_CAPTURED');
  assert.equal(state.scores.orelia, flag.points);
  state.fordVersion = 1;
  flag.capture = 0;
  resolve(state);
  assert.equal(flag.capture, 0);
  assert.equal(flag.owner, null);
});

test('timeout breaks a tie with first location control, elimination takes precedence', () => {
  const state = match();
  state.units.forEach(u => { u.x = 400; u.z = 300; });
  state.tick = state.maxTicks;
  state.vls[0].capture = -1;
  state.factions.orelia.tickets = state.factions.severia.tickets + 1;
  resolve(state);
  assert.deepEqual([state.winner, state.winReason], ['severia', 'time_limit']);
  const wipe = match();
  wipe.units.forEach(u => { u.alive = false; });
  wipe.tick = wipe.maxTicks;
  resolve(wipe);
  assert.deepEqual([wipe.winner, wipe.winReason], ['severia', 'enemy_eliminated']);
});

test('campaign updates the guarded and contested flags without invoking ticket dominance', () => {
  const state = createGameState({ seed: 2026, campaign: { chapter: 2 }, autoStartBattle: true });
  const flag = state.vls[0];
  for (const side of ['orelia', 'severia']) {
    const u = state.units.find(u => u.faction === side && !u.isVehicle && !u.carrierId);
    u.x = flag.x;
    u.z = flag.z;
    state.factions[side].tickets = 0;
  }
  resolve(state);
  assert.equal(flag.contested, true);
  assert.equal(flag.guarded, true);
  assert.equal(flag.enemyPresent, true);
  assert.equal(state.done, false);
});
