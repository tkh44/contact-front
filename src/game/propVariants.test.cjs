const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');
const { dressProp, updatePropDetail } = require('./propVariants.js');
const { props } = require('./laurelGateData.js');
const { fieldPosts, postCover } = require('./laurelFieldworks.js');
const { dressFieldPosts } = require('./laurelFieldPostModels.js');

// Load the shipped GLBs, stubbing only the browser's bitmap decoder.
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({width:1,height:1,close(){}});
const { GLTFLoader } = require('three/addons/loaders/GLTFLoader.js');
async function model(file) {
  const bytes = fs.readFileSync(path.resolve(__dirname,'../../assets/models/'+file+'.glb'));
  return (await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene;
}

function place(scene,p,cache) {
  const group = scene.clone(false), clone = scene.clone();
  group.position.set(p.x,7,p.z);
  group.rotation.y = p.rotY;
  group.add(clone);
  dressProp(group,clone,p,cache);
  assert.deepEqual(group.position.toArray(),[p.x,7,p.z]);
  assert.equal(group.rotation.y,p.rotY);
  return group;
}

for (const [kind,file,name,base] of [
  ['sandbags','cover_sandbags','cover_sandbags_jute',.22],
  ['wreck_truck','wreck_truck','Flatbed_Cargo',1.03]
]) test(kind+' placements share deterministic damage while preserving the base and other meshes',async () => {
  const scene = await model(file);
  const placements = props.filter(p=>p.kind===kind);
  const original = scene.getObjectByName(name).geometry;
  const before = original.attributes.position.array.slice();
  const cache = new Map(), variants = new Map();
  for (const p of placements) {
    const group = place(scene,p,cache);
    updatePropDetail(group,300);
    const [clone] = group.children;
    assert.ok(clone.visible);
    for (const part of scene.children) {
      if (part.name!==name) assert.equal(clone.getObjectByName(part.name).geometry,part.geometry);
    }
    variants.set(p.id,clone.getObjectByName(name).geometry);
  }
  assert.equal(cache.size,4);
  assert.equal(new Set(variants.values()).size,4);
  for (const p of placements.reverse()) {
    assert.equal(place(scene,p,cache).getObjectByName(name).geometry,variants.get(p.id));
  }
  assert.deepEqual(original.attributes.position.array,before);
  const signatures = new Set();
  for (const mesh of cache.values()) {
    assert.ok(mesh.isMesh);
    const geo = mesh.geometry;
    for (const a of Object.values(geo.attributes)) assert.ok(a.array.every(Number.isFinite));
    assert.equal(geo.index.count,original.index.count);
    const after = geo.attributes.position.array;
    let left = 0, right = 0;
    for (let i=0;i<before.length;i+=3) {
      const x = before[i], y = before[i+1];
      if (y<=base || (kind==='sandbags' && Math.abs(x)<=1.15)) {
        assert.equal(after[i],x);
        assert.equal(after[i+1],y);
        assert.equal(after[i+2],before[i+2]);
      } else {
        assert.ok(after[i+1]>=base && after[i+1]<=y);
        if (x<0) left += y-after[i+1];
        else right += y-after[i+1];
      }
    }
    assert.ok(left+right>0);
    if (kind==='sandbags') assert.equal(left*right,0);
    signatures.add([left,right].join('/'));
  }
  assert.equal(signatures.size,4);
});

test('ammo overview is grounded, shared, one draw and switches independently without flicker',async()=>{
  const {Box3,Group} = await import('three');
  updatePropDetail(new Group(),250); // asynchronous load still pending
  const scene = await model('crates_ammo'), cache = new Map();
  const [a,b] = props.filter(p=>p.kind==='crates').map(p=>place(scene,p,cache));
  const [near,far] = a.children;
  assert.equal(cache.size,1);
  assert.ok(far.isMesh && !Array.isArray(far.material));
  assert.equal(far.geometry,b.children[1].geometry);
  assert.equal(far.material,b.children[1].material);
  const full = scene.children.reduce((n,m)=>n+m.geometry.index.count,0);
  assert.ok(far.geometry.index.count<full*.01);
  a.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(far), detailed = new Box3().setFromObject(near);
  assert.ok(Math.abs(bounds.min.y-7)<1e-5);
  for (const end of ['min','max']) assert.ok(bounds[end].distanceTo(detailed[end])<.1);
  for (const [height,overview] of [[96,false],[240,true],[150,true],[90,false],[150,false]]) {
    updatePropDetail(a,height);
    assert.equal(far.visible,overview);
    assert.equal(near.visible,!overview);
    assert.ok(b.children[0].visible && !b.children[1].visible);
  }
});

test('static dressing retains every basket footprint and all four fly corners per site',()=>{
  const baskets = [], corners = [], tears = [];
  let seed = 42;
  dressFieldPosts({
    frame:(x,z,yaw)=>(u,y,v)=>({x,z,yaw,u,y,v}),
    ground:p=>p.u*.04,
    random:()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32),
    beam(){},
    post(p,w){ if (w===.102) corners.push(p); },
    box(p,w,h,d,hex,yaw,tilt){
      if (w===1.238 && d===1.22) {
        assert.ok(p.y-h/2<p.u*.04 && p.y+h/2>p.u*.04+1);
        baskets.push([p.x,p.z,yaw,p.u,p.v]);
      }
      if (Math.abs(tilt)===1.08) tears.push([p.x,p.z,p.u,p.v]);
    }
  });
  assert.deepEqual(baskets,postCover.filter(([kind])=>kind==='gabion').flatMap(([,x,z,r])=>
    [-1.875,-.625,.625,1.875].map(u=>[x,z,-r,u,0])));
  assert.deepEqual(corners.map(({x,z,yaw,u,v})=>[x,z,yaw,u,v]),fieldPosts.flatMap(({x,z,yaw})=>
    [-1,1].flatMap(side=>[.1,5.9].map(u=>[x,z,yaw,u,-3+side*2.27]))));
  assert.deepEqual(tears.map(([x,z])=>[x,z]),fieldPosts.map(({x,z})=>[x,z]));
  assert.equal(new Set(tears.map(([, ,u,v])=>u+'/'+v)).size,5);
});
