const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const T=require('three');
const {VillageBatches}=require('./villageBatches.js');

test('intact village geometry yields immediately to inspection, movement, new paint and battle damage',()=>{
  const group=new T.Group(), pool=new VillageBatches(group);
  const map=new T.Texture();
  const houses=new Map();
  for(let i=0;i<5;i++) {
    const building=new T.Group(), intact=new T.Group();
    const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map,vertexColors:true}));
    mesh.userData.privateModel=true;
    mesh.name='brick';
    mesh.castShadow=mesh.receiveShadow=true;
    intact.add(mesh);
    intact.userData.architecture='cottage';
    building.position.x=i*15;
    building.add(intact);
    group.add(building);
    houses.set(i,{group:building,variants:{intact},mesh});
  }
  group.updateMatrixWorld(true);
  pool.dirty=true;
  const view={camHeight:300,_buildingRecords:houses};
  pool.update(view);
  assert.equal(pool.sets.length,1);
  const batch=pool.sets[0].batch;
  assert.equal(houses.get(0).mesh.layers.mask,0);
  const matrix=new T.Matrix4();
  batch.getMatrixAt(3,matrix);
  assert.equal(matrix.elements[12],45);
  pool.restore();
  assert.equal(houses.get(0).mesh.layers.mask,1);
  houses.get(0).variants.intact.visible=false;
  houses.get(1).exteriorStage=2;
  houses.get(2).mesh.material=houses.get(2).mesh.material.clone();
  houses.get(3).group.position.z=5;
  group.updateMatrixWorld(true);
  pool.update(view);
  for(let i=0;i<4;i++) {
    assert.equal(batch.getVisibleAt(i),false);
    assert.equal(houses.get(i).mesh.layers.mask,1);
  }
  assert.equal(batch.getVisibleAt(4),true);
  assert.equal(houses.get(4).mesh.layers.mask,0);
  view.camHeight=45;
  pool.update(view);
  assert.equal(batch.visible,false);
  assert.equal(houses.get(4).mesh.layers.mask,1);
  pool.dispose();
  assert.equal(group.children.length,5);
});
