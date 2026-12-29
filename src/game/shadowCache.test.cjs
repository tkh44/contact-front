'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {
  StaticShadowCache,
  computeStaticSignature,
  resolveDepthInternalFormat,
  isWebGL2BlitSupported
} = require('./shadowCache.js');

function makeVec3(x = 0, y = 0, z = 0) {
  return {
    x,
    y,
    z,
    set(nx, ny, nz) {
      this.x = nx;
      this.y = ny;
      this.z = nz;
      return this;
    }
  };
}

function makeMockHarness(opts = {}) {
  const listeners = new Map();
  const glCalls = [];
  let nextId = 1;
  let contextLost = Boolean(opts.startLost);
  let nextGlError = opts.glError ?? 0;
  let fboStatus = opts.fboStatus ?? 0x8cd5; // FRAMEBUFFER_COMPLETE

  const gl = {
    NO_ERROR: 0,
    FRAMEBUFFER: 0x8d40,
    READ_FRAMEBUFFER: 0x8ca8,
    DRAW_FRAMEBUFFER: 0x8ca9,
    RENDERBUFFER: 0x8d41,
    RENDERBUFFER_BINDING: 0x8ca7,
    DEPTH_ATTACHMENT: 0x8d00,
    DEPTH_COMPONENT16: 0x81a5,
    DEPTH_COMPONENT24: 0x81a6,
    DEPTH_COMPONENT32F: 0x8cac,
    DEPTH24_STENCIL8: 0x88f0,
    DEPTH32F_STENCIL8: 0x8cad,
    DEPTH_BUFFER_BIT: 0x0100,
    NEAREST: 0x2600,
    NONE: 0,
    SCISSOR_TEST: 0x0c11,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
    isContextLost: () => contextLost,
    getError: () => {
      const err = nextGlError;
      if (opts.consumeGlError !== false) nextGlError = 0;
      return err;
    },
    getParameter: () => null,
    createFramebuffer: () => {
      const o = { kind: 'fbo', id: nextId++ };
      glCalls.push(['createFramebuffer', o.id]);
      return o;
    },
    deleteFramebuffer: (fbo) => glCalls.push(['deleteFramebuffer', fbo?.id]),
    createRenderbuffer: () => {
      const o = { kind: 'rbo', id: nextId++ };
      glCalls.push(['createRenderbuffer', o.id]);
      return o;
    },
    deleteRenderbuffer: (rbo) => glCalls.push(['deleteRenderbuffer', rbo?.id]),
    bindRenderbuffer: (t, rbo) => glCalls.push(['bindRenderbuffer', rbo?.id ?? null]),
    renderbufferStorage: (t, fmt, w, h) => glCalls.push(['renderbufferStorage', fmt, w, h]),
    bindFramebuffer: (t, fbo) => glCalls.push(['bindFramebuffer', t, fbo?.id ?? null]),
    framebufferRenderbuffer: (t, att, rt, rbo) => glCalls.push(['framebufferRenderbuffer', att, rbo?.id]),
    drawBuffers: (bufs) => glCalls.push(['drawBuffers', bufs]),
    readBuffer: (buf) => glCalls.push(['readBuffer', buf]),
    checkFramebufferStatus: () => fboStatus,
    disable: (cap) => glCalls.push(['disable', cap]),
    blitFramebuffer: opts.noBlit
      ? undefined
      : (sx0, sy0, sx1, sy1, dx0, dy0, dx1, dy1, mask, filter) => {
          glCalls.push(['blitFramebuffer', sx0, sy0, sx1, sy1, dx0, dy0, dx1, dy1, mask, filter]);
          if (opts.blitErrorOnce) {
            nextGlError = opts.blitErrorOnce;
            opts.blitErrorOnce = 0;
          }
        }
  };

  const propsMap = new WeakMap();
  let currentRT = null;
  let clearCount = 0;
  let depthMaskCalls = 0;
  const shadowPassLogs = [];

  const worldGroup = { id: 10, visible: true, children: [{ id: 11, visible: true }] };
  const buildingsGroup = { id: 20, visible: true, children: [{ id: 21, visible: true }] };
  const forestsGroup = { id: 30, visible: true, children: [{ id: 31, visible: true }] };
  const propsGroup = { id: 40, visible: true, children: [{ id: 41, visible: true, children: [{ id: 42 }] }] };
  const unitsGroup = { id: 50, visible: true, children: [{ id: 51, visible: true }] };

  const sun = {
    position: makeVec3(),
    target: { position: makeVec3(), updateMatrixWorld() {} },
    updateMatrixWorld() {},
    shadow: {
      map: null,
      mapSize: { x: opts.mapSize || 2048, y: opts.mapSize || 2048 },
      needsUpdate: false,
      camera: {
        left: -100,
        right: 100,
        top: 100,
        bottom: -100,
        projectionUpdates: 0,
        updateProjectionMatrix() {
          this.projectionUpdates++;
        }
      }
    }
  };

  const domElement = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type) {
      for (const fn of listeners.get(type) || []) fn({});
    }
  };

  const renderer = {
    domElement,
    autoClearDepth: true,
    getContext: () => gl,
    getRenderTarget: () => currentRT,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget(rt) {
      currentRT = rt;
    },
    clear() {
      clearCount++;
    },
    properties: {
      get(obj) {
        if (!propsMap.has(obj)) propsMap.set(obj, {});
        return propsMap.get(obj);
      }
    },
    state: {
      scissorEnabled: true,
      setScissorTest(flag) {
        this.scissorEnabled = flag;
      },
      bindFramebuffer(target, fbo) {
        gl.bindFramebuffer(target, fbo);
      },
      buffers: {
        depth: {
          setMask() {
            depthMaskCalls++;
          }
        }
      }
    },
    shadowMap: null,
    _makeShadowMap(type = opts.shadowType ?? 1) {
      return {
        enabled: true,
        autoUpdate: true,
        needsUpdate: false,
        type,
        render(lights, scene, camera) {
          if (!this.enabled) return;
          if (!this.autoUpdate && !this.needsUpdate) return;
          for (const light of lights) {
            if (!light.shadow.map) {
              const rt = {
                width: light.shadow.mapSize.x,
                height: light.shadow.mapSize.y,
                depthTexture: { format: 1026, type: 1014 }
              };
              light.shadow.map = rt;
              renderer.properties.get(rt).__webglFramebuffer = { kind: 'shadowFbo', id: 900 + nextId++ };
            }
            const prev = renderer.getRenderTarget();
            renderer.setRenderTarget(light.shadow.map);
            renderer.clear();
            shadowPassLogs.push({
              root: scene,
              staticVisible: [worldGroup.visible, buildingsGroup.visible, forestsGroup.visible, propsGroup.visible],
              dynamicVisible: [unitsGroup.visible],
              dynamicSubtreeVisible: (opts.dynamicSubtrees || []).map((s) => s.visible),
              autoClearDepth: renderer.autoClearDepth,
              span: light.shadow.camera.right,
              centerX: light.target.position.x,
              centerZ: light.target.position.z
            });
            light.shadow.needsUpdate = false;
            renderer.setRenderTarget(prev);
          }
          this.needsUpdate = false;
        }
      };
    }
  };
  renderer.shadowMap = renderer._makeShadowMap();

  const camTarget = makeVec3(0, 0, 0);
  const sunDir = { x: 0.79, y: 0.73, z: -0.52 };
  let camHeight = opts.camHeight ?? 120;
  let mapSize = opts.mapSize ?? 2048;

  const buildingRecords = new Map([
    [
      'b1',
      {
        damageStage: 0,
        exteriorStage: 0,
        activeVariant: 'intact',
        variants: {
          intact: { id: 101, visible: true, children: [{ id: 102 }] },
          cutaway2: { id: 103, visible: false },
          rubbled: { id: 104, visible: false }
        },
        roof: { visible: true }
      }
    ]
  ]);
  const forestRecords = new Map([['f1', { faded: false, group: { children: [{ id: 201 }] } }]]);
  const woodlandScreens = [{ faded: false }];
  const bridgeGroup = { id: 15, visible: true, children: [{ id: 16, visible: true, children: [{ id: 17 }] }] };

  const cache = new StaticShadowCache({
    renderer,
    sun,
    staticGroups: [worldGroup, buildingsGroup, forestsGroup, propsGroup],
    dynamicGroups: [unitsGroup],
    getDynamicSubtrees: opts.dynamicSubtrees ? () => opts.dynamicSubtrees : null,
    getCameraState: () => ({ target: camTarget, height: camHeight, sunDir, mapSize }),
    getStaticSources: () => ({
      worldGroup,
      bridgeGroup,
      buildingsGroup,
      forestsGroup,
      propsGroup,
      buildingRecords,
      forestRecords,
      woodlandScreens
    })
  });

  return {
    gl,
    glCalls,
    renderer,
    sun,
    cache,
    domElement,
    listeners,
    shadowPassLogs,
    worldGroup,
    bridgeGroup,
    buildingsGroup,
    forestsGroup,
    propsGroup,
    unitsGroup,
    buildingRecords,
    forestRecords,
    woodlandScreens,
    camTarget,
    sunDir,
    getCamHeight: () => camHeight,
    setCamHeight: (h) => {
      camHeight = h;
    },
    setMapSize: (s) => {
      mapSize = s;
      sun.shadow.mapSize.x = s;
      sun.shadow.mapSize.y = s;
    },
    setContextLost: (v) => {
      contextLost = v;
    },
    getClearCount: () => clearCount,
    getDepthMaskCalls: () => depthMaskCalls,
    renderFrame: () => renderer.shadowMap.render([sun], {}, {})
  };
}

test('StaticShadowCache bakes static once then hits on steady frames and small pans inside padded tile', () => {
  const h = makeMockHarness({ camHeight: 120, mapSize: 2048 });
  assert.equal(h.cache.isActive(), true);

  // Frame 1: Cache miss -> Pass 1 static bake (units hidden), blit to private FBO, Pass 2 dynamic overlay (statics hidden, clear suppressed)
  h.renderFrame();
  assert.equal(h.shadowPassLogs.length, 2);
  assert.deepEqual(h.shadowPassLogs[0].staticVisible, [true, true, true, true]);
  assert.deepEqual(h.shadowPassLogs[0].dynamicVisible, [false]);
  assert.deepEqual(h.shadowPassLogs[1].staticVisible, [false, false, false, false]);
  assert.deepEqual(h.shadowPassLogs[1].dynamicVisible, [true]);
  assert.equal(h.shadowPassLogs[1].autoClearDepth, false);
  // Visibility and autoClearDepth cleanly restored after shadow pass
  assert.equal(h.worldGroup.visible, true);
  assert.equal(h.unitsGroup.visible, true);
  assert.equal(h.renderer.autoClearDepth, true);
  assert.equal(h.getClearCount(), 1); // Only static bake cleared; dynamic overlay preserved blitted depth
  assert.equal(h.getDepthMaskCalls(), 1);

  const stats1 = h.cache.getStats();
  assert.equal(stats1.misses, 1);
  assert.equal(stats1.hits, 0);
  assert.equal(stats1.blits, 1);
  assert.equal(stats1.blitVerified, true);
  assert.equal(stats1.cachedViewSpan, 132); // 120 * 1.10
  assert.equal(stats1.cachedSpan, 165); // 132 * 1.25

  // Frame 2: Steady camera -> Cache hit (only 1 dynamic pass + 1 depth blit!)
  h.renderFrame();
  assert.equal(h.shadowPassLogs.length, 3);
  assert.deepEqual(h.shadowPassLogs[2].staticVisible, [false, false, false, false]);
  assert.deepEqual(h.shadowPassLogs[2].dynamicVisible, [true]);
  assert.equal(h.cache.getStats().hits, 1);
  assert.equal(h.cache.getStats().misses, 1);
  assert.equal(h.getClearCount(), 1);

  // Frame 3: Small pan (12m < safeMargin ~28m) -> Still a cache hit, frustum stays locked to cached center!
  const lockedX = h.sun.target.position.x;
  const lockedZ = h.sun.target.position.z;
  h.camTarget.set(12, 0, -10);
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 2);
  assert.equal(h.cache.getStats().misses, 1);
  assert.equal(h.sun.target.position.x, lockedX);
  assert.equal(h.sun.target.position.z, lockedZ);

  // Frame 4: Small zoom (+8% <= 12%) -> Still a cache hit!
  h.setCamHeight(129);
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 3);
  assert.equal(h.cache.getStats().misses, 1);

  // Verify texel-snapping alignment on large pan -> Cache miss ('pan')
  h.camTarget.set(60, 0, -45);
  h.renderFrame();
  const statsPan = h.cache.getStats();
  assert.equal(statsPan.misses, 2);
  assert.equal(statsPan.lastMissReason, 'pan');
  const texelWorld = (statsPan.cachedSpan * 2) / 2048;
  assert.ok(Math.abs(statsPan.cachedCenter.x / texelWorld - Math.round(statsPan.cachedCenter.x / texelWorld)) < 1e-6);
  assert.ok(Math.abs(statsPan.cachedCenter.z / texelWorld - Math.round(statsPan.cachedCenter.z / texelWorld)) < 1e-6);

  // Large zoom change (>12%) -> Cache miss ('zoom')
  h.setCamHeight(220);
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 3);
  assert.equal(h.cache.getStats().lastMissReason, 'zoom');

  h.cache.dispose();
});

test('StaticShadowCache invalidates automatically on building damage, cutaways, and GLB swaps without thrashing on canopy fades', () => {
  const h = makeMockHarness();
  h.renderFrame(); // initial miss
  h.renderFrame(); // hit #1
  assert.equal(h.cache.getStats().misses, 1);
  assert.equal(h.cache.getStats().hits, 1);

  // Building damage stage change
  const b1 = h.buildingRecords.get('b1');
  b1.damageStage = 2;
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 2);
  assert.equal(h.cache.getStats().lastMissReason, 'scene-changed');

  // Building cutaway toggle
  b1.activeVariant = 'cutaway2';
  b1.variants.intact.visible = false;
  b1.variants.cutaway2.visible = true;
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 3);

  // Late GLB swap on intact variant
  b1.variants.intact = { id: 999, visible: false, children: [] };
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 4);

  // Forest & woodland screen tactical canopy fade toggles must stay cache HITS (zero static rebuilds!)
  const sigBeforeFade = computeStaticSignature({
    worldGroup: h.worldGroup,
    bridgeGroup: h.bridgeGroup,
    buildingsGroup: h.buildingsGroup,
    forestsGroup: h.forestsGroup,
    propsGroup: h.propsGroup,
    buildingRecords: h.buildingRecords,
    forestRecords: h.forestRecords,
    woodlandScreens: h.woodlandScreens
  });
  h.forestRecords.get('f1').faded = true;
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 4);
  assert.equal(h.cache.getStats().hits, 2);

  h.woodlandScreens[0].faded = true;
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 4);
  assert.equal(h.cache.getStats().hits, 3);

  const sigAfterFade = computeStaticSignature({
    worldGroup: h.worldGroup,
    bridgeGroup: h.bridgeGroup,
    buildingsGroup: h.buildingsGroup,
    forestsGroup: h.forestsGroup,
    propsGroup: h.propsGroup,
    buildingRecords: h.buildingRecords,
    forestRecords: h.forestRecords,
    woodlandScreens: h.woodlandScreens
  });
  assert.equal(sigAfterFade, sigBeforeFade, 'tactical canopy fade must not mutate static shadow signature');

  // Structural forest change (adding a child mesh) STILL invalidates cleanly
  h.forestRecords.get('f1').group.children.push({ id: 202 });
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 5);

  // Late prop GLB swap
  h.propsGroup.children[0].children[0] = { id: 777 };
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 6);

  // Late bridge GLB swap
  h.bridgeGroup.children[0].children[0] = { id: 888 };
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 7);

  // Manual invalidation
  h.cache.invalidate('test-manual');
  h.renderFrame();
  assert.equal(h.cache.getStats().misses, 8);
  assert.equal(h.cache.getStats().lastMissReason, 'test-manual');

  // Next steady frame returns cleanly to cache hit
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 4);
  assert.equal(h.cache.getStats().misses, 8);

  h.cache.dispose();
});

test('StaticShadowCache handles WebGL context loss and restore cleanly without stale GL deletes', () => {
  const h = makeMockHarness();
  h.renderFrame(); // miss #1 (creates FBO/RBO)
  h.renderFrame(); // hit #1
  assert.equal(h.cache.getStats().valid, true);
  assert.equal(h.cache.getStats().fboWidth, 2048);

  const deletesBeforeLoss = h.glCalls.filter((c) => c[0].startsWith('delete')).length;

  // Simulate webglcontextlost
  h.setContextLost(true);
  h.domElement.dispatch('webglcontextlost');
  assert.equal(h.cache.isActive(), false);
  assert.equal(h.cache.getStats().contextLost, true);
  assert.equal(h.cache.getStats().valid, false);
  assert.equal(h.cache.getStats().fboWidth, 0);
  // Must NOT issue GL delete calls while context is lost
  const deletesDuringLoss = h.glCalls.filter((c) => c[0].startsWith('delete')).length;
  assert.equal(deletesDuringLoss, deletesBeforeLoss);

  // Rendering while context is lost is a safe no-op
  const passesBefore = h.shadowPassLogs.length;
  h.renderFrame();
  assert.equal(h.shadowPassLogs.length, passesBefore);

  // Simulate perf-gpu nulling shadow.map during loss and then context restore
  h.sun.shadow.map = null;
  h.setContextLost(false);
  h.domElement.dispatch('webglcontextrestored');
  assert.equal(h.cache.isActive(), true);
  assert.equal(h.cache.getStats().contextLost, false);

  // First post-restore frame cleanly re-bakes and re-verifies blit
  h.renderFrame();
  assert.equal(h.cache.getStats().valid, true);
  assert.equal(h.cache.getStats().misses, 2);
  assert.equal(h.cache.getStats().blitVerified, true);

  // Subsequent post-restore frame hits cache
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 2);

  h.cache.dispose();
});

test('StaticShadowCache falls back cleanly when blitFramebuffer is unavailable or returns a GL error', () => {
  // 1. WebGL1 / missing blitFramebuffer
  const h1 = makeMockHarness({ noBlit: true });
  assert.equal(isWebGL2BlitSupported(h1.renderer), false);
  assert.equal(h1.cache.isActive(), false);
  assert.equal(h1.cache.updateFrustum(h1.camTarget, 120, h1.sunDir, 2048), false);
  h1.renderFrame();
  assert.equal(h1.shadowPassLogs.length, 1);
  assert.equal(h1.renderer.shadowMap.autoUpdate, true);
  h1.cache.dispose();

  // 2. Incomplete FBO status -> disables cleanly and falls back to standard shadow pass
  const h2 = makeMockHarness({ fboStatus: 0x8cd6 });
  h2.renderFrame();
  assert.equal(h2.cache.getStats().disabled, true);
  assert.equal(h2.cache.getStats().fallbacks, 1);
  assert.equal(h2.renderer.shadowMap.autoUpdate, true);
  // Subsequent frames pass straight through standard render
  const countAfterFallback = h2.shadowPassLogs.length;
  h2.renderFrame();
  assert.equal(h2.shadowPassLogs.length, countAfterFallback + 1);
  h2.cache.dispose();

  // 3. GL error on first blit -> disables cleanly and recovers with full shadow render
  const h3 = makeMockHarness({ blitErrorOnce: 0x0502 });
  h3.renderFrame();
  assert.equal(h3.cache.getStats().disabled, true);
  assert.equal(h3.cache.getStats().fallbacks, 1);
  assert.equal(h3.renderer.shadowMap.autoUpdate, true);
  h3.cache.dispose();

  // 4. Unsupported shadowMap type (VSMShadowMap = 3) -> transparent pass-through
  const h4 = makeMockHarness({ shadowType: 3 });
  h4.renderFrame();
  assert.equal(h4.shadowPassLogs.length, 1);
  assert.equal(h4.cache.getStats().blits, 0);
  h4.cache.dispose();
});

test('StaticShadowCache.dispose restores shadowMap.render, removes listeners, and deletes GL objects once', () => {
  const h = makeMockHarness();
  const wrappedFn = h.renderer.shadowMap.render;
  h.renderFrame();
  assert.equal(h.listeners.get('webglcontextlost')?.size, 1);
  assert.equal(h.listeners.get('webglcontextrestored')?.size, 1);

  h.cache.dispose();
  assert.notEqual(h.renderer.shadowMap.render, wrappedFn);
  assert.equal(h.renderer.shadowMap.autoUpdate, true);
  assert.equal(h.listeners.get('webglcontextlost')?.size, 0);
  assert.equal(h.listeners.get('webglcontextrestored')?.size, 0);

  const fboDeletes = h.glCalls.filter((c) => c[0] === 'deleteFramebuffer').length;
  const rboDeletes = h.glCalls.filter((c) => c[0] === 'deleteRenderbuffer').length;
  assert.equal(fboDeletes, 1);
  assert.equal(rboDeletes, 1);

  // Second dispose is a safe no-op
  h.cache.dispose();
  assert.equal(h.glCalls.filter((c) => c[0] === 'deleteFramebuffer').length, 1);
  assert.equal(h.glCalls.filter((c) => c[0] === 'deleteRenderbuffer').length, 1);
});

test('resolveDepthInternalFormat and computeStaticSignature handle all depth formats and null sources safely', () => {
  const gl = {
    DEPTH_COMPONENT16: 0x81a5,
    DEPTH_COMPONENT24: 0x81a6,
    DEPTH_COMPONENT32F: 0x8cac,
    DEPTH24_STENCIL8: 0x88f0,
    DEPTH32F_STENCIL8: 0x8cad
  };
  assert.equal(resolveDepthInternalFormat(gl, { format: 1026, type: 1014 }), gl.DEPTH_COMPONENT24);
  assert.equal(resolveDepthInternalFormat(gl, { format: 1026, type: 1015 }), gl.DEPTH_COMPONENT32F);
  assert.equal(resolveDepthInternalFormat(gl, { format: 1026, type: 1012 }), gl.DEPTH_COMPONENT16);
  assert.equal(resolveDepthInternalFormat(gl, { format: 1027, type: 1020 }), gl.DEPTH24_STENCIL8);
  assert.equal(resolveDepthInternalFormat(gl, { format: 1027, type: 1015 }), gl.DEPTH32F_STENCIL8);
  assert.equal(resolveDepthInternalFormat(null, null), null);
  assert.equal(computeStaticSignature(null), 0);
});

test('StaticShadowCache re-hooks replaced renderer.shadowMap across multiple consecutive context loss/restore cycles', () => {
  const h = makeMockHarness();
  const initialSM = h.renderer.shadowMap;
  h.renderFrame(); // miss #1 (autoUpdate becomes false)
  h.renderFrame(); // hit #1
  assert.equal(h.renderer.shadowMap.autoUpdate, false);
  assert.equal(h.sun.shadow.map !== null, true);

  // Simulate Three.js WebGLRenderer.onContextRestore() exactly (runs BEFORE StaticShadowCache listener):
  // copies autoUpdate/needsUpdate onto a brand-new WebGLShadowMap instance.
  const runLossRestoreCycle = () => {
    h.setContextLost(true);
    h.sun.shadow.map = null;
    h.domElement.dispatch('webglcontextlost');

    const prevSM = h.renderer.shadowMap;
    const savedAuto = prevSM.autoUpdate;
    const savedNeeds = prevSM.needsUpdate;
    const savedType = prevSM.type;
    const freshSM = h.renderer._makeShadowMap(savedType);
    freshSM.autoUpdate = savedAuto;
    freshSM.needsUpdate = savedNeeds;
    h.renderer.shadowMap = freshSM;

    h.setContextLost(false);
    h.domElement.dispatch('webglcontextrestored');
    return freshSM;
  };

  // Cycle 1
  const sm2 = runLossRestoreCycle();
  assert.notEqual(sm2, initialSM);
  assert.equal(h.cache.getStats().rehooks, 1);
  // Guard against double-wrapping if updateFrustum runs right after restore
  h.cache.updateFrustum(h.camTarget, 120, h.sunDir, 2048);
  assert.equal(h.cache.getStats().rehooks, 1);

  h.renderFrame(); // re-bake on fresh shadowMap -> recreates sun.shadow.map!
  assert.ok(h.sun.shadow.map, 'sun.shadow.map must be recreated after context restore #1');
  assert.equal(h.cache.getStats().valid, true);
  assert.equal(h.cache.getStats().misses, 2);
  h.renderFrame(); // post-restore cache hit!
  assert.equal(h.cache.getStats().hits, 2);

  // Cycle 2 (consecutive loss/restore!)
  const sm3 = runLossRestoreCycle();
  assert.notEqual(sm3, sm2);
  assert.equal(h.cache.getStats().rehooks, 2);

  h.renderFrame(); // re-bake on cycle #2 fresh shadowMap
  assert.ok(h.sun.shadow.map, 'sun.shadow.map must be recreated after context restore #2');
  assert.equal(h.cache.getStats().valid, true);
  assert.equal(h.cache.getStats().misses, 3);
  h.renderFrame(); // post-restore cache hit #2!
  assert.equal(h.cache.getStats().hits, 3);

  // Also test defense-in-depth when shadowMap is replaced without dispatching restored event
  const sm4 = h.renderer._makeShadowMap(1);
  sm4.autoUpdate = false;
  sm4.needsUpdate = false;
  h.renderer.shadowMap = sm4;
  h.cache.updateFrustum(h.camTarget, 120, h.sunDir, 2048);
  assert.equal(h.cache.getStats().rehooks, 3);
  h.sun.shadow.map = null;
  h.renderFrame();
  assert.ok(h.sun.shadow.map, 'defense-in-depth re-hook recreates shadow map');
  assert.equal(h.cache.getStats().misses, 4);
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 4);

  h.cache.dispose();
  assert.equal(sm4.autoUpdate, true);
});

test('StaticShadowCache renders animated building subtrees (_millRotor/_waterWheel) dynamically every frame without breaking cache', () => {
  const millGroup = { id: 600, visible: true, parent: null };
  const millIntact = { id: 601, visible: true, parent: millGroup };
  const millRotor = { id: 602, name: 'millRotor', visible: true, parent: millIntact };
  const millDrive = { id: 603, visible: true, parent: millGroup };
  const waterWheel = { id: 604, name: 'waterWheel', visible: true, parent: millDrive };

  const h = makeMockHarness({ dynamicSubtrees: [millRotor, waterWheel] });
  millGroup.parent = h.buildingsGroup;

  // Frame 1 (cache miss):
  // Pass 0: static bake -> units hidden AND millRotor/waterWheel hidden!
  // Pass 1: dynamic overlay (scene, staticGroups hidden) -> units visible
  // Pass 2: dynamic overlay (millRotor subtree) -> clear suppressed
  // Pass 3: dynamic overlay (waterWheel subtree) -> clear suppressed
  h.renderFrame();
  assert.equal(h.shadowPassLogs.length, 4);
  assert.deepEqual(h.shadowPassLogs[0].dynamicSubtreeVisible, [false, false]);
  assert.equal(h.shadowPassLogs[1].staticVisible[1], false);
  assert.equal(h.shadowPassLogs[2].root, millRotor);
  assert.equal(h.shadowPassLogs[2].autoClearDepth, false);
  assert.equal(h.shadowPassLogs[3].root, waterWheel);
  assert.equal(h.shadowPassLogs[3].autoClearDepth, false);
  assert.equal(h.getClearCount(), 1);
  // Parentage and visibility completely preserved
  assert.equal(millRotor.parent, millIntact);
  assert.equal(waterWheel.parent, millDrive);
  assert.equal(millRotor.visible, true);
  assert.equal(waterWheel.visible, true);

  // Frame 2 (steady cache hit): static NOT rebaked, both animated subtrees still render dynamically!
  const beforeHit = h.shadowPassLogs.length;
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 1);
  assert.equal(h.cache.getStats().misses, 1);
  const hitPasses = h.shadowPassLogs.slice(beforeHit);
  assert.equal(hitPasses.length, 3); // scene(units) + millRotor + waterWheel
  assert.equal(hitPasses[1].root, millRotor);
  assert.equal(hitPasses[2].root, waterWheel);
  assert.equal(h.getClearCount(), 1);

  // Hide millIntact (e.g. cutaway or rubbled windmill): millRotor must NOT cast ghost shadow,
  // while waterWheel (under still-visible millDrive) continues casting dynamic shadow!
  millIntact.visible = false;
  const beforeCutaway = h.shadowPassLogs.length;
  h.renderFrame();
  const cutawayPasses = h.shadowPassLogs.slice(beforeCutaway);
  assert.equal(cutawayPasses.length, 2); // scene(units) + waterWheel only!
  assert.equal(cutawayPasses[1].root, waterWheel);

  h.cache.dispose();
});

test('switching to Studio frees shadow depth and returning to play rebakes once', () => {
  const h = makeMockHarness({ mapSize: 2048 });
  const hook = h.renderer.shadowMap.render;
  h.renderFrame();
  const oldMap = h.sun.shadow.map;
  assert.equal(h.cache.getStats().estimatedVramBytes, 16 * 1024 * 1024);
  h.cache.releaseIdleResources();
  h.sun.shadow.map = null;
  h.cache.releaseIdleResources();
  assert.equal(h.cache.getStats().estimatedVramBytes, 0);
  assert.equal(h.cache._trackedShadowMap, null);
  assert.equal(h.cache.getStats().valid, false);
  assert.equal(h.renderer.shadowMap.render, hook);
  assert.equal(h.glCalls.filter(c => c[0] === 'deleteRenderbuffer').length, 1);
  h.renderFrame();
  assert.notEqual(h.sun.shadow.map, oldMap);
  assert.equal(h.cache.getStats().misses, 2);
  assert.equal(h.cache.getStats().blitVerified, true);
  h.renderFrame();
  assert.equal(h.cache.getStats().hits, 1);
  h.cache.dispose();
  assert.equal(h.glCalls.filter(c => c[0] === 'deleteRenderbuffer').length, 2);
});

test('overview can reuse complete shadows but close, paused and changed scenes always refresh', () => {
  const h=makeMockHarness({camHeight:400});
  const camera=h.cache.getCameraState;
  let now=100;
  h.cache.getCameraState=()=>({...camera(),frameTime:now});
  h.renderFrame();
  now+=16;
  h.renderFrame();
  assert.equal(h.cache.getStats().reused,1);
  assert.equal(h.cache.getStats().blits,1);
  assert.equal(h.shadowPassLogs.length,2);
  now+=53;
  h.renderFrame();
  assert.equal(h.cache.getStats().blits,2);
  now+=8;
  h.buildingRecords.get('b1').damageStage++;
  h.renderFrame();
  assert.equal(h.cache.getStats().misses,2);
  now+=8;
  h.renderer.shadowMap.needsUpdate=true;
  h.renderFrame();
  assert.equal(h.cache.getStats().blits,4);
  now=undefined;
  h.renderFrame();
  assert.equal(h.cache.getStats().blits,5);
  now=200;
  h.setCamHeight(95);
  h.renderFrame();
  now+=4;
  h.renderFrame();
  assert.equal(h.cache.getStats().blits,7);
  assert.equal(h.cache.getStats().reused,1);
});
