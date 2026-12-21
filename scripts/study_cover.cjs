'use strict';

// Controlled fire lanes on Orchard Vale. All terrain, garrisons, weapons and
// spotting use the regular game simulation, with actors placed for the test.
process.env.CONTACT_FRONT_MAP = 'orchard';
require('../src/game/runSimCli.js');
const { createGameState, stepGameState, canEngage, hasClearShot, engagementRange, SIM_TICK_RATE } = require('../src/game/simCore.js');
const { getElevationAt, getTerrainTypeAt } = require('../src/game/mapData.js');

const lanes = {
  open: [338, 300],
  through: [338, 266],
  edge: [234, 266],
  deep: [263, 266],
  house: [324, -18]
};

function place(unit, x, z) {
  Object.assign(unit, { x, z, y: getElevationAt(x, z), holdFire: true,
    hullYaw: Math.PI / 2, turretYaw: Math.PI / 2 });
}

function scene(role, lane, range, seed, { reveal = false, spotter = false } = {}) {
  const st = createGameState({ seed, playerFaction: 'orelia', autoStartBattle: true,
    oreliaLoadout: spotter ? ['otf_' + role, 'otf_scout'] : ['otf_' + role], severiaLoadout: ['sga_rifle'] });
  const viewer = st.units[0], target = st.units.at(-1);
  const [x, z] = lanes[lane];
  place(viewer, x - range, z);
  place(target, x, z);
  if (spotter) place(st.units[1], x + 20, z);
  if (lane === 'house') {
    const b = st.buildings.find(b => b.x === x && b.z === z);
    target.garrisonBuildingId = b.id;
    b.garrisonIds.push(target.id);
  }
  if (reveal) target.firingRevealTicks = SIM_TICK_RATE * 3;
  stepGameState(st);
  return { st, viewer, target };
}

const trials = 24;

function fireTest(role, lane, d) {
  let shots = 0, lost = 0, damage = 0;
  for (let i = 0; i < trials; i++) {
    const { st, viewer, target } = scene(role, lane, d, 2026 + i * 7919);
    const hp = target.hp;
    viewer.holdFire = false;
    for (let tick = 0; tick < 12 * SIM_TICK_RATE && !st.done; tick++) stepGameState(st);
    shots += st.factions.orelia.stats.shotsFired;
    lost += st.factions.severia.stats.soldiersLost;
    damage += (hp - target.hp) / hp;
  }
  return { shots: +(shots / trials).toFixed(1), losses: +(lost / trials).toFixed(2),
    damagePct: +(100 * damage / trials).toFixed(1) };
}

for (const role of ['rifle', 'support', 'tank', 'command', 'scout']) {
  let lastSeen = 0, lastAttack = 0, lastShared = 0;
  for (let d = 5; d <= 330; d += 5) {
    const { st, viewer, target } = scene(role, 'open', d, 2026);
    const shared = scene(role, 'open', d, 2026, { spotter: true });
    if (shared.target.spottedByOrelia && canEngage(shared.st, shared.viewer, shared.target)) lastShared = d;
    if (target.spottedByOrelia) {
      lastSeen = d;
      if (canEngage(st, viewer, target)) lastAttack = d;
    }
  }
  console.log(role, 'open seen / solo fire / scout-assisted fire (m)', lastSeen, lastAttack, lastShared);
  for (const lane of Object.keys(lanes)) {
    const { st, viewer, target } = scene(role, lane, 150, 2026);
    const shared = scene(role, lane, 150, 2026, { spotter: true });
    shared.viewer.holdFire = false;
    let shot = null;
    for (let tick = 1; tick <= 3 * SIM_TICK_RATE; tick++) {
      stepGameState(shared.st);
      if (shared.st.factions.orelia.stats.shotsFired > 0) {
        shot = +(tick / SIM_TICK_RATE).toFixed(2);
        break;
      }
    }
    const result = {
      terrain: getTerrainTypeAt(target.x, target.z), cover: target.cover,
      weapon: engagementRange(viewer, target), clear: hasClearShot(st, viewer, target),
      seen: target.spottedByOrelia, revealed: scene(role, lane, 150, 2026, { reveal: true }).target.spottedByOrelia,
      firstShotWithScoutSec: shot
    };
    if (['rifle', 'support', 'tank'].includes(role)) {
      result.at150 = fireTest(role, lane, 150);
      if (lane !== 'through') result.at75 = fireTest(role, lane, 75);
    }
    console.log(role, lane, JSON.stringify(result));
  }
}
