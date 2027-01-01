#!/usr/bin/env node
// Bundle the shipping game and preserve the editable ES modules and GLBs in the checkout.
// All image and mesh payloads are copied byte-for-byte for the current asset set.
import { execFileSync } from 'node:child_process';
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compressModelDirectory } from './compressAssets.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const solo = process.argv.includes('--solo');
const DIST_DIR = path.join(ROOT_DIR, solo ? 'dist-solo' : 'dist');

// esbuild output names can differ between a worktree using symlinked
// dependencies and the release checkout even for byte-identical bundles.
function fingerprint(output, name) {
  const source = path.resolve(ROOT_DIR, output);
  const id = createHash('sha256').update(fs.readFileSync(source)).digest('hex').slice(0, 16);
  const dest = path.join(DIST_DIR, 'runtime', name+'-'+id+'.js');
  fs.renameSync(source, dest);
  return 'runtime/'+path.basename(dest);
}

const MAX_ASSET_BYTES = 24 * 1024 * 1024; // 24 MiB strict ceiling (< 25 MiB Cloudflare limit)

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  ensureDir(destDir);
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function walkFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

// Generate Cloudflare Static Assets _headers rules.
// Note: Cloudflare _headers matches URL pathnames only (not query strings), while
// every runtime /assets/models/*.glb fetch appends ?v=<sha256-16> from __MODEL_VERSIONS__
// (in assetSource.js & assetPriority.js). Changed GLBs always request a new ?v= cache key,
// so immutable 1-year caching is safe for delivered models. Unversioned audio files and
// manifests under /assets/audio/* use a short revalidating TTL so in-place voicebank
// updates propagate promptly instead of staying stale for weeks.
export function buildHeadersContent(soloBuild = false) {
  return [
    ...(soloBuild ? ['/*', '  X-Robots-Tag: noindex, nofollow', ''] : []),
    '/assets/models/*.glb',
    '  Content-Type: model/gltf-binary',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/textures/*',
    '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
    '',
    '/assets/audio/*',
    '  Cache-Control: public, max-age=300, must-revalidate',
    '',
    '/assets/audio/radio/*.ogg',
    '  Content-Type: audio/ogg',
    '',
    '/assets/audio/radio/*.m4a',
    '  Content-Type: audio/mp4',
    '',
    '/assets/audio/contact/*.ogg',
    '  Content-Type: audio/ogg',
    '',
    '/assets/audio/contact/*.m4a',
    '  Content-Type: audio/mp4',
    '',
    '/assets/audio/radio/manifest.json',
    '  Content-Type: application/json; charset=utf-8',
    '',
    '/runtime/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/models/shared/*.ktx2',
    '  Content-Type: image/ktx2',
    '',
    '/assets/models/shared/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/decoders/basis/*',
    '  Cache-Control: public, max-age=0, must-revalidate',
    ''
  ].join('\n');
}

async function main() {
  const t0 = Date.now();
  console.log(`[build_dist] Assembling Cloudflare Static Assets in ${DIST_DIR}...`);

  // Validate every bundled landscape before replacing the last good output.
  // The scene builds only the selected surface from the same bundled sources.
  execFileSync(process.execPath, [path.join(__dirname,'compileBattlefields.mjs')], {stdio:'inherit'});

  // Clean and recreate dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);

  // Non-destructively compress assets/models/*.glb (KHR_texture_basisu KTX2 with
  // EXT_texture_webp fallback + KHR_mesh_quantization + EXT_meshopt_compression +
  // shared texture deduplication) with SHA-256 content-hash caching.
  const modelsSrcDir = path.join(ROOT_DIR, 'assets', 'models');
  const modelsDestDir = path.join(DIST_DIR, 'assets', 'models');
  ensureDir(modelsDestDir);

  const compressSummary = await compressModelDirectory(modelsSrcDir, modelsDestDir, {
    maxAssetBytes: MAX_ASSET_BYTES
  });

  // Hash the delivered bytes after optimization and texture sharing. The
  // runtime uses these versions to invalidate only changed models in browsers.
  const modelVersions = {};
  for (const file of fs.readdirSync(modelsDestDir).sort()) {
    if (!file.endsWith('.glb')) continue;
    const data = fs.readFileSync(path.join(modelsDestDir, file));
    modelVersions[file] = createHash('sha256').update(data).digest('hex').slice(0,16);
  }

  // Keep workers off the cold path. The scene and main-thread fallback
  // must resolve the same versioned assets for this build.
  const shared = {
    __SOLO_BUILD__: String(solo),
    __LIGHTING_LAB__: 'false',
    __MODEL_VERSIONS__: JSON.stringify(modelVersions)
  };
  const workers = buildSync({
    absWorkingDir: ROOT_DIR,
    entryPoints: ['src/game/replayWorker.js', 'src/game/liveWorker.js', 'src/game/sceneWorker.js'],
    define: { ...shared, __LIGHTING_LAB__: String(process.argv.includes('--lighting-lab')), __SIGHT_WASM__: JSON.stringify(fs.readFileSync(path.join(ROOT_DIR, 'blood/sight.wasm'), 'base64')) },
    entryNames: 'runtime/[name]-[hash]',
    outdir: DIST_DIR,
    format: 'esm',
    bundle: true,
    minify: true,
    metafile: true
  });
  function workerUrl(name) {
    const entry = Object.entries(workers.metafile.outputs).find(([, meta]) =>
      meta.entryPoint === 'src/game/' + name + '.js');
    if (!entry) throw Error('Missing worker ' + name);
    const url = '/' + fingerprint(entry[0], name);
    console.log('[build_dist] ' + name + ' ' + url);
    return url;
  }

  // A single module avoids chained requests for Three, its addons and the
  // dynamically imported game controller. Only fingerprinted files are immutable.
  const result = buildSync({
    absWorkingDir: ROOT_DIR,
    entryPoints: ['src/app.js'],
    define: {
      ...shared,
      __SCENE_WORKER_URL__: JSON.stringify(workerUrl('sceneWorker')),
      __REPLAY_WORKER_URL__: JSON.stringify(workerUrl('replayWorker')),
      __LIVE_WORKER_URL__: JSON.stringify(workerUrl('liveWorker')),
      __SIGHT_WASM__: 'null'
    },
    entryNames: 'runtime/[name]-[hash]',
    outdir: DIST_DIR,
    format: 'esm',
    bundle: true,
    minify: true,
    metafile: true
  });
  const entry = Object.entries(result.metafile.outputs).find(([, meta]) => meta.entryPoint === 'src/app.js');
  const script = './' + fingerprint(entry[0], 'app');
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8')
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
    .replace('<script type="module" src="./src/app.js"></script>', () =>
      fs.readFileSync(path.join(ROOT_DIR, 'scripts/launchRecovery.html'), 'utf8') +
      `<script id="game-entry" type="module" src="${script}"></script>`)
    .replace('<head>', solo ? '<head>\n    <meta name="robots" content="noindex, nofollow" />' : '<head>');
  if (!html.includes(script) || html.includes('node_modules/')) throw Error('Could not update game entry point');
  if (solo) {
    const runtime = fs.readFileSync(path.join(DIST_DIR, script), 'utf8');
    if (/new WebSocket\(|CREATE_ROOM|JOIN_ROOM|data-(?:choice|set-mode)="mp"/.test(runtime)) {
      throw Error('Solo release still contains multiplayer controls or a socket client');
    }
  }
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html);
  console.log(`[build_dist] Bundled ${Object.keys(result.metafile.inputs).length} modules into ${script} (${formatMiB(entry[1].bytes)})`);
  for (const file of ['src/styles.css', 'src/fieldGallery.css', 'src/game/field.css', 'src/game/type.css', 'src/game/briefing.css', 'src/game/command.css', 'src/game/forcePlanner.css', 'src/game/campaign.css', 'src/game/campaignField.css','src/game/campaignRouteMap.css', 'src/game/wordmark.svg']) {
    const dest = path.join(DIST_DIR, file);
    ensureDir(path.dirname(dest));
    fs.copyFileSync(path.join(ROOT_DIR, file), dest);
  }
  fs.copyFileSync(path.join(ROOT_DIR, 'node_modules/three/LICENSE'), path.join(DIST_DIR, 'THREE-LICENSE.txt'));
  const basisSrcDir = path.join(ROOT_DIR, 'node_modules/three/examples/jsm/libs/basis');
  const basisDestDir = path.join(DIST_DIR, 'assets', 'decoders', 'basis');
  let copiedBasisFiles = 0;
  if (fs.existsSync(basisSrcDir)) {
    ensureDir(basisDestDir);
    for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm']) {
      const src = path.join(basisSrcDir, file);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(basisDestDir, file));
        copiedBasisFiles += 1;
      }
    }
  }
  if (compressSummary.textureMode === 'ktx2' && copiedBasisFiles < 2) {
    throw new Error('KTX2 build requires self-hosted basis_transcoder.js + basis_transcoder.wasm in assets/decoders/basis/');
  }
  copyDirRecursive(path.join(ROOT_DIR, 'guide'), path.join(DIST_DIR, 'guide'));
  copyDirRecursive(path.join(ROOT_DIR, 'assets', 'type'), path.join(DIST_DIR, 'assets', 'type'));
  copyDirRecursive(path.join(ROOT_DIR, 'docs', 'map-room'), path.join(DIST_DIR, 'map-room'));
  copyDirRecursive(path.join(ROOT_DIR, 'docs', 'campaign-endings'), path.join(DIST_DIR, 'campaign-endings'));
  for (const dir of ['docs/images/field', 'assets/model-previews']) {
    if (!copyDirRecursive(path.join(ROOT_DIR, dir), path.join(DIST_DIR, dir))) {
      throw Error('Missing Studio artwork in ' + dir);
    }
  }
  const previewCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'previews'),
    path.join(DIST_DIR, 'assets', 'previews')
  );
  const textureCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'textures'),
    path.join(DIST_DIR, 'assets', 'textures')
  );
  const audioCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'audio'),
    path.join(DIST_DIR, 'assets', 'audio')
  );
  console.log(
    `[build_dist] Copied ${previewCount} concept previews, ${textureCount} PBR terrain textures, and ${audioCount} audio assets`
  );

  // Write Cloudflare Static Assets _headers and .assetsignore.
  const headersContent = buildHeadersContent(solo);
  fs.writeFileSync(path.join(DIST_DIR, '_headers'), headersContent, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, '.assetsignore'), '*.tmp\n.DS_Store\n', 'utf8');

  // Verify every file in dist/ is strictly < 24 MiB
  const allFiles = walkFiles(DIST_DIR);
  let totalBytes = 0;
  let largestFile = { rel: '', size: 0 };
  const oversized = [];

  for (const filePath of allFiles) {
    const { size } = fs.statSync(filePath);
    const rel = path.relative(DIST_DIR, filePath);
    totalBytes += size;
    if (size > largestFile.size) {
      largestFile = { rel, size };
    }
    if (size >= MAX_ASSET_BYTES) {
      oversized.push({ rel, size });
    }
  }

  if (oversized.length > 0) {
    const details = oversized.map((f) => `${f.rel} (${formatMiB(f.size)})`).join(', ');
    throw new Error(`Assets exceed 24 MiB limit: ${details}`);
  }

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `[build_dist] SUCCESS in ${elapsedSec}s: ${allFiles.length} files, total ${formatMiB(totalBytes)}, ` +
      `largest file ${largestFile.rel} (${formatMiB(largestFile.size)} < 24.00 MiB)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
