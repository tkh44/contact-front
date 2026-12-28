'use strict';
// node scripts/scout_trials.cjs [first shots per side] [duels per side]
// Before firing, only the initial placement, facing, weapon hold and injuries
// are staged. Contact, motion, accuracy, target selection and damage are live.
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('../src/game/runSimCli.js');
const {createGameState, stepGameState, fireSolution, hasClearShot,
  SIM_TICK_RATE: hz} = require('../src/game/simCore.js');
const {getElevationAt} = require('../src/game/mapData.js');

const both = ['orelia', 'severia'];
const ranges = [50, 100, 150, 200, 250, 300];
const seedFor = i => 2026 + i * 7919;
const mean = values => values.length
  ? Number((values.reduce((sum, n) => sum + n, 0) / values.length).toFixed(4)) : null;
const order = (u, type, p) => ({cmd: 'ORDER_UNITS', faction: u.faction, unitIds: [u.id],
  orderType: type, ...(type === 'FIRE' ? {targetUnitId: p.id} : {}), x: p.x, z: p.z});
const release = u => ({cmd: 'SET_HOLD_FIRE', faction: u.faction, unitIds: [u.id], holdFire: false});

function setup(seed, side, distance, {mode, enemy = 'rifle', scoutVersion = 2, assist = false} = {}) {
  function force(faction, prefix) {
    return side === faction ? Array(assist ? 2 : 1).fill(prefix + 'scout') : [prefix + enemy];
  }
  const state = createGameState({seed, scoutVersion, autoStartBattle: true,
    oreliaLoadout: force('orelia', 'otf_'), severiaLoadout: force('severia', 'sga_')});
  const [scout, observer] = state.units.filter(u => u.faction === side);
  const target = state.units.find(u => u.faction !== side);
  if (scoutVersion === 2) assert.deepEqual(scout.soldiers.map(s => s.role), ['sniper', 'spotter', 'rifle']);
  const trench = mode === 'trench';
  const x = trench ? -292 : -315 + distance, z = trench ? 69 : 260;
  function place(u, x, z, yaw) {
    Object.assign(u, {x, z, y: getElevationAt(x, z), hullYaw: yaw, weaponYaw: yaw,
      targetFacingYaw: yaw, holdFire: true});
  }
  place(scout, trench ? x : x - distance, trench ? z + distance : z, trench ? Math.PI : Math.PI / 2);
  place(target, x, z, trench ? 0 : -Math.PI / 2);
  if (observer) place(observer, x - 25, z - 25, Math.PI / 4);
  if (mode === 'noSpotter' || mode === 'noSniper') {
    const casualty = scout.soldiers[mode === 'noSpotter' ? 1 : 0];
    scout.hp -= casualty.hp;
    scout.aliveCount--;
    Object.assign(casualty, {hp: 0, alive: false});
  }
  stepGameState(state);
  stepGameState(state); // Refresh sight after terrain cover settles.
  assert.ok(hasClearShot(state, scout, target));
  assert.ok(trench ? target.cover >= .75 : target.cover <= .12);
  return {state, scout, target};
}

// One fresh team per round prevents morale, suppression and accumulated
// casualties from distorting the advertised first-shot probabilities.
function firstShot(seed, side, distance, mode) {
  const {state, scout, target} = setup(seed, side, distance, {mode, assist: mode === 'assisted'});
  if (mode === 'moving') {
    stepGameState(state, [order(target, 'MOVE', {x: target.x, z: target.z + 32})]);
    for (let i = 0; i < hz && target.speed < 1.5; i++) stepGameState(state);
    assert.ok(target.speed > 1, 'moving lane did not reach walking speed');
  }
  const reason = fireSolution(state, scout, target).reason;
  if (reason) return {reason};
  const cmd = order(scout, 'FIRE', target);
  for (let i = 0; i < 10 * hz && !state.done; i++) {
    stepGameState(state, i ? [] : [cmd]);
    const shot = state.events.find(e => e.type === 'TRACER' && e.unitId === scout.id);
    if (!shot) continue;
    if (shot.sniper) {
      assert.ok(shot.hitChance >= 0 && shot.hitChance <= 1);
      if (shot.hit) assert.ok(target.soldiers[shot.targetSoldierIndex]?.hp < 100);
    }
    return {sniper: !!shot.sniper, hit: shot.hit, chance: shot.hitChance,
      seconds: (i + 1) / hz, kills: target.maxCount - target.aliveCount};
  }
  return {reason: 'NO_SHOT'};
}

function rangeReport(count, side, distance, mode) {
  const rows = Array.from({length: count}, (_, i) => firstShot(seedFor(i), side, distance, mode));
  const aimed = rows.filter(r => r.sniper), shots = rows.filter(r => !r.reason);
  return {side, distance, mode, shots: shots.length,
    precision: aimed.length, meanChance: mean(aimed.map(r => r.chance)),
    hits: shots.filter(r => r.hit).length, kills: shots.reduce((n, r) => n + r.kills, 0),
    firstSeconds: mean(shots.map(r => r.seconds)), rejected: [...new Set(rows.map(r => r.reason).filter(Boolean))]};
}

// No observer in a duel. Release both teams together, issuing deliberate
// Fire only where a unit has contact and a legal solution. Units otherwise
// acquire on their own. An unresolved fight at the deadline is not a win.
function duel(seed, side, distance, scoutVersion, enemy, advance) {
  const {state, scout, target} = setup(seed, side, distance, {scoutVersion, enemy});
  const engage = (u, t) => fireSolution(state, u, t).reason ? release(u) : order(u, 'FIRE', t);
  const cmds = [engage(scout, target), advance ? order(target, 'ATTACK_MOVE', scout) : engage(target, scout)];
  const result = {kills: 0, losses: 0, shots: 0, returned: false};
  for (let i = 0; i < 60 * hz && !state.done && scout.alive && target.alive; i++) {
    stepGameState(state, i ? [] : cmds);
    const t = (i + 1) / hz;
    result.kills = target.maxCount - target.aliveCount;
    result.losses = scout.maxCount - scout.aliveCount;
    if (result.kills) result.firstKill ??= t;
    if (result.losses) result.firstLoss ??= t;
    if (scout.ammo < scout.maxAmmo) result.opened ??= t;
    if (target.ammo < target.maxAmmo) result.returned = true;
    if (target.handoffTicks || target.abandoned) result.interruption ??= t;
    if (target.abandoned) result.abandoned ??= t;
    if (!target.alive || !scout.alive) result.end ??= t;
  }
  result.shots = scout.maxAmmo - scout.ammo;
  result.returnAmmo = target.maxAmmo - target.ammo;
  result.hpLost = scout.maxHp - scout.hp;
  result.win = !target.alive && scout.alive;
  result.loss = target.alive && !scout.alive;
  return result;
}

function battleReport(count, distance, scoutVersion, enemy = 'rifle', advance = false) {
  const rows = both.flatMap(side => Array.from({length: count},
    (_, i) => duel(seedFor(i), side, distance, scoutVersion, enemy, advance)));
  const avg = key => mean(rows.map(r => r[key]).filter(Number.isFinite));
  const n = key => rows.filter(r => r[key]).length;
  return {distance, scoutVersion, enemy, advance, duels: rows.length,
    wins: n('win'), defeats: n('loss'), unresolved: rows.length - n('win') - n('loss'),
    opened: n('opened'), returned: n('returned'), meanAmmoSpent: avg('shots'),
    meanReturnAmmoSpent: avg('returnAmmo'), meanScoutHpLost: avg('hpLost'),
    meanKills: avg('kills'), meanLosses: avg('losses'), meanFirstKillSec: avg('firstKill'),
    meanFirstLossSec: avg('firstLoss'), meanDecisiveSec: avg('end'),
    ...(enemy === 'at_gun' ? {interruptions: n('interruption'), meanInterruptSec: avg('interruption'),
      abandoned: n('abandoned'), meanAbandonSec: avg('abandoned')} : {})};
}

if (require.main === module) {
  const samples = Number(process.argv[2] ?? 128), fights = Number(process.argv[3] ?? 16);
  assert.ok([samples, fights].every(n => Number.isSafeInteger(n) && n > 0));
  const cases = [...ranges.map(d => [d, 'exposed']), [150, 'trench'], [150, 'moving'],
    [150, 'noSpotter'], [300, 'noSpotter'], [300, 'assisted'], [100, 'noSniper'], [200, 'noSniper']];
  const precision = both.flatMap(side => cases.map(([d, mode]) => rangeReport(samples, side, d, mode)));
  const battles = [1, 2].flatMap(v => [
    ...[30, 100, 150, 200, 250, 300].map(d => battleReport(fights, d, v)),
    battleReport(fights, 200, v, 'rifle', true), battleReport(fights, 150, v, 'at_gun')]);
  console.log(JSON.stringify({firstShotsPerSide: samples, fightsPerSide: fights,
    duelSeconds: 60, firstSeed: seedFor(0), seedStep: seedFor(1) - seedFor(0), precision, battles}, null, 2));
}
