'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'axle';
require('./runSimCli.js');
const { createGameState, stepGameState, SIM_TICK_RATE, computeStateHash,
  createReplayRecorder, stepReplayPlayback, isInsideBuilding, fireSolution } = require('./simCore.js');
const { computeAiCommands } = require('./aiCommander.js');
const { checkConvoy, unloadSeconds } = require('./convoy.js');
const { openingOrders } = require('./openingOrders.js');
const { getTerrainTypeAt, getElevationAt } = require('./mapData.js');
const { westRoute, eastRoute } = require('./axleData.js');

const battle = (missileVersion,mortarVersion) => createGameState({seed:2026,autoStartBattle:true,missileVersion,mortarVersion});
// Keep the original commands, deadlines and mission seeds playable on old
// recordings. Re-run each scenario with the current guidance and reactions.
function missionTest(title,run) {
  test(title+' (legacy missiles)',()=>run(1,1));
  test(title+' (legacy impacts)',()=>run(2,1));
  test(title+' (current combat)',()=>run(2,2));
}
const convoy = state => state.units.filter(t=>t.isConvoy);
const dispatch = (truck, action) => ({cmd:'CONVOY',faction:'orelia',unitId:truck.id,action});
function advance(state,seconds) {
  for (let i=0; i<seconds*SIM_TICK_RATE && !state.done; i++) stepGameState(state);
}

test('drivers ignore normal combat, hostile, invalid and setup commands',()=>{
  const state=createGameState({oreliaLoadout:[],severiaLoadout:[]});
  assert.equal(state.mapId,'axle');
  assert.equal(state.timeRemainingSec,480);
  assert.deepEqual(convoy(state).map(t=>t.truckNumber),[1,2,3]);
  const [truck]=convoy(state);
  const start=[truck.x,truck.z];
  stepGameState(state,[{cmd:'DEPLOY_PLACE',unitId:truck.id,faction:'orelia',x:231,z:220},
    dispatch(truck,'west'),{cmd:'START_BATTLE'}]);
  stepGameState(state,[{...dispatch(truck,'west'),faction:'severia'},dispatch(truck,'resume'),
    dispatch(truck,'invalid'),{cmd:'ORDER_UNITS',faction:'orelia',unitIds:[truck.id],orderType:'MOVE',x:4,z:10}]);
  assert.deepEqual([truck.x,truck.z],start);
  assert.equal(truck.convoyStatus,'waiting');
  assert.equal(truck.route,null);
  assert.equal(truck.ammo,0);
  assert.equal(truck.seats,0);
  assert.equal(truck.waypoints.length,0);
  assert.equal(state.units.find(u=>u.variant==='scout').z<state.vls[0].z+40,true);
});

test('manual fire with spent rockets can still shoot fuel trucks but not armored vehicles',()=>{
  const state=battle();
  const rifle=state.units.find(u=>u.typeId==='sga_rifle');
  const ifv=state.units.find(u=>u.typeId==='otf_ifv');
  const [truck]=convoy(state);
  state.units=state.units.filter(u=>u===rifle || u.faction==='orelia');
  for (const u of state.units) u.holdFire=true;
  assert.ok(rifle.maxRockets>0);
  Object.assign(rifle,{rockets:0,x:truck.x,z:truck.z-25,y:getElevationAt(truck.x,truck.z-25)});
  stepGameState(state);
  assert.equal(fireSolution(state,rifle,ifv).reason,'NO_ROCKETS');
  assert.equal(fireSolution(state,rifle,truck).reason,null);
  const hp=truck.hp, ammo=rifle.ammo;
  stepGameState(state,[{cmd:'ORDER_UNITS',orderType:'FIRE',faction:rifle.faction,
    unitIds:[rifle.id],targetUnitId:truck.id,x:truck.x,z:truck.z}]);
  assert.equal(rifle.fireOrder.targetUnitId,truck.id);
  advance(state,2);
  assert.ok(rifle.ammo<ammo);
  assert.ok(truck.hp<hp);
});

test('hold brakes the truck, allows repair, and redirect only works before the fork',()=>{
  const state=battle();
  state.units=state.units.filter(u=>u.faction==='orelia');
  for (const flag of state.vls) Object.assign(flag,{owner:'orelia',capture:100});
  const [truck]=convoy(state);
  const engineer=state.units.find(u=>u.variant==='engineer');
  stepGameState(state,[dispatch(truck,'west')]);
  advance(state,21);
  assert.equal(truck.nextStop,2);
  stepGameState(state,[dispatch(truck,'hold')]);
  advance(state,2);
  assert.equal(truck.convoyStatus,'held');
  assert.equal(truck.speed,0);
  const stop=[truck.x,truck.z];
  Object.assign(engineer,{x:truck.x+8,z:truck.z});
  truck.hp=65;
  advance(state,2);
  assert.deepEqual([truck.x,truck.z],stop);
  assert.ok(truck.hp>65);
  stepGameState(state,[dispatch(truck,'east')]);
  for(let i=0;i<35*SIM_TICK_RATE && !truck.committed;i++)stepGameState(state);
  assert.equal(truck.committed,true);
  assert.equal(truck.route,'east');
  assert.ok(state.events.some(e=>e.type==='CONVOY_FORK'));
  stepGameState(state,[dispatch(truck,'hold')]);
  advance(state,2);
  stepGameState(state,[dispatch(truck,'west')]);
  assert.equal(truck.convoyStatus,'held');
  assert.equal(truck.route,'east');
  stepGameState(state,[dispatch(truck,'resume')]);
  advance(state,108);
  assert.equal(truck.convoyStatus,'delivered');
  assert.equal(truck.alive,false);
  assert.ok(Math.hypot(truck.x-eastRoute.at(-1).x,truck.z-eastRoute.at(-1).z)<9);
  assert.equal(state.convoy.delivered,1);
  assert.equal(state.factions.orelia.stats.vehiclesLost,0);
  assert.equal(state.done,false);
});

test('simultaneous departures can split roads and pass a parked truck on clear terrain',()=>{
  const state=battle();
  state.units=state.units.filter(u=>u.faction==='orelia');
  for (const flag of state.vls) Object.assign(flag,{owner:'orelia',capture:100});
  const [parked,left,right]=convoy(state);
  stepGameState(state,[dispatch(left,'west'),dispatch(right,'east')]);
  while(!state.done && state.timeSec<130) {
    stepGameState(state);
    if (state.tick%10) continue;
    for(const truck of [left,right]){
      assert.notEqual(getTerrainTypeAt(truck.x,truck.z),'forest');
      assert.ok(!state.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,truck.x,truck.z,2)));
    }
  }
  assert.equal(parked.convoyStatus,'waiting');
  assert.equal(state.convoy.delivered,2);
  assert.equal(state.winReason,'convoy_delivered');
  assert.equal(state.winner,'orelia');
  assert.ok(Math.abs(left.x-westRoute.at(-1).x)<9);
  assert.ok(Math.abs(right.x-eastRoute.at(-1).x)<9);
});

test('no deliveries means no victory even when all defenders are gone and all flags are held',()=>{
  const state=battle();
  state.units=state.units.filter(u=>u.faction==='orelia');
  for (const v of state.vls) Object.assign(v,{owner:'orelia',capture:100});
  state.tick=state.maxTicks-2;
  stepGameState(state);
  assert.equal(state.done,false);
  stepGameState(state);
  assert.equal(state.winReason,'convoy_timeout');
  assert.equal(state.winner,'severia');
});

missionTest('the opening preset alone leaves a live ambush beyond the bend',(missileVersion,mortarVersion)=>{
  const state=battle(missileVersion,mortarVersion);
  const orders=[...openingOrders(state,'orelia','west',[],new Set()),...convoy(state).map(t=>dispatch(t,'west'))];
  let losses=0;
  // A missed missile can leave the gunner finishing the job with the cannon.
  const deadline=missileVersion===1 ? 135 : 150;
  while(!state.done && state.timeSec<deadline){
    const cmds=computeAiCommands(state,'severia');
    if (!state.tick) cmds.push(...orders);
    stepGameState(state,cmds);
    losses+=state.events.filter(e=>e.type==='CONVOY_LOST').length;
  }
  assert.equal(state.winReason,'convoy_lost');
  assert.equal(state.winner,'severia');
  assert.equal(losses,2);
  assert.equal(state.convoy.lost,2);
  assert.equal(convoy(state).filter(t=>!t.alive && t.convoyStatus==='lost').length,2);
  assert.ok(state.factions.orelia.stats.shotsFired>0);
});

test('drivers stage outside each fight, can switch at the Fork and cannot capture flags',()=>{
  const state=battle();
  state.units=state.units.filter(u=>u.faction==='orelia');
  const [truck]=convoy(state);
  const [fork,,,mill,cottage]=state.vls;
  state.units.find(u=>u.variant==='scout').z=135;
  stepGameState(state,[dispatch(truck,'west')]);
  advance(state,25);
  assert.equal(truck.waitFor,'Fork');
  assert.equal(fork.owner,null);
  assert.ok(truck.z>140);
  const team=state.units.find(u=>u.variant==='scout');
  Object.assign(team,{x:-22,z:90});
  advance(state,31);
  assert.equal(fork.owner,'orelia');
  assert.equal(truck.waitFor,mill.name);
  assert.equal(truck.committed,false);
  stepGameState(state,[dispatch(truck,'east')]);
  assert.equal(truck.waitFor,cottage.name);
  Object.assign(team,{x:149,z:-108});
  advance(state,12);
  assert.equal(truck.route,'east');
  assert.equal(truck.committed,true);
  assert.equal(truck.convoyStatus,'moving');
  assert.equal(mill.owner,null);
  advance(state,90);
  assert.equal(truck.convoyStatus,'blocked');
  assert.equal(state.convoy.delivered,0);
  assert.equal(state.vls[2].owner,null);
});

test('one pump per yard, FIFO by arrival, pauses under attack and resumes without losing fuel',()=>{
  const state=battle(), [second,first,other]=convoy(state);
  state.units=state.units.filter(u=>u.faction==='orelia');
  const [,west,east]=state.vls;
  for (const flag of [west,east]) Object.assign(flag,{owner:'orelia',capture:100});
  for (const [i,t] of [first,second,other].entries())
    Object.assign(t,{convoyStatus:'queued',route:t===other?'east':'west',arrivalTick:i+1,unloadTicks:0,committed:true});
  advance(state,4);
  assert.equal(first.unloadLeft,unloadSeconds-4);
  assert.equal(other.unloadLeft,unloadSeconds-4);
  assert.equal(second.convoyStatus,'queued');
  assert.equal(second.unloadTicks,0);
  west.attacked=true;
  checkConvoy(state,SIM_TICK_RATE);
  assert.equal(first.convoyStatus,'blocked');
  assert.equal(first.unloadTicks,4*SIM_TICK_RATE);
  west.attacked=false;
  stepGameState(state,[dispatch(first,'hold'),dispatch(second,'west')]);
  assert.equal(first.unloadTicks,4*SIM_TICK_RATE+1);
  assert.equal(second.convoyStatus,'queued');
  advance(state,unloadSeconds);
  assert.equal(first.convoyStatus,'delivered');
  assert.equal(other.convoyStatus,'delivered');
  assert.equal(state.winReason,'convoy_delivered');
});

test('unobserved plans and pressure on both bends keep the mobile defenders at home',()=>{
  const state=battle();
  const [, , ,west,east]=state.vls;
  const [truck]=convoy(state);
  Object.assign(truck,{route:'west',committed:true,x:west.x,z:west.z,spottedBySeveria:false});
  const cars=state.units.filter(u=>u.faction==='severia' && u.isVehicle);
  for (const u of state.units) u.spottedBySeveria=false;
  checkConvoy(state,SIM_TICK_RATE);
  assert.ok(cars.every(u=>!u.responseRoute));
  west.contested=east.contested=true;
  truck.spottedBySeveria=true;
  checkConvoy(state,SIM_TICK_RATE);
  assert.ok(cars.filter(u=>u.typeId!=='sga_ifv').every(u=>!u.responseRoute));
  east.contested=false;
  checkConvoy(state,SIM_TICK_RATE);
  assert.equal(cars.find(u=>u.x>100).responseRoute,'west');
  assert.equal(cars.find(u=>u.x<0).responseRoute,undefined);
});

for (const road of ['west','east']) {
  missionTest('an escorted '+road+' push draws reinforcements across the map, wins and replays deterministically',(missileVersion,mortarVersion)=>{
    const seed=road==='west'?2027:2026;
    const opts={seed,autoStartBattle:true,missileVersion,mortarVersion};
    const state=createGameState(opts), history=createReplayRecorder(opts);
    const trucks=convoy(state),west=road==='west';
    const escorts=state.units.filter(u=>u.faction==='orelia'&&!u.isConvoy&&!u.isOfficer);
    const push=(units,goal)=>({cmd:'ORDER_UNITS',orderType:'ATTACK_MOVE',unitIds:units.map(u=>u.id),
      x:goal.x,z:goal.z,objectiveId:goal.id,faction:'orelia'});
    const clearStation=west && missileVersion===2;
    // On the east road push the lookout up before the reserve passes out
    // of view. Older tapes keep their original orders on both roads.
    const pushTime=clearStation ? 150 : !west && mortarVersion===2 ? 90 : 105;
    const station=state.buildings.find(b=>b.id==='bldg_station');
    const relief=state.units.find(u=>u.typeId==='sga_recon');
    assert.ok(west ? relief.x>0 : relief.x<0);
    let crossed=false, warning=false, reserve=false;
    while (!state.done && state.timeSec<410) {
      const commands=computeAiCommands(state,'severia');
      if (!state.tick) commands.push(...openingOrders(state,'orelia',road,[],new Set()));
      if (state.tick===60*SIM_TICK_RATE) commands.push(push(escorts.filter(u=>!u.isVehicle),state.vls[west?3:4]));
      // Give the western infantry time to reach the bend before committing
      // the IFV. A lone vehicle at the depot is exposed to the reserve.
      if (state.tick===pushTime*SIM_TICK_RATE) commands.push(push(escorts,state.vls[west?1:2]));
      if (!west && state.tick===129*SIM_TICK_RATE) commands.push(push(escorts.filter(u=>u.isVehicle),{x:264,z:-249}));
      if (state.tick===206*SIM_TICK_RATE) commands.push(...trucks.map(t=>dispatch(t,road)));
      // The freight office overlooks the pump. Prepare that known building
      // with two barrages and send in the rifles and engineers after lift.
      if (clearStation && (state.tick===220*SIM_TICK_RATE || state.tick===235*SIM_TICK_RATE))
        commands.push({cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'he',x:station.x,z:station.z});
      if (clearStation && state.tick===250*SIM_TICK_RATE) commands.push({
        cmd:'ORDER_UNITS',orderType:'ASSAULT',faction:'orelia',x:station.x,z:station.z,
        unitIds:escorts.filter(u=>u.alive && (u.typeId==='otf_rifle'||u.variant==='engineer')).map(u=>u.id)
      });
      if (commands.length) history.record(state.tick+1,commands);
      stepGameState(state,commands);
      crossed ||= west ? relief.x<0 : relief.x>0;
      warning ||= state.events.some(e=>e.type==='CROSS_ROAD' && e.route===road);
      reserve ||= state.events.some(e=>e.type==='RESERVE_REPORTED' && e.route===road);
    }
    assert.ok(crossed,'vehicle physically crossed the center line');
    assert.ok(warning && reserve,'a lookout reports both enemy responses');
    assert.equal(state.winReason,'convoy_delivered');
    assert.equal(state.convoy.delivered,2);
    assert.equal(state.winner,'orelia');
    // A tape recorded before guided rounds changed had no version field.
    const tape=history.finalize(state);
    if (missileVersion===1) delete tape.initialOpts.missileVersion;
    if (mortarVersion===1) delete tape.initialOpts.mortarVersion;
    const replay=stepReplayPlayback(tape,state.tick);
    assert.equal(replay.mortarVersion,mortarVersion);
    assert.equal(replay.missileVersion,missileVersion);
    assert.deepEqual(replay.convoy,state.convoy);
    assert.equal(computeStateHash(replay),computeStateHash(state));
  });
}

missionTest('a west push draws both reserves and two survivors can break through east',(missileVersion,mortarVersion)=>{
  const state=battle(missileVersion,mortarVersion), [lead,...survivors]=convoy(state);
  const escorts=state.units.filter(u=>u.faction==='orelia' && !u.isConvoy).map(u=>u.id);
  const push=v=>({cmd:'ORDER_UNITS',orderType:'ATTACK_MOVE',unitIds:escorts,
    x:v.x,z:v.z,objectiveId:v.id,faction:'orelia'});
  const reserve=state.units.find(u=>u.typeId==='sga_ifv');
  const rifle=state.units.find(u=>u.typeId==='otf_rifle');
  // Send the follow-up trucks while the reserve is west of the exit.
  // Break contact ten seconds earlier under current fire rules to keep
  // the eastern escort ahead of the returning IFV.
  const switchTime=mortarVersion===2 ? 85 : 95;
  const departure=missileVersion===1 ? 285 : 240;
  let barrage=false, lastCorrection=0;
  while (!state.done && state.timeSec<450) {
    const commands=computeAiCommands(state,'severia');
    if (!state.tick) commands.push(...openingOrders(state,'orelia','west',[],new Set()),dispatch(lead,'west'));
    if (state.tick===switchTime*SIM_TICK_RATE) commands.push(push(state.vls[4]));
    if (state.tick===183*SIM_TICK_RATE) commands.push(push(state.vls[2]));
    if (state.tick===departure*SIM_TICK_RATE) commands.push(...survivors.map(t=>dispatch(t,'east')));
    // The IFV can swing back from the west. Screen the eastern exit and
    // call fire only once the returning reserve has actually been spotted.
    if (state.tick===220*SIM_TICK_RATE) commands.push({cmd:'ORDER_UNITS',faction:'orelia',
      unitIds:[rifle.id],orderType:'MOVE',x:182,z:-235});
    if (!barrage && state.timeSec>205 && reserve.alive && reserve.spottedByOrelia && reserve.x>80) {
      commands.push({cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'he',
        x:reserve.x+(reserve.speed>1?16:0),z:reserve.z});
      barrage=true;
    }
    // As the trucks clear the fork, observe the return road once per
    // second. Allow ten seconds for the salvo to land before correcting
    // onto a visible hull with four seconds of lead.
    if (missileVersion===2 && barrage && state.timeSec>departure+45 && state.tick%SIM_TICK_RATE===0 &&
        state.timeSec>lastCorrection+10 && reserve.alive && reserve.spottedByOrelia && reserve.x>80 &&
        state.factions.orelia.offmap.he && !state.factions.orelia.offmap.heCooldown) {
      commands.push({cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'he',
        x:reserve.x+reserve.vx*4,z:reserve.z+reserve.vz*4});
      lastCorrection=state.timeSec;
    }
    stepGameState(state,commands);
  }
  assert.ok(barrage,'the west reserve returns to challenge the eastern exit');
  if (missileVersion===2) assert.ok(lastCorrection>departure,'the convoy receives observed fire support');
  assert.equal(lead.convoyStatus,'lost');
  assert.equal(state.units.filter(u=>u.responseRoute==='west').length,2);
  assert.equal(state.winReason,'convoy_delivered');
  assert.equal(state.winner,'orelia');
  assert.deepEqual(state.convoy,{delivered:2,lost:1});
});

test('destroying the escort ends a stranded convoy but drivers can finish an open route',()=>{
  for (const clear of [false,true]) {
    const state=battle();
    state.units=convoy(state);
    if (clear) for (const v of state.vls) Object.assign(v,{owner:'orelia',capture:100});
    stepGameState(state,convoy(state).map(t=>dispatch(t,'west')));
    advance(state,150);
    assert.equal(state.winReason,clear?'convoy_delivered':'convoy_stranded');
  }
});

test('a different seed can shift the main ambush to the other road',()=>{
  const patrol = seed=>createGameState({seed,autoStartBattle:true}).units.find(u=>u.typeId==='sga_recon');
  assert.ok(patrol(2026).x<0);
  assert.ok(patrol(2027).x>0);
});
