'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const sim = require('./simCore.js');
const ai = require('./aiCommander.js');

function flankCall(pending = [], battlefieldVersion = 4, capturedOverlook = true) {
  const st = sim.createGameState({ seed: 2026, autoStartBattle: true, battlefieldVersion, movementVersion: 2 });
  st.vls[1].owner = capturedOverlook ? 'orelia' : 'severia';
  st.vls[1].capture = capturedOverlook ? 100 : -100;
  st.vls[4].owner = 'severia';
  st.vls[4].capture = -100;
  st.timeSec = 22;
  st.tick = 22 * sim.SIM_TICK_RATE;
  for (const [x, z] of pending) st.pendingStrikes.push({ strikeKind: 'he', x, z, shellsLeft: 1 });
  return ai.computeAiCommands(st, 'orelia', { doctrine: 'double_envelopment' })
    .filter((cmd) => cmd.cmd === 'CALL_OFFMAP' && cmd.strikeKind === 'he')
    .map((cmd) => [cmd.x, cmd.z]);
}

test('a covered Overlook frees the next call to suppress the gun before the descent', () => {
  assert.deepEqual(flankCall([], 4, false), [[30, -169]]);
  assert.deepEqual(flankCall([[30, -169]], 4, false), [[169, -10]]);
  assert.deepEqual(flankCall([[30, -169]], 3, false), []);
});

test('flank plans work the AT gun and Citadel mortar into their off-map HE targets', () => {
  assert.deepEqual(flankCall(), [[169, -10]]);
  assert.deepEqual(flankCall([[169, -10]]), [[228, 38]]);
  assert.deepEqual(flankCall([[169, -10], [228, 38]]), [[302, 46]]);
});

test('older saves keep their original flank targets', () => {
  assert.deepEqual(flankCall([], 3), [[302, 46]]);
  assert.deepEqual(flankCall([[302, 46]], 3), [[368, -14]]);
});
