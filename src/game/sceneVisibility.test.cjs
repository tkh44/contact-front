'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { SceneVisibility } = require('./sceneVisibility.js');
const { compileView } = require('./renderView.js');

test('guard bands absorb shake but a pan, zoom or rotation must never hide a newly visible cell',async()=>{
  const {Box3, Vector3, OrthographicCamera, PerspectiveCamera, Frustum, Matrix4}=await import('three');
  const boxes=Array.from({length:151},(_,i)=>new Box3(
    new Vector3(i-75,-1,-1), new Vector3(i-74,1,1)));
  for (const cam of [new OrthographicCamera(-10,10,5,-5,.1,200),new PerspectiveCamera(44,1.7,.1,200)]) {
    const mask=compileView(boxes,1.5);
    for(let i=0;i<80;i++){
      cam.position.set(i<2?i*.5:Math.sin(i/17)*42,0,30);
      cam.rotation.y=i<2?0:Math.sin(i/24)*.4;
      cam.zoom=i<2?1:1+i%5;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const change=mask.update(cam);
      if(i===1)assert.equal(change,false,'no re-upload for a small kick');
      const frustum=new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      boxes.forEach((box,id)=>{
        if(frustum.intersectsBox(box))assert.equal(mask.flags[id],1);
      });
    }
  }
});

test('an orchard keeps live seasonal tints across a pan, layer replacement and scene disposal',async()=>{
  const {Scene,Group,InstancedMesh,BoxGeometry,MeshBasicMaterial,Color,Matrix4,OrthographicCamera}=await import('three');
  const scene=new Scene(), root=new Group();
  const before=scene.onBeforeRender, after=scene.onAfterRender;
  const visibility=new SceneVisibility({scene,exploring:true});
  const mesh=new InstancedMesh(new BoxGeometry(3,3,3,12,12,12),new MeshBasicMaterial(),2);
  mesh.name='orchard-canopy-plum';
  for(let i=0;i<2;i++) {
    mesh.setColorAt(i,new Color(0,1,0));
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(60*i,0,0));
  }
  root.add(mesh);
  visibility.compileWorld(root);
  visibility.replaceProps(new Group());
  mesh.setColorAt(0,new Color(1,0,0));
  mesh.instanceColor.needsUpdate=true;
  for(const x of [60,0]){
    const cam=new OrthographicCamera(-10,10,10,-10,1,100);
    cam.position.set(x,0,20);
    cam.updateMatrixWorld();
    scene.onBeforeRender(null,scene,cam);
    mesh.onBeforeRender();
    assert.deepEqual([...mesh.instanceColor.array],[1,0,0,0,1,0]);
    mesh.onAfterRender();
    scene.onAfterRender(null,scene,cam);
    visibility.replaceProps(null);
  }
  visibility.dispose();
  assert.equal(scene.onBeforeRender,before);
  assert.equal(scene.onAfterRender,after);
});
