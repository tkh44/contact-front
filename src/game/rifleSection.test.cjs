const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,SIM_TICK_RATE}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {rifleBurst}=require('./rifleSection.js');

function lane() {
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']});
  for(const u of s.units) {
    const z=u.faction==='orelia'?168:115;
    Object.assign(u,{x:0,z,y:getElevationAt(0,z),holdFire:u.faction==='severia'});
  }
  return s;
}

test('both factions field two six-person files with one automatic rifle each',()=>{
  for(const u of lane().units) {
    assert.equal(u.aliveCount,12);
    assert.equal(u.soldiers.length,12);
    for(const file of [0,1]){
      const team=u.soldiers.filter(s=>(s.index&1)===file);
      assert.equal(team.filter(s=>s.role==='mg').length,1);
      u.boundState={active:true,phase:file^1};
      const initial=rifleBurst(u,u.soldiers);
      assert.equal(initial.shooter.index&1,file);
      assert.equal(initial.shooter.role,'mg');
      const losses=role=>rifleBurst(u,u.soldiers.filter(s=>s!==team.find(t=>t.role===role)));
      const rifle=losses('rifle'),gun=losses('mg');
      assert.ok(rifle.damage<initial.damage && gun.damage<rifle.damage);
      assert.ok(gun.pressure<rifle.pressure && rifle.pressure<initial.pressure);
      assert.equal(rifleBurst(u,team).interval,1);
    }
  }
});

test('sustained stationary fire alternates files and cycles through all live shooters',()=>{
  const s=lane(),u=s.units.find(u=>u.faction==='orelia'),shots=[];
  for(let i=0;i<12*SIM_TICK_RATE && shots.length<18;i++) {
    stepGameState(s);
    for(const event of s.events) if(event.type==='MUZZLE_FLASH'&&event.unitId===u.id)
      shots.push(event.soldierIndex);
  }
  assert.equal(shots.length,18);
  assert.equal(new Set(shots).size,12);
  assert.equal(u.maxAmmo-u.ammo,shots.length);
  assert.ok(shots.every((index,i)=>(index&1)===(i&1)));
});
