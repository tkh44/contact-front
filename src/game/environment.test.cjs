const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {conditions,colorStand,Environment}=require('./atmosphere.js');
const {viewConditions}=require('./atmosphereControls.js');
let THREE;
require('node:test').before(async()=>{THREE=await import('three');});

test('shared views keep camera and weather, unknown inputs use the original lighting',()=>{
  const sky=viewConditions(new URLSearchParams('weather=rain&light=dusk&season=spring&seed=5'));
  const url=sky.share(new URL('https://example.org/?map=orchard&x=44'));
  assert.equal(url.search,'?map=orchard&x=44&season=spring&light=dusk&weather=rain');
  assert.deepEqual(conditions({light:'constructor',season:'nope',weather:'wind'}),conditions());
});

test('season changes retain individual shade, instance transforms and exactly restore original colors',()=>{
  const mesh=new THREE.InstancedMesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial(),3);
  mesh.name='Canopy_maple';
  const original=new WeakMap();
  for(let i=0;i<mesh.count;i++){
    mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(i*12,0,i*5));
    mesh.setColorAt(i,new THREE.Color(.72,.36+i*.2,.2));
  }
  const raw=mesh.instanceColor.array.slice(), transforms=mesh.instanceMatrix.array.slice();
  colorStand(mesh,'spring','orchard',original);
  const spring=mesh.instanceColor.array.slice();
  assert.notDeepEqual(spring,raw);
  assert.notEqual(spring[1],spring[4]);
  colorStand(mesh,'autumn','orchard',original);
  assert.notDeepEqual(mesh.instanceColor.array,spring);
  colorStand(mesh,'spring','orchard',original);
  assert.deepEqual(mesh.instanceColor.array,spring);
  colorStand(mesh,'original','orchard',original);
  assert.deepEqual(mesh.instanceColor.array,raw);
  assert.deepEqual(mesh.instanceMatrix.array,transforms);
});

test('showers reuse one draw and change visibility smoothly without rebuilding forest data',()=>{
  let collects=0,bakes=0;
  const view={scene:new THREE.Scene(),sun:new THREE.DirectionalLight(0xf0dfda,2.6),
    _sunDir:new THREE.Vector3(.8,.3,-.7).normalize(),hemiLight:new THREE.HemisphereLight(),
    rimLight:new THREE.DirectionalLight(),camHeight:400,
    _waterUniforms:{uSunDir:{value:new THREE.Vector3()},uSkyTint:{value:new THREE.Color()}},
    _getImpostorLighting:()=>({}),_forestRecords:new Map(),
    _treeImpostors:{collectTrees(){collects++;},bakeAtlas(){bakes++;}}};
  view.scene.fog=new THREE.FogExp2(0xb7b4a6,.00033);
  const sky=new Environment(view,'siversk');
  assert.equal(sky.dynamic,false);
  assert.equal(view.scene.children.length,0);
  sky.set({light:'night',weather:'rain',season:'spring'});
  const before=view.sun.intensity;
  assert.ok(view._waterUniforms.uSunDir.value.equals(view._sunDir));
  for(let i=0;i<20;i++) {
    sky.update(i);
    assert.ok(view.scene.fog.density*view.camHeight<=.38);
  }
  assert.notEqual(before,view.sun.intensity);
  assert.equal(collects,1);
  assert.equal(bakes,1);
  assert.equal(view.scene.children.length,1);
  sky.set({});
  assert.equal(sky.rain.visible,false);
  assert.equal(view.sun.intensity,2.6);
  assert.equal(view.sun.color.getHex(),0xf0dfda);
  assert.equal(view.scene.fog.density,.00033);
  assert.equal(view._waterUniforms.uSkyTint.value.getHex(),0xffffff);
});
