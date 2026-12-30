const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');
// Node has no DOM image loader. Let Three resolve each embedded JPEG via
// its real blob URL and verify the header before supplying a bitmap stand-in.
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async blob => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual([...bytes.slice(0,3)], [255,216,255]);
  assert.deepEqual([...bytes.slice(-2)], [255,217]);
  return {width:1024,height:1024,close(){}};
};
const { GLTFLoader } = require('three/addons/loaders/GLTFLoader.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { INITIAL_FORESTS, INITIAL_PROPS, getTerrainTypeAt } = require('./mapData.js');
const { buildWoodland, createWoodlandKit, prepareMarch, prepareCrawl } = require('./worldModels.js');
const {
  SKELETAL_CLIP_NAMES,
  extractSoldierRigTemplate,
  createSoldierRig,
  updateSoldierRig,
  getMuzzleWorldPosition,
  disposeSoldierRig,
} = require('./soldierRig.js');

// Exercise the same GLTFLoader and model/formation methods as the browser,
// without needing an offscreen WebGL context or a simulated network.
async function rendererWithTroops() {
  const { Group } = await import('three');
  const pending = [];
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    _buildingRecords: new Map(), _unitRecords: new Map(), _soldierTemplates: new Map(),
    _soldierRigTemplates: new Map(),
    unitsGroup: new Group(), ordersGroup: new Group(), selectedUnitIds: new Set(), playerFaction: 'orelia',
    _loadGltf(url) {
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

test('each faction has a complete, one-draw field kit with animated riflemen', async () => {
  const renderer = await rendererWithTroops();
  for (const faction of ['orelia', 'severia']) {
    const field = path.resolve(__dirname,'../../assets/models/field_'+faction+'.glb');
    assert.ok(fs.statSync(field).size < 5*1024*1024);
    const base = renderer._soldierTemplates.get(faction+'_standing');
    for (const role of ['standing', 'prone', 'crouched', 'atgm', 'breach', 'assault', 'officer', 'operator', 'drone', 'crew',
      'standing_recon','standing_heavy','crouched_recon','crouched_heavy','prone_recon','prone_heavy']) {
      const mesh = renderer._soldierTemplates.get(faction + '_' + role);
      assert.ok(mesh?.isMesh && !Array.isArray(mesh.material), faction + ' ' + role);
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(mesh.material.map && mesh.material.normalMap && mesh.material.roughnessMap);
      assert.equal(mesh.material.map,base.material.map);
      assert.equal(mesh.geometry.attributes.uv.count,mesh.geometry.attributes.position.count);
      assert.ok(mesh.geometry.index.count / 3 < 12000);
      if (role.startsWith('prone')) assert.equal(mesh.morphTargetInfluences.length,8);
      if (role.startsWith('standing')) {
        assert.equal(mesh.morphTargetInfluences.length, 10, 'eight strides plus two low-ready postures');
        for (const frame of mesh.geometry.morphAttributes.position) assert.ok(frame.array.every(Number.isFinite));
      }
    }
  }
});

test('field uniforms follow squad role without changing the posture used by equipment anchors',async()=>{
  const r=await rendererWithTroops();
  for(const side of ['orelia','severia']) {
    for(const pose of ['standing','march','crouched','prone']) {
      const anchor=pose==='march'?'standing':pose;
      const uniforms = new Set();
      for(const [role,suffix] of [['rifle',''],['leader','_recon'],['mg','_heavy']]) {
        const soldier=r._buildIndividualSoldierMesh(side,pose,1,'infantry',null,role);
        assert.equal(soldier.name,anchor);
        assert.equal(soldier.geometry,r._soldierTemplates.get(side+'_'+anchor+suffix).geometry);
        uniforms.add(soldier.geometry);
      }
      assert.equal(uniforms.size,3);
    }
  }
});

test('visible soldiers turn, narrow on the bridge and stop without snapping between formation slots', async () => {
  const renderer = await rendererWithTroops();
  const state = createGameState({oreliaLoadout: ['otf_rifle'], severiaLoadout: ['sga_command'], autoStartBattle: true});
  for (const unit of state.units) unit.holdFire = true;
  const u = state.units[0];
  Object.assign(u, { x: 0, z: 75, targetFacingYaw: 0, hullYaw: 0 });
  stepGameState(state);
  renderer._syncUnits(state);
  const rec = renderer._unitRecords.get(u.id);
  const dt = 1 / (SIM_TICK_RATE * 2);
  const last = rec.soldierSlots.map(m => m.position.clone().add(rec.root.position));
  const order = {cmd: 'ORDER_UNITS', faction: u.faction, unitIds: [u.id], orderType: 'FAST_MOVE', x: 0, z: -75};
  let maxTravel = 0;
  let startedStride = false;
  for (let tick = 0; tick < SIM_TICK_RATE * 55; tick++) {
    stepGameState(state, tick === 0 ? [order] : []);
    renderer._syncUnits(state);
    for (let frame = 0; frame < 2; frame++) {
      renderer._advanceInfantryAnchor(rec,dt);
      renderer._animateFormation(rec, dt);
      if (tick <= 15 && rec.motion.some(m => m.gait > 0)) startedStride = true;
      rec.soldierSlots.forEach((m, i) => {
        const position = m.position.clone().add(rec.root.position);
        maxTravel = Math.max(maxTravel, position.distanceTo(last[i]));
        last[i].copy(position);
      });
    }
  }
  assert.ok(startedStride, 'march gait starts promptly as squad steps off');
  assert.ok(maxTravel < .25, 'largest per-frame movement in metres ' + maxTravel);
  assert.ok(u.z < -70);
  assert.notEqual(rec.activePose, 'march');
});

test('stance feet hold ground across camera scales and the 30 Hz squad anchor keeps a steady gait', async () => {
  const { Vector3 } = await import('three');
  const renderer = await rendererWithTroops();
  const { tacticalModelScale } = require('./worldModels.js');
  for (const [speed, height, side] of [[1.62,20,'orelia'],[2.84,80,'severia'],[4.73,20,'severia'],[4.73,160,'orelia']]) {
    const rig = createSoldierRig(renderer._soldierRigTemplates.get(side),side);
    const anchor = {root:rig.root, targetPos:new Vector3()};
    rig.root.scale.setScalar(tacticalModelScale(height,false));
    const ankle = rig.root.getObjectByName('footL');
    const pos = new Vector3(), prev = new Vector3();
    const dt = 1/(2*SIM_TICK_RATE);
    let transitions = 0, samples = 0, drift = 0, distance = 0, previousPhase = 0;
    for (let frame=0; frame<160; frame++) {
      if (!(frame%2)) anchor.targetPos.z += speed/SIM_TICK_RATE;
      const z = rig.root.position.z;
      renderer._advanceInfantryAnchor(anchor,dt);
      const travel = rig.root.position.z-z;
      const previousClip = rig.currentClip;
      updateSoldierRig(rig,{dt,stance:'walk',speed:travel/dt,travel});
      const action = rig.actions.get(rig.currentClip);
      const phase = action.time/action.getClip().duration;
      ankle.getWorldPosition(pos);
      if (frame >= 32) {
        if (rig.currentClip !== previousClip) transitions++;
        // The entire interval must lie inside the flat-footed keyframes.
        if (phase>previousPhase && previousPhase>=1/12 && phase<=(rig.currentClip==='walk'?5:3)/12) {
          drift += Math.hypot(pos.x-prev.x,pos.z-prev.z);
          distance += travel;
          samples++;
        }
      }
      prev.copy(pos);
      previousPhase = phase;
    }
    assert.equal(transitions,0,'tick cadence must not restart the gait');
    assert.ok(samples>6 && drift/distance<.04, side+' at '+height+' m, '+samples+' planted frames, drift '+drift/distance);
    disposeSoldierRig(rig);
  }
});

test('forest batches leave roads clear and checkpoint props avoid default deployment positions', async () => {
  const { Group, Matrix4 } = await import('three');
  const trees = createWoodlandKit();
  const transform = new Matrix4();
  for (const forest of INITIAL_FORESTS) {
    const group = new Group();
    buildWoodland(trees, group, forest, []);
    assert.ok(group.children.length > 0 && group.children.length <= 4);
    for (const m of group.children) {
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, transform);
        assert.ok(['forest', 'field', 'urban'].includes(getTerrainTypeAt(transform.elements[12], transform.elements[14])));
      }
    }
  }
  const {units} = createGameState();
  for (const p of INITIAL_PROPS.filter(p => p.id.startsWith('checkpoint_'))) {
    for (const u of units) assert.ok(Math.hypot(u.x - p.x, u.z - p.z) > p.radius + 1, p.id + ' ' + u.id);
  }
});

test('tactical scale changes smoothly and never rescales formation spacing', async () => {
  const { tacticalModelScale } = require('./worldModels.js');
  for (const vehicle of [false, true]) {
    let last = tacticalModelScale(22, vehicle);
    for (let h = 23; h <= 395; h++) {
      const next = tacticalModelScale(h, vehicle);
      assert.ok(next >= last && next - last < .014);
      assert.ok(next < (vehicle ? 1.45 : 2.2));
      last = next;
    }
  }
  const renderer = await rendererWithTroops();
  const state = createGameState({ oreliaLoadout: ['otf_rifle'], severiaLoadout: ['sga_command'] });
  renderer._syncUnits(state);
  const rec = renderer._unitRecords.get(state.units[0].id);
  const offsets = rec.soldierSlots.map(slot => slot.position.clone());
  for (const h of [22, 80, 105, 210, 395]) {
    renderer.camHeight = h;
    renderer._updateUnitReadability(rec);
    assert.equal(rec.selRing.count, rec.soldierSlots.length);
    rec.soldierSlots.forEach((m, i) => {
      assert.deepEqual(m.position, offsets[i]);
      assert.equal(m.scale.x, tacticalModelScale(h, false));
    });
  }
  const passive = rec.selRingMat.opacity;
  renderer._hoverWorld = { hoverUnitId: rec.id };
  renderer._updateUnitReadability(rec);
  assert.ok(rec.selRingMat.opacity > passive);
  rec.soldierSlots[1].visible = false;
  renderer._updateUnitReadability(rec);
  assert.equal(rec.selRing.count, offsets.length - 1);
  renderer.inMenu = true;
  renderer._updateUnitReadability(rec);
  assert.equal(rec.selRing.visible, false);
  assert.equal(rec.outerSelRing.visible, false);
});

test('prone arcs follow the individual crawl clip and yaw through mixed stance changes', async () => {
  const {Matrix4,Vector3} = await import('three');
  const view = await rendererWithTroops();
  const state = createGameState({oreliaLoadout:['otf_rifle'], autoStartBattle:true});
  view.camHeight = 95;
  view._syncUnits(state);
  const rec = view._unitRecords.get(state.units[0].id);
  rec.activePose = 'prone';
  rec.soldierSlots[0].rotation.y = Math.PI/2;
  rec.soldierRigs[0].currentClip = 'pinned_duck';
  const base = (i,ring=rec.selRing) => {
    const m = new Matrix4();
    ring.getMatrixAt(i,m);
    return {p:new Vector3().setFromMatrixPosition(m), scale:new Vector3().setFromMatrixScale(m)};
  };
  view._updateUnitReadability(rec);
  const standing = base(0), neighbor = base(1);
  assert.equal(standing.scale.x, standing.scale.z);
  rec.soldierRigs[0].currentClip = 'crawl';
  view._updateUnitReadability(rec);
  const prone = base(0);
  assert.ok(prone.scale.z > 1.4 * prone.scale.x);
  assert.ok(prone.p.x < standing.p.x);
  assert.equal(prone.p.z, standing.p.z);
  assert.deepEqual(prone.scale, base(0, rec.outerSelRing).scale);
  assert.deepEqual(neighbor, base(1));
  const version = rec.selRing.instanceMatrix.version;
  view._updateUnitReadability(rec);
  assert.equal(rec.selRing.instanceMatrix.version, version);
  rec.soldierRigs[0].currentClip = 'idle';
  view._updateUnitReadability(rec);
  assert.deepEqual(base(0), standing);
});

test('drone markings stay on the visible command model and leave the pooled kit unchanged', async () => {
  const view = await rendererWithTroops();
  const state = createGameState({oreliaLoadout:['otf_command'],severiaLoadout:['sga_command'],autoStartBattle:true});
  const enemy = state.units.find(u=>u.faction==='severia');
  const template = view._soldierTemplates.get('severia_drone');
  const original = template.geometry.attributes.color.array.slice();
  enemy.spottedByOrelia = true;
  view._syncUnits(state);
  const rec = view._unitRecords.get(enemy.id);
  const drone = rec.droneObj;
  assert.equal(drone.parent,rec.bodyGroup);
  assert.notEqual(drone.geometry,template.geometry);
  assert.notDeepEqual(drone.geometry.attributes.color.array,original);
  assert.deepEqual(template.geometry.attributes.color.array,original);
  assert.equal(drone.material.map,template.material.map);
  assert.equal(drone.material.depthTest,true);
  view.camHeight = 22;
  view._updateUnitReadability(rec);
  assert.equal(drone.scale.x,rec.soldierSlots[0].scale.x);
  view.camHeight = 230;
  view._updateUnitReadability(rec);
  assert.ok(drone.scale.x > rec.soldierSlots[0].scale.x);
  enemy.spottedByOrelia = false;
  view._syncUnits(state);
  assert.equal(rec.root.visible,false);
  let disposed = 0;
  drone.geometry.addEventListener('dispose',()=>disposed++);
  template.geometry.addEventListener('dispose',()=>assert.fail('shared drone disposed'));
  view._syncUnits({...state,units:[]});
  assert.equal(disposed,1);
});

test('specialist kit follows its role on both factions and never leaks into the pooled model', async () => {
  const { fitSpecialistKit } = require('./worldModels.js');
  const { Group } = await import('three');
  const renderer = await rendererWithTroops();
  const cache = new Map();
  for (const faction of ['orelia', 'severia']) {
    for (const [variant, role] of [['scout', 'spotter'], ['support', 'mg'], ['engineer', 'engineer'], ['recon', null]]) {
      const base = variant === 'recon' ? new Group() : renderer._soldierTemplates.get(faction + '_standing');
      const live = base.clone();
      fitSpecialistKit(cache, live, variant, role, faction);
      const detail = live.getObjectByName('kit_' + variant);
      assert.ok(detail?.isMesh);
      assert.ok(detail.geometry.attributes.position.array.every(Number.isFinite));
      assert.equal(base.children.length, 0);
    }
    const regular = renderer._soldierTemplates.get(faction + '_standing').clone();
    fitSpecialistKit(cache, regular, 'support', 'rifle', faction);
    assert.equal(regular.children.length, 0);
  }
});

test('Siversk farm and pump approaches show wheel wear without changing vehicle terrain', async () => {
  const { Texture } = await import('three');
  const { MAP_BOUNDS } = require('./mapData.js');
  const { hedgeAt } = require('./hedges.js');
  const fow = new Texture();
  const mask = BattleRenderer.prototype._buildRoadMask.call({ _fowTexture:fow }, MAP_BOUNDS);
  const { width, minX, minZ } = MAP_BOUNDS;
  for (const [x,z] of [[305,-251],[246,81],[258,84]]) {
    assert.equal(getTerrainTypeAt(x,z), 'field');
    assert.equal(hedgeAt(x,z,2.5), false);
    assert.ok(mask.image.data[((z-minZ)*width+x-minX)*4+2] < 90);
  }
  fow.dispose();
});

test('the live farm, river and settlement use finite terrain-aligned geometry in spatial batches', () => {
  const THREE = require('three');
  const map = require('./mapData.js');
  const { parcels, fieldMap } = require('./farmland.js');
  const { addFarmProps } = require('./farmProps.js');
  const { addSettlement } = require('./settlement.js');
  const { addRiparianDetails } = require('./riparian.js');
  const { buildHedgerows } = require('./worldModels.js');
  const group = new THREE.Group();
  const woodland = createWoodlandKit();
  const tex = fieldMap(THREE, map.MAP_BOUNDS);
  const {width, minX, minZ} = map.MAP_BOUNDS;
  for (const [x,z,,,angle,kind] of parcels) {
    const at = ((z-minZ)*width+x-minX)*4;
    const toTrees = Math.min(...INITIAL_FORESTS.map(f => Math.hypot(x+.5-f.x,z+.5-f.z)-f.radius));
    if (toTrees > 17) assert.equal(tex.image.data[at], 255);
    if (toTrees < 12) assert.ok(tex.image.data[at] < 255, 'woodland interrupts the headland');
    assert.equal(tex.image.data[at+1], Math.round(128 + Math.sin(angle)*510));
    assert.equal(tex.image.data[at+2], kind*100);
  }
  tex.dispose();
  addFarmProps(THREE, group, map);
  const tractor = group.getObjectByName('farm-tractor');
  const trailer = group.getObjectByName('farm-grain-trailer');
  assert.equal(tractor.count, 4);
  assert.ok(trailer.count >= tractor.count);
  for (const [mesh,limit] of [[tractor,5200],[trailer,3400]]) {
    const g = mesh.geometry;
    assert.ok(mesh.isInstancedMesh && mesh.material.map && mesh.material.vertexColors);
    assert.ok(g.index.count / 3 <= limit, mesh.name + ' triangle budget');
    assert.equal(g.attributes.uv.count, g.attributes.position.count);
    g.computeBoundingBox();
    // The staging transform lowers each implement 45 mm into the furrows.
    assert.ok(g.boundingBox.min.y >= 0 && g.boundingBox.min.y <= .045);
  }
  for (let i=0; i<tractor.count; i++) {
    const a = new THREE.Matrix4(), b = new THREE.Matrix4();
    tractor.getMatrixAt(i,a);
    trailer.getMatrixAt(i,b);
    const pin = new THREE.Vector3(0,.55,-2.2).applyMatrix4(a);
    const eye = new THREE.Vector3(0,.55,4.08).applyMatrix4(b);
    assert.ok(pin.distanceTo(eye) < .05, 'trailer must meet the hitch on sloped ground');
  }
  assert.ok(group.children.length <= 12, 'farm props should share instanced geometry');
  assert.ok(group.children.reduce((n,m) => n+m.count, 0) >= 200);
  for (const mesh of group.children) {
    const matrix = new THREE.Matrix4();
    for (let i=0; i<mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const {x,z} = new THREE.Vector3().setFromMatrixPosition(matrix);
      assert.equal(map.getTerrainTypeAt(x,z), 'field', mesh.name);
    }
  }
  buildHedgerows(woodland, group);
  addRiparianDetails(THREE, group, map);
  const screens = addSettlement(THREE, group, map, woodland);
  assert.ok(screens.length && screens.every(s=>s.trees.length && s.canopyMeshes.every(m=>m?.isMesh)));
  for (const mesh of group.children) {
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite), mesh.name);
    if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite), mesh.name);
  }
});

test('stationary rifles spread their watch sectors and align with the target when engaged', async () => {
  const renderer = await rendererWithTroops();
  const state = createGameState({oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle'],autoStartBattle:true});
  const [rifles,foe] = state.units;
  renderer._syncUnits(state);
  const rec = renderer._unitRecords.get(rifles.id);
  const feet = rec.soldierSlots.map(m => m.position.clone());
  for (let i=0; i<30; i++) {
    renderer._elapsed=i/30;
    renderer._animateFormation(rec,1/30);
  }
  if (rec.useSkeletalRig && rec.soldierRigs?.length) {
    const aimYaws = rec.soldierRigs.map(rig => rig._aimYaw);
    assert.ok(Math.max(...aimYaws) - Math.min(...aimYaws) > 0.25, 'skeletal soldiers scan distinct sectors');
    assert.equal(rec.soldierRigs[0].visualRole, 'leader');
    assert.equal(rec.soldierRigs[1].visualRole, 'mg');
    assert.equal(rec.soldierRigs[2].visualRole, 'at');
    assert.ok(rec.soldierRigs[0].root.getObjectByName('kit_leader_back'));
    assert.ok(rec.soldierRigs[1].root.getObjectByName('weapon_mg'));
    assert.ok(rec.soldierRigs[2].root.getObjectByName('kit_at_back'));
    for (const [i, m] of rec.soldierSlots.entries()) {
      assert.equal(m.position.distanceTo(feet[i]), 0);
    }
    const frozenAim = rec.soldierRigs.map(rig => rig._aimYaw);
    renderer._animateFormation(rec, 0);
    assert.deepEqual(rec.soldierRigs.map(rig => rig._aimYaw), frozenAim);
    rifles.autoTargetId = foe.id;
    renderer._syncUnits(state);
    for (let i=0; i<30; i++) renderer._animateFormation(rec, 1/30);
    for (const [i, m] of rec.soldierSlots.entries()) {
      assert.ok(Math.abs(Math.sin(m.rotation.y - rec.motion[i].facing)) < 1e-2);
    }
  } else {
    const watch=rec.soldierSlots.map(m=>m.rotation.y);
    assert.ok(Math.max(...watch)-Math.min(...watch)>.45);
    assert.ok(rec.soldierSlots[0].getObjectByName('kit_leader'));
    assert.ok(rec.soldierSlots[1].getObjectByName('kit_mg'));
    assert.ok(rec.soldierSlots[2].getObjectByName('kit_at'));
    for (const [i,m] of rec.soldierSlots.entries()) {
      assert.equal(m.position.distanceTo(feet[i]),0);
      assert.ok(m.morphTargetInfluences[8]+m.morphTargetInfluences[9]>.01);
      for (const pose of m.geometry.morphAttributes.position.slice(8)) {
        const p=m.geometry.attributes.position;
        for (let v=0; v<p.count; v++) if (p.getY(v)<.1) {
          assert.ok(Math.abs(pose.getY(v))<1e-6 && Math.abs(pose.getX(v))<1e-6);
        }
      }
    }
    renderer._animateFormation(rec,0);
    assert.deepEqual(rec.soldierSlots.map(m=>m.rotation.y),watch);
    rifles.autoTargetId=foe.id;
    renderer._syncUnits(state);
    for (let i=0; i<30; i++) renderer._animateFormation(rec,1/30);
    for (const [i,m] of rec.soldierSlots.entries()) {
      assert.ok(Math.abs(Math.sin(m.rotation.y-rec.motion[i].facing))<1e-3);
      assert.equal(m.morphTargetInfluences[8]+m.morphTargetInfluences[9],0);
    }
  }
  // Static standing low-ready morphs always keep boots planted
  const standTpl = renderer._soldierTemplates.get('orelia_standing');
  for (const pose of standTpl.geometry.morphAttributes.position.slice(8)) {
    const p = standTpl.geometry.attributes.position;
    for (let v=0; v<p.count; v++) if (p.getY(v) < 0.1) {
      assert.ok(Math.abs(pose.getY(v)) < 1e-6 && Math.abs(pose.getX(v)) < 1e-6);
    }
  }
});

test('both factions keep crew equipment through pose changes, travel, recoil and abandonment', async () => {
  const r = await rendererWithTroops();
  const {muzzleWorld} = require('./crewWeaponModels.js');
  const {Vector3} = await import('three');
  const types = ['mortar_light','mortar_medium','at_gun','field_gun'];
  const state = createGameState({
    oreliaLoadout: types.map(t=>'otf_'+t), severiaLoadout: types.map(t=>'sga_'+t)
  });
  state.phase='ended';
  r._syncUnits(state);
  assert.equal(r._unitRecords.size,8);
  for(const rec of r._unitRecords.values()){
    const u=rec.unitData, rig=rec.piece;
    assert.ok(rig && rig.root.parent===rec.root);
    if (rec.useSkeletalRig && rec.soldierRigs?.length) {
      assert.equal(rec.soldierRigs.filter(sr => sr.visualRole === 'crew').length, 2);
      assert.ok(rec.soldierRigs[1].root.getObjectByName('kit_crew_back'), 'loader carries a shell carrier pack');
      assert.equal(rec.soldierRigs[2].visualRole, 'scout');
    } else {
      assert.equal(rec.soldierSlots.filter(m=>m.name==='crew').length,2);
      assert.ok(rec.soldierSlots[1].getObjectByName('kit_'+u.variant),'loader carries a round');
      assert.equal(rec.soldierSlots[2].geometry,r._soldierTemplates.get(u.faction+'_crouched_recon').geometry);
    }
    const slot=rec.soldierSlots[0];
    const offset=()=>Math.hypot(slot.position.x,slot.position.z)/rig.root.scale.x;
    r.camHeight=170;
    r._updateUnitReadability(rec);
    const distant=offset();
    r.camHeight=9;
    r._updateUnitReadability(rec);
    assert.ok(Math.abs(offset()-distant)<1e-6,'paused zoom keeps the gunner at the handwheel');
    assert.ok(rig.root.children.length<=7);
    for(const mesh of rig.root.children){
      for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite));
      assert.ok(mesh.userData.privateModel);
    }
    r._updateUnitReadability(rec);
    const released=muzzleWorld(rig);
    assert.ok(released.y>rec.root.position.y+1);
    u.weaponRecoil=1;
    r._updateUnitReadability(rec);
    assert.ok(released.distanceTo(muzzleWorld(rig))>.06);
    Object.assign(u,{weaponRecoil:0,speed:1,crewActivity:'Moving',setupTicks:180});
  }
  r._syncUnits(state);
  for(const rec of r._unitRecords.values()){
    r._updateUnitReadability(rec);
    assert.equal(rec.activePose,'march');
    const rig=rec.piece;
    if(rig.packed)assert.ok(rig.packed.visible && !rig.mount.visible && !rig.tube.visible);
    else {
      assert.equal(rig.wheels.length,2);
      assert.ok(!rig.stores.visible && Math.abs(rig.trails[0].rotation.y)<.1);
      rec.root.position.z+=.25;
      r._updateUnitReadability(rec,.1);
      assert.ok(Math.abs(rig.wheels[0].rotation.x)>.01);
    }
    const u=rec.unitData;
    Object.assign(u,{abandoned:true,abandonedX:u.x-5,abandonedZ:u.z-3,operatorIndex:-1,alive:false});
  }
  r._syncUnits(state);
  for(const rec of r._unitRecords.values()){
    rec.root.position.z+=4;
    r._updateUnitReadability(rec);
    const p=rec.piece.root.getWorldPosition(new Vector3());
    assert.ok(Math.abs(p.z-rec.unitData.abandonedZ)<1e-6);
    assert.ok(rec.root.visible && !rec.selRing.visible && !rec.soldierSlots.some(s=>s.visible));
  }
  r._syncUnits({units:[]});
  assert.equal(r.unitsGroup.children.length,0);
});

test('a smoke round follows its scaled tube and then the simulated arc without a missile trail', async () => {
  const r=await rendererWithTroops();
  const { Group }=await import('three');
  const { muzzleWorld }=require('./crewWeaponModels.js');
  Object.assign(r,{vfxGroup:new Group(),_projectileRecords:new Map(),_consumedEvents:new WeakSet()});
  r._initVfxShaders();
  const state=createGameState({oreliaLoadout:['otf_mortar_light'],severiaLoadout:['sga_mortar_light'],autoStartBattle:true});
  const u=state.units[0];
  state.units[1].spottedByOrelia=false;
  r._syncUnits(state);
  const rec=r._unitRecords.get(u.id);
  r._updateUnitReadability(rec);
  const flash=[],smoke=[];
  r._spawnMuzzleStarburst=(...v)=>flash.push(v);
  r._spawnContrailPuff=v=>smoke.push(v);
  const event={type:'CREW_FIRE',unitId:u.id,weapon:'mortar',smoke:true};
  r.consumeEvents([event,event,{...event,unitId:state.units[1].id}]);
  assert.equal(flash.length,1);
  assert.deepEqual(flash[0].slice(0,3),muzzleWorld(rec.piece).toArray());
  const pr={kind:'mortar',id:'a',attackerId:u.id,x:u.x,y:u.y+1.15,z:u.z,startX:u.x,startY:u.y+1.15,startZ:u.z,
    vx:0,vy:0,vz:0,smoke:true,ttl:90,durationTicks:90};
  state.projectiles=[pr,{...pr,id:'hidden',attackerId:state.units[1].id}];
  r._syncLiveProjectiles(state);
  assert.equal(r._projectileRecords.size,1);
  const shell=r._projectileRecords.get('a');
  assert.ok(shell.group.position.distanceTo(muzzleWorld(rec.piece))<.00001);
  Object.assign(pr,{ttl:45,z:u.z-52,y:43,vz:-34});
  r._syncLiveProjectiles(state);
  assert.deepEqual(shell.group.position.toArray(),[pr.x,pr.y,pr.z]);
  assert.equal(smoke.length,1);
  r._syncLiveProjectiles({projectiles:[]});
  assert.equal(r.vfxGroup.children.length,0);
});

test('Sneak alternates knees with movement, freezes on pause and stops in cover',async()=>{
  const r=await rendererWithTroops();
  // Always verify static prone morph crawl knees alternate cleanly too
  for (const fac of ['orelia', 'severia']) {
    const proneTpl = r._soldierTemplates.get(fac + '_prone');
    const frames = proneTpl.geometry.morphAttributes.position;
    assert.equal(frames.length, 8);
    for (const f of frames) assert.ok(f.array.every(Number.isFinite));
    const x0 = frames[0].array.filter((v, i) => i % 3 === 0);
    const x4 = frames[4].array.filter((v, i) => i % 3 === 0);
    assert.ok(Math.min(...x0) < -0.20 && Math.max(...x4) > 0.20);
  }
  const state=createGameState({oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_support'],autoStartBattle:true});
  state.phase='ended';
  for (const u of state.units) {
    Object.assign(u, { pose: 'prone', speed: .81, order: 'SNEAK' });
    for (const s of u.soldiers || []) s.animStance = 'crawl';
  }
  r._syncUnits(state);
  for(const rec of r._unitRecords.values()){
    if (rec.useSkeletalRig && rec.soldierRigs?.length) {
      const rig = rec.soldierRigs[0];
      assert.equal(rig.currentClip, 'crawl');
      rec.root.position.z += 0.12;
      r._animateFormation(rec, 1/15);
      const crawlAct = rig.actions.get('crawl');
      assert.ok(crawlAct.getEffectiveTimeScale() > 0.3, 'crawl advances while moving');
      const tBeforePause = crawlAct.time;
      r._animateFormation(rec, 0);
      assert.equal(crawlAct.time, tBeforePause, 'pause freezes crawl time');
      rec.unitData.speed = 0;
      for (let i = 0; i < 35; i++) r._animateFormation(rec, 1/30);
      assert.equal(crawlAct.getEffectiveTimeScale(), 0, 'crawl halts when stopped in cover');
    } else {
      const slot=rec.soldierSlots[0], frames=slot.geometry.morphAttributes.position;
      assert.equal(frames.length,8);
      for(const f of frames)assert.ok(f.array.every(Number.isFinite));
      const x0=frames[0].array.filter((v,i)=>i%3===0);
      const x4=frames[4].array.filter((v,i)=>i%3===0);
      assert.ok(Math.min(...x0)<-.20 && Math.max(...x4)>.20);
      rec.root.position.z+=.1;
      r._animateFormation(rec,1/15);
      const weights=slot.morphTargetInfluences.slice();
      assert.ok(weights.some(w=>w>.1));
      r._animateFormation(rec,0);
      assert.deepEqual(weights,slot.morphTargetInfluences);
      rec.unitData.speed=0;
      for(let i=0;i<35;i++) r._animateFormation(rec,1/30);
      assert.ok(slot.morphTargetInfluences.every(w=>w===0));
    }
  }
});

test('support MG bursts originate at the correct scaled muzzle when braced or prone', async () => {
  const r = await rendererWithTroops();
  const { Vector3 } = await import('three');
  const state = createGameState({oreliaLoadout:['otf_support'],severiaLoadout:['sga_rifle'],autoStartBattle:true});
  const u = state.units[0];
  r._consumedEvents = new WeakSet();
  const flash = [], tracer = [];
  r._spawnMuzzleStarburst = (...v) => flash.push(v);
  r.spawnTracer = (...v) => tracer.push(v);
  for (const pose of ['crouched','prone']) {
    u.pose = pose;
    r._syncUnits(state);
    const rec = r._unitRecords.get(u.id);
    r._updateUnitReadability(rec);
    for (const [i,s] of u.soldiers.entries()) {
      if (s.role !== 'mg') continue;
      let tip;
      if (rec.useSkeletalRig && rec.soldierRigs?.[i]) {
        tip = getMuzzleWorldPosition(rec.soldierRigs[i], new Vector3());
      } else {
        const kit = rec.soldierSlots[i].getObjectByName('kit_support');
        tip = kit.localToWorld(new Vector3(...kit.userData.muzzleTip));
      }
      r.consumeEvents([{type:'MUZZLE_FLASH',unitId:u.id,weaponKind:'mg',x:s.worldX+.01,z:s.worldZ},
        {type:'TRACER',unitId:u.id,weaponKind:'rifle',toX:0,toZ:0}]);
      assert.deepEqual(flash.at(-1).slice(0,3),tip.toArray());
      assert.deepEqual(tracer.at(-1).slice(0,2),[tip.x, tip.z]);
    }
  }
  assert.equal(flash.length,4);
});

test('skeletal rigs and legacy morphs keep max edge stretch < 1.50x with zero micro-edge spikes across every clip frame', async () => {
  const THREE = await import('three');
  const measureEdges = (restPos, deformedPts, indexAttr) => {
    let worstMacro = 1;
    let microSpikes = 0;
    const seen = new Set();
    for (let t = 0; t < indexAttr.count; t += 3) {
      const vs = [indexAttr.getX(t), indexAttr.getX(t + 1), indexAttr.getX(t + 2)];
      for (const [a0, b0] of [[vs[0], vs[1]], [vs[1], vs[2]], [vs[2], vs[0]]]) {
        const a = Math.min(a0, b0), b = Math.max(a0, b0);
        const key = a * 65536 + b;
        if (seen.has(key)) continue;
        seen.add(key);
        const l0 = Math.hypot(
          restPos.getX(a) - restPos.getX(b),
          restPos.getY(a) - restPos.getY(b),
          restPos.getZ(a) - restPos.getZ(b)
        );
        if (l0 < 0.0001) continue;
        const l1 = Math.hypot(
          deformedPts[a * 3] - deformedPts[b * 3],
          deformedPts[a * 3 + 1] - deformedPts[b * 3 + 1],
          deformedPts[a * 3 + 2] - deformedPts[b * 3 + 2]
        );
        const ratio = l1 / l0;
        if (l0 >= 0.005 && ratio > worstMacro) worstMacro = ratio;
        if ((l1 - l0) > 0.02 && ratio > 2.0) microSpikes++;
      }
    }
    return { worstMacro, microSpikes };
  };

  for (const faction of ['orelia', 'severia']) {
    const file = path.resolve(__dirname, '../../assets/models/field_' + faction + '.glb');
    assert.ok(fs.statSync(file).size < 5 * 1024 * 1024, faction + ' field GLB must stay < 5 MiB');
    const buf = fs.readFileSync(file);
    const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');

    // 1. Verify legacy prepareMarch & prepareCrawl zero-tear deformation (< 1.50x)
    for (const [nodeName, fn] of [['standing', prepareMarch], ['prone', prepareCrawl]]) {
      const m = gltf.scene.getObjectByName(nodeName);
      assert.ok(m?.isMesh, faction + ' missing ' + nodeName);
      fn(m);
      const pos = m.geometry.attributes.position;
      const idx = m.geometry.index;
      const morphs = m.geometry.morphAttributes.position.slice(0, 8);
      const deformed = new Float32Array(pos.count * 3);
      for (let f = 0; f < morphs.length; f++) {
        const d = morphs[f];
        for (let i = 0; i < pos.count; i++) {
          deformed[i * 3] = pos.getX(i) + d.getX(i);
          deformed[i * 3 + 1] = pos.getY(i) + d.getY(i);
          deformed[i * 3 + 2] = pos.getZ(i) + d.getZ(i);
        }
        const { worstMacro } = measureEdges(pos, deformed, idx);
        assert.ok(worstMacro < 1.50, `${faction} ${nodeName} morph frame ${f} stretch ${worstMacro.toFixed(3)}x >= 1.50x`);
      }
    }

    // 2. Verify true 19-bone SkinnedMesh + all 9 skeletal AnimationClips (< 1.50x LBS stretch, 0 micro spikes, grounded!)
    const tpl = extractSoldierRigTemplate(gltf, faction);
    assert.ok(tpl, faction + ' missing skeletal rig template');
    assert.equal(tpl.skinnedMesh.skeleton.bones.length, 19, faction + ' expected 19 deform bones');
    for (const clipName of SKELETAL_CLIP_NAMES) {
      assert.ok(tpl.clipMap.has(clipName), `${faction} missing AnimationClip "${clipName}"`);
    }

    const rig = createSoldierRig(tpl, faction, 'rifle');
    const sm = rig.mesh;
    const pos = sm.geometry.attributes.position;
    const idx = sm.geometry.index;
    const vTmp = new THREE.Vector3();
    const deformed = new Float32Array(pos.count * 3);

    for (const clipName of SKELETAL_CLIP_NAMES) {
      rig.mixer.stopAllAction();
      const act = rig.actions.get(clipName);
      const dur = act.getClip().duration;
      const samples = clipName === 'walk' || clipName === 'sprint' || clipName === 'crawl' || clipName === 'death' ? 16 : 8;
      for (let s = 0; s <= samples; s++) {
        act.reset().setEffectiveWeight(1).play();
        rig.mixer.setTime((dur * s) / samples);
        rig.root.updateMatrixWorld(true);
        sm.skeleton.update();
        let minY = Infinity;
        for (let i = 0; i < pos.count; i++) {
          vTmp.fromBufferAttribute(pos, i);
          sm.applyBoneTransform(i, vTmp);
          deformed[i * 3] = vTmp.x;
          deformed[i * 3 + 1] = vTmp.y;
          deformed[i * 3 + 2] = vTmp.z;
          if (vTmp.y < minY) minY = vTmp.y;
        }
        const { worstMacro, microSpikes } = measureEdges(pos, deformed, idx);
        assert.ok(worstMacro < 1.50, `${faction} skeletal clip "${clipName}" sample ${s}/${samples} stretch ${worstMacro.toFixed(3)}x >= 1.50x`);
        assert.equal(microSpikes, 0, `${faction} skeletal clip "${clipName}" sample ${s}/${samples} had ${microSpikes} micro-edge spikes (>2cm & >2x)`);
        assert.ok(minY >= -0.0055, `${faction} skeletal clip "${clipName}" sample ${s}/${samples} minY ${minY.toFixed(4)}m < -0.0055m`);
      }
    }
    disposeSoldierRig(rig);
  }
});

test('soldierRig builds distinct bone-socketed role kits, shares geometry, crossfades smoothly, and freezes on pause', async () => {
  const { Vector3 } = await import('three');
  const file = path.resolve(__dirname, '../../assets/models/field_orelia.glb');
  const buf = fs.readFileSync(file);
  const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
  const tpl = extractSoldierRigTemplate(gltf, 'orelia');

  const roles = [
    ['rifle', null, 'kit_rifle_back'],
    ['scout', 'scout', 'kit_scout_head'],
    ['mg', 'support', 'weapon_mg'],
    ['at', 'atgm', 'kit_at_back'],
    ['leader', 'officer', 'kit_leader_chest'],
    ['engineer', 'engineer', 'kit_engineer_back'],
    ['breach', 'breach', 'weapon_breach'],
    ['crew', null, 'kit_crew_back'],
  ];

  const created = roles.map(([role, variant, expectedNode]) => {
    const rig = createSoldierRig(tpl, 'orelia', role, variant);
    assert.ok(rig.root.getObjectByName(expectedNode), `role ${role} missing socketed node ${expectedNode}`);
    assert.equal(rig.mesh.geometry, tpl.skinnedMesh.geometry, 'clones must share SkinnedMesh geometry');
    assert.equal(rig.mesh.material, tpl.skinnedMesh.material, 'clones must share SkinnedMesh material');
    return rig;
  });

  // Verify two clones of the same role share kit geometry too
  const scout2 = createSoldierRig(tpl, 'orelia', 'scout', 'scout');
  assert.equal(
    scout2.root.getObjectByName('kit_scout_head').geometry,
    created[1].root.getObjectByName('kit_scout_head').geometry
  );
  disposeSoldierRig(scout2);

  // Verify smooth crossfade state machine, aimYaw, firing recoil, pause freeze, and death freeze
  const rig = created[0];
  updateSoldierRig(rig, { stance: 'walk', speed: 1.8, dt: 0.1 });
  assert.equal(rig.currentClip, 'walk');
  updateSoldierRig(rig, { stance: 'sprint', speed: 3.4, dt: 0.1 });
  assert.equal(rig.currentClip, 'sprint');
  updateSoldierRig(rig, { stance: 'crouch', speed: 0, firing: true, aimYaw: 0.4, dt: 0.08 });
  assert.equal(rig.currentClip, 'crouch_aim');
  assert.ok(rig._recoilTimer > 0, 'firing activates recoil impulse');
  assert.ok(rig._aimYaw > 0.1, 'aimYaw smoothly tracks target');

  const mz = getMuzzleWorldPosition(rig, new Vector3());
  assert.ok(Number.isFinite(mz.x) && Number.isFinite(mz.y) && Number.isFinite(mz.z) && mz.y > 0.5);

  // Verify crew carries an authentic live brass/olive shell in weapon_mount (not empty air!)
  assert.ok(created[7].root.getObjectByName('weapon_crew'), 'crew must carry shell prop in hands');

  const tPaused = rig.actions.get('crouch_aim').time;
  const chestBefore = rig.bones.chest.quaternion.clone();
  const spineBefore = rig.bones.spine.quaternion.clone();
  const headBefore = rig.bones.head.quaternion.clone();
  const recoilBefore = rig._recoilTimer;
  // 20 consecutive paused frames with aimYaw + firing:true MUST produce 0.000 deg bone drift!
  for (let p = 0; p < 20; p++) {
    updateSoldierRig(rig, { stance: 'crouch', speed: 0, firing: true, aimYaw: 0.5, dt: 0 });
  }
  assert.equal(rig.actions.get('crouch_aim').time, tPaused, 'dt=0 freezes animation cleanly');
  assert.equal(rig._recoilTimer, recoilBefore, 'dt=0 does not retrigger or advance recoil');
  assert.ok(rig.bones.chest.quaternion.angleTo(chestBefore) < 1e-6, 'chest must have 0 deg drift during pause');
  assert.ok(rig.bones.spine.quaternion.angleTo(spineBefore) < 1e-6, 'spine must have 0 deg drift during pause');
  assert.ok(rig.bones.head.quaternion.angleTo(headBefore) < 1e-6, 'head must have 0 deg drift during pause');

  // Fresh idle rig paused with aimYaw: 0.5 and firing: true must never spin or start recoil
  const idleRig = createSoldierRig(tpl, 'orelia', 'rifle');
  const idleChest0 = idleRig.bones.chest.quaternion.clone();
  for (let p = 0; p < 20; p++) {
    updateSoldierRig(idleRig, { stance: 'idle', aimYaw: 0.5, firing: true, dt: 0 });
  }
  assert.ok(idleRig.bones.chest.quaternion.angleTo(idleChest0) < 1e-6, 'fresh paused rig must have 0 deg drift');
  assert.equal(idleRig._recoilTimer, 0, 'paused rig must not trigger recoil');
  disposeSoldierRig(idleRig);

  updateSoldierRig(rig, { stance: 'pinned', pinned: true, dt: 0.1 });
  assert.equal(rig.currentClip, 'pinned_duck');

  updateSoldierRig(rig, { alive: false, dt: 0.2 });
  assert.equal(rig.currentClip, 'death');
  for (let i = 0; i < 15; i++) updateSoldierRig(rig, { alive: false, dt: 0.1 });
  assert.equal(rig._deadFrozen, true, 'death clip clamps and freezes cleanly');

  for (const r of created) disposeSoldierRig(r);
});

test('specialist squads on both sides match their roster and keep one deployable launcher', async () => {
  const r = await rendererWithTroops();
  const { Group, Vector3 } = await import('three');
  Object.assign(r,{vfxGroup:new Group(),_projectileRecords:new Map(),_consumedEvents:new WeakSet()});
  r._initVfxShaders();
  r._spawnContrailPuff=()=>{};
  const roster = {
    atgm: ['launcher','at','scout'],
    support: ['leader','mg','mg','ammo','rifle'],
    scout: ['sniper','spotter','security'],
    engineer: ['leader','engineer','engineer','rifle','rifle'],
    command: ['leader','drone','radio','rifle']
  };
  const load = prefix => [...Object.keys(roster),'breach'].map(key=>prefix+key);
  const state = createGameState({oreliaLoadout:load('otf_'),severiaLoadout:load('sga_')});
  state.phase='ended';
  r._syncUnits(state);
  assert.equal(r._unitRecords.size,12);
  for(const rec of r._unitRecords.values()) {
    const u=rec.unitData, roles=rec.soldierRigs.map(rig=>rig.visualRole);
    const key=u.typeId.slice(4);
    if (key==='breach') {
      assert.equal(roles.filter(role=>role==='breach').length,1);
      assert.equal(roles[u.soldiers.findIndex(s=>s.role==='thermobaric')],'breach');
    } else assert.deepEqual(roles,roster[key]);
    if(key!=='atgm')continue;
    const gunner=rec.soldierRigs[0];
    assert.ok(gunner.launcher.visible && !gunner.weaponHolder.visible && !gunner.sockets.back.visible);
    assert.equal(gunner.currentClip,'crouch_aim');
    // The launcher is mounted on the slot, not the gunner's chest.
    u.fireOrder = {x:u.x+20, z:u.z};
    rec.motion[0].yaw = 0;
    for (let i=0; i<35; i++) r._animateFormation(rec,1/60);
    const axis = gunner.launcher.getWorldDirection(new Vector3());
    assert.ok(Math.abs(Math.atan2(axis.x,axis.z) - Math.PI/2) < .01, 'tripod follows the full 90° traverse');
    u.fireOrder = null;
    r._updateUnitReadability(rec);
    const tip=gunner.launchTip.getWorldPosition(new Vector3());
    const flash=[];
    r._spawnMuzzleStarburst=(...args)=>flash.push(args);
    r.consumeEvents([{type:'ATGM_LAUNCH',unitId:u.id,projectileId:'test',fromX:u.x,fromZ:u.z}]);
    assert.deepEqual(flash[0].slice(0,3),tip.toArray());
    const missile={kind:'atgm',attackerId:u.id,id:'test',x:u.x,y:u.y+1.3,z:u.z,ttl:120};
    r._syncLiveProjectiles({projectiles:[missile]});
    const projectile=r._projectileRecords.get('test');
    assert.ok(projectile.group.position.distanceTo(tip)<1e-5);
    missile.ttl-=5;
    missile.x+=12;
    r._syncLiveProjectiles({projectiles:[missile]});
    assert.deepEqual(projectile.group.position.toArray(),[missile.x,missile.y,missile.z]);
    r._syncLiveProjectiles({projectiles:[]});
    updateSoldierRig(gunner,{stance:'walk',speed:1,dt:.1});
    assert.ok(!gunner.launcher.visible && gunner.weaponHolder.visible && gunner.sockets.back.visible);
    updateSoldierRig(gunner,{stance:'idle',inBuilding:true,dt:.1});
    assert.ok(!gunner.launcher.visible);
    updateSoldierRig(gunner,{stance:'crouch',dt:.1});
    assert.ok(gunner.launcher.visible);
    u.soldiers[0].alive=false;
    r._updateInfantrySoldiers(rec,u);
    assert.deepEqual(rec.soldierRigs.map(t=>t.visualRole),['rifle','launcher','scout']);
  }
  r._syncUnits({units:[]});
});

test('only the loader presents ammo during a live reload, and service motion freezes on pause', async () => {
  const r = await rendererWithTroops();
  const types = ['mortar_light','mortar_medium','at_gun','field_gun'];
  const state = createGameState({
    oreliaLoadout: types.map(t=>'otf_'+t), severiaLoadout: types.map(t=>'sga_'+t)
  });
  state.phase='ended';
  r._syncUnits(state);
  for (const rec of r._unitRecords.values()) {
    const u=rec.unitData;
    const [gunner,loader,guard] = rec.soldierRigs;
    assert.ok(!gunner.weaponMesh && !loader.weaponHolder.visible);
    assert.ok(rec.piece.mount.material.map?.isDataTexture);
    assert.equal(rec.piece.mount.material.map,loader.weaponMesh.material.map);
    Object.assign(u,{reloadTicks:Math.ceil(.38*rec.reloadTime),firingRevealTicks:30,setupTicks:0});
    for(let i=0;i<10;i++) r._animateFormation(rec,.04);
    assert.equal(gunner.currentClip,'crouch_aim');
    assert.equal(loader.currentClip,u.crewWeapon==='mortar'?'idle':'crouch_idle');
    assert.ok(loader.weaponHolder.visible && !gunner.weaponHolder.visible);
    assert.equal(guard._recoilTimer,0);
    const hand=loader.bones.armR.quaternion.clone();
    r._animateFormation(rec,0);
    assert.ok(hand.equals(loader.bones.armR.quaternion));
    u.reloadTicks=0;
    r._animateFormation(rec,.04);
    assert.ok(!loader.weaponHolder.visible);
    assert.ok(hand.angleTo(loader.bones.armR.quaternion)>.1);
  }
  r._syncUnits({units:[]});
});

test('a throw animates one visible soldier, leaves the other rifles still and returns to the grip', async () => {
  const r=await rendererWithTroops();
  r._consumedEvents=new WeakSet();
  const state=createGameState({oreliaLoadout:['otf_scout'],severiaLoadout:['sga_scout']});
  state.phase='ended';
  r._syncUnits(state);
  const rec=r._unitRecords.values().next().value;
  const u=rec.unitData;
  const s=u.soldiers[0];
  r.consumeEvents([{type:'GRENADE_THROW', unitId:u.id,x:s.worldX,z:s.worldZ}]);
  const thrower=rec.soldierRigs.find(t=>t.throwTime>0);
  assert.equal(rec.soldierRigs.filter(t=>t.throwTime>0).length,1);
  r._animateFormation(rec,.04);
  const hand=thrower.bones.armR.quaternion.clone();
  assert.ok(thrower._poseRest.get(thrower.bones.armR).active);
  for(let i=0;i<16;i++) r._animateFormation(rec,.04);
  assert.ok(!thrower._poseRest.get(thrower.bones.armR).active && !thrower.throwTime);
  assert.ok(hand.angleTo(thrower.bones.armR.quaternion)>.9);
  r._syncUnits({units:[]});
});

test('indoor stations keep individual arcs, postures, recoil and weapon checks through a pause',async()=>{
  const r=await rendererWithTroops();
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_support'],severiaLoadout:['sga_support']});
  r._consumedEvents=new WeakSet();
  r._spawnMuzzleStarburst=()=>{};
  r._buildingRecords.set('test_bunker',{kind:'bunker',activeVariant:'cutaway2',y:1});
  s.phase='ended';
  for(const u of s.units) {
    u.garrisonBuildingId='test_bunker';
    for(const [i,member] of u.soldiers.entries()) Object.assign(member,{
      animStance:'crouch',coverYaw:(i-2)*.2,coverOffsetX:(i-2)*1.7,coverOffsetZ:i%2
    });
  }
  r._syncUnits(s);
  for(const rec of r._unitRecords.values()) {
    const u=rec.unitData,rigs=rec.soldierRigs;
    const clips=()=>rigs.map(g=>g.currentClip);
    assert.deepEqual(new Set(clips()),new Set(['idle','crouch_aim','crouch_idle']));
    assert.deepEqual(rec.motion.map(m=>m.yaw),u.soldiers.map(member=>member.coverYaw));
    const advance=n=>{for(let i=0;i<n;i++)r._animateFormation(rec,.04);};
    const fire=()=>r.consumeEvents([{type:'MUZZLE_FLASH',unitId:u.id,soldierIndex:1,weaponKind:'mg',yaw:-.2}]);
    const snapshot=()=>rigs.map(g=>[g.currentClip,g.mixer.time,g.weaponHolder.rotation.x,...g.bones.spine.quaternion.toArray()]);
    fire();
    advance(1);
    assert.deepEqual(rigs.map(g=>g._recoilTimer>0),[false,true,false,false,false]);
    advance(12);
    fire();
    advance(18);
    assert.ok(rigs[1].weaponHolder.rotation.x>.45);
    assert.ok(rigs[2].weaponHolder.rotation.x===0);
    const before=snapshot();
    r._animateFormation(rec,0);
    assert.deepEqual(snapshot(),before);
    advance(16);
    assert.equal(rigs[1].weaponHolder.rotation.x,0);
    u.suppression=50;
    advance(4);
    assert.ok(clips().includes('pinned_duck') && clips().includes('crouch_aim'));
    u.moraleState='Pinned';
    advance(1);
    assert.ok(clips().every(c=>c==='pinned_duck'));
    u.garrisonBuildingId='fob_relay';
    u.moraleState='Stable';
    u.suppression=0;
    r._updateInfantrySoldiers(rec,u);
    advance(1);
    assert.ok(rec.motion.every(m=>m.station==null));
    assert.ok(clips().every(c=>c==='crouch_idle'));
  }
  r._syncUnits({units:[]});
});

test('dismounts spread from the friendly ramp without tracing an unseen enemy carrier', async () => {
  const r=await rendererWithTroops();
  r.timeScale=1;
  r._populateVehicleVisual=()=>{}; // Only the hull transform matters for this test.
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_btr'],severiaLoadout:['sga_rifle','sga_ifv']});
  const [unit,car,enemy,hidden]=s.units;
  unit.carrierId=car.id;
  enemy.carrierId=hidden.id;
  r._syncUnits(s);
  const own=r._unitRecords.get(unit.id), foe=r._unitRecords.get(enemy.id);
  assert.equal(own.aboard,car.id);
  assert.equal(foe.aboard,null);
  assert.equal(own.root.visible,false);
  for (const [u,v] of [[unit,car],[enemy,hidden]]) Object.assign(u,{carrierId:null,x:v.x,z:v.z+6,spottedByOrelia:true});
  r._syncUnits(s);
  const outside=()=>own.soldierSlots.filter(m=>m.visible).length;
  assert.equal(outside(),2);
  assert.equal(own.motion.filter(m=>m.leaving).length,12);
  assert.ok(foe.root.visible && foe.motion.every(m=>!m.leaving));
  for(let i=1;i<=75;i++) {
    r._animateFormation(own,1/30);
    // Successive pairs step onto the ramp every 110 ms.
    assert.equal(outside(), Math.min(12,2+2*Math.floor(i/(30*.11))), 'frame '+i);
  }
  assert.ok(own.motion.every(m=>!m.leaving && Math.hypot(m.tx-m.x,m.tz-m.z)<.001));
  r._syncUnits({units:[]});
});

test('both working boats ground in the Siversk shoal and leave every crossing open',async()=>{
  const {Group,Vector3}=await import('three');
  const {getGroundElevationAt,getTerrainTypeAt}=require('./mapData.js');
  const {addRiverCraft}=require('./riverCraft.js');
  const group=new Group();
  const dispose=addRiverCraft(group);
  group.updateMatrixWorld(true);
  assert.equal(group.children.length,2);
  assert.equal(group.children[0].material,group.children[1].material);
  const v=new Vector3();
  for(const mesh of group.children) {
    const {geometry}=mesh;
    assert.ok(geometry.index.count<4000*3);
    for(const attribute of Object.values(geometry.attributes))assert.ok(attribute.array.every(Number.isFinite));
    let submerged=false,visible=false;
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      assert.equal(getTerrainTypeAt(v.x,v.z),'water');
      if(v.y<getGroundElevationAt(v.x,v.z))submerged=true;
      if(v.y>.5)visible=true;
    }
    assert.ok(submerged && visible);
  }
  dispose();
});

test('soldiers shoulder toward visible contacts, follow their own shot and ignore hidden targets', async () => {
  const { Vector3 } = await import('three');
  const view = await rendererWithTroops();
  const state = createGameState({oreliaLoadout:['otf_rifle'], severiaLoadout:['sga_rifle'], autoStartBattle:true});
  view._consumedEvents = new WeakSet();
  view._spawnMuzzleStarburst = () => {};
  state.phase = 'ended';
  view._syncUnits(state);
  for (const u of state.units) {
    const rec = view._unitRecords.get(u.id);
    const contact = view._unitRecords.get(state.units.find(t => t !== u).id);
    const [rifle, mg] = rec.soldierRigs;
    const yaw = rig => {
      const d = rig.weaponHolder.getWorldDirection(new Vector3());
      return Math.atan2(d.x, d.z);
    };
    const advance = n => { for (let i=0; i<n; i++) view._animateFormation(rec, 1/60); };
    u.autoTargetId = contact.unitData.id;
    rec.scanning = false;
    contact.root.visible = false;
    contact.unitData.x = u.x + 8;
    contact.unitData.z = u.z + 20;
    for (const m of rec.motion) Object.assign(m,{facing:0, yaw:0, animStance:'idle'});
    advance(30);
    assert.equal(rifle._brace, 0);
    assert.equal(rifle._aimYaw, 0);
    contact.root.visible = true;
    const bearing = Math.atan2(8,20);
    for (const stance of ['idle','crouch','crawl']) {
      for (const m of rec.motion) m.animStance = stance;
      advance(54);
      assert.ok(Math.abs(yaw(rifle) - bearing) < .02, 'ready before firing from ' + stance);
      assert.equal(rifle._recoilTimer, 0);
      assert.equal(rec.motion[0].yaw, 0, 'small retarget does not swivel planted feet');
      view.consumeEvents([{type:'MUZZLE_FLASH', unitId:u.id, soldierIndex:0, weaponKind:'rifle', yaw:-.40}]);
      advance(7);
      assert.ok(Math.abs(yaw(rifle) + .40) < .035, 'firing soldier follows actual shot from ' + stance);
      assert.ok(Math.abs(yaw(mg) - bearing) < .02, 'other weapons stay on their own contact');
      assert.ok(rifle._recoilTimer > 0 && !mg._recoilTimer);
      const pose = rifle.skeleton.bones.map(b => b.quaternion.clone());
      for (let i=0; i<20; i++) view._animateFormation(rec, 0);
      assert.ok(rifle.skeleton.bones.every((b,i) => b.quaternion.equals(pose[i])));
      advance(60);
    }
  }
  view._syncUnits({units:[]});
});

test('kneeling soldiers fold the leading leg under them on the way to and from prone', async () => {
  const { Vector3 } = await import('three');
  const view = await rendererWithTroops();
  const pos = new Vector3();
  for (const side of ['orelia','severia']) {
    const rig = createSoldierRig(view._soldierRigTemplates.get(side), side, 'rifle');
    const { mesh } = rig;
    const { position, skinIndex } = mesh.geometry.attributes;
    const foot = rig.skeleton.bones.indexOf(rig.root.getObjectByName('footL'));
    const boot = [];
    for (let i=0; i<position.count; i++) if (skinIndex.getX(i) === foot) boot.push(i);
    assert.ok(boot.length);
    for (const stance of ['crouch', 'crawl', 'crouch', 'crawl', 'idle']) {
      for (let frame=0; frame<30; frame++) {
        updateSoldierRig(rig, { stance, dt:1/60 });
        rig.root.updateMatrixWorld(true);
        let sole = Infinity;
        for (const index of boot) {
          mesh.applyBoneTransform(index, pos.fromBufferAttribute(position,index));
          sole = Math.min(sole, pos.y);
        }
        assert.ok(sole > -.085, side+' '+stance+' boot below terrain '+sole);
        if (frame === 29) assert.ok(Math.abs(sole) < .035, 'settled boot at ground level');
        if (frame === 11) {
          const hips = rig.bones.hips.position.clone();
          updateSoldierRig(rig, { stance, dt:0 });
          assert.deepEqual(rig.bones.hips.position, hips);
        }
      }
    }
    rig.dispose();
  }
});

test('scanning and recoil stay relative to the sampled pose on held and moving tracks', async () => {
  const renderer = await rendererWithTroops();
  for (const faction of ['orelia', 'severia']) {
    const tpl = renderer._soldierRigTemplates.get(faction);
    const neutral = createSoldierRig(tpl, faction, 'rifle');
    const guard = createSoldierRig(tpl, faction, 'rifle');
    // Compare the same clip at the same time. Constant crouch keys and a
    // stopped crawl don't get rewritten by Three's mixer each frame.
    for (const [stance, speed] of [['crouch',0], ['crawl',0], ['crouch_aim',0], ['walk',1.6], ['sprint',3.2]]) {
      for (let frame = 0; frame < 720; frame++) {
        const params = { stance, speed, dt: 1/60 };
        const firing = (stance === 'crouch_aim' || stance === 'crawl') && frame%24 === 0 && frame < 580;
        const aimYaw = frame < 300 ? .38 : frame < 600 ? -.38 : 0;
        updateSoldierRig(neutral, params);
        updateSoldierRig(guard, { ...params, aimYaw, firing });
        for (const [bone, limit] of [['spine',.096], ['chest',.2], ['head',.153]]) {
          const q = guard.bones[bone].quaternion;
          const angle = q.angleTo(neutral.bones[bone].quaternion);
          assert.ok(angle < (frame === 719 ? .001 : limit), faction+' '+stance+' '+frame+' '+bone+' drift '+angle);
          if (frame === 299) assert.ok(angle > .09, bone+' should turn while scanning');
        }
        if (frame === 300) {
          const frozen = guard.mesh.skeleton.bones.map(bone => bone.quaternion.clone());
          for (let i=0; i<30; i++) updateSoldierRig(guard, { ...params, dt:0, aimYaw:.72 });
          guard.mesh.skeleton.bones.forEach((bone,i) => assert.ok(bone.quaternion.equals(frozen[i])));
        }
      }
    }
    neutral.dispose();
    guard.dispose();
  }
});

test('roof inspection keeps the open railway trestle visible on hover and global cutaway', () => {
  const b = { id:'bridge', kind:'trestle', hp:500, maxHp:500 };
  const rec = { activeVariant:'intact', damageStage:0, variants:{ intact:{visible:true}, cutaway2:{visible:false} } };
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    _buildingRecords:new Map([[b.id,rec]]), _forestRecords:new Map(), _hoverWorld:{}
  });
  for (const cutaway of [true,false]) {
    renderer.cutawayAll = cutaway;
    renderer._hoverWorld.buildingId = cutaway ? null : b.id;
    renderer._syncBuildingsAndForests({ buildings:[b], units:[] });
    assert.equal(rec.activeVariant,'intact');
    assert.equal(rec.variants.intact.visible,true);
  }
});

test('patrol roles keep unique shared kits and fire from the suppressor on both sides', async () => {
  const r = await rendererWithTroops();
  const { fitSpecialistKit } = require('./worldModels.js');
  const cache = new Map();
  const state = createGameState({oreliaLoadout:['otf_scout'],severiaLoadout:['sga_scout']});
  state.phase = 'ended';
  for (const unit of state.units) assert.deepEqual(unit.soldiers.map(s=>s.role),['sniper','spotter','rifle']);
  r._consumedEvents = new WeakSet();
  r._syncUnits(state);
  for (const rec of r._unitRecords.values()) {
    const [sniper, observer, guard] = rec.soldierRigs;
    assert.deepEqual(rec.soldierRigs.map(rig=>rig.visualRole),['sniper','spotter','security']);
    const template = r._soldierRigTemplates.get(rec.faction);
    const legacy = createSoldierRig(template,rec.faction,'leader','scout');
    assert.equal(legacy.visualRole,'leader');
    disposeSoldierRig(legacy);
    assert.ok(sniper.muzzleAnchor.position.z > observer.muzzleAnchor.position.z + .30);
    assert.ok(observer.muzzleAnchor.position.z > guard.muzzleAnchor.position.z);
    for (const rig of rec.soldierRigs) {
      assert.equal(rig.kitMeshes.length,4);
      const clone = createSoldierRig(template,rec.faction,rig.role,'scout');
      for (const [i,mesh] of rig.kitMeshes.entries()) {
        assert.equal(mesh.geometry,clone.kitMeshes[i].geometry);
        assert.equal(mesh.castShadow,false);
        assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      }
      disposeSoldierRig(clone);
    }
    for (const stance of ['idle','crouch_aim','prone','sprint']) {
      for (let i=0;i<8;i++) updateSoldierRig(sniper,{stance,speed:stance==='sprint'?4:0,dt:.05});
      sniper.root.updateWorldMatrix(true,true);
      const geometry = sniper.weaponMesh.geometry;
      geometry.computeBoundingBox();
      const tip = getMuzzleWorldPosition(sniper);
      assert.ok(Math.abs(sniper.muzzleAnchor.position.z-geometry.boundingBox.max.z)<1e-5);
      assert.ok(tip.toArray().every(Number.isFinite));
      let flash;
      r._spawnMuzzleStarburst = (...coords)=>{flash=coords;};
      r.consumeEvents([{type:'MUZZLE_FLASH',unitId:rec.unitData.id,weaponKind:'rifle',sniper:true,
        soldierIndex:0,x:rec.unitData.soldiers[2].worldX,z:rec.unitData.soldiers[2].worldZ}]);
      assert.deepEqual(flash.slice(0,3),tip.toArray());
      assert.ok(flash[3]<1);
      assert.equal(rec.motion[0].firePulse,.25);
      assert.ok(!rec.motion[1].firePulse && !rec.motion[2].firePulse);
    }
    const u = rec.unitData;
    u.soldiers[0].role = 'leader';
    r._updateInfantrySoldiers(rec,u);
    assert.equal(rec.soldierRigs[0].visualRole,'leader');
    u.soldiers[0].role = 'sniper';
    r._updateInfantrySoldiers(rec,u);
    assert.equal(rec.soldierRigs[0].visualRole,'sniper');
    for (const pose of ['standing','crouched','prone']) {
      const mesh = r._soldierTemplates.get(rec.faction+'_'+pose).clone();
      fitSpecialistKit(cache,mesh,'scout','sniper',rec.faction);
      const kit = mesh.getObjectByName('kit_scout');
      kit.geometry.computeBoundingBox();
      assert.ok(Math.abs(kit.userData.muzzleTip[2]-kit.geometry.boundingBox.max.z)<1e-5);
    }
  }
  r._syncUnits({units:[]});
});
