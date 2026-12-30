const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('./runSimCli.js');
globalThis.self??=globalThis;
globalThis.createImageBitmap??=async()=>({width:1024,height:1024,close(){}});
const {GLTFLoader}=require('three/addons/loaders/GLTFLoader.js');
const {createSoldierRig,updateSoldierRig,extractSoldierRigTemplate,disposeSoldierRig}=require('./soldierRig.js');
const {aidStation,arrivalRate,settleCover}=require('./unitLife.js');

test('buddy aid moves the helper to the patient, with no change to simulation coordinates',()=>{
  const u={id:'u',alive:true,x:0,z:0,soldiers:[
    {alive:true,worldX:0,worldZ:0},{alive:true,injured:true,worldX:4,worldZ:0}],
    aid:{patient:1,helper:0}};
  const copy=structuredClone(u);
  const a=aidStation(u);
  assert.equal(a.helper,0);
  assert.equal(a.yaw,Math.PI/2);
  assert.ok(a.x>3 && a.x<3.1);
  assert.deepEqual(u,copy);
  const medic={id:'m',alive:true,x:0,z:0,soldiers:[u.soldiers[0]],medicTargetId:'u'};
  u.aid.helperUnitId='m';
  const rec={root:{visible:false},unitData:u};
  const records=new Map([['u',rec]]);
  assert.equal(aidStation(medic,records),null);
  rec.root.visible=true;
  assert.deepEqual(aidStation(medic,records),a);
  assert.equal(aidStation(u),null);
  medic.garrisonBuildingId='g';
  assert.equal(aidStation(medic,records),null);
});

test('last step brakes near cover, then leans out only on a shot and returns',()=>{
  assert.equal(arrivalRate(4,4.1),4.1);
  assert.ok(arrivalRate(.2,4.1)<2 && arrivalRate(.001,4.1)>1);
  const m={};
  for(let i=0;i<30;i++)settleCover(m,1/60,true,1);
  assert.ok(m.coverLean>.16);
  m.aimHold=.6;
  for(let i=0;i<30;i++)settleCover(m,1/60,true,0);
  assert.ok(m.coverLean<-.07);
  for(let i=0;i<30;i++)settleCover(m,1/60,false,0);
  assert.ok(Math.abs(m.coverLean)<.001);
});

for(const side of ['orelia','severia']) test(side+' field rig treats and recovers, pause preserves pose and contact interrupts aid',async t=>{
  const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/field_'+side+'.glb'));
  const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const rig=createSoldierRig(extractSoldierRigTemplate(gltf,side),side);
  t.after(()=>disposeSoldierRig(rig));
  const update=options=>updateSoldierRig(rig,{dt:1/60,camHeight:15,stance:'crouch',...options});
  for(let i=0;i<48;i++)update({aiding:true});
  assert.ok(rig._aidWeight>.98 && rig.weaponHolder.position.y<-.12);
  const snapshot=()=>rig.skeleton.bones.map(b=>b.quaternion.toArray());
  const held=snapshot();
  update({dt:0,aiding:true});
  assert.deepEqual(snapshot(),held);
  for(let i=0;i<15;i++)update({aiding:true});
  assert.notDeepEqual(snapshot(),held);
  update({firing:true,braced:true});
  assert.equal(rig._aidWeight,0);
  assert.ok(rig._recoilTimer>0);
  for(let i=0;i<50;i++)update({receivingAid:true,pinned:true});
  assert.ok(rig._patientWeight>.98);
  for(let i=0;i<60;i++)update({speed:1,stance:'walk'});
  assert.equal(rig._patientWeight,0);
  assert.ok(snapshot().flat().every(Number.isFinite));
});
