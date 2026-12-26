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

const {movementPreview,groundOrder}=require('./movementPreview.js');
for (const side of ['orelia','severia']) {
  test(side+' ground previews match accepted orders, including the last leg of a queued crossing',()=>{
    const s=createGameState({autoStartBattle:true});
    const sign=side==='orelia'?1:-1;
    const tank=s.units.find(u=>u.faction===side && u.variant==='tank') ||
      s.units.find(u=>u.faction===side && u.typeId.endsWith('_tank'));
    const foot=s.units.find(u=>u.faction===side && u.typeId.endsWith('_scout'));
    const start=computeStateHash(s);
    for (const mode of ['FAST_MOVE','ATTACK_MOVE','SNEAK']) {
      const u=mode==='SNEAK'?foot:tank;
      const aim={x:276,z:-70*sign};
      const preview=movementPreview(s,[u],mode,aim,null);
      assert.equal(preview,movementPreview(s,[u],mode,aim,[]));
      assert.deepEqual(preview.path,projectRoutes(s,[preview.cmd]).get(u.id));
      assert.ok(preview.distance>Math.hypot(u.x-aim.x,u.z-aim.z)+1);
      assert.ok(preview.label.includes(Math.round(preview.distance)+' m'));
      const planned=[{...preview.cmd,x:210,z:sign*82}];
      const extended=movementPreview(s,[u],mode,aim,planned,true);
      assert.deepEqual(extended.path,projectRoutes(s,[...planned,extended.cmd]).get(u.id));
      assert.ok(extended.path.some(p=>Math.abs(p.x-210)<1 && Math.abs(p.z-sign*82)<1));
      planned.pop();
      const undone=movementPreview(s,[u],mode,aim,planned,true);
      assert.notEqual(undone,extended);
      assert.deepEqual(undone.path,preview.path);
    }
    assert.equal(computeStateHash(s),start);
    assert.equal(s.tick,0);
  });
}

test('water drag previews the deck center, preserves dry precision, and distinguishes fire and blocked fords',()=>{
  const s=createGameState({autoStartBattle:true}),u=s.units.find(u=>u.typeId==='otf_tank');
  for (const x of [252,265,287]) {
    const move=movementPreview(s,[u],'MOVE',{x,z:4},[],false,1.2);
    assert.equal(move.cmd.x,276);
    assert.equal(move.destination.x,276);
    assert.match(move.warning,/pontoon/);
    const shot={...move.cmd,x,orderType:'FIRE'};
    assert.deepEqual(groundOrder(s,shot),shot);
  }
  const precise=movementPreview(s,[u],'MOVE',{x:273,z:4},[],false,1.2);
  assert.equal(precise.cmd.x,273);
  assert.equal(precise.warning,'');
  const ford={x:-312,z:0};
  const cover=movementPreview(s,[u],'MOVE',ford);
  assert.match(cover.warning,/cannot ford.*bank/);
  assert.ok(cover.destination.z>44);
  const rejected=movementPreview(s,[u],'MOVE',ford,[cover.cmd],false,1.2);
  assert.match(rejected.warning,/Use a bridge/);
  assert.equal(rejected.path.length,0,'do not attribute the old plan to a rejected order');
});
