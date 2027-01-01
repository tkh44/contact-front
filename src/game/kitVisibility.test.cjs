const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('./runSimCli.js');
const THREE=require('three');
const {MeshoptSimplifier}=require('three/addons/libs/meshopt_simplifier.module.js');
const {UnitLod}=require('./unitLod.js');

function fixture() {
  const camera=new THREE.OrthographicCamera(-10,10,10,-10,1,100);
  camera.position.z=20;
  camera.updateMatrixWorld();
  const lod=new UnitLod(new THREE.Group());
  const rec={id:1,root:new THREE.Group(),bodyGroup:new THREE.Group(),useSkeletalRig:true,
    displayCenter:new THREE.Vector3(),soldierSlots:[],soldierRigs:[]};
  const view={_unitRecords:new Map([[rec.id,rec]]),camHeight:102,_viewH:720};
  const geometry=new THREE.BoxGeometry(2,2,2);
  geometry.computeBoundingBox();
  function add(x,offset) {
    const root=new THREE.Group(), mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());
    mesh.castShadow=true;
    root.matrixWorld.makeTranslation(x,0,0);
    const data=new Float32Array(32);
    new THREE.Matrix4().toArray(data);
    new THREE.Matrix4().makeTranslation(offset,0,0).toArray(data,16);
    const rig={root,mesh,faction:'orelia',batchPose:{data,version:1},skeleton:{bones:[{},{}]}};
    rec.soldierRigs.push(rig);
    return rig;
  }
  return {lod,rec,view,camera,add};
}

test('color rows stay paired with poses through shadow passes, panning and concealment',async()=>{
  await MeshoptSimplifier.ready;
  const {lod,rec,view,camera,add}=fixture();
  add(30,1);
  add(0,2);
  lod.update(view,camera);
  const batch=lod.batches.get('orelia0'), mesh=batch.mesh;
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceMatrix.array[12],0);
  assert.equal(batch.data[28],2);
  mesh.onBeforeShadow();
  assert.equal(mesh.count,2);
  assert.equal(mesh.instanceMatrix.array[28],30);
  assert.equal(batch.data[60],1);
  mesh.onAfterShadow();
  assert.equal(mesh.count,1);

  camera.position.x=30;
  camera.updateMatrixWorld();
  lod.update(view,camera);
  assert.equal(mesh.count,1);
  assert.equal(mesh.instanceMatrix.array[12],30);
  assert.equal(batch.data[28],1);
  assert.equal(batch.data[60],2);
  rec.soldierRigs[0].root.visible=false;
  lod.update(view,camera);
  assert.equal(mesh.visible,true);
  assert.equal(mesh.count,0);
  mesh.onBeforeShadow();
  assert.equal(mesh.count,1);
  assert.equal(batch.data[28],2);
  mesh.onAfterShadow();
  assert.equal(mesh.count,0);
  rec.root.visible=false;
  lod.update(view,camera);
  assert.equal(mesh.visible,false);
  mesh.onBeforeShadow();
  assert.equal(mesh.count,0);
  mesh.onAfterShadow();
  lod.dispose();
});

test('noncasters skip uploads only when a common plane excludes the whole animated pose',async()=>{
  await MeshoptSimplifier.ready;
  const {lod,view,camera,add}=fixture();
  view.camHeight=300;
  view._viewH=160;
  const rig=add(15,-2);
  rig.mesh.bindMatrix.makeTranslation(-1,0,0);
  rig.root.matrixWorld.makeScale(2,1,1).setPosition(15,0,0);
  lod.update(view,camera);
  const batch=lod.batches.get('orelia2');
  assert.equal(batch.mesh.castShadow,false);
  assert.equal(batch.mesh.count,1);
  const version=batch.palette.version;
  rig.batchPose.data[28]=0;
  rig.batchPose.version++;
  lod.update(view,camera);
  assert.equal(batch.mesh.visible,false);
  assert.equal(batch.palette.version,version);
  // The two boxes lie beyond opposite planes. A blend can still enter view.
  rig.batchPose.data[28]=-20;
  rig.batchPose.version++;
  lod.update(view,camera);
  assert.equal(batch.mesh.count,1);
  assert.equal(batch.data[28],-20);
  rig.batchPose=null;
  rig.skeleton.update=()=>{rig.skeleton.boneMatrices=new Float32Array(32);};
  lod.update(view,camera);
  assert.equal(batch.mesh.count,1,'world-space skeleton fallback');
  lod.dispose();
});

test('both field models satisfy the bind box and convex skin weight assumptions',async()=>{
  globalThis.self??=globalThis;
  globalThis.createImageBitmap??=async()=>({width:1024,height:1024,close(){}});
  const {GLTFLoader}=require('three/addons/loaders/GLTFLoader.js');
  const {extractSoldierRigTemplate}=require('./soldierRig.js');
  for (const faction of ['orelia','severia']) {
    const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/field_'+faction+'.glb'));
    const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
    const {geometry}=extractSoldierRigTemplate(gltf,faction).skinnedMesh;
    const {position,skinWeight}=geometry.attributes;
    const p=new THREE.Vector3(), w=new THREE.Vector4();
    for (let i=0;i<position.count;i++) {
      assert.ok(geometry.boundingBox.containsPoint(p.fromBufferAttribute(position,i)));
      w.fromBufferAttribute(skinWeight,i);
      assert.ok(Math.min(w.x,w.y,w.z,w.w)>=0 && Math.abs(w.x+w.y+w.z+w.w-1)<1e-6);
    }
  }
});
