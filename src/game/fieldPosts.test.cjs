const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {createGameState, stepGameState, previewDeploySpot}=require('./simCore.js');
const {buildingIntel,buildingLabel,windowSlots}=require('./garrison.js');
const {getElevationAt}=require('./mapData.js');
const {isInsideBuilding}=require('./buildingFootprint.js');

const go=(u,p,orderType='GARRISON',yaw=1.6)=>({cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,
  x:p.x,z:p.z,buildingId:p.id,orderType,facingYaw:yaw});
function match(autoStartBattle=true) {
  const s=createGameState({autoStartBattle,seed:2026});
  for(const u of s.units)u.holdFire=true;
  return s;
}
test('five open FOBs have unique ground stations for two full squads without adding solid buildings',()=>{
  const s=match();
  assert.equal(s.buildings.length,31);
  assert.equal(s.fieldPosts.length,5);
  for(const p of s.fieldPosts){
    p.garrisonIds=['a','b'];
    const positions=[...windowSlots(p,0,12,'a'),...windowSlots(p,Math.PI,12,'b')];
    assert.equal(positions.length,24);
    positions.forEach(({x,z},i)=>{
      assert.ok(isInsideBuilding(p,x,z));
      for(const other of positions.slice(i+1))assert.ok(Math.hypot(x-other.x,z-other.z)>1.5);
    });
  }
});
test('placement preview leaves the relay free, placement reserves a team, leaving frees it',()=>{
  const s=match(false),u=s.units.find(u=>u.typeId==='otf_rifle'),p=s.fieldPosts[0];
  const result=previewDeploySpot(s,u,p.x,p.z,0,{buildingId:p.id});
  assert.ok(result.valid);
  assert.equal(result.losRange,u.sightRange);
  assert.deepEqual(p.garrisonIds,[]);
  const place={cmd:'DEPLOY_PLACE',unitId:u.id,faction:u.faction,x:p.x,z:p.z,buildingId:p.id};
  stepGameState(s,[place]);
  assert.equal(u.garrisonBuildingId,p.id);
  assert.deepEqual(p.garrisonIds,[u.id]);
  stepGameState(s,[{...place,x:p.x-22,buildingId:null}]);
  assert.equal(u.garrisonBuildingId,null);
  assert.deepEqual(p.garrisonIds,[]);
});
test('both sides can occupy, face, hold and vacate every post on foot',()=>{
  for(const side of ['orelia','severia'])for(let i=0;i<5;i++){
    const s=match(),p=s.fieldPosts[i];
    const u=s.units.find(u=>u.faction===side && !u.garrisonBuildingId && !u.isVehicle && !u.crewWeapon);
    // Isolate station access from other squads returning fire across the yard.
    s.units=[u,s.units.find(v=>v.faction!==side && !v.garrisonBuildingId && !v.isVehicle)];
    Object.assign(s.units[1],{x:side==='orelia'?420:-420,z:270,waypoints:[]});
    Object.assign(u,{x:p.x,z:p.z+12,y:getElevationAt(p.x,p.z+12),waypoints:[],holdFire:true});
    stepGameState(s,[go(u,p)]);
    for(let j=0;j<250&&!u.garrisonBuildingId;j++)stepGameState(s,[]);
    assert.equal(u.garrisonBuildingId,p.id,side+' '+p.name);
    assert.equal(u.y,getElevationAt(p.x,p.z));
    assert.ok(u.cover>=.70 && u.soldiers.every(a=>a.coverKind==='sandbag'));
    const x=u.soldiers[0].worldX;
    stepGameState(s,[go(u,p,'GARRISON',-1.6)]);
    assert.notEqual(u.soldiers[0].worldX,x);
    assert.match(buildingLabel(p,buildingIntel(s,p,side)),/FOB .*1\/2/);
    stepGameState(s,[go(u,{x:p.x,z:p.z+20},'MOVE')]);
    assert.equal(u.garrisonBuildingId,null);
    assert.ok(Math.hypot(u.x-p.x,u.z-p.z)<1);
    assert.deepEqual(p.garrisonIds,[]);
  }
});
