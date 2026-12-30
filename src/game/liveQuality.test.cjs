const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const THREE = require('three');
const {BattleRenderer} = require('./battleRenderer.js');
const {EquipmentBatches,UnitLayer} = require('./liveQuality.js');

test('minimap footprint uses the same rays as pointer picking without reading layout', () => {
  const rect = {left:72, top:8, width:1300, height:702};
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _ndc:new THREE.Vector2(), _raycaster:new THREE.Raycaster(), _surfaceY:(x,z)=>Math.cos(x/15)+z/100,
    canvas:{getBoundingClientRect(){return rect}}
  });
  for (const cam of [new THREE.PerspectiveCamera(32,1300/702,1,1100),
      new THREE.OrthographicCamera(-95,95,52,-52,1,1100)]) {
    view.activeCamera = cam;
    cam.position.set(12,87,124);
    cam.lookAt(0,0,0);
    cam.updateMatrixWorld();
    const expected = [[72,8],[1372,8],[1372,710],[72,710]].map(([x,y])=>view.screenToWorld(x,y));
    const canvas = view.canvas;
    view.canvas = null;
    assert.deepEqual(view.viewFootprint(),expected);
    view.canvas = canvas;
  }
});

test('matching gear follows individual sockets without leaking concealed, hidden or offscreen kits', () => {
  const group=new THREE.Group(), geometry=new THREE.BoxGeometry(), material=new THREE.MeshStandardMaterial();
  const camera=new THREE.OrthographicCamera(-10,10,10,-10,1,40);
  camera.position.z=12;
  camera.updateMatrixWorld();
  group.position.x=3;
  const kits=[];
  const sockets=[];
  for (let i=0;i<6;i++) {
    const child=new UnitLayer(), mesh=new THREE.Mesh(geometry,material);
    child.position.x=i;
    child.add(mesh);
    group.add(child);
    kits.push(mesh);
    sockets.push(child);
  }
  kits[5].castShadow=true;
  const pool=new EquipmentBatches(group);
  pool.rebuild([{soldierRigs:[{kitMeshes:kits}]}]);
  assert.equal(pool.batches.length,1);
  assert.equal(kits[5].layers.mask,1,'shadow caster stays independent');
  const {batch}=pool.batches[0];
  assert.equal(batch.material,material);
  assert.equal(batch.geometry,geometry);
  const update=()=>{group.updateMatrixWorld();pool.update(camera)};
  sockets[1].visible=false;
  sockets[2].position.y=19;
  kits[3].visible=false;
  update();
  assert.equal(batch.count,2);
  const local=new THREE.Matrix4();
  batch.getMatrixAt(1,local);
  assert.ok(group.matrixWorld.clone().multiply(local).equals(kits[4].matrixWorld));
  sockets[1].position.y=5;
  sockets[1].visible=true;
  update();
  assert.equal(batch.count,3);
  batch.getMatrixAt(1,local);
  assert.equal(local.elements[13],5,'reappears in the correct pose on the first visible frame');
  let disposed=0;
  batch.addEventListener('dispose',()=>disposed++);
  geometry.addEventListener('dispose',()=>assert.fail('shared geometry released'));
  material.addEventListener('dispose',()=>assert.fail('shared paint released'));
  pool.rebuild([]);
  assert.equal(disposed,1);
  assert.equal(batch.parent,null);
  assert.ok(kits.every(mesh=>mesh.layers.mask===1));
});

test('only fully batched skeletons skip color and shadow walks, and the original hierarchy returns',()=>{
  const group=new THREE.Group(), geometry=new THREE.BoxGeometry(), material=new THREE.MeshBasicMaterial();
  const make=()=>{
    const root=new THREE.Group(), hips=new THREE.Bone(), mesh=new THREE.SkinnedMesh(geometry,material);
    const kit=new THREE.Mesh(geometry,material);
    root.add(hips,mesh);
    hips.add(kit);
    group.add(root);
    return {root,mesh,bones:{hips},kitMeshes:[kit]};
  };
  const rigs=Array.from({length:7},make);
  const [shared,selected,hidden,weapon,tripod,boneHidden,unknown]=rigs;
  for (const r of rigs) r.mesh.layers.mask=0;
  selected.mesh.layers.mask=1;
  selected.mesh.castShadow=true;
  hidden.root.visible=false;
  boneHidden.bones.hips.visible=false;
  weapon.kitMeshes[0].castShadow=true;
  const independent=new THREE.Mesh(geometry,material);
  tripod.root.add(independent);
  unknown.bones.hips.add(new THREE.PointLight());
  const camera=new THREE.OrthographicCamera(-10,10,10,-10,1,40);
  camera.position.z=12;
  camera.updateMatrixWorld();
  group.updateMatrixWorld();
  const pool=new EquipmentBatches(group);
  pool.rebuild([{soldierRigs:rigs}]);
  const sourceDraws=()=>{
    const result=[];
    for(const rig of rigs) rig.root.traverseVisible(node=>{
      if ((node.isMesh||node.isLight)&&node.layers.test(camera.layers)) result.push(node.id);
    });
    return result;
  };
  const visible=sourceDraws();
  pool.update(camera);
  assert.deepEqual(sourceDraws(),visible);
  assert.equal(pool.batches[0].batch.count,4);
  assert.equal(shared.root.visible,false);
  assert.equal(selected.root.visible,true);
  assert.equal(selected.bones.hips.visible,false);
  assert.equal(weapon.bones.hips.visible,true);
  assert.equal(tripod.root.visible,true);
  assert.equal(tripod.bones.hips.visible,false);
  assert.equal(unknown.bones.hips.visible,true);
  pool.restore();
  pool.restore();
  assert.ok(shared.root.visible && selected.bones.hips.visible);
  assert.ok(!hidden.root.visible && !boneHidden.bones.hips.visible);
  shared.mesh.layers.mask=1;
  pool.update(camera);
  assert.equal(shared.root.visible,true);
  assert.equal(shared.bones.hips.visible,false);
  pool.rebuild([]);
  assert.equal(shared.bones.hips.visible,true);
  assert.ok(!hidden.root.visible && !boneHidden.bones.hips.visible);
});
