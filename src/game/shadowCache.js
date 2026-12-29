// WebGL2 Static-vs-Dynamic Shadow Depth Blit Cache for Contact Front
// Caches static shadow casters (world, buildings, forests, props) inside a padded,
// texel-snapped directional shadow frustum using a private depth-only WebGL2 FBO.
// On cache hits, restores static depth into sun.shadow.map via a single hardware
// gl.blitFramebuffer(DEPTH_BUFFER_BIT) and rasterizes only dynamic casters (unitsGroup)
// on top without clearing depth — zero extra lights, zero shader changes, identical PCF shadows.

const BASIC_SHADOW_MAP = 0;
const PCF_SHADOW_MAP = 1;
const UNSIGNED_SHORT_TYPE = 1012;
const FLOAT_TYPE = 1015;
const DEPTH_STENCIL_FORMAT = 1027;

const DEFAULT_PAD_FACTOR = 1.25;
const DEFAULT_ZOOM_THRESHOLD = 0.12;
const DEFAULT_PAN_SAFETY = 0.85;
const DEFAULT_MAX_Y_DRIFT = 8.0;
const MIN_VIEW_SPAN = 17;
const MAX_VIEW_SPAN = 495;
const MIN_PADDED_SPAN = 21;
const MAX_PADDED_SPAN = 560;
const SUN_DISTANCE = 540;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashMix(h, v) {
  h ^= (v | 0);
  return Math.imul(h, 16777619) >>> 0;
}

function variantCode(v) {
  if (v === 'intact') return 1;
  if (v === 'cutaway2') return 2;
  if (v === 'rubbled') return 3;
  return 0;
}

export function resolveDepthInternalFormat(gl, depthTexture) {
  if (!gl) return null;
  if (!depthTexture) return gl.DEPTH_COMPONENT24 ?? null;
  if (depthTexture.format === DEPTH_STENCIL_FORMAT) {
    if (depthTexture.type === FLOAT_TYPE && gl.DEPTH32F_STENCIL8) return gl.DEPTH32F_STENCIL8;
    return gl.DEPTH24_STENCIL8 ?? null;
  }
  if (depthTexture.type === FLOAT_TYPE) return gl.DEPTH_COMPONENT32F ?? null;
  if (depthTexture.type === UNSIGNED_SHORT_TYPE) return gl.DEPTH_COMPONENT16 ?? null;
  return gl.DEPTH_COMPONENT24 ?? null;
}

export function isSupportedShadowMapType(type) {
  return type === PCF_SHADOW_MAP || type === BASIC_SHADOW_MAP;
}

export function isWebGL2BlitSupported(renderer) {
  if (!renderer || typeof renderer.getContext !== 'function') return false;
  if (!renderer.properties || typeof renderer.properties.get !== 'function') return false;
  if (!renderer.shadowMap || typeof renderer.shadowMap.render !== 'function') return false;
  const gl = renderer.getContext();
  if (!gl) return false;
  return (
    typeof gl.blitFramebuffer === 'function' &&
    typeof gl.createFramebuffer === 'function' &&
    typeof gl.createRenderbuffer === 'function' &&
    typeof gl.bindRenderbuffer === 'function' &&
    typeof gl.renderbufferStorage === 'function' &&
    typeof gl.framebufferRenderbuffer === 'function' &&
    typeof gl.checkFramebufferStatus === 'function' &&
    gl.READ_FRAMEBUFFER !== undefined &&
    gl.DRAW_FRAMEBUFFER !== undefined &&
    gl.DEPTH_BUFFER_BIT !== undefined &&
    gl.DEPTH_COMPONENT24 !== undefined &&
    gl.NEAREST !== undefined
  );
}

// Allocation-free structural signature of static shadow-casting groups & records.
// Detects building damage stages, cutaway toggles, rubble collapses,
// late GLB swaps (buildings, bridges, props), and batched/instanced prop updates automatically.
// Tactical canopy visibility fades are excluded because trees stay physically grounded.
export function computeStaticSignature(sources) {
  if (!sources) return 0;
  let h = 2166136261;

  const worldGroup = sources.worldGroup;
  if (worldGroup) {
    const ch = worldGroup.children || [];
    h = hashMix(h, ch.length);
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      h = hashMix(h, c.id | 0);
      h = hashMix(h, c.visible ? 1 : 0);
    }
  }

  const bridgeGroup = sources.bridgeGroup;
  if (bridgeGroup) {
    const ch = bridgeGroup.children || [];
    h = hashMix(h, 0x7b1d);
    h = hashMix(h, ch.length);
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      h = hashMix(h, c.id | 0);
      h = hashMix(h, c.visible ? 1 : 0);
      const sub = c.children;
      if (sub) {
        h = hashMix(h, sub.length);
        if (sub.length > 0) h = hashMix(h, sub[0].id | 0);
      }
    }
  }

  const buildingsGroup = sources.buildingsGroup;
  if (buildingsGroup) {
    const ch = buildingsGroup.children || [];
    h = hashMix(h, 0x6b1d);
    h = hashMix(h, ch.length);
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      h = hashMix(h, c.id | 0);
      h = hashMix(h, c.visible ? 1 : 0);
    }
  }

  const buildingRecords = sources.buildingRecords;
  if (buildingRecords) {
    const iter = typeof buildingRecords.values === 'function' ? buildingRecords.values() : buildingRecords;
    for (const rec of iter) {
      if (!rec) continue;
      h = hashMix(h, rec.damageStage | 0);
      h = hashMix(h, rec.exteriorStage | 0);
      h = hashMix(h, variantCode(rec.activeVariant));
      const v = rec.variants;
      if (v) {
        if (v.intact) {
          h = hashMix(h, v.intact.id | 0);
          h = hashMix(h, v.intact.visible ? 1 : 0);
          h = hashMix(h, v.intact.children?.length | 0);
        }
        if (v.cutaway2) {
          h = hashMix(h, v.cutaway2.id | 0);
          h = hashMix(h, v.cutaway2.visible ? 1 : 0);
        }
        if (v.rubbled) {
          h = hashMix(h, v.rubbled.id | 0);
          h = hashMix(h, v.rubbled.visible ? 1 : 0);
        }
      }
      if (rec.roof) h = hashMix(h, rec.roof.visible ? 3 : 2);
      if (rec.bastion) h = hashMix(h, rec.bastion.visible ? 5 : 4);
      if (rec.damage) h = hashMix(h, rec.damage.id | 0);
      if (rec.rubbleApron) h = hashMix(h, rec.rubbleApron.visible ? 7 : 6);
      if (rec.millDrive) {
        h = hashMix(h, rec.millDrive.visible ? 9 : 8);
        h = hashMix(h, rec.millDrive.children?.length | 0);
      }
    }
  }

  const forestsGroup = sources.forestsGroup;
  if (forestsGroup) {
    h = hashMix(h, 0x4f0e);
    h = hashMix(h, forestsGroup.children?.length | 0);
  }

  const forestRecords = sources.forestRecords;
  if (forestRecords) {
    const iter = typeof forestRecords.values === 'function' ? forestRecords.values() : forestRecords;
    for (const rec of iter) {
      if (!rec) continue;
      h = hashMix(h, rec.group?.children?.length | 0);
    }
  }

  const woodlandScreens = sources.woodlandScreens;
  if (woodlandScreens) {
    h = hashMix(h, woodlandScreens.length | 0);
  }

  const propsGroup = sources.propsGroup;
  if (propsGroup) {
    const ch = propsGroup.children || [];
    h = hashMix(h, 0x5070);
    h = hashMix(h, ch.length);
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      h = hashMix(h, c.id | 0);
      h = hashMix(h, c.visible ? 1 : 0);
      if (c.isInstancedMesh) {
        h = hashMix(h, c.count | 0);
      } else if (c.children) {
        h = hashMix(h, c.children.length);
        if (c.children.length > 0) h = hashMix(h, c.children[0].id | 0);
      }
    }
  }

  return h >>> 0;
}

function isEffectivelyVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent || null;
  }
  return true;
}

export class StaticShadowCache {
  constructor(options = {}) {
    this.renderer = options.renderer || null;
    this.sun = options.sun || null;
    this.staticGroups = (options.staticGroups || []).filter(Boolean);
    this.dynamicGroups = (options.dynamicGroups || []).filter(Boolean);
    this.getCameraState = typeof options.getCameraState === 'function' ? options.getCameraState : null;
    this.getStaticSources = typeof options.getStaticSources === 'function' ? options.getStaticSources : null;
    this.getDynamicSubtrees = typeof options.getDynamicSubtrees === 'function' ? options.getDynamicSubtrees : null;

    this.padFactor = options.padFactor ?? DEFAULT_PAD_FACTOR;
    this.zoomThreshold = options.zoomThreshold ?? DEFAULT_ZOOM_THRESHOLD;
    this.panSafety = options.panSafety ?? DEFAULT_PAN_SAFETY;
    this.maxYDrift = options.maxYDrift ?? DEFAULT_MAX_Y_DRIFT;
    this.enabled = options.enabled !== false;

    this._supported = isWebGL2BlitSupported(this.renderer) && Boolean(this.sun?.shadow);
    this._disabled = !this._supported;
    this._disposed = false;
    this._contextLost = false;
    this._valid = false;
    this._blitVerified = false;
    this._inShadowPass = false;

    this._fbo = null;
    this._rbo = null;
    this._fboWidth = 0;
    this._fboHeight = 0;
    this._fboInternalFormat = null;
    this._trackedShadowMap = null;

    this._cachedCenterX = 0;
    this._cachedCenterY = 0;
    this._cachedCenterZ = 0;
    this._cachedSpan = 0;
    this._cachedViewSpan = 0;
    this._cachedMapSize = 0;
    this._staticSignature = null;
    this._lastMissReason = 'uninitialized';

    this._stats = {
      hits: 0,
      reused: 0,
      misses: 0,
      blits: 0,
      invalidations: 0,
      fallbacks: 0,
      rehooks: 0
    };

    this._hookedShadowMap = null;
    this._origShadowRender = null;
    this._onContextLost = null;
    this._onContextRestored = null;

    if (this._supported) {
      this._attach();
    }
  }

  _hookShadowMap() {
    const sm = this.renderer?.shadowMap;
    if (!sm || typeof sm.render !== 'function') return false;
    if (this._hookedShadowMap === sm) return true;
    const wasHooked = this._hookedShadowMap !== null;
    this._hookedShadowMap = sm;
    this._origShadowRender = sm.render;
    sm.render = (lights, scene, camera) => this._renderShadowMap(lights, scene, camera);
    if (wasHooked) this._stats.rehooks++;
    return true;
  }

  _attach() {
    this._hookShadowMap();

    const dom = this.renderer.domElement;
    if (dom && typeof dom.addEventListener === 'function') {
      this._onContextLost = () => {
        this._contextLost = true;
        this._valid = false;
        this._trackedShadowMap = null;
        this._staticSignature = null;
        this._lastMissReason = 'context-lost';
        this._releaseGlResources(true);
        // Ensure Three.js onContextRestore copies safe update flags onto the fresh WebGLShadowMap.
        if (this.renderer?.shadowMap) {
          this.renderer.shadowMap.autoUpdate = true;
          this.renderer.shadowMap.needsUpdate = true;
        }
        if (this.sun?.shadow) {
          this.sun.shadow.needsUpdate = true;
        }
      };
      this._onContextRestored = () => {
        this._contextLost = false;
        this._valid = false;
        this._trackedShadowMap = null;
        this._blitVerified = false;
        this._staticSignature = null;
        this._lastMissReason = 'context-restored';
        if (this._disposed) return;
        this._supported = isWebGL2BlitSupported(this.renderer) && Boolean(this.sun?.shadow);
        if (this._supported) {
          this._disabled = false;
          // Three.js initGLContext() replaces renderer.shadowMap with a new WebGLShadowMap instance.
          this._hookShadowMap();
          if (this.renderer?.shadowMap) {
            this.renderer.shadowMap.needsUpdate = true;
          }
          if (this.sun?.shadow) {
            this.sun.shadow.needsUpdate = true;
          }
        } else if (this.renderer?.shadowMap) {
          this._disabled = true;
          this.renderer.shadowMap.autoUpdate = true;
          this.renderer.shadowMap.needsUpdate = true;
        }
      };
      dom.addEventListener('webglcontextlost', this._onContextLost, false);
      dom.addEventListener('webglcontextrestored', this._onContextRestored, false);
    }
  }

  isActive() {
    return this.enabled && this._supported && !this._disabled && !this._disposed && !this._contextLost;
  }

  invalidate(reason = 'manual') {
    this._valid = false;
    this._lastMissReason = reason;
    this._stats.invalidations++;
  }

  setEnabled(flag) {
    const next = Boolean(flag);
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) {
      this._valid = false;
      if (this.renderer?.shadowMap) this.renderer.shadowMap.autoUpdate = true;
    } else {
      this.invalidate('re-enabled');
    }
  }

  getStats() {
    return {
      enabled: this.enabled,
      supported: this._supported,
      disabled: this._disabled,
      valid: this._valid,
      contextLost: this._contextLost,
      blitVerified: this._blitVerified,
      hits: this._stats.hits,
      reused: this._stats.reused,
      misses: this._stats.misses,
      blits: this._stats.blits,
      invalidations: this._stats.invalidations,
      fallbacks: this._stats.fallbacks,
      rehooks: this._stats.rehooks,
      lastMissReason: this._lastMissReason,
      cachedSpan: this._cachedSpan,
      cachedViewSpan: this._cachedViewSpan,
      cachedCenter: {
        x: this._cachedCenterX,
        y: this._cachedCenterY,
        z: this._cachedCenterZ
      },
      fboWidth: this._fboWidth,
      fboHeight: this._fboHeight,
      estimatedVramBytes: this._fboWidth * this._fboHeight * 4
    };
  }

  // Updates sun shadow frustum using a padded, texel-snapped static tile.
  // Returns true when handled by the cache, or false to fall back to standard tight frustum.
  updateFrustum(camTarget, camHeight, sunDir, mapSize) {
    if (!this.isActive() || !this.sun || !camTarget || !sunDir) return false;
    // Defense-in-depth: if Three.js replaced renderer.shadowMap (e.g. context restore in any listener order),
    // re-hook the fresh instance once and force a clean static re-bake.
    if (this.renderer?.shadowMap && this.renderer.shadowMap !== this._hookedShadowMap) {
      this._hookShadowMap();
      this._valid = false;
      this._trackedShadowMap = null;
      this._blitVerified = false;
      this._lastMissReason = 'shadowmap-replaced';
      this.renderer.shadowMap.needsUpdate = true;
      if (this.sun?.shadow) this.sun.shadow.needsUpdate = true;
    }
    const size = Math.max(1, mapSize || this.sun.shadow?.mapSize?.x || 2048);
    const viewSpan = clamp(camHeight * 1.10, MIN_VIEW_SPAN, MAX_VIEW_SPAN);

    let missReason = null;
    if (!this._valid || this._cachedSpan <= 0 || this._cachedViewSpan <= 0) {
      missReason = this._lastMissReason || 'uninitialized';
    } else if (this._cachedMapSize !== size) {
      missReason = 'mapSize';
    } else {
      const zoomDrift = Math.abs(viewSpan - this._cachedViewSpan) / Math.max(1, this._cachedViewSpan);
      if (zoomDrift > this.zoomThreshold || viewSpan > this._cachedSpan * 0.96) {
        missReason = 'zoom';
      } else {
        const safeMargin = Math.max(0.5, (this._cachedSpan - viewSpan) * this.panSafety);
        const dx = Math.abs(camTarget.x - this._cachedCenterX);
        const dz = Math.abs(camTarget.z - this._cachedCenterZ);
        const dy = Math.abs((camTarget.y || 0) - this._cachedCenterY);
        if (dx > safeMargin || dz > safeMargin) {
          missReason = 'pan';
        } else if (dy > this.maxYDrift) {
          missReason = 'elevation';
        }
      }
    }

    if (missReason === null) {
      // Cache hit: keep sun frustum locked to the cached tile for 100% pixel-exact alignment.
      this._applySunFrustum(
        this._cachedCenterX,
        this._cachedCenterY,
        this._cachedCenterZ,
        this._cachedSpan,
        sunDir
      );
      return true;
    }

    // Cache miss: snap a new padded static shadow tile to exact shadow texels.
    const paddedSpan = clamp(viewSpan * this.padFactor, MIN_PADDED_SPAN, MAX_PADDED_SPAN);
    const texelWorld = (paddedSpan * 2) / size;
    const snapX = Math.round(camTarget.x / texelWorld) * texelWorld;
    const snapZ = Math.round(camTarget.z / texelWorld) * texelWorld;
    const snapY = camTarget.y || 0;

    this._cachedCenterX = snapX;
    this._cachedCenterY = snapY;
    this._cachedCenterZ = snapZ;
    this._cachedSpan = paddedSpan;
    this._cachedViewSpan = viewSpan;
    this._cachedMapSize = size;
    this._valid = false;
    this._lastMissReason = missReason;

    this._applySunFrustum(snapX, snapY, snapZ, paddedSpan, sunDir);
    return true;
  }

  _applySunFrustum(cx, cy, cz, span, sunDir) {
    this.sun.target.position.set(cx, cy, cz);
    this.sun.target.updateMatrixWorld();
    this.sun.position.set(
      cx + sunDir.x * SUN_DISTANCE,
      cy + sunDir.y * SUN_DISTANCE,
      cz + sunDir.z * SUN_DISTANCE
    );
    this.sun.updateMatrixWorld?.();

    const sc = this.sun.shadow.camera;
    if (
      Math.abs(sc.right - span) > 1e-4 ||
      Math.abs(sc.left + span) > 1e-4 ||
      Math.abs(sc.top - span) > 1e-4 ||
      Math.abs(sc.bottom + span) > 1e-4
    ) {
      sc.left = -span;
      sc.right = span;
      sc.top = span;
      sc.bottom = -span;
      sc.updateProjectionMatrix();
    }
  }

  _bindFramebuffer(gl, target, framebuffer) {
    if (this.renderer?.state && typeof this.renderer.state.bindFramebuffer === 'function') {
      this.renderer.state.bindFramebuffer(target, framebuffer);
    } else {
      gl.bindFramebuffer(target, framebuffer);
    }
  }

  _getShadowFramebuffer(shadowMapRT) {
    if (!shadowMapRT) return null;
    const props = this.renderer.properties.get(shadowMapRT);
    const fbo = props?.__webglFramebuffer;
    if (!fbo) return null;
    return Array.isArray(fbo) ? fbo[0] : fbo;
  }

  _ensureCacheFbo(gl, width, height, internalFormat) {
    if (!gl || !width || !height || !internalFormat) return false;
    if (
      this._fbo &&
      this._rbo &&
      this._fboWidth === width &&
      this._fboHeight === height &&
      this._fboInternalFormat === internalFormat
    ) {
      return true;
    }

    this._releaseGlResources(false);

    const fbo = gl.createFramebuffer();
    const rbo = gl.createRenderbuffer();
    if (!fbo || !rbo) {
      if (fbo) gl.deleteFramebuffer(fbo);
      if (rbo) gl.deleteRenderbuffer(rbo);
      return false;
    }

    const prevRbo = typeof gl.getParameter === 'function' ? gl.getParameter(gl.RENDERBUFFER_BINDING) : null;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
    gl.renderbufferStorage(gl.RENDERBUFFER, internalFormat, width, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, prevRbo || null);

    this._bindFramebuffer(gl, gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
    if (typeof gl.drawBuffers === 'function' && gl.NONE !== undefined) {
      gl.drawBuffers([gl.NONE]);
    }
    if (typeof gl.readBuffer === 'function' && gl.NONE !== undefined) {
      gl.readBuffer(gl.NONE);
    }

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    this._bindFramebuffer(gl, gl.FRAMEBUFFER, null);

    const err = typeof gl.getError === 'function' ? gl.getError() : 0;
    if (status !== gl.FRAMEBUFFER_COMPLETE || err !== (gl.NO_ERROR ?? 0)) {
      gl.deleteFramebuffer(fbo);
      gl.deleteRenderbuffer(rbo);
      return false;
    }

    this._fbo = fbo;
    this._rbo = rbo;
    this._fboWidth = width;
    this._fboHeight = height;
    this._fboInternalFormat = internalFormat;
    this._blitVerified = false;
    return true;
  }

  _blitDepth(gl, srcFbo, dstFbo, width, height) {
    if (this.renderer?.state?.setScissorTest) {
      this.renderer.state.setScissorTest(false);
    } else if (typeof gl.disable === 'function' && gl.SCISSOR_TEST !== undefined) {
      gl.disable(gl.SCISSOR_TEST);
    }

    this._bindFramebuffer(gl, gl.READ_FRAMEBUFFER, srcFbo);
    this._bindFramebuffer(gl, gl.DRAW_FRAMEBUFFER, dstFbo);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    this._bindFramebuffer(gl, gl.READ_FRAMEBUFFER, null);
    this._bindFramebuffer(gl, gl.DRAW_FRAMEBUFFER, null);
  }

  _runStandardShadowRender(lights, scene, camera) {
    const sm = this.renderer.shadowMap;
    sm.autoUpdate = true;
    sm.needsUpdate = true;
    if (this.sun?.shadow) this.sun.shadow.needsUpdate = true;
    this._origShadowRender.call(sm, lights, scene, camera);
  }

  _disableAndFallback(lights, scene, camera, reason) {
    this._disabled = true;
    this._valid = false;
    this._lastMissReason = reason;
    this._stats.fallbacks++;
    this._releaseGlResources(false);
    this._runStandardShadowRender(lights, scene, camera);
  }

  _collectDynamicSubtrees() {
    if (!this.getDynamicSubtrees) return [];
    const list = this.getDynamicSubtrees();
    if (!Array.isArray(list) || list.length === 0) return [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i]) out.push(list[i]);
    }
    return out;
  }

  _renderStaticBakePass(lights, scene, camera) {
    const sm = this.renderer.shadowMap;
    const dynamicSubtrees = this._collectDynamicSubtrees();
    const prevGroupVis = this.dynamicGroups.map((g) => g.visible);
    const prevSubVis = dynamicSubtrees.map((s) => s.visible);
    try {
      for (let i = 0; i < this.dynamicGroups.length; i++) {
        this.dynamicGroups[i].visible = false;
      }
      for (let i = 0; i < dynamicSubtrees.length; i++) {
        dynamicSubtrees[i].visible = false;
      }
      sm.autoUpdate = false;
      sm.needsUpdate = true;
      this.sun.shadow.needsUpdate = true;
      this._origShadowRender.call(sm, lights, scene, camera);
    } finally {
      for (let i = 0; i < dynamicSubtrees.length; i++) {
        dynamicSubtrees[i].visible = prevSubVis[i];
      }
      for (let i = 0; i < this.dynamicGroups.length; i++) {
        this.dynamicGroups[i].visible = prevGroupVis[i];
      }
    }
  }

  _renderDynamicOverlayPass(lights, scene, camera) {
    const sm = this.renderer.shadowMap;
    // Capture animated subtrees inside static groups (e.g. rotating windmill rotor / gristmill waterwheel)
    // that are currently visible in the live hierarchy before hiding staticGroups.
    const dynamicSubtrees = this._collectDynamicSubtrees();
    const visibleSubtrees = [];
    for (let i = 0; i < dynamicSubtrees.length; i++) {
      if (isEffectivelyVisible(dynamicSubtrees[i])) {
        visibleSubtrees.push(dynamicSubtrees[i]);
      }
    }

    const prevVis = this.staticGroups.map((g) => g.visible);
    const prevClear = this.renderer.clear;
    const prevAutoClearDepth = this.renderer.autoClearDepth;
    try {
      for (let i = 0; i < this.staticGroups.length; i++) {
        this.staticGroups[i].visible = false;
      }
      this.renderer.autoClearDepth = false;
      this.renderer.clear = () => {
        // Keep the blitted static shadow depth buffer intact; only keep depth writes enabled.
        this.renderer.state?.buffers?.depth?.setMask?.(true);
      };
      sm.autoUpdate = false;
      sm.needsUpdate = true;
      this.sun.shadow.needsUpdate = true;
      this._origShadowRender.call(sm, lights, scene, camera);

      // Render animated building subtrees directly with their already-computed world matrices
      // onto the same shadow map without clearing depth or invalidating the static cache.
      for (let i = 0; i < visibleSubtrees.length; i++) {
        sm.needsUpdate = true;
        this.sun.shadow.needsUpdate = true;
        this._origShadowRender.call(sm, lights, visibleSubtrees[i], camera);
      }
    } finally {
      this.renderer.clear = prevClear;
      this.renderer.autoClearDepth = prevAutoClearDepth;
      for (let i = 0; i < this.staticGroups.length; i++) {
        this.staticGroups[i].visible = prevVis[i];
      }
    }
  }

  _renderShadowMap(lights, scene, camera) {
    if (this._inShadowPass) {
      this._origShadowRender.call(this.renderer.shadowMap, lights, scene, camera);
      return;
    }

    const sm = this.renderer.shadowMap;
    const gl = this.renderer.getContext?.();

    // Clean pass-through when disabled, context lost, unsupported shadow type, or non-sun lights.
    if (
      !this.isActive() ||
      !sm.enabled ||
      !gl ||
      (typeof gl.isContextLost === 'function' && gl.isContextLost()) ||
      !isSupportedShadowMapType(sm.type) ||
      !Array.isArray(lights) ||
      lights.length !== 1 ||
      lights[0] !== this.sun
    ) {
      if (gl && !(typeof gl.isContextLost === 'function' && gl.isContextLost())) {
        if (!this.isActive()) sm.autoUpdate = true;
        this._origShadowRender.call(sm, lights, scene, camera);
      }
      return;
    }

    this._inShadowPass = true;
    const prevRT = this.renderer.getRenderTarget?.() ?? null;
    const prevFace = this.renderer.getActiveCubeFace?.() ?? 0;
    const prevMip = this.renderer.getActiveMipmapLevel?.() ?? 0;

    try {
      // Keep frustum synced even on direct renderer.render() calls (outside _updateCameraTransform).
      const cam = this.getCameraState?.();
      if (cam?.target && cam.sunDir) {
        this.updateFrustum(cam.target, cam.height, cam.sunDir, cam.mapSize);
      }

      // Detect building damage, cutaway switches, and late GLB swaps automatically.
      if (this.getStaticSources) {
        const sig = computeStaticSignature(this.getStaticSources());
        if (this._staticSignature !== null && sig !== this._staticSignature) {
          this._valid = false;
          this._lastMissReason = 'scene-changed';
        }
        this._staticSignature = sig;
      }

      const map = this.sun.shadow.map;
      if (!map || map !== this._trackedShadowMap) {
        this._valid = false;
        this._lastMissReason = 'shadow-map-changed';
      } else if (map.width !== this._fboWidth || map.height !== this._fboHeight) {
        this._valid = false;
        this._lastMissReason = 'shadow-map-resized';
      }

      // At overview, retain the last complete tile between dynamic passes.
      // Re-bakes, explicit refreshes, pause and street-level views always
      // render immediately. Compare wall time so slow frames skip no work.
      const now = cam?.frameTime;
      const interval = cam?.height >= 380 ? 65 : cam?.height >= 260 ? 49 :
        cam?.height >= 170 ? 32 : 0;
      if (this._valid && this._fbo && map && !sm.needsUpdate && !this.sun.shadow.needsUpdate &&
          interval && now >= this._lastOverlay && now - this._lastOverlay < interval) {
        this._stats.reused++;
        return;
      }
      this._lastOverlay = now;

      // CACHE HIT: blit cached static depth -> sun.shadow.map, then render ONLY dynamic units on top!
      if (this._valid && this._fbo && map) {
        const shadowFbo = this._getShadowFramebuffer(map);
        if (shadowFbo) {
          this._blitDepth(gl, this._fbo, shadowFbo, map.width, map.height);
          if (!this._blitVerified) {
            const err = typeof gl.getError === 'function' ? gl.getError() : 0;
            if (err !== (gl.NO_ERROR ?? 0)) {
              this.renderer.setRenderTarget?.(prevRT, prevFace, prevMip);
              this._disableAndFallback(lights, scene, camera, `blit-hit-err-${err}`);
              return;
            }
            this._blitVerified = true;
          }
          this._stats.blits++;
          this._stats.hits++;
          this._renderDynamicOverlayPass(lights, scene, camera);
          return;
        }
        this._valid = false;
        this._lastMissReason = 'missing-shadow-fbo';
      }

      // CACHE MISS: bake static casters -> save depth to staticDepthFBO -> render dynamic units on top!
      this._renderStaticBakePass(lights, scene, camera);

      const bakedMap = this.sun.shadow.map;
      const shadowFbo = this._getShadowFramebuffer(bakedMap);
      const depthFmt = resolveDepthInternalFormat(gl, bakedMap?.depthTexture);
      if (!bakedMap || !shadowFbo || !this._ensureCacheFbo(gl, bakedMap.width, bakedMap.height, depthFmt)) {
        this.renderer.setRenderTarget?.(prevRT, prevFace, prevMip);
        this._disableAndFallback(lights, scene, camera, 'fbo-init-failed');
        return;
      }

      this._blitDepth(gl, shadowFbo, this._fbo, bakedMap.width, bakedMap.height);
      if (!this._blitVerified) {
        const err = typeof gl.getError === 'function' ? gl.getError() : 0;
        if (err !== (gl.NO_ERROR ?? 0)) {
          this.renderer.setRenderTarget?.(prevRT, prevFace, prevMip);
          this._disableAndFallback(lights, scene, camera, `blit-bake-err-${err}`);
          return;
        }
        this._blitVerified = true;
      }

      this._valid = true;
      this._trackedShadowMap = bakedMap;
      this._stats.blits++;
      this._stats.misses++;

      // Static depth is already in sun.shadow.map from Step 1; overlay dynamic units without clearing!
      this._renderDynamicOverlayPass(lights, scene, camera);
    } finally {
      this._inShadowPass = false;
      // Ensure previous render target (screen or EffectComposer RT) is always restored cleanly.
      if (this.renderer.getRenderTarget?.() !== prevRT) {
        this.renderer.setRenderTarget?.(prevRT, prevFace, prevMip);
      }
    }
  }

  _releaseGlResources(contextAlreadyLost = false) {
    const gl = this.renderer?.getContext?.();
    const canDelete = !contextAlreadyLost && gl && !(typeof gl.isContextLost === 'function' && gl.isContextLost());
    if (canDelete) {
      if (this._fbo && typeof gl.deleteFramebuffer === 'function') gl.deleteFramebuffer(this._fbo);
      if (this._rbo && typeof gl.deleteRenderbuffer === 'function') gl.deleteRenderbuffer(this._rbo);
    }
    this._fbo = null;
    this._rbo = null;
    this._fboWidth = 0;
    this._fboHeight = 0;
    this._fboInternalFormat = null;
  }

  // Studio hides the battle renderer without destroying it. Keep the
  // shadow hook installed, but drop both sides of the cached depth copy.
  releaseIdleResources() {
    if (this._disposed) return;
    this.invalidate('idle');
    this._trackedShadowMap = null;
    this._blitVerified = false;
    this._releaseGlResources(this._contextLost);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._valid = false;

    const dom = this.renderer?.domElement;
    if (dom && typeof dom.removeEventListener === 'function') {
      if (this._onContextLost) dom.removeEventListener('webglcontextlost', this._onContextLost, false);
      if (this._onContextRestored) dom.removeEventListener('webglcontextrestored', this._onContextRestored, false);
    }
    this._onContextLost = null;
    this._onContextRestored = null;

    if (this._origShadowRender && this._hookedShadowMap) {
      this._hookedShadowMap.render = this._origShadowRender;
      this._hookedShadowMap.autoUpdate = true;
    }
    if (this.renderer?.shadowMap && this.renderer.shadowMap !== this._hookedShadowMap) {
      this.renderer.shadowMap.autoUpdate = true;
    }
    this._hookedShadowMap = null;
    this._origShadowRender = null;

    this._releaseGlResources(this._contextLost);
    this._trackedShadowMap = null;
  }
}
