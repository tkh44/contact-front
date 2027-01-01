'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { battlefieldLighting } = require('./battlefieldLighting.js');

for (const [id, density, direction, color] of [
  ['siversk', 0.00033, [0.79, 0.73, -0.52], 0xffefd5],
  ['orchard', 0.00041, [0.72, 0.68, 0.54], 0xffe5be],
  ['axle', 0.00041, [0.71, 0.81, -0.4], 0xffe4c1]
]) {
  test(`${id} preserves the renderer lighting values`, () => {
    assert.deepStrictEqual(battlefieldLighting(id), {
      background: 0x181e24,
      fog: { color: 0xb7b4a6, density },
      hemisphere: { sky: 0xc4d8ec, ground: 0x3b3529, intensity: 0.56 },
      sun: { direction, color, intensity: 2.6 },
      rim: { position: [-140, 95, -120], color: 0x7a9ec4, intensity: 0.52 }
    });
  });
}

test('laurelgate preserves the renderer lighting values', () => {
  assert.deepStrictEqual(battlefieldLighting('laurelgate'), {
    background: 0x222c36,
    fog: { color: 0x7b8fa1, density: 0.00084 },
    hemisphere: { sky: 0xabbfd1, ground: 0x7d6951, intensity: 0.66 },
    sun: { direction: [0.877, 0.326, 0.354], color: 0xf0cca0, intensity: 2.7 },
    rim: { position: [-160, 110, -140], color: 0xbacde2, intensity: 0.58 }
  });
});

test('all profiles, light settings and vectors are frozen', () => {
  for (const id of ['siversk', 'orchard', 'axle', 'laurelgate']) {
    const profile = battlefieldLighting(id);
    const { fog, hemisphere, sun, rim } = profile;
    for (const value of [profile, fog, hemisphere, sun, sun.direction, rim, rim.position]) {
      assert.ok(Object.isFrozen(value), id);
    }
    assert.throws(() => { sun.direction[0] = 0; }, TypeError);
    assert.throws(() => { rim.position.push(0); }, TypeError);
  }
});

test('rejects unknown, inherited and non-string IDs', () => {
  for (const id of ['unknown', 'Orchard', '__proto__', 'constructor', ['axle'], null, undefined]) {
    assert.throws(() => battlefieldLighting(id), RangeError);
  }
});
