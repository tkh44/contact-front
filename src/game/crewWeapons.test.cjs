'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState, stepGameState, getUnitDefinition, buildTaskForce, FORCE_BUDGET,
  createReplayRecorder, stepReplayPlayback, fireSolution, computeStateHash, SIM_TICK_RATE:hz} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');
const {computeAiCommands} = require('./aiCommander.js');

function exercise(oreliaLoadout = ['otf_mortar_light'], severiaLoadout = ['sga_rifle']) {
  const state = createGameState({oreliaLoadout, severiaLoadout, seed:2, autoStartBattle:true});
  for (const u of state.units) u.holdFire=true;
  return state;
}
function place(unit,x,z) {
  Object.assign(unit,{x,z,y:getElevationAt(x,z)});
}
function order(unit,point,orderType='FIRE') {
  return {cmd:'ORDER_UNITS',orderType,faction:unit.faction,unitIds:[unit.id],
    x:point.x,z:point.z,targetUnitId:point.id};
}
function ticks(state,n,initial=[]) {
  const events=[];
  for (let i=0;i<n;i++) {
    stepGameState(state,i?[]:initial);
    events.push(...state.events);
  }
  return events;
}

test('both factions can buy a legal nine-team gun line with distinct deployed crews',()=>{
  const oreliaLoadout=buildTaskForce('orelia','guns'),severiaLoadout=buildTaskForce('severia','guns');
  const state=exercise(oreliaLoadout,severiaLoadout);
  for (const faction of ['orelia','severia']) {
    const units=state.units.filter(u=>u.faction===faction);
    assert.equal(units.length,9);
    assert.ok(state.factions[faction].spentPoints<=FORCE_BUDGET);
    const crews=units.filter(u=>u.crewWeapon);
    assert.deepEqual(crews.map(u=>u.variant),['support','mortar_light','mortar_medium','at_gun','field_gun']);
    for (const u of crews) {
      assert.ok(u.soldiers[u.operatorIndex].alive);
      assert.equal(u.setupTicks,0);
      assert.equal(u.ammo,getUnitDefinition(u.typeId).maxAmmo);
      assert.equal(u.crewSmoke,getUnitDefinition(u.typeId).maxCrewSmoke || 0);
    }
  }
});

test('both mortars can screen from behind woodland while a direct-fire gun cannot fire through it',()=>{
  for (const variant of ['mortar_light','mortar_medium']) {
    const state=exercise(['otf_'+variant,'otf_at_gun','otf_scout']);
    const [tube,gun,spotter,foe]=state.units;
    place(tube,-410,92); place(gun,-410,92); place(spotter,-298,90); place(foe,-302,92);
    stepGameState(state);
    assert.ok(foe.spottedByOrelia);
    assert.equal(fireSolution(state,gun,foe).reason,'WOODS');
    assert.equal(fireSolution(state,tube,foe).reason,null);
    const aim={x:foe.x,z:foe.z};
    const solution=fireSolution(state,tube,aim,'SMOKE_FIRE');
    const {ammo,crewSmoke}=tube;
    const issued=order(tube,aim,'SMOKE_FIRE');
    const events=ticks(state,hz,[{...issued,unitIds:[gun.id,tube.id]}]);
    assert.equal(gun.holdFire,true);
    assert.equal(tube.crewSmoke,crewSmoke-1);
    assert.equal(tube.ammo,ammo);
    assert.equal(events.filter(e=>e.type==='CREW_FIRE' && e.smoke).length,1);
    assert.equal(state.smokes.length,0);
    const shell=state.projectiles[0];
    assert.equal(shell.durationTicks,Math.ceil(solution.flightSeconds*hz));
    assert.ok(shell.y>shell.startY);
    ticks(state,shell.ttl-1);
    assert.equal(state.smokes.length,0);
    stepGameState(state);
    assert.equal(state.smokes.length,1);
    assert.equal(state.smokes[0].maxRadius,solution.radius);
    assert.ok(Math.hypot(shell.aimX-aim.x,shell.aimZ-aim.z)<=solution.scatter);
    assert.equal(state.stats.explosions,0);
    ticks(state,5*hz);
    assert.equal(tube.crewSmoke,crewSmoke-1);
    assert.equal(tube.fireOrder,null);
  }
});

test('range, minimum range, hidden contacts and independent ammunition are checked before commitment',()=>{
  const state=exercise();
  const [tube,foe]=state.units;
  const point=d=>({x:tube.x,z:tube.z-d});
  for (const [p,reason] of [[point(44),'MIN_RANGE'],[point(321),'OUT_OF_RANGE'],[foe,'NO_CONTACT']]) {
    stepGameState(state,[order(tube,p)]);
    assert.ok(state.events.some(e=>e.reason===reason));
    assert.equal(tube.fireOrder,null);
  }
  for (const d of [45,320]) assert.equal(fireSolution(state,tube,point(d)).reason,null);
  tube.ammo=0;
  assert.equal(fireSolution(state,tube,point(100)).reason,'NO_WEAPON');
  assert.equal(fireSolution(state,tube,point(100),'SMOKE_FIRE').reason,null);
  tube.crewSmoke=0;
  assert.equal(fireSolution(state,tube,point(100),'SMOKE_FIRE').reason,'NO_SMOKE');
  const b=state.buildings.find(b=>b.garrisonable);
  stepGameState(state,[{...order(tube,b,'GARRISON'),buildingId:b.id}]);
  assert.ok(state.events.some(e=>e.reason==='GARRISON_UNAVAILABLE'));
});

test('HE fires a finite pair, has a fixed flight path, and affects friendlies who enter late',()=>{
  const state=exercise(['otf_mortar_light','otf_rifle']);
  const [tube,ally,foe]=state.units;
  place(tube,0,190); place(foe,0,115);
  stepGameState(state);
  assert.equal(foe.spottedByOrelia,true);
  ticks(state,hz,[order(tube,foe)]);
  const shell=state.projectiles[0];
  assert.equal(tube.fireOrder.roundsLeft,1);
  place(ally,shell.aimX,shell.aimZ);
  place(foe,0,78);
  const reports=ticks(state,9*hz);
  assert.ok(ally.hp<ally.maxHp);
  assert.equal(tube.ammo,tube.maxAmmo-2);
  assert.equal(tube.fireOrder,null);
  const impacts=reports.filter(e=>e.kind==='mortar_he');
  assert.equal(impacts.length,2);
  assert.equal(impacts[0].z,shell.aimZ);
  assert.ok(Math.abs(impacts[1].z-foe.z)<6);
  assert.equal(state.projectiles.length,0);
});

test('moving a gun costs setup time, pinning delays release, and cancelling cannot recall an airborne round',()=>{
  const state=exercise(['otf_mortar_medium']);
  const [u]=state.units;
  place(u,0,190);
  ticks(state,2*hz,[order(u,{x:0,z:130},'MOVE')]);
  assert.ok(u.speed>.5);
  assert.equal(u.setupTicks,3*hz);
  const aim={x:0,z:55};
  ticks(state,2*hz,[order(u,aim)]);
  assert.equal(u.waypoints.length,0);
  assert.equal(u.crewActivity,'Setting up');
  assert.equal(u.ammo,u.maxAmmo);
  u.suppression=76;
  const remaining=u.setupTicks;
  ticks(state,hz);
  assert.equal(u.crewActivity,'Pinned');
  assert.equal(u.setupTicks,remaining);
  u.suppression=0;
  ticks(state,remaining+1);
  assert.equal(state.projectiles.length,1);
  const reports=ticks(state,10*hz,[order(u,aim,'STOP')]);
  assert.equal(reports.filter(e=>e.kind==='mortar_he').length,1);
  assert.equal(u.ammo,u.maxAmmo-1);
});

test('loss of operator hands the tube to the loader without a refill, loss of second crewman leaves the weapon behind',()=>{
  const state=exercise(['otf_mortar_light','otf_rifle']);
  const [u]=state.units;
  u.ammo=6;
  // Isolate a handoff. A shell centred on three wounded crew can now kill
  // them together, so land fragments on the current gunner's side only.
  const burst=()=>{
    u.soldiers[u.operatorIndex].hp=1;
    state.pendingStrikes.push({strikeKind:'he',faction:'severia',
      x:u.x-4*Math.cos(u.weaponYaw),z:u.z+4*Math.sin(u.weaponYaw),
      caliberMm:82,scatter:0,radius:6,shellsLeft:1,nextShellTick:state.tick+1});
  };
  const point={x:u.x,z:u.z-100};
  burst();
  stepGameState(state,[order(u,point)]);
  assert.ok(state.events.some(e=>e.type==='CREW_HANDOFF'));
  assert.equal(u.operatorIndex,1);
  assert.equal(u.crewActivity,'Changing gunner');
  ticks(state,hz);
  assert.equal(u.ammo,6);
  ticks(state,2*hz);
  assert.equal(u.ammo,5);
  burst();
  stepGameState(state);
  assert.equal(u.alive,true);
  assert.equal(u.abandoned,true);
  assert.equal(u.fireOrder,null);
  assert.equal(fireSolution(state,u,point).reason,'CREW_ABANDONED');
  assert.ok(state.events.some(e=>e.type==='GUN_ABANDONED'));
  const abandonedZ=u.z;
  u.suppression=0;
  u.morale=74;
  stepGameState(state);
  ticks(state,3*hz,[order(u,point,'MOVE')]);
  assert.equal(u.abandonedZ,abandonedZ);
  assert.ok(u.z<abandonedZ);
  assert.equal(u.ammo,5);
});

test('direct guns respect fire lanes, directional armor, and support building demolition',()=>{
  const state=exercise(['otf_at_gun'],['sga_tank']);
  const [gun,tank]=state.units;
  place(gun,0,190); place(tank,0,115);
  tank.hullYaw=tank.targetFacingYaw=Math.PI;
  stepGameState(state);
  assert.ok(tank.spottedByOrelia);
  const events=ticks(state,2*hz,[order(gun,tank)]);
  assert.ok(events.some(e=>e.kind==='gun_ap'));
  assert.ok(tank.hp<tank.maxHp);
  assert.equal(gun.ammo,gun.maxAmmo-1);
  const field=exercise(['otf_field_gun']);
  const [piece]=field.units;
  place(piece,0,190);
  const b=field.buildings[0];
  Object.assign(b,{x:0,z:115});
  const he=ticks(field,10*hz,[order(piece,{x:b.x,z:b.z})]);
  assert.equal(he.filter(e=>e.kind==='gun_he').length,2);
  assert.ok(b.hp<b.maxHp);
  assert.equal(piece.ammo,piece.maxAmmo-2);
});

test('automatic guns decline unsafe shots and AI tubes require spotted contacts outside the opening grace period',()=>{
  const state=exercise(['otf_at_gun','otf_rifle']);
  const [gun,friend,foe]=state.units;
  gun.holdFire=false;
  place(gun,0,190);place(friend,0,118);place(foe,0,115);
  ticks(state,4*hz);
  assert.equal(gun.ammo,gun.maxAmmo);
  assert.equal(gun.crewActivity,'Friendlies close');
  const s=exercise(['otf_mortar_light']);
  const [tube,target]=s.units;
  place(tube,0,190);place(target,0,60);
  for (const t of [30,70]) {
    s.tick=t*hz;
    while ((s.tick+5)%35) s.tick++;
    s.timeSec=s.tick/hz;
    target.spottedByOrelia=false;
    assert.equal(computeAiCommands(s,'orelia').length,0);
    target.spottedByOrelia=true;
    const commands=computeAiCommands(s,'orelia');
    assert.equal(commands.length,t===30?0:1);
    if (commands.length) assert.equal(commands[0].orderType,'FIRE');
  }
});

test('smoke and HE orders round-trip through JSON replays during flight and after impacts',()=>{
  const opts={seed:31,autoStartBattle:true,oreliaLoadout:['otf_mortar_medium'],severiaLoadout:['sga_rifle']};
  const state=createGameState(opts),u=state.units[0];
  const recorder=createReplayRecorder(opts);
  for(let i=0;i<560;i++){
    const commands=i===0||i===175?[order(u,{x:u.x,z:u.z-110},i?'FIRE':'SMOKE_FIRE')]:[];
    if(commands.length) recorder.record(i+1,commands);
    stepGameState(state,commands);
    if([61,221,559].includes(i)){
      const replay=stepReplayPlayback(JSON.parse(JSON.stringify(recorder.toJSON())),state.tick);
      assert.equal(computeStateHash(replay),computeStateHash(state));
      assert.deepEqual(replay.projectiles,state.projectiles);
      assert.deepEqual(replay.smokes,state.smokes);
    }
  }
  assert.equal(u.crewSmoke,3);
  assert.equal(u.ammo,u.maxAmmo-2);
});

test('a guard covers the mortar during a salvo without spending a shell or turning the tube',()=>{
  const state=exercise();
  const [tube,raider]=state.units;
  place(tube,0,190); place(raider,8,152);
  ticks(state,hz);
  assert.equal(tube.guardAmmo,30,'ambush holds the guard too');
  const events=ticks(state,5*hz,[order(tube,{x:0,z:60})]);
  assert.equal(events.filter(e=>e.type==='CREW_FIRE').length,2);
  assert.ok(events.some(e=>e.type==='MUZZLE_FLASH' && e.soldierIndex===2 && e.weaponKind==='rifle'));
  assert.ok(tube.guardAmmo<30);
  assert.equal(tube.ammo,tube.maxAmmo-2);
  assert.equal(tube.autoTargetId,null);
  assert.ok(Math.cos(tube.weaponYaw)<-.99);
  assert.equal(raider.recentAttackerId,tube.id);
  tube.soldiers[1].alive=false;
  tube.aliveCount=2;
  const remaining=tube.guardAmmo;
  ticks(state,3*hz);
  assert.equal(tube.guardAmmo,remaining,'only the gunner and replacement loader remain');
});

test('automatic return fire favors a real shooter, respects focus and cannot shoot through smoke',()=>{
  const state=exercise(['otf_rifle'],['sga_rifle','sga_rifle']);
  const [unit,near,shooter]=state.units;
  place(unit,0,190);place(near,5,150);place(shooter,0,115);
  unit.holdFire=false;
  stepGameState(state);
  assert.equal(unit.autoTargetId,near.id);
  stepGameState(state,[order(shooter,unit)]);
  assert.equal(unit.recentAttackerId,shooter.id);
  stepGameState(state);
  assert.equal(unit.autoTargetId,shooter.id);
  assert.ok(unit.aimReadyTick-state.tick<=hz/2);
  ticks(state,hz);
  assert.ok(unit.ammo<unit.maxAmmo);
  stepGameState(state,[order(unit,near)]);
  assert.equal(unit.autoTargetId,near.id);
  state.smokes.push({x:0,z:170,radius:16,density:1,ttl:12*hz,maxTtl:12*hz});
  const ammo=unit.ammo;
  ticks(state,2*hz);
  assert.equal(state.smokes[0].radius,16);
  assert.equal(unit.autoTargetId,null);
  assert.equal(unit.ammo,ammo);
  ticks(state,4*hz);
  assert.equal(unit.recentAttackerId,null);
});
