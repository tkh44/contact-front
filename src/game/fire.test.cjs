const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createGameState, stepGameState, fireSolution, AREA_FIRE_SECONDS, SIM_TICK_RATE,
  createReplayRecorder, stepReplayPlayback, computeStateHash } = require('./simCore.js');
const { getElevationAt } = require('./mapData.js');

function place(unit, x, z) {
  Object.assign(unit, { x, z, y:getElevationAt(x,z), holdFire:true });
}

function range(oreliaLoadout = ['otf_support']) {
  const state = createGameState({autoStartBattle:true, oreliaLoadout, severiaLoadout:['sga_rifle']});
  place(state.units[0],0,190);
  place(state.units.at(-1),0,115);
  stepGameState(state);
  return state;
}

function order(unit, point, orderType = 'FIRE') {
  return {cmd:'ORDER_UNITS', faction:unit.faction, orderType, unitIds:[unit.id],
    targetUnitId:point.id, x:point.x, z:point.z};
}

function advance(state, seconds) {
  for (let i=0; i<seconds*SIM_TICK_RATE; i++) stepGameState(state);
}

test('direct fire cancels an advance, releases hold fire and never chases a lost target', () => {
  const state = range();
  const [gun, enemy] = state.units;
  stepGameState(state,[order(gun,{x:0,z:100},'MOVE')]);
  assert.ok(gun.waypoints.length);
  assert.equal(fireSolution(state,gun,enemy).reason,null);
  stepGameState(state,[order(gun,enemy)]);
  assert.equal(gun.holdFire,false);
  assert.equal(gun.waypoints.length,0);
  assert.equal(gun.fireOrder.targetUnitId,enemy.id);
  advance(state,2);
  assert.ok(enemy.suppression > 0);
  place(enemy,0,-190);
  advance(state,3);
  assert.equal(gun.fireOrder,null);
  assert.equal(gun.waypoints.length,0);
  assert.ok(Math.abs(gun.z-190)<1);
});

test('ground fire suppresses a fixed area for twelve seconds and spends ammunition', () => {
  const state = range();
  const [gun, enemy] = state.units;
  const ammo = gun.ammo;
  stepGameState(state,[order(gun,{x:3,z:115})]);
  assert.equal(gun.fireOrder.untilTick-state.tick+1,12*SIM_TICK_RATE);
  advance(state,2);
  assert.ok(enemy.suppression > 0);
  assert.ok(gun.ammo < ammo);
  place(enemy,0,-190);
  const remaining = gun.ammo;
  advance(state,AREA_FIRE_SECONDS-3);
  assert.equal(gun.fireOrder.x,3);
  assert.ok(gun.ammo < remaining);
  advance(state,2);
  assert.equal(gun.fireOrder,null);
  const final = gun.ammo;
  advance(state,2);
  assert.equal(gun.ammo,final);
});

test('a spotted target behind woodland cannot be hit directly or by area fire', () => {
  const state = range(['otf_support','otf_scout']);
  const [gun, scout, enemy] = state.units;
  place(gun,-410,92);
  place(scout,-298,90);
  place(enemy,-302,92);
  stepGameState(state);
  assert.equal(enemy.spottedByOrelia,true);
  for (const p of [enemy,{x:enemy.x,z:enemy.z}]) {
    assert.equal(fireSolution(state,gun,p).reason,'WOODS');
    stepGameState(state,[order(gun,p)]);
    assert.equal(gun.fireOrder,null);
    assert.equal(gun.waypoints.length,0);
  }
  assert.equal(enemy.suppression,0);
});

test('a mixed group independently checks range and obeys hold, halt and move', () => {
  const state = range(['otf_support','otf_rifle']);
  const [gun, rifle, enemy] = state.units;
  place(rifle,0,300);
  const aim = {x:0,z:enemy.z};
  assert.equal(fireSolution(state,rifle,enemy).reason,'OUT_OF_RANGE');
  stepGameState(state,[{...order(gun,enemy),unitIds:[gun.id,rifle.id]}]);
  assert.ok(gun.fireOrder);
  assert.equal(rifle.fireOrder,null);
  assert.equal(rifle.waypoints.length,0);
  for (const cancel of [{cmd:'SET_HOLD_FIRE',unitIds:[gun.id],faction:'orelia',holdFire:true},
      order(gun,aim,'STOP'),order(gun,aim,'MOVE')]) {
    stepGameState(state,[order(gun,aim)]);
    assert.ok(gun.fireOrder);
    stepGameState(state,[cancel]);
    assert.equal(gun.fireOrder,null);
  }
});

test('fire commands survive a JSON replay with the same aim, ammo and expiry', () => {
  const opts = {autoStartBattle:true,seed:97};
  const state = createGameState(opts);
  const recorder = createReplayRecorder(opts);
  const gun = state.units.find(u=>u.typeId==='otf_support');
  const commands = [order(gun,{x:gun.x,z:gun.z-30})];
  recorder.record(1,commands);
  stepGameState(state,commands);
  advance(state,3);
  assert.ok(gun.fireOrder);
  const replay = JSON.parse(JSON.stringify(recorder.finalize(state)));
  const playback = stepReplayPlayback(replay,replay.finalTick);
  assert.equal(computeStateHash(playback),replay.finalHash);
  assert.deepEqual(playback.units,state.units);
});

test('covering fire creates a window to move before a single enemy soldier is lost', () => {
  for (const [type,seconds,expected] of [['otf_rifle',5,'Cowering'],['otf_rifle',7,'Pinned'],['otf_support',4,'Pinned']]) {
    const state = range([type]);
    const [squad, enemy] = state.units;
    stepGameState(state,[order(squad,{x:3,z:115})]);
    advance(state,seconds);
    assert.equal(enemy.moraleState,expected);
    assert.equal(enemy.aliveCount,enemy.maxCount);
  }
});

test('pinned infantry cannot advance but can withdraw slowly on a fallback order', () => {
  const state = range(['otf_rifle']);
  const [rifles] = state.units;
  rifles.suppression = 84;
  stepGameState(state,[order(rifles,{x:0,z:130},'MOVE')]);
  advance(state,1);
  assert.equal(rifles.moraleState,'Pinned');
  assert.equal(rifles.z,190);
  stepGameState(state,[order(rifles,{},'FALLBACK')]);
  advance(state,1);
  assert.equal(rifles.moraleState,'Pinned');
  assert.ok(rifles.z>190 && rifles.z<192);
  assert.equal(rifles.pose,'prone');
});

test('a garrison can cover an advance without leaving its building', () => {
  const state = range();
  const [gun] = state.units;
  const house = state.buildings.find(b => b.id === 'bldg_house_sb_west');
  gun.garrisonBuildingId = house.id;
  house.garrisonIds.push(gun.id);
  stepGameState(state);
  const ammo = gun.ammo;
  stepGameState(state,[order(gun,{x:house.x,z:house.z+35})]);
  advance(state,1);
  assert.equal(gun.garrisonBuildingId,house.id);
  assert.ok(gun.ammo < ammo);
  assert.equal(gun.waypoints.length,0);
});
