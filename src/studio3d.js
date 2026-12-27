import { loadModel } from './assetSource.js';
import { attachModelDecoders } from './game/modelDecoders.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const STUDIO_ASSETS = [
  {
    id: 'infantry',
    name: 'Infantry Fireteam (3-Man)',
    category: 'Characters & Poses',
    polyBudget: '~12,000 tris · 1K PBR GLB',
    scale: '1.8m height · 3-man display',
    description:
      'Sculpted tactical infantry fireteam with 1K PBR camo, plate carriers, helmets, rifles, ATGM launcher, and high-readability IFF armbands. Switch poses and faction palettes below.',
    hasFaction: true,
    hasPoses: true
  },
  {
    id: 'tank',
    name: 'O-72M "Volk" Main Battle Tank',
    category: 'Heavy Armor',
    polyBudget: '~24,000 tris · 1K PBR GLB',
    scale: '6.9m × 3.5m × 2.3m',
    description:
      'Modernized main battle tank with sculpted ERA armor bricks, 125mm smoothbore cannon, smoke dischargers, track shoes, weathered 1K PBR camo, and traversing turret.',
    hasFaction: true
  },
  {
    id: 'ifv',
    name: 'BMP-9 "Viper" Tracked IFV',
    category: 'Mechanized Armor',
    polyBudget: '~20,000 tris · 1K PBR GLB',
    scale: '6.7m × 3.1m × 2.4m',
    description:
      'Low-slung amphibious infantry fighting vehicle featuring a 30mm autocannon turret, mounted ATGM tube, sloped bow glacis, rear troop doors, and 1K weathered PBR armor.',
    hasFaction: true
  },
  {
    id: 'apartment',
    name: 'Khrushchyovka Apartment Block',
    category: 'Modular Architecture',
    polyBudget: '~18,000 tris · 1K PBR GLB',
    scale: '14m × 7.5m × 9.5m (3-story)',
    description:
      'Multi-story precast concrete building with instant roof cutaway revealing interior rooms and stairwells, plus battle-damaged rubbled ruins.',
    hasBuildingState: true
  },
  {
    id: 'bridge',
    name: 'Siversk Steel Truss Bridge Span',
    category: 'Landmark Structure',
    polyBudget: '~22,000 tris · 1K PBR GLB',
    scale: '16m × 7.2m × 5.4m',
    description:
      'Riveted steel Pratt road truss crossing dark rippled river water, complete with cracked wet asphalt deck, concrete abutments, Jersey barriers, sandbags, and shell craters.'
  },
  {
    id: 'forest',
    name: 'Autumn Birch & Pine Forest Set',
    category: 'Foliage & Concealment',
    polyBudget: '~43,900 tris · 1K PBR GLB',
    scale: '12m × 12m tactical grove',
    description:
      'Multi-branch white-barked golden autumn birch and dark evergreen pines with mossy boulders and concealed ATGM ambush team below. Toggle Canopy Fade to test visibility.',
    hasCanopyFade: true
  },
  {
    id: 'btr',
    name: 'BTR-V4 "Korsar" 8×8 IFV',
    category: 'Wheeled Armor',
    polyBudget: '~29,700 tris · 1K PBR GLB',
    scale: '7.4m × 3.0m × 3.6m',
    description:
      'High-speed 8×8 amphibious wheeled IFV with chevron mud-tread tires, armored ballistic shutters, twin ATGM pods, and rotating unmanned 30mm autocannon turret.',
    hasFaction: true
  },
  {
    id: 'officer_drone',
    name: 'Command Section & Recon Quad-Drone',
    category: 'Command & ISR',
    polyBudget: '~15,600 tris · PBR GLB',
    scale: '1.8m squad · 2.4m ISR hover',
    description:
      'The drone helps spot concealed enemies. Allies within 55 m recover morale and shed suppression 35% faster. Press Y to rally shaken infantry.',
    hasFaction: true
  },
  {
    id: 'breach',
    name: 'Urban Breach & Thermobaric Team',
    category: 'Assault Infantry',
    polyBudget: '~17,300 tris · PBR GLB',
    scale: '1.8m height · 3-man CQB',
    description:
      'Heavy-vest urban assault breachers equipped with shoulder-fired thermobaric rocket launcher and suppressed CQB carbines for clearing Khrushchyovka strongpoints.',
    hasFaction: true
  },
  {
    id: 'grain_silo',
    name: 'Riverside Concrete Grain Silo',
    category: 'Map 01 VL4 Fortress',
    polyBudget: '1K PBR Landmark GLB',
    scale: '4-tower silo & mill complex',
    description:
      'Commanding south-bank reinforced concrete grain silo complex with overhead steel conveyor catwalk and brick mill house anchoring Map 01 Victory Location 4.'
  },
  {
    id: 'rural_house',
    name: 'Eastern European Brick Townhouse',
    category: 'Residential Cover',
    polyBudget: '1K PBR Architecture GLB',
    scale: 'Multi-room brick house',
    description:
      'Weathered masonry and timber Eastern European townhouse populating the residential approaches around Siversk Town Square for infantry ambush positions.'
  },
  {
    id: 'ruined_trestle',
    name: 'Collapsed Steel Rail Trestle',
    category: 'Map 01 VL6 Western Ford',
    polyBudget: '1K PBR Landmark GLB',
    scale: 'Twisted girders & stone piers',
    description:
      'Shattered steel railway trestle girders dropping into the shallow western river ford — passable by infantry and amphibious BMP-9s while blocking heavy main battle tanks.'
  },
  {
    id: 'wreck_truck',
    name: 'Roadblock Wreck & Tactical Cover Kit',
    category: 'Battlefield Props & Cover',
    polyBudget: '~39,000+ tris · 5 PBR GLBs',
    scale: 'Burned truck, ammo & barriers',
    description:
      'Composite bridge checkpoint barricade pairing the burned-out military cargo truck wreck, sandbagged 120mm munitions cache, chipped Jersey barrier, and steel Czech hedgehog.'
  },
  {
    id: 'park_gateway_arch',
    name: 'Laurel Gate Stone Park Arch',
    category: 'Map 04 Landmark · US-441',
    polyBudget: '17,628 tris · 1K PBR GLB',
    scale: '24.6m × 7.5m × 10.9m (16.4m clear span)',
    description:
      'Stacked Appalachian river-cobble piers, heavy dark-stained timber gable truss, warm-amber timber lanterns, cedar-shingle hood, and carved LAUREL GATE NATIONAL PARK signboard straddling US-441.'
  },
  {
    id: 'stone_arch_bridge',
    name: 'CCC Double-Arch Stone Bridge',
    category: 'Map 04 Landmark · West Prong',
    polyBudget: '16,388 tris · 1K PBR GLB',
    scale: '34.1m × 15.0m × 6.4m (deck +5.2m)',
    description:
      'Historic 1930s CCC dressed-granite double segmental arch bridge with proud radial voussoirs, pointed river cutwater pier, weathered asphalt US-441 deck, and battle-scuffed masonry parapets.'
  },
  {
    id: 'pillbox_bunker',
    name: 'Reinforced Mountain Pillbox Casemate',
    category: 'Map 04 Fortification · B1–B4',
    polyBudget: '10,010 tris · 1K PBR GLB',
    scale: '10.0m × 8.0m × 3.5m (90% cover)',
    description:
      'Low-slung reinforced concrete & Ocoee sandstone casemate with overhanging concrete blast brow, curved burlap sandbag glacis, mossy earth roof camouflage, and recessed +Z firing embrasure.'
  },
  {
    id: 'visitor_lodge',
    name: 'Sugarlands Stone & Log Visitor Lodge',
    category: 'Map 04 VL5 Citadel HQ',
    polyBudget: '19,538 tris · 1K PBR GLB',
    scale: '24.1m × 14.1m × 11.5m (2-story)',
    description:
      'Two-story sandstone-and-log National Park HQ citadel with steep cedar-shingle gable roof, 4 dormers, tapering river-stone chimney, flagstone entry portico, and warm amber glowing windows.'
  }
];

export const INFANTRY_POSES = [
  { id: 'standing', label: 'Standing Ready' },
  { id: 'crouched', label: 'Crouched Firing' },
  { id: 'prone', label: 'Prone Suppressed' },
  { id: 'sprint', label: 'Advancing Sprint' },
  { id: 'atgm', label: 'ATGM Kneeling' }
];

export const CAMERA_PRESETS = {
  cc2: { label: 'CC2 Classic (68°)', pos: [0, 12.2, 5.1], target: [0, 0.8, 0] },
  top: { label: 'Top-Down (90°)', pos: [0, 14.5, 0.01], target: [0, 0.4, 0] },
  iso: { label: 'Isometric 3/4', pos: [8.8, 7.6, 8.8], target: [0, 0.9, 0] },
  front: { label: 'Front', pos: [0, 2.4, 11.2], target: [0, 1.0, 0] },
  side: { label: 'Side', pos: [11.2, 2.4, 0], target: [0, 1.0, 0] },
  rear: { label: 'Rear', pos: [0, 2.6, -11.2], target: [0, 1.0, 0] }
};

function makeMat(color, roughness = 0.82, metalness = 0.08, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function factionColors(faction) {
  if (faction === 'severia') {
    return {
      uniform: 0x2f4331,
      gear: 0x223024,
      hull: 0x344634,
      era: 0x273628,
      iff: 0xd93838,
      ring: 0xe04242
    };
  }
  return {
    uniform: 0x5c5b3e,
    gear: 0x474530,
    hull: 0x555b3e,
    era: 0x454a32,
    iff: 0xf2bf30,
    ring: 0xf2bf30
  };
}

function buildSoldier(faction, pose, offsetX = 0, offsetZ = 0, showRing = true) {
  const pal = factionColors(faction);
  const g = new THREE.Group();
  g.position.set(offsetX, 0, offsetZ);

  const uniMat = makeMat(pal.uniform, 0.9, 0.04);
  const gearMat = makeMat(pal.gear, 0.85, 0.08);
  const skinMat = makeMat(0xc59a7a, 0.78, 0.02);
  const bootMat = makeMat(0x2a2520, 0.9, 0.05);
  const gunMat = makeMat(0x232528, 0.55, 0.55);
  const iffMat = new THREE.MeshStandardMaterial({
    color: pal.iff,
    roughness: 0.45,
    metalness: 0.05,
    emissive: pal.iff,
    emissiveIntensity: 0.18
  });

  if (showRing) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 28),
      new THREE.MeshBasicMaterial({ color: pal.ring, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.name = 'tactical-ring';
    g.add(ring);
  }

  const body = new THREE.Group();
  g.add(body);

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.2), uniMat);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.2), uniMat);
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.28), bootMat);
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.28), bootMat);
  leftBoot.position.set(0, -0.34, 0.04);
  rightBoot.position.set(0, -0.34, 0.04);
  leftLeg.add(leftBoot);
  rightLeg.add(rightBoot);

  // Torso + plate carrier + backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.26), uniMat);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.46, 0.31), gearMat);
  vest.position.y = 0.03;
  torso.add(vest);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), gearMat);
  pack.position.set(0, 0.04, -0.22);
  torso.add(pack);

  // Head + tactical helmet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
  head.position.set(0, 0.46, 0.01);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), gearMat);
  helmet.position.set(0, 0.03, 0);
  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), gunMat);
  nvgMount.position.set(0, 0.09, 0.16);
  helmet.add(nvgMount);
  head.add(helmet);
  torso.add(head);

  // Arms + bright IFF armband
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.15), uniMat);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.15), uniMat);
  const iffBandL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.17), iffMat);
  iffBandL.position.y = 0.07;
  leftArm.add(iffBandL);
  const iffBandR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.17), iffMat);
  iffBandR.position.y = 0.07;
  rightArm.add(iffBandR);

  // Weapon: Rifle or ATGM tube
  const weapon = new THREE.Group();
  if (pose === 'atgm') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.32, 12), makeMat(0x3b4432, 0.65, 0.35));
    tube.rotation.x = Math.PI / 2;
    const capFront = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.14, 12), gunMat);
    capFront.rotation.x = Math.PI / 2;
    capFront.position.z = 0.62;
    const capRear = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.14, 12), gunMat);
    capRear.rotation.x = Math.PI / 2;
    capRear.position.z = -0.62;
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.22), gunMat);
    optic.position.set(-0.1, 0.04, 0.15);
    weapon.add(tube, capFront, capRear, optic);
  } else {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.58), gunMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), gunMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, 0.45);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.07), gunMat);
    mag.position.set(0, -0.12, 0.1);
    mag.rotation.x = 0.22;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.24), gunMat);
    stock.position.set(0, -0.02, -0.34);
    weapon.add(receiver, barrel, mag, stock);
  }

  body.add(leftLeg, rightLeg, torso, leftArm, rightArm, weapon);

  // Apply pose transformations
  if (pose === 'standing') {
    leftLeg.position.set(-0.12, 0.42, 0);
    rightLeg.position.set(0.12, 0.42, 0.04);
    torso.position.set(0, 1.04, 0);
    leftArm.position.set(-0.26, 1.06, 0.12);
    leftArm.rotation.set(-0.68, 0, -0.18);
    rightArm.position.set(0.24, 1.04, 0.12);
    rightArm.rotation.set(-0.82, 0, 0.12);
    weapon.position.set(0.08, 1.05, 0.34);
    weapon.rotation.set(0.1, -0.18, 0);
  } else if (pose === 'crouched') {
    leftLeg.position.set(-0.14, 0.32, 0.14);
    leftLeg.rotation.x = -0.75;
    rightLeg.position.set(0.14, 0.26, -0.12);
    rightLeg.rotation.x = 0.72;
    torso.position.set(0, 0.78, 0.04);
    torso.rotation.x = 0.2;
    leftArm.position.set(-0.24, 0.84, 0.22);
    leftArm.rotation.set(-1.25, 0.25, 0);
    rightArm.position.set(0.24, 0.82, 0.16);
    rightArm.rotation.set(-1.32, -0.1, 0);
    weapon.position.set(0.06, 0.9, 0.42);
  } else if (pose === 'prone') {
    body.rotation.x = Math.PI / 2 - 0.1;
    body.position.set(0, 0.22, -0.32);
    leftLeg.position.set(-0.14, 0.38, 0);
    rightLeg.position.set(0.14, 0.38, 0);
    torso.position.set(0, 1.0, 0);
    head.rotation.x = -1.1;
    leftArm.position.set(-0.24, 1.08, 0.18);
    leftArm.rotation.set(-1.2, 0.25, 0);
    rightArm.position.set(0.24, 1.08, 0.18);
    rightArm.rotation.set(-1.2, -0.2, 0);
    weapon.position.set(0.02, 1.12, 0.42);
    weapon.rotation.x = -1.45;
    // Sandbag cover in front of prone soldier
    const bagMat = makeMat(0x8a7d63, 0.95, 0);
    for (let i = 0; i < 3; i++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.22), bagMat);
      bag.position.set((i - 1) * 0.36, 0.08, 0.62);
      bag.rotation.y = (i - 1) * 0.18;
      g.add(bag);
    }
  } else if (pose === 'sprint') {
    leftLeg.position.set(-0.12, 0.44, 0.18);
    leftLeg.rotation.x = -0.52;
    rightLeg.position.set(0.12, 0.42, -0.2);
    rightLeg.rotation.x = 0.56;
    torso.position.set(0, 1.02, 0.08);
    torso.rotation.x = 0.34;
    leftArm.position.set(-0.25, 1.02, 0.22);
    leftArm.rotation.set(-0.95, 0.2, -0.15);
    rightArm.position.set(0.24, 1.0, 0.18);
    rightArm.rotation.set(-0.75, -0.2, 0.1);
    weapon.position.set(0.02, 0.98, 0.42);
    weapon.rotation.set(0.25, -0.45, 0.2);
  } else if (pose === 'atgm') {
    leftLeg.position.set(-0.15, 0.32, 0.14);
    leftLeg.rotation.x = -0.78;
    rightLeg.position.set(0.15, 0.26, -0.14);
    rightLeg.rotation.x = 0.8;
    torso.position.set(0, 0.78, 0);
    torso.rotation.x = 0.08;
    leftArm.position.set(-0.22, 0.92, 0.2);
    leftArm.rotation.set(-1.35, 0.35, 0);
    rightArm.position.set(0.26, 0.94, 0.16);
    rightArm.rotation.set(-1.42, -0.15, 0);
    weapon.position.set(0.24, 1.06, 0.15);
  }

  g.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'tactical-ring') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

function buildInfantrySquad(faction, pose) {
  const group = new THREE.Group();
  const poses =
    pose === 'atgm'
      ? ['atgm', 'crouched', 'prone']
      : [pose, pose, pose === 'standing' ? 'crouched' : pose];
  group.add(buildSoldier(faction, poses[0], 0, 0.55));
  group.add(buildSoldier(faction, poses[1], -1.35, -0.55));
  group.add(buildSoldier(faction, poses[2], 1.35, -0.45));
  return group;
}

function buildTank(faction) {
  const pal = factionColors(faction);
  const g = new THREE.Group();
  const hullMat = makeMat(pal.hull, 0.72, 0.28);
  const eraMat = makeMat(pal.era, 0.78, 0.22);
  const trackMat = makeMat(0x202122, 0.88, 0.35);
  const steelMat = makeMat(0x3a3e40, 0.5, 0.65);
  const iffMat = new THREE.MeshStandardMaterial({
    color: pal.iff,
    roughness: 0.45,
    emissive: pal.iff,
    emissiveIntensity: 0.16
  });

  // Main hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 6.2), hullMat);
  hull.position.y = 0.86;
  g.add(hull);

  // Sloped front glacis
  const glacis = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.35, 1.55), hullMat);
  glacis.position.set(0, 1.06, 2.75);
  glacis.rotation.x = 0.34;
  g.add(glacis);

  // Rear engine louvres
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.9), makeMat(0x282b27, 0.82, 0.3));
  deck.position.set(0, 1.32, -1.9);
  g.add(deck);

  // Tracks & 6 road wheels per side
  [-1.58, 1.58].forEach((sideX) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 6.45), trackMat);
    track.position.set(sideX, 0.45, 0);
    g.add(track);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 6.1), hullMat);
    skirt.position.set(sideX + Math.sign(sideX) * 0.28, 0.85, 0);
    g.add(skirt);

    // Side ERA bricks
    for (let i = 0; i < 9; i++) {
      const brick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.46), eraMat);
      brick.position.set(sideX + Math.sign(sideX) * 0.36, 0.88, -1.7 + i * 0.52);
      g.add(brick);
    }

    // Faction IFF stripe on side skirt
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.24, 0.6), iffMat);
    stripe.position.set(sideX + Math.sign(sideX) * 0.37, 0.88, -2.35);
    g.add(stripe);

    for (let w = 0; w < 6; w++) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.62, 14), steelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sideX, 0.34, -2.35 + w * 0.94);
      g.add(wheel);
    }
  });

  // Frontal ERA brick array
  for (let c = -3; c <= 3; c++) {
    const brick = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.42), eraMat);
    brick.position.set(c * 0.42, 1.24, 2.65);
    brick.rotation.x = 0.34;
    g.add(brick);
  }

  // Rotating turret group
  const turretGroup = new THREE.Group();
  turretGroup.name = 'animated-turret';
  turretGroup.position.set(0, 1.38, 0.25);

  const turretCore = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.48, 0.68, 8), hullMat);
  turretCore.position.y = 0.32;
  turretGroup.add(turretCore);

  // Turret wedge ERA cheeks
  [-0.78, 0.78].forEach((sx) => {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.46, 0.85), eraMat);
    cheek.position.set(sx, 0.32, 0.92);
    cheek.rotation.y = Math.sign(sx) * -0.42;
    turretGroup.add(cheek);
  });

  // Main 125mm cannon + bore evacuator
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 5.2, 12), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.36, 3.15);
  turretGroup.add(barrel);

  const evac = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.72, 12), hullMat);
  evac.rotation.x = Math.PI / 2;
  evac.position.set(0, 0.36, 2.85);
  turretGroup.add(evac);

  // Commander cupola & HMG
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.22, 12), eraMat);
  cupola.position.set(0.42, 0.74, -0.2);
  turretGroup.add(cupola);
  const hmg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 8), trackMat);
  hmg.rotation.x = Math.PI / 2;
  hmg.position.set(0.46, 0.95, 0.3);
  turretGroup.add(hmg);

  // Top IFF tactical chevron on turret roof
  const roofIff = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.18), iffMat);
  roofIff.position.set(-0.15, 0.68, -0.58);
  turretGroup.add(roofIff);

  g.add(turretGroup);

  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

function buildIFV(faction) {
  const pal = factionColors(faction);
  const g = new THREE.Group();
  const hullMat = makeMat(pal.hull, 0.74, 0.26);
  const darkMat = makeMat(pal.era, 0.8, 0.2);
  const trackMat = makeMat(0x202224, 0.88, 0.32);
  const steelMat = makeMat(0x3b3f42, 0.5, 0.65);
  const iffMat = new THREE.MeshStandardMaterial({
    color: pal.iff,
    roughness: 0.45,
    emissive: pal.iff,
    emissiveIntensity: 0.18
  });

  // Low sleek IFV hull
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.72, 6.2), hullMat);
  lowerHull.position.y = 0.76;
  g.add(lowerHull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.44, 4.6), hullMat);
  upperDeck.position.set(0, 1.24, -0.45);
  g.add(upperDeck);

  // Sharp amphibious nose glacis
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.3, 2.0), hullMat);
  nose.position.set(0, 1.12, 2.35);
  nose.rotation.x = 0.34;
  g.add(nose);

  // Twin rear troop doors
  [-0.56, 0.56].forEach((dx) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.12), darkMat);
    door.position.set(dx, 0.98, -3.12);
    g.add(door);
  });

  // Tracks & wheels
  [-1.36, 1.36].forEach((sx) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 6.0), trackMat);
    track.position.set(sx, 0.38, -0.05);
    g.add(track);
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 6.1), hullMat);
    fender.position.set(sx, 0.84, -0.05);
    g.add(fender);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 1.15), iffMat);
    stripe.position.set(sx + Math.sign(sx) * 0.24, 1.06, 0.8);
    g.add(stripe);
    for (let w = 0; w < 6; w++) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.5, 12), steelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.3, -2.2 + w * 0.88);
      g.add(wheel);
    }
  });

  // 30mm autocannon turret + ATGM launcher pod
  const turret = new THREE.Group();
  turret.name = 'animated-turret';
  turret.position.set(0, 1.46, 0.05);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 1.06, 0.52, 8), darkMat);
  dome.position.y = 0.26;
  turret.add(dome);

  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.058, 3.3, 10), steelMat);
  cannon.rotation.x = Math.PI / 2;
  cannon.position.set(0, 0.28, 2.05);
  turret.add(cannon);

  const atgmPod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.4, 10), makeMat(0x4a523e, 0.65, 0.3));
  atgmPod.rotation.x = Math.PI / 2 - 0.06;
  atgmPod.position.set(0.68, 0.64, 0.15);
  turret.add(atgmPod);

  const iffTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.22), iffMat);
  iffTop.position.set(0, 0.54, -0.25);
  turret.add(iffTop);

  g.add(turret);

  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

function buildApartment(state = 'intact') {
  const g = new THREE.Group();
  const concreteMat = makeMat(0x939087, 0.92, 0.04);
  const darkConcrete = makeMat(0x636058, 0.95, 0.05);
  const floorMat = makeMat(0x7c6a54, 0.9, 0.02);
  const roofMat = makeMat(0x55524c, 0.88, 0.12);
  const winMat = makeMat(0x212930, 0.35, 0.4);
  const rustMat = makeMat(0x634031, 0.85, 0.25);

  const W = 9.2;
  const D = 5.0;
  const floorH = 2.05;
  const stories = state === 'cutaway1' ? 1 : state === 'cutaway2' ? 2 : 3;

  // Base foundation plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.28, D + 0.5), darkConcrete);
  base.position.y = 0.14;
  g.add(base);

  if (state === 'intact') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, floorH * 3, D), concreteMat);
    body.position.y = 0.28 + (floorH * 3) / 2;
    g.add(body);

    // Pitched Soviet corrugated roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.72, 1.35, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.06, 1, D / W);
    roof.position.y = 0.28 + floorH * 3 + 0.65;
    g.add(roof);

    // Windows & balconies
    for (let f = 0; f < 3; f++) {
      for (let i = -3; i <= 3; i++) {
        [-D / 2 - 0.02, D / 2 + 0.02].forEach((zPos) => {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.95, 0.08), winMat);
          win.position.set(i * 1.22, 1.25 + f * floorH, zPos);
          g.add(win);
        });
      }
      if (f > 0) {
        [-1.22, 1.22].forEach((bx) => {
          const balc = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 0.55), rustMat);
          balc.position.set(bx, 0.92 + f * floorH, D / 2 + 0.26);
          g.add(balc);
        });
      }
    }
  } else if (state === 'cutaway2' || state === 'cutaway1') {
    const h = floorH * stories;
    // Outer shell walls (hollow interior!)
    const wallT = 0.28;
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.18, D - 0.2), floorMat);
    floorSlab.position.y = 0.28 + h - floorH + 0.09;
    g.add(floorSlab);

    if (stories > 1) {
      const lowerShell = new THREE.Mesh(new THREE.BoxGeometry(W, floorH, D), concreteMat);
      lowerShell.position.y = 0.28 + floorH / 2;
      g.add(lowerShell);
    }

    const topBaseY = 0.28 + (stories - 1) * floorH;
    const cutH = floorH * 0.78;
    // 4 perimeter cutaway walls
    const backW = new THREE.Mesh(new THREE.BoxGeometry(W, cutH, wallT), concreteMat);
    backW.position.set(0, topBaseY + cutH / 2, -D / 2 + wallT / 2);
    const frontW = new THREE.Mesh(new THREE.BoxGeometry(W, cutH, wallT), concreteMat);
    frontW.position.set(0, topBaseY + cutH / 2, D / 2 - wallT / 2);
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(wallT, cutH, D), concreteMat);
    leftW.position.set(-W / 2 + wallT / 2, topBaseY + cutH / 2, 0);
    const rightW = new THREE.Mesh(new THREE.BoxGeometry(wallT, cutH, D), concreteMat);
    rightW.position.set(W / 2 - wallT / 2, topBaseY + cutH / 2, 0);
    g.add(backW, frontW, leftW, rightW);

    // Interior room partition walls & central hallway
    [-2.0, 2.0].forEach((px) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.18, cutH * 0.92, D - 0.8), darkConcrete);
      part.position.set(px, topBaseY + (cutH * 0.92) / 2, 0);
      g.add(part);
    });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, cutH * 0.88, 0.18), darkConcrete);
    hall.position.set(0, topBaseY + (cutH * 0.88) / 2, -0.3);
    g.add(hall);

    // Stairwell steps in center-back
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.34), darkConcrete);
      step.position.set(0, topBaseY + 0.15 + s * 0.24, -1.6 + s * 0.32);
      g.add(step);
    }

    // Put two tiny defending soldiers inside the cutaway floor!
    const defender = buildSoldier('orelia', 'crouched', -3.1, 1.0, true);
    defender.scale.setScalar(0.72);
    defender.position.y = topBaseY + 0.18;
    g.add(defender);
  } else {
    // Rubbled / battle-damaged state
    const leftIntact = new THREE.Mesh(new THREE.BoxGeometry(W * 0.48, floorH * 2.1, D), concreteMat);
    leftIntact.position.set(-W * 0.24, 0.28 + floorH * 1.05, 0);
    g.add(leftIntact);

    const brokenWall = new THREE.Mesh(new THREE.BoxGeometry(W * 0.44, floorH * 0.85, 0.32), darkConcrete);
    brokenWall.position.set(W * 0.22, 0.28 + floorH * 0.42, -D / 2 + 0.2);
    g.add(brokenWall);

    // Rubble mound + scattered concrete chunks
    for (let i = 0; i < 42; i++) {
      const rx = 0.2 + ((Math.sin(i * 17.3) + 1) * 0.5) * 4.4;
      const rz = -2.6 + ((Math.sin(i * 31.7) + 1) * 0.5) * 5.2;
      const sz = 0.35 + (i % 4) * 0.22;
      const chunk = new THREE.Mesh(
        new THREE.DodecahedronGeometry(sz, 0),
        i % 3 === 0 ? rustMat : darkConcrete
      );
      chunk.position.set(rx, 0.3 + (i % 5) * 0.28, rz);
      chunk.rotation.set(i, i * 0.7, i * 0.3);
      g.add(chunk);
    }
  }

  g.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'tactical-ring') {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

function buildBridge() {
  const g = new THREE.Group();
  const steelMat = makeMat(0x3f4347, 0.58, 0.62);
  const deckMat = makeMat(0x33363b, 0.9, 0.08);
  const concreteMat = makeMat(0x7c7b74, 0.92, 0.05);
  const waterMat = makeMat(0x1f303c, 0.28, 0.22);
  const sandbagMat = makeMat(0x8e8065, 0.95, 0);

  // River water plane beneath bridge
  const water = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.12, 13.5), waterMat);
  water.position.y = 0.06;
  water.name = 'bridge-water';
  g.add(water);

  // Concrete abutments
  [-5.6, 5.6].forEach((z) => {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.9, 2.2), concreteMat);
    abut.position.set(0, 0.95, z);
    g.add(abut);
  });

  // Asphalt roadway deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 13.2), deckMat);
  deck.position.y = 1.85;
  deck.name = 'bridge-deck';
  g.add(deck);

  // Yellow dashed lane line
  for (let z = -5.2; z <= 5.2; z += 1.9) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.95), makeMat(0xcbb97a, 0.85, 0));
    dash.position.set(0, 2.03, z);
    g.add(dash);
  }

  // Steel Pratt truss sides & overhead cross-bracing
  [-2.65, 2.65].forEach((sx) => {
    const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 8.2), steelMat);
    topChord.position.set(sx, 4.65, 0);
    g.add(topChord);

    const botChord = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 11.4), steelMat);
    botChord.position.set(sx, 2.08, 0);
    g.add(botChord);

    for (let z = -4.0; z <= 4.0; z += 2.0) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.22), steelMat);
      post.position.set(sx, 3.35, z);
      g.add(post);
    }

    // Sloped end portals
    [-4.8, 4.8].forEach((ez) => {
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), steelMat);
      diag.position.set(sx, 3.35, ez);
      diag.rotation.x = Math.sign(ez) * -0.52;
      g.add(diag);
    });

    // Diagonal truss webs
    for (let z = -3.0; z <= 3.0; z += 2.0) {
      const web = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.16), steelMat);
      web.position.set(sx, 3.35, z);
      web.rotation.x = z < 0 ? 0.65 : -0.65;
      g.add(web);
    }
  });

  // Overhead crossbeams
  for (let z = -4.0; z <= 4.0; z += 2.0) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.2, 0.2), steelMat);
    beam.position.set(0, 4.65, z);
    g.add(beam);
  }

  // Concrete Jersey barriers & sandbag positions on bridge
  const barrier1 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.72, 0.42), concreteMat);
  barrier1.position.set(-1.3, 2.38, 2.3);
  barrier1.rotation.y = 0.22;
  const barrier2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.72, 0.42), concreteMat);
  barrier2.position.set(1.35, 2.38, -2.1);
  barrier2.rotation.y = -0.25;
  g.add(barrier1, barrier2);

  for (let i = 0; i < 4; i++) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.25, 0.34), sandbagMat);
    bag.position.set(1.5 - i * 0.45, 2.15, 4.35);
    g.add(bag);
  }

  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

function buildForest(canopyFade = false) {
  const g = new THREE.Group();
  const groundMat = makeMat(0x3f432c, 0.96, 0.02);
  const birchBark = makeMat(0xd4d0c5, 0.9, 0.02);
  const pineBark = makeMat(0x4b3828, 0.92, 0.02);
  const rockMat = makeMat(0x63645f, 0.92, 0.05);

  const canopyOpts = {
    transparent: canopyFade,
    opacity: canopyFade ? 0.28 : 1.0,
    depthWrite: !canopyFade
  };
  const goldMat = makeMat(0xc7922e, 0.88, 0.02, canopyOpts);
  const ochreMat = makeMat(0xa86f24, 0.9, 0.02, canopyOpts);
  const pineMat = makeMat(0x274027, 0.9, 0.02, canopyOpts);

  // Mossy forest patch
  const patch = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.8, 0.22, 24), groundMat);
  patch.position.y = 0.11;
  g.add(patch);

  // Birch trees
  const birches = [
    [-2.5, -1.8, 1.15],
    [2.2, -1.4, 1.0],
    [-1.4, 2.4, 0.95],
    [2.6, 1.9, 1.1]
  ];
  birches.forEach(([x, z, sc], idx) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * sc, 0.16 * sc, 3.8 * sc, 8), birchBark);
    trunk.position.set(x, 1.9 * sc, z);
    g.add(trunk);

    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45 * sc, 1), idx % 2 === 0 ? goldMat : ochreMat);
    crown1.position.set(x, 3.8 * sc, z);
    crown1.scale.set(1.1, 0.85, 1.0);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05 * sc, 1), goldMat);
    crown2.position.set(x + 0.55, 4.4 * sc, z - 0.35);
    g.add(crown1, crown2);
  });

  // Evergreen pines
  const pines = [
    [0.2, -2.7, 1.1],
    [-3.1, 0.6, 1.0],
    [0.6, 2.6, 0.9]
  ];
  pines.forEach(([x, z, sc]) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.2 * sc, 2.2 * sc, 8), pineBark);
    trunk.position.set(x, 1.1 * sc, z);
    g.add(trunk);

    for (let t = 0; t < 3; t++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.6 - t * 0.35) * sc, 1.8 * sc, 7), pineMat);
      cone.position.set(x, (2.2 + t * 1.15) * sc, z);
      g.add(cone);
    }
  });

  // Tactical boulders & hidden ATGM ambush team underneath!
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), rockMat);
  rock.position.set(-0.7, 0.45, 0.2);
  rock.scale.set(1.3, 0.65, 1.0);
  g.add(rock);

  const scout1 = buildSoldier('orelia', 'atgm', 0.35, 0.15, true);
  const scout2 = buildSoldier('orelia', 'prone', -0.55, 1.1, true);
  g.add(scout1, scout2);

  g.traverse((obj) => {
    if (obj.isMesh && obj.name !== 'tactical-ring') {
      obj.castShadow = !canopyFade || !obj.material.transparent;
      obj.receiveShadow = true;
    }
  });
  return g;
}

class Software3DRenderer {
  constructor(canvas) {
    this.domElement = canvas;
    this.ctx = canvas.getContext('2d');
    this.pixelRatio = 1;
    this.width = 640;
    this.height = 400;
    this.shadowMap = { enabled: false, type: THREE.PCFShadowMap };
    this.capabilities = { maxTextureSize: 2048 };
    this._vp = new THREE.Matrix4();
    this._v0 = new THREE.Vector3();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._e1 = new THREE.Vector3();
    this._e2 = new THREE.Vector3();
    this._norm = new THREE.Vector3();
    this._cent = new THREE.Vector3();
    this._p0 = new THREE.Vector4();
    this._p1 = new THREE.Vector4();
    this._p2 = new THREE.Vector4();
    this._sunDir = new THREE.Vector3(11, 18, 9).normalize();
    this._studio = null;
  }

  setStudioRefs(studio) {
    this._studio = studio;
  }

  getContext() {
    if (!this.ctx) return null;
    if (!this._compatCtx) {
      this._compatCtx = {
        isSoftwareFallback: true,
        isContextLost: () => !this.ctx,
        getError: () => 0,
        getParameter: () => 'Canvas2D Software 3D Fallback'
      };
    }
    return this._compatCtx;
  }

  setPixelRatio(pr) {
    this.pixelRatio = Math.max(0.5, Math.min(2, pr || 1));
  }

  setSize(w, h, updateStyle = true) {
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

  _project(vec3, outArr) {
    const p = this._p0.set(vec3.x, vec3.y, vec3.z, 1).applyMatrix4(this._vp);
    if (p.w <= 0.001) return false;
    const invW = 1 / p.w;
    const nx = p.x * invW;
    const ny = p.y * invW;
    const nz = p.z * invW;
    if (nz < -1.15 || nz > 1.15) return false;
    outArr[0] = (nx * 0.5 + 0.5) * this.width;
    outArr[1] = (0.5 - ny * 0.5) * this.height;
    outArr[2] = nz;
    outArr[3] = p.w;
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

    // Background fill
    const bg = scene.background && scene.background.isColor ? `#${scene.background.getHexString()}` : '#16191d';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const studio = this._studio;
    const sunDir = studio?.sun ? this._sunDir.copy(studio.sun.position).normalize() : this._sunDir;
    const blast = studio?.blastLight;
    const blastInt = blast ? blast.intensity : 0;
    const muzzle = studio?.muzzleLight;
    const muzzleInt = muzzle ? muzzle.intensity : 0;
    const impact = studio?.impactLight;
    const impactInt = impact ? impact.intensity : 0;

    // 1. Studio floor circle + grid
    if (studio?.floor?.visible) {
      const segs = 36;
      const rad = 14;
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = [];
        if (this._project(this._v0.set(Math.cos(a) * rad, 0, Math.sin(a) * rad), p)) pts.push(p);
      }
      if (pts.length > 2) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        ctx.fillStyle = '#22262b';
        ctx.fill();
      }
    }

    if (studio?.grid?.visible) {
      const a = [];
      const b = [];
      ctx.lineWidth = 1;
      for (let g = -12; g <= 12; g += 1) {
        ctx.strokeStyle = g === 0 ? 'rgba(92, 106, 120, 0.55)' : 'rgba(54, 62, 70, 0.42)';
        if (this._project(this._v0.set(g, 0.01, -12), a) && this._project(this._v1.set(g, 0.01, 12), b)) {
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
        if (this._project(this._v0.set(-12, 0.01, g), a) && this._project(this._v1.set(12, 0.01, g), b)) {
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
      }
    }

    // 2. Collect and depth-sort all asset triangles
    const tris = [];
    const vp = this._vp;
    const v0 = this._v0;
    const v1 = this._v1;
    const v2 = this._v2;
    const e1 = this._e1;
    const e2 = this._e2;
    const norm = this._norm;
    const cent = this._cent;
    const p0 = this._p0;
    const p1 = this._p1;
    const p2 = this._p2;

    if (studio?.assetGroup) {
      studio.assetGroup.traverse((obj) => {
        if (!obj.visible || !obj.isMesh || !obj.geometry) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat) return;
        const posAttr = obj.geometry.attributes?.position;
        if (!posAttr) return;

        const indexAttr = obj.geometry.index;
        const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
        // Smart triangle stride keeps high-poly 25k-tri sculpted GLB models responsive in software fallback
        const stride = triCount > 1400 ? Math.ceil(triCount / 900) : 1;
        const mw = obj.matrixWorld;
        const col = mat.color || new THREE.Color(0x888888);
        const br = col.r * 255;
        const bgc = col.g * 255;
        const bb = col.b * 255;
        const alpha = mat.transparent ? (mat.opacity ?? 1) : 1;
        const doubleSided = mat.side === THREE.DoubleSide;
        const isBasic = !!mat.isMeshBasicMaterial;
        const em = mat.emissive && mat.emissiveIntensity ? mat.emissive : null;
        const emI = mat.emissiveIntensity || 0;

        for (let t = 0; t < triCount; t += stride) {
          const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
          const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

          v0.fromBufferAttribute(posAttr, i0).applyMatrix4(mw);
          v1.fromBufferAttribute(posAttr, i1).applyMatrix4(mw);
          v2.fromBufferAttribute(posAttr, i2).applyMatrix4(mw);

          p0.set(v0.x, v0.y, v0.z, 1).applyMatrix4(vp);
          p1.set(v1.x, v1.y, v1.z, 1).applyMatrix4(vp);
          p2.set(v2.x, v2.y, v2.z, 1).applyMatrix4(vp);
          if (p0.w <= 0.01 || p1.w <= 0.01 || p2.w <= 0.01) continue;

          const x0 = ((p0.x / p0.w) * 0.5 + 0.5) * W;
          const y0 = (0.5 - (p0.y / p0.w) * 0.5) * H;
          const x1 = ((p1.x / p1.w) * 0.5 + 0.5) * W;
          const y1 = (0.5 - (p1.y / p1.w) * 0.5) * H;
          const x2 = ((p2.x / p2.w) * 0.5 + 0.5) * W;
          const y2 = (0.5 - (p2.y / p2.w) * 0.5) * H;

          const cross = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
          if (!doubleSided && cross >= 0) continue;

          const zAvg = (p0.z / p0.w + p1.z / p1.w + p2.z / p2.w) / 3;
          if (zAvg < -1.05 || zAvg > 1.05) continue;

          let r = br;
          let g = bgc;
          let b = bb;
          if (!isBasic) {
            e1.subVectors(v1, v0);
            e2.subVectors(v2, v0);
            norm.crossVectors(e1, e2).normalize();
            const ndl = Math.max(0, norm.dot(sunDir));
            const hemi = 0.36 + 0.24 * (norm.y * 0.5 + 0.5);
            const lit = hemi + ndl * 0.78;
            r = br * lit;
            g = bgc * lit;
            b = bb * lit;
            if (em) {
              r += em.r * 255 * emI;
              g += em.g * 255 * emI;
              b += em.b * 255 * emI;
            }
            if (blastInt > 0.5 || muzzleInt > 0.5 || impactInt > 0.5) {
              cent.set((v0.x + v1.x + v2.x) / 3, (v0.y + v1.y + v2.y) / 3, (v0.z + v1.z + v2.z) / 3);
              if (blastInt > 0.5) {
                const d2 = cent.distanceToSquared(blast.position) + 1.4;
                const att = Math.min(1.4, (blastInt * 0.14) / d2);
                r += 255 * att * 0.95;
                g += 135 * att * 0.75;
                b += 35 * att * 0.4;
              }
              if (muzzleInt > 0.5) {
                const d2 = cent.distanceToSquared(muzzle.position) + 1.0;
                const att = Math.min(0.8, (muzzleInt * 0.1) / d2);
                r += 255 * att;
                g += 210 * att;
                b += 110 * att;
              }
              if (impactInt > 0.5) {
                const d2 = cent.distanceToSquared(impact.position) + 0.8;
                const att = Math.min(0.8, (impactInt * 0.1) / d2);
                r += 255 * att;
                g += 185 * att;
                b += 95 * att;
              }
            }
          }

          const ri = Math.max(0, Math.min(255, r | 0));
          const gi = Math.max(0, Math.min(255, g | 0));
          const bi = Math.max(0, Math.min(255, b | 0));
          const fill = alpha < 0.99 ? `rgba(${ri},${gi},${bi},${alpha.toFixed(2)})` : `rgb(${ri},${gi},${bi})`;
          tris.push({ x0, y0, x1, y1, x2, y2, z: zAvg, fill, transparent: alpha < 0.99 });
        }
      });
    }

    tris.sort((a, b) => {
      if (a.transparent !== b.transparent) return a.transparent ? 1 : -1;
      return b.z - a.z;
    });

    for (let i = 0; i < tris.length; i++) {
      const tr = tris[i];
      ctx.beginPath();
      ctx.moveTo(tr.x0, tr.y0);
      ctx.lineTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.closePath();
      ctx.fillStyle = tr.fill;
      ctx.fill();
    }

    // 3. Render active VFX items in software mode (ground decals/rings first, then rising fireballs, smoke, sparks, tracers)
    if (studio?.vfxItems?.length) {
      const pA = [];
      const pB = [];
      const scaleFactor = camera.isOrthographicCamera
        ? H / Math.max(1, (camera.top - camera.bottom) / (camera.zoom || 1))
        : (H * 0.5) / Math.tan(THREE.MathUtils.degToRad((camera.fov || 34) * 0.5));

      const drawOrder = [
        (it) => it.kind === 'crater' || it.kind === 'dustRing' || it.kind === 'shock',
        (it) => it.kind !== 'crater' && it.kind !== 'dustRing' && it.kind !== 'shock'
      ];

      for (const pred of drawOrder) {
      for (let i = 0; i < studio.vfxItems.length; i++) {
        const item = studio.vfxItems[i];
        if (!pred(item) || !item.mesh?.visible || item.age < 0) continue;
        const p = Math.max(0, Math.min(1, item.age / item.maxAge));
        if (!this._project(item.mesh.position, pA)) continue;
        const pxPerUnit = camera.isOrthographicCamera ? scaleFactor : scaleFactor / Math.max(0.5, pA[3]);

        if (item.kind === 'crater') {
          const rx = item.mesh.scale.x * pxPerUnit;
          ctx.fillStyle = `rgba(14,12,10,${(0.7 * (1 - Math.max(0, (p - 0.72) / 0.28))).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(pA[0], pA[1], rx, rx * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (item.kind === 'shock' || item.kind === 'dustRing') {
          const rx = item.mesh.scale.x * 0.5 * pxPerUnit;
          const a = (1 - p) * (item.kind === 'shock' ? 0.85 : 0.58);
          ctx.strokeStyle =
            item.kind === 'shock'
              ? `rgba(255,212,135,${a.toFixed(2)})`
              : `rgba(145,126,102,${a.toFixed(2)})`;
          ctx.lineWidth = Math.max(2, pxPerUnit * (item.kind === 'shock' ? 0.28 : 0.65));
          ctx.beginPath();
          ctx.ellipse(pA[0], pA[1], rx, rx * 0.52, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (item.kind === 'fireball' || item.kind === 'flash') {
          const r = Math.max(4, item.mesh.scale.x * 0.6 * pxPerUnit);
          const grad = ctx.createRadialGradient(pA[0], pA[1], r * 0.1, pA[0], pA[1], r);
          const a = Math.max(0, 1 - p);
          grad.addColorStop(0, `rgba(255,250,218,${a.toFixed(2)})`);
          grad.addColorStop(0.45, `rgba(255,112,24,${(a * 0.9).toFixed(2)})`);
          grad.addColorStop(1, 'rgba(32,20,16,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pA[0], pA[1], r, 0, Math.PI * 2);
          ctx.fill();
        } else if (item.kind === 'smoke' || item.kind === 'groundDust' || item.kind === 'impactDust') {
          const r = Math.max(3, item.mesh.scale.x * 0.48 * pxPerUnit);
          const ember = item.kind === 'smoke' ? item.mat?.uniforms?.uEmber?.value || 0 : 0;
          const fade = item.kind === 'smoke' ? Math.min(1, p * 8) * (1 - Math.max(0, (p - 0.52) / 0.48)) : 1 - p;
          const cr = item.kind === 'smoke' ? Math.min(255, (38 + ember * 195) | 0) : 118;
          const cg = item.kind === 'smoke' ? Math.min(255, (37 + ember * 78) | 0) : 108;
          const cb = item.kind === 'smoke' ? 38 : 94;
          const grad = ctx.createRadialGradient(pA[0], pA[1], r * 0.12, pA[0], pA[1], r);
          grad.addColorStop(0, `rgba(${cr},${cg},${cb},${(fade * 0.82).toFixed(2)})`);
          grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pA[0], pA[1], r, 0, Math.PI * 2);
          ctx.fill();
        } else if (item.kind === 'ember' || item.kind === 'muzzleFlash') {
          const r = Math.max(2, (item.kind === 'muzzleFlash' ? 0.35 : 0.12) * pxPerUnit);
          ctx.fillStyle = `rgba(255,190,72,${(1 - p).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pA[0], pA[1], r, 0, Math.PI * 2);
          ctx.fill();
        } else if (item.kind === 'spark' || item.kind === 'tracer') {
          const tailVec = item.kind === 'tracer'
            ? this._v1.copy(item.mesh.position).addScaledVector(item.dir, -1.25)
            : this._v1.copy(item.mesh.position).addScaledVector(item.vel, -0.04);
          if (this._project(tailVec, pB)) {
            ctx.strokeStyle =
              item.kind === 'tracer'
                ? 'rgba(255,232,140,0.95)'
                : `rgba(255,205,96,${(1 - p).toFixed(2)})`;
            ctx.lineWidth = item.kind === 'tracer' ? 2.6 : 1.8;
            ctx.beginPath();
            ctx.moveTo(pB[0], pB[1]);
            ctx.lineTo(pA[0], pA[1]);
            ctx.stroke();
          }
        } else if (item.kind === 'debris') {
          const r = Math.max(1.8, 0.14 * pxPerUnit);
          ctx.fillStyle = `rgba(74,69,62,${(1 - p).toFixed(2)})`;
          ctx.fillRect(pA[0] - r * 0.5, pA[1] - r * 0.5, r, r);
        }
      }
      }
    }

    // Subtle corner badge indicating software 3D fallback mode
    ctx.font = '600 11px ui-monospace, monospace';
    const label = 'SOFTWARE 3D MODE (WEBGL UNAVAILABLE)';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(18, 21, 24, 0.78)';
    ctx.fillRect(W - tw - 24, H - 30, tw + 16, 22);
    ctx.strokeStyle = 'rgba(216, 163, 58, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(W - tw - 24, H - 30, tw + 16, 22);
    ctx.fillStyle = '#e8c474';
    ctx.fillText(label, W - tw - 16, H - 15);

    ctx.restore();
  }

  dispose() {
    this._studio = null;
  }
}

export class Studio3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    this.state = {
      asset: 'infantry',
      faction: 'orelia',
      pose: 'standing',
      buildingState: 'cutaway2',
      canopyFade: false,
      renderMode: 'studio', // 'studio' | 'cc2'
      cameraPreset: 'cc2',
      autoRotate: false
    };

    const { renderer, isWebGL, fallbackReason } = this._createRenderer(canvas);
    this.renderer = renderer;
    this.isWebGL = isWebGL;
    this.usingFallbackRenderer = !isWebGL;
    this.webglFallbackReason = fallbackReason;

    if (this.isWebGL) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.96;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (typeof this.renderer.setStudioRefs === 'function') {
      this.renderer.setStudioRefs(this);
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x16191d);
    this.scene.fog = new THREE.FogExp2(0x16191d, 0.014);

    // Physically-based IBL environment map via RoomEnvironment + PMREMGenerator
    if (this.isWebGL) {
      try {
        this._pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this._envRT = this._pmrem.fromScene(roomEnv, 0.04);
        roomEnv.dispose();
        this.scene.environment = this._envRT.texture;
        this.scene.environmentIntensity = 0.52;
      } catch {
        this._pmrem = null;
        this._envRT = null;
      }
    }

    this.perspCamera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 150);
    this.orthoCamera = new THREE.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 150);
    this.activeCamera = this.perspCamera;

    this.controls = new OrbitControls(this.activeCamera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 44;

    // HDR Post-Processing (EffectComposer + UnrealBloomPass + OutputPass) for glowing explosions, sparks & tracers
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.outputPass = null;
    this._composerRT = null;
    if (this.isWebGL) {
      this._initPostProcessing();
    }

    // GLTFLoader + async asset cache for AAA sculpted 1K PBR .glb models
    this.gltfLoader = new GLTFLoader();
    this._modelDecoders = attachModelDecoders(this.gltfLoader, this.renderer);
    this._gltfCache = new Map();
    this._loadToken = 0;
    this._activeTurret = null;
    this._turretBaseY = 0;
    this._activeDrone = null;
    this._droneBaseY = 2.4;
    this._activeBridgeDeck = null;
    this._bridgeDeckY = 2.02;
    this._activeCanopyMeshes = [];
    this._activeAssetKey = null;

    this._setupEnvironment();
    this.assetGroup = new THREE.Group();
    this.scene.add(this.assetGroup);

    // Custom Volumetric FBM WebGL Shader VFX System (Explosions, wall-pulsing lights, sparks, rising smoke columns, gunfire tracers)
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.vfxGroup);
    this.vfxItems = [];
    this.shakeIntensity = 0;

    // Dedicated blast, muzzle, and impact point-lights so detonations & gunfire visibly pulse off nearby walls & steel!
    this.blastLight = new THREE.PointLight(0xff8c32, 0, 38, 1.3);
    this.blastLight.position.set(0, 2.5, 0);
    this.scene.add(this.blastLight);
    this.muzzleLight = new THREE.PointLight(0xffd27a, 0, 18, 1.6);
    this.scene.add(this.muzzleLight);
    this.impactLight = new THREE.PointLight(0xffb85c, 0, 14, 1.7);
    this.scene.add(this.impactLight);

    this._blastLightState = {
      active: false,
      age: 0,
      duration: 2.25,
      basePos: new THREE.Vector3(0, 0, 0),
      peak: 118
    };

    // Raycasting & click-to-detonate state (Shift+Click or double-click without breaking OrbitControls drag)
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._pointerDown = null;
    this._gunfireSideToggle = 0;

    // Reusable scratch vectors for per-frame updates (zero GC churn)
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpVecC = new THREE.Vector3();
    this._shakeOffset = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();

    this._initVfxShaders();
    this._bindDetonateEvents();

    if (this.isWebGL) {
      this._onContextLost = (e) => {
        e.preventDefault();
        this._contextLost = true;
      };
      this._onContextRestored = () => {
        this._contextLost = false;
        this.resize();
        this._renderOnce();
      };
      this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    }

    this.rebuildAsset();
    this.setCameraPreset('cc2');
    this.resize();
    this._renderOnce();

    this._ro = new ResizeObserver(() => this.resize());
    if (canvas.parentElement) this._ro.observe(canvas.parentElement);
    this._onWindowResize = () => this.resize();
    window.addEventListener('resize', this._onWindowResize);

    this._lastTime = performance.now();
    this._elapsed = 0;
    this._suspended = false;
    this._raf = requestAnimationFrame(() => this._loop());
  }

  _initPostProcessing() {
    try {
      const w = Math.max(320, this.canvas.parentElement?.clientWidth || 640);
      const h = Math.max(260, this.canvas.parentElement?.clientHeight || 400);
      const rtOptions = {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      };
      this._composerRT = new THREE.WebGLRenderTarget(w, h, rtOptions);
      this.composer = new EffectComposer(this.renderer, this._composerRT);
      this.renderPass = new RenderPass(this.scene, this.activeCamera);
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.32, 1.18);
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

  _renderScene() {
    if (this.composer && this.isWebGL) {
      this.renderPass.camera = this.activeCamera;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.activeCamera);
    }
  }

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
        if (renderer) {
          return { renderer, isWebGL: true, fallbackReason: null };
        }
      } catch (err) {
        lastErr = err;
      }
    }

    // WebGL is completely unavailable in this browser/GPU session; degrade cleanly to interactive 3D Canvas 2D software renderer
    return {
      renderer: new Software3DRenderer(canvas),
      isWebGL: false,
      fallbackReason: lastErr ? String(lastErr.message || lastErr) : 'WebGL context unavailable'
    };
  }

  setActive(active) {
    if (this._disposed || this._suspended === !active) return;
    this._suspended = !active;
    if (this._suspended) {
      cancelAnimationFrame(this._raf);
      return;
    }
    this._lastTime = performance.now();
    this._raf = requestAnimationFrame(() => this._loop());
  }

  _renderOnce() {
    if (this._disposed || this._suspended || this._contextLost) return;
    this.controls.update();
    this._renderScene();
  }

  _bindDetonateEvents() {
    this._onPointerDown = (e) => {
      if (e.button !== 0) return;
      this._pointerDown = {
        x: e.clientX,
        y: e.clientY,
        shiftKey: e.shiftKey
      };
    };

    this._onPointerUp = (e) => {
      if (e.button !== 0 || !this._pointerDown) return;
      const dx = e.clientX - this._pointerDown.x;
      const dy = e.clientY - this._pointerDown.y;
      const movedSq = dx * dx + dy * dy;
      const wantsBlast = e.shiftKey || this._pointerDown.shiftKey;
      this._pointerDown = null;

      // Only detonate on stationary Shift+Click (< 6px drag) so OrbitControls drag/pan stays 100% intact
      if (wantsBlast && movedSq < 36) {
        const hit = this._raycastDetonationPoint(e.clientX, e.clientY);
        if (hit) this.triggerArtilleryBlast(hit);
      }
    };

    this._onDblClick = (e) => {
      const hit = this._raycastDetonationPoint(e.clientX, e.clientY);
      if (hit) this.triggerArtilleryBlast(hit);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('dblclick', this._onDblClick);
  }

  _raycastDetonationPoint(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this._pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(this._pointerNdc, this.activeCamera);

    // On the bridge asset, allow clicks directly on the elevated roadway deck to detonate flush on the asphalt
    if (this.state.asset === 'bridge') {
      const deck = this._activeBridgeDeck || this.assetGroup.getObjectByName('bridge-deck');
      if (deck) {
        const deckHits = this._raycaster.intersectObject(deck, true);
        if (deckHits.length > 0) {
          const p = deckHits[0].point.clone();
          p.y = Math.max(p.y, this._bridgeDeckY || 2.02);
          return p;
        }
      }
    }

    // Intersect the studio ground plane (y = 0) and clamp within the studio plinth radius
    const hitPoint = new THREE.Vector3();
    if (!this._raycaster.ray.intersectPlane(this._groundPlane, hitPoint)) {
      return null;
    }
    const maxR = 12.8;
    const distSq = hitPoint.x * hitPoint.x + hitPoint.z * hitPoint.z;
    if (distSq > maxR * maxR) {
      const scale = maxR / Math.sqrt(distSq);
      hitPoint.x *= scale;
      hitPoint.z *= scale;
    }
    hitPoint.y = 0;
    return hitPoint;
  }

  _initVfxShaders() {
    // Cached shared VFX geometries (disposed only in Studio3D.dispose() to prevent disposing in-use buffers)
    this._vfxGeos = {
      plane: new THREE.PlaneGeometry(1, 1),
      ember: new THREE.OctahedronGeometry(0.08, 0),
      spark: new THREE.BoxGeometry(0.028, 0.028, 0.34),
      debris: new THREE.DodecahedronGeometry(0.11, 0),
      chip: new THREE.DodecahedronGeometry(0.05, 0),
      tracer: new THREE.BoxGeometry(0.036, 0.036, 1.4),
      crater: new THREE.CircleGeometry(1.0, 26)
    };

    // Shared 2D+time 4-octave FBM noise chunk for soft, edge-free volumetric billboard plumes
    const fbmChunk = `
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

    // View-space camera-facing billboard vertex shader (works identically for Perspective & Orthographic cameras)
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

    // Volumetric FBM Ray-Lit Fireball Plume Shader (HDR core > 1.5 triggers UnrealBloomPass; zero polygon edges)
    this.firePlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uTime;
      uniform float uSeed;
      ${fbmChunk}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 flow = vec2(uSeed * 1.7, -uTime * 1.35 + uSeed * 0.9);
        float n1 = fbm(p * 2.35 + flow);
        float n2 = fbm(p * 4.70 - flow * 1.3 + vec2(n1 * 1.4, -n1 * 1.2));
        float turb = n1 * 0.62 + n2 * 0.38;

        // Organic billowing sphere envelope — soft feathered cloud edge with zero polygon silhouette
        float warpedR = r + (0.48 - turb) * 0.38;
        float density = 1.0 - smoothstep(0.32, 0.98, warpedR);
        if (density <= 0.004) discard;

        // Pseudo-3D spherical normal perturbed by FBM gradient for volumetric soot shading
        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.65, p.y + (n2 - 0.5) * 0.65, z));
        float sunLit = clamp(dot(N, normalize(vec3(0.45, 0.72, 0.52))) * 0.5 + 0.5, 0.0, 1.0);

        // Hot incandescent core in center & recessed FBM crevices; outer billowing lobes char into dark soot
        float coreFalloff = 1.0 - smoothstep(0.05, 0.92, r);
        float heat = clamp(
          (1.22 - uAge * 1.36) * (0.48 + coreFalloff * 0.58) + (turb - 0.38) * 0.78,
          0.0,
          1.25
        );

        vec3 sootDark = vec3(0.038, 0.036, 0.038) * (0.55 + sunLit * 0.72);
        vec3 deepCrimson = vec3(0.72, 0.11, 0.02);
        vec3 blazingOrange = vec3(1.65, 0.50, 0.06); // HDR > 1.18 blooms warmly without washing out
        vec3 hotGold = vec3(2.15, 1.18, 0.24);
        vec3 whiteCore = vec3(2.45, 1.95, 1.15);

        vec3 col = mix(sootDark, deepCrimson, smoothstep(0.18, 0.38, heat));
        col = mix(col, blazingOrange, smoothstep(0.36, 0.64, heat));
        col = mix(col, hotGold, smoothstep(0.64, 0.90, heat));
        col = mix(col, whiteCore, smoothstep(0.90, 1.16, heat));

        float fadeIn = smoothstep(0.0, 0.06, uAge);
        float fadeOut = 1.0 - smoothstep(0.24, 1.0, uAge);
        float alpha = clamp(density * fadeIn * fadeOut * 0.94, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `;

    // Volumetric FBM Billowing Smoke Column Shader (cauliflower soot + HDR internal orange heat scattering at base)
    this.smokePlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uTime;
      uniform float uSeed;
      uniform float uEmber;
      uniform float uDensity;
      ${fbmChunk}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 drift = vec2(uSeed * 2.1 + uTime * 0.14, -uTime * 0.55 + uSeed);
        float n1 = fbm(p * 2.15 + drift);
        float n2 = fbm(p * 4.30 - drift * 0.85 + vec2(n1 * 1.15, n1 * 0.75));
        float cloud = n1 * 0.65 + n2 * 0.35;

        float edgeMask = 1.0 - smoothstep(0.24, 0.96, r + (0.50 - cloud) * 0.42);
        if (edgeMask <= 0.004) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.85, p.y + (n2 - 0.5) * 0.85, z));
        float sunLit = clamp(dot(N, normalize(vec3(0.48, 0.76, 0.44))) * 0.5 + 0.5, 0.0, 1.0);

        // Dark charcoal soot near blast seat cools into thick grey-black smoke as it rises
        float coolMix = smoothstep(0.12, 0.85, uAge);
        vec3 darkSoot = vec3(0.042, 0.042, 0.048);
        vec3 midAsh = vec3(0.18, 0.175, 0.175);
        vec3 litPlume = vec3(0.32, 0.31, 0.30);
        vec3 smokeCol = mix(darkSoot, mix(midAsh, litPlume, coolMix * 0.55), sunLit * 0.76 + (cloud - 0.35) * 0.35);

        // Internal orange firelight scattering glowing through lower crevices of the smoke column base
        float underLit = clamp(-p.y * 0.55 + 0.45, 0.0, 1.0);
        float thinScat = pow(max(0.0001, 1.0 - edgeMask * 0.52), 1.45) * (0.45 + cloud * 0.65);
        float emberFactor = clamp(uEmber * underLit * thinScat * 1.15, 0.0, 1.05);
        vec3 emberGlow = mix(vec3(0.95, 0.18, 0.02), vec3(1.75, 0.54, 0.08), clamp(emberFactor, 0.0, 1.0));
        vec3 finalCol = smokeCol + emberGlow * emberFactor;

        float fadeIn = smoothstep(0.0, 0.12, uAge);
        float fadeOut = 1.0 - smoothstep(0.50, 1.0, uAge);
        float alpha = clamp(edgeMask * fadeIn * fadeOut * uDensity, 0.0, 1.0);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `;

    // Volumetric FBM Earth/Concrete Dust Puff Shader (for ground dust ring & bullet masonry impacts)
    this.dustPlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      uniform vec3 uColor;
      uniform float uOpacity;
      ${fbmChunk}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float n = fbm(p * 2.5 + vec2(uSeed * 1.9, uAge * 0.7));
        float mask = 1.0 - smoothstep(0.18, 0.94, r + (0.48 - n) * 0.44);
        if (mask <= 0.004) discard;

        float lit = clamp((p.y * 0.35 + 0.65) * (0.75 + n * 0.45), 0.35, 1.2);
        float fadeIn = smoothstep(0.0, 0.08, uAge);
        float fadeOut = 1.0 - smoothstep(0.22, 1.0, uAge);
        gl_FragColor = vec4(uColor * lit, clamp(mask * fadeIn * fadeOut * uOpacity, 0.0, 1.0));
      }
    `;

    // HDR Muzzle Flash & Ignition Starburst Shader (blooms crisply through UnrealBloomPass)
    this.muzzleFlashFrag = `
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
        float rays = (1.0 - smoothstep(0.15, 0.96, r)) * spikes;
        float intensity = (core * 1.15 + rays * 0.85) * (1.0 - uAge);
        vec3 col = mix(vec3(1.85, 0.88, 0.18), vec3(2.55, 2.05, 1.25), clamp(core, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
      }
    `;

    // GLSL Ground Shockwave Ring Shader (HDR leading edge blooms subtly)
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
      ${fbmChunk}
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
        float alpha = innerRing * lifeFade * 0.92;
        vec3 col = mix(vec3(1.15, 0.78, 0.42), vec3(0.74, 0.68, 0.58), uAge);
        col = mix(col, vec3(1.65, 1.35, 0.92), hotEdge * (1.0 - uAge));
        gl_FragColor = vec4(col, alpha);
      }
    `;

    // GLSL Fast-Expanding Low-Altitude Ground Dust / Debris Wave Ring Shader
    this.dustRingFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      ${fbmChunk}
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
        float density = band * (0.48 + turb * 0.52);

        float fadeIn = smoothstep(0.0, 0.08, uAge);
        float fadeOut = 1.0 - smoothstep(0.28, 1.0, uAge);
        float alpha = clamp(density * fadeIn * fadeOut * 0.82, 0.0, 1.0);

        vec3 dustWarm = vec3(0.58, 0.50, 0.40);
        vec3 dustDark = vec3(0.22, 0.19, 0.17);
        vec3 emberRim = vec3(1.85, 0.72, 0.16);
        vec3 col = mix(dustDark, dustWarm, smoothstep(0.42, 0.88, d) * 0.72 + turb * 0.28);
        col += emberRim * (1.0 - smoothstep(0.0, 0.30, uAge)) * (1.0 - smoothstep(0.32, 0.70, d)) * 0.48;
        gl_FragColor = vec4(col, alpha);
      }
    `;
  }

  _pickDefaultBlastOrigin() {
    switch (this.state.asset) {
      case 'apartment':
      case 'rural_house':
        return new THREE.Vector3((Math.random() - 0.5) * 4.4, 0, 2.95 + Math.random() * 1.15);
      case 'grain_silo':
      case 'park_gateway_arch':
      case 'visitor_lodge':
        return new THREE.Vector3((Math.random() - 0.5) * 6.0, 0, 5.2 + Math.random() * 1.8);
      case 'pillbox_bunker':
        return new THREE.Vector3((Math.random() - 0.5) * 4.2, 0, 3.8 + Math.random() * 1.1);
      case 'bridge':
      case 'stone_arch_bridge':
        return new THREE.Vector3((Math.random() - 0.5) * 2.4, this._bridgeDeckY || 2.02, (Math.random() - 0.5) * 5.6);
      case 'tank':
      case 'ifv':
      case 'btr': {
        const ang = Math.random() * Math.PI * 2;
        const rad = 2.6 + Math.random() * 1.3;
        return new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
      }
      default:
        return new THREE.Vector3((Math.random() - 0.5) * 3.8, 0, (Math.random() - 0.5) * 3.2);
    }
  }

  _enforceVfxBudget(maxItems = 680) {
    while (this.vfxItems.length > maxItems) {
      const oldest = this.vfxItems.shift();
      this._disposeVfxItem(oldest);
    }
  }

  _disposeVfxItem(item) {
    if (!item) return;
    if (item.mesh) {
      this.vfxGroup.remove(item.mesh);
      if (!item.sharedGeo) {
        item.mesh.geometry?.dispose();
      }
    }
    if (item.mat && !item.sharedMat) {
      item.mat.dispose();
    }
  }

  triggerArtilleryBlast(origin = null) {
    const groundPos = origin
      ? new THREE.Vector3(origin.x || 0, Math.max(0, origin.y || 0), origin.z || 0)
      : this._pickDefaultBlastOrigin();

    const baseY = groundPos.y;
    const isSmallSquad = this.state.asset === 'infantry' || this.state.asset === 'officer_drone' || this.state.asset === 'breach';
    const vfxScale = isSmallSquad ? 0.62 : 1.0;
    const pos = new THREE.Vector3(groundPos.x, baseY + 0.35 * vfxScale, groundPos.z);
    const seed = Math.random() * 100.0;
    const sunDir = this.sun ? this.sun.position.clone().normalize() : new THREE.Vector3(0.5, 0.8, 0.4).normalize();

    this._enforceVfxBudget(540);

    // 1. Dynamic wall-pulsing blast light with secondary ember flicker pulse
    this._blastLightState.active = true;
    this._blastLightState.age = 0;
    this._blastLightState.duration = 2.2;
    this._blastLightState.basePos.copy(groundPos);
    this._blastLightState.peak = 58 * vfxScale;
    this.blastLight.position.set(pos.x, baseY + 1.8 * vfxScale, pos.z);
    this.blastLight.intensity = 58 * vfxScale;
    this.blastLight.color.setHex(0xffb45c);
    this.shakeIntensity = Math.min(0.36, Math.max(this.shakeIntensity, 0.24 * vfxScale));

    // 2a. Instant White-Hot HDR Ignition Starburst Flash (blooms crisply without blowing out frame)
    const flashMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.muzzleFlashFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: seed },
        uSize: { value: 1.4 * vfxScale },
        uRot: { value: Math.random() * Math.PI * 2 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flashMesh = new THREE.Mesh(this._vfxGeos.plane, flashMat);
    flashMesh.position.set(pos.x, baseY + 0.55 * vfxScale, pos.z);
    flashMesh.renderOrder = 6;
    this.vfxGroup.add(flashMesh);
    this.vfxItems.push({
      kind: 'flash',
      mesh: flashMesh,
      mat: flashMat,
      sharedGeo: true,
      vfxScale,
      age: 0,
      maxAge: 0.16
    });

    // 2b. Multi-Lobe Volumetric FBM Billboard Fireball Plumes (zero polygon edges, crisp orange-soot contrast)
    const lobeCount = 5;
    for (let l = 0; l < lobeCount; l++) {
      const fireMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.firePlumeFrag,
        uniforms: {
          uTime: { value: l * 0.9 },
          uAge: { value: 0 },
          uSeed: { value: seed + l * 13.7 },
          uSize: { value: 1.1 * vfxScale },
          uRot: { value: Math.random() * Math.PI * 2 }
        },
        transparent: true,
        depthWrite: false
      });
      const fireball = new THREE.Mesh(this._vfxGeos.plane, fireMat);
      const offR = l === 0 ? 0 : (0.22 + Math.random() * 0.42) * vfxScale;
      const offA = l * 2.39996 + seed;
      fireball.position.set(
        pos.x + Math.cos(offA) * offR,
        pos.y + (0.12 + l * 0.15) * vfxScale,
        pos.z + Math.sin(offA) * offR
      );
      fireball.renderOrder = 5;
      this.vfxGroup.add(fireball);
      this.vfxItems.push({
        kind: 'fireball',
        mesh: fireball,
        mat: fireMat,
        sharedGeo: true,
        baseScale: (l === 0 ? 1.25 : 0.85 + Math.random() * 0.35) * vfxScale,
        growScale: (l === 0 ? 2.45 : 1.85 + Math.random() * 0.65) * vfxScale,
        riseSpeed: (1.25 + l * 0.22) * vfxScale,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.7),
        age: -l * 0.025,
        maxAge: 1.15 + Math.random() * 0.32
      });
    }

    // 3a. Expanding GLSL Ground Shockwave Ring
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
    shock.position.set(pos.x, baseY + 0.14, pos.z);
    this.vfxGroup.add(shock);
    this.vfxItems.push({
      kind: 'shock',
      mesh: shock,
      mat: shockMat,
      sharedGeo: true,
      age: 0,
      maxAge: 0.48
    });

    // 3b. Fast-Expanding Low-Altitude GLSL Ground Dust / Debris Ring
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
    dustRing.position.set(pos.x, baseY + 0.09, pos.z);
    this.vfxGroup.add(dustRing);
    this.vfxItems.push({
      kind: 'dustRing',
      mesh: dustRing,
      mat: dustRingMat,
      sharedGeo: true,
      age: 0.01,
      maxAge: 1.12
    });

    // 3c. Volumetric FBM Low-Altitude Ground Dust Plume Ring + Tumbling Debris Chunks
    const ringDustCount = 18;
    for (let i = 0; i < ringDustCount; i++) {
      const ang = (i / ringDustCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const spd = 4.6 + Math.random() * 3.4;
      const dustMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.dustPlumeFrag,
        uniforms: {
          uAge: { value: 0 },
          uSeed: { value: seed + i * 5.3 },
          uSize: { value: 1.1 },
          uRot: { value: Math.random() * Math.PI * 2 },
          uColor: { value: new THREE.Color(i % 2 === 0 ? 0x6f6454 : 0x4c453c) },
          uOpacity: { value: 0.68 }
        },
        transparent: true,
        depthWrite: false
      });
      const puff = new THREE.Mesh(this._vfxGeos.plane, dustMat);
      puff.position.set(
        pos.x + Math.cos(ang) * 0.7,
        baseY + 0.25 + Math.random() * 0.16,
        pos.z + Math.sin(ang) * 0.7
      );
      puff.renderOrder = 3;
      this.vfxGroup.add(puff);
      this.vfxItems.push({
        kind: 'groundDust',
        mesh: puff,
        mat: dustMat,
        sharedGeo: true,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 0.55 + Math.random() * 0.65, Math.sin(ang) * spd),
        baseScale: 1.1 + Math.random() * 0.65,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.8),
        age: 0,
        maxAge: 0.95 + Math.random() * 0.45
      });
    }

    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 4.8;
      const debrisMat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0x262320 : 0x5d574f,
        roughness: 0.92,
        metalness: 0.08,
        transparent: true,
        opacity: 1.0
      });
      const chunk = new THREE.Mesh(this._vfxGeos.debris, debrisMat);
      chunk.position.set(pos.x + Math.cos(ang) * 0.35, baseY + 0.22, pos.z + Math.sin(ang) * 0.35);
      chunk.scale.set(0.6 + Math.random() * 0.9, 0.5 + Math.random() * 0.8, 0.6 + Math.random() * 0.9);
      this.vfxGroup.add(chunk);
      this.vfxItems.push({
        kind: 'debris',
        mesh: chunk,
        mat: debrisMat,
        sharedGeo: true,
        baseY,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 4.2, Math.sin(ang) * spd),
        spin: new THREE.Vector3((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11),
        age: 0,
        maxAge: 1.15 + Math.random() * 0.75
      });
    }

    // 4a. Taller, Cohesive Volumetric FBM Billowing Dark Soot Smoke Column with internal orange heat scattering
    const smokeCount = 34;
    for (let i = 0; i < smokeCount; i++) {
      const frac = i / (smokeCount - 1);
      const smokeMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.smokePlumeFrag,
        uniforms: {
          uTime: { value: i * 0.55 },
          uAge: { value: 0 },
          uSeed: { value: seed + i * 7.13 },
          uSize: { value: 1.5 },
          uRot: { value: Math.random() * Math.PI * 2 },
          uEmber: { value: i < 14 ? 1.0 : 0.45 },
          uDensity: { value: 0.76 + Math.random() * 0.16 }
        },
        transparent: true,
        depthWrite: false
      });
      const puff = new THREE.Mesh(this._vfxGeos.plane, smokeMat);
      const stemAng = i * 2.39996 + seed;
      const stemRad = 0.16 + Math.random() * (i < 10 ? 0.48 : 0.34);
      puff.position.set(
        pos.x + Math.cos(stemAng) * stemRad,
        baseY + 0.32 + Math.random() * 0.45,
        pos.z + Math.sin(stemAng) * stemRad
      );
      puff.renderOrder = 4;
      this.vfxGroup.add(puff);
      this.vfxItems.push({
        kind: 'smoke',
        mesh: puff,
        mat: smokeMat,
        sharedGeo: true,
        baseY,
        initialEmber: i < 16 ? 1.05 - frac * 0.35 : 0.35,
        baseScale: 1.45 + Math.random() * 0.65,
        growScale: 3.1 + frac * 1.75,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.25 + Math.random() * 0.45),
        vel: new THREE.Vector3(
          Math.cos(stemAng) * (0.22 + Math.random() * 0.25),
          2.75 + (1.0 - frac * 0.32) * 1.9 + Math.random() * 0.75,
          Math.sin(stemAng) * (0.22 + Math.random() * 0.25)
        ),
        age: -i * 0.042,
        maxAge: 3.5 + Math.random() * 1.6
      });
    }

    // 4b. Swirling HDR-Glowing Orange Embers Inside the Smoke Column Base
    const emberCount = 34;
    for (let i = 0; i < emberCount; i++) {
      const emberMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      if (i % 3 === 0) emberMat.color.setRGB(2.1, 1.4, 0.42);
      else if (i % 2 === 0) emberMat.color.setRGB(1.9, 0.65, 0.10);
      else emberMat.color.setRGB(1.5, 0.32, 0.04);

      const ember = new THREE.Mesh(this._vfxGeos.ember, emberMat);
      const theta = Math.random() * Math.PI * 2;
      const radius = 0.22 + Math.random() * 0.68;
      ember.position.set(
        pos.x + Math.cos(theta) * radius,
        baseY + 0.25 + Math.random() * 0.6,
        pos.z + Math.sin(theta) * radius
      );
      const sc = 0.55 + Math.random() * 0.85;
      ember.scale.setScalar(sc);
      this.vfxGroup.add(ember);
      this.vfxItems.push({
        kind: 'ember',
        mesh: ember,
        mat: emberMat,
        sharedGeo: true,
        centerX: pos.x,
        centerZ: pos.z,
        baseY,
        theta,
        omega: (Math.random() > 0.5 ? 1 : -1) * (2.6 + Math.random() * 3.4),
        radius,
        riseSpeed: 1.45 + Math.random() * 1.95,
        flickerPhase: Math.random() * Math.PI * 2,
        age: -Math.random() * 0.45,
        maxAge: 1.9 + Math.random() * 1.45
      });
    }

    // 5. High-Velocity HDR-Glowing Incandescent Ballistic Sparks (gravity + ground ricochets + bloom!)
    for (let i = 0; i < 72; i++) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      if (Math.random() > 0.35) sparkMat.color.setRGB(2.1, 1.15, 0.26);
      else sparkMat.color.setRGB(2.45, 1.95, 0.88);

      const spark = new THREE.Mesh(this._vfxGeos.spark, sparkMat);
      spark.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.4 + Math.random() * 8.4;
      const vy = 3.4 + Math.random() * 6.8;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, vy, Math.sin(ang) * spd);
      spark.lookAt(this._tmpVecA.copy(pos).add(vel));
      this.vfxGroup.add(spark);
      this.vfxItems.push({
        kind: 'spark',
        mesh: spark,
        mat: sparkMat,
        sharedGeo: true,
        baseY,
        vel,
        age: 0,
        maxAge: 0.85 + Math.random() * 0.95
      });
    }

    // 6. Scorched Crater Decal on Ground / Bridge Deck
    const craterMat = new THREE.MeshBasicMaterial({
      color: 0x0e0c0a,
      transparent: true,
      opacity: 0.74,
      depthWrite: false
    });
    const crater = new THREE.Mesh(this._vfxGeos.crater, craterMat);
    const craterR = 1.15 + Math.random() * 0.42;
    crater.scale.set(craterR, craterR, 1);
    crater.rotation.x = -Math.PI / 2;
    crater.position.set(pos.x, baseY + 0.03, pos.z);
    this.vfxGroup.add(crater);
    this.vfxItems.push({
      kind: 'crater',
      mesh: crater,
      mat: craterMat,
      sharedGeo: true,
      age: 0,
      maxAge: 9.5
    });
  }

  _collectRaycastTargets() {
    const targets = [];
    this.assetGroup.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.name === 'tactical-ring' || obj.name === 'bridge-water') return;
      if (obj.material && obj.material.transparent && obj.material.opacity < 0.5) return;
      targets.push(obj);
    });
    return targets;
  }

  _getGunfireLane() {
    const side = this._gunfireSideToggle++ % 2 === 0 ? 1 : -1;
    switch (this.state.asset) {
      case 'apartment': {
        const maxH = this.state.buildingState === 'cutaway1' ? 1.85 : this.state.buildingState === 'cutaway2' ? 3.55 : 5.4;
        return {
          muzzle: new THREE.Vector3(side * -5.4, 1.35, 5.5),
          targetCenter: new THREE.Vector3(side * 0.4, 1.0 + maxH * 0.4, 2.35),
          spread: new THREE.Vector3(3.1, maxH * 0.38, 0.6),
          groundY: 0
        };
      }
      case 'bridge':
      case 'stone_arch_bridge': {
        const deckY = this._bridgeDeckY || 2.02;
        return {
          muzzle: new THREE.Vector3(side * 1.45, deckY + 0.65, side * 6.3),
          targetCenter: new THREE.Vector3(side * -0.95, deckY + 0.55, side * 1.8),
          spread: new THREE.Vector3(1.85, 0.95, 2.4),
          groundY: deckY
        };
      }
      case 'tank':
      case 'ifv':
      case 'btr':
        return {
          muzzle: new THREE.Vector3(side * -5.6, 1.4, 4.4),
          targetCenter: new THREE.Vector3(0, 1.25, 0.2),
          spread: new THREE.Vector3(1.4, 0.55, 2.1),
          groundY: 0
        };
      case 'grain_silo':
      case 'rural_house':
      case 'ruined_trestle':
      case 'park_gateway_arch':
      case 'pillbox_bunker':
      case 'visitor_lodge':
        return {
          muzzle: new THREE.Vector3(side * -6.2, 1.5, 5.8),
          targetCenter: new THREE.Vector3(side * 0.4, 2.4, 0.8),
          spread: new THREE.Vector3(2.8, 1.8, 1.8),
          groundY: 0
        };
      case 'wreck_truck':
        return {
          muzzle: new THREE.Vector3(side * -5.4, 1.3, 4.4),
          targetCenter: new THREE.Vector3(0.2, 1.05, 0.4),
          spread: new THREE.Vector3(2.4, 0.75, 2.0),
          groundY: 0
        };
      case 'forest':
        return {
          muzzle: new THREE.Vector3(side * -5.1, 1.3, 3.8),
          targetCenter: new THREE.Vector3(side * 1.1, 1.4, -1.2),
          spread: new THREE.Vector3(2.2, 1.0, 2.2),
          groundY: 0
        };
      default:
        // Infantry fireteam: low suppression rounds across the squad & sandbags
        return {
          muzzle: new THREE.Vector3(side * -4.6, 1.15, 2.8),
          targetCenter: new THREE.Vector3(side * 1.2, 0.65, -0.5),
          spread: new THREE.Vector3(1.5, 0.55, 1.3),
          groundY: 0
        };
    }
  }

  _spawnBulletImpact(point, normal, incomingDir, isMetal, groundY) {
    const safeNormal = normal && normal.lengthSq() > 0.01 ? normal.clone().normalize() : new THREE.Vector3(0, 1, 0);

    // Brief impact wall/barrier light pulse
    this.impactLight.position.copy(point).addScaledVector(safeNormal, 0.28);
    this.impactLight.color.setHex(isMetal ? 0xffe49c : 0xffb35c);
    this.impactLight.intensity = isMetal ? 26 : 16;

    // 1. Volumetric FBM concrete-chip / surface dust puffs drifting outward along surface normal
    const dustCount = isMetal ? 2 : 4;
    for (let d = 0; d < dustCount; d++) {
      const dustMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.dustPlumeFrag,
        uniforms: {
          uAge: { value: 0 },
          uSeed: { value: Math.random() * 100 },
          uSize: { value: 0.55 },
          uRot: { value: Math.random() * Math.PI * 2 },
          uColor: { value: new THREE.Color(isMetal ? 0x5c6066 : 0x91887a) },
          uOpacity: { value: isMetal ? 0.42 : 0.72 }
        },
        transparent: true,
        depthWrite: false
      });
      const puff = new THREE.Mesh(this._vfxGeos.plane, dustMat);
      puff.position.copy(point).addScaledVector(safeNormal, 0.1);
      const vel = safeNormal
        .clone()
        .multiplyScalar(0.9 + Math.random() * 1.5)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.35 + Math.random() * 0.85, (Math.random() - 0.5) * 1.2));
      this.vfxGroup.add(puff);
      this.vfxItems.push({
        kind: 'impactDust',
        mesh: puff,
        mat: dustMat,
        sharedGeo: true,
        vel,
        baseScale: 0.45 + Math.random() * 0.3,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * 1.2,
        age: 0,
        maxAge: 0.52 + Math.random() * 0.38
      });
    }

    // 2. Concrete / masonry chips flying off non-metal hits
    if (!isMetal) {
      for (let c = 0; c < 4; c++) {
        const chipMat = new THREE.MeshStandardMaterial({
          color: c % 2 === 0 ? 0x868178 : 0x5e5a53,
          roughness: 0.92,
          metalness: 0.04,
          transparent: true,
          opacity: 1
        });
        const chip = new THREE.Mesh(this._vfxGeos.chip, chipMat);
        chip.position.copy(point).addScaledVector(safeNormal, 0.05);
        const vel = safeNormal
          .clone()
          .multiplyScalar(2.0 + Math.random() * 2.6)
          .add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 2.2, (Math.random() - 0.5) * 2.4));
        this.vfxGroup.add(chip);
        this.vfxItems.push({
          kind: 'debris',
          mesh: chip,
          mat: chipMat,
          sharedGeo: true,
          baseY: groundY,
          vel,
          spin: new THREE.Vector3((Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15),
          age: 0,
          maxAge: 0.55 + Math.random() * 0.35
        });
      }
    }

    // 3. HDR-Glowing incandescent ricochet sparks reflecting off the wall / barrier / steel armor
    const refl = incomingDir.clone().reflect(safeNormal).normalize();
    const sparkCount = isMetal ? 10 : 7;
    for (let k = 0; k < sparkCount; k++) {
      const spMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      if (isMetal && k % 2 === 0) spMat.color.setRGB(2.6, 2.1, 1.05);
      else spMat.color.setRGB(2.2, 1.25, 0.30);

      const sp = new THREE.Mesh(this._vfxGeos.spark, spMat);
      sp.position.copy(point).addScaledVector(safeNormal, 0.06);
      const speed = (isMetal ? 4.8 : 3.2) + Math.random() * 5.2;
      const vel = refl
        .clone()
        .multiplyScalar(0.55)
        .addScaledVector(safeNormal, 0.45)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 0.75, (Math.random() - 0.5) * 1.1))
        .normalize()
        .multiplyScalar(speed);
      sp.lookAt(this._tmpVecA.copy(sp.position).add(vel));
      this.vfxGroup.add(sp);
      this.vfxItems.push({
        kind: 'spark',
        mesh: sp,
        mat: spMat,
        sharedGeo: true,
        baseY: groundY,
        vel,
        age: 0,
        maxAge: 0.38 + Math.random() * 0.35
      });
    }
  }

  triggerGunfireBurst() {
    this._enforceVfxBudget(580);
    const lane = this._getGunfireLane();
    const targets = this._collectRaycastTargets();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -lane.groundY);
    const shots = 12;

    this.assetGroup.updateMatrixWorld(true);

    for (let s = 0; s < shots; s++) {
      const start = lane.muzzle.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.32,
          (Math.random() - 0.5) * 0.24,
          (Math.random() - 0.5) * 0.32
        )
      );
      const aim = lane.targetCenter.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 2 * lane.spread.x,
          (Math.random() - 0.5) * 2 * lane.spread.y,
          (Math.random() - 0.5) * 2 * lane.spread.z
        )
      );
      const dir = aim.clone().sub(start).normalize();

      // Raycast against the active diorama geometry for realistic facade/barrier/armor impacts
      this._raycaster.set(start, dir);
      const hits = this._raycaster.intersectObjects(targets, false);

      let impactPoint = aim;
      let impactNormal = dir.clone().negate();
      let flightDist = start.distanceTo(aim);
      let isMetal = false;

      const validHit = hits.find((h) => h.distance > 0.6 && h.distance < 22);
      if (validHit) {
        impactPoint = validHit.point.clone();
        flightDist = validHit.distance;
        if (validHit.face) {
          impactNormal = validHit.face.normal
            .clone()
            .transformDirection(validHit.object.matrixWorld)
            .normalize();
        }
        const mat = validHit.object.material;
        isMetal = !!(mat && typeof mat.metalness === 'number' && mat.metalness >= 0.32);
      } else {
        const gHit = new THREE.Vector3();
        if (this._raycaster.ray.intersectPlane(groundPlane, gHit)) {
          const d = start.distanceTo(gHit);
          if (d > 1.0 && d < 18.0) {
            impactPoint = gHit;
            impactNormal = new THREE.Vector3(0, 1, 0);
            flightDist = d;
          }
        }
      }

      const speed = 36 + Math.random() * 8;
      const flightTime = Math.max(0.06, flightDist / speed);

      const tracerMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(),
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      if (s % 3 === 0) tracerMat.color.setRGB(2.6, 2.05, 0.88);
      else tracerMat.color.setRGB(2.35, 1.35, 0.32);
      const tracer = new THREE.Mesh(this._vfxGeos.tracer, tracerMat);
      tracer.position.copy(start);
      tracer.lookAt(impactPoint);
      tracer.visible = false;
      this.vfxGroup.add(tracer);

      this.vfxItems.push({
        kind: 'tracer',
        mesh: tracer,
        mat: tracerMat,
        sharedGeo: true,
        start,
        dir,
        speed,
        flightDist,
        impactPoint,
        impactNormal,
        isMetal,
        groundY: lane.groundY,
        fired: false,
        impacted: false,
        age: -s * (0.056 + Math.random() * 0.016),
        maxAge: flightTime + 0.04
      });
    }

    // Immediate opening muzzle pulse on trigger
    this.muzzleLight.position.copy(lane.muzzle);
    this.muzzleLight.intensity = 30;
  }

  _createPlinthTextures() {
    if (typeof document === 'undefined') return {};
    const size = 512;
    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const actx = albedoCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rctx = roughCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    if (!actx || !rctx || !bctx) return {};

    const grad = actx.createRadialGradient(size / 2, size / 2, 24, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#32363b');
    grad.addColorStop(0.58, '#262a2f');
    grad.addColorStop(1, '#191c20');
    actx.fillStyle = grad;
    actx.fillRect(0, 0, size, size);

    rctx.fillStyle = '#dcdcdc';
    rctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    let s = 1337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    for (let i = 0; i < 18; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const pr = 22 + rand() * 58;
      const rg = rctx.createRadialGradient(px, py, 2, px, py, pr);
      rg.addColorStop(0, 'rgba(90, 90, 90, 0.55)');
      rg.addColorStop(1, 'rgba(220, 220, 220, 0)');
      rctx.fillStyle = rg;
      rctx.beginPath();
      rctx.arc(px, py, pr, 0, Math.PI * 2);
      rctx.fill();

      const ag = actx.createRadialGradient(px, py, 2, px, py, pr);
      ag.addColorStop(0, 'rgba(18, 20, 24, 0.25)');
      ag.addColorStop(1, 'rgba(18, 20, 24, 0)');
      actx.fillStyle = ag;
      actx.beginPath();
      actx.arc(px, py, pr, 0, Math.PI * 2);
      actx.fill();
    }

    for (let i = 0; i < 6000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = rand();
      const sz = 1 + rand() * 2.2;
      const shade = Math.floor(34 + v * 36);
      actx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.22)`;
      actx.fillRect(x, y, sz, sz);
      const bv = Math.floor(95 + v * 65);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, sz, sz);
    }

    actx.strokeStyle = 'rgba(185, 152, 84, 0.14)';
    actx.lineWidth = 1.5;
    for (const rad of [size * 0.18, size * 0.34, size * 0.46]) {
      actx.beginPath();
      actx.arc(size / 2, size / 2, rad, 0, Math.PI * 2);
      actx.stroke();
    }

    const map = new THREE.CanvasTexture(albedoCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);

    const maxAniso = this.isWebGL ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 4) : 1;
    [map, roughnessMap, bumpMap].forEach((t) => {
      t.anisotropy = maxAniso;
    });
    return { map, roughnessMap, bumpMap };
  }

  _setupEnvironment() {
    const hemi = new THREE.HemisphereLight(0xc8dcf0, 0x3b3328, 0.48);
    this.scene.add(hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.95);
    this.sun.position.set(11, 18, 9);
    this.sun.castShadow = true;
    const maxTex = this.renderer?.capabilities?.maxTextureSize || 2048;
    const smSize = Math.min(2048, maxTex);
    this.sun.shadow.mapSize.set(smSize, smSize);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 48;
    const d = 13;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun);

    const rim = new THREE.DirectionalLight(0x7fa4cc, 0.78);
    rim.position.set(-11, 8, -10);
    this.scene.add(rim);

    // Procedural AAA PBR Tactical Diorama Plinth (weathered asphalt/slate disc + beveled gunmetal rim)
    this._plinthTextures = this._createPlinthTextures();
    this.plinthGroup = new THREE.Group();

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this._plinthTextures.map || null,
      roughnessMap: this._plinthTextures.roughnessMap || null,
      bumpMap: this._plinthTextures.bumpMap || null,
      bumpScale: 0.035,
      roughness: 0.92,
      metalness: 0.06,
      envMapIntensity: 0.65
    });
    if (!this._plinthTextures.map) floorMat.color.setHex(0x25292e);

    this.floor = new THREE.Mesh(new THREE.CircleGeometry(13.8, 64), floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.plinthGroup.add(this.floor);

    const plinthBase = new THREE.Mesh(
      new THREE.CylinderGeometry(13.82, 14.35, 0.42, 64),
      new THREE.MeshStandardMaterial({
        color: 0x1a1d21,
        roughness: 0.58,
        metalness: 0.45,
        envMapIntensity: 0.85
      })
    );
    plinthBase.position.y = -0.22;
    plinthBase.receiveShadow = true;
    this.plinthGroup.add(plinthBase);

    const trimRing = new THREE.Mesh(
      new THREE.RingGeometry(13.68, 13.84, 64),
      new THREE.MeshStandardMaterial({
        color: 0xb0863a,
        roughness: 0.42,
        metalness: 0.72,
        envMapIntensity: 0.95
      })
    );
    trimRing.rotation.x = -Math.PI / 2;
    trimRing.position.y = 0.004;
    this.plinthGroup.add(trimRing);

    this.scene.add(this.plinthGroup);

    this.grid = new THREE.GridHelper(24, 24, 0x454f59, 0x2a3036);
    this.grid.position.y = 0.012;
    if (this.grid.material) {
      this.grid.material.transparent = true;
      this.grid.material.opacity = 0.42;
    }
    this.scene.add(this.grid);
  }

  resize() {
    if (this._disposed || this._suspended) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = typeof parent.getBoundingClientRect === 'function' ? parent.getBoundingClientRect() : { width: 0, height: 0 };
    const rawW = Math.round(rect.width || parent.clientWidth || 0);
    const rawH = Math.round(rect.height || parent.clientHeight || 0);
    if ((rawW === 0 || rawH === 0) && !this._resizeRetryScheduled) {
      this._resizeRetryScheduled = true;
      requestAnimationFrame(() => {
        this._resizeRetryScheduled = false;
        if (!this._disposed) this.resize();
      });
    }
    const w = Math.max(320, rawW);
    const h = Math.max(260, rawH);
    const aspect = w / h;

    const isCC2 = this.state.renderMode === 'cc2';
    // "Render it down" intentionally quantizes internal buffer for crisp tactical miniature feel
    const pixelRatio = isCC2 ? 0.55 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    if (this.composer && this.isWebGL) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(w, h);
      this.bloomPass?.setSize(w, h);
    }
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.imageRendering = isCC2 ? 'pixelated' : 'auto';

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const isSmallAsset = this.state.asset === 'infantry' || this.state.asset === 'officer_drone' || this.state.asset === 'breach';
    const frustum = isSmallAsset
      ? 6.2
      : this.state.asset === 'stone_arch_bridge'
        ? 30.0
        : this.state.asset === 'park_gateway_arch' || this.state.asset === 'visitor_lodge'
          ? 24.0
          : this.state.asset === 'grain_silo'
            ? 19.5
            : this.state.asset === 'bridge' || this.state.asset === 'apartment'
              ? 15.0
              : 12.2;
    this.orthoCamera.left = (-frustum * aspect) / 2;
    this.orthoCamera.right = (frustum * aspect) / 2;
    this.orthoCamera.top = frustum / 2;
    this.orthoCamera.bottom = -frustum / 2;
    this.orthoCamera.updateProjectionMatrix();

    this._renderOnce();
  }

  setState(patch) {
    const prevAsset = this.state.asset;
    const prevMode = this.state.renderMode;
    const prevCanopy = this.state.canopyFade;
    Object.assign(this.state, patch);

    const onlyCanopyChanged =
      patch.canopyFade !== undefined &&
      patch.canopyFade !== prevCanopy &&
      patch.asset === undefined &&
      patch.faction === undefined &&
      patch.pose === undefined &&
      patch.buildingState === undefined &&
      this.state.asset === 'forest' &&
      this._activeCanopyMeshes.length > 0;

    if (onlyCanopyChanged) {
      this._applyCanopyFade(this.state.canopyFade);
    } else if (
      patch.asset !== undefined ||
      patch.faction !== undefined ||
      patch.pose !== undefined ||
      patch.buildingState !== undefined ||
      patch.canopyFade !== undefined
    ) {
      this.rebuildAsset();
    }

    if (patch.renderMode !== undefined && patch.renderMode !== prevMode) {
      this._applyRenderMode();
    }

    if (patch.asset !== undefined && patch.asset !== prevAsset) {
      // Clear lingering VFX from the previous diorama when switching to a new asset
      while (this.vfxItems.length) {
        this._disposeVfxItem(this.vfxItems.pop());
      }
      this._blastLightState.active = false;
      this.blastLight.intensity = 0;
      this.muzzleLight.intensity = 0;
      this.impactLight.intensity = 0;
      this.resize();
      this.setCameraPreset(this.state.cameraPreset);
    }

    if (patch.cameraPreset !== undefined) {
      this.setCameraPreset(patch.cameraPreset);
    }

    this._renderOnce();
  }

  _applyRenderMode() {
    const isCC2 = this.state.renderMode === 'cc2';
    const pos = this.activeCamera.position.clone();
    const target = this.controls.target.clone();

    this.activeCamera = isCC2 ? this.orthoCamera : this.perspCamera;
    this.activeCamera.position.copy(pos);
    this.controls.object = this.activeCamera;
    this.controls.target.copy(target);
    this.controls.update();

    const bgHex = isCC2 ? 0x1c211d : 0x16191d;
    this.scene.background = new THREE.Color(bgHex);
    if (this.scene.fog) this.scene.fog.color.setHex(bgHex);
    this.sun.intensity = isCC2 ? 2.25 : 1.95;
    this.grid.visible = !isCC2;
    this.resize();
  }

  setCameraPreset(presetKey) {
    const p = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.cc2;
    this.state.cameraPreset = presetKey;
    const scaleMap = {
      infantry: 0.52,
      officer_drone: 0.58,
      breach: 0.54,
      tank: 0.96,
      ifv: 0.94,
      btr: 1.0,
      apartment: 1.38,
      bridge: 1.44,
      forest: 1.34,
      grain_silo: 2.18,
      rural_house: 1.24,
      ruined_trestle: 1.44,
      wreck_truck: 1.12,
      park_gateway_arch: 2.35,
      stone_arch_bridge: 2.95,
      pillbox_bunker: 1.25,
      visitor_lodge: 2.45
    };
    const scale = scaleMap[this.state.asset] || 1.05;
    const targetY =
      this.state.asset === 'apartment'
        ? 2.1
        : this.state.asset === 'grain_silo' || this.state.asset === 'park_gateway_arch' || this.state.asset === 'visitor_lodge'
          ? 4.8
          : this.state.asset === 'stone_arch_bridge'
            ? 3.2
            : this.state.asset === 'bridge' || this.state.asset === 'ruined_trestle'
              ? 1.8
              : this.state.asset === 'rural_house' || this.state.asset === 'pillbox_bunker'
                ? 1.6
                : this.state.asset === 'officer_drone'
                  ? 1.25
                  : p.target[1];
    this.orthoCamera.zoom = 1;
    this.orthoCamera.updateProjectionMatrix();
    this.activeCamera.position.set(p.pos[0] * scale, p.pos[1] * scale, p.pos[2] * scale);
    this.controls.target.set(p.target[0], targetY, p.target[2]);
    this.controls.update();
    this._renderOnce();
  }

  _disposeObjectTree(root, { keepSharedAssets = false } = {}) {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set();
    root.traverse((obj) => {
      if (!keepSharedAssets && obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        list.forEach((m) => {
          if (!keepSharedAssets || m.userData?.clonedForInstance) {
            mats.add(m);
            if (!keepSharedAssets) {
              ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap'].forEach((k) => {
                if (m[k]) texs.add(m[k]);
              });
            }
          }
        });
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
  }

  _getModelUrl() {
    switch (this.state.asset) {
      case 'infantry':
        return `./assets/models/infantry_${this.state.pose}_${this.state.faction}.glb`;
      case 'tank':
        return `./assets/models/tank_${this.state.faction}.glb`;
      case 'ifv':
        return `./assets/models/ifv_${this.state.faction}.glb`;
      case 'btr':
        return `./assets/models/btr_${this.state.faction}.glb`;
      case 'officer_drone':
        return `./assets/models/officer_drone_${this.state.faction}.glb`;
      case 'breach':
        return `./assets/models/breach_${this.state.faction}.glb`;
      case 'apartment':
        return `./assets/models/apartment_${this.state.buildingState}.glb`;
      case 'bridge':
        return './assets/models/bridge.glb';
      case 'forest':
        return './assets/models/forest.glb';
      case 'grain_silo':
        return './assets/models/grain_silo.glb';
      case 'rural_house':
        return './assets/models/rural_house.glb';
      case 'ruined_trestle':
        return './assets/models/ruined_trestle.glb';
      case 'wreck_truck':
        return './assets/models/wreck_truck.glb';
      case 'park_gateway_arch':
        return './assets/models/park_gateway_arch.glb';
      case 'stone_arch_bridge':
        return './assets/models/stone_arch_bridge.glb';
      case 'pillbox_bunker':
        return './assets/models/pillbox_bunker.glb';
      case 'visitor_lodge':
        return './assets/models/visitor_lodge.glb';
      default:
        return `./assets/models/infantry_${this.state.pose}_${this.state.faction}.glb`;
    }
  }

  _loadGltfCached(url) {
    if (!this._gltfCache.has(url)) {
      const p = loadModel(this.gltfLoader, url).catch((err) => {
        this._gltfCache.delete(url);
        throw err;
      });
      this._gltfCache.set(url, p);
    }
    return this._gltfCache.get(url);
  }

  _hasAncestorPrefix(obj, prefix) {
    let cur = obj;
    const pLow = prefix.toLowerCase();
    while (cur) {
      if (typeof cur.name === 'string' && cur.name.toLowerCase().startsWith(pLow)) return true;
      cur = cur.parent;
    }
    return false;
  }

  _applyCanopyFade(fade) {
    for (const mesh of this._activeCanopyMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        m.transparent = !!fade;
        m.opacity = fade ? 0.28 : 1.0;
        m.depthWrite = !fade;
        m.needsUpdate = true;
      }
      mesh.castShadow = !fade;
    }
  }

  _prepareLoadedScene(root, assetId) {
    const maxAniso = this.isWebGL ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy?.() || 4) : 1;
    const canopyMeshes = [];
    let turretObj = null;
    let droneObj = null;
    let bridgeDeckObj = null;

    root.traverse((obj) => {
      const nameLow = (obj.name || '').toLowerCase();
      if (!turretObj && (obj.name === 'Turret' || obj.name === 'animated-turret' || nameLow === 'turret')) {
        turretObj = obj;
      }
      if (!droneObj && (obj.name === 'Drone_Body' || nameLow === 'drone_body')) {
        droneObj = obj;
      }
      if (!bridgeDeckObj && (assetId === 'bridge' || assetId === 'stone_arch_bridge') && (obj.name === 'bridge-deck' || nameLow.includes('bridge-deck') || nameLow.includes('bridge_deck'))) {
        bridgeDeckObj = obj;
      }

      if (!obj.isMesh) return;
      const isRing = nameLow.includes('tactical-ring') || nameLow.includes('tactical_ring');
      const isWater = nameLow.includes('water');
      const isCanopy = assetId === 'forest' && this._hasAncestorPrefix(obj, 'Canopy_');

      obj.castShadow = !isRing && !isWater;
      obj.receiveShadow = !isRing;

      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const finalMats = mats.map((m) => {
          if (!m) return m;
          const target = isCanopy ? m.clone() : m;
          if (isCanopy) target.userData.clonedForInstance = true;
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => {
            if (target[k]) target[k].anisotropy = maxAniso;
          });
          if ('envMapIntensity' in target) {
            target.envMapIntensity = (target.metalness || 0) > 0.3 ? 0.9 : 0.52;
          }
          // Preserve warm amber glow on Laurel Gate visitor lodge windows & gateway lanterns
          const isAmberGlow = (assetId === 'visitor_lodge' || assetId === 'park_gateway_arch') &&
            (nameLow.includes('amber') || (target.name || '').toLowerCase().includes('amber') || (target.emissive && target.emissive.r > 0.5));
          if (isAmberGlow) {
            target.emissive?.setHex(0xe89a3c);
            target.emissiveIntensity = assetId === 'visitor_lodge' ? 0.92 : 0.78;
          } else if (typeof target.emissiveIntensity === 'number' && target.emissiveIntensity > 0.32) {
            target.emissiveIntensity = 0.32;
          }
          return target;
        });
        obj.material = Array.isArray(obj.material) ? finalMats : finalMats[0];
      }

      if (isCanopy) canopyMeshes.push(obj);
    });

    // Ground the model cleanly at Y = 0 if slightly offset
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.04) {
      root.position.y -= box.min.y;
      root.updateMatrixWorld(true);
    }

    let bridgeDeckY = 2.02;
    if (bridgeDeckObj) {
      const deckBox = new THREE.Box3().setFromObject(bridgeDeckObj);
      if (Number.isFinite(deckBox.max.y)) bridgeDeckY = deckBox.max.y;
    }

    return { turretObj, droneObj, bridgeDeckObj, bridgeDeckY, canopyMeshes };
  }

  _clearAssetGroup() {
    while (this.assetGroup.children.length) {
      const child = this.assetGroup.children[0];
      this.assetGroup.remove(child);
      this._disposeObjectTree(child, { keepSharedAssets: !!child.userData?.isGltfInstance });
    }
    this._activeTurret = null;
    this._activeDrone = null;
    this._activeBridgeDeck = null;
    this._activeCanopyMeshes = [];
  }

  _buildFallbackAsset() {
    switch (this.state.asset) {
      case 'infantry':
        return buildInfantrySquad(this.state.faction, this.state.pose);
      case 'tank':
        return buildTank(this.state.faction);
      case 'ifv':
        return buildIFV(this.state.faction);
      case 'apartment':
        return buildApartment(this.state.buildingState);
      case 'bridge':
        return buildBridge();
      case 'forest':
        return buildForest(this.state.canopyFade);
      default:
        return buildInfantrySquad(this.state.faction, this.state.pose);
    }
  }

  rebuildAsset() {
    const token = ++this._loadToken;
    const assetId = this.state.asset;
    const url = this._getModelUrl();

    const loadPromise = this._loadGltfCached(url);
    const extraForestInfantry =
      assetId === 'forest'
        ? this._loadGltfCached('./assets/models/infantry_atgm_orelia.glb').catch(() => null)
        : Promise.resolve(null);

    const extraCoverKit =
      assetId === 'wreck_truck'
        ? Promise.all([
            this._loadGltfCached('./assets/models/crates_ammo.glb').catch(() => null),
            this._loadGltfCached('./assets/models/cover_sandbags.glb').catch(() => null),
            this._loadGltfCached('./assets/models/cover_jersey.glb').catch(() => null),
            this._loadGltfCached('./assets/models/cover_hedgehog.glb').catch(() => null)
          ])
        : Promise.resolve(null);

    Promise.all([loadPromise, extraForestInfantry, extraCoverKit])
      .then(([gltf, forestTeamGltf, coverKitGltfs]) => {
        if (this._disposed || token !== this._loadToken) return;

        const container = new THREE.Group();
        container.userData.isGltfInstance = true;
        const cloned = SkeletonUtils.clone(gltf.scene);
        container.add(cloned);

        const { turretObj, droneObj, bridgeDeckObj, bridgeDeckY, canopyMeshes } = this._prepareLoadedScene(cloned, assetId);

        if (assetId === 'forest' && forestTeamGltf) {
          let hasSoldier = false;
          cloned.traverse((o) => {
            const n = (o.name || '').toLowerCase();
            if (n.includes('soldier') || n.includes('infantry') || n.includes('tactical-ring')) hasSoldier = true;
          });
          if (!hasSoldier) {
            const teamClone = SkeletonUtils.clone(forestTeamGltf.scene);
            this._prepareLoadedScene(teamClone, 'infantry');
            teamClone.scale.setScalar(0.86);
            teamClone.position.set(0.15, 0.14, 0.25);
            container.add(teamClone);
          }
        }

        // Compose Roadblock Wreck & Tactical Cover Kit diorama cleanly around the burned-out truck
        if (assetId === 'wreck_truck' && Array.isArray(coverKitGltfs)) {
          cloned.position.set(-0.6, 0, -0.3);
          cloned.rotation.y = 0.28;
          const placements = [
            { gltf: coverKitGltfs[0], pos: [2.75, 0, -1.15], rotY: -0.45 }, // crates_ammo
            { gltf: coverKitGltfs[1], pos: [2.3, 0, 2.25], rotY: 0.35 },    // cover_sandbags
            { gltf: coverKitGltfs[2], pos: [-2.15, 0, 2.7], rotY: -0.25 },  // cover_jersey
            { gltf: coverKitGltfs[3], pos: [0.35, 0, 3.2], rotY: 0.55 }     // cover_hedgehog
          ];
          for (const p of placements) {
            if (!p.gltf) continue;
            const part = SkeletonUtils.clone(p.gltf.scene);
            this._prepareLoadedScene(part, 'prop');
            part.position.set(p.pos[0], p.pos[1], p.pos[2]);
            part.rotation.y = p.rotY;
            container.add(part);
          }
        }

        this._clearAssetGroup();
        this.assetGroup.add(container);
        this._activeTurret = turretObj;
        this._turretBaseY = turretObj ? turretObj.rotation.y : 0;
        this._activeDrone = droneObj;
        this._droneBaseY = droneObj ? droneObj.position.y : 2.4;
        this._activeBridgeDeck = bridgeDeckObj;
        this._bridgeDeckY = bridgeDeckY;
        this._activeCanopyMeshes = canopyMeshes;
        if (assetId === 'forest') {
          this._applyCanopyFade(this.state.canopyFade);
        }
        this._renderOnce();
      })
      .catch(() => {
        if (this._disposed || token !== this._loadToken) return;
        this._clearAssetGroup();
        const fallback = this._buildFallbackAsset();
        this.assetGroup.add(fallback);
        this._activeTurret = fallback.getObjectByName('animated-turret') || null;
        this._turretBaseY = 0;
        this._activeDrone = null;
        this._activeBridgeDeck = fallback.getObjectByName('bridge-deck') || null;
        this._bridgeDeckY = 2.02;
        this._renderOnce();
      });
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._loadToken++;
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();

    if (this._onPointerDown) this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    if (this._onPointerUp) this.canvas.removeEventListener('pointerup', this._onPointerUp);
    if (this._onDblClick) this.canvas.removeEventListener('dblclick', this._onDblClick);
    if (this._onContextLost) this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    if (this._onContextRestored) this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    if (this._onWindowResize) window.removeEventListener('resize', this._onWindowResize);

    while (this.vfxItems.length) {
      this._disposeVfxItem(this.vfxItems.pop());
    }
    if (this._vfxGeos) {
      Object.values(this._vfxGeos).forEach((g) => g.dispose());
      this._vfxGeos = null;
    }
    this._clearAssetGroup();
    if (this._gltfCache) {
      this._gltfCache.forEach((p) => {
        p.then((gltf) => this._disposeObjectTree(gltf.scene)).catch(() => {});
      });
      this._gltfCache.clear();
    }
    if (this.plinthGroup) this._disposeObjectTree(this.plinthGroup);
    if (this.grid) this._disposeObjectTree(this.grid);
    if (this._envRT) this._envRT.dispose();
    if (this._pmrem) this._pmrem.dispose();
    if (this.composer) this.composer.dispose();
    if (this._composerRT) this._composerRT.dispose();

    this.controls?.dispose();
    this._modelDecoders?.dispose?.();
    this.renderer?.dispose();
  }

  _loop() {
    if (this._disposed || this._suspended) return;
    this._raf = requestAnimationFrame(() => this._loop());
    if (this._contextLost) return;
    const now = performance.now();
    const dt = Math.min(Math.max(0, (now - this._lastTime) * 0.001), 0.05);
    this._lastTime = now;
    this._elapsed += dt;
    const t = this._elapsed;

    if (this.state.autoRotate) {
      this.assetGroup.rotation.y += 0.006;
    }

    const turret = this._activeTurret || this.assetGroup.getObjectByName('Turret') || this.assetGroup.getObjectByName('animated-turret');
    if (turret) {
      turret.rotation.y = (this._turretBaseY || 0) + Math.sin(t * 0.65) * 0.42;
    }

    const drone = this._activeDrone || this.assetGroup.getObjectByName('Drone_Body');
    if (drone) {
      drone.position.y = (this._droneBaseY || 2.4) + Math.sin(t * 3.2) * 0.14;
      drone.rotation.y += dt * 0.9;
      drone.rotation.z = Math.sin(t * 2.1) * 0.06;
    }

    // Pulse dynamic blast light with a primary blinding flash + quick secondary ember flicker pulse off walls & steel
    if (this._blastLightState.active) {
      const bs = this._blastLightState;
      bs.age += dt;
      if (bs.age >= bs.duration) {
        bs.active = false;
        this.blastLight.intensity = 0;
      } else {
        const a = bs.age;
        // Primary concussive flash + secondary fireball expansion ember pulse around 0.24s - 0.62s + smoldering tail
        const primary = bs.peak * Math.exp(-a * 6.8);
        const pulseArg = (a - 0.34) / 0.14;
        const secondaryPulse = 36.0 * Math.exp(-pulseArg * pulseArg);
        const emberTail = 16.0 * Math.exp(-Math.max(0, a - 0.45) * 2.1);
        const flicker = 0.84 + 0.16 * Math.sin(t * 46.0) * Math.cos(t * 29.0);
        this.blastLight.intensity = Math.max(0, (primary + secondaryPulse + emberTail) * flicker);
        this.blastLight.position.set(
          bs.basePos.x + Math.sin(t * 17.0) * 0.12,
          bs.basePos.y + 1.9 + Math.min(2.2, a * 1.55),
          bs.basePos.z + Math.cos(t * 14.0) * 0.12
        );
        if (a < 0.09) {
          this.blastLight.color.setHex(0xffdca0);
        } else if (a < 0.55) {
          this.blastLight.color.setHex(0xff7d22);
        } else {
          this.blastLight.color.setHex(0xee430c);
        }
      }
    }

    if (this.muzzleLight.intensity > 0.05) {
      this.muzzleLight.intensity *= Math.pow(0.0006, dt);
    } else {
      this.muzzleLight.intensity = 0;
    }
    if (this.impactLight.intensity > 0.05) {
      this.impactLight.intensity *= Math.pow(0.0008, dt);
    } else {
      this.impactLight.intensity = 0;
    }

    // Update active WebGL shader VFX items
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
        const vs = item.vfxScale || 1.0;
        const sc = (1.1 + Math.pow(p, 0.35) * 2.4) * vs;
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * 4.5;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'fireball') {
        item.mat.uniforms.uTime.value = t;
        item.mat.uniforms.uAge.value = p;
        const sc = (item.baseScale || 1.5) + Math.pow(p, 0.44) * (item.growScale || 3.4);
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * (item.rotSpeed || 0.5);
        item.mesh.scale.setScalar(sc);
        item.mesh.position.y += dt * (item.riseSpeed || 1.5);
      } else if (item.kind === 'shock') {
        item.mat.uniforms.uAge.value = p;
        const sc = 1.2 + Math.pow(p, 0.72) * 13.5;
        item.mesh.scale.set(sc, sc, 1);
      } else if (item.kind === 'dustRing') {
        item.mat.uniforms.uAge.value = p;
        const sc = 1.6 + Math.pow(p, 0.52) * 11.8;
        item.mesh.scale.set(sc, sc, 1);
      } else if (item.kind === 'groundDust') {
        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.multiplyScalar(Math.pow(0.14, dt));
        item.vel.y += 0.24 * dt;
        const sc = item.baseScale * (0.9 + Math.pow(p, 0.55) * 2.4);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * (item.rotSpeed || 0.6);
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'smoke') {
        item.mat.uniforms.uTime.value = t;
        item.mat.uniforms.uAge.value = p;
        // Cool base ember heat-scattering rapidly as smoke rises out of the blast core
        const heightAboveBase = Math.max(0, item.mesh.position.y - item.baseY);
        const heightCool = Math.max(0, 1.0 - heightAboveBase / 3.4);
        const timeCool = Math.max(0, 1.0 - p * 1.75);
        const emberFlicker = 0.85 + 0.15 * Math.sin(t * 22.0 + i);
        item.mat.uniforms.uEmber.value = item.initialEmber * heightCool * timeCool * emberFlicker;

        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.x *= Math.pow(0.55, dt);
        item.vel.z *= Math.pow(0.55, dt);
        item.vel.y = Math.max(1.05, item.vel.y * Math.pow(0.78, dt));
        item.mesh.position.x += (0.28 + Math.sin(t * 1.1 + i * 0.7) * 0.08) * dt * (0.3 + p);
        item.mesh.position.z += (-0.14 + Math.cos(t * 0.9 + i * 0.5) * 0.06) * dt * (0.3 + p);

        const sc = item.baseScale + Math.pow(p, 0.72) * item.growScale;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * (item.rotSpeed || 0.3);
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'ember') {
        item.theta += item.omega * dt;
        const height = Math.max(0, item.mesh.position.y - item.baseY);
        const swirlR = item.radius * (1.0 + height * 0.18);
        item.mesh.position.x = item.centerX + Math.cos(item.theta) * swirlR + p * 0.45;
        item.mesh.position.z = item.centerZ + Math.sin(item.theta) * swirlR - p * 0.22;
        item.mesh.position.y += item.riseSpeed * (1.0 - p * 0.35) * dt;
        const flick = 0.55 + 0.45 * Math.sin(t * 28.0 + item.flickerPhase);
        item.mat.opacity = Math.max(0, (1.0 - Math.pow(p, 1.4)) * flick);
      } else if (item.kind === 'spark') {
        item.vel.y -= 14.2 * dt;
        item.mesh.position.addScaledVector(item.vel, dt);
        const floorY = (item.baseY || 0) + 0.05;
        if (item.mesh.position.y < floorY) {
          item.mesh.position.y = floorY;
          item.vel.y *= -0.44;
          item.vel.x *= 0.72;
          item.vel.z *= 0.72;
        }
        const speed = item.vel.length();
        item.mesh.scale.set(1, 1, Math.max(0.35, Math.min(1.85, speed * 0.16)));
        if (speed > 0.05) {
          item.mesh.lookAt(this._tmpVecA.copy(item.mesh.position).add(item.vel));
        }
        item.mat.opacity = 1.0 - Math.pow(p, 1.45);
      } else if (item.kind === 'debris') {
        item.vel.y -= 13.8 * dt;
        item.mesh.position.addScaledVector(item.vel, dt);
        item.mesh.rotation.x += item.spin.x * dt;
        item.mesh.rotation.y += item.spin.y * dt;
        item.mesh.rotation.z += item.spin.z * dt;
        const floorY = (item.baseY || 0) + 0.08;
        if (item.mesh.position.y < floorY) {
          item.mesh.position.y = floorY;
          item.vel.y *= -0.28;
          item.vel.x *= 0.58;
          item.vel.z *= 0.58;
          item.spin.multiplyScalar(0.5);
        }
        item.mat.opacity = 1.0 - Math.max(0, (p - 0.65) / 0.35);
      } else if (item.kind === 'impactDust') {
        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.multiplyScalar(Math.pow(0.18, dt));
        item.vel.y += 0.35 * dt;
        const sc = item.baseScale * (1.0 + p * 2.5);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * (item.rotSpeed || 1.0);
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'muzzleFlash') {
        const sc = 0.75 + p * 1.15;
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * 14.0;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'tracer') {
        if (!item.fired) {
          item.fired = true;
          // Rapid muzzle-flash light pulse + HDR starburst billboard per shot
          this.muzzleLight.position.copy(item.start);
          this.muzzleLight.intensity = 28 + Math.random() * 14;
          const mfMat = new THREE.ShaderMaterial({
            vertexShader: this.billboardVert,
            fragmentShader: this.muzzleFlashFrag,
            uniforms: {
              uAge: { value: 0 },
              uSeed: { value: Math.random() * 60 },
              uSize: { value: 0.9 },
              uRot: { value: Math.random() * Math.PI * 2 }
            },
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const mf = new THREE.Mesh(this._vfxGeos.plane, mfMat);
          mf.position.copy(item.start);
          mf.renderOrder = 6;
          this.vfxGroup.add(mf);
          this.vfxItems.push({
            kind: 'muzzleFlash',
            mesh: mf,
            mat: mfMat,
            sharedGeo: true,
            age: 0,
            maxAge: 0.065
          });
        }

        const traveled = item.age * item.speed;
        if (traveled >= item.flightDist) {
          if (!item.impacted) {
            item.impacted = true;
            this._spawnBulletImpact(
              item.impactPoint,
              item.impactNormal,
              item.dir,
              item.isMetal,
              item.groundY
            );
          }
          this._disposeVfxItem(item);
          this.vfxItems.splice(i, 1);
          continue;
        }
        item.mesh.position.copy(item.start).addScaledVector(item.dir, traveled);
      } else if (item.kind === 'crater') {
        item.mat.opacity = 0.74 * (1.0 - Math.max(0, (p - 0.72) / 0.28));
      }
    }

    this.controls.update();

    // Concussive camera micro-shake applied along camera screen plane and cleanly restored after render (zero drift!)
    let appliedShake = false;
    if (this.shakeIntensity > 0.004) {
      this.activeCamera.updateMatrixWorld();
      this._camRight.setFromMatrixColumn(this.activeCamera.matrixWorld, 0);
      this._camUp.setFromMatrixColumn(this.activeCamera.matrixWorld, 1);
      const sx = (Math.random() - 0.5) * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * this.shakeIntensity;
      this._shakeOffset
        .copy(this._camRight)
        .multiplyScalar(sx)
        .addScaledVector(this._camUp, sy);
      this.activeCamera.position.add(this._shakeOffset);
      appliedShake = true;
      this.shakeIntensity *= Math.pow(0.012, dt);
    } else {
      this.shakeIntensity = 0;
    }

    this._renderScene();

    if (appliedShake) {
      this.activeCamera.position.sub(this._shakeOffset);
    }
  }
}
