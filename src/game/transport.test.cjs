'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,boardingProblem,buildTaskForce,fireSolution,
  computeStateHash,createReplayRecorder,stepReplayPlayback,screenedVehicle,SIM_TICK_RATE:hz}=require('./simCore.js');

function ride(team,vehicle,cmd='BOARD') {
  return {cmd,teamId:team.id,vehicleId:vehicle.id,unitIds:[vehicle.id,team.id],faction:team.faction};
}
function advance(s,n,orders=[]) {
  for(let i=0;i<n;i++) stepGameState(s,i===0?orders:[]);
}
function mobile(side='orelia') {
  const opts={autoStartBattle:true,playerFaction:side,[side+'Loadout']:buildTaskForce(side,'mobile')};
  const s=createGameState(opts);
  const [,rifles,scouts,,ifv,truck]=s.units.filter(u=>u.faction===side);
  return {opts,s,rifles,scouts,ifv,truck};
}

for(const side of ['orelia','severia']) {
  test(side+' mechanized force starts with legal pickup pairs and replays the trip',()=>{
    const {opts,s,rifles,scouts,ifv,truck}=mobile(side);
    assert.equal(boardingProblem(s,rifles,ifv),null);
    assert.equal(boardingProblem(s,scouts,truck),null);
    const log=createReplayRecorder(opts);
    const load=[ride(scouts,truck),ride(rifles,ifv)];
    const initialZ=truck.z;
    const travel=[{cmd:'ORDER_UNITS',orderType:'MOVE',unitIds:[truck.id],faction:side,x:truck.x,z:truck.z-Math.sign(truck.z)*40}];
    log.frames.push([1,load],[2,travel]);
    stepGameState(s,load);
    advance(s,2*hz,travel);
    assert.ok(Math.abs(truck.z-initialZ)>5);
    assert.equal(truck.passengerId,scouts.id);
    assert.equal(scouts.z,truck.z);
    assert.equal(rifles.x,ifv.x);
    assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
    stepGameState(s,[ride(scouts,truck,'DISEMBARK')]);
    assert.ok(s.events.some(e=>e.reason==='NO_EXIT'));
    advance(s,6*hz);
    stepGameState(s,[ride(scouts,truck,'DISEMBARK')]);
    assert.equal(truck.passengerId,null);
    assert.equal(scouts.carrierId,null);
    assert.ok(Math.abs(Math.hypot(scouts.x-truck.x,scouts.z-truck.z)-6)<.01);
    assert.equal(scouts.rockets,1);
    assert.equal(rifles.carrierId,ifv.id);
  });
}

test('seat limits, distance, enemy vehicles, moving units and occupied carriers are enforced',()=>{
  const {s,rifles,scouts,ifv,truck}=mobile();
  assert.equal(boardingProblem(s,rifles,truck),'NO_SEATS');
  assert.equal(boardingProblem(s,scouts,ifv),'BOARD_RANGE');
  assert.equal(boardingProblem(s,s.units.find(u=>u.faction==='severia'),ifv),'NO_SEATS');
  scouts.speed=1;
  assert.equal(boardingProblem(s,scouts,truck),'HALT_FIRST');
  scouts.speed=0;
  stepGameState(s,[ride(rifles,ifv)]);
  assert.equal(boardingProblem(s,scouts,ifv),'NO_SEATS');
  stepGameState(s,[{...ride(scouts,truck),faction:'severia'}]);
  assert.equal(scouts.carrierId,null);
});

test('mounted troops neither engage, spot, capture, screen armor nor take independent orders',()=>{
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_btr'],severiaLoadout:['sga_tank']});
  const [team,car,foe]=s.units;
  const flag=s.vls[1];
  Object.assign(car,{x:flag.x,z:flag.z,holdFire:true});
  Object.assign(team,{x:flag.x,z:flag.z+7});
  Object.assign(foe,{x:flag.x,z:flag.z-70,holdFire:true});
  const baseline=structuredClone(s);
  baseline.units[0].alive=false;
  stepGameState(s,[ride(team,car)]);
  assert.equal(team.carrierId,car.id);
  assert.equal(screenedVehicle(s,car,'severia',false),false);
  advance(s,hz,[{cmd:'ORDER_UNITS',faction:team.faction,orderType:'MOVE',unitIds:[team.id],x:0,z:150}]);
  advance(baseline,hz+1);
  assert.equal(team.waypoints.length,0);
  assert.equal(team.rockets,2);
  assert.equal(team.spottedBySeveria,false);
  assert.equal(team.autoTargetId,null);
  assert.equal(flag.capture,baseline.vls[1].capture);
  assert.equal(foe.spottedByOrelia,baseline.units[2].spottedByOrelia);
});

test('a wreck ejects survivors under suppression and the patrol truck cannot use its MG against armor',()=>{
  const {s,scouts,truck}=mobile();
  const enemy=s.units.find(u=>u.faction==='severia' && u.isVehicle);
  stepGameState(s,[ride(scouts,truck)]);
  enemy.spottedByOrelia=true;
  assert.equal(fireSolution(s,truck,enemy).reason,'NO_WEAPON');
  s.pendingStrikes.push({strikeKind:'he',faction:'severia',x:truck.x,z:truck.z,caliberMm:120,
    scatter:0,radius:18,shellsLeft:1,nextShellTick:s.tick+1});
  stepGameState(s);
  assert.equal(truck.alive,false);
  assert.equal(scouts.carrierId,null);
  assert.ok(scouts.alive && scouts.suppression>58);
  assert.ok(s.events.some(e=>e.type==='DISEMBARKED' && e.emergency));
});

function deploy(team,car) {
  return {cmd:'ORDER_UNITS',faction:car.faction,unitIds:[car.id,team.id],orderType:'RIDE',
    x:car.x,z:car.z-Math.sign(car.z)*45};
}

test('ride boards only after a legal route, dismounts at the end and replays for both sides',()=>{
  for (const side of ['orelia','severia']) {
    const {opts,s,scouts,truck}=mobile(side);
    const order=deploy(scouts,truck), log=createReplayRecorder(opts);
    log.frames.push([1,[order]]);
    stepGameState(s,[order]);
    assert.equal(truck.passengerId,scouts.id);
    assert.ok(truck.autoDeploy);
    const destination=truck.waypoints.at(-1); // May snap to the nearest passable ground.
    advance(s,10*hz);
    assert.equal(scouts.carrierId,null);
    assert.equal(truck.passengerId,null);
    assert.equal(truck.autoDeploy,false);
    assert.ok(Math.hypot(truck.x-destination.x,truck.z-destination.z)<1);
    assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
  }
});

test('failed pickup leaves both units alone and Halt cancels a pending automatic dismount',()=>{
  const {s,rifles,truck,scouts}=mobile();
  stepGameState(s,[deploy(rifles,truck)]);
  assert.ok(s.events.some(e=>e.reason==='NO_SEATS'));
  assert.equal(truck.waypoints.length+rifles.waypoints.length,0);
  assert.equal(truck.passengerId,null);
  truck.immobilized=true;
  stepGameState(s,[deploy(scouts,truck)]);
  assert.equal(scouts.carrierId,null);
  truck.immobilized=false;
  advance(s,hz,[deploy(scouts,truck)]);
  advance(s,hz,[{cmd:'ORDER_UNITS',unitIds:[truck.id],faction:'orelia',orderType:'STOP'}]);
  assert.equal(truck.speed,0);
  assert.equal(truck.passengerId,scouts.id);
  assert.equal(truck.autoDeploy,false);
});

test('loaded Advance stops on a clear contact and the IFV gunner stays in action after the ramp opens',()=>{
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_ifv'],severiaLoadout:['sga_rifle']});
  const [team,car,target]=s.units;
  Object.assign(car,{x:0,z:190});
  Object.assign(team,{x:6,z:190});
  Object.assign(target,{x:0,z:115,holdFire:true});
  stepGameState(s,[ride(team,car)]);
  assert.equal(car.passengerId,team.id);
  const ammo=car.ammo;
  stepGameState(s,[{...deploy(team,car),orderType:'ATTACK_MOVE',unitIds:[car.id]}]);
  assert.ok(s.events.some(e=>e.type==='DISEMBARKED'));
  assert.equal(team.carrierId,null);
  assert.equal(car.waypoints.length,0);
  assert.ok(car.z>185);
  advance(s,2*hz);
  assert.equal(car.autoTargetId,target.id);
  assert.ok(car.ammo<ammo);
  assert.ok(team.ammo<team.maxAmmo);
});

test('the AI pairs compatible teams at deployment without sending a second order to the riders',()=>{
  const {computeAiCommands}=require('./aiCommander.js');
  const {s}=mobile();
  stepGameState(s,[]);
  for (const variant of ['cavalry',null]) {
    const orders=computeAiCommands(s,'orelia');
    const rides=orders.filter(c=>c.orderType==='RIDE');
    assert.equal(rides.length,1);
    for (const id of rides[0].unitIds) assert.equal(orders.filter(c=>c.unitIds?.includes(id)).length,1);
    const vehicle=s.units.find(u=>u.id===rides[0].unitIds[0]);
    assert.equal(vehicle.variant,variant);
    stepGameState(s,orders);
    assert.ok(vehicle.autoDeploy);
    if (variant) advance(s,14*hz+30-s.tick);
  }
});
