'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState, stepGameState, fireSolution, SIM_TICK_RATE:hz} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');
const {vehicleAssaultPreview} = require('./fieldMap.js');
const {mapFireTarget} = require('./operationsMap.js');
const {blastEffect} = require('./armor.js');

function encounter(type='rifle',distance=5,escort=null) {
  const s=createGameState({autoStartBattle:true,seed:7,oreliaLoadout:['otf_'+type],
    severiaLoadout:['sga_tank',...(escort?['sga_'+escort]:[])]});
  s.props=[];
  const [u,t,g]=s.units;
  for (const team of s.units) {
    const z=team===u?190:190-distance;
    Object.assign(team,{x:team===g?10:0,z,y:getElevationAt(0,z),holdFire:true});
  }
  stepGameState(s);
  return {s,u,t,g};
}
function order(u,t,orderType='ASSAULT') {
  return {cmd:'ORDER_UNITS',orderType,faction:u.faction,unitIds:[u.id],targetUnitId:t.id,x:t.x,z:t.z};
}
function run(s,n,...commands) {
  const events=[];
  for(let i=0;i<n;i++) {
    stepGameState(s,i?[]:commands);
    events.push(...s.events);
  }
  return events;
}

test('a squad closes from outside reach, stops short, then disables tracks after three seconds',()=>{
  const {s,u,t}=encounter('rifle',17);
  run(s,1,order(u,t));
  for(let i=0;i<6*hz && !u.assaultTicks;i++) stepGameState(s);
  assert.equal(u.assaultTicks,1);
  assert.ok(Math.hypot(u.x-t.x,u.z-t.z)<=6);
  run(s,3*hz-2);
  assert.equal(t.hp,t.maxHp);
  assert.equal(u.assaultCharges,1);
  const hit=run(s,1).find(e=>e.type==='HULL_DAMAGE');
  assert.equal(hit.source,'charge');
  assert.equal(t.immobilized,true);
  assert.equal(t.hp,t.maxHp-Math.ceil(t.maxHp*.58));
  assert.equal(u.rockets,2);
  assert.equal(u.assaultCharges,0);
  assert.equal(u.assaultTicks,0);
  const rejected=run(s,1,order(u,t),{...order(t,u,'MOVE'),targetUnitId:null,z:t.z-35});
  assert.deepEqual(rejected.filter(e=>e.type==='ORDER_REJECTED').map(e=>e.reason),['NO_CHARGE','IMMOBILIZED']);
  const start=t.z;
  u.holdFire=true;
  t.holdFire=false;
  assert.ok(!run(s,6*hz).some(e=>e.type==='MUZZLE_FLASH'&&e.unitId===t.id));
  assert.ok(run(s,6*hz).some(e=>e.type==='MUZZLE_FLASH'&&e.unitId===t.id));
  assert.equal(t.z,start);
});

test('an engineer can finish damaged armor in two seconds and the kill is counted once',()=>{
  const {s,u,t}=encounter('engineer');
  t.hp=100;
  const events=run(s,2*hz,order(u,t));
  assert.equal(t.alive,false);
  assert.equal(s.factions.severia.stats.vehiclesLost,1);
  assert.equal(events.filter(e=>e.type==='UNIT_DESTROYED').length,1);
});

test('halt, lost contact, suppression, moving out of reach and a late escort all save the charge',()=>{
  for(const reason of ['STOP','NO_CONTACT','ASSAULT_PINNED','MOVED_OFF','ESCORTED']) {
    const {s,u,t,g}=encounter('support',5,'rifle');
    run(s,hz,order(u,t));
    assert.equal(u.assaultTicks,hz);
    if(reason==='NO_CONTACT') t.spottedByOrelia=false;
    if(reason==='ASSAULT_PINNED') u.suppression=70;
    if(reason==='MOVED_OFF') t.z-=8;
    if(reason==='ESCORTED') g.holdFire=false;
    stepGameState(s,reason==='STOP'?[order(u,t,'STOP')]:[]);
    if(reason!=='STOP') assert.ok(s.events.some(e=>e.reason===reason),reason);
    assert.equal(u.assaultTicks,0,reason);
    assert.equal(u.assaultCharges,1,reason);
    assert.equal(t.immobilized,false,reason);
  }
});

test('unseen guards never leak into previews, alert guards stop assaults and pinned guards cannot',()=>{
  const {s,u,t,g}=encounter('scout',5,'rifle');
  const preview=()=>vehicleAssaultPreview(s,u.faction,[u],t);
  g.holdFire=false;
  g.spottedByOrelia=false;
  assert.equal(preview().risk,false);
  assert.ok(run(s,1,order(u,t)).some(e=>e.reason==='ESCORTED'));
  g.spottedByOrelia=true;
  assert.equal(preview().risk,true);
  g.suppression=80;
  g.moraleState='Pinned';
  assert.equal(preview().risk,false);
  g.x=3;
  assert.equal(mapFireTarget({...s,units:[g,t]},u.faction,t.x,t.z),t);
  run(s,3*hz,order(u,t));
  assert.equal(t.immobilized,true);
});

test('engineers can get a disabled vehicle moving again with spare parts',()=>{
  const {s,u,t,g}=encounter('support',5,'engineer');
  run(s,3*hz,order(u,t));
  assert.ok(t.immobilized);
  const parts=g.repairParts;
  u.holdFire=true;
  assert.ok(run(s,8*hz).some(e=>e.type==='MOBILITY_RESTORED'));
  assert.ok(g.repairParts<parts);
  assert.equal(t.immobilized,false);
});

test('rifles get two rockets, scouts get one, even with empty magazines. Crates replace rockets',()=>{
  for(const type of ['rifle','scout']) {
    const {s,u,t}=encounter(type,75);
    const count=type==='rifle'?2:1;
    assert.equal(u.rockets,count);
    Object.assign(u,{ammo:0,reserveUsed:true});
    const events=run(s,6*hz,order(u,t,'FIRE'));
    assert.equal(u.rockets,count-1);
    assert.equal(u.ammo,0);
    assert.ok(events.some(e=>e.type==='HULL_DAMAGE'||e.type==='ROCKET_MISS'));
    if (type==='scout') assert.equal(fireSolution(s,u,t).reason,'NO_ROCKETS');
    Object.assign(u,{ammo:u.maxAmmo,holdFire:true});
    const crate={kind:'crates',ammoRemaining:18,x:u.x,z:u.z};
    s.props.push(crate);
    run(s,hz);
    assert.equal(u.rockets,count);
    assert.equal(crate.ammoRemaining,0);
  }
});

test('a final scout rocket is held on a distant frontal contact, with greater damage on side and rear hits',()=>{
  const damage=[];
  for(const angle of [0,Math.PI/2,Math.PI]) {
    const {s,u,t}=encounter('scout',75);
    u.holdFire=false;
    run(s,4*hz);
    assert.equal(u.rockets,1);
    t.targetFacingYaw=t.hullYaw=angle;
    const hit=run(s,4*hz,order(u,t,'FIRE')).find(e=>e.type==='HULL_DAMAGE');
    assert.ok(hit);
    damage.push(hit.amount);
  }
  assert.ok(damage[0]<damage[1]&&damage[1]<damage[2]);
});

test('direct HE damages the hull, near misses fall off, smoke and distant bursts leave it intact',()=>{
  for(const [kind,offset] of [['he',0],['he',3],['he',9],['smoke',0]]) {
    const {s,t}=encounter('support',75);
    s.pendingStrikes.push({strikeKind:kind,faction:'orelia',x:t.x+offset,z:t.z,caliberMm:60,
      scatter:0,radius:12,shellsLeft:1,nextShellTick:s.tick+1});
    run(s,1);
    const loss=t.maxHp-t.hp;
    if(kind==='smoke'||offset===9) assert.equal(loss,0);
    else if(offset===3) assert.ok(loss>0&&loss<58);
    else assert.equal(loss,58);
    assert.equal(t.stunnedTicks>0,kind==='he'&&offset===0);
  }
  const {t}=encounter();
  t.hullYaw=Math.PI/2;
  assert.equal(blastEffect(t,t.x+3,t.z,82,'mortar_he').direct,true);
  assert.equal(blastEffect(t,t.x,t.z+3,82,'mortar_he').direct,false);
});

test('aimed mortar HE flies to the observed position and a tank can escape after launch',()=>{
  for (const moves of [false,true]) {
    const {s,u,t}=encounter('mortar_light',75);
    const solution=fireSolution(s,u,t);
    assert.ok(solution.scatter<fireSolution(s,u,{x:t.x,z:t.z}).scatter);
    run(s,1,order(u,t,'FIRE'));
    for(let i=0;i<7*hz && u.ammo===u.maxAmmo;i++) stepGameState(s);
    assert.equal(u.ammo,u.maxAmmo-1);
    assert.equal(t.hp,t.maxHp);
    if(moves) t.x+=22;
    run(s,Math.ceil(solution.flightSeconds*hz)+3);
    assert.equal(t.hp<t.maxHp,!moves);
  }
});

test('the AI only commits adjacent infantry against spotted, isolated armor',()=>{
  const {computeAiCommands}=require('./aiCommander.js');
  const {s,u,t,g}=encounter('rifle',5,'scout');
  u.holdFire=false;
  g.holdFire=false;
  const plan=()=>computeAiCommands(s,'orelia').filter(c=>c.targetUnitId===t.id&&c.orderType==='ASSAULT');
  assert.equal(plan().length,0);
  g.holdFire=true;
  t.spottedByOrelia=false;
  assert.equal(plan().length,0);
  t.spottedByOrelia=true;
  t.speed=4;
  assert.equal(plan().length,0);
  t.speed=0;
  const orders=plan();
  assert.equal(orders.length,1);
  assert.deepEqual(orders[0].unitIds,[u.id]);
  run(s,3*hz,...orders);
  assert.ok(t.immobilized);
});

test('lethal off-map HE credits an enemy vehicle loss and never rewards friendly fire',()=>{
  for (const faction of ['orelia','severia']) {
    const {s,t}=encounter('rifle',75);
    t.hp=10;
    s.pendingStrikes.push({strikeKind:'he',faction,x:t.x,z:t.z,caliberMm:120,
      scatter:0,radius:18,shellsLeft:1,nextShellTick:s.tick+1});
    run(s,1);
    assert.equal(t.alive,false);
    assert.equal(s.factions.severia.stats.vehiclesLost,1);
    assert.equal(s.factions[faction].stats.killsVehicles,faction==='orelia'?1:0);
  }
});
