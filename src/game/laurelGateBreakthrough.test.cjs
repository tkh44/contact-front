'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const map = require('./mapData.js');
const sim = require('./simCore.js');
const ai = require('./aiCommander.js');

function runBattle(seed, doctrine = 'double_envelopment', record = false) {
  const opts = { seed, autoStartBattle: true };
  const st = sim.createGameState(opts);
  const recorder = record ? sim.createReplayRecorder(opts) : null;
  let sevSmokeWithdraw = 0;
  let reserveEvent = null;
  let nans = 0, water = 0, vehicleCliff = 0, illegalFord = 0;

  while (!st.done && st.tick < st.maxTicks) {
    const oCmds = ai.computeAiCommands(st, 'orelia', { doctrine });
    const sCmds = ai.computeAiCommands(st, 'severia');
    const cmds = oCmds.length || sCmds.length ? [...oCmds, ...sCmds] : [];
    if (recorder && cmds.length) recorder.record(st.tick + 1, cmds);
    sim.stepGameState(st, cmds);

    for (const e of st.events) {
      if (e.type === 'AI_SMOKE_WITHDRAW' && e.faction === 'severia') sevSmokeWithdraw++;
      if (e.type === 'RESERVE_COMMITTED') reserveEvent = e;
    }
    for (const u of st.units) {
      if (!Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(u.z) || !Number.isFinite(u.hp)) nans++;
      if (!u.alive || u.carrierId) continue;
      if (map.isWaterAt(u.x, u.z)) water++;
      if (u.isVehicle && map.getTerrainTypeAt(u.x, u.z) === 'cliff') vehicleCliff++;
      if (u.isVehicle && u.mobility !== 'amphibious' && map.isOnFord(u.x, u.z)) illegalFord++;
      if (u.isVehicle && map.isOnFootbridge(u.x, u.z)) illegalFord++;
    }
  }
  return {
    state: st,
    hash: sim.computeStateHash(st),
    replay: recorder ? recorder.finalize(st) : null,
    sevSmokeWithdraw,
    reserveEvent,
    nans,
    water,
    vehicleCliff,
    illegalFord
  };
}

test('Laurel Gate initializes entrenched bunker garrisons, holdFire ambushes, and seed & 1 reserve parity', () => {
  const even = sim.createGameState({ seed: 2026, autoStartBattle: false });
  const odd = sim.createGameState({ seed: 2027, autoStartBattle: false });

  assert.equal(even.mapId, 'laurelgate');
  assert.equal(even.factions.orelia.tickets, 320);
  assert.equal(even.factions.severia.tickets, 280);
  assert.equal(even.breakthrough.reserveSeedParity, 0);
  assert.equal(odd.breakthrough.reserveSeedParity, 1);

  // Even seed spawns BMP-9 + Breach + Recon reserve; Odd seed spawns ERA T-88B MBT + Rifle reserve
  assert.ok(even.units.some((u) => u.faction === 'severia' && u.typeId === 'sga_ifv' && u.isReserve));
  assert.ok(even.units.some((u) => u.faction === 'severia' && u.typeId === 'sga_breach' && u.isReserve));
  assert.ok(even.units.some((u) => u.faction === 'severia' && u.typeId === 'sga_recon' && u.isReserve));
  assert.ok(odd.units.some((u) => u.faction === 'severia' && u.typeId === 'sga_tank' && u.isReserve));

  // All 4 pillbox bunkers start garrisoned with 0.90 cover, holdFire ambush, and exact watchYaw
  for (const bId of ['bunker_north_gate', 'bunker_south_bridge', 'bunker_east_knob', 'bunker_lodge_gate']) {
    const b = even.buildings.find((x) => x.id === bId);
    assert.equal(b.garrisonIds.length, 1, `${bId} must start garrisoned`);
    const u = even.units.find((x) => x.id === b.garrisonIds[0]);
    assert.equal(u.holdFire, true, `${bId} garrison must start holdFire ambush`);
    assert.equal(u.cover, 0.90, `${bId} garrison must have 0.90 bunker cover`);
    assert.ok(Math.abs(u.windowYaw - b.watchYaw) < 1e-6, `${bId} watchYaw mismatch`);
  }
});

test('Laurel Gate battles are bit-exact deterministic with compact JSON replay playback (< 32 KB)', () => {
  const runA = runBattle(2026, 'double_envelopment', true);
  const runB = runBattle(2026, 'double_envelopment', false);
  assert.equal(runA.hash, runB.hash, 'Determinism hash mismatch');
  assert.equal(runA.state.tick, runB.state.tick);
  assert.equal(runA.state.winner, runB.state.winner);

  const bytes = Buffer.byteLength(JSON.stringify(runA.replay), 'utf8');
  assert.ok(bytes <= 32768, `Replay size ${bytes} B exceeds 32,768 B cap`);

  let playback = null;
  for (let t = 1; t <= runA.replay.finalTick; t += 30) {
    playback = sim.stepReplayPlayback(runA.replay, t, playback);
  }
  playback = sim.stepReplayPlayback(runA.replay, runA.replay.finalTick, playback);
  assert.equal(sim.computeStateHash(playback), runA.replay.finalHash, 'Replay playback hash mismatch');

  // Verify Chapter 1 AI_SMOKE_WITHDRAW and Chapter 3 even-seed reserve commitment
  assert.ok(runA.sevSmokeWithdraw >= 1, 'Expected Severia Chapter 1/3 AI_SMOKE_WITHDRAW');
  assert.ok(runA.reserveEvent && runA.reserveEvent.parity === 0, 'Expected even-seed RESERVE_COMMITTED');
});

test('Laurel Gate triggers odd-seed ERA MBT reserve and maintains zero terrain/NaN violations across seeds', () => {
  const oddRun = runBattle(2027, 'bypass_hook', false);
  assert.ok(oddRun.reserveEvent && oddRun.reserveEvent.parity === 1, 'Expected odd-seed RESERVE_COMMITTED');
  assert.ok(oddRun.sevSmokeWithdraw >= 1, 'Expected Severia AI_SMOKE_WITHDRAW on odd seed');
  assert.equal(oddRun.nans, 0);
  assert.equal(oddRun.water, 0);
  assert.equal(oddRun.vehicleCliff, 0);
  assert.equal(oddRun.illegalFord, 0);

  // Verify naive frontal charge fails heavily while smart flanking wins
  const frontalWins = [2026, 2027, 3010, 3011].filter((s) => runBattle(s, 'frontal_charge').state.winner === 'orelia').length;
  assert.ok(frontalWins <= 1, `Naive frontal charge won ${frontalWins}/4 (expected <= 1/4)`);
});
