'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const {createGameState, computeStateHash, projectRoutes} = require('./simCore.js');
const {openingOrders} = require('./openingOrders.js');
const {plannedRoutes} = require('./tacticalPreview.js');
const {isWaterAt} = require('./mapData.js');

test('the opening preview follows the actual pontoon across the river without running the battle', () => {
  const state = createGameState({autoStartBattle:true});
  const start = computeStateHash(state);
  const commands = openingOrders(state, 'orelia', 'pontoon', [], new Set());
  const preview = plannedRoutes(state, [], commands);
  const tank = state.units.find(u => u.typeId === 'otf_tank');
  const path = preview.get(tank.id);
  assert.ok(path.length > 1);
  assert.ok(path.at(-1).z < 0);
  let from = tank;
  for (const to of path) {
    for (let i=0; i<=100; i++) {
      const x=from.x+(to.x-from.x)*i/100, z=from.z+(to.z-from.z)*i/100;
      assert.ok(!isWaterAt(x,z));
      if (Math.abs(z)<8) assert.ok(x>268 && x<284, 'the selected bridge is east of the highway');
    }
    from = to;
  }
  assert.equal(plannedRoutes(state, [], commands), preview);
  assert.equal(computeStateHash(state), start);
  assert.equal(state.tick, 0);
  assert.equal(tank.waypoints.length, 0);
});

test('undoing and replacing a leg invalidates the paused route cache for both views', () => {
  const state = createGameState({autoStartBattle:true});
  const unit = state.units[0];
  const order = {cmd:'ORDER_UNITS', orderType:'MOVE', faction:'orelia',unitIds:[unit.id],x:0,z:105};
  const orders = [order];
  const first = plannedRoutes(state,orders);
  orders.push({...order,queue:true,z:-75});
  const second = plannedRoutes(state,orders);
  assert.notEqual(second,first);
  assert.deepEqual(second,projectRoutes(state,orders));
  orders.pop();
  assert.deepEqual(plannedRoutes(state,orders),first);
  orders[0]={...order,z:175};
  assert.notDeepEqual(plannedRoutes(state,orders),first);
  assert.equal(plannedRoutes(state,[]),null);
});
