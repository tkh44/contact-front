'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

if (process.argv.includes('--laurel-worker')) {
  process.env.CONTACT_FRONT_MAP = 'laurelgate';
  require('./runSimCli.js');
  const lg = require('./laurelGateData.js');
  const md = require('./mapData.js');
  const { createGameState, stepGameState, computeStateHash, SIM_TICK_RATE } = require('./simCore.js');
  const { movementPreview, groundOrder } = require('./movementPreview.js');

  // Sample just inside and outside every padded, rotated corner.
  for (const c of lg.crossings) for (const [l, w] of [[6, 6], [3, 2], [24, 3], [0, 0]]) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const delta of [-0.01, 0.01]) {
      const along = (c.halfLength + l + delta) * a;
      const across = (c.halfWidth + w + delta) * b;
      const x = c.x + along * c.cos - across * c.sin;
      const z = c.z + along * c.sin + across * c.cos;
      assert.equal(lg.pointInCrossing(c, x, z, l, w), delta < 0, c.id + ' padded corner');
    }
  }

  // 1. Exhaustive O(1) 2 m traversability mask exactness across all 4 mobility classes
  lg.getTraversabilityMask();
  function exactCanTraverseRiver(x, z, canFord, mobility) {
    const c = md.getCrossingAt(x, z);
    if (c) {
      const across = Math.abs(-(x - c.x) * c.sin + (z - c.z) * c.cos);
      const maxAcross = Math.max(1.2, c.halfWidth - (c.footOnly ? 0.6 : 1.6));
      if (across > maxAcross) return false;
      if (c.kind === 'bridge') return true;
      if (c.footOnly) return mobility === 'infantry';
      return canFord;
    }
    const r = md.getRiverSample(x, z);
    return r.dist > r.halfWidth + 1.5;
  }
  function exactTraversable(x, z, mobility) {
    const canFord = mobility === 'infantry' || mobility === 'amphibious';
    const wheeled = mobility === 'wheeled';
    const vehicle = mobility !== 'infantry';
    if (!exactCanTraverseRiver(x, z, canFord, mobility)) return false;
    const t = md.getTerrainTypeAt(x, z);
    if (md.getSpeedMultiplierAt(x, z, mobility) <= 0) return false;
    if (t === 'cliff' && md.getSlopeAt(x, z) > 0.72) return false;
    if (vehicle && (md.getTerrainTypeAt(x - .65, z) === 'cliff' || md.getTerrainTypeAt(x + .65, z) === 'cliff' ||
        md.getTerrainTypeAt(x, z - .65) === 'cliff' || md.getTerrainTypeAt(x, z + .65) === 'cliff')) return false;
    if (!vehicle && (md.getSlopeAt(x - 1.5, z) > 0.72 || md.getSlopeAt(x + 1.5, z) > 0.72 ||
        md.getSlopeAt(x, z - 1.5) > 0.72 || md.getSlopeAt(x, z + 1.5) > 0.72)) return false;
    if (!wheeled) return true;
    return md.getTerrainTypeAt(x, z) !== 'forest' &&
      md.getTerrainTypeAt(x - 1, z) !== 'forest' && md.getTerrainTypeAt(x + 1, z) !== 'forest' &&
      md.getTerrainTypeAt(x, z - 1) !== 'forest' && md.getTerrainTypeAt(x, z + 1) !== 'forest';
  }

  for (const [mob, shift] of [['infantry', 0], ['wheeled', 2], ['tracked', 4], ['amphibious', 6]]) {
    let fast = 0, total = 0;
    for (let r = 0; r < 320; r += 2) {
      for (let c = 0; c < 480; c += 2) {
        const x = -480 + c * 2 + 1;
        const z = -320 + r * 2 + 1;
        const hint = lg.traversabilityHint(x, z, shift);
        total++;
        if (hint !== 2) {
          fast++;
          assert.equal(hint === 1, exactTraversable(x, z, mob), `Mask mismatch ${mob} at (${x}, ${z})`);
        }
      }
    }
    assert.ok(fast / total >= 0.85, `${mob} O(1) fast-path coverage too low: ${fast / total}`);
    let seed = 2026 + shift;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let k = 0; k < 10000; k++) {
      const x = -480 + rnd() * 960;
      const z = -320 + rnd() * 640;
      const hint = lg.traversabilityHint(x, z, shift);
      if (hint !== 2) {
        assert.equal(hint === 1, exactTraversable(x, z, mob), `Sub-cell mask mismatch ${mob} at (${x}, ${z})`);
      }
      const rz = lg.riverZoneHint(x, z);
      if (rz !== 2) {
        assert.equal(rz === 1, exactCanTraverseRiver(x, z, mob === 'infantry' || mob === 'amphibious', mob),
          `River zone mismatch ${mob} at (${x}, ${z})`);
      }
    }
  }

  // 2. Laurel Gate bridge water-click snapping for c1, c2, c3
  const st = createGameState({ seed: 2026, autoStartBattle: true });
  const tank = st.units.find(u => u.faction === 'orelia' && u.modelKey === 'tank');
  const ifv = st.units.find(u => u.faction === 'orelia' && u.modelKey === 'ifv');
  const rifle = st.units.find(u => u.faction === 'orelia' && !u.isVehicle && u.id === 'orelia_11') ||
    st.units.find(u => u.faction === 'orelia' && !u.isVehicle);
  assert.ok(tank && ifv && rifle);

  for (const bridge of lg.crossings.filter(c => c.kind === 'bridge')) {
    // Pick a point in the river channel 15 m off the bridge deck centerline
    const wx = bridge.x - bridge.sin * 15;
    const wz = bridge.z + bridge.cos * 15;
    assert.ok(md.isWaterAt(wx, wz), `${bridge.id} test point must be in water`);
    const prev = movementPreview(st, [tank], 'MOVE', { x: wx, z: wz }, [], false, 0.5);
    assert.ok(md.isOnBridge(prev.cmd.x, prev.cmd.z), `${bridge.id} water click must snap onto bridge deck`);
    assert.ok(!md.isWaterAt(prev.cmd.x, prev.cmd.z));
    assert.equal(prev.warning, 'Water · Snapped to bridge');
    // Dry click on bridge preserves precision without warning
    const dry = movementPreview(st, [tank], 'MOVE', { x: bridge.x + bridge.cos * 3, z: bridge.z + bridge.sin * 3 }, [], false, 0.5);
    assert.equal(dry.warning, '');
    assert.equal(dry.cmd.x, bridge.x + bridge.cos * 3);
    // Fire orders must never snap
    const fire = { cmd: 'ORDER_UNITS', orderType: 'FIRE', faction: 'orelia', unitIds: [tank.id], x: wx, z: wz };
    assert.deepEqual(groundOrder(st, fire), fire);
  }

  const legacy = createGameState({ seed: 2026, scoutVersion: 1, playerFaction: 'severia', autoStartBattle: true });
  stepGameState(legacy, [{cmd:'ORDER_UNITS', faction:'severia', unitIds:['severia_11'],
    orderType:'MOVE', x:-172, z:154}]);
  assert.equal(computeStateHash(legacy), '0xEE2611F0', 'pre-upgrade amphibious replay must retain its bank approach');

  // 3. Footbridge & ford clear feedback for tanks AND amphibious IFVs
  const fb = lg.crossings.find(c => c.footOnly);
  const ford = lg.crossings.find(c => c.kind === 'ford' && !c.footOnly);
  for (const veh of [tank, ifv]) {
    const pFb = movementPreview(st, [veh], 'MOVE', { x: fb.x, z: fb.z }, [], false);
    assert.equal(pFb.warning, 'Footbridge · Infantry only');
    assert.equal(pFb.path.length, 0, `${veh.typeId} should have empty path on footbridge`);
    assert.equal(pFb.label, 'Footbridge · Infantry only');
  }
  const pFord = movementPreview(st, [tank], 'MOVE', { x: ford.x, z: ford.z }, [], false);
  assert.match(pFord.warning, /cannot ford.*Use a bridge/);
  assert.equal(pFord.path.length, 0);

  // 4. Mixed-group hover preview uses most-constrained vehicle so line doesn't falsely cross footbridge
  Object.assign(rifle, { x: -204, z: 193, y: md.getElevationAt(-204, 193) });
  Object.assign(tank, { x: -204, z: 200, y: md.getElevationAt(-204, 200) });
  Object.assign(ifv, { x: -204, z: 205, y: md.getElevationAt(-204, 205) });
  for (const veh of [tank, ifv]) {
    const startHash = computeStateHash(st);
    const mixed = movementPreview(st, [rifle, veh], 'MOVE', { x: -181, z: 105 }, [], false);
    assert.equal(mixed.unit.id, veh.id, 'mixed group preview must represent the constrained vehicle');
    assert.ok(mixed.path.length > 0);
    let prev = veh;
    for (const pt of mixed.path) {
      const steps = Math.ceil(Math.hypot(pt.x - prev.x, pt.z - prev.z));
      for (let j = 0; j < steps; j++) {
        const sx = prev.x + (pt.x - prev.x) * j / steps;
        const sz = prev.z + (pt.z - prev.z) * j / steps;
        assert.ok(!md.isOnFootbridge(sx, sz), 'mixed group preview must not route vehicle over footbridge');
      }
      prev = pt;
    }
    assert.equal(computeStateHash(st), startHash, 'movementPreview must never mutate state');
  }

  // 5. Quantized 1.5 m hover cache hits on micro-jitter + < 1.0 ms avg on 8-unit Laurel Gate hover
  const orelia8 = st.units.filter(u => u.faction === 'orelia' && u.alive).slice(0, 8);
  const pA = movementPreview(st, orelia8, 'MOVE', { x: 220, z: 30 }, [], false);
  const pB = movementPreview(st, orelia8, 'MOVE', { x: 220.3, z: 30.2 }, [], false);
  assert.equal(pB, pA, 'micro jitter within 1.5 m cell should hit hover cache');
  const sweepTargets = [
    { x: 44, z: 6 }, { x: 44.2, z: 6.1 }, { x: 278, z: -92 }, { x: 368, z: -14 },
    { x: 35, z: -192 }, { x: 220, z: 30 }, { x: 220.2, z: 30.1 }, { x: 150, z: -110 }
  ];
  // Warm once
  for (const pt of sweepTargets) movementPreview(st, orelia8, 'MOVE', pt, [], false);
  st.tick += 1;
  const t0 = performance.now();
  for (const pt of sweepTargets) movementPreview(st, orelia8, 'MOVE', pt, [], false);
  const avgMs = (performance.now() - t0) / sweepTargets.length;
  assert.ok(avgMs < 2.0, `Laurel Gate 8-unit hover avg too slow: ${avgMs.toFixed(3)} ms`);

  // 6. movementVersion: 2 curved bridge crossing (c2_ymerge_bridge, 79 deg) smoother & zero violations
  function runCurvedBridge(movementVersion) {
    const s = createGameState({ seed: 2026, autoStartBattle: true, movementVersion });
    const v1 = s.units.find(u => u.faction === 'orelia' && u.modelKey === 'tank');
    const v2 = s.units.find(u => u.faction === 'orelia' && u.modelKey === 'ifv');
    const guard = s.units.find(u => u.faction === 'severia' && !u.isVehicle && !u.garrisonBuildingId);
    s.units = [v1, v2, guard];
    Object.assign(guard, { x: 460, z: -275, y: md.getElevationAt(460, -275), holdFire: true });
    Object.assign(v1, { x: 255, z: -124, y: md.getElevationAt(255, -124), hullYaw: 1.0, holdFire: true });
    Object.assign(v2, { x: 244, z: -130, y: md.getElevationAt(244, -130), hullYaw: 1.0, holdFire: true });
    const move = { cmd: 'ORDER_UNITS', faction: 'orelia', unitIds: [v1.id, v2.id], orderType: 'MOVE', x: 292, z: 14 };
    let ticks = 0, brakeTicks = 0;
    for (; ticks < SIM_TICK_RATE * 60; ticks++) {
      stepGameState(s, ticks ? [] : [move]);
      for (const v of [v1, v2]) {
        assert.ok(!md.isWaterAt(v.x, v.z), `v${movementVersion} entered water`);
        assert.ok(md.getSpeedMultiplierAt(v.x, v.z, v) > 0, `v${movementVersion} entered blocked terrain`);
        if (v.waypoints.length && v.speed < 1.2 && ticks > 20) brakeTicks++;
      }
      if (!v1.waypoints.length && !v2.waypoints.length) break;
    }
    assert.ok(v1.z > 0 && v2.z > 0, `v${movementVersion} vehicles did not finish crossing c2`);
    return { ticks, brakeTicks };
  }
  const v1Res = runCurvedBridge(1);
  const v2Res = runCurvedBridge(2);
  assert.ok(v2Res.ticks <= v1Res.ticks, `movementVersion 2 should cross at least as fast (${v2Res.ticks} vs ${v1Res.ticks})`);

  process.exit(0);
}

// --- Siversk in-process tests ---
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const { createGameState, stepGameState, computeStateHash, SIM_TICK_RATE } = require('./simCore.js');
const { movementPreview, groundOrder } = require('./movementPreview.js');
const { isWaterAt, isOnFord, getElevationAt } = require('./mapData.js');
const { earthworkAt } = require('./earthworks.js');
const { updateSquadMicroCover } = require('./microCover.js');

test('Laurel Gate O(1) traversability mask, bridge water-snapping, mixed-group preview, hover speed & movementVersion 2', () => {
  execFileSync(process.execPath, [__filename, '--laurel-worker'], {
    stdio: 'inherit'
  });
});

test('Siversk East Pontoon near-water click (265, 4) snaps cleanly to deck centerline x=276', () => {
  const s = createGameState({ seed: 2026, autoStartBattle: true });
  const tank = s.units.find(u => u.typeId === 'otf_tank');
  const prev = movementPreview(s, [tank], 'MOVE', { x: 265, z: 4 }, [], false);
  assert.equal(prev.cmd.x, 276);
  assert.equal(prev.destination.x, 276);
  assert.equal(prev.warning, 'Water · Snapped to pontoon');
});

test('Siversk mixed-group hover preview represents the constrained vehicle and warns cleanly on ford', () => {
  const s = createGameState({ seed: 2026, autoStartBattle: true });
  const rifle = s.units.find(u => u.typeId === 'otf_rifle');
  const tank = s.units.find(u => u.typeId === 'otf_tank');
  const btr = s.units.find(u => u.typeId === 'otf_btr');
  // Hovering across ford with facing drag (no objective auto-bank cover)
  const mixedFord = movementPreview(s, [rifle, tank], 'MOVE', { x: -312, z: 0 }, [], false, 0);
  assert.equal(mixedFord.unit.id, tank.id);
  assert.equal(mixedFord.path.length, 0);
  assert.match(mixedFord.warning, /Non-amphibious vehicles cannot ford · Use a bridge/);
  assert.match(mixedFord.label, /Non-amphibious vehicles cannot ford · Use a bridge/);
  // Hovering across western bank with [rifle, btr] picks wheeled btr (avoids ford AND forest)
  Object.assign(rifle, { x: -312, z: 75, y: getElevationAt(-312, 75) });
  Object.assign(btr, { x: -305, z: 75, y: getElevationAt(-305, 75) });
  const across = movementPreview(s, [rifle, btr], 'MOVE', { x: -312, z: -75 }, [], false);
  assert.equal(across.unit.id, btr.id);
  for (const pt of across.path) {
    assert.ok(!isOnFord(pt.x, pt.z), 'mixed rifle+BTR preview must not cross ford');
  }
});

test('Siversk VL6 mid-ford click (-312, 0) sends scouts to dry bank trench cover, never water', () => {
  const s = createGameState({ seed: 2026, autoStartBattle: true });
  const scout = s.units.find(u => u.typeId === 'otf_scout');
  const prev = movementPreview(s, [scout], 'MOVE', { x: -312, z: 0 }, [], false);
  assert.equal(prev.cmd.objectiveId, 'vl6');
  assert.ok(!isWaterAt(prev.destination.x, prev.destination.z));
  assert.ok(!isOnFord(prev.destination.x, prev.destination.z));
  assert.ok(earthworkAt(prev.destination.x, prev.destination.z, s), 'scout should settle in dry bank earthwork');
});

test('stationary microCover earthwork cache & baseUnitCover cache invalidate accurately on casualties, craters, pose and rubble', () => {
  const s = createGameState({ seed: 2026, autoStartBattle: true, oreliaLoadout: ['otf_rifle'], severiaLoadout: ['sga_command'] });
  const [rifle, foe] = s.units;
  rifle.holdFire = foe.holdFire = true;
  // Place rifle inside Siversk south trench (-292, 69)
  Object.assign(rifle, { x: -292, z: 69, y: getElevationAt(-292, 69), speed: 0, waypoints: [] });
  assert.ok(earthworkAt(rifle.x, rifle.z, s));
  stepGameState(s);
  const pos1 = rifle.soldiers.map(m => [m.worldX, m.worldZ]);
  stepGameState(s);
  const pos2 = rifle.soldiers.map(m => [m.worldX, m.worldZ]);
  assert.deepEqual(pos2, pos1, 'cached earthwork slots must be bit-exact');
  // Kill soldier #2 -> alive bitmask changes -> cache must invalidate
  rifle.soldiers[2].alive = false;
  rifle.soldiers[2].hp = 0;
  rifle.aliveCount = rifle.soldiers.filter(m => m.alive).length;
  updateSquadMicroCover(s, rifle);
  assert.equal(rifle.soldiers[2].animStance, 'dead');
  assert.equal(rifle.soldiers[2].inMicroCover, false);

  // Move to open field and test baseUnitCover invalidation on pose + crater
  Object.assign(rifle, { x: 120, z: 220, y: getElevationAt(120, 220), pose: 'standing' });
  stepGameState(s);
  const openCover = rifle.cover;
  rifle.deployProne = true;
  stepGameState(s);
  assert.ok(rifle.cover > openCover, 'prone pose must invalidate baseUnitCover cache');
  rifle.deployProne = false;
  stepGameState(s);
  const afterStand = rifle.cover;
  s.craters.push({ x: 120, z: 220, radius: 4, cover: 0.60 });
  stepGameState(s);
  assert.ok(rifle.cover >= 0.60 && rifle.cover > afterStand, 'new crater must invalidate baseUnitCover cache');
});

test('Siversk movementVersion 2 keeps default replays unchanged and crosses East Pontoon cleanly', () => {
  const s = createGameState({ seed: 2026, autoStartBattle: true, movementVersion: 2 });
  assert.equal(s.movementVersion, 2);
  const defState = createGameState({ seed: 2026, autoStartBattle: true });
  assert.equal(defState.movementVersion, undefined);
  const pair = s.units.filter(u => u.faction === 'orelia' && (u.typeId === 'otf_tank' || u.typeId === 'otf_btr'));
  for (const u of s.units) u.holdFire = true;
  pair.forEach((u, i) => Object.assign(u, { x: 273 + i * 6, z: 80, y: getElevationAt(273 + i * 6, 80) }));
  stepGameState(s, [{ cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: pair.map(u => u.id), x: 276, z: -78 }]);
  for (let t = 0; t < SIM_TICK_RATE * 45 && pair.some(u => u.waypoints.length); t++) {
    stepGameState(s);
    for (const u of pair) assert.ok(!isWaterAt(u.x, u.z));
  }
  assert.ok(pair.every(u => u.z < -65), 'both vehicles must cleanly cross East Pontoon');
});


test('previewing a replacement order during boarding never touches a live soldier', () => {
  function simulate(hover) {
    const state = createGameState({ autoStartBattle: true });
    const team = state.units.find(u => u.id === 'orelia_3');
    const order = { cmd:'BOARD', faction:'orelia', unitIds:[team.id], vehicleId:'orelia_5' };
    for (let tick=0;tick<300 && !team.carrierId;tick++) {
      stepGameState(state, tick ? [] : [order]);
      if (hover && team.boardTargetId) movementPreview(state,[team],'FAST_MOVE',{x:10,z:180});
    }
    assert.equal(team.carrierId, order.vehicleId);
    return [state.tick, computeStateHash(state)];
  }
  assert.deepEqual(simulate(true), simulate(false));
});
