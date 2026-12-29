'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {incomingFire,relativeContact}=require('./incomingFire.js');

const squad=()=>({id:'fox',x:0,z:0,faction:'severia',hullYaw:Math.PI,alive:true,
  soldiers:[-7,0,7].map(worldX=>({alive:true,worldX,worldZ:0}))});
const battle=()=>({tick:1,phase:'battle',events:[]});
const enemy={faction:'orelia',id:'unseen',x:0,z:-100};

test('left and right are relative to the receiving formation, including a reverse march',()=>{
  for (const yaw of [0,Math.PI,Math.PI/2,-Math.PI/2,1.31]) {
    const x=Math.sin(yaw),z=Math.cos(yaw);
    assert.equal(relativeContact(yaw,x,z),'front');
    assert.equal(relativeContact(yaw,-x,-z),'rear');
    assert.equal(relativeContact(yaw,z,-x),'left');
    assert.equal(relativeContact(yaw,-z,x),'right');
  }
});

test('contact report discloses the receiver only and cannot be spammed by a burst',()=>{
  const s=battle(),u=squad();
  u.targetFacingYaw=Math.PI/2;
  incomingFire(s,u,enemy,9);
  assert.deepEqual(s.events,[{type:'CONTACT_DIRECTION',unitId:'fox',x:0,z:0,faction:'severia',direction:'left'}]);
  for(;s.tick<=450;s.tick++)incomingFire(s,u,enemy,9);
  assert.equal(s.events.length,1);
  incomingFire(s,u,enemy,9);
  assert.equal(s.events.length,2);
  s.tick+=149;
  incomingFire(s,u,{...enemy,z:100},9);
  assert.equal(s.events.length,2);
  s.tick++;
  incomingFire(s,u,{...enemy,z:100},9);
  assert.equal(s.events.at(-1).direction,'right');
  assert.equal(s.events.length,3);
  assert.ok(!JSON.stringify(u).includes('unseen'));
  assert.equal(u.autoTargetId,undefined);
});

test('local shock follows the tracer and defended sides take less pressure',()=>{
  const u=squad(),s=battle();
  s.events.push({type:'TRACER',unitId:'unseen',toX:7,toZ:0});
  const front=incomingFire(s,u,enemy,10);
  assert.equal(u.soldiers[0].shockUntil,undefined);
  assert.equal(u.soldiers[1].shockUntil,undefined);
  assert.ok(u.soldiers[2].shockUntil>10);
  const rear=incomingFire(battle(),squad(),{...enemy,z:100},10);
  assert.ok(rear>front && rear<=11.8);
  const covered=squad();
  for (const soldier of covered.soldiers) Object.assign(soldier,{coverYaw:0,inMicroCover:true});
  assert.ok(incomingFire(battle(),covered,{...enemy,z:100},10)<rear);
  const cross=squad();
  incomingFire(battle(),cross,enemy,13,{x:-7,z:0});
  incomingFire(battle(),cross,{...enemy,x:100,z:0},4);
  assert.notEqual(cross.soldiers[0].shockSector,cross.soldiers[2].shockSector);
});

test('no call during setup or from friendlies, passengers, casualties or hulls',()=>{
  for (const overrides of [{alive:false},{carrierId:'ifv'},{isVehicle:true},{faction:'orelia'}]) {
    const u=Object.assign(squad(),overrides),s=battle();
    assert.equal(incomingFire(s,u,enemy,10),10);
    assert.equal(s.events.length,0);
  }
  const s={...battle(),phase:'deploy'};
  incomingFire(s,squad(),enemy,10);
  assert.equal(s.events.length,0);
});
