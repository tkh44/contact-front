const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {buildings:laurel}=require('./laurelGateData.js');
const {buildings:axle}=require('./axleData.js');
const {BattleRenderer}=require('./battleRenderer.js');
const {villageHouse}=require('./village.js');
const {masonryDebris}=require('./buildingInterior.js');
const {ruinProfile}=require('./ruinKits.js');

function surfaces(model) {
  let tris=0;
  model.traverse(mesh=>{
    if(!mesh.isMesh) return;
    for(const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    tris+=mesh.geometry.index.count/3;
  });
  return tris;
}

test('Parkway lodgings keep the simulation storey count and use the shared cottage library through every transition',async()=>{
  const {Group,Box3}=await import('three');
  const urls=[];
  const renderer=Object.assign(Object.create(BattleRenderer.prototype),{
    buildingsGroup:new Group(),destructibleGroup:new Group(),_hoverWorld:{},_buildingRecords:new Map(),
    _forestRecords:new Map(),_loadGltf:url=>{urls.push(url);return Promise.reject(new Error('offline'))},
    playerFaction:'orelia'
  });
  const lodging=laurel.filter(b=>b.style==='motel');
  assert.equal(lodging.length,4);
  for(const b of lodging){
    renderer._createBuildingRecord(b);
    const rec=renderer._buildingRecords.get(b.id), ext=rec.variants.intact;
    assert.equal(ext.userData.storeys,b.stories);
    assert.ok(ext.children.length<=6 && surfaces(ext)<10000);
    const box=new Box3().setFromObject(ext);
    assert.ok(box.max.y<=b.height+.7 && box.max.y>=b.height-.7);
    assert.ok(box.max.x<=b.width/2+.27 && box.min.x>=-b.width/2-.27);
    assert.ok(box.max.z<=b.depth/2+.75 && box.min.z>=-b.depth/2-.75);
    for(const [state,occupied,variant] of [['intact',true,'cutaway2'],['intact',false,'intact'],
      ['cutaway2',false,'cutaway2'],['rubbled',false,'rubbled']]){
      renderer._syncBuildingsAndForests({buildings:[{...b,state}],units:occupied?[{alive:true,faction:'orelia',garrisonBuildingId:b.id}]:[]});
      assert.equal(rec.activeVariant,variant);
      assert.equal(rec.variants[variant].visible,true);
      assert.equal(rec.rubbleApron.visible,state==='rubbled');
      assert.equal(!!rec.damage?.visible,state==='cutaway2');
    }
  }
  assert.equal(urls.length,4);
  assert.ok(urls.every(url=>url.endsWith('/rural_house.glb')));
  for(const b of laurel.filter(b=>b.kind==='house')) assert.ok(surfaces(villageHouse(b))<18000);
});

test('eight Broken Axle ruins have unique, repeatable, low profiles in one mesh each',async()=>{
  const {Box3}=await import('three');
  const plots=axle.filter(b=>b.state==='rubbled');
  assert.equal(plots.length,8);
  assert.equal(new Set(plots.map(ruinProfile)).size,8);
  for(const b of plots){
    assert.ok(ruinProfile(b));
    const ruin=masonryDebris(b,true);
    assert.ok(ruin.isMesh && !ruin.children.length && surfaces(ruin)<6000);
    const box=new Box3().setFromObject(ruin);
    assert.ok(box.max.y<1.7 && box.min.y<=0);
    assert.ok(box.max.x<=b.width/2+.35 && box.min.x>=-b.width/2-.35);
    assert.ok(box.max.z<=b.depth/2+.35 && box.min.z>=-b.depth/2-.35);
    assert.deepEqual(ruin.geometry.attributes.position.array,masonryDebris(b,true).geometry.attributes.position.array);
  }
});
