'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {orchardStress,stressOrders,STRESS_TICKS}=require('./orchardStress.js');
const {stepGameState,computeStateHash}=require('./simCore.js');

test('Orchard benchmark has opposing ranks, sustained fire and reproducible camera checkpoints',()=>{
  const s=orchardStress(), shots=new Set(), counts={}, hashes=[];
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
      counts[event.type]=(counts[event.type]||0)+1;
      if (event.type==='TRACER') shots.add(event.faction);
    }
    if (s.tick%300===0) hashes.push(computeStateHash(s));
  }
  assert.equal(counts.ORDER_REJECTED,undefined);
  assert.equal(counts.OFFMAP_CALLED,3);
  assert.deepEqual(shots,new Set(['orelia','severia']));
  assert.ok(counts.TRACER>=1000 && counts.EXPLOSION>=60);
  assert.deepEqual(hashes,['0xC05C54BE','0x4A7BD521','0x73CB6390']);
});
