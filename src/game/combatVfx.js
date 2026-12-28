// Zero-Allocation GPU-Instanced Combat VFX Bank for Contact Front
// Replaces per-shot / per-explosion Mesh+Material allocations and runtime 8-octave FBM
// with pre-allocated InstancedMesh pools (swap-remove), a 256x256 seamless tileable FBM
// DataTexture (2 taps/pixel), O(1) terrain height-grid bounce, view-aligned HDR tracer
// ribbons with screen-space width floor, directional multi-lobe muzzle flashes, a 4-slot
// pooled muzzle PointLight ring, and surface/caliber-aware ballistic impact bursts.

import * as THREE from 'three';

const TAU = Math.PI * 2;
const EMBER_LIFT = .65;
const DEFAULT_BOUNDS = Object.freeze({
  minX: -480,
  maxX: 480,
  minZ: -320,
  maxZ: 320,
  width: 960,
  depth: 640
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ============================================================================
// 1. PRE-BAKED 256x256 SEAMLESS TILEABLE FBM DATA TEXTURE (2 taps/pixel in GLSL)
// ============================================================================

function hashPeriodic(ix, iy, period, seed) {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let n = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}

function periodicNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hashPeriodic(ix, iy, period, seed);
  const n10 = hashPeriodic(ix + 1, iy, period, seed);
  const n01 = hashPeriodic(ix, iy + 1, period, seed);
  const n11 = hashPeriodic(ix + 1, iy + 1, period, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u, v, basePeriod, octaves, seed, ridged = false) {
  let sum = 0;
  let amp = 0.52;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    let n = periodicNoise(u, v, period, seed + o * 31);
    if (ridged) n = 1.0 - Math.abs(n * 2.0 - 1.0);
    sum += n * amp;
    norm += amp;
    period *= 2;
    amp *= 0.5;
  }
  return clamp(sum / norm, 0, 1);
}

export function createSeamlessFbmTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const inv = 1 / size;
  for (let y = 0; y < size; y++) {
    const v = y * inv;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const u = x * inv;
      const idx = (row + x) * 4;
      // R: billowy low-frequency 4-octave FBM
      const r = periodicFbm(u, v, 4, 4, 11, false);
      // G: fine wispy detail 4-octave FBM (phase shifted)
      const g = periodicFbm(u + 0.37, v + 0.61, 8, 4, 97, false);
      // B: crisp ridged turbulence for fire tongues & blast streaks
      const b = periodicFbm(u + 0.19, v + 0.43, 6, 3, 211, true);
      // A: micro-grain detail for smoke wisps & droplets
      const a = periodicFbm(u + 0.71, v + 0.13, 12, 3, 389, false);
      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(g * 255);
      data[idx + 2] = Math.round(b * 255);
      data[idx + 3] = Math.round(a * 255);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return { texture, data, size };
}

let _sharedFbmEntry = null;
let _sharedFbmRefs = 0;

export function acquireSharedFbmTexture(size = 256) {
  if (!_sharedFbmEntry || _sharedFbmEntry.size !== size) {
    _sharedFbmEntry = createSeamlessFbmTexture(size);
    _sharedFbmRefs = 0;
  }
  _sharedFbmRefs++;
  return _sharedFbmEntry.texture;
}

export function releaseSharedFbmTexture(texture) {
  if (!texture) return;
  if (_sharedFbmEntry && texture === _sharedFbmEntry.texture) {
    _sharedFbmRefs = Math.max(0, _sharedFbmRefs - 1);
    if (_sharedFbmRefs === 0) {
      _sharedFbmEntry.texture.dispose();
      _sharedFbmEntry = null;
    }
  } else {
    texture.dispose?.();
  }
}

export function getSharedFbmRefCount() {
  return _sharedFbmRefs;
}

// ============================================================================
// 2. O(1) PRE-SAMPLED TERRAIN HEIGHT GRID (ZERO PER-SPARK getSurfaceY() CALLS)
// ============================================================================

export function createHeightGrid(getSurfaceY, bounds = DEFAULT_BOUNDS, cols = 192, rows = 128) {
  const b = bounds || DEFAULT_BOUNDS;
  const minX = b.minX ?? -480;
  const maxX = b.maxX ?? 480;
  const minZ = b.minZ ?? -320;
  const maxZ = b.maxZ ?? 320;
  const width = Math.max(1, maxX - minX);
  const depth = Math.max(1, maxZ - minZ);
  const invW = (cols - 1) / width;
  const invD = (rows - 1) / depth;
  const data = new Float32Array(cols * rows);
  let built = false;

  function rebuild() {
    if (typeof getSurfaceY !== 'function') {
      data.fill(0);
      built = true;
      return;
    }
    const stepX = width / (cols - 1);
    const stepZ = depth / (rows - 1);
    for (let rz = 0; rz < rows; rz++) {
      const wz = minZ + rz * stepZ;
      const rowOff = rz * cols;
      for (let cx = 0; cx < cols; cx++) {
        const wx = minX + cx * stepX;
        const y = getSurfaceY(wx, wz);
        data[rowOff + cx] = Number.isFinite(y) ? y : 0;
      }
    }
    built = true;
  }

  function sample(x, z) {
    if (!built) rebuild();
    const gx = clamp((x - minX) * invW, 0, cols - 1.0001);
    const gz = clamp((z - minZ) * invD, 0, rows - 1.0001);
    const ix = gx | 0;
    const iz = gz | 0;
    const fx = gx - ix;
    const fz = gz - iz;
    const r0 = iz * cols + ix;
    const r1 = r0 + cols;
    const h00 = data[r0];
    const h10 = data[r0 + 1];
    const h01 = data[r1];
    const h11 = data[r1 + 1];
    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  }

  return { sample, rebuild, cols, rows, data };
}

// ============================================================================
// 3. WEAPON / CALIBER CLASSIFICATION PROFILES
// ============================================================================

const FACTION_TRAIL_COLORS = Object.freeze({
  severia: Object.freeze([3.05, 0.68, 0.28]),
  orelia: Object.freeze([2.85, 2.02, 0.58])
});

export function classifyWeaponProfile(opts = {}) {
  const rawCal = Number(opts.caliberMm);
  const w = String(opts.weaponKind || opts.weapon || '').toLowerCase();
  const faction = opts.faction === 'severia' ? 'severia' : 'orelia';
  const baseCol = FACTION_TRAIL_COLORS[faction];

  const isRocket =
    (Number.isFinite(rawCal) && rawCal >= 80 && rawCal <= 95) ||
    w.includes('thermo') ||
    w.includes('atgm') ||
    w.includes('rpg') ||
    w.includes('at4') ||
    w.includes('rocket');

  const isAuto =
    !isRocket &&
    ((Number.isFinite(rawCal) && rawCal >= 20 && rawCal < 80) ||
      Boolean(opts.isAuto) ||
      w.includes('30mm') ||
      w.includes('auto') ||
      w.includes('btr') ||
      w.includes('ifv'));

  const isCannon =
    !isRocket &&
    !isAuto &&
    ((Number.isFinite(rawCal) && rawCal >= 100) ||
      Boolean(opts.isCannon) ||
      w.includes('125') ||
      w.includes('100') ||
      w.includes('122') ||
      w.includes('at_gun') ||
      w.includes('atgun') ||
      w.includes('mt12') ||
      w.includes('cannon') ||
      w.includes('tank'));

  const isMg =
    !isRocket &&
    !isCannon &&
    !isAuto &&
    ((Number.isFinite(rawCal) && rawCal >= 7.0 && rawCal < 20) ||
      w === 'mg' ||
      w.includes('lmg') ||
      w.includes('hmg') ||
      Boolean(opts.coax));

  if (isCannon) {
    return {
      tier: 'cannon',
      caliberMm: Number.isFinite(rawCal) ? rawCal : 125,
      speed: 390,
      ribbonLen: 26.0,
      halfWidth: 0.29,
      minScreenPx: 4.4,
      burstCount: 1,
      burstDelaySec: 0,
      burstSpread: 0,
      brakeGain: 1.25,
      flashLen: 5.4,
      flashRad: 2.35,
      lightIntensity: 105,
      lightDecaySec: 0.11,
      smokeSize: 4.2,
      contrailStep: 0,
      shockRing: true,
      ejectCasing: false,
      casingScale: 0,
      coreBoost: 1.45,
      trailR: Math.min(3.5, baseCol[0] * 1.15),
      trailG: Math.min(3.2, baseCol[1] * 1.1 + 0.55),
      trailB: Math.min(2.2, baseCol[2] + 0.35),
      heavy: true
    };
  }

  if (isRocket) {
    return {
      tier: 'rocket',
      caliberMm: Number.isFinite(rawCal) ? rawCal : 84,
      speed: 145,
      ribbonLen: 9.8,
      halfWidth: 0.24,
      minScreenPx: 3.8,
      burstCount: 1,
      burstDelaySec: 0,
      burstSpread: 0,
      brakeGain: 0.6,
      flashLen: 3.4,
      flashRad: 1.65,
      lightIntensity: 74,
      lightDecaySec: 0.095,
      smokeSize: 3.4,
      contrailStep: 4.0,
      shockRing: false,
      ejectCasing: false,
      casingScale: 0,
      coreBoost: 1.65,
      trailR: 3.45,
      trailG: 1.52,
      trailB: 0.36,
      heavy: true
    };
  }

  if (isAuto) {
    return {
      tier: 'autocannon',
      caliberMm: Number.isFinite(rawCal) ? rawCal : 30,
      speed: 305,
      ribbonLen: 15.5,
      halfWidth: 0.165,
      minScreenPx: 3.2,
      burstCount: 2,
      burstDelaySec: 0.055,
      burstSpread: 0.75,
      brakeGain: 0.92,
      flashLen: 3.15,
      flashRad: 1.38,
      lightIntensity: 54,
      lightDecaySec: 0.088,
      smokeSize: 2.1,
      contrailStep: 15.0,
      shockRing: false,
      ejectCasing: true,
      casingScale: 1.85,
      coreBoost: 1.3,
      trailR: 3.25,
      trailG: Math.max(1.38, baseCol[1] * 1.05),
      trailB: Math.max(0.42, baseCol[2] * 0.9),
      heavy: true
    };
  }

  if (isMg) {
    return {
      tier: 'mg',
      caliberMm: Number.isFinite(rawCal) ? rawCal : 7.62,
      speed: 255,
      ribbonLen: 11.2,
      halfWidth: 0.092,
      minScreenPx: 2.45,
      burstCount: 3,
      burstDelaySec: 0.045,
      burstSpread: 0.55,
      brakeGain: 0.28,
      flashLen: 1.95,
      flashRad: 0.76,
      lightIntensity: 34,
      lightDecaySec: 0.075,
      smokeSize: 1.15,
      contrailStep: 0,
      shockRing: false,
      ejectCasing: true,
      casingScale: 1.15,
      coreBoost: 1.12,
      trailR: baseCol[0],
      trailG: baseCol[1],
      trailB: baseCol[2],
      heavy: false
    };
  }

  return {
    tier: 'rifle',
    caliberMm: Number.isFinite(rawCal) ? rawCal : 5.45,
    speed: 240,
    ribbonLen: 8.6,
    halfWidth: 0.072,
    minScreenPx: 2.05,
    burstCount: 2,
    burstDelaySec: 0.045,
    burstSpread: 0.42,
    brakeGain: 0.12,
    flashLen: 1.48,
    flashRad: 0.56,
    lightIntensity: 26,
    lightDecaySec: 0.065,
    smokeSize: 0.85,
    contrailStep: 0,
    shockRing: false,
    ejectCasing: true,
    casingScale: 0.95,
    coreBoost: 1.0,
    trailR: baseCol[0],
    trailG: baseCol[1],
    trailB: baseCol[2],
    heavy: false
  };
}

// ============================================================================
// 4. PROCEDURAL MULTI-LOBE DIRECTIONAL MUZZLE FLASH GEOMETRY (ZERO .GLB EDITS)
// ============================================================================

function buildMuzzleFlashGeometry() {
  // 5 crossed quads:
  //   0, 1: Forward axial flame tongue (horizontal XZ + vertical YZ planes, z: 0..1) -> aLobe = 0
  //   2, 3: Lateral muzzle-brake side vents (horizontal + tilted planes sweeping +/-X) -> aLobe = 1
  //   4:    Camera-facing starburst chamber core at z = 0.06 -> aLobe = 2
  const positions = [];
  const uvs = [];
  const lobes = [];
  const indices = [];
  let vBase = 0;

  function addQuad(p0, p1, p2, p3, lobeId) {
    positions.push(...p0, ...p1, ...p2, ...p3);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    lobes.push(lobeId, lobeId, lobeId, lobeId);
    indices.push(vBase, vBase + 1, vBase + 2, vBase, vBase + 2, vBase + 3);
    vBase += 4;
  }

  // Axial horizontal plane (visible from tactical overhead RTT camera!)
  addQuad([-0.46, 0, 0.0], [0.46, 0, 0.0], [0.46, 0, 1.0], [-0.46, 0, 1.0], 0);
  // Axial vertical plane (visible from low oblique camera!)
  addQuad([0, -0.46, 0.0], [0, 0.46, 0.0], [0, 0.46, 1.0], [0, -0.46, 1.0], 0);

  // Lateral muzzle-brake side vents (left & right baffles angled slightly forward)
  // UV.y = 0 at barrel port, UV.y = 1 at vent tip
  addQuad(
    [0.04, 0, 0.06],
    [0.04, 0, 0.36],
    [1.0, 0, 0.56],
    [1.0, 0, 0.14],
    1
  );
  addQuad(
    [-0.04, 0, 0.36],
    [-0.04, 0, 0.06],
    [-1.0, 0, 0.14],
    [-1.0, 0, 0.56],
    1
  );
  // Subtle vertical thickness to side vents so low side angles read sharply too
  addQuad(
    [0.04, -0.18, 0.2],
    [0.04, 0.18, 0.2],
    [0.95, 0.24, 0.34],
    [0.95, -0.24, 0.34],
    1
  );
  addQuad(
    [-0.04, 0.18, 0.2],
    [-0.04, -0.18, 0.2],
    [-0.95, -0.24, 0.34],
    [-0.95, 0.24, 0.34],
    1
  );

  // Camera-facing starburst core billboard (position.xy used as billboard offsets in VS)
  addQuad([-0.55, -0.55, 0.06], [0.55, -0.55, 0.06], [0.55, 0.55, 0.06], [-0.55, 0.55, 0.06], 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aLobe', new THREE.Float32BufferAttribute(lobes, 1));
  geo.setIndex(indices);
  return geo;
}

// ============================================================================
// 5. CUSTOM GLSL SHADERS (2-TAP FBM TEXTURE + VIEW-ALIGNED HDR RIBBONS)
// ============================================================================

const TRACER_VERT = `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute vec4 aColor;
  attribute vec4 aStyle; // x: worldHalfWidth, y: minScreenPx, z: opacity, w: coreBoost
  uniform float uViewportH;
  uniform vec3 uCamForward;
  uniform float uIsOrtho;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec2 vMeta; // x: opacity, y: coreBoost

  void main() {
    vUv = uv;
    vColor = aColor;
    vMeta = aStyle.zw;

    float along = position.x + 0.5;
    vec3 seg = aEnd - aStart;
    float segLen = length(seg);
    vec3 flightDir = segLen > 0.0001 ? seg / segLen : vec3(0.0, 0.0, 1.0);
    vec3 center = mix(aStart, aEnd, along);

    vec3 viewDir = uIsOrtho > 0.5 ? uCamForward : (cameraPosition - center);
    float vLen = length(viewDir);
    viewDir = vLen > 0.0001 ? viewDir / vLen : vec3(0.0, 1.0, 0.0);

    vec3 side = cross(viewDir, flightDir);
    float sLen = length(side);
    if (sLen < 0.0001) {
      vec3 fallbackUp = abs(flightDir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 fbSide = cross(fallbackUp, flightDir);
      float fbLen = length(fbSide);
      side = fbLen > 0.0001 ? fbSide / fbLen : vec3(1.0, 0.0, 0.0);
    } else {
      side /= sLen;
    }

    vec4 clipCenter = projectionMatrix * viewMatrix * vec4(center, 1.0);
    float projScale = max(0.0001, abs(projectionMatrix[1][1]));
    float vpH = max(1.0, uViewportH);
    float depthW = uIsOrtho > 0.5 ? 1.0 : max(2.5, clipCenter.w);
    float worldPerPx = (2.0 * depthW) / (projScale * vpH);
    float maxHalfWidth = max(aStyle.x * 6.0, 1.65);
    float halfWidth = min(max(aStyle.x, aStyle.y * worldPerPx * 0.5), maxHalfWidth);

    // Subtle taper toward tail for aerodynamic spear silhouette
    float widthTaper = mix(0.42, 1.0, smoothstep(0.0, 0.72, along));
    vec3 worldPos = center + side * (position.y * 2.0 * halfWidth * widthTaper);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const TRACER_FRAG = `
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec2 vMeta;

  vec3 softHdr(vec3 c, float ceilVal) {
    float m = max(c.r, max(c.g, c.b));
    return m > ceilVal ? c * (ceilVal / m) : c;
  }

  void main() {
    float u = vUv.x; // 0 = tail, 1 = head
    float v = abs(vUv.y * 2.0 - 1.0); // 0 = center, 1 = edge

    float crossGlow = exp(-v * v * 4.2);
    float hotSpine = exp(-v * v * 15.0);
    float headCap = 1.0 - smoothstep(0.92, 1.0, u);
    float tailFade = smoothstep(0.0, 0.14, u) * pow(max(0.0001, u), 1.25);

    // Crisp incandescent white-yellow leading core -> fiery faction trail (soft-capped to prevent bloom washout)
    float headCore = smoothstep(0.60, 0.94, u) * exp(-v * v * 9.0) * headCap;
    float boost = min(1.35, vMeta.y);
    vec3 coreCol = vec3(2.55, 2.22, 1.52) * boost;
    vec3 midCol = mix(vColor.rgb * 0.95, vec3(2.35, 1.82, 0.92), hotSpine * 0.58 * u);
    vec3 col = softHdr(mix(midCol, coreCol, clamp(headCore * 0.92, 0.0, 1.0)), 2.55);

    float alpha = (crossGlow * 0.65 + hotSpine * 0.52 + headCore * 0.42) * tailFade * headCap * vMeta.x;
    if (alpha <= 0.004) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const MUZZLE_VERT = `
  attribute float aLobe;
  attribute vec4 aOrigin; // xyz = world origin, w = scaleLen
  attribute vec4 aDir;    // xyz = unit forward dir, w = scaleRad
  attribute vec4 aStyle;  // x = age (0..1), y = seed, z = brakeGain, w = intensityGain
  varying vec2 vUv;
  varying float vLobe;
  varying vec4 vStyle;

  void main() {
    vUv = uv;
    vLobe = aLobe;
    vStyle = aStyle;

    vec3 fwd = aDir.xyz;
    float fLen = length(fwd);
    fwd = fLen > 0.0001 ? fwd / fLen : vec3(0.0, 0.0, 1.0);
    vec3 refUp = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 rawRight = cross(refUp, fwd);
    float rLen = length(rawRight);
    vec3 right = rLen > 0.0001 ? rawRight / rLen : vec3(1.0, 0.0, 0.0);
    vec3 up = cross(fwd, right);

    float age = clamp(aStyle.x, 0.0, 1.0);
    float pop = 0.72 + 0.45 * sin(clamp(age * 1.45, 0.0, 1.0) * 3.14159);
    float lenScale = aOrigin.w * pop;
    float radScale = aDir.w * pop;

    vec3 worldPos;
    if (aLobe > 1.5) {
      // Camera-facing starburst chamber core
      float coreR = radScale * 1.12;
      vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      float rot = aStyle.y * 6.2831;
      float c = cos(rot), s = sin(rot);
      vec2 rp = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
      worldPos = aOrigin.xyz + fwd * (position.z * lenScale) + (camRight * rp.x + camUp * rp.y) * coreR;
    } else if (aLobe > 0.5) {
      // Lateral muzzle-brake side vents (scaled by brakeGain)
      float bGain = aStyle.z;
      float sideLen = radScale * 1.38 * bGain;
      float sideThick = radScale * 0.65 * clamp(bGain, 0.0, 1.25);
      worldPos = aOrigin.xyz
        + right * (position.x * sideLen)
        + up * (position.y * sideThick)
        + fwd * (position.z * lenScale * 0.85);
    } else {
      // Forward axial supersonic flame tongue
      worldPos = aOrigin.xyz
        + right * (position.x * radScale * 1.15)
        + up * (position.y * radScale * 1.15)
        + fwd * (position.z * lenScale);
    }

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const MUZZLE_FRAG = `
  uniform sampler2D uFbmTex;
  varying vec2 vUv;
  varying float vLobe;
  varying vec4 vStyle;

  vec3 softHdr(vec3 c, float ceilVal) {
    float m = max(c.r, max(c.g, c.b));
    return m > ceilVal ? c * (ceilVal / m) : c;
  }

  void main() {
    float age = clamp(vStyle.x, 0.0, 1.0);
    float seed = vStyle.y;
    float gain = min(1.30, vStyle.w);
    float life = pow(max(0.0001, 1.0 - age), 1.35);

    vec4 outColor;
    if (vLobe > 1.5) {
      // Hot starburst chamber core (soft-capped for local punch without full-field bloom strobe)
      vec2 p = (vUv - 0.5) * 2.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = r > 0.0001 ? atan(p.y, p.x) : 0.0;
      float rays = pow(max(0.0001, abs(cos(ang * 3.0 + seed * 5.0))), 3.5) * 0.55
                 + pow(max(0.0001, abs(sin(ang * 5.0 - seed * 7.0))), 5.0) * 0.45;
      float core = 1.0 - smoothstep(0.0, 0.50, r);
      float spike = (1.0 - smoothstep(0.12, 0.94, r)) * rays;
      float alpha = (core * 1.05 + spike * 0.78) * life;
      if (alpha <= 0.005) discard;
      vec3 col = softHdr(mix(vec3(1.95, 0.88, 0.18), vec3(2.65, 2.22, 1.38), clamp(core, 0.0, 1.0)) * gain, 2.65);
      outColor = vec4(col, clamp(alpha, 0.0, 0.95));
    } else {
      // Flame tongue (axial or lateral brake vent): vUv.y = 0 at muzzle port -> 1 at flame tip
      float along = vUv.y;
      float across = abs(vUv.x * 2.0 - 1.0);
      float n = texture2D(uFbmTex, vec2(vUv.x * 0.9 + seed, along * 1.1 - age * 0.65)).b;
      float envelope = mix(0.28, 0.95, smoothstep(0.0, 0.22, along)) * (1.0 - smoothstep(0.32, 1.0, along));
      float flameWidth = max(0.05, envelope * (0.72 + n * 0.48));
      float radial = 1.0 - smoothstep(flameWidth * 0.25, flameWidth, across);
      float tipFade = 1.0 - smoothstep(0.75 - n * 0.22, 1.0, along);
      float rootFade = smoothstep(0.0, 0.06, along);
      float density = radial * tipFade * rootFade * life;
      if (density <= 0.005) discard;

      float heat = clamp((1.0 - along * 0.82) * (1.0 - across * 0.55) + n * 0.22, 0.0, 1.2);
      vec3 col = mix(vec3(1.85, 0.58, 0.08), vec3(2.35, 1.38, 0.36), smoothstep(0.2, 0.65, heat));
      col = mix(col, vec3(2.65, 2.28, 1.48), smoothstep(0.65, 1.0, heat));
      outColor = vec4(softHdr(col * gain, 2.65), clamp(density * (vLobe > 0.5 ? 0.82 : 0.95), 0.0, 0.95));
    }

    gl_FragColor = outColor;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Soft-particle depth & analytical ground-height feathering GLSL helper.
// Uses hardware DepthTexture fade when bound (uUseSceneDepth > 0.5) and
// seamless analytical ground-height + FBM edge feathering always (0 extra VRAM!).
const SOFT_DEPTH_GLSL = `
  uniform sampler2D uSceneDepth;
  uniform float uUseSceneDepth;
  uniform vec2 uCameraNearFar;
  uniform vec2 uInvResolution;
  uniform float uIsOrtho;

  float linearizeSceneDepth(float dSample) {
    float nearP = uCameraNearFar.x;
    float farP = uCameraNearFar.y;
    if (uIsOrtho > 0.5) {
      return mix(nearP, farP, dSample);
    }
    float z = dSample * 2.0 - 1.0;
    return (2.0 * nearP * farP) / max(0.0001, farP + nearP - z * (farP - nearP));
  }

  float computeSoftFeather(float worldY, float groundY, float softRange, float noiseMod, float viewZ) {
    float hAbove = (worldY - groundY) + (noiseMod - 0.5) * softRange * 0.48;
    float groundFade = smoothstep(-softRange * 0.28, softRange * 0.88, hAbove);
    if (uUseSceneDepth > 0.5) {
      float dSample = texture2D(uSceneDepth, gl_FragCoord.xy * uInvResolution).r;
      float sceneDepth = linearizeSceneDepth(dSample);
      float fragDepth = -viewZ;
      float depthFade = smoothstep(0.0, max(0.35, softRange), sceneDepth - fragDepth);
      return groundFade * depthFade;
    }
    return groundFade;
  }
`;

const BILLBOARD_INSTANCED_VERT = `
  attribute vec4 aPosSize; // xyz = world pos, w = sizeX
  attribute vec4 aAnim;    // x = age (0..1), y = seed, z = rot, w = sizeY
  attribute vec4 aColor;   // rgb = tint/color, w = opacity
  attribute vec4 aExtra;   // x = ember, y = mode, z = timeOff, w = groundY
  varying vec2 vUv;
  varying vec4 vAnim;
  varying vec4 vColor;
  varying vec4 vExtra;
  varying vec3 vWorldPos;
  varying float vSoftRange;
  varying float vViewZ;

  void main() {
    vUv = uv;
    vAnim = aAnim;
    vColor = aColor;
    vExtra = aExtra;

    float c = cos(aAnim.z);
    float s = sin(aAnim.z);
    vec2 scaled = vec2(position.x * aPosSize.w, position.y * aAnim.w);
    vec2 rotPos = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 worldPos = aPosSize.xyz + camRight * rotPos.x + camUp * rotPos.y;
    vWorldPos = worldPos;
    vSoftRange = clamp(max(aPosSize.w, aAnim.w) * 0.24, 0.45, 3.2);

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    // Gentle spherical depth push-forward prevents hard billboard-ground/hull slicing
    float zBias = min(aPosSize.w * 0.16, max(0.0, (-mvPos.z - 2.0) * 0.12));
    mvPos.z += zBias;
    vViewZ = mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FLASH_FRAG = `
  varying vec2 vUv;
  varying vec4 vAnim;
  varying vec4 vColor;
  varying vec4 vExtra;

  vec3 softHdr(vec3 c, float ceilVal) {
    float m = max(c.r, max(c.g, c.b));
    return m > ceilVal ? c * (ceilVal / m) : c;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float age = clamp(vAnim.x, 0.0, 1.0);
    float seed = vAnim.y;
    float ang = r > 0.0001 ? atan(p.y, p.x) : 0.0;
    float spikes = pow(max(0.0001, abs(cos(ang * 3.0 + seed))), 3.5) * 0.55
                 + pow(max(0.0001, abs(sin(ang * 5.0 - seed * 1.4))), 5.0) * 0.45;
    float core = pow(max(0.0001, 1.0 - smoothstep(0.0, 0.44, r)), 1.35);
    float rays = (1.0 - smoothstep(0.12, 0.92, r)) * spikes;
    float intensity = (core * 1.05 + rays * 0.72) * (1.0 - age) * vColor.w;
    if (intensity <= 0.004) discard;
    vec3 col = softHdr(mix(vColor.rgb, vec3(2.62, 2.18, 1.38), clamp(core, 0.0, 1.0)), 2.62);
    gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FIREBALL_FRAG = `
  uniform sampler2D uFbmTex;
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vAnim;
  varying vec4 vColor;
  varying vec4 vExtra;
  varying vec3 vWorldPos;
  varying float vSoftRange;
  varying float vViewZ;
  ${SOFT_DEPTH_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r2 = dot(p, p);
    if (r2 > 0.94) discard;
    float groundY = vExtra.w;
    if (vWorldPos.y < groundY - vSoftRange * 0.65) discard;
    float r = sqrt(r2);

    float age = vAnim.x;
    float seed = vAnim.y;
    float t = uTime + vExtra.z;
    vec2 uv1 = vUv * 0.72 + vec2(seed * 0.17, -t * 0.24 + seed * 0.09);
    vec4 s1 = texture2D(uFbmTex, uv1);
    vec2 uv2 = vUv * 1.38 - vec2(seed * 0.11, -t * 0.32) + (s1.rg - 0.5) * 0.28;
    vec4 s2 = texture2D(uFbmTex, uv2);
    float turb = s1.r * 0.52 + s2.g * 0.28 + s2.b * 0.20;

    float warpedR = r + (0.48 - turb) * 0.38;
    float density = 1.0 - smoothstep(0.30, 0.98, warpedR);
    float softFade = computeSoftFeather(vWorldPos.y, groundY, vSoftRange * 0.82, turb, vViewZ);
    if (density * softFade <= 0.004) discard;

    float z = sqrt(max(0.001, 1.0 - min(0.99, r2)));
    vec3 N = normalize(vec3(p.x + (s1.r - 0.5) * 0.7, p.y + (s2.g - 0.5) * 0.7, z));
    float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);

    float coreFalloff = 1.0 - smoothstep(0.04, 0.92, r);
    float heat = clamp((1.38 - age * 1.28) * (0.52 + coreFalloff * 0.58) + (turb - 0.36) * 0.86, 0.0, 1.38);

    vec3 sootDark = vec3(0.036, 0.034, 0.036) * (0.55 + sunLit * 0.72);
    vec3 deepCrimson = vec3(0.92, 0.16, 0.02);
    vec3 blazingOrange = vec3(2.05, 0.65, 0.08);
    vec3 hotGold = vec3(2.48, 1.42, 0.32);
    vec3 whiteCore = vec3(2.78, 2.25, 1.38);

    vec3 col = mix(sootDark, deepCrimson, smoothstep(0.16, 0.38, heat));
    col = mix(col, blazingOrange, smoothstep(0.36, 0.64, heat));
    col = mix(col, hotGold, smoothstep(0.64, 0.90, heat));
    col = mix(col, whiteCore, smoothstep(0.90, 1.18, heat));

    float fadeIn = smoothstep(0.0, 0.05, age);
    float fadeOut = 1.0 - smoothstep(0.24, 1.0, age);
    gl_FragColor = vec4(col, clamp(density * softFade * fadeIn * fadeOut * 0.95 * vColor.w, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Unified 2-tap FBM plume shader with ground-height & depth feathering + fire backlight:
//   mode 0 = dark soot smoke w/ HDR orange base ember scattering
//   mode 1 = dust / masonry / gunsmoke / barrel wisp / contrail plume
//   mode 2 = crisp sunlit vertical water splash spray column
const PLUME_FRAG = `
  uniform sampler2D uFbmTex;
  uniform float uTime;
  uniform vec4 uFireLightPos; // xyz = active fire/muzzle world pos, w = glow strength
  varying vec2 vUv;
  varying vec4 vAnim;
  varying vec4 vColor;
  varying vec4 vExtra; // x = ember, y = mode, z = timeOff, w = groundY
  varying vec3 vWorldPos;
  varying float vSoftRange;
  varying float vViewZ;
  ${SOFT_DEPTH_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r2 = dot(p, p);
    if (r2 > 0.94) discard;
    float groundY = vExtra.w;
    if (vWorldPos.y < groundY - vSoftRange * 0.65) discard;
    float r = sqrt(r2);

    float age = vAnim.x;
    float seed = vAnim.y;
    float mode = vExtra.y;
    float t = uTime + vExtra.z;

    vec4 outColor;
    if (mode > 1.5) {
      // Water splash column (stretched vertically; foamy sunlit white-cyan spray in linear space!)
      vec2 uv1 = vec2(vUv.x * 1.1 + seed * 0.13, vUv.y * 1.4 - age * 0.55);
      vec4 s1 = texture2D(uFbmTex, uv1);
      vec4 s2 = texture2D(uFbmTex, uv1 * 1.9 + vec2(0.3, -age * 0.4));
      float spray = s1.g * 0.55 + s2.a * 0.45;
      float cone = mix(0.88, 0.46, vUv.y);
      float xMask = 1.0 - smoothstep(cone * 0.25, cone, abs(p.x) + (0.48 - spray) * 0.34);
      float yMask = smoothstep(-0.98, -0.45, p.y) * (1.0 - smoothstep(0.22, 0.96, p.y + (0.45 - spray) * 0.32));
      float softFade = computeSoftFeather(vWorldPos.y, groundY, min(0.65, vSoftRange * 0.55), spray, vViewZ);
      float mask = xMask * yMask * softFade;
      if (mask <= 0.005) discard;
      float fadeIn = smoothstep(0.0, 0.08, age);
      float fadeOut = 1.0 - smoothstep(0.32, 1.0, age);
      float crest = smoothstep(0.2, 0.95, spray + vUv.y * 0.28);
      vec3 col = mix(vec3(0.20, 0.30, 0.36), vec3(0.68, 0.74, 0.78), crest);
      outColor = vec4(col, clamp(mask * fadeIn * fadeOut * vColor.w, 0.0, 0.94));
    } else {
      vec2 drift = vec2(seed * 0.19 + t * 0.028, -t * 0.095 + seed * 0.11);
      vec4 s1 = texture2D(uFbmTex, vUv * 0.78 + drift);
      vec4 s2 = texture2D(uFbmTex, vUv * 1.52 - drift * 0.72 + (s1.rg - 0.5) * 0.24);
      float cloud = s1.r * 0.60 + s2.g * 0.30 + s2.a * 0.10;

      float edgeMask = 1.0 - smoothstep(0.16, 0.88, r + (0.52 - cloud) * 0.56);
      float softFade = computeSoftFeather(vWorldPos.y, groundY, vSoftRange, cloud, vViewZ);
      float combinedMask = edgeMask * softFade;
      if (combinedMask <= 0.006) discard;

      float z = sqrt(max(0.001, 1.0 - min(0.99, r2)));
      vec3 N = normalize(vec3(p.x + (s1.r - 0.5) * 0.82, p.y + (s2.g - 0.5) * 0.82, z));

      if (mode > 0.5) {
        // Dust / masonry / gunsmoke / barrel wisp / contrail plume (linearized reflectance)
        float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.45 + 0.60, 0.38, 1.18);
        float lit = clamp(sunLit * (0.78 + cloud * 0.40), 0.38, 1.24);
        vec3 baseAlbedo = vColor.rgb * vColor.rgb;
        vec3 col = baseAlbedo * lit;
        if (uFireLightPos.w > 0.01) {
          vec3 toFire = uFireLightPos.xyz - vWorldPos;
          float atten = uFireLightPos.w / (1.0 + dot(toFire, toFire) * 0.0022);
          float thin = pow(max(0.0001, clamp(1.0 - edgeMask * 0.50, 0.0, 1.0)), 1.25) * (0.45 + cloud * 0.55);
          col += vec3(0.95, 0.38, 0.09) * atten * thin * 0.55;
        }
        float fadeIn = smoothstep(0.0, 0.07, age);
        float fadeOut = 1.0 - smoothstep(0.26, 1.0, age);
        outColor = vec4(col, clamp(combinedMask * fadeIn * fadeOut * vColor.w, 0.0, 1.0));
      } else {
        // Dark soot explosion smoke column with HDR orange under-lighting
        float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);

        float coolMix = smoothstep(0.12, 0.85, age);
        vec3 darkSoot = vec3(0.014, 0.014, 0.017);
        vec3 midAsh = vec3(0.055, 0.053, 0.053);
        vec3 litPlume = vec3(0.125, 0.120, 0.116);
        vec3 smokeCol = mix(darkSoot, mix(midAsh, litPlume, coolMix * 0.55), sunLit * 0.76 + (cloud - 0.35) * 0.35);

        float underLit = clamp(-p.y * 0.55 + 0.45, 0.0, 1.0);
        float thinScat = pow(max(0.0001, 1.0 - edgeMask * 0.52), 1.45) * (0.45 + cloud * 0.65);
        float emberFactor = clamp(vExtra.x * underLit * thinScat * 1.2, 0.0, 1.1);
        vec3 emberGlow = mix(vec3(0.85, 0.14, 0.015), vec3(1.95, 0.56, 0.07), clamp(emberFactor, 0.0, 1.0));
        vec3 finalCol = smokeCol + emberGlow * emberFactor;

        float fadeIn = smoothstep(0.0, 0.10, age);
        float fadeOut = 1.0 - smoothstep(0.52, 1.0, age);
        outColor = vec4(finalCol, clamp(combinedMask * fadeIn * fadeOut * vColor.w, 0.0, 1.0));
      }
    }

    gl_FragColor = outColor;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Pooled Tactical Smoke Screen (1 draw call for all smoke screens, 2-tap FBM,
// ground-feathered volumetric shading + warm nearby fire/tracer backlight!)
const TACTICAL_SMOKE_VERT = `
  attribute vec4 aPosSize; // xyz = world pos, w = size
  attribute vec4 aParams;  // x = phase, y = seed, z = rotSpeed, w = opacity
  attribute float aGroundY;
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vParams;
  varying vec3 vWorldPos;
  varying float vGroundY;
  varying float vSoftRange;
  varying float vViewZ;

  void main() {
    vUv = uv;
    vParams = aParams;
    vGroundY = aGroundY;
    float rot = aParams.x + uTime * aParams.z;
    float c = cos(rot);
    float s = sin(rot);
    vec2 rotPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * aPosSize.w;

    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 worldPos = aPosSize.xyz + camRight * rotPos.x + camUp * rotPos.y;
    vWorldPos = worldPos;
    vSoftRange = clamp(aPosSize.w * 0.26, 1.2, 4.2);

    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    // Spherical push-forward so dense ground-hugging smoke screens never slice slopes/bridges
    float zBias = min(aPosSize.w * 0.18, max(0.0, (-mvPos.z - 2.5) * 0.14));
    mvPos.z += zBias;
    vViewZ = mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TACTICAL_SMOKE_FRAG = `
  uniform sampler2D uFbmTex;
  uniform float uTime;
  uniform vec4 uFireLightPos; // xyz = active fire/muzzle world pos, w = glow strength
  varying vec2 vUv;
  varying vec4 vParams;
  varying vec3 vWorldPos;
  varying float vGroundY;
  varying float vSoftRange;
  varying float vViewZ;
  ${SOFT_DEPTH_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r2 = dot(p, p);
    if (r2 > 0.92) discard;
    // Early buried-fragment cull BEFORE 2-tap FBM lookups (cuts overdraw!)
    if (vWorldPos.y < vGroundY - vSoftRange * 0.65) discard;
    float r = sqrt(r2);

    float t = uTime + vParams.x;
    float seed = vParams.y;
    vec2 flow = vec2(t * 0.024 + seed * 0.13, -t * 0.036 + seed * 0.09);
    vec4 s1 = texture2D(uFbmTex, vUv * 0.76 + flow);
    vec4 s2 = texture2D(uFbmTex, vUv * 1.48 - flow * 0.65 + (s1.rg - 0.5) * 0.26);
    float cloud = s1.r * 0.62 + s2.g * 0.28 + s2.a * 0.10;

    float mask = 1.0 - smoothstep(0.20, 0.88, r + (0.52 - cloud) * 0.54);
    float softFade = computeSoftFeather(vWorldPos.y, vGroundY, vSoftRange, cloud, vViewZ);
    if (mask * softFade <= 0.008) discard;

    float z = sqrt(max(0.001, 1.0 - min(0.99, r2)));
    vec3 N = normalize(vec3(p.x + (s1.r - 0.5) * 0.82, p.y + (s2.g - 0.5) * 0.82, z));
    float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);
    // Volumetric self-shadowing: physically-calibrated linear reflectance (prevents ACES+sRGB white flash!)
    float coreShadow = clamp((1.0 - r) * 0.48 + (0.45 - p.y * 0.55) * 0.42, 0.0, 1.0);
    float rimScatter = pow(max(0.0001, clamp(1.0 - z, 0.0, 1.0)), 1.85) * (0.35 + cloud * 0.65);

    vec3 deepCore = vec3(0.068, 0.080, 0.098);
    vec3 midCloud = vec3(0.24, 0.255, 0.27);
    vec3 sunCrest = vec3(0.50, 0.505, 0.48);
    float lightMix = clamp(sunLit * 0.82 + (cloud - 0.42) * 0.36 - coreShadow * 0.26, 0.0, 1.0);
    vec3 col = mix(deepCore, midCloud, smoothstep(0.0, 0.55, lightMix));
    col = mix(col, sunCrest, smoothstep(0.45, 1.0, lightMix));
    col += vec3(0.035, 0.040, 0.045) * rimScatter;

    // Soft warm backlight scattering from nearby explosions, fireballs & muzzle flashes
    if (uFireLightPos.w > 0.01) {
      vec3 toFire = uFireLightPos.xyz - vWorldPos;
      float fLen = length(toFire);
      vec3 fireDir = fLen > 0.001 ? toFire / fLen : vec3(0.0, 1.0, 0.0);
      float atten = uFireLightPos.w / (1.0 + dot(toFire, toFire) * 0.0015);
      float thinEdge = pow(max(0.0001, clamp(1.0 - mask * 0.55, 0.0, 1.0)), 1.35) * (0.45 + cloud * 0.65);
      float dirFacing = clamp(dot(N, fireDir) * 0.5 + 0.55, 0.15, 1.0);
      col += vec3(0.85, 0.34, 0.08) * atten * thinEdge * dirFacing * 0.65;
    }

    float alpha = clamp(pow(max(0.0001, mask), 0.90) * softFade * vParams.w * 0.80, 0.0, 0.84);
    if (alpha <= 0.008) discard;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Pooled Ground Rings (shockwave = 0, dust wave = 1, water ripple = 2, muzzle blast ring = 3)
const RING_VERT = `
  attribute vec4 aPosScale; // xyz = world pos, w = radiusScale
  attribute vec4 aParams;   // x = age (0..1), y = seed, z = mode, w = opacity
  varying vec2 vUv;
  varying vec4 vParams;

  void main() {
    vUv = uv;
    vParams = aParams;
    vec3 wp = aPosScale.xyz + vec3(position.x * aPosScale.w, 0.0, -position.y * aPosScale.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const RING_FRAG = `
  uniform sampler2D uFbmTex;
  varying vec2 vUv;
  varying vec4 vParams;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    if (d > 1.0) discard;

    float age = vParams.x;
    float seed = vParams.y;
    float mode = vParams.z;
    float op = vParams.w;

    vec4 outColor;
    if (mode > 2.5) {
      // 125mm / 100mm muzzle blast low-altitude ground-dust pressure shockwave ring
      vec4 sn = texture2D(uFbmTex, vUv * 1.25 + vec2(seed * 0.2, -age * 0.32));
      float ang = d > 0.0001 ? atan(p.y, p.x) : 0.0;
      float rays = sin(ang * 16.0 + seed + sn.r * 3.4) * 0.5 + 0.5;
      float turb = sn.g * 0.65 + rays * 0.35;
      float r = d + (sn.g - 0.5) * 0.085;
      float frontWave = smoothstep(0.66, 0.84, r) * (1.0 - smoothstep(0.88, 0.99, r));
      float dustCollar = smoothstep(0.32 + age * 0.22, 0.58 + age * 0.16, r) * (1.0 - smoothstep(0.72, 0.96, r)) * (0.48 + turb * 0.52);
      float fade = (1.0 - smoothstep(0.08, 1.0, age)) * smoothstep(0.0, 0.05, age);
      vec3 dustCol = mix(vec3(0.32, 0.26, 0.18), vec3(0.58, 0.49, 0.36), turb);
      vec3 shockCol = mix(vec3(1.55, 1.08, 0.58), dustCol, smoothstep(0.0, 0.48, age));
      vec3 col = mix(dustCol, shockCol, clamp(frontWave * 1.25, 0.0, 1.0));
      float a = (frontWave * 0.92 + dustCollar * 0.62) * fade * op;
      if (a <= 0.004) discard;
      outColor = vec4(col, clamp(a, 0.0, 0.88));
    } else if (mode > 1.5) {
      // Water splash expanding organic frothy ripple (FBM-broken natural wave, subtle alpha)
      float wn = texture2D(uFbmTex, vUv * 1.4 + vec2(seed * 0.13, age * 0.22)).g;
      float rd = d + (wn - 0.5) * 0.08;
      float r1 = smoothstep(0.66, 0.80, rd) * (1.0 - smoothstep(0.84, 0.98, rd));
      float r2 = smoothstep(0.36, 0.48, rd) * (1.0 - smoothstep(0.52, 0.64, rd)) * 0.35;
      float fade = (1.0 - smoothstep(0.08, 1.0, age)) * smoothstep(0.0, 0.06, age);
      float a = (r1 + r2) * (0.55 + wn * 0.45) * fade * op * 0.44;
      if (a <= 0.004) discard;
      outColor = vec4(vec3(0.48, 0.58, 0.62), clamp(a, 0.0, 0.46));
    } else {
      float n = texture2D(uFbmTex, vUv * 1.2 + vec2(seed * 0.17, -age * 0.25)).r;
      if (mode > 0.5) {
        // Explosion ground debris dust wave ring
        float ang = d > 0.0001 ? atan(p.y, p.x) : 0.0;
        float streaks = sin(ang * 20.0 + seed + n * 3.0) * 0.5 + 0.5;
        float turb = n * 0.65 + streaks * 0.35;
        float outerBound = 0.97 - turb * 0.11;
        float innerBound = 0.30 + age * 0.28 - turb * 0.09;
        float band = smoothstep(innerBound, innerBound + 0.24, d) * (1.0 - smoothstep(outerBound - 0.18, outerBound, d));
        float fadeIn = smoothstep(0.0, 0.08, age);
        float fadeOut = 1.0 - smoothstep(0.28, 1.0, age);
        vec3 col = mix(vec3(0.06, 0.05, 0.04), vec3(0.28, 0.21, 0.14), smoothstep(0.42, 0.88, d) * 0.72 + turb * 0.28);
        col += vec3(1.85, 0.68, 0.14) * (1.0 - smoothstep(0.0, 0.30, age)) * (1.0 - smoothstep(0.32, 0.70, d)) * 0.52;
        float a = band * (0.48 + turb * 0.52) * fadeIn * fadeOut * 0.84 * op;
        if (a <= 0.004) discard;
        outColor = vec4(col, clamp(a, 0.0, 1.0));
      } else {
        // Concussive hot ground shockwave ring
        float r = d + (n - 0.5) * 0.07;
        float outerFade = 1.0 - smoothstep(0.86, 1.0, r);
        float innerRing = smoothstep(0.66, 0.86, r) * outerFade;
        float hotEdge = smoothstep(0.80, 0.90, r) * outerFade;
        float lifeFade = 1.0 - smoothstep(0.05, 1.0, age);
        vec3 col = mix(vec3(1.15, 0.68, 0.28), vec3(0.46, 0.38, 0.30), age);
        col = mix(col, vec3(2.05, 1.55, 0.95), hotEdge * (1.0 - age));
        float a = innerRing * lifeFade * 0.92 * op;
        if (a <= 0.004) discard;
        outColor = vec4(col, clamp(a, 0.0, 1.0));
      }
    }

    gl_FragColor = outColor;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Pooled Velocity-Aligned HDR Sparks & Swirling Embers (zero JS lookAt/Quaternion!)
const SPARK_VERT = `
  attribute vec3 aPos;
  attribute vec3 aVel;
  attribute vec4 aColor; // rgb = HDR color, w = alpha
  attribute vec2 aSize;  // x = thickness, y = lengthScale
  varying vec4 vColor;
  varying float vAlong;

  void main() {
    vColor = aColor;
    vAlong = clamp(position.z / 0.72 + 0.5, 0.0, 1.0);
    float spd = length(aVel);
    vec3 fwd = spd > 0.05 ? aVel / spd : vec3(0.0, 1.0, 0.0);
    vec3 refUp = abs(fwd.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 rawRight = cross(refUp, fwd);
    float rLen = length(rawRight);
    vec3 right = rLen > 0.0001 ? rawRight / rLen : vec3(1.0, 0.0, 0.0);
    vec3 up = cross(fwd, right);

    float taper = mix(0.45, 1.15, vAlong);
    vec3 local = vec3(position.x * aSize.x * taper, position.y * aSize.x * taper, position.z * aSize.y);
    vec3 wp = aPos + right * local.x + up * local.y + fwd * local.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const SPARK_FRAG = `
  varying vec4 vColor;
  varying float vAlong;
  void main() {
    float tailFade = smoothstep(0.0, 0.42, vAlong);
    float a = vColor.w * tailFade;
    if (a <= 0.005) discard;
    vec3 col = mix(vColor.rgb * 0.68, vColor.rgb * 1.02, vAlong);
    float m = max(col.r, max(col.g, col.b));
    if (m > 2.65) col *= 2.65 / m;
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Pooled Tumbling Brass Shell Casings (zero JS Matrix4/Quaternion, metallic sun glint!)
const CASING_VERT = `
  attribute vec4 aPosScale; // xyz = world pos, w = uniform scale
  attribute vec4 aAngles;   // x = pitch, y = yaw, z = roll, w = alpha
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying float vAlpha;

  void main() {
    vAlpha = aAngles.w;
    float cp = cos(aAngles.x), sp = sin(aAngles.x);
    float cy = cos(aAngles.y), sy = sin(aAngles.y);
    float cr = cos(aAngles.z), sr = sin(aAngles.z);

    // Local Z-roll -> X-pitch -> Y-yaw rotation
    vec3 p = position;
    vec3 n = normal;
    vec3 p1 = vec3(p.x * cr - p.y * sr, p.x * sr + p.y * cr, p.z);
    vec3 n1 = vec3(n.x * cr - n.y * sr, n.x * sr + n.y * cr, n.z);
    vec3 p2 = vec3(p1.x, p1.y * cp - p1.z * sp, p1.y * sp + p1.z * cp);
    vec3 n2 = vec3(n1.x, n1.y * cp - n1.z * sp, n1.y * sp + n1.z * cp);
    vec3 p3 = vec3(p2.x * cy + p2.z * sy, p2.y, -p2.x * sy + p2.z * cy);
    vec3 rawN = vec3(n2.x * cy + n2.z * sy, n2.y, -n2.x * sy + n2.z * cy);
    float nLen = length(rawN);
    vec3 n3 = nLen > 0.0001 ? rawN / nLen : vec3(0.0, 1.0, 0.0);

    vec3 wp = aPosScale.xyz + p3 * aPosScale.w;
    vNormalW = n3;
    vec3 toCam = cameraPosition - wp;
    float vLen = length(toCam);
    vViewDir = vLen > 0.0001 ? toCam / vLen : vec3(0.0, 1.0, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const CASING_FRAG = `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    float nLen = length(vNormalW);
    vec3 N = nLen > 0.0001 ? vNormalW / nLen : vec3(0.0, 1.0, 0.0);
    float vLen = length(vViewDir);
    vec3 V = vLen > 0.0001 ? vViewDir / vLen : vec3(0.0, 1.0, 0.0);
    vec3 L = normalize(vec3(0.46, 0.78, 0.42));
    vec3 rawH = L + V;
    float hLen = length(rawH);
    vec3 H = hLen > 0.0001 ? rawH / hLen : L;
    float diff = clamp(dot(N, L) * 0.55 + 0.45, 0.25, 1.0);
    float spec = pow(max(0.0001, dot(N, H)), 14.0);
    float rim = pow(max(0.0001, clamp(1.0 - max(0.0, dot(N, V)), 0.0, 1.0)), 2.5);
    vec3 brass = vec3(0.68, 0.46, 0.08) * diff + vec3(0.09, 0.07, 0.03) * rim;
    vec3 glint = vec3(2.15, 1.75, 0.85) * spec;
    gl_FragColor = vec4(brass + glint, vAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Pooled Non-Additive Earth Clods & Masonry Chips (ballistic soil & concrete impacts)
const DEBRIS_VERT = `
  attribute vec4 aPosSize; // xyz = world pos, w = scale
  attribute vec4 aColor;   // rgb = earth/concrete albedo, w = alpha
  attribute float aSpin;
  varying vec4 vColor;
  varying float vLit;

  void main() {
    vColor = aColor;
    float c = cos(aSpin), s = sin(aSpin);
    vec3 p = position;
    vec3 rp = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
    vec3 rawN = vec3(normal.x * c - normal.z * s, normal.y, normal.x * s + normal.z * c);
    float nLen = length(rawN);
    vec3 rn = nLen > 0.0001 ? rawN / nLen : vec3(0.0, 1.0, 0.0);
    vLit = clamp(dot(rn, normalize(vec3(0.46, 0.78, 0.42))) * 0.55 + 0.55, 0.35, 1.15);
    vec3 wp = aPosSize.xyz + rp * aPosSize.w;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const DEBRIS_FRAG = `
  varying vec4 vColor;
  varying float vLit;
  void main() {
    if (vColor.w <= 0.01) discard;
    vec3 baseAlbedo = vColor.rgb * vColor.rgb;
    gl_FragColor = vec4(baseAlbedo * vLit, vColor.w);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ============================================================================
// 6. POOLED COMBAT VFX BANK
// ============================================================================

const MAX_TRACERS = 320;
const MAX_MUZZLES = 160;
const MAX_FLASHES = 96;
const MAX_FIREBALLS = 192;
const MAX_RINGS = 128;
const MAX_PLUMES = 900;
const MAX_TACTICAL_PUFFS = 280;
const MAX_SPARKS = 1024;
const MAX_DEBRIS = 256;
const MAX_CASINGS = 192;
const CASING_CULL_HEIGHT = 115;
const MAX_PENDING_SHOTS = 192;
const MUZZLE_LIGHT_SLOTS = 4;
const MAX_TOTAL_MUZZLE_LIGHT = 62;

function initIdentityMatrices(instancedMesh, count) {
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) instancedMesh.setMatrixAt(i, m);
  instancedMesh.instanceMatrix.needsUpdate = true;
}

function makeInstancedAttr(arr, itemSize) {
  const attr = new THREE.InstancedBufferAttribute(arr, itemSize);
  attr.setUsage(THREE.DynamicDrawUsage);
  return attr;
}

export class CombatVfxBank {
  constructor(vfxGroup, smokeScreenGroup, scene, deps = {}) {
    this.vfxGroup = vfxGroup;
    this.smokeScreenGroup = smokeScreenGroup;
    this.scene = scene;
    this.getSurfaceY = deps.getSurfaceY || (() => 0);
    this.getTerrainKind = deps.getTerrainKind || (() => 'field');
    this.isWaterSafe = deps.isWaterSafe || (() => false);
    this.getMapBounds = deps.getMapBounds || (() => DEFAULT_BOUNDS);
    this.isWebGL = deps.isWebGL !== false;
    this._disposed = false;

    // Pre-baked 256x256 seamless FBM texture (shared across CombatVfxBank & BattlefieldAtmosphere!)
    this.fbmTexture = deps.fbmTexture || acquireSharedFbmTexture(256);
    this._ownsSharedFbm = !deps.fbmTexture;

    // O(1) pre-sampled terrain height grid (built lazily on first spark bounce or on demand)
    this.heightGrid = createHeightGrid(this.getSurfaceY, this.getMapBounds(), 192, 128);
    this._camHeight = 75;
    this._sceneDepthTexture = null;
    this._fireLightPos = new THREE.Vector4(0, 0, 0, 0);

    // 4-slot pooled transient muzzle PointLight ring (inverse-square decay=2.0 + combined energy cap!)
    this.muzzleLights = [];
    for (let i = 0; i < MUZZLE_LIGHT_SLOTS; i++) {
      const pl = new THREE.PointLight(0xffd480, 0, 24, 2.0);
      pl.position.set(0, -50, 0);
      this.scene?.add(pl);
      this.muzzleLights.push({
        light: pl,
        active: false,
        age: 0,
        decaySec: 0.08,
        peak: 0
      });
    }

    this._geos = [];
    this._mats = [];
    this._meshes = [];
    this._camFwdScratch = new THREE.Vector3(0, 0, 1);

    this._initTracerPool();
    this._initMuzzlePool();
    this._initFlashPool();
    this._initFireballPool();
    this._initRingPool();
    this._initPlumePool();
    this._initTacticalSmokePool();
    this._initSparkPool();
    this._initDebrisPool();
    this._initCasingPool();
    this._initPendingShots();
  }

  _makeSoftDepthUniforms() {
    return {
      uSceneDepth: { value: this.fbmTexture },
      uUseSceneDepth: { value: 0.0 },
      uCameraNearFar: { value: new THREE.Vector2(0.5, 1500) },
      uInvResolution: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
      uIsOrtho: { value: 0.0 }
    };
  }

  // Optional hook for external composer depth-prepass DepthTexture.
  // Passing null cleanly reverts to analytical ground-height feathering (0 extra VRAM).
  setSceneDepthTexture(depthTexture, near = 0.5, far = 1500, viewW = 1920, viewH = 1080) {
    this._sceneDepthTexture = depthTexture || null;
    const useDepth = depthTexture ? 1.0 : 0.0;
    const tex = depthTexture || this.fbmTexture;
    const invW = 1 / Math.max(1, viewW || 1920);
    const invH = 1 / Math.max(1, viewH || 1080);
    for (const mat of [this._fireballs?.mat, this._plumes?.mat, this._tacticalSmokes?.mat]) {
      if (!mat?.uniforms?.uSceneDepth) continue;
      mat.uniforms.uSceneDepth.value = tex;
      mat.uniforms.uUseSceneDepth.value = useDepth;
      mat.uniforms.uCameraNearFar.value.set(near, far);
      mat.uniforms.uInvResolution.value.set(invW, invH);
    }
  }

  _registerMesh(mesh, parent) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    parent?.add(mesh);
    this._meshes.push({ mesh, parent });
    this._geos.push(mesh.geometry);
    this._mats.push(mesh.material);
    return mesh;
  }

  // ---- Pool A: Velocity-Stretched View-Aligned HDR Tracer Ribbons ----
  _initTracerPool() {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const aStart = new Float32Array(MAX_TRACERS * 3);
    const aEnd = new Float32Array(MAX_TRACERS * 3);
    const aColor = new Float32Array(MAX_TRACERS * 4);
    const aStyle = new Float32Array(MAX_TRACERS * 4);
    const startAttr = makeInstancedAttr(aStart, 3);
    const endAttr = makeInstancedAttr(aEnd, 3);
    const colAttr = makeInstancedAttr(aColor, 4);
    const styleAttr = makeInstancedAttr(aStyle, 4);
    geo.setAttribute('aStart', startAttr);
    geo.setAttribute('aEnd', endAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aStyle', styleAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: TRACER_VERT,
      fragmentShader: TRACER_FRAG,
      uniforms: {
        uViewportH: { value: 1080 },
        uCamForward: { value: new THREE.Vector3(0, 1, 0) },
        uIsOrtho: { value: 0 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_TRACERS);
    mesh.renderOrder = 9;
    initIdentityMatrices(mesh, MAX_TRACERS);
    this._registerMesh(mesh, this.vfxGroup);

    this._tracers = {
      mesh,
      mat,
      count: 0,
      cap: MAX_TRACERS,
      aStart, aEnd, aColor, aStyle,
      startAttr, endAttr, colAttr, styleAttr,
      sx: new Float32Array(MAX_TRACERS),
      sy: new Float32Array(MAX_TRACERS),
      sz: new Float32Array(MAX_TRACERS),
      ex: new Float32Array(MAX_TRACERS),
      ey: new Float32Array(MAX_TRACERS),
      ez: new Float32Array(MAX_TRACERS),
      dx: new Float32Array(MAX_TRACERS),
      dy: new Float32Array(MAX_TRACERS),
      dz: new Float32Array(MAX_TRACERS),
      dist: new Float32Array(MAX_TRACERS),
      speed: new Float32Array(MAX_TRACERS),
      ribbonLen: new Float32Array(MAX_TRACERS),
      age: new Float32Array(MAX_TRACERS),
      maxAge: new Float32Array(MAX_TRACERS),
      caliber: new Float32Array(MAX_TRACERS),
      contrailStep: new Float32Array(MAX_TRACERS),
      lastContrail: new Float32Array(MAX_TRACERS),
      wobble: new Float32Array(MAX_TRACERS),
      heavy: new Uint8Array(MAX_TRACERS),
      surfaceCode: new Uint8Array(MAX_TRACERS), // 0=soil, 1=water, 2=building, 3=armor, 4=none(deflected ricochet)
      notifyStrike: new Uint8Array(MAX_TRACERS)
    };
  }

  // ---- Pool B: Directional Multi-Lobe Muzzle Flashes ----
  _initMuzzlePool() {
    const geo = buildMuzzleFlashGeometry();
    const aOrigin = new Float32Array(MAX_MUZZLES * 4);
    const aDir = new Float32Array(MAX_MUZZLES * 4);
    const aStyle = new Float32Array(MAX_MUZZLES * 4);
    const originAttr = makeInstancedAttr(aOrigin, 4);
    const dirAttr = makeInstancedAttr(aDir, 4);
    const styleAttr = makeInstancedAttr(aStyle, 4);
    geo.setAttribute('aOrigin', originAttr);
    geo.setAttribute('aDir', dirAttr);
    geo.setAttribute('aStyle', styleAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: MUZZLE_VERT,
      fragmentShader: MUZZLE_FRAG,
      uniforms: { uFbmTex: { value: this.fbmTexture } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_MUZZLES);
    mesh.renderOrder = 8;
    initIdentityMatrices(mesh, MAX_MUZZLES);
    this._registerMesh(mesh, this.vfxGroup);

    this._muzzles = {
      mesh,
      count: 0,
      cap: MAX_MUZZLES,
      aOrigin, aDir, aStyle,
      originAttr, dirAttr, styleAttr,
      age: new Float32Array(MAX_MUZZLES),
      maxAge: new Float32Array(MAX_MUZZLES)
    };
  }

  // ---- Pool C: HDR Starburst Flash Billboards ----
  _initFlashPool() {
    const geo = new THREE.PlaneGeometry(1, 1);
    const aPosSize = new Float32Array(MAX_FLASHES * 4);
    const aAnim = new Float32Array(MAX_FLASHES * 4);
    const aColor = new Float32Array(MAX_FLASHES * 4);
    const aExtra = new Float32Array(MAX_FLASHES * 4);
    const posAttr = makeInstancedAttr(aPosSize, 4);
    const animAttr = makeInstancedAttr(aAnim, 4);
    const colAttr = makeInstancedAttr(aColor, 4);
    const extraAttr = makeInstancedAttr(aExtra, 4);
    geo.setAttribute('aPosSize', posAttr);
    geo.setAttribute('aAnim', animAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aExtra', extraAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: BILLBOARD_INSTANCED_VERT,
      fragmentShader: FLASH_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_FLASHES);
    mesh.renderOrder = 8;
    initIdentityMatrices(mesh, MAX_FLASHES);
    this._registerMesh(mesh, this.vfxGroup);

    this._flashes = {
      mesh,
      count: 0,
      cap: MAX_FLASHES,
      aPosSize, aAnim, aColor, aExtra,
      posAttr, animAttr, colAttr, extraAttr,
      baseSize: new Float32Array(MAX_FLASHES),
      growSize: new Float32Array(MAX_FLASHES),
      rotSpeed: new Float32Array(MAX_FLASHES),
      age: new Float32Array(MAX_FLASHES),
      maxAge: new Float32Array(MAX_FLASHES)
    };
  }

  // ---- Pool D: Volumetric 2-Tap FBM Fireball Plumes ----
  _initFireballPool() {
    const geo = new THREE.PlaneGeometry(1, 1);
    const aPosSize = new Float32Array(MAX_FIREBALLS * 4);
    const aAnim = new Float32Array(MAX_FIREBALLS * 4);
    const aColor = new Float32Array(MAX_FIREBALLS * 4);
    const aExtra = new Float32Array(MAX_FIREBALLS * 4);
    const posAttr = makeInstancedAttr(aPosSize, 4);
    const animAttr = makeInstancedAttr(aAnim, 4);
    const colAttr = makeInstancedAttr(aColor, 4);
    const extraAttr = makeInstancedAttr(aExtra, 4);
    geo.setAttribute('aPosSize', posAttr);
    geo.setAttribute('aAnim', animAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aExtra', extraAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: BILLBOARD_INSTANCED_VERT,
      fragmentShader: FIREBALL_FRAG,
      uniforms: {
        uFbmTex: { value: this.fbmTexture },
        uTime: { value: 0 },
        ...this._makeSoftDepthUniforms()
      },
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_FIREBALLS);
    mesh.renderOrder = 8;
    initIdentityMatrices(mesh, MAX_FIREBALLS);
    this._registerMesh(mesh, this.vfxGroup);

    this._fireballs = {
      mesh,
      mat,
      count: 0,
      cap: MAX_FIREBALLS,
      aPosSize, aAnim, aColor, aExtra,
      posAttr, animAttr, colAttr, extraAttr,
      baseScale: new Float32Array(MAX_FIREBALLS),
      growScale: new Float32Array(MAX_FIREBALLS),
      riseSpeed: new Float32Array(MAX_FIREBALLS),
      rotSpeed: new Float32Array(MAX_FIREBALLS),
      age: new Float32Array(MAX_FIREBALLS),
      maxAge: new Float32Array(MAX_FIREBALLS)
    };
  }

  // ---- Pool E: Ground Shockwaves, Dust Waves, Water Ripples & Muzzle Shock Rings ----
  _initRingPool() {
    const geo = new THREE.PlaneGeometry(1, 1);
    const aPosScale = new Float32Array(MAX_RINGS * 4);
    const aParams = new Float32Array(MAX_RINGS * 4);
    const posAttr = makeInstancedAttr(aPosScale, 4);
    const paramAttr = makeInstancedAttr(aParams, 4);
    geo.setAttribute('aPosScale', posAttr);
    geo.setAttribute('aParams', paramAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
      uniforms: { uFbmTex: { value: this.fbmTexture } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_RINGS);
    mesh.renderOrder = 4;
    initIdentityMatrices(mesh, MAX_RINGS);
    this._registerMesh(mesh, this.vfxGroup);

    this._rings = {
      mesh,
      count: 0,
      cap: MAX_RINGS,
      aPosScale, aParams,
      posAttr, paramAttr,
      baseScale: new Float32Array(MAX_RINGS),
      growScale: new Float32Array(MAX_RINGS),
      power: new Float32Array(MAX_RINGS),
      age: new Float32Array(MAX_RINGS),
      maxAge: new Float32Array(MAX_RINGS)
    };
  }

  // ---- Pool F: Unified Volumetric Smoke, Dust, Gunsmoke & Water Splash Columns ----
  _initPlumePool() {
    const geo = new THREE.PlaneGeometry(1, 1);
    const aPosSize = new Float32Array(MAX_PLUMES * 4);
    const aAnim = new Float32Array(MAX_PLUMES * 4);
    const aColor = new Float32Array(MAX_PLUMES * 4);
    const aExtra = new Float32Array(MAX_PLUMES * 4);
    const posAttr = makeInstancedAttr(aPosSize, 4);
    const animAttr = makeInstancedAttr(aAnim, 4);
    const colAttr = makeInstancedAttr(aColor, 4);
    const extraAttr = makeInstancedAttr(aExtra, 4);
    geo.setAttribute('aPosSize', posAttr);
    geo.setAttribute('aAnim', animAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aExtra', extraAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: BILLBOARD_INSTANCED_VERT,
      fragmentShader: PLUME_FRAG,
      uniforms: {
        uFbmTex: { value: this.fbmTexture },
        uTime: { value: 0 },
        uFireLightPos: { value: this._fireLightPos },
        ...this._makeSoftDepthUniforms()
      },
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_PLUMES);
    mesh.renderOrder = 6;
    initIdentityMatrices(mesh, MAX_PLUMES);
    this._registerMesh(mesh, this.vfxGroup);

    this._plumes = {
      mesh,
      mat,
      count: 0,
      cap: MAX_PLUMES,
      aPosSize, aAnim, aColor, aExtra,
      posAttr, animAttr, colAttr, extraAttr,
      vx: new Float32Array(MAX_PLUMES),
      vy: new Float32Array(MAX_PLUMES),
      vz: new Float32Array(MAX_PLUMES),
      baseY: new Float32Array(MAX_PLUMES),
      sc: new Float32Array(MAX_PLUMES),
      baseScaleX: new Float32Array(MAX_PLUMES),
      growScaleX: new Float32Array(MAX_PLUMES),
      aspectY: new Float32Array(MAX_PLUMES),
      rotSpeed: new Float32Array(MAX_PLUMES),
      initEmber: new Float32Array(MAX_PLUMES),
      drag: new Float32Array(MAX_PLUMES),
      age: new Float32Array(MAX_PLUMES),
      maxAge: new Float32Array(MAX_PLUMES)
    };
  }

  // ---- Pool G: Pooled Persistent Tactical Smoke Screens (1 draw call total!) ----
  _initTacticalSmokePool() {
    const geo = new THREE.PlaneGeometry(1, 1);
    const aPosSize = new Float32Array(MAX_TACTICAL_PUFFS * 4);
    const aParams = new Float32Array(MAX_TACTICAL_PUFFS * 4);
    const aGroundY = new Float32Array(MAX_TACTICAL_PUFFS);
    const posAttr = makeInstancedAttr(aPosSize, 4);
    const paramAttr = makeInstancedAttr(aParams, 4);
    const groundAttr = makeInstancedAttr(aGroundY, 1);
    geo.setAttribute('aPosSize', posAttr);
    geo.setAttribute('aParams', paramAttr);
    geo.setAttribute('aGroundY', groundAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: TACTICAL_SMOKE_VERT,
      fragmentShader: TACTICAL_SMOKE_FRAG,
      uniforms: {
        uFbmTex: { value: this.fbmTexture },
        uTime: { value: 0 },
        uFireLightPos: { value: this._fireLightPos },
        ...this._makeSoftDepthUniforms()
      },
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_TACTICAL_PUFFS);
    mesh.renderOrder = 5;
    initIdentityMatrices(mesh, MAX_TACTICAL_PUFFS);
    this._registerMesh(mesh, this.smokeScreenGroup);

    this._tacticalSmokes = {
      mesh,
      mat,
      count: 0,
      cap: MAX_TACTICAL_PUFFS,
      aPosSize, aParams, aGroundY,
      posAttr, paramAttr, groundAttr,
      cache: new Map() // id -> { x, y, z, radius, opacity }
    };
  }

  // ---- Pool H: Pooled Gravity-Bouncing HDR Sparks & Swirling Embers ----
  _initSparkPool() {
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.72);
    const aPos = new Float32Array(MAX_SPARKS * 3);
    const aVel = new Float32Array(MAX_SPARKS * 3);
    const aColor = new Float32Array(MAX_SPARKS * 4);
    const aSize = new Float32Array(MAX_SPARKS * 2);
    const posAttr = makeInstancedAttr(aPos, 3);
    const velAttr = makeInstancedAttr(aVel, 3);
    const colAttr = makeInstancedAttr(aColor, 4);
    const sizeAttr = makeInstancedAttr(aSize, 2);
    geo.setAttribute('aPos', posAttr);
    geo.setAttribute('aVel', velAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aSize', sizeAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_SPARKS);
    mesh.renderOrder = 8;
    initIdentityMatrices(mesh, MAX_SPARKS);
    this._registerMesh(mesh, this.vfxGroup);

    this._sparks = {
      mesh,
      count: 0,
      cap: MAX_SPARKS,
      aPos, aVel, aColor, aSize,
      posAttr, velAttr, colAttr, sizeAttr,
      kind: new Uint8Array(MAX_SPARKS), // 0 = bouncing spark, 1 = swirling ember
      cx: new Float32Array(MAX_SPARKS),
      cz: new Float32Array(MAX_SPARKS),
      baseY: new Float32Array(MAX_SPARKS),
      theta: new Float32Array(MAX_SPARKS),
      omega: new Float32Array(MAX_SPARKS),
      radius: new Float32Array(MAX_SPARKS),
      riseSpeed: new Float32Array(MAX_SPARKS),
      flickerPhase: new Float32Array(MAX_SPARKS),
      age: new Float32Array(MAX_SPARKS),
      maxAge: new Float32Array(MAX_SPARKS)
    };
  }

  // ---- Pool I: Non-Additive Earth Clods & Masonry Chips ----
  _initDebrisPool() {
    const geo = new THREE.DodecahedronGeometry(0.16, 0);
    const aPosSize = new Float32Array(MAX_DEBRIS * 4);
    const aColor = new Float32Array(MAX_DEBRIS * 4);
    const aSpin = new Float32Array(MAX_DEBRIS);
    const posAttr = makeInstancedAttr(aPosSize, 4);
    const colAttr = makeInstancedAttr(aColor, 4);
    const spinAttr = makeInstancedAttr(aSpin, 1);
    geo.setAttribute('aPosSize', posAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aSpin', spinAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: DEBRIS_VERT,
      fragmentShader: DEBRIS_FRAG,
      transparent: true,
      depthWrite: true
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_DEBRIS);
    mesh.renderOrder = 6;
    initIdentityMatrices(mesh, MAX_DEBRIS);
    this._registerMesh(mesh, this.vfxGroup);

    this._debris = {
      mesh,
      count: 0,
      cap: MAX_DEBRIS,
      aPosSize, aColor, aSpin,
      posAttr, colAttr, spinAttr,
      vx: new Float32Array(MAX_DEBRIS),
      vy: new Float32Array(MAX_DEBRIS),
      vz: new Float32Array(MAX_DEBRIS),
      spinSpeed: new Float32Array(MAX_DEBRIS),
      age: new Float32Array(MAX_DEBRIS),
      maxAge: new Float32Array(MAX_DEBRIS)
    };
  }

  // ---- Pool J: Spinning Metallic Brass Shell-Casing Ejection Arcs (culled when camHeight > 115m) ----
  _initCasingPool() {
    const geo = new THREE.CylinderGeometry(0.052, 0.058, 0.24, 6);
    const aPosScale = new Float32Array(MAX_CASINGS * 4);
    const aAngles = new Float32Array(MAX_CASINGS * 4);
    const posAttr = makeInstancedAttr(aPosScale, 4);
    const angAttr = makeInstancedAttr(aAngles, 4);
    geo.setAttribute('aPosScale', posAttr);
    geo.setAttribute('aAngles', angAttr);

    const mat = new THREE.ShaderMaterial({
      vertexShader: CASING_VERT,
      fragmentShader: CASING_FRAG,
      transparent: true,
      depthWrite: true
    });
    const mesh = new THREE.InstancedMesh(geo, mat, MAX_CASINGS);
    mesh.renderOrder = 7;
    initIdentityMatrices(mesh, MAX_CASINGS);
    this._registerMesh(mesh, this.vfxGroup);

    this._casings = {
      mesh,
      count: 0,
      cap: MAX_CASINGS,
      aPosScale, aAngles,
      posAttr, angAttr,
      vx: new Float32Array(MAX_CASINGS),
      vy: new Float32Array(MAX_CASINGS),
      vz: new Float32Array(MAX_CASINGS),
      vPitch: new Float32Array(MAX_CASINGS),
      vYaw: new Float32Array(MAX_CASINGS),
      vRoll: new Float32Array(MAX_CASINGS),
      age: new Float32Array(MAX_CASINGS),
      maxAge: new Float32Array(MAX_CASINGS)
    };
  }

  // ---- Pre-allocated Staggered Micro-Burst Queue (zero per-shot allocations) ----
  _initPendingShots() {
    this._pending = {
      count: 0,
      cap: MAX_PENDING_SHOTS,
      delay: new Float32Array(MAX_PENDING_SHOTS),
      fx: new Float32Array(MAX_PENDING_SHOTS),
      fy: new Float32Array(MAX_PENDING_SHOTS),
      fz: new Float32Array(MAX_PENDING_SHOTS),
      tx: new Float32Array(MAX_PENDING_SHOTS),
      ty: new Float32Array(MAX_PENDING_SHOTS),
      tz: new Float32Array(MAX_PENDING_SHOTS),
      speed: new Float32Array(MAX_PENDING_SHOTS),
      ribbonLen: new Float32Array(MAX_PENDING_SHOTS),
      halfWidth: new Float32Array(MAX_PENDING_SHOTS),
      minScreenPx: new Float32Array(MAX_PENDING_SHOTS),
      r: new Float32Array(MAX_PENDING_SHOTS),
      g: new Float32Array(MAX_PENDING_SHOTS),
      b: new Float32Array(MAX_PENDING_SHOTS),
      coreBoost: new Float32Array(MAX_PENDING_SHOTS),
      caliber: new Float32Array(MAX_PENDING_SHOTS),
      contrailStep: new Float32Array(MAX_PENDING_SHOTS),
      flashLen: new Float32Array(MAX_PENDING_SHOTS),
      flashRad: new Float32Array(MAX_PENDING_SHOTS),
      brakeGain: new Float32Array(MAX_PENDING_SHOTS),
      casingScale: new Float32Array(MAX_PENDING_SHOTS),
      heavy: new Uint8Array(MAX_PENDING_SHOTS),
      surfaceCode: new Uint8Array(MAX_PENDING_SHOTS)
    };
  }

  // ============================================================================
  // 7. 4-SLOT POOLED TRANSIENT MUZZLE POINTLIGHT RING
  // ============================================================================

  _triggerMuzzleLight(x, y, z, peakIntensity, decaySec = 0.08, isCannon = false) {
    let chosen = this.muzzleLights[0];
    for (let i = 0; i < this.muzzleLights.length; i++) {
      const slot = this.muzzleLights[i];
      if (!slot.active) {
        chosen = slot;
        break;
      }
      if (slot.light.intensity < chosen.light.intensity) chosen = slot;
    }
    // Tight physically-plausible local muzzle illumination (capped so simultaneous volleys never whiteout terrain!)
    const cappedPeak = clamp(peakIntensity * 0.38, 6, isCannon ? 42 : 20);
    chosen.active = true;
    chosen.age = 0;
    chosen.decaySec = clamp(decaySec, 0.055, 0.13);
    chosen.peak = cappedPeak;
    chosen.light.position.set(x, y + 0.35, z);
    chosen.light.color.setHex(isCannon ? 0xffe0a0 : 0xffc668);
    chosen.light.distance = isCannon ? 28 : 16;
    chosen.light.intensity = cappedPeak;
    this._normalizeMuzzleLightBudget();
  }

  _normalizeMuzzleLightBudget() {
    let total = 0;
    for (let i = 0; i < this.muzzleLights.length; i++) {
      if (this.muzzleLights[i].active) total += this.muzzleLights[i].light.intensity;
    }
    if (total > MAX_TOTAL_MUZZLE_LIGHT) {
      const scale = MAX_TOTAL_MUZZLE_LIGHT / total;
      for (let i = 0; i < this.muzzleLights.length; i++) {
        if (this.muzzleLights[i].active) this.muzzleLights[i].light.intensity *= scale;
      }
    }
  }

  stepMuzzleLights(dt) {
    if (dt <= 0) return;
    for (let i = 0; i < this.muzzleLights.length; i++) {
      const slot = this.muzzleLights[i];
      if (!slot.active) continue;
      slot.age += dt;
      // Exponential decay over 60-110ms tau
      const decayed = slot.peak * Math.exp(-slot.age / (slot.decaySec * 0.42));
      if (decayed < 0.2 || slot.age > slot.decaySec * 2.2) {
        slot.active = false;
        slot.light.intensity = 0;
      } else {
        slot.light.intensity = decayed;
      }
    }
    this._normalizeMuzzleLightBudget();
  }

  // ============================================================================
  // 8. INTERNAL POOL ALLOCATORS (OVERWRITE OLDEST / SWAP-REMOVE)
  // ============================================================================

  _allocFlash(x, y, z, baseSize, growSize, maxAge, r, g, b, opacity = 1.0, rotSpeed = 4.5) {
    const p = this._flashes;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    // Dampen additive flash energy when many simultaneous explosions/impacts overlap
    const crowdDamp = p.count > 4 ? 1.0 / (1.0 + (p.count - 4) * 0.14) : 1.0;
    p.aPosSize[i4] = x; p.aPosSize[i4 + 1] = y; p.aPosSize[i4 + 2] = z; p.aPosSize[i4 + 3] = baseSize;
    p.aAnim[i4] = 0; p.aAnim[i4 + 1] = Math.random() * 100; p.aAnim[i4 + 2] = Math.random() * TAU; p.aAnim[i4 + 3] = baseSize;
    p.aColor[i4] = r; p.aColor[i4 + 1] = g; p.aColor[i4 + 2] = b; p.aColor[i4 + 3] = opacity * crowdDamp;
    p.aExtra[i4] = 0; p.aExtra[i4 + 1] = 0; p.aExtra[i4 + 2] = 0; p.aExtra[i4 + 3] = 0;
    p.baseSize[i] = baseSize;
    p.growSize[i] = growSize;
    p.rotSpeed[i] = rotSpeed;
    p.age[i] = 0;
    p.maxAge[i] = maxAge;
  }

  _allocFireball(x, y, z, baseScale, growScale, riseSpeed, rotSpeed, delayAge, maxAge, timeOff) {
    const p = this._fireballs;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    const groundY = this.heightGrid.sample(x, z);
    p.aPosSize[i4] = x; p.aPosSize[i4 + 1] = y; p.aPosSize[i4 + 2] = z; p.aPosSize[i4 + 3] = delayAge < 0 ? 0 : baseScale;
    p.aAnim[i4] = 0; p.aAnim[i4 + 1] = Math.random() * 100; p.aAnim[i4 + 2] = Math.random() * TAU; p.aAnim[i4 + 3] = delayAge < 0 ? 0 : baseScale;
    p.aColor[i4] = 1; p.aColor[i4 + 1] = 1; p.aColor[i4 + 2] = 1; p.aColor[i4 + 3] = 1;
    p.aExtra[i4] = 0; p.aExtra[i4 + 1] = 0; p.aExtra[i4 + 2] = timeOff; p.aExtra[i4 + 3] = groundY;
    p.baseScale[i] = baseScale;
    p.growScale[i] = growScale;
    p.riseSpeed[i] = riseSpeed;
    p.rotSpeed[i] = rotSpeed;
    p.age[i] = delayAge;
    p.maxAge[i] = maxAge;
  }

  _allocRing(x, y, z, baseScale, growScale, power, maxAge, mode, opacity = 1.0) {
    const p = this._rings;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    p.aPosScale[i4] = x; p.aPosScale[i4 + 1] = y; p.aPosScale[i4 + 2] = z; p.aPosScale[i4 + 3] = baseScale;
    p.aParams[i4] = 0; p.aParams[i4 + 1] = Math.random() * 100; p.aParams[i4 + 2] = mode; p.aParams[i4 + 3] = opacity;
    p.baseScale[i] = baseScale;
    p.growScale[i] = growScale;
    p.power[i] = power;
    p.age[i] = 0;
    p.maxAge[i] = maxAge;
  }

  _allocPlume(
    x, y, z, vx, vy, vz, baseY, sc,
    baseScaleX, growScaleX, aspectY, rotSpeed,
    delayAge, maxAge, mode, r, g, b, opacity, initEmber, drag
  ) {
    const p = this._plumes;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    const sx = delayAge < 0 ? 0 : baseScaleX;
    const groundY = this.heightGrid.sample(x, z);
    p.aPosSize[i4] = x; p.aPosSize[i4 + 1] = y; p.aPosSize[i4 + 2] = z; p.aPosSize[i4 + 3] = sx;
    p.aAnim[i4] = 0; p.aAnim[i4 + 1] = Math.random() * 100; p.aAnim[i4 + 2] = Math.random() * TAU; p.aAnim[i4 + 3] = sx * aspectY;
    p.aColor[i4] = r; p.aColor[i4 + 1] = g; p.aColor[i4 + 2] = b; p.aColor[i4 + 3] = opacity;
    p.aExtra[i4] = initEmber; p.aExtra[i4 + 1] = mode; p.aExtra[i4 + 2] = Math.random() * 12; p.aExtra[i4 + 3] = groundY;
    p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz;
    p.baseY[i] = baseY;
    p.sc[i] = sc;
    p.baseScaleX[i] = baseScaleX;
    p.growScaleX[i] = growScaleX;
    p.aspectY[i] = aspectY;
    p.rotSpeed[i] = rotSpeed;
    p.initEmber[i] = initEmber;
    p.drag[i] = drag;
    p.age[i] = delayAge;
    p.maxAge[i] = maxAge;
  }

  _allocSpark(x, y, z, vx, vy, vz, r, g, b, thickness, lengthScale, maxAge, heatScale = 1.0) {
    const p = this._sparks;
    const i = p.count < p.cap ? p.count++ : 0;
    const i3 = i * 3, i4 = i * 4, i2 = i * 2;
    p.aPos[i3] = x; p.aPos[i3 + 1] = y; p.aPos[i3 + 2] = z;
    p.aVel[i3] = vx; p.aVel[i3 + 1] = vy; p.aVel[i3 + 2] = vz;
    p.aColor[i4] = r; p.aColor[i4 + 1] = g; p.aColor[i4 + 2] = b; p.aColor[i4 + 3] = 1.0;
    p.aSize[i2] = thickness; p.aSize[i2 + 1] = lengthScale;
    p.kind[i] = 0;
    p.radius[i] = heatScale; // per-spark thermal cooling intensity multiplier
    p.age[i] = 0;
    p.maxAge[i] = maxAge;
  }

  _allocEmber(cx, cz, baseY, radius, theta, omega, riseSpeed, r, g, b, size, delayAge, maxAge) {
    const p = this._sparks;
    const i = p.count < p.cap ? p.count++ : 0;
    const i3 = i * 3, i4 = i * 4, i2 = i * 2;
    p.aPos[i3] = cx + Math.cos(theta) * radius;
    p.aPos[i3 + 1] = baseY + EMBER_LIFT;
    p.aPos[i3 + 2] = cz + Math.sin(theta) * radius;
    p.aVel[i3] = 0; p.aVel[i3 + 1] = riseSpeed; p.aVel[i3 + 2] = 0;
    p.aColor[i4] = r; p.aColor[i4 + 1] = g; p.aColor[i4 + 2] = b; p.aColor[i4 + 3] = delayAge < 0 ? 0 : 0.95;
    p.aSize[i2] = size; p.aSize[i2 + 1] = size * 0.22;
    p.kind[i] = 1;
    p.cx[i] = cx;
    p.cz[i] = cz;
    p.baseY[i] = baseY;
    p.theta[i] = theta;
    p.omega[i] = omega;
    p.radius[i] = radius;
    p.riseSpeed[i] = riseSpeed;
    p.flickerPhase[i] = Math.random() * TAU;
    p.age[i] = delayAge;
    p.maxAge[i] = maxAge;
  }

  _allocDebris(x, y, z, vx, vy, vz, scale, r, g, b, maxAge) {
    const p = this._debris;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    p.aPosSize[i4] = x; p.aPosSize[i4 + 1] = y; p.aPosSize[i4 + 2] = z; p.aPosSize[i4 + 3] = scale;
    p.aColor[i4] = r; p.aColor[i4 + 1] = g; p.aColor[i4 + 2] = b; p.aColor[i4 + 3] = 1.0;
    p.aSpin[i] = Math.random() * TAU;
    p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz;
    p.spinSpeed[i] = (Math.random() > 0.5 ? 1 : -1) * (4 + Math.random() * 8);
    p.age[i] = 0;
    p.maxAge[i] = maxAge;
  }

  _allocCasing(x, y, z, fwdX, fwdZ, scale = 1.0) {
    // Auto-cull tiny shell casings at high RTT overview zoom
    if (this._camHeight > CASING_CULL_HEIGHT || scale <= 0) return;
    const p = this._casings;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    // Right of receiver/turret: cross(fwd, up) = (-fwdZ, 0, fwdX)
    const fLen = Math.hypot(fwdX, fwdZ);
    const nx = fLen > 0.001 ? fwdX / fLen : 0;
    const nz = fLen > 0.001 ? fwdZ / fLen : 1;
    const rx = -nz;
    const rz = nx;
    const isAuto = scale >= 1.5;
    const backOff = isAuto ? 1.15 : 0.45;
    const sideOff = isAuto ? 0.42 : 0.16;
    const ejectSpd = (isAuto ? 3.8 : 2.6) + Math.random() * (isAuto ? 2.4 : 1.8);
    const backSpd = (0.35 + Math.random() * 0.75) * (isAuto ? 1.2 : 1.0);

    p.aPosScale[i4] = x - nx * backOff + rx * sideOff;
    p.aPosScale[i4 + 1] = y - 0.04;
    p.aPosScale[i4 + 2] = z - nz * backOff + rz * sideOff;
    p.aPosScale[i4 + 3] = scale;

    p.aAngles[i4] = Math.random() * TAU;
    p.aAngles[i4 + 1] = Math.atan2(nx, nz) + (Math.random() - 0.5) * 0.5;
    p.aAngles[i4 + 2] = Math.random() * TAU;
    p.aAngles[i4 + 3] = 1.0;

    p.vx[i] = rx * ejectSpd - nx * backSpd + (Math.random() - 0.5) * 0.65;
    p.vy[i] = (isAuto ? 4.4 : 3.4) + Math.random() * 2.1;
    p.vz[i] = rz * ejectSpd - nz * backSpd + (Math.random() - 0.5) * 0.65;
    p.vPitch[i] = (Math.random() > 0.5 ? 1 : -1) * (16 + Math.random() * 14);
    p.vYaw[i] = (Math.random() - 0.5) * 10;
    p.vRoll[i] = (Math.random() > 0.5 ? 1 : -1) * (12 + Math.random() * 12);
    p.age[i] = 0;
    p.maxAge[i] = (isAuto ? 1.25 : 0.98) + Math.random() * 0.35;
  }

  _allocTracer(
    fx, fy, fz, tx, ty, tz,
    speed, ribbonLen, halfWidth, minScreenPx,
    r, g, b, coreBoost, caliber, contrailStep, heavy, surfaceCode, notifyStrike, wobble = 0
  ) {
    const dx = tx - fx;
    const dy = ty - fy;
    const dz = tz - fz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.35) return;
    const inv = 1 / dist;
    const nx = dx * inv, ny = dy * inv, nz = dz * inv;

    const p = this._tracers;
    const i = p.count < p.cap ? p.count++ : 0;
    const i3 = i * 3, i4 = i * 4;
    const initHead = Math.min(dist, ribbonLen * 0.45);

    p.aStart[i3] = fx; p.aStart[i3 + 1] = fy; p.aStart[i3 + 2] = fz;
    p.aEnd[i3] = fx + nx * initHead; p.aEnd[i3 + 1] = fy + ny * initHead; p.aEnd[i3 + 2] = fz + nz * initHead;
    p.aColor[i4] = r; p.aColor[i4 + 1] = g; p.aColor[i4 + 2] = b; p.aColor[i4 + 3] = 1.0;
    p.aStyle[i4] = halfWidth; p.aStyle[i4 + 1] = minScreenPx; p.aStyle[i4 + 2] = 0.98; p.aStyle[i4 + 3] = coreBoost;

    p.sx[i] = fx; p.sy[i] = fy; p.sz[i] = fz;
    p.ex[i] = tx; p.ey[i] = ty; p.ez[i] = tz;
    p.dx[i] = nx; p.dy[i] = ny; p.dz[i] = nz;
    p.dist[i] = dist;
    p.speed[i] = speed;
    p.ribbonLen[i] = Math.min(ribbonLen, Math.max(2.6, dist * 0.72));
    p.age[i] = 0;
    p.maxAge[i] = Math.min(2.8, dist / speed + 0.045);
    p.caliber[i] = caliber;
    p.contrailStep[i] = contrailStep;
    p.lastContrail[i] = 0;
    p.wobble[i] = wobble;
    p.heavy[i] = heavy ? 1 : 0;
    p.surfaceCode[i] = surfaceCode;
    p.notifyStrike[i] = notifyStrike ? 1 : 0;
  }

  _allocMuzzle(x, y, z, dx, dy, dz, len, rad, brakeGain, gain, maxAge) {
    const p = this._muzzles;
    const i = p.count < p.cap ? p.count++ : 0;
    const i4 = i * 4;
    p.aOrigin[i4] = x; p.aOrigin[i4 + 1] = y; p.aOrigin[i4 + 2] = z; p.aOrigin[i4 + 3] = len;
    p.aDir[i4] = dx; p.aDir[i4 + 1] = dy; p.aDir[i4 + 2] = dz; p.aDir[i4 + 3] = rad;
    p.aStyle[i4] = 0; p.aStyle[i4 + 1] = Math.random(); p.aStyle[i4 + 2] = brakeGain; p.aStyle[i4 + 3] = gain;
    p.age[i] = 0;
    p.maxAge[i] = maxAge;
  }

  // ============================================================================
  // 9. PUBLIC COMBAT VFX SPAWNERS
  // ============================================================================

  spawnMuzzleFlash(x, y, z, size = 1.2, lightIntensity = 30, opts = {}) {
    const prof = classifyWeaponProfile({
      caliberMm: opts.caliberMm,
      weaponKind: opts.weaponKind,
      weapon: opts.weapon,
      isCannon: size >= 3.2,
      isAuto: size >= 1.9 && size < 3.2,
      faction: opts.faction
    });

    const isCannon = prof.tier === 'cannon';
    const scaleFactor = clamp(size / (isCannon ? 3.8 : prof.tier === 'autocannon' ? 2.1 : 1.15), 0.72, 1.55);
    const len = prof.flashLen * scaleFactor;
    const rad = prof.flashRad * scaleFactor;

    let dx = 0, dy = 0, dz = 1;
    if (Number.isFinite(opts.dirX) && Number.isFinite(opts.dirZ)) {
      const l = Math.hypot(opts.dirX, opts.dirY || 0, opts.dirZ);
      if (l > 0.001) {
        dx = opts.dirX / l;
        dy = (opts.dirY || 0) / l;
        dz = opts.dirZ / l;
      }
    } else if (Number.isFinite(opts.yaw)) {
      dx = Math.sin(opts.yaw);
      dz = Math.cos(opts.yaw);
    }

    // 4-slot pooled transient muzzle PointLight
    this._triggerMuzzleLight(x, y, z, Math.max(lightIntensity, prof.lightIntensity * 0.85), prof.lightDecaySec, isCannon);

    // Directional multi-lobe muzzle flash
    const maxAge = isCannon ? 0.155 : prof.tier === 'autocannon' ? 0.115 : 0.088;
    const gain = isCannon ? 1.42 : prof.tier === 'autocannon' ? 1.24 : 1.12;
    this._allocMuzzle(x, y, z, dx, dy, dz, len, rad, prof.brakeGain, gain, maxAge);

    // Spinning brass shell-casing ejection arc for rifles, MGs & 30mm autocannons (auto-culled > 115m)
    if (prof.ejectCasing) {
      this._allocCasing(x, y, z, dx, dz, prof.casingScale);
    }

    // Lingering hot barrel smoke wisps curling upward & downwind after cannon / autocannon / MG bursts
    const smSize = prof.smokeSize * scaleFactor;
    const driftSpeed = isCannon ? 6.2 : prof.tier === 'autocannon' ? 3.8 : 2.0;
    this._allocPlume(
      x + dx * (len * 0.35), y + 0.08, z + dz * (len * 0.35),
      dx * driftSpeed + (Math.random() - 0.5) * 0.9,
      0.75 + Math.random() * 0.65,
      dz * driftSpeed + (Math.random() - 0.5) * 0.9,
      y, scaleFactor,
      smSize * 0.58, smSize * 1.42, 1.0, (Math.random() - 0.5) * 1.1,
      0, isCannon ? 2.15 : prof.tier === 'autocannon' ? 1.45 : prof.tier === 'mg' ? 1.25 : 0.78, 1,
      0.77, 0.78, 0.81, isCannon ? 0.46 : prof.tier === 'mg' ? 0.25 : 0.24, 0, 0.16
    );
    if (isCannon || prof.tier === 'autocannon' || prof.tier === 'mg') {
      const curlCount = isCannon ? 2 : 1;
      for (let c = 0; c < curlCount; c++) {
        const wSize = smSize * (isCannon ? 0.42 + c * 0.14 : 0.45);
        this._allocPlume(
          x + dx * (len * (0.14 + c * 0.16)), y + 0.12, z + dz * (len * (0.14 + c * 0.16)),
          dx * (0.9 + c * 0.45) + 0.85,
          1.15 + Math.random() * 0.75,
          dz * (0.9 + c * 0.45) + 0.35,
          y, scaleFactor,
          wSize, wSize * 2.25, 1.0, (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.55),
          -(0.08 + c * 0.11), isCannon ? 2.85 + Math.random() * 0.55 : 1.75 + Math.random() * 0.45, 1,
          0.74, 0.76, 0.80, isCannon ? 0.32 : 0.20, 0, 0.28
        );
      }
    }

    // 125mm tank cannon & 100mm AT gun: low-altitude ground-dust shockwave ring right beneath the muzzle brake + directional blast kick!
    if (prof.shockRing) {
      const rx = -dz;
      const rz = dx;
      const blastX = x + dx * 2.1;
      const blastZ = z + dz * 2.1;
      const groundY = this.heightGrid.sample(blastX, blastZ);
      const overWater = this.isWaterSafe(blastX, blastZ);
      if (overWater) {
        this._allocRing(blastX, groundY + 0.14, blastZ, 1.8, 12.0, 0.52, 0.72, 2, 0.86);
      } else {
        // Crisp expanding ground-dust pressure ring hugging terrain beneath muzzle brake
        this._allocRing(blastX, groundY + 0.14, blastZ, 2.0, 12.8, 0.44, 0.52, 3, 0.88);
        // Directional ground-dust blast kick sweeping forward & laterally from brake baffles
        const terr = this.getTerrainKind(blastX, blastZ);
        const hard = terr === 'bridge' || terr === 'asphalt' || terr === 'cobblestone' || terr === 'urban';
        const dr = hard ? 0.68 : 0.60;
        const dg = hard ? 0.66 : 0.52;
        const db = hard ? 0.62 : 0.40;
        for (let k = 0; k < 5; k++) {
          const sideSign = k === 0 ? 0 : k % 2 === 1 ? 1 : -1;
          const lateral = sideSign * (4.2 + Math.random() * 3.4);
          const forward = (k === 0 ? 6.4 : 2.6 + Math.random() * 2.4);
          this._allocPlume(
            blastX + rx * sideSign * (0.9 + Math.random() * 0.8),
            groundY + 0.38,
            blastZ + rz * sideSign * (0.9 + Math.random() * 0.8),
            rx * lateral + dx * forward,
            0.65 + Math.random() * 0.85,
            rz * lateral + dz * forward,
            groundY, scaleFactor,
            2.15 * scaleFactor, 4.4 * scaleFactor, 0.88, (Math.random() - 0.5) * 1.4,
            -k * 0.015, 0.95 + Math.random() * 0.45, 1,
            dr, dg, db, 0.50, 0, 0.14
          );
        }
      }
      for (let s = 0; s < 10; s++) {
        const spread = 0.45;
        const spd = 15 + Math.random() * 19;
        this._allocSpark(
          x, y, z,
          (dx + (Math.random() - 0.5) * spread) * spd,
          (dy + (Math.random() - 0.35) * spread) * spd,
          (dz + (Math.random() - 0.5) * spread) * spd,
          3.85, 3.25, 1.95, 1.15, 1.5, 0.28 + Math.random() * 0.22, 1.15
        );
      }
    }
  }

  spawnTracer(fromX, fromY, fromZ, toX, toY, toZ, opts = {}) {
    const prof = classifyWeaponProfile(opts);
    const surfaceCode = this._surfaceNameToCode(opts.impactSurface, toX, toZ);
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.4) return;

    // Immediate first round
    this._allocTracer(
      fromX, fromY, fromZ, toX, toY, toZ,
      prof.speed, prof.ribbonLen, prof.halfWidth, prof.minScreenPx,
      prof.trailR, prof.trailG, prof.trailB, prof.coreBoost,
      prof.caliberMm, prof.contrailStep, prof.heavy, surfaceCode, true,
      prof.tier === 'rocket' ? 0.16 : 0
    );

    // Staggered visual micro-bursts for rifles (2 rounds @ 45ms), MGs (3 rounds @ 45ms), and 30mm autocannon (2 rounds @ 55ms)
    if (prof.burstCount > 1 && !opts.singleRound) {
      const q = this._pending;
      for (let b = 1; b < prof.burstCount; b++) {
        if (q.count >= q.cap) break;
        const slot = q.count++;
        const sp = prof.burstSpread;
        q.delay[slot] = b * prof.burstDelaySec;
        q.fx[slot] = fromX;
        q.fy[slot] = fromY;
        q.fz[slot] = fromZ;
        q.tx[slot] = toX + (Math.random() - 0.5) * sp;
        q.ty[slot] = toY + (Math.random() - 0.5) * (sp * 0.35);
        q.tz[slot] = toZ + (Math.random() - 0.5) * sp;
        q.speed[slot] = prof.speed * (0.97 + Math.random() * 0.06);
        q.ribbonLen[slot] = prof.ribbonLen;
        q.halfWidth[slot] = prof.halfWidth;
        q.minScreenPx[slot] = prof.minScreenPx;
        q.r[slot] = prof.trailR;
        q.g[slot] = prof.trailG;
        q.b[slot] = prof.trailB;
        q.coreBoost[slot] = prof.coreBoost;
        q.caliber[slot] = prof.caliberMm;
        q.contrailStep[slot] = prof.contrailStep;
        q.flashLen[slot] = prof.flashLen * 0.85;
        q.flashRad[slot] = prof.flashRad * 0.85;
        q.brakeGain[slot] = prof.brakeGain;
        q.casingScale[slot] = prof.ejectCasing ? prof.casingScale : 0;
        q.heavy[slot] = prof.heavy ? 1 : 0;
        q.surfaceCode[slot] = surfaceCode;
      }
    }
  }

  spawnAtgmFlight(fromX, fromZ, toX, toZ) {
    const sy = this.getSurfaceY(fromX, fromZ) + 1.45;
    const ey = this.getSurfaceY(toX, toZ) + 1.35;
    const dx = toX - fromX, dz = toZ - fromZ;
    const len = Math.max(1, Math.hypot(dx, dz));
    this.spawnContrailPuff({ x: fromX - (dx / len) * 1.5, y: sy, z: fromZ - (dz / len) * 1.5 }, 3.6);
    this._allocTracer(
      fromX, sy, fromZ, toX, ey, toZ,
      95, 7.5, 0.26, 4.0,
      3.45, 1.55, 0.38, 1.75,
      93, 3.5, true, 4, false, 0.22
    );
  }

  spawnContrailPuff(pos, size = 2.2) {
    if (!pos) return;
    this._allocPlume(
      pos.x, pos.y, pos.z,
      (Math.random() - 0.5) * 0.8,
      0.8 + Math.random() * 0.7,
      (Math.random() - 0.5) * 0.8,
      pos.y, 1.0,
      size, size * 1.85, 1.0, (Math.random() - 0.5) * 0.9,
      0, 1.45, 1,
      0.78, 0.80, 0.82, 0.56, 0, 0.18
    );
  }

  spawnWreckSmokePuff(pos) {
    if (!pos) return;
    this._allocPlume(
      pos.x + (Math.random() - 0.5) * 0.8, pos.y + 1.5, pos.z + (Math.random() - 0.5) * 0.8,
      0.4, 3.4, -0.2,
      pos.y, 0.55,
      2.1, 5.2, 1.0, (Math.random() - 0.5) * 0.5,
      0, 3.6, 0,
      1, 1, 1, 0.66, 0.45, 0.55
    );
  }

  // Surface- & caliber-aware ballistic impact burst (zero extra draw calls!)
  spawnImpactBurst(x, y, z, surfaceCode, caliberMm = 5.45, dirX = 0, dirY = -0.1, dirZ = 1) {
    if (surfaceCode === 4) return;
    const calScale = caliberMm >= 100 ? 1.85 : caliberMm >= 80 ? 1.5 : caliberMm >= 25 ? 1.2 : caliberMm >= 7 ? 0.85 : 0.68;

    if (surfaceCode === 1) {
      // Water / ford -> crisp vertical white splash column + expanding white ripple + droplets
      const surfY = this.heightGrid.sample(x, z);
      const cols = caliberMm >= 25 ? 3 : 2;
      for (let c = 0; c < cols; c++) {
        const w = (1.1 + c * 0.35) * calScale;
        const hRatio = 2.1 + Math.random() * 0.75;
        this._allocPlume(
          x + (Math.random() - 0.5) * 0.6 * calScale,
          surfY + w * 0.55,
          z + (Math.random() - 0.5) * 0.6 * calScale,
          (Math.random() - 0.5) * 1.4,
          (2.6 + Math.random() * 2.4) * calScale,
          (Math.random() - 0.5) * 1.4,
          surfY, calScale,
          w, w * 1.15, hRatio, (Math.random() - 0.5) * 0.25,
          c * -0.025, 0.72 + Math.random() * 0.28, 2,
          0.94, 0.97, 1.0, 0.84, 0, 0.22
        );
      }
      this._allocRing(x, surfY + 0.14, z, 0.65 * calScale, 4.6 * calScale, 0.62, 0.78, 2, 0.82);
      const drops = caliberMm >= 25 ? 8 : 4;
      for (let d = 0; d < drops; d++) {
        const a = Math.random() * TAU;
        const spd = (2.5 + Math.random() * 5.2) * calScale;
        this._allocDebris(
          x, surfY + 0.25, z,
          Math.cos(a) * spd, (6.5 + Math.random() * 7.5) * calScale, Math.sin(a) * spd,
          0.32 * calScale, 0.84, 0.92, 0.96, 0.52 + Math.random() * 0.25
        );
      }
      return;
    }

    if (surfaceCode === 2) {
      // Buildings / bunkers / asphalt / bridges -> flint impact flash + directional masonry/brick spall cone + 2-stage dust
      this._allocFlash(x, y, z, 0.82 * calScale, 2.0 * calScale, 0.088, 3.35, 2.35, 1.22, 0.94, 9.5);
      const puffs = caliberMm >= 25 ? 4 : 2;
      for (let k = 0; k < puffs; k++) {
        const s = (1.15 + Math.random() * 0.7) * calScale;
        const kick = (1.6 + Math.random() * 2.4) * (k === 0 ? 1.3 : 0.85);
        this._allocPlume(
          x - dirX * 0.35 + (Math.random() - 0.5) * 0.55,
          y + 0.18,
          z - dirZ * 0.35 + (Math.random() - 0.5) * 0.55,
          -dirX * kick + (Math.random() - 0.5) * 1.6,
          1.25 + Math.random() * 1.55,
          -dirZ * kick + (Math.random() - 0.5) * 1.6,
          y, calScale,
          s, s * 2.15, 1.0, (Math.random() - 0.5) * 1.25,
          -k * 0.025, 1.05 + Math.random() * 0.55, 1,
          0.76, 0.73, 0.67, 0.64, 0, 0.18
        );
      }
      const spCount = caliberMm >= 25 ? 12 : 6;
      for (let s = 0; s < spCount; s++) {
        const spd = (6.5 + Math.random() * 13.0) * calScale;
        this._allocSpark(
          x, y, z,
          (-dirX * 0.72 + (Math.random() - 0.5) * 1.25) * spd,
          (4.0 + Math.random() * 9.5) * calScale,
          (-dirZ * 0.72 + (Math.random() - 0.5) * 1.25) * spd,
          3.75, 3.05, 1.65, 0.88, 0.95, 0.32 + Math.random() * 0.28, 0.95
        );
      }
      const chips = caliberMm >= 25 ? 8 : 4;
      for (let c = 0; c < chips; c++) {
        const spd = (4.2 + Math.random() * 8.2) * calScale;
        const brick = c % 3 === 0;
        // Directional spalling cone rebounding outward from the masonry face
        const spreadX = (Math.random() - 0.5) * 1.15;
        const spreadZ = (Math.random() - 0.5) * 1.15;
        this._allocDebris(
          x - dirX * 0.25, y + 0.08, z - dirZ * 0.25,
          (-dirX * 0.75 + spreadX) * spd,
          (4.6 + Math.random() * 6.8) * calScale,
          (-dirZ * 0.75 + spreadZ) * spd,
          (0.48 + Math.random() * 0.52) * calScale,
          brick ? 0.62 : 0.68, brick ? 0.38 : 0.65, brick ? 0.29 : 0.60,
          0.72 + Math.random() * 0.42
        );
      }
      return;
    }

    if (surfaceCode === 3) {
      // Armor hit -> bright metallic flash + directional incandescent spark shower + heavy molten arcs + acrid smoke + embers
      this._allocFlash(x, y, z, 1.12 * calScale, 2.6 * calScale, 0.10, 3.7, 2.75, 1.35, 1.0, 11.5);
      const spCount = caliberMm >= 25 ? 22 : 12;
      for (let s = 0; s < spCount; s++) {
        const heavyDrop = s % 4 === 0;
        const spd = (heavyDrop ? 4.5 + Math.random() * 7.0 : 9.5 + Math.random() * 17.0) * calScale;
        this._allocSpark(
          x, y, z,
          (-dirX * 0.78 + (Math.random() - 0.5) * 1.35) * spd,
          (heavyDrop ? 3.2 + Math.random() * 5.2 : 5.2 + Math.random() * 12.8) * calScale,
          (-dirZ * 0.78 + (Math.random() - 0.5) * 1.35) * spd,
          3.85, 3.28, 1.95,
          heavyDrop ? 1.25 : 0.96, heavyDrop ? 0.95 : 1.28,
          (heavyDrop ? 0.62 : 0.42) + Math.random() * 0.42,
          heavyDrop ? 1.15 : 1.05
        );
      }
      // Tight acrid metallic hit puff
      this._allocPlume(
        x - dirX * 0.2, y + 0.2, z - dirZ * 0.2,
        -dirX * 1.4, 1.6 + Math.random() * 0.9, -dirZ * 1.4,
        y, calScale,
        0.95 * calScale, 1.95 * calScale, 1.0, (Math.random() - 0.5) * 1.4,
        0, 0.95 + Math.random() * 0.4, 1,
        0.44, 0.43, 0.40, 0.56, 0, 0.22
      );
      const emb = caliberMm >= 25 ? 6 : 3;
      for (let e = 0; e < emb; e++) {
        this._allocEmber(
          x, z, y - 0.4, 0.35 + Math.random() * 0.65,
          Math.random() * TAU, (Math.random() > 0.5 ? 1 : -1) * 3.8,
          2.8 + Math.random() * 2.5, 2.9, 1.35, 0.28, 1.1, 0, 0.95 + Math.random() * 0.45
        );
      }
      return;
    }

    // Default (0): Soil / field / forest -> directional upward dark-earth clod fountain + warm ground-feathered tan dust
    if (caliberMm >= 25) {
      this._allocFlash(x, y + 0.15, z, 0.85 * calScale, 1.9 * calScale, 0.08, 2.7, 1.4, 0.38, 0.8, 7.0);
    }
    const dustCount = caliberMm >= 25 ? 4 : 2;
    for (let k = 0; k < dustCount; k++) {
      const s = (1.15 + Math.random() * 0.68) * calScale;
      this._allocPlume(
        x + (Math.random() - 0.5) * 0.55 * calScale,
        y + 0.22,
        z + (Math.random() - 0.5) * 0.55 * calScale,
        (-dirX * 0.65 + (Math.random() - 0.5) * 1.8) * calScale,
        (1.75 + Math.random() * 2.0) * calScale,
        (-dirZ * 0.65 + (Math.random() - 0.5) * 1.8) * calScale,
        y, calScale,
        s, s * 2.15, 1.0, (Math.random() - 0.5) * 1.0,
        0, 1.0 + Math.random() * 0.55, 1,
        0.59, 0.50, 0.38, 0.66, 0, 0.2
      );
    }
    const clods = caliberMm >= 25 ? 9 : 5;
    for (let c = 0; c < clods; c++) {
      const a = Math.random() * TAU;
      const spd = (2.6 + Math.random() * 6.4) * calScale;
      this._allocDebris(
        x, y + 0.14, z,
        Math.cos(a) * spd - dirX * 1.4 * calScale,
        (5.8 + Math.random() * 7.4) * calScale,
        Math.sin(a) * spd - dirZ * 1.4 * calScale,
        (0.52 + Math.random() * 0.58) * calScale, 0.27, 0.21, 0.14, 0.72 + Math.random() * 0.42
      );
    }
  }

  // Armor ricochet: metallic HDR flash + directional incandescent spark shower + embers + high-angle deflected tracer streak!
  spawnRicochet(x, z, yOffset = 1.4, opts = {}) {
    // Simulation hits already carry an absolute plate height. Only legacy
    // callers without a hit point supply a height above the local terrain.
    const py = Number.isFinite(opts.y) ? opts.y : this.getSurfaceY(x,z) + yOffset;

    this._allocFlash(x, py, z, 1.65, 3.4, 0.11, 3.6, 2.85, 1.45, 1.0, 12.0);
    this._triggerMuzzleLight(x, py, z, 42, 0.075, false);

    // Deflection azimuth (angled off incoming yaw if provided, or clean upward glancing angle)
    const defYaw = Number.isFinite(opts.yaw)
      ? opts.yaw + (Math.random() > 0.5 ? 0.55 : -0.55) + (Math.random() - 0.5) * 0.35
      : Math.random() * TAU;
    const defDx = Math.sin(defYaw);
    const defDz = Math.cos(defYaw);

    // 26 directional incandescent HDR sparks (zero Mesh/Material allocations!)
    for (let i = 0; i < 26; i++) {
      const spread = (Math.random() - 0.5) * 1.45;
      const ang = defYaw + spread;
      const spd = 8 + Math.random() * 18;
      const hot = i % 2 === 0;
      this._allocSpark(
        x, py, z,
        Math.sin(ang) * spd,
        6.5 + Math.random() * 14.5,
        Math.cos(ang) * spd,
        hot ? 3.45 : 2.75, hot ? 2.75 : 1.48, hot ? 1.38 : 0.34,
        1.05, 1.25, 0.52 + Math.random() * 0.45
      );
    }

    // 6 swirling incandescent embers
    for (let e = 0; e < 6; e++) {
      this._allocEmber(
        x, z, py - EMBER_LIFT, 0.4 + Math.random() * 0.9,
        Math.random() * TAU, (Math.random() > 0.5 ? 1 : -1) * 3.5,
        3.2 + Math.random() * 3.2, 3.0, 1.45, 0.35, 1.2, 0, 1.1 + Math.random() * 0.45
      );
    }

    // High-angle deflected ricochet tracer streak climbing off the armor plate!
    const streakLen = 58 + Math.random() * 24;
    const climbY = 24 + Math.random() * 16;
    this._allocTracer(
      x, py, z,
      x + defDx * streakLen, py + climbY, z + defDz * streakLen,
      235, 13.5, 0.14, 3.0,
      3.55, 2.35, 0.82, 1.45,
      opts.caliberMm || 100, 0, false, 4, false, 0
    );

    // Subtle metallic puff
    this.spawnContrailPuff({ x, y: py, z }, 1.8);
  }

  // Full pooled explosion: HDR starburst, multi-lobe volumetric FBM fireball, shockwave & dust rings,
  // dark soot smoke column w/ ember glow, swirling embers, 66 gravity-bouncing sparks (+ building collapse dust)
  // ALL rendered in the static instanced pools (zero per-explosion Mesh/Material allocations!)
  spawnExplosion(x, z, scale = 1.0, opts = {}) {
    const baseY = Number.isFinite(opts.y) ? opts.y : this.getSurfaceY(x, z);
    const sc = clamp(scale, 0.55, 2.2);
    const seed = Math.random() * 100.0;
    const posY = baseY + 0.5 * sc;

    // 1. Crisp local HDR starburst flash (tightened radius so clustered HE blasts punch locally without screen washout)
    this._allocFlash(x, baseY + 1.3 * sc, z, 2.5 * sc, 4.4 * sc, 0.145, 2.25, 1.08, 0.24, 0.92, 4.5);

    // 2. Multi-lobe volumetric 2-tap FBM fireball plumes
    const lobes = opts.isEra ? 3 : 5;
    for (let l = 0; l < lobes; l++) {
      const offR = l === 0 ? 0 : (0.7 + Math.random() * 1.4) * sc;
      const offA = l * 2.39996 + seed;
      this._allocFireball(
        x + Math.cos(offA) * offR,
        posY + l * 0.45 * sc,
        z + Math.sin(offA) * offR,
        (l === 0 ? 4.2 : 2.9 + Math.random() * 1.1) * sc,
        (l === 0 ? 8.2 : 6.2 + Math.random() * 1.8) * sc,
        (3.6 + l * 0.65) * sc,
        (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.7),
        -l * 0.024,
        (opts.isEra ? 0.72 : 1.22) + Math.random() * 0.3,
        l * 0.85
      );
    }

    // 3. Expanding ground shockwave + debris dust wave rings (or giant water geyser if over water!)
    const overWater = !opts.isEra && !opts.isBuildingCollapse && this.isWaterSafe(x, z);
    if (overWater) {
      this._allocRing(x, baseY + 0.18, z, 2.8 * sc, 24.0 * sc, 0.62, 1.35, 2, 0.92);
      for (let w = 0; w < 6; w++) {
        const ang = (w / 6) * TAU + seed;
        const rad = (0.8 + Math.random() * 1.6) * sc;
        this._allocPlume(
          x + Math.cos(ang) * rad, baseY + 2.2 * sc, z + Math.sin(ang) * rad,
          Math.cos(ang) * 2.4 * sc, (5.5 + Math.random() * 4.5) * sc, Math.sin(ang) * 2.4 * sc,
          baseY, sc,
          3.2 * sc, 4.5 * sc, 2.3, (Math.random() - 0.5) * 0.3,
          -w * 0.025, 1.35 + Math.random() * 0.35, 2,
          0.92, 0.96, 1.0, 0.88, 0, 0.25
        );
      }
    } else {
      this._allocRing(x, baseY + 0.25, z, 3.0 * sc, 28.0 * sc, 0.72, 0.52, 0, 1.0);
      this._allocRing(x, baseY + 0.18, z, 3.8 * sc, 24.5 * sc, 0.52, 1.25, 1, 1.0);
    }

    // 4. Tall billowing dark soot smoke column w/ ember glow
    const smokeCount = opts.isEra ? 10 : 24;
    for (let i = 0; i < smokeCount; i++) {
      const frac = i / Math.max(1, smokeCount - 1);
      const ang = i * 2.39996 + seed;
      const rad = (0.4 + Math.random() * 1.3) * sc;
      this._allocPlume(
        x + Math.cos(ang) * rad,
        baseY + (0.8 + Math.random() * 1.2) * sc,
        z + Math.sin(ang) * rad,
        Math.cos(ang) * 0.7 * sc,
        (6.8 + (1 - frac * 0.32) * 4.5 + Math.random() * 1.8) * sc,
        Math.sin(ang) * 0.7 * sc,
        baseY, sc,
        (4.2 + Math.random() * 1.8) * sc,
        (8.8 + frac * 5.2) * sc,
        1.0,
        (Math.random() > 0.5 ? 1 : -1) * (0.25 + Math.random() * 0.4),
        -i * 0.045,
        (opts.isEra ? 2.2 : 4.4) + Math.random() * 1.6,
        0,
        1, 1, 1,
        0.78 + Math.random() * 0.15,
        i < 12 ? 1.1 - frac * 0.35 : 0.32,
        0.55
      );
    }

    // 5. Swirling HDR base embers
    const emberCount = opts.isEra ? 14 : 26;
    for (let i = 0; i < emberCount; i++) {
      const hot = i % 2 === 0;
      this._allocEmber(
        x, z, baseY,
        (0.6 + Math.random() * 2.1) * sc,
        Math.random() * TAU,
        (Math.random() > 0.5 ? 1 : -1) * (2.4 + Math.random() * 3.2),
        (3.6 + Math.random() * 4.4) * sc,
        hot ? 2.8 : 2.2, hot ? 1.55 : 0.65, hot ? 0.4 : 0.12,
        (1.1 + Math.random() * 1.1) * sc,
        -Math.random() * 0.35,
        2.0 + Math.random() * 1.4
      );
    }

    // 6. 64+ gravity-bouncing incandescent HDR sparks (O(1) height-grid bounce!)
    const sparkCount = opts.isEra ? 46 : 66;
    for (let i = 0; i < sparkCount; i++) {
      const ang = Math.random() * TAU;
      const spd = (8.5 + Math.random() * 22.0) * sc;
      const vy = (8.0 + Math.random() * 18.5) * sc;
      const hot = Math.random() <= 0.35;
      this._allocSpark(
        x, posY, z,
        Math.cos(ang) * spd, vy, Math.sin(ang) * spd,
        hot ? 3.35 : 2.6, hot ? 2.65 : 1.4, hot ? 1.2 : 0.34,
        1.0, 1.0,
        0.9 + Math.random() * 1.0
      );
    }

    // 7. Extra structural masonry dust cloud + chunks when a building collapses
    if (opts.isBuildingCollapse) {
      for (let d = 0; d < 24; d++) {
        const ang = (d / 24) * TAU;
        const spd = 6 + Math.random() * 9;
        const light = d % 2 === 0;
        this._allocPlume(
          x + Math.cos(ang) * 3.5, baseY + 1.5 + (d % 4) * 1.8, z + Math.sin(ang) * 3.5,
          Math.cos(ang) * spd, 2.2 + Math.random() * 3.5, Math.sin(ang) * spd,
          baseY, sc,
          6.5 + Math.random() * 3.5, (6.5 + Math.random() * 3.5) * 1.85, 1.0,
          (Math.random() > 0.5 ? 1 : -1) * 0.45,
          0, 3.4 + Math.random() * 1.4, 1,
          light ? 0.486 : 0.361, light ? 0.447 : 0.333, light ? 0.392 : 0.298,
          0.82, 0, 0.18
        );
      }
      for (let c = 0; c < 14; c++) {
        const ang = Math.random() * TAU;
        const spd = 4 + Math.random() * 10;
        this._allocDebris(
          x + Math.cos(ang) * 2.0, baseY + 2.5, z + Math.sin(ang) * 2.0,
          Math.cos(ang) * spd, 5 + Math.random() * 9, Math.sin(ang) * spd,
          0.9 + Math.random() * 1.1, 0.52, 0.48, 0.43, 1.2 + Math.random() * 0.7
        );
      }
    }
  }

  // ---- Pooled Tactical Smoke Screens (1 draw call for all active smoke screens!) ----
  syncTacticalSmokes(state) {
    const smokes = state?.smokes || [];
    const ts = this._tacticalSmokes;
    let outIdx = 0;
    // A screen still blocks sight when the particle budget is full. Share
    // the pool across clouds so a late smoke order never vanishes.
    const puffCount = Math.max(1, Math.min(14, Math.floor(ts.cap / (smokes.length || 1))));

    for (let i = 0; i < smokes.length; i++) {
      const sm = smokes[i];
      if (!sm) continue;
      const baseY = this.getSurfaceY(sm.x, sm.z);
      const rad = sm.radius || 18;
      const isTicks = typeof sm.maxTtl === 'number' && sm.maxTtl > 45;
      const remSec = (sm.remaining ?? sm.ttl ?? 10) / (isTicks ? 30 : 1);
      const durSec = (sm.duration ?? sm.maxTtl ?? 20) / (isTicks ? 30 : 1);
      const lifeAlpha = clamp(Math.min(1, remSec / 3.0) * Math.min(1, (durSec - remSec + 0.5) / 1.2), 0.12, 0.86);

      for (let p = 0; p < puffCount && outIdx < ts.cap; p++) {
        const ang = p * 2.39996;
        const dist = p === 0 ? 0 : Math.sqrt(p / puffCount) * rad * 0.76;
        const size = rad * (0.58 + (p % 3) * 0.13);
        const px = sm.x + Math.cos(ang) * dist;
        const pz = sm.z + Math.sin(ang) * dist;
        const puffGroundY = p === 0 ? baseY : this.heightGrid.sample(px, pz);
        const o4 = outIdx * 4;
        ts.aPosSize[o4] = px;
        ts.aPosSize[o4 + 1] = puffGroundY + size * 0.30 + (p % 4) * 0.72;
        ts.aPosSize[o4 + 2] = pz;
        ts.aPosSize[o4 + 3] = size;

        ts.aParams[o4] = p * 0.9;
        ts.aParams[o4 + 1] = p * 9.7 + (sm.x % 17);
        ts.aParams[o4 + 2] = (p % 2 === 0 ? 1 : -1) * 0.12;
        ts.aParams[o4 + 3] = lifeAlpha;
        ts.aGroundY[outIdx] = puffGroundY;
        outIdx++;
      }
    }

    ts.count = outIdx;
    ts.mesh.count = outIdx;
    if (outIdx > 0) {
      ts.posAttr.needsUpdate = true;
      ts.paramAttr.needsUpdate = true;
      ts.groundAttr.needsUpdate = true;
    }
  }

  _surfaceNameToCode(name, x, z) {
    if (name === 'armor') return 3;
    if (name === 'building' || name === 'concrete' || name === 'bunker') return 2;
    if (name === 'water' || name === 'ford') return 1;
    if (name === 'soil' || name === 'field' || name === 'forest') return 0;
    if (this.isWaterSafe(x, z)) return 1;
    const terr = this.getTerrainKind(x, z);
    if (terr === 'water' || terr === 'ford') return 1;
    if (terr === 'asphalt' || terr === 'cobblestone' || terr === 'urban' || terr === 'bridge') return 2;
    return 0;
  }

  // ============================================================================
  // 10. MAIN PER-FRAME UPDATE (SWAP-REMOVE, ZERO ALLOCATIONS)
  // ============================================================================

  update(dt, t, camera, viewW, viewH, onTracerStrike) {
    if (this._disposed) return;

    this.stepMuzzleLights(dt);

    // Update shared shader uniforms (viewport height, camera height/near/far/ortho, global time, fire backlight)
    const trMat = this._tracers.mat;
    const safeW = Math.max(1, viewW || 1920);
    const safeH = Math.max(1, viewH || 1080);
    trMat.uniforms.uViewportH.value = safeH;
    let isOrtho = 0.0;
    if (camera) {
      isOrtho = camera.isOrthographicCamera ? 1.0 : 0.0;
      trMat.uniforms.uIsOrtho.value = isOrtho;
      if (camera.position && Number.isFinite(camera.position.y)) {
        this._camHeight = Math.max(0, camera.position.y);
      }
      if (isOrtho > 0.5 && camera.matrixWorld) {
        // Camera +Z axis in world space points toward viewer in Three.js
        const e = camera.matrixWorld.elements;
        this._camFwdScratch.set(e[8], e[9], e[10]).normalize();
        trMat.uniforms.uCamForward.value.copy(this._camFwdScratch);
      }
    }

    const nearP = camera?.near || 0.5;
    const farP = camera?.far || 1500;
    for (const mat of [this._fireballs.mat, this._plumes.mat, this._tacticalSmokes.mat]) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uCameraNearFar.value.set(nearP, farP);
      mat.uniforms.uInvResolution.value.set(1 / safeW, 1 / safeH);
      mat.uniforms.uIsOrtho.value = isOrtho;
    }

    // Track strongest active muzzle flash or fireball for warm volumetric smoke backlight scattering
    let bestGlow = 0;
    let bx = 0, by = 0, bz = 0;
    for (let i = 0; i < this.muzzleLights.length; i++) {
      const slot = this.muzzleLights[i];
      if (!slot.active) continue;
      const g = clamp(slot.light.intensity / 65, 0, 1.35);
      if (g > bestGlow) {
        bestGlow = g;
        bx = slot.light.position.x;
        by = slot.light.position.y;
        bz = slot.light.position.z;
      }
    }
    if (this._fireballs.count > 0) {
      const fb = this._fireballs;
      for (let i = 0; i < fb.count; i++) {
        if (fb.age[i] < 0) continue;
        const frac = clamp(fb.age[i] / fb.maxAge[i], 0, 1);
        const g = (1.0 - frac) * 1.45;
        if (g > bestGlow) {
          bestGlow = g;
          const i4 = i * 4;
          bx = fb.aPosSize[i4];
          by = fb.aPosSize[i4 + 1];
          bz = fb.aPosSize[i4 + 2];
        }
      }
    }
    this._fireLightPos.set(bx, by, bz, bestGlow);

    if (dt > 0) {
      this._stepPendingShots(dt);
      this._stepTracers(dt, onTracerStrike);
      this._stepMuzzles(dt);
      this._stepFlashes(dt);
      this._stepFireballs(dt);
      this._stepRings(dt);
      this._stepPlumes(dt, t);
      this._stepSparks(dt, t);
      this._stepDebris(dt);
      this._stepCasings(dt);
    } else if (this._camHeight > CASING_CULL_HEIGHT) {
      this._casings.mesh.count = 0;
    }
  }

  _stepPendingShots(dt) {
    const q = this._pending;
    for (let i = q.count - 1; i >= 0; i--) {
      q.delay[i] -= dt;
      if (q.delay[i] <= 0) {
        const fx = q.fx[i], fy = q.fy[i], fz = q.fz[i];
        const tx = q.tx[i], ty = q.ty[i], tz = q.tz[i];
        const dx = tx - fx, dy = ty - fy, dz = tz - fz;
        const d = Math.hypot(dx, dy, dz);
        if (d > 0.35) {
          const inv = 1 / d;
          this._allocMuzzle(fx, fy, fz, dx * inv, dy * inv, dz * inv, q.flashLen[i], q.flashRad[i], q.brakeGain[i], 0.92, 0.055);
          if (q.casingScale[i] > 0) {
            this._allocCasing(fx, fy, fz, dx * inv, dz * inv, q.casingScale[i]);
          }
          this._allocTracer(
            fx, fy, fz, tx, ty, tz,
            q.speed[i], q.ribbonLen[i], q.halfWidth[i], q.minScreenPx[i],
            q.r[i], q.g[i], q.b[i], q.coreBoost[i],
            q.caliber[i], q.contrailStep[i], q.heavy[i] === 1, q.surfaceCode[i], false, 0
          );
        }
        const last = --q.count;
        if (i !== last) {
          q.delay[i] = q.delay[last];
          q.fx[i] = q.fx[last]; q.fy[i] = q.fy[last]; q.fz[i] = q.fz[last];
          q.tx[i] = q.tx[last]; q.ty[i] = q.ty[last]; q.tz[i] = q.tz[last];
          q.speed[i] = q.speed[last]; q.ribbonLen[i] = q.ribbonLen[last];
          q.halfWidth[i] = q.halfWidth[last]; q.minScreenPx[i] = q.minScreenPx[last];
          q.r[i] = q.r[last]; q.g[i] = q.g[last]; q.b[i] = q.b[last];
          q.coreBoost[i] = q.coreBoost[last]; q.caliber[i] = q.caliber[last];
          q.contrailStep[i] = q.contrailStep[last];
          q.flashLen[i] = q.flashLen[last]; q.flashRad[i] = q.flashRad[last]; q.brakeGain[i] = q.brakeGain[last];
          q.casingScale[i] = q.casingScale[last];
          q.heavy[i] = q.heavy[last]; q.surfaceCode[i] = q.surfaceCode[last];
        }
      }
    }
  }

  _stepTracers(dt, onTracerStrike) {
    const p = this._tracers;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const headDist = p.age[i] * p.speed[i];
      const totalDist = p.dist[i];
      const tailDist = Math.max(0, headDist - p.ribbonLen[i]);

      if (headDist >= totalDist || p.age[i] >= p.maxAge[i]) {
        const ex = p.ex[i], ey = p.ey[i], ez = p.ez[i];
        const surfaceCode = p.surfaceCode[i];
        const caliber = p.caliber[i];
        const dx = p.dx[i], dy = p.dy[i], dz = p.dz[i];
        const heavy = p.heavy[i] === 1;
        const notify = p.notifyStrike[i] === 1;

        this._swapRemoveTracer(i);

        // Trigger surface- & caliber-aware ballistic impact burst + atmosphere strike
        if (surfaceCode !== 4) {
          this.spawnImpactBurst(ex, ey, ez, surfaceCode, caliber, dx, dy, dz);
        }
        if (notify && typeof onTracerStrike === 'function') {
          onTracerStrike(ex, ez, this.getTerrainKind(ex, ez), heavy);
        }
        continue;
      }

      const clampedHead = Math.min(totalDist, headDist);
      const sx = p.sx[i], sy = p.sy[i], sz = p.sz[i];
      const dx = p.dx[i], dy = p.dy[i], dz = p.dz[i];
      const wob = p.wobble[i];
      const wx = wob > 0 ? Math.sin(p.age[i] * 24) * wob : 0;
      const wy = wob > 0 ? Math.cos(p.age[i] * 24) * wob : 0;

      const i3 = i * 3;
      p.aStart[i3] = sx + dx * tailDist + wx * 0.5;
      p.aStart[i3 + 1] = sy + dy * tailDist + wy * 0.5;
      p.aStart[i3 + 2] = sz + dz * tailDist;

      const hx = sx + dx * clampedHead + wx;
      const hy = sy + dy * clampedHead + wy;
      const hz = sz + dz * clampedHead;
      p.aEnd[i3] = hx;
      p.aEnd[i3 + 1] = hy;
      p.aEnd[i3 + 2] = hz;

      // Rocket contrail / 30mm faint smoke beads
      const cStep = p.contrailStep[i];
      if (cStep > 0 && clampedHead - p.lastContrail[i] >= cStep) {
        p.lastContrail[i] = clampedHead;
        const isRocket = p.caliber[i] >= 80;
        this._allocPlume(
          hx, hy, hz,
          (Math.random() - 0.5) * 0.6, 0.55 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6,
          hy, 1.0,
          isRocket ? 1.65 : 0.72, isRocket ? 2.8 : 1.15, 1.0, (Math.random() - 0.5) * 0.8,
          0, isRocket ? 1.35 : 0.52, 1,
          0.80, 0.82, 0.84, isRocket ? 0.54 : 0.24, 0, 0.18
        );
      }
    }

    p.mesh.count = p.count;
    if (p.count > 0) {
      p.startAttr.needsUpdate = true;
      p.endAttr.needsUpdate = true;
      p.colAttr.needsUpdate = true;
      p.styleAttr.needsUpdate = true;
    }
  }

  _swapRemoveTracer(i) {
    const p = this._tracers;
    const last = --p.count;
    if (i === last) return;
    const i3 = i * 3, l3 = last * 3;
    const i4 = i * 4, l4 = last * 4;
    p.aStart[i3] = p.aStart[l3]; p.aStart[i3 + 1] = p.aStart[l3 + 1]; p.aStart[i3 + 2] = p.aStart[l3 + 2];
    p.aEnd[i3] = p.aEnd[l3]; p.aEnd[i3 + 1] = p.aEnd[l3 + 1]; p.aEnd[i3 + 2] = p.aEnd[l3 + 2];
    p.aColor[i4] = p.aColor[l4]; p.aColor[i4 + 1] = p.aColor[l4 + 1]; p.aColor[i4 + 2] = p.aColor[l4 + 2]; p.aColor[i4 + 3] = p.aColor[l4 + 3];
    p.aStyle[i4] = p.aStyle[l4]; p.aStyle[i4 + 1] = p.aStyle[l4 + 1]; p.aStyle[i4 + 2] = p.aStyle[l4 + 2]; p.aStyle[i4 + 3] = p.aStyle[l4 + 3];
    p.sx[i] = p.sx[last]; p.sy[i] = p.sy[last]; p.sz[i] = p.sz[last];
    p.ex[i] = p.ex[last]; p.ey[i] = p.ey[last]; p.ez[i] = p.ez[last];
    p.dx[i] = p.dx[last]; p.dy[i] = p.dy[last]; p.dz[i] = p.dz[last];
    p.dist[i] = p.dist[last]; p.speed[i] = p.speed[last]; p.ribbonLen[i] = p.ribbonLen[last];
    p.age[i] = p.age[last]; p.maxAge[i] = p.maxAge[last];
    p.caliber[i] = p.caliber[last]; p.contrailStep[i] = p.contrailStep[last]; p.lastContrail[i] = p.lastContrail[last];
    p.wobble[i] = p.wobble[last]; p.heavy[i] = p.heavy[last]; p.surfaceCode[i] = p.surfaceCode[last]; p.notifyStrike[i] = p.notifyStrike[last];
  }

  _stepMuzzles(dt) {
    const p = this._muzzles;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const i4 = i * 4, l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aOrigin[i4 + k] = p.aOrigin[l4 + k];
            p.aDir[i4 + k] = p.aDir[l4 + k];
            p.aStyle[i4 + k] = p.aStyle[l4 + k];
          }
          p.age[i] = p.age[last];
          p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }
      p.aStyle[i * 4] = frac;
    }
    p.mesh.count = p.count;
    if (p.count > 0) {
      p.originAttr.needsUpdate = true;
      p.dirAttr.needsUpdate = true;
      p.styleAttr.needsUpdate = true;
    }
  }

  _stepFlashes(dt) {
    const p = this._flashes;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const i4 = i * 4, l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aPosSize[i4 + k] = p.aPosSize[l4 + k];
            p.aAnim[i4 + k] = p.aAnim[l4 + k];
            p.aColor[i4 + k] = p.aColor[l4 + k];
            p.aExtra[i4 + k] = p.aExtra[l4 + k];
          }
          p.baseSize[i] = p.baseSize[last];
          p.growSize[i] = p.growSize[last];
          p.rotSpeed[i] = p.rotSpeed[last];
          p.age[i] = p.age[last];
          p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }
      const sc = p.baseSize[i] + Math.pow(frac, 0.35) * p.growSize[i];
      const i4 = i * 4;
      p.aPosSize[i4 + 3] = sc;
      p.aAnim[i4] = frac;
      p.aAnim[i4 + 2] += dt * p.rotSpeed[i];
      p.aAnim[i4 + 3] = sc;
    }
    p.mesh.count = p.count;
    if (p.count > 0) {
      p.posAttr.needsUpdate = true;
      p.animAttr.needsUpdate = true;
      p.colAttr.needsUpdate = true;
    }
  }

  _stepFireballs(dt) {
    const p = this._fireballs;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const i4 = i * 4;
      if (p.age[i] < 0) {
        p.aPosSize[i4 + 3] = 0;
        p.aAnim[i4 + 3] = 0;
        continue;
      }
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aPosSize[i4 + k] = p.aPosSize[l4 + k];
            p.aAnim[i4 + k] = p.aAnim[l4 + k];
            p.aColor[i4 + k] = p.aColor[l4 + k];
            p.aExtra[i4 + k] = p.aExtra[l4 + k];
          }
          p.baseScale[i] = p.baseScale[last];
          p.growScale[i] = p.growScale[last];
          p.riseSpeed[i] = p.riseSpeed[last];
          p.rotSpeed[i] = p.rotSpeed[last];
          p.age[i] = p.age[last];
          p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }
      const sc = p.baseScale[i] + Math.pow(frac, 0.44) * p.growScale[i];
      p.aPosSize[i4 + 1] += dt * p.riseSpeed[i];
      p.aPosSize[i4 + 3] = sc;
      p.aAnim[i4] = frac;
      p.aAnim[i4 + 2] += dt * p.rotSpeed[i];
      p.aAnim[i4 + 3] = sc;
    }
    p.mesh.count = p.count;
    if (p.count > 0) {
      p.posAttr.needsUpdate = true;
      p.animAttr.needsUpdate = true;
      p.extraAttr.needsUpdate = true;
    }
  }

  _stepRings(dt) {
    const p = this._rings;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const i4 = i * 4, l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aPosScale[i4 + k] = p.aPosScale[l4 + k];
            p.aParams[i4 + k] = p.aParams[l4 + k];
          }
          p.baseScale[i] = p.baseScale[last];
          p.growScale[i] = p.growScale[last];
          p.power[i] = p.power[last];
          p.age[i] = p.age[last];
          p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }
      const i4 = i * 4;
      p.aPosScale[i4 + 3] = p.baseScale[i] + Math.pow(frac, p.power[i]) * p.growScale[i];
      p.aParams[i4] = frac;
    }
    p.mesh.count = p.count;
    if (p.count > 0) {
      p.posAttr.needsUpdate = true;
      p.paramAttr.needsUpdate = true;
    }
  }

  _stepPlumes(dt, t) {
    const p = this._plumes;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const i4 = i * 4;
      if (p.age[i] < 0) {
        p.aPosSize[i4 + 3] = 0;
        p.aAnim[i4 + 3] = 0;
        continue;
      }
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aPosSize[i4 + k] = p.aPosSize[l4 + k];
            p.aAnim[i4 + k] = p.aAnim[l4 + k];
            p.aColor[i4 + k] = p.aColor[l4 + k];
            p.aExtra[i4 + k] = p.aExtra[l4 + k];
          }
          p.vx[i] = p.vx[last]; p.vy[i] = p.vy[last]; p.vz[i] = p.vz[last];
          p.baseY[i] = p.baseY[last]; p.sc[i] = p.sc[last];
          p.baseScaleX[i] = p.baseScaleX[last]; p.growScaleX[i] = p.growScaleX[last];
          p.aspectY[i] = p.aspectY[last]; p.rotSpeed[i] = p.rotSpeed[last];
          p.initEmber[i] = p.initEmber[last]; p.drag[i] = p.drag[last];
          p.age[i] = p.age[last]; p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }

      const mode = p.aExtra[i4 + 1];
      const dragPow = Math.pow(p.drag[i], dt);
      p.aPosSize[i4] += p.vx[i] * dt;
      p.aPosSize[i4 + 1] += p.vy[i] * dt;
      p.aPosSize[i4 + 2] += p.vz[i] * dt;

      if (mode < 0.5) {
        // Soot smoke column
        p.vx[i] *= dragPow;
        p.vz[i] *= dragPow;
        p.vy[i] = Math.max(2.0 * p.sc[i], p.vy[i] * Math.pow(0.78, dt));
        p.aPosSize[i4] += (0.85 + Math.sin(t + i) * 0.25) * dt * (0.3 + frac);
        const hAbove = Math.max(0, p.aPosSize[i4 + 1] - p.baseY[i]);
        const hCool = Math.max(0, 1.0 - hAbove / (10.0 * Math.max(0.4, p.sc[i])));
        const tCool = Math.max(0, 1.0 - frac * 1.75);
        p.aExtra[i4] = p.initEmber[i] * hCool * tCool * (0.85 + 0.15 * Math.sin(t * 22 + i));
        const sx = p.baseScaleX[i] + Math.pow(frac, 0.72) * p.growScaleX[i];
        p.aPosSize[i4 + 3] = sx;
        p.aAnim[i4 + 3] = sx;
      } else if (mode > 1.5) {
        // Water splash spray column (gravity arcs it slightly down after apex)
        p.vx[i] *= dragPow;
        p.vz[i] *= dragPow;
        p.vy[i] -= 11.0 * dt;
        const sx = p.baseScaleX[i] + Math.pow(frac, 0.55) * p.growScaleX[i];
        const sy = sx * p.aspectY[i] * (1.0 - frac * 0.32);
        p.aPosSize[i4 + 3] = sx;
        p.aAnim[i4 + 3] = sy;
      } else {
        // Dust / masonry / gunsmoke / lingering barrel smoke curl
        p.vx[i] *= dragPow;
        p.vy[i] = p.vy[i] * dragPow + 0.62 * dt;
        p.vz[i] *= dragPow;
        // Subtle downwind drift + gentle buoyant curl so barrel wisps drift naturally
        p.aPosSize[i4] += (0.55 + Math.sin(t * 2.2 + p.aAnim[i4 + 1]) * 0.22) * dt * (0.25 + frac * 0.75);
        p.aPosSize[i4 + 2] += 0.22 * dt * (0.25 + frac * 0.75);
        const sx = p.baseScaleX[i] + frac * p.growScaleX[i];
        p.aPosSize[i4 + 3] = sx;
        p.aAnim[i4 + 3] = sx;
      }

      p.aExtra[i4 + 3] = this.heightGrid.sample(p.aPosSize[i4], p.aPosSize[i4 + 2]);
      p.aAnim[i4] = frac;
      p.aAnim[i4 + 2] += dt * p.rotSpeed[i];
    }

    p.mesh.count = p.count;
    if (p.count > 0) {
      p.posAttr.needsUpdate = true;
      p.animAttr.needsUpdate = true;
      p.colAttr.needsUpdate = true;
      p.extraAttr.needsUpdate = true;
    }
  }

  _stepSparks(dt, t) {
    const p = this._sparks;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    const grid = this.heightGrid;
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const i3 = i * 3, i4 = i * 4, i2 = i * 2;
      if (p.age[i] < 0) {
        p.aColor[i4 + 3] = 0;
        continue;
      }
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const l3 = last * 3, l4 = last * 4, l2 = last * 2;
          p.aPos[i3] = p.aPos[l3]; p.aPos[i3 + 1] = p.aPos[l3 + 1]; p.aPos[i3 + 2] = p.aPos[l3 + 2];
          p.aVel[i3] = p.aVel[l3]; p.aVel[i3 + 1] = p.aVel[l3 + 1]; p.aVel[i3 + 2] = p.aVel[l3 + 2];
          p.aColor[i4] = p.aColor[l4]; p.aColor[i4 + 1] = p.aColor[l4 + 1]; p.aColor[i4 + 2] = p.aColor[l4 + 2]; p.aColor[i4 + 3] = p.aColor[l4 + 3];
          p.aSize[i2] = p.aSize[l2]; p.aSize[i2 + 1] = p.aSize[l2 + 1];
          p.kind[i] = p.kind[last];
          p.cx[i] = p.cx[last]; p.cz[i] = p.cz[last]; p.baseY[i] = p.baseY[last];
          p.theta[i] = p.theta[last]; p.omega[i] = p.omega[last];
          p.radius[i] = p.radius[last]; p.riseSpeed[i] = p.riseSpeed[last]; p.flickerPhase[i] = p.flickerPhase[last];
          p.age[i] = p.age[last]; p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }

      if (p.kind[i] === 1) {
        // Swirling ember
        p.theta[i] += p.omega[i] * dt;
        const ny = p.aPos[i3 + 1] + p.riseSpeed[i] * (1.0 - frac * 0.35) * dt;
        const h = Math.max(0, ny - p.baseY[i]);
        const swirlR = p.radius[i] * (1.0 + h * 0.08);
        p.aPos[i3] = p.cx[i] + Math.cos(p.theta[i]) * swirlR + frac * 1.2;
        p.aPos[i3 + 1] = ny;
        p.aPos[i3 + 2] = p.cz[i] + Math.sin(p.theta[i]) * swirlR - frac * 0.5;
        p.aColor[i4 + 3] = Math.max(0, (1.0 - Math.pow(frac, 1.4)) * (0.55 + 0.45 * Math.sin(t * 28 + p.flickerPhase[i])));
      } else {
        // Gravity-bouncing incandescent HDR spark w/ blackbody cooling (white-hot -> amber -> crimson ember!)
        let vx = p.aVel[i3];
        let vy = p.aVel[i3 + 1] - 28.0 * dt;
        let vz = p.aVel[i3 + 2];
        let px = p.aPos[i3] + vx * dt;
        let py = p.aPos[i3 + 1] + vy * dt;
        let pz = p.aPos[i3 + 2] + vz * dt;
        let bounceBoost = 1.0;
        const floorY = grid.sample(px, pz) + 0.12;
        if (py < floorY) {
          py = floorY;
          if (vy < -3.0) bounceBoost = 1.28;
          vy *= -0.44;
          vx *= 0.70;
          vz *= 0.70;
        }
        p.aPos[i3] = px; p.aPos[i3 + 1] = py; p.aPos[i3 + 2] = pz;
        p.aVel[i3] = vx; p.aVel[i3 + 1] = vy; p.aVel[i3 + 2] = vz;
        const spd = Math.hypot(vx, vy, vz);
        p.aSize[i2 + 1] = clamp(spd * 0.085, 0.38, 2.35);

        const heatMul = (p.radius[i] || 1.0) * bounceBoost;
        let cr, cg, cb;
        if (frac < 0.25) {
          const u = frac * 4.0;
          cr = 3.85 + (3.25 - 3.85) * u;
          cg = 3.28 + (1.82 - 3.28) * u;
          cb = 1.95 + (0.42 - 1.95) * u;
        } else if (frac < 0.62) {
          const u = (frac - 0.25) / 0.37;
          cr = 3.25 + (2.35 - 3.25) * u;
          cg = 1.82 + (0.68 - 1.82) * u;
          cb = 0.42 + (0.10 - 0.42) * u;
        } else {
          const u = (frac - 0.62) / 0.38;
          cr = 2.35 + (1.20 - 2.35) * u;
          cg = 0.68 + (0.12 - 0.68) * u;
          cb = 0.10 + (0.02 - 0.10) * u;
        }
        p.aColor[i4] = cr * heatMul;
        p.aColor[i4 + 1] = cg * heatMul;
        p.aColor[i4 + 2] = cb * heatMul;
        p.aColor[i4 + 3] = 1.0 - Math.pow(frac, 1.45);
      }
    }

    p.mesh.count = p.count;
    if (p.count > 0) {
      p.posAttr.needsUpdate = true;
      p.velAttr.needsUpdate = true;
      p.colAttr.needsUpdate = true;
      p.sizeAttr.needsUpdate = true;
    }
  }

  _stepDebris(dt) {
    const p = this._debris;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    const grid = this.heightGrid;
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const i4 = i * 4, l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aPosSize[i4 + k] = p.aPosSize[l4 + k];
            p.aColor[i4 + k] = p.aColor[l4 + k];
          }
          p.aSpin[i] = p.aSpin[last];
          p.vx[i] = p.vx[last]; p.vy[i] = p.vy[last]; p.vz[i] = p.vz[last];
          p.spinSpeed[i] = p.spinSpeed[last];
          p.age[i] = p.age[last]; p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }
      const i4 = i * 4;
      p.vy[i] -= 24.0 * dt;
      let px = p.aPosSize[i4] + p.vx[i] * dt;
      let py = p.aPosSize[i4 + 1] + p.vy[i] * dt;
      let pz = p.aPosSize[i4 + 2] + p.vz[i] * dt;
      const floorY = grid.sample(px, pz) + 0.08;
      if (py < floorY) {
        py = floorY;
        p.vy[i] *= -0.25;
        p.vx[i] *= 0.52;
        p.vz[i] *= 0.52;
      }
      p.aPosSize[i4] = px; p.aPosSize[i4 + 1] = py; p.aPosSize[i4 + 2] = pz;
      p.aSpin[i] += p.spinSpeed[i] * dt;
      p.aColor[i4 + 3] = 1.0 - smoothstep(0.65, 1.0, frac);
    }
    p.mesh.count = p.count;
    if (p.count > 0) {
      p.posAttr.needsUpdate = true;
      p.colAttr.needsUpdate = true;
      p.spinAttr.needsUpdate = true;
    }
  }

  _stepCasings(dt) {
    const p = this._casings;
    if (p.count === 0) {
      p.mesh.count = 0;
      return;
    }
    const grid = this.heightGrid;
    const culled = this._camHeight > CASING_CULL_HEIGHT;
    for (let i = p.count - 1; i >= 0; i--) {
      p.age[i] += dt;
      const frac = p.age[i] / p.maxAge[i];
      if (frac >= 1) {
        const last = --p.count;
        if (i !== last) {
          const i4 = i * 4, l4 = last * 4;
          for (let k = 0; k < 4; k++) {
            p.aPosScale[i4 + k] = p.aPosScale[l4 + k];
            p.aAngles[i4 + k] = p.aAngles[l4 + k];
          }
          p.vx[i] = p.vx[last]; p.vy[i] = p.vy[last]; p.vz[i] = p.vz[last];
          p.vPitch[i] = p.vPitch[last]; p.vYaw[i] = p.vYaw[last]; p.vRoll[i] = p.vRoll[last];
          p.age[i] = p.age[last]; p.maxAge[i] = p.maxAge[last];
        }
        continue;
      }
      if (culled) continue;
      const i4 = i * 4;
      p.vy[i] -= 19.5 * dt;
      let px = p.aPosScale[i4] + p.vx[i] * dt;
      let py = p.aPosScale[i4 + 1] + p.vy[i] * dt;
      let pz = p.aPosScale[i4 + 2] + p.vz[i] * dt;
      const floorY = grid.sample(px, pz) + 0.045;
      if (py < floorY) {
        py = floorY;
        p.vy[i] *= -0.42;
        p.vx[i] *= 0.62;
        p.vz[i] *= 0.62;
        p.vPitch[i] *= 0.55;
        p.vRoll[i] *= 0.55;
      }
      p.aPosScale[i4] = px; p.aPosScale[i4 + 1] = py; p.aPosScale[i4 + 2] = pz;
      p.aAngles[i4] += p.vPitch[i] * dt;
      p.aAngles[i4 + 1] += p.vYaw[i] * dt;
      p.aAngles[i4 + 2] += p.vRoll[i] * dt;
      p.aAngles[i4 + 3] = 1.0 - smoothstep(0.72, 1.0, frac);
    }
    p.mesh.count = culled ? 0 : p.count;
    if (p.mesh.count > 0) {
      p.posAttr.needsUpdate = true;
      p.angAttr.needsUpdate = true;
    }
  }

  // ============================================================================
  // 11. STATE QUERIES, RESET & CLEAN DISPOSAL
  // ============================================================================

  hasActiveBloom() {
    return this._flashes.count > 0 || this._fireballs.count > 0 || this._muzzles.count > 0;
  }

  getStats() {
    let activeDrawCalls = 0;
    const pools = {
      tracers: this._tracers.count,
      muzzles: this._muzzles.count,
      flashes: this._flashes.count,
      fireballs: this._fireballs.count,
      rings: this._rings.count,
      plumes: this._plumes.count,
      tacticalSmokes: this._tacticalSmokes.count,
      sparks: this._sparks.count,
      debris: this._debris.count,
      casings: this._camHeight > CASING_CULL_HEIGHT ? 0 : this._casings.count
    };
    for (const v of Object.values(pools)) {
      if (v > 0) activeDrawCalls++;
    }
    let activeMuzzleLights = 0;
    for (let i = 0; i < this.muzzleLights.length; i++) {
      if (this.muzzleLights[i].active) activeMuzzleLights++;
    }
    return {
      pools,
      pendingShots: this._pending.count,
      activeDrawCalls,
      activeMuzzleLights,
      totalActiveInstances:
        pools.tracers + pools.muzzles + pools.flashes + pools.fireballs +
        pools.rings + pools.plumes + pools.tacticalSmokes + pools.sparks + pools.debris + pools.casings
    };
  }

  clear() {
    this._tracers.count = this._tracers.mesh.count = 0;
    this._muzzles.count = this._muzzles.mesh.count = 0;
    this._flashes.count = this._flashes.mesh.count = 0;
    this._fireballs.count = this._fireballs.mesh.count = 0;
    this._rings.count = this._rings.mesh.count = 0;
    this._plumes.count = this._plumes.mesh.count = 0;
    this._tacticalSmokes.count = this._tacticalSmokes.mesh.count = 0;
    this._sparks.count = this._sparks.mesh.count = 0;
    this._debris.count = this._debris.mesh.count = 0;
    this._casings.count = this._casings.mesh.count = 0;
    this._pending.count = 0;
    this._fireLightPos.set(0, 0, 0, 0);
    for (let i = 0; i < this.muzzleLights.length; i++) {
      this.muzzleLights[i].active = false;
      this.muzzleLights[i].age = 0;
      this.muzzleLights[i].light.intensity = 0;
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.clear();
    for (let i = 0; i < this._meshes.length; i++) {
      const { mesh, parent } = this._meshes[i];
      parent?.remove(mesh);
    }
    for (let i = 0; i < this._geos.length; i++) this._geos[i].dispose();
    for (let i = 0; i < this._mats.length; i++) this._mats[i].dispose();
    if (this._ownsSharedFbm && this.fbmTexture) {
      releaseSharedFbmTexture(this.fbmTexture);
    }
    this.fbmTexture = null;
    for (let i = 0; i < this.muzzleLights.length; i++) {
      this.scene?.remove(this.muzzleLights[i].light);
    }
    this._meshes.length = 0;
    this._geos.length = 0;
    this._mats.length = 0;
  }
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
