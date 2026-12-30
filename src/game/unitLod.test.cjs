const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const THREE = require('three');
const { MeshoptSimplifier } = require('three/addons/libs/meshopt_simplifier.module.js');
const { unitPixels, unitTier } = require('./unitDetail.js');
const { UnitLod } = require('./unitLod.js');

const camera = new THREE.OrthographicCamera(-100,100,100,-100,1,400);
camera.position.z=100;
camera.updateMatrixWorld();
function fixture() {
  const rec={ id:'unit', root:new THREE.Group(), bodyGroup:new THREE.Group(),
    displayCenter:new THREE.Vector3(), soldierSlots:[], soldierRigs:[] };
  const view={ _unitRecords:new Map([[rec.id,rec]]), camHeight:300, _viewH:900 };
  return { rec, view, lod:new UnitLod(new THREE.Group()) };
}

test('projected size has hysteresis and pressure never degrades close views',()=>{
  const point=new THREE.Vector3();
  assert.equal(unitPixels(camera,point,900,2),9);
  const perspective=new THREE.PerspectiveCamera(90,1,1,500);
  perspective.position.z=100;
  perspective.updateMatrixWorld();
  assert.ok(Math.abs(unitPixels(perspective,point,900,2)-9)<.001);
  assert.equal(unitTier(5,120,2,2),0);
  assert.equal(unitTier(21,300,2),2);
  assert.equal(unitTier(21,300,1),1);
  assert.equal(unitTier(39,300,1),1);
  assert.equal(unitTier(39,300,0),0);
});

test('late rigs share animated instances, hidden soldiers drop out and close layers restore',async()=>{
  await MeshoptSimplifier.ready;
  const {rec,view,lod}=fixture();
  rec.useSkeletalRig=true;
  function addRig(x) {
    rec.soldierRigs.push({root:new THREE.Group(),faction:'orelia',
      mesh:new THREE.SkinnedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial()),
      skeleton:{bones:[{}],boneMatrices:new Float32Array(20),update(){this.boneMatrices[12]=x;}}});
  }
  addRig(5);
  lod.update(view,camera);
  assert.equal(lod.group.children[0].count,1);
  addRig(8);
  lod.update(view,camera);
  const batch=lod.batches.get('orelia2');
  assert.equal(batch.mesh.count,2);
  assert.equal(batch.data[28],8);
  assert.equal(rec.soldierRigs[0].mesh.layers.mask,0);
  rec.soldierRigs[0].root.visible=false;
  lod.update(view,camera);
  assert.equal(batch.mesh.count,1);
  assert.equal(batch.data[12],8);
  view.camHeight=102;
  lod.update(view,camera);
  assert.equal(batch.mesh.visible,false);
  const full=lod.batches.get('orelia0');
  assert.equal(full.mesh.geometry,rec.soldierRigs[1].mesh.geometry);
  assert.equal(full.mesh.count,1);
  assert.equal(full.mesh.castShadow,rec.soldierRigs[1].mesh.castShadow);
  rec.selected=true;
  lod.update(view,camera);
  assert.equal(full.mesh.visible,false);
  assert.ok(rec.soldierRigs.every(r=>r.mesh.layers.mask===1));
  rec.selected=false;
  lod.update(view,camera);
  assert.equal(full.mesh.visible,true);
  view.camHeight=33;
  lod.update(view,camera);
  assert.equal(full.mesh.visible,false);
  assert.ok(rec.soldierRigs.every(r=>r.mesh.layers.mask===1));
  lod.dispose();
  assert.equal(lod.group.children.length,0);
});

test('vehicle variants preserve the source buffers and restore original parts on inspection',async()=>{
  await MeshoptSimplifier.ready;
  const {rec,view,lod}=fixture();
  rec.isVehicle=true;
  const model=new THREE.Group(), original=new THREE.SphereGeometry(2,64,32);
  rec.rig={model};
  for (const name of ['Hull_Armor','Tracks']) {
    const mesh=new THREE.Mesh(original,new THREE.MeshStandardMaterial());
    mesh.name=name;
    mesh.castShadow=true;
    model.add(mesh);
  }
  const [hull,tracks]=model.children;
  lod.update(view,camera);
  assert.ok(hull.geometry.index.count<2*original.index.count);
  assert.equal(tracks.layers.mask,0);
  rec.selected=true;
  lod.update(view,camera);
  for (const mesh of model.children) {
    assert.equal(mesh.layers.mask,1);
    assert.equal(mesh.geometry,original);
    assert.ok(mesh.castShadow);
  }
  lod.dispose();
  assert.ok(original.attributes.position);
});

test('zoom out spreads reductions over frames while zoom in restores the whole formation at once',async()=>{
  await MeshoptSimplifier.ready;
  const {rec,view,lod}=fixture();
  const units=[rec,{...rec,id:'second'},{...rec,id:'third'}];
  for (const unit of units) {
    unit.isVehicle=true;
    unit.rig={model:new THREE.Group()};
    view._unitRecords.set(unit.id,unit);
  }
  for (let frame=1;frame<=3;frame++) {
    view._redraw=false;
    lod.update(view,camera);
    assert.equal(units.filter(unit=>unit.detailTier===2).length,frame);
    assert.equal(view._redraw,frame<3);
  }
  view.camHeight=42;
  lod.update(view,camera);
  assert.ok(units.every(unit=>unit.detailTier===0));
});

test('palette rows follow soldiers with matching pose revisions through visibility changes',async()=>{
  await MeshoptSimplifier.ready;
  const {rec,view,lod}=fixture();
  rec.useSkeletalRig=true;
  for (const x of [2,7]) {
    const root=new THREE.Group();
    root.position.x=x;
    root.updateMatrixWorld();
    const data=new Float32Array(16);
    data[12]=x;
    rec.soldierRigs.push({root,faction:'orelia',
      mesh:new THREE.SkinnedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial()),
      skeleton:{bones:[{}]},batchPose:{data,version:1}});
  }
  lod.update(view,camera);
  const batch=lod.batches.get('orelia2');
  const version=batch.palette.version;
  assert.equal(batch.data[12],2);
  rec.soldierRigs[0].root.visible=false;
  lod.update(view,camera);
  assert.equal(batch.mesh.count,1);
  assert.equal(batch.data[12],7);
  assert.equal(batch.palette.version,version+1);
  rec.soldierRigs[1].root.matrixWorld.makeTranslation(13,0,0);
  lod.update(view,camera);
  assert.equal(batch.palette.version,version+1);
  assert.equal(batch.mesh.instanceMatrix.array[12],13);
  rec.soldierRigs[0].root.visible=true;
  lod.update(view,camera);
  assert.equal(batch.data[12],2);
  assert.equal(batch.data[28],7);
  assert.equal(batch.palette.version,version+2);
  lod.dispose();
});
