'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { EARTHWORKS, earthworkAt, earthworkSpots, excavation }=require('./earthworks.js');
const { INITIAL_BUILDINGS, INITIAL_PROPS, getGroundElevationAt, getTerrainTypeAt }=require('./mapData.js');
const { BattleRenderer }=require('./battleRenderer.js');
const { dressEarthworks }=require('./earthworkModels.js');

test('each permanent earthwork has a cut floor with room for a squad away from roads and structures',()=>{
  for (const w of EARTHWORKS) {
    assert.equal(earthworkAt(w.x,w.z),w);
    assert.ok(excavation(w.x,w.z)<-.55);
    const slots=earthworkSpots(w);
    assert.equal(slots.length,8);
    for(const {x,z} of slots) {
      assert.equal(earthworkAt(x,z),w);
      assert.ok(excavation(x,z)<0);
      assert.ok(['field','urban'].includes(getTerrainTypeAt(x,z)));
      assert.ok(!INITIAL_BUILDINGS.some(b=>Math.abs(x-b.x)<b.width/2+1 && Math.abs(z-b.z)<b.depth/2+1));
      assert.ok(!INITIAL_PROPS.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+1));
    }
  }
});

test('earthwork subdivision preserves surface height, winding, map area and a single landscape mesh', async()=>{
  const { Group, Texture, Vector3 }=await import('three');
  const renderer=Object.assign(Object.create(BattleRenderer.prototype),{
    worldGroup:new Group(), _fowTexture:new Texture(), _sunDir:new Vector3(0,1,0)
  });
  renderer._initTerrainPbrTextures();
  renderer._buildTerrainAndRiver();
  const geo=renderer.terrainMesh.geometry;
  const {position:p,aSoil}=geo.attributes;
  assert.equal(aSoil.count,p.count);
  assert.ok(p.count<100000);
  let area=0, floor=0, crest=0;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i);
    assert.ok(Math.abs(getGroundElevationAt(x,z)-p.getY(i))<.001);
    if(aSoil.getX(i)>.9) {
      if(aSoil.getY(i)>.8) crest++;
      if(aSoil.getY(i)<.15) floor++;
    }
  }
  assert.ok(floor>500 && crest>500);
  const index=geo.index.array;
  for(let i=0;i<index.length;i+=3) {
    const a=index[i],b=index[i+1],c=index[i+2];
    const cross=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-
      (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
    assert.ok(cross>0,'inverted or degenerate triangle');
    area+=cross/2;
  }
  assert.ok(Math.abs(area-960*640)<.001);
  const details=new Group();
  dressEarthworks(details);
  assert.equal(details.children.length,3);
  for(const mesh of details.children){
    assert.ok(mesh.isInstancedMesh && mesh.count>20);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
});

test('dense strips reuse shared vertices and preserve the coarse perimeter and triangle order',()=>{
  const {earthworkGrid}=require('./earthworkModels.js');
  const g=earthworkGrid({width:12,depth:12},()=>true);
  const p=g.attributes.position, ix=g.index.array;
  assert.ok(ix instanceof Uint16Array);
  assert.equal(p.count,19*19);
  assert.equal(ix.length,18*18*6);
  assert.equal(new Set(Array.from({length:p.count},(_,i)=>[p.getX(i),p.getZ(i)].join(','))).size,p.count);
  for(let i=0;i<16;i++) {
    assert.equal(p.getX(i),-6+4*(i%4));
    assert.equal(p.getZ(i),-6+4*Math.floor(i/4));
  }
  let k=0;
  for(let z=0;z<18;z+=6) for(let x=0;x<18;x+=6) {
    for(let u=x;u<x+6;u++) for(let v=z;v<z+6;v++) {
      for(const [a,b] of [[u,v],[u,v+1],[u+1,v],[u,v+1],[u+1,v+1],[u+1,v]]) {
        assert.equal(p.getX(ix[k]),Math.fround(-6+a*4/6));
        assert.equal(p.getZ(ix[k++]),Math.fround(-6+b*4/6));
      }
    }
  }
  g.dispose();
});
