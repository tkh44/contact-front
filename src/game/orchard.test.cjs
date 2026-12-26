'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'orchard';
require('./runSimCli.js');
const { createGameState, SIM_TICK_RATE, stepGameState, createReplayRecorder, computeStateHash,
  stepReplayPlayback } = require('./simCore.js');
const { computeAiCommands } = require('./aiCommander.js');
const { openingOrders } = require('./openingOrders.js');
const { missionFor } = require('./mission.js');
const { saveKey, writeSave, restoreSave, readSave } = require('./soloSave.js');
const { CommandPlan } = require('./commandPlan.js');
const { isInSetupZone, isWaterAt } = require('./mapData.js');

for (const side of ['orelia', 'severia']) {
  const south = side === 'orelia';
  const enemy = south ? 'severia' : 'orelia';
  const opts = {seed:2026, playerFaction:side, autoStartBattle:true};
  test(side + ' can execute the guided split, claim the first flag and replay the approach', () => {
    const state = createGameState(opts);
    const history = createReplayRecorder(opts);
    assert.equal(state.mapId, 'orchard');
    assert.equal(state.timeRemainingSec, 480);
    assert.equal(state.factions[side].tickets, 160);
    assert.equal(state.units.length, 12);
    const teams = state.units.filter(u => u.faction === side);
    assert.deepEqual(teams.map(u=>u.rockets),[0,2,1,0,0,0]);
    assert.deepEqual(teams.map(u=>u.assaultCharges),[1,1,1,1,0,0]);
    const crew = teams[5];
    assert.equal(crew.crewWeapon, 'mortar');
    assert.ok(state.units.every(u => isInSetupZone(u.faction, u.x, u.z)));
    const [first, center, far] = missionFor(side).tasks.map(t => state.vls[t.vl]);
    assert.equal(first.name, south ? 'Orchard' : 'Depot');
    assert.equal(center.name, 'Junction');
    assert.ok([first,center,far].every(v => !isWaterAt(v.x,v.z)));
    const scout = state.units.find(u => u.faction === side && u.variant === 'scout');
    const patrol = {cmd:'ORDER_UNITS', faction:side, orderType:'ATTACK_MOVE', unitIds:[scout.id], x:first.x, z:first.z};
    const rest = openingOrders(state,side,'secure',[patrol],new Set());
    assert.equal(rest.length,1);
    assert.equal(rest[0].unitIds.length,4);
    assert.ok(!rest[0].unitIds.includes(crew.id));
    assert.ok(!rest[0].unitIds.includes(scout.id));
    let captured = false;
    while (state.tick < 90 * SIM_TICK_RATE && !state.done) {
      const commands = computeAiCommands(state,enemy);
      if (state.timeSec < 12) assert.equal(commands.length,0);
      if (!state.tick) commands.unshift(patrol,...rest);
      if (commands.length) history.record(state.tick+1, commands);
      stepGameState(state, commands);
      if (state.tick === 30 * SIM_TICK_RATE) assert.equal(first.owner,side);
      if (center.owner === side) captured = true;
    }
    assert.ok(captured);
    const storage = new Map();
    storage.setItem = storage.set;
    storage.getItem = storage.get;
    writeSave(storage,state,history,new CommandPlan(),[scout.id],[],[]);
    assert.equal(saveKey,'contact-front.orchard.solo.3');
    const checkpoint = readSave(storage);
    assert.equal(computeStateHash(restoreSave(checkpoint)),computeStateHash(state));
    const replay = checkpoint.history;
    assert.equal(replay.initialOpts.mapId,'orchard');
    const obsolete = structuredClone(replay);
    delete obsolete.initialOpts.ruleset;
    assert.throws(() => stepReplayPlayback(obsolete,0),/different battle ruleset/);
    storage.setItem(saveKey, JSON.stringify({...checkpoint, history:obsolete}));
    assert.equal(readSave(storage),null);
    delete replay.initialOpts.mapId;
    assert.throws(() => stepReplayPlayback(replay,0),/matching mission/);
    storage.setItem(saveKey, JSON.stringify(checkpoint));
    assert.equal(readSave(storage),null);
  });

  test(side + ' wide flank queues a second leg for armor and rifles only', () => {
    const state = createGameState(opts);
    const orders = openingOrders(state,side,'flank',[],new Set());
    const far = state.vls[south ? 2 : 1];
    const queued = orders.filter(c=>c.queue);
    assert.equal(queued.length,1);
    assert.deepEqual([queued[0].x,queued[0].z],[far.x,far.z]);
    const pair = state.units.filter(u=>queued[0].unitIds.includes(u.id));
    assert.deepEqual(pair.map(u=>u.modelKey),['infantry','tank']);
    stepGameState(state,orders);
    for (const u of pair) {
      assert.ok(u.waypoints.length >= 2);
      assert.ok(u.waypoints.some(wp => Math.abs(wp.x) > 160));
      const end = u.waypoints.at(-1);
      assert.ok(Math.hypot(end.x-far.x,end.z-far.z)<far.radius);
    }
  });
}

test('holding all three flags after the opening minute wins outright', () => {
  const state = createGameState({autoStartBattle:true});
  state.tick = 60 * SIM_TICK_RATE;
  for (const v of state.vls) v.capture = 100;
  stepGameState(state,[]);
  assert.equal(state.winner,'orelia');
  assert.equal(state.winReason,'vl_dominance');
});
