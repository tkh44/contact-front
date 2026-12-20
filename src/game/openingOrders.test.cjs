const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState, stepGameState, PRESET_LOADOUTS} = require('./simCore.js');
const {openings, openingOrders} = require('./openingOrders.js');

for (const faction of ['orelia','severia']) for (const option of openings) {
  test(faction + ' / ' + option.name + ' gives each unassigned squad one reachable opening order', () => {
    const state = createGameState({playerFaction:faction,autoStartBattle:true,
      oreliaLoadout:PRESET_LOADOUTS.orelia,severiaLoadout:PRESET_LOADOUTS.severia});
    const own = state.units.filter(u=>u.faction===faction);
    const commands = openingOrders(state, faction, option.id, [], new Set());
    assert.deepEqual(commands.flatMap(c=>c.unitIds).sort(), own.map(u=>u.id).sort());
    assert.ok(commands.every(c=>c.faction===faction && (option.id!=='bank' || Math.sign(c.z)===(faction==='orelia'?1:-1))));
    const reserved = openingOrders(state, faction, option.id, [{unitIds:[own[1].id]}], new Set([own[0].id]));
    assert.deepEqual(reserved.flatMap(c=>c.unitIds).sort(), own.slice(2).map(u=>u.id).sort());
    stepGameState(state, commands);
    assert.deepEqual(state.events.filter(e=>e.type==='ORDER_REJECTED'), []);
    assert.ok(own.every(u=>u.waypoints.length>0));
  });
}
