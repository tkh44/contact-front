process.env.CONTACT_FRONT_MAP = 'laurelgate';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { footprints } = require('./vehicleSuspension.js');

let T;
before(async () => { T = await import('three'); });

function setup(type, surface) {
  const view=Object.create(BattleRenderer.prototype);
  view.camHeight=22;
  view._surfaceY=surface;
  const instances=()=>new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial(),1);
  const rig={ type, model:new T.Group() };
  if(type==='fuel_truck') rig.wheels=Array.from({length:6},()=>new T.Group());
  if(type==='btr'||type==='cavalry') rig.compression={value:new Float32Array(8)};
  const rec={
    id:'v1',isVehicle:true,modelKey:type,visualHullYaw:0,rig,
    root:new T.Group(), bodyGroup:new T.Group(), marker:new T.Object3D(),
    accent:new T.Color(), selRing:instances(), outerSelRing:instances(),
    contactShadow:instances(), kitMaterials:new Set(), soldierSlots:[], unitData:{}
  };
  rec.selRingMat=rec.selRing.material;
  return {view, rec, update:()=>view._updateUnitReadability(rec,0)};
}

function contactError(rec,surface,legacy=false) {
  const {half,axles}=footprints[rec.rig.type];
  const s=rec.bodyGroup.scale.x*rec.rig.model.scale.x;
  const grade=diff=>Math.atan(Math.max(-.2,Math.min(.2,diff/3)));
  const rotation=legacy ? new T.Euler(
    -grade(surface(0,1.5)-surface(0,-1.5)),rec.visualHullYaw,
    grade(surface(1.5,0)-surface(-1.5,0)),'ZXY'
  ) : rec.bodyGroup.rotation;
  let sum=0, count=0;
  for(const x of [-half,half]) for(const z of axles){
    const travel=rec.rig.wheels ? rec.rig.wheels[count].position.y-.593 : rec.rig.compression?.value[count] ?? 0;
    const p=new T.Vector3(x,legacy?0:travel,z).multiplyScalar(s).applyEuler(rotation);
    if(!legacy) p.add(rec.bodyGroup.position);
    sum+=(p.y-surface(p.x,p.z))**2;
    count++;
  }
  return Math.sqrt(sum/count);
}

test('arbitrary hull heading, normalization and camera scale still align with the grade',()=>{
  const surface=(x,z)=>.12*x-.08*z;
  for(const type of Object.keys(footprints)){
    const {view,rec,update}=setup(type,surface);
    for(const yaw of [0,.53,1.57,3.9]){
      rec.visualHullYaw=yaw;
      view.camHeight+=28;
      rec.rig.model.scale.setScalar(.94);
      update();
      assert.ok(contactError(rec,surface)<1e-6,type);
    }
  }
});

test('independent tire travel reduces contact error over a crown with diagonal ruts',t=>{
  const surface=(x,z)=>.016*z*z+.018*x*z;
  for(const type of ['btr','cavalry','fuel_truck']){
    const {rec,update}=setup(type,surface);
    let old=0,now=0;
    for(let i=0;i<32;i++){
      rec.visualHullYaw=i*Math.PI/16;
      update();
      old+=contactError(rec,surface,true);
      now+=contactError(rec,surface);
    }
    t.diagnostic(type+' mean wheel RMS (mm), '+(old*1000/32).toFixed(1)+' to '+(now*1000/32).toFixed(1));
    assert.ok(now<old*.45,type);
  }
});

test('resting APC caches contacts, resamples changed ground, and bounds drop and rebound',()=>{
  let calls=0;
  const {view,rec,update}=setup('btr',()=>{calls++;return 0;});
  update(); update();
  assert.equal(calls,8);
  rec.visualHullYaw=Math.PI/2;
  update();
  assert.equal(calls,16);
  view._simCraterRecords=new Map([[0,{}]]);
  view._craterGround={sample:(x,z)=>x>1 && z>0 ? -5 : 0};
  delete view._surfaceY;
  rec._readCache.hasSlope=false;
  update();
  const travel=rec.rig.compression.value;
  assert.ok(travel.some(v=>Math.abs(v)>.05));
  assert.ok(travel.every(v=>Math.abs(v)<=.125));
  assert.ok(Math.abs(rec.bodyGroup.position.y)<=.33*rec.bodyGroup.scale.x);
  view._surfaceY=()=>0;
  rec._readCache.hasSlope=false;
  update();
  assert.ok(travel.every(v=>v===0));
  assert.equal(rec.bodyGroup.position.y,0);
});

// Uneven shoulders from six Laurel Gate field-camera probes, measured at
// 32 headings. This is nominal wheel-contact error vs the height function,
// not pixel error against the triangulated scene or the tread itself.
test('Laurel Gate embankment sweep improves nominal contact over center gradient',t=>{
  const {getElevationAt:y}=require('./mapData.js');
  let old=0,now=0;
  for(const [x,z] of [[-360,221],[-356.5,-142.5],[-354,130],[-343.5,-186],[-332,-212.5],[-329.5,-113.5]]){
    const surface=(u,v)=>y(x+u,z+v)-y(x,z);
    const {rec,update}=setup('btr',surface);
    rec.rig.model.scale.setScalar(.98575);
    for(let i=0;i<32;i++){
      rec.visualHullYaw=i*Math.PI/16;
      update();
      old+=contactError(rec,surface,true);
      now+=contactError(rec,surface);
    }
  }
  t.diagnostic('192 poses mean wheel RMS (mm), '+(old*1000/192).toFixed(1)+' to '+(now*1000/192).toFixed(1));
  assert.ok(now<old*.65);
});
