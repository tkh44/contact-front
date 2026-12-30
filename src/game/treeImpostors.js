import * as THREE from 'three';
import { FRAME_UBO_GLSL_BLOCK, FRAME_UNIFORMS_FALLBACK_GLSL } from './frameUbo.js';

export const IMPOSTOR_SPECIES = Object.freeze(['birch', 'pine', 'hemlock', 'maple']);
export const IMPOSTOR_ATLAS_SIZE = 512;
export const IMPOSTOR_GRID_COLS = 4;
export const IMPOSTOR_GRID_ROWS = 4;
export const IMPOSTOR_BAKE_ELEVATION_RAD = THREE.MathUtils.degToRad(60);
export const IMPOSTOR_ENTER_HEIGHT = 128;
export const IMPOSTOR_EXIT_HEIGHT = 118;
export const IMPOSTOR_ALPHA_TEST = 0.36;

const SPECIES_INDEX = new Map(IMPOSTOR_SPECIES.map((s, idx) => [s, idx]));

/**
 * Pure hysteresis helper for overview tree impostor LOD.
 * - Turns ON when camHeight >= enterHeight (default 128 m)
 * - Turns OFF when camHeight <= exitHeight (default 118 m)
 * - Holds current state inside (exitHeight, enterHeight) to prevent pop-flicker
 */
export function resolveImpostorActive(
  camHeight,
  currentlyActive,
  enterHeight = IMPOSTOR_ENTER_HEIGHT,
  exitHeight = IMPOSTOR_EXIT_HEIGHT
) {
  if (!Number.isFinite(camHeight)) return Boolean(currentlyActive);
  if (currentlyActive) {
    return camHeight > exitHeight;
  }
  return camHeight >= enterHeight;
}

/**
 * Compute per-species local vertical midpoint and bounding radius from the
 * woodland kit's crown + trunk geometries so orthographic atlas cells fit snugly.
 */
export function computeSpeciesMetrics(kit) {
  const metrics = new Map();
  if (!kit) return metrics;

  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  const tmpVec = new THREE.Vector3();

  for (const species of IMPOSTOR_SPECIES) {
    const asset = kit[species];
    if (!asset?.crown) continue;
    box.makeEmpty();

    for (const geo of [asset.trunk, asset.crown]) {
      if (!geo) continue;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (geo.boundingBox && !geo.boundingBox.isEmpty()) {
        tmpBox.copy(geo.boundingBox);
        box.union(tmpBox);
      }
    }

    if (box.isEmpty()) {
      metrics.set(species, { midY: 5.0, boundRadius: 6.0, orthoHalf: 6.36, minY: 0, maxY: 10 });
      continue;
    }

    const midY = (box.min.y + box.max.y) * 0.5;
    let maxDistSq = 0;
    for (const geo of [asset.trunk, asset.crown]) {
      const pos = geo?.attributes?.position;
      if (!pos) continue;
      for (let i = 0; i < pos.count; i++) {
        tmpVec.fromBufferAttribute(pos, i);
        const dx = tmpVec.x;
        const dy = tmpVec.y - midY;
        const dz = tmpVec.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq > maxDistSq) maxDistSq = dSq;
      }
    }
    const boundRadius = Math.max(1.5, Math.sqrt(maxDistSq));
    metrics.set(species, {
      minY: box.min.y,
      maxY: box.max.y,
      midY,
      boundRadius,
      orthoHalf: boundRadius * 1.06
    });
  }

  return metrics;
}

function identifyCanopySpecies(mesh, kit) {
  if (!mesh || !mesh.isInstancedMesh || !mesh.count) return null;
  if (typeof mesh.name === 'string' && mesh.name.startsWith('Canopy_')) {
    const candidate = mesh.name.slice(7);
    if (SPECIES_INDEX.has(candidate)) return candidate;
    return null; // Skip Canopy_fruit, Canopy_apple, etc.
  }
  // Match orchard/settlement birch canopies that share kit[species].crown geometry
  if (kit && mesh.geometry) {
    for (const species of IMPOSTOR_SPECIES) {
      if (kit[species]?.crown && mesh.geometry === kit[species].crown) {
        return species;
      }
    }
  }
  return null;
}

function findMatchingTrunkMesh(canopyMesh, species, alreadyMatched) {
  const parent = canopyMesh?.parent;
  if (!parent || !Array.isArray(parent.children)) return null;
  const expectedName = `Trunk_${species}`;
  const mCanopy = new THREE.Matrix4();
  const mTrunk = new THREE.Matrix4();
  canopyMesh.getMatrixAt(0, mCanopy);
  const cx = mCanopy.elements[12];
  const cy = mCanopy.elements[13];
  const cz = mCanopy.elements[14];

  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (
      !child ||
      child === canopyMesh ||
      alreadyMatched.has(child) ||
      !child.isInstancedMesh ||
      child.name !== expectedName ||
      child.count !== canopyMesh.count
    ) {
      continue;
    }
    child.getMatrixAt(0, mTrunk);
    const dx = mTrunk.elements[12] - cx;
    const dy = mTrunk.elements[13] - cy;
    const dz = mTrunk.elements[14] - cz;
    if (dx * dx + dy * dy + dz * dz < 0.01) {
      return child;
    }
  }
  return null;
}

function findSharedSettlementTrunkMesh(canopyMesh, kit) {
  const parent = canopyMesh?.parent;
  if (!parent || !Array.isArray(parent.children) || typeof canopyMesh.name !== 'string') return null;
  if (!canopyMesh.name.startsWith('orchard-canopy-')) return null;
  const expectedName = `orchard-${canopyMesh.name.slice('orchard-canopy-'.length)}`;
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (
      child &&
      child !== canopyMesh &&
      child.isInstancedMesh &&
      child.name === expectedName &&
      (!kit?.birch?.trunk || child.geometry === kit.birch.trunk)
    ) {
      return child;
    }
  }
  return null;
}

function supportsHalfFloatRenderTarget(renderer) {
  if (!renderer?.capabilities?.isWebGL2) return false;
  const exts = renderer.extensions;
  if (!exts || typeof exts.has !== 'function') return false;
  return Boolean(exts.has('EXT_color_buffer_half_float') || exts.has('EXT_color_buffer_float'));
}

function buildImpostorShaders(useUbo) {
  const frameDecl = useUbo ? FRAME_UBO_GLSL_BLOCK : FRAME_UNIFORMS_FALLBACK_GLSL;

  const vertexShader = `
${frameDecl}

attribute vec4 aCenterRadius;
attribute vec4 aScaleSpec;
attribute vec3 aTint;
attribute float aVisible;

uniform float uGridCols;

varying vec2 vLocalUv;
varying vec2 vCell;
varying vec3 vTint;
varying float vFogDepth;

void main() {
  if (aVisible < 0.5) {
    vLocalUv = vec2(0.0);
    vCell = vec2(0.0);
    vTint = vec3(1.0);
    vFogDepth = 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  // Camera world basis vectors from viewMatrix columns
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camFwd = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));

  vec3 toCam = isOrthographic
    ? camFwd
    : normalize(uCamPosZoom.xyz - aCenterRadius.xyz);

  // Ellipsoid projection of non-uniform (scaleXZ, scaleY, scaleXZ) tree onto view plane
  float sinPitch = abs(toCam.y);
  float cosPitch = sqrt(max(0.0, 1.0 - sinPitch * sinPitch));
  float halfW = aCenterRadius.w * aScaleSpec.x;
  float halfH = aCenterRadius.w * length(vec2(aScaleSpec.y * cosPitch, aScaleSpec.x * sinPitch));

  // Subtle organic overview breeze driven by shared FrameUniforms UBO
  float sway = sin(uTimeWind.x * 1.35 + aScaleSpec.w) * uTimeWind.y * max(0.0, position.y + 0.35) * 0.24 * aScaleSpec.x;
  vec3 windOffset = vec3(uTimeWind.z, 0.0, uTimeWind.w) * sway;

  vec3 worldPos = aCenterRadius.xyz
    + camRight * (position.x * halfW)
    + camUp * (position.y * halfH)
    + toCam * (0.10 * halfW)
    + windOffset;

  // Select nearest baked world-azimuth cell (zero silhouette ghosting!)
  float az = atan(toCam.x, toCam.z);
  float normAz = fract(az / 6.28318530718);
  float col = mod(floor(normAz * uGridCols + 0.5), uGridCols);

  vLocalUv = uv;
  vCell = vec2(col, aScaleSpec.z);
  vTint = aTint;

  vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
  vFogDepth = -mvPos.z;
  gl_Position = projectionMatrix * mvPos;
}
`;

  const fragmentShader = `
${frameDecl}

uniform sampler2D uAtlas;
uniform float uGridCols;
uniform float uGridRows;
uniform float uCellInset;
uniform float uAlphaTest;
uniform float uHdrDecode;

#include <fog_pars_fragment>

varying vec2 vLocalUv;
varying vec2 vCell;
varying vec3 vTint;

void main() {
  vec2 clampedUv = clamp(vLocalUv, vec2(uCellInset), vec2(1.0 - uCellInset));
  vec2 atlasUv = (vCell + clampedUv) / vec2(uGridCols, uGridRows);
  vec4 tex = texture2D(uAtlas, atlasUv);

  if (tex.a < uAlphaTest) discard;

  // Un-premultiply alpha to guarantee zero dark fringe halos around leaves
  vec3 rgb = (tex.rgb / max(tex.a, 0.001)) * uHdrDecode;
  rgb *= vTint;

  // Gentle sun-elevation stabilization consuming uSunDirHeight from FrameUniforms UBO
  float sunLift = 1.03 + 0.04 * clamp(uSunDirHeight.y, 0.0, 1.0);
  rgb *= sunLift;

  gl_FragColor = vec4(rgb, 1.0);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

  return { vertexShader, fragmentShader };
}

function buildImpostorDepthShaders() {
  const vertexShader = `
attribute vec4 aCenterRadius;
attribute vec4 aScaleSpec;
attribute float aVisible;

uniform float uGridCols;

varying vec2 vLocalUv;
varying vec2 vCell;

void main() {
  if (aVisible < 0.5) {
    vLocalUv = vec2(0.0);
    vCell = vec2(0.0);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camFwd = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));

  float sinPitch = abs(camFwd.y);
  float cosPitch = sqrt(max(0.0, 1.0 - sinPitch * sinPitch));
  float halfW = aCenterRadius.w * aScaleSpec.x;
  float halfH = aCenterRadius.w * length(vec2(aScaleSpec.y * cosPitch, aScaleSpec.x * sinPitch));

  vec3 worldPos = aCenterRadius.xyz
    + camRight * (position.x * halfW)
    + camUp * (position.y * halfH);

  float az = atan(camFwd.x, camFwd.z);
  float normAz = fract(az / 6.28318530718);
  float col = mod(floor(normAz * uGridCols + 0.5), uGridCols);

  vLocalUv = uv;
  vCell = vec2(col, aScaleSpec.z);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

  const fragmentShader = `
uniform sampler2D uAtlas;
uniform float uGridCols;
uniform float uGridRows;
uniform float uCellInset;
uniform float uAlphaTest;

varying vec2 vLocalUv;
varying vec2 vCell;

void main() {
  vec2 clampedUv = clamp(vLocalUv, vec2(uCellInset), vec2(1.0 - uCellInset));
  vec2 atlasUv = (vCell + clampedUv) / vec2(uGridCols, uGridRows);
  vec4 tex = texture2D(uAtlas, atlasUv);
  if (tex.a < uAlphaTest) discard;
  gl_FragColor = vec4(1.0);
}
`;

  return { vertexShader, fragmentShader };
}

/**
 * Runtime Multi-Angle Overview Tree Impostor Baker & Instanced Renderer.
 *
 * - Bakes all 4 procedural woodland species (birch, pine, hemlock, maple) into a
 *   compact 512x512 4x4 multi-azimuth WebGLRenderTarget atlas once per map load
 *   (and cleanly re-bakes on webglcontextrestored).
 * - Swaps non-faded woodland Canopy_* and sibling Trunk_* InstancedMeshes to a
 *   single 2-triangle-per-tree InstancedMesh when camHeight >= 128m (hysteresis
 *   118-128m).
 * - Never hides any forest/screen currently faded (troops inside woods or cutawayAll).
 */
export class TreeImpostorSystem {
  constructor(options = {}) {
    this.kit = options.kit || null;
    this.forestsGroup = options.forestsGroup || null;
    this.frameUbo = options.frameUbo || null;
    this.atlasSize = options.atlasSize ?? IMPOSTOR_ATLAS_SIZE;
    this.gridCols = options.gridCols ?? IMPOSTOR_GRID_COLS;
    this.gridRows = options.gridRows ?? IMPOSTOR_GRID_ROWS;
    this.enterHeight = options.enterHeight ?? IMPOSTOR_ENTER_HEIGHT;
    this.exitHeight = options.exitHeight ?? IMPOSTOR_EXIT_HEIGHT;
    this.elevationRad = options.elevationRad ?? IMPOSTOR_BAKE_ELEVATION_RAD;

    this._speciesMetrics = computeSpeciesMetrics(this.kit);
    this._atlasRT = null;
    this._hdrDecode = 1.0;
    this._atlasBaked = false;
    this._needsRebake = true;
    this._bakeDurationMs = 0;

    this._impostorMesh = null;
    this._geometry = null;
    this._material = null;
    this._depthMaterial = null;
    this._visibleAttr = null;

    this._slices = []; // [{ source, startIndex, count, canopyMeshes, trunkMeshes, faded }]
    this._sourceToSlice = new Map();
    this._sharedTrunks = new Map(); // trunkMesh -> Set<slice>
    this._baseVisibility = new WeakMap();
    this._treeCount = 0;
    this._active = false;
    this._disposed = false;
    this._contextLost = false;
  }

  get active() {
    return this._active;
  }

  get treeCount() {
    return this._treeCount;
  }

  get atlasBaked() {
    return this._atlasBaked;
  }

  get needsRebake() {
    return this._needsRebake;
  }

  get bakeDurationMs() {
    return this._bakeDurationMs;
  }

  get impostorMesh() {
    return this._impostorMesh;
  }

  get atlasRenderTarget() {
    return this._atlasRT;
  }

  get disposed() {
    return this._disposed;
  }

  get speciesMetrics() {
    return this._speciesMetrics;
  }

  /**
   * Bake the 4x4 multi-azimuth hemisphere/overhead atlas for the active map's
   * procedural tree species using the scene's exact directional + hemisphere lighting.
   */
  bakeAtlas(renderer, lighting = {}) {
    if (this._disposed || this._contextLost || !renderer || !this.kit) return false;
    const gl = typeof renderer.getContext === 'function' ? renderer.getContext() : null;
    if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      this._needsRebake = true;
      return false;
    }

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (this._atlasRT) {
      this._atlasRT.dispose();
      this._atlasRT = null;
    }

    const useHalfFloat = supportsHalfFloatRenderTarget(renderer);
    const hdrScale = useHalfFloat ? 1.0 : 0.5;
    this._hdrDecode = useHalfFloat ? 1.0 : 2.0;

    const rt = new THREE.WebGLRenderTarget(this.atlasSize, this.atlasSize, {
      format: THREE.RGBAFormat,
      type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false
    });
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    rt.texture.wrapS = THREE.ClampToEdgeWrapping;
    rt.texture.wrapT = THREE.ClampToEdgeWrapping;

    const bakeScene = new THREE.Scene();

    const hemiSky = lighting.hemiSky ?? 0xc4d8ec;
    const hemiGround = lighting.hemiGround ?? 0x3b3529;
    const hemiIntensity = (lighting.hemiIntensity ?? 0.56) * hdrScale;
    const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
    bakeScene.add(hemi);

    const sunDir = (lighting.sunDir ? lighting.sunDir.clone() : new THREE.Vector3(0.79, 0.73, -0.52)).normalize();
    const sunColor = lighting.sunColor ?? 0xffefd5;
    const sunIntensity = (lighting.sunIntensity ?? 2.6) * hdrScale;
    const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
    sun.position.copy(sunDir).multiplyScalar(100);
    bakeScene.add(sun);

    const rimColor = lighting.rimColor ?? 0x7a9ec4;
    const rimIntensity = (lighting.rimIntensity ?? 0.52) * hdrScale;
    const rim = new THREE.DirectionalLight(rimColor, rimIntensity);
    if (lighting.rimPosition) {
      rim.position.copy(lighting.rimPosition);
    } else {
      rim.position.set(-140, 95, -120);
    }
    bakeScene.add(rim);

    const bakeCam = new THREE.OrthographicCamera(-6, 6, 6, -6, 0.5, 160);
    const cellSize = Math.floor(this.atlasSize / this.gridCols);
    const cellH = Math.floor(this.atlasSize / this.gridRows);
    const elev = this.elevationRad;
    const cosElev = Math.cos(elev);
    const sinElev = Math.sin(elev);
    const camDist = 52;

    // Save full renderer state so baking leaves zero WebGL state residue
    const prevTarget = renderer.getRenderTarget();
    const prevCubeFace = renderer.getActiveCubeFace?.() ?? 0;
    const prevMipLevel = renderer.getActiveMipmapLevel?.() ?? 0;
    const prevViewport = new THREE.Vector4();
    const prevScissor = new THREE.Vector4();
    renderer.getViewport(prevViewport);
    renderer.getScissor(prevScissor);
    const prevScissorTest = renderer.getScissorTest();
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();
    const prevAutoClear = renderer.autoClear;
    const prevShadowEnabled = renderer.shadowMap ? renderer.shadowMap.enabled : false;
    const prevToneMapping = renderer.toneMapping;

    const tempMaterials = [];
    try {
      if (renderer.shadowMap) renderer.shadowMap.enabled = false;
      renderer.autoClear = false;
      renderer.toneMapping = THREE.NoToneMapping;

      renderer.setRenderTarget(rt);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, this.atlasSize, this.atlasSize);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.setScissorTest(true);

      for (let row = 0; row < IMPOSTOR_SPECIES.length; row++) {
        const species = IMPOSTOR_SPECIES[row];
        const asset = this.kit[species];
        const metrics = this._speciesMetrics.get(species);
        if (!asset?.crown || !metrics) continue;

        const treeGroup = new THREE.Group();
        if (asset.trunk && this.kit.bark) {
          const trunkMesh = new THREE.Mesh(asset.trunk, this.kit.bark);
          treeGroup.add(trunkMesh);
        }
        const crownMat = new THREE.MeshLambertMaterial({
          map: asset.map,
          vertexColors: true,
          alphaTest: IMPOSTOR_ALPHA_TEST,
          side: THREE.DoubleSide
        });
        tempMaterials.push(crownMat);
        const crownMesh = new THREE.Mesh(asset.crown, crownMat);
        treeGroup.add(crownMesh);
        bakeScene.add(treeGroup);

        const h = metrics.orthoHalf;
        bakeCam.left = -h;
        bakeCam.right = h;
        bakeCam.top = h;
        bakeCam.bottom = -h;
        bakeCam.near = 0.5;
        bakeCam.far = camDist * 2 + h * 2;
        bakeCam.updateProjectionMatrix();

        for (let col = 0; col < this.gridCols; col++) {
          const az = (col / this.gridCols) * Math.PI * 2;
          bakeCam.position.set(
            Math.sin(az) * cosElev * camDist,
            metrics.midY + sinElev * camDist,
            Math.cos(az) * cosElev * camDist
          );
          bakeCam.up.set(0, 1, 0);
          bakeCam.lookAt(0, metrics.midY, 0);
          bakeCam.updateMatrixWorld();

          const vx = col * cellSize;
          const vy = row * cellH;
          renderer.setViewport(vx, vy, cellSize, cellH);
          renderer.setScissor(vx, vy, cellSize, cellH);
          renderer.clearDepth();
          renderer.render(bakeScene, bakeCam);
        }

        bakeScene.remove(treeGroup);
      }

      this._atlasRT = rt;
      this._atlasBaked = true;
      this._needsRebake = false;

      if (this._material) {
        this._material.uniforms.uAtlas.value = rt.texture;
        this._material.uniforms.uHdrDecode.value = this._hdrDecode;
      }
      if (this._depthMaterial) {
        this._depthMaterial.uniforms.uAtlas.value = rt.texture;
      }
    } catch {
      rt.dispose();
      this._atlasRT = null;
      this._atlasBaked = false;
      this._needsRebake = true;
      return false;
    } finally {
      for (const m of tempMaterials) m.dispose();
      renderer.setRenderTarget(prevTarget, prevCubeFace, prevMipLevel);
      renderer.setViewport(prevViewport);
      renderer.setScissor(prevScissor);
      renderer.setScissorTest(prevScissorTest);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      renderer.autoClear = prevAutoClear;
      renderer.toneMapping = prevToneMapping;
      if (renderer.shadowMap) renderer.shadowMap.enabled = prevShadowEnabled;
    }

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._bakeDurationMs = Number((t1 - t0).toFixed(2));
    return true;
  }

  /**
   * Scan all woodland forest records and woodland screens, extract static tree
   * transforms/species/tints, and build the single instanced impostor mesh.
   */
  collectTrees(forestRecords, woodlandScreens = []) {
    if (this._disposed) return 0;

    // Restore any previously hidden source meshes before rebuilding
    this._restoreAllSourceMeshes();
    this._disposeImpostorMesh();

    this._slices = [];
    this._sourceToSlice.clear();
    this._sharedTrunks.clear();
    this._treeCount = 0;

    const sources = [];
    if (forestRecords) {
      const iter = typeof forestRecords.values === 'function' ? forestRecords.values() : forestRecords;
      for (const rec of iter) {
        if (rec && Array.isArray(rec.canopyMeshes) && rec.canopyMeshes.length) {
          sources.push(rec);
        }
      }
    }
    if (Array.isArray(woodlandScreens)) {
      for (const screen of woodlandScreens) {
        if (screen && Array.isArray(screen.canopyMeshes) && screen.canopyMeshes.length) {
          sources.push(screen);
        }
      }
    }

    const centerRadiusList = [];
    const scaleSpecList = [];
    const tintList = [];
    const visibleList = [];

    const matchedTrunks = new Set();
    const mInst = new THREE.Matrix4();
    const mWorld = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const tint = new THREE.Color();
    const bbox = new THREE.Box3();
    const pt = new THREE.Vector3();

    for (let sIdx = 0; sIdx < sources.length; sIdx++) {
      const source = sources[sIdx];
      const startIndex = this._treeCount;
      const eligibleCanopies = [];
      const siblingTrunks = [];
      const linkedSharedTrunks = [];
      const isFaded = Boolean(source.faded);

      for (let cIdx = 0; cIdx < source.canopyMeshes.length; cIdx++) {
        const canopyMesh = source.canopyMeshes[cIdx];
        const species = identifyCanopySpecies(canopyMesh, this.kit);
        if (!species) continue;

        const metrics = this._speciesMetrics.get(species);
        const rowIndex = SPECIES_INDEX.get(species);
        if (!metrics || rowIndex === undefined) continue;

        canopyMesh.updateWorldMatrix(true, false);
        eligibleCanopies.push(canopyMesh);
        if (!this._baseVisibility.has(canopyMesh)) {
          this._baseVisibility.set(canopyMesh, canopyMesh.visible !== false);
        }

        const trunkMesh = findMatchingTrunkMesh(canopyMesh, species, matchedTrunks);
        if (trunkMesh) {
          matchedTrunks.add(trunkMesh);
          siblingTrunks.push(trunkMesh);
          if (!this._baseVisibility.has(trunkMesh)) {
            this._baseVisibility.set(trunkMesh, trunkMesh.visible !== false);
          }
        } else {
          const sharedTrunk = findSharedSettlementTrunkMesh(canopyMesh, this.kit);
          if (sharedTrunk) {
            linkedSharedTrunks.push(sharedTrunk);
            if (!this._baseVisibility.has(sharedTrunk)) {
              this._baseVisibility.set(sharedTrunk, sharedTrunk.visible !== false);
            }
          }
        }

        canopyMesh.userData.impostorStart=this._treeCount;
        const hasColors = Boolean(canopyMesh.instanceColor);
        const visFlag = isFaded ? 0.0 : 1.0;

        for (let i = 0; i < canopyMesh.count; i++) {
          canopyMesh.getMatrixAt(i, mInst);
          mWorld.multiplyMatrices(canopyMesh.matrixWorld, mInst);
          mWorld.decompose(pos, quat, scale);

          const scaleXZ = 0.5 * (Math.abs(scale.x) + Math.abs(scale.z));
          const scaleY = Math.abs(scale.y);
          const cx = pos.x;
          const cy = pos.y + metrics.midY * scaleY;
          const cz = pos.z;
          const phase = (cx * 0.37 + cz * 0.53) % 6.2831853;

          if (hasColors) {
            canopyMesh.getColorAt(i, tint);
          } else {
            tint.setRGB(1, 1, 1);
          }

          centerRadiusList.push(cx, cy, cz, metrics.orthoHalf);
          scaleSpecList.push(scaleXZ, scaleY, rowIndex, phase);
          tintList.push(tint.r, tint.g, tint.b);
          visibleList.push(visFlag);

          const pad = metrics.orthoHalf * Math.max(scaleXZ, scaleY);
          pt.set(cx - pad, cy - pad, cz - pad);
          bbox.expandByPoint(pt);
          pt.set(cx + pad, cy + pad, cz + pad);
          bbox.expandByPoint(pt);

          this._treeCount++;
        }
      }

      const sliceCount = this._treeCount - startIndex;
      if (sliceCount > 0) {
        const slice = {
          source,
          startIndex,
          count: sliceCount,
          canopyMeshes: eligibleCanopies,
          trunkMeshes: siblingTrunks,
          sharedTrunks: linkedSharedTrunks,
          faded: isFaded
        };
        this._slices.push(slice);
        this._sourceToSlice.set(source, slice);
        for (let k = 0; k < linkedSharedTrunks.length; k++) {
          const st = linkedSharedTrunks[k];
          let set = this._sharedTrunks.get(st);
          if (!set) {
            set = new Set();
            this._sharedTrunks.set(st, set);
          }
          set.add(slice);
        }
      }
    }

    if (this._treeCount === 0) {
      return 0;
    }

    const basePlane = new THREE.PlaneGeometry(2, 2);
    const centerAttr = new THREE.InstancedBufferAttribute(new Float32Array(centerRadiusList), 4);
    const scaleAttr = new THREE.InstancedBufferAttribute(new Float32Array(scaleSpecList), 4);
    const tintAttr = new THREE.InstancedBufferAttribute(new Float32Array(tintList), 3);
    const visAttr = new THREE.InstancedBufferAttribute(new Float32Array(visibleList), 1);
    visAttr.setUsage(THREE.DynamicDrawUsage);

    basePlane.setAttribute('aCenterRadius', centerAttr);
    basePlane.setAttribute('aScaleSpec', scaleAttr);
    basePlane.setAttribute('aTint', tintAttr);
    basePlane.setAttribute('aVisible', visAttr);

    const useUbo = Boolean(this.frameUbo?.isWebGL2 && this.frameUbo?.group);
    const { vertexShader, fragmentShader } = buildImpostorShaders(useUbo);
    const cellSize = Math.max(1, Math.floor(this.atlasSize / this.gridCols));
    const cellInset = 0.5 / cellSize;

    const uniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uAtlas: { value: null },
        uGridCols: { value: this.gridCols },
        uGridRows: { value: this.gridRows },
        uCellInset: { value: cellInset },
        uAlphaTest: { value: IMPOSTOR_ALPHA_TEST },
        uHdrDecode: { value: this._hdrDecode }
      }
    ]);
    uniforms.uAtlas.value = this._atlasRT?.texture ?? null;

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
      fog: true
    });
    if (this.frameUbo) {
      this.frameUbo.attachToMaterial(material);
    }

    const depthShaders = buildImpostorDepthShaders();
    const depthMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uAtlas: { value: this._atlasRT?.texture ?? null },
        uGridCols: { value: this.gridCols },
        uGridRows: { value: this.gridRows },
        uCellInset: { value: cellInset },
        uAlphaTest: { value: IMPOSTOR_ALPHA_TEST }
      },
      vertexShader: depthShaders.vertexShader,
      fragmentShader: depthShaders.fragmentShader,
      side: THREE.DoubleSide,
      depthWrite: true,
      depthTest: true
    });

    const mesh = new THREE.InstancedMesh(basePlane, material, this._treeCount);
    mesh.name = 'TreeImpostorOverview';
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    mesh.visible = false;
    mesh.customDepthMaterial = depthMaterial;

    // Set identity instance matrices (transforms are decoded directly from aCenterRadius + aScaleSpec)
    const identity = new THREE.Matrix4();
    for (let i = 0; i < this._treeCount; i++) {
      mesh.setMatrixAt(i, identity);
    }
    mesh.instanceMatrix.needsUpdate = true;

    if (!bbox.isEmpty()) {
      mesh.boundingBox = bbox.clone();
      mesh.boundingSphere = new THREE.Sphere();
      bbox.getBoundingSphere(mesh.boundingSphere);
    }
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;

    this._geometry = basePlane;
    this._material = material;
    this._depthMaterial = depthMaterial;
    this._visibleAttr = visAttr;
    this._impostorMesh = mesh;

    if (this.forestsGroup) {
      this.forestsGroup.add(mesh);
      mesh.updateMatrixWorld(true);
    }

    // Re-apply active state if already in overview altitude
    if (this._active) {
      this._applyVisibilityState();
    }

    return this._treeCount;
  }

  /**
   * Update overview impostor LOD state using hysteresis [exitHeight, enterHeight].
   * Returns true if visibility changed (caller should invalidate static shadow cache).
   */
  updateForCameraHeight(camHeight) {
    if (this._disposed || !Number.isFinite(camHeight)) return false;
    const nextActive = resolveImpostorActive(
      camHeight,
      this._active,
      this.enterHeight,
      this.exitHeight
    );
    // Do not activate impostors if the atlas is not yet baked or there are no trees
    const effectiveActive = nextActive && this._atlasBaked && this._treeCount > 0 && !this._contextLost;
    if (effectiveActive === this._active) {
      return false;
    }
    this._active = effectiveActive;
    this._applyVisibilityState();
    return true;
  }

  /**
   * Keep faded forests (troops inside woods or cutawayAll) strictly on 3D BranchMesh
   * crowns and hidden inside the impostor batch — NEVER hides faded woods!
   */
  setSourceFaded(source, fade) {
    if (this._disposed || !source) return false;
    const slice = this._sourceToSlice.get(source);
    if (!slice) return false;

    const nextFaded = Boolean(fade);
    if (slice.faded === nextFaded) return false;
    slice.faded = nextFaded;

    if (this._visibleAttr) {
      const arr = this._visibleAttr.array;
      const val = nextFaded ? 0.0 : 1.0;
      const end = slice.startIndex + slice.count;
      for (let i = slice.startIndex; i < end; i++) {
        arr[i] = val;
      }
      this._visibleAttr.needsUpdate = true;
    }

    if (this._active) {
      this._applySliceSourceVisibility(slice, !nextFaded);
      this._applySharedTrunkVisibility(true);
    }
    return true;
  }

  _applySharedTrunkVisibility(active) {
    for (const [trunkMesh, slices] of this._sharedTrunks.entries()) {
      const baseVis = this._baseVisibility.get(trunkMesh) ?? true;
      let anyFaded = false;
      for (const s of slices) {
        if (s.faded) {
          anyFaded = true;
          break;
        }
      }
      const useImpostor = active && !anyFaded;
      trunkMesh.visible = !useImpostor && baseVis;
    }
  }

  _applySliceSourceVisibility(slice, useImpostorForSlice) {
    const show3D = !useImpostorForSlice;
    for (let i = 0; i < slice.canopyMeshes.length; i++) {
      const m = slice.canopyMeshes[i];
      const baseVis = this._baseVisibility.get(m) ?? true;
      m.visible = show3D && baseVis;
    }
    for (let i = 0; i < slice.trunkMeshes.length; i++) {
      const m = slice.trunkMeshes[i];
      const baseVis = this._baseVisibility.get(m) ?? true;
      m.visible = show3D && baseVis;
    }
  }

  _applyVisibilityState() {
    const active = this._active && this._atlasBaked && !this._contextLost && this._treeCount > 0;
    if (this._impostorMesh) {
      this._impostorMesh.visible = active;
    }
    for (let i = 0; i < this._slices.length; i++) {
      const slice = this._slices[i];
      // Faded forests ALWAYS keep 3D crowns active even in overview!
      const useImpostor = active && !slice.faded;
      this._applySliceSourceVisibility(slice, useImpostor);
    }
    this._applySharedTrunkVisibility(active);
  }

  _restoreAllSourceMeshes() {
    for (let i = 0; i < this._slices.length; i++) {
      this._applySliceSourceVisibility(this._slices[i], false);
    }
    this._applySharedTrunkVisibility(false);
  }

  onContextLost() {
    this._contextLost = true;
    this._atlasBaked = false;
    this._needsRebake = true;
    if (this._atlasRT) {
      this._atlasRT.dispose();
      this._atlasRT = null;
    }
    if (this._material) {
      this._material.uniforms.uAtlas.value = null;
    }
    if (this._depthMaterial) {
      this._depthMaterial.uniforms.uAtlas.value = null;
    }
    if (this._active) {
      this._active = false;
      this._applyVisibilityState();
    }
  }

  onContextRestored(renderer, lighting = {}, camHeight = null) {
    if (this._disposed) return false;
    this._contextLost = false;
    this._needsRebake = true;
    const ok = this.bakeAtlas(renderer, lighting);
    if (ok && Number.isFinite(camHeight)) {
      this.updateForCameraHeight(camHeight);
    }
    return ok;
  }

  _disposeImpostorMesh() {
    if (this._impostorMesh) {
      if (this._impostorMesh.parent) {
        this._impostorMesh.parent.remove(this._impostorMesh);
      }
      this._impostorMesh.dispose();
      this._impostorMesh = null;
    }
    if (this._geometry) {
      this._geometry.dispose();
      this._geometry = null;
    }
    if (this._material) {
      this._material.dispose();
      this._material = null;
    }
    if (this._depthMaterial) {
      this._depthMaterial.dispose();
      this._depthMaterial = null;
    }
    this._visibleAttr = null;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._active = false;
    this._restoreAllSourceMeshes();
    this._disposeImpostorMesh();
    if (this._atlasRT) {
      this._atlasRT.dispose();
      this._atlasRT = null;
    }
    this._atlasBaked = false;
    this._needsRebake = false;
    this._slices.length = 0;
    this._sourceToSlice.clear();
    this._sharedTrunks.clear();
    this._treeCount = 0;
  }
}
