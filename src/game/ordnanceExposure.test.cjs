'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const {createGameState, stepGameState, createReplayRecorder} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');

function fixture(role, ordnanceVersion) {
  const state = createGameState({seed: 4, autoStartBattle: true, ordnanceVersion,
    oreliaLoadout: ['otf_' + role], severiaLoadout: ['sga_' + role]});
  const [attacker, team] = state.units;
  attacker.holdFire = team.holdFire = true;
  return {state, attacker, team};
}

function burst({state, attacker, team}, x, z, radius, buildingId) {
  const stations = team.soldiers.map(s => ({s, d: Math.hypot(s.worldX - x, s.worldZ - z)}))
    .sort((a, b) => a.d - b.d);
  state.projectiles.push({kind: buildingId ? 'grenade' : 'gun', buildingId,
    faction: attacker.faction, attackerId: attacker.id, typeId: attacker.typeId,
    ttl: 1, durationTicks: 1, radius, startX: attacker.x, startZ: attacker.z,
    startY: attacker.y + 1.4, aimX: x, aimZ: z, endY: team.y, arc: 1.25});
  stepGameState(state);
  assert.ok(state.events.some(e => e.type === 'EXPLOSION' && e.kind === (buildingId ? 'grenade' : 'gun_he')));
  return {team, stations, wounded: stations.filter(p => p.s.hp < 100)};
}

function indoor(version, dx, dz) {
  const ctx = fixture('rifle', version), {state, attacker, team} = ctx;
  const house = state.buildings.find(b => b.id === 'bldg_apt_sq_west');
  const {x, z} = house;
  Object.assign(attacker, {x, z: z + 18, y: getElevationAt(x, z + 18)});
  Object.assign(team, {x, z, y: getElevationAt(x, z) + 4, garrisonBuildingId: house.id});
  house.garrisonIds.push(team.id);
  stepGameState(state);
  return burst(ctx, x + dx, z + dz, 6, house.id);
}

test('a frag inside the west window hits only the nearest two people and shocks the team once', () => {
  const old = indoor(1, -12, 6), hit = indoor(2, -12, 6);
  assert.equal(old.wounded.length, 1);
  assert.ok(hit.stations[2].d < 6, 'more than two defenders are within reach');
  assert.deepEqual(hit.wounded.map(p => p.s.index), hit.stations.slice(0, 2).map(p => p.s.index));
  assert.ok(hit.team.suppression > 0 && hit.team.suppression < 100);
  assert.equal(hit.team.suppression, old.team.suppression);
});

test('a second indoor wound requires a second defender inside the blast radius', () => {
  const {stations, wounded} = indoor(2, 2.5, 2);
  assert.ok(stations[0].d < 6 && stations[1].d > 6);
  assert.deepEqual(wounded.map(p => p.s.index), [stations[0].s.index]);
});

test('a frag in the empty center of the apartment shocks the garrison without wounding distant defenders', () => {
  const {team, stations, wounded} = indoor(2, 0, 0);
  assert.ok(stations[0].d > 6);
  assert.equal(wounded.length, 0);
  assert.ok(team.suppression > 0 && team.suppression < 100);
});

function gun(version, trench, offset = 14.5) {
  const ctx = fixture('field_gun', version), {state, attacker, team} = ctx;
  state.props = [];
  state.forests = [];
  const [x, z] = trench ? [31, 88] : [0, 158];
  Object.assign(attacker, {x: 0, z: 260, y: getElevationAt(0, 260)});
  Object.assign(team, {x, z, y: getElevationAt(x, z), hullYaw: 0});
  stepGameState(state);
  return burst(ctx, x, z - offset, 14);
}

test('HE reaches a gun crew beyond the marker cutoff, with trench protection and no damage to the piece', () => {
  const old = gun(1, true), covered = gun(2, true), open = gun(2, false);
  assert.equal(old.wounded.length, 0);
  assert.equal(old.team.suppression, 0);
  for (const {team, stations, wounded} of [covered, open]) {
    assert.ok(stations[0].d < 14);
    assert.ok(wounded.length > 0 && wounded[0] === stations[0]);
    assert.ok(wounded.every(p => p.d <= 14));
    assert.ok(team.suppression > 0);
    assert.equal(team.gunIntegrity ?? 100, 100);
  }
  assert.ok(covered.team.cover > open.team.cover);
  assert.ok(covered.team.hp > open.team.hp);
  assert.ok(covered.team.suppression < open.team.suppression);
});

test('HE beyond all crew stations leaves the gun and its crew untouched', () => {
  const {team, stations, wounded} = gun(2, true, 18);
  assert.ok(stations[0].d > 14);
  assert.equal(wounded.length, 0);
  assert.equal(team.suppression, 0);
  assert.equal(team.gunIntegrity ?? 100, 100);
});

test('new recordings identify the exposure rules and older recordings retain version one', () => {
  const opts = createReplayRecorder({seed: 4, autoStartBattle: true, ordnanceVersion: 2}).initialOpts;
  assert.equal(opts.ordnanceVersion, 2);
  assert.equal(createGameState(opts).ordnanceVersion, 2);
  delete opts.ordnanceVersion;
  assert.equal(createGameState(opts).ordnanceVersion ?? 1, 1);
});
