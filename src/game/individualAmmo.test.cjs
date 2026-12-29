'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash}=require('./simCore.js');
const {issueBursts,redistribute,spendBurst}=require('./individualAmmo.js');
const {getElevationAt}=require('./mapData.js');

test('dry shooter borrows from a teammate without losing or multiplying ammunition',()=>{
  const u={ammo:12,soldiers:[{alive:true},{alive:true}]};
  issueBursts(u);
  for(let i=0;i<12;i++) {
    assert.equal(spendBurst(u,u.soldiers[0]),true);
    assert.equal(u.soldiers[0].bursts+u.soldiers[1].bursts,11-i);
  }
  assert.equal(u.burstsShared,6);
  assert.equal(spendBurst(u,u.soldiers[0]),false);
  assert.equal(u.ammo,0);
});
test('casualties release their pouches and gun crews never spend a shell as rifle ammunition',()=>{
  const u={ammo:20,guardAmmo:10,soldiers:[{alive:true},{alive:true},{alive:true}]};
  issueBursts(u);
  u.soldiers[0].alive=false;
  redistribute(u);
  assert.deepEqual(u.soldiers.map(s=>s.bursts),[0,5,5]);
  spendBurst(u,u.soldiers[1]);
  assert.equal(u.guardAmmo,9);
  assert.equal(u.ammo,20);
});
test('live rifle tracers debit the actual muzzle owner and replay hash includes his balance',()=>{
  const opts={seed:2026,battlefieldVersion:2,autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']};
  const s=createGameState(opts);
  s.props=[];
  const [u,enemy]=s.units;
  Object.assign(u,{x:0,z:190,y:getElevationAt(0,190)});
  Object.assign(enemy,{x:0,z:115,y:getElevationAt(0,115),holdFire:true});
  let shots=0;
  for(let i=0;i<180;i++) {
    const before=u.soldiers.map(s=>s.bursts);
    stepGameState(s);
    for(const e of s.events) if(e.unitId===u.id && e.type==='MUZZLE_FLASH') {
      shots++;
      assert.equal(u.soldiers[e.soldierIndex].bursts,before[e.soldierIndex]-1);
    }
  }
  assert.ok(shots>4);
  assert.equal(u.ammo,u.maxAmmo-shots);
  assert.equal(u.soldiers.reduce((n,s)=>n+s.bursts,0),u.ammo);
  const hash=computeStateHash(s);
  u.soldiers[0].bursts++;
  u.soldiers[1].bursts--;
  assert.notEqual(hash,computeStateHash(s));
  assert.equal(createGameState({...opts,battlefieldVersion:1}).units[0].soldiers[0].bursts,undefined);
});
