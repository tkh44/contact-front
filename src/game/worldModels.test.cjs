const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');
const { GLTFLoader } = require('three/addons/loaders/GLTFLoader.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { INITIAL_FORESTS, INITIAL_PROPS, getTerrainTypeAt } = require('./mapData.js');
const { buildWoodland, createWoodlandKit } = require('./worldModels.js');

// Exercise the same GLTFLoader and model/formation methods as the browser,
// without needing an offscreen WebGL context or a simulated network.
async function rendererWithTroops() {
  const { Group } = await import('three');
  const pending = [];
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    _buildingRecords: new Map(), _unitRecords: new Map(), _soldierTemplates: new Map(),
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
    for (const role of ['standing', 'prone', 'crouched', 'atgm', 'breach', 'assault', 'officer', 'operator', 'drone']) {
      const mesh = renderer._soldierTemplates.get(faction + '_' + role);
      assert.ok(mesh?.isMesh && !Array.isArray(mesh.material), faction + ' ' + role);
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      if (role === 'standing') {
        assert.equal(mesh.morphTargetInfluences.length, 10, 'eight strides plus two low-ready postures');
        for (const frame of mesh.geometry.morphAttributes.position) assert.ok(frame.array.every(Number.isFinite));
      }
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
  for (let tick = 0; tick < SIM_TICK_RATE * 55; tick++) {
    stepGameState(state, tick === 0 ? [order] : []);
    renderer._syncUnits(state);
    for (let frame = 0; frame < 2; frame++) {
      rec.root.position.lerp(rec.targetPos, 1 - Math.exp(-15 * dt));
      renderer._animateFormation(rec, dt);
      if (!tick && !frame) assert.ok(rec.motion.some(m => m.gait > 0), 'first-frame response');
      rec.soldierSlots.forEach((m, i) => {
        const position = m.position.clone().add(rec.root.position);
        maxTravel = Math.max(maxTravel, position.distanceTo(last[i]));
        last[i].copy(position);
      });
    }
  }
  assert.ok(maxTravel < .25, 'largest per-frame movement in metres ' + maxTravel);
  assert.ok(u.z < -70);
  assert.notEqual(rec.activePose, 'march');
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
    assert.equal(tex.image.data[at], 255);
    assert.equal(tex.image.data[at+1], Math.round(128 + Math.sin(angle)*510));
    assert.equal(tex.image.data[at+2], kind*100);
  }
  tex.dispose();
  addFarmProps(THREE, group, map);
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
});
