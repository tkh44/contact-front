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
