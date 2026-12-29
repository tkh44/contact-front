'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,projectRoutes,computeStateHash,createReplayRecorder,stepReplayPlayback}=require('./simCore.js');
const {getElevationAt,isWaterAt}=require('./mapData.js');
const {isInsideBuilding}=require('./buildingFootprint.js');

const options={autoStartBattle:true,seed:2026,battlefieldVersion:4,movementVersion:2,
  oreliaLoadout:['otf_rifle','otf_breach','otf_scout','otf_engineer','otf_support','otf_atgm','otf_command'],
  severiaLoadout:['sga_rifle']};
function fixture(version=4) {
  const s=createGameState({...options,battlefieldVersion:version});
  const us=s.units.filter(u=>u.faction==='orelia'),enemy=s.units.at(-1);
  const b=s.buildings.find(b=>b.id==='bldg_house_street_w1');
  const neighbor=s.buildings.find(b=>b.id==='bldg_house_bakery');
  for(const [i,u] of us.entries()) {
    const x=b.x-20+i*6,z=b.z+60;
    Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true});
  }
  enemy.holdFire=true;
  const order=(teams=us,orderType='GARRISON')=>({cmd:'ORDER_UNITS',faction:'orelia',unitIds:teams.map(u=>u.id),
    x:b.x,z:b.z,buildingId:b.id,orderType});
  return {s,us,enemy,b,neighbor,order};
}

for (const kind of ['MOVE','ASSAULT','GARRISON']) test(kind+' fills the requested building and spreads overflow to nearby shelter',()=>{
  const {s,us,b,neighbor,order}=fixture();
  const cmd=order(us,kind);
  const before=computeStateHash(s);
  const preview=projectRoutes(s,[],new Map(),cmd);
  const last=us.at(-1);
  assert.deepEqual(projectRoutes(s,[],null,cmd,{onlyUnitId:last.id}).get(last.id),preview.get(last.id));
  assert.equal(computeStateHash(s),before);
  stepGameState(s,[cmd]);
  const events=s.events.filter(e=>e.type==='GARRISON_REDIRECT');
  assert.equal(events.length,5);
  assert.ok(!s.events.some(e=>e.type==='ORDER_REJECTED'));
  for(const u of us) assert.deepEqual(u.waypoints.at(-1),preview.get(u.id).at(-1));
  for(const u of us.slice(0,2)) {
    assert.equal(u.waypoints.at(-1).buildingId,b.id);
    assert.equal(u.order,kind);
  }
  assert.equal(events.filter(e=>e.assignedBuildingId===neighbor.id).length,2);
  const ground=events.filter(e=>e.assignedBuildingId===null);
  assert.equal(ground.length,3);
  for(const e of ground) {
    assert.equal(e.buildingId,b.id);
    assert.ok(Math.hypot(e.x-b.x,e.z-b.z)<=30 && !isWaterAt(e.x,e.z));
    assert.ok(!s.buildings.some(site=>!site.passable && site.state!=='rubbled' && isInsideBuilding(site,e.x,e.z,3)));
    assert.ok(ground.every(other=>other===e || Math.hypot(e.x-other.x,e.z-other.z)>=9));
  }
  if(kind==='GARRISON') {
    while(!s.done && s.tick<1300) stepGameState(s);
    assert.equal(b.garrisonIds.length,2);
    assert.equal(neighbor.garrisonIds.length,2);
    assert.ok(us.every(u=>!u.waypoints.length));
    for(const e of ground) {
      const u=us.find(u=>u.id===e.unitId);
      assert.deepEqual([u.x,u.z],[e.x,e.z]);
    }
  }
});

test('hidden defenders cannot alter the preview, spotted hostile or crumbling neighboring sites are avoided',()=>{
  const {s,enemy,neighbor,order}=fixture();
  const preview=()=>projectRoutes(s,[],null,order());
  const empty=preview();
  neighbor.garrisonIds.push(enemy.id);
  Object.assign(enemy,{x:neighbor.x,z:neighbor.z,garrisonBuildingId:neighbor.id,spottedByOrelia:false});
  assert.deepEqual(preview(),empty);
  const takesNeighbor=()=>[...preview().values()].some(path=>path.at(-1)?.buildingId===neighbor.id);
  enemy.spottedByOrelia=true;
  assert.equal(takesNeighbor(),false);
  enemy.spottedByOrelia=false;
  neighbor.hp=neighbor.maxHp*.1;
  assert.equal(takesNeighbor(),false);
});

test('hostile target still takes the ordered assault, queued reservations count and STOP frees a slot',()=>{
  const {s,us,b,enemy,order}=fixture();
  Object.assign(enemy,{garrisonBuildingId:b.id,x:b.x,z:b.z,spottedByOrelia:true});
  b.garrisonIds.push(enemy.id);
  const wait={...order([us[0]],'MOVE'),x:b.x,z:b.z+25,buildingId:null};
  const saved={...order([us[0]],'ASSAULT'),queue:true};
  const assault=order(us.slice(1,5),'ASSAULT');
  const preview=projectRoutes(s,[wait,saved],null,assault);
  assert.ok(preview.get(us[0].id).length>1);
  for(const u of us.slice(0,2)) {
    assert.equal(preview.get(u.id).at(-1).buildingId,b.id);
    assert.equal(preview.get(u.id).at(-1).orderType,'ASSAULT');
  }
  assert.notEqual(preview.get(us[2].id).at(-1).buildingId,b.id);
  const stopped=projectRoutes(s,[wait,saved,order([us[0]],'STOP')],null,assault);
  assert.equal(stopped.get(us[2].id).at(-1).buildingId,b.id);
});

test('v3 recordings and full buildings with a single ordered team retain the original rejection',()=>{
  for (const version of [3,4]) {
    const {s,us,order}=fixture(version);
    stepGameState(s,version===3?[order(us.slice(0,3))]:[order(us.slice(0,2)),order([us[2]])]);
    assert.ok(s.events.some(e=>e.reason==='GARRISON_FULL' && e.unitId===us[2].id));
    assert.ok(!s.events.some(e=>e.type==='GARRISON_REDIRECT'));
  }
});

test('replay retains group assignments without a separate reservation table',()=>{
  const s=createGameState(options),rec=createReplayRecorder(options);
  const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
  const orders=[{cmd:'ORDER_UNITS',faction:'orelia',unitIds:s.units.slice(0,5).map(u=>u.id),
    x:b.x,z:b.z,buildingId:b.id,orderType:'GARRISON'}];
  rec.record(1,orders);
  stepGameState(s,orders);
  assert.equal(s.events.filter(e=>e.type==='GARRISON_REDIRECT').length,3);
  const tape=JSON.parse(JSON.stringify(rec.finalize(s)));
  const copy=stepReplayPlayback(tape,1);
  assert.equal(computeStateHash(copy),tape.finalHash);
  assert.deepEqual(copy.units.map(u=>u.waypoints),s.units.map(u=>u.waypoints));
});
