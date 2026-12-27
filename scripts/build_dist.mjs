#!/usr/bin/env node
// Bundle the shipping game and preserve the editable ES modules and GLBs in the checkout.
// All image and mesh payloads are copied byte-for-byte for the current asset set.
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const solo = process.argv.includes('--solo');
const DIST_DIR = path.join(ROOT_DIR, solo ? 'dist-solo' : 'dist');

const BLENDER_PYTHON = path.join(ROOT_DIR, 'tools', 'blender', '4.5', 'python', 'bin', 'python3.11');
const OPTIMIZE_SCRIPT = path.join(ROOT_DIR, 'scripts', 'optimize_glb_sizes.py');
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

// Shipping a GLB for each pose used to ship the same multi-megabyte PNGs
// with every pose. Use standard glTF relative image URIs for large duplicates.
// Keep small images embedded to avoid a waterfall of tiny requests at launch.
function shareModelTextures(dir) {
  const images = new Map();
  const models = [];
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.glb'))) {
    const filename = path.join(dir, file);
    const bytes = fs.readFileSync(filename);
    const jsonEnd = 20 + bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.subarray(20, jsonEnd));
    const bin = bytes.subarray(jsonEnd + 8);
    const shared = [];
    for (const image of gltf.images || []) {
      const view = gltf.bufferViews[image.bufferView];
      if (!view || view.buffer !== 0 || view.byteLength < 512 * 1024) continue;
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png' }[image.mimeType];
      if (!ext) continue;
      const offset = view.byteOffset || 0;
      const data = bin.subarray(offset, offset + view.byteLength);
      if (data.length !== view.byteLength) throw Error('Truncated image in ' + file);
      const uri = 'shared/' + createHash('sha256').update(data).digest('hex') + '.' + ext;
      if (!images.has(uri)) images.set(uri, { data, count: 0 });
      images.get(uri).count++;
      shared.push({ image, uri });
    }
    if (shared.length) models.push({ filename, bytes, bin, gltf, shared });
  }

  ensureDir(path.join(dir, 'shared'));
  let saved = 0;
  for (const [uri, {data, count}] of images) {
    if (count < 2) continue;
    fs.writeFileSync(path.join(dir, uri), data);
    saved -= data.length;
  }
  for (const {filename, bytes, bin, gltf, shared} of models) {
    const removed = new Set();
    for (const {image, uri} of shared) {
      if (images.get(uri).count < 2) continue;
      removed.add(image.bufferView);
      delete image.bufferView;
      image.uri = uri;
    }
    if (!removed.size) continue;

    // Blender interleaves texture and geometry views. Reindex references,
    // including sparse accessors, and align each remaining view to four bytes.
    const index = new Map();
    let end = 0;
    const packed = Buffer.alloc(bin.length);
    gltf.bufferViews = gltf.bufferViews.filter((view, i) => {
      if (removed.has(i)) return false;
      if (view.buffer !== 0) throw Error('Expected a single embedded buffer in ' + filename);
      index.set(i, index.size);
      const start = view.byteOffset || 0;
      if (bin.copy(packed, end, start, start + view.byteLength) !== view.byteLength) {
        throw Error('Truncated buffer in ' + filename);
      }
      view.byteOffset = end;
      end += (view.byteLength + 3) & ~3;
      return true;
    });
    gltf.buffers[0].byteLength = end;
    const json = Buffer.from(JSON.stringify(gltf, (key, value) => {
      if (key !== 'bufferView') return value;
      if (!index.has(value)) throw Error('Dangling bufferView in ' + filename);
      return index.get(value);
    }));
    const padded = (json.length + 3) & ~3;
    const header = Buffer.alloc(28 + padded, 0x20);
    bytes.copy(header, 0, 0, 20);
    header.writeUInt32LE(header.length + end, 8);
    header.writeUInt32LE(padded, 12);
    json.copy(header, 20);
    header.writeUInt32LE(end, 20 + padded);
    header.write('BIN\0', 24 + padded);
    fs.writeFileSync(filename, Buffer.concat([header, packed.subarray(0, end)]));
    saved += bytes.length - header.length - end;
  }
  console.log(`[build_dist] Shared model textures saved ${formatMiB(saved)}`);
}

function main() {
  const t0 = Date.now();
  console.log(`[build_dist] Assembling Cloudflare Static Assets in ${DIST_DIR}...`);

  // Clean and recreate dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);

  // Copy assets/models/*.glb and optimize embedded textures
  const modelsSrcDir = path.join(ROOT_DIR, 'assets', 'models');
  const modelsDestDir = path.join(DIST_DIR, 'assets', 'models');
  ensureDir(modelsDestDir);

  let glbCount = 0;
  if (fs.existsSync(modelsSrcDir)) {
    for (const entry of fs.readdirSync(modelsSrcDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) {
        fs.copyFileSync(path.join(modelsSrcDir, entry.name), path.join(modelsDestDir, entry.name));
        glbCount += 1;
      }
    }
  }
  console.log(`[build_dist] Copied ${glbCount} .glb models to dist/assets/models/`);

  if (glbCount > 0) {
    const pyBin = fs.existsSync(BLENDER_PYTHON) ? BLENDER_PYTHON : 'python3';
    execFileSync(pyBin, [OPTIMIZE_SCRIPT, modelsDestDir, '--threshold-mib', '9.5', '--max-mib', '10.0'], {
      stdio: 'inherit'
    });
    shareModelTextures(modelsDestDir);
  }

  // Hash the delivered bytes after optimization and texture sharing. The
  // runtime uses these versions to invalidate only changed models in browsers.
  const modelVersions = {};
  for (const file of fs.readdirSync(modelsDestDir).sort()) {
    if (!file.endsWith('.glb')) continue;
    const data = fs.readFileSync(path.join(modelsDestDir, file));
    modelVersions[file] = createHash('sha256').update(data).digest('hex').slice(0,16);
  }

  // A single module avoids chained requests for Three, its addons and the
  // dynamically imported game controller. Only fingerprinted files are immutable.
  const result = buildSync({
    absWorkingDir: ROOT_DIR,
    entryPoints: ['src/app.js'],
    define: { __SOLO_BUILD__: String(solo), __MODEL_VERSIONS__: JSON.stringify(modelVersions) },
    entryNames: 'runtime/[name]-[hash]',
    outdir: DIST_DIR,
    format: 'esm',
    bundle: true,
    minify: true,
    metafile: true
  });
  const entry = Object.entries(result.metafile.outputs).find(([, meta]) => meta.entryPoint === 'src/app.js');
  const script = './' + path.relative(DIST_DIR, path.resolve(ROOT_DIR, entry[0])).split(path.sep).join('/');
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8')
    .replace(/<script type="importmap">[\s\S]*?<\/script>/, '')
    .replace('./src/app.js', script)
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
  for (const file of ['src/styles.css', 'src/game/field.css', 'src/game/type.css', 'src/game/briefing.css', 'src/game/command.css', 'src/game/wordmark.svg']) {
    const dest = path.join(DIST_DIR, file);
    ensureDir(path.dirname(dest));
    fs.copyFileSync(path.join(ROOT_DIR, file), dest);
  }
  fs.copyFileSync(path.join(ROOT_DIR, 'node_modules/three/LICENSE'), path.join(DIST_DIR, 'THREE-LICENSE.txt'));
  copyDirRecursive(path.join(ROOT_DIR, 'assets', 'type'), path.join(DIST_DIR, 'assets', 'type'));
  copyDirRecursive(path.join(ROOT_DIR, 'docs', 'map-room'), path.join(DIST_DIR, 'map-room'));
  const previewCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'previews'),
    path.join(DIST_DIR, 'assets', 'previews')
  );
  const textureCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'textures'),
    path.join(DIST_DIR, 'assets', 'textures')
  );
  console.log(
    `[build_dist] Copied ${previewCount} concept previews, and ${textureCount} PBR terrain textures`
  );

  // Write Cloudflare Static Assets _headers and .assetsignore.
  // Note: Cloudflare _headers matches URL pathnames only (not query strings), while
  // every runtime /assets/models/*.glb fetch appends ?v=<sha256-16> from __MODEL_VERSIONS__
  // (in assetSource.js & assetPriority.js). Changed GLBs always request a new ?v= cache key,
  // so immutable 1-year caching is safe for delivered models. Terrain textures are unversioned
  // paths, so they use a 7-day fresh + 30-day stale-while-revalidate lifetime instead.
  const headersContent = [
    ...(solo ? ['/*', '  X-Robots-Tag: noindex, nofollow', ''] : []),
    '/assets/models/*.glb',
    '  Content-Type: model/gltf-binary',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/textures/*',
    '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
    '',
    '/runtime/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/assets/models/shared/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    ''
  ].join('\n');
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

main();
