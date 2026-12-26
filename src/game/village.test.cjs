const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {villageHouse,dressHouse,dressFlats} = require('./village.js');
const {buildings} = require('./orchardData.js');
const {INITIAL_BUILDINGS} = require('./mapData.js');
const {BattleRenderer} = require('./battleRenderer.js');

test('both maps have fitted two-storey homes with finite surfaces and shared texture slots', async()=>{
  const {Box3,Group,Mesh,MeshStandardMaterial} = await import('three');
  const library=new Group();
  for(const name of ['cast','plaster','brick','wood','glass','roof']){
    const m=new Mesh(undefined,new MeshStandardMaterial());
    m.name='rural_house_'+name;
    library.add(m);
  }
  const styles=new Set();
  const homes=[...buildings,...INITIAL_BUILDINGS].filter(b=>b.kind==='house');
  assert.equal(homes.length,35);
  for(const b of homes){
    const model=villageHouse(b);
    styles.add(model.userData.architecture);
    const bounds=new Box3().setFromObject(model);
    assert.ok(bounds.max.y>=b.height && bounds.max.y<b.height+2);
    assert.ok(bounds.min.x>=-b.width/2-.65 && bounds.max.x<=b.width/2+.65);
    assert.ok(bounds.min.z>=-b.depth/2-.65 && bounds.max.z<=b.depth/2+1.8);
    assert.ok(model.children.length<=6);
    dressHouse(model,library);
    let triangles=0;
    for(const mesh of model.children){
      const src=library.getObjectByName('rural_house_'+mesh.name);
      assert.notEqual(mesh.material,src.material);
      assert.ok(mesh.material.vertexColors && mesh.userData.privateModel);
      const {attributes,index}=mesh.geometry;
      for(const a of Object.values(attributes)) assert.ok(a.array.every(Number.isFinite));
      assert.ok(index.array.every(i=>i<attributes.position.count));
      triangles+=index.count/3;
    }
    assert.ok(triangles>6000 && triangles<18000,b.name);
  }
  assert.equal(styles.size,13);
});

test('opening a house, taking damage and collapsing remove the correct exterior',async()=>{
  const {Group}=await import('three');
  const renderer=Object.assign(Object.create(BattleRenderer.prototype),{
    buildingsGroup:new Group(),destructibleGroup:new Group(),_hoverWorld:{},_buildingRecords:new Map(),
    _forestRecords:new Map(),_loadGltf:()=>Promise.reject(new Error('offline')),playerFaction:'orelia'
  });
  const b={...buildings.find(b=>b.id==='bldg_bakery'),state:'intact'};
  renderer._createBuildingRecord(b);
  const rec=renderer._buildingRecords.get(b.id);
  assert.equal(rec.variants.intact.userData.architecture,'baker');
  for(const [state,occupied,visible] of [['intact',true,'cutaway2'],['intact',false,'intact'],
    ['cutaway2',false,'intact'],['cutaway2',true,'cutaway2'],['rubbled',false,'rubbled']]){
    b.state=state;
    renderer._syncBuildingsAndForests({buildings:[b],units:occupied?[{alive:true,faction:'orelia',garrisonBuildingId:b.id}]:[]});
    assert.equal(rec.activeVariant,visible);
    assert.equal(rec.variants.intact.visible,visible==='intact');
    assert.equal(rec.rubbleApron.visible,state==='rubbled');
  }
});

test('apartment adds one middle floor only to intact four-storey blocks',async()=>{
  const {Group}=await import('three');
  for (const variant of ['intact','cutaway2','rubbled']){
    const block=new Group();
    for(const name of ['floor_1','floor_2','floor_3','Utilities','Roof_kit']) {
      const section=new Group();
      section.name=name;
      block.add(section);
    }
    dressFlats(block,{id:'bldg_apt_sq_west',stories:4},variant);
    assert.equal(block.children.filter(o=>o.name.includes('floor_')).length,variant==='intact'?4:3);
    assert.equal(block.getObjectByName('Roof_kit').position.y,variant==='intact'?2.4:0);
  }
});
