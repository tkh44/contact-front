const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState, stepGameState, createReplayRecorder, stepReplayPlayback,
  computeStateHash, SIM_TICK_RATE} = require('./simCore.js');
const {ticketRate, ticketForecast} = require('./battleHistory.js');
const {soloRules} = require('./soloRules.js');

const options = {...soloRules('siversk'), autoStartBattle:true};
function ahead(state, side) {
  const sign = side === 'orelia' ? 1 : -1;
  Object.assign(state.vls[0], {capture:100*sign, owner:side});
  for (const unit of state.units) {
    if (unit.faction === side && unit.isVehicle) unit.alive = false;
  }
  stepGameState(state);
}

for (const side of ['orelia','severia']) {
  test(side+' can still win on flags after losing every vehicle', () => {
    const state = createGameState(options);
    const trailing = side === 'orelia' ? 'severia' : 'orelia';
    ahead(state, side);
    const {rate, relief, seconds} = ticketForecast(state);
    assert.equal(relief,40);
    assert.equal(rate,ticketRate(state.vls[0].points)*.6);
    assert.equal(seconds,Math.ceil(state.factions[trailing].tickets/rate));
    const tickets = state.factions[trailing].tickets;
    for (let n=0;n<SIM_TICK_RATE;n++) stepGameState(state);
    assert.ok(Math.abs(tickets - rate - state.factions[trailing].tickets) < 1e-7);
    assert.equal(state.factions[side].tickets,500);
    state.factions[trailing].tickets = rate / SIM_TICK_RATE / 2;
    stepGameState(state);
    assert.equal(state.winner,side);
    assert.equal(state.winReason,'vl_dominance');
    assert.equal(ticketForecast(state),null);
  });
}

test('only current combat losses buy time, without payouts for underbuying, repairs or boarding', () => {
  const squad = (faction, cost, aliveCount=10) => ({faction, cost, aliveCount, maxCount:10, alive:aliveCount>0});
  const own = squad('orelia',1200), enemy = squad('severia',1000);
  const state = {siverskScoring:2, units:[own,enemy,{...squad('severia',800,0),variant:'supply'}],
    factions:{orelia:{score:5,tickets:40},severia:{score:10,tickets:75}}};
  const relief = () => ticketForecast(state).relief;
  assert.equal(relief(),0);
  enemy.aliveCount = 8;
  assert.equal(relief(),0);
  enemy.aliveCount = 7;
  assert.equal(relief(),20);
  enemy.aliveCount = 2;
  assert.equal(relief(),60);
  own.carrierId = 'carrier';
  enemy.hp = 1;
  assert.equal(relief(),60);
  own.aliveCount = 5;
  assert.equal(relief(),0);
  own.aliveCount = 10;
  state.factions.orelia.score = 10;
  assert.equal(ticketForecast(state),null);
  state.factions.orelia.score = 15;
  assert.equal(relief(),0);
});

test('new Siversk skirmishes record the opt-in, leaving campaigns, previous tapes and other maps alone', () => {
  for (const id of ['orchard','laurelgate','axle']) assert.equal(soloRules(id).siverskScoring,undefined);
  assert.equal(createReplayRecorder({...options,campaign:{chapter:2}}).initialOpts.siverskScoring,undefined);
  for (const version of [undefined,2]) {
    const opts = {...options,siverskScoring:version};
    const state = createGameState(opts), recorder = createReplayRecorder(opts);
    stepGameState(state);
    const tape = recorder.finalize(state);
    const replay = stepReplayPlayback(tape,tape.finalTick);
    assert.equal(computeStateHash(replay),tape.finalHash);
    assert.equal(replay.siverskScoring,version);
    ahead(replay,'orelia');
    assert.equal(ticketForecast(replay).relief,version ? 40 : 0);
  }
});

test('even maximum relief cannot change the timeout result or refund tickets on a recapture', () => {
  const state = createGameState(options);
  ahead(state,'severia');
  state.units.find(u => u.faction==='severia' && !u.isVehicle).alive = false;
  stepGameState(state);
  assert.equal(ticketForecast(state).relief,60);
  const before = state.factions.orelia.tickets;
  Object.assign(state.vls[0],{owner:null, capture:0});
  stepGameState(state);
  assert.equal(ticketForecast(state),null);
  assert.equal(state.factions.orelia.tickets,before);
  Object.assign(state.vls[0],{owner:'severia',capture:-100});
  state.maxTicks = state.tick + 1;
  state.factions.severia.tickets = 1;
  stepGameState(state);
  assert.equal(state.winner,'severia');
  assert.equal(state.winReason,'time_limit');
  assert.ok(state.factions.orelia.tickets < before);
});
