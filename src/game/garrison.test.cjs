const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,shotBlockPoint,hasClearShot,computeStateHash,SIM_TICK_RATE,createReplayRecorder} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');
const {buildingIntel,buildingLabel,windowSlots,watching,canEnter,firingPort} = require('./garrison.js');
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

test('a primary watch changes windows without blinding the rear, while explicit Fire turns in place',()=>{
  const {s,b,u,e}=battle();
  stepGameState(s,[go(u,b)]);
  assert.equal(u.garrisonBuildingId,b.id);
  assert.equal(e.spottedByOrelia,true);
  assert.ok(u.soldiers.every(a=>a.worldZ>b.z));
  stepGameState(s,[go(u,b,'GARRISON',Math.PI)]);
  assert.ok(u.soldiers.every(a=>a.worldZ<b.z));
  assert.equal(e.spottedByOrelia,true);
  assert.ok(u.holdFire && !u.autoTargetId);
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

function perimeter(side,faces,opts={}) {
  const roster=tag=>faces.map(()=>tag+'_rifle');
  const s=createGameState({...opts,autoStartBattle:true,
    oreliaLoadout:side==='orelia'?['otf_rifle']:roster('otf'),
    severiaLoadout:side==='severia'?['sga_rifle']:roster('sga')});
  const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
  const u=s.units.find(u=>u.faction===side),enemies=s.units.filter(e=>e!==u);
  Object.assign(u,{x:b.x,z:b.z+7,y:getElevationAt(b.x,b.z+7)});
  enemies.forEach((e,i)=>{
    const yaw=faces[i]*Math.PI/2,x=b.x+42*Math.sin(yaw),z=b.z+42*Math.cos(yaw);
    Object.assign(e,{x,z,y:getElevationAt(x,z),holdFire:true});
  });
  stepGameState(s,[go(u,b)]);
  assert.equal(u.garrisonBuildingId,b.id);
  const shots=(n,order)=>Array.from({length:n},(_,i)=>{
    stepGameState(s,!i && order?[order]:[]);
    return s.events.filter(e=>e.type==='TRACER' && e.unitId===u.id);
  }).flat();
  return {s,u,b,enemies,shots};
}

for(const side of ['orelia','severia']) {
  test(side+' rifle teams defend every open wall without a facing order',()=>{
    for(let face=0;face<4;face++) {
      const {u,b,enemies:[e],shots}=perimeter(side,[face]);
      const port=firingPort(b,e);
      assert.equal(port.side,face);
      const hits=shots(120);
      assert.ok(hits.length>2);
      assert.ok(hits.every(h=>Math.hypot(h.fromX-port.x,h.fromZ-port.z)<.01));
      assert.equal(u.windowYaw,0);
      assert.equal(u.autoTargetId,e.id);
      assert.ok(u.soldiers.some(m=>Math.hypot(m.worldX-port.x,m.worldZ-port.z)<2));
    }
  });
  test(side+' rifle files share one cadence across opposite façades and obey focus and smoke',()=>{
    const {s,u,b,enemies:[front,rear],shots}=perimeter(side,[0,2]);
    const ammo=u.ammo,events=shots(150);
    assert.equal(events.length,ammo-u.ammo);
    assert.ok(events.length>=7 && events.length<=12);
    for(const sign of [-1,1]){
      assert.ok(events.filter(e=>sign*(e.fromZ-b.z)>0 && sign*(e.toZ-b.z)>0).length>=3);
      assert.ok(u.soldiers.filter(m=>sign*(m.worldZ-b.z)>0).length>=4);
    }
    const focused=shots(60,{cmd:'ORDER_UNITS',faction:side,unitIds:[u.id],orderType:'FIRE',
      targetUnitId:rear.id,x:rear.x,z:rear.z});
    assert.ok(focused.length && focused.every(e=>e.toZ<b.z));
    s.smokes.push({x:b.x,z:b.z-22,radius:8,maxRadius:8,density:1,ttl:900,maxTtl:900});
    const obscured=shots(100);
    assert.ok(!u.fireOrder && obscured.length && obscured.every(e=>e.toZ>b.z));
    assert.equal(u.autoTargetId,front.id);
    assert.ok(!u.windowPorts.some(p=>p.targetId===rear.id));
  });
}

test('an opening offset from a clear center line still checks the actual exit against solid obstacles',()=>{
  const {s,b,u,enemies:[e]}=perimeter('orelia',[0]);
  e.x+=10;
  const p=firingPort(b,e);
  const x=p.x+(e.x-p.x)*.1,z=p.z+(e.z-p.z)*.1;
  assert.ok(hasClearShot(s,u,e));
  s.buildings.push({id:'pillar',x,z,width:.44,depth:.44,height:20,rotY:0});
  assert.ok(hasClearShot({...s,garrisonVersion:1},u,e));
  assert.ok(!hasClearShot(s,u,e));
  const hit=shotBlockPoint(s,u,e);
  assert.equal(hit.reason,'BLOCKED');
  assert.ok(Math.abs(hit.x-x)<=.221 && Math.abs(hit.z-z)<=.221);
});

test('non-square rotated rooms use the face a ray exits and avoid solid corners, posts and rear door jambs',()=>{
  for(const kind of ['house','bunker'])for(const rotY of [0,.77,2.42]){
    const b={kind,rotY,x:-30,z:21,width:24,depth:10};
    const c=Math.cos(rotY),s=Math.sin(rotY);
    const at=(x,z)=>({x:b.x+x*c-z*s,z:b.z+x*s+z*c});
    for(const [x,z,face] of [[80,45,0],[80,20,1],[0,-30,2],[-80,20,3]]){
      const p=firingPort(b,at(x,z));
      assert.equal(p.side,face);
      const along=Math.abs((p.x-b.x)*Math.cos(p.yaw)-(p.z-b.z)*Math.sin(p.yaw));
      assert.ok(along<(face%2?b.depth:b.width)/2-.88);
    }
  }
});

test('previous saves retain the single-sector interpretation upon replay and resume',()=>{
  const previous={ruleset:3,combatVersion:2};
  const resumed=createReplayRecorder(previous).toJSON().initialOpts;
  for(const opts of [previous,resumed]){
    const {s,u,enemies:[e],shots}=perimeter('orelia',[2],opts);
    assert.equal(s.garrisonVersion,1);
    assert.ok(hasClearShot(s,u,e) && !e.spottedByOrelia);
    assert.equal(shots(120).length,0);
  }
  assert.equal(createReplayRecorder({}).toJSON().initialOpts.garrisonVersion,2);
});

test('the round Vale tower uses its six radial openings, including the turned door',()=>{
  const b={x:-36,z:-18,kind:'windmill'};
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3-.28;
    const port=firingPort(b,{x:b.x+60*Math.sin(a),z:b.z+60*Math.cos(a)});
    assert.equal(port.side,i);
    assert.ok(Math.abs(port.yaw-a)<1e-6);
    assert.ok(Math.abs(Math.hypot(port.x-b.x,port.z-b.z)-4.6)<1e-5);
  }
});

test('two fully occupied teams responding to different threats share no movement or firing station',()=>{
  const {b}=battle();
  b.garrisonIds=['first','second'];
  const ports=[0,1,2,3].map(i=>firingPort(b,
    {x:b.x+40*Math.sin(i*Math.PI/2),z:b.z+40*Math.cos(i*Math.PI/2)}));
  const lead=ports.slice(0,2),rear=ports.slice(2);
  const places=windowSlots(b,0,12,'first',0,lead).concat(windowSlots(b,Math.PI,12,'second',0,rear,lead));
  assert.equal(new Set(places.map(p=>[p.x,p.z].join())).size,24);
});
