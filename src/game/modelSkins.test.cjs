const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./runSimCli.js');
const { GLTFLoader } = require('three/addons/loaders/GLTFLoader.js');
const { MODEL_SKINS, MODEL_SKIN_ROLES, createModelSkin, instantiateModel } = require('./modelSkins.js');
const { villageHouse, dressHouse } = require('./village.js');
const { buildings } = require('./orchardData.js');

// Exercise GLTFLoader's actual texture bindings in Node without a browser decoder.
globalThis.self ??= globalThis;
globalThis.createImageBitmap ??= async () => ({width:1024,height:1024,close(){}});
async function load(name) {
  const buf = fs.readFileSync(path.resolve(__dirname,'../../assets/models',name+'.glb'));
  return (await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'')).scene;
}

test('the fitted bakery reuses the rural GLB maps without tinting the next house or its glass', async () => {
  const library = await load('rural_house');
  const house = villageHouse(buildings.find(b => b.id === 'bldg_bakery'));
  const fallback = createModelSkin(house);
  assert.ok(fallback.roles.includes('roof'));
  fallback.dispose();
  dressHouse(house, library);
  const original = instantiateModel(house);
  const cold = instantiateModel(house, 'winter');
  const roof = house.getObjectByName('roof');
  const winter = cold.root.getObjectByName('roof');
  assert.equal(original.root.getObjectByName('roof').material, roof.material);
  assert.notEqual(winter.material, roof.material);
  assert.equal(winter.geometry, roof.geometry);
  assert.ok(winter.material.vertexColors);
  assert.equal(cold.root.getObjectByName('glass').material, house.getObjectByName('glass').material);
  const base = roof.material.color.clone();
  const texture = library.getObjectByName('rural_house_roof').material.map;
  const uv = texture.repeat.clone();
  const disposed = [];
  for (const o of [texture,roof.material,roof.geometry,winter.material]) {
    o.addEventListener('dispose', () => disposed.push(o));
  }
  const clone = winter.material;
  for (const {id,tints} of MODEL_SKINS) {
    cold.skin.set(id);
    if (id === 'original') assert.equal(winter.material,roof.material);
    else {
      assert.equal(winter.material,clone);
      assert.deepEqual(winter.material.color.toArray(),base.toArray().map((v,i) => v*tints.roof[i]));
      assert.deepEqual(Object.keys(tints).sort(),[...MODEL_SKIN_ROLES].sort());
    }
    assert.equal(winter.material.map, texture);
    assert.equal(winter.material.normalMap, roof.material.normalMap);
    assert.deepEqual(texture.repeat,uv);
    assert.deepEqual(roof.material.color,base);
  }
  cold.dispose();
  cold.dispose();
  assert.deepEqual(disposed,[clone]);
  assert.equal(winter.material,roof.material);
  assert.throws(() => cold.skin.set('spring'), /disposed/);
  original.dispose();
});

test('multi-material slots share clones per role and keep custom shading hooks', async () => {
  const THREE = await import('three');
  const source = new THREE.MeshPhysicalMaterial({color:0x998866,roughness:.64});
  source.userData.skinRole = 'wood';
  source.onBeforeCompile = shader => { shader.defines.WEATHERED = 1; };
  source.customProgramCacheKey = () => 'weathered';
  const unknown = new THREE.MeshStandardMaterial({name:'Smoked ballistic glass'});
  const slots = [source,unknown,source];
  const a = new THREE.Mesh(undefined,slots), b = new THREE.Mesh(undefined,source);
  const other = new THREE.Mesh(undefined,source);
  other.userData.skinRole = 'metal';
  const group = new THREE.Group().add(a,b,other);
  const skin = createModelSkin(group);
  assert.deepEqual(skin.roles,['wood','metal']);
  skin.set('harvest');
  assert.equal(a.material[0],a.material[2]);
  assert.equal(a.material[0],b.material);
  assert.notEqual(other.material,b.material);
  assert.equal(a.material[1],unknown);
  assert.equal(b.material.onBeforeCompile,source.onBeforeCompile);
  assert.equal(b.material.customProgramCacheKey(),'weathered');
  assert.equal(b.material.roughness,.64);
  skin.set('original',{metal:[0,1,2]});
  assert.equal(a.material,slots);
  assert.equal(b.material,source);
  assert.deepEqual(other.material.color.toArray(),[0,source.color.g,source.color.b*2]);
  for (const bad of [{metal:[0,1,NaN]},{metal:[0,1]}, {typo:[1,1,1]}]) {
    assert.throws(() => skin.set('winter',bad),/Invalid model tint/);
  }
  assert.throws(() => skin.set('typo'),/Unknown model skin/);
  assert.equal(other.material.color.r,0);
  skin.dispose();
  assert.equal(other.material,source);
});

test('the barn keeps its fieldstone and hay slots while an untagged vehicle keeps its field finish', async () => {
  const barn = await load('mynatt_cantilever_barn');
  const skin = createModelSkin(barn);
  assert.deepEqual([...skin.roles].sort(),['fiber','metal','roof','stone','wood']);
  skin.set('spring');
  skin.dispose();
  const vehicle = await load('ifv_orelia');
  const untouched = createModelSkin(vehicle);
  assert.deepEqual(untouched.roles,[]);
  untouched.dispose();
});

test('a builder can identify paint by slot and remove a cloned instance without releasing the source', async () => {
  const THREE = await import('three');
  const source = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),2);
  const instance = instantiateModel(source,'arid',{roleFor: (m,mesh,i) => i===0 ? 'paint' : null});
  const scene = new THREE.Scene().add(instance.root);
  assert.deepEqual(instance.skin.roles,['paint']);
  assert.notEqual(instance.root.instanceMatrix,source.instanceMatrix);
  assert.equal(instance.root.geometry,source.geometry);
  let released = 0;
  instance.root.addEventListener('dispose', () => released++);
  source.addEventListener('dispose', () => assert.fail('Released original'));
  instance.dispose();
  instance.dispose();
  assert.equal(released,1);
  assert.equal(scene.children.length,0);
});
