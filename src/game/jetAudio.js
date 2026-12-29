import { flightPath } from './flightPath.js';
import { SIM_TICK_RATE } from './simCore.js';
import { GUN_PASS } from './airSupport.js';

const rate = 32000;
const tau = 2 * Math.PI;
const burstTicks = (GUN_PASS.count - 1) * GUN_PASS.stepTicks;

// Mono, 32 kHz. Overlap a short preroll at the loop seam so neither the
// resonators nor the random noise jump back to their initial conditions.
function loop(seconds, sample) {
  const n = Math.round(seconds * rate), overlap = rate * .05;
  const data = new Float32Array(n + overlap);
  let seed = 0x751c;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = sample(i / rate, seed / 2147483648);
  }
  for (let i = 0; i < overlap; i++) {
    const a = i * Math.PI / (2 * overlap);
    data[i] = data[i] * Math.sin(a) + data[n + i] * Math.cos(a);
  }
  return data.subarray(0, n);
}

export function enginePCM() {
  let rumble = 0, body = 0, air = 0, drift = 0, phase = 0;
  return loop(1.8, (t, noise) => {
    drift += .007 * (noise - drift);
    rumble += .034 * (noise - rumble);
    body += .129 * (noise - body);
    air += .48 * (noise - air);
    phase += tau * (938 + 195 * drift + 9 * Math.sin(19*t)) / rate;
    const turbine = .046 * Math.sin(phase) + .024 * Math.sin(phase * 1.036)
      + .017 * Math.sin(phase * 2.03);
    const exhaust = 1.48 * (rumble - drift) + .68 * (body - rumble) + .235 * (air - body);
    return .88 * Math.tanh(exhaust * (1.2 + .13 * Math.sin(41*t)) + turbine);
  });
}

export function gunPCM() {
  // Successive pressure pulses excite the same body resonance, with a rough
  // leading edge and faster metallic decay. Keep cadence at every game speed.
  let phase = 0, hit = 0, low = 0, high = 0, dc = 0;
  return loop(burstTicks / SIM_TICK_RATE, (t, noise) => {
    if (t >= hit) {
      phase = 0;
      hit += .0152 + .00065 * noise;
    }
    low += .067 * (noise - low);
    high += .53 * (noise - high);
    const body = Math.sin(phase * (611 - 9600*phase)) * Math.exp(-phase*143);
    const snap = (high - low) * Math.exp(-phase*402);
    const bark = Math.sin(phase * 2172) * Math.exp(-phase*251);
    phase += 1/rate;
    const pressure = .82 * Math.tanh(body * .92 + bark * .41 + 2.2 * snap + low * .7);
    dc += .005 * (pressure - dc);
    return pressure - dc;
  });
}

function voice(audio, gun, pitch, pan) {
  const {ctx, _buffers} = audio;
  const key = gun ? 'air-cannon' : 'jet-engine';
  if (!_buffers.has(key)) {
    const pcm = gun ? gunPCM() : enginePCM();
    const buffer = ctx.createBuffer(1, pcm.length, rate);
    buffer.getChannelData(0).set(pcm);
    _buffers.set(key, buffer);
  }
  const source = ctx.createBufferSource();
  source.buffer = _buffers.get(key);
  source.loop = true;
  source.playbackRate.value = pitch;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(gain);
  const panner = ctx.createStereoPanner?.();
  if (panner) {
    panner.pan.value = pan;
    gain.connect(panner);
    panner.connect(audio.fieldGain);
  } else gain.connect(audio.fieldGain);
  source.start(ctx.currentTime);
  return {source, gain, panner};
}

function follow(param, value, now, ease) {
  if (param.setTargetAtTime) param.setTargetAtTime(value, now, ease);
  else param.value = value;
}

function mix(v, now, level, pitch, pan, ease) {
  follow(v.source.playbackRate, pitch, now, .054);
  if (v.panner) follow(v.panner.pan, pan, now, .041);
  v.gain.gain.setTargetAtTime(level, now, ease);
}

function stop(v, now) {
  if (!v) return;
  v.gain.gain.setTargetAtTime(0, now, .005);
  v.source.stop(now + .025);
}

export function stopJets(audio) {
  if (!audio._jets) return;
  for (const pass of audio._jets.values()) {
    stop(pass.engine, audio.ctx?.currentTime ?? 0);
    stop(pass.gun, audio.ctx?.currentTime ?? 0);
  }
  audio._jets.clear();
}

// The clock gates the burst, not the sample duration. Half speed, fast
// forward and mid-pass resume all retain the same mechanical firing rate.
export function syncJets(audio, strikes, tick) {
  if (!audio.ctx || audio.muted || audio._disposed || audio.ctx.state !== 'running' ||
      !strikes?.length || !Number.isFinite(tick)) {
    stopJets(audio);
    return;
  }
  const now = audio.ctx.currentTime;
  const jets = audio._jets ??= new Map();
  for (const pass of jets.values()) pass.live = false;
  for (const strike of strikes) {
    const guns = strike.flight === 'strafe';
    if (!guns && strike.flight !== 'jet') continue;
    const elapsed = tick - strike.impactTick;
    const t = elapsed / SIM_TICK_RATE;
    if (!(t >= -3 && t < 2.5)) continue;

    // Match aircraft.js centreline. Project speed onto the listener's radial
    // axis, softening the pitch shift near the closest point of approach.
    const path = flightPath(guns,t);
    const x = strike.x + path.z*strike.dx - path.x*strike.dz;
    const z = strike.z + path.z*strike.dz + path.x*strike.dx;
    const {pan, dist, volume} = audio._space({x, z}, 640);
    if (volume < .003) continue;
    const vx=path.speed*strike.dx-path.vx*strike.dz;
    const vz=path.speed*strike.dz+path.vx*strike.dx;
    const radial = ((x-audio.listenerX)*vx + (z-audio.listenerZ)*vz) / Math.hypot(39, dist);
    const pitch = (guns ? .83 : 1.04) / (1 + radial / 470);
    const fade = Math.min(1, (t+3)*2, (2.5-t)*2);
    const headroom = 1 / (1 + .045 * Math.max(0, audio._active.size-5));
    let pass = jets.get(strike.id);
    if (!pass) {
      pass = {engine:voice(audio, false, pitch, pan)};
      jets.set(strike.id, pass);
    }
    pass.live = true;
    const roar = (guns ? .14 : .2) * fade * volume * headroom;
    mix(pass.engine, now, roar, pitch, pan, .046);

    if (guns && elapsed >= 0 && elapsed < burstTicks) {
      pass.gun ??= voice(audio, true, 1, pan);
      mix(pass.gun, now, .27 * volume * headroom, 1, pan, .006);
    } else if (pass.gun) {
      stop(pass.gun, now);
      pass.gun = null;
    }
  }
  for (const [id, pass] of jets) {
    if (!pass.live) {
      stop(pass.engine, now);
      stop(pass.gun, now);
      jets.delete(id);
    }
  }
}
