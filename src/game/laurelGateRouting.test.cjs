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

test('Rifle 11 uses the West Prong footbridge in both directions, including mid-deck orders', () => {
  const { isOnFootbridge, isWaterAt, getCrossingAt } = require('./mapData.js');
  const south = [-204, 193], north = [-181, 105], deck = [-172, 154], inn = [-158, 88];
  for (const [[x, z], goal] of [[south, inn], [north, south], [south, deck], [deck, north], [deck, south]]) {
    const state = createGameState({ seed: 2026, autoStartBattle: true });
    const rifles = state.units.find(u => u.id === 'orelia_11');
    const guard = state.units.find(u => u.faction === 'severia' && !u.isVehicle && !u.garrisonBuildingId);
    state.units = [rifles, guard];
    Object.assign(guard, { x: 460, z: -275, holdFire: true });
    state.buildings.find(b => b.id === 'town_river_inn').garrisonIds = [];
    Object.assign(rifles, { x, z, y: getElevationAt(x, z), holdFire: true });
    const move = {
      cmd: 'ORDER_UNITS', faction: 'orelia', unitIds: [rifles.id], x: goal[0], z: goal[1],
      ...(goal === inn ? { orderType: 'GARRISON', buildingId: 'town_river_inn' } : { orderType: 'MOVE' })
    };
    let bridgeTicks = 0;
    for (let tick = 0; tick < 65 * SIM_TICK_RATE; tick++) {
      stepGameState(state, tick ? [] : [move]);
      assert.ok(!isWaterAt(rifles.x, rifles.z));
      const span = getCrossingAt(rifles.x, rifles.z);
      if (span) assert.ok(isOnFootbridge(rifles.x, rifles.z), 'squad detoured via a different crossing');
      if (span) bridgeTicks++;
      if (!rifles.waypoints.length) break;
    }
    assert.ok(bridgeTicks >= SIM_TICK_RATE, 'rifles should visibly traverse the deck');
    if (goal === inn) assert.equal(rifles.garrisonBuildingId, 'town_river_inn');
    else assert.ok(Math.hypot(rifles.x - goal[0], rifles.z - goal[1]) < .25);
  }
});

test('The infantry shortcut stays closed to armor, including amphibious vehicles', () => {
  const { isOnFootbridge } = require('./mapData.js');
  for (const model of ['ifv', 'btr', 'tank']) {
    const st = createGameState({ seed: 2026, autoStartBattle: true });
    const u = st.units.find(v => v.faction === 'orelia' && v.modelKey === model && !v.variant);
    Object.assign(u, { x: -204, z: 193, y: getElevationAt(-204, 193) });
    stepGameState(st, [{ cmd: 'ORDER_UNITS', orderType: 'MOVE', faction: u.faction, unitIds: [u.id], x: -181, z: 105 }]);
    assert.ok(u.waypoints.length);
    let prev = u;
    for (const pt of u.waypoints) {
      const steps = Math.ceil(Math.hypot(prev.x - pt.x, prev.z - pt.z));
      for (let j = 0; j < steps; j++) {
        assert.ok(!isOnFootbridge(prev.x + (pt.x - prev.x) * j / steps, prev.z + (pt.z - prev.z) * j / steps));
      }
      prev = pt;
    }
  }
});
