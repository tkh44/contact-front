// CONTACT FRONT: THE LAST SPAN — Three.js WebGL2 Battlefield Renderer, Custom GLSL Shaders & Tactical RTT Controls
// Owns 960m × 640m Siversk Steel Bridge 3D terrain, animated river water, async 1K PBR .glb pool,
// dynamic roof cutaways & forest canopy fade, individual soldier/turret rendering, projected HUD plates,
// and volumetric FBM HDR bloom combat VFX.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as MapData from './mapData.js';

const DEFAULT_BOUNDS = { minX: -480, maxX: 480, minZ: -320, maxZ: 320, width: 960, depth: 640 };

function getMapBounds() {
  return MapData.MAP_BOUNDS || DEFAULT_BOUNDS;
}

function getRiverCenterZ(x) {
  return typeof MapData.getRiverZCenter === 'function'
    ? MapData.getRiverZCenter(x)
    : Math.sin((x / 312) * Math.PI) * 14.0;
}

function getRiverHalfW(x) {
  return typeof MapData.getRiverHalfWidth === 'function'
    ? MapData.getRiverHalfWidth(x)
    : 35.0 + 2.5 * Math.cos(x * 0.016);
}

function getGroundY(x, z) {
  if (typeof MapData.getGroundElevationAt === 'function') {
    return MapData.getGroundElevationAt(x, z);
  }
  if (typeof MapData.getElevationAt === 'function') {
    const onBridge = Math.abs(x) <= 10 && Math.abs(z) <= 46;
    return onBridge ? -2.0 : MapData.getElevationAt(x, z);
  }
  return 0;
}

function getSurfaceY(x, z) {
  if (typeof MapData.getElevationAt === 'function') {
    return MapData.getElevationAt(x, z);
  }
  if (Math.abs(x) <= 10 && Math.abs(z) <= 46) return 4.5;
  return getGroundY(x, z);
}

function getTerrainKind(x, z) {
  if (typeof MapData.getTerrainTypeAt === 'function') {
    return MapData.getTerrainTypeAt(x, z);
  }
  if (Math.abs(x) <= 10 && Math.abs(z) <= 46) return 'bridge';
  if (Math.abs(z - getRiverCenterZ(x)) <= getRiverHalfW(x)) return 'water';
  return 'field';
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function factionPalette(faction) {
  if (faction === 'severia') {
    return {
      primaryHex: 0xe04242,
      css: '#e85252',
      cssBg: 'rgba(64, 18, 20, 0.86)',
      hull: 0x344634,
      era: 0x263527,
      uniform: 0x2e4230,
      gear: 0x202d22,
      tracerR: 2.55,
      tracerG: 0.92,
      tracerB: 0.58
    };
  }
  return {
    primaryHex: 0xf2bf30,
    css: '#f4c538',
    cssBg: 'rgba(54, 44, 14, 0.86)',
    hull: 0x555b3e,
    era: 0x454a32,
    uniform: 0x5c5b3e,
    gear: 0x46442f,
    tracerR: 2.65,
    tracerG: 2.05,
    tracerB: 0.92
  };
}

// Lightweight Canvas2D 3D fallback if WebGL is completely unavailable in headless browser environments
class SoftwareBattleRenderer {
  constructor(canvas) {
    this.domElement = canvas;
    this.ctx = canvas.getContext('2d');
    this.pixelRatio = 1;
    this.width = 960;
    this.height = 600;
    this.shadowMap = { enabled: false, type: THREE.PCFShadowMap };
    this.capabilities = { maxTextureSize: 2048, getMaxAnisotropy: () => 1 };
    this._vp = new THREE.Matrix4();
    this._p = new THREE.Vector4();
    this._owner = null;
  }

  setOwner(owner) {
    this._owner = owner;
  }

  getContext() {
    return {
      isSoftwareFallback: true,
      isContextLost: () => !this.ctx,
      getError: () => 0
    };
  }

  setPixelRatio(pr) {
    this.pixelRatio = clamp(pr || 1, 0.5, 2);
  }

  setSize(w, h, updateStyle = false) {
    this.width = Math.max(1, Math.round(w));
    this.height = Math.max(1, Math.round(h));
    const bw = Math.max(1, Math.round(this.width * this.pixelRatio));
    const bh = Math.max(1, Math.round(this.height * this.pixelRatio));
    if (this.domElement.width !== bw) this.domElement.width = bw;
    if (this.domElement.height !== bh) this.domElement.height = bh;
    if (updateStyle) {
      this.domElement.style.width = `${this.width}px`;
      this.domElement.style.height = `${this.height}px`;
    }
  }

  _proj(x, y, z, out) {
    const p = this._p.set(x, y, z, 1).applyMatrix4(this._vp);
    if (p.w <= 0.01) return false;
    const inv = 1 / p.w;
    out[0] = (p.x * inv * 0.5 + 0.5) * this.width;
    out[1] = (0.5 - p.y * inv * 0.5) * this.height;
    out[2] = p.w;
    return true;
  }

  render(scene, camera) {
    const ctx = this.ctx;
    if (!ctx) return;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this._vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    const W = this.width;
    const H = this.height;
    ctx.save();
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.fillStyle = '#242b22';
    ctx.fillRect(0, 0, W, H);

    // Draw river ribbon
    const a = [];
    const b = [];
    ctx.fillStyle = '#182830';
    ctx.beginPath();
    let started = false;
    for (let x = -480; x <= 480; x += 24) {
      const zc = getRiverCenterZ(x);
      if (this._proj(x, 0, zc - 35, a)) {
        if (!started) {
          ctx.moveTo(a[0], a[1]);
          started = true;
        } else ctx.lineTo(a[0], a[1]);
      }
    }
    for (let x = 480; x >= -480; x -= 24) {
      const zc = getRiverCenterZ(x);
      if (this._proj(x, 0, zc + 35, a)) ctx.lineTo(a[0], a[1]);
    }
    if (started) {
      ctx.closePath();
      ctx.fill();
    }

    // Bridge deck
    if (this._proj(-10, 4.5, -46, a) && this._proj(10, 4.5, 46, b)) {
      const c = [];
      const d = [];
      this._proj(10, 4.5, -46, c);
      this._proj(-10, 4.5, 46, d);
      ctx.fillStyle = '#484e54';
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(d[0], d[1]);
      ctx.closePath();
      ctx.fill();
    }

    const st = this._owner?._latestState;
    if (st?.buildings) {
      for (const bldg of st.buildings) {
        const y = getGroundY(bldg.x, bldg.z);
        if (this._proj(bldg.x, y + 3, bldg.z, a)) {
          ctx.fillStyle = bldg.state === 'rubbled' ? '#4a3d34' : '#6c6a63';
          ctx.fillRect(a[0] - 12, a[1] - 9, 24, 18);
        }
      }
    }
    if (st?.units) {
      for (const u of st.units) {
        if (u.alive === false) continue;
        if (this._proj(u.x, getSurfaceY(u.x, u.z) + 1.0, u.z, a)) {
          ctx.fillStyle = u.faction === 'severia' ? '#e04242' : '#f2bf30';
          ctx.beginPath();
          ctx.arc(a[0], a[1], u.isVehicle ? 6 : 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  dispose() {
    this._owner = null;
  }
}

// Shared GLSL 4-octave FBM noise chunk for soft, polygon-edge-free volumetric shaders & terrain/water
const FBM_GLSL = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(17.3, 9.2);
      a *= 0.5;
    }
    return v;
  }
`;

export class BattleRenderer {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks || {};
    this._coverSpotProvider = typeof callbacks.getCoverSpots === 'function' ? callbacks.getCoverSpots : null;

    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    // Core view state
    this.renderStyle = 'pbr'; // 'pbr' | 'cc2'
    this.cutawayAll = false;
    this.playerFaction = 'orelia';
    this.targetingMode = null;
    this.selectedUnitIds = new Set();
    this._latestState = null;
    this._staticWorldBuilt = false;

    // Progressive WebGL2 context acquisition (copied & hardened from Studio3D for dual-GPU AMD Linux/Wayland)
    const { renderer, isWebGL, fallbackReason } = this._createRenderer(canvas);
    this.renderer = renderer;
    this.isWebGL = isWebGL;
    this.usingFallbackRenderer = !isWebGL;
    this.webglFallbackReason = fallbackReason;

    if (this.isWebGL) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (typeof this.renderer.setOwner === 'function') {
      this.renderer.setOwner(this);
    }

    // Scene & atmospheric autumn mist
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x181e24);
    this.scene.fog = new THREE.FogExp2(0x1c2329, 0.00105);

    // RoomEnvironment PBR IBL
    if (this.isWebGL) {
      try {
        this._pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this._envRT = this._pmrem.fromScene(roomEnv, 0.04);
        roomEnv.dispose();
        this.scene.environment = this._envRT.texture;
        this.scene.environmentIntensity = 0.56;
        // Clear any one-time ANGLE/SwiftShader PMREM probe flag
        this.renderer.getContext?.()?.getError?.();
      } catch {
        this._pmrem = null;
        this._envRT = null;
      }
    }

    // Steep Close Combat Diorama Cameras:
    // 'pbr' -> 32° FOV Perspective at steep 66° tactical pitch
    // 'cc2' -> True Orthographic camera + 0.62 quantized pixel-crisp buffer
    this.perspCamera = new THREE.PerspectiveCamera(32, 16 / 9, 1.5, 1100);
    this.orthoCamera = new THREE.OrthographicCamera(-80, 80, 45, -45, 1.5, 1100);
    this.activeCamera = this.perspCamera;

    // Camera rig parameters (height 28m street firefight -> 240m full bridge overview)
    this.camTarget = new THREE.Vector3(0, 2.0, 80);
    this._desiredCamTarget = new THREE.Vector3(0, 2.0, 80);
    this.camHeight = 96;
    this._desiredCamHeight = 96;
    this.camPitch = THREE.MathUtils.degToRad(66); // 66° steep Close Combat elevation angle
    this.camYaw = 0; // North (-Z) is up on screen, South (+Z) is bottom

    // Post-processing (EffectComposer + UnrealBloomPass + OutputPass)
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.outputPass = null;
    this._composerRT = null;
    if (this.isWebGL) {
      this._initPostProcessing();
    }

    // Async GLTFLoader & smart normalized model pool
    this.gltfLoader = new GLTFLoader();
    this._gltfPromises = new Map();
    this._soldierTemplates = new Map(); // key: `${faction}_${pose}` -> THREE.Object3D[]

    // Scene layer groups
    this.worldGroup = new THREE.Group();
    this.destructibleGroup = new THREE.Group();
    this.buildingsGroup = new THREE.Group();
    this.forestsGroup = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.vlsGroup = new THREE.Group();
    this.unitsGroup = new THREE.Group();
    this.ordersGroup = new THREE.Group();
    this.previewGroup = new THREE.Group();
    this.smokeScreenGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(
      this.worldGroup,
      this.destructibleGroup,
      this.buildingsGroup,
      this.forestsGroup,
      this.propsGroup,
      this.vlsGroup,
      this.unitsGroup,
      this.ordersGroup,
      this.previewGroup,
      this.smokeScreenGroup,
      this.vfxGroup
    );

    // Pooled dynamic entity maps
    this._buildingRecords = new Map(); // buildingId -> record
    this._forestRecords = new Map(); // forestId -> { group, apron, canopyMeshes, x, z, radius, faded }
    this._propRecords = new Map(); // propId -> THREE.Group
    this._vlRecords = new Map(); // vlId -> { group, ringMat, fillMat, beaconMat, gemMesh, vl }
    this._unitRecords = new Map(); // unitId -> record
    this._smokeRecords = new Map(); // smokeId -> { group, puffs[], x, z, radius }
    this._projectileRecords = new Map(); // projId -> { mesh, contrailTimer }
    this._simCraterRecords = new Map(); // craterId -> THREE.Group
    this._trackRutItems = []; // ring buffer of off-road armored track-rut decals

    // VFX & pooled dynamic blast PointLights (4 lights so simultaneous bridge/town blasts light up facades & girders!)
    this.vfxItems = [];
    this._craterItems = [];
    this.shakeIntensity = 0;
    this._consumedEvents = new WeakSet();
    this._blastLights = [];
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xff8a30, 0, 72, 1.35);
      pl.position.set(0, -50, 0);
      this.scene.add(pl);
      this._blastLights.push({
        light: pl,
        active: false,
        age: 0,
        duration: 2.1,
        peak: 180,
        basePos: new THREE.Vector3()
      });
    }
    this.muzzleLight = new THREE.PointLight(0xffd480, 0, 28, 1.6);
    this.scene.add(this.muzzleLight);

    // Fog-of-War LOS 128×96 RGBA DataTexture (RGBAFormat works in both WebGL2 & WebGL1 with 0 GL errors!)
    this._fowW = 128;
    this._fowH = 96;
    this._fowData = new Uint8Array(this._fowW * this._fowH * 4);
    for (let i = 0; i < this._fowData.length; i += 4) {
      this._fowData[i] = 215;
      this._fowData[i + 1] = 215;
      this._fowData[i + 2] = 215;
      this._fowData[i + 3] = 255;
    }
    this._fowTexture = new THREE.DataTexture(this._fowData, this._fowW, this._fowH, THREE.RGBAFormat);
    this._fowTexture.minFilter = THREE.LinearFilter;
    this._fowTexture.magFilter = THREE.LinearFilter;
    this._fowTexture.wrapS = THREE.ClampToEdgeWrapping;
    this._fowTexture.wrapT = THREE.ClampToEdgeWrapping;
    this._fowTexture.needsUpdate = true;
    this._fowAccum = 0;

    // Input, raycasting & tactical preview state
    this._keys = new Set();
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._leftDrag = null; // { startX, startY, curX, curY, active, shiftKey }
    this._panDrag = null; // { lastX, lastY }
    this._rightDrag = null; // { anchorX, anchorY, anchorZ, curX, curZ, facingYaw, targetUnitId, buildingId, coverSpots, dragged, shiftKey }
    this._hoverWorld = { x: 0, y: 0, z: 0, hoverUnitId: null, buildingId: null };

    // Scratch vectors (zero per-frame GC churn)
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpC = new THREE.Vector3();
    this._tmpProj = new THREE.Vector3();
    this._shakeOffset = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();

    // Build lighting, PBR terrain textures, shaders, terrain, river, bridge, tactical preview meshes, and 2D HUD overlay canvas
    this._setupLighting();
    this._initTerrainPbrTextures();
    this._initVfxShaders();
    this._buildTerrainAndRiver();
    this._buildCentralBridge();
    this._buildTacticalPreviewGizmos();
    this._mountHudOverlayCanvas();
    this._bindInputEvents();

    // Build initial static landmarks from MapData right away so map looks rich on frame 1
    this._ensureStaticMapEntities({
      vls: MapData.INITIAL_VLS || [],
      buildings: MapData.INITIAL_BUILDINGS || [],
      forests: MapData.INITIAL_FORESTS || [],
      props: MapData.INITIAL_PROPS || []
    });

    // Pre-warm core unit & apartment cutaway GLBs in background
    this._prewarmCoreModels();

    if (this.isWebGL) {
      this._onContextLost = (e) => {
        e.preventDefault();
        this._contextLost = true;
      };
      this._onContextRestored = () => {
        this._contextLost = false;
        this.resize();
      };
      this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    }

    this._updateCameraTransform();
    this.resize();

    this._ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    if (this._ro && this.canvas.parentElement) {
      this._ro.observe(this.canvas.parentElement);
    }
    this._onWindowResize = () => this.resize();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._onWindowResize);
    }

    this._lastTime = performance.now();
    this._elapsed = 0;
    this._raf = requestAnimationFrame(() => this._loop());
  }

  // Progressive WebGL context acquisition identical to battle-tested Studio3D._createRenderer
  _createRenderer(canvas) {
    const attempts = [
      () => new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }),
      () => new THREE.WebGLRenderer({ canvas, antialias: true }),
      () => new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: false }),
      () => {
        const ctxAttrs = { alpha: false, depth: true, antialias: false, failIfMajorPerformanceCaveat: false };
        const ctx =
          canvas.getContext('webgl2', ctxAttrs) ||
          canvas.getContext('webgl', ctxAttrs) ||
          canvas.getContext('experimental-webgl', ctxAttrs);
        if (!ctx) throw new Error('WebGL context unavailable');
        return new THREE.WebGLRenderer({ canvas, context: ctx, antialias: false });
      }
    ];

    let lastErr = null;
    for (const make of attempts) {
      try {
        const renderer = make();
        if (renderer) return { renderer, isWebGL: true, fallbackReason: null };
      } catch (err) {
        lastErr = err;
      }
    }

    return {
      renderer: new SoftwareBattleRenderer(canvas),
      isWebGL: false,
      fallbackReason: lastErr ? String(lastErr.message || lastErr) : 'WebGL context unavailable'
    };
  }

  _initPostProcessing() {
    try {
      const w = Math.max(320, this.canvas.parentElement?.clientWidth || 960);
      const h = Math.max(240, this.canvas.parentElement?.clientHeight || 600);
      this._composerRT = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      });
      this.composer = new EffectComposer(this.renderer, this._composerRT);
      this.renderPass = new RenderPass(this.scene, this.activeCamera);
      // Threshold 1.15 ensures normal sunlit PBR surfaces stay crisp while HDR blasts/sparks/tracers bloom
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.36, 0.34, 1.15);
      this.outputPass = new OutputPass();
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.outputPass);
    } catch {
      if (this._composerRT) {
        this._composerRT.dispose();
        this._composerRT = null;
      }
      this.composer = null;
      this.renderPass = null;
      this.bloomPass = null;
      this.outputPass = null;
    }
  }

  _setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xc4d8ec, 0x3b3529, 0.56);
    this.scene.add(this.hemiLight);

    // Late-autumn directional sun casting razor-sharp Close Combat tactical shadows
    this._sunDir = new THREE.Vector3(0.46, 0.75, 0.47).normalize();
    this.sun = new THREE.DirectionalLight(0xfff0d4, 2.05);
    this.sun.position.copy(this._sunDir).multiplyScalar(240);
    this.sun.castShadow = true;

    const maxTex = this.renderer?.capabilities?.maxTextureSize || 2048;
    this._shadowMapSize = Math.min(4096, maxTex >= 4096 ? 4096 : 2048);
    this.sun.shadow.mapSize.set(this._shadowMapSize, this._shadowMapSize);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 560;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 1.8;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.rimLight = new THREE.DirectionalLight(0x7a9ec4, 0.52);
    this.rimLight.position.set(-140, 95, -120);
    this.scene.add(this.rimLight);
  }

  // Updates directional shadow frustum to tightly track camera target & zoom height (texel-snapped for zero shimmer!)
  _updateShadowFrustum() {
    if (!this.sun) return;
    const span = clamp(this.camHeight * 1.28, 48, 250);
    const texelWorld = (span * 2) / this._shadowMapSize;
    const snapX = Math.round(this.camTarget.x / texelWorld) * texelWorld;
    const snapZ = Math.round(this.camTarget.z / texelWorld) * texelWorld;

    this.sun.target.position.set(snapX, this.camTarget.y, snapZ);
    this.sun.target.updateMatrixWorld();
    this.sun.position.set(
      snapX + this._sunDir.x * 260,
      this.camTarget.y + this._sunDir.y * 260,
      snapZ + this._sunDir.z * 260
    );

    const sc = this.sun.shadow.camera;
    if (Math.abs(sc.right - span) > 1.5) {
      sc.left = -span;
      sc.right = span;
      sc.top = span;
      sc.bottom = -span;
      sc.updateProjectionMatrix();
    }
  }

  // ============================================================================
  // SEAMLESS 1K PBR TERRAIN TEXTURE POOL + PROCEDURAL SEED + ASYNC HOT-UPGRADE
  // ============================================================================

  _initTerrainPbrTextures() {
    const hwAniso = this.isWebGL ? (this.renderer.capabilities.getMaxAnisotropy?.() ?? 1) : 1;
    const maxAniso = Math.max(1, Math.min(8, hwAniso));

    const makeCanvas = (size = 256) => {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      return c;
    };

    const configRepeatTex = (tex, isSrgb = false) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    // Organic radial FBM-feathered alpha mask so craters, rubble aprons & forest floors have zero hard circle edges
    const createFeatherAlphaTex = () => {
      const c = makeCanvas(256);
      if (!c) return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(256, 256);
      const d = img.data;
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const nx = (x / 255) * 2 - 1;
          const ny = (y / 255) * 2 - 1;
          const r = Math.hypot(nx, ny);
          const ang = Math.atan2(ny, nx);
          const lobe =
            0.09 * Math.sin(ang * 5 + 1.1) +
            0.06 * Math.cos(ang * 9 - 0.7) +
            0.04 * Math.sin(ang * 15 + 2.3);
          const alpha = clamp(1 - (r + lobe - 0.56) / 0.4, 0, 1);
          const smooth = alpha * alpha * (3 - 2 * alpha);
          const v = Math.round(smooth * 255);
          const idx = (y * 256 + x) * 4;
          d[idx] = v;
          d[idx + 1] = v;
          d[idx + 2] = v;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.needsUpdate = true;
      return t;
    };

    // Builds an immediate seamless 256×256 procedural PBR seed set (albedo + normal + roughness + packed normRough)
    const createSeedSet = (kind) => {
      const sz = 256;
      const albC = makeCanvas(sz);
      const nrmC = makeCanvas(sz);
      const rghC = makeCanvas(sz);
      const nrC = makeCanvas(sz);

      if (!albC) {
        const one = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
        const flatNr = new THREE.DataTexture(new Uint8Array([128, 128, 210, 255]), 1, 1, THREE.RGBAFormat);
        return { albedo: one, normal: flatNr, roughness: one, normRough: flatNr };
      }

      const aCtx = albC.getContext('2d');
      const nCtx = nrmC.getContext('2d');
      const rCtx = rghC.getContext('2d');
      const nrCtx = nrC.getContext('2d');

      const aImg = aCtx.createImageData(sz, sz);
      const nImg = nCtx.createImageData(sz, sz);
      const rImg = rCtx.createImageData(sz, sz);
      const nrImg = nrCtx.createImageData(sz, sz);
      const hMap = new Float32Array(sz * sz);
      const roughArr = new Float32Array(sz * sz);

      // Periodic deterministic hash for seamless 256×256 procedural seed relief
      const hashP = (ix, iy, s) => {
        const wx = ((ix % s) + s) % s;
        const wy = ((iy % s) + s) % s;
        const n = Math.sin(wx * 127.1 + wy * 311.7) * 43758.5453;
        return n - Math.floor(n);
      };
      const pNoise = (u, v, freq) => {
        const x = u * freq;
        const y = v * freq;
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const a = hashP(ix, iy, freq);
        const b = hashP(ix + 1, iy, freq);
        const c = hashP(ix, iy + 1, freq);
        const d = hashP(ix + 1, iy + 1, freq);
        return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
      };

      for (let py = 0; py < sz; py++) {
        const v = py / sz;
        for (let px = 0; px < sz; px++) {
          const u = px / sz;
          const idx = py * sz + px;
          const i4 = idx * 4;
          const n1 = pNoise(u, v, 6);
          const n2 = pNoise(u, v, 18);
          const n3 = pNoise(u, v, 54);

          let r = 80;
          let g = 80;
          let b = 76;
          let h = n2 * 0.5 + n3 * 0.5;
          let rough = 0.86;

          if (kind === 'asphalt') {
            const puddle = clamp((n1 * 0.65 + n2 * 0.35 - 0.58) * 4.2, 0, 1);
            const base = 42 + n3 * 22 + n2 * 10;
            r = base * (1 - puddle * 0.35);
            g = (base + 2) * (1 - puddle * 0.33);
            b = (base + 6) * (1 - puddle * 0.28);
            h = n3 * 0.45 * (1 - puddle * 0.85);
            rough = 0.84 - puddle * 0.64;
          } else if (kind === 'cobblestone') {
            const gx = (u * 12) % 1;
            const gy = (v * 16 + (Math.floor(u * 12) % 2) * 0.5) % 1;
            const crown = Math.min(gx, 1 - gx, gy, 1 - gy);
            const stone = clamp((crown - 0.08) * 6.5, 0, 1);
            const sv = hashP(Math.floor(u * 12), Math.floor(v * 16), 32);
            r = 34 + stone * (46 + sv * 26) + n3 * 10;
            g = 33 + stone * (44 + sv * 22) + n3 * 10;
            b = 32 + stone * (42 + sv * 18) + n3 * 10;
            h = stone * 0.82 + n3 * 0.18;
            rough = stone > 0.3 ? 0.56 + n2 * 0.22 : 0.32;
          } else if (kind === 'mudroad') {
            const rutL = Math.exp(-(((u - 0.28) * 9.5) ** 2));
            const rutR = Math.exp(-(((u - 0.72) * 9.5) ** 2));
            const rut = clamp(rutL + rutR, 0, 1);
            const cleat = (Math.sin(v * Math.PI * 36) * 0.5 + 0.5) * rut;
            const waterInRut = clamp(rut * (0.55 + n1 * 0.6) - 0.35, 0, 1);
            r = 68 - rut * 22 + n2 * 18 + cleat * 8;
            g = 54 - rut * 18 + n2 * 15 + cleat * 6;
            b = 40 - rut * 12 + n2 * 11 + cleat * 4;
            h = 0.65 - rut * 0.52 + cleat * 0.24 + n3 * 0.18;
            rough = 0.88 - waterInRut * 0.68;
          } else if (kind === 'forest') {
            const leaf = clamp((n3 - 0.62) * 3.8, 0, 1);
            const moss = clamp((n1 - 0.48) * 2.4, 0, 1);
            r = 58 + moss * -14 + leaf * 115 + n2 * 20;
            g = 52 + moss * 22 + leaf * 76 + n2 * 18;
            b = 32 + moss * -6 + leaf * 14 + n2 * 10;
            h = n2 * 0.55 + n3 * 0.45 + leaf * 0.2;
            rough = 0.86 + n3 * 0.1;
          } else if (kind === 'rubble') {
            const dx = u - 0.5;
            const dy = v - 0.5;
            const rad = Math.hypot(dx, dy) * 2;
            const bowl = clamp(1 - rad / 0.65, 0, 1);
            const berm = Math.exp(-(((rad - 0.62) * 5.2) ** 2));
            const brick = clamp((n3 - 0.72) * 4.5, 0, 1) * (1 - bowl * 0.7);
            r = (66 + berm * 34 - bowl * 42 + brick * 68 + n2 * 22);
            g = (60 + berm * 28 - bowl * 38 + brick * 22 + n2 * 20);
            b = (54 + berm * 22 - bowl * 34 + brick * 14 + n2 * 18);
            h = 0.45 - bowl * 0.42 + berm * 0.48 + n3 * 0.28;
            rough = 0.92 - bowl * 0.18;
          } else {
            // river normal ripples
            r = 28;
            g = 44;
            b = 52;
            h = n2 * 0.6 + n3 * 0.4;
            rough = 0.15;
          }

          hMap[idx] = h;
          roughArr[idx] = clamp(rough, 0.08, 0.98);
          aImg.data[i4] = clamp(Math.round(r), 0, 255);
          aImg.data[i4 + 1] = clamp(Math.round(g), 0, 255);
          aImg.data[i4 + 2] = clamp(Math.round(b), 0, 255);
          aImg.data[i4 + 3] = 255;

          const rv = Math.round(roughArr[idx] * 255);
          rImg.data[i4] = rv;
          rImg.data[i4 + 1] = rv;
          rImg.data[i4 + 2] = rv;
          rImg.data[i4 + 3] = 255;
        }
      }

      // Compute seamless wrapped tangent-space normal + packed normRough (R=nx, G=ny, B=rough)
      const strength = kind === 'cobblestone' || kind === 'rubble' ? 3.4 : 2.6;
      for (let py = 0; py < sz; py++) {
        const ym = ((py - 1 + sz) % sz) * sz;
        const yp = ((py + 1) % sz) * sz;
        const y0 = py * sz;
        for (let px = 0; px < sz; px++) {
          const xm = (px - 1 + sz) % sz;
          const xp = (px + 1) % sz;
          const dhx = (hMap[y0 + xp] - hMap[y0 + xm]) * strength;
          const dhy = (hMap[yp + px] - hMap[ym + px]) * strength;
          const invL = 1 / Math.hypot(dhx, dhy, 1);
          const nxByte = clamp(Math.round((-dhx * invL * 0.5 + 0.5) * 255), 0, 255);
          const nyByte = clamp(Math.round((-dhy * invL * 0.5 + 0.5) * 255), 0, 255);
          const nzByte = clamp(Math.round((invL * 0.5 + 0.5) * 255), 0, 255);
          const rByte = Math.round(roughArr[y0 + px] * 255);
          const i4 = (y0 + px) * 4;

          nImg.data[i4] = nxByte;
          nImg.data[i4 + 1] = nyByte;
          nImg.data[i4 + 2] = nzByte;
          nImg.data[i4 + 3] = 255;

          nrImg.data[i4] = nxByte;
          nrImg.data[i4 + 1] = nyByte;
          nrImg.data[i4 + 2] = rByte;
          nrImg.data[i4 + 3] = 255;
        }
      }

      aCtx.putImageData(aImg, 0, 0);
      nCtx.putImageData(nImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
      nrCtx.putImageData(nrImg, 0, 0);

      return {
        albC,
        nrmC,
        rghC,
        nrC,
        albedo: configRepeatTex(new THREE.CanvasTexture(albC), true),
        normal: configRepeatTex(new THREE.CanvasTexture(nrmC), false),
        roughness: configRepeatTex(new THREE.CanvasTexture(rghC), false),
        normRough: configRepeatTex(new THREE.CanvasTexture(nrC), false)
      };
    };

    const featherAlpha = createFeatherAlphaTex();
    this._terrainPbr = {
      featherAlpha,
      asphalt: createSeedSet('asphalt'),
      cobblestone: createSeedSet('cobblestone'),
      mudroad: createSeedSet('mudroad'),
      forest: createSeedSet('forest'),
      rubble: createSeedSet('rubble'),
      river: createSeedSet('river')
    };

    // Shared normal-mapped PBR materials for 3D craters, rubble aprons, forest floors & tank track ruts
    this._rubbleCraterMat = new THREE.MeshStandardMaterial({
      map: this._terrainPbr.rubble.albedo,
      normalMap: this._terrainPbr.rubble.normal,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: this._terrainPbr.rubble.roughness,
      roughness: 0.94,
      metalness: 0.05,
      alphaMap: featherAlpha,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    });

    this._forestApronMat = new THREE.MeshStandardMaterial({
      map: this._terrainPbr.forest.albedo,
      normalMap: this._terrainPbr.forest.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this._terrainPbr.forest.roughness,
      roughness: 0.95,
      metalness: 0.02,
      alphaMap: featherAlpha,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    this._trackRutMat = new THREE.MeshStandardMaterial({
      map: this._terrainPbr.mudroad.albedo,
      normalMap: this._terrainPbr.mudroad.normal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: this._terrainPbr.mudroad.roughness,
      roughness: 0.78,
      metalness: 0.04,
      alphaMap: featherAlpha,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    // Async hot-upgrade from baked 1024×1024 ./assets/textures/terrain/{id}_{albedo,normal,roughness}.jpg
    if (typeof Image !== 'undefined') {
      for (const id of ['asphalt', 'mudroad', 'cobblestone', 'forest', 'rubble', 'river']) {
        this._upgradeTerrainPbrFromDisk(id);
      }
    }
  }

  _upgradeTerrainPbrFromDisk(id) {
    const slot = this._terrainPbr?.[id];
    if (!slot || !slot.albC) return;

    const hwAniso = this.isWebGL ? (this.renderer.capabilities.getMaxAnisotropy?.() ?? 1) : 1;
    const maxAniso = Math.max(1, Math.min(8, hwAniso));
    const configTex = (tex, isSrgb = false) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const loadImg = (url) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });

    Promise.all([
      loadImg(`./assets/textures/terrain/${id}_albedo.jpg`),
      loadImg(`./assets/textures/terrain/${id}_normal.jpg`),
      loadImg(`./assets/textures/terrain/${id}_roughness.jpg`)
    ])
      .then(([albImg, nrmImg, rghImg]) => {
        if (this._disposed) return;
        const S = Math.min(1024, albImg.naturalWidth || 1024);

        const mkCanvas = () => {
          const c = document.createElement('canvas');
          c.width = S;
          c.height = S;
          return c;
        };

        // Allocate fresh 1024×1024 CanvasTextures so WebGL2 immutable texStorage2D gets full 1K mipmaps cleanly!
        const albC = mkCanvas();
        albC.getContext('2d').drawImage(albImg, 0, 0, S, S);
        const nextAlb = configTex(new THREE.CanvasTexture(albC), true);

        const nrmC = mkCanvas();
        const nCtx = nrmC.getContext('2d');
        nCtx.drawImage(nrmImg, 0, 0, S, S);
        const nextNrm = configTex(new THREE.CanvasTexture(nrmC), false);

        const rghC = mkCanvas();
        const rCtx = rghC.getContext('2d');
        rCtx.drawImage(rghImg, 0, 0, S, S);
        const nextRgh = configTex(new THREE.CanvasTexture(rghC), false);

        const nrC = mkCanvas();
        const nrCtx = nrC.getContext('2d');
        const nData = nCtx.getImageData(0, 0, S, S).data;
        const rData = rCtx.getImageData(0, 0, S, S).data;
        const packed = nrCtx.createImageData(S, S);
        const pData = packed.data;
        for (let i = 0; i < pData.length; i += 4) {
          pData[i] = nData[i];
          pData[i + 1] = nData[i + 1];
          pData[i + 2] = rData[i];
          pData[i + 3] = 255;
        }
        nrCtx.putImageData(packed, 0, 0);
        const nextNR = configTex(new THREE.CanvasTexture(nrC), false);

        // Dispose 256×256 procedural seed textures cleanly
        const oldAlb = slot.albedo;
        const oldNrm = slot.normal;
        const oldRgh = slot.roughness;
        const oldNR = slot.normRough;

        slot.albC = albC;
        slot.nrmC = nrmC;
        slot.rghC = rghC;
        slot.nrC = nrC;
        slot.albedo = nextAlb;
        slot.normal = nextNrm;
        slot.roughness = nextRgh;
        slot.normRough = nextNR;

        // Bind fresh 1K PBR textures into terrain uniforms, water shader & destructible PBR materials
        if (this._terrainUniforms) {
          if (id === 'asphalt') {
            this._terrainUniforms.uAsphaltMap.value = nextAlb;
            this._terrainUniforms.uAsphaltNR.value = nextNR;
          } else if (id === 'cobblestone') {
            this._terrainUniforms.uCobbleMap.value = nextAlb;
            this._terrainUniforms.uCobbleNR.value = nextNR;
          } else if (id === 'mudroad') {
            this._terrainUniforms.uMudMap.value = nextAlb;
            this._terrainUniforms.uMudNR.value = nextNR;
          } else if (id === 'forest') {
            this._terrainUniforms.uForestMap.value = nextAlb;
            this._terrainUniforms.uForestNR.value = nextNR;
          }
        }
        if (id === 'river' && this._waterUniforms?.uRiverNormal) {
          this._waterUniforms.uRiverNormal.value = nextNrm;
        }
        if (id === 'rubble' && this._rubbleCraterMat) {
          this._rubbleCraterMat.map = nextAlb;
          this._rubbleCraterMat.normalMap = nextNrm;
          this._rubbleCraterMat.roughnessMap = nextRgh;
          this._rubbleCraterMat.needsUpdate = true;
        }
        if (id === 'forest' && this._forestApronMat) {
          this._forestApronMat.map = nextAlb;
          this._forestApronMat.normalMap = nextNrm;
          this._forestApronMat.roughnessMap = nextRgh;
          this._forestApronMat.needsUpdate = true;
        }
        if (id === 'mudroad' && this._trackRutMat) {
          this._trackRutMat.map = nextAlb;
          this._trackRutMat.normalMap = nextNrm;
          this._trackRutMat.roughnessMap = nextRgh;
          this._trackRutMat.needsUpdate = true;
        }

        oldAlb?.dispose();
        oldNrm?.dispose();
        oldRgh?.dispose();
        oldNR?.dispose();
      })
      .catch(() => {
        // Keep high-craft procedural PBR seed textures seamlessly if baked JPEGs aren't on disk yet
      });
  }

  // ============================================================================
  // CUSTOM GLSL 960m × 640m TERRAIN SHADER + ANIMATED SIVERSK RIVER WATER SHADER
  // ============================================================================

  _buildTerrainAndRiver() {
    const bounds = getMapBounds();
    const segX = 240;
    const segZ = 160;
    const geo = new THREE.PlaneGeometry(bounds.width, bounds.depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const vertCount = pos.count;
    const biomeA = new Float32Array(vertCount * 4); // x:field, y:asphalt, z:cobble, w:mud_road
    const biomeB = new Float32Array(vertCount * 4); // x:forest, y:riverbank/ford, z:rock_ridge, w:urban

    const sampleBiomeWeights = (wx, wz, wy) => {
      const wA = [0, 0, 0, 0];
      const wB = [0, 0, 0, 0];
      const offsets = [
        [0, 0, 2.2],
        [-2.6, 0, 1],
        [2.6, 0, 1],
        [0, -2.6, 1],
        [0, 2.6, 1]
      ];
      for (let k = 0; k < offsets.length; k++) {
        const sx = wx + offsets[k][0];
        const sz = wz + offsets[k][1];
        const wt = offsets[k][2];
        const kind = getTerrainKind(sx, sz);
        if (kind === 'asphalt' || kind === 'bridge') wA[1] += wt * 1.4;
        else if (kind === 'cobblestone') wA[2] += wt * 1.35;
        else if (kind === 'mud_road') wA[3] += wt * 1.3;
        else if (kind === 'forest') wB[0] += wt * 1.15;
        else if (kind === 'water' || kind === 'ford') wB[1] += wt * 1.3;
        else if (kind === 'urban') wB[3] += wt * 1.1;
        else wA[0] += wt;
      }
      // Rocky pine ridge blend on elevated NE slopes
      if (wy > 5.2 && wx > 155 && wz < -55) {
        wB[2] += clamp((wy - 5.2) * 0.45, 0, 3.2);
      }
      // Muddy shoreline transition along Siversk River banks
      const riverDist = Math.abs(wz - getRiverCenterZ(wx));
      const hw = getRiverHalfW(wx);
      if (riverDist < hw + 9) {
        wB[1] += (1 - clamp((riverDist - (hw - 2)) / 11, 0, 1)) * 2.4;
      }

      const sum = wA[0] + wA[1] + wA[2] + wA[3] + wB[0] + wB[1] + wB[2] + wB[3] || 1;
      return [
        wA[0] / sum,
        wA[1] / sum,
        wA[2] / sum,
        wA[3] / sum,
        wB[0] / sum,
        wB[1] / sum,
        wB[2] / sum,
        wB[3] / sum
      ];
    };

    for (let i = 0; i < vertCount; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const wy = getGroundY(wx, wz);
      pos.setY(i, wy);

      const bw = sampleBiomeWeights(wx, wz, wy);
      const i4 = i * 4;
      biomeA[i4] = bw[0];
      biomeA[i4 + 1] = bw[1];
      biomeA[i4 + 2] = bw[2];
      biomeA[i4 + 3] = bw[3];
      biomeB[i4] = bw[4];
      biomeB[i4 + 1] = bw[5];
      biomeB[i4 + 2] = bw[6];
      biomeB[i4 + 3] = bw[7];
    }

    geo.setAttribute('aBiomeA', new THREE.BufferAttribute(biomeA, 4));
    geo.setAttribute('aBiomeB', new THREE.BufferAttribute(biomeB, 4));
    geo.computeVertexNormals();

    // PBR MeshStandardMaterial augmented with custom GLSL multi-biome splatting + FoW LOS darkening
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.45
    });

    this._terrainUniforms = {
      uFowMap: { value: this._fowTexture },
      uAsphaltMap: { value: this._terrainPbr.asphalt.albedo },
      uAsphaltNR: { value: this._terrainPbr.asphalt.normRough },
      uCobbleMap: { value: this._terrainPbr.cobblestone.albedo },
      uCobbleNR: { value: this._terrainPbr.cobblestone.normRough },
      uMudMap: { value: this._terrainPbr.mudroad.albedo },
      uMudNR: { value: this._terrainPbr.mudroad.normRough },
      uForestMap: { value: this._terrainPbr.forest.albedo },
      uForestNR: { value: this._terrainPbr.forest.normRough },
      uMapMin: { value: new THREE.Vector2(bounds.minX, bounds.minZ) },
      uMapSize: { value: new THREE.Vector2(bounds.width, bounds.depth) },
      uDeployPhase: { value: 0.0 },
      uPlayerIsOrelia: { value: 1.0 }
    };

    terrainMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this._terrainUniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aBiomeA;
          attribute vec4 aBiomeB;
          varying vec4 vBiomeA;
          varying vec4 vBiomeB;
          varying vec3 vWorldPos;
          varying vec3 vViewAxisX;
          `
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBiomeA = aBiomeA;
          vBiomeB = aBiomeB;
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vViewAxisX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uFowMap;
          uniform sampler2D uAsphaltMap;
          uniform sampler2D uAsphaltNR;
          uniform sampler2D uCobbleMap;
          uniform sampler2D uCobbleNR;
          uniform sampler2D uMudMap;
          uniform sampler2D uMudNR;
          uniform sampler2D uForestMap;
          uniform sampler2D uForestNR;
          uniform vec2 uMapMin;
          uniform vec2 uMapSize;
          uniform float uDeployPhase;
          uniform float uPlayerIsOrelia;
          varying vec4 vBiomeA;
          varying vec4 vBiomeB;
          varying vec3 vWorldPos;
          varying vec3 vViewAxisX;
          ${FBM_GLSL}
          `
        )
        .replace(
          '#include <map_fragment>',
          `
          vec2 wp = vWorldPos.xz;
          float macroN = fbm(wp * 0.022);
          float midN = fbm(wp * 0.14);
          float microN = vnoise(wp * 1.15);

          // Anti-tiling dual-scale UVs (crisp 8.5m street detail + rotated 29m macro detail)
          vec2 uvRoad = wp * 0.118;
          vec2 uvCobble = wp * 0.145;
          vec2 uvMud = wp * 0.125;
          vec2 uvNatA = wp * 0.105;
          mat2 rotM = mat2(0.82, -0.57, 0.57, 0.82);
          vec2 uvNatB = (rotM * wp) * 0.034;

          // Sample baked 1K PBR Albedo + packed Normal.xy / Roughness.z maps
          vec3 texAsphalt = texture2D(uAsphaltMap, uvRoad).rgb;
          vec3 nrAsphalt = texture2D(uAsphaltNR, uvRoad).xyz;

          vec3 texCobble = texture2D(uCobbleMap, uvCobble).rgb;
          vec3 nrCobble = texture2D(uCobbleNR, uvCobble).xyz;

          vec3 texMud = texture2D(uMudMap, uvMud).rgb;
          vec3 nrMud = texture2D(uMudNR, uvMud).xyz;

          vec3 texForestA = texture2D(uForestMap, uvNatA).rgb;
          vec3 texForestB = texture2D(uForestMap, uvNatB).rgb;
          vec3 texForest = mix(texForestA, texForestB, 0.38);
          vec3 nrForest = mix(texture2D(uForestNR, uvNatA).xyz, texture2D(uForestNR, uvNatB).xyz, 0.38);

          // 1. Autumn Eastern European Steppe Grass & Meadow (enriched with PBR micro-foliage & normal relief)
          vec3 grassOlive = vec3(0.245, 0.278, 0.155);
          vec3 grassGold = vec3(0.395, 0.340, 0.175);
          vec3 colField = mix(grassOlive, grassGold, smoothstep(0.30, 0.74, macroN));
          colField = mix(colField, texForest * vec3(1.05, 1.08, 0.88), 0.44);
          colField = mix(colField, texMud * 0.85, smoothstep(0.68, 0.92, midN) * 0.32);

          // 2. Cracked Wet Asphalt Highway + weathered center lane dashes
          vec3 colAsphalt = texAsphalt * (0.90 + 0.20 * midN);
          float onMainHwy = (1.0 - smoothstep(0.14, 0.24, abs(wp.x))) * step(46.5, abs(wp.y));
          float dash = step(0.45, fract(wp.y * 0.12));
          colAsphalt = mix(colAsphalt, vec3(0.66, 0.56, 0.28), onMainHwy * dash * vBiomeA.y * 0.68);

          // 3. Hand-Laid Wet Town Square Cobblestones
          vec3 colCobble = texCobble * (0.92 + 0.18 * macroN);

          // 4. Tank-Rutted Rasputitsa Mud Roads
          vec3 colMud = texMud * (0.90 + 0.22 * macroN);

          // 5. Lush Autumn Birch & Pine Forest Floor
          vec3 colForest = texForest * (0.88 + 0.24 * macroN);

          // 6. Wet Siversk River Mud & Western Ford Gravel Banks
          float isFordBand = 1.0 - smoothstep(9.0, 16.0, abs(wp.x + 312.0));
          vec3 colBank = mix(texMud * vec3(0.76, 0.78, 0.82), mix(texCobble, texMud, 0.5) * 1.08, isFordBand);

          // 7. Mossy Granite NE Pine Ridge
          vec3 colRidge = mix(texCobble * vec3(0.92, 0.96, 0.90), texForest, 0.46) * (0.86 + 0.28 * macroN);

          // 8. Urban Concrete Courtyards & Foundations
          vec2 slab = abs(fract(wp * 0.22) - 0.5);
          float seam = 1.0 - smoothstep(0.465, 0.495, max(slab.x, slab.y));
          vec3 colUrban = mix(texAsphalt * 0.75, mix(texAsphalt * 1.32, texCobble * 0.95, 0.35), seam);

          vec3 blended = colField * vBiomeA.x
                       + colAsphalt * vBiomeA.y
                       + colCobble * vBiomeA.z
                       + colMud * vBiomeA.w
                       + colForest * vBiomeB.x
                       + colBank * vBiomeB.y
                       + colRidge * vBiomeB.z
                       + colUrban * vBiomeB.w;

          // Blended tangent-space normal XY & baked wet-puddle roughness across all 8 terrain weights
          vec2 nField = (nrForest.xy * 2.0 - 1.0) * 0.65;
          vec2 nAsphalt = (nrAsphalt.xy * 2.0 - 1.0) * 1.1;
          vec2 nCobble = (nrCobble.xy * 2.0 - 1.0) * 1.35;
          vec2 nMud = (nrMud.xy * 2.0 - 1.0) * 1.35;
          vec2 nForest = (nrForest.xy * 2.0 - 1.0) * 1.15;
          vec2 pbrNormalXZ = nField * vBiomeA.x
                           + nAsphalt * (vBiomeA.y + vBiomeB.w * 0.8)
                           + nCobble * (vBiomeA.z + vBiomeB.z * 0.7)
                           + nMud * (vBiomeA.w + vBiomeB.y)
                           + nForest * (vBiomeB.x + vBiomeB.z * 0.4);

          float pbrRoughness = (0.87 * nrForest.z) * vBiomeA.x
                             + nrAsphalt.z * vBiomeA.y
                             + nrCobble.z * vBiomeA.z
                             + nrMud.z * vBiomeA.w
                             + nrForest.z * vBiomeB.x
                             + (nrMud.z * 0.62) * vBiomeB.y
                             + (nrCobble.z * 0.92) * vBiomeB.z
                             + (nrAsphalt.z * 0.95) * vBiomeB.w;

          // Subtle setup-zone boundary stripe during 'deploy' phase
          if (uDeployPhase > 0.5) {
            float zMin = uPlayerIsOrelia > 0.5 ? 210.0 : -310.0;
            float zMax = uPlayerIsOrelia > 0.5 ? 310.0 : -210.0;
            if (wp.y >= zMin && wp.y <= zMax && abs(wp.x) <= 456.0) {
              float edgeDist = min(min(wp.y - zMin, zMax - wp.y), 456.0 - abs(wp.x));
              float border = 1.0 - smoothstep(0.0, 2.4, edgeDist);
              vec3 facTint = uPlayerIsOrelia > 0.5 ? vec3(0.95, 0.75, 0.20) : vec3(0.90, 0.26, 0.26);
              blended = mix(blended, facTint, border * 0.55 + 0.05);
            }
          }

          // Fog-of-War LOS darkening outside friendly sightlines
          vec2 fowUv = clamp((wp - uMapMin) / uMapSize, 0.002, 0.998);
          float losVis = texture2D(uFowMap, fowUv).r;
          float luma = dot(blended, vec3(0.299, 0.587, 0.114));
          vec3 foggedCol = mix(vec3(luma) * vec3(0.56, 0.61, 0.68), blended, 0.58);
          blended = mix(foggedCol, blended, smoothstep(0.32, 0.88, losVis));

          diffuseColor.rgb *= blended;
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(pbrRoughness, 0.16, 0.96);
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 viewAxisX = normalize(vViewAxisX);
          vec3 pbrT = normalize(viewAxisX - normal * dot(normal, viewAxisX));
          vec3 pbrB = normalize(cross(normal, pbrT));
          float pbrNz = sqrt(max(0.08, 1.0 - min(0.92, dot(pbrNormalXZ, pbrNormalXZ))));
          normal = normalize(pbrT * pbrNormalXZ.x + pbrB * pbrNormalXZ.y + normal * pbrNz);
          `
        );
    };

    this.terrainMesh = new THREE.Mesh(geo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.name = 'battlefield-terrain';
    this.worldGroup.add(this.terrainMesh);

    // Animated Siversk River Water Mesh (960m × 150m strip centered along river valley)
    const waterDepthSpan = 150;
    const waterGeo = new THREE.PlaneGeometry(bounds.width, waterDepthSpan, 240, 56);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    const wDepthAttr = new Float32Array(wPos.count);
    const waterSurfaceY = 0.06;

    for (let i = 0; i < wPos.count; i++) {
      const wx = wPos.getX(i);
      const wz = wPos.getZ(i);
      const bedY = getGroundY(wx, wz);
      wPos.setY(i, waterSurfaceY);
      wDepthAttr[i] = waterSurfaceY - bedY;
    }
    waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(wDepthAttr, 1));

    this._waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: this._sunDir.clone() },
      uRiverNormal: { value: this._terrainPbr.river.normal },
      uBlastPos: { value: new THREE.Vector3(0, -100, 0) },
      uBlastIntensity: { value: 0 },
      uFowMap: { value: this._fowTexture },
      uMapMin: { value: new THREE.Vector2(bounds.minX, bounds.minZ) },
      uMapSize: { value: new THREE.Vector2(bounds.width, bounds.depth) }
    };

    const waterMat = new THREE.ShaderMaterial({
      uniforms: this._waterUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float aWaterDepth;
        varying float vDepth;
        varying vec3 vWorldPos;
        void main() {
          vDepth = aWaterDepth;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform sampler2D uRiverNormal;
        uniform vec3 uBlastPos;
        uniform float uBlastIntensity;
        uniform sampler2D uFowMap;
        uniform vec2 uMapMin;
        uniform vec2 uMapSize;
        varying float vDepth;
        varying vec3 vWorldPos;
        ${FBM_GLSL}

        void main() {
          // Discard inland dry vertices cleanly; shallow ford (-0.14m) still shows rushing riffles
          float isFord = 1.0 - smoothstep(8.0, 15.0, abs(vWorldPos.x + 312.0));
          float minD = mix(-0.02, -0.22, isFord);
          if (vDepth < minD) discard;

          vec2 wp = vWorldPos.xz;
          // Dual wind-rippled current layers + baked PBR normal wavelets flowing West -> East
          vec2 uv1 = wp * vec2(0.085, 0.14) + vec2(-uTime * 0.24, uTime * 0.06);
          vec2 uv2 = wp * vec2(0.21, 0.29) + vec2(-uTime * 0.38, -uTime * 0.11);
          float h1 = fbm(uv1);
          float h2 = fbm(uv2);
          float ripple = h1 * 0.58 + h2 * 0.42;

          vec2 rnA = texture2D(uRiverNormal, wp * 0.075 + vec2(-uTime * 0.045, uTime * 0.012)).xy * 2.0 - 1.0;
          vec2 rnB = texture2D(uRiverNormal, wp * 0.16 + vec2(-uTime * 0.08, -uTime * 0.02)).xy * 2.0 - 1.0;
          vec2 bakedN = (rnA + rnB) * 0.24;

          // Perturbed water normal
          vec3 N = normalize(vec3((h1 - 0.5) * 0.32 + (h2 - 0.5) * 0.24 + bakedN.x, 1.0, (h2 - 0.5) * 0.34 + bakedN.y));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.2);

          // Deep murky autumn river palette + overcast slate sky reflection
          float depthT = clamp(vDepth / 2.1, 0.0, 1.0);
          vec3 shallowCol = vec3(0.13, 0.16, 0.13);
          vec3 deepCol = vec3(0.042, 0.072, 0.090);
          vec3 skyRefl = vec3(0.28, 0.34, 0.40);
          vec3 col = mix(shallowCol, deepCol, depthT);
          col = mix(col, skyRefl, clamp(fresnel * 0.72 + 0.08, 0.0, 0.78));

          // Sun specular glints across wind ripples
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(0.0, dot(N, H)), 72.0);
          col += vec3(0.95, 0.85, 0.68) * spec * 0.55;

          // Dynamic explosion blast light shimmering off river surface!
          if (uBlastIntensity > 0.5) {
            vec3 toBlast = uBlastPos - vWorldPos;
            float bDist = length(toBlast) + 1.0;
            vec3 bDir = toBlast / bDist;
            float bSpec = pow(max(0.0, dot(N, normalize(bDir + V))), 18.0);
            float bAtt = clamp(uBlastIntensity / (bDist * bDist * 0.22 + 6.0), 0.0, 1.8);
            col += vec3(1.45, 0.65, 0.18) * bAtt * (0.35 + bSpec * 1.4);
          }

          // Shoreline wave foam & Western Trestle Ford whitewater riffles
          float shoreFoam = (1.0 - smoothstep(0.02, 0.42, vDepth)) * smoothstep(0.46, 0.72, ripple);
          float fordFoam = isFord * (1.0 - smoothstep(-0.18, 0.55, vDepth)) * smoothstep(0.38, 0.68, h2);
          float foam = clamp(shoreFoam * 0.65 + fordFoam * 0.85, 0.0, 1.0);
          col = mix(col, vec3(0.72, 0.75, 0.76), foam);

          // Fog-of-war darkening
          vec2 fowUv = clamp((wp - uMapMin) / uMapSize, 0.002, 0.998);
          float losVis = texture2D(uFowMap, fowUv).r;
          col *= mix(0.62, 1.0, smoothstep(0.30, 0.88, losVis));

          float edgeAlpha = clamp((vDepth - minD) * 4.5, 0.0, 0.93);
          gl_FragColor = vec4(col, max(edgeAlpha, foam * 0.82));
        }
      `
    });

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.renderOrder = 1;
    this.waterMesh.name = 'siversk-river-water';
    this.worldGroup.add(this.waterMesh);
  }

  // Builds the 92m Central Steel Span Bridge at X=0, Z in [-46, +46], Deck Y=4.5m
  // Immediately builds procedural fallback + river piers, then hot-upgrades to 3 seamless riveted Pratt spans from bridge.glb!
  _buildCentralBridge() {
    this.bridgeGroup = new THREE.Group();
    this.bridgeGroup.name = 'central-steel-bridge';
    this.worldGroup.add(this.bridgeGroup);

    // Build crisp procedural fallback span immediately so frame 1 is complete
    const fallback = this._buildProceduralBridgeSpan();
    this.bridgeGroup.add(fallback);

    this._loadGltf('./assets/models/bridge.glb')
      .then((gltf) => {
        if (this._disposed) return;
        this._clearGroup(this.bridgeGroup);

        // bridge.glb has bridge-deck Z in [-7.5, +7.5] (15.0m), Y_top = 2.08m, outer truss X in [-3.28, +3.28] (6.56m).
        // Three linked Pratt spans scaled (2.88, 2.163, 2.045) give 92.0m length, 18.9m outer width, deck Y = 4.50m, ~1:1 proportions!
        const scaleX = 2.88;
        const scaleY = 4.5 / 2.08;
        const scaleZ = 92.0 / (15.0 * 3);
        const spanCentersZ = [-30.67, 0, 30.67];

        spanCentersZ.forEach((cz, idx) => {
          const clone = SkeletonUtils.clone(gltf.scene);
          this._preparePbrTree(clone, { isBridge: true, isMiddleSpan: idx === 1 });
          clone.scale.set(scaleX, scaleY, scaleZ);
          clone.position.set(0, 0, cz);
          this.bridgeGroup.add(clone);
        });

        // Reinforced concrete river piers beneath the two mid-river span joints
        const pierMat = new THREE.MeshStandardMaterial({ color: 0x5c5e5a, roughness: 0.88, metalness: 0.06 });
        for (const pz of [-15.34, 15.34]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(18.6, 6.4, 3.2), pierMat);
          pier.position.set(0, 1.0, pz);
          pier.castShadow = true;
          pier.receiveShadow = true;
          this.bridgeGroup.add(pier);
        }
      })
      .catch(() => {
        // Keep clean procedural bridge fallback
      });
  }

  _buildProceduralBridgeSpan() {
    const g = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.82, metalness: 0.08 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x454d54, roughness: 0.52, metalness: 0.65 });
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x62635e, roughness: 0.9, metalness: 0.05 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.7, 92), deckMat);
    deck.position.set(0, 4.15, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    deck.name = 'bridge-deck';
    g.add(deck);

    for (const sx of [-8.8, 8.8]) {
      const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 86), steelMat);
      topChord.position.set(sx, 10.2, 0);
      topChord.castShadow = true;
      g.add(topChord);
      for (let z = -42; z <= 42; z += 12) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.55), steelMat);
        post.position.set(sx, 7.2, z);
        post.castShadow = true;
        g.add(post);
      }
    }
    for (const pz of [-45, -15, 15, 45]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(19.2, 6.6, 3.0), pierMat);
      pier.position.set(0, 1.0, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      g.add(pier);
    }
    return g;
  }

  // ============================================================================
  // SMART ASYNC .GLB LOADER, MATERIAL TUNING & SOLDIER TEMPLATE EXTRACTION
  // ============================================================================

  _loadGltf(url) {
    if (!this._gltfPromises.has(url)) {
      const p = new Promise((resolve, reject) => {
        this.gltfLoader.load(url, resolve, undefined, reject);
      }).catch((err) => {
        this._gltfPromises.delete(url);
        throw err;
      });
      this._gltfPromises.set(url, p);
    }
    return this._gltfPromises.get(url);
  }

  _prewarmCoreModels() {
    const urls = [
      './assets/models/apartment_intact.glb',
      './assets/models/apartment_cutaway2.glb',
      './assets/models/apartment_rubbled.glb',
      './assets/models/forest.glb',
      './assets/models/tank_orelia.glb',
      './assets/models/tank_severia.glb',
      './assets/models/ifv_orelia.glb',
      './assets/models/ifv_severia.glb',
      './assets/models/single_soldier_orelia.glb',
      './assets/models/single_soldier_severia.glb',
      './assets/models/single_prone_orelia.glb',
      './assets/models/single_prone_severia.glb'
    ];
    for (const u of urls) {
      this._loadGltf(u).catch(() => {});
    }
    for (const fac of ['orelia', 'severia']) {
      this._ensureSoldierTemplates(fac);
    }
  }

  _preparePbrTree(root, opts = {}) {
    const hwAniso = this.isWebGL ? (this.renderer.capabilities.getMaxAnisotropy?.() ?? 1) : 1;
    const maxAniso = Math.max(1, Math.min(8, hwAniso));
    const canopyMeshes = [];
    let turretObj = null;
    let droneObj = null;

    root.traverse((obj) => {
      const name = obj.name || '';
      const low = name.toLowerCase();

      if (!turretObj && (name === 'Turret' || name === 'animated-turret' || low === 'turret')) {
        turretObj = obj;
      }
      if (!droneObj && (name === 'Drone_Body' || low.includes('drone_body'))) {
        droneObj = obj;
      }

      if (opts.isBridge) {
        // Hide embedded river water strip inside bridge.glb so our full-valley GLSL river flows underneath
        if (low.includes('siversk') || low.includes('current') || low.includes('water')) {
          obj.visible = false;
          return;
        }
        if (opts.isMiddleSpan && (low.includes('abutment') || low.includes('roadblock'))) {
          obj.visible = false;
          return;
        }
      }

      if (opts.hideTacticalRing && (low.includes('tactical-ring') || low.includes('tactical_ring'))) {
        obj.visible = false;
        return;
      }

      if (!obj.isMesh) return;

      const isCanopy = Boolean(opts.collectCanopy) && this._hasAncestorPrefix(obj, 'Canopy_');
      const isRing = low.includes('tactical-ring') || low.includes('tactical_ring');

      obj.castShadow = !isRing;
      obj.receiveShadow = !isRing;

      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        const nextMats = list.map((m) => {
          if (!m) return m;
          const target = isCanopy || opts.cloneMaterials ? m.clone() : m;
          if (isCanopy || opts.cloneMaterials) target.userData.clonedForInstance = true;
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => {
            if (target[k]) target[k].anisotropy = maxAniso;
          });
          if ('envMapIntensity' in target) {
            target.envMapIntensity = (target.metalness || 0) > 0.3 ? 0.88 : 0.52;
          }
          if (typeof target.emissiveIntensity === 'number' && target.emissiveIntensity > 0.32) {
            target.emissiveIntensity = 0.32;
          }
          return target;
        });
        obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
      }

      if (isCanopy) canopyMeshes.push(obj);
    });

    return { canopyMeshes, turretObj, droneObj };
  }

  _hasAncestorPrefix(obj, prefix) {
    const pLow = prefix.toLowerCase();
    let cur = obj;
    while (cur) {
      if (typeof cur.name === 'string' && cur.name.toLowerCase().startsWith(pLow)) return true;
      cur = cur.parent;
    }
    return false;
  }

  // Extracts & centers 1-man soldier templates from single_soldier_*, single_prone_*, infantry_atgm_*, breach_*, officer_drone_*
  _ensureSoldierTemplates(faction) {
    const loadSingle = (key, url, nodeFilter = null) => {
      const cacheKey = `${faction}_${key}`;
      if (this._soldierTemplates.has(cacheKey)) return;
      this._soldierTemplates.set(cacheKey, null); // in-flight marker
      this._loadGltf(url)
        .then((gltf) => {
          if (this._disposed) return;
          const templates = [];
          gltf.scene.updateMatrixWorld(true);

          if (!nodeFilter) {
            const single = SkeletonUtils.clone(gltf.scene);
            this._preparePbrTree(single, { hideTacticalRing: true });
            const box = new THREE.Box3().setFromObject(single);
            if (Number.isFinite(box.min.y)) {
              const cx = (box.min.x + box.max.x) * 0.5;
              const cz = (box.min.z + box.max.z) * 0.5;
              single.position.set(-cx, -box.min.y, -cz);
            }
            const wrap = new THREE.Group();
            wrap.add(single);
            templates.push(wrap);
          } else {
            for (const child of gltf.scene.children) {
              const nm = (child.name || '').toLowerCase();
              if (nm.includes('ring') || nm.includes('parapet') || nm.includes('drone')) continue;
              if (nodeFilter(nm)) {
                const part = SkeletonUtils.clone(child);
                this._preparePbrTree(part, { hideTacticalRing: true });
                part.updateMatrixWorld(true);
                const box = new THREE.Box3().setFromObject(part);
                if (Number.isFinite(box.min.y)) {
                  const cx = (box.min.x + box.max.x) * 0.5;
                  const cz = (box.min.z + box.max.z) * 0.5;
                  part.position.x -= cx;
                  part.position.y -= box.min.y;
                  part.position.z -= cz;
                }
                const wrap = new THREE.Group();
                wrap.add(part);
                templates.push(wrap);
              }
            }
          }

          if (templates.length > 0) {
            this._soldierTemplates.set(cacheKey, templates);
            this._upgradeInfantryVisuals(faction);
          }
        })
        .catch(() => {
          this._soldierTemplates.delete(cacheKey);
        });
    };

    loadSingle('standing', `./assets/models/single_soldier_${faction}.glb`);
    loadSingle('prone', `./assets/models/single_prone_${faction}.glb`);
    loadSingle('crouched', `./assets/models/infantry_crouched_${faction}.glb`, () => true);
    loadSingle('sprint', `./assets/models/infantry_sprint_${faction}.glb`, () => true);
    loadSingle('atgm', `./assets/models/infantry_atgm_${faction}.glb`, (nm) => nm.includes('point'));
    loadSingle('breach', `./assets/models/breach_${faction}.glb`, () => true);
    loadSingle('officer', `./assets/models/officer_drone_${faction}.glb`, (nm) => nm.includes('officer') || nm.includes('operator'));

    // Extract Drone_Body template for officer_drone recon quad-drone
    const droneKey = `${faction}_drone`;
    if (!this._soldierTemplates.has(droneKey)) {
      this._soldierTemplates.set(droneKey, null);
      this._loadGltf(`./assets/models/officer_drone_${faction}.glb`)
        .then((gltf) => {
          if (this._disposed) return;
          let found = null;
          gltf.scene.traverse((o) => {
            if (!found && (o.name === 'Drone_Body' || (o.name || '').toLowerCase().includes('drone_body'))) {
              found = o;
            }
          });
          if (found) {
            const clone = SkeletonUtils.clone(found);
            this._preparePbrTree(clone, { hideTacticalRing: true });
            clone.position.set(0, 0, 0);
            const wrap = new THREE.Group();
            wrap.add(clone);
            this._soldierTemplates.set(droneKey, [wrap]);
            this._upgradeInfantryVisuals(faction);
          }
        })
        .catch(() => {
          this._soldierTemplates.delete(droneKey);
        });
    }
  }

  _upgradeInfantryVisuals(faction) {
    for (const rec of this._unitRecords.values()) {
      if (!rec.isVehicle && rec.faction === faction) {
        rec.needsRebuild = true;
      }
    }
  }

  // ============================================================================
  // STATIC & SEMI-DYNAMIC WORLD ENTITIES (BUILDINGS, FORESTS, PROPS, VLS)
  // ============================================================================

  _ensureStaticMapEntities(state) {
    if (!state) return;

    // 1. Buildings (with automatic roof cutaway & rubble hot-swapping!)
    const buildings = state.buildings || MapData.INITIAL_BUILDINGS || [];
    for (const b of buildings) {
      if (!this._buildingRecords.has(b.id)) {
        this._createBuildingRecord(b);
      }
    }

    // 2. Forests (with Canopy_* automatic fade!)
    const forests = state.forests || MapData.INITIAL_FORESTS || [];
    for (const f of forests) {
      if (!this._forestRecords.has(f.id)) {
        this._createForestRecord(f);
      }
    }

    // 3. Tactical Cover & Supply Props
    const props = state.props || MapData.INITIAL_PROPS || [];
    for (const p of props) {
      if (!this._propRecords.has(p.id)) {
        this._createPropRecord(p);
      }
    }

    // 4. Victory Locations (6 capture rings + beacons)
    const vls = state.vls || MapData.INITIAL_VLS || [];
    for (let idx = 0; idx < vls.length; idx++) {
      const vl = vls[idx];
      if (!this._vlRecords.has(vl.id)) {
        this._createVlRecord(vl, idx);
      }
    }
  }

  _createBuildingRecord(b) {
    const group = new THREE.Group();
    const y = getGroundY(b.x, b.z);
    group.position.set(b.x, y, b.z);
    group.rotation.y = b.rotY || 0;
    this.buildingsGroup.add(group);

    // Account for 90-degree rotated world AABB dimensions in mapData.js
    const sinR = Math.abs(Math.sin(b.rotY || 0));
    const localW = sinR > 0.707 ? (b.depth || 16) : (b.width || 24);
    const localD = sinR > 0.707 ? (b.width || 24) : (b.depth || 16);
    const localH = b.height || 14;

    // Terrain-conforming rubble ground scree apron (activated when building collapses to rubbled state!)
    const rubbleApron = this._createTerrainConformingPatch(
      b.x,
      b.z,
      localW * 1.52,
      localD * 1.52,
      this._rubbleCraterMat,
      0.16,
      b.rotY || 0,
      0.06
    );
    rubbleApron.visible = (b.state || 'intact') === 'rubbled';
    this.destructibleGroup.add(rubbleApron);

    const rec = {
      id: b.id,
      kind: b.kind,
      x: b.x,
      y,
      z: b.z,
      localW,
      localD,
      localH,
      rotY: b.rotY || 0,
      group,
      rubbleApron,
      rubbleDustTimer: 0,
      variants: { intact: null, cutaway2: null, rubbled: null },
      activeVariant: 'intact',
      simState: b.state || 'intact'
    };

    // Procedural fallback immediately
    rec.variants.intact = this._buildProceduralBuilding(b.kind, localW, localH, localD, 'intact');
    rec.variants.cutaway2 = this._buildProceduralBuilding(b.kind, localW, localH, localD, 'cutaway2');
    rec.variants.rubbled = this._buildProceduralBuilding(b.kind, localW, localH, localD, 'rubbled');
    rec.variants.cutaway2.visible = false;
    rec.variants.rubbled.visible = false;
    group.add(rec.variants.intact, rec.variants.cutaway2, rec.variants.rubbled);
    this._buildingRecords.set(b.id, rec);

    // Hot-upgrade to real 1K PBR .glb assets
    if (b.kind === 'apartment') {
      // Reference intact dimensions: 12.02m × 10.73m × 8.19m (shared coordinate space across intact/cutaway2/rubbled!)
      const sx = localW / 12.02;
      const sy = localH / 10.73;
      const sz = localD / 8.19;
      for (const stateKey of ['intact', 'cutaway2', 'rubbled']) {
        this._loadGltf(`./assets/models/apartment_${stateKey}.glb`)
          .then((gltf) => {
            if (this._disposed) return;
            const clone = SkeletonUtils.clone(gltf.scene);
            this._preparePbrTree(clone);
            clone.scale.set(sx, sy, sz);
            if (rec.variants[stateKey]) {
              group.remove(rec.variants[stateKey]);
              this._disposeTree(rec.variants[stateKey]);
            }
            clone.visible = rec.activeVariant === stateKey;
            rec.variants[stateKey] = clone;
            group.add(clone);
          })
          .catch(() => {});
      }
    } else if (b.kind === 'silo' || b.kind === 'house' || b.kind === 'trestle') {
      const url =
        b.kind === 'silo'
          ? './assets/models/grain_silo.glb'
          : b.kind === 'trestle'
            ? './assets/models/ruined_trestle.glb'
            : './assets/models/rural_house.glb';
      this._loadGltf(url)
        .then((gltf) => {
          if (this._disposed) return;
          const clone = SkeletonUtils.clone(gltf.scene);
          this._preparePbrTree(clone);
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          const bw = Math.max(1, box.max.x - box.min.x);
          const bh = Math.max(1, box.max.y - box.min.y);
          const bd = Math.max(1, box.max.z - box.min.z);
          clone.position.set(
            -((box.min.x + box.max.x) * 0.5) * (localW / bw),
            -box.min.y * (localH / bh),
            -((box.min.z + box.max.z) * 0.5) * (localD / bd)
          );
          clone.scale.set(localW / bw, localH / bh, localD / bd);

          const wrap = new THREE.Group();
          wrap.add(clone);

          // For houses, create a crisp cutaway variant by hiding the pitched roof mesh!
          const cutClone = SkeletonUtils.clone(wrap);
          if (b.kind === 'house') {
            let hidRoof = false;
            cutClone.traverse((o) => {
              if ((o.name || '').toLowerCase().includes('roof')) {
                o.visible = false;
                hidRoof = true;
              }
            });
            if (!hidRoof) cutClone.scale.y *= 0.62;
          }

          if (rec.variants.intact) {
            group.remove(rec.variants.intact);
            this._disposeTree(rec.variants.intact);
          }
          if (rec.variants.cutaway2) {
            group.remove(rec.variants.cutaway2);
            this._disposeTree(rec.variants.cutaway2);
          }
          wrap.visible = rec.activeVariant === 'intact';
          cutClone.visible = rec.activeVariant === 'cutaway2';
          rec.variants.intact = wrap;
          rec.variants.cutaway2 = cutClone;
          group.add(wrap, cutClone);
        })
        .catch(() => {});
    }
  }

  _buildProceduralBuilding(kind, w, h, d, variant) {
    const g = new THREE.Group();
    if (kind === 'trestle') {
      const rustMat = new THREE.MeshStandardMaterial({ color: 0x4b3b32, roughness: 0.78, metalness: 0.45 });
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c5b55, roughness: 0.92, metalness: 0.05 });
      for (const pz of [-22, -7, 9, 24]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.6, 3.2), stoneMat);
        pier.position.set(0, 1.8, pz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        g.add(pier);
      }
      const girder = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 26), rustMat);
      girder.position.set(0, 2.8, -16);
      girder.rotation.x = 0.16;
      girder.castShadow = true;
      g.add(girder);
      return g;
    }

    if (variant === 'rubbled') {
      const rubMat = new THREE.MeshStandardMaterial({ color: 0x554d45, roughness: 0.95, metalness: 0.05 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.34, d * 0.96), rubMat);
      base.position.y = h * 0.17;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      for (let i = 0; i < 8; i++) {
        const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.min(w, d) * 0.22, 0), rubMat);
        mound.position.set(((i % 4) - 1.5) * (w * 0.22), h * 0.28, (Math.floor(i / 4) - 0.5) * (d * 0.36));
        mound.rotation.set(i * 0.7, i * 1.1, 0);
        mound.castShadow = true;
        g.add(mound);
      }
      return g;
    }

    if (kind === 'silo') {
      const concMat = new THREE.MeshStandardMaterial({ color: 0x8a877e, roughness: 0.88, metalness: 0.06 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b5258, roughness: 0.62, metalness: 0.38 });
      const effH = variant === 'cutaway2' ? h * 0.65 : h;
      for (let i = 0; i < 4; i++) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, effH, 18), concMat);
        cyl.position.set(-7.5 + i * 5.0, effH * 0.5, -2.5);
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        g.add(cyl);
      }
      const annex = new THREE.Mesh(new THREE.BoxGeometry(w * 0.75, effH * 0.45, d * 0.44), roofMat);
      annex.position.set(0, effH * 0.225, d * 0.26);
      annex.castShadow = true;
      annex.receiveShadow = true;
      g.add(annex);
      return g;
    }

    const wallCol = kind === 'house' ? 0x7d5646 : 0x8a867c;
    const wallMat = new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.88, metalness: 0.05 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4045, roughness: 0.78, metalness: 0.18 });
    const effH = variant === 'cutaway2' ? h * 0.48 : h * 0.82;

    if (variant === 'cutaway2') {
      // Hollow room interior walls + floor slab for tactical cutaway clarity
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), roofMat);
      floor.position.y = effH * 0.5;
      floor.receiveShadow = true;
      g.add(floor);
      const t = 0.55;
      const nWall = new THREE.Mesh(new THREE.BoxGeometry(w, effH, t), wallMat);
      nWall.position.set(0, effH * 0.5, -d * 0.5 + t * 0.5);
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(w, effH, t), wallMat);
      sWall.position.set(0, effH * 0.5, d * 0.5 - t * 0.5);
      const wWall = new THREE.Mesh(new THREE.BoxGeometry(t, effH, d), wallMat);
      wWall.position.set(-w * 0.5 + t * 0.5, effH * 0.5, 0);
      const eWall = new THREE.Mesh(new THREE.BoxGeometry(t, effH, d), wallMat);
      eWall.position.set(w * 0.5 - t * 0.5, effH * 0.5, 0);
      const midWall = new THREE.Mesh(new THREE.BoxGeometry(t, effH, d * 0.85), wallMat);
      midWall.position.set(0, effH * 0.5, 0);
      [nWall, sWall, wWall, eWall, midWall].forEach((m) => {
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      });
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, effH, d), wallMat);
      body.position.y = effH * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, h * 0.16, d + 0.6), roofMat);
      roof.position.y = effH + h * 0.08;
      roof.castShadow = true;
      roof.receiveShadow = true;
      g.add(roof);
    }
    return g;
  }

  // Builds a terrain-conforming normal-mapped ground decal patch (used for forest leaf-litter floors & rubbled building aprons)
  _createTerrainConformingPatch(cx, cz, spanW, spanD, material, uvScale = 0.14, rotY = 0, liftY = 0.045) {
    const segs = 10;
    const geo = new THREE.PlaneGeometry(spanW, spanD, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);

    // Keep alphaMap on uv (0..1) and tile detail via world-proportional repeat if non-alpha,
    // or keep crisp 1:1 feathered UV while vertex heights conform strictly to terrain slopes!
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = cx + lx * cosR + lz * sinR;
      const wz = cz - lx * sinR + lz * cosR;
      const wy = getGroundY(wx, wz) + liftY;
      pos.setXYZ(i, wx, wy, wz);
      // Keep 0..1 UVs for radial feathered alphaMap!
      uv.setXY(i, lx / spanW + 0.5, lz / spanD + 0.5);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  // Builds a 3D sculpted normal-mapped artillery shell crater with depressed scorched bowl, raised earthen berm & shattered chunks
  _create3DCraterMesh(cx, cz, radius = 3.6) {
    const group = new THREE.Group();
    const outerR = radius * 1.38;
    const rings = 6;
    const segs = 24;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let rIdx = 0; rIdx <= rings; rIdx++) {
      const rf = rIdx / rings; // 0 (center) -> 1 (outer feather edge)
      const rad = rf * outerR;
      // Profile: center blast seat slightly raised (+0.03m) above base mesh to avoid Z-fighting,
      // rising to a 3D churned earth berm (+0.42m) at rf=0.58, then feathering to +0.02m at rf=1.0
      const berm = Math.exp(-(((rf - 0.56) * 4.4) ** 2)) * (0.34 + radius * 0.04);
      const seat = (1 - smoothstepLocal(0.0, 0.45, rf)) * -0.14;
      const hOff = Math.max(0.025, 0.06 + berm + seat);

      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const wob = 1 + 0.07 * Math.sin(ang * 5 + cx) + 0.05 * Math.cos(ang * 8 - cz);
        const lx = Math.cos(ang) * rad * wob;
        const lz = Math.sin(ang) * rad * wob;
        const wx = cx + lx;
        const wz = cz + lz;
        const wy = getSurfaceY(wx, wz) + hOff * (1 - smoothstepLocal(0.82, 1.0, rf));
        positions.push(wx, wy, wz);
        uvs.push(0.5 + (lx / (outerR * 2.1)), 0.5 + (lz / (outerR * 2.1)));
      }
    }

    const stride = segs + 1;
    for (let rIdx = 0; rIdx < rings; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const a = rIdx * stride + s;
        const b = a + stride;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, b, c, c, b, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const bowlMesh = new THREE.Mesh(geo, this._rubbleCraterMat);
    bowlMesh.receiveShadow = true;
    group.add(bowlMesh);

    // 6 scattered 3D concrete / dark earth debris clods around the crater berm lip
    if (!this._craterClodMat) {
      this._craterClodMat = new THREE.MeshStandardMaterial({
        color: 0x4c443b,
        roughness: 0.94,
        metalness: 0.04
      });
    }
    const clodCount = 6;
    for (let i = 0; i < clodCount; i++) {
      const ang = (i / clodCount) * Math.PI * 2 + ((cx * 0.37 + cz * 0.19) % 3.14);
      const dist = outerR * (0.52 + (i % 3) * 0.11);
      const wx = cx + Math.cos(ang) * dist;
      const wz = cz + Math.sin(ang) * dist;
      const clod = new THREE.Mesh(this._vfxGeos.debris, this._craterClodMat);
      clod.position.set(wx, getSurfaceY(wx, wz) + 0.18, wz);
      const sc = (0.75 + (i % 3) * 0.38) * (radius / 3.5);
      clod.scale.set(sc * 1.2, sc * 0.65, sc);
      clod.rotation.set(i * 0.9, ang, i * 0.5);
      clod.castShadow = true;
      clod.receiveShadow = true;
      group.add(clod);
    }

    group.userData.bowlGeo = geo;
    group.userData.cx = cx;
    group.userData.cz = cz;
    return group;
  }

  _createForestRecord(f) {
    const group = new THREE.Group();
    this.forestsGroup.add(group);

    // 1. Grounded PBR Forest Floor Leaf-Litter & Mossy Humus Apron
    const rad = f.radius || 36;
    const apron = this._createTerrainConformingPatch(
      f.x,
      f.z,
      rad * 2.12,
      rad * 2.12,
      this._forestApronMat,
      0.14,
      (f.x + f.z) * 0.05,
      0.04
    );
    this.destructibleGroup.add(apron);

    const rec = {
      id: f.id,
      x: f.x,
      z: f.z,
      radius: rad,
      group,
      apron,
      canopyMeshes: [],
      faded: false
    };

    // 2. Dense Golden-Angle Phyllotaxis Scatter of Hero Groves (covers interior & perimeter with zero ring gaps!)
    const groveCount = clamp(Math.round((rad * rad) / 210), 6, 9);
    const spots = [];
    const seedPhase = (f.x * 0.13 + f.z * 0.07) % (Math.PI * 2);
    for (let i = 0; i < groveCount; i++) {
      const rNorm = i === 0 ? 0 : Math.sqrt((i + 0.35) / groveCount);
      const dist = rNorm * rad * 0.78;
      const ang = i * 2.399963 + seedPhase;
      spots.push({
        dx: Math.cos(ang) * dist,
        dz: Math.sin(ang) * dist,
        sc: 1.32 + ((i * 7) % 5) * 0.09,
        rot: ang * 1.618
      });
    }

    // 3. Perimeter & Infill Saplings, Underbrush Shrubs & Mossy Erratic Boulders
    const infillSpots = [];
    const infillCount = Math.max(10, Math.round(rad * 0.42));
    for (let k = 0; k < infillCount; k++) {
      const rNorm = 0.32 + 0.66 * (((k * 0.618034) % 1));
      const ang = k * 2.399963 + seedPhase + 1.15;
      infillSpots.push({
        dx: Math.cos(ang) * rad * rNorm,
        dz: Math.sin(ang) * rad * rNorm,
        sc: 0.78 + (k % 4) * 0.18,
        isBirch: k % 2 === 0,
        hasRock: k % 3 === 0,
        rot: k * 1.9
      });
    }

    const addInfillUnderbrush = (canopyOut) => {
      if (!this._infillMats) {
        const birchM = new THREE.MeshStandardMaterial({ color: 0xd4962a, roughness: 0.84 });
        const goldM = new THREE.MeshStandardMaterial({ color: 0xb86b1e, roughness: 0.86 });
        const pineM = new THREE.MeshStandardMaterial({ color: 0x233a26, roughness: 0.88 });
        birchM.userData.clonedForInstance = false;
        this._infillMats = {
          trunkBirch: new THREE.MeshStandardMaterial({ color: 0xd8d2c7, roughness: 0.9 }),
          trunkPine: new THREE.MeshStandardMaterial({ color: 0x4b3a2c, roughness: 0.92 }),
          rock: new THREE.MeshStandardMaterial({ color: 0x565a52, roughness: 0.92 }),
          birchBase: birchM,
          goldBase: goldM,
          pineBase: pineM,
          trunkGeo: new THREE.CylinderGeometry(0.14, 0.22, 3.4, 6),
          birchCrownGeo: new THREE.DodecahedronGeometry(1.95, 1),
          pineCrownGeo: new THREE.ConeGeometry(1.85, 4.4, 7),
          shrubGeo: new THREE.DodecahedronGeometry(0.95, 0),
          rockGeo: new THREE.DodecahedronGeometry(0.85, 0)
        };
      }
      const im = this._infillMats;
      // Per-forest cloned canopy materials so fading one grove never fades distant groves!
      const localBirchMat = im.birchBase.clone();
      localBirchMat.userData.clonedForInstance = true;
      const localGoldMat = im.goldBase.clone();
      localGoldMat.userData.clonedForInstance = true;
      const localPineMat = im.pineBase.clone();
      localPineMat.userData.clonedForInstance = true;

      for (let i = 0; i < infillSpots.length; i++) {
        const sp = infillSpots[i];
        const wx = f.x + sp.dx;
        const wz = f.z + sp.dz;
        if (isWaterSafe(wx, wz)) continue;
        const wy = getGroundY(wx, wz);

        const node = new THREE.Group();
        node.position.set(wx, wy, wz);
        node.rotation.y = sp.rot;
        node.scale.setScalar(sp.sc);

        const trunk = new THREE.Mesh(im.trunkGeo, sp.isBirch ? im.trunkBirch : im.trunkPine);
        trunk.position.y = 1.65;
        trunk.castShadow = true;
        node.add(trunk);

        const crownMat = sp.isBirch ? (i % 4 === 0 ? localGoldMat : localBirchMat) : localPineMat;
        const crown = new THREE.Mesh(sp.isBirch ? im.birchCrownGeo : im.pineCrownGeo, crownMat);
        crown.position.y = sp.isBirch ? 4.1 : 4.2;
        crown.name = sp.isBirch ? 'Canopy_InfillBirch' : 'Canopy_InfillPine';
        crown.castShadow = true;
        crown.receiveShadow = true;
        node.add(crown);
        canopyOut.push(crown);

        // Low autumn bracken underbrush shrub
        const shrub = new THREE.Mesh(im.shrubGeo, i % 2 === 0 ? localGoldMat : localPineMat);
        shrub.position.set(0.9, 0.45, 0.5);
        shrub.scale.set(1.25, 0.62, 1.1);
        shrub.receiveShadow = true;
        node.add(shrub);

        if (sp.hasRock) {
          const rock = new THREE.Mesh(im.rockGeo, im.rock);
          rock.position.set(-1.1, 0.35, -0.6);
          rock.scale.set(1.3, 0.72, 1.05);
          rock.castShadow = true;
          rock.receiveShadow = true;
          node.add(rock);
        }

        group.add(node);
      }
    };

    // Immediate procedural autumn birch & pine grove fallback + infill
    for (const sp of spots) {
      const wx = f.x + sp.dx;
      const wz = f.z + sp.dz;
      const tree = this._buildProceduralGrove(sp.sc, rec.canopyMeshes);
      tree.position.set(wx, getGroundY(wx, wz), wz);
      tree.rotation.y = sp.rot;
      group.add(tree);
    }
    addInfillUnderbrush(rec.canopyMeshes);
    this._forestRecords.set(f.id, rec);

    // Hot-upgrade to sculpted 1K PBR forest.glb + lush perimeter saplings & underbrush!
    this._loadGltf('./assets/models/forest.glb')
      .then((gltf) => {
        if (this._disposed) return;
        this._clearGroup(group);
        rec.canopyMeshes = [];
        for (const sp of spots) {
          const wx = f.x + sp.dx;
          const wz = f.z + sp.dz;
          const clone = SkeletonUtils.clone(gltf.scene);
          const { canopyMeshes } = this._preparePbrTree(clone, { collectCanopy: true });
          clone.scale.setScalar(sp.sc);
          clone.position.set(wx, getGroundY(wx, wz), wz);
          clone.rotation.y = sp.rot;
          group.add(clone);
          rec.canopyMeshes.push(...canopyMeshes);
        }
        addInfillUnderbrush(rec.canopyMeshes);
        if (rec.faded) {
          this._setForestCanopyFade(rec, true, true);
        }
      })
      .catch(() => {});
  }

  _buildProceduralGrove(scale, canopyOut) {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xcfc9be, roughness: 0.9 });
    const birchMat = new THREE.MeshStandardMaterial({ color: 0xc58b28, roughness: 0.85 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x243b27, roughness: 0.88 });
    birchMat.userData.clonedForInstance = true;
    pineMat.userData.clonedForInstance = true;

    const offsets = [
      [-2.2, -1.6, true],
      [2.1, -1.9, false],
      [-0.4, 2.1, true],
      [2.6, 1.8, false]
    ];
    for (const [ox, oz, isBirch] of offsets) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 3.2, 6), trunkMat);
      trunk.position.set(ox, 1.6, oz);
      trunk.castShadow = true;
      g.add(trunk);

      const crown = isBirch
        ? new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), birchMat)
        : new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.8, 7), pineMat);
      crown.position.set(ox, isBirch ? 4.3 : 4.4, oz);
      crown.name = isBirch ? 'Canopy_Birch' : 'Canopy_Pine';
      crown.castShadow = true;
      g.add(crown);
      canopyOut.push(crown);
    }
    g.scale.setScalar(scale);
    return g;
  }

  _setForestCanopyFade(rec, fade, force = false) {
    if (!force && rec.faded === fade) return;
    rec.faded = fade;
    for (const mesh of rec.canopyMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        m.transparent = fade;
        m.opacity = fade ? 0.25 : 1.0;
        m.depthWrite = !fade;
        m.needsUpdate = true;
      }
      mesh.castShadow = !fade;
    }
  }

  _createPropRecord(p) {
    const group = new THREE.Group();
    const y = getSurfaceY(p.x, p.z);
    group.position.set(p.x, y, p.z);
    group.rotation.y = p.rotY || 0;
    this.propsGroup.add(group);
    this._propRecords.set(p.id, group);

    // Immediate procedural prop
    group.add(this._buildProceduralProp(p.kind));

    const urlMap = {
      sandbags: './assets/models/cover_sandbags.glb',
      jersey: './assets/models/cover_jersey.glb',
      hedgehog: './assets/models/cover_hedgehog.glb',
      wreck_truck: './assets/models/wreck_truck.glb',
      crates: './assets/models/crates_ammo.glb'
    };
    const url = urlMap[p.kind];
    if (url) {
      this._loadGltf(url)
        .then((gltf) => {
          if (this._disposed) return;
          this._clearGroup(group);
          const clone = SkeletonUtils.clone(gltf.scene);
          this._preparePbrTree(clone);
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.02) {
            clone.position.y -= box.min.y;
          }
          group.add(clone);
        })
        .catch(() => {});
    }
  }

  _buildProceduralProp(kind) {
    const g = new THREE.Group();
    if (kind === 'jersey') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x808280, roughness: 0.9 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.65), mat);
      m.position.y = 0.475;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    } else if (kind === 'hedgehog') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x453b34, roughness: 0.6, metalness: 0.65 });
      for (const rot of [
        [0.6, 0, 0.5],
        [-0.6, 0.5, -0.4],
        [0.2, -0.6, 0.7]
      ]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.85, 0.18), mat);
        beam.position.y = 0.68;
        beam.rotation.set(rot[0], rot[1], rot[2]);
        beam.castShadow = true;
        g.add(beam);
      }
    } else if (kind === 'wreck_truck') {
      const rust = new THREE.MeshStandardMaterial({ color: 0x382e28, roughness: 0.88, metalness: 0.35 });
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 5.6), rust);
      bed.position.y = 0.85;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 1.8), rust);
      cab.position.set(0, 1.25, 1.85);
      bed.castShadow = true;
      cab.castShadow = true;
      g.add(bed, cab);
    } else if (kind === 'crates') {
      const olive = new THREE.MeshStandardMaterial({ color: 0x485038, roughness: 0.82 });
      for (let i = 0; i < 3; i++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.8), olive);
        box.position.set((i - 1) * 0.85, 0.35 + (i === 1 ? 0.35 : 0), (i % 2) * 0.3);
        box.castShadow = true;
        g.add(box);
      }
    } else {
      const burlap = new THREE.MeshStandardMaterial({ color: 0x8d7e62, roughness: 0.94 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.86, 0.85), burlap);
      wall.position.y = 0.43;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
    }
    return g;
  }

  _createVlRecord(vl, index) {
    const group = new THREE.Group();
    const y = getSurfaceY(vl.x, vl.z);
    group.position.set(vl.x, y + 0.12, vl.z);
    this.vlsGroup.add(group);

    const rad = vl.radius || 28;
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xaab6c4,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(rad - 0.75, rad, 56), ringMat);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xaab6c4,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(rad - 0.75, 48), fillMat);
    fill.rotation.x = -Math.PI / 2;
    group.add(fill);

    // Vertical tactical beacon beam + floating objective diamond
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xd0dae6,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.35, 16, 12, 1, true), beaconMat);
    beacon.position.y = 8.0;
    group.add(beacon);

    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xd8e0ea,
      emissive: 0xd8e0ea,
      emissiveIntensity: 0.28,
      roughness: 0.3,
      metalness: 0.5
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), gemMat);
    gem.position.y = 6.2;
    group.add(gem);

    this._vlRecords.set(vl.id, {
      id: vl.id,
      index,
      name: vl.name,
      points: vl.points || vl.value || 20,
      x: vl.x,
      y,
      z: vl.z,
      group,
      ringMat,
      fillMat,
      beaconMat,
      gemMat,
      gem,
      owner: null,
      contested: false,
      capture: 0
    });
  }

  // ============================================================================
  // UNITS, INDEPENDENT HULL/TURRET ROTATION, INDIVIDUAL SOLDIERS & DRONES
  // ============================================================================

  syncState(state, opts = {}) {
    if (!state || this._disposed) return;
    this._latestState = state;

    if (opts.playerFaction) this.playerFaction = opts.playerFaction;
    else if (state.playerFaction) this.playerFaction = state.playerFaction;

    if (opts.selectedUnitIds) {
      this.selectedUnitIds = new Set(opts.selectedUnitIds);
    }
    if (typeof opts.cutawayAll === 'boolean' && opts.cutawayAll !== this.cutawayAll) {
      this.cutawayAll = opts.cutawayAll;
    }

    if (this._terrainUniforms) {
      this._terrainUniforms.uDeployPhase.value = state.phase === 'deploy' ? 1.0 : 0.0;
      this._terrainUniforms.uPlayerIsOrelia.value = this.playerFaction === 'orelia' ? 1.0 : 0.0;
    }

    this._ensureStaticMapEntities(state);
    this._syncBuildingsAndForests(state);
    this._syncCraters(state);
    this._syncVls(state);
    this._syncUnits(state);
    this._syncTacticalSmokes(state);
    this._syncLiveProjectiles(state);
  }

  _syncCraters(state) {
    const craters = state.craters || [];
    const seen = new Set();

    for (let i = 0; i < craters.length; i++) {
      const cr = craters[i];
      if (!cr) continue;
      const id = cr.id || `sim_crater_${i}`;
      seen.add(id);

      if (!this._simCraterRecords.has(id)) {
        // Remove any overlapping transient VFX-only crater within 2.5m so we don't stack duplicates
        for (let k = this._craterItems.length - 1; k >= 0; k--) {
          const item = this._craterItems[k];
          if (Math.hypot((item.cx || 0) - cr.x, (item.cz || 0) - cr.z) < 2.8) {
            this.destructibleGroup.remove(item.mesh);
            item.mesh.userData?.bowlGeo?.dispose();
            this._craterItems.splice(k, 1);
          }
        }
        const meshGroup = this._create3DCraterMesh(cr.x, cr.z, cr.radius || 3.4);
        this.destructibleGroup.add(meshGroup);
        this._simCraterRecords.set(id, meshGroup);
      }
    }

    // Clean up if match restarted / reset
    if (craters.length === 0 && this._simCraterRecords.size > 0) {
      for (const grp of this._simCraterRecords.values()) {
        this.destructibleGroup.remove(grp);
        grp.userData?.bowlGeo?.dispose();
      }
      this._simCraterRecords.clear();
    } else if (this._simCraterRecords.size > seen.size) {
      for (const [id, grp] of this._simCraterRecords.entries()) {
        if (!seen.has(id)) {
          this.destructibleGroup.remove(grp);
          grp.userData?.bowlGeo?.dispose();
          this._simCraterRecords.delete(id);
        }
      }
    }
  }

  // Flexible alias for updateState(state, playerFaction, selectedIds)
  updateState(state, playerFaction = null, selectedUnitIds = null) {
    this.syncState(state, {
      playerFaction: playerFaction || undefined,
      selectedUnitIds: selectedUnitIds || undefined
    });
  }

  _syncBuildingsAndForests(state) {
    const units = state.units || [];

    // Dynamic Building Roof Cutaways & Destruction
    const buildings = state.buildings || [];
    for (const b of buildings) {
      const rec = this._buildingRecords.get(b.id);
      if (!rec) continue;

      const isRubbled = b.state === 'rubbled' || b.rubbled || (typeof b.hp === 'number' && b.hp <= 0);
      let desired = 'intact';
      if (isRubbled) {
        desired = 'rubbled';
      } else if (this.cutawayAll || this._hoverWorld.buildingId === b.id || b.state === 'cutaway2') {
        desired = 'cutaway2';
      } else {
        // Auto-cutaway if any friendly squad is garrisoned inside or immediately entering
        const hasFriendlyGarrison =
          (Array.isArray(b.garrisonIds) &&
            b.garrisonIds.some((uid) => units.some((u) => u.id === uid && u.faction === this.playerFaction && u.alive !== false))) ||
          units.some(
            (u) =>
              u.alive !== false &&
              u.faction === this.playerFaction &&
              (u.garrisonBuildingId === b.id ||
                u.buildingId === b.id ||
                (!u.isVehicle && Math.hypot(u.x - b.x, u.z - b.z) < Math.min(rec.localW, rec.localD) * 0.58))
          );
        if (hasFriendlyGarrison) desired = 'cutaway2';
      }

      if (rec.activeVariant !== desired) {
        rec.activeVariant = desired;
        for (const k of ['intact', 'cutaway2', 'rubbled']) {
          if (rec.variants[k]) rec.variants[k].visible = k === desired;
        }
        if (rec.rubbleApron) {
          rec.rubbleApron.visible = desired === 'rubbled';
        }
      }
    }

    // Automatic Forest Canopy Fade when friendly units enter a grove or cutawayAll is toggled
    for (const rec of this._forestRecords.values()) {
      let shouldFade = this.cutawayAll;
      if (!shouldFade) {
        const rSq = (rec.radius + 5) * (rec.radius + 5);
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          if (u.alive === false || u.faction !== this.playerFaction) continue;
          const dx = u.x - rec.x;
          const dz = u.z - rec.z;
          if (dx * dx + dz * dz <= rSq) {
            shouldFade = true;
            break;
          }
        }
      }
      this._setForestCanopyFade(rec, shouldFade);
    }
  }

  _syncVls(state) {
    const vls = state.vls || [];
    for (const vl of vls) {
      const rec = this._vlRecords.get(vl.id);
      if (!rec) continue;
      rec.owner = vl.owner || null;
      rec.contested = Boolean(vl.contested);
      rec.capture = vl.capture ?? 0;

      const hex =
        vl.owner === 'orelia'
          ? 0xf2bf30
          : vl.owner === 'severia'
            ? 0xe04242
            : vl.contested
              ? 0xff9442
              : 0xaab6c4;

      rec.ringMat.color.setHex(hex);
      rec.fillMat.color.setHex(hex);
      rec.beaconMat.color.setHex(hex);
      rec.gemMat.color.setHex(hex);
      rec.gemMat.emissive.setHex(hex);
    }
  }

  _isUnitVisibleToPlayer(u, state) {
    if (!u) return false;
    if (u.faction === this.playerFaction) return true;
    if (state?.phase === 'ended' || state?.done) return true;
    // Knocked-out vehicle wrecks remain visible once destroyed on the battlefield
    const isDead = u.alive === false || u.destroyed || (typeof u.hp === 'number' && u.hp <= 0);
    if (isDead && (u.isVehicle || u.category === 'vehicle')) {
      return this.playerFaction === 'orelia' ? u.spottedByOrelia !== false : u.spottedBySeveria !== false;
    }
    if (this.playerFaction === 'orelia' && u.spottedByOrelia === false) return false;
    if (this.playerFaction === 'severia' && u.spottedBySeveria === false) return false;
    return true;
  }

  _syncUnits(state) {
    const units = state.units || [];
    const seenIds = new Set();

    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.category === 'support') continue;
      seenIds.add(u.id);

      let rec = this._unitRecords.get(u.id);
      if (!rec) {
        rec = this._createUnitRecord(u);
        this._unitRecords.set(u.id, rec);
      }

      const isDead = u.alive === false || u.destroyed || (typeof u.hp === 'number' && u.hp <= 0);
      const visible = this._isUnitVisibleToPlayer(u, state);

      // Dead infantry squads hide cleanly; knocked-out vehicles stay as smoking charred wrecks!
      if (isDead && !rec.isVehicle) {
        rec.root.visible = false;
        rec.orderLine.visible = false;
        continue;
      }

      rec.root.visible = visible;
      if (!visible) {
        rec.orderLine.visible = false;
        continue;
      }

      rec.unitData = u;
      rec.isDead = isDead;
      const selected = this.selectedUnitIds.has(u.id);
      rec.selected = selected;

      const surfaceY = getSurfaceY(u.x, u.z);
      const garrisonId = u.garrisonBuildingId || u.buildingId || null;
      const garrisonBldg = garrisonId ? this._buildingRecords.get(garrisonId) : null;
      const baseElev = garrisonBldg && garrisonBldg.activeVariant !== 'rubbled' ? garrisonBldg.y + 2.75 : surfaceY;

      // Smooth visual position & yaw target
      rec.targetPos.set(u.x, baseElev, u.z);
      if (!rec.initializedPos) {
        rec.root.position.copy(rec.targetPos);
        rec.visualHullYaw = u.hullYaw ?? u.facingYaw ?? 0;
        rec.visualTurretYaw = u.turretYaw ?? rec.visualHullYaw;
        rec.initializedPos = true;
      }

      rec.targetHullYaw = u.hullYaw ?? u.facingYaw ?? rec.targetHullYaw;
      rec.targetTurretYaw = u.turretYaw ?? rec.targetHullYaw;

      // Selection ring styling
      rec.selRing.visible = !isDead;
      rec.outerSelRing.visible = selected && !isDead;
      rec.selRingMat.opacity = selected ? 0.92 : 0.42;

      if (rec.isVehicle) {
        if (isDead && !rec.markedWreck) {
          this._convertVehicleToWreck(rec);
        }
      } else {
        this._updateInfantrySoldiers(rec, u, garrisonBldg);
      }

      // Movement / Attack Order Waypoint Lines for selected friendly units
      this._updateUnitOrderLine(rec, u, selected && !isDead && u.faction === this.playerFaction);
    }

    // Remove records for units no longer in state (e.g. loadout changed in deploy phase)
    for (const [uid, rec] of this._unitRecords.entries()) {
      if (!seenIds.has(uid)) {
        this.unitsGroup.remove(rec.root);
        this.ordersGroup.remove(rec.orderLine);
        this._disposeTree(rec.root);
        rec.orderLine.geometry?.dispose();
        rec.orderLine.material?.dispose();
        this._unitRecords.delete(uid);
      }
    }
  }

  _createUnitRecord(u) {
    const isVehicle = Boolean(
      u.isVehicle ||
        u.category === 'vehicle' ||
        u.modelKey === 'tank' ||
        u.modelKey === 'ifv' ||
        u.modelKey === 'btr'
    );
    const pal = factionPalette(u.faction);
    const root = new THREE.Group();
    this.unitsGroup.add(root);

    const ringRad = isVehicle ? 3.8 : 2.9;
    const selRingMat = new THREE.MeshBasicMaterial({
      color: pal.primaryHex,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const selRing = new THREE.Mesh(new THREE.RingGeometry(ringRad - 0.24, ringRad, 36), selRingMat);
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.08;
    root.add(selRing);

    const outerSelMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const outerSelRing = new THREE.Mesh(new THREE.RingGeometry(ringRad + 0.2, ringRad + 0.42, 36), outerSelMat);
    outerSelRing.rotation.x = -Math.PI / 2;
    outerSelRing.position.y = 0.09;
    outerSelRing.visible = false;
    root.add(outerSelRing);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Order waypoint line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const lineMat = new THREE.LineBasicMaterial({
      color: pal.primaryHex,
      transparent: true,
      opacity: 0.82
    });
    const orderLine = new THREE.Line(lineGeo, lineMat);
    orderLine.visible = false;
    orderLine.frustumCulled = false;
    this.ordersGroup.add(orderLine);

    const rec = {
      id: u.id,
      faction: u.faction,
      modelKey: u.modelKey || (isVehicle ? 'tank' : 'infantry'),
      isVehicle,
      root,
      bodyGroup,
      selRing,
      selRingMat,
      outerSelRing,
      orderLine,
      turretObj: null,
      droneObj: null,
      soldierSlots: [],
      activePose: 'standing',
      needsRebuild: true,
      initializedPos: false,
      targetPos: new THREE.Vector3(),
      visualHullYaw: 0,
      targetHullYaw: 0,
      visualTurretYaw: 0,
      targetTurretYaw: 0,
      selected: false,
      isDead: false,
      markedWreck: false,
      wreckSmokeTimer: 0,
      unitData: u
    };

    if (isVehicle) {
      this._populateVehicleVisual(rec);
    } else {
      this._ensureSoldierTemplates(u.faction);
    }

    return rec;
  }

  _populateVehicleVisual(rec) {
    const fallback = this._buildProceduralVehicle(rec.faction, rec.modelKey);
    rec.bodyGroup.add(fallback);
    rec.turretObj = fallback.getObjectByName('Turret') || null;

    const key = rec.modelKey === 'btr' ? 'btr' : rec.modelKey === 'ifv' ? 'ifv' : 'tank';
    const url = `./assets/models/${key}_${rec.faction}.glb`;

    this._loadGltf(url)
      .then((gltf) => {
        if (this._disposed) return;
        this._clearGroup(rec.bodyGroup);
        const clone = SkeletonUtils.clone(gltf.scene);
        const { turretObj } = this._preparePbrTree(clone, { cloneMaterials: rec.markedWreck });

        // Uniform metric normalization so "Turret" rotation never shears!
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const rawLen = Math.max(1, box.max.z - box.min.z);
        const targetLen = key === 'tank' ? 8.8 : key === 'btr' ? 7.3 : 6.9;
        const uniformScale = clamp(targetLen / rawLen, 0.72, 1.35);
        clone.scale.setScalar(uniformScale);
        if (Number.isFinite(box.min.y)) {
          clone.position.y = -box.min.y * uniformScale;
        }

        rec.bodyGroup.add(clone);
        rec.turretObj = turretObj;
        if (rec.markedWreck) {
          this._applyWreckChar(rec.bodyGroup);
        }
      })
      .catch(() => {});
  }

  _buildProceduralVehicle(faction, modelKey) {
    const pal = factionPalette(faction);
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: pal.hull, roughness: 0.74, metalness: 0.28 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.88, metalness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4044, roughness: 0.5, metalness: 0.65 });
    const iffMat = new THREE.MeshStandardMaterial({
      color: pal.primaryHex,
      emissive: pal.primaryHex,
      emissiveIntensity: 0.2,
      roughness: 0.45
    });

    const isBtr = modelKey === 'btr';
    const isIfv = modelKey === 'ifv';
    const hullW = isBtr ? 2.9 : isIfv ? 3.05 : 3.4;
    const hullL = isBtr ? 7.0 : isIfv ? 6.6 : 6.8;

    const hull = new THREE.Mesh(new THREE.BoxGeometry(hullW, 1.05, hullL), hullMat);
    hull.position.y = 0.92;
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    const iffStripe = new THREE.Mesh(new THREE.BoxGeometry(hullW + 0.08, 0.25, 0.7), iffMat);
    iffStripe.position.set(0, 1.02, -hullL * 0.32);
    g.add(iffStripe);

    if (isBtr) {
      for (const sx of [-1.42, 1.42]) {
        for (let w = 0; w < 4; w++) {
          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.38, 12), trackMat);
          tire.rotation.z = Math.PI / 2;
          tire.position.set(sx, 0.48, -2.3 + w * 1.52);
          tire.castShadow = true;
          g.add(tire);
        }
      }
    } else {
      for (const sx of [-hullW * 0.48, hullW * 0.48]) {
        const track = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.82, hullL * 0.96), trackMat);
        track.position.set(sx, 0.44, 0);
        track.castShadow = true;
        g.add(track);
      }
    }

    const turret = new THREE.Group();
    turret.name = 'Turret';
    turret.position.set(0, 1.48, 0.2);
    const dome = new THREE.Mesh(
      new THREE.CylinderGeometry(isBtr ? 0.65 : 1.05, isBtr ? 0.85 : 1.32, 0.62, 8),
      hullMat
    );
    dome.position.y = 0.28;
    dome.castShadow = true;
    turret.add(dome);

    const barrelLen = isBtr || isIfv ? 2.6 : 4.6;
    const barrelRad = isBtr || isIfv ? 0.055 : 0.095;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(barrelRad, barrelRad * 1.2, barrelLen, 10), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.32, barrelLen * 0.5 + 0.65);
    barrel.castShadow = true;
    turret.add(barrel);

    g.add(turret);
    return g;
  }

  _convertVehicleToWreck(rec) {
    rec.markedWreck = true;
    this._applyWreckChar(rec.bodyGroup);
    if (rec.turretObj) {
      rec.turretObj.rotation.z = 0.12;
      rec.turretObj.rotation.x = -0.08;
    }
  }

  _applyWreckChar(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      const charred = list.map((m) => {
        if (!m) return m;
        const c = m.userData?.clonedForInstance ? m : m.clone();
        c.userData.clonedForInstance = true;
        if (c.color) c.color.setHex(0x282522);
        if ('roughness' in c) c.roughness = 0.94;
        if ('metalness' in c) c.metalness = 0.22;
        if ('emissiveIntensity' in c) c.emissiveIntensity = 0;
        return c;
      });
      obj.material = Array.isArray(obj.material) ? charred : charred[0];
    });
  }

  _resolveInfantryPose(u) {
    const morale = String(u.moraleState || 'Stable');
    const supp = u.suppression || 0;
    if (morale === 'Pinned' || morale === 'Panicked' || supp >= 66) {
      return 'prone';
    }
    const ord = String(u.orderType || u.order || '');
    const moving = Boolean(u.isMoving || (typeof u.speed === 'number' && u.speed > 0.6));
    if (moving && (ord === 'FAST_MOVE' || ord === 'ASSAULT' || ord === 'FALLBACK' || morale === 'Routed')) {
      return 'sprint';
    }
    if (u.isFiring || morale === 'Cowering' || supp >= 28 || u.inCover === 'high') {
      return 'crouched';
    }
    return 'standing';
  }

  _buildIndividualSoldierMesh(faction, pose, roleIndex, modelKey) {
    // Pick specialized role template first (ATGM gunner, Breacher, Officer), then pose template, then standing, then procedural
    let candidateKeys = [pose, 'standing'];
    if (modelKey === 'atgm' && roleIndex === 0) {
      candidateKeys = ['atgm', pose, 'crouched', 'standing'];
    } else if (modelKey === 'breach') {
      candidateKeys = pose === 'prone' ? ['prone', 'breach'] : ['breach', pose, 'standing'];
    } else if (modelKey === 'officer_drone' && roleIndex <= 1) {
      candidateKeys = pose === 'prone' ? ['prone', 'officer'] : ['officer', pose, 'standing'];
    }

    for (const k of candidateKeys) {
      const pool = this._soldierTemplates.get(`${faction}_${k}`);
      if (Array.isArray(pool) && pool.length > 0) {
        const tmpl = pool[roleIndex % pool.length];
        return SkeletonUtils.clone(tmpl);
      }
    }
    return this._buildProceduralSoldier(faction, pose, modelKey === 'atgm' && roleIndex === 0);
  }

  _buildProceduralSoldier(faction, pose, isAtgm = false) {
    const pal = factionPalette(faction);
    const g = new THREE.Group();
    const uniMat = new THREE.MeshStandardMaterial({ color: pal.uniform, roughness: 0.9 });
    const gearMat = new THREE.MeshStandardMaterial({ color: pal.gear, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc59a7a, roughness: 0.78 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.52, metalness: 0.55 });
    const iffMat = new THREE.MeshStandardMaterial({
      color: pal.primaryHex,
      emissive: pal.primaryHex,
      emissiveIntensity: 0.22,
      roughness: 0.45
    });

    const body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.28), uniMat);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.46, 0.33), gearMat);
    torso.add(vest);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
    head.position.y = 0.46;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), gearMat);
    helmet.position.y = 0.03;
    head.add(helmet);
    torso.add(head);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.22), iffMat);
    band.position.y = 0.12;
    torso.add(band);

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.74, 0.22), uniMat);
    legs.position.y = 0.37;
    torso.position.y = 1.04;

    const gun = new THREE.Mesh(
      isAtgm ? new THREE.CylinderGeometry(0.09, 0.09, 1.35, 8) : new THREE.BoxGeometry(0.08, 0.13, 0.85),
      gunMat
    );
    if (isAtgm) gun.rotation.x = Math.PI / 2;
    gun.position.set(0.16, 1.06, 0.38);

    body.add(legs, torso, gun);
    if (pose === 'prone') {
      body.rotation.x = Math.PI * 0.46;
      body.position.set(0, 0.2, -0.45);
    } else if (pose === 'crouched' || isAtgm) {
      body.scale.y = 0.76;
    }
    body.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    g.add(body);
    return g;
  }

  _buildProceduralDrone(faction) {
    const pal = factionPalette(faction);
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.45, metalness: 0.6 });
    const ledMat = new THREE.MeshBasicMaterial({ color: pal.primaryHex });
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.44), frameMat);
    g.add(core);
    for (const [ax, az] of [
      [-0.36, -0.36],
      [0.36, -0.36],
      [-0.36, 0.36],
      [0.36, 0.36]
    ]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.05), frameMat);
      arm.position.set(ax * 0.5, 0.02, az * 0.5);
      arm.rotation.y = Math.atan2(ax, az);
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), frameMat);
      rotor.position.set(ax, 0.05, az);
      g.add(arm, rotor);
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), ledMat);
    led.position.set(0, -0.06, 0.2);
    g.add(led);
    return g;
  }

  _updateInfantrySoldiers(rec, u, garrisonBldg) {
    const soldiers = Array.isArray(u.soldiers) && u.soldiers.length > 0 ? u.soldiers : null;
    const desiredCount = soldiers ? soldiers.length : u.modelKey === 'atgm' ? 3 : u.modelKey === 'officer_drone' ? 4 : 6;
    const desiredPose = this._resolveInfantryPose(u);

    if (rec.needsRebuild || rec.activePose !== desiredPose || rec.soldierSlots.length !== desiredCount) {
      rec.needsRebuild = false;
      rec.activePose = desiredPose;
      this._clearGroup(rec.bodyGroup);
      rec.soldierSlots = [];
      rec.droneObj = null;

      for (let s = 0; s < desiredCount; s++) {
        const mesh = this._buildIndividualSoldierMesh(rec.faction, desiredPose, s, rec.modelKey);
        rec.bodyGroup.add(mesh);
        rec.soldierSlots.push(mesh);
      }

      if (rec.modelKey === 'officer_drone') {
        const dronePool = this._soldierTemplates.get(`${rec.faction}_drone`);
        const drone =
          Array.isArray(dronePool) && dronePool.length > 0
            ? SkeletonUtils.clone(dronePool[0])
            : this._buildProceduralDrone(rec.faction);
        drone.position.set(0, 2.8, 0);
        rec.bodyGroup.add(drone);
        rec.droneObj = drone;
      }
    }

    // Position each alive soldier at their individual world offset relative to rec.root!
    const rootX = rec.root.position.x;
    const rootY = rec.root.position.y;
    const rootZ = rec.root.position.z;
    const squadYaw = u.turretYaw ?? u.hullYaw ?? u.facingYaw ?? 0;

    for (let s = 0; s < rec.soldierSlots.length; s++) {
      const slot = rec.soldierSlots[s];
      const sData = soldiers ? soldiers[s] : null;
      const alive = sData ? sData.alive !== false : true;
      slot.visible = alive;
      if (!alive) continue;

      if (garrisonBldg && garrisonBldg.activeVariant !== 'rubbled') {
        // Position garrisoned soldiers along 2nd-floor windows inside cutaway apartments!
        const spread = ((s % 4) - 1.5) * 2.2;
        const row = Math.floor(s / 4) * -1.8;
        const cy = Math.cos(squadYaw);
        const sy = Math.sin(squadYaw);
        slot.position.set(spread * cy + (2.2 + row) * sy, 0, -spread * sy + (2.2 + row) * cy);
        slot.rotation.y = squadYaw;
      } else if (sData && Number.isFinite(sData.worldX) && Number.isFinite(sData.worldZ)) {
        const lx = sData.worldX - u.x;
        const lz = sData.worldZ - u.z;
        const sy = getSurfaceY(rootX + lx, rootZ + lz) - rootY;
        slot.position.set(lx, sy, lz);
        slot.rotation.y = sData.yaw ?? squadYaw;
      } else {
        const ang = (s / Math.max(1, rec.soldierSlots.length)) * Math.PI * 2 + squadYaw;
        const rad = s === 0 ? 0.4 : 2.1;
        const lx = Math.sin(ang) * rad;
        const lz = Math.cos(ang) * rad;
        const sy = getSurfaceY(rootX + lx, rootZ + lz) - rootY;
        slot.position.set(lx, sy, lz);
        slot.rotation.y = squadYaw;
      }
    }
  }

  _updateUnitOrderLine(rec, u, show) {
    if (!show) {
      rec.orderLine.visible = false;
      return;
    }

    const pts = [];
    const startY = rec.root.position.y + 0.45;
    pts.push(new THREE.Vector3(rec.root.position.x, startY, rec.root.position.z));

    if (Array.isArray(u.waypoints) && u.waypoints.length > 0) {
      for (const wp of u.waypoints) {
        if (Number.isFinite(wp.x) && Number.isFinite(wp.z)) {
          pts.push(new THREE.Vector3(wp.x, getSurfaceY(wp.x, wp.z) + 0.45, wp.z));
        }
      }
    } else if (Number.isFinite(u.targetX) && Number.isFinite(u.targetZ)) {
      const distSq = (u.targetX - u.x) ** 2 + (u.targetZ - u.z) ** 2;
      if (distSq > 4.0) {
        pts.push(new THREE.Vector3(u.targetX, getSurfaceY(u.targetX, u.targetZ) + 0.45, u.targetZ));
      }
    } else if (u.orderTarget && Number.isFinite(u.orderTarget.x) && Number.isFinite(u.orderTarget.z)) {
      pts.push(
        new THREE.Vector3(
          u.orderTarget.x,
          getSurfaceY(u.orderTarget.x, u.orderTarget.z) + 0.45,
          u.orderTarget.z
        )
      );
    }

    if (pts.length < 2) {
      rec.orderLine.visible = false;
      return;
    }

    rec.orderLine.geometry.dispose();
    rec.orderLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const ord = String(u.orderType || u.order || 'MOVE');
    rec.orderLine.material.color.setHex(
      ord === 'ATTACK_MOVE' || ord === 'ASSAULT'
        ? 0xff5a36
        : ord === 'REVERSE' || ord === 'FALLBACK'
          ? 0x56c8ff
          : 0x48e884
    );
    rec.orderLine.visible = true;
  }

  // ============================================================================
  // PERSISTENT TACTICAL SMOKE SCREENS (state.smokes) & GUIDED ATGM PROJECTILES
  // ============================================================================

  _syncTacticalSmokes(state) {
    const smokes = state.smokes || [];
    const activeIds = new Set();

    for (let i = 0; i < smokes.length; i++) {
      const sm = smokes[i];
      const id = sm.id || `smoke_${i}_${Math.round(sm.x)}_${Math.round(sm.z)}`;
      activeIds.add(id);

      let rec = this._smokeRecords.get(id);
      if (!rec) {
        const group = new THREE.Group();
        const baseY = getSurfaceY(sm.x, sm.z);
        group.position.set(sm.x, baseY, sm.z);
        this.smokeScreenGroup.add(group);

        const rad = sm.radius || 18;
        const puffs = [];
        const puffCount = 14;
        for (let p = 0; p < puffCount; p++) {
          const ang = p * 2.39996;
          const dist = p === 0 ? 0 : Math.sqrt(p / puffCount) * rad * 0.78;
          const size = rad * (0.72 + (p % 3) * 0.18);
          const mat = new THREE.ShaderMaterial({
            vertexShader: this.billboardVert,
            fragmentShader: this.tacticalSmokeFrag,
            uniforms: {
              uTime: { value: p * 1.1 },
              uSeed: { value: p * 9.7 + (sm.x % 17) },
              uSize: { value: size },
              uRot: { value: p * 0.8 },
              uOpacity: { value: 0.78 }
            },
            transparent: true,
            depthWrite: false
          });
          const mesh = new THREE.Mesh(this._vfxGeos.plane, mat);
          mesh.position.set(Math.cos(ang) * dist, size * 0.34 + (p % 4) * 0.85, Math.sin(ang) * dist);
          mesh.scale.setScalar(size);
          mesh.renderOrder = 5;
          group.add(mesh);
          puffs.push({ mesh, mat, baseSize: size, phase: p * 0.9 });
        }
        rec = { id, group, puffs, radius: rad };
        this._smokeRecords.set(id, rec);
      }

      // Smooth fade when smoke cloud is forming & expiring (supports both seconds and 30Hz tick ttl/maxTtl!)
      const isTicks = typeof sm.maxTtl === 'number' && sm.maxTtl > 45;
      const remSec = (sm.remaining ?? sm.ttl ?? 10) / (isTicks ? 30 : 1);
      const durSec = (sm.duration ?? sm.maxTtl ?? 20) / (isTicks ? 30 : 1);
      const lifeAlpha = clamp(Math.min(1, remSec / 3.0) * Math.min(1, (durSec - remSec + 0.5) / 1.2), 0.12, 0.86);
      for (const pf of rec.puffs) {
        pf.mat.uniforms.uOpacity.value = lifeAlpha;
      }
    }

    for (const [id, rec] of this._smokeRecords.entries()) {
      if (!activeIds.has(id)) {
        this.smokeScreenGroup.remove(rec.group);
        for (const pf of rec.puffs) pf.mat.dispose();
        this._smokeRecords.delete(id);
      }
    }
  }

  _syncLiveProjectiles(state) {
    const projs = state.projectiles || [];
    const activeIds = new Set();

    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      const kind = String(pr.kind || pr.type || '').toLowerCase();
      if (!kind.includes('atgm') && !kind.includes('missile')) continue;
      const id = pr.id || `proj_${i}`;
      activeIds.add(id);

      let rec = this._projectileRecords.get(id);
      if (!rec) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          this._vfxGeos.missile,
          new THREE.MeshStandardMaterial({ color: 0x3b4334, roughness: 0.5, metalness: 0.4 })
        );
        body.rotation.x = Math.PI / 2;
        const flareMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(3.1, 1.4, 0.35),
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false
        });
        const flare = new THREE.Mesh(this._vfxGeos.ember, flareMat);
        flare.position.z = -0.75;
        flare.scale.setScalar(2.4);
        g.add(body, flare);
        this.vfxGroup.add(g);
        rec = { group: g, bodyMat: body.material, flareMat, lastPos: new THREE.Vector3(pr.x, pr.y || 2, pr.z) };
        this._projectileRecords.set(id, rec);
      }

      const py = pr.y ?? getSurfaceY(pr.x, pr.z) + 1.8;
      rec.group.position.set(pr.x, py, pr.z);
      if (Number.isFinite(pr.vx) && Number.isFinite(pr.vz)) {
        rec.group.lookAt(pr.x + pr.vx, py + (pr.vy || 0), pr.z + pr.vz);
      } else if (Number.isFinite(pr.targetX) && Number.isFinite(pr.targetZ)) {
        rec.group.lookAt(pr.targetX, py, pr.targetZ);
      }

      // Emit trailing ATGM contrail smoke ribbon puffs
      if (rec.lastPos.distanceToSquared(rec.group.position) > 3.5) {
        this._spawnContrailPuff(rec.group.position);
        rec.lastPos.copy(rec.group.position);
      }
    }

    for (const [id, rec] of this._projectileRecords.entries()) {
      if (!activeIds.has(id)) {
        this.vfxGroup.remove(rec.group);
        rec.bodyMat.dispose();
        rec.flareMat.dispose();
        this._projectileRecords.delete(id);
      }
    }
  }

  // ============================================================================
  // RIGHT-CLICK-DRAG COVER SNAP DOTS + 60° ARMOR/FIRE-ARC CONE + TARGETING RING
  // ============================================================================

  _buildTacticalPreviewGizmos() {
    // 1. Translucent 60° Directional Fire-Arc / Frontal-Armor Cone
    const coneRadius = 22;
    const coneArc = THREE.MathUtils.degToRad(60);
    const coneGeo = new THREE.CircleGeometry(coneRadius, 28, Math.PI * 0.5 - coneArc * 0.5, coneArc);
    coneGeo.rotateX(-Math.PI / 2);
    // CircleGeometry on XZ with thetaStart = PI/2 - arc/2 points along +Z (yaw = 0)!
    this._fireConeMat = new THREE.MeshBasicMaterial({
      color: 0x3ef08a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this._fireConeMesh = new THREE.Mesh(coneGeo, this._fireConeMat);
    this._fireConeMesh.visible = false;
    this._fireConeMesh.renderOrder = 3;
    this.previewGroup.add(this._fireConeMesh);

    // Crisp arc border lines for frontal armor cone
    const borderPts = [new THREE.Vector3(0, 0, 0)];
    for (let s = 0; s <= 20; s++) {
      const a = -coneArc * 0.5 + (s / 20) * coneArc;
      borderPts.push(new THREE.Vector3(Math.sin(a) * coneRadius, 0, Math.cos(a) * coneRadius));
    }
    borderPts.push(new THREE.Vector3(0, 0, 0));
    this._fireConeBorder = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      new THREE.LineBasicMaterial({ color: 0x62ffaa, transparent: true, opacity: 0.82 })
    );
    this._fireConeBorder.visible = false;
    this.previewGroup.add(this._fireConeBorder);

    // 2. Pool of 12 Glowing 3D Tactical Cover Snap Dots (Green = High Cover, Amber = Medium, Red-Amber = Open)
    this._coverDotPool = [];
    const dotGeo = new THREE.CircleGeometry(0.75, 20);
    dotGeo.rotateX(-Math.PI / 2);
    const haloGeo = new THREE.RingGeometry(0.85, 1.18, 20);
    haloGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x32f082,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const disc = new THREE.Mesh(dotGeo, mat);
      const halo = new THREE.Mesh(haloGeo, mat);
      g.add(disc, halo);
      g.visible = false;
      g.renderOrder = 4;
      this.previewGroup.add(g);
      this._coverDotPool.push({ group: g, mat });
    }

    // 3. Targeting Cursor Blast / Smoke / Assault Radius Reticle
    this._targetRingGroup = new THREE.Group();
    this._targetRingGroup.visible = false;
    this._targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6438,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const trOuter = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 48), this._targetRingMat);
    trOuter.rotation.x = -Math.PI / 2;
    const trInner = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), this._targetRingMat);
    trInner.rotation.x = -Math.PI / 2;
    this._targetRingFillMat = new THREE.MeshBasicMaterial({
      color: 0xff6438,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const trFill = new THREE.Mesh(new THREE.CircleGeometry(0.94, 48), this._targetRingFillMat);
    trFill.rotation.x = -Math.PI / 2;
    this._targetRingGroup.add(trOuter, trInner, trFill);
    this.previewGroup.add(this._targetRingGroup);
  }

  _computeCoverSpots(x, z, facingYaw, count = 6) {
    if (this._coverSpotProvider) {
      const provided = this._coverSpotProvider(x, z, facingYaw, count);
      if (Array.isArray(provided) && provided.length > 0) return provided;
    }

    // Built-in fallback cover spot generator snapping toward sandbags, barriers, buildings & forests
    const spots = [];
    const perpX = Math.cos(facingYaw);
    const perpZ = -Math.sin(facingYaw);
    const props = this._latestState?.props || MapData.INITIAL_PROPS || [];
    const forests = this._latestState?.forests || MapData.INITIAL_FORESTS || [];

    for (let i = 0; i < count; i++) {
      const lat = (i - (count - 1) * 0.5) * 2.4;
      let sx = x + perpX * lat;
      let sz = z + perpZ * lat;
      let coverQuality = 'open';

      for (const p of props) {
        const d = Math.hypot(sx - p.x, sz - p.z);
        if (d < 5.5) {
          sx = p.x - Math.sin(facingYaw) * 1.6 + perpX * clamp(lat, -1.6, 1.6);
          sz = p.z - Math.cos(facingYaw) * 1.6 + perpZ * clamp(lat, -1.6, 1.6);
          coverQuality = 'high';
          break;
        }
      }
      if (coverQuality === 'open') {
        for (const f of forests) {
          if (Math.hypot(sx - f.x, sz - f.z) <= f.radius) {
            coverQuality = 'medium';
            break;
          }
        }
      }
      spots.push({ x: sx, z: sz, coverQuality });
    }
    return spots;
  }

  _updateRightDragGizmos() {
    const rd = this._rightDrag;
    if (!rd) {
      this._fireConeMesh.visible = false;
      this._fireConeBorder.visible = false;
      for (const d of this._coverDotPool) d.group.visible = false;
      return;
    }

    const y = getSurfaceY(rd.anchorX, rd.anchorZ) + 0.22;
    this._fireConeMesh.position.set(rd.anchorX, y, rd.anchorZ);
    this._fireConeMesh.rotation.y = rd.facingYaw;
    this._fireConeMesh.visible = true;

    this._fireConeBorder.position.set(rd.anchorX, y + 0.03, rd.anchorZ);
    this._fireConeBorder.rotation.y = rd.facingYaw;
    this._fireConeBorder.visible = true;

    const spots = rd.coverSpots || [];
    for (let i = 0; i < this._coverDotPool.length; i++) {
      const dot = this._coverDotPool[i];
      if (i < spots.length) {
        const sp = spots[i];
        const sy = getSurfaceY(sp.x, sp.z) + 0.18;
        dot.group.position.set(sp.x, sy, sp.z);
        const q = sp.coverQuality || sp.quality || 'open';
        dot.mat.color.setHex(q === 'high' ? 0x2ef084 : q === 'medium' ? 0xf5b82e : 0xe06d44);
        dot.group.visible = true;
      } else {
        dot.group.visible = false;
      }
    }
  }

  _updateTargetingGizmo() {
    if (!this.targetingMode || !Number.isFinite(this._hoverWorld.x)) {
      this._targetRingGroup.visible = false;
      return;
    }
    const mode = this.targetingMode;
    const rad =
      mode === 'OFFMAP_HE'
        ? 24
        : mode === 'OFFMAP_SMOKE'
          ? 26
          : mode === 'SMOKE'
            ? 18
            : mode === 'ASSAULT'
              ? 12
              : 9;
    const col =
      mode === 'OFFMAP_SMOKE' || mode === 'SMOKE'
        ? 0xd8e4f0
        : mode === 'OFFMAP_HE'
          ? 0xff4628
          : 0xffa834;

    this._targetRingMat.color.setHex(col);
    this._targetRingFillMat.color.setHex(col);
    const y = getSurfaceY(this._hoverWorld.x, this._hoverWorld.z) + 0.22;
    this._targetRingGroup.position.set(this._hoverWorld.x, y, this._hoverWorld.z);
    this._targetRingGroup.scale.set(rad, 1, rad);
    this._targetRingGroup.visible = true;
  }

  // ============================================================================
  // AAA VOLUMETRIC FBM HDR BLOOM COMBAT VFX SHADERS & consumeEvents()
  // ============================================================================

  _initVfxShaders() {
    this._vfxGeos = {
      plane: new THREE.PlaneGeometry(1, 1),
      ember: new THREE.OctahedronGeometry(0.14, 0),
      spark: new THREE.BoxGeometry(0.08, 0.08, 0.75),
      debris: new THREE.DodecahedronGeometry(0.24, 0),
      tracer: new THREE.BoxGeometry(0.11, 0.11, 3.2),
      cannonTracer: new THREE.BoxGeometry(0.22, 0.22, 6.4),
      missile: new THREE.CylinderGeometry(0.11, 0.14, 1.35, 8),
      crater: new THREE.CircleGeometry(1.0, 24)
    };

    // View-space camera-facing billboard vertex shader (works identically in Perspective & CC2 Orthographic!)
    this.billboardVert = `
      varying vec2 vUv;
      uniform float uSize;
      uniform float uRot;
      void main() {
        vUv = uv;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float c = cos(uRot);
        float s = sin(uRot);
        vec2 rotPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
        mvCenter.xy += rotPos * uSize;
        gl_Position = projectionMatrix * mvCenter;
      }
    `;

    // Volumetric FBM Ray-Lit Fireball Plume Shader (HDR > 3.0 core triggers UnrealBloomPass; ZERO hard edges)
    this.firePlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uTime;
      uniform float uSeed;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 flow = vec2(uSeed * 1.7, -uTime * 1.35 + uSeed * 0.9);
        float n1 = fbm(p * 2.35 + flow);
        float n2 = fbm(p * 4.70 - flow * 1.3 + vec2(n1 * 1.4, -n1 * 1.2));
        float turb = n1 * 0.62 + n2 * 0.38;

        float warpedR = r + (0.48 - turb) * 0.38;
        float density = 1.0 - smoothstep(0.30, 0.98, warpedR);
        if (density <= 0.004) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.65, p.y + (n2 - 0.5) * 0.65, z));
        float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);

        float coreFalloff = 1.0 - smoothstep(0.04, 0.92, r);
        float heat = clamp((1.25 - uAge * 1.38) * (0.50 + coreFalloff * 0.58) + (turb - 0.38) * 0.80, 0.0, 1.30);

        vec3 sootDark = vec3(0.036, 0.034, 0.036) * (0.55 + sunLit * 0.72);
        vec3 deepCrimson = vec3(0.82, 0.12, 0.02);
        vec3 blazingOrange = vec3(1.95, 0.58, 0.07);
        vec3 hotGold = vec3(2.65, 1.45, 0.30);
        vec3 whiteCore = vec3(3.35, 2.65, 1.55);

        vec3 col = mix(sootDark, deepCrimson, smoothstep(0.16, 0.38, heat));
        col = mix(col, blazingOrange, smoothstep(0.36, 0.64, heat));
        col = mix(col, hotGold, smoothstep(0.64, 0.90, heat));
        col = mix(col, whiteCore, smoothstep(0.90, 1.18, heat));

        float fadeIn = smoothstep(0.0, 0.05, uAge);
        float fadeOut = 1.0 - smoothstep(0.24, 1.0, uAge);
        gl_FragColor = vec4(col, clamp(density * fadeIn * fadeOut * 0.95, 0.0, 1.0));
      }
    `;

    // Volumetric FBM Dark Soot Smoke Column Shader with HDR orange base ember scattering
    this.smokePlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uTime;
      uniform float uSeed;
      uniform float uEmber;
      uniform float uDensity;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 drift = vec2(uSeed * 2.1 + uTime * 0.14, -uTime * 0.52 + uSeed);
        float n1 = fbm(p * 2.15 + drift);
        float n2 = fbm(p * 4.30 - drift * 0.85 + vec2(n1 * 1.15, n1 * 0.75));
        float cloud = n1 * 0.65 + n2 * 0.35;

        float edgeMask = 1.0 - smoothstep(0.24, 0.96, r + (0.50 - cloud) * 0.42);
        if (edgeMask <= 0.004) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.85, p.y + (n2 - 0.5) * 0.85, z));
        float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);

        float coolMix = smoothstep(0.12, 0.85, uAge);
        vec3 darkSoot = vec3(0.042, 0.042, 0.048);
        vec3 midAsh = vec3(0.18, 0.175, 0.175);
        vec3 litPlume = vec3(0.32, 0.31, 0.30);
        vec3 smokeCol = mix(darkSoot, mix(midAsh, litPlume, coolMix * 0.55), sunLit * 0.76 + (cloud - 0.35) * 0.35);

        float underLit = clamp(-p.y * 0.55 + 0.45, 0.0, 1.0);
        float thinScat = pow(max(0.0001, 1.0 - edgeMask * 0.52), 1.45) * (0.45 + cloud * 0.65);
        float emberFactor = clamp(uEmber * underLit * thinScat * 1.2, 0.0, 1.1);
        vec3 emberGlow = mix(vec3(1.05, 0.20, 0.02), vec3(2.10, 0.65, 0.09), clamp(emberFactor, 0.0, 1.0));
        vec3 finalCol = smokeCol + emberGlow * emberFactor;

        float fadeIn = smoothstep(0.0, 0.10, uAge);
        float fadeOut = 1.0 - smoothstep(0.52, 1.0, uAge);
        gl_FragColor = vec4(finalCol, clamp(edgeMask * fadeIn * fadeOut * uDensity, 0.0, 1.0));
      }
    `;

    // Volumetric White-Grey Tactical Smoke Screen Cloud Shader (obscuring bridge sightlines)
    this.tacticalSmokeFrag = `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uSeed;
      uniform float uOpacity;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 flow = vec2(uTime * 0.11 + uSeed, -uTime * 0.18 + uSeed * 0.6);
        float n1 = fbm(p * 2.2 + flow);
        float n2 = fbm(p * 4.4 - flow * 0.7 + vec2(n1));
        float cloud = n1 * 0.65 + n2 * 0.35;

        float mask = 1.0 - smoothstep(0.22, 0.96, r + (0.50 - cloud) * 0.44);
        if (mask <= 0.005) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.7, p.y + (n2 - 0.5) * 0.7, z));
        float lit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(vec3(0.38, 0.41, 0.44), vec3(0.84, 0.85, 0.83), lit * 0.78 + cloud * 0.22);
        gl_FragColor = vec4(col, clamp(mask * uOpacity, 0.0, 0.92));
      }
    `;

    // Volumetric Dust / Concrete Rubble Plume Shader
    this.dustPlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      uniform vec3 uColor;
      uniform float uOpacity;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float n = fbm(p * 2.5 + vec2(uSeed * 1.9, uAge * 0.7));
        float mask = 1.0 - smoothstep(0.18, 0.95, r + (0.48 - n) * 0.44);
        if (mask <= 0.004) discard;
        float lit = clamp((p.y * 0.35 + 0.65) * (0.75 + n * 0.45), 0.35, 1.2);
        float fadeIn = smoothstep(0.0, 0.07, uAge);
        float fadeOut = 1.0 - smoothstep(0.24, 1.0, uAge);
        gl_FragColor = vec4(uColor * lit, clamp(mask * fadeIn * fadeOut * uOpacity, 0.0, 1.0));
      }
    `;

    // Blinding HDR Flash & Muzzle Starburst Shader (RGB > 3.4 triggers crisp UnrealBloomPass halo)
    this.starburstFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x + 0.0001);
        float spikes = pow(max(0.0001, abs(cos(ang * 3.0 + uSeed))), 3.5) * 0.55
                     + pow(max(0.0001, abs(sin(ang * 5.0 - uSeed * 1.4))), 5.0) * 0.45;
        float core = 1.0 - smoothstep(0.0, 0.48, r);
        float rays = (1.0 - smoothstep(0.14, 0.96, r)) * spikes;
        float intensity = (core * 1.2 + rays * 0.88) * (1.0 - uAge);
        vec3 col = mix(vec3(2.25, 1.05, 0.22), vec3(3.60, 2.95, 1.85), clamp(core, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
      }
    `;

    // Ground Shockwave & Debris Dust Wave Ring Shaders
    this.shockVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    this.shockFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        float ang = atan(p.y, p.x + 0.0001);
        float ripple = (fbm(vec2(cos(ang) * 3.0 + uSeed, sin(ang) * 3.0)) - 0.5) * 0.07;
        float r = d + ripple;
        float outerFade = 1.0 - smoothstep(0.86, 1.0, r);
        float innerRing = smoothstep(0.66, 0.86, r) * outerFade;
        float hotEdge = smoothstep(0.80, 0.90, r) * outerFade;
        float lifeFade = 1.0 - smoothstep(0.05, 1.0, uAge);
        vec3 col = mix(vec3(1.35, 0.88, 0.44), vec3(0.76, 0.68, 0.58), uAge);
        col = mix(col, vec3(2.15, 1.65, 1.05), hotEdge * (1.0 - uAge));
        gl_FragColor = vec4(col, innerRing * lifeFade * 0.92);
      }
    `;
    this.dustRingFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        float ang = atan(p.y, p.x + 0.0001);
        float radialNoise = fbm(vec2(cos(ang) * 4.5 + uSeed, sin(ang) * 4.5 - uAge * 1.4));
        float streaks = sin(ang * 22.0 + uSeed + radialNoise * 3.0) * 0.5 + 0.5;
        float turb = radialNoise * 0.65 + streaks * 0.35;
        float outerBound = 0.97 - turb * 0.11;
        float innerBound = 0.30 + uAge * 0.28 - turb * 0.09;
        float band = smoothstep(innerBound, innerBound + 0.24, d) * (1.0 - smoothstep(outerBound - 0.18, outerBound, d));
        float fadeIn = smoothstep(0.0, 0.08, uAge);
        float fadeOut = 1.0 - smoothstep(0.28, 1.0, uAge);
        vec3 col = mix(vec3(0.22, 0.19, 0.17), vec3(0.58, 0.50, 0.40), smoothstep(0.42, 0.88, d) * 0.72 + turb * 0.28);
        col += vec3(2.05, 0.80, 0.18) * (1.0 - smoothstep(0.0, 0.30, uAge)) * (1.0 - smoothstep(0.32, 0.70, d)) * 0.52;
        gl_FragColor = vec4(col, clamp(band * (0.48 + turb * 0.52) * fadeIn * fadeOut * 0.84, 0.0, 1.0));
      }
    `;
  }

  _enforceVfxBudget(maxItems = 860) {
    while (this.vfxItems.length > maxItems) {
      const old = this.vfxItems.shift();
      this._disposeVfxItem(old);
    }
  }

  _disposeVfxItem(item) {
    if (!item) return;
    if (item.mesh) {
      this.vfxGroup.remove(item.mesh);
      if (!item.sharedGeo) item.mesh.geometry?.dispose();
    }
    if (item.mat && !item.sharedMat) item.mat.dispose();
  }

  _triggerBlastLight(worldPos, peakIntensity = 210, duration = 2.15) {
    // Pick inactive or faintest pooled blast light
    let chosen = this._blastLights[0];
    for (const slot of this._blastLights) {
      if (!slot.active) {
        chosen = slot;
        break;
      }
      if (slot.light.intensity < chosen.light.intensity) chosen = slot;
    }
    chosen.active = true;
    chosen.age = 0;
    chosen.duration = duration;
    chosen.peak = peakIntensity;
    chosen.basePos.copy(worldPos);
    chosen.light.position.set(worldPos.x, worldPos.y + 3.2, worldPos.z);
    chosen.light.intensity = peakIntensity;
    chosen.light.color.setHex(0xffc278);

    // Distance-attenuated concussive camera shake
    const camDist = Math.hypot(worldPos.x - this.camTarget.x, worldPos.z - this.camTarget.z);
    const atten = clamp(1 - camDist / 340, 0.12, 1.0);
    this.shakeIntensity = Math.min(1.65, Math.max(this.shakeIntensity, (peakIntensity / 190) * 0.78 * atten));
  }

  // Spawns full AAA detonation: blinding HDR flash, pulsing wall-bounce PointLight, volumetric FBM fireball,
  // ground shockwave & dust ring, tall ember-lit soot column, 64+ gravity-ricocheting HDR sparks & persistent crater
  spawnExplosion(x, z, scale = 1.0, opts = {}) {
    const baseY = Number.isFinite(opts.y) ? opts.y : getSurfaceY(x, z);
    const sc = clamp(scale, 0.55, 2.2);
    const pos = new THREE.Vector3(x, baseY + 0.5 * sc, z);
    const seed = Math.random() * 100.0;

    this._enforceVfxBudget(720);
    this._triggerBlastLight(new THREE.Vector3(x, baseY, z), 215 * sc, 2.1 * Math.sqrt(sc));

    // 1. Blinding HDR Starburst Flash (RGB > 3.4 blooms dramatically!)
    const flashMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.starburstFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: seed },
        uSize: { value: 4.8 * sc },
        uRot: { value: Math.random() * Math.PI * 2 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flash = new THREE.Mesh(this._vfxGeos.plane, flashMat);
    flash.position.set(x, baseY + 1.4 * sc, z);
    flash.renderOrder = 8;
    this.vfxGroup.add(flash);
    this.vfxItems.push({ kind: 'flash', mesh: flash, mat: flashMat, sharedGeo: true, sc, age: 0, maxAge: 0.17 });

    // 2. Multi-Lobe Volumetric FBM Fireball Plumes (zero polygon edges)
    const lobes = opts.isEra ? 3 : 5;
    for (let l = 0; l < lobes; l++) {
      const fireMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.firePlumeFrag,
        uniforms: {
          uTime: { value: l * 0.85 },
          uAge: { value: 0 },
          uSeed: { value: seed + l * 13.7 },
          uSize: { value: 3.6 * sc },
          uRot: { value: Math.random() * Math.PI * 2 }
        },
        transparent: true,
        depthWrite: false
      });
      const fb = new THREE.Mesh(this._vfxGeos.plane, fireMat);
      const offR = l === 0 ? 0 : (0.7 + Math.random() * 1.4) * sc;
      const offA = l * 2.39996 + seed;
      fb.position.set(x + Math.cos(offA) * offR, pos.y + l * 0.45 * sc, z + Math.sin(offA) * offR);
      fb.renderOrder = 7;
      this.vfxGroup.add(fb);
      this.vfxItems.push({
        kind: 'fireball',
        mesh: fb,
        mat: fireMat,
        sharedGeo: true,
        baseScale: (l === 0 ? 4.2 : 2.9 + Math.random() * 1.1) * sc,
        growScale: (l === 0 ? 8.2 : 6.2 + Math.random() * 1.8) * sc,
        riseSpeed: (3.6 + l * 0.65) * sc,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.7),
        age: -l * 0.024,
        maxAge: (opts.isEra ? 0.72 : 1.22) + Math.random() * 0.3
      });
    }

    // 3. Expanding GLSL Ground Shockwave Ring + Debris Dust Wave Ring
    const shockMat = new THREE.ShaderMaterial({
      vertexShader: this.shockVert,
      fragmentShader: this.shockFrag,
      uniforms: { uAge: { value: 0 }, uSeed: { value: seed } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const shock = new THREE.Mesh(this._vfxGeos.plane, shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.set(x, baseY + 0.25, z);
    this.vfxGroup.add(shock);
    this.vfxItems.push({ kind: 'shock', mesh: shock, mat: shockMat, sharedGeo: true, sc, age: 0, maxAge: 0.52 });

    const dustRingMat = new THREE.ShaderMaterial({
      vertexShader: this.shockVert,
      fragmentShader: this.dustRingFrag,
      uniforms: { uAge: { value: 0 }, uSeed: { value: seed + 7.1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const dustRing = new THREE.Mesh(this._vfxGeos.plane, dustRingMat);
    dustRing.rotation.x = -Math.PI / 2;
    dustRing.position.set(x, baseY + 0.18, z);
    this.vfxGroup.add(dustRing);
    this.vfxItems.push({ kind: 'dustRing', mesh: dustRing, mat: dustRingMat, sharedGeo: true, sc, age: 0, maxAge: 1.25 });

    // 4. Tall Billowing Dark Soot Smoke Column + Glowing Swirling Base Embers
    const smokeCount = opts.isEra ? 10 : 26;
    for (let i = 0; i < smokeCount; i++) {
      const frac = i / Math.max(1, smokeCount - 1);
      const smokeMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.smokePlumeFrag,
        uniforms: {
          uTime: { value: i * 0.55 },
          uAge: { value: 0 },
          uSeed: { value: seed + i * 7.13 },
          uSize: { value: 4.5 * sc },
          uRot: { value: Math.random() * Math.PI * 2 },
          uEmber: { value: i < 11 ? 1.05 : 0.42 },
          uDensity: { value: 0.78 + Math.random() * 0.15 }
        },
        transparent: true,
        depthWrite: false
      });
      const puff = new THREE.Mesh(this._vfxGeos.plane, smokeMat);
      const ang = i * 2.39996 + seed;
      const rad = (0.4 + Math.random() * 1.3) * sc;
      puff.position.set(x + Math.cos(ang) * rad, baseY + (0.8 + Math.random() * 1.2) * sc, z + Math.sin(ang) * rad);
      puff.renderOrder = 6;
      this.vfxGroup.add(puff);
      this.vfxItems.push({
        kind: 'smoke',
        mesh: puff,
        mat: smokeMat,
        sharedGeo: true,
        baseY,
        sc,
        initialEmber: i < 12 ? 1.1 - frac * 0.35 : 0.32,
        baseScale: (4.2 + Math.random() * 1.8) * sc,
        growScale: (8.8 + frac * 5.2) * sc,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.25 + Math.random() * 0.4),
        vel: new THREE.Vector3(
          Math.cos(ang) * 0.7 * sc,
          (6.8 + (1 - frac * 0.32) * 4.5 + Math.random() * 1.8) * sc,
          Math.sin(ang) * 0.7 * sc
        ),
        age: -i * 0.045,
        maxAge: (opts.isEra ? 2.2 : 4.4) + Math.random() * 1.6
      });
    }

    const emberCount = opts.isEra ? 14 : 26;
    for (let i = 0; i < emberCount; i++) {
      const emberMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? new THREE.Color(2.6, 1.45, 0.38) : new THREE.Color(2.1, 0.62, 0.1),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ember = new THREE.Mesh(this._vfxGeos.ember, emberMat);
      const theta = Math.random() * Math.PI * 2;
      const radius = (0.6 + Math.random() * 2.1) * sc;
      ember.position.set(x + Math.cos(theta) * radius, baseY + 0.7 * sc, z + Math.sin(theta) * radius);
      ember.scale.setScalar((0.8 + Math.random() * 1.1) * sc);
      this.vfxGroup.add(ember);
      this.vfxItems.push({
        kind: 'ember',
        mesh: ember,
        mat: emberMat,
        sharedGeo: true,
        centerX: x,
        centerZ: z,
        baseY,
        theta,
        omega: (Math.random() > 0.5 ? 1 : -1) * (2.4 + Math.random() * 3.2),
        radius,
        riseSpeed: (3.6 + Math.random() * 4.4) * sc,
        flickerPhase: Math.random() * Math.PI * 2,
        age: -Math.random() * 0.35,
        maxAge: 2.0 + Math.random() * 1.4
      });
    }

    // 5. 64+ Gravity-Bouncing Incandescent HDR Sparks (bounce cleanly off terrain & bridge deck!)
    const sparkCount = opts.isEra ? 46 : 66;
    for (let i = 0; i < sparkCount; i++) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.35 ? new THREE.Color(2.5, 1.35, 0.32) : new THREE.Color(3.2, 2.55, 1.15),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const spark = new THREE.Mesh(this._vfxGeos.spark, sparkMat);
      spark.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const spd = (8.5 + Math.random() * 22.0) * sc;
      const vy = (8.0 + Math.random() * 18.5) * sc;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, vy, Math.sin(ang) * spd);
      spark.lookAt(this._tmpA.copy(pos).add(vel));
      this.vfxGroup.add(spark);
      this.vfxItems.push({
        kind: 'spark',
        mesh: spark,
        mat: sparkMat,
        sharedGeo: true,
        baseY,
        vel,
        age: 0,
        maxAge: 0.9 + Math.random() * 1.0
      });
    }

    // 6. Persistent 3D Sculpted Normal-Mapped Scorched Blast Crater (deduplicated against state.craters)
    if (!opts.isEra && !isWaterSafe(x, z)) {
      let alreadyHasSimCrater = false;
      for (const grp of this._simCraterRecords.values()) {
        if (Math.hypot((grp.userData?.cx || 0) - x, (grp.userData?.cz || 0) - z) < 2.8) {
          alreadyHasSimCrater = true;
          break;
        }
      }
      if (!alreadyHasSimCrater) {
        const cr = (2.6 + Math.random() * 1.1) * sc;
        const craterGrp = this._create3DCraterMesh(x, z, cr);
        this.destructibleGroup.add(craterGrp);
        this._craterItems.push({ mesh: craterGrp, cx: x, cz: z });
        if (this._craterItems.length > 72) {
          const oldest = this._craterItems.shift();
          this.destructibleGroup.remove(oldest.mesh);
          oldest.mesh.userData?.bowlGeo?.dispose();
        }
      }
    }

    // Extra structural masonry dust cloud when a building collapses into rubble!
    if (opts.isBuildingCollapse) {
      for (let d = 0; d < 24; d++) {
        const ang = (d / 24) * Math.PI * 2;
        const spd = 6 + Math.random() * 9;
        const dustMat = new THREE.ShaderMaterial({
          vertexShader: this.billboardVert,
          fragmentShader: this.dustPlumeFrag,
          uniforms: {
            uAge: { value: 0 },
            uSeed: { value: seed + d * 4.1 },
            uSize: { value: 7.5 },
            uRot: { value: Math.random() * Math.PI * 2 },
            uColor: { value: new THREE.Color(d % 2 === 0 ? 0x7c7264 : 0x5c554c) },
            uOpacity: { value: 0.82 }
          },
          transparent: true,
          depthWrite: false
        });
        const puff = new THREE.Mesh(this._vfxGeos.plane, dustMat);
        puff.position.set(x + Math.cos(ang) * 3.5, baseY + 1.5 + (d % 4) * 1.8, z + Math.sin(ang) * 3.5);
        puff.renderOrder = 6;
        this.vfxGroup.add(puff);
        this.vfxItems.push({
          kind: 'groundDust',
          mesh: puff,
          mat: dustMat,
          sharedGeo: true,
          vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.5, Math.sin(ang) * spd),
          baseScale: 6.5 + Math.random() * 3.5,
          rotSpeed: (Math.random() > 0.5 ? 1 : -1) * 0.45,
          age: 0,
          maxAge: 3.4 + Math.random() * 1.4
        });
      }
    }
  }

  _spawnMuzzleStarburst(x, y, z, size = 1.2, lightIntensity = 30) {
    this.muzzleLight.position.set(x, y, z);
    this.muzzleLight.intensity = Math.max(this.muzzleLight.intensity, lightIntensity);

    const mfMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.starburstFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: Math.random() * 60 },
        uSize: { value: size },
        uRot: { value: Math.random() * Math.PI * 2 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mf = new THREE.Mesh(this._vfxGeos.plane, mfMat);
    mf.position.set(x, y, z);
    mf.renderOrder = 8;
    this.vfxGroup.add(mf);
    this.vfxItems.push({
      kind: 'muzzleFlash',
      mesh: mf,
      mat: mfMat,
      sharedGeo: true,
      baseSize: size,
      age: 0,
      maxAge: size > 3 ? 0.11 : 0.065
    });
  }

  // Spawns glowing additive HDR ballistic tracer streak + muzzle flash + impact sparks/dust
  spawnTracer(fromX, fromZ, toX, toZ, opts = {}) {
    this._enforceVfxBudget(860);
    const startY = Number.isFinite(opts.fromY) ? opts.fromY : getSurfaceY(fromX, fromZ) + 1.35;
    const endY = Number.isFinite(opts.toY) ? opts.toY : getSurfaceY(toX, toZ) + 0.95;

    const start = new THREE.Vector3(fromX, startY, fromZ);
    const end = new THREE.Vector3(toX, endY, toZ);
    const dir = new THREE.Vector3().subVectors(end, start);
    const dist = dir.length();
    if (dist < 0.5) return;
    dir.divideScalar(dist);

    const isCannon = Boolean(opts.isCannon);
    const isAuto = Boolean(opts.isAuto);
    const pal = factionPalette(opts.faction || 'orelia');

    if (!opts.skipMuzzleFlash) {
      this._spawnMuzzleStarburst(
        start.x,
        start.y,
        start.z,
        isCannon ? 3.8 : isAuto ? 2.1 : 1.15,
        isCannon ? 95 : isAuto ? 48 : 26
      );
    }

    // Glowing HDR ballistic tracer bolt
    const tracerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.tracerR, pal.tracerG, pal.tracerB),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const geo = isCannon ? this._vfxGeos.cannonTracer : this._vfxGeos.tracer;
    const bolt = new THREE.Mesh(geo, tracerMat);
    bolt.position.copy(start);
    bolt.lookAt(end);
    this.vfxGroup.add(bolt);

    const speed = isCannon ? 340 : isAuto ? 260 : 215;
    this.vfxItems.push({
      kind: 'tracer',
      mesh: bolt,
      mat: tracerMat,
      sharedGeo: true,
      start,
      end,
      dir,
      flightDist: dist,
      speed,
      isMetal: Boolean(opts.isMetal || isAuto || isCannon),
      age: 0,
      maxAge: Math.min(1.6, dist / speed + 0.08)
    });
  }

  // Spawns guided ATGM flight with backblast puff & curling smoke contrail ribbon
  spawnAtgmFlight(fromX, fromZ, toX, toZ) {
    this._enforceVfxBudget(860);
    const sy = getSurfaceY(fromX, fromZ) + 1.45;
    const ey = getSurfaceY(toX, toZ) + 1.35;
    const start = new THREE.Vector3(fromX, sy, fromZ);
    const end = new THREE.Vector3(toX, ey, toZ);
    const dir = new THREE.Vector3().subVectors(end, start);
    const dist = Math.max(1, dir.length());
    dir.divideScalar(dist);

    // Launcher backblast dust puff
    this._spawnContrailPuff(start.clone().addScaledVector(dir, -1.5), 3.6);

    const flareMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.3, 1.55, 0.4),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const missile = new THREE.Mesh(this._vfxGeos.cannonTracer, flareMat);
    missile.scale.set(0.7, 0.7, 0.45);
    missile.position.copy(start);
    missile.lookAt(end);
    this.vfxGroup.add(missile);

    const speed = 95;
    this.vfxItems.push({
      kind: 'atgm',
      mesh: missile,
      mat: flareMat,
      sharedGeo: true,
      start,
      dir,
      flightDist: dist,
      speed,
      lastTrailDist: 0,
      age: 0,
      maxAge: Math.min(3.5, dist / speed + 0.05)
    });
  }

  _spawnContrailPuff(pos, size = 2.2) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.dustPlumeFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: Math.random() * 90 },
        uSize: { value: size },
        uRot: { value: Math.random() * Math.PI * 2 },
        uColor: { value: new THREE.Color(0xc8cdd2) },
        uOpacity: { value: 0.58 }
      },
      transparent: true,
      depthWrite: false
    });
    const puff = new THREE.Mesh(this._vfxGeos.plane, mat);
    puff.position.copy(pos);
    puff.renderOrder = 5;
    this.vfxGroup.add(puff);
    this.vfxItems.push({
      kind: 'impactDust',
      mesh: puff,
      mat,
      sharedGeo: true,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.7, (Math.random() - 0.5) * 0.8),
      baseScale: size,
      rotSpeed: (Math.random() - 0.5) * 0.9,
      age: 0,
      maxAge: 1.45
    });
  }

  spawnRicochet(x, z, yOffset = 1.4) {
    this._enforceVfxBudget(860);
    const baseY = getSurfaceY(x, z);
    const pos = new THREE.Vector3(x, baseY + yOffset, z);

    // Metallic flash + 26 upward-deflecting HDR sparks + spinning ricochet tracer bolt
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? new THREE.Color(3.2, 2.6, 1.3) : new THREE.Color(2.6, 1.5, 0.35),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Mesh(this._vfxGeos.spark, mat);
      sp.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * 16;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 6 + Math.random() * 14, Math.sin(ang) * spd);
      sp.lookAt(this._tmpA.copy(pos).add(vel));
      this.vfxGroup.add(sp);
      this.vfxItems.push({ kind: 'spark', mesh: sp, mat, sharedGeo: true, baseY, vel, age: 0, maxAge: 0.55 + Math.random() * 0.45 });
    }
    this._spawnContrailPuff(pos, 1.8);
  }

  consumeEvents(events) {
    if (this._disposed || !Array.isArray(events) || events.length === 0) return;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || typeof ev !== 'object') continue;
      if (this._consumedEvents.has(ev)) continue;
      this._consumedEvents.add(ev);

      const type = String(ev.type || ev.kind || '').toUpperCase();
      const x = ev.x ?? ev.toX ?? ev.targetX ?? ev.fromX ?? 0;
      const z = ev.z ?? ev.toZ ?? ev.targetZ ?? ev.fromZ ?? 0;

      switch (type) {
        case 'EXPLOSION': {
          const rad = ev.radius || ev.scale || 9;
          this.spawnExplosion(x, z, clamp(rad / 9.5, 0.65, 1.85), { y: ev.y });
          break;
        }
        case 'ERA_BLAST':
          this.spawnExplosion(x, z, 0.72, { y: (ev.y ?? getSurfaceY(x, z)) + 1.2, isEra: true });
          break;
        case 'BUILDING_RUBBLED':
          this.spawnExplosion(x, z, 1.65, { isBuildingCollapse: true });
          break;
        case 'RICOCHET':
          this.spawnRicochet(x, z);
          break;
        case 'ATGM_LAUNCH': {
          const lx = ev.fromX ?? x;
          const lz = ev.fromZ ?? z;
          const ly = ev.fromY ?? getSurfaceY(lx, lz) + 1.45;
          this._spawnMuzzleStarburst(lx, ly, lz, 2.8, 65);
          this._spawnContrailPuff(new THREE.Vector3(lx, ly, lz), 3.6);
          if (!ev.projectileId && Number.isFinite(ev.fromX) && Number.isFinite(ev.toX)) {
            this.spawnAtgmFlight(ev.fromX, ev.fromZ, ev.toX, ev.toZ);
          }
          break;
        }
        case 'SMOKE_POP':
          this._spawnContrailPuff(new THREE.Vector3(x, getSurfaceY(x, z) + 1.6, z), 6.5);
          break;
        case 'MUZZLE_FLASH': {
          const mx = ev.x ?? ev.fromX ?? 0;
          const mz = ev.z ?? ev.fromZ ?? 0;
          const my = ev.y ?? ev.fromY ?? getSurfaceY(mx, mz) + 1.35;
          const w = String(ev.weapon || ev.weaponKind || '').toLowerCase();
          const isCannon = w.includes('125') || w.includes('cannon') || w.includes('thermo');
          const isAuto = w.includes('30mm') || w.includes('auto');
          this._spawnMuzzleStarburst(
            mx,
            my,
            mz,
            isCannon ? 3.8 : isAuto ? 2.1 : 1.15,
            isCannon ? 95 : isAuto ? 48 : 26
          );
          break;
        }
        case 'TRACER':
        case 'GUNFIRE': {
          const fx = ev.fromX ?? ev.x ?? 0;
          const fz = ev.fromZ ?? ev.z ?? 0;
          const tx = ev.toX ?? ev.targetX ?? fx + Math.sin(ev.yaw || 0) * 35;
          const tz = ev.toZ ?? ev.targetZ ?? fz + Math.cos(ev.yaw || 0) * 35;
          const w = String(ev.weapon || ev.weaponKind || ev.caliber || '').toLowerCase();
          this.spawnTracer(fx, fz, tx, tz, {
            fromY: ev.fromY,
            toY: ev.toY,
            faction: ev.faction,
            skipMuzzleFlash: type === 'TRACER',
            isCannon: w.includes('125') || w.includes('cannon') || w.includes('tank'),
            isAuto: w.includes('30mm') || w.includes('auto') || w.includes('btr') || w.includes('ifv')
          });
          break;
        }
        default:
          break;
      }
    }
  }

  // ============================================================================
  // FOG-OF-WAR LOS TEXTURE UPDATE (~10 Hz)
  // ============================================================================

  _updateFogOfWarTexture() {
    const state = this._latestState;
    if (!state || !Array.isArray(state.units)) return;

    const bounds = getMapBounds();
    const W = this._fowW;
    const H = this._fowH;
    const data = this._fowData;

    // Collect friendly observers
    const observers = [];
    for (const u of state.units) {
      if (!u || u.alive === false || u.faction !== this.playerFaction || u.category === 'support') continue;
      const range = u.modelKey === 'officer_drone' || u.hasDrone ? 265 : u.spotRange || 195;
      observers.push({ x: u.x, z: u.z, rSq: range * range, innerSq: (range * 0.72) ** 2 });
    }

    if (observers.length === 0) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 210;
        data[i + 1] = 210;
        data[i + 2] = 210;
        data[i + 3] = 255;
      }
      this._fowTexture.needsUpdate = true;
      return;
    }

    for (let gy = 0; gy < H; gy++) {
      const wz = bounds.minZ + ((gy + 0.5) / H) * bounds.depth;
      const rowOff = gy * W;
      for (let gx = 0; gx < W; gx++) {
        const wx = bounds.minX + ((gx + 0.5) / W) * bounds.width;
        let vis = 85;
        for (let o = 0; o < observers.length; o++) {
          const obs = observers[o];
          const dx = wx - obs.x;
          const dz = wz - obs.z;
          const dSq = dx * dx + dz * dz;
          if (dSq <= obs.innerSq) {
            vis = 255;
            break;
          } else if (dSq <= obs.rSq) {
            const t = 1 - (dSq - obs.innerSq) / (obs.rSq - obs.innerSq);
            const cand = Math.round(85 + t * 170);
            if (cand > vis) vis = cand;
          }
        }
        // Smooth temporal blend so FoW glides gently as recon drones & tanks advance
        const idx4 = (rowOff + gx) * 4;
        const nextVal = (data[idx4] * 3 + vis * 5) >> 3;
        data[idx4] = nextVal;
        data[idx4 + 1] = nextVal;
        data[idx4 + 2] = nextVal;
        data[idx4 + 3] = 255;
      }
    }
    this._fowTexture.needsUpdate = true;
  }

  // ============================================================================
  // PROJECTED 2D HUD OVERLAY CANVAS (UNIT IFF PLATES, VL TAGS & SELECTION BOX)
  // ============================================================================

  _mountHudOverlayCanvas() {
    if (typeof document === 'undefined') return;
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.className = 'battle-hud-overlay-canvas';
    Object.assign(this.hudCanvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '2',
      display: 'block'
    });
    this.hudCtx = this.hudCanvas.getContext('2d');

    const attach = () => {
      if (this._disposed || !this.canvas.parentElement) return;
      const parent = this.canvas.parentElement;
      const pos = typeof getComputedStyle === 'function' ? getComputedStyle(parent).position : 'relative';
      if (pos === 'static') parent.style.position = 'relative';
      if (this.hudCanvas.parentElement !== parent) {
        parent.appendChild(this.hudCanvas);
      }
    };
    attach();
    if (!this.hudCanvas.parentElement && typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(attach);
    }
  }

  worldToScreen(wx, wy, wz) {
    this._tmpProj.set(wx, wy, wz).project(this.activeCamera);
    const visible = this._tmpProj.z >= -1 && this._tmpProj.z <= 1;
    return {
      x: (this._tmpProj.x * 0.5 + 0.5) * (this._viewW || 960),
      y: (0.5 - this._tmpProj.y * 0.5) * (this._viewH || 600),
      z: this._tmpProj.z,
      visible
    };
  }

  _renderHudOverlay() {
    const ctx = this.hudCtx;
    if (!ctx || !this.hudCanvas) return;
    const W = this._viewW || 960;
    const H = this._viewH || 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    this.activeCamera.updateMatrixWorld();

    // 1. Victory Location floating tactical badges
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    for (const vl of this._vlRecords.values()) {
      const scr = this.worldToScreen(vl.x, vl.y + 8.6, vl.z);
      if (!scr.visible || scr.x < -80 || scr.x > W + 80 || scr.y < -40 || scr.y > H + 40) continue;

      const label = `VL${vl.index + 1} · ${vl.name.toUpperCase()}`;
      const tw = ctx.measureText(label).width;
      const bw = tw + 16;
      const bh = 18;
      const bx = Math.round(scr.x - bw * 0.5);
      const by = Math.round(scr.y - bh * 0.5);

      ctx.fillStyle = 'rgba(14, 18, 22, 0.82)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle =
        vl.owner === 'orelia'
          ? '#f2bf30'
          : vl.owner === 'severia'
            ? '#e04242'
            : vl.contested
              ? '#ff9442'
              : 'rgba(175, 190, 208, 0.65)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#e8eef5';
      ctx.fillText(label, bx + 8, by + 12.5);
    }

    // 2. Unit Tactical HUD Plates (IFF bar, short name, morale state pill, suppression bar, alive/ERA pips)
    const compact = this.camHeight > 165;
    for (const rec of this._unitRecords.values()) {
      if (!rec.root.visible || rec.isDead || !rec.unitData) continue;
      const u = rec.unitData;
      const yOff = rec.isVehicle ? 3.8 : rec.modelKey === 'officer_drone' ? 3.4 : 2.65;
      const scr = this.worldToScreen(rec.root.position.x, rec.root.position.y + yOff, rec.root.position.z);
      if (!scr.visible || scr.x < -90 || scr.x > W + 90 || scr.y < -40 || scr.y > H + 40) continue;

      const pal = factionPalette(u.faction);
      const isSel = rec.selected;
      const shortName = String(u.shortName || u.name || u.typeId || 'UNIT')
        .replace(/^(OTF|SGA)\s+/i, '')
        .slice(0, 14)
        .toUpperCase();
      const morale = String(u.moraleState || 'Stable').toUpperCase();
      const supp = clamp((u.suppression ?? 0) / 100, 0, 1);

      const pw = compact && !isSel ? 82 : 112;
      const ph = compact && !isSel ? 20 : 30;
      const px = Math.round(scr.x - pw * 0.5);
      const py = Math.round(scr.y - ph);

      // Plate background + IFF left accent bar
      ctx.fillStyle = isSel ? 'rgba(18, 24, 30, 0.94)' : 'rgba(14, 17, 21, 0.80)';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = pal.css;
      ctx.fillRect(px, py, 3.5, ph);

      ctx.strokeStyle = isSel ? '#ffffff' : pal.css;
      ctx.lineWidth = isSel ? 1.5 : 0.85;
      ctx.strokeRect(px, py, pw, ph);

      // Unit callsign
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#f2f5f8';
      ctx.fillText(shortName, px + 7, py + 11);

      if (!compact || isSel) {
        // Morale badge pill
        const mCol =
          morale.startsWith('ROUT') || morale.startsWith('PANIC')
            ? '#ff4d4d'
            : morale.startsWith('PIN') || morale.startsWith('COWER')
              ? '#f5b82e'
              : '#42e884';
        ctx.fillStyle = mCol;
        ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tag = u.holdFire ? 'AMBUSH' : morale.slice(0, 6);
        ctx.fillText(tag, px + 7, py + 22);

        // Alive soldier pips or vehicle HP/ERA pips on right side
        if (rec.isVehicle) {
          const hpFrac = clamp((u.hp ?? 100) / Math.max(1, u.maxHp ?? 100), 0, 1);
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(px + 54, py + 16, 50, 4);
          ctx.fillStyle = hpFrac > 0.5 ? '#48e884' : hpFrac > 0.25 ? '#f5b82e' : '#ff4d4d';
          ctx.fillRect(px + 54, py + 16, Math.round(50 * hpFrac), 4);
        } else {
          const soldiers = Array.isArray(u.soldiers) ? u.soldiers : [];
          const total = Math.min(8, soldiers.length || 6);
          const alive = soldiers.length ? soldiers.filter((s) => s.alive !== false).length : total;
          for (let p = 0; p < total; p++) {
            ctx.fillStyle = p < alive ? pal.css : 'rgba(255,255,255,0.18)';
            ctx.fillRect(px + 54 + p * 6.2, py + 16, 4.5, 5);
          }
        }

        // Bottom suppression micro-bar
        if (supp > 0.03) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
          ctx.fillRect(px + 4, py + ph - 3, pw - 5, 2.2);
          ctx.fillStyle = supp > 0.65 ? '#ff4a3d' : '#f5b82e';
          ctx.fillRect(px + 4, py + ph - 3, Math.round((pw - 5) * supp), 2.2);
        }
      }
    }

    // 3. Right-Click-Drag Tactical Facing & Cover Readout Tag
    if (this._rightDrag) {
      const rd = this._rightDrag;
      const scr = this.worldToScreen(rd.anchorX, getSurfaceY(rd.anchorX, rd.anchorZ) + 1.5, rd.anchorZ);
      if (scr.visible) {
        const highCount = (rd.coverSpots || []).filter((s) => (s.coverQuality || s.quality) === 'high').length;
        const medCount = (rd.coverSpots || []).filter((s) => (s.coverQuality || s.quality) === 'medium').length;
        const deg = Math.round(((THREE.MathUtils.radToDeg(rd.facingYaw) % 360) + 360) % 360);
        const txt = rd.buildingId
          ? 'GARRISON BUILDING'
          : highCount > 0
            ? `COVER: HIGH (${highCount}) · HDG ${deg}°`
            : medCount > 0
              ? `COVER: MEDIUM (${medCount}) · HDG ${deg}°`
              : `OPEN GROUND · HDG ${deg}°`;
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw = ctx.measureText(txt).width + 16;
        ctx.fillStyle = 'rgba(12, 18, 16, 0.88)';
        ctx.fillRect(scr.x - tw * 0.5, scr.y - 28, tw, 19);
        ctx.strokeStyle = highCount > 0 || rd.buildingId ? '#32f084' : medCount > 0 ? '#f5b82e' : '#e07a48';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(scr.x - tw * 0.5, scr.y - 28, tw, 19);
        ctx.fillStyle = '#eef6f0';
        ctx.fillText(txt, scr.x - tw * 0.5 + 8, scr.y - 15);
      }
    }

    // 4. Left-Click & Drag Tactical Box-Selection Marquee
    if (this._leftDrag && this._leftDrag.active) {
      const ld = this._leftDrag;
      const x = Math.min(ld.startX, ld.curX);
      const y = Math.min(ld.startY, ld.curY);
      const w = Math.abs(ld.curX - ld.startX);
      const h = Math.abs(ld.curY - ld.startY);
      ctx.fillStyle = 'rgba(242, 191, 48, 0.14)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(246, 204, 72, 0.92)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
    }

    ctx.restore();
  }

  // ============================================================================
  // MODERN RTT CAMERA CONTROLS, BOX-SELECTION & RIGHT-CLICK-DRAG ORDERS
  // ============================================================================

  _bindInputEvents() {
    this._onContextMenu = (e) => e.preventDefault();

    this._onPointerDown = (e) => {
      this.canvas.focus?.();
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      // Middle-mouse OR Alt+Left-Drag camera pan
      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        e.preventDefault();
        this._panDrag = { lastX: e.clientX, lastY: e.clientY };
        this.canvas.setPointerCapture?.(e.pointerId);
        return;
      }

      // Left-button: targeting click OR single/box unit selection
      if (e.button === 0) {
        if (this.targetingMode) {
          const hit = this.screenToWorld(e.clientX, e.clientY);
          const pickedUnit = this._pickUnitAtScreen(lx, ly, false);
          const pickedBldg = this._pickBuildingAtWorld(hit.x, hit.z);
          this.callbacks.onWorldClick?.({
            x: hit.x,
            y: hit.y,
            z: hit.z,
            targetingMode: this.targetingMode,
            targetUnitId: pickedUnit?.id || null,
            buildingId: pickedBldg?.id || null,
            targetBuildingId: pickedBldg?.id || null,
            shiftKey: e.shiftKey
          });
          return;
        }

        this._leftDrag = {
          pointerId: e.pointerId,
          startX: lx,
          startY: ly,
          curX: lx,
          curY: ly,
          active: false,
          shiftKey: e.shiftKey
        };
        this.canvas.setPointerCapture?.(e.pointerId);
        return;
      }

      // Right-button: cancel targeting mode OR begin Right-Click-Drag Cover & Armor Facing Preview!
      if (e.button === 2) {
        e.preventDefault();
        if (this.targetingMode) {
          this.callbacks.onRightClickOrder?.({
            x: this._hoverWorld.x,
            z: this._hoverWorld.z,
            cancelTargeting: true
          });
          return;
        }

        const hit = this.screenToWorld(e.clientX, e.clientY);
        const enemyUnit = this._pickUnitAtScreen(lx, ly, true);
        const bldg = this._pickBuildingAtWorld(hit.x, hit.z);
        const defaultYaw = this._computeDefaultOrderYaw(hit.x, hit.z);
        const selCount = Math.max(1, this._getSelectedSoldierOrUnitCount());

        this._rightDrag = {
          pointerId: e.pointerId,
          anchorX: hit.x,
          anchorY: hit.y,
          anchorZ: hit.z,
          curX: hit.x,
          curZ: hit.z,
          facingYaw: defaultYaw,
          targetUnitId: enemyUnit?.id || null,
          buildingId: bldg?.id || null,
          coverSpots: this._computeCoverSpots(hit.x, hit.z, defaultYaw, selCount),
          dragged: false,
          shiftKey: e.shiftKey
        };
        this._updateRightDragGizmos();
        this.canvas.setPointerCapture?.(e.pointerId);
      }
    };

    this._onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      if (this._panDrag) {
        const dx = e.clientX - this._panDrag.lastX;
        const dy = e.clientY - this._panDrag.lastY;
        this._panDrag.lastX = e.clientX;
        this._panDrag.lastY = e.clientY;
        const metersPerPx = (this.camHeight * 1.15) / Math.max(240, this._viewH || 600);
        this._nudgeCameraTarget(-dx * metersPerPx, -dy * metersPerPx);
        return;
      }

      if (this._leftDrag) {
        this._leftDrag.curX = lx;
        this._leftDrag.curY = ly;
        const distSq = (lx - this._leftDrag.startX) ** 2 + (ly - this._leftDrag.startY) ** 2;
        if (distSq >= 49) this._leftDrag.active = true;
        return;
      }

      if (this._rightDrag) {
        const hit = this.screenToWorld(e.clientX, e.clientY);
        this._rightDrag.curX = hit.x;
        this._rightDrag.curZ = hit.z;
        const vx = hit.x - this._rightDrag.anchorX;
        const vz = hit.z - this._rightDrag.anchorZ;
        if (vx * vx + vz * vz > 6.25) {
          this._rightDrag.dragged = true;
          this._rightDrag.facingYaw = Math.atan2(vx, vz);
          const selCount = Math.max(1, this._getSelectedSoldierOrUnitCount());
          this._rightDrag.coverSpots = this._computeCoverSpots(
            this._rightDrag.anchorX,
            this._rightDrag.anchorZ,
            this._rightDrag.facingYaw,
            selCount
          );
        }
        this._updateRightDragGizmos();
        return;
      }

      // Passive battlefield hover update
      const hit = this.screenToWorld(e.clientX, e.clientY);
      const hoverUnit = this._pickUnitAtScreen(lx, ly, false);
      const hoverBldg = this._pickBuildingAtWorld(hit.x, hit.z);
      this._hoverWorld = {
        x: hit.x,
        y: hit.y,
        z: hit.z,
        terrainType: getTerrainKind(hit.x, hit.z),
        elevation: hit.y,
        hoverUnitId: hoverUnit?.id || null,
        buildingId: hoverBldg?.id || null
      };
      this._updateTargetingGizmo();
      this.callbacks.onHoverWorld?.(this._hoverWorld);
    };

    this._onPointerUp = (e) => {
      this.canvas.releasePointerCapture?.(e.pointerId);
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      if (this._panDrag && (e.button === 1 || e.button === 0)) {
        this._panDrag = null;
        return;
      }

      if (this._leftDrag && e.button === 0) {
        const ld = this._leftDrag;
        this._leftDrag = null;

        if (ld.active) {
          // Box-select units inside screen marquee
          const minX = Math.min(ld.startX, ld.curX);
          const maxX = Math.max(ld.startX, ld.curX);
          const minY = Math.min(ld.startY, ld.curY);
          const maxY = Math.max(ld.startY, ld.curY);
          const ownHits = [];
          const anyHits = [];

          for (const rec of this._unitRecords.values()) {
            if (!rec.root.visible || rec.isDead || !rec.unitData) continue;
            const scr = this.worldToScreen(rec.root.position.x, rec.root.position.y + 1.0, rec.root.position.z);
            if (scr.visible && scr.x >= minX && scr.x <= maxX && scr.y >= minY && scr.y <= maxY) {
              anyHits.push(rec.id);
              if (rec.faction === this.playerFaction) ownHits.push(rec.id);
            }
          }
          const chosen = ownHits.length > 0 ? ownHits : anyHits;
          this.callbacks.onSelectUnits?.(chosen, {
            additive: e.shiftKey || ld.shiftKey,
            toggle: false,
            box: true
          });
        } else {
          // Single unit click
          const picked = this._pickUnitAtScreen(lx, ly, false);
          if (picked) {
            this.callbacks.onSelectUnits?.([picked.id], {
              additive: e.shiftKey || ld.shiftKey,
              toggle: e.shiftKey || ld.shiftKey,
              box: false
            });
          } else if (!e.shiftKey && !ld.shiftKey) {
            this.callbacks.onSelectUnits?.([], { additive: false, toggle: false, box: false });
          }
        }
        return;
      }

      if (this._rightDrag && e.button === 2) {
        const rd = this._rightDrag;
        this._rightDrag = null;
        this._updateRightDragGizmos();

        this.callbacks.onRightClickOrder?.({
          x: rd.anchorX,
          y: rd.anchorY,
          z: rd.anchorZ,
          facingYaw: rd.dragged ? rd.facingYaw : undefined,
          targetUnitId: rd.targetUnitId,
          buildingId: rd.buildingId,
          targetBuildingId: rd.buildingId,
          coverSpots: rd.coverSpots,
          queue: Boolean(e.shiftKey || rd.shiftKey),
          wasDragged: rd.dragged
        });
      }
    };

    // Double-Click selects all visible friendly units of the same type on screen!
    this._onDblClick = (e) => {
      if (this.targetingMode) return;
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const picked = this._pickUnitAtScreen(lx, ly, false);
      if (!picked || !picked.unitData) return;

      const targetType = picked.unitData.typeId || picked.modelKey;
      const targetFac = picked.faction;
      const W = this._viewW || 960;
      const H = this._viewH || 600;
      const sameTypeIds = [];

      for (const rec of this._unitRecords.values()) {
        if (!rec.root.visible || rec.isDead || rec.faction !== targetFac || !rec.unitData) continue;
        const t = rec.unitData.typeId || rec.modelKey;
        if (t !== targetType) continue;
        const scr = this.worldToScreen(rec.root.position.x, rec.root.position.y + 1.0, rec.root.position.z);
        if (scr.visible && scr.x >= 0 && scr.x <= W && scr.y >= 0 && scr.y <= H) {
          sameTypeIds.push(rec.id);
        }
      }
      if (sameTypeIds.length > 0) {
        this.callbacks.onSelectUnits?.(sameTypeIds, {
          additive: e.shiftKey,
          toggle: false,
          doubleClick: true
        });
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.13 : 1 / 1.13;
      this._desiredCamHeight = clamp(this._desiredCamHeight * factor, 28, 240);
    };

    this._onKeyDown = (e) => {
      if (e.defaultPrevented) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      // Plain WASD (without Shift/Ctrl/Alt so tactical Shift+WASD hotkeys never pan!) + Arrow keys
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
        this._keys.add(k);
      } else if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (k === 'w' || k === 'a' || k === 's' || k === 'd')) {
        this._keys.add(k);
      }
    };

    this._onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      this._keys.delete(k);
      if (e.key === 'Shift') {
        ['w', 'a', 's', 'd'].forEach((wk) => this._keys.delete(wk));
      }
    };

    this._onBlur = () => {
      this._keys.clear();
      this._panDrag = null;
    };

    this.canvas.addEventListener('contextmenu', this._onContextMenu);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('dblclick', this._onDblClick);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this._ndc.set(((clientX - rect.left) / w) * 2 - 1, -((clientY - rect.top) / h) * 2 + 1);
    this._raycaster.setFromCamera(this._ndc, this.activeCamera);

    // Iterative ray-heightfield refinement lands accurately on NE +16m Pine Ridge & +4.5m Bridge Deck!
    const hit = new THREE.Vector3();
    this._groundPlane.constant = -this.camTarget.y;
    if (!this._raycaster.ray.intersectPlane(this._groundPlane, hit)) {
      return { x: this.camTarget.x, y: this.camTarget.y, z: this.camTarget.z };
    }
    for (let iter = 0; iter < 3; iter++) {
      const surfY = getSurfaceY(hit.x, hit.z);
      this._groundPlane.constant = -surfY;
      this._raycaster.ray.intersectPlane(this._groundPlane, hit);
    }

    const bounds = getMapBounds();
    const cx = clamp(hit.x, bounds.minX + 4, bounds.maxX - 4);
    const cz = clamp(hit.z, bounds.minZ + 4, bounds.maxZ - 4);
    return { x: cx, y: getSurfaceY(cx, cz), z: cz };
  }

  _pickUnitAtScreen(localX, localY, enemiesOnly = false) {
    let best = null;
    let bestDistSq = 28 * 28;

    for (const rec of this._unitRecords.values()) {
      if (!rec.root.visible || rec.isDead || !rec.unitData) continue;
      if (enemiesOnly && rec.faction === this.playerFaction) continue;
      const scr = this.worldToScreen(rec.root.position.x, rec.root.position.y + 1.2, rec.root.position.z);
      if (!scr.visible) continue;
      const dSq = (scr.x - localX) ** 2 + (scr.y - localY) ** 2;
      // Slightly prioritize friendly units on close overlaps when selecting
      const bias = !enemiesOnly && rec.faction === this.playerFaction ? 0.85 : 1.0;
      if (dSq * bias < bestDistSq) {
        bestDistSq = dSq * bias;
        best = rec;
      }
    }
    return best;
  }

  _pickBuildingAtWorld(wx, wz) {
    const buildings = this._latestState?.buildings || MapData.INITIAL_BUILDINGS || [];
    for (const b of buildings) {
      if (b.garrisonable === false || b.state === 'rubbled' || b.rubbled) continue;
      const hw = (b.width || 20) * 0.5 + 1.5;
      const hd = (b.depth || 14) * 0.5 + 1.5;
      if (Math.abs(wx - b.x) <= hw && Math.abs(wz - b.z) <= hd) {
        return b;
      }
    }
    return null;
  }

  _computeDefaultOrderYaw(destX, destZ) {
    let sumX = 0;
    let sumZ = 0;
    let count = 0;
    for (const id of this.selectedUnitIds) {
      const rec = this._unitRecords.get(id);
      if (rec && !rec.isDead) {
        sumX += rec.root.position.x;
        sumZ += rec.root.position.z;
        count++;
      }
    }
    if (count === 0) return this.playerFaction === 'orelia' ? Math.PI : 0;
    const dx = destX - sumX / count;
    const dz = destZ - sumZ / count;
    if (dx * dx + dz * dz < 1.0) return this.playerFaction === 'orelia' ? Math.PI : 0;
    return Math.atan2(dx, dz);
  }

  _getSelectedSoldierOrUnitCount() {
    let total = 0;
    for (const id of this.selectedUnitIds) {
      const rec = this._unitRecords.get(id);
      if (!rec || rec.isDead) continue;
      if (rec.isVehicle) total += 1;
      else {
        const alive = (rec.unitData?.soldiers || []).filter((s) => s.alive !== false).length;
        total += Math.min(6, Math.max(2, alive || 4));
      }
      if (total >= 10) return 10;
    }
    return clamp(total || 4, 1, 10);
  }

  // ============================================================================
  // PUBLIC CAMERA, STYLE & LIFECYCLE API
  // ============================================================================

  setRenderStyle(style) {
    const next = style === 'cc2' ? 'cc2' : 'pbr';
    if (this.renderStyle === next && this.activeCamera) {
      return this.renderStyle;
    }
    this.renderStyle = next;
    const isCC2 = next === 'cc2';
    this.activeCamera = isCC2 ? this.orthoCamera : this.perspCamera;

    if (this.isWebGL) {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMappingExposure = isCC2 ? 1.06 : 1.0;
    }
    if (this.sun?.shadow) {
      this.sun.shadow.radius = isCC2 ? 1.0 : 1.8;
    }
    this.sun.intensity = isCC2 ? 2.42 : 2.05;
    this.hemiLight.intensity = isCC2 ? 0.44 : 0.56;
    if (this.bloomPass) {
      this.bloomPass.strength = isCC2 ? 0.2 : 0.36;
    }
    this.scene.background.setHex(isCC2 ? 0x1b211d : 0x181e24);
    if (this.scene.fog) this.scene.fog.color.setHex(isCC2 ? 0x1b211d : 0x1c2329);

    this._updateCameraTransform();
    this.resize();
    return this.renderStyle;
  }

  getRenderStyle() {
    return this.renderStyle;
  }

  setCutawayAll(flag) {
    this.cutawayAll = Boolean(flag);
    if (this._latestState) {
      this._syncBuildingsAndForests(this._latestState);
    }
    return this.cutawayAll;
  }

  getCutawayAll() {
    return this.cutawayAll;
  }

  setTargetingMode(mode) {
    this.targetingMode = mode || null;
    this._updateTargetingGizmo();
    if (this.canvas) {
      this.canvas.style.cursor = this.targetingMode ? 'crosshair' : 'default';
    }
  }

  setSelectedUnits(unitIds) {
    this.selectedUnitIds = new Set(Array.isArray(unitIds) ? unitIds : unitIds || []);
    for (const rec of this._unitRecords.values()) {
      const sel = this.selectedUnitIds.has(rec.id);
      rec.selected = sel;
      rec.outerSelRing.visible = sel && !rec.isDead;
      rec.selRingMat.opacity = sel ? 0.92 : 0.42;
    }
  }

  setPlayerFaction(faction) {
    if (faction === 'orelia' || faction === 'severia') {
      this.playerFaction = faction;
    }
  }

  setCoverSpotProvider(fn) {
    this._coverSpotProvider = typeof fn === 'function' ? fn : null;
  }

  focusWorldPos(x, z, height = null) {
    const bounds = getMapBounds();
    const cx = clamp(Number(x) || 0, bounds.minX + 20, bounds.maxX - 20);
    const cz = clamp(Number(z) || 0, bounds.minZ + 20, bounds.maxZ - 20);
    this._desiredCamTarget.set(cx, getSurfaceY(cx, cz), cz);
    if (Number.isFinite(height)) {
      this._desiredCamHeight = clamp(height, 28, 240);
    }
  }

  getCameraFocus() {
    return {
      x: this.camTarget.x,
      y: this.camTarget.y,
      z: this.camTarget.z,
      height: this.camHeight,
      renderStyle: this.renderStyle
    };
  }

  _nudgeCameraTarget(dx, dz) {
    const bounds = getMapBounds();
    const nx = clamp(this._desiredCamTarget.x + dx, bounds.minX + 18, bounds.maxX - 18);
    const nz = clamp(this._desiredCamTarget.z + dz, bounds.minZ + 18, bounds.maxZ - 18);
    this._desiredCamTarget.set(nx, getSurfaceY(nx, nz), nz);
  }

  _updateCameraTransform() {
    const pitch = this.renderStyle === 'cc2' ? THREE.MathUtils.degToRad(68) : this.camPitch;
    const horizBack = this.camHeight / Math.tan(pitch);

    const camX = this.camTarget.x + Math.sin(this.camYaw) * horizBack;
    const camY = this.camTarget.y + this.camHeight;
    const camZ = this.camTarget.z + Math.cos(this.camYaw) * horizBack;

    this.perspCamera.position.set(camX, camY, camZ);
    this.perspCamera.lookAt(this.camTarget);

    this.orthoCamera.position.set(camX, camY, camZ);
    this.orthoCamera.lookAt(this.camTarget);

    // Match orthographic frustum size 1:1 to perspective framing at camTarget distance
    const dist = Math.hypot(this.camHeight, horizBack);
    const frustumH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5));
    const aspect = (this._viewW || 960) / Math.max(1, this._viewH || 600);
    this.orthoCamera.top = frustumH * 0.5;
    this.orthoCamera.bottom = -frustumH * 0.5;
    this.orthoCamera.left = -frustumH * 0.5 * aspect;
    this.orthoCamera.right = frustumH * 0.5 * aspect;
    this.orthoCamera.updateProjectionMatrix();

    this._updateShadowFrustum();
  }

  resize() {
    if (this._disposed) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;

    if (this.hudCanvas && this.hudCanvas.parentElement !== parent) {
      parent.appendChild(this.hudCanvas);
    }

    const rect = parent.getBoundingClientRect?.() || { width: 0, height: 0 };
    const rawW = Math.round(rect.width || parent.clientWidth || 0);
    const rawH = Math.round(rect.height || parent.clientHeight || 0);
    if ((rawW === 0 || rawH === 0) && !this._resizeRetry) {
      this._resizeRetry = true;
      requestAnimationFrame(() => {
        this._resizeRetry = false;
        if (!this._disposed) this.resize();
      });
      return;
    }

    const w = Math.max(320, rawW);
    const h = Math.max(240, rawH);
    this._viewW = w;
    this._viewH = h;

    const isCC2 = this.renderStyle === 'cc2';
    // CC2 Classic uses 0.62 quantized pixel-crisp buffer; PBR uses native HiDPI up to 2x
    const pr = isCC2 ? 0.62 : Math.min(window.devicePixelRatio || 1, 2);
    const bufW = Math.max(2, Math.floor(w * pr));
    const bufH = Math.max(2, Math.floor(h * pr));
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);

    if (this.composer && this.isWebGL) {
      // Pass exact integer buffer dimensions (EffectComposer does not Math.floor width*pixelRatio!)
      this.composer.setPixelRatio(1);
      this.composer.setSize(bufW, bufH);
      this.bloomPass?.setSize(bufW, bufH);
    }

    this.canvas.style.imageRendering = isCC2 ? 'pixelated' : 'auto';

    if (this.hudCanvas) {
      const hudDpr = Math.min(window.devicePixelRatio || 1, 2);
      this.hudCanvas.width = Math.round(w * hudDpr);
      this.hudCanvas.height = Math.round(h * hudDpr);
    }

    this.perspCamera.aspect = w / h;
    this.perspCamera.updateProjectionMatrix();
    this._updateCameraTransform();
  }

  // ============================================================================
  // MAIN 60 FPS ANIMATION, VFX SIMULATION & RENDER LOOP
  // ============================================================================

  _loop() {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    if (this._contextLost) return;

    const now = performance.now();
    const dt = clamp((now - this._lastTime) * 0.001, 0, 0.05);
    this._lastTime = now;
    this._elapsed += dt;
    const t = this._elapsed;

    // 1. Smooth WASD / Arrow-Key Camera Panning & Zoom Damping
    if (this._keys.size > 0) {
      let kx = 0;
      let kz = 0;
      if (this._keys.has('w') || this._keys.has('arrowup')) kz -= 1;
      if (this._keys.has('s') || this._keys.has('arrowdown')) kz += 1;
      if (this._keys.has('a') || this._keys.has('arrowleft')) kx -= 1;
      if (this._keys.has('d') || this._keys.has('arrowright')) kx += 1;
      if (kx !== 0 || kz !== 0) {
        const invLen = 1 / Math.hypot(kx, kz);
        const panSpeed = clamp(this.camHeight * 1.45, 52, 260) * dt;
        this._nudgeCameraTarget(kx * invLen * panSpeed, kz * invLen * panSpeed);
      }
    }

    const camLerp = 1 - Math.exp(-12 * dt);
    this.camTarget.lerp(this._desiredCamTarget, camLerp);
    this.camHeight += (this._desiredCamHeight - this.camHeight) * camLerp;
    this._updateCameraTransform();

    // 2. Water shader time & strongest active blast reflection
    if (this._waterUniforms) {
      this._waterUniforms.uTime.value = t;
    }

    // 3. Periodic Fog-of-War LOS map refresh (~10 Hz)
    this._fowAccum += dt;
    if (this._fowAccum >= 0.1) {
      this._fowAccum = 0;
      this._updateFogOfWarTexture();
    }

    // 4. Smoothly interpolate unit hull positions, turret traverse, drone spin & wreck smoke
    const unitLerp = 1 - Math.exp(-15 * dt);
    const turretLerp = 1 - Math.exp(-12 * dt);
    for (const rec of this._unitRecords.values()) {
      if (!rec.root.visible) continue;
      rec.root.position.lerp(rec.targetPos, unitLerp);
      rec.visualHullYaw = lerpAngle(rec.visualHullYaw, rec.targetHullYaw, unitLerp);
      rec.visualTurretYaw = lerpAngle(rec.visualTurretYaw, rec.targetTurretYaw, turretLerp);

      if (rec.isVehicle) {
        rec.bodyGroup.rotation.y = rec.visualHullYaw;
        if (rec.turretObj && !rec.markedWreck) {
          rec.turretObj.rotation.y = rec.visualTurretYaw - rec.visualHullYaw;
        }
        // Stamp persistent normal-mapped mud track-cleat ruts behind tanks, IFVs & BTRs moving off-road!
        if (!rec.markedWreck) {
          this._maybeStampVehicleTrackRut(rec);
        }
        // Continuous rising black smoke plume from knocked-out vehicle wrecks
        if (rec.markedWreck) {
          rec.wreckSmokeTimer -= dt;
          if (rec.wreckSmokeTimer <= 0 && this.vfxItems.length < 760) {
            rec.wreckSmokeTimer = 0.34 + Math.random() * 0.16;
            this._spawnWreckSmokePuff(rec.root.position, t);
          }
        }
      } else if (rec.droneObj) {
        // Spin & hover-bob "Drone_Body" above Command & Recon sections!
        rec.droneObj.rotation.y = t * 2.4;
        rec.droneObj.position.set(
          Math.cos(t * 0.9 + rec.root.position.x) * 1.1,
          2.85 + Math.sin(t * 2.6) * 0.22,
          Math.sin(t * 0.9 + rec.root.position.z) * 1.1
        );
      }
    }

    // 5. Animate VL floating objective gems & tactical smoke clouds
    for (const vl of this._vlRecords.values()) {
      vl.gem.rotation.y = t * 1.1 + vl.index;
      vl.gem.position.y = 6.2 + Math.sin(t * 2.0 + vl.index) * 0.45;
      if (vl.contested) {
        vl.ringMat.opacity = 0.45 + 0.45 * (0.5 + 0.5 * Math.sin(t * 6.5));
      } else {
        vl.ringMat.opacity = 0.72;
      }
    }

    for (const sm of this._smokeRecords.values()) {
      for (const pf of sm.puffs) {
        pf.mat.uniforms.uTime.value = t + pf.phase;
        pf.mat.uniforms.uRot.value += dt * 0.12;
      }
    }

    // Subtle lingering masonry dust wisps drifting over rubbled buildings
    for (const bRec of this._buildingRecords.values()) {
      if (bRec.activeVariant === 'rubbled') {
        bRec.rubbleDustTimer -= dt;
        if (bRec.rubbleDustTimer <= 0 && this.vfxItems.length < 740) {
          bRec.rubbleDustTimer = 1.15 + Math.random() * 0.85;
          const ox = (Math.random() - 0.5) * bRec.localW * 0.7;
          const oz = (Math.random() - 0.5) * bRec.localD * 0.7;
          this._spawnContrailPuff(new THREE.Vector3(bRec.x + ox, bRec.y + 1.2, bRec.z + oz), 4.4);
        }
      }
    }

    // 6. Update pooled dynamic blast PointLights & muzzle flash decay
    let strongestLight = null;
    for (const slot of this._blastLights) {
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.light.intensity = 0;
        continue;
      }
      const a = slot.age;
      const primary = slot.peak * Math.exp(-a * 6.5);
      const pulseArg = (a - 0.34) / 0.15;
      const secondary = slot.peak * 0.34 * Math.exp(-pulseArg * pulseArg);
      const emberTail = slot.peak * 0.14 * Math.exp(-Math.max(0, a - 0.45) * 2.0);
      const flicker = 0.84 + 0.16 * Math.sin(t * 45) * Math.cos(t * 29);
      slot.light.intensity = Math.max(0, (primary + secondary + emberTail) * flicker);
      slot.light.position.y = slot.basePos.y + 3.0 + Math.min(5.0, a * 2.6);
      slot.light.color.setHex(a < 0.09 ? 0xffe0a8 : a < 0.55 ? 0xff7f24 : 0xee450e);

      if (!strongestLight || slot.light.intensity > strongestLight.light.intensity) {
        strongestLight = slot;
      }
    }
    if (this._waterUniforms) {
      if (strongestLight && strongestLight.light.intensity > 1) {
        this._waterUniforms.uBlastPos.value.copy(strongestLight.light.position);
        this._waterUniforms.uBlastIntensity.value = strongestLight.light.intensity;
      } else {
        this._waterUniforms.uBlastIntensity.value = 0;
      }
    }

    if (this.muzzleLight.intensity > 0.1) {
      this.muzzleLight.intensity *= Math.pow(0.0004, dt);
    } else {
      this.muzzleLight.intensity = 0;
    }

    // 7. Step all active custom GLSL combat VFX items
    this._stepVfxItems(dt, t);

    // 8. Concussive screen-plane camera shake (restored cleanly after render for zero drift!)
    let shook = false;
    if (this.shakeIntensity > 0.01) {
      this.activeCamera.updateMatrixWorld();
      this._camRight.setFromMatrixColumn(this.activeCamera.matrixWorld, 0);
      this._camUp.setFromMatrixColumn(this.activeCamera.matrixWorld, 1);
      const sx = (Math.random() - 0.5) * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * this.shakeIntensity;
      this._shakeOffset.copy(this._camRight).multiplyScalar(sx).addScaledVector(this._camUp, sy);
      this.activeCamera.position.add(this._shakeOffset);
      shook = true;
      this.shakeIntensity *= Math.pow(0.012, dt);
    } else {
      this.shakeIntensity = 0;
    }

    // 9. Render 3D WebGL HDR Bloom Pipeline + 2D Tactical HUD Overlay
    if (this.composer && this.isWebGL) {
      this.renderPass.camera = this.activeCamera;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.activeCamera);
    }

    if (shook) {
      this.activeCamera.position.sub(this._shakeOffset);
    }

    this._renderHudOverlay();
  }

  _maybeStampVehicleTrackRut(rec) {
    const px = rec.root.position.x;
    const pz = rec.root.position.z;
    if (!Number.isFinite(rec.lastRutX)) {
      rec.lastRutX = px;
      rec.lastRutZ = pz;
      return;
    }
    const dSq = (px - rec.lastRutX) ** 2 + (pz - rec.lastRutZ) ** 2;
    if (dSq < 18.0) return; // stamp every ~4.2m traveled

    rec.lastRutX = px;
    rec.lastRutZ = pz;
    const terr = getTerrainKind(px, pz);
    if (terr === 'bridge' || terr === 'asphalt' || terr === 'cobblestone' || terr === 'water') return;

    if (!this._rutPlaneGeo) {
      this._rutPlaneGeo = new THREE.PlaneGeometry(3.8, 5.4);
      this._rutPlaneGeo.rotateX(-Math.PI / 2);
    }
    const rut = new THREE.Mesh(this._rutPlaneGeo, this._trackRutMat);
    rut.position.set(px, getSurfaceY(px, pz) + 0.035, pz);
    rut.rotation.y = rec.visualHullYaw;
    rut.receiveShadow = true;
    this.destructibleGroup.add(rut);
    this._trackRutItems.push(rut);
    if (this._trackRutItems.length > 160) {
      const old = this._trackRutItems.shift();
      this.destructibleGroup.remove(old);
    }
  }

  _spawnWreckSmokePuff(pos, t) {
    const smokeMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.smokePlumeFrag,
      uniforms: {
        uTime: { value: t },
        uAge: { value: 0 },
        uSeed: { value: Math.random() * 100 },
        uSize: { value: 2.2 },
        uRot: { value: Math.random() * Math.PI * 2 },
        uEmber: { value: 0.45 },
        uDensity: { value: 0.66 }
      },
      transparent: true,
      depthWrite: false
    });
    const puff = new THREE.Mesh(this._vfxGeos.plane, smokeMat);
    puff.position.set(pos.x + (Math.random() - 0.5) * 0.8, pos.y + 1.5, pos.z + (Math.random() - 0.5) * 0.8);
    puff.renderOrder = 5;
    this.vfxGroup.add(puff);
    this.vfxItems.push({
      kind: 'smoke',
      mesh: puff,
      mat: smokeMat,
      sharedGeo: true,
      baseY: pos.y,
      sc: 0.55,
      initialEmber: 0.45,
      baseScale: 2.1,
      growScale: 5.2,
      rotSpeed: (Math.random() - 0.5) * 0.5,
      vel: new THREE.Vector3(0.4, 3.4, -0.2),
      age: 0,
      maxAge: 3.6
    });
  }

  _stepVfxItems(dt, t) {
    for (let i = this.vfxItems.length - 1; i >= 0; i--) {
      const item = this.vfxItems[i];
      item.age += dt;
      if (item.age < 0) {
        item.mesh.visible = false;
        continue;
      }
      item.mesh.visible = true;
      const p = item.age / item.maxAge;
      if (p >= 1) {
        this._disposeVfxItem(item);
        this.vfxItems.splice(i, 1);
        continue;
      }

      if (item.kind === 'flash') {
        const sc = (3.4 + Math.pow(p, 0.35) * 6.8) * (item.sc || 1);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * 4.5;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'fireball') {
        item.mat.uniforms.uTime.value = t;
        item.mat.uniforms.uAge.value = p;
        const sc = item.baseScale + Math.pow(p, 0.44) * item.growScale;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * item.rotSpeed;
        item.mesh.scale.setScalar(sc);
        item.mesh.position.y += dt * item.riseSpeed;
      } else if (item.kind === 'shock') {
        item.mat.uniforms.uAge.value = p;
        const sc = (3.0 + Math.pow(p, 0.72) * 28.0) * (item.sc || 1);
        item.mesh.scale.set(sc, sc, 1);
      } else if (item.kind === 'dustRing') {
        item.mat.uniforms.uAge.value = p;
        const sc = (3.8 + Math.pow(p, 0.52) * 24.5) * (item.sc || 1);
        item.mesh.scale.set(sc, sc, 1);
      } else if (item.kind === 'smoke') {
        item.mat.uniforms.uTime.value = t;
        item.mat.uniforms.uAge.value = p;
        const hAbove = Math.max(0, item.mesh.position.y - item.baseY);
        const hCool = Math.max(0, 1.0 - hAbove / (10.0 * (item.sc || 1)));
        const tCool = Math.max(0, 1.0 - p * 1.75);
        item.mat.uniforms.uEmber.value = item.initialEmber * hCool * tCool * (0.85 + 0.15 * Math.sin(t * 22 + i));

        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.x *= Math.pow(0.55, dt);
        item.vel.z *= Math.pow(0.55, dt);
        item.vel.y = Math.max(2.0 * (item.sc || 1), item.vel.y * Math.pow(0.78, dt));
        item.mesh.position.x += (0.85 + Math.sin(t + i) * 0.25) * dt * (0.3 + p);

        const sc = item.baseScale + Math.pow(p, 0.72) * item.growScale;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * item.rotSpeed;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'ember') {
        item.theta += item.omega * dt;
        const h = Math.max(0, item.mesh.position.y - item.baseY);
        const swirlR = item.radius * (1.0 + h * 0.08);
        item.mesh.position.x = item.centerX + Math.cos(item.theta) * swirlR + p * 1.2;
        item.mesh.position.z = item.centerZ + Math.sin(item.theta) * swirlR - p * 0.5;
        item.mesh.position.y += item.riseSpeed * (1.0 - p * 0.35) * dt;
        item.mat.opacity = Math.max(0, (1.0 - Math.pow(p, 1.4)) * (0.55 + 0.45 * Math.sin(t * 28 + item.flickerPhase)));
      } else if (item.kind === 'spark') {
        item.vel.y -= 28.0 * dt;
        item.mesh.position.addScaledVector(item.vel, dt);
        const floorY = getSurfaceY(item.mesh.position.x, item.mesh.position.z) + 0.12;
        if (item.mesh.position.y < floorY) {
          item.mesh.position.y = floorY;
          item.vel.y *= -0.45;
          item.vel.x *= 0.72;
          item.vel.z *= 0.72;
        }
        const spd = item.vel.length();
        item.mesh.scale.set(1, 1, clamp(spd * 0.08, 0.4, 2.2));
        if (spd > 0.1) item.mesh.lookAt(this._tmpA.copy(item.mesh.position).add(item.vel));
        item.mat.opacity = 1.0 - Math.pow(p, 1.45);
      } else if (item.kind === 'groundDust' || item.kind === 'impactDust') {
        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.multiplyScalar(Math.pow(0.18, dt));
        item.vel.y += 0.6 * dt;
        const sc = item.baseScale * (1.0 + p * 1.85);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * item.rotSpeed;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'muzzleFlash') {
        const sc = item.baseSize * (0.85 + p * 0.9);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * 14;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'tracer') {
        const traveled = item.age * item.speed;
        if (traveled >= item.flightDist) {
          this._spawnContrailPuff(item.end, item.isMetal ? 1.5 : 1.1);
          if (item.isMetal && Math.random() < 0.45) {
            this.spawnRicochet(item.end.x, item.end.z, Math.max(0.4, item.end.y - getSurfaceY(item.end.x, item.end.z)));
          }
          this._disposeVfxItem(item);
          this.vfxItems.splice(i, 1);
          continue;
        }
        item.mesh.position.copy(item.start).addScaledVector(item.dir, traveled);
      } else if (item.kind === 'atgm') {
        const traveled = item.age * item.speed;
        if (traveled >= item.flightDist) {
          this._disposeVfxItem(item);
          this.vfxItems.splice(i, 1);
          continue;
        }
        // Subtle wire-guided spiral wobble + smoke contrail puffs every 3.5m!
        const wobbleX = Math.sin(item.age * 24) * 0.22;
        const wobbleY = Math.cos(item.age * 24) * 0.18;
        item.mesh.position.copy(item.start).addScaledVector(item.dir, traveled);
        item.mesh.position.x += wobbleX;
        item.mesh.position.y += wobbleY;
        if (traveled - item.lastTrailDist > 3.5) {
          item.lastTrailDist = traveled;
          this._spawnContrailPuff(item.mesh.position, 1.85);
        }
      }
    }
  }

  // ============================================================================
  // CLEAN GPU RESOURCE DISPOSAL
  // ============================================================================

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      this._disposeTree(child, true);
    }
  }

  _disposeTree(root, keepSharedGltf = true) {
    const geos = new Set();
    const mats = new Set();
    root.traverse((obj) => {
      if (!keepSharedGltf && obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) {
          if (!m) continue;
          if (!keepSharedGltf || m.userData?.clonedForInstance) mats.add(m);
        }
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();

    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('dblclick', this._onDblClick);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    if (this._onContextLost) this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    if (this._onContextRestored) this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    if (this._onWindowResize) window.removeEventListener('resize', this._onWindowResize);

    if (this.hudCanvas && this.hudCanvas.parentElement) {
      this.hudCanvas.parentElement.removeChild(this.hudCanvas);
    }

    while (this.vfxItems.length) {
      this._disposeVfxItem(this.vfxItems.pop());
    }
    while (this._craterItems.length) {
      const c = this._craterItems.pop();
      this.destructibleGroup.remove(c.mesh);
      c.mesh.userData?.bowlGeo?.dispose();
      c.mat?.dispose?.();
    }
    for (const grp of this._simCraterRecords.values()) {
      this.destructibleGroup.remove(grp);
      grp.userData?.bowlGeo?.dispose();
    }
    this._simCraterRecords.clear();
    while (this._trackRutItems.length) {
      this.destructibleGroup.remove(this._trackRutItems.pop());
    }
    this._rutPlaneGeo?.dispose();
    if (this._terrainPbr) {
      this._terrainPbr.featherAlpha?.dispose();
      for (const k of ['asphalt', 'cobblestone', 'mudroad', 'forest', 'rubble', 'river']) {
        const s = this._terrainPbr[k];
        if (!s) continue;
        s.albedo?.dispose();
        s.normal?.dispose();
        s.roughness?.dispose();
        s.normRough?.dispose();
      }
    }
    this._rubbleCraterMat?.dispose();
    this._forestApronMat?.dispose();
    this._trackRutMat?.dispose();
    this._craterClodMat?.dispose();
    if (this._vfxGeos) {
      Object.values(this._vfxGeos).forEach((g) => g.dispose());
    }
    if (this._fowTexture) this._fowTexture.dispose();
    if (this._envRT) this._envRT.dispose();
    if (this._pmrem) this._pmrem.dispose();
    if (this.composer) this.composer.dispose();
    if (this._composerRT) this._composerRT.dispose();
    this.renderer?.dispose?.();
  }
}

function smoothstepLocal(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function isWaterSafe(x, z) {
  if (typeof MapData.isWaterAt === 'function') return MapData.isWaterAt(x, z);
  return getTerrainKind(x, z) === 'water';
}
