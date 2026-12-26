const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {bunkerInterior,BUNKER_FLOOR}=require('./bunkerInterior.js');
const {buildings}=require('./laurelGateData.js');
const {windowSlots}=require('./garrison.js');

test('bunker firing rows stand on the cutaway slab and have clear overhead views on every face',async()=>{
  const {Raycaster,Vector3}=await import('three');
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  const sites=buildings.filter(b=>b.kind==='bunker');
  assert.equal(sites.length,4);
  for(const site of sites) {
    const b={...site,x:0,z:0,rotY:0,garrisonIds:['a','b']};
    const mesh=bunkerInterior(b);
    assert.ok(mesh.isMesh && mesh.userData.privateModel && mesh.geometry.index.count/3<8000);
    for(const attr of Object.values(mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const id of b.garrisonIds){
      for(const count of [5,7])for(const {x,z} of windowSlots(b,yaw,count,id)) {
        ray.ray.origin.set(x,4,z);
        const top=ray.intersectObject(mesh)[0]?.point.y;
        assert.ok(top>=BUNKER_FLOOR-.04 && top<BUNKER_FLOOR+.06,b.name+' at '+[x,z,top]);
      }
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test('two full bunker teams have separate stations at opposing watches and cover a fan of bearings',()=>{
  for (const site of buildings.filter(b=>b.kind==='bunker')) {
    const b={...site,garrisonIds:['first','second']};
    for (let i=0;i<24;i++) {
      const yaw=i*Math.PI/12;
      const first=windowSlots(b,yaw,12,'first');
      const both=first.concat(windowSlots(b,yaw+Math.PI,12,'second',yaw));
      assert.equal(both.length,24);
      assert.ok(new Set(first.map(s=>s.coverYaw.toFixed(2))).size>=5);
      for (const [k,p] of both.entries()) {
        for(const q of both.slice(k+1))assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>1.3);
        assert.ok(Math.cos(p.coverYaw-yaw)*(k<12 ? 1 : -1)>.7);
      }
    }
  }
});

test('casemates lose bays in two steps, preserve firing rows and restore on replay reset',async()=>{
  const {BattleRenderer}=require('./battleRenderer.js');
  const {Group,Raycaster,Vector3}=await import('three');
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  for(const site of buildings.filter(b=>b.kind==='bunker')){
    const b={...site,x:0,z:0,rotY:0,hp:site.maxHp,state:'intact',garrisonIds:['a','b']};
    const mesh=bunkerInterior(b), clean=mesh.geometry.attributes.position.array.slice();
    const group=new Group();
    group.add(mesh);
    const rec={group,variants:{intact:new Group(),cutaway2:mesh,rubbled:new Group()}};
    const r=Object.assign(Object.create(BattleRenderer.prototype),{
      _buildingRecords:new Map([[b.id,rec]]),_forestRecords:new Map(),
      _hoverWorld:{buildingId:b.id},playerFaction:'orelia'
    });
    const sync=()=>r._syncBuildingsAndForests({buildings:[b],units:[]});
    const heights=[];
    for(const [state,hp,level] of [['intact',500,0],['intact',365,1],['cutaway2',150,2],['cutaway2',149,3],['intact',500,0]]){
      const old=mesh.geometry;
      let disposed=false;
      old.addEventListener('dispose',()=>{disposed=true;});
      Object.assign(b,{state,hp});
      sync();
      assert.equal(mesh.userData.damageStage,level);
      assert.equal(disposed,heights.length>0);
      assert.equal(group.children.length,1);
      assert.equal(rec.damage,undefined);
      assert.equal(mesh.visible,true);
      const current=mesh.geometry;
      sync();
      assert.equal(current,mesh.geometry);
      assert.ok(current.index.count/3<8000);
      for(const attr of Object.values(current.attributes))assert.ok(attr.array.every(Number.isFinite));
      const probe=(x,z)=>{
        ray.ray.origin.set(x,4,z);
        return ray.intersectObject(mesh)[0]?.point.y;
      };
      const sign=site.id==='bunker_south_bridge'||site.id==='bunker_lodge_gate'?-1:1;
      heights.push([probe(sign*1.91,3.67),probe(sign*.57,3.67)]);
      for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const id of b.garrisonIds){
        for(const {x,z} of windowSlots(b,yaw,12,id)){
          const top=probe(x,z);
          assert.ok(top>=BUNKER_FLOOR-.04 && top<BUNKER_FLOOR+.06,b.name+' at '+[x,z,top]);
        }
      }
    }
    assert.deepEqual(heights[1],heights[0]);
    assert.ok(heights[2][0]<heights[1][0]-.1);
    assert.ok(heights[3][1]<heights[2][1]-.1);
    assert.deepEqual(mesh.geometry.attributes.position.array,clean);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
