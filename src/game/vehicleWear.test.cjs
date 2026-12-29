const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { syncWear, ventEngine } = require('./vehicleWear.js');

async function fixture(type='tank') {
  const THREE=await import('three');
  const model=new THREE.Group();
  const material=new THREE.MeshStandardMaterial();
  material.userData.clonedForInstance=true;
  material.onBeforeCompile=shader=>{shader.uniforms.suspension={value:1};};
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(),material);
  mesh.name='Running_Gear';
  model.add(mesh);
  const store=new THREE.Mesh(mesh.geometry,new THREE.MeshStandardMaterial());
  store.name='Hull_Details';
  model.add(store);
  return {model,type,material,store};
}

test('component damage composes with the wheel shader and never edits shared stores or another vehicle', async()=>{
  const rig=await fixture(), other=await fixture();
  const version=rig.material.version;
  const storeVersion=rig.store.material.version;
  syncWear(rig,{damagedComponent:'crew'});
  assert.equal(rig.wear,undefined);
  syncWear(rig,{damagedComponent:'engine',otherFaults:['traverse','smoke']});
  assert.equal(rig.material.version,version+1);
  assert.equal(rig.store.material.version,storeVersion);
  assert.notEqual(rig.material.customProgramCacheKey(),other.material.customProgramCacheKey());
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>',uniforms:{}};
  rig.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.suspension.value,1);
  assert.equal(shader.uniforms.uMarks.value.x,1);
  assert.ok(rig.wear.turret.value.z && rig.wear.turret.value.w);
  syncWear(rig,{immobilized:true});
  assert.ok(shader.uniforms.uMarks.value.y);
  assert.equal(shader.uniforms.uMarks.value.x,0);
  assert.equal(rig.wear.turret.value.length(),0);
  syncWear(rig,null);
  assert.equal(shader.uniforms.uMarks.value.length(),0);
  assert.equal(rig.material.version,version+1);
  assert.equal(other.wear,undefined);
});

test('oil puffs follow the bay on moving hulls, pause with time and cease on repair or destruction',async()=>{
  for(const type of ['tank','btr','ifv','cavalry']){
    const rig=await fixture(type),seen=[];
    const air={engineSmoke:p=>seen.push(p.clone())};
    syncWear(rig,{damagedComponent:'tracks',otherFaults:['engine']});
    ventEngine(rig,0,air);
    assert.equal(seen.length,0);
    ventEngine(rig,.03,air);
    rig.model.position.x+=8;
    ventEngine(rig,.01,air);
    ventEngine(rig,.32,air);
    syncWear(rig,{damagedComponent:'tracks'});
    ventEngine(rig,.33,air);
    syncWear(rig,null);
    ventEngine(rig,.33,air);
    assert.equal(seen.length,2);
    assert.ok(Math.abs(seen[1].x-seen[0].x-8)<1e-9);
  }
});
