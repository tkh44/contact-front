#!/usr/bin/env node
/**
 * Assembles /home/tkh/Work/iron-crossing/dist/ for Cloudflare Workers Static Assets:
 *  1. Copies index.html -> dist/index.html and rewrites ./node_modules/three/ -> ./vendor/three/
 *  2. Copies ONLY required Three.js runtime files (build/three.module.js, build/three.core.js, examples/jsm/**)
 *  3. Copies src/** -> dist/src/** (excluding Node-only CLI benchmark if desired, or keeping pure ES modules intact)
 *     and assets/previews/** -> dist/assets/previews/**
 *  4. Copies assets/models/*.glb -> dist/assets/models/ and runs scripts/optimize_glb_sizes.py so every .glb < 10 MiB
 *  5. Writes dist/_headers (proper MIME + immutable/revalidate caching) and dist/.assetsignore
 *  6. Verifies every single file in dist/ is < 24 MiB (Cloudflare Workers Static Assets 25 MiB limit)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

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

function main() {
  const t0 = Date.now();
  console.log(`[build_dist] Assembling Cloudflare Static Assets in ${DIST_DIR}...`);

  // Clean and recreate dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);

  // 1. Copy index.html and rewrite ./node_modules/three/ -> ./vendor/three/
  const indexSrc = path.join(ROOT_DIR, 'index.html');
  if (!fs.existsSync(indexSrc)) {
    throw new Error(`Missing ${indexSrc}`);
  }
  const rawHtml = fs.readFileSync(indexSrc, 'utf8');
  const rewrittenHtml = rawHtml.replaceAll('./node_modules/three/', './vendor/three/');
  if (!rewrittenHtml.includes('./vendor/three/build/three.module.js')) {
    throw new Error('Failed to rewrite Three.js importmap in dist/index.html');
  }
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), rewrittenHtml, 'utf8');
  console.log('[build_dist] Wrote dist/index.html (importmap -> ./vendor/three/)');

  // 2. Copy minimal Three.js runtime files
  const threeBuildSrc = path.join(ROOT_DIR, 'node_modules', 'three', 'build');
  const threeBuildDest = path.join(DIST_DIR, 'vendor', 'three', 'build');
  ensureDir(threeBuildDest);
  for (const fileName of ['three.module.js', 'three.core.js']) {
    const srcFile = path.join(threeBuildSrc, fileName);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(threeBuildDest, fileName));
    }
  }
  const jsmCount = copyDirRecursive(
    path.join(ROOT_DIR, 'node_modules', 'three', 'examples', 'jsm'),
    path.join(DIST_DIR, 'vendor', 'three', 'examples', 'jsm')
  );
  console.log(`[build_dist] Copied Three.js runtime + ${jsmCount} JSM addon modules into dist/vendor/three/`);

  // 3. Copy src/**, assets/previews/**, and assets/textures/**
  const srcCount = copyDirRecursive(path.join(ROOT_DIR, 'src'), path.join(DIST_DIR, 'src'));
  const previewCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'previews'),
    path.join(DIST_DIR, 'assets', 'previews')
  );
  const textureCount = copyDirRecursive(
    path.join(ROOT_DIR, 'assets', 'textures'),
    path.join(DIST_DIR, 'assets', 'textures')
  );
  console.log(
    `[build_dist] Copied ${srcCount} src files, ${previewCount} concept previews, and ${textureCount} PBR terrain textures`
  );

  // 4. Copy assets/models/*.glb and optimize embedded textures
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
  }

  // 5. Write Cloudflare Static Assets _headers and .assetsignore
  const headersContent = [
    '/assets/models/*.glb',
    '  Content-Type: model/gltf-binary',
    '  Cache-Control: public, max-age=86400',
    '',
    '/assets/textures/*',
    '  Cache-Control: public, max-age=86400',
    '',
    '/vendor/three/*',
    '  Cache-Control: public, max-age=604800, immutable',
    ''
  ].join('\n');
  fs.writeFileSync(path.join(DIST_DIR, '_headers'), headersContent, 'utf8');
  fs.writeFileSync(path.join(DIST_DIR, '.assetsignore'), '*.tmp\n.DS_Store\n', 'utf8');

  // 6. Verify every file in dist/ is strictly < 24 MiB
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
