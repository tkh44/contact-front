const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,shotBlockPoint,hasClearShot,computeStateHash,SIM_TICK_RATE} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');
const {buildingIntel,buildingLabel,windowSlots,watching,canEnter} = require('./garrison.js');
const {interior} = require('./buildingInterior.js');

function battle() {
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']});
  const b = s.buildings.find(b=>b.id==='bldg_house_sb_west');
  const [u,e]=s.units;
  for (const [a,z] of [[u,b.z+7],[e,b.z+42]]) {
    Object.assign(a,{x:b.x,z,y:getElevationAt(b.x,z),holdFire:true});
  }
  return {s,b,u,e};
}

const go=(u,b,orderType='GARRISON',facingYaw=0)=>({
  cmd:'ORDER_UNITS', faction:u.faction, unitIds:[u.id],buildingId:b.id,orderType,facingYaw,x:b.x,z:b.z
});

test('roof height and squad places are independent, with no enemy reservation or occupancy leaks',()=>{
  const {s,b,u,e}=battle();
  const empty=buildingIntel(s,b,u.faction);
  assert.match(buildingLabel(b,empty), /2 floors · 0\/2/);
  const apartment=s.buildings.find(t=>t.stories===4);
  assert.match(buildingLabel(apartment,empty),/4 floors · 0\/2/);
  const concealed={...e,spottedByOrelia:false,garrisonBuildingId:b.id,waypoints:[{buildingId:b.id}]};
  const observed={...s,units:[u,concealed]};
  assert.deepEqual(buildingIntel(observed,b,u.faction,[go(e,b)]),empty);
  assert.equal(buildingIntel(observed,b,u.faction,[go(u,b)]).reserved,1);
  concealed.spottedByOrelia=true;
  assert.equal(buildingIntel(observed,b,u.faction).enemy,true);
  assert.equal(canEnter({...u,crewWeapon:'mortar'}),false);
  assert.equal(canEnter({...u,crewWeapon:'gun'}),false);
  assert.equal(canEnter({...u,crewWeapon:'mg'}),true);
});

test('a watch sector changes the actual windows and the view, while explicit Fire turns in place',()=>{
  const {s,b,u,e}=battle();
  stepGameState(s,[go(u,b)]);
  assert.equal(u.garrisonBuildingId,b.id);
  assert.equal(e.spottedByOrelia,true);
  assert.ok(u.soldiers.every(a=>a.worldZ>b.z));
  stepGameState(s,[go(u,b,'GARRISON',Math.PI)]);
  assert.ok(u.soldiers.every(a=>a.worldZ<b.z));
  assert.equal(e.spottedByOrelia,false);
  assert.equal(watching(u,{x:b.x,z:b.z+11}),true);
  stepGameState(s,[{cmd:'ORDER_UNITS',orderType:'FIRE',faction:u.faction,unitIds:[u.id],x:b.x,z:e.z}]);
  assert.equal(u.garrisonBuildingId,b.id);
  assert.equal(u.windowYaw,0);
  assert.equal(e.spottedByOrelia,true);
  assert.ok(u.fireOrder);
});

test('rotated room firing positions stay in the footprint, across all roofs and both teams',()=>{
  const {s}=battle();
  for (const b of s.buildings.filter(b=>b.garrisonable)) {
    b.garrisonIds=['first','second'];
    for (let i=0;i<16;i++) {
      const slots=b.garrisonIds.flatMap(id=>windowSlots(b,i*Math.PI/8,12,id));
      const c=Math.cos(b.rotY||0),r=Math.sin(b.rotY||0);
      for (const p of slots) {
        const dx=p.x-b.x,dz=p.z-b.z;
        assert.ok(Math.abs(dx*c+dz*r)<b.width/2 && Math.abs(dz*c-dx*r)<b.depth/2);
      }
      assert.equal(new Set(slots.map(p=>[p.x,p.z].join())).size,24);
    }
  }
});

function breachScenario() {
  const ctx=battle(), {s,b,u,e}=ctx;
  e.z=b.z-7;
  stepGameState(s,[go(e,b)]);
  assert.equal(e.garrisonBuildingId,b.id);
  stepGameState(s,[go(u,b)]);
  assert.ok(!u.breach && !u.garrisonBuildingId);
  assert.equal(e.garrisonBuildingId,b.id);
  stepGameState(s,[go(u,b,'ASSAULT')]);
  assert.ok(u.breach && u.breach.progress>0 && u.breach.progress<.1);
  assert.ok(s.events.some(ev=>ev.type==='BUILDING_BREACH' && ev.defending));
  return ctx;
}

test('assault is interruptible, respects pinning and can be called off',()=>{
  const {s,u,b,e}=breachScenario();
  const initial=u.breach.progress;
  u.suppression=70;
  stepGameState(s);
  assert.equal(u.breach.progress,initial);
  stepGameState(s,[go(u,b,'STOP')]);
  assert.equal(u.breach,null);
  assert.equal(e.garrisonBuildingId,b.id);
});

test('a successful assault forces a withdrawal, without killing the entire garrison or teleporting on first contact',()=>{
  const {s,u,b,e}=breachScenario();
  let cleared=false;
  for(let i=0;i<12*SIM_TICK_RATE;i++) {
    stepGameState(s);
    if(s.events.some(ev=>ev.type==='BUILDING_CLEARED')) {cleared=true;break;}
  }
  assert.ok(cleared);
  assert.equal(u.garrisonBuildingId,b.id);
  assert.deepEqual(b.garrisonIds,[u.id]);
  assert.ok(!e.garrisonBuildingId && e.alive && e.suppression>55);
  const hash=computeStateHash(s);
  assert.equal(computeStateHash(JSON.parse(JSON.stringify(s))),hash);
});

test('a collapse cancels even a pinned breach and releases the surviving garrison',()=>{
  const {s,b,u,e}=breachScenario();
  u.suppression=70;
  b.state='rubbled'; b.hp=0;
  stepGameState(s);
  assert.equal(u.breach,null);
  assert.equal(e.garrisonBuildingId,null);
  assert.equal(b.garrisonIds.length,0);
});

test('the fire preview selects the nearest actual obstruction at the wall or smoke edge',()=>{
  const {s,b}=battle();
  const from={x:b.x,z:b.z+35},to={x:b.x,z:b.z-18};
  assert.equal(hasClearShot(s,from,to),false);
  const wall=shotBlockPoint(s,from,to);
  assert.ok(Math.abs(wall.z-b.z-b.depth/2)<.001);
  s.smokes=[{x:b.x,z:b.z+18,radius:5,density:1}];
  const smoke=shotBlockPoint(s,from,to);
  assert.ok(Math.abs(smoke.z-b.z-18-4.6)<.001 && smoke.t<wall.t);
  s.smokes.length=0;
  b.state='rubbled';
  assert.equal(shotBlockPoint(s,from,to),null);
});

test('rooms have open floors, doorways and sills in one opaque draw call',()=>{
  const {s}=battle();
  for (const b of s.buildings.filter(b=>b.kind==='house'||b.kind==='silo')) {
    const room=interior(b);
    room.geometry.computeBoundingBox();
    assert.ok(room.isMesh && room.material.vertexColors);
    assert.ok(room.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(room.geometry.boundingBox.max.y < 2.5);
    assert.ok(room.geometry.attributes.position.count > 600);
    room.geometry.dispose();room.material.dispose();
  }
});
