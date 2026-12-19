// IRON CROSSING: SIVERSK BRIDGE — Pure WebAudio API Tactical Soundscape Synthesizer
// Zero external audio files required; unlocks automatically on first user gesture.

export class CombatAudio {
  constructor(opts = {}) {
    this.muted = Boolean(opts.muted);
    this.masterVolume = typeof opts.volume === 'number' ? opts.volume : 0.68;
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this._noiseBuffer = null;
    this._pinkBuffer = null;
    this._unlocked = false;
    this._disposed = false;

    // Camera / tactical listener world coordinates for stereo panning & distance rolloff
    this.listenerX = 0;
    this.listenerZ = 60;
    this.listenerHeight = 95;

    // Per-category polyphony throttle timestamps (ms) so intense firefights never clip
    this._lastPlayed = new Map();

    this._bindAutoUnlock();
  }

  _bindAutoUnlock() {
    if (typeof window === 'undefined') return;
    this._unlockHandler = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', this._unlockHandler, { passive: true });
    window.addEventListener('keydown', this._unlockHandler, { passive: true });
  }

  _ensureContext() {
    if (this._disposed || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._buildNoiseBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildNoiseBuffers() {
    const ctx = this.ctx;
    if (!ctx) return;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.2);

    // White noise buffer for sharp ballistic snaps, rocket motors & radio squelch
    const white = ctx.createBuffer(1, len, sr);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = white;

    // Pink/brown-weighted noise buffer for deep concussive artillery rumble & valley echo
    const pink = ctx.createBuffer(1, len, sr);
    const pData = pink.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + wn * 0.099046;
      b1 = 0.963 * b1 + wn * 0.2965164;
      b2 = 0.57 * b2 + wn * 1.0526913;
      pData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + wn * 0.1848) * 0.22));
    }
    this._pinkBuffer = pink;
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx.state === 'running' && !this._unlocked) {
      this._unlocked = true;
      if (this._unlockHandler && typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', this._unlockHandler);
        window.removeEventListener('keydown', this._unlockHandler);
        this._unlockHandler = null;
      }
    }
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.015
      );
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  isMuted() {
    return this.muted;
  }

  setVolume(volume) {
    this.masterVolume = Math.max(0, Math.min(1.5, Number(volume) || 0));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  setListener(x, z, cameraHeight = 95) {
    if (Number.isFinite(x)) this.listenerX = x;
    if (Number.isFinite(z)) this.listenerZ = z;
    if (Number.isFinite(cameraHeight)) this.listenerHeight = Math.max(20, cameraHeight);
  }

  _canPlay(category, minIntervalMs) {
    if (this.muted || this._disposed) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this._lastPlayed.get(category) || -Infinity;
    if (now - prev < minIntervalMs) return false;
    this._lastPlayed.set(category, now);
    return true;
  }

  // Creates a stereo-panned, distance-attenuated output node feeding the master compressor
  _createSpatialBus(worldPos, maxRange = 540, baseGain = 1.0) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    let dist = 0;
    let panVal = 0;

    if (worldPos && Number.isFinite(worldPos.x) && Number.isFinite(worldPos.z)) {
      const dx = worldPos.x - this.listenerX;
      const dz = worldPos.z - this.listenerZ;
      const planarDist = Math.hypot(dx, dz);
      dist = Math.hypot(planarDist, this.listenerHeight * 0.55);
      const panSpan = Math.max(55, this.listenerHeight * 1.15);
      panVal = Math.max(-0.82, Math.min(0.82, dx / panSpan));
    }

    const atten = worldPos ? Math.max(0.08, 1 - Math.min(0.92, Math.pow(dist / maxRange, 0.82))) : 1.0;
    out.gain.value = baseGain * atten;

    if (typeof ctx.createStereoPanner === 'function' && Math.abs(panVal) > 0.02) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = panVal;
      out.connect(panner);
      panner.connect(this.compressor);
    } else {
      out.connect(this.compressor);
    }

    return { bus: out, dist };
  }

  // 120mm Mortar / 125mm Tank Shell / Building Collapse Explosion:
  // Deep sub-bass chest punch + waveshaped transient crack + filtered roar + Siversk valley echo
  playExplosion(worldPos = null, caliber = 'heavy') {
    if (!this._canPlay(`exp_${caliber}`, caliber === 'heavy' ? 42 : 32)) return;
    const ctx = this._ensureContext();
    if (!ctx || !this._pinkBuffer || !this._noiseBuffer) return;

    const now = ctx.currentTime;
    const scale = caliber === 'building' ? 1.25 : caliber === 'heavy' ? 1.0 : 0.72;
    const { bus, dist } = this._createSpatialBus(worldPos, 720, 0.92 * scale);

    // Speed-of-sound micro-delay for distant valley blasts (adds huge scale without feeling laggy)
    const t0 = now + Math.min(0.11, dist / 2400);

    // 1. Sub-bass concussive sine sweep (96 Hz -> 24 Hz)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(98 / Math.sqrt(scale), t0);
    subOsc.frequency.exponentialRampToValueAtTime(24, t0 + 0.52 * scale);
    subGain.gain.setValueAtTime(0.001, t0);
    subGain.gain.linearRampToValueAtTime(0.95, t0 + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.62 * scale);
    subOsc.connect(subGain);
    subGain.connect(bus);
    subOsc.start(t0);
    subOsc.stop(t0 + 0.66 * scale);

    // 2. Mid-low body punch (185 Hz -> 38 Hz triangle)
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(185, t0);
    punchOsc.frequency.exponentialRampToValueAtTime(36, t0 + 0.24 * scale);
    punchGain.gain.setValueAtTime(0.65, t0);
    punchGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26 * scale);
    punchOsc.connect(punchGain);
    punchGain.connect(bus);
    punchOsc.start(t0);
    punchOsc.stop(t0 + 0.28 * scale);

    // 3. Sharp high-energy detonation crack (bandpass white noise burst)
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this._noiseBuffer;
    crackSrc.playbackRate.value = 0.9 + Math.random() * 0.25;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(Math.max(650, 1650 - dist * 1.4), t0);
    crackFilter.Q.value = 0.75;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.85, t0);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(bus);
    crackSrc.start(t0, Math.random() * 0.6, 0.14);

    // 4. Rolling low-passed explosion roar & masonry rumble
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = this._pinkBuffer;
    roarSrc.playbackRate.value = caliber === 'building' ? 0.62 : 0.78 + Math.random() * 0.16;
    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'lowpass';
    roarFilter.frequency.setValueAtTime(920, t0);
    roarFilter.frequency.exponentialRampToValueAtTime(135, t0 + 1.35 * scale);
    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.01, t0);
    roarGain.gain.linearRampToValueAtTime(0.76, t0 + 0.03);
    roarGain.gain.exponentialRampToValueAtTime(0.001, t0 + 1.45 * scale);
    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(bus);
    roarSrc.start(t0, Math.random() * 0.4, 1.55 * scale);

    // 5. Distant Siversk River valley slapback echo
    const echoDelay = t0 + 0.24 + Math.random() * 0.05;
    const echoSrc = ctx.createBufferSource();
    echoSrc.buffer = this._pinkBuffer;
    echoSrc.playbackRate.value = 0.65;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(340, echoDelay);
    echoFilter.frequency.exponentialRampToValueAtTime(95, echoDelay + 1.15);
    const echoGain = ctx.createGain();
    echoGain.gain.setValueAtTime(0.001, echoDelay);
    echoGain.gain.linearRampToValueAtTime(0.26 * scale, echoDelay + 0.09);
    echoGain.gain.exponentialRampToValueAtTime(0.001, echoDelay + 1.25);
    echoSrc.connect(echoFilter);
    echoFilter.connect(echoGain);
    echoGain.connect(bus);
    echoSrc.start(echoDelay, Math.random() * 0.5, 1.3);
  }

  // Sharp metallic crack + high-velocity supersonic snap for Rifle / MG / 30mm Autocannon / 125mm Main Gun
  playGunfire(worldPos = null, weaponKind = 'rifle') {
    const minGap = weaponKind === 'cannon' ? 55 : weaponKind === 'autocannon' ? 38 : 26;
    if (!this._canPlay(`gun_${weaponKind}`, minGap)) return;
    const ctx = this._ensureContext();
    if (!ctx || !this._noiseBuffer) return;

    const t0 = ctx.currentTime;
    const isCannon = weaponKind === 'cannon';
    const isAuto = weaponKind === 'autocannon';
    const baseLevel = isCannon ? 0.82 : isAuto ? 0.48 : 0.29;
    const { bus, dist } = this._createSpatialBus(worldPos, isCannon ? 650 : 440, baseLevel);

    // 1. Muzzle propellant pop / mechanical breech bark
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = isCannon || isAuto ? 'sawtooth' : 'triangle';
    const startFreq = isCannon ? 145 : isAuto ? 245 : 420 + Math.random() * 75;
    const endFreq = isCannon ? 34 : isAuto ? 78 : 135;
    const popDur = isCannon ? 0.22 : isAuto ? 0.085 : 0.048;
    popOsc.frequency.setValueAtTime(startFreq, t0);
    popOsc.frequency.exponentialRampToValueAtTime(endFreq, t0 + popDur);
    popGain.gain.setValueAtTime(isCannon ? 0.85 : 0.52, t0);
    popGain.gain.exponentialRampToValueAtTime(0.001, t0 + popDur);
    popOsc.connect(popGain);
    popGain.connect(bus);
    popOsc.start(t0);
    popOsc.stop(t0 + popDur + 0.01);

    // 2. Supersonic ballistic crack + metallic bolt snap
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = this._noiseBuffer;
    snapSrc.playbackRate.value = 0.92 + Math.random() * 0.24;
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    const centerHz = isCannon ? 950 : isAuto ? 1750 : 2550;
    snapFilter.frequency.setValueAtTime(Math.max(600, centerHz - dist * 1.6), t0);
    snapFilter.Q.value = isAuto ? 1.35 : 1.05;
    const snapDur = isCannon ? 0.26 : isAuto ? 0.095 : 0.058;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.78, t0);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t0 + snapDur);
    snapSrc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(bus);
    snapSrc.start(t0, Math.random() * 0.9, snapDur + 0.02);
  }

  // Rocket booster ejection pop + sweeping bandpass motor hiss/whoosh for Spear-2 / Rubezh ATGM
  playAtgmLaunch(worldPos = null) {
    if (!this._canPlay('atgm', 85)) return;
    const ctx = this._ensureContext();
    if (!ctx || !this._noiseBuffer) return;

    const t0 = ctx.currentTime;
    const { bus } = this._createSpatialBus(worldPos, 560, 0.62);

    // Tube ejection pop
    const tubeOsc = ctx.createOscillator();
    const tubeGain = ctx.createGain();
    tubeOsc.type = 'triangle';
    tubeOsc.frequency.setValueAtTime(440, t0);
    tubeOsc.frequency.exponentialRampToValueAtTime(115, t0 + 0.09);
    tubeGain.gain.setValueAtTime(0.55, t0);
    tubeGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1);
    tubeOsc.connect(tubeGain);
    tubeGain.connect(bus);
    tubeOsc.start(t0);
    tubeOsc.stop(t0 + 0.11);

    // Sustainer rocket motor ignition hiss & doppler whoosh
    const motorSrc = ctx.createBufferSource();
    motorSrc.buffer = this._noiseBuffer;
    const motorFilter = ctx.createBiquadFilter();
    motorFilter.type = 'bandpass';
    motorFilter.Q.value = 1.65;
    motorFilter.frequency.setValueAtTime(620, t0 + 0.03);
    motorFilter.frequency.exponentialRampToValueAtTime(2150, t0 + 0.22);
    motorFilter.frequency.exponentialRampToValueAtTime(840, t0 + 0.78);

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.001, t0);
    motorGain.gain.linearRampToValueAtTime(0.75, t0 + 0.07);
    motorGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.8);

    motorSrc.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(bus);
    motorSrc.start(t0, Math.random() * 0.5, 0.84);
  }

  // Metallic armor clang + spinning ricochet whine (or explosive ERA reactive brick snap)
  playRicochet(worldPos = null, isEra = false) {
    if (!this._canPlay(isEra ? 'era' : 'ricochet', isEra ? 65 : 45)) return;
    const ctx = this._ensureContext();
    if (!ctx || !this._noiseBuffer) return;

    const t0 = ctx.currentTime;
    const { bus } = this._createSpatialBus(worldPos, 500, isEra ? 0.75 : 0.46);

    if (isEra) {
      // Explosive reactive brick slap + heavy armor plate clang
      const slapOsc = ctx.createOscillator();
      const slapGain = ctx.createGain();
      slapOsc.type = 'sawtooth';
      slapOsc.frequency.setValueAtTime(340, t0);
      slapOsc.frequency.exponentialRampToValueAtTime(58, t0 + 0.16);
      slapGain.gain.setValueAtTime(0.82, t0);
      slapGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      slapOsc.connect(slapGain);
      slapGain.connect(bus);
      slapOsc.start(t0);
      slapOsc.stop(t0 + 0.19);
    }

    // Inharmonic metallic armor clang partials
    const freqs = isEra ? [1180, 1890] : [1620, 2740];
    for (const f of freqs) {
      const clang = ctx.createOscillator();
      const cGain = ctx.createGain();
      clang.type = 'sine';
      clang.frequency.setValueAtTime(f * (0.96 + Math.random() * 0.08), t0);
      cGain.gain.setValueAtTime(0.32, t0);
      cGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19);
      clang.connect(cGain);
      cGain.connect(bus);
      clang.start(t0);
      clang.stop(t0 + 0.21);
    }

    // Classic tumbling tracer ricochet whine
    const whine = ctx.createOscillator();
    const wGain = ctx.createGain();
    whine.type = 'sine';
    const up = Math.random() > 0.5;
    whine.frequency.setValueAtTime(up ? 1950 : 3150, t0 + 0.012);
    whine.frequency.exponentialRampToValueAtTime(up ? 3350 : 1080, t0 + 0.29);
    wGain.gain.setValueAtTime(0.001, t0);
    wGain.gain.linearRampToValueAtTime(0.28, t0 + 0.025);
    wGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.31);
    whine.connect(wGain);
    wGain.connect(bus);
    whine.start(t0 + 0.01);
    whine.stop(t0 + 0.32);
  }

  // Smoke grenade discharger thump + canister hiss
  playSmokePop(worldPos = null) {
    if (!this._canPlay('smoke', 80)) return;
    const ctx = this._ensureContext();
    if (!ctx || !this._noiseBuffer) return;

    const t0 = ctx.currentTime;
    const { bus } = this._createSpatialBus(worldPos, 480, 0.44);

    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(220, t0);
    thump.frequency.exponentialRampToValueAtTime(78, t0 + 0.1);
    tGain.gain.setValueAtTime(0.55, t0);
    tGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
    thump.connect(tGain);
    tGain.connect(bus);
    thump.start(t0);
    thump.stop(t0 + 0.12);

    const hiss = ctx.createBufferSource();
    hiss.buffer = this._noiseBuffer;
    const hFilter = ctx.createBiquadFilter();
    hFilter.type = 'bandpass';
    hFilter.frequency.value = 1250;
    hFilter.Q.value = 0.9;
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.001, t0 + 0.02);
    hGain.gain.linearRampToValueAtTime(0.42, t0 + 0.08);
    hGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.48);
    hiss.connect(hFilter);
    hFilter.connect(hGain);
    hGain.connect(bus);
    hiss.start(t0 + 0.02, Math.random() * 0.5, 0.5);
  }

  // Crisp VHF tactical military radio PTT squelch click & chirp when selecting or issuing squad orders
  playRadioClick(kind = 'order') {
    if (!this._canPlay(`radio_${kind}`, 35)) return;
    const ctx = this._ensureContext();
    if (!ctx || !this._noiseBuffer) return;

    const t0 = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = kind === 'select' ? 0.22 : 0.32;
    out.connect(this.compressor);

    // 1. Opening VHF squelch burst (18ms)
    const sqOpen = ctx.createBufferSource();
    sqOpen.buffer = this._noiseBuffer;
    const sqFilter = ctx.createBiquadFilter();
    sqFilter.type = 'bandpass';
    sqFilter.frequency.value = 1950;
    sqFilter.Q.value = 2.1;
    const sqGain = ctx.createGain();
    sqGain.gain.setValueAtTime(0.55, t0);
    sqGain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.022);
    sqOpen.connect(sqFilter);
    sqFilter.connect(sqGain);
    sqGain.connect(out);
    sqOpen.start(t0, Math.random() * 0.8, 0.025);

    // 2. Tactical PTT confirmation tone
    const tone = ctx.createOscillator();
    const toneGain = ctx.createGain();
    tone.type = 'sine';
    if (kind === 'alert' || kind === 'offmap' || kind === 'artillery') {
      tone.frequency.setValueAtTime(740, t0 + 0.014);
      tone.frequency.setValueAtTime(520, t0 + 0.055);
      toneGain.gain.setValueAtTime(0.36, t0 + 0.014);
      toneGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      tone.start(t0 + 0.014);
      tone.stop(t0 + 0.115);
    } else if (kind === 'select') {
      tone.frequency.setValueAtTime(1120, t0 + 0.01);
      toneGain.gain.setValueAtTime(0.24, t0 + 0.01);
      toneGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.042);
      tone.start(t0 + 0.01);
      tone.stop(t0 + 0.045);
    } else {
      // Standard 'order' / 'affirm' two-step digital PTT chirp
      tone.frequency.setValueAtTime(1340, t0 + 0.012);
      tone.frequency.setValueAtTime(1720, t0 + 0.036);
      toneGain.gain.setValueAtTime(0.3, t0 + 0.012);
      toneGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.072);
      tone.start(t0 + 0.012);
      tone.stop(t0 + 0.076);
    }
    tone.connect(toneGain);
    toneGain.connect(out);

    // 3. Closing squelch tail click
    if (kind !== 'select') {
      const tailT = t0 + (kind === 'alert' || kind === 'offmap' || kind === 'artillery' ? 0.105 : 0.068);
      const sqClose = ctx.createBufferSource();
      sqClose.buffer = this._noiseBuffer;
      const sqCloseGain = ctx.createGain();
      sqCloseGain.gain.setValueAtTime(0.42, tailT);
      sqCloseGain.gain.exponentialRampToValueAtTime(0.001, tailT + 0.02);
      sqClose.connect(sqFilter);
      sqFilter.connect(sqCloseGain);
      sqCloseGain.connect(out);
      sqClose.start(tailT, Math.random() * 0.8, 0.024);
    }
  }

  // Consumes deterministic simulation tick events from simCore.js
  consumeEvents(events) {
    if (this.muted || this._disposed || !Array.isArray(events) || events.length === 0) return;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev) continue;
      const type = (ev.type || ev.kind || '').toUpperCase();
      const pos = {
        x: ev.x ?? ev.toX ?? ev.targetX ?? ev.fromX ?? 0,
        z: ev.z ?? ev.toZ ?? ev.targetZ ?? ev.fromZ ?? 0
      };

      switch (type) {
        case 'EXPLOSION': {
          const rad = ev.radius || ev.scale || 8;
          const cal = rad >= 11 || ev.caliber === 'heavy' || ev.weapon === '125mm' || ev.weapon === '120mm'
            ? 'heavy'
            : 'medium';
          this.playExplosion(pos, cal);
          break;
        }
        case 'BUILDING_RUBBLED':
          this.playExplosion(pos, 'building');
          break;
        case 'ERA_BLAST':
          this.playRicochet(pos, true);
          break;
        case 'RICOCHET':
          this.playRicochet(pos, false);
          break;
        case 'ATGM_LAUNCH':
          this.playAtgmLaunch({ x: ev.fromX ?? ev.x ?? 0, z: ev.fromZ ?? ev.z ?? 0 });
          break;
        case 'SMOKE_POP':
          this.playSmokePop(pos);
          break;
        case 'TRACER':
        case 'MUZZLE_FLASH':
        case 'GUNFIRE': {
          const w = String(ev.weapon || ev.weaponKind || ev.caliber || '').toLowerCase();
          const originPos = { x: ev.fromX ?? ev.x ?? 0, z: ev.fromZ ?? ev.z ?? 0 };
          if (w.includes('125') || w.includes('cannon') || w.includes('tank') || w.includes('shell')) {
            this.playGunfire(originPos, 'cannon');
          } else if (w.includes('30mm') || w.includes('auto') || w.includes('btr') || w.includes('ifv')) {
            this.playGunfire(originPos, 'autocannon');
          } else {
            this.playGunfire(originPos, 'rifle');
          }
          break;
        }
        case 'OFFMAP_INCOMING':
        case 'OFFMAP_CALLED':
        case 'VL_CAPTURED':
          this.playRadioClick('alert');
          break;
        default:
          break;
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._unlockHandler && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this._unlockHandler);
      window.removeEventListener('keydown', this._unlockHandler);
      this._unlockHandler = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
