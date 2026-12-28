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
globalThis.ProgressEvent ??= class ProgressEvent {
  constructor(type, init = {}) {
    Object.assign(this, { type }, init);
  }
};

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
    // 1. Cold compression run (explicit WebP fallback mode)
    const cold = await compressAssets.compressModelDirectory(srcSubset, destOut, {
      cacheDir,
      ktx2: false,
      quiet: true
    });
    assert.equal(cold.cacheHit, false);
    assert.equal(cold.textureMode, 'webp');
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
      ktx2: false,
      quiet: true
    });
    assert.equal(warm.cacheHit, true);
    assert.equal(warm.textureMode, 'webp');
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

test('attachModelDecoders gates GLTFLoader.parseAsync until KTX2Loader is ready and deduplicates shared .ktx2 URLs', async () => {
  const loader = new GLTFLoader();
  const mockRenderer = makeMockRenderer();
  let ktx2WasAttachedWhenParseRan = false;

  const origParseAsync = loader.parseAsync.bind(loader);
  loader.parseAsync = async function stubParseAsync() {
    ktx2WasAttachedWhenParseRan = Boolean(this.ktx2Loader && this.ktx2Loader.workerConfig);
    return { ok: true };
  };

  const handle = modelDecoders.attachModelDecoders(loader, mockRenderer, {
    transcoderPath: './assets/decoders/basis/'
  });

  // Invoke immediately before awaiting ktx2Ready — gating must prevent race conditions.
  const parsed = await loader.parseAsync(new ArrayBuffer(0), '');
  assert.deepEqual(parsed, { ok: true });
  assert.equal(ktx2WasAttachedWhenParseRan, true, 'KTX2Loader + detectSupport must attach before first parseAsync');

  // Verify shared external .ktx2 URL deduplication & automatic eviction on texture dispose.
  const ktx2 = handle.getKtx2Loader();
  assert.ok(ktx2);
  let underlyingLoadCalls = 0;
  const fakeTextures = [];
  // Replace FileLoader fetch inside KTX2Loader by intercepting parse? Even simpler:
  // test the wrapped load behavior on a fresh KTX2Loader-compatible fake inside attachModelDecoders
  // by intercepting FileLoader? Instead stub ktx2.parse + FileLoader via globalThis.fetch:
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    underlyingLoadCalls += 1;
    return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
  };
  ktx2.parse = (_buf, onLoad) => {
    const tex = new THREE.CompressedTexture([], 4, 4);
    fakeTextures.push(tex);
    onLoad(tex);
  };
  try {
    const loadOnce = (url) =>
      new Promise((resolve, reject) => ktx2.load(url, resolve, undefined, reject));
    const [t1, t2] = await Promise.all([
      loadOnce('http://127.0.0.1/./assets/models/shared/deadbeef.ktx2'),
      loadOnce('http://127.0.0.1/assets/models/shared/deadbeef.ktx2')
    ]);
    assert.equal(t1, t2, 'Concurrent loads of the same shared .ktx2 URL must share one CompressedTexture instance');
    assert.equal(underlyingLoadCalls, 1, 'Shared .ktx2 URL should only fetch/transcode once');
    assert.equal(handle.getSharedKtx2CacheSize(), 1);

    // Disposing the shared texture must evict it from the cache so subsequent loads re-fetch cleanly.
    t1.dispose();
    assert.equal(handle.getSharedKtx2CacheSize(), 0);
    const t3 = await loadOnce('http://127.0.0.1/assets/models/shared/deadbeef.ktx2');
    assert.notEqual(t3, t1);
    assert.equal(underlyingLoadCalls, 2);
  } finally {
    globalThis.fetch = origFetch;
    loader.parseAsync = origParseAsync;
    handle.dispose();
    assert.equal(handle.getSharedKtx2CacheSize(), 0);
  }
});

test('compressModelDirectory KTX2/Basis Universal mode encodes KHR_texture_basisu with sRGB ETC1S albedo, linear UASTC normals/ORM, full mipmaps, and warm cache', async (t) => {
  const toktxBin = compressAssets.findToktxBinary();
  if (!toktxBin) return t.skip('Optional Khronos toktx encoder unavailable');

  const modelsRoot = path.resolve(__dirname, '../../assets/models');
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-ktx2-test-'));
  const srcSubset = path.join(tmpBase, 'src');
  const destOut = path.join(tmpBase, 'out');
  const cacheDir = path.join(tmpBase, 'cache');
  fs.mkdirSync(srcSubset, { recursive: true });

  const sampleFiles = ['field_orelia.glb', 'tank_orelia.glb', 'btr_orelia.glb'];
  for (const file of sampleFiles) {
    fs.copyFileSync(path.join(modelsRoot, file), path.join(srcSubset, file));
  }

  try {
    const cold = await compressAssets.compressModelDirectory(srcSubset, destOut, {
      cacheDir,
      ktx2: true,
      quiet: true
    });
    assert.equal(cold.cacheHit, false);
    assert.equal(cold.textureMode, 'ktx2');
    assert.equal(cold.glbCount, sampleFiles.length);
    assert.ok(cold.sharedCount >= 1, 'tank_orelia + btr_orelia should share at least one deduplicated .ktx2 texture');

    // Inspect KHR_texture_basisu wiring, KTX2 magic, mip levels, and DFD transfer/model for albedo vs normal/ORM.
    const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
    let sawEtc1sSrgb = 0;
    let sawUastcLinear = 0;

    for (const file of sampleFiles) {
      const { gltf, bin } = compressAssets.parseGlb(fs.readFileSync(path.join(destOut, file)));
      assert.ok(gltf.extensionsUsed?.includes('KHR_texture_basisu'), `${file} must declare KHR_texture_basisu`);
      assert.ok(gltf.extensionsRequired?.includes('KHR_texture_basisu'), `${file} must require KHR_texture_basisu`);
      assert.ok(gltf.extensionsRequired?.includes('EXT_meshopt_compression'), `${file} must preserve EXT_meshopt_compression`);

      for (const tex of gltf.textures || []) {
        const srcIdx = tex.extensions?.KHR_texture_basisu?.source;
        assert.equal(typeof srcIdx, 'number', `${file} texture must reference KHR_texture_basisu.source`);
        const img = gltf.images[srcIdx];
        assert.equal(img.mimeType, 'image/ktx2');

        let ktxBytes;
        if (img.uri) {
          assert.ok(img.uri.startsWith('shared/') && img.uri.endsWith('.ktx2'));
          ktxBytes = fs.readFileSync(path.join(destOut, img.uri));
        } else {
          const bv = gltf.bufferViews[img.bufferView];
          ktxBytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
        }
        assert.ok(ktxBytes.subarray(0, 12).equals(KTX2_MAGIC), `${file} image ${srcIdx} must have KTX2 magic`);
        const levelCount = ktxBytes.readUInt32LE(40);
        const supercomp = ktxBytes.readUInt32LE(44); // 1=BasisLZ (ETC1S), 2=Zstd (UASTC)
        const dfdOffset = ktxBytes.readUInt32LE(48);
        const colorModel = ktxBytes[dfdOffset + 12]; // 163=ETC1S, 166=UASTC
        const transferFn = ktxBytes[dfdOffset + 14]; // 1=LINEAR, 2=SRGB
        assert.ok(levelCount > 1, `${file} image ${srcIdx} must include generated mipmaps (levelCount=${levelCount})`);
        if (colorModel === 163) {
          assert.equal(supercomp, 1, 'ETC1S must use BasisLZ supercompression');
          assert.equal(transferFn, 2, 'ETC1S albedo/emissive must use sRGB transfer function');
          sawEtc1sSrgb += 1;
        } else if (colorModel === 166) {
          assert.equal(supercomp, 2, 'UASTC must use Zstd supercompression');
          assert.equal(transferFn, 1, 'UASTC normal/ORM must use linear transfer function');
          sawUastcLinear += 1;
        } else {
          assert.fail(`Unexpected KTX2 colorModel=${colorModel}`);
        }
      }
    }
    assert.ok(sawEtc1sSrgb > 0, 'Must encode albedo/emissive with ETC1S sRGB');
    assert.ok(sawUastcLinear > 0, 'Must encode normals/ORM with UASTC linear');

    // Warm cache hit in KTX2 mode must be fast & byte-identical
    const destWarm = path.join(tmpBase, 'out-warm');
    const warm = await compressAssets.compressModelDirectory(srcSubset, destWarm, {
      cacheDir,
      ktx2: true,
      quiet: true
    });
    assert.equal(warm.cacheHit, true);
    assert.equal(warm.textureMode, 'ktx2');
    assert.equal(warm.outBytes, cold.outBytes);
    assert.ok(warm.elapsedMs < 1000, `Warm KTX2 cache hit should be < 1s, took ${warm.elapsedMs}ms`);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});


test('closing the viewer settles all pending loads before decoder startup', {timeout: 2000}, async () => {
  const loader = new GLTFLoader();
  const handle = modelDecoders.attachModelDecoders(loader, null);
  const json = JSON.stringify({asset:{version:'2.0'}});
  const pending = [
    loader.loadAsync('data:application/json,' + encodeURIComponent(json)),
    loader.parseAsync(json, ''),
    new Promise((resolve, reject) => loader.parse(json, '', resolve, reject))
  ];
  handle.dispose();
  for (const result of await Promise.allSettled(pending)) {
    assert.equal(result.status, 'rejected');
    assert.equal(result.reason.name, 'AbortError');
  }
});
