const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const THREE=require('three');
const {installRingHeights}=require('./craterGround.js');
const {BaseBatches}=require('./baseBatches.js');

test('formation draws track scattered feet, soil height, paint and selection through zoom and disposal',()=>{
  const group=new THREE.Group(), bases=new BaseBatches(group);
  function squad(id,x) {
    const root=new THREE.Group();
    root.position.set(x,2,3);
    const ring=()=>new THREE.InstancedMesh(new THREE.RingGeometry(.75,1,24),new THREE.MeshBasicMaterial(),2);
    const rec={id,root,selRing:ring(),outerSelRing:ring(),contactShadow:ring(),faction:'orelia'};
    installRingHeights(rec.selRing,rec.outerSelRing,2).array[0]=x;
    rec.selRing.setMatrixAt(0,new THREE.Matrix4().makeTranslation(1,2,3));
    return rec;
  }
  const a=squad('a',10),b=squad('b',20),c=squad('c',30);
  const view={camHeight:300,_unitRecords:new Map([a,b,c].map(u=>[u.id,u]))};
  c.root.visible=false;
  b.contactShadow.visible=false;
  bases.update(view);
  const draw=bases.draws.get(2);
  assert.equal(draw.count,4);
  assert.equal(bases.draws.get(0).count,2);
  assert.equal(draw.geometry.attributes.soil0.data.array[48],20);
  assert.deepEqual([...draw.instanceMatrix.array.slice(44,47)],[21,4,6]);
  assert.equal(a.selRing.visible,false);
  bases.restore();
  assert.equal(a.selRing.visible,true);
  assert.equal(b.contactShadow.visible,false);
  a.selected=true;
  bases.update(view);
  assert.equal(draw.count,2);
  assert.equal(a.selRing.visible,true);
  view.camHeight=30;
  bases.update(view);
  assert.equal(draw.visible,false);
  assert.equal(b.selRing.visible,true);
  view.camHeight=120;
  bases.update(view);
  bases.dispose();
  assert.equal(b.selRing.visible,true);
  assert.equal(group.children.length,0);
});
