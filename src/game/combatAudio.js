// Combat audio uses the same generated PCM on the web, in the disk build and
// in scripts/render_audio.cjs. No fetched samples or continuously running loops.
import { getTerrainTypeAt, getRiverZCenter, INITIAL_BUILDINGS } from './mapData.js';
import { isAxle, isOrchard } from './scenario.js';
import { subscribeRadioChatter } from './radioChatter.js';

export const SOUND_RATE = 32000;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const TAU = Math.PI * 2;
const valleyReports = new Set(['heavy', 'collapse', 'cannon', 'fieldgun']);
const impactPoint = ev => ({
  x: ev.toX ?? ev.targetX ?? ev.x ?? ev.fromX ?? 0,
  z: ev.toZ ?? ev.targetZ ?? ev.z ?? ev.fromZ ?? 0
});
const durations = {
  tube: .93, fieldgun: 1.35, rifle: .65, mg: .43, autocannon: .78, cannon: 1.62, rocket: .95, crack: .143,
  heavy: 2.14, medium: 1.65, collapse: 2.31, steel: .38, grit: .19, smoke: .72,
  motor: .67, diesel: .73, coast: .59, track: .14, tyre: .21, boot: .16,
  breeze: 3.7, river: 4.1, orchard: 3.7, lark: 1.35,
  whistle: .82, firecrackle: 2.6, armor_pen: .72, valley_echo: 1.85,
  select: .061, order: .108, alert: .22, radio_squelch: .26
};

// Each layer is either a band of noise, or a damped mechanical resonance.
// Cutoffs, attack and decay are in Hz and seconds. Reflections are delayed
// copies of the original impulse, which keeps them coherent with the report.
export function synthesizeSound(kind, variation = 0, distant = false) {
  const n = Math.ceil(durations[kind] * SOUND_RATE);
  const pcm = new Float32Array(n);
  let seed = 0x120f2c + variation * 131 + kind.charCodeAt(0);
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pole = hz => 1 - Math.exp(-TAU * hz / SOUND_RATE);
  const layer = (start, level, low, high, decay, attack = .0004) => {
    const a = pole(low), b = pole(high);
    const drive = level * Math.sqrt(SOUND_RATE / (high - low));
    const fall = Math.exp(-1 / (decay * SOUND_RATE));
    const end = Math.min(n, Math.ceil((start + 7 * decay) * SOUND_RATE));
    const begin = Math.floor(start * SOUND_RATE);
    let lo = 0, hi = 0, body = 0, env = drive;
    for (let i = begin; i < end; i++) {
      const white = rand() * 2 - 1;
      hi += (white - hi) * b;
      lo += (white - lo) * a;
      body += ((hi - lo) - body) * b;
      pcm[i] += body * env * Math.min(1, (i - begin) / (attack * SOUND_RATE));
      env *= fall;
    }
  };
  function ring(start, level, frequency, decay) {
    const begin = Math.floor(start * SOUND_RATE);
    const end = Math.min(n, Math.ceil((start + 7 * decay) * SOUND_RATE));
    const w = TAU * frequency * (0.97 + rand() * .06) / SOUND_RATE;
    const fall = Math.exp(-1 / (decay * SOUND_RATE));
    for (let i = begin; i < end; i++) {
      pcm[i] += Math.sin((i - begin) * w) * level;
      level *= fall;
    }
  }
  // Excite a short resonant body or a falling pressure wave. Integrating
  // the frequency keeps the phase continuous across fast pitch changes.
  function sweep(start, level, hz, endHz, length, attack = .001, flutter = 0) {
    const first = Math.floor(start * SOUND_RATE);
    const size = Math.ceil(length * SOUND_RATE);
    const a = Math.max(.0001, attack / length);
    let phase = 0;
    for (let i = 0; i < size && first+i < n; i++) {
      const t = i / size;
      const freq = endHz + (hz - endHz) * (1-t)**3 + flutter * Math.sin(20*t);
      phase += TAU * freq / SOUND_RATE;
      pcm[first+i] += level * Math.sin(phase) * Math.min(1,t/a) * (1-t)**2;
    }
  }
  if (kind === 'whistle') {
    // Unlike a muzzle sweep, the falling tone swells as the shell approaches.
    layer(0, .31, 600, 2800, 1.6, .65);
    layer(.43, .23, 600, 1650, .52, .29);
    let phase = 0;
    const shear = 9 + rand() * 4;
    for (let i = 0; i < n; i++) {
      const t = i / SOUND_RATE, u = i / (n - 1);
      const flutter = 17 * Math.sin(TAU * shear * t) + 6 * Math.sin(TAU * 27 * t);
      phase += TAU * (1520 - 1110 * u + flutter) / SOUND_RATE;
      pcm[i] += .26 * Math.sin(phase) * Math.min(1, u * 6, (1 - u) * 12) * (.34 + u);
    }
  } else if (kind === 'firecrackle') {
    layer(0, .42, 68, 290, 9);
    layer(0, .17, 320, 1150, 8);
    for (let t = .03; t < durations[kind]; t += .07 + rand() * .24) {
      layer(t, .23, 320, 1150, .12 + rand() * .14, .043);
      // A pocket of fuel catches, followed by smaller, irregular ticks.
      const pops = 2 + Math.floor(rand() * 6);
      for (let j = 0; j < pops; j++) {
        const at = t + rand() ** 2 * .15;
        layer(at, .28 + rand() * .57, 1800, 7400, .002 + rand() * .009, .0001);
        if (!j) ring(at, .18, 1900 + rand() * 2600, .009);
      }
    }
  } else if (kind === 'armor_pen') {
    layer(0, 1.24, 95, 680, .052, .00015);
    sweep(.001, .74, 482, 95, .083);
    for (const f of [740, 1290, 2180, 3420]) ring(.002 + rand() * .004, .32, f, .08 + rand() * .09);
    for (let i = 0; i < 17; i++) {
      const t = .003 + rand() ** 2 * .136;
      layer(t, .56 * (1 - t * 5), 2400, 9200, .004 + rand() * .016, .0001);
    }
  } else if (kind === 'valley_echo') {
    layer(0, .84, 42, 340, .46, .035);
    layer(.024, .38, 48, 150, .63, .13);
    for (const delay of [.16, .37, .64, .98]) {
      const level = .78 * Math.exp(-delay * 1.25);
      layer(delay, level, 78, 340, .13, .009);
      layer(delay + .028, level, 42, 195, .29, .055);
    }
  } else if (kind === 'radio_squelch') {
    layer(0, .86, 480, 4150, .004);
    ring(.001, .28, 875, .006);
    layer(.005, .23, 780, 2850, .31, .006);
    const pip = Math.round(.018 * SOUND_RATE);
    for (let i = 0; i < pip; i++) {
      pcm[.032 * SOUND_RATE + i] += .13 * Math.sin(TAU * 1180 * i / SOUND_RATE) * Math.sin(Math.PI * i / pip);
    }
    for (let i = 0; i < n; i++) pcm[i] *= clamp((.212 - i / SOUND_RATE) / .012, 0, 1);
    layer(.217, .67, 495, 3280, .005);
    ring(.218, .21, 625, .006);
  } else if (kind === 'crack') {
    // A nearly instantaneous pressure reversal followed by the passing wake.
    layer(0, .98, 1460, 13200, .002, .00008);
    layer(.0018, .63, 380, 4100, .005);
    layer(.002, .30, 1150, 7600, .021, .003);
    layer(.009, .27, 240, 980, .029, .006);
    sweep(.001, .35, 2500, 555, .054, .001, 90);
  } else if (['tube','fieldgun','rifle', 'mg', 'autocannon', 'cannon', 'rocket'].includes(kind)) {
    if (kind === 'rifle') {
      // Dry leading snap, expanding gas, extractor, then closure of the bolt.
      layer(0, 1.22, 2450, 12300, .0035, .00008);
      layer(.0009, .75, 620, 5800, .01);
      layer(.0014, .72, 104, 987, .029);
      sweep(.001, .69, 390, 106, .081);
      layer(.021, .24, 1800, 6500, .003);
      layer(.053, .29, 835, 4550, .004);
      ring(.053, .12, 1510, .006);
      layer(.025, .23, 113, 1090, .104, .009);
    } else if (kind === 'mg') {
      // Belt clatter, a hollow receiver and a fast return spring. Keep the
      // low tail short to leave space for the next round of a long burst.
      layer(0, 1.02, 960, 10500, .005, .00009);
      layer(.0008, .83, 240, 2300, .014);
      layer(.002, .81, 78, 412, .023);
      sweep(.001, .58, 238, 91, .074);
      ring(.003, .26, 490, .012);
      layer(.018, .26, 1090, 6700, .006);
      ring(.021, .14, 1940, .009);
      layer(.043, .44, 640, 3820, .005);
      layer(.033, .19, 125, 761, .076, .012);
    } else if (kind === 'tube') {
      // Short hollow launch, then the footplate rings. The shell's impact
      // is timed independently by the simulation, including at half speed.
      layer(0, .75, 650, 5400, .005);
      sweep(.001, 1.12, 282, 74, .134, .002);
      ring(.007, .65, 135, .048);
      layer(.006, .92, 70, 470, .076, .004);
      ring(.03, .27, 659, .068);
      layer(.048, .3, 135, 1050, .133, .014);
    } else if (kind === 'fieldgun') {
      layer(0, 1.24, 520, 8900, .014);
      layer(.002, 1, 67, 823, .062);
      sweep(.003, 1.03, 191, 47, .201, .001);
      layer(.042, .48, 50, 420, .23, .013);
      ring(.15, .21, 353, .05);
      layer(.231, .34, 490, 2500, .024);
    } else if (kind === 'cannon') {
      // A flat muzzle slap and pressure kick. The later hydraulic pull and
      // breech clunk belong to the shooter, loose earth belongs to the hit.
      layer(0, 1.13, 560, 8850, .011, .00008);
      layer(.001, .83, 140, 1360, .039);
      sweep(.002, .95, 164, 39, .235, .003);
      layer(.006, .95, 38, 203, .092);
      layer(.052, .35, 60, 774, .27, .023);
      layer(.097, .19, 380, 2100, .099, .046);
      layer(.265, .32, 108, 650, .029);
      ring(.271, .23, 222, .033);
      layer(.294, .24, 850, 2930, .014);
    } else if (kind === 'autocannon') {
      layer(0, 1, 635, 5770, .007, .00012);
      layer(.002, .63, 97, 1190, .036);
      sweep(.002, .67, 257, 81, .115);
      ring(.018, .29, 375, .014);
      layer(.022, .42, 610, 3250, .018);
      layer(.032, .22, 93, 643, .14, .011);
    } else {
      layer(0, .91, 328, 4760, .008);
      layer(.001, .58, 81, 889, .052);
      layer(.049, .56, 310, 2400, .22, .079);
      layer(.075, .41, 90, 520, .29, .115);
    }
    // Scatter the first reflections. A short, non-periodic cluster reads
    // as a single outdoor report without duplicating the weapon's cadence.
    for (const delay of [.034, .061, .094, .153, .228]) {
      const offset = Math.floor((delay + rand() * .015) * SOUND_RATE);
      const level = (.16 + rand() * .105) * Math.exp(-delay * 6);
      for (let i = Math.min(n - 1, offset + SOUND_RATE * .17); i > offset; i--) {
        pcm[i] += level * pcm[i - offset];
      }
    }
  } else if (['heavy', 'medium', 'collapse'].includes(kind)) {
    const scale = kind === 'medium' ? .76 : 1;
    layer(0, .87, 270, 6100, .016);
    layer(.003, .78, 85, 830, .085);
    layer(.006, 1.04, 27, 130 / scale, .26 * scale, .018);
    ring(.007, .49, 54 / scale, .084);
    layer(.105, .37, 51, 330, .42 * scale, .12);
    layer(.04 + rand() * .03, .33, 210, 1870, .12, .008);
    layer(.09 + rand() * .12, .32, 56, 211, .17, .013);
    // Loose stones and spall arrive after the pressure wave.
    for (let i = 0; i < (kind === 'collapse' ? 39 : 13); i++) {
      const t = .10 + rand() ** 1.45 * (kind === 'collapse' ? 1.44 : .62);
      layer(t, .06 + rand() * .11, 220, 1130 + rand() * 2600, .011 + rand() * .025);
    }
  } else if (kind === 'steel') {
    layer(0, 1, 590, 7100, .013);
    layer(.002, .59, 140, 880, .042);
    for (const f of [485, 817, 1331, 2316, 3261]) ring(rand() * .004, .17, f, .032 + rand() * .044);
    sweep(.009, .47, 2150, 690, .11, .003, 36);
  } else if (kind === 'grit') {
    layer(0, .86, 510, 4600, .012);
    layer(.011, .52, 185, 1460, .024);
    layer(.046, .24, 820, 4100, .016);
  } else if (kind === 'smoke') {
    layer(0, 1, 120, 810, .029);
    layer(.041, .25, 1250, 4600, .19, .044);
  } else if (kind === 'motor' || kind === 'diesel') {
    const heavy = kind === 'diesel';
    layer(0, .50, heavy ? 38 : 83, heavy ? 126 : 246, 1.75);
    layer(0, .29, 156, heavy ? 582 : 987, 1.65);
    // Cylinders repeat their own timing and amplitude patterns, with a
    // little crankshaft jitter shared by the upper and lower harmonics.
    const strokes = heavy ? [1,.65,.8,.69,1,.75,.92,.61] : [1,.7,.87,.9,.64,.75];
    const period = heavy ? .0182 : .0128;
    for (let i = 0, t = 0; t < durations[kind]; i++, t += period * (.97 + .06 * rand())) {
      const power = strokes[i % strokes.length];
      ring(t, power * .67, heavy ? 91 : 163, .006);
      ring(t, power * .24, heavy ? 221 : 354, .003);
      layer(t, power * .48, 158, heavy ? 775 : 1490, .004);
    }
  } else if (kind === 'coast') {
    layer(0, .47, 59, 414, .165, .012);
    layer(.018, .32, 702, 2940, .086, .041);
    for (let t = .009; t < .49; t += .017 + t*.026) {
      ring(t, .63 * (1-t), 156 - t*172, .006);
      layer(t, .31 * (1-t), 112, 1280, .005);
    }
  } else if (kind === 'track' || kind === 'tyre' || kind === 'boot') {
    layer(0, .86, 73, kind === 'track' ? 560 : 314, .031, .004);
    layer(.013, .41, 440, 2450, .023, .006);
    if (kind === 'track') {
      ring(.002, .45, 613, .024);
      layer(.028, .5, 830, 4600, .012);
      layer(.047, .39, 154, 1078, .011);
      ring(.053, .21, 781, .018);
    } else if (kind === 'tyre') {
      layer(.012, .56, 368, 4130, .079, .032);
    }
  } else if (kind === 'river') {
    layer(0, .44, 105, 807, 9);
    layer(0, .21, 840, 5270, 9);
    for (let i = 0; i < 32; i++) {
      const t = rand() * 3.8;
      layer(t, .17, 503, 1340 + 2360 * rand(), .065 + .18 * rand(), .024);
      ring(t, .072, 440 + rand()*842, .013);
    }
  } else if (kind === 'orchard') {
    layer(0, .43, 131, 716, 8);
    for (let i = 0; i < 5; i++) {
      const gust = rand() * 3.2;
      layer(gust, .33, 867, 4960, .56, .16);
      for (let j = 0; j < 12; j++) layer(gust + rand()*.76, .17, 1620, 5400, .029, .009);
    }
  } else if (kind === 'lark') {
    let t = .035;
    for (let i = 0; i < 5 + variation; i++) {
      const hz = 2300 + rand()*1020;
      const length = .067 + rand()*.067;
      sweep(t, .38, hz*.7, hz, length, .026, 100);
      sweep(t, .065, hz*1.4, hz*2, length, .021, 200);
      t += length + rand()*.048;
    }
  } else if (kind === 'breeze') {
    layer(0, .57, 74, 376, 8);
    layer(.34, .13, 650, 2900, 5, .8);
    // Broad, directionless low wash behind the wind. Individual distant
    // gunshots only come from real combat events.
    layer(.4 + rand(), .46, 42, 144, .59, .28);
  } else {
    // A dry switch closure with a short radio gate, without a confirmation beep.
    layer(0, .82, 485, 2990, .006);
    ring(.001, .26, 754, .008);
    if (kind !== 'select') {
      layer(.004, .21, 985, 3360, .032);
      layer(kind === 'alert' ? .115 : .051, .55, 410, 2040, .008);
    }
  }
  if (distant && valleyReports.has(kind)) {
    layer(.09, .23, 42, 295, .43, .07);
    layer(.35, .14, 54, 215, .37, .105);
  }
  const bed = ['motor', 'diesel', 'breeze', 'orchard', 'river', 'firecrackle'].includes(kind);
  const fade = bed ? n * .43 : SOUND_RATE * .012;
  // Air absorption has a steeper effect on cracks than on distant rumble.
  const air = pole(distant ? 850 : 14000);
  let filtered = 0, airTail = 0, peak = .001, dc = 0;
  for (let i = 0; i < n; i++) {
    filtered += (pcm[i] - filtered) * air;
    airTail += (filtered - airTail) * (distant ? air : 1);
    dc += (airTail - dc) * .003;
    pcm[i] = (airTail - dc) * Math.min(1, (n - 1 - i) / fade, bed ? i / fade : 1);
    peak = Math.max(peak, Math.abs(pcm[i]));
  }
  for (let i = 0; i < n; i++) pcm[i] = Math.tanh(pcm[i] * 1.52 / peak);
  return pcm;
}

export class CombatAudio {
  constructor(opts = {}) {
    this.muted = Boolean(opts.muted);
    this.masterVolume = clamp(Number.isFinite(opts.volume) ? opts.volume : .8, 0, 1);
    this.ctx = null;
    this._disposed = false;
    this._running = false;
    this._buffers = new Map();
    this._active = new Set();
    this._movement = new Map();
    this._wreckMap = new Map();
    this._fireAt = 0;
    this._fireId = null;
    this._detachRadio = null;
    this._lastPlayed = new Map();
    this._windAt = 0;
    this._windSide = 1;
    this._birdAt = 0;
    this._quietAt = 0;
    this.setListener(0, 60, 95, 0);
    this._unlockHandler = () => this.unlock();
    if (opts.radioChatter !== false) this.attachRadioChatter(subscribeRadioChatter);
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this._unlockHandler, { passive: true });
      window.addEventListener('keydown', this._unlockHandler, { passive: true });
    }
  }

  _detach() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', this._unlockHandler);
    window.removeEventListener('keydown', this._unlockHandler);
  }

  unlock() {
    if (this._disposed || typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      try {
        this.ctx = new AudioContext();
      } catch {
        return false;
      }
      const ctx = this.ctx;
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -11;
      this.compressor.knee.value = 8;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = .003;
      this.compressor.release.value = .17;
      this.fieldGain = ctx.createGain();
      this.fieldGain.connect(this.compressor);
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.ctx.state === 'running') this._detach();
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this._silence();
    if (this.ctx) this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, this.ctx.currentTime, .012);
    return this.muted;
  }

  toggleMute() { return this.setMuted(!this.muted); }
  isMuted() { return this.muted; }

  setVolume(volume) {
    this.masterVolume = clamp(Number(volume) || 0, 0, 1);
    if (this.ctx && !this.muted) this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, .02);
  }

  setListener(x, z, height = 95, yaw) {
    if (Number.isFinite(x)) this.listenerX = x;
    if (Number.isFinite(z)) this.listenerZ = z;
    if (Number.isFinite(height)) this.listenerHeight = Math.max(20, height);
    if (Number.isFinite(yaw)) this.listenerYaw = yaw;
  }

  _space(pos, range) {
    if (!pos) return { dist: 0, pan: 0, volume: 1 };
    const dx = pos.x - this.listenerX, dz = pos.z - this.listenerZ;
    const right = dx * Math.cos(this.listenerYaw) - dz * Math.sin(this.listenerYaw);
    const dist = Math.hypot(dx, dz, this.listenerHeight * .36);
    const pan = clamp(right / Math.max(25, this.listenerHeight * .66), -.90, .90);
    return { dist, pan, volume: Math.max(0, 1 - dist / range) ** 1.65 };
  }

  _allow(category, gap) {
    if (!this.ctx || this.muted || this._disposed || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (now - (this._lastPlayed.get(category) ?? -Infinity) < gap) return false;
    this._lastPlayed.set(category, now);
    return true;
  }

  _silence() {
    const now = this.ctx?.currentTime;
    // Pause also cancels reports and reflections scheduled in the future.
    for (const voice of this._active) voice.source.stop(now);
    this._active.clear();
    this._stopFire();
    this._movement.clear();
    this._lastPlayed.clear();
    this._windAt = this._birdAt = this._quietAt = 0;
    if (!this.ctx) return;
    this.fieldGain.gain.cancelScheduledValues(now);
    this.fieldGain.gain.setTargetAtTime(1, now, .012);
  }

  _play(kind, level, pan, delay = 0, rate = 1, distant = false, priority = false, endPan = pan) {
    const radio = kind === 'select' || kind === 'order' || kind === 'alert' || kind === 'radio_squelch';
    // Preserve four slots for commands and warning signals even under a barrage.
    if (!(level > .001) || this._active.size >= (radio ? 36 : priority ? 32 : 28)) return;
    const ctx = this.ctx;
    const variant = Math.floor(Math.random() * 3);
    const key = kind + variant + (distant ? 'far' : 'near');
    if (!this._buffers.has(key)) {
      const samples = synthesizeSound(kind, variant, distant);
      const buffer = ctx.createBuffer(1, samples.length, SOUND_RATE);
      buffer.getChannelData(0).set(samples);
      this._buffers.set(key, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = this._buffers.get(key);
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    // Leave space for transients as a fight builds. The independent master
    // compressor catches coincident peaks without ducking a quiet deployment.
    const crowd = Math.max(0, this._active.size - 5);
    gain.gain.value = level * .85 / (radio ? 1 : 1 + crowd * .095);
    source.connect(gain);
    const panner = ctx.createStereoPanner?.();
    const output = radio ? this.compressor : this.fieldGain;
    const start = ctx.currentTime + delay;
    if (panner) {
      panner.pan.value = pan;
      if (endPan !== pan) {
        panner.pan.setValueAtTime(pan, start);
        panner.pan.linearRampToValueAtTime(endPan, start + .048 / rate);
      }
      gain.connect(panner);
      panner.connect(output);
    } else gain.connect(output);
    const voice = { kind, source, gain };
    this._active.add(voice);
    source.onended = () => this._active.delete(voice);
    source.start(start);
  }

  _report(kind, pos, level, range, count = 1, interval = 0, delay = 0) {
    const { dist, pan, volume } = this._space(pos, range);
    const gap = kind === 'cannon' || kind === 'heavy' ? .15 : kind === 'mg' ? .21 : count > 1 ? .093 : .063;
    if (volume < .006 || !this._allow(kind, gap)) return;
    const distant = dist > 125;
    const arrival = delay + Math.min(.37, dist / 640);
    const heavy = ['heavy', 'medium', 'collapse', 'cannon'].includes(kind);
    const rate = .945 + Math.random() * .11;
    for (let i = 0; i < count; i++) {
      const when = arrival + i * interval * (.96 + Math.random() * .08);
      this._play(kind, level * volume * (i ? .84 : 1), pan, when,
        rate * (.97 + Math.random() * .06), distant, heavy);
    }
    if (valleyReports.has(kind) && dist > 85 && volume >= .04) {
      const opposite = clamp(-pan * .55 + (pan >= 0 ? -.18 : .18), -.85, .85);
      this._play('valley_echo', level * volume * .22, opposite,
        arrival + .24 + Math.min(.45, dist / 520), rate, true);
    }
    if (!pos || volume < .13 || level < .28) return;
    // Hard surfaces return a short, lateral reflection. Open fields decay
    // into the much quieter, diffuse tail already baked into each report.
    const wall = INITIAL_BUILDINGS.find(b =>
      Math.abs(b.x - pos.x) < b.width * .5 + 32 && Math.abs(b.z - pos.z) < b.depth * .5 + 32);
    const span = getTerrainTypeAt(pos.x, pos.z) === 'bridge';
    if (wall || span) {
      const bounce = wall ? this._space(wall, range).pan : -pan * .65;
      const path = wall ? Math.hypot(wall.x - pos.x, wall.z - pos.z) : 12;
      this._play(kind, level * volume * .19, bounce, arrival + .036 + path / 340, rate * .94, true);
    }
  }

  playGunfire(pos, weapon = 'rifle') {
    if (this.ctx) this._quietAt = this.ctx.currentTime + 4;
    if (weapon === 'cannon') this._report('cannon', pos, .89, 620);
    else if (weapon === 'autocannon') this._report('autocannon', pos, .53, 480, 3, .095);
    else if (weapon === 'mg') this._report('mg', pos, .38, 388, 3 + Math.floor(Math.random()*2), .072);
    else this._report('rifle', pos, .42, 345, 2, .13 + Math.random()*.086);
  }

  playExplosion(pos, caliber = 'heavy', flight = 0) {
    if (this.ctx) this._quietAt = this.ctx.currentTime + 5;
    if (caliber === 'building') this._report('collapse', pos, .81, 565, 1, 0, .16);
    else if (caliber === 'heavy') this._report('heavy', pos, .94, 725, 1, 0, .054 + flight);
    else this._report('medium', pos, .68, 490, 1, 0, .048);
  }

  playAtgmLaunch(pos) { this._report('rocket', pos, .58, 460); }

  playRicochet(pos, era = false) {
    this._report('steel', pos, era ? .46 : .32, 330, 1, 0, .045);
    if (era) this.playExplosion(pos, 'medium');
  }

  playSmokePop(pos) { this._report('smoke', pos, .25, 230); }

  playIncomingWhistle(pos) { this._report('whistle', pos, .24, 410); }

  playArmorPenetration(pos) { this._report('armor_pen', pos, .49, 395); }

  _duckField(level, duration) {
    const bus = this.fieldGain.gain;
    const now = this.ctx.currentTime;
    bus.cancelScheduledValues(now);
    bus.setTargetAtTime(level, now, .007);
    bus.setTargetAtTime(1, now + duration, .069);
  }

  playRadioChatter(tone = 'info') {
    if (!this._running || !this._allow('chatter', .35)) return;
    const urgent = tone === 'danger' || tone === 'urgent';
    if (urgent) this._duckField(.68, .18);
    this._play('radio_squelch', urgent ? .19 : .145, 0, 0, .98 + Math.random() * .04);
  }

  // Accept a subscriber that emits either a tone or a message with a tone.
  attachRadioChatter(subscribeFn) {
    this._detachRadio?.();
    if (this._disposed || typeof subscribeFn !== 'function') return;
    const unsubscribe = subscribeFn(message =>
      this.playRadioChatter(typeof message === 'string' ? message : message?.tone));
    const detach = () => {
      if (this._detachRadio !== detach) return;
      this._detachRadio = null;
      unsubscribe?.();
    };
    this._detachRadio = detach;
    return detach;
  }

  playRadioClick(kind = 'order') {
    const cue = kind === 'select' || kind === 'order' ? kind : 'alert';
    const urgent = cue === 'alert';
    if (!this._allow(urgent ? 'warning' : 'radio', urgent ? .23 : .055)) return;
    if (cue !== 'select') this._duckField(urgent ? .43 : .64, urgent ? .16 : .07);
    this._play(cue, urgent ? .235 : cue === 'order' ? .19 : .11, 0,
      cue === 'select' ? 0 : .012, .96 + Math.random() * .08, false, true);
  }

  _flyby(ev) {
    // Project the view center onto the finite shot, excluding muzzle and
    // impact. Never fabricate an incoming round from an off-screen extension.
    const dx = ev.toX - ev.fromX, dz = ev.toZ - ev.fromZ;
    const length = Math.hypot(dx,dz);
    if (!(length > 36)) return;
    const x = this.listenerX - ev.fromX, z = this.listenerZ - ev.fromZ;
    const along = (x*dx + z*dz) / length;
    if (along <= 14 || along >= length-8) return;
    const near = Math.abs(x*dz - z*dx) / length;
    const level = Math.max(0, 1-near/29) * clamp(1.2-this.listenerHeight/330, .12, 1);
    if (level < .085 || !this._allow('pass', .126)) return;
    const right = Math.cos(this.listenerYaw), forward = Math.sin(this.listenerYaw);
    const across = (dx*right - dz*forward) / length;
    const side = (across*along - (x*right-z*forward)) / 31;
    const pan = offset => clamp(side + across*offset,-.90,.90);
    this._play('crack', level * (ev.caliberMm === 30 ? .32 : .26), pan(-.66),
      along/890, .89 + Math.random()*.18, false, true, pan(.83));
  }

  consumeEvents(events) {
    if (!this.ctx || !this._running || this.muted || !events?.length || this._disposed) return;
    // A muzzle event and a tracer normally describe the same shot. The muzzle
    // knows the firing weapon (MG, RPG), the tracer supplies the impact point.
    const flashed = new Set(events.filter(e => e?.type === 'MUZZLE_FLASH').map(e => e.unitId));
    // The nearest report gets the first slot in its category. Never reorder
    // the simulation's event list, which is also consumed by the renderer.
    const distanceSq = e => ((e.fromX ?? e.x ?? 0) - this.listenerX) ** 2 +
                            ((e.fromZ ?? e.z ?? 0) - this.listenerZ) ** 2;
    const ordered = events.filter(Boolean).sort((a, b) => distanceSq(a) - distanceSq(b));
    for (const ev of ordered) {
      const pos = { x: ev.fromX ?? ev.x ?? 0, z: ev.fromZ ?? ev.z ?? 0 };
      switch (ev.type) {
        case 'CREW_FIRE':
          this._quietAt = this.ctx.currentTime + 4;
          if (ev.weapon === 'mortar') this._report('tube',pos,.68,460);
          else this._report('fieldgun',pos,.83,610);
          break;
        case 'EXPLOSION': {
          // The simulation resolves a tank round on the same tick. Separate
          // the impact by the flight time of its own tracer, even in a volley.
          const trace = ev.kind === 'tank_he' && events.find(e => e?.type === 'TRACER' &&
            e.caliberMm === 125 && e.toX === ev.x && e.toZ === ev.z);
          const flight = trace ? Math.hypot(ev.x-trace.fromX, ev.z-trace.fromZ) / 990 : 0;
          this.playExplosion(pos, ev.caliberMm >= 110 || ev.radius >= 11 ? 'heavy' : 'medium', flight);
          break;
        }
        case 'BUILDING_RUBBLED': this.playExplosion(pos, 'building'); break;
        case 'ERA_BLAST': this.playRicochet(pos, true); break;
        case 'RICOCHET': this.playRicochet(pos); break;
        case 'ATGM_LAUNCH': this.playAtgmLaunch(pos); break;
        case 'SMOKE_POP': this.playSmokePop(pos); break;
        case 'MUZZLE_FLASH':
        case 'TRACER':
        case 'GUNFIRE': {
          const weapon = String(ev.weaponKind ?? ev.weapon ?? '').toLowerCase();
          if (ev.type !== 'TRACER' || !flashed.has(ev.unitId)) {
            if (/thermobaric|atgm|rpg/.test(weapon)) this.playAtgmLaunch(pos);
            else if (/autocannon|30mm|ifv|btr/.test(weapon)) this.playGunfire(pos, 'autocannon');
            else if (/cannon|125|tank|shell/.test(weapon)) this.playGunfire(pos, 'cannon');
            else this.playGunfire(pos, weapon === 'mg' ? 'mg' : 'rifle');
          }
          if (ev.type === 'TRACER' && ev.caliberMm <= 30 && Number.isFinite(ev.toX) && Number.isFinite(ev.toZ)) {
            this._flyby(ev);
            const target = { x: ev.toX, z: ev.toZ };
            const surface = getTerrainTypeAt(target.x, target.z);
            const impact = surface === 'bridge' ? 'steel' : 'grit';
            const travel = Math.hypot(pos.x - target.x, pos.z - target.z) / 890;
            this._report(impact, target, ev.caliberMm === 30 ? .24 : .16, 154, 1, 0, travel);
          }
          break;
        }
        case 'OFFMAP_INCOMING':
        case 'INCOMING_SHELL':
        case 'MORTAR_INCOMING':
          this.playIncomingWhistle(impactPoint(ev));
          if (ev.type === 'OFFMAP_INCOMING') this.playRadioClick('alert');
          break;
        case 'ARMOR_PENETRATION':
        case 'PENETRATION':
        case 'VEHICLE_DESTROYED':
          this.playArmorPenetration(impactPoint(ev));
          break;
        case 'OFFMAP_CALLED':
        case 'VL_CAPTURED': this.playRadioClick('alert'); break;
      }
    }
  }

  resetWrecks() {
    this._wreckMap.clear();
    this._stopFire();
  }

  _stopFire() {
    if (this._fireId !== null && this.ctx) {
      const now = this.ctx.currentTime;
      for (const voice of this._active) {
        if (voice.kind !== 'firecrackle') continue;
        voice.gain.gain.setTargetAtTime(0, now, .008);
        voice.source.stop(now + .034);
      }
    }
    this._fireId = null;
    this._fireAt = 0;
  }

  _updateFire(now) {
    const zoom = clamp(1 - (this.listenerHeight - 145) / 70, 0, 1);
    let strongest = null, level = 0, pan = 0;
    for (const [id, wreck] of this._wreckMap) {
      const space = this._space(wreck, 95);
      if (!space.volume) continue;
      const age = clamp((now - wreck.firstSeenAt) / 240, 0, 1);
      const heat = 1 - .85 * age * age * (3 - 2 * age);
      const strength = .18 * space.volume * heat * zoom;
      if (strength >= .015 && strength > level) {
        strongest = id;
        level = strength;
        pan = space.pan;
      }
    }
    if (strongest !== this._fireId) this._stopFire();
    if (strongest === null || now < this._fireAt) return;
    const rate = .94 + Math.random() * .12;
    this._play('firecrackle', level, pan, 0, rate);
    this._fireId = strongest;
    this._fireAt = now + durations.firecrackle * .5 / rate;
  }

  updateMovement(units, faction, camera, isRunning) {
    if (camera) this.setListener(camera.x, camera.z, camera.height, camera.yaw);
    const ctx = this.ctx;
    if (!ctx || this._disposed) return;
    const running = isRunning && !this.muted && ctx.state === 'running';
    if (!running && this._running) this._silence();
    this._running = running;
    if (!running) return;

    const now = ctx.currentTime;
    if (now >= this._windAt) {
      this._windSide *= -1;
      const bank = 1 - Math.min(1, Math.abs(this.listenerZ - getRiverZCenter(this.listenerX)) / 126);
      const rate = .91 + Math.random() * .14;
      const side = this._windSide * .39;
      this._play('breeze', .029, side, 0, rate);
      if (isOrchard || isAxle) this._play('orchard', .027, -side, .05, rate * .93);
      else if (bank > 0) this._play('river', bank * .055, -side, .04, rate * .96);
      this._windAt = now + 1.81/rate;
    }
    if (isOrchard && now >= this._birdAt) {
      if (this._birdAt > 0 && now >= this._quietAt) {
        this._play('lark', .021, Math.random()*1.36 - .68, 0, .87 + Math.random()*.22);
      }
      this._birdAt = now + 3.8 + Math.random() * 6;
    }
    const candidates = [];
    const wrecks = new Map();
    for (const unit of units || []) {
      if (!unit) continue;
      const spotted = faction === 'orelia' ? unit.spottedByOrelia : unit.spottedBySeveria;
      if (unit.faction !== faction && !spotted) continue;
      if (unit.isVehicle && (unit.alive === false || unit.destroyed)) {
        const firstSeenAt = this._wreckMap.get(unit.id)?.firstSeenAt ?? now;
        wrecks.set(unit.id, { firstSeenAt, x: unit.x, z: unit.z });
        continue;
      }
      if (!unit.alive || unit.destroyed || unit.category === 'support' ||
          unit.garrisonBuildingId || unit.garrisonedBuildingId) continue;
      const { pan, volume } = this._space(unit, unit.isVehicle ? 196 : 105);
      if (volume < .02) continue;
      if (!(unit.speed > .22)) {
        if (unit.isVehicle && this._movement.get(unit.id)?.speed > .75) {
          this._play('coast', volume*.103, pan, 0, unit.mobility === 'wheeled' ? 1.24 : .83);
        }
        continue;
      }
      const priority = volume * (this._movement.has(unit.id) ? 1.18 : 1);
      candidates.push({ unit, pan, volume, priority });
    }
    this._wreckMap = wrecks;
    this._updateFire(now);
    candidates.sort((a, b) => b.priority - a.priority);
    let vehicles = 0, squads = 0;
    const current = new Map();
    for (const { unit, pan, volume } of candidates) {
      if (unit.isVehicle ? vehicles++ >= 2 : squads++ >= 2) continue;
      const voice = this._movement.get(unit.id) || { engineAt: now, stepAt: now + Math.random() * .06, speed: 0 };
      current.set(unit.id, voice);
      const wheeled = unit.mobility === 'wheeled';
      const speed = unit.speed;
      if (unit.isVehicle && now >= voice.engineAt) {
        const change = speed - voice.speed;
        const rpm = Math.min(1, speed / (wheeled ? 13 : 9));
        const load = clamp(rpm + change*.17, 0, 1);
        const pitch = .79 + .38*rpm + .12*load + Math.random()*.035;
        const kind = wheeled ? 'motor' : 'diesel';
        this._play(kind, volume * (.092 + .088 * load), pan, 0, pitch);
        if (change < -1.25) this._play('coast', volume*.072, pan, 0, wheeled ? 1.24 : .83);
        voice.engineAt = now + durations[kind] * .48 / pitch;
        voice.speed = speed;
      }
      if (now + .035 < voice.stepAt) continue;
      const delay = Math.max(0, voice.stepAt - now);
      const variation = .88 + Math.random() * .24;
      if (unit.isVehicle) {
        this._play(wheeled ? 'tyre' : 'track', volume * (wheeled ? .051 : .078), pan, delay, variation);
        voice.stepAt = now + delay + Math.max(.104, .68 / speed) * variation;
      } else {
        this._play('boot', volume * .118, pan, delay, variation);
        if (unit.aliveCount > 1) this._play('boot', volume * .065, pan, delay + .08 + Math.random() * .063, 1.13);
        voice.stepAt = now + delay + Math.min(.66, 1 / (1.1 + speed * .52)) * variation;
      }
    }
    this._movement = current;
  }

  dispose() {
    if (this._disposed) return;
    this._silence();
    this.resetWrecks();
    this._disposed = true;
    this._detachRadio?.();
    this._detach();
    this._buffers.clear();
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null;
  }
}
