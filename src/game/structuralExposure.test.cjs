const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {BattleRenderer}=require('./battleRenderer.js');
const {INITIAL_BUILDINGS}=require('./mapData.js');

test('bombed cottages expose rooms and leave two pieces of their roof on the actual spoil bed',async()=>{
  const {Group}=await import('three');
  const houses=INITIAL_BUILDINGS.filter(b=>b.kind==='house'&&b.state!=='rubbled');
  assert.ok(houses.length);
  for (const source of houses) {
    const b={...source};
    const view=Object.assign(Object.create(BattleRenderer.prototype),{
      buildingsGroup:new Group(),destructibleGroup:new Group(),_hoverWorld:{},_buildingRecords:new Map(),
      _forestRecords:new Map(),_loadGltf:()=>Promise.reject(new Error('offline')),playerFaction:'orelia'
    });
    view._createBuildingRecord(b);
    const rec=view._buildingRecords.get(b.id);
    const sync=f=>{
      b.hp=b.maxHp*f;
      view._syncBuildingsAndForests({buildings:[b],units:[],battlefieldVersion:2});
    };
    sync(.29);
    assert.ok(rec.variants.intact.visible && rec.variants.cutaway2.visible);
    sync(0);
    const ruin=rec.variants.rubbled.children[0];
    assert.ok(ruin.userData.roofTriangles>0 && ruin.userData.roofTriangles<1110,b.name);
    assert.ok(ruin.geometry.attributes.position.array.every(Number.isFinite));
    sync(1);
    assert.ok(!rec.variants.cutaway2.visible && rec.variants.intact.visible);
    sync(0);
    assert.equal(rec.variants.rubbled.children[0],ruin);
  }
});
