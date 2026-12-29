'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,rallyInfo,SIM_TICK_RATE}=require('./simCore.js');
const {stepSurrender}=require('./rally.js');

function broken(battlefieldVersion=2) {
  const state=createGameState({seed:2026,battlefieldVersion,autoStartBattle:true,
    oreliaLoadout:['otf_rifle','otf_command'],severiaLoadout:['sga_rifle','sga_command']});
  const [u,hq,enemy]=state.units;
  Object.assign(u,{x:70,z:225,aliveCount:2,hp:200,moraleState:'Routed',morale:0,suppression:75,order:'IDLE'});
  for(const s of u.soldiers.slice(2)) Object.assign(s,{alive:false,hp:0});
  Object.assign(enemy,{x:82,z:225,holdFire:true,ammo:0,grenades:0});
  return {state,u,hq,enemy};
}

test('two isolated survivors surrender separately from fatalities after two seconds, only in new battles',()=>{
  for(const version of [1,2]) {
    const {state,u}=broken(version);
    const reports=[];
    for(let i=1;i<=2*SIM_TICK_RATE;i++) {
      stepGameState(state,[]);
      for(const e of state.events) if(e.unitId===u.id) {
        assert.ok(!['CASUALTY','UNIT_DESTROYED'].includes(e.type));
        if(e.type==='UNIT_SURRENDERED') reports.push([i,e.count]);
      }
    }
    assert.deepEqual(reports,version===2?[[60,2]]:[]);
    assert.equal(u.alive,version===1);
    assert.equal(u.soldiers.filter(s=>s.captured).length,version===2?2:0);
    assert.equal(state.factions.severia.stats.killsInfantry,0);
  }
});

test('no surrender through walls, from hidden opposition, with support, or after a broken countdown',()=>{
  const {state,u,hq,enemy}=broken();
  u.spottedBySeveria=true;
  const step=(visible=true)=>stepSurrender(state,u,SIM_TICK_RATE,()=>visible);
  step();
  assert.ok(!u.isolatedTicks);
  enemy.spottedByOrelia=true;
  for(let i=0;i<59;i++) step();
  assert.equal(u.isolatedTicks,59);
  step(false);
  assert.equal(u.isolatedTicks,0);
  step();
  assert.ok(u.alive);
  hq.x=50;
  step();
  assert.equal(u.isolatedTicks,0);
  hq.x=0;
  enemy.aliveCount=3;
  step();
  assert.equal(u.isolatedTicks,0);
});

test('nearby command can stop a rout with Y and still expends the shared rally cooldown',()=>{
  for(const version of [1,2]) {
    const {state,u,hq,enemy}=broken(version);
    enemy.z=-200;
    hq.x=40;
    assert.ok(!rallyInfo(state,hq).targets.includes(u));
    hq.x=45;
    assert.equal(rallyInfo(state,hq).targets.includes(u),version===2);
    if(version===1) continue;
    Object.assign(u,{morale:12,order:'FALLBACK',waypoints:[{x:70,z:280}],isolatedTicks:59});
    stepGameState(state,[{cmd:'RALLY',unitIds:[hq.id],faction:hq.faction}]);
    assert.ok(state.events.some(e=>e.type==='RALLY'));
    assert.equal(u.isolatedTicks,0);
    assert.equal(u.order,'IDLE');
    assert.ok(!u.waypoints.length);
    assert.equal(u.moraleState,'Pinned');
    assert.equal(rallyInfo(state,hq).reason,'RALLY_COOLDOWN');
  }
});
