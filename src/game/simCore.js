// 100% Pure Zero-DOM Deterministic Headless State-Machine Core for CONTACT FRONT: THE LAST SPAN
// Zero window, document, THREE, or WebGL imports. Runs identically in Browser ES Modules, Web Workers, and Node CLI.

import {
  MAP_BOUNDS,
  SETUP_ZONES,
  BRIDGE_BOUNDS,
  FORD_BOUNDS,
  TERRAIN_COVER,
  clampToMap,
  clampToSetupZone,
  isInSetupZone,
  getRiverZCenter,
  getRiverHalfWidth,
  isOnBridge,
  isOnFord,
  isWaterAt,
  getElevationAt,
  getTerrainTypeAt,
  getSpeedMultiplierAt,
  normalizeMobilityType,
  createInitialMapObjects
} from './mapData.js';

export const SIM_TICK_RATE = 30;
export const SIM_DT = 1 / SIM_TICK_RATE;
export const MAX_BATTLE_TICKS = SIM_TICK_RATE * 60 * 15; // 15:00 tactical battle clock

export const UNIT_CATALOG = Object.freeze({
  orelia: Object.freeze([
    Object.freeze({
      id: 'otf_rifle',
      faction: 'orelia',
      name: 'OTF Rifle Squad (7-man)',
      shortName: 'OTF Rifle',
      role: 'Core Line Infantry',
      weapons: '5× 5.45mm, LMG, AT-4, Smoke',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'infantry',
      mobility: 'infantry',
      cost: 90,
      squadSize: 7,
      roles: Object.freeze(['leader', 'mg', 'at', 'rifle', 'rifle', 'rifle', 'rifle']),
      baseMorale: 78,
      moveSpeed: 4.2,
      sprintSpeed: 5.8,
      sightRange: 190,
      maxAmmo: 140,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 175,
      rifleDps: 4.4,
      suppressionPower: 7.2,
      lightAtRange: 115,
      lightAtPen: 280,
      stealth: 0.22
    }),
    Object.freeze({
      id: 'otf_atgm',
      faction: 'orelia',
      name: 'Spear-2 Guided ATGM (3-man)',
      shortName: 'Spear-2 ATGM',
      role: 'Anti-Armor Ambush',
      weapons: 'Spear-2 Top-Attack ATGM (4×)',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'atgm',
      mobility: 'infantry',
      cost: 115,
      squadSize: 3,
      roles: Object.freeze(['gunner', 'loader', 'spotter']),
      baseMorale: 84,
      moveSpeed: 3.8,
      sprintSpeed: 5.2,
      sightRange: 235,
      maxAmmo: 48,
      atgmAmmo: 4,
      atgmRange: 305,
      atgmPen: 760,
      atgmDamage: 138,
      topAttack: true,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 145,
      rifleDps: 1.5,
      suppressionPower: 3.4,
      stealth: 0.38
    }),
    Object.freeze({
      id: 'otf_command',
      faction: 'orelia',
      name: 'OTF Officer + Recon Drone (4-man)',
      shortName: 'OTF Command',
      role: 'Officer Aura + Quad-Drone',
      weapons: '55m Morale Aura + Recon Drone',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'officer_drone',
      mobility: 'infantry',
      cost: 130,
      squadSize: 4,
      roles: Object.freeze(['officer', 'drone_op', 'rto', 'rifle']),
      baseMorale: 90,
      isOfficer: true,
      commandRadius: 55,
      hasReconDrone: true,
      moveSpeed: 4.2,
      sprintSpeed: 5.7,
      sightRange: 260,
      maxAmmo: 92,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 2,
      rifleRange: 165,
      rifleDps: 2.5,
      suppressionPower: 4.5,
      stealth: 0.26
    }),
    Object.freeze({
      id: 'otf_breach',
      faction: 'orelia',
      name: 'OTF Urban Breach Team (5-man)',
      shortName: 'OTF Breach',
      role: 'Urban CQB & Thermobaric Assault',
      weapons: 'SMGs, 3× Thermobaric, Smoke',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'breach',
      mobility: 'infantry',
      cost: 120,
      squadSize: 5,
      roles: Object.freeze(['leader', 'breacher', 'thermobaric', 'assault', 'assault']),
      baseMorale: 86,
      moveSpeed: 4.4,
      sprintSpeed: 6.0,
      sightRange: 185,
      maxAmmo: 115,
      atgmAmmo: 0,
      breachCharges: 3,
      breachRange: 95,
      smokeCharges: 2,
      rifleRange: 140,
      rifleDps: 5.2,
      cqbMultiplier: 1.65,
      suppressionPower: 9.2,
      lightAtRange: 95,
      lightAtPen: 260,
      stealth: 0.24
    }),
    Object.freeze({
      id: 'otf_btr',
      faction: 'orelia',
      name: 'BTR-V4 "Korsar" 8x8 30mm IFV',
      shortName: 'BTR-V4 30mm',
      role: 'Fast Wheeled Fire Support',
      weapons: '30mm Autocannon + Coax MG',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'btr',
      mobility: 'wheeled',
      cost: 185,
      squadSize: 1,
      baseMorale: 76,
      moveSpeed: 9.65, // 9.65 * 1.35 asphalt = 13.0 m/s on road!
      sprintSpeed: 10.4,
      reverseSpeed: 5.8,
      sightRange: 225,
      maxHp: 150,
      armor: Object.freeze({ front: 38, side: 20, rear: 12 }),
      eraBlocks: 0,
      turretTraverse: 1.95,
      maxAmmo: 180,
      atgmAmmo: 0,
      smokeCharges: 2,
      mainWeapon: 'autocannon_30mm',
      mainRange: 245,
      mainPen: 62,
      mainDamage: 26,
      suppressionPower: 13.5,
      stealth: 0.06
    }),
    Object.freeze({
      id: 'otf_tank',
      faction: 'orelia',
      name: 'O-72M "Volk" 125mm MBT',
      shortName: 'O-72M MBT',
      role: 'Modernized Main Battle Tank',
      weapons: '125mm Smoothbore + 4× ERA',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'tank',
      mobility: 'tracked',
      cost: 340,
      squadSize: 1,
      baseMorale: 82,
      moveSpeed: 7.4,
      sprintSpeed: 8.3, // 8.3 * 1.15 road = 9.54 m/s!
      reverseSpeed: 4.2,
      sightRange: 245,
      maxHp: 268,
      armor: Object.freeze({ front: 595, side: 118, rear: 45 }),
      eraBlocks: 4,
      turretTraverse: 1.2,
      maxAmmo: 28,
      atgmAmmo: 0,
      smokeCharges: 2,
      mainWeapon: 'cannon_125mm',
      mainRange: 288,
      mainPen: 620,
      mainDamage: 138,
      suppressionPower: 18.0,
      stealth: 0.03
    }),
    Object.freeze({
      id: 'otf_mortar_he',
      faction: 'orelia',
      name: '82mm Off-Map HE Mortar (+3)',
      shortName: '82mm HE (+3)',
      role: 'Off-Map Indirect HE Fire',
      weapons: '3× 82mm HE Mortar Barrages',
      category: 'support',
      supportKind: 'he',
      charges: 3,
      caliberMm: 82,
      cost: 80
    }),
    Object.freeze({
      id: 'otf_mortar_smoke',
      faction: 'orelia',
      name: '82mm Off-Map Smoke (+3)',
      shortName: '82mm Smoke (+3)',
      role: 'Off-Map Bridge Smoke Screen',
      weapons: '3× 82mm Smoke Screens',
      category: 'support',
      supportKind: 'smoke',
      charges: 3,
      caliberMm: 82,
      cost: 60
    })
  ]),
  severia: Object.freeze([
    Object.freeze({
      id: 'sga_rifle',
      faction: 'severia',
      name: 'SGA Motor-Rifle Squad (8-man)',
      shortName: 'SGA Rifle',
      role: 'Core Line Infantry',
      weapons: '6× Rifle, PKM GPMG, RPG-29',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'infantry',
      mobility: 'infantry',
      cost: 85,
      squadSize: 8,
      roles: Object.freeze(['leader', 'mg', 'at', 'rifle', 'rifle', 'rifle', 'rifle', 'rifle']),
      baseMorale: 73,
      moveSpeed: 4.2,
      sprintSpeed: 5.8,
      sightRange: 190,
      maxAmmo: 160,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 175,
      rifleDps: 4.6,
      suppressionPower: 7.6,
      lightAtRange: 120,
      lightAtPen: 310,
      stealth: 0.2
    }),
    Object.freeze({
      id: 'sga_atgm',
      faction: 'severia',
      name: 'Rubezh Tandem ATGM (3-man)',
      shortName: 'Rubezh ATGM',
      role: 'Long-Range Tandem Anti-Armor',
      weapons: 'Rubezh Tandem ATGM (4×)',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'atgm',
      mobility: 'infantry',
      cost: 120,
      squadSize: 3,
      roles: Object.freeze(['gunner', 'loader', 'spotter']),
      baseMorale: 78,
      moveSpeed: 3.7,
      sprintSpeed: 5.1,
      sightRange: 235,
      maxAmmo: 48,
      atgmAmmo: 4,
      atgmRange: 300,
      atgmPen: 760,
      atgmDamage: 132,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 145,
      rifleDps: 1.5,
      suppressionPower: 3.4,
      stealth: 0.35
    }),
    Object.freeze({
      id: 'sga_command',
      faction: 'severia',
      name: 'Guards Officer + Quad-Drone (4-man)',
      shortName: 'SGA Command',
      role: 'Officer Aura + Quad-Drone',
      weapons: '55m Morale Aura + Recon Drone',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'officer_drone',
      mobility: 'infantry',
      cost: 130,
      squadSize: 4,
      roles: Object.freeze(['officer', 'drone_op', 'rto', 'rifle']),
      baseMorale: 88,
      isOfficer: true,
      commandRadius: 55,
      hasReconDrone: true,
      moveSpeed: 4.2,
      sprintSpeed: 5.7,
      sightRange: 260,
      maxAmmo: 92,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 2,
      rifleRange: 165,
      rifleDps: 2.5,
      suppressionPower: 4.5,
      stealth: 0.25
    }),
    Object.freeze({
      id: 'sga_breach',
      faction: 'severia',
      name: 'Guards Thermobaric Breach (5-man)',
      shortName: 'SGA Breach',
      role: 'Thermobaric Urban Assault',
      weapons: 'Assault SMGs, 3× Thermobaric',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'breach',
      mobility: 'infantry',
      cost: 125,
      squadSize: 5,
      roles: Object.freeze(['leader', 'thermobaric', 'breacher', 'assault', 'assault']),
      baseMorale: 88,
      moveSpeed: 4.3,
      sprintSpeed: 5.9,
      sightRange: 185,
      maxAmmo: 115,
      atgmAmmo: 0,
      breachCharges: 3,
      breachRange: 100,
      smokeCharges: 2,
      rifleRange: 140,
      rifleDps: 5.4,
      cqbMultiplier: 1.75,
      suppressionPower: 9.8,
      lightAtRange: 95,
      lightAtPen: 280,
      stealth: 0.22
    }),
    Object.freeze({
      id: 'sga_ifv',
      faction: 'severia',
      name: 'BMP-9 "Viper" Amphibious IFV',
      shortName: 'BMP-9 IFV',
      role: 'Tracked Amphibious 30mm + ATGM',
      weapons: '30mm Autocannon + 2× ATGM',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'ifv',
      mobility: 'amphibious',
      cost: 210,
      squadSize: 1,
      baseMorale: 76,
      moveSpeed: 8.1,
      sprintSpeed: 9.4,
      reverseSpeed: 4.6,
      sightRange: 230,
      maxHp: 175,
      armor: Object.freeze({ front: 48, side: 24, rear: 14 }),
      eraBlocks: 1,
      turretTraverse: 1.65,
      maxAmmo: 220,
      atgmAmmo: 2,
      atgmRange: 275,
      atgmPen: 660,
      atgmDamage: 118,
      smokeCharges: 2,
      mainWeapon: 'autocannon_30mm',
      mainRange: 245,
      mainPen: 65,
      mainDamage: 27,
      suppressionPower: 14.0,
      stealth: 0.05
    }),
    Object.freeze({
      id: 'sga_tank',
      faction: 'severia',
      name: 'T-88B "Molot" Heavy MBT',
      shortName: 'T-88B MBT',
      role: 'Heavy Breakthrough MBT + ERA',
      weapons: '125mm Cannon + 6× Heavy ERA',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'tank',
      mobility: 'tracked',
      cost: 360,
      squadSize: 1,
      baseMorale: 81,
      moveSpeed: 7.1,
      sprintSpeed: 8.2,
      reverseSpeed: 3.6,
      sightRange: 245,
      maxHp: 285,
      armor: Object.freeze({ front: 620, side: 130, rear: 45 }),
      eraBlocks: 6,
      turretTraverse: 1.02,
      maxAmmo: 30,
      atgmAmmo: 0,
      smokeCharges: 2,
      mainWeapon: 'cannon_125mm',
      mainRange: 285,
      mainPen: 630,
      mainDamage: 142,
      suppressionPower: 18.8,
      stealth: 0.03
    }),
    Object.freeze({
      id: 'sga_mortar_he',
      faction: 'severia',
      name: '120mm Heavy HE Mortar (+2)',
      shortName: '120mm HE (+2)',
      role: 'Building-Rubbling Heavy HE',
      weapons: '2× 120mm Heavy HE Salvos',
      category: 'support',
      supportKind: 'he',
      charges: 2,
      caliberMm: 120,
      cost: 100
    }),
    Object.freeze({
      id: 'sga_mortar_smoke',
      faction: 'severia',
      name: '120mm Wide Smoke (+3)',
      shortName: '120mm Smoke (+3)',
      role: 'Wide River Crossing Smoke',
      weapons: '3× 120mm Wide Smoke Screens',
      category: 'support',
      supportKind: 'smoke',
      charges: 3,
      caliberMm: 120,
      cost: 60
    })
  ])
});

// Balanced 1,180pt vs 1,190pt combined-arms presets featuring all unit & support archetypes
export const PRESET_LOADOUTS = Object.freeze({
  orelia: Object.freeze([
    'otf_command',
    'otf_rifle',
    'otf_breach',
    'otf_atgm',
    'otf_btr',
    'otf_tank',
    'otf_mortar_he',
    'otf_mortar_smoke',
    'otf_mortar_smoke'
  ]),
  severia: Object.freeze([
    'sga_command',
    'sga_rifle',
    'sga_breach',
    'sga_atgm',
    'sga_ifv',
    'sga_tank',
    'sga_mortar_he',
    'sga_mortar_smoke'
  ])
});

const UNIT_DEF_MAP = Object.create(null);
for (const faction of ['orelia', 'severia']) {
  for (const def of UNIT_CATALOG[faction]) {
    UNIT_DEF_MAP[def.id] = def;
  }
}

export function getUnitDefinition(typeId) {
  return UNIT_DEF_MAP[typeId] || null;
}

// Deterministic in-place 32-bit PRNG (Mulberry32 state) stored directly on state.rngState
function nextRand(state) {
  let a = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = a >>> 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function normalizeAngle(rad) {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function angleDiff(target, current) {
  return normalizeAngle(target - current);
}

function rotateToward(current, target, maxStep) {
  const diff = angleDiff(target, current);
  if (Math.abs(diff) <= maxStep) return normalizeAngle(target);
  return normalizeAngle(current + Math.sign(diff) * maxStep);
}

function dist2D(x1, z1, x2, z2) {
  return Math.hypot(x2 - x1, z2 - z1);
}

function isInsideBuilding(b, x, z, pad = 0) {
  if (!b) return false;
  const hw = b.width * 0.5 + pad;
  const hd = b.depth * 0.5 + pad;
  // Account for 90-deg rotated footprints cleanly
  const cosR = Math.cos(-b.rotY || 0);
  const sinR = Math.sin(-b.rotY || 0);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * cosR - dz * sinR;
  const lz = dx * sinR + dz * cosR;
  return Math.abs(lx) <= hw && Math.abs(lz) <= hd;
}

function pushOutOfBuilding(b, x, z, pad = 2.4) {
  const hw = b.width * 0.5 + pad;
  const hd = b.depth * 0.5 + pad;
  const cosR = Math.cos(-b.rotY || 0);
  const sinR = Math.sin(-b.rotY || 0);
  const dx = x - b.x;
  const dz = z - b.z;
  let lx = dx * cosR - dz * sinR;
  let lz = dx * sinR + dz * cosR;
  if (Math.abs(lx) > hw || Math.abs(lz) > hd) return { x, z };
  const penX = hw - Math.abs(lx);
  const penZ = hd - Math.abs(lz);
  if (penX < penZ) {
    lx = (lx >= 0 ? 1 : -1) * hw;
  } else {
    lz = (lz >= 0 ? 1 : -1) * hd;
  }
  const cosF = Math.cos(b.rotY || 0);
  const sinF = Math.sin(b.rotY || 0);
  return {
    x: b.x + lx * cosF - lz * sinF,
    z: b.z + lx * sinF + lz * cosF
  };
}

function segmentIntersectsBox2D(x1, z1, x2, z2, b) {
  const cosR = Math.cos(-b.rotY || 0);
  const sinR = Math.sin(-b.rotY || 0);
  const ax = (x1 - b.x) * cosR - (z1 - b.z) * sinR;
  const az = (x1 - b.x) * sinR + (z1 - b.z) * cosR;
  const bx = (x2 - b.x) * cosR - (z2 - b.z) * sinR;
  const bz = (x2 - b.x) * sinR + (z2 - b.z) * cosR;
  const hw = b.width * 0.5;
  const hd = b.depth * 0.5;

  let tmin = 0;
  let tmax = 1;
  const dx = bx - ax;
  const dz = bz - az;

  if (Math.abs(dx) < 1e-6) {
    if (Math.abs(ax) > hw) return false;
  } else {
    let t1 = (-hw - ax) / dx;
    let t2 = (hw - ax) / dx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (Math.abs(az) > hd) return false;
  } else {
    let t1 = (-hd - az) / dz;
    let t2 = (hd - az) / dz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return tmax >= tmin;
}

function segmentCircleDistSq(x1, z1, x2, z2, cx, cz) {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = cx - x1;
  const wz = cz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const dx = cx - (x1 + t * vx);
  const dz = cz - (z1 + t * vz);
  return dx * dx + dz * dz;
}

// Snap tactical cover preview dots & individual soldier positions around (x, z, facingYaw)
export function getCoverPreviewSpots(state, x, z, facingYaw = 0, count = 6) {
  const n = Math.max(1, Math.min(10, Math.round(count)));
  const clamped = clampToMap(x, z, 6);
  const cx = clamped.x;
  const cz = clamped.z;

  const rightX = Math.cos(facingYaw);
  const rightZ = -Math.sin(facingYaw);
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);

  const buildings = state?.buildings || [];
  const props = state?.props || [];
  const craters = state?.craters || [];
  const forests = state?.forests || [];

  // Check if target lies inside a garrisonable intact/cutaway building
  let insideBldg = null;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (b.garrisonable && b.state !== 'rubbled' && isInsideBuilding(b, cx, cz, 2.0)) {
      insideBldg = b;
      break;
    }
  }

  const spots = [];
  const usedPropIdx = new Set();

  for (let i = 0; i < n; i++) {
    const centeredIdx = i - (n - 1) * 0.5;
    const rank = i % 2 === 0 ? 0 : -1.4;
    let sx = cx + rightX * (centeredIdx * 2.15) + fwdX * rank;
    let sz = cz + rightZ * (centeredIdx * 2.15) + fwdZ * rank;
    let coverQuality = 'open';

    if (insideBldg) {
      // Window firing positions along building edge facing `facingYaw`
      const span = Math.min(insideBldg.width, insideBldg.depth) * 0.36;
      sx = insideBldg.x + rightX * (centeredIdx * 1.8) + fwdX * span;
      sz = insideBldg.z + rightZ * (centeredIdx * 1.8) + fwdZ * span;
      coverQuality = 'high';
      spots.push({ x: sx, z: sz, coverQuality });
      continue;
    }

    // Search nearby cover props within 7.5m
    let bestProp = -1;
    let bestDist = 7.5;
    for (let p = 0; p < props.length; p++) {
      if (usedPropIdx.has(p) && n <= 4) continue;
      const pr = props[p];
      if (pr.cover < 0.4) continue;
      const d = dist2D(sx, sz, pr.x, pr.z);
      if (d < bestDist) {
        bestDist = d;
        bestProp = p;
      }
    }

    if (bestProp >= 0) {
      const pr = props[bestProp];
      usedPropIdx.add(bestProp);
      const jitter = ((i % 3) - 1) * 1.15;
      sx = pr.x - fwdX * 1.35 + rightX * jitter;
      sz = pr.z - fwdZ * 1.35 + rightZ * jitter;
      coverQuality = 'high';
    } else {
      // Check adjacent building wall cover within 5.5m
      for (let b = 0; b < buildings.length; b++) {
        const bldg = buildings[b];
        if (!bldg.passable && isInsideBuilding(bldg, sx, sz, 1.4)) {
          const pushed = pushOutOfBuilding(bldg, sx, sz, 1.6);
          sx = pushed.x;
          sz = pushed.z;
          coverQuality = bldg.state === 'rubbled' ? 'medium' : 'high';
          break;
        }
        if (isInsideBuilding(bldg, sx + fwdX * 2.5, sz + fwdZ * 2.5, 1.2)) {
          coverQuality = 'high';
          break;
        }
      }
    }

    // Check craters or forest groves if still open
    if (coverQuality === 'open') {
      for (let c = 0; c < craters.length; c++) {
        const cr = craters[c];
        if (dist2D(sx, sz, cr.x, cr.z) <= cr.radius + 1.8) {
          coverQuality = 'medium';
          break;
        }
      }
    }
    if (coverQuality === 'open') {
      for (let f = 0; f < forests.length; f++) {
        const fo = forests[f];
        if (dist2D(sx, sz, fo.x, fo.z) <= fo.radius) {
          coverQuality = 'medium';
          break;
        }
      }
    }
    if (coverQuality === 'open') {
      const terr = getTerrainTypeAt(sx, sz);
      if (terr === 'urban' || terr === 'bridge' || terr === 'ford') {
        coverQuality = 'medium';
      }
    }

    // Keep dry: never place preview dot in deep river water
    if (isWaterAt(sx, sz)) {
      const zc = getRiverZCenter(sx);
      const hw = getRiverHalfWidth(sx) + 2.5;
      sz = sz >= zc ? zc + hw : zc - hw;
    }

    const cSpot = clampToMap(sx, sz, 4);
    spots.push({ x: cSpot.x, z: cSpot.z, coverQuality });
  }

  return spots;
}

function updateSoldierPositions(state, unit) {
  if (unit.isVehicle || !unit.soldiers || unit.soldiers.length === 0) return;

  const aliveIndices = [];
  for (let i = 0; i < unit.soldiers.length; i++) {
    if (unit.soldiers[i].alive) aliveIndices.push(i);
  }
  if (aliveIndices.length === 0) return;

  const isMoving = unit.speed > 0.35 && !unit.garrisonBuildingId;
  if (isMoving) {
    const rightX = Math.cos(unit.hullYaw);
    const rightZ = -Math.sin(unit.hullYaw);
    const fwdX = Math.sin(unit.hullYaw);
    const fwdZ = Math.cos(unit.hullYaw);
    for (let k = 0; k < aliveIndices.length; k++) {
      const s = unit.soldiers[aliveIndices[k]];
      const col = k - (aliveIndices.length - 1) * 0.5;
      const row = k % 2 === 0 ? 0.5 : -1.1;
      let wx = unit.x + rightX * (col * 1.65) + fwdX * row;
      let wz = unit.z + rightZ * (col * 1.65) + fwdZ * row;
      if (isOnBridge(unit.x, unit.z)) {
        wx = Math.max(BRIDGE_BOUNDS.minX + 1.2, Math.min(BRIDGE_BOUNDS.maxX - 1.2, wx));
      } else if (isOnFord(unit.x, unit.z)) {
        wx = Math.max(FORD_BOUNDS.minX + 1.2, Math.min(FORD_BOUNDS.maxX - 1.2, wx));
      }
      s.worldX = wx;
      s.worldZ = wz;
      s.offsetX = wx - unit.x;
      s.offsetZ = wz - unit.z;
      s.coverQuality = 'open';
    }
    return;
  }

  const spots = getCoverPreviewSpots(state, unit.x, unit.z, unit.hullYaw, aliveIndices.length);
  for (let k = 0; k < aliveIndices.length; k++) {
    const s = unit.soldiers[aliveIndices[k]];
    const sp = spots[k] || { x: unit.x, z: unit.z, coverQuality: 'open' };
    s.worldX = sp.x;
    s.worldZ = sp.z;
    s.offsetX = sp.x - unit.x;
    s.offsetZ = sp.z - unit.z;
    s.coverQuality = sp.coverQuality;
  }
}

function evaluateUnitCover(state, unit) {
  if (unit.garrisonBuildingId) {
    const b = state.buildings.find((item) => item.id === unit.garrisonBuildingId);
    if (b && b.state !== 'rubbled') {
      unit.cover = b.cover;
      unit.coverQuality = 'high';
      return;
    }
  }

  const terr = getTerrainTypeAt(unit.x, unit.z);
  let cov = TERRAIN_COVER[terr] ?? 0.12;

  if (!unit.isVehicle) {
    // Check nearby cover props, craters, or rubbled buildings
    for (let i = 0; i < state.props.length; i++) {
      const p = state.props[i];
      if (dist2D(unit.x, unit.z, p.x, p.z) <= p.radius + 4.5) {
        if (p.cover > cov) cov = p.cover;
      }
    }
    for (let i = 0; i < state.craters.length; i++) {
      const c = state.craters[i];
      if (dist2D(unit.x, unit.z, c.x, c.z) <= c.radius + 2.5) {
        if (c.cover > cov) cov = c.cover;
      }
    }
    for (let i = 0; i < state.buildings.length; i++) {
      const b = state.buildings[i];
      if (b.state === 'rubbled' && isInsideBuilding(b, unit.x, unit.z, 3.0)) {
        cov = Math.max(cov, 0.58);
      } else if (b.passable && isInsideBuilding(b, unit.x, unit.z, 2.0)) {
        cov = Math.max(cov, b.cover);
      }
    }
    if (unit.pose === 'prone') cov = Math.min(0.88, cov + 0.18);
    else if (unit.pose === 'crouched') cov = Math.min(0.85, cov + 0.08);
  } else {
    // Vehicles benefit moderately from hull-down ridge crests & urban walls
    cov = Math.min(0.45, cov * 0.6);
  }

  unit.cover = cov;
  unit.coverQuality = cov >= 0.52 ? 'high' : cov >= 0.22 ? 'medium' : 'open';
}

function getDefaultDeploySlot(faction, def, slotIdx) {
  const isSouth = faction === 'orelia';
  const zFront = isSouth ? 222 : -222;
  const zRear = isSouth ? 248 : -248;
  const facingYaw = isSouth ? Math.PI : 0; // Orelia faces North (-Z -> pi), Severia faces South (+Z -> 0)

  // Tactical combined-arms preset slots across Central Highway, Silo/Ridge Overwatch, and West Ford Flank
  const oreliaSlots = [
    { x: -16, z: zFront + 12 }, // Command behind main highway spearhead
    { x: -24, z: zFront },      // Rifle 1 center-west highway
    { x: 18, z: zFront },       // Breach / Rifle 2 center-east highway
    { x: 136, z: zFront + 4 },  // ATGM aligned to rush Riverside Grain Silo
    { x: 6, z: zRear - 8 },     // BTR-V4 on paved south highway
    { x: -6, z: zRear },        // O-72M MBT on paved south highway
    { x: -298, z: zFront + 6 }, // Flank unit near SW Birch trail -> Western Ford
    { x: 68, z: zFront + 8 },
    { x: -84, z: zFront + 8 },
    { x: 185, z: zRear }
  ];

  const severiaSlots = [
    { x: -18, z: zFront - 12 }, // Command behind north highway spearhead
    { x: -22, z: zFront },      // Rifle 1 north highway
    { x: -78, z: zFront + 2 },  // Breach aligned with Town Square Flats
    { x: 48, z: zFront + 2 },   // ATGM aligned with Riverfront Block / NE Ridge
    { x: -308, z: zFront - 4 }, // BMP-9 Amphibious IFV poised on Western Ford flank trail!
    { x: 4, z: zRear },         // T-88B Heavy MBT on north paved highway
    { x: 245, z: zFront - 6 },  // NE Pine Ridge flank slot
    { x: -155, z: zFront },
    { x: 96, z: zRear },
    { x: -245, z: zRear }
  ];

  const table = isSouth ? oreliaSlots : severiaSlots;

  // Smart archetype matching first so tanks/BTRs start on roads & BMPs/ATGMs start on prime axes
  let preferred;
  if (def.modelKey === 'tank') {
    preferred = { x: isSouth ? -5 : 5, z: zRear };
  } else if (def.modelKey === 'btr') {
    preferred = { x: isSouth ? 7 : -7, z: zRear - (isSouth ? 12 : -12) };
  } else if (def.modelKey === 'ifv') {
    preferred = isSouth ? { x: -308, z: zFront + 10 } : { x: -308, z: zFront - 10 };
  } else if (def.modelKey === 'officer_drone') {
    preferred = { x: -16 + (slotIdx % 2) * 10, z: isSouth ? zFront + 14 : zFront - 14 };
  } else if (def.modelKey === 'atgm') {
    preferred = isSouth ? { x: 138, z: zFront + 2 } : { x: -62, z: zFront + 2 };
  } else if (def.modelKey === 'breach') {
    preferred = isSouth ? { x: 18, z: zFront } : { x: -84, z: zFront };
  } else {
    preferred = table[slotIdx % table.length];
  }

  // Offset duplicates deterministically so two tanks or three rifle squads never overlap
  const offsetRing = Math.floor(slotIdx / 2);
  const lateralJitter = ((slotIdx % 5) - 2) * 11;
  const x = preferred.x + (slotIdx > 5 ? lateralJitter : (slotIdx % 2 === 0 ? 0 : 14) * (offsetRing > 0 ? 1 : 0));
  const z = preferred.z + (isSouth ? 1 : -1) * (slotIdx > 6 ? 12 : 0);
  const clamped = clampToSetupZone(faction, x, z);
  return { x: clamped.x, z: clamped.z, facingYaw };
}

function createUnitInstance(state, faction, def, seqNum, slotIdx) {
  const slot = getDefaultDeploySlot(faction, def, slotIdx);
  // Nudge slightly if another same-faction unit is already within 7m
  let ux = slot.x;
  let uz = slot.z;
  for (let tries = 0; tries < 8; tries++) {
    const clash = state.units.find(
      (u) => u.faction === faction && dist2D(u.x, u.z, ux, uz) < 8.5
    );
    if (!clash) break;
    const shift = (tries + 1) * 11 * (tries % 2 === 0 ? 1 : -1);
    const nudged = clampToSetupZone(faction, slot.x + shift, slot.z + (faction === 'orelia' ? 6 : -6) * (tries >> 1));
    ux = nudged.x;
    uz = nudged.z;
  }

  const soldiers = [];
  if (!def.isVehicle) {
    for (let i = 0; i < def.squadSize; i++) {
      soldiers.push({
        id: `${faction}_${seqNum}_s${i + 1}`,
        index: i,
        role: def.roles?.[i] || 'rifle',
        alive: true,
        injured: false,
        hp: 100,
        worldX: ux,
        worldZ: uz,
        offsetX: 0,
        offsetZ: 0,
        coverQuality: 'open'
      });
    }
  }

  const maxHp = def.isVehicle ? def.maxHp : def.squadSize * 100;
  const unit = {
    id: `${faction}_${seqNum}`,
    typeId: def.id,
    faction,
    name: def.name,
    shortName: def.shortName,
    role: def.role,
    category: def.category,
    isVehicle: Boolean(def.isVehicle),
    modelKey: def.modelKey,
    mobility: def.mobility,
    cost: def.cost,
    x: ux,
    y: getElevationAt(ux, uz),
    z: uz,
    vx: 0,
    vz: 0,
    speed: 0,
    hullYaw: slot.facingYaw,
    turretYaw: slot.facingYaw,
    targetFacingYaw: slot.facingYaw,
    order: 'IDLE',
    orderType: 'HOLD',
    waypoints: [],
    targetUnitId: null,
    autoTargetId: null,
    holdFire: false,
    garrisonBuildingId: null,
    garrisonedBuildingId: null,
    pose: def.modelKey === 'atgm' ? 'atgm' : 'standing',
    alive: true,
    hp: maxHp,
    maxHp,
    soldiers,
    aliveCount: def.isVehicle ? 1 : def.squadSize,
    maxCount: def.isVehicle ? 1 : def.squadSize,
    morale: def.baseMorale,
    baseMorale: def.baseMorale,
    moraleState: 'Stable',
    suppression: 0,
    stamina: 100,
    staminaState: 'Rested',
    permanentlyFatigued: false,
    inOfficerAura: false,
    isOfficer: Boolean(def.isOfficer),
    commandRadius: def.commandRadius || 0,
    hasReconDrone: Boolean(def.hasReconDrone),
    sightRange: def.sightRange || 190,
    cover: 0.12,
    coverQuality: 'open',
    armor: def.armor ? { ...def.armor } : { front: 0, side: 0, rear: 0 },
    armorFront: def.armor ? def.armor.front : 0,
    armorSide: def.armor ? def.armor.side : 0,
    armorRear: def.armor ? def.armor.rear : 0,
    eraBlocks: def.eraBlocks || 0,
    maxEraBlocks: def.eraBlocks || 0,
    ammo: def.maxAmmo,
    maxAmmo: def.maxAmmo,
    ammoState: 'Green',
    atgmAmmo: def.atgmAmmo || 0,
    maxAtgmAmmo: def.atgmAmmo || 0,
    breachCharges: def.breachCharges || 0,
    smokeCharges: def.smokeCharges || 0,
    weaponCooldown: 0,
    atgmCooldown: 0,
    smokeCooldown: 0,
    firingRevealTicks: 0,
    berserkTicks: 0,
    spottedByOrelia: faction === 'orelia',
    spottedBySeveria: faction === 'severia',
    lastKnownPos: {
      orelia: faction === 'orelia' ? { x: ux, z: uz, tick: 0 } : null,
      severia: faction === 'severia' ? { x: ux, z: uz, tick: 0 } : null
    }
  };

  updateSoldierPositions(state, unit);
  evaluateUnitCover(state, unit);
  return unit;
}

export function applyLoadoutToFaction(state, faction, typeIds, budget = state.budget || 1200) {
  if (state.phase !== 'deploy') return state;
  if (faction !== 'orelia' && faction !== 'severia') return state;

  // Clear any garrison refs from old units of this faction
  const oldIds = new Set(state.units.filter((u) => u.faction === faction).map((u) => u.id));
  for (const b of state.buildings) {
    b.garrisonIds = b.garrisonIds.filter((id) => !oldIds.has(id));
  }
  state.units = state.units.filter((u) => u.faction !== faction);

  let spent = 0;
  let heCharges = 0;
  let smokeCharges = 0;
  const acceptedLoadout = [];
  let seqNum = 1;
  let slotIdx = 0;

  for (const typeId of typeIds || []) {
    const def = getUnitDefinition(typeId);
    if (!def || def.faction !== faction) continue;
    if (spent + def.cost > budget) continue;

    spent += def.cost;
    acceptedLoadout.push(def.id);

    if (def.category === 'support') {
      if (def.supportKind === 'he') heCharges += def.charges || 2;
      else if (def.supportKind === 'smoke') smokeCharges += def.charges || 3;
    } else {
      const unit = createUnitInstance(state, faction, def, seqNum++, slotIdx++);
      state.units.push(unit);
    }
  }

  const fState = state.factions[faction];
  fState.budget = budget;
  fState.spentPoints = spent;
  fState.loadout = acceptedLoadout;
  fState.offmap = {
    he: heCharges,
    smoke: smokeCharges,
    heCooldown: 0,
    smokeCooldown: 0
  };
  if (!state.offmap) state.offmap = {};
  state.offmap[faction] = fState.offmap;
  state.support = state.offmap;

  const myUnits = state.units.filter((u) => u.faction === faction);
  let soldiersInitial = 0;
  let vehiclesInitial = 0;
  for (const u of myUnits) {
    if (u.isVehicle) vehiclesInitial += 1;
    else soldiersInitial += u.maxCount;
  }
  fState.stats.soldiersInitial = soldiersInitial;
  fState.stats.vehiclesInitial = vehiclesInitial;

  refreshOfficerAuras(state);
  refreshSpotting(state);
  return state;
}

export function createGameState(opts = {}) {
  const {
    seed = 2026,
    playerFaction = 'orelia',
    budget = 1200,
    oreliaLoadout = PRESET_LOADOUTS.orelia,
    severiaLoadout = PRESET_LOADOUTS.severia,
    autoStartBattle = false
  } = opts;

  const mapObjs = createInitialMapObjects();

  const state = {
    version: 1,
    mapId: 'map01',
    mapName: 'Siversk Steel Bridge',
    seed: seed >>> 0,
    rngState: (seed >>> 0) || 2026,
    tick: 0,
    timeSec: 0,
    timeRemainingSec: MAX_BATTLE_TICKS / SIM_TICK_RATE,
    maxTicks: MAX_BATTLE_TICKS,
    phase: 'deploy',
    done: false,
    winner: null,
    winReason: null,
    playerFaction,
    budget,
    nextEntityId: 1,
    scores: { orelia: 0, severia: 0 },
    offmap: {},
    support: {},
    stats: {
      oreliaCasualties: 0,
      severiaCasualties: 0,
      oreliaArmorLost: 0,
      severiaArmorLost: 0,
      explosions: 0
    },
    factions: {
      orelia: {
        id: 'orelia',
        name: 'Republic of Orelia',
        shortName: 'OTF',
        budget,
        spentPoints: 0,
        loadout: [],
        offmap: { he: 0, smoke: 0, heCooldown: 0, smokeCooldown: 0 },
        score: 0,
        tickets: 500,
        vlsHeld: 0,
        avgMorale: 80,
        routed: false,
        stats: {
          soldiersInitial: 0,
          soldiersLost: 0,
          vehiclesInitial: 0,
          vehiclesLost: 0,
          killsInfantry: 0,
          killsVehicles: 0,
          shotsFired: 0,
          explosionsCaused: 0
        }
      },
      severia: {
        id: 'severia',
        name: 'Severian Federation',
        shortName: 'SGA',
        budget,
        spentPoints: 0,
        loadout: [],
        offmap: { he: 0, smoke: 0, heCooldown: 0, smokeCooldown: 0 },
        score: 0,
        tickets: 500,
        vlsHeld: 0,
        avgMorale: 78,
        routed: false,
        stats: {
          soldiersInitial: 0,
          soldiersLost: 0,
          vehiclesInitial: 0,
          vehiclesLost: 0,
          killsInfantry: 0,
          killsVehicles: 0,
          shotsFired: 0,
          explosionsCaused: 0
        }
      }
    },
    vls: mapObjs.vls,
    buildings: mapObjs.buildings,
    forests: mapObjs.forests,
    props: mapObjs.props,
    units: [],
    projectiles: [],
    pendingStrikes: [],
    smokes: [],
    craters: [],
    events: []
  };

  applyLoadoutToFaction(state, 'orelia', oreliaLoadout, budget);
  applyLoadoutToFaction(state, 'severia', severiaLoadout, budget);

  if (autoStartBattle) {
    state.phase = 'battle';
  }

  return state;
}

// Smart cross-river route builder: NEVER lets any unit walk directly across deep river water!
function buildTacticalWaypoints(unit, destX, destZ, orderType, facingYaw, buildingId = null) {
  const clamped = clampToMap(destX, destZ, 6);
  let tx = clamped.x;
  let tz = clamped.z;

  // If destination itself is inside deep water, pull back onto nearest bank or crossing
  if (isWaterAt(tx, tz)) {
    if (Math.abs(tx - BRIDGE_BOUNDS.centerX) < 55) {
      tx = Math.max(-6, Math.min(6, tx));
    } else if (
      (normalizeMobilityType(unit) === 'infantry' || normalizeMobilityType(unit) === 'amphibious') &&
      Math.abs(tx - FORD_BOUNDS.centerX) < 65
    ) {
      tx = Math.max(FORD_BOUNDS.minX + 3, Math.min(FORD_BOUNDS.maxX - 3, tx));
    } else {
      const zc = getRiverZCenter(tx);
      const hw = getRiverHalfWidth(tx) + 8;
      tz = tz >= zc ? zc + hw : zc - hw;
    }
  }

  const mob = normalizeMobilityType(unit);
  const canUseFord = mob === 'infantry' || mob === 'amphibious';

  const uRiverCenter = getRiverZCenter(unit.x);
  const tRiverCenter = getRiverZCenter(tx);
  const uSide = unit.z < uRiverCenter ? -1 : 1; // -1 = North, +1 = South
  const tSide = tz < tRiverCenter ? -1 : 1;

  const uInCrossing = isOnBridge(unit.x, unit.z) || (canUseFord && isOnFord(unit.x, unit.z));
  const tInCrossing = isOnBridge(tx, tz) || (canUseFord && isOnFord(tx, tz));

  // Check if direct line crosses river water outside valid crossing
  let needsCrossing = uSide !== tSide;
  if (!needsCrossing && !uInCrossing) {
    // Also check midpoint for S-curve river bend
    const mx = (unit.x + tx) * 0.5;
    const mz = (unit.z + tz) * 0.5;
    if (isWaterAt(mx, mz)) needsCrossing = true;
  }

  const finalYaw =
    typeof facingYaw === 'number' && Number.isFinite(facingYaw)
      ? normalizeAngle(facingYaw)
      : Math.atan2(tx - unit.x, tz - unit.z);

  if (!needsCrossing) {
    // If already mid-bridge or mid-ford and moving onto a bank, exit straight off the end first!
    if (isOnBridge(unit.x, unit.z) && !isOnBridge(tx, tz)) {
      const exitZ = tz < 0 ? BRIDGE_BOUNDS.northEntryZ : BRIDGE_BOUNDS.southEntryZ;
      const laneX = Math.max(-3.0, Math.min(3.0, unit.x));
      return [
        { x: laneX, z: exitZ, orderType, facingYaw: null, buildingId: null },
        { x: tx, z: tz, orderType, facingYaw: finalYaw, buildingId }
      ];
    }
    if (isOnFord(unit.x, unit.z) && !isOnFord(tx, tz)) {
      const exitZ = tz < 0 ? FORD_BOUNDS.northEntryZ : FORD_BOUNDS.southEntryZ;
      return [
        { x: FORD_BOUNDS.centerX, z: exitZ, orderType, facingYaw: null, buildingId: null },
        { x: tx, z: tz, orderType, facingYaw: finalYaw, buildingId }
      ];
    }
    return [{ x: tx, z: tz, orderType, facingYaw: finalYaw, buildingId }];
  }

  // Evaluate Central Bridge vs Western Ford
  // Keep vehicle lane strictly inside [-2.6, +2.6] so armor rolls cleanly between bridge shoulder wrecks!
  const idHash = unit.id.charCodeAt(unit.id.length - 1) || 0;
  const bridgeLaneX = unit.isVehicle
    ? ((idHash % 3) - 1) * 1.8
    : ((idHash % 5) - 2) * 1.6;

  const bEntryZ = uSide < 0 ? BRIDGE_BOUNDS.northEntryZ : BRIDGE_BOUNDS.southEntryZ;
  const bExitZ = tSide < 0 ? BRIDGE_BOUNDS.northEntryZ : BRIDGE_BOUNDS.southEntryZ;
  const bridgeCost =
    dist2D(unit.x, unit.z, bridgeLaneX, bEntryZ) +
    Math.abs(bExitZ - bEntryZ) +
    dist2D(bridgeLaneX, bExitZ, tx, tz);

  let chosenEntry = { x: bridgeLaneX, z: bEntryZ };
  let chosenExit = { x: bridgeLaneX, z: bExitZ };

  if (canUseFord) {
    const fordLaneX = FORD_BOUNDS.centerX + ((idHash % 5) - 2) * 2.2;
    const fEntryZ = uSide < 0 ? FORD_BOUNDS.northEntryZ : FORD_BOUNDS.southEntryZ;
    const fExitZ = tSide < 0 ? FORD_BOUNDS.northEntryZ : FORD_BOUNDS.southEntryZ;
    const fordCost =
      dist2D(unit.x, unit.z, fordLaneX, fEntryZ) +
      Math.abs(fExitZ - fEntryZ) * 1.25 +
      dist2D(fordLaneX, fExitZ, tx, tz);

    if (fordCost < bridgeCost) {
      chosenEntry = { x: fordLaneX, z: fEntryZ };
      chosenExit = { x: fordLaneX, z: fExitZ };
    }
  }

  const wps = [];
  // Only add entry waypoint if not already on the crossing span
  if (!uInCrossing) {
    wps.push({ x: chosenEntry.x, z: chosenEntry.z, orderType, facingYaw: null, buildingId: null });
  }
  if (!tInCrossing) {
    wps.push({ x: chosenExit.x, z: chosenExit.z, orderType, facingYaw: null, buildingId: null });
  }
  wps.push({ x: tx, z: tz, orderType, facingYaw: finalYaw, buildingId });
  return wps;
}

function ungarrisonUnit(state, unit) {
  if (!unit.garrisonBuildingId) return;
  const b = state.buildings.find((item) => item.id === unit.garrisonBuildingId);
  if (b) {
    b.garrisonIds = b.garrisonIds.filter((id) => id !== unit.id);
    const pushed = pushOutOfBuilding(b, unit.x, unit.z, 2.8);
    unit.x = pushed.x;
    unit.z = pushed.z;
    unit.y = getElevationAt(unit.x, unit.z);
  }
  unit.garrisonBuildingId = null;
}

function processCommands(state, commands) {
  if (!Array.isArray(commands) || commands.length === 0) return;

  for (let c = 0; c < commands.length; c++) {
    const cmdObj = commands[c];
    if (!cmdObj || typeof cmdObj !== 'object') continue;
    const kind = cmdObj.cmd;

    if (kind === 'START_BATTLE') {
      if (state.phase === 'deploy') {
        state.phase = 'battle';
      }
      continue;
    }

    if (kind === 'DEPLOY_PLACE') {
      if (state.phase !== 'deploy') continue;
      const unit = state.units.find(
        (u) => u.id === cmdObj.unitId && (!cmdObj.faction || u.faction === cmdObj.faction)
      );
      if (!unit) continue;
      const clamped = clampToSetupZone(unit.faction, Number(cmdObj.x) || 0, Number(cmdObj.z) || 0);
      if (!isWaterAt(clamped.x, clamped.z)) {
        unit.x = clamped.x;
        unit.z = clamped.z;
        unit.y = getElevationAt(unit.x, unit.z);
        if (typeof cmdObj.facingYaw === 'number' && Number.isFinite(cmdObj.facingYaw)) {
          unit.hullYaw = normalizeAngle(cmdObj.facingYaw);
          unit.turretYaw = unit.hullYaw;
          unit.targetFacingYaw = unit.hullYaw;
        }
        updateSoldierPositions(state, unit);
        evaluateUnitCover(state, unit);
      }
      continue;
    }

    if (kind === 'SET_HOLD_FIRE') {
      const ids = new Set(cmdObj.unitIds || []);
      for (const u of state.units) {
        if (!u.alive || !ids.has(u.id)) continue;
        if (cmdObj.faction && u.faction !== cmdObj.faction) continue;
        u.holdFire = Boolean(cmdObj.holdFire);
      }
      continue;
    }

    if (kind === 'POP_UNIT_SMOKE') {
      const ids = new Set(cmdObj.unitIds || []);
      for (const u of state.units) {
        if (!u.alive || !ids.has(u.id)) continue;
        if (cmdObj.faction && u.faction !== cmdObj.faction) continue;
        if (u.smokeCharges <= 0 || u.smokeCooldown > 0) continue;

        u.smokeCharges -= 1;
        u.smokeCooldown = 8.0;

        let sx = typeof cmdObj.x === 'number' && Number.isFinite(cmdObj.x) ? cmdObj.x : u.x + Math.sin(u.hullYaw) * 18;
        let sz = typeof cmdObj.z === 'number' && Number.isFinite(cmdObj.z) ? cmdObj.z : u.z + Math.cos(u.hullYaw) * 18;
        const d = dist2D(u.x, u.z, sx, sz);
        const maxThrow = u.isVehicle ? 46 : 30;
        if (d > maxThrow) {
          const ratio = maxThrow / d;
          sx = u.x + (sx - u.x) * ratio;
          sz = u.z + (sz - u.z) * ratio;
        }
        const cPos = clampToMap(sx, sz, 4);
        spawnSmokeCloud(state, u.faction, cPos.x, cPos.z, u.isVehicle ? 18 : 14, 24);
      }
      continue;
    }

    if (kind === 'CALL_OFFMAP') {
      const faction = cmdObj.faction;
      if (faction !== 'orelia' && faction !== 'severia') continue;
      const fState = state.factions[faction];
      const strikeKind = cmdObj.strikeKind === 'smoke' ? 'smoke' : 'he';
      if (strikeKind === 'he') {
        if (fState.offmap.he <= 0 || fState.offmap.heCooldown > 0) continue;
        fState.offmap.he -= 1;
        fState.offmap.heCooldown = 6.0;
      } else {
        if (fState.offmap.smoke <= 0 || fState.offmap.smokeCooldown > 0) continue;
        fState.offmap.smoke -= 1;
        fState.offmap.smokeCooldown = 4.0;
      }

      const pos = clampToMap(Number(cmdObj.x) || 0, Number(cmdObj.z) || 0, 8);
      const caliberMm = faction === 'severia' ? 120 : 82;
      const delaySec = strikeKind === 'smoke' ? 3.0 : caliberMm === 120 ? 4.2 : 3.4;
      const shellsCount = strikeKind === 'smoke' ? 4 : caliberMm === 120 ? 4 : 5;

      state.pendingStrikes.push({
        id: `strike_${state.nextEntityId++}`,
        faction,
        strikeKind,
        caliberMm,
        x: pos.x,
        z: pos.z,
        radius: strikeKind === 'smoke' ? 22 : caliberMm === 120 ? 22 : 15,
        shellsLeft: shellsCount,
        nextShellTick: state.tick + Math.round(delaySec * SIM_TICK_RATE)
      });

      state.events.push({
        type: 'OFFMAP_CALLED',
        faction,
        strikeKind,
        caliberMm,
        x: pos.x,
        y: getElevationAt(pos.x, pos.z),
        z: pos.z,
        impactDelaySec: delaySec
      });
      continue;
    }

    if (kind === 'ORDER_UNITS') {
      const ids = Array.isArray(cmdObj.unitIds) ? cmdObj.unitIds : [];
      const orderType = cmdObj.orderType || 'MOVE';
      const targetUnit = cmdObj.targetUnitId
        ? state.units.find((u) => u.id === cmdObj.targetUnitId && u.alive)
        : null;

      // Check if clicking near a garrisonable building
      const baseX = Number.isFinite(Number(cmdObj.x))
        ? Number(cmdObj.x)
        : targetUnit
          ? targetUnit.x
          : 0;
      const baseZ = Number.isFinite(Number(cmdObj.z))
        ? Number(cmdObj.z)
        : targetUnit
          ? targetUnit.z
          : 0;

      let clickedBuilding = null;
      for (const b of state.buildings) {
        if (b.garrisonable && b.state !== 'rubbled' && isInsideBuilding(b, baseX, baseZ, 3.5)) {
          clickedBuilding = b;
          break;
        }
      }

      const selected = state.units.filter(
        (u) =>
          u.alive &&
          ids.includes(u.id) &&
          (!cmdObj.faction || u.faction === cmdObj.faction) &&
          u.moraleState !== 'Routed' &&
          u.moraleState !== 'Panicked'
      );
      if (selected.length === 0) continue;

      // Formation spread across multiple ordered units
      const avgX = selected.reduce((acc, u) => acc + u.x, 0) / selected.length;
      const avgZ = selected.reduce((acc, u) => acc + u.z, 0) / selected.length;
      const moveHeading =
        typeof cmdObj.facingYaw === 'number' && Number.isFinite(cmdObj.facingYaw)
          ? normalizeAngle(cmdObj.facingYaw)
          : Math.atan2(baseX - avgX, baseZ - avgZ);
      const rightX = Math.cos(moveHeading);
      const rightZ = -Math.sin(moveHeading);

      for (let i = 0; i < selected.length; i++) {
        const u = selected[i];

        // During deploy phase, right-click move inside setup zone repositions immediately!
        if (state.phase === 'deploy') {
          const offset = (i - (selected.length - 1) * 0.5) * 11;
          const clamped = clampToSetupZone(u.faction, baseX + rightX * offset, baseZ + rightZ * offset);
          if (!isWaterAt(clamped.x, clamped.z)) {
            u.x = clamped.x;
            u.z = clamped.z;
            u.y = getElevationAt(u.x, u.z);
            u.hullYaw = moveHeading;
            u.turretYaw = moveHeading;
            u.targetFacingYaw = moveHeading;
            updateSoldierPositions(state, u);
            evaluateUnitCover(state, u);
          }
          continue;
        }

        let effectiveOrder = orderType;
        let destX = baseX;
        let destZ = baseZ;
        let bldgId = null;

        if (effectiveOrder === 'FALLBACK') {
          effectiveOrder = u.isVehicle ? 'REVERSE' : 'FALLBACK';
          // If no explicit fallback coordinate far behind, retreat 55m toward friendly home edge
          if (!Number.isFinite(Number(cmdObj.x)) || dist2D(u.x, u.z, baseX, baseZ) < 6) {
            const homeDirZ = u.faction === 'orelia' ? 1 : -1;
            destX = u.x;
            destZ = u.z + homeDirZ * 55;
          }
        }

        if (
          !u.isVehicle &&
          (effectiveOrder === 'GARRISON' ||
            (clickedBuilding && (effectiveOrder === 'MOVE' || effectiveOrder === 'FAST_MOVE')))
        ) {
          const bTarget =
            clickedBuilding ||
            state.buildings.find(
              (b) => b.garrisonable && b.state !== 'rubbled' && dist2D(b.x, b.z, destX, destZ) < 28
            );
          if (bTarget) {
            effectiveOrder = 'GARRISON';
            bldgId = bTarget.id;
            destX = bTarget.x;
            destZ = bTarget.z;
          }
        } else {
          const spread = (i - (selected.length - 1) * 0.5) * (u.isVehicle ? 13 : 9.5);
          destX = baseX + rightX * spread;
          destZ = baseZ + rightZ * spread;
        }

        if (u.garrisonBuildingId && u.garrisonBuildingId !== bldgId) {
          ungarrisonUnit(state, u);
        }

        if (targetUnit && targetUnit.faction !== u.faction) {
          u.targetUnitId = targetUnit.id;
          u.holdFire = false;
          // If pure right-click attack on enemy within weapon range, engage without running onto their lap unless ASSAULT
          if (effectiveOrder === 'MOVE' && dist2D(u.x, u.z, targetUnit.x, targetUnit.z) <= getMaxWeaponRange(u) * 0.88) {
            u.order = 'IDLE';
            u.waypoints = [];
            continue;
          }
        } else if (!cmdObj.queue) {
          u.targetUnitId = null;
        }

        if (effectiveOrder === 'ASSAULT' || effectiveOrder === 'ATTACK_MOVE') {
          u.holdFire = false;
        }

        const newWps = buildTacticalWaypoints(
          u,
          destX,
          destZ,
          effectiveOrder,
          cmdObj.facingYaw,
          bldgId
        );

        if (cmdObj.queue && u.waypoints.length > 0) {
          u.waypoints.push(...newWps);
        } else {
          u.waypoints = newWps;
          u.order = effectiveOrder;
        }
      }
    }
  }
}

function getMaxWeaponRange(unit) {
  const def = getUnitDefinition(unit.typeId);
  if (!def) return 160;
  if (unit.atgmAmmo > 0 && def.atgmRange) return def.atgmRange;
  if (def.isVehicle) return def.mainRange || 240;
  return def.rifleRange || 175;
}

function spawnSmokeCloud(state, faction, x, z, radius = 18, durationSec = 26) {
  const smokeId = `smoke_${state.nextEntityId++}`;
  const ttl = Math.round(durationSec * SIM_TICK_RATE);
  state.smokes.push({
    id: smokeId,
    faction,
    x,
    z,
    radius: radius * 0.45,
    maxRadius: radius,
    ttl,
    maxTtl: ttl,
    density: 1.0
  });
  state.events.push({
    type: 'SMOKE_POP',
    smokeId,
    faction,
    x,
    y: getElevationAt(x, z),
    z,
    radius,
    durationSec
  });
}

function refreshOfficerAuras(state) {
  const officers = state.units.filter((u) => u.alive && u.isOfficer);
  for (const u of state.units) {
    if (!u.alive) {
      u.inOfficerAura = false;
      continue;
    }
    let linked = false;
    for (const off of officers) {
      if (off.faction === u.faction && dist2D(u.x, u.z, off.x, off.z) <= off.commandRadius) {
        linked = true;
        break;
      }
    }
    u.inOfficerAura = linked;
  }
}

function hasLineOfSight(state, viewer, target) {
  const dist = dist2D(viewer.x, viewer.z, target.x, target.z);
  let maxSight = viewer.sightRange || 190;
  if (viewer.garrisonBuildingId) maxSight += 35;

  // Concealment modifier for target in forest / buildings / stealthy ATGM
  const def = getUnitDefinition(target.typeId);
  let conceal = def?.stealth || 0.1;
  const tTerr = getTerrainTypeAt(target.x, target.z);
  if (tTerr === 'forest') conceal += 0.34;
  if (target.garrisonBuildingId) conceal += 0.28;
  if (target.speed > 1.2) conceal *= 0.45;
  if (target.firingRevealTicks > 0) conceal *= 0.15;
  if (viewer.hasReconDrone) conceal *= 0.35; // Recon Quad-Drone spots through light cover!

  const effectiveSight = maxSight * (1 - Math.min(0.68, conceal));
  if (dist > effectiveSight) return false;
  if (dist < 18) return true;

  // Smoke clouds block LOS cleanly across the bridge/approaches
  for (let i = 0; i < state.smokes.length; i++) {
    const sm = state.smokes[i];
    if (sm.density < 0.25) continue;
    const r = sm.radius * 0.92;
    if (segmentCircleDistSq(viewer.x, viewer.z, target.x, target.z, sm.x, sm.z) <= r * r) {
      return false;
    }
  }

  // Multi-story intact/cutaway buildings block LOS unless viewer or target is inside that building or elevated above it
  const viewerElev = viewer.y + (viewer.garrisonBuildingId ? 8.5 : 2.2);
  const targetElev = target.y + (target.garrisonBuildingId ? 8.5 : 2.0);
  const maxEndpointY = Math.max(viewerElev, targetElev);

  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.passable || b.state === 'rubbled') continue;
    if (viewer.garrisonBuildingId === b.id || target.garrisonBuildingId === b.id) continue;
    if (b.height + getElevationAt(b.x, b.z) < maxEndpointY - 2.0) continue;
    if (segmentIntersectsBox2D(viewer.x, viewer.z, target.x, target.z, b)) {
      return false;
    }
  }

  return true;
}

function refreshSpotting(state) {
  const oreliaUnits = [];
  const severiaUnits = [];
  for (const u of state.units) {
    if (!u.alive) continue;
    if (u.faction === 'orelia') {
      u.spottedByOrelia = true;
      u.spottedBySeveria = false;
      oreliaUnits.push(u);
    } else {
      u.spottedBySeveria = true;
      u.spottedByOrelia = false;
      severiaUnits.push(u);
    }
  }

  for (const target of severiaUnits) {
    for (const viewer of oreliaUnits) {
      if (hasLineOfSight(state, viewer, target)) {
        target.spottedByOrelia = true;
        target.lastKnownPos.orelia = { x: target.x, z: target.z, tick: state.tick };
        break;
      }
    }
  }

  for (const target of oreliaUnits) {
    for (const viewer of severiaUnits) {
      if (hasLineOfSight(state, viewer, target)) {
        target.spottedBySeveria = true;
        target.lastKnownPos.severia = { x: target.x, z: target.z, tick: state.tick };
        break;
      }
    }
  }
}

function updateMoraleAndStamina(state, unit) {
  // Decay firing reveal & cooldowns
  if (unit.firingRevealTicks > 0) unit.firingRevealTicks -= 1;
  if (unit.weaponCooldown > 0) unit.weaponCooldown = Math.max(0, unit.weaponCooldown - SIM_DT);
  if (unit.atgmCooldown > 0) unit.atgmCooldown = Math.max(0, unit.atgmCooldown - SIM_DT);
  if (unit.smokeCooldown > 0) unit.smokeCooldown = Math.max(0, unit.smokeCooldown - SIM_DT);

  const auraMult = unit.inOfficerAura ? 1.35 : 1.0;
  const coverCalm = 1.0 + unit.cover * 0.45;

  // Home-Soil Grit trait for Orelia inside friendly VLs (+12% rout resistance / calm)
  let factionBonus = 1.0;
  if (unit.faction === 'orelia' && (unit.garrisonBuildingId || unit.cover >= 0.45)) {
    for (const vl of state.vls) {
      if (vl.owner === 'orelia' && dist2D(unit.x, unit.z, vl.x, vl.z) <= vl.radius + 10) {
        factionBonus = 1.15;
        break;
      }
    }
  }

  // Suppression recovery
  const suppDecay = 5.4 * auraMult * coverCalm * SIM_DT;
  unit.suppression = Math.max(0, Math.min(100, unit.suppression - suppDecay));

  // Morale recovery toward dynamic ceiling (casualties lower morale ceiling slightly)
  const casualtyRatio = 1 - unit.aliveCount / Math.max(1, unit.maxCount);
  const targetMorale = Math.max(24, unit.baseMorale - casualtyRatio * 34 - unit.suppression * 0.42);
  if (unit.morale < targetMorale) {
    unit.morale = Math.min(targetMorale, unit.morale + 3.6 * auraMult * factionBonus * SIM_DT);
  } else if (unit.suppression > 35) {
    unit.morale = Math.max(0, unit.morale - (unit.suppression - 35) * 0.14 * SIM_DT);
  }

  const prevState = unit.moraleState;
  if (unit.berserkTicks > 0) {
    unit.berserkTicks -= 1;
    unit.moraleState = 'Berserk';
  } else if (unit.morale <= 14) {
    unit.moraleState = 'Routed';
  } else if (unit.morale <= 28 || unit.suppression >= 86) {
    unit.moraleState = 'Panicked';
  } else if (unit.suppression >= 58 || unit.morale <= 42) {
    unit.moraleState = 'Pinned';
  } else if (unit.suppression >= 30) {
    unit.moraleState = 'Cowering';
  } else {
    unit.moraleState = 'Stable';
  }

  // Rare Close Combat heroic Berserk surge when elite/breach troops take heavy fire at close range!
  if (
    prevState !== 'Berserk' &&
    (unit.moraleState === 'Pinned' || unit.moraleState === 'Panicked') &&
    !unit.isVehicle &&
    unit.baseMorale >= 82 &&
    nextRand(state) < 0.0025
  ) {
    unit.berserkTicks = SIM_TICK_RATE * 7;
    unit.moraleState = 'Berserk';
    unit.suppression = Math.min(unit.suppression, 25);
  }

  if (unit.moraleState !== prevState) {
    state.events.push({
      type: 'MORALE_CHANGE',
      unitId: unit.id,
      faction: unit.faction,
      prevState,
      moraleState: unit.moraleState,
      x: unit.x,
      y: unit.y,
      z: unit.z
    });

    // Routed or panicked squads abandon forward orders and retreat toward home setup edge
    if (unit.moraleState === 'Routed') {
      state.events.push({
        type: 'UNIT_ROUTED',
        unitId: unit.id,
        unitName: unit.shortName || unit.name,
        faction: unit.faction,
        x: unit.x,
        y: unit.y,
        z: unit.z
      });
    }
    if (unit.moraleState === 'Routed' || unit.moraleState === 'Panicked') {
      if (unit.garrisonBuildingId && unit.moraleState === 'Routed') {
        ungarrisonUnit(state, unit);
      }
      if (!unit.garrisonBuildingId) {
        const homeZ = unit.faction === 'orelia' ? Math.min(295, unit.z + 65) : Math.max(-295, unit.z - 65);
        unit.order = unit.isVehicle ? 'REVERSE' : 'FALLBACK';
        unit.waypoints = buildTacticalWaypoints(unit, unit.x, homeZ, unit.order, null, null);
      }
    }
  }

  // Stamina drain when sprinting/assaulting on foot, recovery when resting
  if (!unit.isVehicle) {
    const isSprinting =
      unit.speed > 0.5 && (unit.order === 'FAST_MOVE' || unit.order === 'ASSAULT' || unit.moraleState === 'Berserk');
    const terr = getTerrainTypeAt(unit.x, unit.z);
    const mudDrain = terr === 'mud_road' || terr === 'ford' || terr === 'forest' ? 1.35 : 1.0;

    if (isSprinting) {
      unit.stamina = Math.max(0, unit.stamina - 4.2 * mudDrain * SIM_DT);
      if (unit.stamina <= 10) unit.permanentlyFatigued = true;
    } else if (unit.speed > 0.4) {
      unit.stamina = Math.max(15, unit.stamina - 0.8 * SIM_DT);
    } else {
      const cap = unit.permanentlyFatigued ? 64 : 100;
      unit.stamina = Math.min(cap, unit.stamina + 4.8 * SIM_DT);
    }

    if (unit.permanentlyFatigued || unit.stamina < 28) {
      unit.staminaState = 'Fatigued';
    } else if (unit.stamina < 65) {
      unit.staminaState = 'Winded';
    } else {
      unit.staminaState = 'Rested';
    }
  }

  // Update ammo state badge
  const ammoRatio = unit.ammo / Math.max(1, unit.maxAmmo);
  unit.ammoState = ammoRatio <= 0.02 && unit.atgmAmmo <= 0 ? 'Dry' : ammoRatio < 0.28 ? 'Low' : 'Green';
}

function updateAmmoScavenging(state, unit) {
  if (!unit.alive || unit.ammo >= unit.maxAmmo * 0.72) return;
  if (state.tick % 15 !== 0) return; // Check twice per second

  // 1. Scavenge from nearby `crates` munitions props within 16m
  for (const p of state.props) {
    if (p.kind !== 'crates' || p.ammoRemaining <= 0) continue;
    if (dist2D(unit.x, unit.z, p.x, p.z) <= 16.5) {
      const need = unit.maxAmmo - unit.ammo;
      const take = Math.min(need, unit.isVehicle ? 10 : 32, p.ammoRemaining);
      if (take > 0) {
        unit.ammo += take;
        p.ammoRemaining -= take;
        if (unit.maxAtgmAmmo > 0 && unit.atgmAmmo < unit.maxAtgmAmmo && p.ammoRemaining >= 25) {
          unit.atgmAmmo += 1;
          p.ammoRemaining -= 25;
        }
        state.events.push({
          type: 'AMMO_SCAVENGED',
          unitId: unit.id,
          faction: unit.faction,
          source: 'crates',
          amount: take,
          x: unit.x,
          y: unit.y,
          z: unit.z
        });
        return;
      }
    }
  }

  // 2. Infantry scavenge magazines from adjacent fallen squads within 10m
  if (!unit.isVehicle) {
    for (const dead of state.units) {
      if (dead.alive || dead.isVehicle || dead.ammo <= 4) continue;
      if (dist2D(unit.x, unit.z, dead.x, dead.z) <= 10.5) {
        const take = Math.min(unit.maxAmmo - unit.ammo, 24, dead.ammo);
        unit.ammo += take;
        dead.ammo -= take;
        state.events.push({
          type: 'AMMO_SCAVENGED',
          unitId: unit.id,
          faction: unit.faction,
          source: 'fallen_squad',
          amount: take,
          x: unit.x,
          y: unit.y,
          z: unit.z
        });
        return;
      }
    }
  }
}

function updateUnitMovement(state, unit) {
  const def = getUnitDefinition(unit.typeId);
  if (!def) return;

  // Garrisoned infantry stay inside building until ordered out or building collapses
  if (unit.garrisonBuildingId) {
    const b = state.buildings.find((item) => item.id === unit.garrisonBuildingId);
    if (!b || b.state === 'rubbled') {
      ungarrisonUnit(state, unit);
    } else {
      unit.vx = 0;
      unit.vz = 0;
      unit.speed = 0;
      unit.x = b.x;
      unit.z = b.z;
      unit.y = getElevationAt(b.x, b.z) + Math.min(7.5, b.stories * 2.1);
      unit.pose = def.modelKey === 'atgm' ? 'atgm' : 'crouched';
      updateSoldierPositions(state, unit);
      evaluateUnitCover(state, unit);
      return;
    }
  }

  // Pinned units hug the dirt and cannot advance!
  if (unit.moraleState === 'Pinned') {
    unit.vx = 0;
    unit.vz = 0;
    unit.speed = 0;
    unit.pose = unit.isVehicle ? 'standing' : 'prone';
    updateSoldierPositions(state, unit);
    evaluateUnitCover(state, unit);
    return;
  }

  if (!unit.waypoints || unit.waypoints.length === 0) {
    unit.vx = 0;
    unit.vz = 0;
    unit.speed = 0;
    if (unit.order !== 'IDLE') unit.order = 'IDLE';
    unit.hullYaw = rotateToward(unit.hullYaw, unit.targetFacingYaw, (unit.isVehicle ? 1.8 : 4.5) * SIM_DT);

    if (!unit.isVehicle) {
      if (def.modelKey === 'atgm') unit.pose = 'atgm';
      else if (unit.moraleState === 'Cowering' || unit.suppression > 24) unit.pose = 'prone';
      else if (unit.cover >= 0.4 || unit.autoTargetId) unit.pose = 'crouched';
      else unit.pose = 'standing';
    }
    updateSoldierPositions(state, unit);
    evaluateUnitCover(state, unit);
    return;
  }

  const wp = unit.waypoints[0];
  const activeOrder = wp.orderType || unit.order || 'MOVE';

  // ATTACK_MOVE pauses briefly to fire when a spotted enemy is in optimal engagement range
  if (
    activeOrder === 'ATTACK_MOVE' &&
    unit.autoTargetId &&
    unit.weaponCooldown <= 0.35 &&
    !isOnBridge(unit.x, unit.z) &&
    !isOnFord(unit.x, unit.z)
  ) {
    const foe = state.units.find((u) => u.id === unit.autoTargetId && u.alive);
    if (foe && dist2D(unit.x, unit.z, foe.x, foe.z) <= getMaxWeaponRange(unit) * 0.78) {
      unit.vx = 0;
      unit.vz = 0;
      unit.speed = 0;
      if (!unit.isVehicle) unit.pose = def.modelKey === 'atgm' ? 'atgm' : 'crouched';
      evaluateUnitCover(state, unit);
      return;
    }
  }

  const dx = wp.x - unit.x;
  const dz = wp.z - unit.z;
  const dist = Math.hypot(dx, dz);

  // Check waypoint arrival or GARRISON entry
  if (wp.buildingId) {
    const bTarget = state.buildings.find((b) => b.id === wp.buildingId);
    if (bTarget && bTarget.state !== 'rubbled' && isInsideBuilding(bTarget, unit.x, unit.z, 5.0)) {
      // Check if enemy already holds building (close assault room-clearing!)
      const enemyInside = bTarget.garrisonIds.some((gid) => {
        const gu = state.units.find((item) => item.id === gid && item.alive);
        return gu && gu.faction !== unit.faction;
      });
      if (!enemyInside && bTarget.garrisonIds.length < 2) {
        bTarget.garrisonIds.push(unit.id);
        unit.garrisonBuildingId = bTarget.id;
        unit.waypoints.shift();
        unit.order = 'IDLE';
        unit.vx = 0;
        unit.vz = 0;
        unit.speed = 0;
        unit.x = bTarget.x;
        unit.z = bTarget.z;
        unit.y = getElevationAt(bTarget.x, bTarget.z) + Math.min(7.5, bTarget.stories * 2.1);
        updateSoldierPositions(state, unit);
        evaluateUnitCover(state, unit);
        return;
      }
    }
  }

  const arriveRadius = unit.waypoints.length === 1 ? 2.4 : 4.2;
  if (dist <= arriveRadius) {
    if (typeof wp.facingYaw === 'number' && Number.isFinite(wp.facingYaw)) {
      unit.targetFacingYaw = wp.facingYaw;
    }
    unit.waypoints.shift();
    if (unit.waypoints.length === 0) {
      unit.order = 'IDLE';
      unit.vx = 0;
      unit.vz = 0;
      unit.speed = 0;
      updateSoldierPositions(state, unit);
      evaluateUnitCover(state, unit);
    }
    return;
  }

  // Compute movement speed based on order, terrain, stamina, wounds, and morale
  const isSprint =
    activeOrder === 'FAST_MOVE' ||
    activeOrder === 'ASSAULT' ||
    unit.moraleState === 'Berserk' ||
    unit.moraleState === 'Routed';
  const isReverse = activeOrder === 'REVERSE' && unit.isVehicle;

  let baseSpeed = isReverse
    ? def.reverseSpeed || 4.2
    : isSprint
      ? def.sprintSpeed
      : def.moveSpeed;

  const terrType = getTerrainTypeAt(unit.x, unit.z);
  let terrMult = getSpeedMultiplierAt(unit.x, unit.z, unit);
  if (terrMult <= 0) {
    // Safety recovery if unit starts on edge of forest (wheeled BTR)
    terrMult = 0.45;
  }

  let condMult = 1.0;
  if (!unit.isVehicle) {
    if (unit.staminaState === 'Fatigued') condMult *= 0.72;
    else if (unit.staminaState === 'Winded') condMult *= 0.88;

    // Injured soldiers slow squad slightly
    let injuredCount = 0;
    for (let i = 0; i < unit.soldiers.length; i++) {
      if (unit.soldiers[i].alive && unit.soldiers[i].injured) injuredCount += 1;
    }
    if (injuredCount > 0) {
      condMult *= Math.max(0.62, 1 - (injuredCount / Math.max(1, unit.aliveCount)) * 0.35);
    }
  }
  if (unit.moraleState === 'Cowering') condMult *= 0.65;

  const moveSpeed = baseSpeed * terrMult * condMult;
  let dirX = dx / dist;
  let dirZ = dz / dist;

  // Desired hull yaw (REVERSE keeps front armor pointed AWAY from retreat direction!)
  const desiredHullYaw = isReverse
    ? normalizeAngle(Math.atan2(-dirX, -dirZ))
    : Math.atan2(dirX, dirZ);

  const turnRate = unit.isVehicle ? 2.1 : 6.0;
  unit.hullYaw = rotateToward(unit.hullYaw, desiredHullYaw, turnRate * SIM_DT);

  // Gentle unit-to-unit separation so squads/tanks don't stack identically
  let sepX = 0;
  let sepZ = 0;
  const minSep = unit.isVehicle ? 7.2 : 5.2;
  for (let i = 0; i < state.units.length; i++) {
    const other = state.units[i];
    if (other.id === unit.id || !other.alive || other.garrisonBuildingId) continue;
    const ox = unit.x - other.x;
    const oz = unit.z - other.z;
    const odSq = ox * ox + oz * oz;
    if (odSq > 1e-4 && odSq < minSep * minSep) {
      const od = Math.sqrt(odSq);
      const push = ((minSep - od) / minSep) * 0.48;
      sepX += (ox / od) * push;
      sepZ += (oz / od) * push;
    }
  }

  let stepX = (dirX + sepX) * moveSpeed * SIM_DT;
  let stepZ = (dirZ + sepZ) * moveSpeed * SIM_DT;
  const stepLen = Math.hypot(stepX, stepZ);
  const maxStep = Math.min(dist, moveSpeed * SIM_DT);
  if (stepLen > maxStep && stepLen > 1e-5) {
    stepX = (stepX / stepLen) * maxStep;
    stepZ = (stepZ / stepLen) * maxStep;
  }

  let nx = unit.x + stepX;
  let nz = unit.z + stepZ;

  // Crossing guardrails: keep units strictly on bridge deck / western ford while crossing river!
  const riverHalf = getRiverHalfWidth(nx);
  const nearRiverBand = Math.abs(nz - getRiverZCenter(nx)) <= riverHalf + 2.0;
  if (isOnBridge(unit.x, unit.z) || (nearRiverBand && Math.abs(unit.x - BRIDGE_BOUNDS.centerX) <= 13)) {
    const pad = unit.isVehicle ? 2.4 : 1.5;
    nx = Math.max(BRIDGE_BOUNDS.minX + pad, Math.min(BRIDGE_BOUNDS.maxX - pad, nx));
  } else if (isOnFord(unit.x, unit.z) || (nearRiverBand && Math.abs(unit.x - FORD_BOUNDS.centerX) <= 14)) {
    const mob = normalizeMobilityType(unit);
    if (mob === 'infantry' || mob === 'amphibious') {
      nx = Math.max(FORD_BOUNDS.minX + 1.8, Math.min(FORD_BOUNDS.maxX - 1.8, nx));
    }
  }

  // Solid building obstacle slide
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.passable || b.state === 'rubbled') continue;
    if (wp.buildingId === b.id) continue;
    const pad = unit.isVehicle ? 3.6 : 2.0;
    if (isInsideBuilding(b, nx, nz, pad)) {
      const pushed = pushOutOfBuilding(b, nx, nz, pad + 0.25);
      nx = pushed.x;
      nz = pushed.z;
    }
  }

  // Wheeled BTR forest avoidance slide
  if (normalizeMobilityType(unit) === 'wheeled' && getTerrainTypeAt(nx, nz) === 'forest') {
    for (let i = 0; i < state.forests.length; i++) {
      const f = state.forests[i];
      const fx = nx - f.x;
      const fz = nz - f.z;
      const fd = Math.hypot(fx, fz);
      if (fd < f.radius + 1.5 && fd > 0.1) {
        nx = f.x + (fx / fd) * (f.radius + 1.6);
        nz = f.z + (fz / fd) * (f.radius + 1.6);
      }
    }
  }

  // Hard dry-land invariant: NEVER enter deep water or disallowed ford!
  const nextTerr = getTerrainTypeAt(nx, nz);
  if (nextTerr === 'water' || getTerrainSpeedMultiplierSafe(nextTerr, unit) <= 0) {
    // Re-route cleanly over valid crossing
    const targetWp = unit.waypoints[unit.waypoints.length - 1];
    unit.waypoints = buildTacticalWaypoints(
      unit,
      targetWp.x,
      targetWp.z,
      activeOrder,
      targetWp.facingYaw,
      targetWp.buildingId
    );
    nx = unit.x;
    nz = unit.z;
  }

  const clamped = clampToMap(nx, nz, 5);
  unit.vx = (clamped.x - unit.x) / SIM_DT;
  unit.vz = (clamped.z - unit.z) / SIM_DT;
  unit.speed = Math.hypot(unit.vx, unit.vz);
  unit.x = clamped.x;
  unit.z = clamped.z;
  unit.y = getElevationAt(unit.x, unit.z);

  if (!unit.isVehicle) {
    unit.pose = isSprint ? 'sprint' : terrType === 'ford' ? 'crouched' : 'standing';
  }
  updateSoldierPositions(state, unit);
  evaluateUnitCover(state, unit);
}

function getTerrainSpeedMultiplierSafe(terrType, unit) {
  const mob = normalizeMobilityType(unit);
  if (terrType === 'water') return 0;
  if (terrType === 'ford' && (mob === 'wheeled' || mob === 'tracked')) return 0;
  return 1;
}

function applyInfantryDamage(state, target, rawDamage, suppressionSpike, attacker) {
  if (!target.alive || target.isVehicle) return;

  const coverReduction = 1 - target.cover * 0.72;
  const effSupp = suppressionSpike * (1 - target.cover * 0.45);
  target.suppression = Math.min(100, target.suppression + effSupp);

  const effDmg = rawDamage * coverReduction;
  if (effDmg <= 0.5) return;

  // Pick a live soldier to absorb wounds/casualty
  const liveSoldiers = target.soldiers.filter((s) => s.alive);
  if (liveSoldiers.length === 0) return;

  const idx = Math.floor(nextRand(state) * liveSoldiers.length);
  const victim = liveSoldiers[idx];
  victim.hp -= effDmg;

  if (victim.hp <= 55 && victim.hp > 0) {
    victim.injured = true;
  }

  if (victim.hp <= 0) {
    victim.hp = 0;
    victim.alive = false;
    target.aliveCount = target.soldiers.filter((s) => s.alive).length;
    target.hp = target.soldiers.reduce((acc, s) => acc + (s.alive ? s.hp : 0), 0);

    // Casualty morale shock!
    target.morale = Math.max(0, target.morale - (9.5 - (target.inOfficerAura ? 2.5 : 0)));
    target.suppression = Math.min(100, target.suppression + 14);

    state.factions[target.faction].stats.soldiersLost += 1;
    if (attacker) {
      state.factions[attacker.faction].stats.killsInfantry += 1;
    }

    state.events.push({
      type: 'CASUALTY',
      unitId: target.id,
      faction: target.faction,
      soldierId: victim.id,
      x: victim.worldX,
      y: getElevationAt(victim.worldX, victim.worldZ),
      z: victim.worldZ,
      remainingAlive: target.aliveCount
    });

    if (target.aliveCount <= 0) {
      destroyUnit(state, target, attacker);
    }
  } else {
    target.hp = target.soldiers.reduce((acc, s) => acc + (s.alive ? s.hp : 0), 0);
  }
}

// Directional Vehicle Armor: Front 60 deg (|angle| <= 30 deg), Side 120 deg (30..150 deg), Rear 60 deg (>150 deg)
function applyVehicleHit(state, target, fromX, fromZ, penMm, damage, isShapedCharge, attacker) {
  if (!target.alive || !target.isVehicle) return;

  const incomingYaw = Math.atan2(fromX - target.x, fromZ - target.z);
  const absOff = Math.abs(angleDiff(incomingYaw, target.hullYaw));
  let armorArc = 'side';
  let armorMm = target.armor.side;

  if (absOff <= Math.PI / 6) {
    // Front 60° cone (±30°)
    armorArc = 'front';
    armorMm = target.armor.front;
  } else if (absOff >= (Math.PI * 5) / 6) {
    // Rear 60° cone (±30° off rear engine deck)
    armorArc = 'rear';
    armorMm = target.armor.rear;
  }

  target.suppression = Math.min(100, target.suppression + 12);

  // Explosive Reactive Armor (ERA) block detonation on shaped-charge ATGM / RPG hits to Front or Side!
  if (isShapedCharge && target.eraBlocks > 0 && (armorArc === 'front' || armorArc === 'side')) {
    target.eraBlocks -= 1;
    target.morale = Math.max(15, target.morale - 6);
    state.events.push({
      type: 'ERA_BLAST',
      unitId: target.id,
      faction: target.faction,
      x: target.x + Math.sin(incomingYaw) * 2.1,
      y: target.y + 1.6,
      z: target.z + Math.cos(incomingYaw) * 2.1,
      normalYaw: incomingYaw,
      armorArc,
      remainingEra: target.eraBlocks
    });
    // Tandem warheads (>730mm pen) partially bleed through ERA on thinner side armor; standard shaped charges are defeated!
    penMm *= penMm >= 740 ? 0.34 : 0.18;
    damage *= 0.28;
  }

  const obliquity = 0.9 + nextRand(state) * 0.22;
  const effectiveArmor = armorMm * obliquity;

  if (penMm < effectiveArmor) {
    // Non-penetrating armor bounce -> sparks & metallic clang!
    state.events.push({
      type: 'RICOCHET',
      unitId: target.id,
      faction: target.faction,
      x: target.x + Math.sin(incomingYaw) * 1.9,
      y: target.y + 1.5,
      z: target.z + Math.cos(incomingYaw) * 1.9,
      normalYaw: incomingYaw,
      armorArc
    });
    return;
  }

  // Penetration! Side & rear hits deal bonus internal spall damage
  const arcMult = armorArc === 'rear' ? 1.45 : armorArc === 'side' ? 1.2 : 1.0;
  const finalDamage = damage * arcMult;
  target.hp = Math.max(0, target.hp - finalDamage);
  target.morale = Math.max(0, target.morale - 14 * arcMult);
  target.suppression = Math.min(100, target.suppression + 26);

  if (target.hp <= 0) {
    destroyUnit(state, target, attacker);
  }
}

function destroyUnit(state, unit, attacker) {
  if (!unit.alive) return;
  unit.alive = false;
  unit.hp = 0;
  unit.aliveCount = 0;
  unit.vx = 0;
  unit.vz = 0;
  unit.speed = 0;
  unit.waypoints = [];

  if (unit.garrisonBuildingId) {
    ungarrisonUnit(state, unit);
  }

  if (unit.isVehicle) {
    state.factions[unit.faction].stats.vehiclesLost += 1;
    if (attacker) {
      state.factions[attacker.faction].stats.killsVehicles += 1;
      state.factions[attacker.faction].stats.explosionsCaused += 1;
    }
    state.events.push({
      type: 'EXPLOSION',
      kind: 'vehicle_cookoff',
      faction: attacker ? attacker.faction : unit.faction,
      x: unit.x,
      y: unit.y + 1.2,
      z: unit.z,
      radius: 11,
      intensity: 1.35,
      caliberMm: 125
    });
  }

  // Nearby friendly units within 32m suffer morale shock from witnessing destruction
  for (const ally of state.units) {
    if (!ally.alive || ally.faction !== unit.faction) continue;
    if (dist2D(ally.x, ally.z, unit.x, unit.z) <= 32) {
      ally.morale = Math.max(0, ally.morale - (unit.isVehicle ? 11 : 6));
      ally.suppression = Math.min(100, ally.suppression + 12);
    }
  }

  state.events.push({
    type: 'UNIT_DESTROYED',
    unitId: unit.id,
    faction: unit.faction,
    modelKey: unit.modelKey,
    isVehicle: unit.isVehicle,
    x: unit.x,
    y: unit.y,
    z: unit.z
  });
}

function triggerAreaExplosion(state, faction, x, z, radius, rawDamage, suppressionPower, caliberMm, kind, attacker = null) {
  const y = getElevationAt(x, z);
  state.factions[faction].stats.explosionsCaused += 1;

  state.events.push({
    type: 'EXPLOSION',
    kind,
    faction,
    x,
    y,
    z,
    radius,
    intensity: caliberMm >= 120 ? 1.3 : 0.95,
    caliberMm
  });

  // Gouge persistent shell crater on dry land (outside steel bridge deck)
  if (!isOnBridge(x, z) && !isWaterAt(x, z) && state.craters.length < 96) {
    state.craters.push({
      id: `crater_${state.nextEntityId++}`,
      x,
      z,
      radius: caliberMm >= 120 ? 4.4 : 2.9,
      cover: 0.42
    });
  }

  // Heavy 120mm HE / 125mm tank shells / thermobarics damage nearby buildings (intact -> cutaway2 -> rubbled)
  if (caliberMm >= 115 || kind === 'thermobaric') {
    const structDmg = caliberMm >= 120 ? 115 : 85;
    for (const b of state.buildings) {
      if (b.passable || b.state === 'rubbled') continue;
      if (isInsideBuilding(b, x, z, radius * 0.72)) {
        const prevState = b.state;
        b.hp = Math.max(0, b.hp - structDmg);
        if (b.hp <= 0) {
          b.state = 'rubbled';
          state.events.push({
            type: 'BUILDING_RUBBLED',
            buildingId: b.id,
            name: b.name,
            x: b.x,
            y: getElevationAt(b.x, b.z),
            z: b.z,
            width: b.width,
            depth: b.depth,
            prevState,
            state: 'rubbled'
          });
          // Crush/shock any garrison inside!
          const occupants = [...b.garrisonIds];
          for (const gid of occupants) {
            const gu = state.units.find((u) => u.id === gid && u.alive);
            if (gu) {
              ungarrisonUnit(state, gu);
              applyInfantryDamage(state, gu, 145, 55, attacker);
              applyInfantryDamage(state, gu, 110, 35, attacker);
            }
          }
        } else if (b.hp <= b.maxHp * 0.62 && b.state === 'intact') {
          b.state = 'cutaway2';
        }
      }
    }
  }

  // Splash damage & concussive suppression to units inside blast radius
  for (const u of state.units) {
    if (!u.alive) continue;
    const d = dist2D(x, z, u.x, u.z);
    if (d > radius) continue;
    const falloff = 1 - (d / radius) * 0.72;
    if (!u.isVehicle) {
      // Thermobaric blasts ignore half of indoor building cover!
      const savedCover = u.cover;
      if (kind === 'thermobaric') u.cover *= 0.45;
      applyInfantryDamage(state, u, rawDamage * falloff, suppressionPower * falloff, attacker);
      u.cover = savedCover;
    } else {
      // Heavy 120mm direct roof hits can damage lightly armored BTR/IFVs
      u.suppression = Math.min(100, u.suppression + suppressionPower * 0.45 * falloff);
      if (caliberMm >= 120 && d < 6.5 && u.armor.rear < 35) {
        u.hp = Math.max(0, u.hp - 48 * falloff);
        if (u.hp <= 0) destroyUnit(state, u, attacker);
      }
    }
  }
}

function selectTargetForUnit(state, unit) {
  const enemyFaction = unit.faction === 'orelia' ? 'severia' : 'orelia';
  const isSpotted = (foe) => (unit.faction === 'orelia' ? foe.spottedByOrelia : foe.spottedBySeveria);
  const def = getUnitDefinition(unit.typeId);
  const maxR = getMaxWeaponRange(unit);

  // Validate explicit player/AI focus target first
  if (unit.targetUnitId) {
    const t = state.units.find((u) => u.id === unit.targetUnitId && u.alive && u.faction === enemyFaction);
    if (t && isSpotted(t) && dist2D(unit.x, unit.z, t.x, t.z) <= maxR * 1.05) {
      return t;
    }
  }

  let best = null;
  let bestScore = -1e9;

  for (let i = 0; i < state.units.length; i++) {
    const foe = state.units[i];
    if (!foe.alive || foe.faction !== enemyFaction || !isSpotted(foe)) continue;
    const d = dist2D(unit.x, unit.z, foe.x, foe.z);
    if (d > maxR) continue;

    // Score target priority: ATGM/MBTs prioritize enemy armor; rifles/breach prioritize infantry
    let score = -d * 0.6;
    if (foe.isVehicle) {
      if (unit.atgmAmmo > 0 || def.mainWeapon === 'cannon_125mm') score += 160;
      else if (def.mainWeapon === 'autocannon_30mm') score += foe.modelKey === 'tank' ? -40 : 95;
      else if (def.lightAtRange && d <= def.lightAtRange) score += 75;
      else score -= 110; // Rifles don't waste magazines plinking MBT front glacis when infantry are near
    } else {
      if (def.modelKey === 'atgm') score -= 45; // ATGM teams prefer saving reveal for armor
      else score += 85;
      if (foe.modelKey === 'atgm') score += 35;
    }
    if (score > bestScore) {
      bestScore = score;
      best = foe;
    }
  }

  return best;
}

function updateUnitCombat(state, unit) {
  if (!unit.alive || unit.moraleState === 'Routed' || unit.moraleState === 'Panicked') {
    unit.autoTargetId = null;
    return;
  }

  const def = getUnitDefinition(unit.typeId);
  if (!def) return;

  if (unit.holdFire) {
    unit.autoTargetId = null;
    return;
  }

  const target = selectTargetForUnit(state, unit);
  unit.autoTargetId = target ? target.id : null;

  if (!target) {
    // Return turret gently toward hull forward when out of combat
    if (unit.isVehicle) {
      unit.turretYaw = rotateToward(unit.turretYaw, unit.hullYaw, (def.turretTraverse || 1.4) * 0.7 * SIM_DT);
    }
    return;
  }

  const aimYaw = Math.atan2(target.x - unit.x, target.z - unit.z);
  const dist = dist2D(unit.x, unit.z, target.x, target.z);

  if (unit.isVehicle) {
    unit.turretYaw = rotateToward(unit.turretYaw, aimYaw, (def.turretTraverse || 1.4) * SIM_DT);
    if (unit.speed < 0.25) {
      // Stationary tanks subtly angle frontal armor toward heavy threats
      if (target.isVehicle || target.modelKey === 'atgm') {
        unit.hullYaw = rotateToward(unit.hullYaw, aimYaw, 0.85 * SIM_DT);
      }
    }
    if (Math.abs(angleDiff(aimYaw, unit.turretYaw)) > 0.14) {
      return; // Wait for turret traverse to line up!
    }
  } else if (unit.speed < 0.25) {
    unit.hullYaw = rotateToward(unit.hullYaw, aimYaw, 4.5 * SIM_DT);
  }

  // Morale & movement accuracy modifiers
  let accMod = 1.0;
  if (unit.moraleState === 'Pinned') accMod *= 0.35;
  else if (unit.moraleState === 'Cowering') accMod *= 0.62;
  else if (unit.moraleState === 'Berserk') accMod *= 1.25;
  if (unit.speed > 1.0) accMod *= unit.isVehicle ? 0.68 : 0.52;

  // Severia Shock Momentum trait: +15% suppression output when infantry advance within 45m of friendly armor
  let suppTrait = 1.0;
  if (unit.faction === 'severia' && !unit.isVehicle) {
    for (const ally of state.units) {
      if (ally.alive && ally.faction === 'severia' && ally.isVehicle && dist2D(unit.x, unit.z, ally.x, ally.z) <= 45) {
        suppTrait = 1.15;
        break;
      }
    }
  }

  const muzzleY = unit.y + (unit.garrisonBuildingId ? 6.5 : unit.isVehicle ? 2.1 : 1.3);
  const targetY = target.y + (target.garrisonBuildingId ? 5.5 : target.isVehicle ? 1.5 : 1.0);

  // 1. Guided ATGM Launch (Spear-2 / Rubezh / BMP-9 ATGM against enemy vehicles)
  if (
    target.isVehicle &&
    unit.atgmAmmo > 0 &&
    unit.atgmCooldown <= 0 &&
    dist >= 32 &&
    dist <= (def.atgmRange || 285) &&
    (unit.isVehicle || unit.speed < 0.3)
  ) {
    unit.atgmAmmo -= 1;
    unit.atgmCooldown = 6.5;
    unit.firingRevealTicks = SIM_TICK_RATE * 5; // Backblast reveals ATGM position!
    state.factions[unit.faction].stats.shotsFired += 1;

    const projId = `proj_${state.nextEntityId++}`;
    const speed = 78; // Guided ATGM flight (~3s across 230m river sightline so player sees smoke trail!)
    const dx = target.x - unit.x;
    const dy = targetY - muzzleY;
    const dz = target.z - unit.z;
    const len = Math.hypot(dx, dy, dz) || 1;

    state.projectiles.push({
      id: projId,
      kind: 'atgm',
      faction: unit.faction,
      attackerId: unit.id,
      targetUnitId: target.id,
      x: unit.x + Math.sin(aimYaw) * 1.8,
      y: muzzleY,
      z: unit.z + Math.cos(aimYaw) * 1.8,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      vz: (dz / len) * speed,
      speed,
      penMm: def.atgmPen || 700,
      damage: def.atgmDamage || 125,
      topAttack: Boolean(def.topAttack),
      ttl: Math.ceil((dist / speed + 1.5) * SIM_TICK_RATE)
    });

    state.events.push({
      type: 'ATGM_LAUNCH',
      faction: unit.faction,
      unitId: unit.id,
      targetUnitId: target.id,
      projectileId: projId,
      fromX: unit.x,
      fromY: muzzleY,
      fromZ: unit.z,
      toX: target.x,
      toY: targetY,
      toZ: target.z
    });
    return;
  }

  if (unit.weaponCooldown > 0) return;

  // 2. Breach Team Thermobaric Rocket against garrisoned buildings / close entrenched infantry
  if (
    !unit.isVehicle &&
    unit.breachCharges > 0 &&
    !target.isVehicle &&
    dist <= (def.breachRange || 95) &&
    (target.garrisonBuildingId || target.cover >= 0.45 || dist < 60)
  ) {
    unit.breachCharges -= 1;
    unit.weaponCooldown = 3.6;
    unit.firingRevealTicks = SIM_TICK_RATE * 4;
    state.factions[unit.faction].stats.shotsFired += 1;

    const scatter = (1 - accMod * 0.5) * 3.5;
    const ix = target.x + (nextRand(state) - 0.5) * scatter;
    const iz = target.z + (nextRand(state) - 0.5) * scatter;

    state.events.push({
      type: 'MUZZLE_FLASH',
      unitId: unit.id,
      faction: unit.faction,
      weaponKind: 'thermobaric',
      x: unit.x,
      y: muzzleY,
      z: unit.z,
      yaw: aimYaw,
      intensity: 1.25
    });
    state.events.push({
      type: 'TRACER',
      faction: unit.faction,
      unitId: unit.id,
      weaponKind: 'cannon_125mm',
      fromX: unit.x,
      fromY: muzzleY,
      fromZ: unit.z,
      toX: ix,
      toY: targetY,
      toZ: iz,
      hit: true,
      caliberMm: 93
    });
    triggerAreaExplosion(state, unit.faction, ix, iz, 13, 98, 42 * suppTrait, 115, 'thermobaric', unit);
    return;
  }

  if (unit.ammo <= 0) return;

  // 3. 125mm Main Battle Tank Smoothbore Cannon (APFSDS vs armor, HE-Frag vs infantry/buildings)
  if (def.mainWeapon === 'cannon_125mm') {
    unit.ammo -= 1;
    unit.weaponCooldown = 4.6;
    unit.firingRevealTicks = SIM_TICK_RATE * 5;
    state.factions[unit.faction].stats.shotsFired += 1;

    const muzzleX = unit.x + Math.sin(unit.turretYaw) * 4.2;
    const muzzleZ = unit.z + Math.cos(unit.turretYaw) * 4.2;

    state.events.push({
      type: 'MUZZLE_FLASH',
      unitId: unit.id,
      faction: unit.faction,
      weaponKind: 'cannon_125mm',
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      yaw: unit.turretYaw,
      intensity: 1.5
    });

    const hitProb = Math.min(0.92, (0.86 - (dist / 420) * 0.25) * accMod);
    const hit = nextRand(state) < hitProb;
    const missOffset = hit ? 0 : (3.5 + nextRand(state) * 5.5) * (nextRand(state) < 0.5 ? -1 : 1);
    const ix = target.x + Math.cos(aimYaw) * missOffset;
    const iz = target.z - Math.sin(aimYaw) * missOffset;

    state.events.push({
      type: 'TRACER',
      faction: unit.faction,
      unitId: unit.id,
      weaponKind: 'cannon_125mm',
      fromX: muzzleX,
      fromY: muzzleY,
      fromZ: muzzleZ,
      toX: ix,
      toY: targetY,
      toZ: iz,
      hit,
      caliberMm: 125
    });

    if (target.isVehicle && hit) {
      applyVehicleHit(state, target, unit.x, unit.z, def.mainPen, def.mainDamage, false, unit);
      state.events.push({
        type: 'EXPLOSION',
        kind: 'tank_he',
        faction: unit.faction,
        x: target.x,
        y: targetY,
        z: target.z,
        radius: 5.5,
        intensity: 0.9,
        caliberMm: 125
      });
    } else {
      triggerAreaExplosion(state, unit.faction, ix, iz, 13.5, 92, 34 * suppTrait, 125, 'tank_he', unit);
    }
    return;
  }

  // 4. 30mm Rapid Autocannon Burst (BTR-V4 & BMP-9)
  if (def.mainWeapon === 'autocannon_30mm') {
    const burstRounds = Math.min(3, unit.ammo);
    unit.ammo -= burstRounds;
    unit.weaponCooldown = 0.55;
    unit.firingRevealTicks = SIM_TICK_RATE * 3;
    state.factions[unit.faction].stats.shotsFired += burstRounds;

    const muzzleX = unit.x + Math.sin(unit.turretYaw) * 2.8;
    const muzzleZ = unit.z + Math.cos(unit.turretYaw) * 2.8;
    const spread = (1.6 - accMod * 0.6) * 2.2;
    const ix = target.x + (nextRand(state) - 0.5) * spread;
    const iz = target.z + (nextRand(state) - 0.5) * spread;
    const hit = nextRand(state) < Math.min(0.85, 0.72 * accMod);

    state.events.push({
      type: 'MUZZLE_FLASH',
      unitId: unit.id,
      faction: unit.faction,
      weaponKind: 'autocannon_30mm',
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      yaw: unit.turretYaw,
      intensity: 0.85
    });
    state.events.push({
      type: 'TRACER',
      faction: unit.faction,
      unitId: unit.id,
      weaponKind: 'autocannon_30mm',
      fromX: muzzleX,
      fromY: muzzleY,
      fromZ: muzzleZ,
      toX: ix,
      toY: targetY,
      toZ: iz,
      hit,
      caliberMm: 30
    });

    if (target.isVehicle) {
      if (hit) {
        applyVehicleHit(state, target, unit.x, unit.z, def.mainPen, def.mainDamage, false, unit);
      }
    } else {
      applyInfantryDamage(state, target, (hit ? 38 : 12) * accMod, def.suppressionPower * suppTrait, unit);
    }
    return;
  }

  // 5. Squad Infantry Weapons: Disposable AT-4 / RPG-29 vs close armor, or Rifle + LMG bursts vs infantry
  if (target.isVehicle) {
    if (def.lightAtRange && dist <= def.lightAtRange && unit.ammo >= 4) {
      unit.ammo -= 4;
      unit.weaponCooldown = 4.2;
      unit.firingRevealTicks = SIM_TICK_RATE * 3;
      state.factions[unit.faction].stats.shotsFired += 1;

      const hit = nextRand(state) < Math.min(0.82, 0.68 * accMod);
      state.events.push({
        type: 'MUZZLE_FLASH',
        unitId: unit.id,
        faction: unit.faction,
        weaponKind: 'atgm',
        x: unit.x,
        y: muzzleY,
        z: unit.z,
        yaw: aimYaw,
        intensity: 0.95
      });
      state.events.push({
        type: 'TRACER',
        faction: unit.faction,
        unitId: unit.id,
        weaponKind: 'cannon_125mm',
        fromX: unit.x,
        fromY: muzzleY,
        fromZ: unit.z,
        toX: target.x,
        toY: targetY,
        toZ: target.z,
        hit,
        caliberMm: 84
      });
      if (hit) {
        applyVehicleHit(state, target, unit.x, unit.z, def.lightAtPen || 280, 96, true, unit);
      }
    }
    return;
  }

  // Rifle + LMG firefight burst
  unit.ammo = Math.max(0, unit.ammo - 2);
  unit.weaponCooldown = 0.72 + nextRand(state) * 0.25;
  unit.firingRevealTicks = SIM_TICK_RATE * 2;
  state.factions[unit.faction].stats.shotsFired += 2;

  const manpowerScale = unit.aliveCount / Math.max(1, unit.maxCount);
  const rangeFalloff = Math.max(0.35, 1 - (dist / (def.rifleRange || 175)) * 0.55);
  const cqb = dist < 45 && def.cqbMultiplier ? def.cqbMultiplier : 1.0;

  // Pick a live soldier position as tracer origin for authentic squad-wide muzzle flashes!
  let sx = unit.x;
  let sz = unit.z;
  const liveSoldiers = unit.soldiers.filter((s) => s.alive);
  if (liveSoldiers.length > 0) {
    const shooter = liveSoldiers[state.tick % liveSoldiers.length];
    sx = shooter.worldX;
    sz = shooter.worldZ;
  }

  const hit = nextRand(state) < Math.min(0.85, 0.58 * accMod * rangeFalloff);
  const tx = target.x + (nextRand(state) - 0.5) * 3.4;
  const tz = target.z + (nextRand(state) - 0.5) * 3.4;

  state.events.push({
    type: 'MUZZLE_FLASH',
    unitId: unit.id,
    faction: unit.faction,
    weaponKind: liveSoldiers.some((s) => s.role === 'mg') ? 'mg' : 'rifle',
    x: sx,
    y: getElevationAt(sx, sz) + (unit.garrisonBuildingId ? 6.5 : 1.2),
    z: sz,
    yaw: aimYaw,
    intensity: 0.45
  });
  state.events.push({
    type: 'TRACER',
    faction: unit.faction,
    unitId: unit.id,
    weaponKind: 'rifle',
    fromX: sx,
    fromY: getElevationAt(sx, sz) + (unit.garrisonBuildingId ? 6.5 : 1.2),
    fromZ: sz,
    toX: tx,
    toY: targetY,
    toZ: tz,
    hit,
    caliberMm: 5.45
  });

  const rawDmg = (def.rifleDps || 4.2) * 7.8 * manpowerScale * rangeFalloff * accMod * cqb * (hit ? 1.25 : 0.35);
  const supp = (def.suppressionPower || 6.8) * manpowerScale * suppTrait * (0.65 + rangeFalloff * 0.5);
  applyInfantryDamage(state, target, rawDmg, supp, unit);
}

function stepProjectiles(state) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.ttl -= 1;

    const target = p.targetUnitId
      ? state.units.find((u) => u.id === p.targetUnitId && u.alive)
      : null;

    if (p.kind === 'atgm' && target) {
      // Smooth SACLOS laser/wire guidance toward moving tank
      const tx = target.x;
      const ty = target.y + 1.5;
      const tz = target.z;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (d <= p.speed * SIM_DT * 1.35 || d < 3.0) {
        const attacker = state.units.find((u) => u.id === p.attackerId);
        // Top-attack Spear-2 strikes angled upper turret roof (~370mm eq) instead of thick 620mm frontal glacis!
        const savedFront = target.armor.front;
        if (p.topAttack) target.armor.front = Math.min(target.armor.front, 370);
        applyVehicleHit(state, target, p.x - p.vx, p.z - p.vz, p.penMm, p.damage, true, attacker);
        target.armor.front = savedFront;
        state.events.push({
          type: 'EXPLOSION',
          kind: 'atgm_hit',
          faction: p.faction,
          x: tx,
          y: ty,
          z: tz,
          radius: 6.5,
          intensity: 1.1,
          caliberMm: 130
        });
        state.projectiles.splice(i, 1);
        continue;
      }
      p.vx = (dx / d) * p.speed;
      p.vy = (dy / d) * p.speed;
      p.vz = (dz / d) * p.speed;
    }

    p.x += p.vx * SIM_DT;
    p.y += p.vy * SIM_DT;
    p.z += p.vz * SIM_DT;

    const groundY = getElevationAt(p.x, p.z);
    if (p.ttl <= 0 || p.y <= groundY) {
      state.events.push({
        type: 'EXPLOSION',
        kind: 'atgm_hit',
        faction: p.faction,
        x: p.x,
        y: Math.max(groundY, p.y),
        z: p.z,
        radius: 5.5,
        intensity: 0.85,
        caliberMm: 100
      });
      state.projectiles.splice(i, 1);
    }
  }
}

function stepOffmapStrikesAndSmokes(state) {
  for (const faction of ['orelia', 'severia']) {
    const om = state.factions[faction].offmap;
    if (om.heCooldown > 0) om.heCooldown = Math.max(0, om.heCooldown - SIM_DT);
    if (om.smokeCooldown > 0) om.smokeCooldown = Math.max(0, om.smokeCooldown - SIM_DT);
  }

  for (let i = state.pendingStrikes.length - 1; i >= 0; i--) {
    const st = state.pendingStrikes[i];
    if (state.tick < st.nextShellTick) continue;

    const angle = nextRand(state) * Math.PI * 2;
    const rad = nextRand(state) * (st.strikeKind === 'smoke' ? 14 : 16);
    const ix = clampToMap(st.x + Math.cos(angle) * rad, st.z + Math.sin(angle) * rad, 6);

    if (st.strikeKind === 'smoke') {
      spawnSmokeCloud(state, st.faction, ix.x, ix.z, st.radius, 28);
    } else {
      const dmg = st.caliberMm >= 120 ? 105 : 74;
      const supp = st.caliberMm >= 120 ? 44 : 32;
      triggerAreaExplosion(
        state,
        st.faction,
        ix.x,
        ix.z,
        st.radius,
        dmg,
        supp,
        st.caliberMm,
        'mortar_he',
        null
      );
    }

    st.shellsLeft -= 1;
    if (st.shellsLeft <= 0) {
      state.pendingStrikes.splice(i, 1);
    } else {
      st.nextShellTick = state.tick + Math.round((0.55 + nextRand(state) * 0.45) * SIM_TICK_RATE);
    }
  }

  for (let i = state.smokes.length - 1; i >= 0; i--) {
    const sm = state.smokes[i];
    sm.ttl -= 1;
    if (sm.ttl <= 0) {
      state.smokes.splice(i, 1);
      continue;
    }
    const ageRatio = 1 - sm.ttl / sm.maxTtl;
    sm.radius = sm.maxRadius * Math.min(1, 0.45 + ageRatio * 1.8);
    sm.density = sm.ttl < SIM_TICK_RATE * 5 ? sm.ttl / (SIM_TICK_RATE * 5) : 1.0;
  }
}

function stepVictoryLocationsAndWinConditions(state) {
  let oreliaScore = 0;
  let severiaScore = 0;
  let oreliaVls = 0;
  let severiaVls = 0;

  for (const vl of state.vls) {
    let oPresence = 0;
    let sPresence = 0;

    for (const u of state.units) {
      if (!u.alive || u.moraleState === 'Routed') continue;
      if (dist2D(u.x, u.z, vl.x, vl.z) <= vl.radius) {
        const weight = u.isVehicle ? 1.4 : 1.0 + u.aliveCount * 0.18;
        if (u.faction === 'orelia') oPresence += weight;
        else sPresence += weight;
      }
    }

    vl.contested = oPresence > 0 && sPresence > 0;
    const prevOwner = vl.owner;

    if (oPresence > 0 && sPresence === 0) {
      vl.capture = Math.min(100, vl.capture + (7.5 + oPresence * 3.2) * SIM_DT);
    } else if (sPresence > 0 && oPresence === 0) {
      vl.capture = Math.max(-100, vl.capture - (7.5 + sPresence * 3.2) * SIM_DT);
    } else if (vl.contested) {
      const net = (oPresence - sPresence) * 2.0 * SIM_DT;
      vl.capture = Math.max(-100, Math.min(100, vl.capture + net));
    }

    if (vl.capture >= 65) vl.owner = 'orelia';
    else if (vl.capture <= -65) vl.owner = 'severia';
    else if (Math.abs(vl.capture) < 20) vl.owner = null;

    vl.progress = Math.round(Math.abs(vl.capture));

    if (vl.owner !== prevOwner && vl.owner) {
      state.events.push({
        type: 'VL_CAPTURED',
        vlId: vl.id,
        name: vl.name,
        vlName: vl.name,
        owner: vl.owner,
        faction: vl.owner,
        prevOwner,
        x: vl.x,
        z: vl.z
      });
    }

    if (vl.owner === 'orelia') {
      oreliaScore += vl.points;
      oreliaVls += 1;
    } else if (vl.owner === 'severia') {
      severiaScore += vl.points;
      severiaVls += 1;
    }
  }

  state.factions.orelia.score = oreliaScore;
  state.factions.severia.score = severiaScore;
  state.scores.orelia = oreliaScore;
  state.scores.severia = severiaScore;
  state.factions.orelia.vlsHeld = oreliaVls;
  state.factions.severia.vlsHeld = severiaVls;

  state.stats.oreliaCasualties = state.factions.orelia.stats.soldiersLost;
  state.stats.severiaCasualties = state.factions.severia.stats.soldiersLost;
  state.stats.oreliaArmorLost = state.factions.orelia.stats.vehiclesLost;
  state.stats.severiaArmorLost = state.factions.severia.stats.vehiclesLost;
  state.stats.explosions =
    state.factions.orelia.stats.explosionsCaused + state.factions.severia.stats.explosionsCaused;

  // Ticket bleed when one faction holds higher VL point total
  if (oreliaScore > severiaScore) {
    const bleed = ((oreliaScore - severiaScore) / 25) * 1.15 * SIM_DT;
    state.factions.severia.tickets = Math.max(0, state.factions.severia.tickets - bleed);
  } else if (severiaScore > oreliaScore) {
    const bleed = ((severiaScore - oreliaScore) / 25) * 1.15 * SIM_DT;
    state.factions.orelia.tickets = Math.max(0, state.factions.orelia.tickets - bleed);
  }

  // Update average faction morale & check elimination / army-wide rout
  for (const fac of ['orelia', 'severia']) {
    const live = state.units.filter((u) => u.faction === fac && u.alive);
    if (live.length === 0) {
      state.factions[fac].avgMorale = 0;
      state.factions[fac].routed = true;
      continue;
    }
    const avgM = live.reduce((acc, u) => acc + u.morale, 0) / live.length;
    state.factions[fac].avgMorale = Number(avgM.toFixed(1));
    const allBroken = live.every((u) => u.moraleState === 'Routed');
    if (allBroken || avgM <= 15) {
      state.factions[fac].routed = true;
    }
  }

  const oAlive = state.units.some((u) => u.faction === 'orelia' && u.alive);
  const sAlive = state.units.some((u) => u.faction === 'severia' && u.alive);

  if (!oAlive || state.factions.orelia.routed) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'severia';
    state.winReason = !oAlive ? 'enemy_eliminated' : 'enemy_routed';
  } else if (!sAlive || state.factions.severia.routed) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'orelia';
    state.winReason = !sAlive ? 'enemy_eliminated' : 'enemy_routed';
  } else if (state.factions.severia.tickets <= 0 || (oreliaVls === 6 && state.tick > SIM_TICK_RATE * 60)) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'orelia';
    state.winReason = 'vl_dominance';
  } else if (state.factions.orelia.tickets <= 0 || (severiaVls === 6 && state.tick > SIM_TICK_RATE * 60)) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'severia';
    state.winReason = 'vl_dominance';
  } else if (state.tick >= state.maxTicks) {
    state.done = true;
    state.phase = 'ended';
    state.winReason = 'time_limit';
    if (oreliaScore !== severiaScore) {
      state.winner = oreliaScore > severiaScore ? 'orelia' : 'severia';
    } else if (Math.abs(state.factions.orelia.tickets - state.factions.severia.tickets) > 1) {
      state.winner =
        state.factions.orelia.tickets > state.factions.severia.tickets ? 'orelia' : 'severia';
    } else {
      const oBridge = state.vls[0].capture;
      state.winner = oBridge >= 0 ? 'orelia' : 'severia';
    }
  }
}

export function stepGameState(state, commands = []) {
  state.events = [];
  if (state.done) return state;

  processCommands(state, commands);

  // While still in pre-battle 'deploy' phase, do not advance combat clock until START_BATTLE
  if (state.phase === 'deploy') {
    refreshOfficerAuras(state);
    refreshSpotting(state);
    return state;
  }

  state.tick += 1;
  state.timeSec = state.tick * SIM_DT;
  state.timeRemainingSec = Math.max(0, (state.maxTicks - state.tick) * SIM_DT);

  refreshOfficerAuras(state);
  stepOffmapStrikesAndSmokes(state);

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (!u.alive) continue;
    updateMoraleAndStamina(state, u);
    updateUnitMovement(state, u);
    updateAmmoScavenging(state, u);
  }

  refreshSpotting(state);

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (!u.alive) continue;
    updateUnitCombat(state, u);
  }

  stepProjectiles(state);
  stepVictoryLocationsAndWinConditions(state);

  // Sync UI convenience aliases on units
  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    u.orderType = u.order === 'IDLE' ? 'HOLD' : u.order;
    u.garrisonedBuildingId = u.garrisonBuildingId;
    if (!u.isVehicle) {
      u.turretYaw = u.hullYaw;
    }
  }

  return state;
}

// Deterministic 32-bit FNV-1a hex hash '0x...' for lockstep verification & replay integrity
export function computeStateHash(state) {
  let h = 0x811c9dc5 >>> 0;
  const mixInt = (n) => {
    const v = n | 0;
    h ^= v & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 8) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 16) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 24) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };

  mixInt(state.tick);
  mixInt(state.rngState);
  mixInt(state.done ? 1 : 0);
  mixInt(state.winner === 'orelia' ? 1 : state.winner === 'severia' ? 2 : 0);

  for (let i = 0; i < state.vls.length; i++) {
    const vl = state.vls[i];
    mixInt(Math.round(vl.capture * 100));
    mixInt(vl.owner === 'orelia' ? 1 : vl.owner === 'severia' ? 2 : 0);
  }

  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    mixInt(Math.round(b.hp * 10));
    mixInt(b.state === 'rubbled' ? 2 : b.state === 'cutaway2' ? 1 : 0);
  }

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    mixInt(u.alive ? 1 : 0);
    mixInt(Math.round(u.x * 100));
    mixInt(Math.round(u.z * 100));
    mixInt(Math.round(u.hullYaw * 1000));
    mixInt(Math.round(u.hp * 10));
    mixInt(u.aliveCount);
    mixInt(Math.round(u.morale * 10));
    mixInt(Math.round(u.suppression * 10));
    mixInt(u.ammo);
    mixInt(u.atgmAmmo);
    mixInt(u.eraBlocks);
  }

  return '0x' + h.toString(16).padStart(8, '0').toUpperCase();
}

// Ultra-compact ~15 KB deterministic replay recorder & playback helpers
export function createReplayRecorder(initialOpts = {}) {
  const cleanOpts = {
    seed: (initialOpts.seed ?? 2026) >>> 0,
    playerFaction: initialOpts.playerFaction || 'orelia',
    budget: initialOpts.budget || 1200,
    oreliaLoadout: [...(initialOpts.oreliaLoadout || PRESET_LOADOUTS.orelia)],
    severiaLoadout: [...(initialOpts.severiaLoadout || PRESET_LOADOUTS.severia)],
    autoStartBattle: Boolean(initialOpts.autoStartBattle)
  };

  return {
    format: 'contact-front-replay-v1',
    initialOpts: cleanOpts,
    frames: [], // Sparse [[tick, commands[]], ...]
    finalTick: 0,
    finalHash: null,
    winner: null,
    record(tick, commands) {
      if (Array.isArray(commands) && commands.length > 0) {
        this.frames.push([tick, structuredClone(commands)]);
      }
    },
    finalize(state) {
      this.finalTick = state.tick;
      this.finalHash = computeStateHash(state);
      this.winner = state.winner;
      return this.toJSON();
    },
    toJSON() {
      return {
        format: this.format,
        initialOpts: this.initialOpts,
        frames: this.frames,
        finalTick: this.finalTick,
        finalHash: this.finalHash,
        winner: this.winner
      };
    }
  };
}

export function stepReplayPlayback(replay, targetTick, cachedState = null) {
  const frames = replay?.frames || [];
  let frameMap = replay?._frameMap;
  if (!frameMap) {
    frameMap = new Map();
    for (let i = 0; i < frames.length; i++) {
      const [t, cmds] = frames[i];
      if (!frameMap.has(t)) frameMap.set(t, []);
      frameMap.get(t).push(...cmds);
    }
    if (replay && typeof replay === 'object' && !Object.isFrozen(replay)) {
      Object.defineProperty(replay, '_frameMap', {
        value: frameMap,
        enumerable: false,
        configurable: true
      });
    }
  }

  let st = cachedState;

  if (!st || st.tick > targetTick) {
    st = createGameState({ ...(replay?.initialOpts || {}), autoStartBattle: true });
    const preCmds = frameMap.get(0);
    if (preCmds && preCmds.length > 0) {
      processCommands(st, preCmds);
    }
  }

  while (st.tick < targetTick && !st.done) {
    const nextTickNum = st.tick + 1;
    const cmds = frameMap.get(nextTickNum) || [];
    if (st.phase === 'deploy' && !cmds.some((c) => c.cmd === 'START_BATTLE')) {
      stepGameState(st, [{ cmd: 'START_BATTLE' }, ...cmds]);
    } else {
      stepGameState(st, cmds);
    }
  }

  if (!Object.prototype.hasOwnProperty.call(st, 'state')) {
    Object.defineProperty(st, 'state', {
      get() {
        return this;
      },
      enumerable: false,
      configurable: true
    });
  }
  return st;
}
