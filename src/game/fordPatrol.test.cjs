'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const { createGameState, stepGameState, buildTaskForce, SIM_TICK_RATE } = require('./simCore.js');
const { FORD_BOUNDS, PONTOON_BOUNDS, isOnFord, isWaterAt } = require('./mapData.js');
const { computeAiCommands } = require('./aiCommander.js');

test('the split advance stages at the dry bank before walking into the ford', () => {
  const state = createGameState({seed:51,autoStartBattle:true});
  const scout = state.units.find(u=>u.typeId==='otf_scout');
  const car = state.units.find(u=>u.typeId==='otf_recon');
  const moves = [], screens = [];
  while (state.tick < 51*SIM_TICK_RATE) {
    const orders = computeAiCommands(state,'orelia');
    screens.push(...orders.filter(c=>c.strikeKind==='smoke' && c.x===FORD_BOUNDS.centerX));
    for (const u of [scout,car]) {
      const legs = orders.filter(c=>c.cmd==='ORDER_UNITS' && c.unitIds.includes(u.id));
      assert.ok(legs.length <= 1);
      if (u === scout) moves.push(...legs);
      else if (state.tick === 1) assert.equal(legs[0].x,PONTOON_BOUNDS.centerX);
    }
    stepGameState(state,orders);
  }
  const [rush,cross] = moves;
  assert.equal(screens.length,1);
  assert.ok(screens[0].z<FORD_BOUNDS.minZ);
  assert.equal(rush.orderType,'FAST_MOVE');
  assert.equal(rush.x,FORD_BOUNDS.centerX);
  assert.ok(rush.z>FORD_BOUNDS.maxZ && !isWaterAt(rush.x,rush.z));
  assert.equal(cross.orderType,'ATTACK_MOVE');
  assert.ok(isOnFord(cross.x,cross.z));
});

test('mounted patrols vary their dry drop depth on both banks without crossing by truck', () => {
  for (const side of ['orelia','severia']) {
    const drops = [40,41].map(seed=>{
      const state = createGameState({seed,autoStartBattle:true,[side+'Loadout']:buildTaskForce(side,'mobile')});
      stepGameState(state);
      const truck = state.units.find(u=>u.faction===side && u.variant==='cavalry');
      const lift = computeAiCommands(state,side).find(c=>c.orderType==='RIDE' && c.unitIds.includes(truck.id));
      assert.equal(lift.x,FORD_BOUNDS.centerX);
      assert.ok(!isWaterAt(lift.x,lift.z) && !isOnFord(lift.x,lift.z));
      assert.ok(side==='orelia' ? lift.z>0 : lift.z<0);
      return Math.abs(lift.z);
    });
    assert.ok(drops[1]>drops[0]);
  }
});
