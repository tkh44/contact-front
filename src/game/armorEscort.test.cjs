const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,createReplayRecorder,stepReplayPlayback,screenedVehicle}=require('./simCore.js');
const {escortChoice,screenPoint}=require('./armorEscort.js');
const {computeAiCommands}=require('./aiCommander.js');
const {getElevationAt}=require('./mapData.js');
function place(u,x,z,yaw=0) {
  Object.assign(u,{x,z,y:getElevationAt(x,z),hullYaw:yaw,targetFacingYaw:yaw,turretYaw:yaw});
}
function lane(){
  const s=createGameState({seed:2026,autoStartBattle:true,oreliaLoadout:['otf_tank','otf_engineer','otf_recon'],severiaLoadout:['sga_atgm']});
  const [tank,crew,car,gun]=s.units;
  place(tank,0,210);place(crew,0,202);place(car,25,220);place(gun,0,-260);
  tank.holdFire=car.holdFire=true;
  const pair={cmd:'ESCORT',faction:'orelia',unitIds:[crew.id],vehicleId:tank.id};
  return {s,tank,crew,car,gun,pair};
}
function advance(s,ticks,cmds=[]) {
  const events=[];
  for(let i=0;i<ticks;i++) {
    stepGameState(s,i?[]:cmds);
    events.push(...s.events.map(e=>({...e,tick:s.tick})));
  }
  return events;
}
const move=(unit,orderType='MOVE',z=270)=>({cmd:'ORDER_UNITS',faction:unit.faction,unitIds:[unit.id],orderType,x:0,z,allowGarrison:false});

test('escort can be assigned from either side of a pair, paces an advance and follows a group order',()=>{
  const {s,tank,crew,car,gun,pair}=lane();
  assert.equal(escortChoice(s,[crew]).vehicle,tank);
  assert.equal(escortChoice(s,[tank]).crew,crew);
  assert.equal(escortChoice(s,[car,crew]).vehicle,car);
  assert.equal(escortChoice(s,[crew,gun]),null);
  advance(s,300,[pair,{...move(tank),unitIds:[tank.id,crew.id]}]);
  assert.equal(crew.escortId,tank.id);
  assert.ok(tank.z>235 && tank.z<250);
  assert.ok(crew.z>225 && Math.hypot(crew.x-tank.x,crew.z-tank.z)<15);
  assert.equal(escortChoice(s,[crew]).linked,true);
  assert.equal(screenedVehicle(s,tank,'severia',false),true);
  advance(s,400);
  assert.ok(Math.hypot(crew.x-tank.x,crew.z-tank.z)<=11);
  assert.ok(!crew.waypoints.length);
});
test('Rush keeps vehicle speed and the escort catches up after the halt',()=>{
  const {s,tank,crew,pair}=lane();
  advance(s,180,[pair,move(tank,'FAST_MOVE')]);
  assert.ok(tank.speed>5 && tank.z-crew.z>14);
  advance(s,530);
  assert.equal(crew.escortId,tank.id);
  assert.ok(Math.hypot(crew.x-tank.x,crew.z-tank.z)<12);
});
test('direct reassignment, Halt and vehicle loss release the crew without stealing manual orders',()=>{
  for(const why of ['detach','move','dead','stop']){
    const {s,tank,crew,pair}=lane();
    advance(s,60,[pair,move(tank)]);
    if(why==='dead')tank.alive=false;
    advance(s,1,why==='dead'?[]:[why==='detach'?{...pair,vehicleId:null}:move(crew,why==='stop'?'STOP':'MOVE',180)]);
    assert.ok(!crew.escortId,why);
    if(why==='move')assert.equal(crew.waypoints.at(-1).z,180);
    else assert.ok(!crew.waypoints.length);
  }
});
test('an escort prioritizes its protected hull and restores mobility without a kit',()=>{
  const {s,tank,crew,car,pair}=lane();
  place(car,5,202);car.hp=40;tank.hp=120;tank.immobilized=true;
  crew.repairParts=0;
  advance(s,65,[pair]);
  assert.deepEqual([tank.immobilized,tank.hp,car.hp],[false,120,40]);
  crew.repairParts=30;
  advance(s,50);
  assert.equal(tank.hp,150);assert.equal(car.hp,40);
});
test('real warning prompts one engineer screen and preserves the tank smoke charges',()=>{
  const {s,tank,crew,car,gun,pair}=lane();
  place(tank,0,70,Math.PI);place(crew,5,76,Math.PI);place(car,200,210);place(gun,0,-70);
  crew.ammo=0;
  const events=advance(s,120,[pair]);
  const warning=events.find(e=>e.type==='MISSILE_WARNING');
  const screens=events.filter(e=>e.type==='ESCORT_SMOKE');
  assert.ok(warning);assert.equal(screens.length,1);
  assert.ok(screens[0].tick-warning.tick>=11);
  assert.equal(crew.smokeCharges,2);assert.equal(tank.smokeCharges,2);
  assert.ok(events.some(e=>e.type==='GUIDANCE_LOST'));
});
test('escort smoke respects hidden launches, cooldown, suppression, hold fire and an existing screen',()=>{
  const {s,crew,tank}=lane();
  const p={kind:'atgm',faction:'severia',targetUnitId:tank.id,warnedAt:10,x:0,z:100};
  s.tick=60;s.projectiles=[p];
  assert.equal(screenPoint(s,crew,tank,11),null);
  p.warned=true;
  assert.ok(screenPoint(s,crew,tank,11));
  for(const change of [{smokeCharges:0},{suppression:40},{smokeCooldown:1},{holdFire:true},{z:170}])
    assert.equal(screenPoint(s,{...crew,...change},tank,11),null);
  tank.lastSmokeTick=56;
  assert.equal(screenPoint(s,crew,tank,11),null);
  s.tick=120;s.smokes=[{x:0,z:198,ttl:90,radius:10}];
  assert.equal(screenPoint(s,crew,tank,11),null);
});
test('AI can assign a nearby stable repair team to damaged armor',()=>{
  const {s,tank,crew}=lane();
  s.tick=1430;s.timeSec=s.tick/30;tank.hp=110;
  const orders=computeAiCommands(s,'orelia');
  assert.ok(orders.some(c=>c.cmd==='ESCORT' && c.vehicleId===tank.id && c.unitIds[0]===crew.id));
});
test('a recorded escort stays deterministic and old recordings retain the previous AI',()=>{
  const opts={autoStartBattle:true,seed:2026};
  const tape=createReplayRecorder(opts);
  const s=createGameState(opts),crew=s.units.find(u=>u.typeId==='otf_engineer'),car=s.units.find(u=>u.typeId==='otf_tank');
  const orders=[{cmd:'ESCORT',faction:'orelia',vehicleId:car.id,unitIds:[crew.id]},move(car)];
  tape.record(1,orders);advance(s,200,orders);
  const json=JSON.parse(JSON.stringify(tape.finalize(s)));
  const replay=stepReplayPlayback(json,s.tick);
  assert.equal(computeStateHash(replay),computeStateHash(s));
  assert.equal(replay.units.find(u=>u.id===crew.id).escortId,car.id);
  delete json.initialOpts.escortVersion;
  assert.equal(createGameState(json.initialOpts).escortVersion,1);
});
test('an escort selects the visible close threat and respects ambush',()=>{
  const {s,crew,tank,gun,pair}=lane();
  const {createGameState:make}=require('./simCore.js');
  const other=make({autoStartBattle:true,severiaLoadout:['sga_rifle']}).units.find(u=>u.typeId==='sga_rifle');
  other.id='severia_41';other.holdFire=true;gun.holdFire=true;
  s.units.push(other);
  place(crew,0,210);place(tank,0,218);place(gun,0,165);place(other,6,224);
  advance(s,10,[pair]);
  assert.equal(crew.autoTargetId,other.id);
  advance(s,4,[{cmd:'SET_HOLD_FIRE',unitIds:[crew.id],faction:crew.faction,holdFire:true}]);
  assert.ok(!crew.autoTargetId);
  assert.equal(crew.escortId,tank.id);
  assert.equal(crew.holdFire,true);
});

test('escort assignment cannot take an opponent, displace a second crew or take a passenger',()=>{
  const {s,crew,tank,gun,pair}=lane();
  const extra=structuredClone(crew);extra.id='orelia_91';s.units.push(extra);
  advance(s,1,[{...pair,vehicleId:gun.id}]);
  assert.ok(!crew.escortId);
  advance(s,1,[pair,{...pair,unitIds:[extra.id]}]);
  assert.equal(crew.escortId,tank.id);
  assert.ok(!extra.escortId);
  assert.equal(escortChoice(s,[{...crew,carrierId:tank.id}]),null);
});
