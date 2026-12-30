const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,createReplayRecorder,stepReplayPlayback}=require('./simCore.js');
const {towChoice}=require('./vehicleTow.js');
const {soloRules}=require('./soloRules.js');
function setup(version=1,hp=250) {
  const state=createGameState({recoveryVersion:version,autoStartBattle:true,
    oreliaLoadout:['otf_tank','otf_engineer','otf_tank'],severiaLoadout:['sga_at_gun']});
  const [hull,engineer,lead,gun]=state.units;
  Object.assign(hull,{hp,x:0,z:180,hullYaw:Math.PI});
  Object.assign(engineer,{x:12,z:180});
  Object.assign(lead,{x:0,z:190,hullYaw:0,targetFacingYaw:0});
  Object.assign(gun,{x:160,z:-180});
  state.projectiles.push({kind:'gun',typeId:gun.typeId,armorPiercing:true,attackerId:gun.id,
    faction:gun.faction,startX:0,startY:1,startZ:230,aimX:0,aimZ:180,endY:0,arc:.65,radius:8,ttl:1,durationTicks:1});
  stepGameState(state);
  const tow={cmd:'TOW',unitIds:[lead.id],faction:lead.faction,vehicleId:hull.id};
  return {state,hull,engineer,lead,tow};
}
test('a disabling AP hit evacuates the crew until an engineer restores mobility',()=>{
  const {state,hull}=setup();
  assert.ok(hull.crewOut && hull.immobilized && hull.alive);
  assert.ok(state.events.some(e=>e.type==='CREW_BAILED'));
  const smoke=hull.smokeCharges;
  stepGameState(state,[{cmd:'POP_UNIT_SMOKE',faction:hull.faction,unitIds:[hull.id]}]);
  assert.equal(hull.smokeCharges,smoke);
  for(let i=0;i<100 && hull.crewOut;i++) stepGameState(state);
  assert.ok(state.events.some(e=>e.type==='CREW_RETURNED'));
  assert.ok(!hull.immobilized && !hull.crewOut && hull.alive && hull.hp<hull.maxHp);
});
test('disabled hull follows a friendly tractor without teleporting, releasing enables repairs',()=>{
  const {state,hull,lead,tow}=setup();
  assert.equal(towChoice(state,[hull]).lead.id,lead.id);
  stepGameState(state,[{...tow,faction:'severia'}]);
  assert.equal(lead.towingId,undefined);
  stepGameState(state,[tow]);
  assert.equal(lead.towingId,hull.id);
  assert.equal(hull.z,180);
  const command={cmd:'ORDER_UNITS',faction:lead.faction,unitIds:[lead.id],orderType:'MOVE',x:0,z:240};
  for(let i=0;i<90;i++) {
    const z=hull.z;
    stepGameState(state,i?[]:[command]);
    assert.ok(lead.speed<=3.001 && Math.abs(hull.z-z)<=.11);
  }
  assert.ok(hull.z>184 && hull.crewOut && hull.immobilized);
  assert.ok(Math.abs(Math.hypot(lead.x-hull.x,lead.z-hull.z)-10)<.01);
  stepGameState(state,[{...tow,vehicleId:null}]);
  assert.equal(lead.towingId,undefined);
  const parked=hull.z;
  stepGameState(state);
  assert.equal(hull.z,parked);
});
test('solid walls block the cable and a wreck cannot be recovered',()=>{
  const {state,lead,tow}=setup();
  state.buildings.push({id:'stop',x:0,z:185,width:2,depth:2,yaw:0});
  stepGameState(state,[tow]);
  assert.equal(lead.towingId,undefined);
  const dead=setup(1,100);
  assert.ok(!dead.hull.alive && !dead.hull.crewOut);
  assert.equal(towChoice(dead.state,[dead.hull]),null);
});
test('recovery rules travel with new solo recordings and old recordings stay unchanged',()=>{
  const old=setup(0);
  assert.ok(old.hull.immobilized && !old.hull.crewOut);
  assert.equal(towChoice(old.state,[old.hull]),null);
  const current=setup();
  assert.notEqual(computeStateHash(old.state),computeStateHash(current.state));
  const tape=createReplayRecorder({...soloRules('siversk'),autoStartBattle:true});
  assert.equal(stepReplayPlayback(tape,2).recoveryVersion,1);
  assert.equal(createReplayRecorder({}).initialOpts.recoveryVersion,undefined);
});
