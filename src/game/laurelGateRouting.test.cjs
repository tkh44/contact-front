'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { getSpeedMultiplierAt, getElevationAt } = require('./mapData.js');

// Use ordinary movement orders so an opening preset or a changing enemy AI
// cannot mask a bad route. Keep one distant defender to keep the battle live.
function traverse(modelKey, x, z, goalX, goalZ) {
  const state = createGameState({ seed: 2026, autoStartBattle: true });
  const actor = state.units.find(u => u.faction === 'orelia' && u.modelKey === modelKey && !u.variant);
  const guard = state.units.find(u => u.faction === 'severia' && !u.isVehicle && !u.garrisonBuildingId);
  state.units = [actor, guard];
  Object.assign(actor, { x, z, y: getElevationAt(x, z), holdFire: true });
  Object.assign(guard, { x: 460, z: -275, y: getElevationAt(460, -275), holdFire: true });
  const move = { cmd: 'ORDER_UNITS', faction: actor.faction, unitIds: [actor.id], orderType: 'MOVE', x: goalX, z: goalZ };
  for (let tick = 0; tick < SIM_TICK_RATE * 70; tick++) {
    stepGameState(state, tick ? [] : [move]);
    assert.ok(getSpeedMultiplierAt(actor.x, actor.z, actor) > 0, modelKey + ' entered blocked terrain');
    if (!actor.waypoints.length || state.done) break;
  }
  assert.ok(Math.hypot(actor.x - goalX, actor.z - goalZ) < .25,
    `${modelKey} stalled at (${actor.x}, ${actor.z}) on the way to (${goalX}, ${goalZ})`);
}

test('Highline vehicles route around cliffs narrower than a pathfinding cell', () => {
  // The IFV in a live Gorge Breach match repeatedly reversed between two
  // traversable nodes at x=-348 and x=-354, separated by impassable rock.
  traverse('ifv', -348, -174, -340, -218.5);
  traverse('tank', -318, -216, -200, -242);
  traverse('btr', -273, -223, -200, -242);
});

test('Highline troops can leave a steep shoulder without snapping across the cliff', () => {
  traverse('infantry', -330, -235, -200, -242);
});

test('Movement through the reserve camp respects occupied tent footprints', () => {
  traverse('ifv', 420, 94, 461, 94);
});
