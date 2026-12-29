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

async function load(map, blood) {
  const bundle = await build({
    stdin: {resolveDir: game, contents: `
      export {mapId} from './scenario.js';
      export {INITIAL_VLS, getElevationAt} from './mapData.js';
      export {terrainObstruction, usingBlood} from './terrainSight.js';
      export {createReplayRecorder, stepReplayPlayback, computeStateHash} from './simCore.js';
    `},
    banner: {js: `const self={location:{search:'?map=${map}'}};`},
    define: { __SIGHT_WASM__: JSON.stringify(blood ? kernel.toString('base64') : null) },
    plugins: [{
      name: 'verify-sight-backend',
      setup(b) {
        b.onLoad({filter:/terrainSight\.js$/}, ({path}) => ({
          contents: fs.readFileSync(path,'utf8') + '\nexport const usingBlood = typeof cast === "function";'
        }));
      }
    }],
    format:'esm', bundle:true, write:false
  });
  const sim = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  assert.equal(sim.mapId, map);
  assert.equal(sim.usingBlood, blood);
  return sim;
}

function compare(run, validate) {
  const times = {js:[], blood:[]};
  for (let n = -warmup; n < pairs; n++) {
    for (const key of n % 2 ? ['blood','js'] : ['js','blood']) {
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

(async () => {
  const results = [];
  for (const map of ['orchard','axle','siversk','laurelgate']) {
    results.push(await measure(map));
    console.error(map, 'verified');
  }
  console.log(JSON.stringify({
    revision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    node:process.version, cpu:os.cpus()[0].model, platform:os.platform(), arch:os.arch(),
    kernelBytes:kernel.length, rays:240*160, ticks, seed, warmup, pairs, results
  },null,2));
})().catch(e => { console.error(e.message, e.stack?.split('\n').slice(1,3).join('\n').slice(0,250)); process.exitCode=1; });
