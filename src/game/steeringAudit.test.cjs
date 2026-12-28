'use strict';

// Standalone 4-Map Vehicle Steering (movementVersion: 2) Invariant & Regression Audit
// Verifies zero NaN/water/cliff/ford/footbridge violations across Siversk, Orchard Vale,
// Broken Axle, and Laurel Gate, plus smooth curved-bridge transit and legacy v1 bit-exactness.

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const MAX_REPLAY_BYTES = 32768;

function checkWorkerMode() {
  const idx = process.argv.indexOf('--map');
  if (idx === -1) return false;
  const mapId = process.argv[idx + 1];
  process.env.CONTACT_FRONT_MAP = mapId;
  require('./runSimCli.js');

  const md = require('./mapData.js');
  const sim = require('./simCore.js');
  const ai = require('./aiCommander.js');
  const open = require('./openingOrders.js');

  const {
    isWaterAt, isOnBridge, isOnFord, isOnFootbridge,
    getTerrainTypeAt, getSpeedMultiplierAt, getElevationAt,
    getCrossingAt, getRiverSample, getRiverZCenter, getRiverHalfWidth
  } = md;
  const {
    SIM_TICK_RATE, PRESET_LOADOUTS, FORCE_BUDGET,
    createGameState, stepGameState, computeStateHash,
    createReplayRecorder, stepReplayPlayback, isInsideBuilding
  } = sim;
  const { computeAiCommands } = ai;
  const { openingOrders } = open;

  function assertUnitInvariants(st, label) {
    for (let i = 0; i < st.units.length; i++) {
      const u = st.units[i];
      assert.ok(
        Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(u.z) &&
        Number.isFinite(u.hullYaw) && Number.isFinite(u.turretYaw) &&
        Number.isFinite(u.hp) && Number.isFinite(u.morale) && Number.isFinite(u.suppression),
        `${label}: NaN/non-finite state on ${u.id} at tick ${st.tick}`
      );
      if (!u.alive || u.carrierId) continue;
      assert.ok(!isWaterAt(u.x, u.z), `${label}: ${u.id} entered deep water at (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
      if (u.isVehicle) {
        assert.notEqual(getTerrainTypeAt(u.x, u.z), 'cliff', `${label}: vehicle ${u.id} entered cliff at (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
        assert.ok(!isOnFootbridge(u.x, u.z), `${label}: vehicle ${u.id} entered footbridge at (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
        if (u.modelKey === 'tank' || u.modelKey === 'btr') {
          assert.ok(!isOnFord(u.x, u.z), `${label}: non-amphibious ${u.id} entered ford at (${u.x.toFixed(1)}, ${u.z.toFixed(1)})`);
        }
      }
    }
  }

  function runShortBattleAndReplay(seed, movementVersion, maxTicks = SIM_TICK_RATE * 180) {
    const opts = {
      seed,
      playerFaction: 'orelia',
      budget: FORCE_BUDGET,
      oreliaLoadout: PRESET_LOADOUTS.orelia,
      severiaLoadout: PRESET_LOADOUTS.severia,
      autoStartBattle: true,
      ...(movementVersion >= 2 ? { movementVersion } : {})
    };
    const st = createGameState(opts);
    if (movementVersion >= 2) assert.equal(st.movementVersion, 2);
    else assert.equal(st.movementVersion, undefined, 'default state must omit movementVersion for legacy compatibility');

    const rec = createReplayRecorder(opts);
    while (!st.done && st.tick < maxTicks) {
      let oCmds = computeAiCommands(st, 'orelia');
      if (mapId === 'axle' && st.tick === 0) {
        const trucks = st.units.filter(u => u.isConvoy);
        oCmds = [
          ...openingOrders(st, 'orelia', 'west', [], new Set()),
          ...trucks.map(t => ({ cmd: 'CONVOY', faction: 'orelia', unitId: t.id, action: 'west' }))
        ];
      }
      const sCmds = computeAiCommands(st, 'severia');
      const cmds = oCmds.length || sCmds.length ? [...oCmds, ...sCmds] : [];
      if (cmds.length) rec.record(st.tick + 1, cmds);
      stepGameState(st, cmds);
      assertUnitInvariants(st, `${mapId}/v${movementVersion}/seed${seed}`);
    }
    const finalHash = computeStateHash(st);
    const replay = rec.finalize(st);
    const replayBytes = Buffer.byteLength(JSON.stringify(replay), 'utf8');
    assert.ok(replayBytes <= MAX_REPLAY_BYTES, `${mapId} v${movementVersion} replay too large: ${replayBytes} B`);
    if (movementVersion >= 2) assert.equal(replay.initialOpts.movementVersion, 2);
    else assert.equal(replay.initialOpts.movementVersion, undefined);

    const pb = stepReplayPlayback(replay, replay.finalTick);
    assert.equal(computeStateHash(pb), finalHash, `${mapId} v${movementVersion} replay hash mismatch`);
    return { st, finalHash, replayBytes };
  }

  if (mapId === 'siversk') {
    // 1. Default v1 determinism & replay bit-exactness untouched + v2 replay & invariants
    const v1A = runShortBattleAndReplay(2026, 1, SIM_TICK_RATE * 150);
    const v1B = runShortBattleAndReplay(2026, 1, SIM_TICK_RATE * 150);
    assert.equal(v1A.finalHash, v1B.finalHash, 'Siversk v1 must remain strictly deterministic');
    runShortBattleAndReplay(2026, 2, SIM_TICK_RATE * 150);

    // 2. Smooth East Pontoon pair crossing & Central Span 3-vehicle column under v2
    const s = createGameState({ seed: 2026, autoStartBattle: true, movementVersion: 2 });
    const tank = s.units.find(u => u.typeId === 'otf_tank');
    const btr = s.units.find(u => u.typeId === 'otf_btr');
    const foe = s.units.find(u => u.faction === 'severia' && !u.isVehicle);
    s.units = [tank, btr, foe];
    for (const u of s.units) u.holdFire = true;
    Object.assign(foe, { x: -420, z: -260, y: getElevationAt(-420, -260) });
    Object.assign(tank, { x: 273, z: 75, y: getElevationAt(273, 75), hullYaw: Math.PI });
    Object.assign(btr, { x: 279, z: 75, y: getElevationAt(279, 75), hullYaw: Math.PI });
    stepGameState(s, [{ cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: [tank.id, btr.id], x: 276, z: -72 }]);
    let brakeTicks = 0;
    for (let t = 0; t < SIM_TICK_RATE * 45 && (tank.waypoints.length || btr.waypoints.length); t++) {
      stepGameState(s);
      assertUnitInvariants(s, 'siversk/pontoon-v2');
      if (t > 20) {
        if (tank.waypoints.length >= 2 && tank.speed < 1.2) brakeTicks++;
        if (btr.waypoints.length >= 2 && btr.speed < 1.2) brakeTicks++;
      }
    }
    assert.ok(tank.z < -62 && btr.z < -62, 'Both vehicles must finish crossing East Pontoon under v2');
    assert.equal(brakeTicks, 0, 'v2 East Pontoon pair transit must have zero curve stall brake ticks');

    // 3. Wave 5 regression: East Pontoon opposing head-on crossing (offset & dead-center)
    function runPontoonHeadOn(mv, ox, sx) {
      const st = createGameState({ seed: 2026, autoStartBattle: true, ...(mv >= 2 ? { movementVersion: mv } : {}) });
      const oTank = st.units.find(u => u.typeId === 'otf_tank');
      const sTank = st.units.find(u => u.typeId === 'sga_tank');
      st.units = [oTank, sTank];
      for (const u of st.units) u.holdFire = true;
      Object.assign(oTank, { x: ox, z: 72, y: getElevationAt(ox, 72), hullYaw: Math.PI });
      Object.assign(sTank, { x: sx, z: -68, y: getElevationAt(sx, -68), hullYaw: 0 });
      const orders = [
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: [oTank.id], x: 276, z: -72 },
        { cmd: 'ORDER_UNITS', faction: 'severia', orderType: 'MOVE', unitIds: [sTank.id], x: 276, z: 72 }
      ];
      let ticks = 0, stallTicks = 0, clampTicks = 0, minSep = Infinity;
      for (; ticks < SIM_TICK_RATE * 60; ticks++) {
        stepGameState(st, ticks ? [] : orders);
        assertUnitInvariants(st, `siversk/pontoon-headon-v${mv}`);
        const d = Math.hypot(oTank.x - sTank.x, oTank.z - sTank.z);
        if (d < minSep) minSep = d;
        for (const u of [oTank, sTank]) {
          if (isOnBridge(u.x, u.z) && Math.abs(u.z - getRiverZCenter(u.x)) <= getRiverHalfWidth(u.x) + 2) {
            const deck = getCrossingAt(u.x, u.z, 'bridge');
            if (deck && (u.x <= deck.minX + 2.48 || u.x >= deck.maxX - 2.48)) clampTicks++;
          }
          if (u.waypoints.length && u.speed < 1.2 && ticks > 20) stallTicks++;
        }
        if (oTank.z < -60 && sTank.z > 60) break;
      }
      assert.ok(oTank.z < -60 && sTank.z > 60, `siversk v${mv} East Pontoon head-on (${ox} vs ${sx}) did not complete`);
      return { ticks, stallTicks, clampTicks, minSep };
    }
    const ho1 = runPontoonHeadOn(1, 275, 277);
    const ho2 = runPontoonHeadOn(2, 275, 277);
    assert.equal(ho2.clampTicks, 0, 'v2 East Pontoon head-on must stay clear of bridge guardrails');
    assert.equal(ho2.stallTicks, 0, `v2 East Pontoon head-on must not stall (got ${ho2.stallTicks})`);
    assert.ok(ho2.minSep >= 2.8, `v2 East Pontoon head-on lateral clearance (${ho2.minSep.toFixed(2)}m) must prevent hull overlap`);
    assert.ok(ho2.ticks < ho1.ticks, `v2 East Pontoon head-on transit (${ho2.ticks}) should beat v1 (${ho1.ticks})`);

    const hoCenter2 = runPontoonHeadOn(2, 276, 276);
    assert.equal(hoCenter2.clampTicks, 0, 'v2 dead-center head-on must stay clear of guardrails');
    assert.equal(hoCenter2.stallTicks, 0, 'v2 dead-center head-on must not stall');
    assert.ok(hoCenter2.minSep >= 2.5, `v2 dead-center head-on lateral clearance (${hoCenter2.minSep.toFixed(2)}m) must break symmetry cleanly`);
  } else if (mapId === 'orchard') {
    const v1 = runShortBattleAndReplay(2026, 1, SIM_TICK_RATE * 150);
    const v2 = runShortBattleAndReplay(2026, 2, SIM_TICK_RATE * 150);
    assert.ok(v1.replayBytes <= MAX_REPLAY_BYTES && v2.replayBytes <= MAX_REPLAY_BYTES);

    // Multi-leg armored flank maneuver: v2 completes cleanly with <= v1 curve brake ticks
    function runFlank(mv) {
      const s = createGameState({
        seed: 2026, autoStartBattle: true,
        oreliaLoadout: ['otf_command', 'otf_rifle', 'otf_tank', 'otf_btr', 'otf_cavalry'],
        severiaLoadout: ['sga_command'],
        ...(mv >= 2 ? { movementVersion: mv } : {})
      });
      for (const u of s.units) u.holdFire = true;
      const vehs = s.units.filter(u => u.faction === 'orelia' && u.isVehicle);
      const orders = [
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: vehs.map(v => v.id), x: 200, z: 40 },
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: vehs.map(v => v.id), x: 160, z: -160, queue: true },
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: vehs.map(v => v.id), x: 0, z: -180, queue: true }
      ];
      let ticks = 0, brakeTicks = 0;
      for (; ticks < SIM_TICK_RATE * 160; ticks++) {
        stepGameState(s, ticks ? [] : orders);
        assertUnitInvariants(s, `orchard/flank-v${mv}`);
        for (const v of vehs) {
          if (v.waypoints.length >= 2 && v.speed < 1.2 && ticks > 20) brakeTicks++;
        }
        if (vehs.every(v => !v.waypoints.length)) break;
      }
      assert.ok(vehs.every(v => !v.waypoints.length), `orchard v${mv} armored flank did not complete`);
      return { ticks, brakeTicks };
    }
    const f1 = runFlank(1);
    const f2 = runFlank(2);
    assert.ok(f2.ticks <= f1.ticks, `v2 flank transit (${f2.ticks}) should be <= v1 (${f1.ticks})`);
    assert.ok(f2.brakeTicks <= f1.brakeTicks, `v2 flank curve brake ticks (${f2.brakeTicks}) should be <= v1 (${f1.brakeTicks})`);
  } else if (mapId === 'axle') {
    runShortBattleAndReplay(2026, 1, SIM_TICK_RATE * 120);
    runShortBattleAndReplay(2026, 2, SIM_TICK_RATE * 120);

    // Split convoy delivery (west + east routes): v2 delivers >= 2 trucks cleanly & smoother than v1
    function runSplitConvoy(mv) {
      const s = createGameState({ seed: 2026, autoStartBattle: true, ...(mv >= 2 ? { movementVersion: mv } : {}) });
      s.units = s.units.filter(u => u.faction === 'orelia');
      for (const flag of s.vls) Object.assign(flag, { owner: 'orelia', capture: 100 });
      for (const u of s.units) u.holdFire = true;
      const trucks = s.units.filter(u => u.isConvoy);
      const escorts = s.units.filter(u => u.isVehicle && !u.isConvoy);
      const grp = [...trucks, ...escorts];
      const orders = [
        { cmd: 'CONVOY', faction: 'orelia', unitId: trucks[0].id, action: 'west' },
        { cmd: 'CONVOY', faction: 'orelia', unitId: trucks[1].id, action: 'west' },
        { cmd: 'CONVOY', faction: 'orelia', unitId: trucks[2].id, action: 'east' },
        ...openingOrders(s, 'orelia', 'west', [], new Set())
      ];
      let ticks = 0, brakeTicks = 0;
      for (; ticks < SIM_TICK_RATE * 140 && !s.done; ticks++) {
        stepGameState(s, ticks ? [] : orders);
        assertUnitInvariants(s, `axle/split-v${mv}`);
        for (const u of grp) {
          if (!u.alive) continue;
          if (u.isConvoy) {
            assert.notEqual(getTerrainTypeAt(u.x, u.z), 'forest', `axle v${mv} convoy truck entered forest`);
            assert.ok(!s.buildings.some(b => !b.passable && b.state !== 'rubbled' && isInsideBuilding(b, u.x, u.z, 2)),
              `axle v${mv} convoy truck clipped solid building`);
          }
          if (u.waypoints.length >= 2 && u.speed < 1.2 && ticks > 20) brakeTicks++;
        }
      }
      assert.ok(s.convoy.delivered >= 2, `axle v${mv} expected >= 2 convoy deliveries, got ${s.convoy.delivered}`);
      return { ticks, brakeTicks };
    }
    const c1 = runSplitConvoy(1);
    const c2 = runSplitConvoy(2);
    assert.ok(c2.ticks <= c1.ticks, `v2 split convoy transit (${c2.ticks}) should be <= v1 (${c1.ticks})`);
    assert.ok(c2.brakeTicks <= c1.brakeTicks, `v2 split convoy brake ticks (${c2.brakeTicks}) should be <= v1 (${c1.brakeTicks})`);
  } else if (mapId === 'laurelgate') {
    runShortBattleAndReplay(2026, 1, SIM_TICK_RATE * 180);
    runShortBattleAndReplay(2026, 2, SIM_TICK_RATE * 180);

    // Full +22 m Highline Bypass + c2_ymerge_bridge curved crossing probe
    function runHighlineBypass(mv) {
      const s = createGameState({ seed: 2026, autoStartBattle: true, ...(mv >= 2 ? { movementVersion: mv } : {}) });
      const v1 = s.units.find(u => u.faction === 'orelia' && u.modelKey === 'tank');
      const v2 = s.units.find(u => u.faction === 'orelia' && u.modelKey === 'ifv');
      const guard = s.units.find(u => u.faction === 'severia' && !u.isVehicle && !u.garrisonBuildingId);
      s.units = [v1, v2, guard];
      for (const u of s.units) u.holdFire = true;
      Object.assign(guard, { x: 460, z: -275, y: getElevationAt(460, -275) });
      Object.assign(v1, { x: -340, z: -225, y: getElevationAt(-340, -225), hullYaw: Math.PI / 2 });
      Object.assign(v2, { x: -328, z: -228, y: getElevationAt(-328, -228), hullYaw: Math.PI / 2 });
      const orders = [
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: [v1.id, v2.id], x: 35, z: -192 },
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: [v1.id, v2.id], x: 292, z: 14, queue: true }
      ];
      let ticks = 0, brakeTicks = 0, peakY = 0;
      for (; ticks < SIM_TICK_RATE * 130; ticks++) {
        stepGameState(s, ticks ? [] : orders);
        assertUnitInvariants(s, `laurelgate/highline-v${mv}`);
        for (const v of [v1, v2]) {
          assert.ok(getSpeedMultiplierAt(v.x, v.z, v) > 0, `laurelgate v${mv} entered zero-speed terrain`);
          if (v.y > peakY) peakY = v.y;
          if (v.waypoints.length >= 2 && v.speed < 1.2 && ticks > 20) brakeTicks++;
        }
        if (!v1.waypoints.length && !v2.waypoints.length) break;
      }
      assert.ok(v1.x > 275 && v1.z > 0 && v2.x > 275 && v2.z > 0, `laurelgate v${mv} did not clear Highline + c2_ymerge_bridge`);
      assert.ok(peakY >= 21.0, `laurelgate v${mv} expected +22m Highline crest, peaked at ${peakY.toFixed(1)}m`);
      return { ticks, brakeTicks };
    }
    const h1 = runHighlineBypass(1);
    const h2 = runHighlineBypass(2);
    assert.ok(h2.ticks <= h1.ticks, `v2 Highline+c2 transit (${h2.ticks}) should be <= v1 (${h1.ticks})`);
    assert.ok(h2.brakeTicks <= h1.brakeTicks, `v2 Highline+c2 brake ticks (${h2.brakeTicks}) should be <= v1 (${h1.brakeTicks})`);
    assert.equal(h2.brakeTicks, 0, 'v2 Highline+c2 transit should have zero curve brake ticks');

    // Wave 5 regression #1: Laurel Gate seed 25783 orelia_3 cliff-escape ping-pong freeze under v2
    for (const startPos of [{ x: 227.0, z: -126.2 }, { x: 227.6, z: -126.1 }]) {
      const s = createGameState({ seed: 25783, autoStartBattle: true, movementVersion: 2 });
      const recon = s.units.find(u => u.typeId === 'otf_recon');
      const guard = s.units.find(u => u.faction === 'severia' && !u.isVehicle && !u.garrisonBuildingId);
      s.units = [recon, guard];
      for (const u of s.units) u.holdFire = true;
      Object.assign(guard, { x: 460, z: -275, y: getElevationAt(460, -275) });
      Object.assign(recon, { x: startPos.x, z: startPos.z, y: getElevationAt(startPos.x, startPos.z), hullYaw: Math.PI / 2 });
      assert.equal(getTerrainTypeAt(226, -126), 'cliff', 'sanity check: cliff sits immediately west of escape start');
      stepGameState(s, [{ cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'REVERSE', unitIds: [recon.id], x: 200, z: -115 }]);
      let ticks = 0, zeroSpeedStreak = 0, maxZeroSpeedStreak = 0;
      for (; ticks < SIM_TICK_RATE * 25 && recon.waypoints.length; ticks++) {
        stepGameState(s);
        assertUnitInvariants(s, `laurelgate/cliff-escape-v2(${startPos.x},${startPos.z})`);
        if (recon.speed < 0.01) {
          zeroSpeedStreak++;
          if (zeroSpeedStreak > maxZeroSpeedStreak) maxZeroSpeedStreak = zeroSpeedStreak;
        } else {
          zeroSpeedStreak = 0;
        }
      }
      assert.equal(recon.waypoints.length, 0, `laurelgate v2 cliff escape from (${startPos.x},${startPos.z}) must reach destination without ping-ponging`);
      assert.ok(Math.hypot(recon.x - 200, recon.z + 115) < 2.0, 'recon must complete REVERSE retreat away from cliff');
      assert.ok(maxZeroSpeedStreak < SIM_TICK_RATE * 4, `unexpected cliff-edge stall streak: ${maxZeroSpeedStreak} ticks`);
    }

    // Wave 5 regression #2: c2_ymerge_bridge (79 deg curved span) opposing head-on crossing under v2
    {
      const s = createGameState({ seed: 2026, autoStartBattle: true, movementVersion: 2 });
      const oVeh = s.units.find(u => u.faction === 'orelia' && u.modelKey === 'tank');
      const sVeh = s.units.find(u => u.faction === 'severia' && u.isVehicle);
      s.units = [oVeh, sVeh];
      for (const u of s.units) u.holdFire = true;
      Object.assign(oVeh, { x: 274, z: -116, y: getElevationAt(274, -116), hullYaw: 0.2 });
      Object.assign(sVeh, { x: 282, z: -68, y: getElevationAt(282, -68), hullYaw: Math.PI + 0.2 });
      const orders = [
        { cmd: 'ORDER_UNITS', faction: 'orelia', orderType: 'MOVE', unitIds: [oVeh.id], x: 286, z: -48 },
        { cmd: 'ORDER_UNITS', faction: 'severia', orderType: 'MOVE', unitIds: [sVeh.id], x: 266, z: -124 }
      ];
      let ticks = 0, clampTicks = 0, minSep = Infinity;
      for (; ticks < SIM_TICK_RATE * 40; ticks++) {
        stepGameState(s, ticks ? [] : orders);
        assertUnitInvariants(s, 'laurelgate/c2-headon-v2');
        const d = Math.hypot(oVeh.x - sVeh.x, oVeh.z - sVeh.z);
        if (d < minSep) minSep = d;
        for (const u of [oVeh, sVeh]) {
          const c = getCrossingAt(u.x, u.z);
          const r = getRiverSample(u.x, u.z);
          if (c && r && r.dist <= r.halfWidth + 2) {
            const across = Math.abs(-(u.x - c.x) * c.sin + (u.z - c.z) * c.cos);
            if (across >= Math.max(0.8, c.halfWidth - 2.0) - 0.08) clampTicks++;
          }
        }
        if (!oVeh.waypoints.length && !sVeh.waypoints.length) break;
      }
      assert.ok(!oVeh.waypoints.length && !sVeh.waypoints.length, 'laurelgate v2 c2_ymerge_bridge head-on must complete');
      assert.equal(clampTicks, 0, 'laurelgate v2 c2_ymerge_bridge head-on must stay off guardrails');
      assert.ok(minSep >= 3.0, `laurelgate v2 c2_ymerge_bridge head-on minSep (${minSep.toFixed(2)}m) must clear cleanly`);
    }
  } else {
    throw new Error(`Unknown map: ${mapId}`);
  }

  process.exit(0);
}

if (!checkWorkerMode()) {
  for (const mapId of ['siversk', 'orchard', 'axle', 'laurelgate']) {
    test(`movementVersion 2 steering audit invariants & replay safety (${mapId})`, () => {
      execFileSync(process.execPath, [__filename, '--map', mapId], { stdio: 'inherit' });
    });
  }
}
