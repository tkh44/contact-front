'use strict';

// Run the same eight seeds for every doctrine. Keep this out of the quick test
// suite: each simulation can require a full 15 minutes of in-game time.
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const { availableParallelism } = require('node:os');

const plans = ['frontal_charge', 'smoke_breach', 'bypass_hook', 'double_envelopment'];
const seeds = Array.from({ length: 8 }, (_, i) => 2026 + i);

function play({ seed, doctrine }) {
  process.env.CONTACT_FRONT_MAP = 'laurelgate';
  require('../src/game/runSimCli.js');
  const sim = require('../src/game/simCore.js');
  const { computeAiCommands } = require('../src/game/aiCommander.js');
  const map = require('../src/game/mapData.js');
  const { soloRules } = require('../src/game/soloRules.js');
  const opts = { seed, autoStartBattle: true, ...soloRules('laurelgate') };
  const state = sim.createGameState(opts);
  const recorder = sim.createReplayRecorder(opts);
  const withdrawals = new Map();
  const south = new Set();
  let rallied = false;
  let eastShoulder = false;
  while (!state.done && state.tick < state.maxTicks) {
    const orders = [
      ...computeAiCommands(state, 'orelia', { doctrine }),
      ...computeAiCommands(state, 'severia')
    ];
    if (orders.length) recorder.record(state.tick + 1, orders);
    sim.stepGameState(state, orders);
    for (const e of state.events) {
      if (e.type === 'AI_SMOKE_WITHDRAW' && e.faction === 'severia' && e.reason === 'screen_fallback') {
        withdrawals.set(e.unitId, e);
      }
    }
    eastShoulder ||= state.vls[3].owner === 'orelia';
    for (const u of state.units) {
      if (![u.x, u.y, u.z, u.hp].every(Number.isFinite)) throw new Error('Invalid state for ' + u.id);
      if (!u.alive || u.carrierId) continue;
      if (map.isWaterAt(u.x, u.z) || (u.isVehicle && (map.getTerrainTypeAt(u.x, u.z) === 'cliff' ||
          map.isOnFootbridge(u.x, u.z) || (u.mobility !== 'amphibious' && map.isOnFord(u.x, u.z))))) {
        throw new Error(`${doctrine} seed ${seed} at tick ${state.tick}: illegal terrain for ${u.id}`);
      }
      const e = withdrawals.get(u.id);
      if (e && Math.hypot(u.x - e.rallyX, u.z - e.rallyZ) <= 20) rallied = true;
      if (u.x >= 0 && u.z > 135 && ['otf_rifle', 'otf_scout'].includes(u.typeId)) south.add(u.id);
    }
  }
  return {
    seed, doctrine, won: state.winner === 'orelia', rallied, eastShoulder,
    south: south.size, bytes: Buffer.byteLength(JSON.stringify(recorder.finalize(state)))
  };
}

async function main() {
  const count = Math.min(6, availableParallelism());
  const jobs = seeds.flatMap(seed => plans.map(doctrine => ({ seed, doctrine })));
  const results = await Promise.all(Array.from({ length: count }, (_, i) => new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: jobs.filter((_, j) => j % count === i) });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => { if (code) reject(new Error('Simulation worker exited with ' + code)); });
  })));
  const rows = plans.map(doctrine => {
    const runs = results.flat().filter(r => r.doctrine === doctrine);
    const wins = runs.filter(r => r.won).length;
    const rate = wins / seeds.length;
    const maxBytes = Math.max(...runs.map(r => r.bytes));
    const target = doctrine === 'frontal_charge' ? rate <= .15 : rate >= .70;
    if (!target || maxBytes > 32768 || runs.length !== seeds.length) process.exitCode = 1;
    return {
      doctrine, wins, battles: runs.length, target, maxBytes,
      rallied: runs.filter(r => r.rallied).length,
      fullSouthernWing: runs.filter(r => r.south === 3).length,
      eastShoulder: runs.filter(r => r.eastShoulder).length
    };
  });
  console.table(rows);
}

if (isMainThread) main().catch(error => { console.error(error); process.exitCode = 1; });
else parentPort.postMessage(workerData.map(play));
