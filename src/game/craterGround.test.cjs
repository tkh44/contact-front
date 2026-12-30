const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {BattleRenderer} = require('./battleRenderer.js');
const {craterGround} = require('./craterGround.js');
const {getElevationAt, MAP_BOUNDS} = require('./mapData.js');

async function renderer() {
  const T = await import('three');
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _unitRecords:new Map(), _simCraterRecords:new Map(),
    _craterGround:craterGround(MAP_BOUNDS,getElevationAt,(x,z)=>Math.abs(x)<1),
    _impactGround:getElevationAt,
    _impactBowlMat:new T.MeshStandardMaterial({vertexColors:true}),
    _vfxGeos:{debris:new T.DodecahedronGeometry(.28,0)},
    destructibleGroup:new T.Group(),
    _ndc:new T.Vector2(), _raycaster:new T.Raycaster(),
    activeCamera:new T.PerspectiveCamera(32,1,.1,200),
    canvas:{getBoundingClientRect:()=>({left:0,top:0,width:1000,height:1000})}
  });
  return view;
}
const crater = (x=55,z=129,radius=4.4,id='A') => ({x,z,radius,id});

test('excavated centers and irregular berms agree with the drawn triangles and pointer ray',async()=>{
  const view = await renderer();
  const T = await import('three');
  const camera = view.activeCamera;
  camera.position.set(58,12,142);
  camera.lookAt(55,2,129);
  camera.updateMatrixWorld();
  for(const radius of [1.35,1.85,2.65,2.9,4.4]) {
    view._syncCraters({craters:[crater(55,129,radius)]});
    const pos = view._simCraterRecords.get('A').userData.bowlGeo.attributes.position;
    assert.ok(pos.getY(0) < getElevationAt(55,129)-.12);
    for(const index of [0,1,37,73,109,145,181,217]) {
      const p = new T.Vector3().fromBufferAttribute(pos,index);
      assert.ok(Math.abs(view._surfaceY(p.x,p.z)-p.y)<.001);
      const ndc = p.clone().project(camera);
      const hit = view.screenToWorld((ndc.x+1)*500,(1-ndc.y)*500);
      assert.ok(Math.hypot(hit.x-p.x,hit.z-p.z)<.5,JSON.stringify({radius,index,hit,p}));
    }
  }
});

test('seek, overlap and eviction rebuild only the current cuts and invalidate hull slopes',async()=>{
  const view = await renderer(), ground = view._craterGround;
  const cache = {hasSlope:true,hasMatrix:true};
  view._unitRecords.set('tank',{isVehicle:true,_readCache:cache});
  const A=crater(), B=crater(58,129,4.4,'B');
  const pixel=(x,z)=>ground.texture.image.data[(z-MAP_BOUNDS.minZ)*2*ground.texture.image.width+(x-MAP_BOUNDS.minX)*2];
  view._syncCraters({craters:[A]});
  assert.deepEqual(cache,{hasSlope:false,hasMatrix:false});
  assert.ok(pixel(55,129)>127);
  const floor=ground.sample(55,129);
  const version=ground.texture.version;
  view._syncCraters({craters:[A]});
  assert.equal(ground.texture.version,version);
  view._syncCraters({craters:[A,B]});
  const lip=ground.sample(55,129);
  assert.ok(lip>floor);
  view._syncCraters({craters:[B,A]});
  assert.equal(ground.sample(55,129),lip);
  view._syncCraters({craters:[A]});
  assert.equal(ground.sample(55,129),floor);
  view._syncCraters({craters:[crater(-100,125)]});
  assert.equal(pixel(55,129),0);
  assert.equal(ground.sample(55,129),getElevationAt(55,129));
  view._syncCraters({craters:[]});
  assert.ok(ground.texture.image.data.every(v=>v===0));
  assert.equal(ground.sample(-100,125),getElevationAt(-100,125));
});

test('legacy impacts on crossings never perforate a span or shift its deck',async()=>{
  const view=await renderer();
  const deck=getElevationAt(0,0);
  view._syncCraters({craters:[crater(0,0)]});
  assert.equal(view._simCraterRecords.get('A').userData.excavated,false);
  assert.equal(view._surfaceY(0,0),deck);
  assert.ok(view._craterGround.texture.image.data.every(v=>v===0));
});

test('infantry rings conform to a steep crater lip while retaining instancing and depth',async()=>{
  const T=await import('three');
  const {installRingHeights,fitRing}=require('./craterGround.js');
  const view=await renderer();
  view._syncCraters({craters:[crater()]});
  const inner={geometry:new T.RingGeometry(.755,1,24)},outer={geometry:new T.RingGeometry(.58,1.145,24)};
  const heights=installRingHeights(inner,outer,2);
  assert.equal(heights,inner.geometry.attributes.soil0.data);
  assert.equal(heights,outer.geometry.attributes.soil5.data);
  const marker=new T.Object3D();
  const root=new T.Vector3(55,view._surfaceY(55,129),129);
  marker.position.set(3.2,view._surfaceY(58.2,129)-root.y+.085,0);
  marker.rotation.y=1.15;
  marker.scale.setScalar(.475);
  marker.updateMatrix();
  assert.ok(fitRing(view._craterGround,heights,1,root,marker.matrix));
  assert.ok(heights.array.slice(0,24).every(n=>n===0));
  assert.ok(heights.array.some(n=>Math.abs(n)>.1));
  for(let i=0;i<24;i++) {
    const radius=i<12 ? .58 : 1.145, yaw=i*Math.PI/6;
    const p=new T.Vector3(Math.cos(yaw)*radius,heights.array[24+i],-Math.sin(yaw)*radius);
    p.applyMatrix4(marker.matrix).add(root);
    assert.ok(Math.abs(p.y-view._surfaceY(p.x,p.z)-.09)<1e-5);
  }
  view._syncCraters({craters:[]});
  assert.ok(!fitRing(view._craterGround,heights,0,root,marker.matrix));
});

test('formation refresh reuses exact crater samples until a pose or the ground changes',async()=>{
  const {fitRing}=require('./craterGround.js');
  const T=await import('three');
  const view=await renderer();
  view._syncCraters({craters:[crater()]});
  const ground=view._craterGround, sample=ground.sample;
  let calls=0;
  ground.sample=(x,z)=>{calls++;return sample(x,z)};
  const root=new T.Vector3(55,0,129), data={array:new Float32Array(24)};
  const mat=new T.Matrix4().makeScale(.45,1,.85);
  const refresh=()=>fitRing(ground,data,0,root,mat);
  assert.ok(refresh());
  const original=data.array.slice();
  data.array.fill(0);
  assert.ok(refresh());
  assert.deepEqual(data.array,original);
  assert.equal(calls,24);
  mat.makeRotationY(.32);refresh();
  root.x+=.01;refresh();
  mat.elements[13]+=.02;refresh();
  assert.equal(calls,96);
  view._syncCraters({craters:[crater(55,129,2.9)]});
  refresh();
  assert.equal(calls,120);
});
