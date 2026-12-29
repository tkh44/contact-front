'use strict';

// Headless CLI Deterministic Benchmark & Invariant Verifier for CONTACT FRONT: THE LAST SPAN
// Run directly with: `node src/game/runSimCli.js` (works seamlessly even with root `"type": "commonjs"`).

const fs = require('node:fs');
const path = require('node:path');
const { registerHooks } = require('node:module');
const { fileURLToPath, pathToFileURL } = require('node:url');

// Enable zero-config loading of pure browser ES modules (`mapData.js`, `simCore.js`, `aiCommander.js`)
registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith('file://') && url.endsWith('.js') && !url.endsWith('runSimCli.js')) {
      const filePath = fileURLToPath(url);
      const source = fs.readFileSync(filePath, 'utf8');
      if (/^\s*(import|export)\b/m.test(source)) {
        return { format: 'module', shortCircuit: true, source };
      }
    }
    return nextLoad(url, context);
  }
});

async function runHeadlessSuite(battleCount = 100) {
  const dir = __dirname;
  const mapMod = await import(pathToFileURL(path.join(dir, 'mapData.js')).href);
  const scenMod = await import(pathToFileURL(path.join(dir, 'scenario.js')).href);
  const simMod = await import(pathToFileURL(path.join(dir, 'simCore.js')).href);
  const aiMod = await import(pathToFileURL(path.join(dir, 'aiCommander.js')).href);
  const isLaurelGate = scenMod.isLaurelGate;

  const {
    MAP_BOUNDS,
    INITIAL_VLS,
    INITIAL_BUILDINGS,
    INITIAL_FORESTS,
    INITIAL_PROPS,
    getElevationAt,
    getTerrainTypeAt,
    getTerrainSpeedMultiplier,
    isWaterAt,
    isOnBridge,
    isOnFord
  } = mapMod;

  const {
    SIM_TICK_RATE,
    UNIT_CATALOG,
    PRESET_LOADOUTS,
    createGameState,
    stepGameState,
    getCoverPreviewSpots,
    computeStateHash,
    createReplayRecorder,
    stepReplayPlayback
  } = simMod;

  const { computeAiCommands } = aiMod;

  const errors = [];
  const assert = (cond, msg) => {
    if (!cond) errors.push(msg);
  };

  // 1. Static Map & Terrain Contract Assertions
  assert(MAP_BOUNDS.width === 960 && MAP_BOUNDS.depth === 640, 'MAP_BOUNDS must be 960x640');
  if (isLaurelGate) {
    assert(INITIAL_VLS.length === 5, `Expected 5 VLs on Laurel Gate, got ${INITIAL_VLS.length}`);
    assert(INITIAL_BUILDINGS.length <= 32 && INITIAL_BUILDINGS.length >= 20, `Expected 20-32 buildings, got ${INITIAL_BUILDINGS.length}`);
    assert(Math.abs(getElevationAt(44, 6) - 5.2) < 0.05, 'CCC Stone Bridge deck elevation at (44,6) must be 5.2m');
    assert(getElevationAt(35, -192) >= 21.5, 'Highline Overlook must reach +22m');
    assert(getTerrainTypeAt(44, 6) === 'bridge', 'CCC Stone Bridge terrain must be bridge');
    assert(getTerrainTypeAt(-64, 126) === 'ford', 'Boulder Shoal Ford terrain must be ford');
    assert(getTerrainTypeAt(20, -148) === 'cliff', 'Highline escarpment must be cliff');
    assert(getTerrainSpeedMultiplier('cliff', 'tracked') === 0, 'Cliff must block tracked vehicles');
  } else {
    assert(INITIAL_VLS.length === 7, `Expected 7 VLs, got ${INITIAL_VLS.length}`);
    assert(INITIAL_BUILDINGS.length >= 24 && INITIAL_BUILDINGS.length <= 32,
      `Expected a populated town within the sight mask, got ${INITIAL_BUILDINGS.length} buildings`);
    assert(INITIAL_VLS.some(v => v.id === 'vl7' && v.x < 0 && v.z > 0), 'Missing western farm objective');
    assert(isOnBridge(276,0) && !isWaterAt(276,0), 'Eastern pontoon must carry vehicles');
    assert(INITIAL_FORESTS.length >= 8, `Expected forest groves, got ${INITIAL_FORESTS.length}`);
    assert(INITIAL_PROPS.length >= 20, `Expected tactical props, got ${INITIAL_PROPS.length}`);
    assert(Math.abs(getElevationAt(0, 0) - 4.5) < 0.01, 'Bridge deck elevation at (0,0) must be 4.5m');
    assert(Math.abs(getElevationAt(-312, 0) - 0.2) < 0.15, 'Western Ford elevation at (-312,0) must be ~0.2m');
    assert(getElevationAt(320, -165) > 14.0, 'NE Pine Ridge must rise smoothly up to ~+16m');
    assert(getTerrainTypeAt(0, 0) === 'bridge', 'Central bridge terrain type must be bridge');
    assert(getTerrainTypeAt(-312, 0) === 'ford', 'Western trestle crossing terrain type must be ford');
    assert(isWaterAt(100, 0) === true, 'Open river channel at (100,0) must be deep water');
  }
  assert(getTerrainSpeedMultiplier('asphalt', 'wheeled') === 1.35, 'Wheeled BTR asphalt multiplier must be 1.35x');
  assert(getTerrainSpeedMultiplier('field', 'wheeled') === 0.55, 'Wheeled BTR field multiplier must be 0.55x');
  assert(getTerrainSpeedMultiplier('forest', 'wheeled') === 0, 'Wheeled BTR forest multiplier must be 0x');
  assert(getTerrainSpeedMultiplier('ford', 'tracked') === 0, 'MBT tank ford multiplier must be 0x (impassable)');
  assert(getTerrainSpeedMultiplier('ford', 'wheeled') === 0, 'Wheeled BTR ford multiplier must be 0x (impassable)');
  assert(getTerrainSpeedMultiplier('ford', 'amphibious') > 0.5, 'Amphibious BMP-9 ford multiplier must be passable');
  for (const [side, count] of [['orelia',19],['severia',18]]) {
    const catalog=UNIT_CATALOG[side];
    assert(catalog.length===count && new Set(catalog.map(u=>u.id)).size===count, side+' catalog size or duplicate unit id');
    assert(catalog.some(u=>u.variant==='cavalry' && u.seats===3) &&
      catalog.some(u=>u.id===(side==='orelia'?'otf_btr':'sga_ifv') && u.seats===12) &&
      catalog.some(u=>u.id.endsWith('_rifle') && u.squadSize===12) &&
      (side!=='orelia' || catalog.some(u=>u.id==='otf_ifv' && u.seats===8)), side+' mechanized transport options missing');
  }

  function runSingleBattle(seed, recordReplay = false, rules = {}) {
    const initOpts = {
      ...rules,
      seed,
      playerFaction: 'orelia',
      budget: simMod.FORCE_BUDGET,
      oreliaLoadout: PRESET_LOADOUTS.orelia,
      severiaLoadout: PRESET_LOADOUTS.severia,
      autoStartBattle: true
    };
    const st = createGameState(initOpts);
    const recorder = recordReplay ? createReplayRecorder(initOpts) : null;

    let bridgeCrossers = 0;
    let fordCrossers = 0;
    const seenOnBridge = new Set();
    const seenOnFord = new Set();
    let eventCounts = {
      EXPLOSION: 0,
      TRACER: 0,
      ATGM_LAUNCH: 0,
      ERA_BLAST: 0,
      RICOCHET: 0,
      SMOKE_POP: 0,
      BUILDING_RUBBLED: 0,
      VL_CAPTURED: 0,
      CASUALTY: 0
    };
    let nanDetected = false;
    let waterViolations = 0;
    let illegalFordViolations = 0;

    while (!st.done && st.tick < st.maxTicks) {
      const oCmds = computeAiCommands(st, 'orelia');
      const sCmds = computeAiCommands(st, 'severia');
      const cmds = oCmds.length || sCmds.length ? [...oCmds, ...sCmds] : [];
      if (recorder && cmds.length > 0) {
        recorder.record(st.tick + 1, cmds);
      }

      stepGameState(st, cmds);

      for (let e = 0; e < st.events.length; e++) {
        const t = st.events[e].type;
        if (t in eventCounts) eventCounts[t] += 1;
      }

      for (let u = 0; u < st.units.length; u++) {
        const unit = st.units[u];
        if (
          !Number.isFinite(unit.x) ||
          !Number.isFinite(unit.y) ||
          !Number.isFinite(unit.z) ||
          !Number.isFinite(unit.hullYaw) ||
          !Number.isFinite(unit.turretYaw) ||
          !Number.isFinite(unit.hp) ||
          !Number.isFinite(unit.morale) ||
          !Number.isFinite(unit.suppression)
        ) {
          nanDetected = true;
        }
        if (!unit.alive) continue;

        if (isWaterAt(unit.x, unit.z)) {
          waterViolations += 1;
        }
        if (isOnBridge(unit.x, unit.z) && !seenOnBridge.has(unit.id)) {
          seenOnBridge.add(unit.id);
          bridgeCrossers += 1;
        }
        if (isOnFord(unit.x, unit.z)) {
          if (unit.modelKey === 'tank' || unit.modelKey === 'btr') {
            illegalFordViolations += 1;
          }
          if (!seenOnFord.has(unit.id)) {
            seenOnFord.add(unit.id);
            fordCrossers += 1;
          }
        }
      }
    }

    const hash = computeStateHash(st);
    const replayJson = recorder ? recorder.finalize(st) : null;
    return {
      state: st,
      hash,
      replayJson,
      bridgeCrossers,
      fordCrossers,
      eventCounts,
      nanDetected,
      waterViolations,
      illegalFordViolations
    };
  }

  // 2. Determinism & Replay Bit-Exactness Verification
  for (const testSeed of [2026, 4099, 9137]) {
    const runA = runSingleBattle(testSeed, testSeed === 2026);
    const runB = runSingleBattle(testSeed, false);
    assert(
      runA.hash === runB.hash && runA.state.tick === runB.state.tick && runA.state.winner === runB.state.winner,
      `Determinism mismatch on seed ${testSeed}: ${runA.hash} vs ${runB.hash}`
    );

    if (testSeed === 2026 && runA.replayJson) {
      const replayBytes = Buffer.byteLength(JSON.stringify(runA.replayJson), 'utf8');
      assert(replayBytes < 32768, `Replay JSON too large: ${replayBytes} bytes`);

      let playbackState = null;
      for (let t = 1; t <= runA.replayJson.finalTick; t += 15) {
        playbackState = stepReplayPlayback(runA.replayJson, t, playbackState);
      }
      playbackState = stepReplayPlayback(runA.replayJson, runA.replayJson.finalTick, playbackState);
      const replayHash = computeStateHash(playbackState);
      assert(
        replayHash === runA.replayJson.finalHash,
        `Replay playback hash mismatch: ${replayHash} vs ${runA.replayJson.finalHash}`
      );
      if (scenMod.mapId === 'siversk') {
        // Keep the original simulation for recordings made before each rule change.
        assert(runA.hash==='0x73C0B443', `Siversk wreck behavior changed: ${runA.hash}`);
        const scouts=runSingleBattle(testSeed,true,{wreckVersion:1});
        delete scouts.replayJson.initialOpts.wreckVersion;
        assert(scouts.hash==='0x77FF5322' &&
          computeStateHash(stepReplayPlayback(scouts.replayJson,scouts.state.tick))===scouts.hash,
          `Siversk scout replay changed: ${scouts.hash}`);
        const patrol=runSingleBattle(testSeed,true,{scoutVersion:1});
        delete patrol.replayJson.initialOpts.scoutVersion;
        assert(patrol.hash==='0xD152BB2C' &&
          computeStateHash(stepReplayPlayback(patrol.replayJson,patrol.state.tick))===patrol.hash,
          `Siversk patrol replay changed: ${patrol.hash}`);
        const escort=runSingleBattle(testSeed,true,{mortarVersion:1});
        delete escort.replayJson.initialOpts.mortarVersion;
        assert(escort.hash==='0x66B4DF0A' &&
          computeStateHash(stepReplayPlayback(escort.replayJson,escort.state.tick))===escort.hash,
          `Siversk escort replay changed: ${escort.hash}`);
        const beforeEscort=runSingleBattle(testSeed,true,{escortVersion:1,mortarVersion:1});
        delete beforeEscort.replayJson.initialOpts.escortVersion;
        assert(beforeEscort.hash==='0x473142C7' &&
          computeStateHash(stepReplayPlayback(beforeEscort.replayJson,beforeEscort.state.tick))===beforeEscort.hash,
          `Siversk traffic replay changed: ${beforeEscort.hash}`);
        const traffic=runSingleBattle(testSeed,true,{trafficVersion:1,escortVersion:1,mortarVersion:1});
        delete traffic.replayJson.initialOpts.trafficVersion;
        assert(traffic.hash==='0xAA0FD7B9' &&
          computeStateHash(stepReplayPlayback(traffic.replayJson,traffic.state.tick))===traffic.hash,
          `Siversk engineer replay changed: ${traffic.hash}`);
        const stationary = runSingleBattle(testSeed,true,{repairVersion:1,trafficVersion:1,escortVersion:1,mortarVersion:1});
        delete stationary.replayJson.initialOpts.repairVersion;
        assert(stationary.hash==='0xAC8CF7D0' &&
          computeStateHash(stepReplayPlayback(stationary.replayJson,stationary.state.tick))===stationary.hash,
          `Siversk stationary repair replay changed: ${stationary.hash}`);
        const legacy = runSingleBattle(testSeed, true, {garrisonVersion:1,missileVersion:1,repairVersion:1,trafficVersion:1,escortVersion:1,mortarVersion:1});
        delete legacy.replayJson.initialOpts.garrisonVersion;
        const previous = stepReplayPlayback(legacy.replayJson,legacy.state.tick);
        assert(legacy.hash==='0xC0F4F4D9' && computeStateHash(previous)===legacy.hash,
          `Legacy Siversk garrison replay changed: ${legacy.hash}`);
        // Tapes recorded before guidance was versioned still fly the original
        // perfect pursuit trajectories and do not roll component faults.
        const perimeter=runSingleBattle(testSeed,true,{missileVersion:1,repairVersion:1,trafficVersion:1,escortVersion:1,mortarVersion:1});
        delete perimeter.replayJson.initialOpts.missileVersion;
        assert(perimeter.hash==='0x4E28EECF' &&
          computeStateHash(stepReplayPlayback(perimeter.replayJson,perimeter.state.tick))===perimeter.hash,
          `Siversk perimeter replay changed: ${perimeter.hash}`);
      }
      var sampleReplayBytes = replayBytes;
      var sampleDeterministicHash = runA.hash;
    }
  }

  // Cover preview spot sanity check
  const sampleState = createGameState({ seed: 2026, autoStartBattle: false });
  const coverSpots = isLaurelGate
    ? getCoverPreviewSpots(sampleState, -16, -6, Math.PI * 0.5, 6)
    : getCoverPreviewSpots(sampleState, -18, 72, Math.PI, 6);
  assert(
    Array.isArray(coverSpots) && coverSpots.length === 6 && coverSpots.some((s) => s.coverQuality === 'high'),
    'getCoverPreviewSpots failed to snap to sandbag cover'
  );

  // 3. Full 100-Battle AI-vs-AI Monte-Carlo Benchmark & Invariant Audit
  const t0 = performance.now();
  let oreliaWins = 0;
  let severiaWins = 0;
  let draws = 0;
  const winReasons = {};
  let totalTicks = 0;
  let totalBridgeCrossers = 0;
  let totalFordCrossers = 0;
  let totalExplosions = 0;
  let totalVlCaptures = 0;
  let totalCasualties = 0;
  let totalArmorLost = 0;
  let totalEraBlasts = 0;
  let totalRubbled = 0;
  let totalNan = 0;
  let totalWaterViolations = 0;
  let totalIllegalFord = 0;

  for (let i = 0; i < battleCount; i++) {
    const seed = (2026 + i * 7919) >>> 0;
    const res = runSingleBattle(seed, false);
    const st = res.state;

    if (st.winner === 'orelia') oreliaWins += 1;
    else if (st.winner === 'severia') severiaWins += 1;
    else draws += 1;

    const reason = st.winReason || 'unknown';
    winReasons[reason] = (winReasons[reason] || 0) + 1;

    totalTicks += st.tick;
    totalBridgeCrossers += res.bridgeCrossers;
    totalFordCrossers += res.fordCrossers;
    totalExplosions += res.eventCounts.EXPLOSION;
    totalVlCaptures += res.eventCounts.VL_CAPTURED;
    totalCasualties += st.stats.oreliaCasualties + st.stats.severiaCasualties;
    totalArmorLost += st.stats.oreliaArmorLost + st.stats.severiaArmorLost;
    totalEraBlasts += res.eventCounts.ERA_BLAST;
    totalRubbled += res.eventCounts.BUILDING_RUBBLED;
    if (res.nanDetected) totalNan += 1;
    totalWaterViolations += res.waterViolations;
    totalIllegalFord += res.illegalFordViolations;
  }

  const elapsedMs = performance.now() - t0;

  assert(totalNan === 0, `Detected NaN state in ${totalNan} battles`);
  assert(totalWaterViolations === 0, `Detected ${totalWaterViolations} deep river water violations`);
  assert(totalIllegalFord === 0, `Detected ${totalIllegalFord} illegal tank/BTR western ford violations`);
  assert(totalBridgeCrossers >= battleCount, `Expected active bridge crossings (${totalBridgeCrossers})`);
  if (!isLaurelGate) {
    assert(totalFordCrossers >= battleCount, `Expected active western ford crossings (${totalFordCrossers})`);
  }
  assert(totalExplosions >= battleCount * 5, `Expected combat explosions (${totalExplosions})`);
  assert(totalVlCaptures >= battleCount * 2, `Expected VL captures (${totalVlCaptures})`);
  assert(totalCasualties >= battleCount * 5, `Expected infantry casualties (${totalCasualties})`);

  const report = {
    title: `CONTACT FRONT: THE LAST SPAN — ${battleCount}-Battle Headless Deterministic Audit`,
    battles: battleCount,
    elapsedMs: Number(elapsedMs.toFixed(1)),
    battlesPerSec: Number((battleCount / (elapsedMs / 1000)).toFixed(1)),
    ticksSimulated: totalTicks,
    ticksPerSec: Math.round(totalTicks / (elapsedMs / 1000)),
    determinismVerified: errors.length === 0,
    seed2026Hash: sampleDeterministicHash,
    replaySizeBytes: sampleReplayBytes,
    nanErrors: totalNan,
    waterViolations: totalWaterViolations,
    illegalFordViolations: totalIllegalFord,
    balance: {
      oreliaWins,
      severiaWins,
      draws,
      oreliaWinPct: `${((oreliaWins / battleCount) * 100).toFixed(1)}%`,
      severiaWinPct: `${((severiaWins / battleCount) * 100).toFixed(1)}%`,
      winReasons
    },
    averagesPerBattle: {
      durationSec: Number((totalTicks / battleCount / SIM_TICK_RATE).toFixed(1)),
      bridgeCrossers: Number((totalBridgeCrossers / battleCount).toFixed(1)),
      westernFordCrossers: Number((totalFordCrossers / battleCount).toFixed(1)),
      vlCaptures: Number((totalVlCaptures / battleCount).toFixed(1)),
      explosions: Number((totalExplosions / battleCount).toFixed(1)),
      infantryCasualties: Number((totalCasualties / battleCount).toFixed(1)),
      armorDestroyed: Number((totalArmorLost / battleCount).toFixed(2)),
      eraDetonations: Number((totalEraBlasts / battleCount).toFixed(2)),
      buildingsRubbled: Number((totalRubbled / battleCount).toFixed(2))
    }
  };

  console.log(JSON.stringify(report, null, 2));

  if (errors.length > 0) {
    console.error('HEADLESS VERIFICATION ERRORS:', errors);
    process.exitCode = 1;
  }
  return report;
}

if (require.main === module) {
  const countArg = Number(process.argv[2]) || 100;
  runHeadlessSuite(countArg).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { runHeadlessSuite };
