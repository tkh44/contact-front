const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');
const { MODEL_LIBRARY, GLB_MODELS, MODEL_KITS, findModels, getModel } = require('./modelLibrary.js');
const root = path.resolve(__dirname, '../..');

test('the model inventory accounts for every shipped GLB exactly once', () => {
  const dir = path.join(root,'assets/models');
  const disk = fs.readdirSync(dir,{recursive:true}).filter(file=>/\.glb$/i.test(file)).sort();
  assert.deepEqual(GLB_MODELS.map(m=>path.relative(dir,path.resolve(root,m.url))).sort(),disk);
  assert.equal(new Set(MODEL_LIBRARY.map(m=>m.id)).size,MODEL_LIBRARY.length);
  for (const entry of MODEL_LIBRARY) {
    assert.ok(Object.isFrozen(entry));
    assert.equal(getModel(entry.id),entry);
    for (const key of ['name','category','materials','notes','rig']) assert.ok(entry[key]?.trim(),entry.id+' '+key);
    assert.ok(['studio','runtime','archive','template'].includes(entry.usage));
    if (entry.source) assert.ok(fs.existsSync(path.join(root,entry.source)),entry.source);
    if (entry.kind==='glb') assert.equal(entry.url,'./assets/models/'+entry.id+'.glb');
  }
});

test('catalog searches combine variants, use, faction and words without modifying the catalog',()=>{
  assert.deepEqual(findModels({kind:'glb',category:'Vehicles',faction:'severia',query:'wheel carrier'})
    .map(m=>m.id),['btr_severia']);
  assert.deepEqual(findModels({usage:'studio',query:'sprint ORELIA'}).map(m=>m.id),['infantry_sprint_orelia']);
  assert.ok(findModels({kind:'kit',query:'west prong'}).includes(getModel('gristmill')));
  assert.equal(getModel('missing'),null);
  assert.equal(findModels().length,MODEL_LIBRARY.length);
});

// Read only the GLB JSON chunk. Inspect both factions without loading textures or WebGL.
function metadata(entry) {
  const fd=fs.openSync(path.resolve(root,entry.url),'r');
  try {
    const header=Buffer.alloc(20);
    fs.readSync(fd,header);
    assert.equal(header.toString('ascii',0,4),'glTF',entry.id);
    assert.equal(header.toString('ascii',16,20),'JSON');
    const data=Buffer.alloc(header.readUInt32LE(12));
    fs.readSync(fd,data);
    return JSON.parse(data.toString());
  } finally { fs.closeSync(fd); }
}
test('the live files retain their named pivots, rig clips, material slots and walkable decks',()=>{
  const {SKELETAL_CLIP_NAMES}=require('./soldierRig.js');
  for (const entry of GLB_MODELS) {
    const gltf=metadata(entry), names=new Set(gltf.nodes.map(n=>n.name));
    assert.ok(gltf.meshes.length && gltf.materials.length,entry.id);
    if (entry.category==='Vehicles') {
      const [gear,gun]={
        tank:['Running_Gear','Cannon_125mm'],ifv:['Running_Gear','Autocannon_30mm'],
        cavalry:['Wheels_4x4','Heavy_MG'],btr:['Wheels_8x8','Autocannon_30mm']
      }[entry.id.split('_')[0]];
      for (const node of ['Turret',gear,gun]) assert.ok(names.has(node),entry.id+' '+node);
    }
    if (entry.id.startsWith('field_')) {
      assert.ok(names.has('rig_soldier') && names.has('weapon_mount'));
      assert.deepEqual(new Set(gltf.animations.map(a=>a.name)),new Set(SKELETAL_CLIP_NAMES));
      assert.ok(gltf.skins[0].joints.length);
    }
    if (entry.id==='bridge' || entry.id==='stone_arch_bridge') assert.ok(names.has('bridge-deck'));
    if (entry.id==='rural_house') {
      for(const slot of ['cast','brick','glass','plaster','roof','wood']) assert.ok(names.has('rural_house_'+slot));
    }
  }
});

test('template references are live and each advertised isolated sample has finite geometry',async()=>{
  const { Box3 }=await import('three');
  const { modelSample }=require('./modelSamples.js');
  for(const entry of MODEL_KITS) {
    const module=require(path.resolve(root,entry.source));
    assert.equal(typeof module[entry.factory],'function',entry.id);
    const model=modelSample(entry.id);
    if(!entry.preview) {
      assert.equal(model,null,entry.id);
      continue;
    }
    assert.ok(model?.isObject3D,entry.id);
    const box=new Box3().setFromObject(model);
    assert.ok(!box.isEmpty() && [...box.min,...box.max].every(Number.isFinite),entry.id);
    model.traverse(node=>{
      if(node.geometry) assert.ok(node.geometry.attributes.position.array.every(Number.isFinite),entry.id);
    });
  }
  assert.equal(modelSample('missing'),null);
});

test('specialist equipment keeps distinct profiles within the original draw budgets',async()=>{
  const { Box3, Vector3 }=await import('three');
  const { modelSample }=require('./modelSamples.js');
  function profile(id,drawBudget) {
    const root=modelSample(id);
    let draws=0;
    const box=new Box3();
    root.traverseVisible(node=>{
      if (!node.isMesh) return;
      node.updateWorldMatrix(true,false);
      box.expandByObject(node);
      assert.ok(node.geometry.attributes.color.array.every(Number.isFinite),id);
      draws++;
    });
    assert.equal(draws,drawBudget,id);
    return box.getSize(new Vector3());
  }
  const light=profile('mortar_light',3),medium=profile('mortar_medium',3);
  assert.ok(medium.x>light.x+.15 && medium.y>light.y+.2);
  assert.ok(profile('weapon_stand',1).x>.34);
  const radio=profile('pack_radio',1), drone=profile('pack_drone',1), ammo=profile('pack_ammo',1);
  assert.ok(radio.y>drone.y && drone.z>ammo.z);
});

test('an empty mortar section retains its stance and useful silhouette without stores',async()=>{
  const {Box3,Vector3}=await import('three');
  const {makeCrewWeapon}=require('./crewWeaponModels.js');
  for(const faction of ['orelia','severia']){
    const [light,medium]=['mortar_light','mortar_medium'].map(variant=>{
      const {mount,stores,tube}=makeCrewWeapon({faction,variant,crewWeapon:'mortar'});
      stores.visible=false;
      const size=new Box3().setFromObject(mount).getSize(new Vector3());
      return {width:size.x,angle:tube.rotation.x};
    });
    assert.ok(medium.width>light.width*1.6,faction+' leg spread');
    assert.ok(medium.angle>light.angle+.15,faction+' bore profile');
  }
});
