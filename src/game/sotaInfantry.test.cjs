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
const {
  SQUAD_FRUSTUM_RADIUS,
  OVERVIEW_LOD_HEIGHT,
  OVERVIEW_MOVING_LOD_INTERVAL,
  OVERVIEW_IDLE_LOD_INTERVAL,
  extractSoldierRigTemplate,
  createSoldierRig,
  updateSoldierRig,
  disposeSoldierRig,
  disposeRoleKitCache,
  updateSquadFrustum,
  isSquadInFrustum,
  resetSquadFrustum,
  resolveInfantryLodInterval,
} = require('./soldierRig.js');

let THREE;
before(async () => {
  THREE = await import('three');
});

let _oreliaTplPromise = null;
let _severiaTplPromise = null;

async function loadRigTemplate(faction = 'orelia') {
  const load = async (side) => {
    const file = path.resolve(__dirname, `../../assets/models/field_${side}.glb`);
    const buf = fs.readFileSync(file);
    const gltf = await new GLTFLoader().parseAsync(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
      ''
    );
    return extractSoldierRigTemplate(gltf, side);
  };
  if (faction === 'severia') {
    _severiaTplPromise ??= load('severia');
    return _severiaTplPromise;
  }
  _oreliaTplPromise ??= load('orelia');
  return _oreliaTplPromise;
}

function assertFiniteBones(rig, label) {
  for (const bone of rig.skeleton.bones) {
    for (const v of [
      bone.position.x, bone.position.y, bone.position.z,
      bone.quaternion.x, bone.quaternion.y, bone.quaternion.z, bone.quaternion.w,
      bone.scale.x, bone.scale.y, bone.scale.z,
    ]) {
      assert.ok(Number.isFinite(v), `${label}: non-finite transform on bone ${bone.name}`);
    }
    const qLen = bone.quaternion.length();
    assert.ok(Math.abs(qLen - 1) < 1e-3, `${label}: non-unit quaternion (${qLen}) on bone ${bone.name}`);
  }
}

test('kit mesh shadow LOD disables castShadow on all bone-socketed kits while preserving body SkinnedMesh shadow', async () => {
  const roles = [
    ['rifle', null],
    ['scout', 'scout'],
    ['spotter', 'scout'],
    ['mg', 'support'],
    ['at', 'atgm'],
    ['gunner', 'atgm'],
    ['leader', 'officer'],
    ['engineer', 'engineer'],
    ['breach', 'breach'],
    ['loader', 'at_gun'],
    ['gunner', 'at_gun'],
  ];

  for (const faction of ['orelia', 'severia']) {
    const tpl = await loadRigTemplate(faction);
    for (const [role, variant] of roles) {
      const rig = createSoldierRig(tpl, faction, role, variant);
      assert.equal(rig.mesh.castShadow, true, `${faction}/${role} body SkinnedMesh must cast shadows`);
      assert.equal(rig.mesh.receiveShadow, true, `${faction}/${role} body SkinnedMesh must receive shadows`);
      assert.ok(rig.kitMeshes.length > 0, `${faction}/${role} should have bone-socketed kitMeshes`);
      for (const kit of rig.kitMeshes) {
        assert.equal(kit.castShadow, false, `${faction}/${role} kit ${kit.name} must disable castShadow`);
        assert.equal(kit.receiveShadow, true, `${faction}/${role} kit ${kit.name} should keep receiveShadow`);
      }
      disposeSoldierRig(rig);
    }
  }
  disposeRoleKitCache();
});

test('overview altitude AnimationMixer throttling matches 60 Hz stride & time accumulation with 3x/6x fewer updates', async () => {
  const tpl = await loadRigTemplate('orelia');

  // Verify altitude threshold helper directly
  assert.equal(resolveInfantryLodInterval(45, true), 1);
  assert.equal(resolveInfantryLodInterval(OVERVIEW_LOD_HEIGHT, true), 1);
  assert.equal(resolveInfantryLodInterval(OVERVIEW_LOD_HEIGHT, false), 1);
  assert.equal(resolveInfantryLodInterval(OVERVIEW_LOD_HEIGHT + 1, true), OVERVIEW_MOVING_LOD_INTERVAL);
  assert.equal(resolveInfantryLodInterval(OVERVIEW_LOD_HEIGHT + 1, false), OVERVIEW_IDLE_LOD_INTERVAL);

  // 1. Moving squad: compare 60 Hz tactical (camHeight = 60) vs 20 Hz overview (camHeight = 160)
  const refWalk = createSoldierRig(tpl, 'orelia', 'rifle');
  const lodWalk = createSoldierRig(tpl, 'orelia', 'rifle');
  let refWalkUpdates = 0;
  let lodWalkUpdates = 0;
  const origRefUpdate = refWalk.mixer.update.bind(refWalk.mixer);
  const origLodUpdate = lodWalk.mixer.update.bind(lodWalk.mixer);
  refWalk.mixer.update = (d) => { refWalkUpdates++; return origRefUpdate(d); };
  lodWalk.mixer.update = (d) => { lodWalkUpdates++; return origLodUpdate(d); };

  const dt = 1 / 60;
  const speed = 1.8;
  const travel = speed * dt;
  // Transition both into 'walk' on frame 0 (clip change flushes immediately)
  updateSoldierRig(refWalk, { stance: 'walk', speed, travel, dt, camHeight: 60 });
  updateSoldierRig(lodWalk, { stance: 'walk', speed, travel, dt, camHeight: 160 });
  assert.equal(lodWalk.currentClip, 'walk');

  // Run 60 steady-state frames (20 flush cycles at interval=3)
  for (let f = 0; f < 60; f++) {
    updateSoldierRig(refWalk, { stance: 'walk', speed, travel, dt, camHeight: 60 });
    updateSoldierRig(lodWalk, { stance: 'walk', speed, travel, dt, camHeight: 160 });
  }
  assert.equal(refWalkUpdates, 61);
  assert.equal(lodWalkUpdates, 1 + 20, 'overview moving rig must update every 3rd frame (~20 Hz)');
  assert.ok(
    Math.abs(lodWalk.actions.get('walk').time - refWalk.actions.get('walk').time) < 1e-6,
    `walk clip time drift: lod=${lodWalk.actions.get('walk').time} vs ref=${refWalk.actions.get('walk').time}`
  );
  assert.ok(
    Math.abs(lodWalk.stepPhase - refWalk.stepPhase) < 1e-6,
    `stepPhase drift: lod=${lodWalk.stepPhase} vs ref=${refWalk.stepPhase}`
  );
  assertFiniteBones(lodWalk, 'overview-walk');

  // 2. Idle/stationed squad: compare 60 Hz tactical vs 10 Hz overview (camHeight = 200)
  const refIdle = createSoldierRig(tpl, 'orelia', 'rifle');
  const lodIdle = createSoldierRig(tpl, 'orelia', 'rifle');
  let lodIdleUpdates = 0;
  const origIdleUpdate = lodIdle.mixer.update.bind(lodIdle.mixer);
  lodIdle.mixer.update = (d) => { lodIdleUpdates++; return origIdleUpdate(d); };

  for (let f = 0; f < 60; f++) {
    updateSoldierRig(refIdle, { stance: 'idle', speed: 0, dt, camHeight: 60 });
    updateSoldierRig(lodIdle, { stance: 'idle', speed: 0, dt, camHeight: 200 });
  }
  assert.equal(lodIdleUpdates, 10, 'overview idle rig must update every 6th frame (~10 Hz)');
  assert.ok(
    Math.abs(lodIdle.mixer.time - refIdle.mixer.time) < 1e-6,
    `idle mixer time drift: lod=${lodIdle.mixer.time} vs ref=${refIdle.mixer.time}`
  );
  assertFiniteBones(lodIdle, 'overview-idle');

  disposeSoldierRig(refWalk);
  disposeSoldierRig(lodWalk);
  disposeSoldierRig(refIdle);
  disposeSoldierRig(lodIdle);
  disposeRoleKitCache();
});

test('dt <= 0 paused-frame 0.0000 deg spine-drift invariant holds even mid-throttle window', async () => {
  const tpl = await loadRigTemplate('orelia');
  const rig = createSoldierRig(tpl, 'orelia', 'mg');

  // Enter crouch_aim with active aimYaw & firing at overview altitude, then advance 2 skipped frames
  updateSoldierRig(rig, { stance: 'crouch', speed: 0, firing: true, aimYaw: 0.45, dt: 1 / 60, camHeight: 180 });
  updateSoldierRig(rig, { stance: 'crouch', speed: 0, firing: false, aimYaw: 0.45, dt: 1 / 60, camHeight: 180 });
  updateSoldierRig(rig, { stance: 'crouch', speed: 0, firing: false, aimYaw: 0.45, dt: 1 / 60, camHeight: 180 });
  assert.ok(rig._lodAccumDt > 0, 'rig should be mid-throttle with accumulated dt before pause');

  const mixerTimeBefore = rig.mixer.time;
  const accumBefore = rig._lodAccumDt;
  const boneQuatsBefore = rig.skeleton.bones.map((b) => b.quaternion.clone());

  // 30 consecutive paused frames (dt = 0) and negative dt guards must produce 0.0000 deg drift!
  for (let i = 0; i < 30; i++) {
    updateSoldierRig(rig, {
      stance: 'crouch',
      speed: 0,
      firing: true,
      aimYaw: 0.72,
      lean: 0.12,
      dt: i % 5 === 0 ? -0.01 : 0,
      camHeight: 180,
    });
  }

  assert.equal(rig.mixer.time, mixerTimeBefore, 'paused frames must not advance mixer.time');
  assert.equal(rig._lodAccumDt, accumBefore, 'paused frames must preserve accumulated dt without flushing');
  rig.skeleton.bones.forEach((bone, i) => {
    const angle = bone.quaternion.angleTo(boneQuatsBefore[i]);
    assert.ok(angle < 1e-7, `bone ${bone.name} drifted ${angle} rad during pause`);
  });

  // Also test NaN dt/aimYaw guard produces zero NaNs
  updateSoldierRig(rig, { stance: 'crouch', speed: 0, aimYaw: Number.NaN, dt: Number.NaN, camHeight: 180 });
  assertFiniteBones(rig, 'post-nan-guard');

  disposeSoldierRig(rig);
  disposeRoleKitCache();
});

async function squadFixture(t) {
  const tpl = await loadRigTemplate('orelia');
  const cam = new THREE.PerspectiveCamera(32, 16 / 9, 1.5, 1100);
  cam.position.set(0, 60, 80);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();

  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _soldierRigTemplates: new Map([['orelia', tpl]]),
    _soldierTemplates: new Map(),
    _unitRecords: new Map(),
    _buildingRecords: new Map(),
    _consumedEvents: new WeakSet(),
    unitsGroup: new THREE.Group(),
    selectedUnitIds: new Set(),
    playerFaction: 'orelia',
    timeScale: 1,
    camHeight: 60,
    activeCamera: cam,
    inMenu: false,
  });

  const makeUnit = (id, x, z) => ({
    id,
    faction: 'orelia',
    typeId: 'otf_rifle',
    modelKey: 'infantry',
    category: 'infantry',
    x,
    z,
    alive: true,
    aliveCount: 4,
    maxCount: 4,
    hp: 100,
    maxHp: 100,
    pose: 'standing',
    speed: 1.5,
    moraleState: 'Stable',
    suppression: 0,
    waypoints: [],
    soldiers: ['leader', 'mg', 'rifle', 'at'].map((role, i) => ({
      role,
      alive: true,
      coverOffsetX: (i - 1.5) * 1.4,
      coverOffsetZ: 0,
    })),
  });

  const onScreenUnit = makeUnit('sq_on', 0, 0);
  const offScreenUnit = makeUnit('sq_off', 380, 0);

  t.after(() => {
    resetSquadFrustum();
    view._syncUnits({ phase: 'battle', units: [] });
    disposeRoleKitCache();
  });

  view._syncUnits({ phase: 'battle', units: [onScreenUnit, offScreenUnit] });
  const recOn = view._unitRecords.get('sq_on');
  const recOff = view._unitRecords.get('sq_off');

  return { view, cam, onScreenUnit, offScreenUnit, recOn, recOff };
}

test('squad-level frustum culling skips off-screen AnimationMixer ticks, hides meshes, pads edges, and reveals on paused pan', async (t) => {
  const { view, cam, recOn, recOff } = await squadFixture(t);
  let onMixerCalls = 0;
  let offMixerCalls = 0;
  for (const rig of recOn.soldierRigs) {
    const orig = rig.mixer.update.bind(rig.mixer);
    rig.mixer.update = (d) => { onMixerCalls++; return orig(d); };
  }
  for (const rig of recOff.soldierRigs) {
    const orig = rig.mixer.update.bind(rig.mixer);
    rig.mixer.update = (d) => { offMixerCalls++; return orig(d); };
  }

  // Simulate 5 live frames
  for (let f = 0; f < 5; f++) {
    view._lastTime = 1000 + f * 16.67;
    recOn.root.position.z += 0.025;
    recOff.root.position.x -= 0.05;
    view._animateFormation(recOn, 1 / 60);
    view._animateFormation(recOff, 1 / 60);
  }

  assert.equal(recOn.bodyGroup.visible, true, 'on-screen squad bodyGroup must stay visible');
  assert.equal(recOn._frustumCulled, false);
  assert.ok(onMixerCalls >= 5 * recOn.soldierRigs.length, 'on-screen squad must run AnimationMixer at full rate');

  assert.equal(recOff.bodyGroup.visible, false, 'off-screen squad bodyGroup must be hidden');
  assert.equal(recOff._frustumCulled, true);
  assert.equal(offMixerCalls, 0, 'off-screen squad must completely skip AnimationMixer updates');
  assert.ok(
    Math.abs(recOff.displayCenter.x - recOff.root.position.x) < 2,
    'off-screen squad displayCenter must keep tracking root position'
  );

  // Edge shadow padding: point just outside frustum edge (within SQUAD_FRUSTUM_RADIUS) stays visible
  updateSquadFrustum(cam);
  assert.equal(isSquadInFrustum(new THREE.Vector3(0, 0, 0), SQUAD_FRUSTUM_RADIUS), true);
  assert.equal(isSquadInFrustum(new THREE.Vector3(380, 0, 0), SQUAD_FRUSTUM_RADIUS), false);

  // Pan camera over previously culled squad WHILE PAUSED (dt === 0): must reveal without ticking mixer!
  cam.position.set(380, 60, 80);
  cam.lookAt(380, 0, 0);
  view._lastTime = 2000;
  const offQuatsBefore = recOff.soldierRigs[0].skeleton.bones.map((b) => b.quaternion.clone());
  view._animateFormation(recOff, 0);
  assert.equal(recOff.bodyGroup.visible, true, 'panning to culled squad while paused must reveal meshes');
  assert.equal(recOff._frustumCulled, false);
  assert.equal(offMixerCalls, 0, 'paused reveal must not tick AnimationMixer');
  recOff.soldierRigs[0].skeleton.bones.forEach((b, i) => {
    assert.ok(b.quaternion.angleTo(offQuatsBefore[i]) < 1e-7, 'paused reveal must preserve 0 deg bone drift');
  });
});

test('offscreen casualties and stance changes settle before a paused reveal', async (t) => {
  const { view, cam, offScreenUnit: unit, recOff: rec } = await squadFixture(t);
  const sync = () => view._syncUnits({ phase: 'battle', units: [unit] });
  // Pan out just before an overview sample is due. The pending idle
  // frames must not shorten the new stance's crossfade.
  view.camHeight = 200;
  for (const rig of rec.soldierRigs) {
    for (let i = 0; i < 5; i++) updateSoldierRig(rig, { stance: 'idle', dt: 1 / 60, camHeight: 200 });
  }
  view._animateFormation(rec, 1 / 60);
  unit.aliveCount--;
  unit.soldiers[0].alive = false;
  unit.soldiers[1].animStance = 'crawl';
  unit.soldiers[2].animStance = 'pinned';
  unit.soldiers[3].animStance = 'crouch';
  for (let i = 0; i < 150; i++) {
    if (i % 2 === 0) sync();
    view._animateFormation(rec, 1 / 60);
  }
  assert.equal(rec.bodyGroup.visible, false);
  const times = rec.soldierRigs.map(r => r.mixer.time);
  view._animateFormation(rec, 1 / 60);
  assert.deepEqual(rec.soldierRigs.map(r => r.mixer.time), times, 'settled rigs stay dormant');
  view.timeScale = 0;
  sync();
  cam.position.set(unit.x, 60, 80);
  cam.lookAt(unit.x, 0, 0);
  view._animateFormation(rec, 0);
  assert.equal(rec.bodyGroup.visible, true);
  assert.deepEqual(rec.soldierRigs.map(r => r.currentClip), ['death', 'crawl', 'pinned_duck', 'crouch_idle']);
  assert.equal(rec.soldierRigs[0]._deadFrozen, true, 'death completed while culled');
  for (const rig of rec.soldierRigs) {
    assert.equal(rig.actions.get(rig.currentClip).getEffectiveWeight(), 1, 'crossfade finished');
  }
  assert.deepEqual(rec.soldierRigs.map(r => r.mixer.time), times, 'paused reveal must not tick');
});

test('fallen soldiers stay visible and anchored after survivors leave the frustum', async (t) => {
  const { view, cam, onScreenUnit: unit, recOn: rec } = await squadFixture(t);
  unit.aliveCount--;
  unit.soldiers[0].alive = false;
  const sync = () => view._syncUnits({ phase: 'battle', units: [unit] });
  sync();
  const fallen = rec.soldierSlots[0];
  const position = fallen.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < 200; i++) {
    unit.x = rec.root.position.x = i;
    if (i % 2 === 0) sync();
    view._animateFormation(rec, 1 / 60);
  }
  assert.equal(isSquadInFrustum(rec.displayCenter), false);
  assert.equal(isSquadInFrustum(position), true);
  assert.equal(rec.bodyGroup.visible, true);
  assert.ok(fallen.getWorldPosition(new THREE.Vector3()).distanceTo(position) < 1e-6);
  assert.equal(rec.soldierRigs[0]._deadFrozen, true);
  cam.position.set(380, 60, 80);
  cam.lookAt(380, 0, 0);
  view._animateFormation(rec, 0);
  assert.equal(rec.bodyGroup.visible, false, 'still cull when nobody is in view');
});

test('overview clip transitions preserve elapsed mixer time and outgoing foot travel', async (t) => {
  const tpl = await loadRigTemplate();
  const rig = createSoldierRig(tpl, 'orelia', 'rifle');
  t.after(() => { disposeSoldierRig(rig); disposeRoleKitCache(); });
  const step = speed => updateSoldierRig(rig, {
    stance: speed ? 'walk' : 'idle', speed, dt: 1 / 60, camHeight: 200,
  });
  const start = rig.mixer.time;
  for (let i = 1; i <= 60; i++) step(i % 6 === 0 ? 1.7 : 0);
  assert.ok(Math.abs(rig.mixer.time - start - 1) < 1e-6, 'no skipped time at transitions');
  const phase = rig.stepPhase;
  step(1.7);
  step(0);
  const expected = (phase + 1.7 / 60 / (.768 * rig.root.scale.z)) % 1;
  assert.ok(Math.abs(rig.stepPhase - expected) < 1e-6, 'last skipped walk step precedes idle');
  assert.ok(Math.abs(rig.mixer.time - start - 62 / 60) < 1e-6);
});

test('zero NaN bone transforms across full tactical & overview stance lifecycle', async () => {
  const tpl = await loadRigTemplate('severia');
  const rig = createSoldierRig(tpl, 'severia', 'leader');
  const sequence = [
    { stance: 'idle', speed: 0, dt: 1 / 60, camHeight: 50 },
    { stance: 'walk', speed: 1.7, dt: 1 / 60, camHeight: 150 },
    { stance: 'walk', speed: 1.7, dt: 1 / 60, camHeight: 150 },
    { stance: 'walk', speed: 1.7, dt: 1 / 60, camHeight: 150 },
    { stance: 'sprint', speed: 3.4, dt: 1 / 60, camHeight: 220 },
    { stance: 'sprint', speed: 3.4, dt: 1 / 60, camHeight: 220 },
    { stance: 'sprint', speed: 3.4, dt: 1 / 60, camHeight: 220 },
    { stance: 'crouch', speed: 0, firing: true, aimYaw: -0.6, lean: 0.08, dt: 1 / 60, camHeight: 180 },
    { stance: 'crawl', speed: 0.7, aimYaw: 0.3, dt: 1 / 60, camHeight: 140 },
    { stance: 'pinned', pinned: true, dt: 1 / 60, camHeight: 140 },
    { alive: false, dt: 0.1, camHeight: 140 },
    { alive: false, dt: 0.5, camHeight: 140 },
    { alive: false, dt: 0.5, camHeight: 140 },
  ];
  for (let i = 0; i < sequence.length; i++) {
    updateSoldierRig(rig, sequence[i]);
    assertFiniteBones(rig, `step-${i}-${sequence[i].stance || 'death'}`);
  }
  disposeSoldierRig(rig);
  disposeRoleKitCache();
});

test('a pinned man crawls into cover, freezes on pause and ducks once planted', async t => {
  const {view, recOn:rec, onScreenUnit:u}=await squadFixture(t);
  u.speed=0;
  u.moraleState='Pinned';
  for(const s of u.soldiers) s.animStance='pinned';
  u.soldiers[0].coverOffsetZ+=2.5;
  u.soldiers[0].coverKind='wreck';
  view._syncUnits({phase:'battle',units:[u]});
  const [moving,still]=rec.soldierRigs;
  for(let i=0;i<12;i++) view._animateFormation(rec,1/60);
  assert.equal(moving.currentClip,'crawl');
  assert.equal(still.currentClip,'pinned_duck');
  const step=moving.actions.get('crawl').time;
  assert.ok(step>0);
  const here=rec.soldierSlots[0].position.clone();
  view._animateFormation(rec,0);
  assert.deepEqual(rec.soldierSlots[0].position,here);
  assert.equal(moving.actions.get('crawl').time,step);
  for(let i=0;i<100;i++) view._animateFormation(rec,1/60);
  assert.equal(moving.currentClip,'pinned_duck');
  assert.equal(rec.motion[0].z,2.5);
  assert.equal(u.soldiers[0].animStance,'pinned');
});

test('a soldier changes sides around the wreck instead of crossing the engine deck', async t => {
  const {view,recOn:rec,onScreenUnit:u}=await squadFixture(t);
  const {isInsideBuilding}=require('./buildingFootprint.js');
  u.speed=0;
  u.z=180;
  rec.root.position.z=180;
  const w={x:0,z:180,width:3.2,depth:7,rotY:Math.PI/2};
  view.activeCamera=null;
  view._latestState={wrecks:{orelia:[w],severia:[]}};
  const m=rec.motion[0];
  Object.assign(m,{x:0,z:-3.2,wx:0,wz:176.8,tx:0,tz:3.2});
  let flank=0;
  for(let i=0;i<260;i++) {
    view._animateFormation(rec,1/60);
    assert.ok(!isInsideBuilding(w,m.wx,m.wz,.74));
    flank=Math.max(flank,Math.abs(m.wx));
  }
  assert.ok(flank>4);
  assert.ok(Math.hypot(m.wx,m.wz-183.2)<.01);
  const {shelterCorner}=require('./infantryShelter.js');
  assert.equal(shelterCorner(view._latestState,'severia',0,176.8,0,183.2),null);
  assert.equal(shelterCorner(view._latestState,'orelia',0,176.8,1,176.8),null);
});
