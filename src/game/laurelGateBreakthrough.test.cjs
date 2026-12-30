'use strict';
const { Worker, workerData, parentPort } = require('node:worker_threads');
const verifySight = workerData?.task === 'laurel-simd';
if (verifySight) {
  // This isolate loads the actual solo kernel. The recording and its
  // incremental playback stay on the independent JS reference path.
  globalThis.__SIGHT_WASM__ = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '../../blood/sight.wasm'), 'base64');
}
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

function independentBattle(seed, doctrine) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {
      workerData: {task: 'laurel-simd', seed, doctrine}, execArgv: []
    });
    let result;
    worker.once('message', message => { result = message; });
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code || !result) reject(new Error('Independent Laurel battle exited without a result, code ' + code));
      else resolve(result);
    });
  });
}

if (verifySight) {
  assert.equal(typeof require('./terrainSight.js').buildingCandidates, 'function', 'Blood kernel failed to load');
  const {hash, state} = runBattle(workerData.seed, workerData.doctrine);
  parentPort.postMessage({hash, tick: state.tick, winner: state.winner});
} else registerTests();

function registerTests() {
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

  // The air strike only hit B3. Surviving crews still watch the assigned approaches.
  for (const bId of ['bunker_north_gate', 'bunker_south_bridge', 'bunker_east_knob', 'bunker_lodge_gate']) {
    const b = even.buildings.find((x) => x.id === bId);
    assert.equal(b.garrisonIds.length, 1, `${bId} must start garrisoned`);
    const u = even.units.find((x) => x.id === b.garrisonIds[0]);
    assert.equal(u.holdFire, true, `${bId} garrison must start holdFire ambush`);
    const bombed = bId === 'bunker_east_knob';
    assert.equal(b.hp, bombed ? 200 : 500);
    assert.equal(sim.buildingDamageStage(b), bombed ? 2 : 0);
    assert.ok(Math.abs(u.cover - (bombed ? .576 : .90)) < 1e-6, bId + ' cover');
    assert.ok(Math.abs(u.windowYaw - b.watchYaw) < 1e-6, `${bId} watchYaw mismatch`);
  }
});

test('Laurel Gate battles are bit-exact deterministic with compact JSON replay playback (< 32 KB)', async () => {
  const independent = independentBattle(2026, 'double_envelopment');
  const runA = runBattle(2026, 'double_envelopment', true);
  const bytes = Buffer.byteLength(JSON.stringify(runA.replay), 'utf8');
  assert.ok(bytes <= 32768, `Replay size ${bytes} B exceeds 32,768 B cap`);

  let playback = null;
  for (let t = 1; t <= runA.replay.finalTick; t += 30) {
    playback = sim.stepReplayPlayback(runA.replay, t, playback);
  }
  playback = sim.stepReplayPlayback(runA.replay, runA.replay.finalTick, playback);
  assert.equal(sim.computeStateHash(playback), runA.replay.finalHash, 'Replay playback hash mismatch');

  const runB = await independent;
  assert.equal(runA.hash, runB.hash, 'Determinism hash mismatch');
  assert.equal(runA.state.tick, runB.tick);
  assert.equal(runA.state.winner, runB.winner);

  // Verify Chapter 1 AI_SMOKE_WITHDRAW and Chapter 3 even-seed reserve commitment
  assert.ok(runA.sevSmokeWithdraw >= 1, 'Expected Severia Chapter 1/3 AI_SMOKE_WITHDRAW');
  assert.ok(runA.reserveEvent && runA.reserveEvent.parity === 0, 'Expected even-seed RESERVE_COMMITTED');
});

test('Laurel Gate triggers odd-seed ERA MBT reserve and maintains zero terrain/NaN violations across seeds', async () => {
  const extra = independentBattle(3011, 'frontal_charge');
  const oddRun = runBattle(2027, 'bypass_hook', false);
  assert.ok(oddRun.reserveEvent && oddRun.reserveEvent.parity === 1, 'Expected odd-seed RESERVE_COMMITTED');
  assert.ok(oddRun.sevSmokeWithdraw >= 1, 'Expected Severia AI_SMOKE_WITHDRAW on odd seed');
  assert.equal(oddRun.nans, 0);
  assert.equal(oddRun.water, 0);
  assert.equal(oddRun.vehicleCliff, 0);
  assert.equal(oddRun.illegalFord, 0);

  // Verify naive frontal charge fails heavily while smart flanking wins
  const outcomes = [2026, 2027, 3010].map(seed => runBattle(seed, 'frontal_charge').state.winner);
  outcomes.push((await extra).winner);
  const frontalWins = outcomes.filter(w => w === 'orelia').length;
  assert.ok(frontalWins <= 1, `Naive frontal charge won ${frontalWins}/4 (expected <= 1/4)`);
});

test('Mynatt opening and AI both stage scouts and two rifle squads behind the pavilion', () => {
  const { openingOrders } = require('./openingOrders.js');
  const st = sim.createGameState({ seed: 2026, autoStartBattle: true });
  const expected = st.units.filter(u => ['otf_scout', 'otf_rifle'].includes(u.typeId));
  assert.equal(expected.length, 3);
  const orders = openingOrders(st, 'orelia', 'double_envelopment', [], new Set());
  const south = orders.filter(c => c.objectiveId === 'vl4');
  assert.deepEqual(south.flatMap(c => c.unitIds), expected.map(u => u.id));
  for (const u of expected) {
    const route = orders.filter(c => c.unitIds.includes(u.id));
    assert.deepEqual(route.slice(-4).map(c => [c.x, c.z]), [[-295, 212], [-110, 212], [135, 208], [118, 104]]);
    if (u.z < 190) assert.deepEqual(route.slice(0, 3).map(c => [c.x, c.z]), [[-368, 178], [-365, 196], [-361, 214]]);
    else assert.equal(route.length, 4);
    assert.ok(!route[0].queue && route.slice(1).every(c => c.queue));
  }
  sim.stepGameState(st, []);
  const aiOrders = ai.computeAiCommands(st, 'orelia', { doctrine: 'double_envelopment' });
  for (const u of expected) {
    const route = aiOrders.filter(c => c.unitIds?.includes(u.id) && c.cmd === 'ORDER_UNITS');
    assert.equal(route.at(-1).objectiveId, 'vl4');
    if (u.z < 190) {
      assert.deepEqual(route.slice(0, 4).map(c => [c.x, c.z]),
        [[-368, 178], [-365, 196], [-361, 214], [-295, 212]]);
    }
  }
});

test('Gorge Breach previews and spends one available smoke mission, without double-booking support', () => {
  const { openingOrders } = require('./openingOrders.js');
  const st = sim.createGameState({ seed: 2026, autoStartBattle: true });
  const support = st.factions.orelia.offmap;
  const orders = (pending = []) => openingOrders(st, 'orelia', 'gorge_breach', pending, new Set());
  const smoke = c => c.cmd === 'CALL_OFFMAP' && c.strikeKind === 'smoke';
  const before = support.smoke;
  const first = orders();
  assert.equal(first.filter(smoke).length, 1);
  assert.equal(support.smoke, before);
  assert.equal(orders(first.filter(smoke)).filter(smoke).length, 0);
  support.smoke = 0;
  assert.equal(orders().filter(smoke).length, 0);
  support.smoke = before;
  support.smokeCooldown = 2;
  assert.equal(orders().filter(smoke).length, 0);
  support.smokeCooldown = 0;
  sim.stepGameState(st, first);
  assert.equal(support.smoke, before - 1);
  const strike = st.pendingStrikes.filter(s => s.strikeKind === 'smoke');
  assert.equal(strike.length, 1);
  assert.equal(strike[0].nextShellTick, first.find(smoke).delayTicks + 3 * sim.SIM_TICK_RATE);
  assert.ok(strike[0].nextShellTick >= 25 * sim.SIM_TICK_RATE);
  assert.ok(Math.hypot(strike[0].x - st.vls[2].x, strike[0].z - st.vls[2].z) <= st.vls[2].radius);
});

test('An idle reserve shifts from a secured Highline to an attacked ravine', () => {
  for (const seed of [2026, 2027]) {
    const st = sim.createGameState({ seed, autoStartBattle: true });
    sim.stepGameState(st, []);
    Object.assign(st.breakthrough, { chapter: 3, reserveTriggered: true, reserveTargetLane: 'bypass' });
    st.vls[3].attacked = true;
    const orders = ai.computeAiCommands(st, 'severia');
    const response = orders.filter(c => c.aiTag === 'regroup_counterattack');
    const armor = st.units.find(u => u.isReserve && u.isVehicle && u.mobility !== 'wheeled');
    assert.ok(response.some(c => c.unitIds.includes(armor.id) && c.objectiveId === 'vl4'));
    assert.ok(!response.some(c => c.objectiveId === 'vl2'));
  }
});

test('Highline armor follows the road in single file and spreads out at the Overlook', () => {
  const { openingOrders } = require('./openingOrders.js');
  const st = sim.createGameState({ seed: 2026, autoStartBattle: true });
  const orders = openingOrders(st, 'orelia', 'highline_hook', [], new Set());
  for (const unit of st.units.filter(u => u.faction === 'orelia' && u.isVehicle)) {
    const legs = orders.filter(c => c.unitIds.includes(unit.id));
    assert.equal(legs.at(-1).objectiveId, 'vl2');
    assert.ok(legs.slice(0, -1).every(c => c.unitIds.length === 1));
    assert.deepEqual(legs.slice(0, -1).map(c => [c.x, c.z]), [[-385, -120], [-340, -225], [-200, -242], [-35, -214]]);
  }
});

test('The delayed Arch screen is still live when a player-ordered tank enters the capture ring', () => {
  const { openingOrders } = require('./openingOrders.js');
  let arrivals=0;
  // A screen buys time, not invulnerability. Verify the window over both
  // reserve variants and include the seed where the advance gets stopped.
  for(let seed=2026;seed<2034;seed++) {
    const st = sim.createGameState({ seed, autoStartBattle: true });
    const orders = openingOrders(st, 'orelia', 'gorge_breach', [], new Set());
    const tank = st.units.find(u => u.typeId === 'otf_tank');
    const gate = st.vls[2];
    while (st.timeSec < 90 && tank.alive && Math.hypot(tank.x - gate.x, tank.z - gate.z) > gate.radius) {
      const commands = st.tick === 0 ? [...orders] : [];
      commands.push(...ai.computeAiCommands(st, 'severia'));
      sim.stepGameState(st, commands);
    }
    if (!tank.alive || Math.hypot(tank.x-gate.x,tank.z-gate.z)>gate.radius) continue;
    arrivals++;
    assert.ok(st.smokes.some(s=>s.faction==='orelia' && Math.hypot(s.x-gate.x,s.z-gate.z)<gate.radius),String(seed));
  }
  assert.ok(arrivals>=6, `Only ${arrivals}/8 tanks reached the screen`);
});

test('The covering patrol can reverse under smoke and regroup at the Gate', () => {
  const st = sim.createGameState({ seed: 2026, autoStartBattle: true });
  const patrol = st.units.find(u => u.lgRole === 'screen' && u.isVehicle);
  let retreat;
  while (st.timeSec < 45) {
    sim.stepGameState(st, [
      ...ai.computeAiCommands(st, 'orelia', { doctrine: 'bypass_hook' }),
      ...ai.computeAiCommands(st, 'severia')
    ]);
    retreat ??= st.events.find(e => e.type === 'AI_SMOKE_WITHDRAW' && e.unitId === patrol.id);
    if (retreat && patrol.alive && Math.hypot(patrol.x - retreat.rallyX, patrol.z - retreat.rallyZ) <= 20) {
      assert.ok(retreat.smokeUsed);
      return;
    }
  }
  assert.fail('Expected a living patrol to reach its rally point under smoke');
});

test('recordings preserve the actual reserve for either parity and explicit custom rosters', () => {
  for (const seed of [2026, 2027]) {
    for (const severiaLoadout of [undefined, sim.PRESET_LOADOUTS.severia, [...sim.PRESET_LOADOUTS.severia]]) {
      const opts = { seed, autoStartBattle: true, severiaLoadout };
      const initial = sim.createGameState(opts);
      const recording = JSON.parse(JSON.stringify(sim.createReplayRecorder(opts)));
      const restored = sim.stepReplayPlayback(recording, 0);
      assert.deepEqual(restored.units.map(u => u.typeId), initial.units.map(u => u.typeId));
      assert.equal(sim.computeStateHash(restored), sim.computeStateHash(initial));
    }
  }
});
}
