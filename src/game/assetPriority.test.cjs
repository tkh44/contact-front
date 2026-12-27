'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');

const {
  TIER0_HERO_MODELS,
  classifyAssetTier,
  getFetchPriorityForTier,
  resolveVersionedModelUrl,
  createPriorityGltfFetcher,
  AssetPriorityLoader
} = require('./assetPriority.js');
const { mountReconReveal, formatReconStatus } = require('./reconReveal.js');

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeFakeHost() {
  const attrs = new Map();
  const styles = new Map();
  const labelEl = { textContent: '' };
  const veilEl = {
    id: '',
    className: '',
    hidden: false,
    dataset: {},
    innerHTML: '',
    setAttribute(k, v) { attrs.set(k, v); },
    getAttribute(k) { return attrs.get(k); },
    style: {
      setProperty(k, v) { styles.set(k, v); },
      getPropertyValue(k) { return styles.get(k) || ''; }
    },
    querySelector(sel) {
      if (sel === '.recon-reveal-label') return labelEl;
      return null;
    }
  };
  let mounted = null;
  return {
    labelEl,
    veilEl,
    styles,
    hostEl: {
      ownerDocument: {
        createElement() { return veilEl; }
      },
      querySelector(sel) {
        return sel === '#recon-reveal-veil' ? mounted : null;
      },
      appendChild(el) {
        mounted = el;
        return el;
      }
    }
  };
}

test('classifyAssetTier maps all four theaters and terrain textures accurately', () => {
  // Laurel Gate Tier 0 heroes + terrain textures
  for (const name of ['park_gateway_arch.glb', 'stone_arch_bridge.glb', 'pillbox_bunker.glb', 'visitor_lodge.glb']) {
    assert.equal(classifyAssetTier(`./assets/models/${name}`, 'laurelgate'), 0, name);
    assert.equal(classifyAssetTier(`./assets/models/${name}?v=deadbeef`, 'laurelgate'), 0, name);
  }
  assert.equal(classifyAssetTier('./assets/textures/terrain/asphalt_albedo.jpg', 'laurelgate'), 0);
  assert.equal(classifyAssetTier('./assets/textures/terrain/forest_normal.jpg', 'siversk'), 0);

  // Siversk, Orchard, Axle Tier 0 heroes
  assert.deepEqual(TIER0_HERO_MODELS.siversk, ['bridge.glb', 'apartment_intact.glb', 'ruined_trestle.glb']);
  assert.equal(classifyAssetTier('./assets/models/bridge.glb', 'siversk'), 0);
  assert.equal(classifyAssetTier('./assets/models/apartment_intact.glb', 'siversk'), 0);
  assert.equal(classifyAssetTier('./assets/models/ruined_trestle.glb', 'siversk'), 0);
  assert.equal(classifyAssetTier('./assets/models/rural_house.glb', 'orchard'), 0);
  assert.equal(classifyAssetTier('./assets/models/grain_silo.glb', 'orchard'), 0);
  assert.equal(classifyAssetTier('./assets/models/rural_house.glb', 'axle'), 0);
  assert.equal(classifyAssetTier('./assets/models/wreck_truck.glb', 'axle'), 0);

  // Tier 1 structures & props on Laurel Gate
  for (const name of [
    'mynatt_cantilever_barn.glb', 'mynatt_log_cabin.glb', 'rural_house.glb',
    'cover_sandbags.glb', 'cover_jersey.glb', 'cover_hedgehog.glb',
    'crates_ammo.glb', 'wreck_truck.glb', 'grain_silo.glb'
  ]) {
    assert.equal(classifyAssetTier(`./assets/models/${name}`, 'laurelgate'), 1, name);
  }

  // Tier 2 units & infantry
  for (const name of [
    'field_orelia.glb', 'field_severia.glb', 'tank_orelia.glb',
    'ifv_severia.glb', 'btr_orelia.glb', 'cavalry_severia.glb'
  ]) {
    assert.equal(classifyAssetTier(`./assets/models/${name}`, 'laurelgate'), 2, name);
  }

  assert.equal(getFetchPriorityForTier(0), 'high');
  assert.equal(getFetchPriorityForTier(1), 'auto');
  assert.equal(getFetchPriorityForTier(2), 'low');
});

test('laurelgate Tier 0 heroes dispatch immediately and resolve BEFORE Tier 1/2 are dispatched', async () => {
  const dispatched = [];
  const gates = new Map();
  const loader = new AssetPriorityLoader({
    mapId: 'laurelgate',
    tier1Concurrency: 3,
    tier2Concurrency: 2,
    tier0TimeoutMs: 4500,
    paceTier2: false
  });

  const exec = (url, ctx) => {
    dispatched.push({ url, tier: ctx.tier, priority: ctx.priority });
    const d = deferred();
    gates.set(url, d);
    return d.promise;
  };

  // Enqueue Tier 2 & Tier 1 even BEFORE Tier 0 in the same synchronous turn!
  const pTank = loader.load('./assets/models/tank_orelia.glb', exec);
  const pField = loader.load('./assets/models/field_orelia.glb', exec);
  const pBarn = loader.load('./assets/models/mynatt_cantilever_barn.glb', exec);
  const pSand = loader.load('./assets/models/cover_sandbags.glb', exec);

  // Now enqueue the 4 Laurel Gate Tier 0 heroes (including a duplicate!)
  const pArch = loader.load('./assets/models/park_gateway_arch.glb', exec);
  const pArchDup = loader.load('./assets/models/park_gateway_arch.glb', exec);
  const pBridge = loader.load('./assets/models/stone_arch_bridge.glb', exec);
  const pBunker = loader.load('./assets/models/pillbox_bunker.glb', exec);
  const pLodge = loader.load('./assets/models/visitor_lodge.glb', exec);

  assert.equal(pArch, pArchDup, 'duplicate URL must return identical Promise');

  // Flush microtasks — ONLY the 4 Tier 0 heroes should have dispatched!
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(dispatched.length, 4, 'only Tier 0 heroes should dispatch before Tier 0 settles');
  assert.deepEqual(
    dispatched.map(d => d.url),
    [
      './assets/models/park_gateway_arch.glb',
      './assets/models/stone_arch_bridge.glb',
      './assets/models/pillbox_bunker.glb',
      './assets/models/visitor_lodge.glb'
    ]
  );
  assert.ok(dispatched.every(d => d.tier === 0 && d.priority === 'high'));
  assert.equal(loader.getProgress().ready, false);
  assert.equal(loader.getProgress().heroTotal, 4);

  // Resolve 3 of 4 — Tier 1/2 still must NOT dispatch yet!
  gates.get('./assets/models/park_gateway_arch.glb').resolve({ name: 'arch' });
  gates.get('./assets/models/stone_arch_bridge.glb').resolve({ name: 'bridge' });
  gates.get('./assets/models/pillbox_bunker.glb').resolve({ name: 'bunker' });
  await Promise.all([pArch, pBridge, pBunker]);
  await Promise.resolve();

  assert.equal(dispatched.length, 4, 'Tier 1/2 must wait until final Tier 0 hero completes');
  assert.equal(loader.getProgress().heroDone, 3);
  assert.equal(loader.getProgress().ready, false);

  // Resolve the 4th Tier 0 hero -> unlocks whenTier0Ready() and dispatches Tier 1 & Tier 2
  const readyPromise = loader.whenTier0Ready();
  gates.get('./assets/models/visitor_lodge.glb').resolve({ name: 'lodge' });
  const snap = await readyPromise;
  assert.equal(snap.ready, true);
  assert.equal(snap.heroDone, 4);
  assert.equal(snap.heroTotal, 4);

  assert.equal(dispatched.length, 8, 'Tier 1 and Tier 2 dispatch once Tier 0 resolves');
  for (const url of [
    './assets/models/mynatt_cantilever_barn.glb',
    './assets/models/cover_sandbags.glb',
    './assets/models/tank_orelia.glb',
    './assets/models/field_orelia.glb'
  ]) {
    gates.get(url).resolve({ ok: true });
  }
  await Promise.all([pBarn, pSand, pTank, pField]);
  assert.equal(loader.getProgress().allDone, 8);
  assert.equal(loader.getProgress().allTotal, 8);
  loader.dispose();
});

test('Tier 1 concurrency cap (3), Tier 2 concurrency cap (2), and 1-frame Tier 2 pacing hold strictly', async () => {
  let activeT1 = 0, maxActiveT1 = 0;
  let activeT2 = 0, maxActiveT2 = 0;
  const paceQueue = [];
  const loader = new AssetPriorityLoader({
    mapId: 'laurelgate',
    tier1Concurrency: 3,
    tier2Concurrency: 2,
    paceTier2: true,
    paceFrame(cb) {
      paceQueue.push(cb);
      return () => {};
    }
  });

  const gates = new Map();
  const exec = (url, ctx) => {
    if (ctx.tier === 1) { activeT1++; maxActiveT1 = Math.max(maxActiveT1, activeT1); }
    if (ctx.tier === 2) { activeT2++; maxActiveT2 = Math.max(maxActiveT2, activeT2); }
    const d = deferred();
    gates.set(url, d);
    return d.promise.finally(() => {
      if (ctx.tier === 1) activeT1--;
      if (ctx.tier === 2) activeT2--;
    });
  };

  // Enqueue 6 Tier 1 items + 4 Tier 2 items (no Tier 0 -> unlocks on microtask)
  const t1Urls = [
    './assets/models/mynatt_cantilever_barn.glb',
    './assets/models/mynatt_log_cabin.glb',
    './assets/models/rural_house.glb',
    './assets/models/cover_sandbags.glb',
    './assets/models/cover_jersey.glb',
    './assets/models/crates_ammo.glb'
  ];
  const t2Urls = [
    './assets/models/field_orelia.glb',
    './assets/models/field_severia.glb',
    './assets/models/tank_orelia.glb',
    './assets/models/ifv_orelia.glb'
  ];
  const t1Ps = t1Urls.map(u => loader.load(u, exec));
  const t2Resolved = [];
  const t2Ps = t2Urls.map(u => loader.load(u, exec).then(() => t2Resolved.push(u)));

  await loader.whenTier0Ready();
  assert.equal(activeT1, 3, 'Tier 1 must cap at 3 concurrent requests');
  assert.equal(activeT2, 2, 'Tier 2 must cap at 2 concurrent requests');

  // Complete first batch of Tier 1 and Tier 2
  for (const u of t1Urls.slice(0, 3)) gates.get(u).resolve({});
  for (const u of t2Urls.slice(0, 2)) gates.get(u).resolve({});
  await new Promise(r => setImmediate(r));

  // Next batches should fill to caps again
  assert.equal(maxActiveT1, 3);
  assert.equal(maxActiveT2, 2);
  // Tier 2 pacing should hold resolutions until frames tick (1 per frame!)
  assert.equal(t2Resolved.length, 0, 'Tier 2 resolutions wait for rAF pacer');
  assert.equal(paceQueue.length, 1);

  // Tick 1st frame -> exactly 1 Tier 2 resolves and schedules next frame
  paceQueue.shift()();
  await new Promise(r => setImmediate(r));
  assert.equal(t2Resolved.length, 1, '1st frame resolves only 1 Tier 2 item');

  // Complete remaining Tier 1 & Tier 2 downloads
  for (const u of t1Urls.slice(3)) gates.get(u).resolve({});
  for (const u of t2Urls.slice(2)) gates.get(u).resolve({});
  await Promise.all(t1Ps);

  // Drain remaining rAF pace frames one by one
  let guard = 0;
  while (paceQueue.length > 0 && guard++ < 10) {
    paceQueue.shift()();
    await new Promise(r => setImmediate(r));
  }
  await Promise.all(t2Ps);
  assert.equal(t2Resolved.length, 4);
  assert.equal(maxActiveT1, 3);
  assert.equal(maxActiveT2, 2);
  loader.dispose();
});

test('notifyBattleStart unlocks Tier 2 units immediately while Tier 0 is still in flight', async () => {
  const dispatched = [];
  const loader = new AssetPriorityLoader({ mapId: 'laurelgate', tier0TimeoutMs: 5000, paceTier2: false });
  const heroGate = deferred();
  const unitGate = deferred();
  const pHero = loader.load('./assets/models/park_gateway_arch.glb', (u) => { dispatched.push(u); return heroGate.promise; });
  const pUnit = loader.load('./assets/models/tank_orelia.glb', (u) => { dispatched.push(u); return unitGate.promise; });
  await new Promise(r => setImmediate(r));
  assert.deepEqual(dispatched, ['./assets/models/park_gateway_arch.glb']);

  loader.notifyBattleStart();
  assert.deepEqual(dispatched, ['./assets/models/park_gateway_arch.glb', './assets/models/tank_orelia.glb']);
  unitGate.resolve({ tank: true });
  await pUnit;
  heroGate.resolve({ arch: true });
  await pHero;
  loader.dispose();
});

test('tier0TimeoutMs safely unlocks veil and lower tiers when a hero asset stalls', async () => {
  const loader = new AssetPriorityLoader({
    mapId: 'laurelgate',
    tier0TimeoutMs: 40,
    paceTier2: false
  });
  const stalled = deferred();
  const pHero = loader.load('./assets/models/park_gateway_arch.glb', () => stalled.promise);
  let tier1Dispatched = false;
  const pProp = loader.load('./assets/models/cover_sandbags.glb', async () => {
    tier1Dispatched = true;
    return { prop: true };
  });

  const snap = await loader.whenTier0Ready();
  assert.equal(snap.ready, true);
  assert.equal(snap.timedOut, true);
  await pProp;
  assert.equal(tier1Dispatched, true, 'Tier 1 must unlock after Tier 0 timeout');

  // Cleanly dispose even with an unresolved hero promise
  pHero.catch(() => {});
  loader.dispose();
});

test('tier0 stall timeout refreshes while hero landmarks actively complete, bounded by tier0MaxTimeoutMs', async () => {
  const loader = new AssetPriorityLoader({
    mapId: 'laurelgate',
    tier0TimeoutMs: 45,
    tier0MaxTimeoutMs: 120,
    paceTier2: false
  });
  const g1 = deferred();
  const g2 = deferred();
  let tier1Dispatched = false;
  const p1 = loader.load('./assets/models/park_gateway_arch.glb', () => g1.promise);
  const p2 = loader.load('./assets/models/stone_arch_bridge.glb', () => g2.promise);
  const pProp = loader.load('./assets/models/cover_sandbags.glb', async () => {
    tier1Dispatched = true;
    return {};
  });

  // Resolve hero 1 after 25ms -> resets stall timer so hero 2 gets a full 45ms window!
  await new Promise(r => setTimeout(r, 25));
  g1.resolve({ ok: true });
  await p1;
  await new Promise(r => setTimeout(r, 25));
  // 50ms total elapsed (> 45ms initial stall), but only 25ms since hero 1 completed -> still waiting cleanly!
  assert.equal(loader.getProgress().ready, false);
  assert.equal(tier1Dispatched, false);

  // Now hero 2 completes before refreshed stall timer -> completes WITHOUT timeout!
  g2.resolve({ ok: true });
  await p2;
  const snap = await loader.whenTier0Ready();
  assert.equal(snap.ready, true);
  assert.equal(snap.timedOut, false);
  await pProp;
  assert.equal(tier1Dispatched, true);
  loader.dispose();
});

test('reconReveal bypasses veil with zero flash on fast (<120ms) loads and shows/dissolves cleanly on slow loads', async () => {
  // 1. Fast cached load (< 120ms): veil must NEVER show!
  const fastHost = makeFakeHost();
  const fastLoader = new AssetPriorityLoader({ mapId: 'laurelgate', tier0TimeoutMs: 2000, paceTier2: false });
  const gateFast = deferred();
  fastLoader.load('./assets/models/park_gateway_arch.glb', () => gateFast.promise);
  const fastVeil = mountReconReveal(fastHost.hostEl, fastLoader, {
    debounceMs: 120,
    dissolveMs: 40,
    waitFrameBeforeLift: false
  });
  gateFast.resolve({ ok: true });
  await fastLoader.whenTier0Ready();
  await new Promise(r => setTimeout(r, 150));
  assert.equal(fastVeil.wasShown(), false, 'fast load must NEVER flash the veil');
  assert.equal(fastVeil.isVisible(), false);
  assert.equal(fastHost.veilEl.hidden, true);
  fastVeil.dispose();
  fastLoader.dispose();

  // 2. Slow cold load (> 120ms): veil shows telemetry, updates counter, then dissolves smoothly!
  const slowHost = makeFakeHost();
  const slowLoader = new AssetPriorityLoader({ mapId: 'laurelgate', tier0TimeoutMs: 2000, paceTier2: false });
  const g1 = deferred(), g2 = deferred();
  slowLoader.load('./assets/models/park_gateway_arch.glb', () => g1.promise);
  slowLoader.load('./assets/models/stone_arch_bridge.glb', () => g2.promise);
  const slowVeil = mountReconReveal(slowHost.hostEl, slowLoader, {
    debounceMs: 30,
    dissolveMs: 40,
    briefingOpen: true,
    waitFrameBeforeLift: false
  });

  assert.equal(slowVeil.isVisible(), false, 'must stay hidden before debounce');
  await new Promise(r => setTimeout(r, 50));
  assert.equal(slowVeil.wasShown(), true);
  assert.equal(slowVeil.isVisible(), true);
  assert.equal(slowHost.veilEl.dataset.state, 'loading');
  assert.equal(slowHost.veilEl.dataset.briefing, 'open');
  assert.equal(slowHost.labelEl.textContent, 'SECTOR RECON · SYNCING LANDMARKS 0/2');

  g1.resolve({});
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(slowHost.labelEl.textContent, 'SECTOR RECON · SYNCING LANDMARKS 1/2');
  assert.equal(slowHost.styles.get('--recon-progress'), '0.5000');

  g2.resolve({});
  await slowLoader.whenTier0Ready();
  assert.equal(slowHost.veilEl.dataset.state, 'revealing');
  assert.equal(slowHost.labelEl.textContent, 'SECTOR RECON · LANDMARKS LOCKED');

  await new Promise(r => setTimeout(r, 90));
  assert.equal(slowHost.veilEl.dataset.state, 'ready');
  assert.equal(slowHost.veilEl.hidden, true);
  assert.equal(slowVeil.isVisible(), false);

  slowVeil.dispose();
  slowLoader.dispose();
});

test('createPriorityGltfFetcher passes priority & versioned URL and falls back cleanly on file:', async () => {
  const calls = [];
  const fakeLoader = {
    async parseAsync(buf, resourcePath) {
      return { bufLen: buf.byteLength, resourcePath };
    }
  };
  const fetcher = createPriorityGltfFetcher(fakeLoader, () => Promise.resolve({ fallback: true }), {
    versions: { 'park_gateway_arch.glb': 'a1b2c3d4' },
    async fetchImpl(url, init) {
      calls.push({ url, init });
      return { ok: true, status: 200, async arrayBuffer() { return new ArrayBuffer(16); } };
    }
  });

  const res = await fetcher('./assets/models/park_gateway_arch.glb', { tier: 0 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, './assets/models/park_gateway_arch.glb?v=a1b2c3d4');
  assert.equal(calls[0].init.priority, 'high');
  assert.equal(res.bufLen, 16);
  assert.equal(res.resourcePath, './assets/models/');

  assert.equal(
    resolveVersionedModelUrl('./assets/models/bridge.glb?v=existing', { 'bridge.glb': 'new' }),
    './assets/models/bridge.glb?v=existing'
  );
  assert.equal(formatReconStatus({ heroDone: 2, heroTotal: 4, ready: false }), 'SECTOR RECON · SYNCING LANDMARKS 2/4');
});

test('dispose aborts in-flight loads, rejects pending promises cleanly, and resolves whenTier0Ready', async () => {
  let aborted = false;
  const loader = new AssetPriorityLoader({ mapId: 'laurelgate', tier0TimeoutMs: 5000, paceTier2: false });
  const p = loader.load('./assets/models/park_gateway_arch.glb', (_url, ctx) => {
    ctx.signal?.addEventListener('abort', () => { aborted = true; });
    return new Promise(() => {});
  });
  const ready = loader.whenTier0Ready();
  loader.dispose();
  await assert.rejects(p, /disposed/);
  const snap = await ready;
  assert.equal(snap.ready, true);
  assert.equal(aborted, true);
});
