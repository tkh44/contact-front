const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const THREE = require('three');
const map = require('./mapData.js');
const { createWoodlandKit, buildWorldDressing } = require('./worldModels.js');
const { addSettlement } = require('./settlement.js');
const { bridgeWings, abutmentStone, nearTowpath } = require('./siverskTown.js');

test('Siversk wing walls join the piers below deck level and clear the moving lanes', () => {
  const span = map.BRIDGE_BOUNDS;
  const banks = new Set();
  const transform = new THREE.Object3D();
  bridgeWings((x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0) => {
    transform.rotation.set(pitch,yaw,roll,'YXZ');
    transform.position.set(x,y,z);
    transform.updateMatrix();
    const extent = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(),new THREE.Vector3(w,h,d));
    extent.applyMatrix4(transform.matrix);
    if (extent.max.y <= span.deckY) return;
    assert.ok(extent.min.x > span.maxX || extent.max.x < span.minX);
    banks.add(Math.sign(x)+','+Math.sign(z));
  },()=>.5);
  assert.equal(banks.size,4);
  for (const side of [-1,1]) for(const bank of [-1,1]) {
    const stones = [];
    abutmentStone(map,stones,side,bank);
    assert.ok(stones.length>70 && stones.length<=140);
    for (const {x,y,z,scale} of stones) {
      assert.equal(y,map.getGroundElevationAt(x,z));
      assert.ok(x*side-scale>span.maxX && z*bank>0);
    }
  }
});

test('Siversk riverfront trees leave road surfaces clear and register with canopy fading', () => {
  const group=new THREE.Group(), kit=createWoodlandKit();
  const screens=addSettlement(THREE,group,map,kit,buildWorldDressing(kit,group));
  const trees=screens.filter(s=>s.canopyMeshes[0].name.startsWith('orchard-canopy')).flatMap(s=>s.trees);
  const riverside = trees.filter(t=>Math.abs(t.z)<69);
  assert.ok(riverside.length>12);
  for (const {x,z} of riverside) {
    assert.ok(!nearTowpath(x,z,1.1));
    assert.ok(Math.abs(x)>=21);
  }
  for(const {x,z,w} of trees) for (const {x1,z1,x2,z2,halfWidth} of map.ROAD_SEGMENTS) {
    const dx=x2-x1, dz=z2-z1;
    const t=Math.max(0,Math.min(1,((x-x1)*dx+(z-z1)*dz)/(dx*dx+dz*dz)));
    assert.ok(Math.hypot(x-x1-t*dx,z-z1-t*dz)>halfWidth+w*kit.birch.radius);
  }
});

test('Siversk corner rails leave the whole paved route free of raised geometry', () => {
  const { cornerRails } = require('./siverskTown.js');
  const { nearRoad } = require('./yardArt.js');
  const transform = new THREE.Object3D();
  let count=0;
  cornerRails(map,(x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0)=>{
    transform.rotation.set(pitch,yaw,roll,'YXZ');
    transform.position.set(x,y,z);
    transform.updateMatrix();
    const bounds=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(),new THREE.Vector3(w,h,d));
    bounds.applyMatrix4(transform.matrix);
    const size=bounds.getSize(new THREE.Vector3());
    assert.equal(nearRoad(map,x,z,size.x/2,size.z/2,.1),false);
    count++;
  },()=>true);
  assert.ok(count>100 && count<300);
});

test('Siversk strand vegetation and loose stone stay on the bank and away from crossing points', () => {
  const { strandMargins } = require('./siverskTown.js');
  const stones=[], reeds=[];
  for (const bank of [-1,1]) for (const side of [-1,1]) {
    strandMargins(map,bank,side,stones,reeds,()=>true);
  }
  assert.ok(reeds.length>100 && stones.length>100);
  assert.ok(stones.length+reeds.length<2000);
  for (const {x,y,z,scale} of [...stones,...reeds]) {
    assert.ok(Math.abs(x)>22 && Math.abs(x)<160);
    assert.ok(y+scale*.27>=.06);
    assert.equal(y,map.getGroundElevationAt(x,z));
  }
});
