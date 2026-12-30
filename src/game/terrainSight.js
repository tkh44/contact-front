import { createBloodSight } from './bloodSight.js';
import { MAP_BOUNDS, INITIAL_FORESTS, INITIAL_BUILDINGS, getElevationAt, getTerrainTypeAt } from './mapData.js';

// Terrain and forest footprints are fixed for the life of a battle. Sample
// each cell once, so spotting and weapon checks share allocation-free rays.
const CELL = 2;
const WOOD_DEPTH = 22;
const { minX, minZ, width, depth } = MAP_BOUNDS;
const cols = width / CELL + 1;
const rows = depth / CELL + 1;
function sampleHeights(state) {
  const grid = new Float32Array(rows * cols);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      grid[j * cols + i] = getElevationAt(minX + i * CELL, minZ + j * CELL,state);
    }
  }

  return grid;
}
const currentHeights=sampleHeights();
let previousHeights;
function rasterize(groves) {
  const mask = new Uint8Array(rows * cols);
  for (const { x, z, radius } of groves) {
    const left = Math.max(0, Math.ceil((x - radius - minX) / CELL));
    const right = Math.min(cols - 1, Math.floor((x + radius - minX) / CELL));
    const top = Math.max(0, Math.ceil((z - radius - minZ) / CELL));
    const bottom = Math.min(rows - 1, Math.floor((z + radius - minZ) / CELL));
    for (let j = top; j <= bottom; j++) {
      const pz = minZ + j * CELL;
      for (let i = left; i <= right; i++) {
        const px = minX + i * CELL;
        if ((px - x) ** 2 + (pz - z) ** 2 > radius * radius) continue;
        // Clearings and roads cut through overlapping woodland circles.
        const type = getTerrainTypeAt(px, pz);
        if (type === 'forest' || type === 'field') mask[j * cols + i] = 1;
      }
    }
  }
  return mask;
}

const mapWoods = rasterize(INITIAL_FORESTS);
// Hosted solo workers can receive this kernel. Unbundled modules and
// browsers without Wasm SIMD retain the same JS midpoint rules.
const cast = typeof __SIGHT_WASM__ === 'string' &&
  cols === 481 && rows === 321 && minX === -480 && minZ === -320 && CELL === 2 && WOOD_DEPTH === 22
  ? createBloodSight(__SIGHT_WASM__, currentHeights, mapWoods, INITIAL_BUILDINGS) : null;

export const packObservers = cast?.packObservers;

// A battle fixes the layout. Damage, occupants and rubble remain dynamic.
const layouts = new WeakMap();
export const buildingCandidates = cast?.candidates ? (buildings,x1,x2,z1,z2) => {
  if (buildings.length !== INITIAL_BUILDINGS.length) return null;
  let standard = layouts.get(buildings);
  if (standard === undefined) {
    standard = buildings.every((b,i)=>{
      const ref = INITIAL_BUILDINGS[i];
      return b.x===ref.x && b.z===ref.z && b.width===ref.width && b.depth===ref.depth;
    });
    layouts.set(buildings,standard);
  }
  return standard ? cast.candidates(x1,x2,z1,z2) : null;
} : null;

const masks = new WeakMap([[INITIAL_FORESTS, mapWoods]]);
function woodsFor(groves) {
  if (!groves.length) return null;
  let mask = masks.get(groves);
  if (!mask) {
    // A new game gets its own copy of the map objects. Reuse the raster
    // unless the caller supplied a different set of groves.
    const standard = groves.length === INITIAL_FORESTS.length && groves.every((g, i) => {
      const f = INITIAL_FORESTS[i];
      return g.x === f.x && g.z === f.z && g.radius === f.radius;
    });
    mask = standard ? mapWoods : rasterize(groves);
    masks.set(groves, mask);
  }
  return mask;
}

export function terrainObstruction(state, viewer, target, hit = null) {
  const dx = target.x - viewer.x, dz = target.z - viewer.z;
  const length = Math.sqrt(dx * dx + dz * dz);
  if (length <= CELL) return null;
  const fromY = (viewer.y ?? getElevationAt(viewer.x, viewer.z,state)) + 2.1;
  const toY = (target.y ?? getElevationAt(target.x, target.z,state)) + 2.1;
  const heights=state?.combatVersion===1 && state.mapId==='map01'
    ? (previousHeights??=sampleHeights(state)) : currentHeights;
  const woods = length >= WOOD_DEPTH && woodsFor(state?.forests ?? INITIAL_FORESTS);
  const steps = Math.ceil(length / CELL);
  const spacing = length / steps;
  if (cast && heights === currentHeights && (!woods || woods === mapWoods) &&
      viewer.x >= minX && viewer.x <= MAP_BOUNDS.maxX && viewer.z >= minZ && viewer.z <= MAP_BOUNDS.maxZ &&
      target.x >= minX && target.x <= MAP_BOUNDS.maxX && target.z >= minZ && target.z <= MAP_BOUNDS.maxZ) {
    const t = cast(viewer.x, viewer.z, dx, dz, fromY, toY, steps, spacing, woods);
    if (t === 0) return null;
    if (hit) hit.t = Math.abs(t);
    return t > 0 ? 'RIDGE' : 'WOODS';
  }
  let wooded = 0;
  // Equal midpoint samples give both directions the same terrain and avoid
  // charging either endpoint for a whole extra cell at a treeline.
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const col = Math.round((viewer.x + dx * t - minX) / CELL);
    const row = Math.round((viewer.z + dz * t - minZ) / CELL);
    const index = row * cols + col;
    const clearance = fromY + t * (toY - fromY) - heights[index];
    if (clearance <= 0) {
      if (hit) hit.t = t;
      return 'RIDGE';
    }
    if (woods && woods[index] && clearance <= 8) {
      if (++wooded * spacing >= WOOD_DEPTH) {
        if (hit) hit.t = t;
        return 'WOODS';
      }
    } else {
      wooded = 0;
    }
  }
  return null;
}
