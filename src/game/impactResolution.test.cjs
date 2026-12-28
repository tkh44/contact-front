'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

function pose(u,z,yaw) {
  Object.assign(u,{x:0,z,y:getElevationAt(0,z),holdFire:true,
    hullYaw:yaw,turretYaw:yaw,targetFacingYaw:yaw,weaponYaw:yaw});
}
function order(u,t,orderType='FIRE') {
  return {cmd:'ORDER_UNITS',orderType,unitIds:[u.id],faction:u.faction,targetUnitId:t.id,x:t.x,z:t.z};
}

function fireGun(directed,mortarVersion,gunType='at_gun') {
  const state=createGameState({seed:2026,autoStartBattle:true,mortarVersion,
    oreliaLoadout:['otf_'+gunType],severiaLoadout:['sga_ifv']});
  const [gun,hull]=state.units;
  pose(gun,190,Math.PI); pose(hull,140,0);
  stepGameState(state);
  stepGameState(state,[order(gun,directed ? hull : {x:hull.x,z:hull.z})]);
  while (state.tick<50 && !state.events.some(e=>e.type==='EXPLOSION')) stepGameState(state);
  const shell=state.events.find(e=>e.type==='EXPLOSION');
  const hits=state.events.filter(e=>e.type==='HULL_DAMAGE' && e.unitId===hull.id);
  return {hull,hits,shell,craters:state.craters};
}

test('HE on a hull resolves once, while aimed AP retains directional penetration',()=>{
  const ap=fireGun(true),he=fireGun(false);
  assert.deepEqual([he.shell.x,he.shell.z],[ap.shell.x,ap.shell.z]);
  assert.deepEqual(ap.hits.map(e=>e.source),['gun_ap']);
  assert.equal(ap.hits[0].arc,'front');
  assert.equal(ap.craters.length,0, 'a penetrating round hits the hull, not soil');
  assert.equal(he.craters.length,1);
  assert.deepEqual(he.hits.map(e=>e.source),['gun_he']);
  assert.equal(he.hits[0].arc,'direct');
  assert.ok(he.hull.hp>ap.hull.hp && ap.hull.hp>0);
  assert.equal(fireGun(true,2,'field_gun').hits.length,1);
  assert.equal(fireGun(false,1).hits.length,2);
});

function eject(reverse,kind,mortarVersion) {
  const state=createGameState({seed:2026,autoStartBattle:true,mortarVersion,
    oreliaLoadout:['otf_btr','otf_rifle'],severiaLoadout:['sga_at_gun']});
  const [carrier,rider,gun]=state.units;
  pose(carrier,70,Math.PI);pose(rider,70,Math.PI);pose(gun,20,0);
  carrier.hp=10;
  carrier.passengerId=rider.id;
  rider.carrierId=carrier.id;
  if (reverse) state.units=[rider,carrier,gun];
  stepGameState(state);
  if (kind==='mortar') {
    state.pendingStrikes.push({strikeKind:'he',faction:'severia',x:0,z:70,caliberMm:120,
      radius:22,scatter:0,shellsLeft:1,nextShellTick:state.tick+1});
  } else {
    state.projectiles.push({kind:'gun',typeId:gun.typeId,armorPiercing:kind==='ap',
      attackerId:gun.id,faction:gun.faction,startX:0,startY:1,startZ:20,aimX:0,aimZ:70,
      endY:0,arc:.65,radius:8,ttl:1,durationTicks:1});
  }
  stepGameState(state);
  assert.equal(carrier.alive,false);
  assert.equal(rider.carrierId,null);
  assert.ok(state.events.some(e=>e.type==='DISEMBARKED' && e.emergency));
  assert.ok(rider.suppression>=70);
  return {damage:rider.maxHp-rider.hp,suppression:rider.suppression};
}

test('riders survive their own ejection blast equally in either roster order, including AP before splash',()=>{
  for (const kind of ['mortar','he','ap']) {
    const first=eject(false,kind);
    assert.deepEqual(first,eject(true,kind));
    assert.equal(first.damage,0);
  }
  assert.ok(eject(false,'mortar',1).damage>eject(true,'mortar',1).damage);
});

function protect(mortarVersion,directed) {
  const s=createGameState({seed:7,autoStartBattle:true,mortarVersion,
    oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_tank','sga_tank']});
  const [u,target,friend]=s.units;
  pose(u,70,Math.PI);pose(target,65,0);pose(friend,75,Math.PI);
  stepGameState(s);
  // Only the coax is loaded, so even an explicit focus is safe at 5 metres.
  target.ammo=friend.ammo=0;
  target.holdFire=friend.holdFire=false;
  const commands=[order(u,target,'ASSAULT')];
  if (directed) commands.push(order(friend,u));
  const shots=[];
  for (let tick=0;tick<30;tick++) {
    stepGameState(s,tick ? [] : commands);
    shots.push(...s.events.filter(e=>e.type==='TRACER' && e.coax).map(e=>e.unitId));
  }
  return {shots,friend,target,u};
}

test('only the hull under assault loses its point-blank shot, a second tank can cover it',()=>{
  for (const directed of [false,true]) {
    const {shots,friend,target}=protect(2,directed);
    assert.ok(shots.includes(friend.id));
    assert.ok(!shots.includes(target.id));
    assert.deepEqual(protect(1,directed).shots,[]);
  }
});
