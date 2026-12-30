// Combat audio uses the same generated PCM on the web, in the disk build and
// in scripts/render_audio.cjs. Battle speech adds short local recordings.
import { chassisBeat, driveLoad, runningGear, mechanicalSeconds, mechanicalSound } from './vehicleAudio.js';
import { riverBed } from './riverAudio.js';
import { launchSeconds, launchReport, mountSeconds, mountedGun } from './weaponReports.js';
import { blastRecovery } from './blastRecovery.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { getGroundElevationAt, getTerrainTypeAt, INITIAL_BUILDINGS } from './mapData.js';
import { isAxle, isOrchard } from './scenario.js';
import { syncJets, stopJets } from './jetAudio.js';
import { RadioVoice } from './radioVoice.js';
import { subscribeRadioChatter } from './radioChatter.js';

export const SOUND_RATE = 32000;
export const SPEED_OF_SOUND = 343;
export const MAX_MUZZLE_BOOM_DELAY = .28;
export const MAX_STEREO_PAN = .78;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const TAU = Math.PI * 2;
const valleyReports = new Set(['heavy', 'collapse', 'cannon', 'fieldgun']);
const highVelocityFire = new Set(['rifle', 'suppressed', 'mg', 'roofMG', 'coaxMG', 'autocannon', 'cannon', 'fieldgun']);
const burstReports = new Set(['rifle', 'mg', 'roofMG', 'coaxMG', 'autocannon']);
const ambience = new Set(['breeze', 'river', 'orchard', 'lark']);
const blastReports = new Set([...valleyReports, 'medium', 'grenade', 'cookoff', ...Object.keys(launchSeconds), 'tube']);
const impactReports = new Set(['grit', 'chip', 'splash', 'steel', 'ricochet', 'armor_pen', 'infantry_hit']);

export function muzzleBoomDelay(dist) {
  const d = Number.isFinite(dist) ? Math.max(0, dist) : 0;
  return clamp(d / SPEED_OF_SOUND, 0, MAX_MUZZLE_BOOM_DELAY);
}

export function distanceLowpassHz(dist, listenerHeight = 95, distantBuffer = false) {
  const d = Number.isFinite(dist) ? Math.max(0, dist) : 0;
  const alt = Math.max(0, (Number.isFinite(listenerHeight) ? listenerHeight : 95) - 50);
  const eff = d + alt * .45;
  const raw = 650 + 12850 * Math.exp(-eff / 105);
  return distantBuffer ? clamp(raw * 1.45, 780, 13500) : clamp(raw, 650, 13500);
}

export function projectStereoPan(dx, dz, listenerHeight = 95, yaw = 0) {
  const h = Math.max(20, Number.isFinite(listenerHeight) ? listenerHeight : 95);
  const angle = Number.isFinite(yaw) ? yaw : 0;
  const right = dx * Math.cos(angle) - dz * Math.sin(angle);
  const dist = Math.hypot(dx, dz, h * .36);
  const width = Math.max(25, h * .66);
  return clamp(right / Math.sqrt(width * width + dist * dist * 1.24), -MAX_STEREO_PAN, MAX_STEREO_PAN);
}
const impactPoint = ev => ({
  x: ev.toX ?? ev.targetX ?? ev.x ?? ev.fromX ?? 0,
  z: ev.toZ ?? ev.targetZ ?? ev.z ?? ev.fromZ ?? 0
});
const durations = {
  tube: .93, fieldgun: 1.35, rifle: .65, suppressed: .24, mg: .43, autocannon: .78, cannon: 1.62, ...launchSeconds, ...mountSeconds, crack: .143,
  heavy: 2.14, medium: 1.65, grenade:.74, collapse: 2.31, steel: .38, ricochet: .52, grit: .19, smoke: .72,
  chip: .27, splash: .39, shell_pass: .31, incoming: .19, cookoff: 1.88, battle_tail: 2.32,
  ...mechanicalSeconds, motor: .67, diesel: .73, coast: .59, track: .14, tyre: .21, boot: .16,
  breeze: 3.7, river: 4.1, orchard: 3.7, lark: 1.35,
  whistle: .82, firecrackle: 2.6, armor_pen: .72, infantry_hit: .17, valley_echo: 1.85,
  select: .061, order: .108, alert: .22, radio_squelch: .26
};

// Each layer is either a band of noise, or a damped mechanical resonance.
// Cutoffs, attack and decay are in Hz and seconds. Reflections are delayed
// copies of the original impulse, which keeps them coherent with the report.
export function synthesizeSound(kind, variation = 0, distant = false, destination) {
  const n = Math.ceil(durations[kind] * SOUND_RATE);
  const pcm = destination ?? new Float32Array(n);
  let seed = 0x120f2c + variation * 131 + kind.charCodeAt(0);
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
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
  if (kind === 'battle_tail') {
    // A diffuse return from the far ridge. No discrete muzzle transients.
    layer(0, .52, 58, 235, .76, .14);
    for (let t = .04; t < 1.58; t += .19 + rand() * .32) {
      layer(t, (.46 + rand() * .47) * (1 - .46 * t), 115, 470 + rand() * 390, .18, .045);
      layer(t + .083, .45 * (1 - .46 * t), 54, 175, .31, .095);
    }
  } else if (kind === 'incoming') {
    // Terminal rush for resolved mortar hits. Swell right into the blast.
    layer(0, .52, 430, 2900, .48, .166);
    layer(.072, .6, 155, 1240, .28, .104);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      phase += TAU * (1280 + 85 * variation - 905 * u * u) / SOUND_RATE;
      pcm[i] += .31 * u * u * Math.sin(phase);
    }
  } else if (kind === 'whistle') {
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
    // Heavy metallic thud + sub-bass hull punch, plate resonance, and interior spall.
    layer(0, 1.18, 105, 720, .050, .00015);
    layer(.002, .94, 34, 138, .105, .001);
    sweep(.001, .92, 134 + 9 * variation, 36, .155, .0012);
    sweep(.001, .62, 475, 92, .082);
    for (const f of [690, 1240, 2120, 3360]) ring(.002 + rand() * .004, .29, f, .075 + rand() * .085);
    for (let i = 0; i < 17; i++) {
      const t = .003 + rand() ** 2 * .136;
      layer(t, .52 * (1 - t * 5), 2400, 9200, .004 + rand() * .016, .0001);
    }
  } else if (kind === 'infantry_hit') {
    // Soft non-metallic cloth/gear thump and muted cover grit, distinct from armor trauma.
    layer(0, .74, 155, 1180, .014, .0002);
    layer(.004, .46, 580, 3100, .019, .001);
    layer(.016 + rand() * .012, .31, 320, 2050, .026, .003);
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
  } else if (kind === 'shell_pass') {
    layer(0, 1.2, 620, 8600, .004, .00008);
    sweep(.001, .96, 560, 89, .122);
    layer(.005, .83, 125, 1160, .044, .003);
    layer(.022, .53, 390, 3150, .055, .014);
    sweep(.014, .28, 1480 + 90 * variation, 344, .156, .006, 31);
  } else if (kind === 'suppressed') {
    // Short gas pulse and action noise. The pass and impact still come from
    // the tracer, so the listener hears the bullet separately from the rifle.
    layer(0, .81, 590, 3650, .004, .0002);
    sweep(.0006, .94, 432 + 23 * variation, 128, .056);
    layer(.002, .66, 113, 675, .018, .001);
    layer(.013, .25, 1530, 7300, .0025);
    ring(.014, .12, 1390, .003);
    layer(.048, .31, 920, 4850, .004);
    ring(.049, .11, 925, .005);
  } else if (kind === 'crack') {
    // A nearly instantaneous supersonic N-wave reversal followed by the passing wake.
    layer(0, 1.06, 1650, 13400, .0018, .00006);
    layer(.0016, .62, 420, 4400, .0048);
    layer(.002, .31, 1180, 7800, .020, .003);
    layer(.009, .33, 240, 980, .030, .006);
    layer(.021 + rand() * .012, .26, 710, 3900, .018, .004);
    sweep(.001, .36, 2240 + variation * 267, 560, .052, .0008, 90);
  } else if (['tube','fieldgun','rifle', 'mg', 'autocannon', 'cannon'].includes(kind) || Object.hasOwn(launchSeconds,kind) || Object.hasOwn(mountSeconds,kind)) {
    if (kind === 'rifle') {
      // Dry leading snap, expanding gas, extractor, then closure of the bolt.
      layer(0, 1.22, 2450, 12300, .0035, .00008);
      layer(.0009, .75, 620, 5800, .01);
      layer(.0014, .72, 104, 987, .029);
      sweep(.001, .78, 365 + 23 * variation, 101, .091);
      layer(.004, .57, 86, 245, .038, .003);
      layer(.021, .24, 1800, 6500, .003);
      layer(.053, .29, 835, 4550, .004);
      ring(.053, .12, 1510, .006);
      layer(.025, .23, 113, 1090, .104, .009);
    } else if (Object.hasOwn(mountSeconds,kind)) {
      mountedGun(kind,variation,layer,sweep,ring);
    } else if (kind === 'mg') {
      // Belt clatter, a hollow receiver and a fast return spring. Keep the
      // low tail short to leave space for the next round of a long burst.
      layer(0, 1.02, 960, 10500, .005, .00009);
      layer(.0008, .83, 240, 2300, .014);
      layer(.002, .81, 78, 412, .023);
      sweep(.001, .72, 215 + 16 * variation, 82, .082);
      layer(.005, .62, 68, 204, .029, .001);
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
      sweep(.002, 1.12, 151 + 12 * variation, 39, .254, .003);
      layer(.013, .64, 63, 155, .112, .009);
      layer(.006, .95, 38, 203, .092);
      layer(.052, .35, 60, 774, .27, .023);
      layer(.097, .19, 380, 2100, .099, .046);
      layer(.265, .32, 108, 650, .029);
      ring(.271, .23, 222, .033);
      layer(.294, .24, 850, 2930, .014);
    } else if (kind === 'autocannon') {
      layer(0, 1, 635, 5770, .007, .00012);
      layer(.002, .63, 97, 1190, .036);
      sweep(.002, .83, 231 + 17 * variation, 72, .126);
      layer(.006, .69, 58, 213, .049, .002);
      ring(.018, .29, 375, .014);
      layer(.022, .42, 610, 3250, .018);
      layer(.032, .22, 93, 643, .14, .011);
    } else {
      launchReport(kind, layer, sweep, ring);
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
  } else if (kind === 'grenade') {
    // Dry close snap and scattered fragments, well short of mortar decay.
    layer(0,1.21,750,9100,.009,.00012);
    sweep(.001,.96,362,87,.109);
    layer(.002,.78,120,1560,.065);
    layer(.032,.31,84,451,.113,.017);
    for (let i=0; i<7; i++) {
      const t=.045 + rand()*.27;
      layer(t,.12+rand()*.14,1250,6300,.003);
      ring(t,.07,885+rand()*2050,.013);
    }
  } else if (kind === 'cookoff') {
    // Torn hull and thrown fittings, then ammunition igniting in pockets.
    layer(0, .98, 115, 2170, .043);
    sweep(.003, 1.08, 212, 43, .31);
    layer(.008, .86, 42, 271, .24, .01);
    for (const hz of [269, 593, 1140, 2130]) ring(.006, .26, hz, .066 + .06 * rand());
    for (let t = .21; t < 1.41; t += .18 + .43 * rand()) {
      layer(t, .73, 82, 483, .088);
      layer(t, .65, 820, 5100, .012);
      for (let j = 0; j < 4; j++) ring(t + rand() * .17, .19, 530 + rand() * 2050, .032);
    }
  } else if (kind === 'collapse') {
    // Fracture, floor drops of increasing mass, then masonry settling.
    layer(0, .92, 325, 3700, .023);
    layer(.012, .46, 155, 1280, .41);
    layer(.075, .57, 42, 218, .62, .2);
    for (const t of [.07, .26 + .08 * rand(), .54 + .16 * rand()]) {
      layer(t, .86 + .42 * t, 39, 279, .145, .008);
      layer(t + .018, .53, 190, 1860, .114, .012);
    }
    for (let i = 0; i < 53; i++) {
      const t = .13 + rand() ** 1.33 * 1.93;
      layer(t, (.18 + rand() * .31) * (1 - t * .32), 224, 1340 + rand() * 3200, .006 + rand() * .029);
    }
  } else if (kind === 'heavy' || kind === 'medium') {
    const scale = kind === 'medium' ? .76 : 1;
    layer(0, .87, 270, 6100, .016);
    layer(.003, .78, 85, 830, .085);
    layer(.006, 1.04, 27, 130 / scale, .26 * scale, .018);
    ring(.007, .49, 54 / scale, .084);
    layer(.105, .37, 51, 330, .42 * scale, .12);
    layer(.04 + rand() * .03, .33, 210, 1870, .12, .008);
    layer(.09 + rand() * .12, .32, 56, 211, .17, .013);
    // Loose stones and spall arrive after the pressure wave.
    for (let i = 0; i < 13; i++) {
      const t = .10 + rand() ** 1.45 * .62;
      layer(t, .06 + rand() * .11, 220, 1130 + rand() * 2600, .011 + rand() * .025);
    }
  } else if (kind === 'ricochet') {
    // Glancing armor slap, dual inharmonic frequency-swept ping/whine, and short high-Q plate ring.
    layer(0, 1.05, 760, 8400, .009, .00008);
    layer(.0015, .52, 180, 920, .026, .0002);
    const f1 = 2920 + 240 * variation + rand() * 140;
    const f2 = f1 * (1.51 + rand() * .05);
    sweep(.002, .64, f1, 740 + 55 * variation, .24, .002, 42);
    sweep(.005, .42, f2, 1140 + 70 * variation, .21, .0025, 68);
    for (const f of [1080, 1840, 2910, 4280]) {
      ring(.0015 + rand() * .003, .22, f * (.96 + variation * .03), .045 + rand() * .055);
    }
  } else if (kind === 'steel') {
    layer(0, 1, 590, 7100, .013);
    layer(.002, .59, 140, 880, .042);
    for (const f of [485, 817, 1331, 2316, 3261]) ring(rand() * .004, .17, f, .032 + rand() * .044);
    sweep(.009, .47, 2150, 690, .11, .003, 36);
  } else if (kind === 'splash') {
    layer(0, .81, 158, 1020, .034);
    layer(.004, .64, 1380, 7600, .062, .008);
    for (let i = 0; i < 11; i++) {
      const t = .045 + rand() * .23;
      layer(t, .21, 760, 5200, .007);
      sweep(t, .13, 440 + rand() * 400, 1610, .021);
    }
  } else if (kind === 'chip') {
    layer(0, 1.15, 1740, 10400, .005, .00008);
    layer(.001, .75, 320, 1910, .017);
    for (let i = 0; i < 8; i++) {
      const t = .012 + .16 * rand() ** 2;
      layer(t, .36 - t, 940, 5900, .008);
      ring(t, .18, 980 + 1900 * rand(), .007);
    }
  } else if (kind === 'grit') {
    layer(0, .86, 510, 4600, .012);
    layer(.011, .52, 185, 1460, .024);
    layer(.043 + .012 * rand(), .24, 820, 4100, .016);
    layer(.002, .56, 109, 478, .021);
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
  } else if (Object.hasOwn(mechanicalSeconds,kind)) {
    mechanicalSound(kind, layer, ring, rand);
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
    this._lastVariant = new Map();
    this._active = new Set();
    this._units = new Map();
    this._buildings = INITIAL_BUILDINGS;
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
    this._arrivals = [];
    this._pressure = 0;
    this._pressureAt = 0;
    this._bedLevel = 1;
    this._washAt = 0;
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
      this._recovery = blastRecovery(ctx, this.fieldGain, this.compressor);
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
    if (Number.isFinite(yaw) && yaw !== this.listenerYaw) {
      this.listenerYaw = yaw;
      this._cos = Math.cos(yaw);
      this._sin = Math.sin(yaw);
    }
  }

  _space(pos, range) {
    if (!pos) return { dist: 0, pan: 0, volume: 1 };
    const dx = pos.x - this.listenerX, dz = pos.z - this.listenerZ;
    const right = dx * this._cos - dz * this._sin;
    const dist = Math.hypot(dx, dz, this.listenerHeight * .36);
    // Preserve bearing downrange instead of pinning an entire flank to one ear.
    const width = Math.max(25, this.listenerHeight * .66);
    const pan = clamp(right / Math.sqrt(width * width + dist * dist * 1.24), -MAX_STEREO_PAN, MAX_STEREO_PAN);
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
    stopJets(this);
    const now = this.ctx?.currentTime;
    // Pause also cancels reports and reflections scheduled in the future.
    for (const voice of this._active) voice.source.stop(now);
    this._active.clear();
    this._speech?.stop();
    this._stopFire();
    this._movement.clear();
    this._units.clear();
    this._lastPlayed.clear();
    this._windAt = this._birdAt = this._quietAt = this._washAt = 0;
    this._arrivals.length = 0;
    this._pressure = this._pressureAt = 0;
    this._bedLevel = 1;
    if (!this.ctx) return;
    this._recovery?.reset(now);
    this.fieldGain.gain.cancelScheduledValues(now);
    this.fieldGain.gain.setTargetAtTime(1, now, .012);
  }

  _playRicochetSynth(level, pan, start, distant = false, filterHz = 2450, priority = false) {
    const ctx = this.ctx;
    if (!ctx || typeof ctx.createOscillator !== 'function') return null;
    if (!(level > .005) || this._active.size >= (priority ? 32 : 28)) return null;
    const crowd = Math.max(0, this._active.size - 5);
    const peakGain = clamp(level * .24 / (1 + crowd * .095), .001, .28);
    const dur = .27;
    const baseHz = 2850 + Math.random() * 520;
    const endHz = 680 + Math.random() * 190;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(baseHz, start);
    osc1.frequency.exponentialRampToValueAtTime(endHz, start + dur);
    osc2.frequency.setValueAtTime(baseHz * 1.53, start);
    osc2.frequency.exponentialRampToValueAtTime(endHz * 1.48, start + dur * .92);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, start + dur);
    let filter = null;
    if (typeof ctx.createBiquadFilter === 'function') {
      filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = clamp(
        distant ? Math.min(1850, filterHz || 1850) : Math.min(2450, filterHz || 2450),
        600,
        4200
      );
      filter.Q.value = distant ? 6.5 : 10.5;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
    } else {
      osc1.connect(gain);
      osc2.connect(gain);
    }
    const panner = ctx.createStereoPanner?.();
    const safePan = Number.isFinite(pan) ? clamp(pan, -MAX_STEREO_PAN, MAX_STEREO_PAN) : 0;
    if (panner) {
      panner.pan.value = safePan;
      gain.connect(panner);
      panner.connect(this.fieldGain);
    } else gain.connect(this.fieldGain);
    let stopped = false;
    const stop = when => {
      if (stopped) return;
      stopped = true;
      try { osc1.stop(when); } catch {}
      try { osc2.stop(when); } catch {}
    };
    const voice = { kind: 'ricochet_synth', source: { stop }, osc1, osc2, filter, gain, panner };
    this._active.add(voice);
    osc1.onended = () => this._active.delete(voice);
    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + dur + .01);
    osc2.stop(start + dur + .01);
    return voice;
  }

  _play(kind, level, pan, delay = 0, rate = 1, distant = false, priority = false, endPan = pan, filterSpec = null) {
    const radio = kind === 'select' || kind === 'order' || kind === 'alert' || kind === 'radio_squelch';
    // Preserve four slots for commands and warning signals even under a barrage.
    if (!(level > .001) || this._active.size >= (radio ? 36 : priority ? 32 : 28)) return;
    const ctx = this.ctx;
    const bank = kind + (distant ? 'far' : 'near');
    const last = this._lastVariant.get(bank);
    const variant = last === undefined ? Math.floor(Math.random() * 3)
      : (last + 1 + Math.floor(Math.random() * 2)) % 3;
    this._lastVariant.set(bank, variant);
    const key = bank + variant;
    if (!this._buffers.has(key)) {
      const buffer = ctx.createBuffer(1, Math.ceil(durations[kind] * SOUND_RATE), SOUND_RATE);
      synthesizeSound(kind, variant, distant, buffer.getChannelData(0));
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
    let filter = null;
    if (!radio && filterSpec && typeof ctx.createBiquadFilter === 'function') {
      filter = ctx.createBiquadFilter();
      filter.type = filterSpec.type || 'lowpass';
      filter.frequency.value = clamp(filterSpec.frequency, 80, SOUND_RATE * .48);
      if (Number.isFinite(filterSpec.Q)) filter.Q.value = filterSpec.Q;
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.connect(gain);
    }
    const panner = ctx.createStereoPanner?.();
    const output = radio ? this.compressor : this.fieldGain;
    const start = ctx.currentTime + Math.max(0, delay);
    const safePan = Number.isFinite(pan) ? clamp(pan, -1, 1) : 0;
    const safeEndPan = Number.isFinite(endPan) ? clamp(endPan, -1, 1) : safePan;
    if (panner) {
      panner.pan.value = safePan;
      if (safeEndPan !== safePan) {
        panner.pan.setValueAtTime(safePan, start);
        panner.pan.linearRampToValueAtTime(safeEndPan, start + .048 / rate);
      }
      gain.connect(panner);
      panner.connect(output);
    } else gain.connect(output);
    const voice = { kind, source, filter, gain, panner };
    if (ambience.has(kind)) {
      voice.dry = gain.gain.value;
      gain.gain.value *= this._bedLevel;
    }
    this._active.add(voice);
    source.onended = () => this._active.delete(voice);
    source.start(start);
    if (kind === 'ricochet') {
      this._playRicochetSynth(level, safePan, start, distant, filterSpec?.frequency, priority);
    }
  }

  _report(kind, pos, level, range, count = 1, interval = 0, delay = 0) {
    const { dist, pan, volume } = this._space(pos, range);
    const gap = kind === 'cannon' || kind === 'heavy' ? .15 : (kind === 'mg' || Object.hasOwn(mountSeconds,kind)) ? .21 :
      this._active.size >= 24 && impactReports.has(kind) ? .13 : count > 1 ? .093 : .063;
    if (volume < .006 || !this._allow(kind, gap)) return;
    const distant = dist > 125;
    const arrival = delay + (highVelocityFire.has(kind) ? muzzleBoomDelay(dist) : Math.min(.37, dist / 640));
    // Keep the direct sound in one sample bank. Crossing 125 m used to
    // switch abruptly to a prefiltered, renormalized recording. Only diffuse
    // returns and contexts without filters need the premixed distant bank.
    const distantSample = distant && !this.ctx.createBiquadFilter;
    // Garrison shots originate on the window sill. Resolve the rotated
    // footprint against this tick, including collapses and replay seeks.
    const surface = pos ? getTerrainTypeAt(pos.x, pos.z) : null;
    const room = pos && !impactReports.has(kind) && this._buildings.find(b =>
      !b.passable && b.state !== 'rubbled' && isInsideBuilding(b, pos.x, pos.z, .6));
    const woods = !room && surface === 'forest';
    const lpHz = distanceLowpassHz(dist, this.listenerHeight, distantSample) *
      (room ? .61 : woods ? .77 : 1);
    if (room) level *= .86;
    else if (woods) level *= .91;
    const filterSpec = { type: 'lowpass', frequency: lpHz, Q: .7 };
    const priority = (dist < 80 && impactReports.has(kind)) || (dist < 210 &&
      (valleyReports.has(kind) || kind === 'medium' || kind === 'cookoff' ||
       kind === 'armor_pen' || kind === 'incoming' || kind === 'whistle'));
    const rate = .945 + Math.random() * .11;
    if (this._running && this._active.size < (priority ? 32 : 28) &&
        (highVelocityFire.has(kind) || blastReports.has(kind))) {
      const strength = level * volume * Math.sqrt(count);
      if (strength >= .04) {
        const blast = blastReports.has(kind);
        const at = this.ctx.currentTime + arrival;
        const shock = kind === 'heavy' || kind === 'medium' || kind === 'cookoff' || kind === 'collapse';
        const muffle = shock && dist < 72 ? Math.min(1, strength * 1.55) * (1 - dist / 72) : 0;
        this._arrivals.push({ at, impulse: strength * (blast ? .75 : .47), muffle });
        if (strength > .10) this._quietAt = Math.max(this._quietAt, at + (blast ? 5 : 4));
      }
    }
    let when = arrival;
    for (let i = 0; i < count; i++) {
      if (i) when += interval * (.96 + Math.random() * .08);
      this._play(kind, level * volume * (i ? .76 + Math.random() * .16 : 1), pan, when,
        rate * (.97 + Math.random() * .06), distantSample, priority, pan, filterSpec);
    }
    if (distant && burstReports.has(kind) && volume > .033 && this._allow('battle_tail', 1.36)) {
      this._play('battle_tail', level * volume * .27 * clamp((dist-125)/32, 0, 1), -pan * .38, arrival + .19, rate, false, false, -pan * .38,
        { type: 'lowpass', frequency: distanceLowpassHz(dist + 90, this.listenerHeight, true), Q: .65 });
    }
    if (valleyReports.has(kind) && dist > 85 && volume >= .04) {
      const opposite = clamp(-pan * .55 + (pan >= 0 ? -.18 : .18), -MAX_STEREO_PAN, MAX_STEREO_PAN);
      // Sample relief only for distant heavyweight reports. Hillsides
      // facing the source sustain a stronger return than open farmland.
      const { x, z } = pos;
      const rise = Math.max(getGroundElevationAt(x+78,z),getGroundElevationAt(x-78,z),
        getGroundElevationAt(x,z+78),getGroundElevationAt(x,z-78)) - getGroundElevationAt(x,z);
      const echo = (.085 + .19 * clamp(rise / 16,0,1)) * (woods ? .65 : room ? .5 : 1);
      this._play('valley_echo', level * volume * echo, opposite,
        arrival + .24 + Math.min(.45, dist / 520), rate, true, false, opposite,
        { type: 'lowpass', frequency: distanceLowpassHz(dist + 120, this.listenerHeight, true), Q: .6 });
    }
    if (!pos || volume < .13 || level < .28 || this._active.size >= 28 ||
        impactReports.has(kind) || kind === 'cookoff') return;
    // Hard surfaces return a short, lateral reflection. Open fields decay
    // into the much quieter, diffuse tail already baked into each report.
    if (room) {
      const delay = clamp((room.width + room.depth) / (4 * SPEED_OF_SOUND), .009, .03);
      this._play(kind, level * volume * .32, pan * .6, arrival + delay, rate * .96,
        false, false, pan * .6, {type:'lowpass', frequency:lpHz * .73, Q:.65});
      return;
    }
    const wall = this._buildings.find(b => !b.passable && b.state !== 'rubbled' &&
      Math.abs(b.x - pos.x) < b.width * .5 + 32 && Math.abs(b.z - pos.z) < b.depth * .5 + 32);
    const span = surface === 'bridge';
    if (wall || span) {
      const bounce = wall ? this._space(wall, range).pan : -pan * .65;
      const path = wall ? Math.hypot(wall.x - pos.x, wall.z - pos.z) : 12;
      this._play(kind, level * volume * .19, bounce, arrival + .036 + path / 340, rate * .94, true, false, bounce,
        { type: 'lowpass', frequency: distanceLowpassHz(dist + path, this.listenerHeight, true), Q: .7 });
    }
  }

  playGunfire(pos, weapon = 'rifle') {
    if (weapon === 'cannon' || weapon === 'cannon_125mm') this._report('cannon', pos, .89, 620);
    else if (weapon === 'fieldgun' || weapon === 'at_100mm') this._report('fieldgun', pos, .83, 610);
    else if (weapon === 'autocannon' || weapon === 'autocannon_30mm') this._report('autocannon', pos, .53, 480, 3, .095);
    else if (weapon === 'sniper') this._report('suppressed', pos, .30, 224);
    else if (weapon === 'carbine') this._report('suppressed', pos, .22, 158, 2, .12);
    else if (weapon === 'roofMG') this._report('roofMG',pos,.46,430,3,.106);
    else if (weapon === 'coaxMG') this._report('coaxMG',pos,.35,366,3,.079);
    else if (weapon === 'mg') this._report('mg', pos, .38, 388, 3 + Math.floor(Math.random()*2), .072);
    else this._report('rifle', pos, .42, 345, 2, .13 + Math.random()*.086);
  }

  playExplosion(pos, caliber = 'heavy', flight = 0) {
    if (caliber === 'building') this._report('collapse', pos, .81, 565, 1, 0, .16);
    else if (caliber === 'heavy') this._report('heavy', pos, .94, 725, 1, 0, .054 + flight);
    else this._report('medium', pos, .68, 490, 1, 0, .048 + flight);
  }

  playAtgmLaunch(pos) { this._report('guided', pos, .58, 460); }

  playRicochet(pos, era = false, flight = 0) {
    this._report('ricochet', pos, era ? .44 : .34, 345, 1, 0, .045 + flight);
    if (era) this.playExplosion(pos, 'medium');
  }

  playSmokePop(pos) { this._report('smoke', pos, .25, 230); }

  playIncomingWhistle(pos) { this._report('whistle', pos, .24, 410); }

  playArmorPenetration(pos) { this._report('armor_pen', pos, .49, 395); }

  playInfantryHit(pos) { this._report('infantry_hit', pos, .21, 145); }

  _duckField(level, duration) {
    const bus = this.fieldGain.gain;
    const now = this.ctx.currentTime;
    // Orders can briefly dip combat, but never undo a current spoken call.
    const hold = (this._speech?.active?.end ?? 0) - now;
    if (hold > 0) duration = Math.max(duration,hold);
    bus.cancelScheduledValues(now);
    bus.setTargetAtTime(level, now, .007);
    bus.setTargetAtTime(1, now + duration, .069);
  }

  playRadioChatter(tone = 'info', message, context) {
    if (!this._running || !this._allow('chatter', .35)) return;
    const urgent = tone === 'danger' || tone === 'urgent';
    // The squad shouts from its own position. Its relative contact
    // direction is spoken, never projected from an unseen attacker.
    const local=message?.category==='CONTACT_DIRECTION' && Number.isFinite(message.x) && Number.isFinite(message.z);
    const pan=local ? this._space(message,300).pan*.68 : 0;
    const duration = message && this._speech?.transmit(message,context,pan);
    if (duration) this._duckField(urgent ? .56 : .72, duration);
    else if (urgent) this._duckField(.68, .18);
    if (!duration || (message?.category !== 'CONTACT_DIRECTION' && !message?.category?.startsWith('AIR_')))
      this._play('radio_squelch', urgent ? .19 : .145, 0, 0, .98 + Math.random() * .04);
    // Confirmation of arrival or resupply is separate from the dry click
    // on order issue. Keep these short replies off an active voice line.
    if (!this._speech?.active && ['BOUNDING_COVER','ENTER_BUILDING','AMMO_RESUPPLY'].includes(message?.category)) {
      this._play('order', .13, 0, .09, 1.21);
    }
  }

  // Accept a subscriber that emits either a tone or a message with a tone.
  attachRadioChatter(subscribeFn) {
    this._detachRadio?.();
    if (this._disposed || typeof subscribeFn !== 'function') return;
    const unsubscribe = subscribeFn((message,context) =>
      this.playRadioChatter(typeof message === 'string' ? message : message?.tone, message, context));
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

  _visible(unit) {
    return !unit.carrierId && (unit.faction === this._faction ||
      (this._faction === 'orelia' ? unit.spottedByOrelia : unit.spottedBySeveria));
  }

  _audibleEvent(ev) {
    // Read live spotting flags. Several ticks may run between movement updates.
    // World impacts are public, but a cookoff identifies the victim, while
    // the event faction identifies the attacker. Match the actual wreck.
    if (ev.kind === 'vehicle_cookoff' && ev.unitId == null) {
      for (const u of this._units.values()) {
        if (u.isVehicle && (u.alive === false || u.destroyed) && u.x === ev.x && u.z === ev.z &&
            this._visible(u)) return true;
      }
      return false;
    }
    if (ev.unitId != null) {
      const unit = this._units.get(ev.unitId);
      if (unit) return this._visible(unit);
    }
    if (!ev.faction || ev.faction === this._faction) return true;
    return ev.type === 'EXPLOSION' || ev.type === 'BUILDING_DAMAGED' || ev.type === 'BUILDING_RUBBLED' ||
      ev.type === 'SMOKE_POP' || ev.type === 'VL_CAPTURED' || ev.type === 'OFFMAP_INCOMING' ||
      ev.type === 'INCOMING_SHELL' || ev.type === 'MORTAR_INCOMING';
  }

  _closestPass(ev, best) {
    // Project the view center onto the finite shot, excluding muzzle and
    // impact. Never fabricate an incoming round from an off-screen extension.
    const dx = ev.toX - ev.fromX, dz = ev.toZ - ev.fromZ;
    const length = Math.hypot(dx,dz);
    if (!(length > 36)) return best;
    const x = this.listenerX - ev.fromX, z = this.listenerZ - ev.fromZ;
    const along = (x*dx + z*dz) / length;
    if (along <= 14 || along >= length-8) return best;
    const near = Math.abs(x*dz - z*dx) / length;
    if (near >= (best?.near ?? 29)) return best;
    const across = (dx*this._cos - dz*this._sin) / length;
    const side = (across*along - (x*this._cos-z*this._sin)) / 31;
    return { near, along, across, side, caliber: ev.caliberMm };
  }

  _flyby({ near, along, across, side, caliber }) {
    const level = Math.max(0, 1-near/29) * clamp(1.2-this.listenerHeight/330, .12, 1);
    if (level < .085 || !this._allow('pass', .126)) return;
    const pan = offset => clamp(side + across*offset,-.90,.90);
    const shell = caliber >= 30;
    const speed = caliber >= 100 ? 990 : 890;
    const rate = (caliber >= 100 ? .78 : .93) + Math.random() * .14;
    const filterSpec = shell
      ? { type: 'lowpass', frequency: distanceLowpassHz(near, this.listenerHeight, false), Q: .7 }
      : { type: 'bandpass', frequency: 3200, Q: .72 };
    this._play(shell ? 'shell_pass' : 'crack', level * (shell ? .36 : .28), pan(-.66),
      along / speed, rate, false, true, pan(.83), filterSpec);
  }

  _impact(target, caliber, travel) {
    if (this._active.size >= 32) return;
    const surface = getTerrainTypeAt(target.x, target.z);
    const impact = surface === 'bridge' ? 'steel' : surface === 'water' || surface === 'ford' ? 'splash'
      : surface === 'asphalt' || surface === 'urban' || surface === 'cobblestone' ? 'chip' : 'grit';
    this._report(impact, target, caliber >= 100 ? .4 : caliber >= 30 ? .26 : .19,
      caliber >= 100 ? 285 : 154, 1, 0, travel);
  }

  consumeEvents(events, buildings = INITIAL_BUILDINGS) {
    if (!this.ctx || !this._running || this.muted || !events?.length || this._disposed) return;
    this._buildings = buildings;
    // A muzzle event and a tracer normally describe the same shot. The muzzle
    // knows the firing weapon (MG, RPG), the tracer supplies the impact point.
    const ordered = [], flashed = new Set();
    let flights, armorFlights, pass, impact, closest = 154 ** 2;
    for (const e of events) {
      if (!e || !this._audibleEvent(e)) continue;
      ordered.push(e);
      if (e.type === 'MUZZLE_FLASH') flashed.add(e.unitId);
      if (e.type === 'CREW_FIRE' && e.weapon !== 'mortar' &&
          Number.isFinite(e.x) && Number.isFinite(e.z) &&
          Number.isFinite(e.targetX) && Number.isFinite(e.targetZ)) {
        pass = this._closestPass({
          fromX: e.x, fromZ: e.z, toX: e.targetX, toZ: e.targetZ,
          caliberMm: e.caliberMm || 100
        }, pass);
      }
      if (e.type !== 'TRACER' || !(e.caliberMm <= 30 || e.caliberMm === 100 || e.caliberMm === 125) ||
          !Number.isFinite(e.toX) || !Number.isFinite(e.toZ) ||
          !Number.isFinite(e.fromX) || !Number.isFinite(e.fromZ)) continue;
      pass = this._closestPass(e, pass);
      if (e.caliberMm >= 30 && e.hit && e.unitId != null) {
        (armorFlights ??= new Map()).set(e.unitId,
          Math.hypot(e.toX-e.fromX, e.toZ-e.fromZ) / (e.caliberMm >= 100 ? 990 : 890));
      }
      if (e.caliberMm >= 100) {
        (flights ??= new Map()).set(e.toX + ',' + e.toZ, Math.hypot(e.toX-e.fromX, e.toZ-e.fromZ) / 990);
      } else {
        // Rank impacts independently of muzzle distance. Only the closest
        // needs a terrain query, even when a whole platoon fires at once.
        const d = (e.toX-this.listenerX) ** 2 + (e.toZ-this.listenerZ) ** 2;
        if (d < closest) { closest = d; impact = e; }
      }
    }
    if (!ordered.length) return;
    // The nearest report gets the first slot in its category. Never reorder
    // the simulation's event list, which is also consumed by the renderer.
    const distanceSq = e => ((e.fromX ?? e.x ?? 0) - this.listenerX) ** 2 +
                            ((e.fromZ ?? e.z ?? 0) - this.listenerZ) ** 2;
    ordered.sort((a, b) => distanceSq(a) - distanceSq(b));
    for (const ev of ordered) {
      const pos = { x: ev.fromX ?? ev.x ?? 0, z: ev.fromZ ?? ev.z ?? 0 };
      switch (ev.type) {
        case 'TOW_START':
        case 'TOW_END':
        case 'CREW_BAILED':
        case 'CREW_RETURNED': {
          if (ev.faction!==this._faction || ev.reason==='blocked' || !this._allow('salvage',.28)) break;
          const {volume,pan}=this._space(pos,102);
          const tow=ev.type.startsWith('TOW');
          this._play('shift',volume*.17,pan,0,tow?1.23:.78);
          this._play('suspension',volume*.13,pan,tow ? .07:.22,tow ? .9:1.16);
          break;
        }
        case 'MISSILE_WARNING':
        case 'GUIDANCE_LOST': {
          // Crew radio is private even when the enemy vehicle is visible.
          if (ev.faction !== this._faction || !this._allow(ev.type,.48)) break;
          if (ev.type === 'GUIDANCE_LOST') {
            this._play('order',.15,0,0,.82,false,true);
            break;
          }
          const pan = Number.isFinite(ev.bearing) ? Math.sin(ev.bearing-(this.listenerYaw || 0))*.55 : 0;
          this._duckField(.43,.24);
          this._play('alert',.23,pan,0,1.24,false,true);
          this._play('alert',.19,pan,.145,1.24,false,true);
          break;
        }
        case 'CREW_FIRE':
          if (ev.weapon === 'mortar') this._report('tube',pos,.68,460);
          else this._report('fieldgun',pos,.83,610);
          break;
        case 'EXPLOSION': {
          // The simulation resolves a tank round on the same tick. Separate
          // the impact by the flight time of its own tracer, even in a volley.
          let flight = ev.kind === 'tank_ap' || ev.kind === 'tank_he' || ev.kind === 'vehicle_cookoff'
            ? flights?.get(ev.x + ',' + ev.z) ?? 0 : 0;
          if (ev.kind === 'vehicle_cookoff') {
            this._report('cookoff', pos, .83, 540, 1, 0, flight + .118);
            break;
          }
          if (ev.kind === 'tank_ap') {
            // Only misses strike the terrain. Hits already emit hull damage or a bounce.
            if (ev.radius < 3) this._impact(pos, 125, flight);
            break;
          }
          if (ev.kind === 'grenade') {
            this._report('grenade',pos,.67,297);
            break;
          }
          if (ev.kind==='strafe') {
            this._impact(pos,30,0);
            break;
          }
          if (ev.kind === 'mortar_he' && !ev.flight) {
            // Use the resolved hit. A launch-time wall clock would drift
            // when the player changes simulation speed or pauses.
            this._report('incoming', pos, .24, 260);
            flight = .119;
          }
          this.playExplosion(pos, ev.caliberMm >= 110 || ev.radius >= 11 ? 'heavy' : 'medium', flight);
          break;
        }
        case 'BUILDING_DAMAGED':
          this._report('chip', pos, .19 + .09 * clamp(ev.stage || 1, 1, 3), 265, 1, 0, .17);
          break;
        case 'HULL_DAMAGE':
          if (ev.amount > 0) this._report('armor_pen', pos, clamp(.21 + ev.amount * .002, .23, .54),
            395, 1, 0, armorFlights?.get(ev.attackerId) ?? flights?.get(ev.x + ',' + ev.z) ?? 0);
          break;
        case 'BUILDING_RUBBLED': this.playExplosion(pos, 'building'); break;
        case 'ERA_BLAST': this.playRicochet(pos, true); break;
        case 'RICOCHET': this.playRicochet(pos, false, armorFlights?.get(ev.attackerId)); break;
        case 'ATGM_LAUNCH':
          this.playAtgmLaunch(pos);
          break;
        case 'SMOKE_POP': this.playSmokePop(pos); break;
        case 'MUZZLE_FLASH':
        case 'TRACER':
        case 'GUNFIRE': {
          const weapon = String(ev.weaponKind ?? ev.weapon ?? '').toLowerCase();
          if (ev.type !== 'TRACER' || !flashed.has(ev.unitId)) {
            if (weapon === 'thermobaric') this._report('breach', pos, .62, 415);
            else if (/atgm|rpg/.test(weapon)) this._report('rocket', pos, .55, 385);
            else if (/autocannon|30mm|ifv|btr/.test(weapon)) this.playGunfire(pos, 'autocannon');
            else if (/at_100mm|100mm|fieldgun/.test(weapon)) this.playGunfire(pos, 'fieldgun');
            else if (/cannon|125|tank|shell/.test(weapon)) this.playGunfire(pos, 'cannon');
            else if (ev.sniper || ev.suppressed) this.playGunfire(pos, ev.sniper ? 'sniper' : 'carbine');
            else if (weapon === 'mg') this.playGunfire(pos,ev.roof?'roofMG':ev.coax?'coaxMG':'mg');
            else this.playGunfire(pos,'rifle');
          }
          break;
        }
        case 'CASUALTY':
        case 'INFANTRY_HIT':
        case 'SUPPRESSION_HIT':
          this.playInfantryHit(pos);
          break;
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
    if (pass) this._flyby(pass);
    if (impact) this._impact({ x: impact.toX, z: impact.toZ }, impact.caliberMm,
      Math.hypot(impact.toX-impact.fromX, impact.toZ-impact.fromZ) / 890);
  }

  resetWrecks() {
    stopJets(this);
    this._speech?.resetTiming?.();
    this._lastPlayed.delete('chatter');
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

  _pressureAtTime(now) {
    const age = Math.max(0, now - this._pressureAt - .35);
    return this._pressure * Math.exp(-age / 1.65);
  }

  _mixEnvironment(now) {
    // Only mix reports admitted by visibility, range, rate and voice checks.
    // A shell in flight must not change the atmosphere before it arrives.
    let pending = 0, shock = 0;
    for (const report of this._arrivals) {
      if (report.at > now) this._arrivals[pending++] = report;
      else {
        const age = Math.max(0,now - report.at - .35);
        const impulse = report.impulse * Math.exp(-age / 1.65);
        if (now - report.at < .14) shock = Math.max(shock, report.muffle);
        this._pressure = Math.min(1,this._pressureAtTime(now) + impulse);
        this._pressureAt = now;
      }
    }
    this._arrivals.length = pending;
    if (shock > .16) this._recovery?.hit(now, shock);
    const amount = this._pressureAtTime(now);
    // Dip natural ambience as a fight builds, then gradually reveal the
    // river and leaves. Leave movement, impacts and radio at full clarity.
    const level = amount < .015 ? 1 : 1 - .79 * amount;
    if (Math.abs(level - this._bedLevel) > .025 || (level === 1 && this._bedLevel < 1)) {
      const tau = level < this._bedLevel ? .095 : .45;
      for (const voice of this._active) {
        if (voice.dry !== undefined) voice.gain.gain.setTargetAtTime(voice.dry * level, now, tau);
      }
      this._bedLevel = level;
    }
    // Dense contact leaves a low diffuse return even between bursts. One
    // soft tail per two seconds, with no new shots or directional information.
    if (amount > .72 && now >= this._washAt && this._active.size < 20 &&
        this._allow('battle_tail', 1.36)) {
      this._play('battle_tail', .092 * amount, 0, .16, .81);
      this._washAt = now + 2.1;
    }
  }

  updateMovement(units, faction, camera, isRunning, strikes=[], tick=0) {
    if (camera) this.setListener(camera.x, camera.z, camera.height, camera.yaw);
    const ctx = this.ctx;
    if (!ctx || this._disposed) return;
    const running = isRunning && !this.muted && ctx.state === 'running';
    if (!running && this._running) this._silence();
    this._running = running;
    if (!this.muted && this._detachRadio && ctx.decodeAudioData && typeof document !== 'undefined' &&
        document.location?.protocol !== 'file:') {
      this._speech ??= new RadioVoice(ctx, this.compressor);
      this._speech.prepare(faction);
      this._speech.prepareContact?.(faction);
      this._speech.prepareFlight?.(faction);
    }
    if (!running) return;
    const now = ctx.currentTime;
    syncJets(this,strikes,tick);
    this._mixEnvironment(now);
    if (now >= this._windAt) {
      this._windSide *= -1;
      const bank = riverBed(this.listenerX,this.listenerZ,this._cos,this._sin);
      const rate = .91 + Math.random() * .14;
      const side = this._windSide * .39;
      this._play('breeze', .029, side, 0, rate);
      if (isOrchard || isAxle) this._play('orchard', .027, -side, .05, rate * .93);
      else if (bank) this._play('river',bank.level,bank.pan,.04,rate*.96);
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
    this._faction = faction;
    this._units.clear();
    for (const unit of units || []) {
      if (!unit) continue;
      this._units.set(unit.id, unit);
      if (!this._visible(unit)) continue;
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
        const previous = this._movement.get(unit.id);
        if (unit.isVehicle && previous?.speed > .75 && !previous.coasting) {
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
      if (unit.isVehicle && (now >= voice.engineAt || now + .035 >= voice.stepAt)) {
        chassisBeat(voice,unit,now);
      }
      if (unit.isVehicle && now >= voice.engineAt) {
        const {rpm,load,change} = driveLoad(voice,speed,wheeled,!!unit.towingId);
        const shift = change > .38 && now >= (voice.shiftAt ?? 0) &&
          Math.floor(voice.speed / (wheeled ? 5 : 3.6)) < Math.floor(speed / (wheeled ? 5 : 3.6));
        const pitch = .79 + .38*rpm + .12*load + Math.random()*.035 - (shift ? .085 : 0);
        const kind = wheeled ? 'motor' : 'diesel';
        this._play(kind, volume * (.092 + .088 * load), pan, 0, pitch);
        if (change >= -.3) voice.coasting = false;
        if (shift) {
          voice.shiftAt = now + .84;
          if (this._active.size<20) this._play('shift',volume*.071,pan,0,wheeled ? 1.14 : .83);
        } else if (change < -1.25 && !voice.coasting) {
          voice.coasting = true;
          this._play('coast', volume*.072, pan, 0, wheeled ? 1.24 : .83);
        }
        voice.engineAt = now + durations[kind] * .48 / pitch;
        voice.speed = speed;
      }
      if (now + .035 < voice.stepAt) continue;
      const delay = Math.max(0, voice.stepAt - now);
      const variation = .88 + Math.random() * .24;
      if (unit.isVehicle) {
        const gear = runningGear(voice,wheeled);
        this._play(gear.kind, volume * gear.gain, pan, delay, variation * gear.pitch);
        const interval = gear.kind === 'bowWave' ? .25 : .104;
        voice.stepAt = now + delay + clamp(.68/speed,interval,.6) * variation;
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
    this._speech?.dispose();
    this._detachRadio?.();
    this._detach();
    this._buffers.clear();
    this._lastVariant.clear();
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null;
  }
}
