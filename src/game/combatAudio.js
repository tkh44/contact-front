// Combat audio uses the same generated PCM on the web, in the disk build and
// in scripts/render_audio.cjs. No fetched samples or continuously running loops.
import { getTerrainTypeAt, INITIAL_BUILDINGS } from './mapData.js';

export const SOUND_RATE = 32000;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const TAU = Math.PI * 2;
const durations = {
  rifle: .54, mg: .49, autocannon: .78, cannon: 1.46, rocket: .95,
  heavy: 2.14, medium: 1.65, collapse: 2.31, steel: .38, grit: .19, smoke: .72,
  motor: .58, track: .098, tyre: .18, boot: .16, breeze: 3.7,
  select: .061, order: .108, alert: .22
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
  if (['rifle', 'mg', 'autocannon', 'cannon', 'rocket'].includes(kind)) {
    const scale = { rifle: 1, mg: 1.14, autocannon: 1.8, cannon: 3.5, rocket: 2.4 }[kind];
    // Blast front, gas venting, chest pressure, breech and reflected wash.
    layer(0, .97, 1150 / scale, 10400 / scale, .004 * scale, .00012);
    layer(.001, .57, 200 / scale, 2150 / scale, .021 * scale);
    if (kind === 'rifle' || kind === 'mg') layer(.0009, .74, 2820, 12300, .007);
    if (kind === 'autocannon') {
      // The short metal return is part of the mechanism, distinct from the
      // boom of a large-calibre main gun.
      ring(.018, .29, 375, .014);
      layer(.022, .42, 610, 3250, .018);
    }
    layer(.002, .58, 66 / scale, 420 / scale, .04 * scale);
    ring(.002, .63, 190 / scale, .019 * scale);
    layer(.043, .11, 1340, 4850, .009);
    layer(.034, .24, 140 / scale, 1120 / scale, .104 * scale, .011);
    if (kind === 'rocket') {
      layer(.049, .56, 310, 2400, .22, .079);
      layer(.075, .41, 90, 520, .29, .115);
    }
    for (const delay of [.041, .078, .124, .183]) {
      const offset = Math.floor((delay + rand() * .016) * SOUND_RATE);
      const level = .22 * Math.exp(-delay * 6);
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
    // Loose stones and spall arrive after the pressure wave.
    for (let i = 0; i < (kind === 'collapse' ? 39 : 13); i++) {
      const t = .10 + rand() ** 1.45 * (kind === 'collapse' ? 1.44 : .62);
      layer(t, .06 + rand() * .11, 220, 1130 + rand() * 2600, .011 + rand() * .025);
    }
  } else if (kind === 'steel') {
    layer(0, 1, 590, 7100, .013);
    layer(.002, .59, 140, 880, .042);
    for (const f of [485, 817, 1331, 2316, 3261]) ring(rand() * .004, .17, f, .032 + rand() * .044);
  } else if (kind === 'grit') {
    layer(0, .86, 510, 4600, .012);
    layer(.011, .52, 185, 1460, .024);
    layer(.046, .24, 820, 4100, .016);
  } else if (kind === 'smoke') {
    layer(0, 1, 120, 810, .029);
    layer(.041, .25, 1250, 4600, .19, .044);
  } else if (kind === 'motor') {
    layer(0, .7, 38, 145, 1.2);
    layer(0, .38, 110, 510, 1.1);
    // Uneven exhaust pressure strokes. The irregular interval and load-dependent
    // playback speed prevent a stable oscillator tone when a convoy moves.
    for (let t = 0; t < .58; t += .016 + .005 * rand()) {
      ring(t, .48 + rand() * .4, 95, .006);
      layer(t, .34, 195, 990, .004);
    }
  } else if (kind === 'track' || kind === 'tyre' || kind === 'boot') {
    layer(0, .86, 73, kind === 'track' ? 560 : 314, .031, .004);
    layer(.013, .41, 440, 2450, .023, .006);
    if (kind === 'track') {
      ring(.002, .45, 613, .024);
      layer(.028, .5, 830, 4600, .012);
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
  const bed = kind === 'motor' || kind === 'breeze';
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
    this._lastPlayed = new Map();
    this._windAt = 0;
    this._windSide = 1;
    this.setListener(0, 60, 95, 0);
    this._unlockHandler = () => this.unlock();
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
    const pan = clamp(right / Math.max(25, this.listenerHeight * .66), -.88, .88);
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
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of this._active) {
      voice.gain.gain.setTargetAtTime(0, now, .008);
      voice.source.stop(now + .034);
    }
    this._active.clear();
    this._movement.clear();
    this._lastPlayed.clear();
    this._windAt = 0;
  }

  _play(kind, level, pan, delay = 0, rate = 1, distant = false, priority = false) {
    if (!(level > .001) || this._active.size >= (priority ? 36 : 28)) return;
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
    gain.gain.value = level * .85 / (1 + crowd * .095);
    source.connect(gain);
    const panner = ctx.createStereoPanner?.();
    if (panner) {
      panner.pan.value = pan;
      gain.connect(panner);
      panner.connect(this.compressor);
    } else gain.connect(this.compressor);
    const voice = { source, gain };
    this._active.add(voice);
    source.onended = () => this._active.delete(voice);
    source.start(ctx.currentTime + delay);
  }

  _report(kind, pos, level, range, count = 1, interval = 0, delay = 0) {
    const { dist, pan, volume } = this._space(pos, range);
    const gap = kind === 'cannon' || kind === 'heavy' ? .15 : count > 1 ? .093 : .063;
    if (volume < .006 || !this._allow(kind, gap)) return;
    const distant = dist > 125;
    const arrival = delay + Math.min(.24, dist / 1300);
    const heavy = ['heavy', 'medium', 'collapse', 'cannon'].includes(kind);
    const rate = .945 + Math.random() * .11;
    for (let i = 0; i < count; i++) {
      const when = arrival + i * interval * (.94 + Math.random() * .12);
      this._play(kind, level * volume * (i ? .84 : 1), pan, when,
        rate * (.97 + Math.random() * .06), distant, heavy);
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
    if (weapon === 'cannon') this._report('cannon', pos, .83, 620);
    else if (weapon === 'autocannon') this._report('autocannon', pos, .53, 480, 3, .095);
    else if (weapon === 'mg') this._report('mg', pos, .42, 388, 2, .081);
    else this._report('rifle', pos, .39, 345, 2, .138);
  }

  playExplosion(pos, caliber = 'heavy') {
    if (caliber === 'building') this._report('collapse', pos, .81, 565, 1, 0, .16);
    else if (caliber === 'heavy') this._report('heavy', pos, .94, 725, 1, 0, .054);
    else this._report('medium', pos, .68, 490, 1, 0, .048);
  }

  playAtgmLaunch(pos) { this._report('rocket', pos, .58, 460); }

  playRicochet(pos, era = false) {
    this._report('steel', pos, era ? .46 : .32, 330, 1, 0, .045);
    if (era) this.playExplosion(pos, 'medium');
  }

  playSmokePop(pos) { this._report('smoke', pos, .25, 230); }

  playRadioClick(kind = 'order') {
    if (!this._allow('radio', .055)) return;
    const cue = kind === 'select' || kind === 'order' ? kind : 'alert';
    this._play(cue, cue === 'select' ? .095 : .14, 0, 0, .96 + Math.random() * .08, false, true);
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
        case 'EXPLOSION':
          this.playExplosion(pos, ev.caliberMm >= 110 || ev.radius >= 11 ? 'heavy' : 'medium');
          break;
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
            const target = { x: ev.toX, z: ev.toZ };
            const surface = getTerrainTypeAt(target.x, target.z);
            const impact = surface === 'bridge' ? 'steel' : 'grit';
            const travel = Math.hypot(pos.x - target.x, pos.z - target.z) / 890;
            this._report(impact, target, ev.caliberMm === 30 ? .24 : .16, 154, 1, 0, travel);
          }
          break;
        }
        case 'OFFMAP_INCOMING':
        case 'OFFMAP_CALLED':
        case 'VL_CAPTURED': this.playRadioClick('alert'); break;
      }
    }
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
      this._play('breeze', .027, this._windSide * .39, 0, .91 + Math.random() * .14);
      this._windAt = now + 1.76 + Math.random() * .31;
    }
    const candidates = [];
    for (const unit of units || []) {
      if (!unit?.alive || unit.destroyed || unit.category === 'support' ||
          unit.garrisonBuildingId || unit.garrisonedBuildingId || !(unit.speed > .22)) continue;
      const spotted = faction === 'orelia' ? unit.spottedByOrelia : unit.spottedBySeveria;
      if (unit.faction !== faction && !spotted) continue;
      const { pan, volume } = this._space(unit, unit.isVehicle ? 141 : 78);
      if (volume < .02) continue;
      const priority = volume * (this._movement.has(unit.id) ? 1.18 : 1);
      candidates.push({ unit, pan, volume, priority });
    }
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
        const load = Math.min(1, speed / (wheeled ? 13 : 9) + Math.max(0, speed - voice.speed) * .27);
        const pitch = (wheeled ? .92 : .73) + load * .46 + Math.random() * .054;
        this._play('motor', volume * (.095 + .069 * load), pan, 0, pitch);
        voice.engineAt = now + .25 / pitch;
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
    this._disposed = true;
    this._detach();
    this._buffers.clear();
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null;
  }
}
