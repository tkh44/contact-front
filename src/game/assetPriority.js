// Camera-first tiered priority asset loader for Contact Front.
// Schedules preview camera hero landmarks first with Fetch Priority high,
// then streams secondary structures/props (Tier 1) and units/infantry (Tier 2)
// with bounded concurrency and 1-frame rAF pacing to avoid main-thread stalls.

export const TIER0_HERO_MODELS = Object.freeze({
  laurelgate: Object.freeze([
    'park_gateway_arch.glb',
    'stone_arch_bridge.glb',
    'pillbox_bunker.glb',
    'visitor_lodge.glb'
  ]),
  siversk: Object.freeze([
    'bridge.glb',
    'apartment_intact.glb',
    'ruined_trestle.glb'
  ]),
  orchard: Object.freeze([
    'rural_house.glb',
    'grain_silo.glb'
  ]),
  axle: Object.freeze([
    'rural_house.glb',
    'wreck_truck.glb'
  ])
});

const TIER2_UNIT_RE = /^(?:field|tank|ifv|btr|cavalry|infantry|single|officer|breach)_.*\.glb$/i;
const TERRAIN_TEXTURE_RE = /(?:^|\/)assets\/textures\/|_(?:albedo|normal|roughness)\.(?:jpe?g|png|webp|ktx2)$/i;

export function getAssetBasename(url) {
  const clean = String(url || '').split(/[?#]/, 1)[0];
  const slash = clean.lastIndexOf('/');
  return (slash >= 0 ? clean.slice(slash + 1) : clean).toLowerCase();
}

export function isTerrainTextureUrl(url) {
  const clean = String(url || '').split(/[?#]/, 1)[0];
  return TERRAIN_TEXTURE_RE.test(clean);
}

export function getTier0HeroModels(mapId = 'siversk') {
  return TIER0_HERO_MODELS[mapId] || TIER0_HERO_MODELS.siversk;
}

/**
 * Classify a requested .glb or terrain texture URL into priority tier 0, 1, or 2.
 * - Tier 0: Preview camera hero landmarks for the active map + terrain textures
 * - Tier 1: Town/map structures & tactical props
 * - Tier 2: Units & infantry
 */
export function classifyAssetTier(url, mapId = 'siversk') {
  if (isTerrainTextureUrl(url)) return 0;
  const base = getAssetBasename(url);
  if (getTier0HeroModels(mapId).includes(base)) return 0;
  if (TIER2_UNIT_RE.test(base)) return 2;
  return 1;
}

export function getFetchPriorityForTier(tier) {
  if (tier === 0) return 'high';
  if (tier === 2) return 'low';
  return 'auto';
}

export function extractResourcePath(url) {
  const clean = String(url || '').split(/[?#]/, 1)[0];
  const slash = clean.lastIndexOf('/');
  return slash >= 0 ? clean.slice(0, slash + 1) : '';
}

export function resolveVersionedModelUrl(url, versions) {
  if (!versions || typeof versions !== 'object') return url;
  if (String(url).includes('?v=')) return url;
  const base = getAssetBasename(url);
  const ver = versions[base];
  if (!ver) return url;
  return String(url).includes('?') ? `${url}&v=${ver}` : `${url}?v=${ver}`;
}

function defaultPaceFrame(cb) {
  let done = false;
  let rafId = null;
  let timerId = null;
  const run = () => {
    if (done) return;
    done = true;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    if (timerId !== null) clearTimeout(timerId);
    cb();
  };
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(run);
    // Fallback ensures background tabs or mocked rAF environments never deadlock.
    timerId = setTimeout(run, 28);
    timerId?.unref?.();
  } else {
    timerId = setTimeout(run, 0);
    timerId?.unref?.();
  }
  return () => {
    done = true;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    if (timerId !== null) clearTimeout(timerId);
  };
}

/**
 * Create a GLTF fetch+parse executor that applies Fetch Priority (`priority`)
 * for HTTP/HTTPS loads while cleanly falling back to `fallbackLoadModel` for
 * offline file:// playtest builds or custom environments.
 */
export function createPriorityGltfFetcher(gltfLoader, fallbackLoadModel, opts = {}) {
  const versions = opts.versions ?? (typeof __MODEL_VERSIONS__ === 'undefined' ? null : __MODEL_VERSIONS__);
  const fetchFn = opts.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);

  return async function fetchGltfWithPriority(url, { tier = 1, signal } = {}) {
    const isOfflineBuild = typeof window !== 'undefined' && (
      window.location?.protocol === 'file:' || Boolean(window.fieldTextures)
    );
    if (isOfflineBuild || !fetchFn || typeof gltfLoader?.parseAsync !== 'function') {
      return fallbackLoadModel(gltfLoader, url);
    }

    const versionedUrl = resolveVersionedModelUrl(url, versions);
    const priority = getFetchPriorityForTier(tier);
    const init = signal ? { priority, signal } : { priority };
    const response = await fetchFn(versionedUrl, init);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${versionedUrl}: HTTP ${response.status}`);
    }
    const buffer = await response.arrayBuffer();
    if (signal?.aborted) {
      throw new Error('Asset load aborted');
    }
    return gltfLoader.parseAsync(buffer, extractResourcePath(url));
  };
}

export class AssetPriorityLoader {
  constructor(opts = {}) {
    this.mapId = opts.mapId || 'siversk';
    this.tier1Concurrency = Math.max(1, opts.tier1Concurrency ?? 3);
    this.tier2Concurrency = Math.max(1, opts.tier2Concurrency ?? 2);
    this.tier0TimeoutMs = Math.max(0, opts.tier0TimeoutMs ?? 4500);
    this.tier0MaxTimeoutMs = Math.max(this.tier0TimeoutMs, opts.tier0MaxTimeoutMs ?? Math.max(this.tier0TimeoutMs * 2, 9000));
    this.paceTier2 = opts.paceTier2 !== false;
    this._paceFrame = opts.paceFrame || defaultPaceFrame;
    this._now = opts.now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));

    this._entries = new Map(); // url -> entry
    this._tier1Queue = [];
    this._tier2Queue = [];
    this._tier0Active = 0;
    this._tier1Active = 0;
    this._tier2Active = 0;

    this._tier0Total = 0;
    this._tier0Done = 0;
    this._heroTotal = 0;
    this._heroDone = 0;
    this._allTotal = 0;
    this._allDone = 0;

    this._tier0Ready = false;
    this._tier0TimedOut = false;
    this._battleStarted = false;
    this._disposed = false;
    this._drainScheduled = false;
    this._startMs = null;
    this._readyMs = null;
    this._tier0Timer = null;
    this._tier0MaxTimer = null;

    this._tier2SettleQueue = [];
    this._tier2SettleRunning = false;
    this._cancelPace = null;

    this._listeners = new Set();
    if (typeof opts.onProgress === 'function') {
      this._listeners.add(opts.onProgress);
    }

    this._tier0ReadyPromise = new Promise((resolve) => {
      this._resolveTier0Ready = resolve;
    });
  }

  getProgress() {
    const now = this._now();
    const elapsedMs = this._startMs === null
      ? 0
      : Math.max(0, (this._readyMs !== null ? this._readyMs : now) - this._startMs);
    return {
      mapId: this.mapId,
      tier0Done: this._tier0Done,
      tier0Total: this._tier0Total,
      heroDone: this._heroDone,
      heroTotal: this._heroTotal,
      allDone: this._allDone,
      allTotal: this._allTotal,
      tier1Queued: this._tier1Queue.length,
      tier2Queued: this._tier2Queue.length,
      tier1Active: this._tier1Active,
      tier2Active: this._tier2Active,
      ready: this._tier0Ready,
      timedOut: this._tier0TimedOut,
      elapsedMs
    };
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  whenTier0Ready() {
    if (this._tier0Ready) return Promise.resolve(this.getProgress());
    // If nothing Tier 0 is registered by the end of this microtask, unlock cleanly.
    this._scheduleDrain();
    return this._tier0ReadyPromise;
  }

  notifyBattleStart() {
    if (this._disposed || this._battleStarted) return;
    this._battleStarted = true;
    this._drainQueues();
  }

  load(url, executor, opts = {}) {
    if (this._disposed) {
      return Promise.reject(new Error('AssetPriorityLoader disposed'));
    }
    if (this._entries.has(url)) {
      return this._entries.get(url).promise;
    }

    const tier = typeof opts.tier === 'number' ? opts.tier : classifyAssetTier(url, this.mapId);
    const isHero = tier === 0 && !isTerrainTextureUrl(url);

    let resolvePromise;
    let rejectPromise;
    const promise = new Promise((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
    });

    const entry = {
      url,
      tier,
      isHero,
      executor,
      state: 'queued',
      controller: typeof AbortController === 'function' ? new AbortController() : null,
      promise,
      resolve: resolvePromise,
      reject: rejectPromise
    };

    this._entries.set(url, entry);
    this._allTotal += 1;
    if (tier === 0) {
      if (this._startMs === null) this._startMs = this._now();
      this._tier0Total += 1;
      if (isHero) this._heroTotal += 1;
      this._armTier0Timeout();
      this._dispatch(entry);
    } else if (tier === 1) {
      this._tier1Queue.push(entry);
      this._scheduleDrain();
    } else {
      this._tier2Queue.push(entry);
      this._scheduleDrain();
    }

    this._emitProgress();
    return promise;
  }

  _armTier0Timeout() {
    if (this._tier0Ready || this.tier0TimeoutMs <= 0) return;
    if (this._tier0Timer === null) {
      this._tier0Timer = setTimeout(() => {
        this._tier0Timer = null;
        if (this._disposed || this._tier0Ready) return;
        this._tier0TimedOut = true;
        this._markTier0Ready();
      }, this.tier0TimeoutMs);
      this._tier0Timer?.unref?.();
    }
    if (this._tier0MaxTimer === null && this.tier0MaxTimeoutMs > this.tier0TimeoutMs) {
      this._tier0MaxTimer = setTimeout(() => {
        this._tier0MaxTimer = null;
        if (this._disposed || this._tier0Ready) return;
        this._tier0TimedOut = true;
        this._markTier0Ready();
      }, this.tier0MaxTimeoutMs);
      this._tier0MaxTimer?.unref?.();
    }
  }

  _refreshTier0StallTimeout() {
    if (this._disposed || this._tier0Ready || this.tier0TimeoutMs <= 0) return;
    if (this._tier0Timer !== null) {
      clearTimeout(this._tier0Timer);
      this._tier0Timer = null;
    }
    this._armTier0Timeout();
  }

  _clearTier0Timeout() {
    if (this._tier0Timer !== null) {
      clearTimeout(this._tier0Timer);
      this._tier0Timer = null;
    }
    if (this._tier0MaxTimer !== null) {
      clearTimeout(this._tier0MaxTimer);
      this._tier0MaxTimer = null;
    }
  }

  _markTier0Ready() {
    if (this._tier0Ready) return;
    this._tier0Ready = true;
    this._readyMs = this._now();
    this._clearTier0Timeout();
    const snap = this.getProgress();
    this._resolveTier0Ready(snap);
    this._emitProgress();
    this._drainQueues();
  }

  _scheduleDrain() {
    if (this._drainScheduled || this._disposed) return;
    this._drainScheduled = true;
    queueMicrotask(() => {
      this._drainScheduled = false;
      if (this._disposed) return;
      if (!this._tier0Ready && this._tier0Total === 0) {
        this._markTier0Ready();
        return;
      }
      this._drainQueues();
    });
  }

  _drainQueues() {
    if (this._disposed) return;

    // Tier 1 & Tier 2 wait until Tier 0 settles (or times out), except Tier 2
    // also unlocks immediately when battle starts so units never stall combat.
    if (this._tier0Ready) {
      while (this._tier1Active < this.tier1Concurrency && this._tier1Queue.length > 0) {
        const next = this._tier1Queue.shift();
        this._dispatch(next);
      }
    }

    if (this._tier0Ready || this._battleStarted) {
      while (this._tier2Active < this.tier2Concurrency && this._tier2Queue.length > 0) {
        const next = this._tier2Queue.shift();
        this._dispatch(next);
      }
    }
  }

  _dispatch(entry) {
    if (this._disposed || entry.state !== 'queued') return;
    entry.state = 'loading';
    if (entry.tier === 0) this._tier0Active += 1;
    else if (entry.tier === 1) this._tier1Active += 1;
    else this._tier2Active += 1;

    const ctx = {
      tier: entry.tier,
      priority: getFetchPriorityForTier(entry.tier),
      signal: entry.controller?.signal
    };

    let work;
    try {
      work = Promise.resolve(entry.executor(entry.url, ctx));
    } catch (err) {
      work = Promise.reject(err);
    }

    work.then(
      (result) => this._completeEntry(entry, true, result),
      (err) => this._completeEntry(entry, false, err)
    );
  }

  _completeEntry(entry, ok, payload) {
    if (entry.state === 'done') return;
    entry.state = 'done';

    if (entry.tier === 0) this._tier0Active = Math.max(0, this._tier0Active - 1);
    else if (entry.tier === 1) this._tier1Active = Math.max(0, this._tier1Active - 1);
    else this._tier2Active = Math.max(0, this._tier2Active - 1);

    if (!ok) {
      // Allow future retries on transient network failure.
      if (this._entries.get(entry.url) === entry) {
        this._entries.delete(entry.url);
      }
    }

    this._allDone += 1;
    if (entry.tier === 0) {
      this._tier0Done += 1;
      if (entry.isHero) this._heroDone += 1;
    }

    const settle = () => {
      if (ok) entry.resolve(payload);
      else entry.reject(payload);
    };

    if (ok && entry.tier === 2 && this.paceTier2 && !this._disposed) {
      this._enqueueTier2Settle(settle);
    } else {
      settle();
    }

    if (!this._tier0Ready && this._tier0Total > 0 && this._tier0Done >= this._tier0Total) {
      this._markTier0Ready();
    } else {
      if (entry.tier === 0 && ok && !this._tier0Ready) {
        this._refreshTier0StallTimeout();
      }
      this._emitProgress();
      this._drainQueues();
    }
  }

  _enqueueTier2Settle(fn) {
    this._tier2SettleQueue.push(fn);
    if (this._tier2SettleRunning) return;
    this._tier2SettleRunning = true;
    const pump = () => {
      if (this._disposed) {
        this._tier2SettleRunning = false;
        this._tier2SettleQueue.length = 0;
        return;
      }
      const next = this._tier2SettleQueue.shift();
      if (next) next();
      if (this._tier2SettleQueue.length > 0) {
        this._cancelPace = this._paceFrame(pump);
      } else {
        this._tier2SettleRunning = false;
        this._cancelPace = null;
      }
    };
    this._cancelPace = this._paceFrame(pump);
  }

  _emitProgress() {
    if (this._listeners.size === 0) return;
    const snap = this.getProgress();
    for (const fn of this._listeners) {
      try {
        fn(snap);
      } catch {
        // Isolate observer errors so asset loading never breaks.
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._clearTier0Timeout();
    if (this._cancelPace) {
      this._cancelPace();
      this._cancelPace = null;
    }
    const err = new Error('AssetPriorityLoader disposed');
    for (const entry of this._entries.values()) {
      try {
        entry.controller?.abort();
      } catch {
        // ignore
      }
      if (entry.state !== 'done') {
        entry.state = 'done';
        entry.reject(err);
      }
    }
    // Flush any already-completed Tier 2 resolves waiting in the pacer so callers never hang.
    while (this._tier2SettleQueue.length > 0) {
      const fn = this._tier2SettleQueue.shift();
      try { fn(); } catch { /* ignore */ }
    }
    this._entries.clear();
    this._tier1Queue.length = 0;
    this._tier2Queue.length = 0;
    this._listeners.clear();
    if (!this._tier0Ready) {
      this._tier0Ready = true;
      this._readyMs = this._now();
      this._resolveTier0Ready(this.getProgress());
    }
  }
}
