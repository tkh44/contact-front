'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,fireSolution,computeStateHash,createReplayRecorder,
  stepReplayPlayback,SIM_TICK_RATE:hz} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');

function range(type, enemy='rifle') {
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_'+type],severiaLoadout:['sga_'+enemy]});
  s.props=[];
  for(const u of s.units) {
    const z=u.faction==='orelia'?190:115;
    Object.assign(u,{x:0,z,y:getElevationAt(0,z),holdFire:u.faction==='severia'});
  }
  stepGameState(s);
  return s;
}
function fire(u,x,z,targetUnitId) {
  return {cmd:'ORDER_UNITS',orderType:'FIRE',faction:u.faction,unitIds:[u.id],x,z,targetUnitId};
}
function run(s,n,initial=[]) {
  const events=[];
  for(let i=0;i<n;i++){
    stepGameState(s,i===0?initial:[]);
    events.push(...s.events);
  }
  return events;
}

test('scouts can cover repeated crossings for a minute and draw a single reserve under sustained fire',()=>{
  const s=range('scout'),u=s.units[0];
  // Keep an opposing force on the board and outside the firing lane.
  Object.assign(s.units[1],{alive:true,x:300,z:-200});
  let packs=0;
  for(let i=0;i<16;i++){
    const events=run(s,hz*12,[fire(u,0,115)]);
    packs+=events.filter(e=>e.type==='RESERVE_OPENED').length;
    if(i===4) assert.ok(u.ammo>20 && u.ammo<60 && !u.reserveUsed);
  }
  assert.equal(packs,1);
  assert.equal(u.ammo,0);
  run(s,hz*16);
  assert.equal(u.ammo,0);
});
test('automatic tank fire preserves shells, but a manual order still fires HE',()=>{
  const s=range('tank'),[tank,enemy]=s.units;
  tank.ammo=20;
  const events=run(s,hz*3);
  assert.ok(events.some(e=>e.type==='TRACER' && e.weaponKind==='mg'));
  assert.ok(tank.coaxAmmo<100);
  assert.equal(tank.ammo,20);
  const manual=run(s,hz*3,[fire(tank,enemy.x,enemy.z,enemy.id)]);
  assert.ok(manual.some(e=>e.kind==='tank_he'));
  assert.equal(tank.ammo,19);
});
test('a tank with only the coax left can fire on infantry or terrain but cannot engage armor',()=>{
  const s=range('tank'),[tank,enemy]=s.units;
  tank.ammo=0;tank.reserveUsed=true;
  assert.equal(fireSolution(s,tank,enemy).reason,null);
  assert.equal(fireSolution(s,tank,{...enemy,isVehicle:true}).reason,'NO_WEAPON');
  assert.equal(fireSolution(s,tank,{x:0,z:115}).range,170);
  run(s,3*hz,[fire(tank,0,115)]);
  assert.ok(tank.coaxAmmo<100);
  assert.equal(tank.ammo,0);
});
test('a crate reloads a mortar with HE and smoke, charging six stores per round',()=>{
  const s=range('mortar_light'),u=s.units[0];
  u.ammo=0;u.crewSmoke=0;
  const p={kind:'crates',x:0,z:175,ammoRemaining:300};
  s.props.push(p);
  const events=run(s,9*hz);
  assert.equal(u.ammo,24);
  assert.equal(u.crewSmoke,5);
  assert.equal(p.ammoRemaining,300-6*(24+5));
  assert.equal(u.reserveUsed,false);
  assert.ok(events.some(e=>e.type==='AMMO_SCAVENGED' && e.smoke));
  Object.assign(u,{abandoned:true,ammo:0});
  run(s,10*hz);
  assert.equal(u.ammo,0);
});
test('a shared cache cannot create shells or overdraw its final stores',()=>{
  const s=range('tank'),u=s.units[0];
  Object.assign(u,{ammo:0,holdFire:true,reserveUsed:true});
  const p={kind:'crates',x:0,z:160,ammoRemaining:13};
  s.props.push(p);
  run(s,2*hz);
  assert.equal(u.ammo,0);
  p.z=180;
  run(s,3*hz);
  assert.equal(u.ammo,2);
  assert.equal(p.ammoRemaining,1);
});
test('a full series of mortar salvos can deplete the reserve and restore mid-delivery from a replay',()=>{
  const opts={autoStartBattle:true,oreliaLoadout:['otf_mortar_light'],severiaLoadout:['sga_rifle']};
  const s=createGameState(opts),rec=createReplayRecorder(opts), u=s.units[0];
  let delivered=0,checked=false,shots=0;
  while(s.tick<hz*160 && !s.done){
    const orders=s.tick%(hz*8) || !u.ammo ? [] : [fire(u,u.x,u.z-85)];
    if(orders.length) rec.record(s.tick+1,orders);
    stepGameState(s,orders);
    shots+=s.events.filter(e=>e.type==='CREW_FIRE').length;
    delivered+=s.events.filter(e=>e.type==='RESERVE_OPENED').length;
    if(!checked && u.reserveTicks===4*hz){
      const replay=stepReplayPlayback(JSON.parse(JSON.stringify(rec.toJSON())),s.tick);
      assert.equal(computeStateHash(replay),computeStateHash(s));
      checked=true;
    }
  }
  assert.ok(checked);
  assert.equal(delivered,1);
  assert.equal(shots,36);
  assert.equal(u.ammo,0);
});
