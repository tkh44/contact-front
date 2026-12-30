// Modular Three.js skeletal animation + bone-socketed role differentiation engine
// for Iron Crossing sculpted infantry (19-bone SkinnedMesh + 9 glTF AnimationClips).
import * as THREE from 'three';
import { finishEquipment, disposeEquipmentFinish } from './equipmentFinish.js';
import { assistantPack, foldingStand, missileTripod, mortarRound } from './specialistModels.js';
import { patrolKit, precisionRifle } from './scoutModels.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const SKELETAL_CLIP_NAMES = Object.freeze([
  'idle',
  'walk',
  'sprint',
  'crouch_idle',
  'crouch_aim',
  'crawl',
  'pinned_duck',
  'fire_recoil',
  'death',
]);

export const ROLE_KIT_NAMES = Object.freeze([
  'rifle',
  'scout', 'sniper', 'spotter', 'security',
  'mg',
  'support',
  'at',
  'atgm',
  'leader',
  'officer',
  'engineer',
  'breach',
  'crew', 'launcher', 'ammo', 'drone', 'radio',
]);

export const DEFAULT_CROSSFADE_SECONDS = 0.18;
export const SQUAD_FRUSTUM_RADIUS = 18;
export const OVERVIEW_LOD_HEIGHT = 95;
export const OVERVIEW_MOVING_LOD_INTERVAL = 3; // ~20 Hz at 60 FPS
export const OVERVIEW_IDLE_LOD_INTERVAL = 6;   // ~10 Hz at 60 FPS

const NON_LOOPING_CLIPS = new Set(['death', 'fire_recoil']);
const STATIONARY_STANCES = new Set(['idle', 'crouch', 'crouch_idle', 'crouch_aim', 'crew']);
const _kitCache = new Map();
const _tmpQuat = new THREE.Quaternion();
const _tmpQuat2 = new THREE.Quaternion();
const _tmpAxisY = new THREE.Vector3(0, 1, 0);
const _tmpAxisX = new THREE.Vector3(1, 0, 0);
const _tmpAxisZ = new THREE.Vector3(0, 0, 1);
const _tmpVec = new THREE.Vector3();
const _frustum = new THREE.Frustum();
const _frustumProjScreen = new THREE.Matrix4();
const _frustumSphere = new THREE.Sphere();
let _frustumReady = false;

/**
 * Refresh the reusable squad-culling frustum from the active camera (zero allocations).
 */
export function updateSquadFrustum(camera) {
  if (!camera || !camera.projectionMatrix || !camera.matrixWorldInverse) {
    _frustumReady = false;
    return false;
  }
  const el = camera.projectionMatrix.elements;
  if (!el || (el[0] === 0 && el[5] === 0)) {
    _frustumReady = false;
    return false;
  }
  if (typeof camera.updateMatrixWorld === 'function') {
    camera.updateMatrixWorld();
  }
  _frustumProjScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_frustumProjScreen);
  _frustumReady = true;
  return true;
}

/**
 * Clear the cached squad-culling frustum state (e.g. between tests or teardown).
 */
export function resetSquadFrustum() {
  _frustumReady = false;
}

/**
 * Test a squad's padded world bounding sphere against the active camera frustum.
 * Reuses a module-level scratch Sphere (zero per-frame allocations).
 */
export function isSquadInFrustum(center, radius = SQUAD_FRUSTUM_RADIUS) {
  if (!_frustumReady || !center) return true;
  _frustumSphere.center.copy(center);
  _frustumSphere.radius = radius;
  return _frustum.intersectsSphere(_frustumSphere);
}

/**
 * Resolve AnimationMixer update stride from camera altitude and movement state.
 * Tactical close-up (<= 95m): every frame (1).
 * Overview (> 95m): ~20 Hz (3) when moving, ~10 Hz (6) when idle/stationed.
 */
export function resolveInfantryLodInterval(camHeight, moving) {
  if (!(camHeight > OVERVIEW_LOD_HEIGHT)) return 1;
  return moving ? OVERVIEW_MOVING_LOD_INTERVAL : OVERVIEW_IDLE_LOD_INTERVAL;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// A variant describes the team. Only ambiguous jobs depend on that context.
export function resolveVisualRole(role, variant = null) {
  const r = String(role || '').toLowerCase();
  const v = String(variant || '').toLowerCase();
  if (v === 'scout') {
    if (r === 'sniper' || r === 'spotter') return r;
    if (r === 'rifle') return 'security';
  }
  if (r === 'gunner' && v === 'atgm') return 'launcher';
  if (r === 'loader' && v === 'atgm') return 'at';
  if (r === 'loader' && v === 'support') return 'ammo';
  if (r === 'crew' || r === 'loader' || r === 'gunner') return 'crew';
  if (r === 'breach' || r === 'thermobaric') return 'breach';
  if (r === 'breacher') return 'engineer';
  if (r === 'at' || r === 'atgm') return 'at';
  if (r === 'mg' || r === 'support') return 'mg';
  if (r === 'scout' || r === 'spotter') return 'scout';
  if (r === 'leader' || r === 'officer') return 'leader';
  if (r === 'drone_op') return 'drone';
  if (r === 'rto') return 'radio';
  if (r === 'engineer') return 'engineer';
  return 'rifle';
}

/**
 * Build a single-draw vertex-colored BufferGeometry mesh from compact primitive specs.
 * Shared across all soldiers of the same (faction, role, slot) via _kitCache.
 * Spec tuple: [shape, hexColor, x, y, z, sx, sy, sz, rx?, ry?, rz?]
 */
function buildKitGeometryMesh(parts, name) {
  const position = [];
  const normal = [];
  const color = [];
  const paint = new THREE.Color();

  for (const [shape, tint, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0] of parts) {
    let geo;
    if (shape === 'tube') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    else if (shape === 'taper') geo = new THREE.CylinderGeometry(0.24, 0.5, 1, 10);
    else if (shape === 'cone') geo = new THREE.CylinderGeometry(0.08, 0.5, 1, 10);
    else if (shape === 'leaf') geo = new THREE.OctahedronGeometry(0.5);
    else if (shape === 'sphere') geo = new THREE.IcosahedronGeometry(0.5, 1);
    else if (shape === 'scrim') geo = new THREE.IcosahedronGeometry(0.5, 0);
    else geo = new THREE.BoxGeometry(1, 1, 1);

    geo.scale(w, h, d);
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);

    paint.setHex(tint);
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const count = geo.index ? geo.index.count : p.count;
    for (let i = 0; i < count; i++) {
      const k = geo.index ? geo.index.getX(i) : i;
      position.push(p.getX(k), p.getY(k), p.getZ(k));
      normal.push(n.getX(k), n.getY(k), n.getZ(k));
      color.push(paint.r, paint.g, paint.b);
    }
    geo.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.22,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  // Sub-30cm bone-socketed kit meshes are invisible in a 2048 shadow map spanning 200m+;
  // body SkinnedMesh keeps castShadow = true while disabling kit shadows saves 100-200 shadow draw calls.
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return finishEquipment(mesh,1.85);
}

function factionColors(faction) {
  const east = String(faction || '').toLowerCase() === 'severia';
  return east
    ? {
        east: true,
        webbing: 0x455241,
        pack: 0x3b4437,
        packTrim: 0x2b3128,
        tape: 0xd94b3d,
        gunMetal: 0x252826,
        gunSteel: 0x343836,
        furniture: 0x523728,
        pad: 0x4e5546,
        lens: 0x5ba3ad,
        brass: 0xcfa04c,
        hazard: 0xd8762d,
        wood: 0x6b472d,
      }
    : {
        east: false,
        webbing: 0x746b49,
        pack: 0x5d573e,
        packTrim: 0x35392d,
        tape: 0xebb63e,
        gunMetal: 0x262925,
        gunSteel: 0x353933,
        furniture: 0x5c533c,
        pad: 0x5d573f,
        lens: 0x67b2bd,
        brass: 0xd4a652,
        hazard: 0xe28334,
        wood: 0x7c5f3d,
      };
}

/**
 * Weapon meshes authored in weapon_mount local coordinates:
 *   origin (0, 0, 0) = pistol grip / receiver center
 *   +Z = barrel forward (downrange)
 *   +Y = weapon up (optic rail)
 *   +X = weapon left
 */
function getWeaponKitSpec(visualRole, faction, role, variant) {
  const pal = factionColors(faction);
  const parts = [];
  let muzzleTip = [0, 0.032, 0.54];

  if (visualRole === 'crew') {
    if (role === 'gunner') return { parts: [], muzzleTip: [0,0,0] };
    if (variant === 'mortar_light' || variant === 'mortar_medium') {
      return { parts: mortarRound(pal, variant === 'mortar_medium'), muzzleTip: [0,0,.36] };
    }
    // The cartridge follows both hands along +Z during the service cycle.
    parts.push(
      ['tube', pal.brass, 0, 0.018, 0.02, 0.088, 0.24, 0.088, Math.PI / 2], // brass propellant casing
      ['tube', pal.packTrim, 0, 0.018, -0.105, 0.098, 0.022, 0.098, Math.PI / 2], // base rim
      ['tube', pal.pack, 0, 0.018, 0.21, 0.084, 0.16, 0.084, Math.PI / 2], // olive HE body
      ['tube', pal.tape, 0, 0.018, 0.25, 0.088, 0.026, 0.088, Math.PI / 2], // gold HE band
      ['taper', pal.gunSteel, 0, 0.018, 0.34, 0.082, 0.11, 0.082, Math.PI / 2], // nose fuze cone
    );
    return { parts, muzzleTip: [0, 0.02, 0.39] };
  }

  if (visualRole === 'sniper') return precisionRifle(pal);
  if (visualRole === 'mg') {
    // Heavy LMG: extended fluted barrel, heavy receiver + feed tray, underslung ammo box,
    // draped brass belt links, and folded forward bipod.
    parts.push(
      ['box', pal.furniture, 0, 0.015, -0.19, 0.048, 0.092, 0.22], // buttstock
      ['box', pal.gunMetal, 0, 0.032, 0.06, 0.068, 0.088, 0.34], // heavy receiver
      ['box', pal.gunSteel, 0, 0.084, 0.04, 0.058, 0.024, 0.24], // feed cover
      ['box', pal.gunMetal, 0, -0.052, -0.03, 0.034, 0.095, 0.044, -0.22], // pistol grip
      ['box', pal.packTrim, 0, 0.020, 0.29, 0.062, 0.064, 0.20], // vented handguard
      ['tube', pal.gunSteel, 0, 0.040, 0.54, 0.030, 0.44, 0.030, Math.PI / 2], // long heavy barrel
      ['tube', pal.gunMetal, 0, 0.040, 0.77, 0.042, 0.075, 0.042, Math.PI / 2], // flash hider
      ['tube', pal.gunMetal, 0, 0.010, 0.46, 0.022, 0.26, 0.022, Math.PI / 2], // gas cylinder
      ['box', pal.pack, -0.042, -0.068, 0.11, 0.115, 0.125, 0.165], // ammo drum/box mag
      ['box', pal.packTrim, -0.042, -0.005, 0.11, 0.122, 0.024, 0.172], // ammo box lid
      ['box', pal.gunSteel, 0, 0.106, 0.02, 0.038, 0.042, 0.11], // optic mount
    );
    // Brass ammo belt links feeding from box into receiver
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      parts.push([
        'tube',
        i % 2 === 0 ? pal.brass : 0x7c5a30,
        -0.068 + 0.044 * t,
        -0.035 + 0.078 * t,
        0.105 + 0.012 * Math.sin(t * Math.PI),
        0.016,
        0.068,
        0.016,
        Math.PI / 2,
      ]);
    }
    // Folded bipod legs under barrel
    for (const s of [-1, 1]) {
      parts.push([
        'tube',
        pal.gunMetal,
        s * 0.036,
        -0.012,
        0.38,
        0.016,
        0.26,
        0.016,
        Math.PI / 2 + 0.18,
        0,
        s * 0.14,
      ]);
    }
    muzzleTip = [0, 0.040, 0.81];
  } else if (visualRole === 'breach') {
    // Heavy shoulder-fired thermobaric rocket launcher
    parts.push(
      ['tube', pal.pack, 0, 0.055, 0.16, 0.124, 0.94, 0.124, Math.PI / 2], // main tube
      ['tube', pal.packTrim, 0, 0.055, 0.64, 0.142, 0.065, 0.142, Math.PI / 2], // front rubber bumper
      ['taper', pal.packTrim, 0, 0.055, -0.34, 0.148, 0.11, 0.148, -Math.PI / 2], // rear venturi flare
      ['tube', pal.hazard, 0, 0.055, 0.44, 0.129, 0.055, 0.129, Math.PI / 2], // thermobaric hazard stripe
      ['tube', pal.tape, 0, 0.055, 0.36, 0.129, 0.032, 0.129, Math.PI / 2], // faction band
      ['box', pal.gunMetal, 0.075, 0.088, 0.24, 0.052, 0.066, 0.13], // side optical sight
      ['tube', pal.lens, 0.075, 0.088, 0.31, 0.032, 0.014, 0.032, Math.PI / 2],
      ['box', pal.gunMetal, 0, -0.048, 0.01, 0.034, 0.10, 0.044, -0.18], // rear trigger grip
      ['box', pal.gunMetal, 0, -0.042, 0.24, 0.034, 0.095, 0.042, 0.10], // forward support grip
    );
    muzzleTip = [0, 0.055, 0.69];
  } else if (visualRole === 'scout' || visualRole === 'spotter') {
    // Suppressed recon carbine with LPVO magnified optic
    parts.push(
      ['box', pal.furniture, 0, 0.012, -0.17, 0.040, 0.082, 0.20], // lightweight stock
      ['box', pal.gunMetal, 0, 0.028, 0.04, 0.046, 0.068, 0.25], // receiver
      ['box', pal.gunMetal, 0, -0.048, -0.03, 0.030, 0.088, 0.038, -0.24], // pistol grip
      ['box', pal.pack, 0, -0.048, 0.085, 0.028, 0.115, 0.052, 0.14], // 20-rd recon mag
      ['box', pal.furniture, 0, 0.026, 0.24, 0.044, 0.050, 0.22], // slim free-float handguard
      ['tube', pal.gunSteel, 0, 0.032, 0.40, 0.020, 0.14, 0.020, Math.PI / 2], // barrel
      ['tube', pal.packTrim, 0, 0.032, 0.54, 0.040, 0.21, 0.040, Math.PI / 2], // integral suppressor
      ['box', pal.gunSteel, 0, .065, .067, .038, .027, .162],
      ['tube', pal.packTrim, 0, .092, .013, .041, .021, .041, Math.PI/2],
      ['tube', pal.packTrim, 0, .092, .121, .041, .021, .041, Math.PI/2],
      ['tube', pal.gunMetal, 0, 0.092, 0.08, 0.034, 0.22, 0.034, Math.PI / 2], // LPVO scope tube
      ['tube', pal.lens, 0, 0.092, 0.195, 0.028, 0.012, 0.028, Math.PI / 2], // objective lens
    );
    muzzleTip = [0, 0.032, 0.65];
  } else {
    // Standard tactical rifle / carbine (compact variant for at/engineer)
    const compact = visualRole === 'at' || visualRole === 'engineer';
    const barrelLen = compact ? 0.20 : 0.28;
    const muzzleZ = compact ? 0.48 : 0.56;
    parts.push(
      ['box', pal.furniture, 0, 0.014, -0.17, 0.042, 0.086, 0.21], // buttstock
      ['box', pal.gunMetal, 0, 0.028, 0.04, 0.048, 0.072, 0.26], // receiver
      ['box', pal.gunMetal, 0, -0.048, -0.03, 0.030, 0.090, 0.040, -0.24], // pistol grip
      ['box', pal.east ? pal.furniture : pal.packTrim, 0, -0.056, 0.09, 0.030, 0.135, 0.056, pal.east ? 0.26 : 0.14], // magazine
      ['box', pal.furniture, 0, 0.024, 0.23, 0.048, 0.054, 0.19], // handguard
      ['tube', pal.gunSteel, 0, 0.032, 0.32 + barrelLen * 0.5, 0.022, barrelLen, 0.022, Math.PI / 2], // barrel
      ['tube', pal.gunMetal, 0, 0.032, muzzleZ - 0.02, 0.030, 0.045, 0.030, Math.PI / 2], // muzzle brake
      ['box', pal.gunSteel, 0, 0.084, 0.05, 0.034, 0.040, visualRole === 'leader' ? 0.13 : 0.085], // optic / red dot
    );
    muzzleTip = [0, 0.032, muzzleZ];
  }

  return { parts, muzzleTip };
}

/**
 * Bone-socketed role differentiation gear specs (in world-aligned socket coordinates:
 * +Y = up, +Z = forward, +X = soldier left, -X = soldier right).
 * Note: chest bone sits at upper-chest (~1.30m), so back packs sit centered at y ~ -0.17
 * (mid-back between shoulder blades & belt) and z ~ -0.17 flush against the plate carrier.
 */
function getRoleSocketSpecs(visualRole, faction, role) {
  const pal = factionColors(faction);
  const head = [];
  const chest = [];
  const back = [];

  if (['sniper','spotter','security'].includes(visualRole)) {
    return patrolKit(pal, visualRole, randomStream(pal.east ? 1237 : 581));
  }
  if (['ammo','radio','drone'].includes(visualRole)) {
    back.push(...assistantPack(pal,visualRole));
  } else if (visualRole === 'launcher') {
    back.push(...foldingStand(pal));
  } else if (visualRole === 'rifle') {
    // Compact tactical daypack + horizontal rolled tarp/pad seated snugly on mid-back
    back.push(
      ['box', pal.pack, 0, -0.16, -0.165, 0.25, 0.28, 0.12],
      ['box', pal.packTrim, 0, -0.03, -0.165, 0.262, 0.046, 0.132],
      ['box', pal.webbing, 0, -0.18, -0.23, 0.19, 0.13, 0.048],
      ['tube', pal.pad, 0, -0.32, -0.175, 0.095, 0.28, 0.095, 0, 0, Math.PI / 2],
      ['tube', pal.packTrim, -0.085, -0.32, -0.175, 0.102, 0.022, 0.102, 0, 0, Math.PI / 2],
      ['tube', pal.packTrim, 0.085, -0.32, -0.175, 0.102, 0.022, 0.102, 0, 0, Math.PI / 2],
      ['box', pal.tape, 0, -0.08, -0.232, 0.14, 0.028, 0.016],
    );
  } else if (visualRole === 'scout') {
    if (role === 'spotter') {
      chest.push(['box',pal.packTrim,0,-.174,.158,.145,.088,.067]);
      for(const x of [-.045,.045]) chest.push(
        ['tube',pal.gunMetal,x,-.17,.18,.068,.133,.068,.21],
        ['tube',pal.lens,x,-.103,.194,.055,.008,.055,.21]);
    }
    // Helmet scrim foliage wrap hugging rear/crown rim + quad/dual NVG pods on brow
    const rand = randomStream(pal.east ? 913 : 686);
    const scrimTones = pal.east
      ? [0x3d482d, 0x55603c, 0x6c6e44, 0x2f3823]
      : [0x515734, 0x767946, 0x968c57, 0x454a2e];
    for (let i = 0; i < 16; i++) {
      const a = -0.30 + (i * (Math.PI + 0.60)) / 15;
      const r = 0.108 + rand() * 0.014;
      head.push([
        'scrim',
        scrimTones[i % scrimTones.length],
        Math.cos(a) * r,
        0.040 + rand() * 0.045,
        -Math.sin(a) * r,
        0.068,
        0.076,
        0.072,
        a * 0.5,
        rand() * 2.0,
        a * 0.4,
      ]);
    }
    // Brow NVG mount + quad (Orelia) or dual (Severia) optical tubes seated flush on helmet front
    head.push(
      ['box', pal.gunMetal, 0, 0.062, 0.114, 0.040, 0.036, 0.026],
      ['box', pal.gunSteel, 0, 0.076, 0.132, 0.132, 0.018, 0.020],
    );
    const pods = pal.east ? [-0.030, 0.030] : [-0.062, -0.022, 0.022, 0.062];
    for (const px of pods) {
      head.push(
        ['tube', pal.gunMetal, px, 0.078, 0.152, 0.028, 0.064, 0.028, Math.PI / 2 - 0.22],
        ['tube', pal.lens, px, 0.085, 0.184, 0.022, 0.010, 0.022, Math.PI / 2 - 0.22],
      );
    }
    // Slim recon hydro-pack + tall flexible whip antenna (instantly readable overhead!)
    back.push(
      ['box', pal.webbing, 0, -0.16, -0.155, 0.21, 0.26, 0.09],
      ['tube', pal.pad, 0, -0.30, -0.16, 0.085, 0.30, 0.085, 0, 0, Math.PI / 2],
      ['tube', pal.gunMetal, 0.095, -0.02, -0.175, 0.024, 0.08, 0.024],
      ['tube', 0x1a1e19, 0.105, 0.40, -0.185, 0.012, 0.82, 0.012, -0.04, 0, -0.04],
    );
    // Lightweight recon chest rig pouches snug on vest
    chest.push(
      ['box', pal.webbing, 0, -0.08, 0.138, 0.22, 0.12, 0.040],
      ['box', pal.packTrim, -0.065, -0.08, 0.160, 0.050, 0.095, 0.028],
      ['box', pal.packTrim, 0.065, -0.08, 0.160, 0.050, 0.095, 0.028],
    );
  } else if (visualRole === 'mg') {
    // Heavy gunner: ballistic goggles flush on helmet brow + heavy ammo pack + draped brass belt + shoulder armor
    head.push(
      ['box', pal.packTrim, 0, 0.044, 0.112, 0.142, 0.042, 0.026],
      ['box', pal.lens, -0.035, 0.044, 0.126, 0.052, 0.028, 0.010],
      ['box', pal.lens, 0.035, 0.044, 0.126, 0.052, 0.028, 0.010],
    );
    back.push(
      ['box', pal.pack, 0, -0.16, -0.185, 0.32, 0.34, 0.155],
      ['box', pal.packTrim, 0, 0.00, -0.185, 0.332, 0.055, 0.168],
      ['box', pal.webbing, -0.095, -0.20, -0.268, 0.120, 0.155, 0.065],
      ['box', pal.webbing, 0.095, -0.20, -0.268, 0.120, 0.155, 0.065],
      ['tube', pal.pad, 0, -0.35, -0.195, 0.105, 0.34, 0.105, 0, 0, Math.PI / 2],
    );
    // Low-profile armored shoulder pads + draped brass ammo belt hugging chest
    for (const s of [-1, 1]) {
      chest.push(['box', pal.pad, s * 0.172, 0.045, 0.0, 0.064, 0.044, 0.125, 0, 0, -s * 0.28]);
    }
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      chest.push([
        'tube',
        i % 3 === 0 ? 0x6f512e : pal.brass,
        -0.125 + 0.25 * t,
        0.05 - 0.18 * t,
        0.146,
        0.016,
        0.062,
        0.016,
        0,
        0,
        0.65,
      ]);
    }
  } else if (visualRole === 'at') {
    // Unmistakable shoulder-slung AT rocket tube + spare warhead canister strapped snugly across back
    back.push(
      ['box', pal.pack, 0, -0.16, -0.17, 0.28, 0.32, 0.14],
      ['box', pal.packTrim, 0, -0.01, -0.17, 0.295, 0.050, 0.152],
      // Main AT launcher tube angled visibly above left shoulder
      ['tube', 0x565f3e, 0.09, 0.03, -0.245, 0.122, 0.90, 0.122, 0.05, 0, -0.22],
      ['tube', pal.packTrim, 0.19, 0.46, -0.22, 0.144, 0.075, 0.144, 0.05, 0, -0.22],
      ['tube', pal.packTrim, -0.01, -0.40, -0.27, 0.144, 0.075, 0.144, 0.05, 0, -0.22],
      ['tube', pal.tape, 0.14, 0.26, -0.235, 0.128, 0.068, 0.128, 0.05, 0, -0.22],
      // Secondary spare rocket canister strapped parallel
      ['tube', pal.webbing, -0.08, -0.08, -0.245, 0.088, 0.62, 0.088, 0.04, 0, -0.16],
      ['tube', pal.packTrim, -0.03, 0.22, -0.23, 0.100, 0.048, 0.100, 0.04, 0, -0.16],
      ['tube', pal.hazard, -0.055, 0.08, -0.238, 0.092, 0.044, 0.092, 0.04, 0, -0.16],
    );
  } else if (visualRole === 'leader') {
    // Officer / Squad Leader: comms headset + boom mic, snug PRC radio backpack + tall whip antenna,
    // chest ATAK tactical tablet + slung binoculars!
    head.push(
      ['box', pal.gunMetal, -0.106, -0.008, 0.0, 0.032, 0.074, 0.064], // right earcup
      ['box', pal.gunMetal, 0.106, -0.008, 0.0, 0.032, 0.074, 0.064], // left earcup
      ['tube', pal.gunSteel, 0.068, -0.036, 0.068, 0.009, 0.11, 0.009, Math.PI / 2, -0.45], // boom mic
      ['box', pal.tape, 0, 0.048, 0.0, 0.195, 0.020, 0.210], // flush command IFF helmet band
    );
    back.push(
      ['box', pal.pack, 0, -0.15, -0.17, 0.27, 0.32, 0.135],
      ['box', pal.gunMetal, 0.085, -0.05, -0.205, 0.105, 0.24, 0.110], // PRC radio transceiver
      ['box', pal.tape, 0, -0.02, -0.242, 0.23, 0.044, 0.020], // high-vis command stripe
      ['tube', pal.gunSteel, 0.095, 0.10, -0.205, 0.030, 0.085, 0.030], // antenna coil base
      ['tube', 0x161a16, 0.105, 0.46, -0.215, 0.015, 0.72, 0.015, -0.04, 0, -0.04], // whip antenna
    );
    // Chest ATAK map tablet + binoculars snugly mounted on plate carrier
    chest.push(
      ['box', pal.packTrim, 0, -0.02, 0.150, 0.175, 0.115, 0.028, -0.32], // ATAK case
      ['box', 0x3b685e, 0, -0.018, 0.164, 0.142, 0.084, 0.007, -0.32], // tactical map screen
      ['tube', pal.gunMetal, -0.038, -0.125, 0.152, 0.040, 0.102, 0.040, 0.32], // bino barrel R
      ['tube', pal.gunMetal, 0.038, -0.125, 0.152, 0.040, 0.102, 0.040, 0.32], // bino barrel L
      ['box', pal.gunSteel, 0, -0.118, 0.152, 0.062, 0.024, 0.028, 0.32], // bino bridge
    );
  } else if (visualRole === 'engineer') {
    // Combat Engineer: demolition pack with hazard-orange tool pouch strip + strapped E-tool shovel
    head.push(
      ['box', pal.packTrim, 0, 0.046, 0.112, 0.138, 0.040, 0.025],
      ['box', pal.hazard, 0, 0.046, 0.125, 0.108, 0.024, 0.010],
    );
    back.push(
      ['box', pal.pack, 0, -0.16, -0.185, 0.32, 0.38, 0.165],
      ['box', pal.hazard, 0, -0.14, -0.190, 0.332, 0.085, 0.175], // unmistakable hazard orange strip!
      ['box', pal.packTrim, 0, 0.01, -0.185, 0.335, 0.055, 0.178],
      // Entrenching tool (wooden handle + angled steel spade rising above right shoulder)
      ['tube', pal.wood, -0.14, -0.07, -0.275, 0.032, 0.66, 0.032, 0, 0, 0.16],
      ['box', pal.gunSteel, -0.19, 0.25, -0.275, 0.165, 0.105, 0.024, 0, 0, 0.16],
      // Twin demolition charge tubes on opposite side
      ['tube', pal.packTrim, 0.13, -0.16, -0.275, 0.062, 0.26, 0.062],
      ['tube', pal.hazard, 0.13, -0.03, -0.275, 0.066, 0.036, 0.066],
    );
  } else if (visualRole === 'breach') {
    // Heavy Breacher: armored ballistic neck collar + heavy blast pack + twin canisters
    head.push(
      ['box', pal.packTrim, 0, 0.044, 0.112, 0.144, 0.044, 0.026],
      ['box', 0x3b4852, 0, 0.044, 0.126, 0.118, 0.028, 0.010],
    );
    chest.push(
      // Reinforced ballistic neck/collar guard seated around collarbone
      ['box', pal.pad, 0, 0.095, 0.075, 0.21, 0.056, 0.048],
      ['box', pal.pad, -0.115, 0.095, 0.0, 0.048, 0.056, 0.165],
      ['box', pal.pad, 0.115, 0.095, 0.0, 0.048, 0.056, 0.165],
    );
    back.push(
      ['box', pal.pack, 0, -0.16, -0.185, 0.31, 0.34, 0.155],
      ['tube', pal.packTrim, -0.09, -0.10, -0.275, 0.102, 0.50, 0.102],
      ['tube', pal.hazard, -0.09, 0.06, -0.275, 0.108, 0.048, 0.108],
      ['tube', pal.packTrim, 0.09, -0.10, -0.275, 0.102, 0.50, 0.102],
      ['tube', pal.tape, 0.09, 0.06, -0.275, 0.108, 0.042, 0.108],
    );
  } else if (visualRole === 'crew') {
    // Ear defenders for both seats, compact harness for the sight operator.
    head.push(
      ['box', pal.gunMetal, -0.108, -0.008, 0.0, 0.040, 0.082, 0.070],
      ['box', pal.gunMetal, 0.108, -0.008, 0.0, 0.040, 0.082, 0.070],
      ['box', pal.gunSteel, 0, 0.105, 0.0, 0.22, 0.022, 0.030],
      ['tube', pal.gunSteel, 0.068, -0.036, 0.068, 0.010, 0.11, 0.010, Math.PI / 2, -0.45],
    );
    if (role === 'gunner') {
      back.push(['box',pal.pack,0,-.163,-.174,.217,.234,.109],
        ['box',pal.webbing,0,-.1,-.222,.219,.091,.052],
        ['box',pal.tape,0,-.1,-.248,.107,.022,.009]);
    } else {
      back.push(...assistantPack(pal,'ammo'));
    }
  }

  return { head, chest, back };
}

function getCachedKit(cacheKey, parts, meshName) {
  if (!parts || parts.length === 0) return null;
  if (!_kitCache.has(cacheKey)) {
    _kitCache.set(cacheKey, buildKitGeometryMesh(parts, meshName));
  }
  const base = _kitCache.get(cacheKey);
  const clone = base.clone();
  clone.geometry = base.geometry;
  clone.material = base.material;
  clone.castShadow = false;
  return clone;
}

/**
 * Create a world-axis-aligned socket child attached to a rest-pose Bone so that
 * in rest pose, local (+X, +Y, +Z) of the socket align cleanly with glTF soldier
 * (+left, +up, +forward) regardless of Blender bone roll.
 */
function attachAlignedSocket(bone, name) {
  const socket = new THREE.Group();
  socket.name = name;
  if (!bone) return socket;
  bone.getWorldQuaternion(_tmpQuat);
  socket.quaternion.copy(_tmpQuat).invert();
  bone.add(socket);
  return socket;
}

/**
 * Extract a reusable skeletal rig template from a loaded `field_{faction}.glb` glTF result.
 * Works with `{ scene, animations }` returned by Three.js GLTFLoader.
 */
export function extractSoldierRigTemplate(gltf, faction = 'orelia') {
  if (!gltf) return null;
  if (gltf.root && gltf.clipMap) return gltf;

  const scene = gltf.scene || gltf;
  const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
  const rigRoot =
    scene.getObjectByName?.('rig_soldier') ||
    (() => {
      let found = null;
      scene.traverse?.((o) => {
        if (!found && o.isSkinnedMesh) found = o.parent || o;
      });
      return found;
    })();

  if (!rigRoot) return null;

  let skinnedMesh = null;
  rigRoot.traverse((o) => {
    if (!skinnedMesh && o.isSkinnedMesh) skinnedMesh = o;
  });
  if (!skinnedMesh) return null;

  // The field GLBs key every joint translation on every frame. Most are
  // export noise under one micrometre from rest. Remove only linear tracks
  // that remain within tolerance across *all* clips, preserving real motion
  // and crossfades (especially hips and weapon mount). Keep source clips intact.
  const fixed = new Set(), moving = new Set();
  for (const clip of animations) {
    for (const track of clip?.tracks || []) {
      const name = track.name;
      if (!name.endsWith('.position') || moving.has(name)) continue;
      const node = rigRoot.getObjectByName(name.slice(0,-9));
      const rest = node?.position.toArray();
      if (!node?.isBone || track.getValueSize() !== 3 ||
          track.getInterpolation() !== THREE.InterpolateLinear ||
          !track.values.every((value,i)=>Math.abs(value-rest[i%3]) <= 1e-6)) {
        moving.add(name);
        fixed.delete(name);
      } else fixed.add(name);
    }
  }
  const clipMap = new Map();
  for (const clip of animations) {
    if (!clip?.name) continue;
    const tracks = clip.tracks.filter(track=>!fixed.has(track.name));
    clipMap.set(clip.name, tracks.length===clip.tracks.length ? clip :
      new THREE.AnimationClip(clip.name,clip.duration,tracks,clip.blendMode));
  }

  return {
    root: rigRoot,
    skinnedMesh,
    clips: animations,
    clipMap,
    faction: String(faction || 'orelia').toLowerCase(),
  };
}

/**
 * Instantiate a live rigged soldier with independent Skeleton, AnimationMixer,
 * smooth 0.18s crossfade state machine, and bone-socketed role differentiation kits.
 *
 * Shares the underlying BufferGeometry & Material with the template (zero GPU buffer duplication).
 */
export function createSoldierRig(template, faction = 'orelia', role = 'rifle', variant = null) {
  const tpl = extractSoldierRigTemplate(template, faction);
  if (!tpl) {
    throw new Error(`createSoldierRig: invalid skeletal template for faction "${faction}"`);
  }

  const normalizedFaction = String(faction || tpl.faction || 'orelia').toLowerCase();
  const visualRole = resolveVisualRole(role, variant);

  // Clone hierarchy with independent bones & Skeleton while sharing Geometry + Material!
  const root = SkeletonUtils.clone(tpl.root);
  root.name = `soldier_${normalizedFaction}_${visualRole}`;

  let skinnedMesh = null;
  const bonesByName = new Map();
  root.traverse((obj) => {
    if (obj.isSkinnedMesh && !skinnedMesh) {
      skinnedMesh = obj;
      // Guarantee shared geometry & material reference
      skinnedMesh.geometry = tpl.skinnedMesh.geometry;
      skinnedMesh.material = tpl.skinnedMesh.material;
      skinnedMesh.castShadow = true;
      skinnedMesh.receiveShadow = true;
      skinnedMesh.frustumCulled = false;
    }
    if (obj.isBone || obj.name === 'weapon_mount') {
      bonesByName.set(obj.name, obj);
    }
  });

  if (!skinnedMesh) {
    throw new Error(`createSoldierRig: cloned rig has no SkinnedMesh`);
  }

  // Ensure world matrices are in clean rest pose before computing aligned bone sockets
  root.updateMatrixWorld(true);

  const bones = {
    hips: bonesByName.get('hips') || null,
    spine: bonesByName.get('spine') || null,
    chest: bonesByName.get('chest') || null,
    neck: bonesByName.get('neck') || null,
    head: bonesByName.get('head') || null,
    armL: bonesByName.get('upper_arm.L') || bonesByName.get('upper_armL'),
    armR: bonesByName.get('upper_arm.R') || bonesByName.get('upper_armR'),
    handL: bonesByName.get('hand.L') || bonesByName.get('handL') || null,
    handR: bonesByName.get('hand.R') || bonesByName.get('handR') || null,
    thighL: bonesByName.get('thigh.L') || bonesByName.get('thighL') || null,
    thighR: bonesByName.get('thigh.R') || bonesByName.get('thighR') || null,
    shinL: bonesByName.get('shin.L') || bonesByName.get('shinL'),
    shinR: bonesByName.get('shin.R') || bonesByName.get('shinR'),
    footL: bonesByName.get('foot.L') || bonesByName.get('footL'),
    footR: bonesByName.get('foot.R') || bonesByName.get('footR'),
    weaponMount: bonesByName.get('weapon_mount') || null,
  };

  const sockets = {
    head: attachAlignedSocket(bones.head, 'Socket_Head'),
    chest: attachAlignedSocket(bones.chest, 'Socket_Chest'),
    spine: attachAlignedSocket(bones.spine, 'Socket_Spine'),
    back: attachAlignedSocket(bones.chest, 'Socket_Back'),
    handR: bones.handR || null,
    weapon: bones.weaponMount || attachAlignedSocket(bones.handR, 'Socket_Weapon'),
  };

  // Attach bone-socketed role differentiation gear (Priority #5)
  const kitMeshes = [];
  const roleSpecs = getRoleSocketSpecs(visualRole, normalizedFaction, role);
  const kitKey = visualRole === 'crew' || role === 'spotter' ? visualRole + '/' + role : visualRole;
  for (const [slotName, parts] of [
    ['head', roleSpecs.head],
    ['chest', roleSpecs.chest],
    ['back', roleSpecs.back],
  ]) {
    if (!parts.length || !sockets[slotName]) continue;
    const key = `${normalizedFaction}/${kitKey}/${slotName}`;
    const mesh = getCachedKit(key, parts, `kit_${visualRole}_${slotName}`);
    if (mesh) {
      sockets[slotName].add(mesh);
      kitMeshes.push(mesh);
    }
  }

  // Attach primary weapon to weapon socket + muzzle anchor for flashes/tracers
  const weaponSpec = getWeaponKitSpec(visualRole, normalizedFaction, role, variant);
  const weaponHolder = new THREE.Group();
  weaponHolder.name = `WeaponHolder_${visualRole}`;
  if (sockets.weapon) sockets.weapon.add(weaponHolder);

  let weaponMesh = null;
  if (weaponSpec.parts.length > 0) {
    const wKey = `${normalizedFaction}/${kitKey}/weapon/${visualRole === 'crew' ? variant : ''}`;
    weaponMesh = getCachedKit(wKey, weaponSpec.parts, `weapon_${visualRole}`);
    if (weaponMesh) {
      weaponHolder.add(weaponMesh);
      kitMeshes.push(weaponMesh);
    }
  }

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'MuzzleTip';
  muzzleAnchor.position.set(...weaponSpec.muzzleTip);
  weaponHolder.add(muzzleAnchor);

  let launcher = null;
  if (visualRole === 'launcher') {
    launcher = getCachedKit(normalizedFaction+'/tripod', missileTripod(factionColors(normalizedFaction)), 'ATGM_tripod');
    root.add(launcher);
    kitMeshes.push(launcher);
    sockets.back.visible = weaponHolder.visible = false;
    const tip = new THREE.Object3D();
    tip.name = 'LaunchTip';
    tip.position.set(-.31,1.08,1.334);
    launcher.add(tip);
  }
  if (visualRole === 'crew') weaponHolder.visible = false;

  // Setup Three.js AnimationMixer + actions for all embedded clips
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map();
  for (const [clipName, clip] of tpl.clipMap.entries()) {
    const action = mixer.clipAction(clip);
    if (NON_LOOPING_CLIPS.has(clipName)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions.set(clipName, action);
  }

  // A stationary launcher is already deployed in stills and during placement.
  const initialClip = launcher && actions.has('crouch_aim') ? 'crouch_aim'
    : actions.has('idle') ? 'idle' : actions.keys().next().value || null;
  if (initialClip) {
    const act = actions.get(initialClip);
    act.reset().setEffectiveWeight(1).play();
    mixer.update(0);
  }

  const rig = {
    isSoldierRig: true,
    root,
    mesh: skinnedMesh,
    skeleton: skinnedMesh.skeleton,
    mixer,
    actions,
    bones,
    sockets,
    launcher,
    launchTip: launcher?.getObjectByName('LaunchTip'),
    weaponHolder,
    weaponMesh,
    muzzleAnchor,
    kitMeshes,
    faction: normalizedFaction,
    role: String(role || 'rifle'),
    variant: variant ?? null,
    visualRole,
    currentClip: initialClip,
    crossfadeSeconds: DEFAULT_CROSSFADE_SECONDS,
    _aimYaw: 0,
    _brace: 0,
    _recoilTimer: 0,
    _recoilCooldown: 0,
    _deadFrozen: false,
    _disposed: false,
    _poseRest: new Map(),
    _poseAdjusted: false,
    _lodAccumDt: 0,
    _lodAccumTravel: 0,
    _lodSkipCount: 0,
    _lodStaggerApplied: false,
    getMuzzleWorldPosition(target = new THREE.Vector3()) {
      return getMuzzleWorldPosition(rig, target);
    },
    dispose() {
      disposeSoldierRig(rig);
    },
  };

  return rig;
}

function normalizeStance(stance) {
  if (typeof stance !== 'string' || !stance) return 'idle';
  // Fast-path common lowercase stance tokens with zero string allocation.
  switch (stance) {
    case 'idle':
    case 'walk':
    case 'sprint':
    case 'crouch':
    case 'crouch_idle':
    case 'crouch_aim':
    case 'crawl':
    case 'prone':
    case 'pinned':
    case 'pinned_duck':
    case 'crew':
    case 'death':
    case 'dead':
      return stance;
    default:
      return stance.toLowerCase();
  }
}

function resolveTargetClip(rig, stance, speed, firing, pinned, alive) {
  if (!alive) return 'death';
  const s = normalizeStance(stance);
  if (s === 'death' || s === 'dead') return 'death';
  if (s === 'prone' || s === 'crawl' || s === 'sneak') return 'crawl';
  if (pinned || s === 'pinned' || s === 'pinned_duck' || s === 'suppressed' || s === 'duck') {
    return 'pinned_duck';
  }
  if (s === 'crouch_aim') return 'crouch_aim';
  if (s === 'crouch' || s === 'crouched' || s === 'crouch_idle' || s === 'kneel' || s === 'crew') {
    return firing ? 'crouch_aim' : 'crouch_idle';
  }
  if (s === 'sprint' || s === 'run' || s === 'fast' || speed >= (rig.currentClip === 'sprint' ? 2.35 : 2.75)) {
    return speed > 0.12 || s === 'sprint' ? 'sprint' : 'idle';
  }
  if (s === 'walk' || s === 'march' || s === 'move' || speed > 0.15) {
    return speed > 0.08 ? 'walk' : 'idle';
  }
  return 'idle';
}

// At full rush speed, lengthen only the airborne part of the running step.
// Each half-cycle starts with four frames of contact, then two of flight.
// Convert phase to distance before advancing so a frame can span toe-off.
function sprintAdvance(phase, distance, modelSpeed) {
  const flight = 1 + clamp(modelSpeed - 2.25, 0, 1.35);
  if (flight === 1 || !distance) return distance;
  const contact = 4 / 12;
  const span = contact + flight * (2 / 12);
  const start = phase % .5;
  const end = start + Math.max(0, start - contact) * (flight - 1) + distance;
  const tail = end % span;
  return Math.floor(end / span) * .5 + Math.min(tail,contact) + Math.max(0,tail-contact) / flight - start;
}

// The GLB has 12 equal intervals. During stance the ankle moves back
// 64 mm per walk interval or 93 mm per sprint interval.
function setGaitRate(rig, action, dt, travel, speed) {
  const duration = action.getClip().duration;
  const scale = rig.root.scale.z || 1;
  const stride = (rig.currentClip === 'walk' ? .768 : 1.116) * scale;
  let advance = travel / stride;
  if (rig.currentClip === 'sprint') advance = sprintAdvance(action.time / duration, advance, speed / scale);
  action.setEffectiveTimeScale(advance * duration / dt);
}

function transitionToClip(rig, nextClip, fadeSeconds = rig.crossfadeSeconds) {
  if (!nextClip || rig.currentClip === nextClip) return;
  const nextAct = rig.actions.get(nextClip);
  if (!nextAct) return;
  const prevAct = rig.currentClip ? rig.actions.get(rig.currentClip) : null;

  nextAct.enabled = true;
  nextAct.reset();
  nextAct.setEffectiveTimeScale(1);
  nextAct.setEffectiveWeight(1);
  nextAct.play();

  if (prevAct && prevAct !== nextAct) {
    // Dropping onto the elbows takes longer than changing stride.
    if (nextClip !== 'death' && (nextClip === 'crawl' || rig.currentClip === 'crawl')) fadeSeconds = .4;
    prevAct.crossFadeTo(nextAct, Math.max(0.02, fadeSeconds), false);
    rig.blendUntil = rig.mixer.time + fadeSeconds;
  }
  rig.currentClip = nextClip;
}

// Each bone has its own parent orientation. Transform a soldier-local
// pitch or lean into that frame, so the motion works on either body at any
// bearing. Save only the bones touched this frame for the next mixer pass.
function poseOffset(rig, bone, angle, axis=_tmpAxisX) {
  if (!bone) return;
  rig._poseRest ??= new Map();
  let rest = rig._poseRest.get(bone);
  if (!rest) {
    rest = {rotation:new THREE.Quaternion(), active:false};
    rig._poseRest.set(bone,rest);
  }
  if (!rest.active) rest.rotation.copy(bone.quaternion);
  rest.active = true;
  _tmpVec.copy(axis);
  _tmpQuat.identity();
  for (let p=bone.parent; p && p!==rig.root; p=p.parent) _tmpQuat.premultiply(p.quaternion);
  _tmpVec.applyQuaternion(_tmpQuat.invert());
  bone.quaternion.premultiply(_tmpQuat2.setFromAxisAngle(_tmpVec,-angle));
  rig._poseAdjusted = true;
}

function clipWeight(rig, name) {
  const action = rig.actions.get(name);
  return action?.isScheduled() ? action.getEffectiveWeight() : 0;
}

// Sample the barrel axis in soldier space, before rotating the upper body.
// The carry angle differs by clip and changes during a crossfade.
function braceRifle(rig, amount, prone) {
  const { spine, chest, neck, head, armL, armR } = rig.bones;
  // Seat the stock, bring the cheek down to the sight, and keep both hands
  // on the gun. The prone clip already has the elbows on the ground.
  const upright = amount * (1 - prone);
  if (upright > .001) {
    poseOffset(rig, armR, .29 * upright);
    poseOffset(rig, armL, .16 * upright);
    poseOffset(rig, neck, -.38 * upright);
    poseOffset(rig, head, .25 * upright);
    poseOffset(rig, neck, -.24 * upright, _tmpAxisZ);
  }
  _tmpQuat.identity();
  for (let p = rig.sockets.weapon; p && p !== rig.root; p = p.parent) _tmpQuat.premultiply(p.quaternion);
  _tmpVec.set(0, 0, 1).applyQuaternion(_tmpQuat);
  const turn = clamp(rig._aimYaw - Math.atan2(_tmpVec.x, _tmpVec.z), -1.03, 1.03);
  const twist = rig._aimYaw * .6 * (1 - amount) + turn * amount;
  poseOffset(rig, spine, -twist * .38, _tmpAxisY);
  poseOffset(rig, chest, -twist * .62, _tmpAxisY);
  poseOffset(rig, head, twist - rig._aimYaw, _tmpAxisY);
}

function servicePose(rig, progress, mortar, kick) {
  const loading = rig.role === 'loader' && progress > 0;
  const smooth = THREE.MathUtils.smoothstep;
  // Duck toward the ready box, lift, present the round, then withdraw.
  const fetch = smooth(progress,0,.13) * (1-smooth(progress,.14,.41));
  const reach = smooth(progress,.31,.69) * (1-smooth(progress,.76,1));
  const angle = loading ? -.58*fetch + (mortar ? .96 : .25)*reach
    : rig.role === 'gunner' ? .14 - .28*kick : -.48;
  poseOffset(rig,rig.bones.armL,angle);
  poseOffset(rig,rig.bones.armR,angle);
  rig.weaponHolder.visible = loading && progress >= .135 && progress < .745;
  if (rig.weaponHolder.visible) {
    // The authored weapon mount is a child of the chest, not of either hand.
    // Swing it along the same arc as the hands instead of leaving it behind.
    rig.weaponHolder.position.set(0,.294*Math.sin(angle),.294*(Math.cos(angle)-1) + (mortar ? .134 : .05)*reach);
    rig.weaponHolder.rotation.x = -angle - (mortar ? .669*reach : 0);
  }
}

/**
 * Advance skeletal animation mixer, smooth 0.18s clip crossfades, speed-matched
 * stride playback, upper-body aimYaw tracking, firing recoil, and death freeze.
 *
 * Freezes cleanly when dt === 0 (tactical pause).
 */
export function updateSoldierRig(rig, params = {}) {
  if (!rig || rig._disposed) return;

  const {
    stance = 'idle',
    speed = 0,
    firing: wantsFire = false,
    watchPhase = null,
    lean = 0,
    weaponCheck = 0,
    reloadProgress = 0,
    pieceKick = 0,
    inBuilding = false,
    pinned = false,
    alive = true,
    aimYaw = 0,
    dt: rawDt = 0,
    camHeight = null,
    lodInterval = null,
    lodStagger = null,
  } = params;

  const dt = Number.isFinite(rawDt) ? rawDt : 0;
  const stationary = speed < .35 && STATIONARY_STANCES.has(stance);
  const serving = alive && !pinned && stationary && rig.visualRole === 'crew';
  const mortar = rig.variant === 'mortar_light' || rig.variant === 'mortar_medium';
  const deploying = alive && !pinned && stationary && rig.launcher && !inBuilding;
  if (rig.launcher) {
    rig.launcher.visible = Boolean(deploying);
    rig.sockets.back.visible = !deploying;
    rig.weaponHolder.visible = !deploying;
  }
  if (rig.visualRole === 'crew' && !serving) rig.weaponHolder.visible = false;
  const firing = wantsFire && !serving && !deploying && !(rig.throwTime > 0);
  let targetClip = resolveTargetClip(rig, stance, speed, firing, pinned, alive);
  // The last key of the standing recoil clip is the shouldered, settled
  // rifle. Hold it between shots without manufacturing a recoil impulse.
  const braced = params.braced && !pinned && alive && !serving && !deploying && !rig.throwTime;
  if (braced && targetClip === 'idle' && rig.actions.has('fire_recoil')) targetClip = 'fire_recoil';
  if (braced && targetClip === 'crouch_idle') targetClip = 'crouch_aim';
  if (deploying || (serving && rig.role === 'gunner')) targetClip = 'crouch_aim';
  if (serving && rig.role === 'loader') {
    targetClip = mortar && reloadProgress > .29 && reloadProgress < .9 ? 'idle' : 'crouch_idle';
  }

  // Overview altitude AnimationMixer throttling (only when dt > 0; dt <= 0 stays 100% frozen).
  let pendingDt = 0, pendingTravel = 0;
  let effectiveDt = dt;
  const stepTravel = params.travel !== undefined ? params.travel : speed * dt;
  let effectiveTravel = stepTravel;
  if (dt > 0) {
    if (targetClip === 'death' && rig.currentClip === 'death' && rig._deadFrozen) {
      return;
    }
    const moving = speed > 0.15 || targetClip === 'walk' || targetClip === 'sprint' || targetClip === 'crawl';
    const interval = lodInterval != null
      ? Math.max(1, lodInterval | 0)
      : resolveInfantryLodInterval(camHeight, moving);
    const recoilActCheck = rig.currentClip === 'fire_recoil' ? rig.actions.get('fire_recoil') : null;
    const clipChanged = rig.currentClip === 'fire_recoil' && targetClip === 'idle'
      ? (!recoilActCheck || recoilActCheck.time >= recoilActCheck.getClip().duration - 1e-4)
      : targetClip !== rig.currentClip;
    const shotTriggered = firing && rig._recoilCooldown <= 0;
    const deathStart = targetClip === 'death' && rig.currentClip !== 'death';

    if (interval > 1 && !clipChanged && !shotTriggered && !deathStart) {
      if (!rig._lodStaggerApplied && Number.isFinite(lodStagger)) {
        rig._lodSkipCount = ((lodStagger | 0) % interval + interval) % interval;
        rig._lodStaggerApplied = true;
      }
      rig._lodSkipCount = (rig._lodSkipCount || 0) + 1;
      if (rig._lodSkipCount < interval) {
        rig._lodAccumDt = (rig._lodAccumDt || 0) + dt;
        rig._lodAccumTravel = (rig._lodAccumTravel || 0) + stepTravel;
        return;
      }
    }

    if (clipChanged || shotTriggered) {
      pendingDt = rig._lodAccumDt;
      pendingTravel = rig._lodAccumTravel;
    } else {
      effectiveDt = (rig._lodAccumDt || 0) + dt;
      effectiveTravel = (rig._lodAccumTravel || 0) + stepTravel;
    }
    rig._lodAccumDt = 0;
    rig._lodAccumTravel = 0;
    rig._lodSkipCount = 0;
  }

  rig.poseDirty = true;
  // The mixer skips writes on constant tracks. Always give it the clean
  // clip pose, including when deployment re-samples a new stance on pause.
  if (rig._poseAdjusted && (dt > 0 || (params.resample && targetClip !== rig.currentClip))) {
    if (rig._hipLift) {
      rig.bones.hips.position.y -= rig._hipLift;
      rig._hipLift = 0;
    }
    for (const [bone, rest] of rig._poseRest) {
      if (rest.active) bone.quaternion.copy(rest.rotation);
      rest.active = false;
    }
    rig._poseAdjusted = false;
  }

  // Skipped time belongs to the outgoing action. Flush it before starting
  // the blend so a new gait, shot or death never inherits earlier frames.
  if (pendingDt > 0) {
    const gait = rig.currentClip === 'walk' || rig.currentClip === 'sprint';
    const action = gait && rig.actions.get(rig.currentClip);
    if (action) setGaitRate(rig, action, pendingDt, pendingTravel, pendingTravel / pendingDt);
    rig.mixer.update(pendingDt);
    if (action) rig.stepPhase = action.time / action.getClip().duration;
    rig._recoilTimer = Math.max(0, rig._recoilTimer - pendingDt);
    rig._recoilCooldown = Math.max(0, rig._recoilCooldown - pendingDt);
  }

  if (targetClip === 'death') {
    if (rig.currentClip !== 'death') {
      transitionToClip(rig, 'death', 0.12);
      rig._deadFrozen = false;
    }
    if (effectiveDt > 0 && !rig._deadFrozen) {
      const deathAct = rig.actions.get('death');
      rig.mixer.update(effectiveDt);
      if (deathAct && deathAct.time >= deathAct.getClip().duration - 1e-4) {
        rig._deadFrozen = true;
      }
    }
    return;
  }

  rig._deadFrozen = false;

  // Handle standing fire_recoil clip trigger vs procedural recoil overlay in crouch/crawl/move.
  // Never trigger recoil during tactical pause (dt <= 0).
  const canUseRecoilClip =
    firing &&
    rig.actions.has('fire_recoil') &&
    (targetClip === 'idle' || targetClip === 'fire_recoil') &&
    speed < 0.15;

  if (effectiveDt > 0 && firing && rig._recoilCooldown <= 0) {
    rig._recoilTimer = 0.24;
    rig._recoilCooldown = 0.26;
    if (canUseRecoilClip) {
      const recoilAct = rig.actions.get('fire_recoil');
      if (rig.currentClip === 'fire_recoil') {
        recoilAct.reset().play();
      } else {
        transitionToClip(rig, 'fire_recoil', 0.06);
      }
    }
  }

  const previousClip = rig.currentClip;
  // Return from finished fire_recoil clip back to stance clip
  if (rig.currentClip === 'fire_recoil') {
    const recoilAct = rig.actions.get('fire_recoil');
    const done = !recoilAct || recoilAct.time >= recoilAct.getClip().duration - 1e-4;
    if (done || targetClip !== 'idle') {
      transitionToClip(rig, targetClip, 0.14);
    }
  } else if (targetClip !== rig.currentClip) {
    transitionToClip(rig, targetClip, rig.crossfadeSeconds);
  }

  const activeAct = rig.currentClip ? rig.actions.get(rig.currentClip) : null;
  if (activeAct) {
    if (!firing && rig.currentClip === 'fire_recoil' && previousClip !== rig.currentClip) {
      activeAct.time = activeAct.getClip().duration;
    }
    if (watchPhase != null && previousClip !== rig.currentClip && !NON_LOOPING_CLIPS.has(rig.currentClip)) {
      activeAct.time = watchPhase * activeAct.getClip().duration;
    }
    if (rig.currentClip === 'walk' || rig.currentClip === 'sprint') {
      const duration = activeAct.getClip().duration;
      if (effectiveDt > 0) {
        // Carry the leading foot through a gait change. Independent first
        // steps keep a squad from snapping into lockstep on a group order.
        if (previousClip !== rig.currentClip) activeAct.time = (rig.stepPhase ?? params.stepOffset ?? 0) * duration;
        setGaitRate(rig, activeAct, effectiveDt, effectiveTravel, speed);
      }
    } else if (rig.currentClip === 'crawl') {
      activeAct.setEffectiveTimeScale(speed > 0.04 ? clamp(speed / 0.85, 0.45, 1.65) : 0);
    } else {
      activeAct.setEffectiveTimeScale(watchPhase != null && !NON_LOOPING_CLIPS.has(rig.currentClip)
        ? .88 + watchPhase*.24 : 1);
    }
  }

  // When paused (dt <= 0), never advance mixer or re-apply bone offsets:
  // the skeleton already holds its exact frozen clip + aimYaw + recoil pose (0.000 deg drift).
  if (dt <= 0) return;

  rig.mixer.update(effectiveDt);
  if (rig.currentClip === 'walk' || rig.currentClip === 'sprint') {
    rig.stepPhase = activeAct.time / activeAct.getClip().duration;
  }
  rig._recoilTimer = Math.max(0, rig._recoilTimer - effectiveDt);
  rig._recoilCooldown = Math.max(0, rig._recoilCooldown - effectiveDt);
  const desiredAim = clamp(Number.isFinite(aimYaw) ? aimYaw : 0, -0.78, 0.78);
  const response = braced && firing ? 48 : 14;
  rig._aimYaw += (desiredAim - rig._aimYaw) * (1 - Math.exp(-response * effectiveDt));
  rig._brace += ((braced ? 1 : 0) - rig._brace) * (1 - Math.exp(-(braced ? response : 11) * effectiveDt));

  // A stopped crawl otherwise freezes mid-kick, both boots hanging in
  // the air. Ease the thighs down as the elbows take the soldier's weight.
  const prone = clipWeight(rig, 'crawl');
  if (prone > 0) {
    const settle = prone * (1 - THREE.MathUtils.smoothstep(speed, .04, .65));
    if (settle > 0) {
      // The Severian crawl already rests seven centimetres lower.
      const lower = (rig.faction === 'severia' ? .018 : .14) * settle;
      poseOffset(rig, rig.bones.thighL, lower);
      poseOffset(rig, rig.bones.thighR, lower);
    }
  }

  // Interpolating the two hip heights drives the extended boot through
  // the floor mid-blend. Fold the knee as the leg sweeps behind the hips.
  if (prone > 0 && prone < 1) {
    const kneel = clipWeight(rig, 'crouch_idle') + clipWeight(rig, 'crouch_aim');
    const stand = Math.max(0, 1 - prone - kneel);
    // Lead with the knee while the foot is forward, then transfer the
    // weight to the hip. The right leg is already folded while kneeling.
    rig._hipLift = .09 * 4 * prone * kneel;
    rig.bones.hips.position.y += rig._hipLift;
    const folding = (1.52 - 1.24 * prone) * kneel + (.97 - .78 * prone) * stand;
    poseOffset(rig, rig.bones.shinL, -4 * prone * folding);
    const toeLift = 4 * prone * (1 - prone) ** 3;
    poseOffset(rig, rig.bones.footL, .85 * toeLift);
    poseOffset(rig, rig.bones.footR, .38 * toeLift * stand);
    poseOffset(rig, rig.bones.shinR, -4 * prone * (.64 - .47 * prone) * stand);
  }

  // Tie the shoulder swing to the planted foot throughout the blend.
  // Counter-rotate the neck to keep the eyes on the horizon during a rush.
  if (rig.stepPhase != null) {
    const walk = clipWeight(rig, 'walk'), sprint = clipWeight(rig, 'sprint');
    if (walk + sprint > .001) {
      const phase = 2 * Math.PI * rig.stepPhase;
      const swing = (walk * .044 + sprint * .09) * Math.cos(phase) * (1 - rig._brace);
      const drive = (walk * .035 + sprint * .13) * (.88 - .12 * Math.cos(2 * phase));
      poseOffset(rig, rig.bones.spine, -drive);
      poseOffset(rig, rig.bones.neck, drive * .8);
      poseOffset(rig, rig.bones.chest, swing, _tmpAxisY);
      poseOffset(rig, rig.bones.head, -swing, _tmpAxisY);
    }
  }

  // Apply upper-body aimYaw tracking across spine, chest & head
  if (rig._brace > .001 && !serving && !deploying && !rig.throwTime) {
    braceRifle(rig, rig._brace, prone);
  } else if (Math.abs(rig._aimYaw) > 1e-4) {
    // Rotate around the soldier's vertical, even on bent or prone bones.
    poseOffset(rig, rig.bones.spine, -rig._aimYaw * .25, _tmpAxisY);
    poseOffset(rig, rig.bones.chest, -rig._aimYaw * .35, _tmpAxisY);
    poseOffset(rig, rig.bones.head, -rig._aimYaw * .40, _tmpAxisY);
  }

  if (lean) poseOffset(rig,rig.bones.spine,lean,_tmpAxisZ);
  if (params.coverLean && !serving && !deploying && !prone) {
    poseOffset(rig,rig.bones.spine,-params.coverLean);
    poseOffset(rig,rig.bones.neck,params.coverLean*.72);
    poseOffset(rig,rig.bones.armR,params.coverLean*.65);
    poseOffset(rig,rig.bones.armL,params.coverLean*.65);
  }
  if (params.receivingAid || rig._patientWeight) {
    const stop=firing || serving || deploying || rig.throwTime || braced || params.aiding;
    const w=stop ? 0 : THREE.MathUtils.damp(rig._patientWeight||0,params.receivingAid ? 1 : 0,10,effectiveDt);
    rig._patientWeight=w>.002 ? w : 0;
    if (rig._patientWeight) {
      const breath=.025*Math.sin(4*rig.mixer.time);
      poseOffset(rig,rig.bones.spine,-w*(.34+breath));
      poseOffset(rig,rig.bones.head,-.43*w);
      poseOffset(rig,rig.bones.armR,-.55*w);
      poseOffset(rig,rig.bones.armL,-.41*w);
      rig.weaponHolder.position.set(.09*w,-.15*w,-.1*w);
      rig.weaponHolder.rotation.set(.81*w,0,.27*w);
      return;
    }
  }
  if (params.aiding || rig._aidWeight) {
    // Reach down, hold pressure and check the dressing. Ease off as the
    // helper stands. Contact interrupts immediately so the gun is usable.
    const stop=firing || pinned || serving || deploying || rig.throwTime || braced;
    const w=stop ? 0 : THREE.MathUtils.damp(rig._aidWeight||0,params.aiding ? 1 : 0,12,effectiveDt);
    rig._aidWeight=w>.002 ? w : 0;
    if (rig._aidWeight) {
      const reach=.5+.5*Math.sin(rig.mixer.time*5.2);
      poseOffset(rig,rig.bones.spine,-w*(.37+.09*reach));
      poseOffset(rig,rig.bones.neck,-.33*w);
      poseOffset(rig,rig.bones.armR,-w*(.06+.13*reach));
      poseOffset(rig,rig.bones.armL,-w*(.22-.11*reach));
      rig.weaponHolder.position.set(-.17*w,-.14*w,-.08*w);
      rig.weaponHolder.rotation.set(.76*w,.37*w,-.32*w);
      return;
    }
  }
  if (weaponCheck && !firing && !rig.throwTime && !rig._recoilTimer) {
    poseOffset(rig,rig.bones.armL,-.43*weaponCheck);
    poseOffset(rig,rig.bones.armR,-.18*weaponCheck);
    rig.weaponHolder.position.set(0,-.056*weaponCheck,-.036*weaponCheck);
    rig.weaponHolder.rotation.set(.54*weaponCheck,0,-.28*weaponCheck);
    return;
  }
  if (serving) {
    servicePose(rig,reloadProgress,mortar,pieceKick);
    return;
  }
  if (rig.throwTime > 0) {
    rig.throwTime = Math.max(0, rig.throwTime-effectiveDt);
    const t = 1 - rig.throwTime/.54;
    // The release event starts the forward cast. Leave the rifle down in
    // the support hand while the throwing arm comes back to the grip.
    const lift = (1-THREE.MathUtils.smoothstep(t,.12,.74))*1.94 - .44*Math.sin(t*Math.PI);
    poseOffset(rig,rig.bones.armR,lift);
    rig.weaponHolder.rotation.set(.53*Math.sin(Math.PI*t),0,0);
    rig.weaponHolder.position.set(0,0,0);
    return;
  }

  const raise = .072 * rig._brace * (1 - prone);
  // Limit travel at the grip when adding kick to the baked recoil.
  if (rig._recoilTimer > 0) {
    const phase = 1 - rig._recoilTimer / 0.24; // 0 -> 1
    const kick = phase < 0.22 ? phase / 0.22 : Math.pow(1 - (phase - 0.22) / 0.78, 2);
    rig.weaponHolder.position.set(0, raise + .008 * kick, -.023 * kick);
    rig.weaponHolder.rotation.set(-0.095 * kick, 0, 0);
    // Absorb the kick through the firing shoulder and hold the sight line.
    // Keep the original clip and weapon socket authoritative for each shot.
    if (camHeight<115 && !prone) {
      poseOffset(rig,rig.bones.armR,.064*kick);
      poseOffset(rig,rig.bones.armL,.038*kick);
      poseOffset(rig,rig.bones.neck,-.04*kick);
    }
    if (rig.bones.chest && rig.currentClip !== 'fire_recoil') {
      poseOffset(rig, rig.bones.chest, .065 * kick);
    }
  } else {
    rig.weaponHolder.position.set(0, raise, 0);
    rig.weaponHolder.rotation.set(0, 0, 0);
  }
}

/**
 * Compute world-space barrel muzzle tip for muzzle flashes & tracers.
 */
export function getMuzzleWorldPosition(rig, target = new THREE.Vector3()) {
  if (!rig?.muzzleAnchor) return target.set(0, 0, 0);
  rig.root.updateMatrixWorld(true);
  return rig.muzzleAnchor.getWorldPosition(target);
}

/**
 * Stop AnimationMixer and uncache root cleanly without disposing shared template assets.
 */
export function disposeSoldierRig(rig) {
  if (!rig || rig._disposed) return;
  rig.releaseMatrices?.();
  rig._disposed = true;
  rig.mixer.stopAllAction();
  rig.mixer.uncacheRoot(rig.root);
  rig.actions.clear();
  rig.kitMeshes.length = 0;
}

/**
 * Clear shared procedural role kit geometry/material cache (e.g. on full renderer teardown).
 */
export function disposeRoleKitCache() {
  for (const mesh of _kitCache.values()) {
    mesh.geometry?.dispose?.();
    mesh.material?.dispose?.();
  }
  _kitCache.clear();
  disposeEquipmentFinish();
}
