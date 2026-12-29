const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('./runSimCli.js');
globalThis.self??=globalThis;
globalThis.createImageBitmap??=async()=>({width:1024,height:1024,close(){}});
const {GLTFLoader}=require('three/addons/loaders/GLTFLoader.js');
const {createSoldierRig,updateSoldierRig,extractSoldierRigTemplate,disposeSoldierRig}=require('./soldierRig.js');
const {trackRigMatrices}=require('./rigMatrices.js');

for (const faction of ['orelia','severia']) test(faction+' retained matrices exactly match animated bones, weapons and uniforms',async()=>{
  const {Group}=await import('three');
  const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/field_'+faction+'.glb'));
  const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const template=extractSoldierRigTemplate(gltf,faction);
  for (const role of ['rifle','atgm']) {
    const normal=createSoldierRig(template,faction,role),cached=createSoldierRig(template,faction,role);
    const scene=new Group();
    scene.add(normal.root,cached.root);
    trackRigMatrices(cached);
    assert.ok(cached.releaseMatrices,cached.root.type+' '+cached.mesh.children.length);
    for(let frame=0;frame<90;frame++) {
      const move=frame>=10 && frame<36;
      if(frame===66) scene.rotation.y=.45;
      for(const rig of [normal,cached]){
        if(move) {
          rig.root.position.x+=.03;
          rig.root.rotation.y+=.015;
        }
        updateSoldierRig(rig,{dt:frame===11?0:1/60,camHeight:frame<60?300:40,stance:move?'walk':'idle',
          speed:move?2:0,firing:frame===20,aimYaw:.4,alive:frame<68});
      }
      scene.updateMatrixWorld(true);
      for(const rig of [normal,cached]) rig.skeleton.update();
      assert.deepEqual(cached.skeleton.boneMatrices,normal.skeleton.boneMatrices);
      assert.deepEqual(cached.mesh.bindMatrixInverse.elements,normal.mesh.bindMatrixInverse.elements);
      assert.deepEqual(cached.muzzleAnchor.matrixWorld.elements,normal.muzzleAnchor.matrixWorld.elements);
    }
    for(const rig of [normal,cached]) disposeSoldierRig(rig);
  }
});
