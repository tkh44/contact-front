'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {orchardStress,stressOrders,STRESS_TICKS}=require('./orchardStress.js');
const {stepGameState,computeStateHash}=require('./simCore.js');

for (const archived of [true,false]) for (const recovery of [false,true])
test('Orchard ranks and checkpoints · '+(archived?'v4':'current field')+' · '+(recovery?'current crews':'legacy crews'),()=>{
  const s=orchardStress(), shots=new Set(), counts={}, hashes=[];
  assert.equal(s.recoveryVersion,1);
  if (archived) s.battlefieldVersion=4;
  if (!recovery) delete s.recoveryVersion;
  const exits=[];
  assert.equal(s.units.length,34);
  assert.equal(s.units.reduce((sum,u)=>sum+u.soldiers.length,0),232);
  for (let i=0;i<17;i++) {
    const a=s.units[i],b=s.units[i+17];
    assert.equal(a.x,b.x);
    assert.equal(a.z,-b.z);
    assert.equal(Math.abs(a.hullYaw-b.hullYaw), Math.PI);
  }
  for (let i=0;i<STRESS_TICKS;i++) {
    stepGameState(s,stressOrders(s));
    for (const event of s.events) {
      if (event.type==='CREW_BAILED') exits.push([s.tick,event.unitId]);
      counts[event.type]=(counts[event.type]||0)+1;
      if (event.type==='TRACER') shots.add(event.faction);
    }
    if (s.tick%300===0) hashes.push(computeStateHash(s));
  }
  assert.equal(counts.ORDER_REJECTED,undefined);
  assert.equal(counts.OFFMAP_CALLED,3);
  assert.deepEqual(shots,new Set(['orelia','severia']));
  assert.ok(counts.TRACER>=1000 && counts.EXPLOSION>=60);
  assert.deepEqual(exits,recovery?[[457,'severia_2']]:[]);
  // First difference is the windmill taking jet splash at tick 202.
  const baseline = archived
    ? (recovery ? ['0xC05C54BE','0x94EEEA71','0x6479CB20'] : ['0xC05C54BE','0x4A7BD521','0x73CB6390'])
    : (recovery ? ['0xF8C9A18D','0xF46F9E76','0x799AF72E'] : ['0xF8C9A18D','0x7D28EB6A','0xA7AB5D5E']);
  assert.deepEqual(hashes,baseline);
});
