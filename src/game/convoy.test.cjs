'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'axle';
require('./runSimCli.js');
const { createGameState, stepGameState, SIM_TICK_RATE, computeStateHash,
  createReplayRecorder, stepReplayPlayback, isInsideBuilding } = require('./simCore.js');
const { computeAiCommands } = require('./aiCommander.js');
const { openingOrders } = require('./openingOrders.js');
const { getTerrainTypeAt } = require('./mapData.js');
const { westRoute, eastRoute } = require('./axleData.js');

const battle = () => createGameState({seed:2026,autoStartBattle:true});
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

test('hold brakes the truck, allows repair, and redirect only works before the fork',()=>{
  const state=battle();
  state.units=state.units.filter(u=>u.faction==='orelia');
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

test('unescorted trucks can be spotted and destroyed by a real ambush',()=>{
  const state=battle();
  const orders=convoy(state).map(t=>dispatch(t,'west'));
  let losses=0;
  while(!state.done && state.timeSec<135){
    const cmds=computeAiCommands(state,'severia');
    if (!state.tick) cmds.push(...orders);
    stepGameState(state,cmds);
    losses+=state.events.filter(e=>e.type==='CONVOY_LOST').length;
  }
  assert.equal(state.winReason,'convoy_lost');
  assert.equal(losses,2);
  assert.equal(state.convoy.lost,2);
  assert.equal(convoy(state).filter(t=>!t.alive && t.convoyStatus==='lost').length,2);
  assert.equal(state.factions.orelia.stats.shotsFired,0);
});

for (const road of ['west','east']) {
  test('escorted '+road+' route wins and replays deterministically',()=>{
    const state=battle(), history=createReplayRecorder({seed:2026,autoStartBattle:true});
    const trucks=convoy(state);
    while (!state.done && state.timeSec<210) {
      const commands=computeAiCommands(state,'severia');
      if (!state.tick) commands.push(...openingOrders(state,'orelia',road,[],new Set()));
      if (state.tick===60*SIM_TICK_RATE) commands.push(...trucks.map(t=>dispatch(t,road)));
      if (commands.length) history.record(state.tick+1,commands);
      stepGameState(state,commands);
    }
    assert.equal(state.winReason,'convoy_delivered');
    assert.equal(state.convoy.delivered,2);
    const replay=stepReplayPlayback(history.finalize(state),state.tick);
    assert.deepEqual(replay.convoy,state.convoy);
    assert.equal(computeStateHash(replay),computeStateHash(state));
  });
}

test('losing the first truck still permits a rescue via the opposite depot',()=>{
  const state=battle();
  const trucks=convoy(state);
  let lostAt=0;
  while(!state.done && state.timeSec<250){
    const commands=computeAiCommands(state,'severia');
    if (!state.tick) commands.push(dispatch(trucks[0],'west'));
    if (!lostAt && state.convoy.lost) {
      lostAt=state.tick;
      commands.push(...openingOrders(state,'orelia','east',[],new Set()));
    }
    if (lostAt && state.tick===lostAt+60*SIM_TICK_RATE)
      commands.push(dispatch(trucks[1],'east'),dispatch(trucks[2],'east'));
    stepGameState(state,commands);
  }
  assert.equal(state.winReason,'convoy_delivered');
  assert.deepEqual(state.convoy,{delivered:2,lost:1});
});

test('a different seed can shift the main ambush to the other road',()=>{
  const patrol = seed=>createGameState({seed,autoStartBattle:true}).units.find(u=>u.typeId==='sga_recon');
  assert.ok(patrol(2026).x<0);
  assert.ok(patrol(2027).x>0);
});
