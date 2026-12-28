const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {createGameState,stepGameState,fireSolution,buildingDamageStage,buildingProtection}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

// Actual game orders and ballistics, including the reload, scatter and setup.
// B3 is the same rotated plot seen in the player's East Knob screenshot.
function exercise(type,occupied=true,asDeployed=false) {
  const s=createGameState({autoStartBattle:true,seed:2026,
    oreliaLoadout:['otf_'+type],severiaLoadout:['sga_support']});
  const [a,d]=s.units,b=s.buildings.find(site=>site.id==='bunker_east_knob');
  // Keep a pristine reference for weapon calibration, independently of the
  // pre-battle strike in this scenario. The live plot is checked below.
  if (!asDeployed) Object.assign(b,{hp:b.maxHp,state:'intact'});
  function at(u,x,z) {
    Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true,waypoints:[],
      hullYaw:Math.PI,turretYaw:Math.PI,weaponYaw:Math.PI});
  }
  at(a,b.x,b.z+(type.includes('mortar')?90:35));
  at(d,b.x+(occupied?0:130),b.z);
  const cmd=(u,orderType)=>({cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,
    x:b.x,z:b.z,orderType,buildingId:b.id});
  stepGameState(s,occupied?[cmd(d,'GARRISON')]:[]);
  if(occupied) assert.equal(d.garrisonBuildingId,b.id);
  const fire=cmd(a,'FIRE');
  assert.equal(fireSolution(s,a,{x:b.x,z:b.z}).reason,null);
  const impacts=[];
  function run(ticks,order=fire) {
    for(let i=0;i<ticks && b.hp>0;i++) {
      stepGameState(s,i%360===0?[order]:[]);
      for(const e of s.events)if(e.type==='EXPLOSION')impacts.push({
        kind:e.kind,hp:b.hp,state:b.state,stage:buildingDamageStage(b),cover:d.cover,shock:d.suppression,health:d.hp,gunShock:a.suppression
      });
    }
    return impacts;
  }
  return {s,a,d,b,fire,run};
}

test('the air-struck B3 remains usable but falls to two direct tank HE hits',()=>{
  const {run,b,d}=exercise('tank',true,true);
  assert.equal(b.hp,200);
  assert.ok(Math.abs(d.cover-.576)<1e-6);
  const hits=run(500);
  assert.deepEqual(hits.map(i=>i.hp),[65,0]);
  assert.deepEqual(hits.map(i=>i.stage),[3,4]);
  assert.equal(d.garrisonBuildingId,null);
  assert.equal(b.state,'rubbled');
});

test('tank HE progressively opens an intact bunker and dislodges the MG team',()=>{
  const {run,d,b}=exercise('tank');
  const impacts=run(500);
  // Previously six direct impacts still left 170 HP and a garrison on 396 HP.
  assert.deepEqual(impacts.map(i=>i.hp),[365,230,95,0]);
  assert.deepEqual(impacts.map(i=>i.stage),[1,2,3,4]);
  assert.deepEqual(impacts.map(i=>i.state),['intact','cutaway2','cutaway2','rubbled']);
  assert.ok(impacts[0].cover<.8 && impacts[1].cover<impacts[0].cover && impacts[2].cover<impacts[1].cover);
  assert.ok(impacts[0].shock>=30 && impacts[2].shock>=58);
  assert.equal(d.garrisonBuildingId,null);
  assert.deepEqual(b.garrisonIds,[]);
  assert.ok(d.hp>0 && d.hp<350);
});

test('a critical casemate holds a panicked team until the roof actually gives way',()=>{
  const {s,b,d}=exercise('tank');
  b.hp=145;
  b.state='cutaway2';
  d.suppression=90;
  const strike=()=>{
    s.pendingStrikes.push({strikeKind:'he',faction:'orelia',x:b.x,z:b.z,
      caliberMm:120,radius:22,scatter:0,shellsLeft:1,nextShellTick:s.tick+1});
    stepGameState(s);
  };
  strike();
  assert.equal(b.hp,50);
  assert.equal(d.moraleState,'Panicked');
  assert.equal(d.garrisonBuildingId,b.id);
  assert.equal(d.cover,buildingProtection(b));
  assert.ok(!s.events.some(e=>e.type==='BUILDING_DAMAGED'));
  strike();
  assert.equal(s.events.filter(e=>e.type==='BUILDING_RUBBLED').length,1);
  assert.equal(d.garrisonBuildingId,null);
  assert.deepEqual(b.garrisonIds,[]);
});

test('100 mm and 122 mm direct-fire guns can break a bunker with HE',()=>{
  for(const [type,rounds] of [['at_gun',6],['field_gun',3]]){
    const {run,b,d}=exercise(type);
    // Isolate the HE-to-concrete test. An armed MG can now spot the exposed
    // gun at this flank angle and end the engagement before the sixth round.
    d.ammo=0;
    const hits=run(700);
    assert.equal(hits.length,rounds);
    assert.equal(b.hp,0);
    assert.ok(hits.every(e=>e.kind==='gun_he'));
  }
});

test('the live MG in East Knob can return fire against the same exposed flanking gun',()=>{
  const {a,b,d,run}=exercise('at_gun');
  const ammo=d.ammo;
  const impacts=run(700);
  // Check return fire during the exchange. The gun can recover and finish
  // the bunker once HE pins its occupants.
  assert.ok(impacts.some(i=>i.hp>0 && i.gunShock>40));
  assert.ok(d.ammo<ammo && a.hp<a.maxHp-50);
  assert.ok(b.hp>0 || impacts.length===6);
});

test('mortars chip concrete, smoke leaves it intact and 82 mm does more damage than 60 mm',()=>{
  const light=exercise('mortar_light'),medium=exercise('mortar_medium'),smoke=exercise('mortar_medium');
  light.run(330);medium.run(330);smoke.run(330,{...smoke.fire,orderType:'SMOKE_FIRE'});
  assert.equal(smoke.b.hp,500);
  assert.ok(medium.b.hp<light.b.hp && light.b.hp<500 && medium.b.hp>350);
});

test('a breach team can fire directly at the structure without using hidden occupancy',()=>{
  for(const occupied of [true,false]){
    const {run,a,b}=exercise('breach',occupied);
    const hits=run(1);
    assert.equal(hits[0].kind,'thermobaric');
    assert.equal(a.breachCharges,2);
    assert.equal(b.hp,380);
  }
  const blocked=exercise('breach');
  blocked.s.smokes.push({x:blocked.b.x,z:blocked.b.z,radius:20,maxRadius:20,density:1,ttl:900,maxTtl:900});
  blocked.run(10);
  assert.equal(blocked.a.breachCharges,3);
  assert.equal(blocked.b.hp,500);
});

test('rifles cannot demolish and autocannon bursts cannot heal a badly damaged bunker',()=>{
  const rifle=exercise('rifle'),ifv=exercise('ifv');
  rifle.run(145);
  const stages=[];
  for(let i=0;i<145;i++) {
    stepGameState(ifv.s,i ? [] : [ifv.fire]);
    for(const e of ifv.s.events) if(e.type==='BUILDING_DAMAGED') stages.push(e.stage);
  }
  assert.equal(rifle.b.hp,500);
  assert.ok(ifv.b.hp<500);
  assert.deepEqual(stages,[1]);
  ifv.b.hp=95;
  ifv.b.state='cutaway2';
  ifv.run(145);
  assert.equal(ifv.b.hp,95);
});

test('fire preview reports remaining concrete, charge use and nearby friendlies without exposing occupants',()=>{
  const {drawFireLanes}=require('./fieldMap.js');
  const {buildingLabel,buildingIntel}=require('./garrison.js');
  const ctx=new Proxy({}, {get:()=>()=>{}});
  for(const occupied of [true,false]){
    const {s,a,b}=exercise('breach',occupied);
    b.hp=230;
    b.state='cutaway2';
    s.units.push({...a,id:'friendly',x:b.x,z:b.z+10});
    const labels=[];
    drawFireLanes(ctx,s,[a],[],{x:b.x,z:b.z},(x,z)=>({x,y:z,visible:true}),
      (_,label)=>labels.push(label),a.faction);
    assert.match(labels.at(-1),/THERMOBARIC ×1.*STRUCTURE 46%.*FRIENDLIES/);
    assert.match(buildingLabel(b,buildingIntel(s,b,a.faction)),/Structure 46%/);
  }
});
