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
function finishBoarding(s, team) {
  const timeout = s.tick + hz*15;
  while (team.boardTargetId && s.tick < timeout) stepGameState(s);
  assert.ok(team.carrierId, 'squad boarded within 15 seconds of nearby pickup');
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
    log.frames.push([1,load]);
    stepGameState(s,load);
    finishBoarding(s,rifles);
    finishBoarding(s,scouts);
    log.frames.push([s.tick+1,travel]);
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
  finishBoarding(s,rifles);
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
  team.holdFire = true;
  stepGameState(s,[ride(team,car)]);
  finishBoarding(s,team);
  team.holdFire = false;
  const baseline=structuredClone(s);
  baseline.units[0].alive=false;
  baseline.units[0].carrierId=baseline.units[1].passengerId=null;
  assert.equal(team.carrierId,car.id);
  assert.equal(screenedVehicle(s,car,'severia',false),false);
  advance(s,hz,[{cmd:'ORDER_UNITS',faction:team.faction,orderType:'MOVE',unitIds:[team.id],x:0,z:150}]);
  advance(baseline,hz);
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
  finishBoarding(s,scouts);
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
    const start = [truck.x, truck.z];
    stepGameState(s,[order]);
    assert.equal(truck.passengerId, null);
    assert.equal(truck.pickupTeamId, scouts.id);
    assert.equal(truck.waypoints.length, 0);
    assert.equal(scouts.boardTargetId, truck.id);
    assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
    finishBoarding(s,scouts);
    assert.deepEqual([truck.x, truck.z], start);
    assert.equal(truck.pickupTeamId,null);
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
  finishBoarding(s,scouts);
  advance(s,hz);
  advance(s,hz,[{cmd:'ORDER_UNITS',unitIds:[truck.id],faction:'orelia',orderType:'STOP'}]);
  assert.equal(truck.speed,0);
  assert.equal(truck.passengerId,scouts.id);
  assert.equal(truck.autoDeploy,false);
});

test('loaded Advance stops on a clear contact and the IFV gunner stays in action after the ramp opens',()=>{
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_scout','otf_ifv'],severiaLoadout:['sga_rifle']});
  const [team,car,target]=s.units;
  Object.assign(car,{x:0,z:190});
  Object.assign(team,{x:6,z:190});
  Object.assign(target,{x:0,z:115,holdFire:true});
  team.holdFire = car.holdFire = true;
  stepGameState(s,[ride(team,car)]);
  finishBoarding(s,team);
  team.holdFire = car.holdFire = false;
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

const { inspectTransport, BOARD_RANGE } = require('./simCore.js');
const { isInSetupZone, isWaterAt } = require('./mapData.js');

test('transport inspection reports the manifest, eligibility and best candidate without issuing orders', () => {
  const {s, rifles, scouts, ifv, truck} = mobile();
  const before = structuredClone(s);
  const empty = inspectTransport(s, null, truck.id);
  assert.equal(empty.reason, 'NO_TEAM');
  assert.equal(empty.reasonText, 'Empty · 0/3 seats');
  assert.deepEqual([empty.seats, empty.freeSeats, empty.passengerId, empty.passengerCount], [3,3,null,0]);
  const large = inspectTransport(s, rifles.id, truck);
  assert.equal(large.reason, 'TOO_LARGE');
  assert.equal(large.reasonText, 'Too full: 12 soldiers > 3 seats');
  assert.equal(large.canBoard, false);
  assert.equal(inspectTransport(s, scouts, s.units.find(u=>u.faction==='severia' && u.seats)).reason, 'ENEMY_VEHICLE');
  assert.equal(inspectTransport(s, scouts, s.units.find(u=>u.modelKey==='tank')).reason, 'NOT_TRANSPORT');
  assert.equal(inspectTransport(s, scouts, {...truck, alive:false}).reason, 'VEHICLE_DEAD');
  assert.equal(inspectTransport(s, s.units.find(u=>u.crewWeapon==='mortar'), truck).reason, 'INELIGIBLE_UNIT');
  assert.equal(inspectTransport(s, [truck, ifv, rifles, scouts], truck).teamId, scouts.id);
  const best = inspectTransport(s, [truck.id, scouts.id, rifles.id, ifv.id], ifv);
  assert.deepEqual([best.teamId,best.teamSize,best.immediate,best.needsApproach], [rifles.id,12,true,false]);
  const far = inspectTransport(s, scouts, ifv);
  assert.ok(far.distance > 60 && far.canBoard && !far.immediate && far.needsApproach);
  assert.equal(inspectTransport(s, {...scouts, moraleState:'Pinned'}, ifv).reason, 'BOARD_UNDER_FIRE');
  assert.equal(inspectTransport(s, {...scouts, assaultTicks:1}, ifv).reason, 'BOARD_UNDER_FIRE');
  assert.deepEqual(s, before);

  stepGameState(s, [ride(rifles,truck)]);
  assert.ok(s.events.some(e=>e.type==='ORDER_REJECTED' && e.reason==='NO_SEATS' &&
    e.reasonCode==='TOO_LARGE' && e.reasonText===large.reasonText));
  stepGameState(s, [ride(rifles,ifv)]);
  finishBoarding(s,rifles);
  const loaded = inspectTransport(s, scouts, ifv);
  assert.equal(loaded.reason, 'OCCUPIED');
  assert.equal(loaded.reasonText, 'Need 3 seats · 0 free (12/12)');
  assert.deepEqual([loaded.passengerId,loaded.passengerLabel,loaded.passengerCount,loaded.freeSeats], [rifles.id,'Rifles',12,0]);
  assert.equal(inspectTransport(s, null, ifv).reasonText, 'Carrying Rifles (12/12)');
  assert.equal(inspectTransport(s, rifles, truck).reasonText, 'Already aboard a transport');
});

function pickupRange() {
  const opts = {oreliaLoadout:['otf_rifle','otf_btr','otf_scout'], severiaLoadout:['sga_command']};
  const s = createGameState(opts);
  const [team,car,other] = s.units;
  const setup = [team,car,other].map((u,i) => ({
    cmd:'DEPLOY_PLACE', faction:'orelia', unitId:u.id, x:[90,170,146][i], z:245, facingYaw:Math.PI/2
  }));
  stepGameState(s, setup);
  return {s,opts,team,car,other,setup};
}

function moveUnit(u, orderType, x, z) {
  return {cmd:'ORDER_UNITS', faction:u.faction, unitIds:[u.id], orderType, x, z};
}

for (const kind of ['BOARD', 'ORDER_UNITS']) {
  test(kind+' approaches from 80m away, stops at the ramp and replays mid-route and aboard', () => {
    const {s,opts,setup,team,car} = pickupRange();
    const log = createReplayRecorder(opts);
    log.record(1, setup);
    const pickup = kind === 'BOARD' ? ride(team,car) :
      {...moveUnit(team,'BOARD'), unitIds:[car.id,team.id], boardVehicleId:car.id};
    const orders = [{cmd:'START_BATTLE'}, pickup];
    log.record(1, orders);
    stepGameState(s, orders);
    assert.equal(team.boardTargetId, car.id);
    assert.equal(team.order, 'FAST_MOVE');
    assert.ok(s.events.some(e=>e.type==='BOARD_APPROACH' && e.vehicleId===car.id && e.unitId===team.id));
    assert.equal(team.carrierId, null);
    const hash = computeStateHash(s);
    assert.equal(hash, computeStateHash(stepReplayPlayback(JSON.parse(JSON.stringify(log.toJSON())), 1)));
    team.boardTargetId = null;
    assert.notEqual(computeStateHash(s), hash);
    team.boardTargetId = car.id;
    let distance;
    while (team.boardTargetId && s.tick < hz*30) {
      distance = Math.hypot(team.x-car.x, team.z-car.z);
      if (team.boardTicks > 0) {
        const outside = team.soldiers.filter(p=>p.alive && !p.embarking);
        assert.ok(outside.every(p=>car.x-p.worldX >= 4.1), 'no visible helmet pokes through the rear deck');
      }
      stepGameState(s);
    }
    assert.ok(distance >= 3 && distance < 4, 'at rear ramp before final rider enters');
    assert.equal(team.carrierId, car.id);
    assert.equal(car.passengerId, team.id);
    assert.equal(team.boardTargetId, null);
    assert.ok(s.events.some(e=>e.type==='BOARDED'));
    assert.deepEqual([team.x,team.y,team.z,team.speed], [car.x,car.y,car.z,0]);
    assert.ok(team.soldiers.every(p=>p.worldX===car.x && p.worldZ===car.z));
    const replay = JSON.parse(JSON.stringify(log.finalize(s)));
    const playback = stepReplayPlayback(replay, replay.finalTick);
    assert.equal(computeStateHash(playback), replay.finalHash);
    assert.equal(playback.units[0].carrierId, car.id);
  });
}

test('riders track a moving ramp, wait for a halt and board at its new position', () => {
  const {s,team,car} = pickupRange();
  const initial = car.x;
  stepGameState(s, [{cmd:'START_BATTLE'}, ride(team,car), moveUnit(car,'MOVE',222,245)]);
  let replanned = false;
  while (team.boardTargetId && s.tick < 60*hz) {
    if (team.waypoints.at(-1)?.x > initial + 5) replanned = true;
    if (car.waypoints.length || car.speed > .3) assert.equal(car.passengerId, null);
    stepGameState(s);
  }
  assert.ok(replanned && car.x > 215);
  assert.equal(car.waypoints.length, 0);
  assert.ok(car.speed <= .3);
  assert.equal(car.passengerId, team.id);
});

test('same-tick and live competitors cannot take reserved seats, Halt frees them immediately',()=>{
  for (const delayed of [false,true]) {
    const {s,team,car,other}=pickupRange();
    const orders=[{cmd:'START_BATTLE'},ride(team,car)];
    if (!delayed) orders.push(ride(other,car));
    stepGameState(s,orders);
    if (delayed) stepGameState(s,[ride(other,car)]);
    assert.ok(s.events.some(e=>e.unitId===other.id && e.reason==='NO_SEATS'));
    const info=inspectTransport(s,other,car);
    assert.deepEqual([info.occupied,info.reserved,info.freeSeats,info.boardingIds],[0,12,0,[team.id]]);
    assert.ok(inspectTransport(s,team,car).canBoard);
    stepGameState(s,[moveUnit(delayed?team:car,'STOP'),ride(other,car)]);
    assert.equal(team.boardTargetId,null);
    assert.equal(other.boardTargetId,car.id);
    assert.equal(inspectTransport(s,null,car).reserved,3);
    finishBoarding(s,other);
    assert.equal(inspectTransport(s,null,car).freeSeats,9);
  }
});

test('Marten takes eight survivors but refuses a full rifle squad from either selection',()=>{
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_ifv']});
  const [team,car]=s.units;
  const fromCar={...moveUnit(car,'BOARD'),targetUnitId:team.id};
  for (const command of [fromCar,ride(team,car),deploy(team,car)]) {
    stepGameState(s,[command]);
    assert.ok(s.events.some(e=>e.reason==='NO_SEATS'));
    assert.equal(team.boardTargetId,null);
  }
  for (const soldier of team.soldiers.slice(8)) soldier.alive=false;
  team.aliveCount=8;
  stepGameState(s,[fromCar]);
  assert.equal(team.boardTargetId,car.id);
  assert.equal(inspectTransport(s,null,car).reserved,8);
});

test('a rejected destination preserves the Ride and Halt cancels the entire pending pickup',()=>{
  const {s,ifv,rifles}=mobile();
  stepGameState(s,[deploy(rifles,ifv)]);
  const departure=ifv.pickupRoute;
  stepGameState(s,[moveUnit(ifv,'MOVE',-312,0)]);
  assert.ok(s.events.some(e=>e.reason==='NO_ROUTE'));
  assert.equal(ifv.pickupRoute,departure);
  assert.equal(rifles.boardTargetId,ifv.id);
  while (!rifles.soldiers.some(p=>p.embarking) && s.tick<6*hz) stepGameState(s);
  assert.ok(rifles.soldiers.some(p=>p.embarking));
  stepGameState(s,[moveUnit(ifv,'STOP')]);
  assert.equal(inspectTransport(s,null,ifv).reserved,0);
  assert.equal(ifv.pickupRoute,null);
  assert.ok(rifles.soldiers.every(p=>!p.embarking));
  advance(s,4*hz);
  assert.deepEqual([ifv.passengerId,ifv.waypoints.length,ifv.autoDeploy],[null,0,false]);
});

test('odd survivors finish loading after a casualty mid-file without resurrecting the casualty',()=>{
  const {s,rifles,ifv}=mobile();
  stepGameState(s,[ride(rifles,ifv)]);
  while (!rifles.soldiers.some(p=>p.embarking) && s.tick<6*hz) stepGameState(s);
  const loss=rifles.soldiers.find(p=>p.embarking);
  assert.ok(loss);
  loss.alive=false;
  rifles.aliveCount--;
  assert.equal(inspectTransport(s,null,ifv).freeSeats,1);
  finishBoarding(s,rifles);
  assert.equal(inspectTransport(s,null,ifv).occupied,11);
  stepGameState(s,[ride(rifles,ifv,'DISMOUNT')]);
  assert.equal(rifles.soldiers.filter(p=>p.alive).length,11);
  assert.ok(!loss.alive && !loss.embarking);
});

test('a squad already alongside can load under smoke without snapping distant men out of cover',()=>{
  const {s,scouts,truck}=mobile();
  Object.assign(scouts,{x:truck.x+1.5,z:truck.z});
  for (const p of scouts.soldiers) {
    p.offsetX=p.index===2 ? 5 : 0;
    p.worldX=scouts.x+p.offsetX;
    p.offsetZ=p.index-1;
    p.worldZ=scouts.z+p.offsetZ;
  }
  s.smokes.push({id:'screen',x:truck.x,z:truck.z,radius:12,maxRadius:12,ttl:600,maxTtl:600,density:1});
  stepGameState(s,[ride(scouts,truck)]);
  assert.equal(scouts.boardTicks,1);
  advance(s,hz/2-1);
  assert.equal(scouts.soldiers.filter(p=>p.embarking).length,2);
  assert.ok(scouts.soldiers[2].worldX-truck.x>3);
  finishBoarding(s,scouts);
  assert.ok(s.tick<=hz);
});

test('both deck edges keep every rider out of deep water through boarding and dismount',()=>{
  for (const cx of [0,276]) for (const side of [-1,1]) {
    const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_btr'],severiaLoadout:['sga_command']});
    const [team,car]=s.units;
    Object.assign(team,{x:cx-side*3.3,z:0,holdFire:true});
    Object.assign(car,{x:cx+side*4,z:0,holdFire:true});
    stepGameState(s);
    const dry=()=>assert.ok(team.soldiers.every(p=>!isWaterAt(p.worldX,p.worldZ)),`deck ${cx}, tick ${s.tick}`);
    stepGameState(s,[ride(team,car)]);
    while (team.boardTargetId && s.tick<8*hz) {
      dry();
      stepGameState(s);
    }
    assert.equal(team.carrierId,car.id);
    stepGameState(s,[ride(team,car,'DISMOUNT')]);
    assert.equal(team.carrierId,null);
    dry();
  }
});

test('a replacement order or failed pickup cancels the approach and its old destination', () => {
  for (const cause of ['STOP','MOVE','destroyed','rout','suppressed','panic','immobilized']) {
    const {s,team,car,other} = pickupRange();
    stepGameState(s, [{cmd:'DEPLOY_PLACE',unitId:other.id,x:180,z:245},{cmd:'START_BATTLE'},ride(team,car)]);
    assert.equal(team.boardTargetId, car.id);
    const orders = [];
    if (cause === 'STOP' || cause === 'MOVE') orders.push(moveUnit(team,cause,60,245));
    if (cause === 'destroyed') car.alive = false;
    if (cause === 'rout') team.morale = 5;
    if (cause === 'suppressed') team.suppression = 70;
    if (cause === 'panic') team.suppression = 95;
    if (cause === 'immobilized') team.immobilized = true;
    stepGameState(s, orders);
    assert.equal(team.boardTargetId, null, cause);
    assert.equal(team.carrierId, null, cause);
    if (cause === 'MOVE') assert.equal(team.waypoints.at(-1).x, 60);
    else assert.deepEqual([team.order,team.waypoints.length], ['IDLE',0], cause);
    if (cause === 'STOP' || cause === 'MOVE') continue;
    const reason = cause === 'destroyed' ? 'VEHICLE_DEAD' : 'BOARD_UNDER_FIRE';
    assert.ok(s.events.some(e=>e.type==='ORDER_REJECTED' && e.unitId===team.id && e.reason===reason), cause);
  }
});

test('setup boarding requires both units in zone, vacates a house and unloads inside the boundary', () => {
  const {s,team,car} = pickupRange();
  const b = {...s.buildings[0], id:'setup_house', x:90, z:245, garrisonIds:[]};
  s.buildings.push(b);
  stepGameState(s, [{cmd:'DEPLOY_PLACE',unitId:team.id,buildingId:b.id}]);
  assert.equal(team.garrisonBuildingId,b.id);
  const info = inspectTransport(s, team, car);
  assert.ok(info.canBoard && info.immediate && !info.needsApproach && info.distance > BOARD_RANGE);
  for (const u of [team,car]) {
    u.z = 190;
    assert.equal(inspectTransport(s,team,car).reason, 'OUTSIDE_SETUP_ZONE');
    stepGameState(s, [ride(team,car)]);
    assert.equal(car.passengerId, null);
    u.z = 245;
  }
  for (const cmd of ['DISMOUNT','DISEMBARK']) {
    const pickup = cmd === 'DISMOUNT' ? ride(team,car) : {...moveUnit(team,'BOARD'),targetUnitId:car.id};
    stepGameState(s, [pickup]);
    assert.equal(team.carrierId,car.id);
    assert.equal(team.garrisonBuildingId,null);
    assert.equal(team.garrisonedBuildingId,null);
    assert.deepEqual(b.garrisonIds,[]);
    stepGameState(s, [{cmd:'DEPLOY_PLACE',unitId:car.id,x:180,z:310,facingYaw:Math.PI}]);
    assert.deepEqual([team.x,team.y,team.z], [car.x,car.y,car.z]);
    assert.ok(team.soldiers.every(p=>p.worldX===car.x && p.worldZ===car.z));
    stepGameState(s, [ride(team,car,cmd)]);
    assert.equal(team.carrierId,null);
    assert.equal(team.boardTargetId,null);
    assert.equal(car.passengerId,null);
    assert.ok(isInSetupZone(team.faction,team.x,team.z));
    assert.ok(s.events.some(e=>e.type==='DISEMBARKED'));
    assert.equal(s.tick,0);
  }
});

for (const side of ['orelia','severia']) for (const small of [false,true]) {
  test(side+(small?' scouts':' rifles')+' board in pairs at the hull with a continuous approach and deterministic replay', () => {
    const {s, opts, rifles, ifv, scouts, truck} = mobile(side);
    const [team,car] = small ? [scouts,truck] : [rifles,ifv];
    const log = createReplayRecorder(opts);
    const orders = [small ? deploy(team,car) : ride(team,car)];
    log.record(1,orders);
    const count = team.aliveCount, start = {x:team.x,z:team.z};
    let previous = team.soldiers.map(p=>[p.worldX,p.worldZ]);
    let first, aboard = 0, ramp;
    stepGameState(s,orders);
    assert.ok(s.events.some(e=>e.type==='BOARD_APPROACH'));
    assert.equal(car.passengerId, null);
    assert.ok(Math.hypot(team.x-start.x,team.z-start.z) < .1);
    while (!team.carrierId && s.tick < 10*hz) {
      const hidden = team.soldiers.filter(p => p.embarking);
      if (team.boardTicks && !ramp) ramp=s.tick;
      assert.equal(team.aliveCount,count);
      assert.equal(car.passengerId,null);
      for (const p of team.soldiers) if (!p.embarking) {
        const [x,z] = previous[p.index];
        assert.ok(Math.hypot(p.worldX-x,p.worldZ-z) <= 6.51/hz, 'visible rider runs to ramp');
      }
      previous = team.soldiers.map(p=>[p.worldX,p.worldZ]);
      if (hidden.length > aboard) {
        assert.equal(hidden.length,Math.min(count,aboard+2));
        assert.ok(Math.hypot(team.x-car.x,team.z-car.z)<4.5);
        assert.ok(hidden.every(p => p.alive && Math.hypot(p.worldX-car.x,p.worldZ-car.z)<1.5));
        aboard = hidden.length;
        if (!first) {
          first = s.tick;
          const replay = stepReplayPlayback(log,s.tick);
          assert.equal(computeStateHash(replay),computeStateHash(s));
          assert.equal(replay.units.find(u=>u.id===team.id).soldiers.filter(p=>p.embarking).length,2);
        }
      }
      stepGameState(s);
    }
    assert.equal(car.passengerId,team.id);
    assert.equal(aboard,count);
    assert.ok(first-ramp+1<=hz*.5);
    assert.ok(s.tick-ramp+1 <= hz*(small ? 1 : 3));
    if (!small) assert.ok(s.tick-ramp+1 >= hz*2);
    assert.ok(team.soldiers.every(p=>p.alive && !p.embarking));
    assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
  });
}

test('interrupting a partially loaded Ride restores every survivor and discards the departure', () => {
  for (const cause of ['team','driver','pinned','destroyed','immobilized']) {
    const {s,scouts:team,truck:car} = mobile();
    const initial = [car.x,car.z];
    stepGameState(s,[deploy(team,car)]);
    while (!team.soldiers.some(p=>p.embarking) && s.tick < 8*hz) stepGameState(s);
    assert.ok(team.soldiers.some(p=>p.embarking));
    if (cause==='pinned') team.suppression = 75;
    if (cause==='destroyed') car.alive = false;
    if (cause==='immobilized') car.immobilized = true;
    const orders = cause==='team' || cause==='driver' ? [moveUnit(cause==='team'?team:car,'STOP')] : [];
    stepGameState(s,orders);
    assert.deepEqual([car.pickupTeamId,car.pickupRoute,car.passengerId,team.boardTargetId,team.carrierId],
      [null,null,null,null,null],cause);
    assert.deepEqual([car.x,car.z],initial,cause);
    assert.equal(car.autoDeploy,false,cause);
    assert.ok(team.soldiers.every(p=>p.alive && !p.embarking),cause);
  }
});

test('AI main column boards while the patrol moves out and departs loaded on its signal', () => {
  const {computeAiCommands}=require('./aiCommander.js');
  const {s,rifles,ifv,scouts,truck}=mobile();
  const start = [ifv.x,ifv.z];
  while (s.tick < 14*hz) {
    stepGameState(s,computeAiCommands(s,'orelia'));
    if (s.tick===2) {
      assert.ok(!rifles.boardTargetId);
      assert.equal(scouts.boardTargetId,truck.id);
    }
    if (s.tick===4*hz+5) {
      assert.equal(rifles.boardTargetId,ifv.id);
    }
  }
  assert.deepEqual([ifv.x,ifv.z],start);
  assert.equal(ifv.passengerId,rifles.id);
  assert.ok(Math.hypot(scouts.x+300,scouts.z-222)>20);
  for (let i=0;i<2*hz;i++) stepGameState(s,computeAiCommands(s,'orelia'));
  assert.ok(ifv.autoDeploy && ifv.waypoints.length);
  assert.equal(ifv.passengerId,rifles.id);
});

for (const [side,prefix] of [['orelia','otf'],['severia','sga']]) {
  for (const kind of (prefix==='otf' ? ['btr','ifv'] : ['ifv'])) {
    test(side+' '+kind+' shares seats across ATGM, command and MG teams in deployment',()=>{
      const s=createGameState({[side+'Loadout']:['atgm','command','support',kind].map(t=>prefix+'_'+t)});
      const [at,hq,mg,car]=s.units.filter(u=>u.faction===side);
      const load=t=>stepGameState(s,[ride(t,car)]);
      const inspect=t=>inspectTransport(s,t,car);
      load(at);
      assert.equal(inspect(hq).occupied,3);
      assert.equal(inspect(hq).canBoard,true);
      load(hq);
      assert.deepEqual(inspect(mg).passengerIds,[at.id,hq.id]);
      const capacity = side==='orelia' && kind==='ifv' ? 8 : 12;
      assert.equal(car.seats,capacity);
      assert.equal(inspect(mg).freeSeats,capacity-7);
      assert.equal(inspect(mg).canBoard,capacity===12);
      load(mg);
      assert.equal(mg.carrierId,capacity===12 ? car.id : null);
      assert.equal(inspect(null).occupied,capacity===12 ? 12 : 7);
      stepGameState(s,[{cmd:'DEPLOY_PLACE',faction:side,unitId:car.id,x:170,z:side==='orelia'?245:-245}]);
      assert.equal(car.x,170);
      for(const t of [at,hq])assert.deepEqual([t.x,t.z,t.carrierId],[car.x,car.z,car.id]);
      stepGameState(s,[ride(hq,car,'DISEMBARK')]);
      assert.equal(hq.carrierId,null);
      assert.equal(inspect(mg).freeSeats,capacity===12 ? 4 : 5);
      if (!mg.carrierId) load(mg);
      assert.equal(inspect(null).occupied,8);
      stepGameState(s,[ride(at,car,'DISEMBARK')]);
      assert.equal(car.passengerId,mg.id);
      assert.equal(inspect(null).occupied,5);
      stepGameState(s,[{cmd:'DISEMBARK',faction:side,vehicleId:car.id}]);
      assert.equal(inspect(null).occupied,0);
      assert.equal(mg.carrierId,null);
    });
  }
}

function sharedRide() {
  const opts={oreliaLoadout:['otf_atgm','otf_command','otf_btr'],severiaLoadout:['sga_rifle']};
  const s=createGameState(opts),[at,hq,car]=s.units;
  const setup=[at,hq,car].map((u,i)=>({cmd:'DEPLOY_PLACE',faction:'orelia',unitId:u.id,x:[159,181,170][i],z:245}));
  return {s,opts,at,hq,car,setup};
}

test('two teams file in during battle, replay the ride and unload in distinct sectors',()=>{
  const {s,opts,at,hq,car,setup}=sharedRide();
  const log=createReplayRecorder(opts);
  log.record(0,setup);
  stepGameState(s,setup);
  const start=[{cmd:'START_BATTLE'},ride(at,car),ride(hq,car)];
  log.record(1,start);
  stepGameState(s,start);
  finishBoarding(s,at);finishBoarding(s,hq);
  assert.equal(inspectTransport(s,null,car).occupied,7);
  assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
  const travel=[{...deploy(at,car),unitIds:[car.id]}];
  log.record(s.tick+1,travel);
  advance(s,10*hz,travel);
  assert.equal(car.passengerId,null);
  assert.equal(at.carrierId,null);
  assert.equal(hq.carrierId,null);
  assert.ok(Math.hypot(at.x-hq.x,at.z-hq.z)>=5);
  assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
});

test('ride pickup retains the first team until the added team boards and the trip finishes',()=>{
  const {s,at,hq,car,setup}=sharedRide();
  stepGameState(s,[...setup,ride(at,car)]);
  stepGameState(s,[{cmd:'START_BATTLE'},deploy(hq,car)]);
  assert.equal(car.pickupTeamId,hq.id);
  assert.equal(at.carrierId,car.id);
  finishBoarding(s,hq);
  assert.equal(inspectTransport(s,null,car).occupied,7);
  advance(s,10*hz);
  assert.ok(!at.carrierId && !hq.carrierId && !car.passengerId);
});

test('group BOARD and RIDE reserve every team and wait for the last rider before departure',()=>{
  for (const orderType of ['BOARD','RIDE']) {
    const {s,opts,at,hq,car,setup}=sharedRide();
    setup[0].x=166;
    setup[1].x=187;
    const order={...deploy(at,car),orderType,unitIds:[hq.id,car.id,at.id],x:170,z:200};
    const log=createReplayRecorder(opts);
    const commands=[...setup,{cmd:'START_BATTLE'},order];
    log.record(1,commands);
    stepGameState(s,commands);
    assert.equal(s.events.filter(e=>e.type==='BOARD_APPROACH').length,2);
    assert.equal(inspectTransport(s,null,car).reserved,7);
    const start=[car.x,car.z];
    finishBoarding(s,at);
    assert.equal(hq.boardTargetId,car.id);
    assert.equal(inspectTransport(s,null,car).reserved,4);
    assert.equal(car.waypoints.length,0);
    finishBoarding(s,hq);
    assert.deepEqual([car.x,car.z],start);
    assert.equal(car.waypoints.length>0,orderType==='RIDE');
    assert.equal(inspectTransport(s,null,car).occupied,7);
    assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
    if (orderType==='BOARD') {
      for (const team of [at,hq]) stepGameState(s,[ride(team,car,'DISMOUNT')]);
    } else advance(s,10*hz);
    assert.equal(car.passengerId,null);
    assert.ok(Math.hypot(at.x-hq.x,at.z-hq.z)>=5);
  }
});

test('oversubscribed groups are refused together and a blocked ramp eventually releases all seats',()=>{
  const {s,team,other,car}=pickupRange();
  const group={...moveUnit(team,'BOARD'),unitIds:[team.id,car.id,other.id]};
  stepGameState(s,[{cmd:'START_BATTLE'},group]);
  assert.ok(s.events.some(e=>e.reason==='NO_SEATS'));
  assert.equal(inspectTransport(s,null,car).reserved,0);
  stepGameState(s,[ride(team,car)]);
  assert.equal(team.boardTargetId,car.id);
  // An obstacle appears on the planned path after the seats are reserved.
  s.buildings.push({...s.buildings[0],id:'closed_road',x:team.x+8,z:team.z,
    width:6,depth:16,rotY:0,passable:false,state:'intact',garrisonIds:[]});
  while (team.boardTargetId && s.tick<10*hz) stepGameState(s);
  assert.ok(s.events.some(e=>e.reason==='NO_ROUTE'));
  assert.equal(inspectTransport(s,null,car).freeSeats,12);
  assert.equal(team.waypoints.length,0);
});

test('a destroyed loaded APC ejects both teams under suppression',()=>{
  const {s,at,hq,car,setup}=sharedRide();
  stepGameState(s,[...setup,ride(at,car),ride(hq,car),{cmd:'START_BATTLE'}]);
  car.hp=1;
  s.pendingStrikes.push({strikeKind:'he',faction:'severia',x:car.x,z:car.z,caliberMm:120,
    scatter:0,radius:18,shellsLeft:1,nextShellTick:s.tick+1});
  stepGameState(s);
  assert.equal(car.alive,false);
  assert.equal(car.passengerId,null);
  for (const t of [at,hq]) {
    assert.equal(t.carrierId,null);
    assert.ok(t.suppression>58);
    assert.ok(s.events.some(e=>e.type==='DISEMBARKED' && e.unitId===t.id && e.emergency));
  }
});
