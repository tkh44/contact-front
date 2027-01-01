'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState, SIM_TICK_RATE} = require('./simCore.js');
const {computeAiCommands} = require('./aiCommander.js');

function scenario(size) {
  const state = createGameState({seed:2026, autoStartBattle:true});
  state.tick = 70 * SIM_TICK_RATE + 13; // Severian planning slot
  state.timeSec = state.tick / SIM_TICK_RATE;
  const unit = state.units.find(u => u.typeId==='sga_rifle');
  Object.assign(unit,{x:0, z:-110, speed:0, waypoints:[], order:'IDLE', suppression:52});
  const rifle = state.units.find(u => u.typeId==='otf_rifle');
  const enemies = Array.from({length:size}, (_,i) => ({
    ...rifle, id:'contact'+i, x:i%2 ? 380 : -380, z:i%3 ? 190 : -210, spottedBySeveria:true
  }));
  const hidden = {...rifle, spottedBySeveria:false};
  for (const key of ['x','z']) Object.defineProperty(hidden,key,{get(){throw Error('hidden position');}});
  state.units = [unit,hidden,...enemies];
  return {enemies, plan:() => computeAiCommands(state,'severia')};
}

for (const size of [2,12,48]) test('withdrawal preserves contact order and range with '+size+' sightings', () => {
  const {enemies:[a,b],plan} = scenario(size);
  a.x = -220;
  b.x = 220;
  a.z = b.z = -110;
  const smoke = () => plan().find(c => c.cmd==='POP_UNIT_SMOKE');
  assert.equal(smoke().x,-16);
  a.z += .01; // Outside the circle but still inside the broad phase square.
  assert.equal(smoke().x,16);
  b.spottedBySeveria = false;
  assert.ok(!plan().some(c => c.aiTag==='smoke_withdraw'));
  a.x = -80;
  assert.equal(smoke().x,-16);
});

test('HE cluster scoring excludes the target itself and includes exactly 28 metres', () => {
  const {enemies,plan} = scenario(48);
  for (const [i,e] of enemies.entries()) {
    e.x = -400 + (i%8)*100;
    e.z = 20 + Math.floor(i/8)*50;
  }
  const strike = () => plan().find(c => c.strikeKind==='he');
  assert.equal(strike(),undefined);
  enemies[1].x = -372;
  assert.equal(strike().x,-400);
  enemies[1].z += .01;
  assert.equal(strike(),undefined);
});
