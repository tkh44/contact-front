'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { worldVisibility } = require('./worldVisibility.js');

test('static cells retain offscreen casters and pair each submitted instance with its original tint', async()=>{
  const {Group,BoxGeometry,InstancedMesh,MeshBasicMaterial,Matrix4,OrthographicCamera,Color}=await import('three');
  const root=new Group();
  root.position.set(10,0,0);
  const mesh=new InstancedMesh(new BoxGeometry(10,1,1,9,9,9),new MeshBasicMaterial(),4);
  root.add(mesh);
  const xs=[-120,120,122,2];
  xs.forEach((x,i)=>{
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(x,0,0));
    mesh.setColorAt(i,new Color(i,0,0));
  });
  const update=worldVisibility(root);
  const cam=new OrthographicCamera(-8,8,8,-8,1,200);
  function check(x,expected){
    cam.position.set(x,0,20);
    cam.updateMatrixWorld();
    update(cam);
    const version=mesh.instanceMatrix.version;
    update(cam);
    assert.equal(mesh.instanceMatrix.version,version,'stable views do not rewrite the GPU buffer');
    const ids=()=>Array.from({length:mesh.count},(_,i)=>{
      const id=mesh.instanceColor.array[3*i];
      assert.equal(mesh.instanceMatrix.array[16*i+12],xs[id]);
      return id;
    });
    assert.deepEqual(ids().sort(),[0,1,2,3]);
    mesh.onBeforeRender();
    assert.deepEqual(ids(),expected);
    mesh.onAfterRender();
    assert.equal(mesh.count,4);
  }
  check(132,[1,2]);
  check(-110,[0]);
  check(200,[]);
  check(24,[3]); // the edge is visible while the transformed centre is not
  cam.zoom=.03;
  cam.updateProjectionMatrix();
  check(0,[0,1,2,3]);
});

test('geometry with per-instance shader attributes is never independently reordered', async()=>{
  const {Group,BoxGeometry,InstancedMesh,InstancedBufferAttribute,MeshBasicMaterial}=await import('three');
  const root=new Group(),geo=new BoxGeometry(8,1,1,9,9,9);
  const mesh=new InstancedMesh(geo,new MeshBasicMaterial(),32);
  root.add(mesh);
  geo.setAttribute('phase',new InstancedBufferAttribute(new Float32Array(32),1));
  const initial=mesh.onBeforeRender;
  worldVisibility(root);
  assert.equal(mesh.onBeforeRender,initial);
});

test('frozen vegetation sectors share one draw without restoring cleared river slots',async()=>{
  const {Group,BoxGeometry,InstancedMesh,MeshLambertMaterial,Matrix4,OrthographicCamera,Color}=await import('three');
  const root=new Group(), geometry=new BoxGeometry(1,1,1,8,8,8), material=new MeshLambertMaterial();
  root.position.x=10;
  const make=(name,x)=>{
    const mesh=new InstancedMesh(geometry,material,2);
    mesh.name=name;
    mesh.matrixAutoUpdate=false;
    mesh.castShadow=name==='field-margin';
    mesh.receiveShadow=true;
    mesh.setMatrixAt(0,new Matrix4().makeTranslation(x,0,0));
    mesh.setColorAt(0,new Color(x/128,1,1));
    mesh.setMatrixAt(1,new Matrix4().makeTranslation(0,0,0));
    mesh.setColorAt(1,new Color(0,0,0));
    mesh.count=1;
    root.add(mesh);
    return mesh;
  };
  const kinds=['field-margin','understory','verge-grass','river-gravel'];
  for (const name of kinds) {
    make(name,24);
    make(name,120);
  }
  const update=worldVisibility(root);
  assert.equal(root.children.length,4);
  const cam=new OrthographicCamera(-5,5,5,-5,1,250);
  for (const x of [120,24,120]) {
    cam.position.set(x+10,0,20);
    cam.updateMatrixWorld();
    update(cam);
    for(const mesh of root.children) {
      assert.equal(mesh.material,material);
      assert.equal(mesh.geometry,geometry);
      assert.equal(mesh.castShadow,mesh.name==='field-margin');
      assert.ok(mesh.receiveShadow);
      assert.equal(mesh.count,2);
      mesh.onBeforeRender();
      assert.equal(mesh.count,1);
      assert.equal(mesh.instanceMatrix.array[12],x);
      assert.equal(mesh.instanceColor.array[0],x/128);
      mesh.onAfterRender();
      assert.equal(mesh.count,2);
      assert.equal(mesh.instanceMatrix.array[28],144-x);
      assert.equal(mesh.instanceColor.array[3],(144-x)/128);
      assert.deepEqual(mesh.instanceMatrix.updateRanges,mesh.castShadow ? [] : [{start:0,count:16}]);
      assert.deepEqual(mesh.instanceColor.updateRanges,mesh.castShadow ? [] : [{start:0,count:3}]);
    }
  }
});

test('mismatched, dynamic and custom vegetation draws keep their own state',async()=>{
  const {Group,BoxGeometry,InstancedMesh,MeshLambertMaterial,Color}=await import('three');
  const root=new Group(), geo=new BoxGeometry(), material=new MeshLambertMaterial();
  for(const variant of [
    ()=>{}, m=>m.matrixAutoUpdate=true, m=>m.geometry=geo.clone(), m=>m.material=material.clone(),
    m=>m.visible=false, m=>m.layers.set(2), m=>m.castShadow=true, m=>m.receiveShadow=true,
    m=>m.onBeforeShadow=()=>{}, m=>m.onBeforeRender=()=>{}, m=>m.name='understory-leaves',
    m=>m.add(new Group()), m=>m.matrix.makeTranslation(1,0,0)
  ]) {
    const mesh=new InstancedMesh(geo,material,1);
    mesh.name='understory';
    mesh.matrixAutoUpdate=false;
    mesh.setColorAt(0,new Color(1,1,1));
    variant(mesh);
    root.add(mesh);
  }
  const before=[...root.children];
  worldVisibility(root);
  assert.deepEqual(root.children,before);
});
