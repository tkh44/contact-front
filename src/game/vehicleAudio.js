import { getTerrainTypeAt } from './mapData.js';

const road = {roll:1, pitch:1, resistance:0};
const deck = {roll:1.18, pitch:1.12, resistance:0};
const earth = {roll:.82, pitch:.83, resistance:.095};
const rough = {roll:1.03, pitch:.9, resistance:.16};
const wet = {roll:.93, pitch:.78, resistance:.21};
const surfaces = {
  asphalt:road, urban:road, bridge:deck, cobblestone:rough, trail:rough,
  forest:rough, mud_road:rough, water:wet, ford:wet
};

// Sample only the two audible vehicles on an engine or tread beat. The
// simulation's Y follows bridge decks and earthworks. A steady climb loads
// the engine, while a change of slope compresses the suspension.
export function chassisBeat(voice, unit, now) {
  const {x,y,z,speed} = unit;
  const last = voice.chassis;
  const distance = last ? Math.hypot(x-last.x,z-last.z) : 0;
  const continuous = last && distance <= 6 && now-last.at < 1.2;
  if (continuous && distance < .14) return;
  const surface = surfaces[getTerrainTypeAt(x,z)] || earth;
  const grade = continuous && Number.isFinite(y) && Number.isFinite(last.y)
    ? Math.max(-.3, Math.min(.3, (y-last.y)/distance)) : 0;
  const path = continuous ? last.path + distance : 0;
  const seam = continuous && surface !== last.surface;
  // Spacing of joints and ruts is in metres. A stopped or restored vehicle
  // cannot keep triggering bumps, and a missed beat never queues a backlog.
  const spacing = surface === deck ? 8 : surface === rough ? 5.8 : 0;
  const joint = continuous && spacing && Math.floor(path/spacing) > Math.floor(last.path/spacing);
  const jolt = continuous && Math.abs(grade-last.grade) > .095;
  const bumped = speed > 1.8 && continuous && now >= last.ready && (seam || joint || jolt);
  voice.chassis = {
    x,y,z,grade,surface,at:now,path:seam ? 0 : path,
    ready:bumped ? now+.53 : continuous ? last.ready : now
  };
  if (bumped) voice.compression = surface === wet ? 'bowWave' : 'suspension';
  else if (!continuous) voice.compression = null;
}

export function driveLoad(voice, speed, wheeled, towing=false) {
  const rpm = Math.min(1, speed / (wheeled ? 13 : 9));
  const {surface,grade} = voice.chassis;
  const change = voice.speed ? speed-voice.speed : 0;
  const load = Math.max(0, Math.min(1, rpm + change*.17 + grade*1.3 + surface.resistance + (towing ? .34 : 0)));
  return {rpm,load,change};
}

export function runningGear(voice,wheeled) {
  const {surface} = voice.chassis;
  const compression = voice.compression;
  voice.compression = null;
  if (compression) return {kind:compression,gain:wheeled ? .092 : .113,pitch:wheeled ? 1.10 : .82};
  if (surface === wet) return {kind:'bowWave',gain:.056,pitch:wheeled ? 1.08 : .84};
  return {kind:wheeled ? 'tyre' : 'track',gain:(wheeled ? .051 : .078)*surface.roll,pitch:surface.pitch};
}

export const mechanicalSeconds = {suspension:.36, bowWave:.47, shift:.24};

export function mechanicalSound(kind, layer, ring, rand) {
  if (kind === 'suspension') {
    // Two dull hits with a lightly rattling spring on the rebound.
    layer(0,.91,64,340,.048,.004);
    ring(.005,.47,103+rand()*15,.046);
    layer(.018,.32,486,2560,.018,.006);
    layer(.072,.61,76,450,.041,.008);
    ring(.082,.18,624+rand()*32,.023);
    layer(.096,.25,840,3280,.026,.006);
  } else if (kind === 'bowWave') {
    layer(0,.79,89,541,.103,.024);
    layer(.025,.52,730,4810,.097,.038);
    for (let i=0;i<9;i++) layer(.035+rand()*.17,.14,469,3900,.021,.007);
  } else {
    layer(0,.7,95,448,.029,.007);
    ring(.007,.46,220+rand()*25,.022);
    layer(.042,.44,221,1718,.014);
    ring(.044,.24,571,.017);
    layer(.078,.36,153,762,.022);
  }
}
