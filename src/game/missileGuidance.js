import { getElevationAt } from './mapData.js';
import { segmentIntersectsBox2D, isInsideBuilding } from './buildingFootprint.js';
import { terrainObstruction } from './terrainSight.js';

// One repeatable sighting error per round. Never advance the battle RNG, or
// roll again at impact. The only way to hit is to cross the vehicle envelope.
function launch(state, p, operator) {
  let h = state.seed | 0;
  for (let i = 0; i < p.id.length; i++) h = Math.imul(h ^ p.id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  const bias = ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  const forward = Math.hypot(p.vx, p.vz) || 1;
  const rightX = p.vz / forward || 0, rightZ = -p.vx / forward || 0;
  const range = p.launchRange;
  // A full climb at the minimum launch range leaves too little room to dive.
  const lift = p.topAttack ? .42 * Math.min(1,range/55) : .13;
  const x = p.x + p.vx * range / p.speed;
  const y = p.y + p.vy * range / p.speed;
  const z = p.z + p.vz * range / p.speed;
  // Launch elevation is part of the firing solution, not a midair turn.
  setVelocity(p, p.vx, p.vy + lift * forward, p.vz);
  return {
    x, y, z, spread: Math.min(2, range * .014),
    rightX, rightZ, bias, lift, blind: 0, buildingId: operator?.garrisonBuildingId ?? null
  };
}

function setVelocity(p, x, y, z) {
  const k = p.speed / Math.hypot(x, y, z);
  p.vx = x * k;
  p.vy = y * k;
  p.vz = z * k;
}

// Clip the swept segment vertically to the roof before intersecting the
// rotated footprint. This catches both a thin wall and a diving roof strike.
function firstBuilding(state, a, b, skipId) {
  let first = null;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  for (const wall of state.buildings) {
    if (wall.passable || wall.state === 'rubbled' || (skipId && wall.id === skipId)) continue;
    const reach = (wall.width + wall.depth) * .5;
    if (Math.abs(wall.x - a.x) > reach + Math.abs(dx) || Math.abs(wall.z - a.z) > reach + Math.abs(dz)) continue;
    const roof = getElevationAt(wall.x, wall.z, state) + wall.height;
    if (Math.min(a.y, b.y) > roof) continue;
    const start = a.y > roof ? (roof - a.y) / dy : 0;
    const end = b.y > roof ? (roof - a.y) / dy : 1;
    const hit = {};
    if (!segmentIntersectsBox2D(a.x + dx * start, a.z + dz * start,
      a.x + dx * end, a.z + dz * end, wall, 0, hit)) continue;
    const t = start + hit.t * (end - start);
    if (!first || t < first.t) first = { t, kind: 'building', buildingId: wall.id };
  }
  return first;
}

function obscured(state, eye, target) {
  const dx = target.x - eye.x, dz = target.z - eye.z;
  const lengthSq = dx * dx + dz * dz || 1;
  for (const cloud of state.smokes) {
    if (cloud.density < .25 || cloud.ttl <= 0) continue;
    const x = cloud.x - eye.x, z = cloud.z - eye.z;
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / lengthSq));
    if ((x - t * dx) ** 2 + (z - t * dz) ** 2 <= (.92 * cloud.radius) ** 2) return true;
  }
  // terrainObstruction adds 2.1 m to obtain the eye height.
  if (terrainObstruction(state, eye, target)) return true;
  return !!firstBuilding(state, { x: eye.x, y: eye.y + 2.1, z: eye.z },
    { x: target.x, y: target.y + 2, z: target.z }, eye.garrisonBuildingId);
}

function steer(p, x, y, z, dt) {
  const len = Math.hypot(x, y, z);
  const dot = p.vx * x + p.vy * y + p.vz * z;
  if (dot <= 0) return false; // Never turn around for a second pass.
  const angle = Math.acos(Math.min(1, dot / (p.speed * len)));
  const limit = (p.topAttack ? 1.5 : 1.05) * dt;
  if (angle <= limit) setVelocity(p, x, y, z);
  else {
    const a = Math.sin(angle - limit) / p.speed, b = Math.sin(limit) / len;
    setVelocity(p, a * p.vx + b * x, a * p.vy + b * y, a * p.vz + b * z);
  }
  return true;
}

function track(state, p, target, operator, dt) {
  const g = p.guidance;
  const manual = !p.topAttack;
  if (!target || (manual && (!operator?.alive || operator.abandoned || operator.carrierId ||
      operator.stunnedTicks || ['Routed', 'Panicked'].includes(operator.moraleState)))) g.broken = true;
  const eye = manual ? operator : { x: p.x, y: p.y - 2.1, z: p.z, garrisonBuildingId: g.buildingId };
  const suppressed = manual && operator && (operator.suppression >= 58 || operator.moraleState === 'Pinned' ||
    (!operator.isVehicle && operator.speed > .5));
  const unseen = manual && (operator?.faction === 'orelia'
    ? target?.spottedByOrelia === false : target?.spottedBySeveria === false);
  if (g.broken || suppressed || unseen || obscured(state, eye, target)) {
    // Finish the programmed descent on the last fix. Neither the hidden
    // position nor the target's new velocity can influence this path.
    g.blind += dt;
    if (g.blind >= .5 - 1e-8) g.broken = true;
  } else {
    g.blind = 0;
    // A sustained track follows the last seen position with finite response
    // time. Transverse movement drags the aim behind the hull.
    const response = dt / (dt + (manual ? .32 : .23));
    g.x += (target.x - g.x) * response;
    g.z += (target.z - g.z) * response;
    g.y = target.y + 1.5;
    const stress = manual ? (operator.suppression || 0) / 45 : 0;
    g.spread = Math.min(2, .014 * p.launchRange) * (1 + stress) + .065 * (target.speed || 0);
  }
  const error = g.bias * (g.spread + g.blind * 1.25);
  const dx = g.x + g.rightX * error - p.x;
  const dz = g.z + g.rightZ * error - p.z;
  const lift = (dx * dx + dz * dz) * g.lift / p.launchRange;
  if (!steer(p, dx, g.y - p.y + lift, dz, dt)) g.broken = true;
  return !g.broken && !g.blind;
}

function collision(state, p, to, target) {
  const dx = to.x - p.x, dy = to.y - p.y, dz = to.z - p.z;
  let hit = firstBuilding(state, p, to, p.guidance.buildingId);
  // First entry into a 1.85 m hull envelope, compared with the wall
  // interception along the same tick. A flyby cannot score by proximity.
  for (const hull of state.units ?? (target ? [target] : [])) {
    if (hull !== target && (!hull.alive || !hull.isVehicle || hull.id === p.attackerId)) continue;
    const x = hull.x - p.x, y = hull.y + 1.5 - p.y, z = hull.z - p.z;
    if (Math.abs(x)>Math.abs(dx)+1.85 || Math.abs(z)>Math.abs(dz)+1.85) continue;
    const lengthSq = dx * dx + dy * dy + dz * dz;
    const projection = (dx * x + dy * y + dz * z) / lengthSq;
    const outside = (x * x + y * y + z * z - 1.85 ** 2) / lengthSq;
    const disc = projection * projection - outside;
    if (disc >= 0) {
      const t = outside <= 0 ? 0 : projection - Math.sqrt(disc);
      if (t >= 0 && t <= 1 && (!hit || t < hit.t)) hit = { kind: 'vehicle', t, unitId:hull.id };
    }
  }
  // Sample the actual relief, including bridge lips, then refine the impact.
  const below = t => p.y + dy * t <= getElevationAt(p.x + dx * t, p.z + dz * t, state);
  for (const t of [.5, 1]) {
    if (!below(t)) continue;
    let low = t - .5, high = t;
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      if (below(mid)) high = mid;
      else low = mid;
    }
    if (!hit || high <= hit.t) hit = { kind: 'terrain', t: high };
    break;
  }
  return hit;
}

// Called after the simulation decrements ttl. Only the projectile is mutated,
// including its serializable tracker. Damage and events belong to the caller.
export function stepMissile(state, p, target, operator, dt) {
  const g = p.guidance ??= launch(state, p, operator);
  if (target?.alive === false) target = null;
  p.guidanceLost = !track(state, p, target, operator, dt);
  const to = { x: p.x + p.vx * dt, y: p.y + p.vy * dt, z: p.z + p.vz * dt };
  const hit = collision(state, p, to, target);
  const t = hit?.t ?? 1;
  p.x += (to.x - p.x) * t;
  p.y += (to.y - p.y) * t;
  p.z += (to.z - p.z) * t;
  if (g.buildingId && !isInsideBuilding(state.buildings.find(b => b.id === g.buildingId), p.x, p.z)) {
    g.buildingId = null;
  }
  if (!hit && p.ttl > 0) return null;
  return { kind: hit?.kind || 'expired', x: p.x, y: p.y, z: p.z, ...(hit?.buildingId ? { buildingId: hit.buildingId } : {}),
    ...(hit?.unitId ? {unitId:hit.unitId} : {}) };
}
