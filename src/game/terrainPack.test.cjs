const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {terrainChannels,bindTerrainChannels}=require('./terrainPack.js');
const {concreteSpill}=require('./rubbleSurface.js');

test('terrain bytes preserve shallow and steep normals with the original opacity-independent relief',()=>{
  const src=Uint8ClampedArray.from([255,2,0,255,25,117,4,255,0,0,255,255,255,255,255,255]);
  const result=terrainChannels(src,Uint8Array.from([9,9,9,255,0,0,0,255,117,117,117,255,255,255,255,255]),2);
  assert.deepEqual([...result.image.data],[255,2,9,0,25,117,0,4,0,0,117,255,255,255,255,255]);
  assert.equal(result.image.data.buffer,src.buffer);
  assert.ok(result.flipY && result.generateMipmaps);
});

test('shared mesh channels preserve the rubble tint program and sample the full normal',async()=>{
  const THREE=await import('three');
  const base=new THREE.MeshStandardMaterial(), spill=concreteSpill(base), packed=new THREE.Texture();
  bindTerrainChannels(spill,packed);
  bindTerrainChannels(base,packed);
  assert.equal(spill.normalMap,base.roughnessMap);
  assert.notEqual(base.customProgramCacheKey(),spill.customProgramCacheKey());
  const shader={fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  spill.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/dustLuma/);
  assert.match(shader.fragmentShader,/texelRoughness\.b/);
  assert.match(shader.fragmentShader,/mapN = texture2D\( normalMap, vNormalMapUv \).xyw/);
});
