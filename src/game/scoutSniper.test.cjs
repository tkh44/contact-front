'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const {createGameState, stepGameState, getUnitDefinition, fireSolution,
  sniperAimRequiredTicks, SIM_TICK_RATE: hz} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');

function lane(distance=100, enemy='rifle', scoutVersion=2) {
  const state=createGameState({seed:2026, scoutVersion, autoStartBattle:true,
    oreliaLoadout:['otf_scout'], severiaLoadout:['sga_'+enemy]});
  const [team,target]=state.units;
  for (const [u,x,yaw] of [[team,-315,Math.PI/2],[target,-315+distance,-Math.PI/2]]) {
    Object.assign(u,{x,z:260,y:getElevationAt(x,260),hullYaw:yaw,targetFacingYaw:yaw,holdFire:true});
  }
  const fire={cmd:'ORDER_UNITS',faction:team.faction,unitIds:[team.id],orderType:'FIRE',
    x:target.x,z:target.z,targetUnitId:target.id};
  const shots=[];
  function advance(ticks, order) {
    for (let i=0;i<ticks;i++) {
      stepGameState(state,i || !order ? [] : [order]);
      shots.push(...state.events.filter(e=>e.unitId===team.id && e.type==='TRACER'));
    }
  }
  advance(2);
  return {state,team,target,fire,advance,shots};
}

test('both scout rosters retain 75 points, three seats, smoke, light AT and observation',()=>{
  for (const id of ['otf_scout','sga_scout']) {
    const def=getUnitDefinition(id);
    assert.deepEqual(def.roles,['sniper','spotter','rifle']);
    assert.deepEqual([def.cost,def.squadSize,def.smokeCharges,def.rockets,def.sightRange],[75,3,2,1,305]);
  }
  const {team,state,target}=lane(200,'rifle',1);
  assert.equal(team.soldiers[0].role,'leader');
  assert.equal(fireSolution(state,team,target).range,140);
});

test('first shot follows the range curve and only the struck soldier can take damage',()=>{
  for (const [idx,chance] of [.95,.9,.85,.75,.65,.5].entries()) {
    const {team,state,target,advance,fire,shots}=lane((idx+1)*50);
    assert.equal(fireSolution(state,team,target).sniperShot,true);
    advance(sniperAimRequiredTicks(team)-1,fire);
    assert.equal(shots.length,0);
    advance(1);
    assert.equal(shots.length,1);
    const shot=shots[0];
    assert.ok(shot.sniper && shot.suppressed);
    assert.equal(shot.hitChance,chance);
    assert.equal(team.ammo,team.maxAmmo-1);
    assert.equal(team.firingRevealTicks,hz);
    assert.deepEqual(target.soldiers.filter(s=>s.hp<100).map(s=>s.index),shot.hit?[shot.targetSoldierIndex]:[]);
  }
});

test('spotter corrects sustained shots, which reveal the position longer',()=>{
  const {team,fire,shots,advance}=lane();
  advance(48,fire);
  assert.equal(team.sniperCooldownTicks,4*hz);
  advance(4*hz+46);
  assert.equal(shots.length,1);
  advance(1);
  assert.equal(shots.length,2);
  assert.ok(Math.abs(shots[1].hitChance-.95)<1e-6);
  assert.equal(team.firingRevealTicks,2.5*hz);
});

test('smoke or hold fire breaks an almost complete aim without spending ammunition',()=>{
  for (const smoke of [false,true]) {
    const {team,state,fire,shots,advance}=lane();
    advance(47,fire);
    assert.equal(team.sniperAimTicks,47);
    if (smoke) state.smokes.push({id:'test',x:-265,z:260,radius:16,maxRadius:16,ttl:360,maxTtl:360,density:1});
    else team.holdFire=true;
    advance(10);
    assert.equal(team.sniperTargetId,null);
    assert.equal(team.sniperAimTicks,0);
    assert.equal(team.ammo,team.maxAmmo);
    assert.equal(shots.length,0);
  }
});

test('the precision lane cannot authorize extended area fire, anti-armor fire or a dead sniper',()=>{
  const {team,target,state}=lane(200);
  assert.equal(fireSolution(state,team,{x:target.x,z:target.z}).reason,'OUT_OF_RANGE');
  team.soldiers[0].alive=false;
  assert.equal(fireSolution(state,team,target).reason,'OUT_OF_RANGE');
  const tank=lane(100,'tank');
  assert.equal(fireSolution(tank.state,tank.team,tank.target).range,95);
  const close=lane(40);
  close.advance(1,close.fire);
  assert.ok(close.shots[0].suppressed && !close.shots[0].sniper);
});

test('losing the spotter costs both aim time and precision',()=>{
  const {team,fire,shots,advance}=lane();
  team.soldiers[1].alive=false;
  assert.equal(sniperAimRequiredTicks(team),75);
  advance(74,fire);
  assert.equal(shots.length,0);
  advance(1);
  assert.equal(shots[0].hitChance,.9*.78);
});

test('the exposed operator has priority over other members of a machine gun team',()=>{
  const {target,fire,advance,shots}=lane(100,'support');
  const operator=target.operatorIndex;
  advance(48,fire);
  assert.equal(shots[0].targetSoldierIndex,operator);
});
