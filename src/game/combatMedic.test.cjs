'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,SIM_TICK_RATE:rate}=require('./simCore.js');
const {stepMedics}=require('./combatMedic.js');

function battle(battlefieldVersion=3) {
  const state=createGameState({seed:2026,battlefieldVersion,autoStartBattle:true,
    oreliaLoadout:['otf_rifle','otf_command','otf_breach'],severiaLoadout:['sga_rifle','sga_command']});
  const [rifle,command,breach,enemy]=state.units;
  return {state,rifle,command,breach,enemy};
}
function wound(u,i,hp) {
  u.hp-=100-hp;
  return Object.assign(u.soldiers[i],{hp,injured:true});
}
function place(state) {
  state.buildings=[];
  for (const u of state.units) for (const s of u.soldiers) Object.assign(s,{worldX:0,worldZ:0});
}
function advance(state,n,clear=()=>true) {
  for(let i=0;i<n;i++) stepMedics(state,rate,clear);
}

test('v3 assigns secondary roles symmetrically without altering the old squads or stores',()=>{
  const old=battle(2),fresh=battle();
  for (const [i,u] of fresh.state.units.entries()) {
    const v=old.state.units[i];
    assert.equal(v.medicIndex,undefined);
    assert.equal(u.soldiers[u.medicIndex]?.medic,['field','rescue',undefined,'field','rescue'][i]);
    for (const key of ['ammo','maxAmmo','aliveCount','cost','rockets']) assert.equal(u[key],v[key]);
    assert.deepEqual(u.soldiers.map(s=>s.role),v.soldiers.map(s=>s.role));
  }
});

test('both armies treat wounds during a live simulation and hash their progress',()=>{
  const {state,rifle,enemy}=battle();
  for(const team of [rifle,enemy]) wound(team,1,30);
  const treated=[];
  for(let i=0;i<9*rate;i++) {
    stepGameState(state,[]);
    if (!i) {
      const hash=computeStateHash(state);
      rifle.aid.helperUnitId+='x';
      assert.notEqual(computeStateHash(state),hash);
      rifle.aid.helperUnitId=rifle.aid.helperUnitId.slice(0,-1);
    }
    for (const e of state.events) if (e.type==='WOUND_DRESSED' && e.medic) treated.push(e.unitId);
  }
  assert.deepEqual(treated.sort(),[rifle.id,enemy.id]);
});

test('rescue medic prioritizes worst living friendly wound, field medic helps another casualty',()=>{
  const {state,rifle,command,breach}=battle();
  place(state);
  const casualty=wound(breach,0,0);
  casualty.alive=false;
  const patient=wound(breach,1,8),other=wound(rifle,2,50);
  advance(state,3*rate-1);
  assert.equal(command.medicTargetId,breach.id);
  assert.equal(rifle.medicTargetId,rifle.id);
  assert.equal(patient.hp,8);
  advance(state,1);
  assert.equal(patient.hp,52);
  assert.equal(patient.injured,true);
  assert.equal(casualty.hp,0);
  assert.equal(other.hp,50);
  advance(state,2*rate);
  assert.equal(other.hp,70);
  assert.equal(other.injured,false);
  patient.hp=3;
  advance(state,9*rate);
  assert.equal(patient.hp,3);
});

test('blocked approach, movement, fire, garrisons and wounded medics leave only buddy aid',()=>{
  const {state,command,rifle,breach}=battle();
  place(state);
  wound(rifle,rifle.medicIndex,25);
  const patient=wound(breach,1,15);
  const helper=command.soldiers[command.medicIndex];
  helper.worldX=13;
  advance(state,rate);
  assert.equal(breach.aid.totalTicks,6*rate);
  advance(state,1,()=>false);
  assert.equal(breach.aid.ticks,1);
  assert.equal(breach.aid.medic,undefined);
  for (const block of [{speed:1},{inContact:true},{garrisonBuildingId:'house'},{incomingFire:{tick:state.tick}}]) {
    const previous={...command};
    Object.assign(command,block);
    advance(state,1);
    assert.equal(breach.aid.medic,undefined);
    Object.assign(command,previous);
  }
  wound(command,command.medicIndex,30);
  advance(state,8*rate);
  assert.equal(patient.hp,37);
});
