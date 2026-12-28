'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const {createGameState, stepGameState} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');

function fixture(role, seed, options = {}) {
  const state = createGameState({seed, autoStartBattle: true,
    oreliaLoadout: ['otf_' + role], severiaLoadout: ['sga_rifle'], ...options});
  const [shooter, target] = state.units;
  state.props = [];
  state.forests = [];
  for (const [u, z, yaw] of [[shooter, 190, Math.PI], [target, 158, 0]]) {
    Object.assign(u, {x: 0, y: getElevationAt(0, z), z, turretYaw: yaw, hullYaw: yaw,
      weaponYaw: yaw, targetFacingYaw: yaw, holdFire: true});
  }
  if (role === 'tank') shooter.ammo = 0; // Coax only.
  stepGameState(state); // Settle individual positions and establish contact.
  return {state, shooter, target};
}

function burst(role, seed, options) {
  const {state, shooter, target} = fixture(role, seed, options);
  shooter.holdFire = false;
  // The mortar spotter protects the crew automatically at this range.
  stepGameState(state, role === 'mortar_medium' ? [] : [{
    cmd: 'ORDER_UNITS', faction: shooter.faction, unitIds: [shooter.id],
    orderType: 'FIRE', targetUnitId: target.id, x: target.x, z: target.z,
  }]);
  const shots = state.events.filter(e => e.type === 'TRACER' && e.unitId === shooter.id);
  assert.equal(shots.length, 1);
  if (role === 'support' || role === 'rifle') {
    const muzzle = state.events.find(e => e.type === 'MUZZLE_FLASH' && e.unitId === shooter.id);
    assert.equal(shots[0].weaponKind, muzzle.weaponKind);
  }
  if (role === 'tank') assert.equal(shots[0].coax, true);
  return {shot: shots[0], target};
}

for (const [role, missSeed, hitSeed] of [
  ['rifle', 5, 1], ['scout', 5, 1], ['support', 5, 1], ['btr', 7, 1],
  ['cavalry', 2, 1], ['tank', 2, 1], ['mortar_medium', 1, 7],
]) {
  test(role + ' misses suppress without wounds while hits still injure at 32 m', () => {
    const miss = burst(role, missSeed);
    assert.equal(miss.shot.hit, false);
    assert.ok(miss.target.suppression > 0);
    assert.equal(miss.target.hp, miss.target.maxHp);
    assert.ok(miss.target.soldiers.every(s => s.alive && s.hp === 100));
    const hit = burst(role, hitSeed);
    assert.equal(hit.shot.hit, true);
    assert.ok(hit.target.hp < hit.target.maxHp);
  });
}

test('version 1 replays retain the old miss damage', () => {
  const {target, shot} = burst('rifle', 5, {mortarVersion: 1});
  assert.equal(shot.hit, false);
  assert.ok(target.hp < target.maxHp);
});

function frag(offset) {
  const {state, shooter, target} = fixture('rifle', 4);
  const x = target.x + offset, z = target.z;
  const stations = target.soldiers.map(s => ({s, d: Math.hypot(x - s.worldX, z - s.worldZ)}));
  state.projectiles.push({kind: 'grenade', faction: shooter.faction, attackerId: shooter.id,
    ttl: 1, durationTicks: 1, radius: 6, startX: shooter.x, startZ: shooter.z, startY: shooter.y,
    aimX: x, aimZ: z, endY: target.y, arc: 1});
  stepGameState(state);
  assert.ok(state.events.some(e => e.type === 'EXPLOSION' && e.kind === 'grenade'));
  return {stations, target};
}

test('a frag just outside the marker radius wounds both exposed flank soldiers', () => {
  const {stations, target} = frag(6.1);
  const flank = stations.filter(p => p.d < 2);
  assert.equal(flank.length, 2);
  assert.ok(flank.every(p => p.s.hp < 100));
  assert.ok(target.suppression > 0 && target.suppression < 100);
});

test('a frag inside the marker radius spares soldiers outside the actual blast', () => {
  const {stations} = frag(5.8);
  const distant = stations.filter(p => p.d > 6);
  assert.ok(distant.some(p => p.d > 10));
  assert.ok(distant.every(p => p.s.hp === 100));
  assert.ok(stations.some(p => p.d < 6 && p.s.hp < 100));
});

test('a frag clear of every soldier neither wounds nor suppresses', () => {
  const {target} = frag(15);
  assert.equal(target.hp, target.maxHp);
  assert.equal(target.suppression, 0);
});
