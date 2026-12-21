'use strict';

// Run once per map in a fresh process. See docs/MAP_STUDY.md for the protocol.
require('../src/game/runSimCli.js'); // Install the game's browser-module loader.
const { createGameState, PRESET_LOADOUTS, SIM_TICK_RATE, stepGameState } = require('../src/game/simCore.js');
const { computeAiCommands } = require('../src/game/aiCommander.js');
const { openings, openingOrders } = require('../src/game/openingOrders.js');
const { isOrchard, mapName } = require('../src/game/scenario.js');

const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const { availableParallelism } = require('node:os');
const args = process.argv.slice(2);
const trials = workerData?.trials ?? Number(args.find(arg => !arg.startsWith('--')) ?? 24);
const smoke = args.includes('--smoke');
if ((smoke && isOrchard) || (args.includes('--carriers') && !isOrchard)) {
  throw new Error('Use --smoke on Siversk or --carriers on Orchard Vale.');
}
if (!Number.isSafeInteger(trials) || trials < 1) throw new Error('Expected a positive trial count');
const factions = ['orelia', 'severia'];
// Reconstruct the original Orchard prototype to isolate the vehicle swap.
const carriers = workerData?.carriers ?? (isOrchard && process.argv.includes('--carriers'));
const roster = carriers ? {
  oreliaLoadout: PRESET_LOADOUTS.orelia.map(id => id === 'otf_tank' ? 'otf_btr' : id),
  severiaLoadout: PRESET_LOADOUTS.severia.map(id => id === 'sga_tank' ? 'sga_ifv' : id)
} : {};
const game = (playerFaction, seed = 2026) =>
  createGameState({ seed, playerFaction, autoStartBattle: true, ...roster });
const units = (state, side) => state.units.filter(u => u.faction === side && u.alive);
function advance(group, goal) {
  return { cmd: 'ORDER_UNITS', faction: group[0].faction, orderType: 'ATTACK_MOVE',
    unitIds: group.map(u => u.id), x: goal.x, z: goal.z };
}

function median(values) {
  const v = values.filter(x => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  return +((v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2).toFixed(1);
}

// Isolate navigation from suppression, engagement stops and formation offsets.
// One unit moves at a time. All other entities and terrain remain in play.
function probe(side, id, goalIndex) {
  const st = game(side);
  const u = st.units.find(unit => unit.id === id);
  const goal = st.vls[goalIndex];
  const commands = [advance([u], goal), ...factions.map(faction => ({
    cmd: 'SET_HOLD_FIRE', faction, holdFire: true, unitIds: units(st, faction).map(unit => unit.id)
  }))];
  while (!st.done && st.timeSec < 360) {
    stepGameState(st, st.tick === 0 ? commands : []);
    const rejected = st.events.find(e => e.type === 'ORDER_REJECTED' && e.unitId === id);
    if (rejected) return rejected.reason;
    if (Math.hypot(u.x - goal.x, u.z - goal.z) <= goal.radius) return +st.timeSec.toFixed(1);
  }
  return 'timeout';
}

const nearGoal = side => side === 'severia' ? 2 : isOrchard ? 1 : 3;
const detachment = u => u.variant === 'scout' || u.variant === 'support';

function orders(st, side, policy) {
  const group = units(st, side);
  if (policy === 'smoke') return openingOrders(st, side, 'span', [], new Set());
  if (policy === 'guardPivot') return openingOrders(st, side, 'guard', [], new Set());
  if (policy === 'directFlank') {
    // Control for Wide flank. Keep the groups, skip any intermediate waypoints.
    const goals = openingOrders(st, side, 'flank', [], new Set());
    return goals.filter(c => st.vls.some(v => v.x === c.x && v.z === c.z))
      .map(c => ({ ...c, queue: false }));
  }
  if (openings.some(p => p.id === policy)) return openingOrders(st, side, policy, [], new Set());
  if (policy === 'center') return [advance(group, st.vls[0])];
  const flank = group.filter(detachment);
  const home = nearGoal(side);
  const main = group.filter(u => !flank.includes(u));
  return [main.length && advance(main, st.vls[0]), flank.length && advance(flank, st.vls[home])].filter(Boolean);
}

function battle(side, policy, seed) {
  const st = game(side, seed);
  const enemy = factions.find(f => f !== side);
  const seen = side === 'orelia' ? 'spottedByOrelia' : 'spottedBySeveria';
  const stats = st.factions[side].stats;
  const spotted = () => st.units.some(u => u.faction === enemy && u.alive && u[seen]);
  const start = policy === 'lateSplit' ? 15 * SIM_TICK_RATE : 0;
  let contact = spotted() ? 0 : null;
  let firstLoss = null;
  let enemyCapture = null;
  let captured = null;
  let center = null;
  const outerGoal = st.vls[isOrchard ? (side === 'orelia' ? 2 : 1) : 5];
  let outer = null;
  let redirected = false;
  let snapshot;
  const byId = new Map(st.units.map(u => [u.id, u]));
  const incoming = [];
  while (!st.done) {
    const cmds = st.tick === start ? orders(st, side, policy) : [];
    if (policy === 'smoke' && st.tick === 40 * SIM_TICK_RATE) {
      cmds.push({ cmd: 'CALL_OFFMAP', faction: side, strikeKind: 'smoke', x: 0, z: -32 });
    }
    if (policy === 'guardPivot' && st.tick === 70 * SIM_TICK_RATE) {
      const group = units(st, side).filter(u => u.variant !== 'scout');
      if (group.length) cmds.push(advance(group, st.vls[0]));
    }
    if (policy === 'reinforce' && !redirected && st.vls[nearGoal(side)].owner === side) {
      const flank = units(st, side).filter(detachment);
      if (flank.length) cmds.push(advance(flank, st.vls[0]));
      redirected = true;
    }
    stepGameState(st, [...cmds, ...computeAiCommands(st, enemy)]);
    // Measure the center-to-center range of incoming direct-fire bursts
    // against foot units. Exclude shelling and missiles without tracer events.
    for (const event of st.events) {
      if (event.type !== 'TRACER' || event.faction !== enemy) continue;
      const source = byId.get(event.unitId);
      const victim = byId.get(source?.autoTargetId);
      if (victim && !victim.isVehicle) incoming.push(Math.hypot(source.x - victim.x, source.z - victim.z));
    }
    if (contact == null && spotted()) contact = st.timeSec;
    if (firstLoss == null && stats.soldiersLost + stats.vehiclesLost > 0) firstLoss = st.timeSec;
    if (enemyCapture == null && st.scores[enemy] > 0) enemyCapture = st.timeSec;
    if (captured == null && st.scores[side] > 0) captured = st.timeSec;
    if (center == null && st.vls[0].owner === side) center = st.timeSec;
    if (outer == null && outerGoal.owner === side) outer = st.timeSec;
    if (!snapshot && (st.timeSec >= 60 || st.done)) {
      snapshot = { ahead: st.scores[side] > st.scores[enemy],
        infantry: stats.soldiersLost, vehicles: stats.vehiclesLost };
    }
  }
  return { incoming, contact, firstLoss, enemyCapture, captured, center, outer, ...snapshot, win: st.winner === side, duration: st.timeSec };
}

function summarize(side, policy) {
  const rows = Array.from({ length: trials }, (_, i) => battle(side, policy, 2026 + i * 7919));
  const med = key => median(rows.map(r => r[key]));
  const n = filter => rows.filter(filter).length;
  const bursts = rows.flatMap(r => r.incoming).sort((a, b) => a - b);
  return {
    contact: med('contact'), firstLoss: med('firstLoss'), firstCapture: med('captured'),
    enemyCap25: n(r => r.enemyCapture != null && r.enemyCapture <= 25),
    cap60: n(r => r.captured != null && r.captured <= 60),
    center90: n(r => r.center != null && r.center <= 90), ahead60: n(r => r.ahead),
    outer120: n(r => r.outer != null && r.outer <= 120),
    infantry60: med('infantry'), vehicles60: med('vehicles'),
    wins: n(r => r.win), duration: med('duration'),
    incoming: bursts.length, over150: bursts.filter(d => d > 150).length,
    p90Metres: bursts.length ? Math.round(bursts[Math.ceil(0.9 * bursts.length) - 1]) : null
  };
}

// Limit concurrent simulations and print in a fixed order for easy diffs.
async function runStudy() {
  const sample = game('orelia');
  if (smoke) {
    console.log(mapName, '·', trials, 'supplemental Orelia smoke trials', summarize('orelia', 'smoke'));
    return;
  }
  const policies = carriers ? ['secure'] : [
    'routes', 'center', 'split', 'lateSplit', 'reinforce', ...openings.map(p => p.id),
    ...(isOrchard ? ['guardPivot', 'directFlank'] : [])
  ];
  const jobs = factions.flatMap(side => policies.map(policy => ({ side, policy, trials, carriers })));
  const results = [];
  let next = 0;
  async function runJobs() {
    while (next < jobs.length) {
      const index = next++;
      results[index] = await new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: jobs[index] });
        worker.once('message', resolve);
        worker.once('error', reject);
      });
    }
  }
  console.log(mapName, '·', trials, 'battles per row', carriers ? '· prototype carriers' : '· default forces');
  if (!carriers) console.log('Route times in seconds', sample.vls.map(v => v.name));
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), 8) }, runJobs));
  for (const row of results) console.log(row);
}

if (isMainThread) {
  runStudy().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
  const { side, policy } = workerData;
  if (policy === 'routes') {
    const sample = game(side);
    const rows = units(sample, side).map(u => [
      u.typeId, ...sample.vls.map((_, i) => probe(side, u.id, i))
    ].join(' '));
    parentPort.postMessage(rows.join('\n'));
  } else {
    parentPort.postMessage([side, policy, JSON.stringify(summarize(side, policy))].join(' '));
  }
}
