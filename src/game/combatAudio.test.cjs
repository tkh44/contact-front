'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMixer, fixture } = require('../../scripts/render_audio.cjs');
const { synthesizeSound } = require('./combatAudio.js');

const cam = { x: 0, z: 210, height: 50, yaw: 0 };
const unit = { id: 'a', faction: 'orelia', x: 15, z: 210, speed: 3, alive: true, aliveCount: 6 };

test('route paired muzzle/tracer events once and distinguish MG, 30mm and 125mm', () => {
  const audio = createMixer();
  audio.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  audio._play = (kind, gain, pan, delay) => sounds.push({ kind, gain, pan, delay });
  const volley = (weaponKind, caliberMm, tracerKind = weaponKind) => {
    sounds.length = 0;
    audio.ctx.advance(audio.ctx.currentTime + .8);
    audio.consumeEvents([
      { type: 'MUZZLE_FLASH', unitId: 'x', weaponKind, x: -12, z: 210 },
      { type: 'TRACER', unitId: 'x', weaponKind: tracerKind, fromX: -12, fromZ: 210, toX: 18, toZ: 210, caliberMm }
    ]);
    return sounds.map(s => s.kind);
  };
  assert.deepEqual(volley('autocannon_30mm', 30), ['autocannon', 'autocannon', 'autocannon', 'grit']);
  assert.ok(sounds[0].pan < 0 && sounds[3].pan > 0);
  assert.ok(sounds[0].delay < sounds[1].delay && sounds[1].delay < sounds[2].delay);
  assert.deepEqual(volley('cannon_125mm', 125), ['cannon']);
  assert.deepEqual(volley('mg', 5.45, 'rifle'), ['mg', 'mg', 'grit']);
  assert.deepEqual(volley('thermobaric', 93, 'cannon_125mm'), ['rocket']);
  audio.dispose();
});

test('camera rotation, spotting, movement limits, pause, volume, mute and disposal', () => {
  const a = createMixer();
  assert.equal(a.masterVolume, .8);
  assert.ok(a._space(unit, 100).dist > 0);
  const move = units => a.updateMovement(units, 'orelia', cam, true);
  move([{ ...unit, faction: 'severia' }, { ...unit, speed: 0 }, { ...unit, alive: false },
    { ...unit, x: 320 }, { ...unit, garrisonBuildingId: 'b' }]);
  assert.equal(a._movement.size, 0);
  assert.equal(a._active.size, 1, 'wind alone');
  assert.ok(a._space(unit, 100).pan > 0);
  a.setListener(0, 210, 50, Math.PI);
  assert.ok(a._space(unit, 100).pan < 0);
  assert.ok(a._space(unit, 100).volume > a._space({ ...unit, x: 70 }, 100).volume);
  move(Array.from({ length: 14 }, (_, i) => ({
    ...unit, id: i, isVehicle: i % 2 === 0, faction: 'severia', spottedByOrelia: true
  })));
  assert.equal(a._movement.size, 4);
  a.updateMovement([], 'orelia', null, false);
  assert.equal(a._active.size, 0);
  assert.ok(a.ctx.voices.every(v => v.endTime <= .035));
  a.consumeEvents([{ type: 'EXPLOSION', radius: 12, x: 0, z: 210 }]);
  assert.equal(a._active.size, 0);
  move([unit]);
  a.setMuted(true);
  assert.equal(a._active.size, 0);
  a.setVolume(.32);
  assert.equal(a.masterGain.gain.target.value, 0);
  a.toggleMute();
  assert.equal(a.masterGain.gain.target.value, .32);
  a.setVolume(9);
  assert.equal(a.masterVolume, 1);
  a.setVolume(-1);
  assert.equal(a.masterVolume, 0);
  a.dispose();
  move([unit]);
  assert.equal(a.ctx, null);
  assert.equal(a._buffers.size, 0);
});

test('generated samples are finite and varied, distance attenuates high frequencies', () => {
  for (const name of ['rifle', 'mg', 'autocannon', 'cannon', 'rocket', 'heavy', 'medium', 'collapse',
    'steel', 'grit', 'smoke', 'motor', 'track', 'tyre', 'boot', 'breeze', 'select', 'order', 'alert']) {
    const pcm = synthesizeSound(name);
    assert.ok(pcm.length > 1000 && pcm.every(x => Math.abs(x) < 1), name);
    assert.ok(pcm.some(x => Math.abs(x) > .1), name);
    assert.equal(Math.abs(pcm.at(-1)), 0);
    assert.notDeepEqual(pcm, synthesizeSound(name, 1), name);
  }
  const brightness = pcm => pcm.reduce((s, x, i) => s + (x - (pcm[i - 1] || 0)) ** 2, 0) /
    pcm.reduce((s, x) => s + x ** 2, 0);
  assert.ok(brightness(synthesizeSound('rifle', 1, true)) < .4 * brightness(synthesizeSound('rifle', 1)));
});

test('16-second normal and saturation mixes have headroom before compression and end in silence', () => {
  for (const stress of [false, true]) {
    const { samples, maxVoices } = fixture(stress);
    const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    assert.ok(peak < .95 && peak > .2, 'linear peak ' + peak);
    assert.ok(maxVoices <= 36);
    assert.ok(samples.subarray(-32000).every(x => x === 0), 'pause releases all tails');
  }
});

test('a distant salvo cannot crowd out a simultaneous close report or reorder simulation data', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const shots = [];
  a._play = (kind, gain, pan) => shots.push({ kind, gain, pan });
  const events = Object.freeze([
    { type: 'MUZZLE_FLASH', unitId: 'distant', weaponKind: 'rifle', x: -199, z: 210 },
    { type: 'MUZZLE_FLASH', unitId: 'close', weaponKind: 'rifle', x: 14, z: 210 }
  ]);
  a.consumeEvents(events);
  assert.equal(shots.length, 2);
  assert.ok(shots.every(s => s.pan > 0));
  a.dispose();
});
