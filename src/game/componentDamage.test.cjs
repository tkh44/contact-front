'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {componentInfo,damageComponent,serviceComponent,componentSteps}=require('./vehicleDamage.js');
const {createGameState,computeStateHash}=require('./simCore.js');

test('independent faults coexist, survive replay serialization and consume one repair per fault',()=>{
  const state=createGameState({seed:2026,battlefieldVersion:1,oreliaLoadout:['otf_tank']});
  const u=state.units.find(x=>x.modelKey==='tank');
  function hit(key) {
    for(let i=0;i<2000;i++) {
      const copy=structuredClone(u);
      if(damageComponent(copy,'tank_ap','direct',125,i,true)===key) {
        assert.equal(damageComponent(u,'tank_ap','direct',125,i,true),key);
        assert.equal(damageComponent(u,'tank_ap','direct',125,i,true),null);
        return;
      }
    }
    assert.fail(key);
  }
  hit('optics');
  assert.equal(serviceComponent(u),null);
  const hash=computeStateHash(state);
  hit('traverse');
  assert.notEqual(hash,computeStateHash(state));
  hit('engine');
  hit('tracks');
  assert.equal(componentSteps(u),11);
  const info=componentInfo(u);
  assert.equal(info.sight,.8);
  assert.equal(info.traverse,.7);
  assert.equal(info.speed,.64);
  const repaired=[];
  let saved=JSON.parse(JSON.stringify(u));
  for(let i=11;i>0;i--) {
    assert.equal(componentSteps(saved),i);
    const key=serviceComponent(saved);
    if(key) repaired.push(key);
  }
  assert.deepEqual(repaired,['optics','traverse','engine','tracks']);
  assert.equal(componentInfo(saved),null);
  u.hp=0;
  damageComponent(u,'tank_ap','front',125,200,true);
  assert.equal(componentSteps(u),0);
  assert.equal(u.otherFaults,undefined);
});
