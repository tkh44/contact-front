'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');

globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [255, 216, 255]);
  assert.deepEqual([...bytes.slice(-2)], [255, 217]);
  return { width: 1024, height: 1024, close() {} };
};

const { GLTFLoader } = require('three/addons/loaders/GLTFLoader.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { BattlefieldAtmosphere } = require('./battlefieldAtmosphere.js');
const { createGameState } = require('./simCore.js');
const { createWoodlandKit } = require('./worldModels.js');
const { fractureExterior } = require('./architectureDamage.js');

let THREE;
before(async () => {
  THREE = await import('three');
});

function trackDispose(obj) {
  let count = 0;
  obj.addEventListener('dispose', () => count++);
  return () => count;
}

async function makeReplayRenderer() {
  const pending = [];
  const scene = new THREE.Scene();
  const worldGroup = new THREE.Group();
  const destructibleGroup = new THREE.Group();
  const buildingsGroup = new THREE.Group();
  const forestsGroup = new THREE.Group();
  const propsGroup = new THREE.Group();
  const vlsGroup = new THREE.Group();
  const unitsGroup = new THREE.Group();
  const previewGroup = new THREE.Group();
  const smokeScreenGroup = new THREE.Group();
  const vfxGroup = new THREE.Group();
  scene.add(
    worldGroup,
    destructibleGroup,
    buildingsGroup,
    forestsGroup,
    propsGroup,
    vlsGroup,
    unitsGroup,
    previewGroup,
    smokeScreenGroup,
    vfxGroup
  );

  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    isWebGL: false,
    _disposed: false,
    scene,
    worldGroup,
    destructibleGroup,
    buildingsGroup,
    forestsGroup,
    propsGroup,
    vlsGroup,
    unitsGroup,
    previewGroup,
    smokeScreenGroup,
    vfxGroup,
    selectedUnitIds: new Set(),
    playerFaction: 'orelia',
    replayMode: true,
    timeScale: 0,
    camHeight: 110,
    _elapsed: 0,
    _latestState: null,
    _buildingRecords: new Map(),
    _forestRecords: new Map(),
    _propRecords: new Map(),
    _vlRecords: new Map(),
    _unitRecords: new Map(),
    _smokeRecords: new Map(),
    _projectileRecords: new Map(),
    _simCraterRecords: new Map(),
    _soldierTemplates: new Map(),
    _soldierRigTemplates: new Map(),
    _gltfPromises: new Map(),
    _sharedTextureCache: new Map(),
    _trackRutItems: [],
    _trackRutPool: null,
    _trackRutCursor: 0,
    _trackRutCount: 0,
    _craterClodPool: null,
    _craterClodHandles: [],
    _poolDummy: new THREE.Object3D(),
    _plateHits: [],
    _blastLights: [{ light: new THREE.PointLight(0xff8a30, 0, 44, 2), active: false, age: 0, duration: 1, peak: 50, basePos: new THREE.Vector3() }],
    muzzleLight: { intensity: 0 },
    vfxItems: [],
    _consumedEvents: new WeakSet(),
    _vfxGeos: {
      debris: new THREE.DodecahedronGeometry(0.28, 0),
      plane: new THREE.PlaneGeometry(1, 1),
      missile: new THREE.CylinderGeometry(0.1, 0.1, 1, 6),
      ember: new THREE.SphereGeometry(0.1, 6, 4)
    },
    billboardVert: 'void main() { gl_Position = vec4(0.0); }',
    tacticalSmokeFrag: 'void main() { gl_FragColor = vec4(1.0); }',
    _impactBowlMat: new THREE.MeshStandardMaterial({ vertexColors: true }),
    _trackRutMat: new THREE.MeshStandardMaterial({ color: 0x3b3127 }),
    _hoverWorld: { x: 0, y: 0, z: 0, hoverUnitId: null, friendlyUnitId: null, buildingId: null },
    _deployPreview: null,
    _fowAccum: 5,
    _fowUpdates: 0,
    _atmosphere: new BattlefieldAtmosphere(vfxGroup, destructibleGroup, scene, {
      getSurfaceY: () => 0,
      isWebGL: false
    }),
    _ensureStaticMapEntities() {},
    _updateFogOfWarTexture() {
      this._fowUpdates++;
    },
    _loadGltf(url) {
      if (!url.includes('field_')) return Promise.reject(new Error('skip vehicle glb in unit test'));
      const buf = fs.readFileSync(path.resolve(__dirname, '../../', url));
      const load = new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
      pending.push(load);
      return load;
    }
  });

  renderer._prewarmCoreModels();
  await Promise.all(pending);
  return renderer;
}

test('BattleRenderer.dispose() releases all scene groups, material dispose hooks, templates, shadow maps, and bloom high-pass once', () => {
  const view = Object.create(BattleRenderer.prototype);
  const scene = new THREE.Scene();
  const groups = [
    'worldGroup',
    'destructibleGroup',
    'buildingsGroup',
    'forestsGroup',
    'propsGroup',
    'vlsGroup',
    'unitsGroup',
    'previewGroup',
    'smokeScreenGroup',
    'vfxGroup'
  ];
  for (const name of groups) {
    view[name] = new THREE.Group();
    scene.add(view[name]);
  }
  view.scene = scene;
  view._unitRecords = new Map();
  view._buildingRecords = new Map();
  view._forestRecords = new Map();
  view._propRecords = new Map();
  view._vlRecords = new Map();
  view._smokeRecords = new Map();
  view._projectileRecords = new Map();
  view._simCraterRecords = new Map();
  view._soldierTemplates = new Map();
  view._soldierRigTemplates = new Map();
  view._gltfPromises = new Map([['test.glb', Promise.resolve()]]);
  view._sharedTextureCache = new Map();
  view._trackRutItems = [];
  view._craterClodHandles = [];
  view._plateHits = [{ id: 'p1' }];
  view._woodlandScreens = [{ trees: [] }];
  view._supplyStacks = [{}];
  view._coverDotPool = [{}];
  view._modelSettles = [{}];
  view.vfxItems = [];
  view._blastLights = [{ light: new THREE.PointLight(0xff8800, 1, 10) }];
  view.canvas = new EventTarget();
  let roDisconnected = 0;
  view._ro = { disconnect() { roDisconnected++; } };

  // Simulate the 7 custom material dispose hooks across scene groups
  const hookCounts = [];
  const hookedTexCounts = [];
  const geoCounts = [];
  for (const name of ['worldGroup', 'buildingsGroup', 'forestsGroup', 'propsGroup', 'vlsGroup', 'previewGroup']) {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    let hookFired = 0;
    mat.addEventListener('dispose', () => {
      hookFired++;
      tex.dispose();
    });
    hookCounts.push(() => hookFired);
    hookedTexCounts.push(trackDispose(tex));
    geoCounts.push(trackDispose(geo));
    view[name].add(new THREE.Mesh(geo, mat));
  }

  // Embedded GLB texture without custom dispose listener + InstancedMesh
  const embeddedTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
  const embeddedTexCount = trackDispose(embeddedTex);
  const instGeo = new THREE.BoxGeometry(1, 1, 1);
  const instMat = new THREE.MeshStandardMaterial({ map: embeddedTex });
  const instMesh = new THREE.InstancedMesh(instGeo, instMat, 4);
  const instCount = trackDispose(instMesh);
  view.worldGroup.add(instMesh);

  // Detached prop record + fractured building + detached building variant
  const detachedProp = new THREE.Group();
  const detachedPropGeo = new THREE.BoxGeometry(1, 1, 1);
  const detachedPropMat = new THREE.MeshStandardMaterial();
  const detachedPropGeoCount = trackDispose(detachedPropGeo);
  const detachedPropMatCount = trackDispose(detachedPropMat);
  detachedProp.add(new THREE.Mesh(detachedPropGeo, detachedPropMat));
  view._propRecords.set('prop_1', detachedProp);

  const bldgGroup = new THREE.Group();
  const intactGroup = new THREE.Group();
  const intactGeo = new THREE.BoxGeometry(6, 4, 6);
  const intactMat = new THREE.MeshStandardMaterial();
  const intactGeoCount = trackDispose(intactGeo);
  intactGroup.add(new THREE.Mesh(intactGeo, intactMat));
  bldgGroup.add(intactGroup);
  view.buildingsGroup.add(bldgGroup);
  const detachedRuin = new THREE.Group();
  const ruinGeo = new THREE.BoxGeometry(4, 1, 4);
  const ruinGeoCount = trackDispose(ruinGeo);
  detachedRuin.add(new THREE.Mesh(ruinGeo, new THREE.MeshStandardMaterial()));
  const bldgRec = {
    group: bldgGroup,
    variants: { intact: intactGroup, rubbled: detachedRuin },
    fractures: null
  };
  fractureExterior(bldgRec, { id: 'bldg_1', x: 0, z: 0, width: 6, depth: 6, height: 4 }, 2);
  assert.ok(bldgRec.fractures && bldgRec.fractures.length > 0);
  view._buildingRecords.set('bldg_1', bldgRec);

  // Woodland kit, soldier template, shadow maps, and UnrealBloomPass.materialHighPassFilter
  view._woodlandKit = createWoodlandKit();
  const barkMatCount = trackDispose(view._woodlandKit.bark);
  const barkTexCount = trackDispose(view._woodlandKit.bark.map);

  const tplMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const tplGeoCount = trackDispose(tplMesh.geometry);
  view._soldierTemplates.set('orelia_standing', tplMesh);

  const shadowMap = new THREE.WebGLRenderTarget(16, 16);
  const shadowMapCount = trackDispose(shadowMap);
  view.sun = new THREE.DirectionalLight(0xffffff, 1);
  view.sun.shadow.map = shadowMap;
  const highPassMat = new THREE.ShaderMaterial();
  const highPassCount = trackDispose(highPassMat);
  view.bloomPass = {
    materialHighPassFilter: highPassMat,
    dispose() {}
  };
  let renderListsDisposed = 0;
  let rendererDisposed = 0;
  view.renderer = {
    renderLists: { dispose() { renderListsDisposed++; } },
    dispose() { rendererDisposed++; }
  };

  const prevWindow = globalThis.window;
  globalThis.window = new EventTarget();
  try {
    view.dispose();
    view.dispose(); // idempotent
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }

  assert.equal(roDisconnected, 1);
  assert.equal(renderListsDisposed, 1);
  assert.equal(rendererDisposed, 1);
  for (const getHook of hookCounts) assert.equal(getHook(), 1, 'material dispose hook should fire once');
  for (const getTex of hookedTexCounts) assert.equal(getTex(), 1, 'hooked procedural texture should dispose strictly once');
  for (const getGeo of geoCounts) assert.equal(getGeo(), 1, 'scene group geometry should dispose once');
  assert.equal(embeddedTexCount(), 1, 'embedded texture should dispose strictly once');
  assert.equal(instCount(), 1, 'InstancedMesh should dispose once');
  assert.equal(detachedPropGeoCount(), 1);
  assert.equal(detachedPropMatCount(), 1);
  assert.equal(intactGeoCount(), 1, 'restored fractured building geometry should dispose once');
  assert.equal(ruinGeoCount(), 1, 'detached building variant should dispose once');
  assert.equal(barkMatCount(), 1);
  assert.equal(barkTexCount(), 1);
  assert.equal(tplGeoCount(), 1);
  assert.equal(shadowMapCount(), 1);
  assert.equal(highPassCount(), 1, 'bloomPass.materialHighPassFilter should dispose once');

  for (const name of groups) {
    assert.equal(view[name].children.length, 0, `${name} should be cleared`);
  }
  assert.equal(scene.children.length, 0, 'scene should be cleared');
  assert.equal(view._buildingRecords.size, 0);
  assert.equal(view._propRecords.size, 0);
  assert.equal(view._soldierTemplates.size, 0);
  assert.equal(view._gltfPromises.size, 0);
  assert.equal(view._woodlandKit, null);
});

test('seekReplay in-place resync preserves unit rigs, un-chars rewound wrecks, revives soldiers, diffs craters, and respects #273 patrol roles', async (t) => {
  const r = await makeReplayRenderer();
  t.after(() => {
    const prevWindow = globalThis.window;
    globalThis.window = new EventTarget();
    try {
      r.canvas = new EventTarget();
      r.dispose();
    } finally {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    }
  });

  // Add a building record and VL record to verify building & VL resync too
  const bGroup = new THREE.Group();
  const intactMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 8), new THREE.MeshStandardMaterial());
  const rubbledMesh = new THREE.Mesh(new THREE.BoxGeometry(8, 1.5, 8), new THREE.MeshStandardMaterial());
  rubbledMesh.visible = false;
  bGroup.add(intactMesh, rubbledMesh);
  r.buildingsGroup.add(bGroup);
  r._buildingRecords.set('bldg_test', {
    id: 'bldg_test',
    group: bGroup,
    variants: { intact: intactMesh, cutaway2: intactMesh, rubbled: rubbledMesh },
    activeVariant: 'intact',
    damageStage: 0,
    exteriorStage: 0,
    localW: 8,
    localD: 8,
    y: 0
  });

  const vlRingMat = new THREE.MeshBasicMaterial({ color: 0xaab6c4 });
  const vlFillMat = new THREE.MeshBasicMaterial({ color: 0xaab6c4 });
  const vlBeaconMat = new THREE.MeshBasicMaterial({ color: 0xaab6c4 });
  const vlGemMat = new THREE.MeshStandardMaterial({ color: 0xaab6c4, emissive: 0xaab6c4 });
  r._vlRecords.set('vl_1', {
    group: new THREE.Group(),
    id: 'vl_1',
    ringMat: vlRingMat,
    fillMat: vlFillMat,
    beaconMat: vlBeaconMat,
    gemMat: vlGemMat,
    owner: null,
    contested: false,
    capture: 0
  });

  let resetCalls = 0;
  const origReset = r._resetMatchVisuals.bind(r);
  r._resetMatchVisuals = () => {
    resetCalls++;
    return origReset();
  };

  // Tick 300: tank + rifle squad + #273 scout patrol all alive, 1 crater, building intact, VL neutral
  const baseState = createGameState({
    seed: 4242,
    oreliaLoadout: ['otf_tank', 'otf_rifle', 'otf_scout'],
    severiaLoadout: ['sga_scout'],
    autoStartBattle: true
  });
  baseState.tick = 300;
  baseState.craters = [{ id: 'cr_1', x: 12, z: 18, radius: 3.4 }];
  baseState.buildings = [{ id: 'bldg_test', x: 0, z: 0, width: 8, depth: 8, height: 5, hp: 100, maxHp: 100, rubbled: false }];
  baseState.vls = [{ id: 'vl_1', owner: null, contested: false, capture: 0 }];
  baseState.smokes = [{ id: 'sm_1', x: 5, z: 5, radius: 14, ttl: 300, maxTtl: 600 }];
  for (const u of baseState.units) {
    u.spottedByOrelia = true;
    u.spottedBySeveria = true;
  }

  r._syncVls({...baseState,campaign:{chapter:2,relief:true,fuel:2}});
  assert.equal(r._vlRecords.get('vl_1').group.visible, false);
  r.syncState(baseState, { replayMode: true, playerFaction: 'orelia' });
  assert.equal(r._vlRecords.get('vl_1').group.visible, true);
  assert.equal(resetCalls, 0);

  const tankUnit = baseState.units.find((u) => u.isVehicle);
  const rifleUnit = baseState.units.find((u) => !u.isVehicle && u.variant !== 'scout');
  const scoutUnit = baseState.units.find((u) => u.faction === 'orelia' && u.variant === 'scout');
  assert.ok(tankUnit && rifleUnit && scoutUnit);

  const tankRec = r._unitRecords.get(tankUnit.id);
  const rifleRec = r._unitRecords.get(rifleUnit.id);
  const scoutRec = r._unitRecords.get(scoutUnit.id);
  const origRifleRigs = rifleRec.soldierRigs.slice();
  const origScoutRigs = scoutRec.soldierRigs.slice();
  assert.ok(origRifleRigs.length >= 6);
  assert.deepEqual(origScoutRigs.map((rig) => rig.visualRole), ['sniper', 'spotter', 'security']);

  // Capture tank's original un-charred hull color
  let origTankColor = null;
  tankRec.bodyGroup.traverse((o) => {
    if (o.isMesh && origTankColor === null && o.material?.color) origTankColor = o.material.color.getHex();
  });
  assert.notEqual(origTankColor, null);
  assert.notEqual(origTankColor, 0x282522);

  const cr1Group = r._simCraterRecords.get('cr_1');
  assert.ok(cr1Group);
  let cr1Disposed = 0;
  cr1Group.userData.bowlGeo.addEventListener('dispose', () => cr1Disposed++);

  // Add transient VFX item to ensure in-place seek clears it
  const tmpMat = new THREE.MeshBasicMaterial();
  const tmpMesh = new THREE.Mesh(r._vfxGeos.plane, tmpMat);
  r.vfxGroup.add(tmpMesh);
  r.vfxItems.push({ mesh: tmpMesh, mat: tmpMat, sharedGeo: true, sharedMat: false });

  // A mid-stride player takeover retains the displayed positions and VFX
  // while subsequent orders use the practice clone, never the original.
  r.timeScale=0;
  const moving=rifleRec.motion[0];
  moving.x-=1.8;
  moving.wx-=1.8;
  const expectedX=moving.x;
  const practice=structuredClone(baseState);
  r.syncState(practice,{replayMode:false,takeoverFrom:baseState});
  assert.equal(resetCalls,0);
  assert.equal(r._unitRecords.get(rifleUnit.id),rifleRec);
  assert.equal(rifleRec.motion[0],moving);
  assert.equal(rifleRec.soldierSlots[0].position.x,expectedX);
  assert.equal(rifleRec.unitData,practice.units.find(u=>u.id===rifleUnit.id));
  assert.ok(r.vfxItems.some(item=>item.mesh===tmpMesh));

  // Tick 2700: scrub FORWARD — tank destroyed (wreck), 2 riflemen dead, building rubbled, 2nd crater added, VL captured
  const lateState = structuredClone(baseState);
  lateState.tick = 2700;
  const lateTank = lateState.units.find((u) => u.id === tankUnit.id);
  lateTank.alive = false;
  lateTank.hp = 0;
  lateTank.x += 25;
  const lateRifle = lateState.units.find((u) => u.id === rifleUnit.id);
  lateRifle.x -= 18;
  lateRifle.soldiers[0].alive = false;
  lateRifle.soldiers[1].alive = false;
  lateState.craters.push({ id: 'cr_2', x: -20, z: -15, radius: 4.0 });
  lateState.buildings[0].hp = 0;
  lateState.buildings[0].rubbled = true;
  lateState.vls[0].owner = 'orelia';
  lateState.smokes = [];

  r.syncState(lateState, { replayMode: true, playerFaction: 'orelia', isSeek: true });

  assert.equal(resetCalls, 0, 'same-match forward seek must NOT call _resetMatchVisuals()');
  assert.equal(r._unitRecords.get(tankUnit.id), tankRec, 'tank record reused in place');
  assert.equal(r._unitRecords.get(rifleUnit.id), rifleRec, 'rifle record reused in place');
  assert.equal(r._unitRecords.get(scoutUnit.id), scoutRec, 'scout record reused in place');
  for (let i = 0; i < origRifleRigs.length; i++) {
    assert.equal(rifleRec.soldierRigs[i], origRifleRigs[i], 'skeletal rig reused in place');
  }
  assert.equal(r.vfxItems.length, 0, 'transient VFX cleared on seek');
  assert.equal(r._smokeRecords.size, 0, 'expired smokes cleared on seek');
  assert.equal(tankRec.markedWreck, true);
  assert.equal(r._atmosphere.wrecks.has(tankUnit.id), true, 'wreck registered in atmosphere');
  assert.equal(tankRec.root.position.x, lateTank.x);
  assert.equal(rifleRec.root.position.x, lateRifle.x);
  assert.equal(rifleRec.motion[0].alive, false);
  assert.equal(rifleRec.soldierRigs[0].currentClip, 'death');
  assert.equal(cr1Disposed, 0, 'surviving crater cr_1 must not be disposed on forward seek');
  assert.equal(r._simCraterRecords.size, 2);
  assert.equal(r._craterClodHandles.length, 2);
  assert.equal(r._craterClodPool.count, 12);
  assert.equal(r._buildingRecords.get('bldg_test').activeVariant, 'rubbled');
  assert.equal(r._vlRecords.get('vl_1').owner, 'orelia');
  assert.equal(r._fowAccum, 0);
  assert.equal(r._redraw, true);

  // Scrub between two ticks where the tank is dead at BOTH ticks (90s -> 75s):
  // _atmosphere.clear() runs, so active wrecks must be re-registered in place.
  const midDeadState = structuredClone(lateState);
  midDeadState.tick = 2250;
  r.syncState(midDeadState, { replayMode: true, playerFaction: 'orelia', isSeek: true });
  assert.equal(resetCalls, 0, 'dead-to-dead same-match seek must stay in place');
  assert.equal(tankRec.markedWreck, true);
  assert.equal(r._atmosphere.wrecks.has(tankUnit.id), true, 'still-dead wreck must be re-registered after atmosphere clear');

  // Simulate dead rig becoming frozen & pose-adjusted before rewinding
  rifleRec.soldierRigs[0]._deadFrozen = true;
  rifleRec.soldierRigs[2]._recoilTimer = 0.2;

  // Scrub BACKWARD to tick 300 — tank alive again, all soldiers alive again, building intact, cr_2 gone
  const rewindState = structuredClone(baseState);
  r.syncState(rewindState, { replayMode: true, playerFaction: 'orelia', isSeek: true });

  assert.equal(resetCalls, 0, 'same-match backward seek must NOT call _resetMatchVisuals()');
  assert.equal(r._unitRecords.get(tankUnit.id), tankRec);
  assert.equal(tankRec.markedWreck, false, 'rewound tank must clear markedWreck');
  assert.equal(r._atmosphere.wrecks.size, 0, 'rewound tank wreck emitter must be cleared');
  let restoredTankColor = null;
  tankRec.bodyGroup.traverse((o) => {
    if (o.isMesh && restoredTankColor === null && o.material?.color) restoredTankColor = o.material.color.getHex();
  });
  assert.equal(restoredTankColor, origTankColor, 'rewound tank hull color must be un-charred');
  if (tankRec.turretObj) {
    assert.equal(tankRec.turretObj.rotation.z, 0, 'rewound turret z tilt restored');
    assert.equal(tankRec.turretObj.rotation.x, 0, 'rewound turret x tilt restored');
  }
  assert.equal(tankRec.root.position.x, tankUnit.x);
  assert.equal(rifleRec.motion[0].alive, true, 'rewound soldier must be alive');
  assert.equal(rifleRec.soldierRigs[0]._deadFrozen, false, 'rewound soldier must not stay dead-frozen');
  assert.notEqual(rifleRec.soldierRigs[0].currentClip, 'death', 'rewound soldier must sample an alive stance clip');
  assert.equal(rifleRec.soldierRigs[2]._recoilTimer, 0, 'transient recoil cleared on seek');
  assert.equal(cr1Disposed, 0, 'cr_1 preserved across rewind');
  assert.equal(r._simCraterRecords.size, 1, 'cr_2 removed on rewind');
  assert.equal(r._craterClodHandles.length, 1);
  assert.equal(r._craterClodPool.count, 6);
  assert.equal(r._buildingRecords.get('bldg_test').activeVariant, 'intact');
  assert.equal(r._vlRecords.get('vl_1').owner, null);
  assert.equal(r._smokeRecords.size, 1);

  // Fallback check 1: different mapId must fall back to _resetMatchVisuals()
  const otherMap = structuredClone(baseState);
  otherMap.mapId = 'laurelgate';
  r.syncState(otherMap, { replayMode: true, playerFaction: 'orelia', isSeek: true });
  assert.equal(resetCalls, 1, 'different mapId must fall back to full _resetMatchVisuals()');

  // Fallback check 2: #273 legacy patrol role change (sniper -> leader) must fall back to _resetMatchVisuals()
  const legacyPatrol = structuredClone(otherMap);
  const legacyScout = legacyPatrol.units.find((u) => u.faction === 'orelia' && u.variant === 'scout');
  legacyScout.soldiers[0].role = 'leader';
  r.syncState(legacyPatrol, { replayMode: true, playerFaction: 'orelia', isSeek: true });
  assert.equal(resetCalls, 2, 'patrol role mismatch must fall back to full _resetMatchVisuals()');
  assert.equal(r._unitRecords.get(legacyScout.id).soldierRigs[0].visualRole, 'leader');
});

test('gameController.destroy() removes all mounted DOM nodes, window/document listeners, and pending timers across repeated mount cycles', (t) => {
  let JSDOM, createCanvas;
  try {
    ({ JSDOM } = require('jsdom'));
    ({ createCanvas } = require('@napi-rs/canvas'));
  } catch {
    t.skip('jsdom/@napi-rs/canvas not installed in default NODE_PATH (run with NODE_PATH=/tmp/cf-qa/node_modules)');
    return;
  }

  const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/?map=siversk#play', pretendToBeVisual: true });
  const win = dom.window;
  const doc = win.document;

  const winListeners = new Map();
  const docListeners = new Map();
  const spyListeners = (target, store) => {
    const origAdd = target.addEventListener.bind(target);
    const origRem = target.removeEventListener.bind(target);
    target.addEventListener = (type, fn, opts) => {
      let set = store.get(type);
      if (!set) store.set(type, (set = new Set()));
      set.add(fn);
      return origAdd(type, fn, opts);
    };
    target.removeEventListener = (type, fn, opts) => {
      store.get(type)?.delete(fn);
      return origRem(type, fn, opts);
    };
  };
  spyListeners(win, winListeners);
  spyListeners(doc, docListeners);

  const countListeners = (store) => [...store.values()].reduce((acc, s) => acc + s.size, 0);

  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    self: globalThis.self,
    getComputedStyle: globalThis.getComputedStyle,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame
  };
  const activeRafs = new Set();
  let nextRaf = 1;
  globalThis.window = win;
  globalThis.document = doc;
  globalThis.self = win;
  globalThis.getComputedStyle = win.getComputedStyle;
  globalThis.requestAnimationFrame = (fn) => {
    const id = nextRaf++;
    activeRafs.add(id);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    activeRafs.delete(id);
  };
  win.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type !== '2d') return null;
    this._surf ??= createCanvas(this.width || 300, this.height || 150);
    return this._surf.getContext('2d');
  };
  win.HTMLElement.prototype.getBoundingClientRect = () => new win.DOMRect(0, 0, 1280, 720);

  t.after(() => {
    for (const [k, v] of Object.entries(prevGlobals)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
    win.close();
  });

  const { initPlayableGame } = require('./gameController.js');
  const rootEl = doc.querySelector('#game-root') || doc.body.appendChild(doc.createElement('div'));

  const logError = console.error;
  console.error = (...args) => {
    if (!args.join(' ').includes('Error creating WebGL context')) logError(...args);
  };
  try {
    for (let cycle = 0; cycle < 2; cycle++) {
      const game = initPlayableGame(rootEl);
      game.setActive(true);
      assert.ok(rootEl.querySelectorAll('*').length > 100, 'mounted game should create HUD/modal DOM');
      assert.ok(countListeners(winListeners) > 0, 'mounted game should attach window listeners');
      assert.ok(countListeners(docListeners) > 0, 'mounted game should attach document listeners');

      game.destroy();
      game.destroy(); // idempotent

      assert.equal(rootEl.children.length, 0, `cycle ${cycle}: destroy() must clear all DOM nodes under rootEl`);
      assert.equal(countListeners(winListeners), 0, `cycle ${cycle}: destroy() must remove all window listeners`);
      assert.equal(countListeners(docListeners), 0, `cycle ${cycle}: destroy() must remove all document listeners`);
      assert.equal(activeRafs.size, 0, `cycle ${cycle}: destroy() must cancel all active RAFs`);
      assert.equal(game.getRenderer(), null, `cycle ${cycle}: destroy() must release renderer reference`);
      assert.equal(game.getState(), null, `cycle ${cycle}: destroy() must release state reference`);
    }
  } finally {
    console.error = logError;
  }
});
