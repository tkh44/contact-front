'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMixer } = require('../../scripts/render_audio.cjs');
const { SOUND_RATE } = require('./combatAudio.js');
const { syncJets, stopJets, enginePCM, gunPCM } = require('./jetAudio.js');

const jet = {id:'air', flight:'jet', impactTick:90, dx:1, dz:0, x:0, z:0};
const strafe = {...jet, id:'gun', flight:'strafe'};

test('flight PCM has headroom and the rotary burst has no sustained DC bias', () => {
  for (const make of [enginePCM, gunPCM]) {
    const pcm = make();
    assert.deepEqual(pcm, make());
    assert.ok(pcm.length >= SOUND_RATE);
    let peak = 0, sum = 0, energy = 0;
    for (const sample of pcm) {
      peak = Math.max(peak, Math.abs(sample));
      sum += sample;
      energy += sample * sample;
    }
    assert.ok(peak < 1 && Math.abs(sum/pcm.length) < .002);
    assert.ok(Math.sqrt(energy/pcm.length) > .12);
  }
});

test('engine pans across the listener, falls in pitch, respects orientation and exits cleanly', () => {
  const a = createMixer();
  a.setListener(0, 0, 90, 0);
  syncJets(a, [{...jet,flight:null}, {...strafe,x:1300}], 72);
  assert.equal(a.ctx.voices.length, 0);
  syncJets(a, [jet], 72);
  const [engine] = a.ctx.voices;
  const gain = engine.gain.gain;
  const pan = engine.gain.output.pan;
  assert.equal(engine.gain.output.output, a.fieldGain);
  assert.ok(engine.loop && engine.playbackRate.value > 1 && pan.value < 0);
  const before = gain.target.value;
  syncJets(a, [jet], 87);
  assert.ok(gain.target.value > before);
  syncJets(a, [jet], 110);
  assert.ok(engine.playbackRate.value < 1 && pan.value > 0);
  a.setListener(0, 0, 90, Math.PI);
  syncJets(a, [jet], 110);
  assert.ok(pan.value < 0);
  assert.equal(a.ctx.voices.length, 1);
  syncJets(a, [], 111);
  assert.equal(gain.target.value, 0);
  assert.ok(engine.endTime <= .03);
  a.dispose();
});

test('burst follows simulation ticks across speed changes, pause, seek and simultaneous calls', () => {
  const a = createMixer();
  a.setListener(0, 0, 75, 0);
  const run = tick => syncJets(a, [jet, strafe], tick);
  run(89);
  assert.equal(a.ctx.voices.length, 2);
  run(90);
  const gun = a.ctx.voices[2];
  assert.equal(gun.playbackRate.value, 1);
  assert.equal(gun.buffer.duration, 1.2);
  a.ctx.advance(.7);
  run(125);
  assert.equal(a.ctx.voices.length, 3);
  assert.ok(gun.loop && gun.gain.gain.target.value > 0);
  run(126);
  assert.equal(gun.gain.gain.target.value, 0);
  assert.ok(gun.endTime <= .73);
  stopJets(a);
  stopJets(a);
  assert.ok(a.ctx.voices.every(v=>v.endTime <= .73));
  run(100);
  assert.equal(a.ctx.voices.length, 6);
  assert.equal(a.ctx.voices[5].buffer, gun.buffer);
  a.muted = true;
  run(104);
  assert.ok(a.ctx.voices.every(v=>v.endTime <= .73));
  a.dispose();
});
