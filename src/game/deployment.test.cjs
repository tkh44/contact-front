'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

// Map constants and terrain masks are built once per module graph.
const map = process.argv[2] || 'siversk';
process.env.CONTACT_FRONT_MAP = map;
require('./runSimCli.js');
if (process.argv[3] === 'river') {
  // Extend the test zone over one real river cell, leaving all terrain queries intact.
  const terrain = require('./mapData.js');
  const exports = { ...terrain, isInSetupZone: (side,x,z) =>
    (x === 100 && z === 0) || terrain.isInSetupZone(side,x,z) };
  test.mock.module('./mapData.js', { exports });
}
const { createGameState, stepGameState, createReplayRecorder, stepReplayPlayback, computeStateHash,
  DEPLOY_PRESETS, DEPLOY_PRESET_IDS, computeDeployPresetLayout, previewDeploySpot, sampleDeployLosArc,
  isInsideBuilding } = require('./simCore.js');
const { MAP_BOUNDS, SETUP_ZONES, clampToSetupZone, isInSetupZone, isWaterAt,
  getElevationAt, getSpeedMultiplierAt } = require('./mapData.js');
const { GARRISON_CAPACITY, canEnter, windowSlots } = require('./garrison.js');

function place(unit, x, z, extra = {}) {
  return { cmd:'DEPLOY_PLACE', unitId:unit.id, faction:unit.faction, x, z, ...extra };
}
function order(units, orderType, extra = {}) {
  return { cmd:'ORDER_UNITS', unitIds:units.map(u=>u.id), faction:units[0].faction, orderType, ...extra };
}
function house(state, x = 100, z = 255) {
  const b = { ...state.buildings[0], id:'test_house', x, z, rotY:.42, garrisonIds:[] };
  state.buildings.push(b);
  return b;
}
function assertRejected(s, u, cmd, reason) {
  const start = [u.x,u.y,u.z,u.garrisonBuildingId];
  const before = structuredClone(s);
  const p = previewDeploySpot(s, u.id, cmd.x, cmd.z, cmd.facingYaw, cmd);
  assert.deepEqual(s,before);
  assert.equal(p.valid,false);
  assert.equal(p.reason,reason);
  assert.ok(p.reasonText);
  stepGameState(s,[cmd]);
  assert.ok(s.events.some(e=>e.type==='ORDER_REJECTED' && e.reason===reason && e.unitId===u.id));
  assert.deepEqual([u.x,u.y,u.z,u.garrisonBuildingId],start);
}

function verifyLayout(s, faction, presetId) {
  const units = s.units.filter(u=>u.faction===faction && u.alive && !u.isConvoy);
  const before = structuredClone(s);
  const layout = computeDeployPresetLayout(s,faction,presetId);
  assert.deepEqual(layout,computeDeployPresetLayout(s,faction,presetId));
  assert.deepEqual(s,before);
  assert.equal(layout.presetId,presetId);
  assert.deepEqual(layout.placements.map(p=>p.unitId).sort(),units.map(u=>u.id).sort());
  const taken = s.units.filter(u=>u.alive && u.isConvoy);
  const houses = new Map();
  const ambush = presetId==='ambush_line';
  for (const p of layout.placements) {
    const u = units.find(u=>u.id===p.unitId);
    const {x,z} = p;
    assert.ok(isInSetupZone(faction,x,z));
    assert.ok(x>=MAP_BOUNDS.minX+4 && x<=MAP_BOUNDS.maxX-4 && z>=MAP_BOUNDS.minZ+4 && z<=MAP_BOUNDS.maxZ-4);
    assert.ok(Math.cos(p.facingYaw)*(faction==='orelia'?-1:1)>=0);
    assert.equal(p.holdFire,ambush);
    assert.equal(p.pose,u.modelKey==='atgm'?'atgm':ambush && !u.isVehicle?'prone':'standing');
    if (p.garrisonBuildingId) {
      const b = s.buildings.find(b=>b.id===p.garrisonBuildingId);
      assert.ok(ambush && canEnter(u) && b.garrisonable && b.state!=='rubbled');
      assert.deepEqual([x,z],[b.x,b.z]);
      houses.set(b.id,(houses.get(b.id)||0)+1);
      assert.ok(houses.get(b.id)<=GARRISON_CAPACITY);
      continue;
    }
    assert.ok(!isWaterAt(x,z) && getSpeedMultiplierAt(x,z,u)>0);
    assert.ok(!s.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,x,z,u.isVehicle?3.2:1.8)));
    for (const prop of s.props) assert.ok(Math.hypot(x-prop.x,z-prop.z)>=prop.radius+(u.isVehicle?3:2));
    for (const other of taken)
      assert.ok(Math.hypot(x-other.x,z-other.z)>=(u.isVehicle && other.isVehicle?9.5:8));
    taken.push({x,z,isVehicle:u.isVehicle});
  }
  const available = s.buildings.filter(b=>b.garrisonable && b.state!=='rubbled' && isInSetupZone(faction,b.x,b.z));
  if (ambush && available.length && units.some(canEnter)) {
    const front = available.sort((a,b)=>Math.abs(a.z)-Math.abs(b.z))[0];
    assert.ok(houses.has(front.id));
  }
  return layout.placements;
}

if (process.argv[3] === 'river') {
  const s = createGameState();
  assert.ok(isWaterAt(100,0) && isInSetupZone('orelia',100,0));
  assertRejected(s,s.units[0],place(s.units[0],100,0),'BLOCKED_TERRAIN');
  return;
}

for (const faction of ['orelia','severia']) {
  test(map+' '+faction+' applies and replays all five formations', () => {
    const centroids = {};
    for (const presetId of DEPLOY_PRESET_IDS) {
      const opts = {seed:8539,playerFaction:faction};
      const s = createGameState(opts);
      const log = createReplayRecorder(opts);
      const trucks = s.units.filter(u=>u.isConvoy).map(u=>[u.id,u.x,u.z]);
      const placements = verifyLayout(s,faction,presetId);
      centroids[presetId] = placements.reduce((sum,p)=>sum+p.x,0)/placements.length;
      const commands = [{cmd:'APPLY_DEPLOY_PRESET',faction,presetId}];
      log.record(1,commands);
      stepGameState(s,commands);
      assert.equal(s.tick,0);
      assert.ok(s.events.some(e=>e.type==='DEPLOY_PRESET_APPLIED' && e.faction===faction && e.presetId===presetId));
      assert.ok(!s.events.some(e=>e.type==='ORDER_REJECTED'));
      assert.deepEqual(s.units.filter(u=>u.isConvoy).map(u=>[u.id,u.x,u.z]),trucks);
      for (const p of placements) {
        const u = s.units.find(u=>u.id===p.unitId);
        assert.deepEqual([u.x,u.z,u.hullYaw,u.pose,u.holdFire,u.garrisonBuildingId],
          [p.x,p.z,p.facingYaw,p.pose,p.holdFire,p.garrisonBuildingId]);
        assert.equal(u.deployProne,p.pose==='prone' && canEnter(u) && !p.garrisonBuildingId);
        assert.deepEqual([u.order,u.waypoints.length,u.carrierId,u.passengerId,u.boardTargetId],['IDLE',0,null,null,null]);
        if (p.garrisonBuildingId) assert.ok(s.buildings.find(b=>b.id===p.garrisonBuildingId).garrisonIds.includes(u.id));
      }
      const start = [{cmd:'START_BATTLE'}];
      log.record(1,start);
      stepGameState(s,start);
      for (let i=0;i<30;i++) stepGameState(s);
      const replay = JSON.parse(JSON.stringify(log.finalize(s)));
      const playback = stepReplayPlayback(replay,s.tick);
      assert.equal(computeStateHash(playback),replay.finalHash,presetId);
      assert.deepEqual(playback.units,s.units);
    }
    assert.ok(Math.abs(centroids.center)<40);
    assert.ok(centroids.left_flank * centroids.right_flank < 0);
    assert.equal(Math.sign(centroids.left_flank),faction==='orelia'?-1:1);
  });

  test(map+' '+faction+' finds legal slots for 22 units, including dense vehicle ranks', () => {
    const s = createGameState();
    const army = s.units.filter(u=>u.faction===faction && !u.isConvoy);
    const armor = army.find(u=>u.isVehicle);
    const squad = army.find(canEnter);
    // Broken Axle locks its loadouts, so extend the roster after creation.
    for (let i=army.length;i<22;i++) {
      s.units.push({...structuredClone(i%4?armor:squad),id:faction+'_'+(100+i)});
    }
    s.units.push({...structuredClone(armor),id:'dead',alive:false});
    for (const id of DEPLOY_PRESET_IDS) assert.equal(verifyLayout(s,faction,id).length,22);
  });
}

if (map === 'siversk') {
  test('water inside a setup zone is blocked in both preview and placement', () => {
    execFileSync(process.execPath,['--experimental-test-module-mocks',__filename,map,'river'],{stdio:'inherit'});
  });

  for (const other of ['orchard','axle']) test(other+' deployment in a fresh module graph', () => {
    const env = {...process.env,CONTACT_FRONT_MAP:other};
    delete env.NODE_TEST_CONTEXT;
    execFileSync(process.execPath,[__filename,other],{env,stdio:'inherit'});
  });

  test('preset metadata is immutable and rejected commands leave the formation intact', () => {
    assert.deepEqual(DEPLOY_PRESET_IDS,['default','center','left_flank','right_flank','ambush_line']);
    assert.deepEqual(DEPLOY_PRESETS.map(p=>p.id),DEPLOY_PRESET_IDS);
    assert.ok(Object.isFrozen(DEPLOY_PRESETS) && Object.isFrozen(DEPLOY_PRESET_IDS));
    assert.ok(DEPLOY_PRESETS.every(p=>Object.isFrozen(p) && p.label && p.description));
    const s = createGameState();
    const before = computeStateHash(s);
    stepGameState(s,[{cmd:'APPLY_DEPLOY_PRESET',faction:'orelia',presetId:'unknown'},
      {cmd:'APPLY_DEPLOY_PRESET',faction:'unknown',presetId:'center'}]);
    assert.equal(computeStateHash(s),before);
    assert.equal(s.events.length,0);
    stepGameState(s,[{cmd:'START_BATTLE'},{cmd:'APPLY_DEPLOY_PRESET',faction:'orelia',presetId:'center'}]);
    assert.ok(!s.events.some(e=>e.type==='DEPLOY_PRESET_APPLIED'));
  });

  test('building snap, second-row preview, changing watch sector, capacity and exit are instant', () => {
    const s = createGameState();
    const [a,b,c] = s.units;
    const home = house(s);
    for (const [i,u] of [a,b].entries()) {
      const cmd = i ? order([u],'GARRISON',{buildingId:home.id,facingYaw:1.4}) :
        place(u,home.x+2,home.z,{facingYaw:Math.PI*2+.1});
      const before = structuredClone(s);
      const p = previewDeploySpot(s,u,cmd.x,cmd.z,cmd.facingYaw,cmd);
      assert.deepEqual(s,before);
      assert.ok(p.valid && !p.reason && !p.reasonText);
      assert.equal(p.buildingId,home.id);
      assert.equal(p.coverKind,'building');
      assert.equal(p.losRange,u.sightRange+35);
      stepGameState(s,[cmd]);
      assert.ok(s.events.some(e=>e.type==='SQUAD_ENTER_BUILDING' && e.buildingId===home.id));
      assert.equal(u.garrisonBuildingId,home.id);
      assert.equal(u.garrisonedBuildingId,home.id);
      assert.deepEqual([u.x,u.z,u.y],[home.x,home.z,getElevationAt(home.x,home.z)+7.5]);
      assert.ok(Math.abs(u.windowYaw-(i?1.4:.1))<1e-8);
      assert.equal(u.pose,'crouched');
      assert.equal(u.cover,p.cover);
      assert.equal(u.coverQuality,'high');
      const slots = windowSlots(home,u.windowYaw,u.aliveCount,u.id).map(t=>[t.x,t.z]);
      assert.deepEqual(p.coverSpots.map(t=>[t.x,t.z]),slots);
      assert.deepEqual(u.soldiers.map(t=>[t.worldX,t.worldZ]),slots);
    }
    stepGameState(s,[order([a],'GARRISON',{buildingId:home.id,facingYaw:-1})]);
    assert.deepEqual([a.windowYaw,a.hullYaw,a.turretYaw,a.targetFacingYaw],[-1,-1,-1,-1]);
    assert.deepEqual(home.garrisonIds,[a.id,b.id]);
    assert.equal(s.events.length,0);
    assertRejected(s,c,place(c,home.x,home.z),'GARRISON_FULL');
    assertRejected(s,a,place(a,0,0,{buildingId:s.buildings[0].id}),'OUTSIDE_SETUP_ZONE');
    assertRejected(s,a,place(a,0,0,{buildingId:'missing'}),'GARRISON_UNAVAILABLE');
    stepGameState(s,[place(a,80,266)]);
    assert.deepEqual([a.garrisonBuildingId,a.garrisonedBuildingId,a.windowYaw],[null,null,null]);
    assert.deepEqual(home.garrisonIds,[b.id]);
    assert.equal(a.y,getElevationAt(80,266));
    assert.equal(s.tick,0);
  });

  test('preview agrees with directional sandbag cover and a small change in bearing', () => {
    const s = createGameState();
    const u = s.units[1];
    for (const yaw of [Math.PI,Math.PI-.12,0]) {
      const snapshot = structuredClone(s);
      const p = previewDeploySpot(s,u.id,-21,222,yaw);
      assert.deepEqual(s,snapshot);
      assert.ok(p.valid && p.inSetupZone && p.coverKind==='sandbag');
      assert.equal(p.losRange,u.sightRange);
      stepGameState(s,[place(u,-21,222,{facingYaw:yaw})]);
      assert.equal(u.hullYaw,yaw);
      assert.deepEqual([u.cover,u.coverQuality],[p.cover,p.coverQuality]);
      assert.deepEqual(u.soldiers.map(a=>[a.worldX,a.worldZ]),p.coverSpots.map(a=>[a.x,a.z]));
      assert.ok(u.soldiers.some(a=>a.inMicroCover && a.coverKind==='sandbag' && Math.abs(a.coverYaw-yaw)<1e-8));
    }
  });

  test('illegal terrain and garrisons are rejected before displacing a squad', () => {
    const s = createGameState();
    const u = s.units[1], vehicle = s.units.find(u=>u.typeId==='otf_btr');
    const b = house(s);
    const p = previewDeploySpot(s,u,0,150);
    assert.equal(p.inSetupZone,false);
    assert.deepEqual(p.clamped,clampToSetupZone(u.faction,0,150));
    assertRejected(s,u,order([u],'MOVE',{x:0,z:150}),'OUTSIDE_SETUP_ZONE');
    // All of the river is outside the authored setup zones. Zone rejection takes precedence.
    assert.ok(isWaterAt(100,0));
    assertRejected(s,u,place(u,100,0),'OUTSIDE_SETUP_ZONE');
    assertRejected(s,vehicle,place(vehicle,b.x,b.z),'BLOCKED_TERRAIN');
    assertRejected(s,vehicle,place(vehicle,b.x,b.z,{buildingId:b.id}),'GARRISON_UNAVAILABLE');
    assertRejected(s,vehicle,place(vehicle,-214,212),'BLOCKED_TERRAIN');
    assertRejected(s,u,place(u,b.x,b.z,{allowGarrison:false}),'BLOCKED_TERRAIN');
    b.garrisonable = false;
    assertRejected(s,u,place(u,b.x,b.z),'BLOCKED_TERRAIN');
    b.garrisonable = true;
    const enemy = s.units.find(t=>t.faction!==u.faction);
    enemy.garrisonBuildingId = b.id;
    b.garrisonIds.push(enemy.id);
    assertRejected(s,u,place(u,b.x,b.z),'GARRISON_UNAVAILABLE');
    b.state = 'rubbled';
    assertRejected(s,u,place(u,b.x,b.z,{buildingId:b.id}),'GARRISON_UNAVAILABLE');
    assert.ok(previewDeploySpot(s,u,b.x,b.z).valid);
  });

  test('hold fire, mixed squad stance, sneak placement and idle prone cover persist into battle', () => {
    const s = createGameState({oreliaLoadout:['otf_rifle','otf_scout','otf_ifv','otf_mortar_light']});
    const [a,b,car,gun] = s.units;
    const control = {cmd:'TOGGLE_HOLD_FIRE',faction:a.faction,unitIds:[a.id,b.id]};
    a.fireOrder = {untilTick:5};
    b.holdFire = true;
    stepGameState(s,[control]);
    assert.ok(a.holdFire && b.holdFire && !a.fireOrder);
    stepGameState(s,[control]);
    assert.ok(!a.holdFire && !b.holdFire);
    stepGameState(s,[{...control,cmd:'SET_HOLD_FIRE',holdFire:true}]);
    assert.ok(a.holdFire && b.holdFire);
    const sneak = order([a,b,car,gun],'SNEAK');
    stepGameState(s,[order([b],'SNEAK',{prone:true}),sneak]);
    assert.ok(a.deployProne && b.deployProne && !car.deployProne && !gun.deployProne);
    stepGameState(s,[sneak]);
    assert.ok(!a.deployProne && !b.deployProne && a.pose==='standing');
    stepGameState(s,[place(a,80,266,{facingYaw:0})]);
    const standing = a.cover;
    const hash = computeStateHash(s);
    stepGameState(s,[order([a],'SNEAK',{prone:true})]);
    assert.notEqual(computeStateHash(s),hash);
    stepGameState(s,[order([a],'SNEAK',{x:100,z:265,facingYaw:Math.PI})]);
    assert.deepEqual([a.x,a.z,a.pose,a.deployProne],[100,265,'prone',true]);
    assert.ok(a.cover>=standing+.18);
    stepGameState(s,[{cmd:'START_BATTLE'},{...control,holdFire:false}]);
    for (let i=0;i<30;i++) stepGameState(s);
    assert.ok(!a.holdFire && !b.holdFire && a.deployProne && a.pose==='prone' && a.cover>=standing+.18);
    stepGameState(s,[order([a],'MOVE',{x:100,z:220})]);
    assert.ok(!a.deployProne && a.speed>0 && a.pose!=='prone');
  });

  test('setup unload aliases and presets release riders and clear garrison membership', () => {
    const s = createGameState();
    const [a,b] = s.units, car = s.units.find(u=>u.seats>=b.aliveCount);
    const h = house(s);
    const board = {cmd:'BOARD',teamId:b.id,vehicleId:car.id,faction:b.faction};
    for (const cmd of ['DISEMBARK','DISMOUNT']) {
      stepGameState(s,[board]);
      assert.equal(b.carrierId,car.id);
      stepGameState(s,[{...board,cmd}]);
      assert.equal(b.carrierId,null);
      assert.equal(car.passengerId,null);
    }
    stepGameState(s,[board,place(a,h.x,h.z)]);
    assert.equal(b.carrierId,car.id);
    assert.deepEqual(h.garrisonIds,[a.id]);
    stepGameState(s,[{cmd:'APPLY_DEPLOY_PRESET',faction:a.faction,preset:'center'}]);
    assert.deepEqual(h.garrisonIds,[]);
    assert.deepEqual([a.garrisonBuildingId,b.carrierId,car.passengerId,car.autoDeploy],[null,null,null,false]);
    assert.equal(s.tick,0);
  });

  test('LOS samples the first wall, ridge or woodland obstruction and ignores the observer’s own walls', () => {
    const s = createGameState();
    const ray = (x,z,yaw,range,opts) => sampleDeployLosArc(s,x,z,yaw,range,.2,3,opts).rays[1];
    const clear = ray(0,250,Math.PI,55);
    assert.deepEqual([clear.blocked,clear.clearDist,clear.reason],[false,55,null]);
    const wall = ray(-34,120,Math.PI,65);
    assert.ok(wall.blocked && wall.reason==='BLOCKED' && wall.clearDist===30);
    assert.equal(ray(-410,92,Math.PI/2,108).reason,'WOODS');
    const ridge = ray(0,-100,0,200);
    assert.equal(ridge.reason,'RIDGE');
    const b = house(s,0,-100);
    b.stories = 2;
    assert.equal(ray(0,-100,0,200).reason,'BLOCKED');
    const options = {garrisonBuildingId:b.id};
    const elevated = ray(0,-100,0,200,options);
    assert.ok(!elevated.blocked && elevated.clearDist>ridge.clearDist);
    assert.equal(ray(0,-100,0,200,{...options,originY:getElevationAt(0,-100)}).reason,'RIDGE');
    const before = structuredClone(s);
    const arc = sampleDeployLosArc(s,0,-100,0,200,.3,25,options);
    assert.equal(arc.originY,getElevationAt(0,-100)+4.2);
    assert.deepEqual(arc,sampleDeployLosArc(s,0,-100,0,200,.3,25,options));
    assert.deepEqual(s,before);
  });

  test('full-circle rays are distinct, stay on bearing and terminate inside the map', () => {
    const s = createGameState();
    const arc = sampleDeployLosArc(s,450,290,Math.PI*2,2000,5,200);
    assert.equal(arc.rays.length,128);
    assert.equal(arc.halfAngleRad,Math.PI);
    assert.equal(new Set(arc.rays.map(r=>r.yaw)).size,128);
    for (const r of arc.rays) {
      assert.ok(Math.abs(r.endX)<=MAP_BOUNDS.maxX-2+1e-8 && Math.abs(r.endZ)<=MAP_BOUNDS.maxZ-2+1e-8);
      assert.ok(Math.abs(r.endX-450-Math.sin(r.yaw)*r.rayRange)<1e-8);
      assert.ok(Math.abs(r.endZ-290-Math.cos(r.yaw)*r.rayRange)<1e-8);
      assert.ok(Math.abs(Math.hypot(r.hitX-450,r.hitZ-290)-r.clearDist)<1e-8);
      assert.ok(r.clearDist<=r.rayRange+1e-8);
    }
    const small = sampleDeployLosArc(s,0,220,0,2,-1,1);
    assert.deepEqual([small.range,small.halfAngleRad,small.rays.length],[10,.02,3]);
  });
}
