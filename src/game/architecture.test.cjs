const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {buildings:laurel}=require('./laurelGateData.js');
const {buildings:axle}=require('./axleData.js');
const {BattleRenderer}=require('./battleRenderer.js');
const {villageHouse}=require('./village.js');
const {masonryDebris}=require('./buildingInterior.js');
const {ruinProfile}=require('./ruinKits.js');
const {INITIAL_BUILDINGS}=require('./mapData.js');
const {siverskCottage}=require('./architecture.js');

function surfaces(model) {
  let tris=0;
  model.traverse(mesh=>{
    if(!mesh.isMesh) return;
    for(const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
    tris+=mesh.geometry.index.count/3;
  });
  return tris;
}

async function sceneFor(b,load=()=>Promise.reject(new Error('offline'))) {
  const {Group}=await import('three');
  const view=Object.assign(Object.create(BattleRenderer.prototype),{
    buildingsGroup:new Group(),destructibleGroup:new Group(),_hoverWorld:{},_buildingRecords:new Map(),
    _forestRecords:new Map(),_loadGltf:load,playerFaction:'orelia'
  });
  view._createBuildingRecord(b);
  const rec=view._buildingRecords.get(b.id);
  const sync=(units=[])=>view._syncBuildingsAndForests({buildings:[b],units});
  return {view,rec,sync};
}

test('Siversk cottage roofs vary by plot and keep both ridge directions within the surveyed footprint',async()=>{
  const {Box3}=await import('three');
  const styles=new Set(),axes=new Set();
  for(const b of INITIAL_BUILDINGS.filter(b=>b.kind==='house')) {
    const model=siverskCottage(b);
    styles.add(model.userData.architecture);
    const bounds=new Box3().setFromObject(model);
    assert.ok(bounds.max.x<=b.width/2+.65 && bounds.min.x>=-b.width/2-.65,b.name);
    assert.ok(bounds.min.z>=-b.depth/2-.65 && bounds.max.z<=b.depth/2+1.8,b.name);
    assert.ok(model.children.length<=7 && surfaces(model)<16000,b.name);
    const ridge=new Box3();
    for(const key of ['roof','plaster']) {
      const a=model.getObjectByName(key)?.geometry.attributes.position;
      if(!a) continue;
      for(let i=0;i<a.count;i++) if(Math.abs(a.getY(i)-(b.height+.045))<.001)
        ridge.expandByPoint({x:a.getX(i),y:a.getY(i),z:a.getZ(i)});
    }
    assert.ok(!ridge.isEmpty());
    axes.add(ridge.max.x-ridge.min.x>ridge.max.z-ridge.min.z?'x':'z');
  }
  assert.ok(styles.size>=10);
  assert.equal(axes.size,2);
});

test('unseen teams never lift roofs for either faction, including during a breach',async()=>{
  const b={...INITIAL_BUILDINGS.find(b=>b.kind==='house'),garrisonIds:['team'],state:'cutaway2'};
  b.hp=b.maxHp;
  const {view,rec,sync}=await sceneFor(b);
  for(const faction of ['orelia','severia']) {
    view.playerFaction=faction;
    const key=faction==='orelia'?'spottedByOrelia':'spottedBySeveria';
    const team={id:'team',alive:true,faction:faction==='orelia'?'severia':'orelia',garrisonBuildingId:b.id,
      breach:{buildingId:b.id},x:b.x,z:b.z,[key]:false};
    for(const [unit,open] of [[team,false],[{...team,[key]:true},true],[team,false],
      [{...team,faction},true],[{...team,faction,alive:false},false],[{...team,faction,carrierId:'carrier'},false],
      [{id:'other',alive:true,faction,x:b.x,z:b.z},false],[{id:'other',alive:true,faction,breach:team.breach},true]]) {
      sync([unit]);
      assert.equal(rec.activeVariant,open?'cutaway2':'intact');
      assert.equal(rec.damageStage,0);
      assert.ok(!rec.damage && !rec.fractures);
    }
  }
});

test('standing stages reuse geometry between thresholds, preserve inspection and dispose on rewind',async()=>{
  for(const kind of ['house','apartment']) {
    const b={...INITIAL_BUILDINGS.find(b=>b.kind===kind),rotY:.43,state:'intact'};
    const {view,rec,sync}=await sceneFor(b);
    const originals=[];
    rec.variants.intact.traverse(m=>{if(m.isMesh) originals.push([m,m.geometry,m.material]);});
    let previous=0,disposed=0;
    for(const [stage,fraction] of [[1,.85],[2,.62],[3,.29]]) {
      b.hp=b.maxHp*fraction;
      sync();
      assert.equal(rec.activeVariant,'intact');
      assert.equal(rec.damageStage,stage);
      assert.equal(disposed,stage-1);
      const damage=rec.damage, cuts=rec.fractures;
      assert.ok(cuts.length && damage.isMesh && !damage.children.length);
      assert.ok(damage.userData.apronCount>previous && surfaces(damage)<5000);
      previous=damage.userData.apronCount;
      damage.geometry.addEventListener('dispose',()=>disposed++);
      for(const {mesh} of cuts) {
        const {attributes,index}=mesh.geometry;
        assert.ok(index.array.every(i=>i<attributes.position.count));
        assert.ok(attributes.color.array.every(Number.isFinite));
      }
      b.hp-=1;
      view._hoverWorld.buildingId=b.id;
      sync();
      assert.equal(rec.activeVariant,'cutaway2');
      assert.equal(damage.geometry.drawRange.count,previous);
      view._hoverWorld.buildingId=null;
      sync();
      assert.equal(rec.damage,damage);
      assert.equal(rec.fractures,cuts);
      assert.equal(damage.geometry.drawRange.count,Infinity);
    }
    view.cutawayAll=true;
    b.hp=0;
    sync();
    assert.equal(rec.activeVariant,'rubbled');
    assert.ok(rec.rubbleApron.visible && !rec.damage);
    assert.equal(disposed,3);
    view.cutawayAll=false;
    b.hp=b.maxHp;
    sync();
    assert.equal(rec.activeVariant,'intact');
    assert.ok(!rec.rubbleApron.visible);
    for(const [mesh,geometry,material] of originals) {
      assert.equal(mesh.geometry,geometry);
      assert.equal(mesh.material,material);
    }
  }
});

test('late apartment GLB inherits live damage without mutating shared geometry or materials',async()=>{
  const {Mesh,Group,MeshStandardMaterial,BoxGeometry}=await import('three');
  const b={...INITIAL_BUILDINGS.find(b=>b.kind==='apartment')};
  const pending=Promise.withResolvers();
  const {rec,sync}=await sceneFor(b,()=>pending.promise);
  b.hp=b.maxHp*.2;
  sync();
  const scene=new Group(),source=new Mesh(new BoxGeometry(12,9,8),new MeshStandardMaterial());
  source.position.y=4.5;
  source.name='panel';
  scene.add(source);
  pending.resolve({scene});
  await pending.promise;
  const panel=rec.variants.intact.getObjectByName('panel');
  assert.ok(panel && rec.fractures.some(f=>f.mesh===panel));
  assert.notEqual(panel.geometry,source.geometry);
  assert.notEqual(panel.material,source.material);
  assert.ok(!source.geometry.attributes.color && !source.material.vertexColors);
  b.hp=b.maxHp;
  sync();
  assert.equal(panel.geometry,source.geometry);
  assert.equal(panel.material,source.material);
});

test('a barrage while inspecting a room defers exterior cuts and keeps wreckage below the firing rows',async()=>{
  for(const kind of ['house','apartment']) {
    const b={...INITIAL_BUILDINGS.find(b=>b.kind===kind)};
    const {view,rec,sync}=await sceneFor(b);
    view._deployPreview={buildingId:b.id};
    for(const fraction of [.8,.5,.2]) {
      b.hp=b.maxHp*fraction;
      sync();
      assert.equal(rec.activeVariant,'cutaway2');
      assert.ok(!rec.fractures);
      const {geometry,userData}=rec.damage;
      assert.ok(userData.roomCount>0 && geometry.drawRange.start===0);
      const floor=kind==='house'?.64:b.height*2.78/10.73;
      for(const i of geometry.index.array.subarray(0,userData.roomCount))
        assert.ok(geometry.attributes.position.getY(i)<floor+.07);
    }
    view._deployPreview=null;
    sync();
    assert.equal(rec.exteriorStage,3);
    assert.equal(rec.damage.geometry.drawRange.start,rec.damage.userData.roomCount);
    const cuts=rec.fractures;
    for(let i=0;i<100;i++) sync();
    assert.equal(rec.fractures,cuts);
  }
});

test('Parkway lodgings keep the simulation storey count and use the shared cottage library through every transition',async()=>{
  const {Group,Box3}=await import('three');
  const urls=[];
  const renderer=Object.assign(Object.create(BattleRenderer.prototype),{
    buildingsGroup:new Group(),destructibleGroup:new Group(),_hoverWorld:{},_buildingRecords:new Map(),
    _forestRecords:new Map(),_loadGltf:url=>{urls.push(url);return Promise.reject(new Error('offline'))},
    playerFaction:'orelia'
  });
  const lodging=laurel.filter(b=>b.style==='motel');
  assert.equal(lodging.length,4);
  for(const b of lodging){
    renderer._createBuildingRecord(b);
    const rec=renderer._buildingRecords.get(b.id), ext=rec.variants.intact;
    assert.equal(ext.userData.storeys,b.stories);
    assert.ok(ext.children.length<=6 && surfaces(ext)<10000);
    const box=new Box3().setFromObject(ext);
    assert.ok(box.max.y<=b.height+.7 && box.max.y>=b.height-.7);
    assert.ok(box.max.x<=b.width/2+.27 && box.min.x>=-b.width/2-.27);
    assert.ok(box.max.z<=b.depth/2+.75 && box.min.z>=-b.depth/2-.75);
    for(const [state,occupied,variant] of [['intact',true,'cutaway2'],['intact',false,'intact'],
      ['cutaway2',false,'intact'],['cutaway2',true,'cutaway2'],['rubbled',false,'rubbled']]){
      renderer._syncBuildingsAndForests({buildings:[{...b,state}],units:occupied?[{alive:true,faction:'orelia',garrisonBuildingId:b.id}]:[]});
      assert.equal(rec.activeVariant,variant);
      assert.equal(rec.variants[variant].visible,true);
      assert.equal(rec.rubbleApron.visible,state==='rubbled');
      assert.equal(!!rec.damage?.visible,state==='cutaway2');
    }
  }
  assert.equal(urls.length,4);
  assert.ok(urls.every(url=>url.endsWith('/rural_house.glb')));
  for(const b of laurel.filter(b=>b.kind==='house')) assert.ok(surfaces(villageHouse(b))<18000);
});

test('eight Broken Axle ruins have unique, repeatable, low profiles in one mesh each',async()=>{
  const {Box3}=await import('three');
  const plots=axle.filter(b=>b.state==='rubbled');
  assert.equal(plots.length,8);
  assert.equal(new Set(plots.map(ruinProfile)).size,8);
  for(const b of plots){
    assert.ok(ruinProfile(b));
    const ruin=masonryDebris(b,true);
    assert.ok(ruin.isMesh && !ruin.children.length && surfaces(ruin)<6000);
    const box=new Box3().setFromObject(ruin);
    assert.ok(box.max.y<1.7 && box.min.y<=0);
    assert.ok(box.max.x<=b.width/2+.35 && box.min.x>=-b.width/2-.35);
    assert.ok(box.max.z<=b.depth/2+.35 && box.min.z>=-b.depth/2-.35);
    assert.deepEqual(ruin.geometry.attributes.position.array,masonryDebris(b,true).geometry.attributes.position.array);
  }
});

test('collapse creates one stable fractured shell on demand and reuses it after replay seeks',async()=>{
  const source=[...INITIAL_BUILDINGS,...laurel];
  for(const kind of ['house','apartment','silo','bunker','gateway','lodge']) {
    const b={...source.find(plot=>plot.kind===kind)};
    assert.equal(b.kind,kind);
    const requests=[];
    const {rec,sync}=await sceneFor(b,url=>{
      requests.push(url);
      return Promise.reject(new Error('offline'));
    });
    const ruin=rec.variants.rubbled;
    assert.equal(ruin.children.length,0);
    b.hp=0;
    b.rubbled=true;
    sync();
    assert.equal(ruin.children.length,1);
    const [mesh]=ruin.children;
    assert.ok(mesh.isMesh && !mesh.children.length && mesh.material.vertexColors);
    const tris=surfaces(ruin);
    assert.ok(tris>3000 && tris<24000,kind+' triangle count '+tris);
    mesh.geometry.computeBoundingBox();
    const bounds=mesh.geometry.boundingBox;
    assert.ok(bounds.min.y<=0 && bounds.max.y>.8,kind);
    const {position}=mesh.geometry.attributes;
    assert.ok(mesh.geometry.index.array.every(i=>i<position.count));
    for(let i=0;i<position.count;i++) {
      assert.ok(Math.abs(position.getX(i))<=b.width/2+2);
      assert.ok(Math.abs(position.getZ(i))<=b.depth/2+2);
    }
    const same=masonryDebris(b,true);
    assert.deepEqual(same.geometry.attributes.position.array,position.array);
    same.geometry.dispose();
    same.material.dispose();
    b.hp=b.maxHp;
    b.rubbled=false;
    sync();
    assert.equal(ruin.visible,false);
    b.rubbled=true;
    sync();
    assert.equal(ruin.children.length,1);
    assert.equal(ruin.children[0],mesh);
    assert.ok(requests.every(url=>!url.includes('apartment_rubbled')));
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
