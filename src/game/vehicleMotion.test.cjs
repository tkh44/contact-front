const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');
const { rigVehicle, fireGun, moveVehicle, vehicleDust } = require('./vehicleMotion.js');
const { fitVehicleStores } = require('./worldModels.js');

// Read the actual POSITION accessor without loading image textures in Node.
function modelParts(type,faction) {
  const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models',type+'_'+faction+'.glb'));
  const size=data.readUInt32LE(12);
  const gltf=JSON.parse(data.subarray(20,20+size));
  return name => {
    const node=gltf.nodes.find(n=>n.name===name);
    const primitive=gltf.meshes[node.mesh].primitives[0];
    const attr=gltf.accessors[primitive.attributes.POSITION];
    const view=gltf.bufferViews[attr.bufferView];
    const offset=28+size+data.byteOffset+(view.byteOffset||0)+(attr.byteOffset||0);
    return new Float32Array(data.buffer,offset,attr.count*3);
  };
}

test('all eight vehicle GLBs have usable wheel stations, attachments and independently recoiling guns',async()=>{
  const THREE=await import('three');
  const kitCache=new Map();
  for (const type of ['tank','ifv','btr','cavalry']) for (const faction of ['orelia','severia']) {
    const get=modelParts(type,faction);
    const model=new THREE.Group();
    const turret=new THREE.Group();
    turret.name='Turret';
    model.add(turret);
    function part(name,parent) {
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(get(name),3));
      const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial());
      mesh.name=name;
      parent.add(mesh);
      return mesh;
    }
    const wheels=part(type==='cavalry'?'Wheels_4x4':type==='btr'?'Wheels_8x8':'Running_Gear',model);
    part(type==='cavalry'?'Heavy_MG':type==='tank'?'Cannon_125mm':'Autocannon_30mm',turret);
    const rig=rigVehicle(model,type);
    const pivots=wheels.geometry.getAttribute('aWheel');
    const centers=new Set();
    for(let i=0;i<pivots.count;i++) if(pivots.getZ(i)>0) centers.add(pivots.getY(i));
    assert.equal(centers.size,type==='cavalry'?2:type==='btr'?4:8);
    if (type==='cavalry') {
      for(let i=0;i<3;i++) assert.ok(get('Passenger_'+i).every(Number.isFinite));
    } else {
      assert.ok(fitVehicleStores(kitCache,model,type,faction,false).geometry.attributes.position.array.every(Number.isFinite));
      assert.equal(model.getObjectByName('Field_stores').parent,type==='tank'?turret:model);
    }
    assert.ok(fireGun(rig).z>(type==='cavalry'?1:3));
    moveVehicle(rig,{x:0,z:0},0,.04,1);
    assert.ok(rig.gun.position.z<0);
    moveVehicle(rig,{x:0,z:1},0,.08,1);
    assert.equal(rig.travel.value,1);
    const held=rig.gun.position.z;
    moveVehicle(rig,{x:0,z:1},0,0,1);
    assert.equal(rig.gun.position.z,held);
    moveVehicle(rig,{x:0,z:0},0,.6,1);
    assert.equal(rig.travel.value,0);
    assert.equal(rig.gun.position.z,0);
  }
});

test('wake stays in a fixed pool, clears on reset, respects terrain, and freezes on pause',async()=>{
  const THREE=await import('three');
  const parent=new THREE.Group();
  const dust=vehicleDust(parent,6);
  const p=new THREE.Vector3(2,0,4);
  for (const t of ['ford','water','bridge']) dust.add(p,0,1,t,1);
  dust.update(.1);
  assert.equal(dust.mesh.count,0);
  for(let i=0;i<9;i++) dust.add(p,0,1,'field',1);
  dust.update(.05);
  assert.equal(dust.mesh.count,6);
  const matrix=dust.mesh.instanceMatrix.array.slice();
  dust.update(0);
  assert.deepEqual(dust.mesh.instanceMatrix.array,matrix);
  dust.update(2);
  assert.equal(dust.mesh.count,0);
  dust.add(p,0,-1,'asphalt',1);
  dust.update(.1);
  assert.ok(dust.mesh.instanceMatrix.array[14]>p.z);
  dust.clear();
  assert.equal(dust.mesh.count,0);
  dust.dispose();
  assert.equal(parent.children.length,0);
});

test('Severian skirts stay on the hull and recon optics clear the turning barrel',()=>{
  const THREE=require('three');
  const {fitSpecialistKit}=require('./worldModels.js');
  const cache=new Map();
  for(const side of ['orelia','severia']){
    const model=new THREE.Group(), turret=new THREE.Group();
    turret.name='Turret';
    model.add(turret);
    const kit=fitVehicleStores(cache,model,'tank',side,false);
    kit.geometry.computeBoundingBox();
    assert.ok(kit.geometry.boundingBox.max.z < -1,'only basket loads rotate');
    if(side==='severia')assert.equal(model.getObjectByName('Side_skirts').parent,model);
    const scout=new THREE.Group(),station=new THREE.Group(),pods=new THREE.Group();
    station.name='Turret';pods.name='ATGM_Pods';station.add(pods);scout.add(station);
    fitVehicleStores(cache,scout,'btr',side,true);
    fitSpecialistKit(cache,scout,'recon',null,side);
    assert.equal(pods.visible,false);
    const vertices=scout.getObjectByName('kit_recon').geometry.attributes.position;
    for(let i=0;i<vertices.count;i++) {
      if(vertices.getY(i)<2.24 || vertices.getY(i)>2.56)continue;
      assert.ok(Math.hypot(vertices.getX(i),vertices.getZ(i)-.25)>station.scale.z*3.15);
    }
  }
});

test('real commander gun pivots at the roof without moving optics or triggering 125 mm recoil',async()=>{
  const THREE=await import('three');
  const {trainRoof}=require('./vehicleMotion.js');
  for (const side of ['orelia','severia']) {
    const model=new THREE.Group(),turret=new THREE.Group();
    model.add(turret);
    const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/tank_'+side+'.glb'));
    const size=data.readUInt32LE(12),gltf=JSON.parse(data.subarray(20,20+size));
    const node=gltf.nodes.find(n=>n.name==='Turret_Weapons_Optics');
    const prim=gltf.meshes[node.mesh].primitives[0];
    const index=gltf.accessors[prim.indices];
    const offset=28+size+data.byteOffset+(gltf.bufferViews[index.bufferView].byteOffset||0)+(index.byteOffset||0);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(modelParts('tank',side)(node.name),3));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(data.buffer,offset,index.count),1));
    const optics=new THREE.Mesh(geo);
    optics.name=node.name;
    turret.position.fromArray(gltf.nodes.find(n=>n.name==='Turret').translation);
    turret.add(optics);
    const rig=rigVehicle(model,'tank');
    assert.ok(rig.roof);
    const station=rig.roof.children[0].geometry;
    assert.ok(station.index.count>3000);
    assert.equal(geo.index.count,station.index.count+optics.geometry.index.count);
    const front=trainRoof(rig,0,0,true);
    assert.ok(front.distanceTo(new THREE.Vector3(-.589,2.699,1.614))<.001);
    turret.rotation.y=.71;
    const left=trainRoof(rig,-Math.PI/2,.71,true);
    const base=rig.roof.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(left.x-base.x+1.532)<.001 && Math.abs(left.z-base.z)<.001);
    assert.equal(rig.recoil,0);
    assert.equal(optics.rotation.y,0);
  }
});
