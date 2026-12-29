'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { buildSync } = require('esbuild');
const test = require('node:test');
const encoded = readFileSync(join(__dirname, '../../blood/sight.wasm'), 'base64');

function loadSight(map, module) {
  // Bundle like the replay worker. Separate instances prevent sharing the JS
  // raster or the module cache between the candidate and reference.
  const result = buildSync({
    stdin: { resolveDir: __dirname, contents: `
      export { mapId } from './scenario.js';
      export { terrainObstruction } from './terrainSight.js';
      export { createBloodSight } from './bloodSight.js';
    ` },
    define: { __SIGHT_WASM__: JSON.stringify(module) },
    banner: {js: `const self = {location:{search:'?map=${map}'}};`},
    format:'esm', bundle:true, write:false
  });
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
}

test('the shipped module runs with no host imports and can fall back when blocked', async () => {
  const module = new WebAssembly.Module(Buffer.from(encoded, 'base64'));
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  const { createBloodSight } = await loadSight('siversk', null);
  const h = new Float32Array([0,8]);
  const w = new Uint8Array(2);
  assert.equal(createBloodSight(encoded,h,w)(-480,-320,4,0,2.1,2.1,2,2,false), .25);
  assert.equal(createBloodSight('broken',h,w),null);
});

test('paired samples respect exact grid ties, first obstruction and an odd final lane', async () => {
  const { createBloodSight } = await loadSight('siversk', null);
  const h = new Float32Array(14);
  const w = new Uint8Array(14).fill(1);
  const kernel = () => createBloodSight(encoded,h,w);
  // Sample centers land on odd meter ties. The second sample goes to
  // column two, just below that tie it must still use column one.
  h[2] = 2;
  const cast = kernel();
  assert.equal(cast(-480,-320,6,0,2,2,3,2,false), .5);
  assert.equal(cast(-480,-320,6-1e-12,0,2,2,3,2,false), 2.5/3);
  h.fill(0);
  h[12] = 2;
  // First lane of the sixth pair completes the woods run, before the ridge.
  assert.equal(kernel()(-480,-320,24,0,2,2,12,2,true), -10.5/12);
  w[2] = 0;
  assert.equal(kernel()(-480,-320,24,0,2,2,12,2,true), 11.5/12);
  h.fill(0);
  assert.equal(kernel()(-480,-320,26,0,8,8,13,2,true), -12.5/13);
  assert.equal(kernel()(-480,-320,26,0,8.000001,8.000001,13,2,true), 0);
  // Deliberately short slices catch speculative height loads after a
  // first hit, and reads beyond the last valid sample on a clear ray.
  const short = createBloodSight(encoded,new Float32Array([0,2]),new Uint8Array(2));
  assert.equal(short(-480,-320,4,0,2,2,2,2,false), .25);
  assert.equal(short(-480,-320,3,0,3,3,3,1,false), 0);
});

for (const map of ['orchard','axle','siversk','laurelgate']) {
  test(map + ' Blood rays match JS obstruction and exact impact fraction', async () => {
    const js = await loadSight(map, null);
    const blood = await loadSight(map, encoded);
    assert.equal(blood.mapId,map);
    let seed = 2026;
    const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
    const point = () => ({x:960*random()-480, z:640*random()-320});
    function compare(a,b,state) {
      const expected = {}, actual = {};
      assert.equal(blood.terrainObstruction(state,a,b,actual), js.terrainObstruction(state,a,b,expected));
      assert.equal(actual.t,expected.t);
    }
    for (let i=0; i<2000; i++) compare(point(),point());
    const a={x:-480,z:-320}, b={x:480,z:320};
    compare(a,b);
    compare(b,a,{forests:[]});
    compare(a,b,{forests:[{x:0,z:0,radius:45}]});
    compare(a,b,{mapId:'map01',combatVersion:1});
    compare(a,{x:-492,z:-315});
    compare(a,{x:-478,z:-320});
  });
}
