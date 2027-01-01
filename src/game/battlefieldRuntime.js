// A rendering plan has no player, chapter, seed, ownership or mutable match
// state. Compile the same source in the build check, the worker and offline.
import { rasterizeRoads } from './roadSurface.js';

export const SURFACE_VERSION = 1;

function check(ok, id, message) {
  if (!ok) throw new Error('Battlefield '+id+' · '+message);
}

function segment(road) {
  const {kind,x1,z1,x2,z2,halfWidth} = road;
  return {kind,x1,z1,x2,z2,halfWidth};
}

// Only the renderer's footprint fields belong in this package. In particular
// never capture occupation, hit points or subsequent damage from a match.
function footprint({ id, kind, x, z, width, depth, rotY = 0 }) {
  return { id, kind, x, z, width, depth, rotY };
}

export function compileBattlefield(source) {
  const {id, bounds, roads, tracks, buildings, lighting, water, tacticalLight} = source;
  return readBattlefield({
    version:SURFACE_VERSION, id, bounds:{...bounds}, water,
    lighting, tacticalLight, roads:roads.map(segment), tracks:tracks.map(segment),
    buildings:buildings.map(footprint)
  }, id);
}

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function readBattlefield(plan, expectedId) {
  const {id, bounds, roads, tracks, buildings, version, lighting, water, tacticalLight} = plan;
  check(version === SURFACE_VERSION, id, 'unsupported surface version');
  check(typeof id === 'string' && id.length && id === expectedId, id, 'wrong map for '+expectedId);
  const {minX,minZ,maxX,maxZ,width,depth} = bounds;
  check([minX,minZ,maxX,maxZ,width,depth].every(Number.isSafeInteger) &&
    maxX-minX === width && maxZ-minZ === depth && width>0 && depth>0 &&
    width<=4096 && depth<=4096, id, 'invalid surface bounds');
  check(['inland','river','gorge'].includes(water), id, 'unknown river profile');
  check([roads,tracks,buildings].every(Array.isArray),id,'missing geometry');
  for (const r of [...roads,...tracks]) {
    // Campaign water barriers are non-painting geometry. Segments crossing
    // the boundary are clipped by the rasterizer, not clamped at their ends.
    check(['asphalt','cobblestone','mud_road','trail','water'].includes(r.kind) &&
      [r.x1,r.z1,r.x2,r.z2,r.halfWidth].every(Number.isFinite) && r.halfWidth>0, id, 'invalid surface segment');
  }
  // The simulation stores building occlusion in a single 32-bit mask.
  check(buildings.length <= 32, id, 'more than 32 building footprints');
  const ids = new Set();
  for (const b of buildings) {
    check(typeof b.id==='string' && b.id.length && !ids.has(b.id) &&
      [b.x,b.z,b.width,b.depth,b.rotY].every(Number.isFinite) && b.width>0 && b.depth>0, id, 'invalid footprint '+b.id);
    ids.add(b.id);
  }
  const {background, fog, hemisphere, sun, rim} = lighting;
  check([sun.direction,rim.position].every(v=>Array.isArray(v) && v.length===3) &&
    [background, fog.color, fog.density, hemisphere.sky, hemisphere.ground, hemisphere.intensity,
      sun.color,sun.intensity,...sun.direction,rim.color,rim.intensity,...rim.position,
      tacticalLight.sun,tacticalLight.hemisphere].every(Number.isFinite) &&
    Math.hypot(...sun.direction)>0, id, 'invalid lighting');
  return freeze(structuredClone(plan));
}

export function paintBattlefield(plan) {
  return rasterizeRoads(plan);
}
