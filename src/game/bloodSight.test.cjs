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
