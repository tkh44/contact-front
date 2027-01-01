'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

// A document owns one immutable map. Load its module graph once, then reuse
// that graph for every game mode, including the two lockstep participants.
const chapters = { orchard: 0, axle: 1, siversk: 2, laurelgate: 3 };
if (process.argv[2] !== '--field') {
  const test = require('node:test');
  for (const id of Object.keys(chapters)) {
    test(id + ' shares geometry across modes, isolates damage and keeps both peers in sync', () => {
      execFileSync(process.execPath, [__filename, '--field'], {
        env: { ...process.env, CONTACT_FRONT_MAP: id },
        stdio: 'pipe'
      });
    });
  }
} else {
  require('./runSimCli.js');
  const { mapId } = require('./scenario.js');
  const { createInitialMapObjects } = require('./mapData.js');
  const { soloRules } = require('./soloRules.js');
  const { createGameState, computeStateHash, stepGameState, PRESET_LOADOUTS, SIM_TICK_RATE } = require('./simCore.js');
  assert.equal(mapId, process.env.CONTACT_FRONT_MAP);
  const initial = structuredClone(createInitialMapObjects());
  const options = { seed: 2026, autoStartBattle: true };
  const campaign = createGameState({
    ...options, battlefieldVersion: soloRules(mapId).battlefieldVersion,
    coordinationVersion: 1, recoveryVersion: 1, campaign: { chapter: chapters[mapId] }
  });
  const solo = createGameState({ ...options, ...soloRules(mapId) });
  assert.equal(campaign.campaign.chapter, chapters[mapId]);
  assert.equal(solo.campaign, undefined);

  // Objectives, garrisons and structural damage belong to a match. Comparing
  // only geometry allows campaign-specific ownership and initial damage.
  function geometry(s) {
    const positions = items => items.map(({ id, x, z }) => [id, x, z]);
    return [positions(s.vls), positions(s.buildings), positions(s.fieldPosts), positions(s.forests)];
  }
  for (const match of [campaign, solo]) assert.deepEqual(geometry(match), geometry(initial));
  const matchFields = ({ buildings, fieldPosts, vls, craters }) => ({ buildings, fieldPosts, vls, craters });
  const freshSolo = structuredClone(matchFields(solo));
  const damage = match => {
    match.buildings[0].hp = 0;
    match.buildings[0].garrisonIds.push('test-team');
    match.vls[0].capture = 37;
    match.fieldPosts[0]?.garrisonIds.push('test-team');
    match.craters.push({ id: 'test-crater', x: 4, z: 9, radius: 2 });
  };
  damage(campaign);
  assert.deepEqual(matchFields(solo), freshSolo);
  damage(solo);
  assert.deepEqual(createInitialMapObjects(), initial);

  // A lobby serializes each side's roster. Do not retain PRESET_LOADOUTS
  // object identity, which can affect reserve selection in solo games.
  const peers = ['orelia', 'severia'].map(playerFaction => createGameState({
    ...options, ...soloRules(mapId), playerFaction,
    oreliaLoadout: [...PRESET_LOADOUTS.orelia],
    severiaLoadout: [...PRESET_LOADOUTS.severia]
  }));
  const [south, north] = peers;
  for (const peer of peers) {
    assert.deepEqual(geometry(peer), geometry(initial));
    assert.equal(peer.campaign, undefined);
    assert.equal(peer.craters.length, 0);
    assert.equal(peer.vls[0].capture, initial.vls[0].capture);
    assert.equal(peer.buildings[0].hp, initial.buildings[0].hp);
    for (const site of [...peer.buildings, ...peer.fieldPosts]) {
      assert.ok(!site.garrisonIds.includes('test-team'));
    }
  }
  assert.equal(computeStateHash(south), computeStateHash(north));
  const units = peers.map(peer => peer.units.find(u => u.faction === peer.playerFaction &&
    !u.isConvoy && !u.isVehicle && !u.garrisonBuildingId && !u.carrierId));
  const orders = units.map(u => ({
    cmd: 'ORDER_UNITS', faction: u.faction, unitIds: [u.id],
    orderType: 'MOVE', x: u.x * .7, z: u.z * .7
  }));
  const start = units.map(u => [u.x, u.z]);
  // Both clients apply Orelia first, independent of who issued the orders.
  for (let tick = 0; tick <= SIM_TICK_RATE; tick++) {
    for (const peer of peers) stepGameState(peer, tick === 2 ? structuredClone(orders) : []);
    assert.equal(computeStateHash(south), computeStateHash(north), 'desync at tick '+south.tick);
  }
  assert.equal(south.tick, SIM_TICK_RATE + 1);
  units.forEach((u, i) => assert.notDeepEqual([u.x, u.z], start[i]));
  const beforeDamage = structuredClone(matchFields(north));
  damage(south);
  assert.deepEqual(matchFields(north), beforeDamage);
  assert.deepEqual(createInitialMapObjects(), initial);
}
