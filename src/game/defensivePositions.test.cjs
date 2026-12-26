'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,buildTaskForce,stepGameState,SIM_TICK_RATE}=require('./simCore.js');
const {isOnFord,isOnBridge,isWaterAt}=require('./mapData.js');
const {watching}=require('./garrison.js');
const {computeAiCommands}=require('./aiCommander.js');
const {buildingControlsObjective,controlsObjective,objectiveSites,planObjectiveDefense}=require('./objectiveDefense.js');

test('a nearby facade must overlook the flag, and collapsed walls change its frontage',()=>{
  const state=createGameState();
  const bridgehead=state.vls[1];
  const house=state.buildings.find(b=>b.id==='bldg_house_nb_west');
  const guard={x:house.x,z:house.z,garrisonBuildingId:house.id};
  assert.ok(controlsObjective(state,bridgehead,guard));
  assert.ok(!controlsObjective(state,bridgehead,{x:guard.x,z:guard.z}));
  const wall={x:house.x*.6+bridgehead.x*.4,z:house.z*.6+bridgehead.z*.4,width:3,depth:10,rotY:.3};
  state.buildings.push(wall);
  assert.equal(buildingControlsObjective(state,bridgehead,house),false);
  wall.state='rubbled';
  assert.equal(buildingControlsObjective(state,bridgehead,house),true);
  house.state='rubbled';
  assert.equal(controlsObjective(state,bridgehead,guard),false);
});

test('infantry use unreserved frontage without learning about hidden occupants',()=>{
  const state=createGameState({autoStartBattle:true});
  const vl=state.vls[1];
  const own=state.units.filter(u=>u.faction==='severia' && !u.isVehicle);
  const plan=(team,planned)=>planObjectiveDefense(state,vl,[team],planned)[0];
  const first=plan(own[0]);
  assert.ok(first.buildingId);
  const second=plan(own[1],[first]);
  assert.ok(second.buildingId && second.buildingId!==first.buildingId);
  assert.ok(watching({...first,garrisonBuildingId:first.buildingId,windowYaw:first.facingYaw},vl));
  const foe=state.units.find(u=>u.faction==='orelia');
  Object.assign(foe,{garrisonBuildingId:first.buildingId,spottedBySeveria:false});
  state.buildings.find(b=>b.id===first.buildingId).garrisonIds.push(foe.id);
  assert.deepEqual(plan(own[0]),first);
  foe.spottedBySeveria=true;
  assert.notEqual(plan(own[0]).buildingId,first.buildingId);
  foe.spottedBySeveria=false;
  own[0].waypoints=[first];
  assert.deepEqual(plan(own[1]),second);
});

test('the commander assigns houses and leaves an established defender in place',()=>{
  const state=createGameState({autoStartBattle:true});
  const vl=state.vls[1];
  state.tick=SIM_TICK_RATE*40;
  while ((state.tick+22)%35) state.tick++;
  state.timeSec=state.tick/SIM_TICK_RATE;
  const orders=computeAiCommands(state,'severia');
  const home=orders.find(c=>c.buildingId && c.buildingId.startsWith('bldg_house_nb_'));
  assert.ok(home);
  const u=state.units.find(u=>u.id===home.unitIds[0]);
  Object.assign(u,{x:home.x,z:home.z,garrisonBuildingId:home.buildingId});
  vl.owner='severia';
  assert.ok(!computeAiCommands(state,'severia').some(c=>c.unitIds?.includes(u.id)));
});

for (const side of ['orelia','severia']) for (const force of ['infantry','armor']) {
  test(side+' '+force+' spreads across every objective with passable endpoints and room for armor',()=>{
    for (const vl of createGameState().vls) {
      const state=createGameState({autoStartBattle:true,[side+'Loadout']:buildTaskForce(side,force)});
      const units=state.units.filter(u=>u.faction===side);
      const orders=planObjectiveDefense(state,vl,units);
      assert.equal(orders.length,units.length);
      assert.deepEqual(planObjectiveDefense(state,vl,[...units].reverse()),orders);
      stepGameState(state,orders);
      assert.deepEqual(state.events.filter(e=>e.type==='ORDER_REJECTED'),[]);
      const assigned=[];
      for (const u of units) {
        const dest=u.waypoints.at(-1);
        assert.ok(dest && !isWaterAt(dest.x,dest.z));
        if (dest.buildingId) {
          assert.ok(!u.isVehicle);
          continue;
        }
        if (isOnFord(vl.x,vl.z) && u.isVehicle && u.mobility!=='amphibious') {
          assert.ok(!isOnFord(dest.x,dest.z) && dest.z*u.z>0);
        }
        if (isOnBridge(vl.x,vl.z)) assert.ok(isOnBridge(dest.x,dest.z));
        assert.ok(!assigned.some(a=>Math.hypot(a.x-dest.x,a.z-dest.z)<5),vl.name+' overlapping teams');
        assigned.push(dest);
      }
      if (isOnBridge(vl.x,vl.z)) assert.equal(objectiveSites(state,vl).filter(p=>p.kind==='wreck_truck').length,2);
    }
  });
}
