'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,SIM_TICK_RATE}=require('./simCore.js');
const {stepAid,AID_SECONDS}=require('./casualtyAid.js');
const duration=SIM_TICK_RATE*AID_SECONDS;

function wound(battlefieldVersion=2,hp=45) {
  const state=createGameState({seed:2026,battlefieldVersion,autoStartBattle:true,
    oreliaLoadout:['otf_rifle','otf_command'],severiaLoadout:['sga_rifle','sga_command']});
  const u=state.units[0],patient=u.soldiers[1];
  Object.assign(patient,{hp,injured:true});
  u.hp-=100-hp;
  return {state,u,patient};
}

test('quiet buddy aid restores function once, without replenishing the roster or legacy tapes',()=>{
  for(const version of [1,2]) {
    const {state,u,patient}=wound(version);
    const events=[];
    for(let i=1;i<=duration*2;i++) {
      stepGameState(state,[]);
      if(i<duration) assert.equal(patient.hp,45);
      if(i===1 && version===2) {
        assert.equal(u.aid.patient,1);
        const hash=computeStateHash(state);
        u.aid.ticks++;
        assert.notEqual(computeStateHash(state),hash);
        u.aid.ticks--;
      }
      for(const event of state.events) if(event.type==='WOUND_DRESSED') events.push(i);
    }
    assert.deepEqual(events,version===2?[duration]:[]);
    assert.equal(patient.hp,version===2?60:45);
    assert.equal(patient.injured,version===1);
    assert.equal(u.aliveCount,12);
    assert.equal(u.hp,1100+patient.hp);
  }
});

test('severe wounds stay injured, casualties never return, no second dressing after another hit',()=>{
  const {state,u,patient}=wound(2,10);
  const casualty=u.soldiers[3];
  Object.assign(casualty,{hp:0,alive:false,injured:true});
  u.aliveCount--;
  for(let i=1;i<=duration;i++) stepGameState(state,[]);
  assert.equal(patient.hp,32);
  assert.equal(patient.injured,true);
  assert.equal(casualty.alive,false);
  assert.equal(u.hp,1032);
  patient.hp=7;
  for(let i=1;i<=duration;i++) stepGameState(state,[]);
  assert.equal(patient.hp,7);
});

test('incoming fire, leaving cover or losing the helper interrupts work without granting health',()=>{
  const {state,u,patient}=wound();
  stepGameState(state,[]);
  for(const block of [{speed:1},{carrierId:'transport'},{inContact:true},
    {suppression:16},{incomingFire:{tick:state.tick}},{moraleState:'Routed'}]) {
    const original={...u};
    Object.assign(u,block);
    stepAid(state,u,SIM_TICK_RATE);
    assert.equal(u.aid,null);
    Object.assign(u,original);
  }
  for(const s of u.soldiers) if(s!==patient) s.worldX+=100;
  stepAid(state,u,SIM_TICK_RATE);
  assert.equal(u.aid,null);
  assert.equal(patient.hp,45);
});
