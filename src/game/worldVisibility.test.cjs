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
