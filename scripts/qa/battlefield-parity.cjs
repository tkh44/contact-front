// Run at the repo root with npm run test:maps. Match the Map Lab module aliases and baseline surface bytes from dde60d4.
const { build } = require('esbuild'),
  { resolve } = require('node:path'),
  { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const here = resolve('src/mapLab'),
  mapFiles = {
    laurelGateMission: 'pass-rules.js',
    scenario: 'scenario.js',
    orchardData: 'terrain.js',
    mapData: 'world.js',
  };
const input = `import {BattleRenderer} from './src/game/battleRenderer.js';import * as m from './src/mapLab/world.js';export function check(){const tex=BattleRenderer.prototype._buildRoadMask.call({_fowTexture:{addEventListener(){}}},m.MAP_BOUNDS);return tex.image.data;}`;
const siversk = 'a50cd8aa23043950',
  gate = 'd2807dd9f87180e6',
  orchard = 'c33ffea8bb8859d6',
  dusk = '0b4e207ed2c943f2';
const expected = {
  siversk,
  gate,
  right: gate,
  anne: '98d15bb7ac207ab5',
  light: orchard,
  last: orchard,
  orchard,
  estate: 'f6d8083439ec81e8',
  veyra: 'b2c076b78cb33a0d',
  plain: '2079ae79d52d0ea2',
  yard: 'cbe736de737f8669',
  dusk,
  shift: dusk,
};
build({
  stdin: { contents: input, resolveDir: process.cwd() },
  write: false,
  format: 'iife',
  globalName: 'trial',
  bundle: true,
  platform: 'node',
  packages: 'external',
  plugins: [
    {
      name: 'lab',
      setup(b) {
        b.onResolve({ filter: /^\.\/(scenario|orchardData|mapData|laurelGateMission)\.js$/ }, (args) => {
          if (args.resolveDir !== resolve('src/game')) return;
          return { path: resolve(here, mapFiles[args.path.slice(2, -3)]) };
        });
      },
    },
  ],
})
  .then((res) => {
    const check = Function('fieldKey', 'require', res.outputFiles[0].text + ';return trial.check()');
    for (const [key, prefix] of Object.entries(expected)) {
      try {
        const buf = check(key, require),
          hash = createHash('sha256').update(buf).digest('hex');
        console.log(key, buf.length, hash);
        assert.equal(buf.length, key === 'estate' ? 8294400 : 2457600, key);
        assert.equal(hash.slice(0, 16), prefix, key);
      } catch (e) {
        console.error(key, e.message);
        process.exitCode = 1;
      }
    }
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
