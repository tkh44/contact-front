const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {interior}=require('./buildingInterior.js');
const {finishFacade,shadeJoinery}=require('./buildingFinish.js');
const {MeshStandardMaterial,PlaneGeometry,Color}=require('three');

test('shared floor atlas, furniture variants and mouldings fit one low cutaway draw',()=>{
  const base={width:14,depth:12,kind:'house',name:'Townhouse'};
  const rooms=['west','east','west'].map(id=>interior({...base,id}));
  assert.equal(rooms[0].material.map,rooms[1].material.map);
  assert.deepEqual(rooms[0].geometry.attributes.position.array,rooms[2].geometry.attributes.position.array);
  assert.notDeepEqual(rooms[0].geometry.attributes.position.array,rooms[1].geometry.attributes.position.array);
  for(const room of rooms) {
    assert.ok(room.isMesh && !room.children.length && !Array.isArray(room.material));
    room.geometry.computeBoundingBox();
    const bounds=room.geometry.boundingBox;
    assert.ok(bounds.max.y<2.5 && bounds.max.x<7.3 && bounds.max.z<6.3);
    assert.ok(room.geometry.index.count/3<5800);
    for(const a of Object.values(room.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
  }
});

test('sill proximity shades the perimeter, while glazing and shared PBR assets keep original settings',()=>{
  const geo=new PlaneGeometry(14,1,14).rotateX(-Math.PI/2);
  shadeJoinery(geo,new Color(0xffffff),.61,14,12,true);
  assert.ok(geo.attributes.color.getX(0)<geo.attributes.color.getX(7));
  const src=new MeshStandardMaterial({metalness:1});
  const glass=src.clone(),roof=src.clone(),plaster=src.clone();
  finishFacade('glass',glass);finishFacade('roof',roof);finishFacade('plaster',plaster);
  assert.equal(src.metalness,1);
  assert.equal(glass.metalness,1);
  assert.equal(plaster.metalness,0);
  assert.ok(roof.roughness<glass.roughness && roof.normalScale.x<glass.normalScale.x);
});
