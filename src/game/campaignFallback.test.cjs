'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {createGameState,computeStateHash,stepGameState,SIM_TICK_RATE:hz}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');
const {getElevationAt}=require('./mapData.js');

const plan=s=>computeAiCommands(s,'severia');
const retreat=s=>plan(s).find(c=>c.aiTag==='smoke_withdraw');
const relief=s=>plan(s).find(c=>c.aiTag==='regroup_counterattack');
const place=(unit,x,z)=>Object.assign(unit,{x,z,y:getElevationAt(x,z)});

function line() {
  const state=createGameState({seed:2026,autoStartBattle:true,budget:5000,
    oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_tank','sga_engineer','sga_rifle','sga_command'],
    campaign:{chapter:0,fuel:0}});
  state.tick=1833;
  state.timeSec=state.tick/hz;
  const [enemy,tank,engineers,reserve,hq]=state.units;
  place(enemy,0,68);
  enemy.spottedBySeveria=true;
  place(tank,0,-5);
  tank.hp=tank.maxHp*.46;
  tank.recentAttackerId=enemy.id;
  place(engineers,0,-55);
  place(reserve,48,-48);
  place(hq,-140,-135);
  Object.assign(state.vls[0],{owner:'severia',attacked:true});
  return {state,enemy,tank,engineers,reserve,hq};
}

test('damaged armor uses smoke, reverses to an engineer and gets serviced while a fresh team moves up',()=>{
  const {state,tank,engineers,reserve}=line();
  const hash=computeStateHash(state),hp=tank.hp;
  const order=retreat(state);
  assert.equal(order.orderType,'REVERSE');
  assert.ok(Math.hypot(order.x-engineers.x,order.z-engineers.z)<14);
  assert.deepEqual(relief(state).unitIds,[reserve.id]);
  assert.equal(relief(state).aiObjectiveId,'vl1');
  assert.ok(plan(state).some(c=>c.cmd==='POP_UNIT_SMOKE' && c.unitIds.includes(tank.id)));
  assert.equal(hash,computeStateHash(state));
  let retreats=0;
  for(let i=0;i<30*hz;i++){
    const orders=plan(state);
    retreats+=orders.filter(c=>c.aiTag==='smoke_withdraw' && c.unitIds.includes(tank.id)).length;
    stepGameState(state,orders);
  }
  assert.equal(retreats,1);
  assert.ok(tank.hp>hp);
  assert.ok(engineers.repairParts<90);
});
test('hidden movement, skirmish and immobilized vehicles do not trigger a campaign rescue',()=>{
  const {state,enemy,tank}=line();
  enemy.spottedBySeveria=false;
  const blind=plan(state);
  place(enemy,110,45);
  assert.deepEqual(plan(state),blind);
  assert.equal(retreat(state),undefined);
  enemy.spottedBySeveria=true;
  tank.immobilized=true;
  assert.equal(retreat(state),undefined);
  tank.immobilized=false;
  state.campaign=null;
  assert.equal(retreat(state),undefined);
});
test('relief leaves committed, depleted and recently used reserves alone',()=>{
  for(const change of [({reserve})=>reserve.waypoints.push({x:86,z:83}),
    ({reserve})=>reserve.aliveCount=3,({state})=>state.factions.severia.tactics.lastCounterTick=state.tick-10]){
    const battle=line();
    change(battle);
    assert.ok(retreat(battle.state));
    assert.equal(relief(battle.state),undefined);
  }
});
test('a battered officer only gives up ground when pressured, then remains behind the line',()=>{
  const {state,tank,hq,enemy}=line();
  place(tank,-125,-155);
  tank.hp=tank.maxHp;
  place(hq,0,-5);
  hq.aliveCount=2;
  assert.equal(retreat(state),undefined);
  hq.recentAttackerId=enemy.id;
  assert.equal(retreat(state).orderType,'FALLBACK');
  state.factions.severia.tactics.ralliedIds.push(hq.id);
  assert.ok(!plan(state).some(c=>c.unitIds?.includes(hq.id)&&c.cmd==='ORDER_UNITS'));
});
test('a second guard already on the post leaves the local reserve uncommitted',()=>{
  const {state,hq}=line();
  place(hq,20,-5);
  assert.ok(retreat(state));
  assert.equal(relief(state),undefined);
});
