// A local playtest build that opens from disk. Classic scripts can load sibling
// files on file://, where browsers restrict ES module imports and fetch().
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { mkdir, readFile, readdir, writeFile, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'playtest');
await mkdir(out, { recursive: true });
for (const name of ['src/styles.css','src/fieldGallery.css','docs/images/field','assets/model-previews','src/game/field.css','src/game/type.css', 'src/game/briefing.css', 'src/game/command.css', 'src/game/forcePlanner.css', 'src/game/campaign.css', 'src/game/campaignField.css','src/game/campaignRouteMap.css', 'src/game/wordmark.svg','assets/previews','assets/type','assets/audio']) {
  await cp(path.join(root, name), path.join(out, name), { recursive: true });
}

const read = name => readFile(path.join(root, name), 'utf8');
const html = (await read('index.html'))
  .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
  .replace('<script type="module" src="./src/app.js"></script>', '<script src="./terrain.js"></script><script src="./game.js"></script>');
await writeFile(path.join(out, 'index.html'), html);
const images = {};
for (const file of await readdir(path.join(root, 'assets/textures/terrain'))) {
  if (!file.endsWith('.jpg')) continue;
  const name = './assets/textures/terrain/' + file;
  images[name] = 'data:image/jpeg;base64,' + await readFile(path.join(root, name), 'base64');
}
await writeFile(path.join(out, 'terrain.js'), 'window.fieldTextures=' + JSON.stringify(images) + ';');
const modelsDir = path.join(out, 'assets/models');
await mkdir(modelsDir, { recursive: true });
let originalBytes = 0, packedBytes = 0;
for (const file of await readdir(path.join(root, 'assets/models'))) {
  if (!file.endsWith('.glb')) continue;
  // file:// has no HTTP compression. Shrink geometry before encoding it as
  // script text, retaining the exact GLB (including all embedded textures).
  const source = await readFile(path.join(root, 'assets/models', file));
  const data = gzipSync(source, {level: 3}).toString('base64');
  originalBytes += 4 * Math.ceil(source.length / 3);
  packedBytes += data.length;
  await writeFile(path.join(modelsDir, file + '.js'), "document.currentScript.model='" + data + "';");
}
console.log('Lossless offline model savings:', ((originalBytes - packedBytes) / 1048576).toFixed(2), 'MiB');
await cp(path.join(root, 'node_modules/three/LICENSE'), path.join(out, 'THREE-LICENSE.txt'));
const audioManifest = JSON.parse(await read('assets/audio/radio/manifest.json'));
await build({
  absWorkingDir: root,
  entryPoints: ['src/app.js'],
  define: {
    __AUDIO_MANIFEST__: JSON.stringify(audioManifest)
  },
  bundle: true,
  format: 'iife',
  minify: true,
  outfile: path.join(out, 'game.js'),
  plugins: [{
    name: 'disk-assets',
    setup(build) {
      build.onResolve({ filter: /\/assetSource\.js$/ }, () => ({ path: path.join(root, 'scripts/localAssets.js') }));
    }
  }]
});
console.log('Open', path.join(out, 'index.html'));
