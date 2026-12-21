const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { getElevationAt } = require('./mapData.js');

function range(side = 'orelia') {
  const s = createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']});
  const unit = s.units.find(u=>u.faction===side), enemy = s.units.find(u=>u!==unit);
  Object.assign(unit,{x:0,z:190,y:getElevationAt(0,190)});
  Object.assign(enemy,{x:0,z:115,y:getElevationAt(0,115),holdFire:true,sightRange:90});
  return {s,unit,enemy};
}
function order(unit,orderType,z=160) {
  return {cmd:'ORDER_UNITS',orderType,x:0,z,faction:unit.faction,unitIds:[unit.id]};
}
function run(s,seconds) {
  for (let i=0;i<seconds*SIM_TICK_RATE;i++) stepGameState(s);
}

for (const side of ['orelia','severia']) {
  test(side+' sneak is slow, prone, less visible and silent until arrival',()=>{
    const {s,unit}=range(side), walk=range(side);
    const ammo=unit.ammo;
    stepGameState(s,[order(unit,'SNEAK',183)]);
    walk.unit.holdFire=true;
    stepGameState(walk.s,[order(walk.unit,'MOVE')]);
    run(s,3);
    run(walk.s,3);
    const seen=side==='orelia'?'spottedBySeveria':'spottedByOrelia';
    assert.equal(walk.unit[seen],true);
    assert.equal(unit[seen],false);
    assert.ok(unit.z<190 && 190-unit.z<(190-walk.unit.z)*.55);
    assert.equal(unit.pose,'prone');
    assert.equal(unit.ammo,ammo);
    assert.equal(unit.holdFire,false);
    run(s,12);
    assert.equal(unit.order,'IDLE');
    assert.ok(unit.ammo<ammo);
  });
}
test('a new move keeps ambush discipline and an explicit fire order cancels a crawl',()=>{
  const {s,unit,enemy}=range();
  unit.holdFire=true;
  for (const action of ['SNEAK','MOVE','SNEAK']) {
    stepGameState(s,[order(unit,action)]);
    run(s,1);
    assert.equal(unit.holdFire,true);
    assert.equal(unit.pose==='prone',action==='SNEAK');
  }
  stepGameState(s,[{...order(unit,'FIRE',enemy.z),targetUnitId:enemy.id}]);
  assert.equal(unit.waypoints.length,0);
  assert.equal(unit.holdFire,false);
  assert.equal(unit.fireOrder?.targetUnitId,enemy.id);
  run(s,3);
  assert.ok(enemy.suppression>0);
});
test('a mixed sneak order leaves armor and ordnance in position',()=>{
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_tank','otf_mortar_light','otf_at_gun']});
  const own=s.units.filter(u=>u.faction==='orelia');
  stepGameState(s,[{...order(own[0],'SNEAK'),unitIds:own.map(u=>u.id)}]);
  assert.deepEqual(own.map(u=>u.order),['SNEAK','IDLE','IDLE','IDLE']);
});
