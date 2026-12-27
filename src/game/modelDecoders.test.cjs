const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
require('./runSimCli.js');

globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({ width: 512, height: 512, close() {} });

let THREE;
let GLTFLoader;
let modelDecoders;
let compressAssets;
let soldierRig;

before(async () => {
  THREE = await import('three');
  ({ GLTFLoader } = require('three/addons/loaders/GLTFLoader.js'));
  modelDecoders = require('./modelDecoders.js');
  compressAssets = await import(pathToFileURL(path.resolve(__dirname, '../../scripts/compressAssets.mjs')).href);
  soldierRig = require('./soldierRig.js');
});

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function makeMockRenderer() {
  const checked = [];
  return {
    checked,
    extensions: {
      has(name) {
        checked.push(name);
        return false;
      }
    },
    capabilities: { isWebGL2: true }
  };
}

test('attachModelDecoders wires MeshoptDecoder synchronously and KTX2Loader cleanly with idempotent dispose', async () => {
  const loader = new GLTFLoader();
  const mockRenderer = makeMockRenderer();
  let attachedMeshopt = null;
  let attachedKtx2 = null;

  const origSetMeshopt = loader.setMeshoptDecoder.bind(loader);
  const origSetKtx2 = loader.setKTX2Loader.bind(loader);
  loader.setMeshoptDecoder = (dec) => {
    attachedMeshopt = dec;
    return origSetMeshopt(dec);
  };
  loader.setKTX2Loader = (ktx2) => {
    attachedKtx2 = ktx2;
    return origSetKtx2(ktx2);
  };

  const handle = modelDecoders.attachModelDecoders(loader, mockRenderer, {
    transcoderPath: './assets/decoders/basis/'
  });

  assert.equal(handle.hasMeshopt, true);
  assert.equal(attachedMeshopt, modelDecoders.getMeshoptDecoder());
  assert.equal(await handle.meshoptReady, true);

  const ktx2 = await handle.ktx2Ready;
  assert.ok(ktx2, 'KTX2Loader should resolve and attach');
  assert.equal(attachedKtx2, ktx2);
  assert.equal(handle.getKtx2Loader(), ktx2);
  assert.ok(mockRenderer.checked.length > 0, 'detectSupport should query WebGL extensions');

  handle.dispose();
  handle.dispose();
  assert.equal(handle.isDisposed(), true);
  assert.equal(handle.getKtx2Loader(), null);
});

test('attachModelDecoders handles null renderer, enableKtx2=false, and early disposal without leaks', async () => {
  const loader1 = new GLTFLoader();
  const h1 = modelDecoders.attachModelDecoders(loader1, null, { enableKtx2: false });
  assert.equal(h1.hasMeshopt, true);
  assert.equal(await h1.ktx2Ready, null);
  h1.dispose();

  const loader2 = new GLTFLoader();
  const h2 = modelDecoders.attachModelDecoders(loader2, null);
  h2.dispose();
  const resolved = await h2.ktx2Ready;
  assert.equal(resolved, null, 'Disposing before async KTX2Loader import resolves must not leak a loader');
  assert.equal(h2.getKtx2Loader(), null);
});

test('encodeMeshoptVertexBuffer & encodeMeshoptIndexSequence round-trip bit-exact via MeshoptDecoder', async () => {
  const decoder = modelDecoders.getMeshoptDecoder();
  await decoder.ready;

  // Vertex buffers covering all 4 group modes (0-bit, 2-bit+escape, 4-bit+escape, 8-bit),
  // multi-block (>256), non-multiple-of-16 tail, and strides 4/8/12/16.
  const cases = [
    { count: 32, stride: 4, fill: () => 0 },
    { count: 67, stride: 4, fill: (v, b) => (v * 2 + b) & 0xff },
    { count: 254, stride: 12, fill: (v, b) => (v === 253 ? 15 : (v * 3 + b * 7)) & 0xff },
    { count: 530, stride: 8, fill: (v, b) => (Math.floor(Math.sin(v * 0.25 + b) * 120) + 128) & 0xff },
    { count: 311, stride: 16, fill: (v, b) => ((v * 37 + b * 19) ^ (v >> 2)) & 0xff }
  ];

  for (const c of cases) {
    const src = new Uint8Array(c.count * c.stride);
    for (let v = 0; v < c.count; v++) {
      for (let b = 0; b < c.stride; b++) src[v * c.stride + b] = c.fill(v, b);
    }
    const encoded = compressAssets.encodeMeshoptVertexBuffer(src, c.count, c.stride);
    const decoded = new Uint8Array(src.length);
    decoder.decodeGltfBuffer(decoded, c.count, c.stride, encoded, 'ATTRIBUTES');
    assert.deepEqual(decoded, src, `ATTRIBUTES round-trip mismatch for ${c.count}x${c.stride}`);
  }

  // uint16 & uint32 index sequences
  for (const idxSize of [2, 4]) {
    const count = 240;
    const src = new Uint8Array(count * idxSize);
    const dv = new DataView(src.buffer);
    for (let i = 0; i < count; i++) {
      const val = i % 3 === 0 ? i : i % 3 === 1 ? i + 2 : Math.max(0, i - 5);
      if (idxSize === 2) dv.setUint16(i * 2, val, true);
      else dv.setUint32(i * 4, val * 17, true);
    }
    const encoded = compressAssets.encodeMeshoptIndexSequence(src, count, idxSize);
    const decoded = new Uint8Array(src.length);
    decoder.decodeGltfBuffer(decoded, count, idxSize, encoded, 'INDICES');
    assert.deepEqual(decoded, src, `INDICES round-trip mismatch for size=${idxSize}`);
  }
});

test('compressModelDirectory compresses real GLBs non-destructively while preserving minY, 19-bone skinning, animations, AO & emissives', async () => {
  const modelsRoot = path.resolve(__dirname, '../../assets/models');
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-compress-test-'));
  const srcSubset = path.join(tmpBase, 'src');
  const destOut = path.join(tmpBase, 'out');
  const cacheDir = path.join(tmpBase, 'cache');
  fs.mkdirSync(srcSubset, { recursive: true });

  const sampleFiles = [
    'field_orelia.glb',
    'field_severia.glb',
    'park_gateway_arch.glb',
    'visitor_lodge.glb',
    'tank_orelia.glb',
    'tank_severia.glb'
  ];

  const srcHashesBefore = new Map();
  for (const file of sampleFiles) {
    const origPath = path.join(modelsRoot, file);
    const copyPath = path.join(srcSubset, file);
    fs.copyFileSync(origPath, copyPath);
    srcHashesBefore.set(file, sha256(fs.readFileSync(copyPath)));
  }

  try {
    // 1. Cold compression run
    const cold = await compressAssets.compressModelDirectory(srcSubset, destOut, {
      cacheDir,
      quiet: true
    });
    assert.equal(cold.cacheHit, false);
    assert.equal(cold.glbCount, sampleFiles.length);
    assert.ok(cold.sharedCount >= 1, 'tank_orelia + tank_severia should share at least one deduplicated texture');
    const reductionPct = (1 - cold.outBytes / cold.rawBytes) * 100;
    assert.ok(reductionPct >= 45, `Expected >= 45% compression, got ${reductionPct.toFixed(1)}%`);

    // Source files strictly untouched
    for (const file of sampleFiles) {
      assert.equal(sha256(fs.readFileSync(path.join(srcSubset, file))), srcHashesBefore.get(file));
    }

    // 2. Parse every compressed GLB through GLTFLoader + attachModelDecoders (mocking external shared URI fetches)
    const parseGlbWithDecoders = async (filePath) => {
      const buf = fs.readFileSync(filePath);
      const loader = new GLTFLoader();
      const handle = modelDecoders.attachModelDecoders(loader, null, { enableKtx2: false });
      await handle.meshoptReady;
      // For Node parsing of external shared/*.webp URIs, stub fetch to serve from destOut
      const origFetch = globalThis.fetch;
      globalThis.fetch = async (url) => {
        const rel = String(url).replace(/^\/?/, '');
        const full = path.join(destOut, rel);
        if (fs.existsSync(full)) {
          const data = fs.readFileSync(full);
          return new Response(data, { status: 200, headers: { 'Content-Type': 'image/webp' } });
        }
        return origFetch(url);
      };
      try {
        return await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
      } finally {
        globalThis.fetch = origFetch;
        handle.dispose();
      }
    };

    const parseRawGlb = async (filePath) => {
      const buf = fs.readFileSync(filePath);
      return new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
    };

    // Verify exact bounding boxes / minY, vertex colors, emissives, and 19-bone SkinnedMesh + animations
    for (const file of ['field_orelia.glb', 'park_gateway_arch.glb', 'visitor_lodge.glb', 'tank_orelia.glb']) {
      const origGltf = await parseRawGlb(path.join(srcSubset, file));
      const compGltf = await parseGlbWithDecoders(path.join(destOut, file));

      const origBox = new THREE.Box3().setFromObject(origGltf.scene);
      const compBox = new THREE.Box3().setFromObject(compGltf.scene);
      assert.ok(Math.abs(origBox.min.y - compBox.min.y) < 1e-4, `${file} minY drifted: ${origBox.min.y} vs ${compBox.min.y}`);
      assert.ok(Math.abs(origBox.max.y - compBox.max.y) < 1e-4, `${file} maxY drifted`);
      assert.ok(origBox.min.distanceTo(compBox.min) < 1e-4, `${file} Box3.min drifted`);
      assert.ok(origBox.max.distanceTo(compBox.max) < 1e-4, `${file} Box3.max drifted`);

      let origColorMeshes = 0;
      let compColorMeshes = 0;
      let origEmissives = 0;
      let compEmissives = 0;
      origGltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry?.attributes?.color) origColorMeshes++;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if (m?.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)) origEmissives++;
      });
      compGltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry?.attributes?.color) compColorMeshes++;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if (m?.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)) compEmissives++;
      });
      assert.equal(compColorMeshes, origColorMeshes, `${file} COLOR_0 mesh count mismatch`);
      assert.equal(compEmissives, origEmissives, `${file} emissive material count mismatch`);

      if (file === 'field_orelia.glb') {
        assert.equal(compGltf.animations.length, origGltf.animations.length, 'Animation clip count must match');
        const tpl = soldierRig.extractSoldierRigTemplate(compGltf, 'orelia');
        const rig = soldierRig.createSoldierRig(tpl, 'orelia', 'rifle');
        assert.equal(rig.skeleton.bones.length, 19, 'Compressed field_orelia.glb must preserve 19-bone SkinnedMesh');
        soldierRig.disposeSoldierRig(rig);
        soldierRig.disposeRoleKitCache();
      }
    }

    // 3. Warm cache hit produces identical output quickly
    const destWarm = path.join(tmpBase, 'out-warm');
    const warm = await compressAssets.compressModelDirectory(srcSubset, destWarm, {
      cacheDir,
      quiet: true
    });
    assert.equal(warm.cacheHit, true);
    assert.equal(warm.outBytes, cold.outBytes);
    for (const file of sampleFiles) {
      assert.equal(
        sha256(fs.readFileSync(path.join(destWarm, file))),
        sha256(fs.readFileSync(path.join(destOut, file)))
      );
    }
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
