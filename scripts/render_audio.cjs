// Render a 16-second, 32 kHz stereo fixture with Node 24+.
//   node scripts/render_audio.cjs /tmp/contact-front.wav
//   node scripts/render_audio.cjs /tmp/contact-front-stress.wav --stress
// The fixture moves from UI and movement to rifle fire at 4 s, a 30 mm burst
// at 6.47 s, a tank shot and impact near 8 s, then missile, steel and collapse.
// Pause at 15 s should cut every tail. Stress repeats all weapons every tick.
// This exercises the real router, sample bank, stereo gains and scheduling.
// Browser-specific dynamics compression is bypassed to reveal headroom.
// For integrated loudness, run ffmpeg -i FILE.wav -af ebur128=peak=true -f null -
'use strict';
const fs = require('node:fs');
require('../src/game/runSimCli.js');
const { CombatAudio, SOUND_RATE } = require('../src/game/combatAudio.js');

class OfflineContext {
  constructor() {
    this.currentTime = 0;
    this.state = 'running';
    this.voices = [];
  }

  createBuffer(channels, count, rate) {
    const data = new Float32Array(count);
    return { getChannelData: () => data, duration: count / rate };
  }

  createBufferSource() {
    const voice = {
      playbackRate: { value: 1 },
      connect(gain) { voice.gain = gain; },
      start: when => {
        voice.startTime = when;
        voice.endTime = when + voice.buffer.duration / voice.playbackRate.value;
        this.voices.push(voice);
      },
      stop(when) { voice.endTime = Math.min(voice.endTime, when); }
    };
    return voice;
  }

  createGain() {
    const gain = { value: 1, setTargetAtTime(value, time, tau) { this.target = { value, time, tau }; } };
    return { gain, connect(output) { this.output = output; } };
  }

  createStereoPanner() { return { pan: {}, connect() {} }; }
  createDynamicsCompressor() { return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {} }; }
  async close() { this.state = 'closed'; }

  advance(time) {
    this.currentTime = time;
    for (const v of this.voices) {
      if (v.endTime <= time && v.onended) {
        v.onended();
        v.onended = null;
      }
    }
  }

  mix(seconds, master) {
    const stereo = new Float32Array(Math.ceil(seconds * SOUND_RATE) * 2);
    for (const v of this.voices) {
      const signal = v.buffer.getChannelData(0);
      const angle = (1 + v.gain.output.pan.value) * Math.PI / 4;
      const left = Math.cos(angle), right = Math.sin(angle);
      const { value, target } = v.gain.gain;
      for (let i = Math.ceil(v.startTime * SOUND_RATE); i < Math.min(stereo.length / 2, v.endTime * SOUND_RATE); i++) {
        const t = i / SOUND_RATE;
        const k = (t - v.startTime) * SOUND_RATE * v.playbackRate.value;
        const j = Math.max(0, Math.floor(k));
        const sample = signal[j] + ((signal[j + 1] ?? 0) - signal[j]) * (k - j);
        const gain = target && t > target.time
          ? target.value + (value - target.value) * Math.exp((target.time - t) / target.tau) : value;
        stereo[i * 2] += sample * gain * master * left;
        stereo[i * 2 + 1] += sample * gain * master * right;
      }
    }
    return stereo;
  }
}

function createMixer() {
  const prev = globalThis.window;
  globalThis.window = { AudioContext: OfflineContext, addEventListener() {}, removeEventListener() {} };
  try {
    const audio = new CombatAudio();
    audio.unlock();
    return audio;
  } finally {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
}

function fixture(stress = false) {
  const audio = createMixer();
  const camera = { x: 0, z: -72, height: 51, yaw: .49 };
  const unit = { id: 'a', faction: 'orelia', alive: true, aliveCount: 6, speed: 3.2, x: -17, z: -71 };
  const tank = { ...unit, id: 'b', x: 16, isVehicle: true, mobility: 'tracked', speed: 7 };
  let maxVoices = 0;
  const shot = (weaponKind, x, z, caliberMm) => audio.consumeEvents([
    { type: 'MUZZLE_FLASH', unitId: 'c', weaponKind, x, z },
    { type: 'TRACER', unitId: 'c', weaponKind, fromX: x, fromZ: z, toX: 20, toZ: -55, caliberMm }
  ]);
  const oldRandom = Math.random;
  let seed = 94824;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    for (let tick = 0; tick < 30 * 16; tick++) {
      audio.ctx.advance(tick / 30);
      if (tick % 2 === 0) audio.updateMovement(tick > 30 && tick < 115 ? [unit, tank] : [], 'orelia', camera, tick < 450);
      if (tick === 6) audio.playRadioClick('select');
      if (tick === 20) audio.playRadioClick('order');
      if (tick === 120 || tick === 143) shot('rifle', -23, -60, 5.45);
      if (tick === 162) shot('mg', -149, -114, 5.45);
      if (tick === 194) shot('autocannon_30mm', 28, -82, 30);
      if (tick === 233) shot('cannon_125mm', -24, -80, 125);
      if (tick === 241) audio.playExplosion({ x: 65, z: -72 });
      if (tick === 316) audio.playAtgmLaunch({ x: -12, z: -85 });
      if (tick === 359) audio.playRicochet({ x: 8, z: -75 });
      if (tick === 390) audio.playExplosion({ x: 10, z: -99 }, 'building');
      if (stress && tick > 25 && tick < 420) {
        for (const w of ['mg', 'autocannon_30mm', 'rifle', 'cannon_125mm']) shot(w, 0, -72, 30);
        audio.playExplosion({ x: 3, z: -73 });
      }
      maxVoices = Math.max(maxVoices, audio._active.size);
    }
  } finally {
    Math.random = oldRandom;
  }
  const samples = audio.ctx.mix(16, audio.masterVolume);
  const count = audio.ctx.voices.length;
  audio.dispose();
  return { samples, maxVoices, count };
}

function wave(samples) {
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SOUND_RATE, 24); wav.writeUInt32LE(SOUND_RATE * 4, 28);
  wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  samples.forEach((s, i) => wav.writeInt16LE(Math.round(Math.min(1, Math.max(-1, s)) * 32767), i * 2 + 44));
  return wav;
}

if (require.main === module) {
  const { samples, maxVoices, count } = fixture(process.argv.includes('--stress'));
  const out = process.argv.slice(2).find(s => !s.startsWith('--')) || '/tmp/contact-front.wav';
  fs.writeFileSync(out, wave(samples));
  const db = x => (20 * Math.log10(x)).toFixed(2);
  const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
  const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
  console.log({ out, peakDbfs: db(peak), rmsDbfs: db(rms), maxVoices, count });
}

module.exports = { fixture, createMixer };
