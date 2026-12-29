// Run from the repo root after npm ci. Only the final JSON goes to stdout.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { build } = require('esbuild');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');

const game = join(__dirname, '../src/game');
const kernel = fs.readFileSync(join(__dirname, '../blood/sight.wasm'));
const ticks = 1500, seed = 2026, warmup = 5, pairs = 12;

async function load(map, blood, {capture=false,wasm=kernel}={}) {
  const bundle = await build({
    stdin: {resolveDir: game, contents: `
      export {mapId} from './scenario.js';
      export {INITIAL_VLS, getElevationAt} from './mapData.js';
      export {terrainObstruction, usingBlood${capture ? ',trace' : ''}} from './terrainSight.js';
      export {orchardStress, stressOrders, STRESS_TICKS} from './orchardStress.js';
      export {createReplayRecorder, stepReplayPlayback, stepGameState, computeStateHash} from './simCore.js';
    `},
    banner: {js: `const self={location:{search:'?map=${map}'}};`},
    define: { __SIGHT_WASM__: JSON.stringify(blood ? wasm.toString('base64') : null) },
    plugins: [{
      name: 'verify-sight-backend',
      setup(b) {
        b.onLoad({filter:/terrainSight\.js$/}, ({path}) => {
          let source = fs.readFileSync(path,'utf8');
          if (capture) {
            source = source.replace('export function terrainObstruction', 'function originalCast') + `
              export const trace = [];
              const point = p => ({x:p.x,z:p.z,y:p.y});
              export function terrainObstruction(state,viewer,target,hit) {
                const sample = hit ?? {};
                const result = originalCast(state,viewer,target,sample);
                trace.push({from:point(viewer),to:point(target),result,t:sample.t});
                return result;
              }
            `;
          }
          return {contents:source + '\nexport const usingBlood = typeof cast === "function";'};
        });
      }
    }],
    format:'esm', bundle:true, write:false
  });
  const sim = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  assert.equal(sim.mapId, map);
  assert.equal(sim.usingBlood, blood);
  return sim;
}

function compare(run, validate, keys=['js','blood']) {
  const times = Object.fromEntries(keys.map(key => [key,[]]));
  for (let n = -warmup; n < pairs; n++) {
    for (let j=0; j<keys.length; j++) {
      const key = keys[(n + keys.length * warmup + j) % keys.length];
      const t = performance.now();
      const result = run(key);
      const elapsed = performance.now() - t;
      validate(key, result);
      if (n >= 0) times[key].push(+elapsed.toFixed(3));
    }
  }
  return times;
}

async function measure(map) {
  const sims = {js: await load(map,false), blood: await load(map,true)};
  const js = sims.js;
  // The same four-metre cell centres as blood/atlas/generate.cjs, first objective.
  const v = js.INITIAL_VLS[0];
  const eye = {...v, y:js.getElevationAt(v.x,v.z)};
  const points = Array.from({length:240*160}, (_,i) => {
    const x = i%240*4-478, z = Math.floor(i/240)*4-318;
    return {x,z,y:js.getElevationAt(x,z)};
  });
  const plots = {js:new Uint8Array(points.length), blood:new Uint8Array(points.length)};
  function draw(key) {
    const out = plots[key], cast = sims[key].terrainObstruction;
    for (let i = 0; i < points.length; i++) {
      const hit = cast(null, eye, points[i]);
      out[i] = hit === 'RIDGE' ? 1 : hit === 'WOODS' ? 2 : 0;
    }
    return out;
  }
  const reference = draw('js').slice();
  const plotMs = compare(draw, (_, out) => assert.deepEqual(out,reference));

  // Same synthetic order and seed used by replayWorker.test.cjs. No private recordings.
  const tape = js.createReplayRecorder({seed,autoStartBattle:true});
  tape.record(20,[{cmd:'ORDER_UNITS', faction:'orelia', unitIds:['orelia_2'],
    orderType:'ATTACK_MOVE', x:15, z:10}]);
  const replay = key => sims[key].stepReplayPlayback(tape,ticks);
  const finalHash = js.computeStateHash(replay('js'));
  const replayMs = compare(replay, (key, state) => {
    assert.equal(state.tick,ticks);
    assert.equal(sims[key].computeStateHash(state),finalHash);
  });
  return {map, objective:v.name, plotMs, replayMs, finalHash};
}

// node scripts/bench_blood.cjs --rays [previous.wasm]
// Capture once in a disposable JS bundle, then time only the uninstrumented
// sight calls. Both sides advance so the opening minutes include contact.
async function battleRays(map, previous) {
  const capture = await load(map, false, {capture:true});
  const tape = capture.createReplayRecorder({seed,autoStartBattle:true});
  const units = capture.stepReplayPlayback(tape,1).units;
  tape.record(20, ['orelia','severia'].map(faction => ({
    cmd:'ORDER_UNITS', faction, orderType:'ATTACK_MOVE', x:15, z:10,
    unitIds:units.filter(u => u.faction === faction).map(u => u.id)
  })));
  capture.trace.length = 0;
  const end = 1800;
  const finalHash = capture.computeStateHash(capture.stepReplayPlayback(tape,end));
  const rays = capture.trace;
  assert.ok(rays.length > 0);
  const sims = {js:await load(map,false), blood:await load(map,true)};
  if (previous) sims.previous = await load(map,true,{wasm:previous});
  const hit = {};
  for (const sim of Object.values(sims)) {
    assert.equal(sim.computeStateHash(sim.stepReplayPlayback(tape,end)),finalHash);
    const cast = sim.terrainObstruction;
    for (const {from,to,result,t} of rays) {
      assert.equal(cast(null,from,to,hit),result);
      if (result) assert.equal(hit.t,t);
    }
  }
  const blocked = rays.filter(r => r.result).length;
  const rayMs = compare(key => {
    const cast = sims[key].terrainObstruction;
    let count = 0;
    for (const ray of rays) if (cast(null,ray.from,ray.to,hit)) count++;
    return count;
  }, (_, count) => assert.equal(count,blocked),Object.keys(sims));
  return {map,finalHash,ticks:end,rays:rays.length,blocked,rayMs};
}

// node scripts/bench_blood.cjs --stress [previous.wasm]
// This is the simulation portion of /play/?map=orchard&stress=1. Terrain
// rays alone do not exercise the building candidate mask or narrow phase.
async function stress(previous) {
  const map = 'orchard';
  const sims = {js:await load(map,false), blood:await load(map,true)};
  if (previous) sims.previous = await load(map,true,{wasm:previous});
  const run = key => {
    const sim = sims[key], state = sim.orchardStress();
    const checkpoints = [];
    for (let i=1; i<=sim.STRESS_TICKS; i++) {
      sim.stepGameState(state,sim.stressOrders(state));
      if (i % 300 === 0) checkpoints.push(sim.computeStateHash(state));
    }
    assert.equal(state.tick,sim.STRESS_TICKS);
    return checkpoints;
  };
  const checkpoints = run('js');
  const battleMs = compare(run, (_,hashes)=>assert.deepEqual(hashes,checkpoints),Object.keys(sims));
  return {map,checkpoints,ticks:sims.js.STRESS_TICKS,battleMs};
}

(async () => {
  const trace = process.argv[2] === '--rays';
  const battle = process.argv[2] === '--stress';
  const previous = (trace || battle) && process.argv[3] ? fs.readFileSync(process.argv[3]) : null;
  const results = [];
  if (battle) results.push(await stress(previous));
  else for (const map of ['orchard','axle','siversk','laurelgate']) {
    results.push(trace ? await battleRays(map,previous) : await measure(map));
    console.error(map, 'verified');
  }
  console.log(JSON.stringify({
    revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    node:process.version, cpu:os.cpus()[0].model, platform:os.platform(), arch:os.arch(),
    kernelBytes:kernel.length, ...(trace || battle ? {previousBytes:previous?.length} : {rays:240*160,ticks}), seed, warmup, pairs, results
  },null,2));
})().catch(e => { console.error(e.message, e.stack?.split('\n').slice(1,3).join('\n').slice(0,250)); process.exitCode=1; });
