'use strict';

// Run from the candidate checkout. The baseline needs only its own game sources.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { createHash } = require('node:crypto');
const { parseArgs } = require('node:util');

function trace(map, seed, limit) {
  const game = createRequire(resolve('src/game/runSimCli.js'));
  game('./runSimCli.js');
  assert.equal(game('./scenario.js').mapId, map);
  const sim = game('./simCore.js');
  const { computeAiCommands } = game('./aiCommander.js');
  const opts = { ...game('./soloRules.js').soloRules(map), seed, autoStartBattle: false };
  const state = sim.createGameState(opts);
  const recorder = sim.createReplayRecorder(opts);
  const faction = 'orelia';
  const unit = state.units.find(u => u.faction === faction && !u.isConvoy && !u.carrierId && !u.isOfficer);
  const target = state.vls[seed % state.vls.length];
  const order = { cmd: 'ORDER_UNITS', faction, unitIds: [unit.id] };
  const snapshot = s => ({ hash: sim.computeStateHash(s), events: structuredClone(s.events) });
  const terminal = ({ tick, done, phase, winner, winReason, scores, stats }) =>
    ({ tick, done, phase, winner, winReason, scores, stats });
  // The lockstep hash intentionally rounds positions and omits presentation
  // fields. Compare the complete serialized live state at fixed checkpoints
  // between builds as well. Playback may have different save metadata.
  const checkpoints = [];
  function checkpoint() {
    const bytes = JSON.stringify(state);
    checkpoints.push([state.tick, createHash('sha256').update(bytes).digest('hex')]);
  }
  const ticks = [snapshot(state)];
  checkpoint();
  assert.equal(state.phase, 'deploy');
  for (let tick = 1; !state.done && tick <= state.maxTicks && tick <= limit; tick++) {
    let commands;
    if (tick === 1) {
      commands = [
        { cmd: 'APPLY_DEPLOY_PRESET', faction, presetId: seed % 2 ? 'left_flank' : 'center' },
        { cmd: 'START_BATTLE', faction }
      ];
    } else if (tick === limit && limit < state.maxTicks) {
      // A capped run still exercises a real terminal frame.
      commands = [{ cmd: 'RESIGN', faction }];
    } else {
      commands = [...computeAiCommands(state, faction), ...computeAiCommands(state, 'severia')];
      if (tick === 2) commands.push({ ...order, orderType: 'ATTACK_MOVE', x: target.x, z: target.z });
      if (tick === 5) commands.push({ ...order, orderType: 'STOP' });
    }
    recorder.record(tick, commands);
    sim.stepGameState(state, commands);
    assert.equal(state.tick, tick);
    ticks.push(snapshot(state));
    if (tick % 120 === 0 || state.done) checkpoint();
  }
  assert.ok(state.done, 'Battle did not terminate');

  const tape = JSON.parse(JSON.stringify(recorder.finalize(state)));
  assert.equal(tape.finalTick, state.tick);
  assert.equal(tape.finalHash, ticks.at(-1).hash);
  assert.equal(tape.winner, state.winner);
  let playback;
  for (let tick = 0; tick < ticks.length; tick++) {
    playback = sim.stepReplayPlayback(tape, tick, playback);
    assert.equal(playback.tick, tick);
    assert.deepEqual(snapshot(playback), ticks[tick], `Replay diverged at tick ${tick}`);
  }
  assert.deepEqual(terminal(playback), terminal(state));
  for (const [tick, commands] of tape.frames) ticks[tick].commands = commands;
  return { ticks, checkpoints, end: terminal(state) };
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { seeds: { type: 'string', default: '2026' }, ticks: { type: 'string', default: '900' } }
  });
  const seeds = values.seeds.split(',').map(Number);
  const limit = Number(values.ticks);
  assert.ok(positionals.length === 1 && positionals[0] && Number.isSafeInteger(limit) && limit >= 3 &&
    /^\d+(,\d+)*$/.test(values.seeds) && seeds.every(seed => seed <= 0xffffffff),
    'Usage: node scripts/qa/engine-parity.cjs BASELINE_DIR [--seeds 2026,2027] [--ticks 900]');
  for (const map of ['siversk', 'orchard', 'axle', 'laurelgate']) {
    for (const seed of seeds) {
      const label = `${map} seed=${seed}`;
      function run(cwd) {
        try {
          return JSON.parse(execFileSync(process.execPath, [__filename, '--worker', seed, limit], {
            cwd, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024,
            env: { ...process.env, CONTACT_FRONT_MAP: map }
          }));
        } catch (cause) {
          throw new Error(`${label} failed in ${cwd}`, { cause });
        }
      }
      const baseline = run(resolve(positionals[0]));
      const candidate = run(process.cwd());
      for (const [tick, expected] of baseline.ticks.entries()) {
        assert.deepEqual(candidate.ticks[tick], expected, `${label} diverged at tick ${tick}`);
      }
      assert.deepEqual(candidate.checkpoints, baseline.checkpoints, `${label} serialized state mismatch`);
      assert.deepEqual(candidate.end, baseline.end, `${label} terminal mismatch`);
      const { tick, winner, winReason } = candidate.end;
      console.log(`PASS ${label} tick=${tick} checkpoints=${candidate.checkpoints.length} hash=${candidate.ticks[tick].hash} winner=${winner} reason=${winReason}`);
    }
  }
}

if (process.argv[2] === '--worker') {
  require('node:fs').writeFileSync(1, JSON.stringify(trace(process.env.CONTACT_FRONT_MAP, +process.argv[3], +process.argv[4])));
} else {
  main();
}
