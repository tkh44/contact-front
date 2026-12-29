import { trenchSpots } from './trenchOrders.js';
import {
  clampToMap, getCrossingAt, getRiverSample,
  getRiverZCenter, getRiverHalfWidth, getTerrainTypeAt, isWaterAt
} from './mapData.js';
import { isLaurelGate } from './scenario.js';
import { EARTHWORKS, workAvailable, earthworkAt, earthworkSpots } from './earthworks.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { garrisonSite, windowSlots } from './garrison.js';
import { nearbyHedges } from './hedges.js';

const PROP_KIND = { gabion: 'sandbag', sandbags: 'sandbag', jersey: 'jersey', wreck_truck: 'wreck', crates: 'crates' };
const DIRECTIONAL = new Set(['building_wall', 'sandbag', 'jersey', 'wreck', 'hedgerow']);
const LOW_COVER = new Set([...DIRECTIONAL, 'crates', 'trench', 'ditch', 'crater', 'rubble']);
const workSlots = EARTHWORKS.map(work => ({ work, slots: earthworkSpots(work) }));
const ewSpotCache = new WeakMap();
const scratchAlive = [];
const distanceSq = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const crossingAt = getCrossingAt;

export function coverGrade(cover) {
  return cover >= .52 ? 'high' : cover >= .22 ? 'medium' : 'open';
}

// Building edge midpoint, outward normal, and half length.
function edges(x, z, width, depth, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const result = [];
  for (const sign of [-1, 1]) {
    result.push({ x: x + sign*c*width/2, z: z + sign*s*width/2, nx: sign*c, nz: sign*s, half: depth/2 });
    result.push({ x: x - sign*s*depth/2, z: z + sign*c*depth/2, nx: -sign*s, nz: sign*c, half: width/2 });
  }
  return result;
}

function nearbyBuildings(state, center, side=center.faction ?? state?.playerFaction) {
  const nearby = [];
  for (const b of state?.buildings || []) {
    if (b.passable && b.state !== 'rubbled') continue;
    const reach = (b.width + b.depth) / 2 + 13;
    if (Math.abs(b.x-center.x) <= reach && Math.abs(b.z-center.z) <= reach) nearby.push(b);
  }
  const wrecks=state?.wrecks?.[side];
  if (wrecks) for (const w of wrecks) {
    if (distanceSq(w,center)<17**2) nearby.push(w);
  }
  return nearby;
}

function clearGround(p, buildings) {
  if (isWaterAt(p.x, p.z)) return false;
  for (const b of buildings) {
    if (b.state !== 'rubbled' && isInsideBuilding(b, p.x, p.z, 1.35)) return false;
  }
  return true;
}

function spaced(p, taken) {
  // Allow for roundoff when rotating the nominal 1.55 m prop spacing.
  for (const other of taken) if (distanceSq(p, other) < 1.55 ** 2 - 1e-10) return false;
  return true;
}

function slot(x, z, coverKind, coverQuality, coverYaw = null) {
  return { x, z, inMicroCover: coverKind !== 'none', coverKind, coverQuality, coverYaw };
}

function windowSpots(b, yaw, n, unitId, state, ports=null) {
  const lead=unitId && b.garrisonIds?.[1]===unitId
    ? state?.units?.find(u=>u.id===b.garrisonIds[0]) : null;
  return windowSlots(b, yaw, n, unitId, lead?.windowYaw ?? lead?.hullYaw, ports, lead?.windowPorts).map(p =>
    slot(p.x, p.z, b.kind==='fob' ? 'sandbag' : 'building_window', p.coverQuality, p.coverYaw ?? yaw));
}

function crossingSpots(crossing, cx, cz, yaw, n) {
  if (isLaurelGate && Number.isFinite(crossing.cos)) {
    const { cos, sin, halfWidth } = crossing;
    const dx = cx - crossing.x, dz = cz - crossing.z;
    const along = dx * cos + dz * sin;
    const maxLat = Math.max(0.6, halfWidth - 1.5);
    const across = Math.max(-maxLat, Math.min(maxLat, -dx * sin + dz * cos));
    const sign = (Math.sin(yaw) * cos + Math.cos(yaw) * sin) >= 0 ? 1 : -1;
    const rows = Math.ceil(n / 2);
    const colSpread = Math.min(1.2, maxLat * 0.65);
    return Array.from({ length: n }, (_, i) => {
      const a = along + ((rows - 1) / 2 - Math.floor(i / 2)) * 2.1 * sign;
      const lat = Math.max(-maxLat, Math.min(maxLat, across + (n === 1 ? 0 : (i % 2 ? colSpread : -colSpread) * sign)));
      return slot(crossing.x + a * cos - lat * sin, crossing.z + a * sin + lat * cos, 'parapet', 'medium');
    });
  }
  const sign = Math.cos(yaw) >= 0 ? 1 : -1;
  const rows = Math.ceil(n / 2);
  const centerX = Math.max(crossing.minX + 2.6, Math.min(crossing.maxX - 2.6, cx));
  return Array.from({ length: n }, (_, i) => slot(
    centerX + (n === 1 ? 0 : (i % 2 ? 1.2 : -1.2) * sign),
    cz + ((rows-1)/2 - Math.floor(i/2)) * 2.1 * sign, 'parapet', 'medium'));
}

function direction(center, yaw, threatX, threatZ) {
  if (Number.isFinite(threatX) && Number.isFinite(threatZ)) {
    const dx = threatX - center.x, dz = threatZ - center.z;
    const length = Math.hypot(dx, dz);
    if (length > 0) return { x: dx/length, z: dz/length, yaw: Math.atan2(dx, dz) };
  }
  const x = Math.sin(yaw), z = Math.cos(yaw);
  return { x, z, yaw: Math.atan2(x, z) };
}

// Project onto the finite segment, then sample on both sides of the foot.
// The ends are included so the outermost man can cover a corner.
function edgeSlots(edge, center, offset, emit) {
  const { x, z, nx, nz, half } = edge;
  const across = (center.x-x)*nx + (center.z-z)*nz;
  if (Math.abs(across) > 10 || Math.abs(across-offset) > 9.5) return;
  const projected = (center.z-z)*nx - (center.x-x)*nz;
  const foot = Math.min(half, Math.max(-half, projected));
  if ((foot-projected)**2 + across**2 > 100) return;
  const first = Math.max(-5, Math.floor((-half-foot)/1.9));
  const last = Math.min(5, Math.ceil((half-foot)/1.9));
  for (let i = first; i <= last; i++) {
    const t = Math.max(-half, Math.min(half, foot + i*1.9));
    emit(x + nx*offset - nz*t, z + nz*offset + nx*t);
  }
}

function coverCandidates(state, center, buildings, dir, radius, hasThreat) {
  const pool = [];
  function add(x, z, kind, quality, alignment = 1) {
    const p = clampToMap(x, z, 4);
    const d2 = distanceSq(p, center);
    if (d2 > radius*radius || !clearGround(p, buildings)) return;
    const yaw = hasThreat || DIRECTIONAL.has(kind) ? dir.yaw : null;
    const score = (quality === 'high' ? 5 : 3) + 2*alignment - .47*Math.sqrt(d2);
    pool.push({ spot: slot(p.x, p.z, kind, quality, yaw), score });
  }

  for (const pr of state?.props || []) {
    const kind = PROP_KIND[pr.kind];
    if (!kind || !(pr.cover >= .4) || !Number.isFinite(pr.radius) ||
        distanceSq(pr, center) > (radius + pr.radius + 2.3)**2) continue;
    const back = pr.radius + .7;
    for (const side of [-1.55, 0, 1.55]) {
      add(pr.x - dir.x*back + dir.z*side, pr.z - dir.z*back - dir.x*side,
        kind, pr.cover >= .55 ? 'high' : 'medium');
    }
  }

  for (const b of buildings) {
    if (b.kind === 'hull') {
      for (const edge of edges(b.x,b.z,b.width,b.depth,b.rotY)) {
        const shelter=-(edge.nx*dir.x+edge.nz*dir.z);
        if (shelter < .25) continue;
        edgeSlots(edge,center,1.55,(x,z) => add(x,z,'wreck',coverGrade(b.cover),shelter));
      }
      continue;
    }
    const rubble = b.state === 'rubbled';
    for (const edge of edges(b.x, b.z, b.width, b.depth, b.rotY || 0)) {
      const shelter = -(edge.nx*dir.x + edge.nz*dir.z);
      if (!rubble && shelter < -.25) continue;
      edgeSlots(edge, center, rubble ? .35 : 1.55, (x, z) => {
        add(x, z, rubble ? 'rubble' : 'building_wall', rubble ? 'medium' : 'high', Math.max(0, shelter));
      });
      // A 12-person section can stack a second file in the lee of a
      // solid wall. Never extend the bonus around an exposed corner.
      if (!rubble && shelter>.8) edgeSlots(edge,center,3.25,(x,z)=>{
        add(x,z,'building_wall','high',shelter-.38);
      });
    }
  }

  for (const { work, slots } of workSlots) {
    if (!workAvailable(work,state)) continue;
    if (distanceSq(work, center) > (work.rx + 10)**2) continue;
    for (const p of slots) {
      const lip = ((p.x-work.x)*dir.x + (p.z-work.z)*dir.z) / work.rx;
      add(p.x, p.z, work.kind, coverGrade(work.cover), .8 + .2*lip);
    }
  }
  for (const cr of state?.craters || []) {
    if (distanceSq(cr, center) > 9.5**2) continue;
    const r = cr.radius * .72;
    for (let i = 0; i < 8; i++) {
      const angle = dir.yaw + i*Math.PI/4;
      add(cr.x + r*Math.sin(angle), cr.z + r*Math.cos(angle), 'crater', 'medium', .7 + .3*Math.cos(i*Math.PI/4));
    }
    add(cr.x, cr.z, 'crater', 'medium', .65);
  }

  // One station per visible bush. Never interpolate through a gate or move
  // a rifleman into the foliage when the threat changes sides.
  const hedges = nearbyHedges(center.x,center.z);
  for (let i=0; i<hedges.length; i++) {
    const h = hedges[i];
    const dot = h.nx*dir.x + h.nz*dir.z;
    if (!(dot >= 0 ? h.negative : h.positive)) continue;
    const back = dot >= 0 ? -h.lee : h.lee;
    const x = h.x + h.nx*back, z = h.z + h.nz*back;
    if ((x-center.x)**2 + (z-center.z)**2 <= radius*radius)
      add(x, z, 'hedgerow', 'medium', Math.abs(dot));
  }

  for (const f of state?.forests || []) {
    const d = Math.sqrt(distanceSq(f, center));
    if (d > f.radius + radius) continue;
    // Aim for the forward edge when inside a grove, or the nearest arc
    // when approaching from the open. Keep every slot under the canopy.
    const nx = d > f.radius ? (center.x-f.x)/d : dir.x;
    const nz = d > f.radius ? (center.z-f.z)/d : dir.z;
    const advance = Math.min(3, Math.max(0, f.radius - d - 1));
    const x = d > f.radius ? f.x + nx*(f.radius-1) : center.x + nx*advance;
    const z = d > f.radius ? f.z + nz*(f.radius-1) : center.z + nz*advance;
    for (let i = -4; i <= 4; i++) {
      const dx = x-f.x + nz*i*1.9, dz = z-f.z - nx*i*1.9;
      const scale = Math.min(1, (f.radius-.6)/(Math.hypot(dx, dz) || 1));
      add(f.x+dx*scale, f.z+dz*scale, 'forest', 'medium', .65 + .35*(nx*dir.x + nz*dir.z));
    }
  }
  // Stable sort preserves authored source/slot order on a tie.
  return pool.sort((a, b) => b.score - a.score);
}

function terrainGrade(state, p) {
  for (const cr of state?.craters || []) if (distanceSq(cr, p) <= (cr.radius + 1.8)**2) return 'medium';
  for (const f of state?.forests || []) if (distanceSq(f, p) <= f.radius**2) return 'medium';
  const t = getTerrainTypeAt(p.x, p.z);
  return t === 'urban' || t === 'bridge' || t === 'ford' || t === 'forest' ? 'medium' : 'open';
}

// Search outwards only when an intended place is obstructed or occupied.
// The same fallback handles a file squeezed between a riverbank and a wall.
const alternatives = [];
for (let ring = 1; ring <= 6; ring++) {
  for (let i = 0; i < 6*ring; i++) {
    const a = i*Math.PI/(3*ring) + ring*.31;
    alternatives.push({ x: ring*1.67*Math.sin(a), z: ring*1.67*Math.cos(a) });
  }
}

function formationSpot(center, buildings, taken, dx, dz) {
  const p = clampToMap(center.x+dx, center.z+dz, 4);
  if (distanceSq(p, center) <= 10.5**2 && clearGround(p, buildings) && spaced(p, taken)) return p;
  for (const offset of alternatives) {
    const q = clampToMap(center.x+offset.x, center.z+offset.z, 4);
    if (clearGround(q, buildings) && spaced(q, taken)) return q;
  }
  return center;
}

export function computeMicroCoverSpots(state, x, z, facingYaw = 0, count = 6, opts = {}) {
  const n = Math.max(1, Math.min(12, Math.round(count)));
  const center = clampToMap(x, z, 4);
  const crossing = crossingAt(center.x, center.z);
  if (crossing) return crossingSpots(crossing, center.x, center.z, facingYaw, n);

  const work = earthworkAt(center.x, center.z,state);
  if (work) {
    if (state?.battlefieldVersion>=2 && work.kind==='trench')
      return trenchSpots(work,center,n).map(p=>slot(p.x,p.z,'trench',coverGrade(work.cover)));
    const positions = earthworkSpots(work,n);
    // A long line can fit several teams. Fill the bays at the clicked end.
    if (work.bays) positions.sort((a,b) => distanceSq(a,center)-distanceSq(b,center));
    return Array.from({ length: n }, (_, i) => {
      const p = positions[i % positions.length];
      return slot(p.x, p.z, work.kind, coverGrade(work.cover));
    });
  }

  const fob=state?.fieldPosts?.find(p=>isInsideBuilding(p,center.x,center.z));
  if (fob && !opts.exterior) return windowSpots(fob,facingYaw,n,opts.unitId,state);
  const inside = state?.buildings?.find(b => b.garrisonable && b.state !== 'rubbled' &&
    isInsideBuilding(b, center.x, center.z, 2));
  if (inside && !opts.exterior) return windowSpots(inside, facingYaw, n, opts.unitId,state);

  // A preview click can land mid-channel, where no dry formation exists.
  if (isWaterAt(center.x, center.z)) {
    if (isLaurelGate) {
      const r = getRiverSample(center.x, center.z);
      center.x = r.cx + r.nx * (r.halfWidth + 2.5);
      center.z = r.cz + r.nz * (r.halfWidth + 2.5);
    } else {
      const river = getRiverZCenter(center.x);
      center.z = river + (center.z >= river ? 1 : -1)*(getRiverHalfWidth(center.x) + 2.5);
    }
  }
  const dir = direction(center, facingYaw, opts.threatX, opts.threatZ);
  const buildings = nearbyBuildings(state, center, opts.faction);
  const radius = Math.max(0, Math.min(9.5, opts.maxSnapRadius ?? 9.5));
  const spots = [];
  for (const { spot } of coverCandidates(state, center, buildings, dir, radius, opts.hasThreat)) {
    if (spaced(spot, spots)) spots.push(spot);
    if (spots.length === n) return spots;
  }
  const missing = n - spots.length;
  for (let i = 0; i < missing; i++) {
    const rank = missing>8 ? Math.floor(i/2) : i;
    const width = missing>8 ? Math.ceil((missing-i%2)/2) : missing;
    const side = (rank-(width-1)/2)*2.05 + .19*Math.sin(i*2.4);
    const front = (i%2 ? -1.35 : 1.25) + .37*Math.sin(i*1.7 + .6);
    const p = formationSpot(center, buildings, spots, dir.z*side + dir.x*front, -dir.x*side + dir.z*front);
    spots.push(slot(p.x, p.z, 'none', terrainGrade(state, p)));
  }
  return spots;
}

function findThreat(state, unit) {
  let threat = null, bestRank = Infinity, bestDistance = Infinity;
  for (const enemy of state.units || []) {
    if (!enemy.alive || enemy.carrierId || enemy.faction === unit.faction ||
        !(unit.faction === 'orelia' ? enemy.spottedByOrelia : enemy.spottedBySeveria)) continue;
    const d2 = distanceSq(unit, enemy);
    if (d2 > 240**2) continue;
    const rank = enemy.id === unit.targetUnitId ? 0 : enemy.id === unit.autoTargetId ? 1 :
      enemy.id === unit.recentAttackerId ? 2 : 3;
    if (rank < bestRank || (rank === bestRank && d2 < bestDistance)) {
      threat = enemy;
      bestRank = rank;
      bestDistance = d2;
    }
  }
  return { threat, distance: Math.sqrt(bestDistance) };
}

function assign(s, unit, p, role, stance) {
  s.worldX = p.x;
  s.worldZ = p.z;
  s.offsetX = s.coverOffsetX = p.x - unit.x;
  s.offsetZ = s.coverOffsetZ = p.z - unit.z;
  s.coverQuality = p.coverQuality;
  s.inMicroCover = p.inMicroCover;
  s.coverKind = p.coverKind;
  s.coverYaw = p.coverYaw;
  s.boundRole = role;
  s.animStance = stance;
}

export function markSoldierDead(s, unit) {
  s.coverOffsetX = s.worldX - unit.x;
  s.coverOffsetZ = s.worldZ - unit.z;
  s.inMicroCover = false;
  s.coverKind = 'none';
  s.coverYaw = null;
  s.boundRole = 'idle';
  s.animStance = 'dead';
}

function placeCrew(state, unit, alive, pinned, helpers) {
  helpers.positionCrew?.(unit);
  const covered = unit.cover >= .45;
  let kind = 'none';
  if (covered) {
    const prop = state.props?.find(p => PROP_KIND[p.kind] && distanceSq(p, unit) <= (p.radius+4.5)**2);
    kind = earthworkAt(unit.x, unit.z,state)?.kind || PROP_KIND[prop?.kind] ||
      (crossingAt(unit.x, unit.z) ? 'parapet' :
        state.buildings?.some(b => b.state === 'rubbled' && isInsideBuilding(b, unit.x, unit.z, 3)) ? 'rubble' :
        state.craters?.some(c => distanceSq(c, unit) <= (c.radius+2.5)**2) ? 'crater' :
        getTerrainTypeAt(unit.x, unit.z) === 'forest' ? 'forest' : 'none');
  }
  for (const s of alive) {
    s.coverOffsetX = s.offsetX;
    s.coverOffsetZ = s.offsetZ;
    s.inMicroCover = covered;
    s.coverKind = kind;
    s.coverYaw = null;
    s.boundRole = 'idle';
    s.animStance = pinned ? 'pinned' : unit.speed > .1 ? 'walk' : 'crouch';
  }
}

function placeMarch(unit, alive, crossing, buildings, pinned) {
  const stance = pinned ? 'pinned' : unit.order === 'SNEAK' || unit.pose === 'prone' ? 'crawl' :
    unit.pose === 'sprint' || unit.order === 'FAST_MOVE' || unit.order === 'ASSAULT' ||
    unit.moraleState === 'Routed' || unit.moraleState === 'Berserk' ? 'sprint' : 'walk';
  const dx = Math.sin(unit.hullYaw), dz = Math.cos(unit.hullYaw);
  const taken = crossing ? crossingSpots(crossing, unit.x, unit.z, unit.hullYaw, alive.length) : [];
  for (let k = 0; k < alive.length; k++) {
    const file = alive.length > 8;
    const side = file ? (Math.floor(k/2)-(Math.ceil(alive.length/2)-1)/2)*2.1 + (k%2)*.75
      : (k - (alive.length-1)/2)*1.65;
    const front = file ? (k%2 ? -1.5 : 1.45) - Math.abs(side)*.35 : k%2 ? -1.1 : .5;
    const p = taken[k] || formationSpot(unit, buildings, taken, dz*side + dx*front, -dx*side + dz*front);
    if (!crossing) taken.push(p);
    assign(alive[k], unit, slot(p.x, p.z, 'none', 'open'), 'idle', stance);
  }
}

// Work along the rank before breaking formation to avoid a wall or bank.
function rankSpot(unit, buildings, taken, axis, side, front) {
  for (let i = 0; i <= 10; i++) {
    const offset = side + (i%2 ? 1 : -1)*Math.ceil(i/2)*1.7;
    if (Math.abs(offset) > 9) continue;
    const x = unit.x + axis.z*offset + axis.x*front;
    const z = unit.z - axis.x*offset + axis.z*front;
    const p = clampToMap(x, z, 4);
    if (p.x === x && p.z === z && clearGround(p, buildings) && spaced(p, taken)) return p;
  }
  return formationSpot(unit, buildings, taken, axis.z*side + axis.x*front, -axis.x*side + axis.z*front);
}

// A trailing rank can already be inside broad cover even when the sampled
// lip or forward treeline is several metres ahead of it.
function overwatchSpot(state, p, yaw) {
  const work = earthworkAt(p.x, p.z,state);
  if (work) return slot(p.x, p.z, work.kind, coverGrade(work.cover), yaw);
  for (const c of state.craters || []) {
    if (distanceSq(p, c) <= c.radius**2) return slot(p.x, p.z, 'crater', 'medium', yaw);
  }
  for (const f of state.forests || []) {
    if (distanceSq(p, f) <= f.radius**2) return slot(p.x, p.z, 'forest', 'medium', yaw);
  }
  return slot(p.x, p.z, 'none', 'open', yaw);
}

function placeBound(state, unit, alive, dir, buildings) {
  const phase = unit.boundState.phase;
  const wp = unit.waypoints?.[0];
  const axis = direction(unit, unit.hullYaw, wp?.x, wp?.z);
  const pool = coverCandidates(state, unit, buildings, dir, 6.5, true);
  // Allow a half-step closer to a barrier while remaining on its lee side.
  // The standard 2.2 m sandbag radius otherwise puts all three places just
  // beyond the trailing rank when the squad anchor crosses the bags.
  for (const { spot } of pool) {
    if (!['sandbag', 'jersey', 'wreck', 'crates'].includes(spot.coverKind)) continue;
    const depth = (spot.x-unit.x)*axis.x + (spot.z-unit.z)*axis.z;
    const shift = Math.max(-2.55, Math.min(-1.55, depth)) - depth;
    if (!shift || Math.abs(shift) > .5) continue;
    const q = clampToMap(spot.x + axis.x*shift, spot.z + axis.z*shift, 4);
    if (distanceSq(q, unit) <= 6.5**2 && clearGround(q, buildings)) {
      spot.x = q.x;
      spot.z = q.z;
    }
  }
  const taken = [];
  let kind = 'none';
  // Keep a rifleman's file after a casualty. A missing left-hand rifle
  // must not swap every subsequent soldier from covering to sprinting.
  const section = unit.maxCount===12;
  const left = section ? alive.filter(s=>!(s.index & 1)).length : Math.ceil(alive.length/2);
  const ranks = [0,0];
  for (let k = 0; k < alive.length; k++) {
    const file = (section ? alive[k].index : k) & 1;
    const pushing = file === phase;
    const size = file ? alive.length-left : left;
    const rank = ranks[file]++;
    const side = (rank - (size-1)/2)*2.15;
    const front = pushing ? 1.75 + (rank%3)*.48 : -1.6 - (rank%3)*.45;
    let p, best = -Infinity, steer = 0;
    for (const { spot, score } of pool) {
      const sx = spot.x-unit.x, sz = spot.z-unit.z;
      const depth = sx*axis.x + sz*axis.z;
      const lateral = sx*axis.z - sz*axis.x - side;
      if (pushing ? depth < front : depth > -1.5 || depth < -2.6) continue;
      if (!spaced(spot, taken)) continue;
      const value = score - .5*Math.abs(depth-front) - .65*Math.abs(lateral);
      if (value <= best) continue;
      best = value;
      // The advancing file leans toward its next shelter but keeps moving.
      if (pushing) steer = Math.max(-.28, Math.min(.28, lateral));
      else p = spot;
    }
    if (!p) {
      const q = rankSpot(unit, buildings, taken, axis, side + steer, front);
      p = pushing ? slot(q.x, q.z, 'none', 'open') : overwatchSpot(state, q, dir.yaw);
    }
    if (p.inMicroCover && kind === 'none') kind = p.coverKind;
    taken.push(p);
    assign(alive[k], unit, p, pushing ? 'bound' : 'overwatch', pushing ? 'sprint' : 'crouch');
  }
  return kind;
}

function angleDiff(a, b) {
  return Math.atan2(Math.sin(a-b), Math.cos(a-b));
}

// Ranked candidates have no persistent identity. Match the closest pairs
// first, including after a casualty leaves a hole in the formation.
function matchStationarySpots(state, unit, alive, spots, yaw, flip) {
  const old = alive.map(s => slot(s.worldX, s.worldZ, s.coverKind, s.coverQuality,
    s.inMicroCover ? yaw : null));
  const buildings = nearbyBuildings(state, unit);
  if (!old.every(p => distanceSq(p, unit) <= 10.5**2 && clearGround(p, buildings))) return spots;

  // Parapet files fit in either direction. Turning to face the other
  // bank should never send the odd man to the far end of the file.
  if (old.every(p => p.coverKind === 'parapet')) return old;
  const pairs = [];
  for (let i = 0; i < old.length; i++) {
    for (let j = 0; j < spots.length; j++) pairs.push({ i, j, d2: distanceSq(old[i], spots[j]) });
  }
  pairs.sort((a,b) => a.d2 - b.d2);
  // When a threat crosses the rear, stale firing slots are exposed.
  // Match a complete, non-overlapping permutation within the seven-metre
  // move limit. A nearby rifleman can yield a place to a trapped neighbour.
  if (flip) {
    const occupants = [], choices = old.map(()=>[]);
    for (const {i,j,d2} of pairs) if (d2<=49) choices[j].push(i);
    function place(j,seen) {
      for (const i of choices[j]) {
        if (seen.has(i)) continue;
        seen.add(i);
        if (occupants[i]===undefined || place(occupants[i],seen)) {
          occupants[i]=j;
          return true;
        }
      }
      return false;
    }
    if (spots.every((_,j)=>place(j,new Set()))) return occupants.map(j=>spots[j]);
    for (const [i,p] of old.entries()) if (DIRECTIONAL.has(p.coverKind))
      old[i]=slot(p.x,p.z,'none',terrainGrade(state,p));
  }
  const assigned = [], used = new Set();
  const limit = (flip ? 7 : 3.5)**2;
  for (const { i, j, d2 } of pairs) {
    if (d2 > limit) break;
    if (assigned[i] || used.has(j)) continue;
    used.add(j);
    // Stay put unless the new position improves protection or the old
    // lee side is exposed. Small bearing shifts only change aim.
    const improve = spots[j].inMicroCover && (!old[i].inMicroCover ||
      (spots[j].coverQuality === 'high' && old[i].coverQuality !== 'high'));
    assigned[i] = improve || (flip && DIRECTIONAL.has(old[i].coverKind)) ? spots[j] : old[i];
  }
  // Prefer an unfilled hard-cover slot to a nearby soft one. A soldier
  // stranded on the exposed side of a flipped barrier loses its bonus.
  if (flip) for (const { i, j, d2 } of pairs) {
    if (d2 > limit) break;
    if (!used.has(j) && spots[j].coverQuality === 'high' && assigned[i]?.coverQuality !== 'high') {
      assigned[i] = spots[j];
      used.add(j);
    }
  }
  for (let i = 0; i < old.length; i++) {
    if (assigned[i]) continue;
    const p = old[i];
    if (flip && DIRECTIONAL.has(p.coverKind)) old[i] = slot(p.x, p.z, 'none', terrainGrade(state, p));
    assigned[i] = old[i];
  }
  // A retained position may block another move. Propagate holds until
  // every moving soldier has a free slot, preserving minimum separation.
  const held = assigned.filter((p,i) => p === old[i]);
  for (const anchor of held) {
    for (let i = 0; i < assigned.length; i++) {
      if (assigned[i] !== old[i] && !spaced(assigned[i], [anchor])) {
        assigned[i] = old[i];
        held.push(old[i]);
      }
    }
  }
  return assigned;
}

function stationarySpots(state, unit, alive, threat, dir) {
  const { x, z, hullYaw } = unit;
  const n = alive.length;
  const work = earthworkAt(x, z, state);
  if (work) {
    unit.microCoverCache = null;
    // Authored places are indexed by roster. A casualty leaves a gap
    // rather than shifting every survivor into the next trench bay.
    const soldiers = unit.soldiers;
    let aliveMask = 0;
    for (let i = 0; i < soldiers.length; i++) {
      if (soldiers[i].alive) aliveMask |= 1 << i;
    }
    const cached = ewSpotCache.get(unit);
    if (cached && cached.workId === work.id && cached.x === x && cached.z === z &&
        cached.total === soldiers.length && cached.aliveMask === aliveMask) {
      return cached.spots;
    }
    const spots = computeMicroCoverSpots(state, x, z, hullYaw, soldiers.length);
    const filtered = spots.filter((_, i) => soldiers[i].alive);
    if (!crossingAt(x, z)) {
      ewSpotCache.set(unit, { workId: work.id, x, z, total: soldiers.length, aliveMask, spots: filtered });
    }
    return filtered;
  }
  const cache = unit.microCoverCache;
  const settled = cache && Math.hypot(x-cache.x, z-cache.z) <= .05;
  const wreckCount = state.wrecks?.[unit.faction]?.length || 0;
  const craters = state.craters?.length || 0;
  const lastCraterId = craters ? state.craters[craters-1].id : null;
  const bearingChange = cache ? Math.abs(angleDiff(dir.yaw, cache.bearingYaw)) : 0;
  const reorient = cache && state.tick - cache.tick >= 45 &&
    (!!threat !== cache.hasThreat || (threat && bearingChange >= .38));
  if (settled && cache.wreckCount === wreckCount && cache.n === n && craters === cache.craters && cache.lastCraterId === lastCraterId &&
      Math.abs(angleDiff(hullYaw, cache.hullYaw)) < .35 && !reorient) {
    // Track a moving contact without resetting the bearing used for hysteresis.
    if (threat) for (const p of cache.spots) {
      if (p.inMicroCover) p.coverYaw = p.coverYaw == null ? dir.yaw :
        p.coverYaw + .2 * angleDiff(dir.yaw, p.coverYaw);
    }
    return cache.spots;
  }
  let spots = computeMicroCoverSpots(state, x, z, hullYaw, n, {
    exterior: true, faction:unit.faction, threatX: threat?.x, threatZ: threat?.z, hasThreat: !!threat
  });
  // Braking can accumulate more than 5 cm across several ticks. Refresh
  // the search at the new anchor but retain the soldiers' identities.
  const nearby = cache && Math.hypot(x-cache.x,z-cache.z) <= .1;
  let lastMove = nearby ? cache.lastMove : -90;
  if (nearby) {
    const flip = threat && bearingChange >= 1.6 && state.tick - lastMove >= 90;
    spots = matchStationarySpots(state, unit, alive, spots, dir.yaw, flip);
    if (spots.some((p,i) => p.x !== alive[i].worldX || p.z !== alive[i].worldZ)) lastMove = state.tick;
  }
  unit.microCoverCache = { x, z, hullYaw, wreckCount, bearingYaw: dir.yaw, hasThreat: !!threat, n, craters, lastCraterId, tick: state.tick, lastMove, spots };
  return spots;
}

// Called once per simulation tick after spotting. Crew geometry belongs to
// the weapon simulation and is supplied by the caller.
export function updateSquadMicroCover(state, unit, helpers = {}) {
  scratchAlive.length = 0;
  const alive = scratchAlive;
  const soldiers = unit.soldiers || [];
  for (let i = 0; i < soldiers.length; i++) {
    const s = soldiers[i];
    if (s.alive && unit.alive !== false) alive.push(s);
    else markSoldierDead(s, unit);
  }
  const bound = unit.boundState ??= { active: false, phase: 0, phaseTicks: 0 };
  if (unit.carrierId || !alive.length || unit.isVehicle) {
    unit.microCoverCache = null;
    bound.active = false;
    bound.phase = bound.phaseTicks = 0;
    if (unit.carrierId) {
      const seat = slot(unit.x, unit.z, 'none', 'open');
      for (const s of alive) assign(s, unit, seat, 'idle', 'idle');
    }
    return { boundEvent: null };
  }
  const crew = !unit.abandoned && (unit.crewWeapon === 'gun' || unit.crewWeapon === 'mortar');
  const pinned = unit.moraleState === 'Pinned' || unit.moraleState === 'Panicked';
  const moving = unit.speed > .25 && !unit.garrisonBuildingId;
  if (moving || crew || unit.garrisonBuildingId) unit.microCoverCache = null;
  const crossing = crossingAt(unit.x, unit.z);
  const advancing = unit.order === 'ATTACK_MOVE' || unit.order === 'ASSAULT' ||
    (unit.order === 'MOVE' && unit.waypoints?.[0]?.buildingId);
  const canBound = moving && !crew && alive.length >= 3 && !crossing &&
    (unit.maxCount!==12 || alive.some(s=>(s.index&1)!==(alive[0].index&1))) &&
    !pinned && unit.moraleState !== 'Routed' && advancing;
  const { threat, distance } = !crew && (!moving || canBound) ? findThreat(state, unit) : { distance: Infinity };
  const dir = direction(unit, unit.hullYaw, threat?.x, threat?.z);
  const engaged = unit.firingRevealTicks > 0 || !!unit.fireOrder ||
    !!(threat && (threat.id === unit.targetUnitId || threat.id === unit.autoTargetId));
  let boundEvent = null;
  if (canBound && (distance <= 215 || unit.suppression >= 10 || unit.firingRevealTicks > 0)) {
    const starting = !bound.active;
    bound.active = true;
    if (starting) bound.phaseTicks = 0;
    else if (++bound.phaseTicks === 90) {
      bound.phase ^= 1;
      bound.phaseTicks = 0;
    }
    const coverKind = placeBound(state, unit, alive, dir, nearbyBuildings(state, unit));
    if (starting || (!bound.phaseTicks && coverKind !== 'none')) boundEvent = { coverKind, boundPhase: bound.phase };
    return { boundEvent };
  }

  bound.active = false;
  bound.phase = bound.phaseTicks = 0;
  if (crew) {
    placeCrew(state, unit, alive, pinned, helpers);
  } else if (moving) {
    const cut=state.battlefieldVersion>=2 && !crossing && earthworkAt(unit.x,unit.z,state);
    const wp=unit.waypoints?.[0];
    if (cut?.kind==='trench' && wp && earthworkAt(wp.x,wp.z,state)===cut) {
      const spots=trenchSpots(cut,unit,soldiers.length);
      for (let i=0;i<soldiers.length;i++) {
        const p=spots[i];
        if (soldiers[i].alive) assign(soldiers[i],unit,slot(p.x,p.z,'trench',coverGrade(cut.cover)),
          'idle',pinned ? 'pinned' : unit.order==='SNEAK' ? 'crawl' : 'walk');
      }
    } else placeMarch(unit, alive, crossing, crossing ? [] : nearbyBuildings(state, unit), pinned);
  } else {
    const building = unit.garrisonBuildingId && garrisonSite(state,unit.garrisonBuildingId);
    const spots = building ? windowSpots(building, unit.windowYaw ?? unit.hullYaw, alive.length, unit.id, state, unit.windowPorts) :
      stationarySpots(state, unit, alive, threat, dir);
    const role = building ? 'garrison' : engaged || distance <= 180 ? 'overwatch' : 'idle';
    for (let k = 0; k < alive.length; k++) {
      const p = spots[k];
      if (building && !unit.windowPorts && building.kind!=='fob' && engaged && threat &&
          (threat.id===unit.autoTargetId || threat.id===unit.targetUnitId)) {
        const aim=Math.atan2(threat.x-p.x,threat.z-p.z);
        const delta=aim-p.coverYaw;
        // Guards on the far flank keep their watch until the threat closes.
        if (Math.cos(delta)>.54 || distance<21) p.coverYaw=aim+.14*Math.sin(-delta);
      }
      const crouch = building ? building.kind==='fob' || engaged : LOW_COVER.has(p.coverKind) || role === 'overwatch' ||
        unit.pose === 'crouched' || unit.pose === 'atgm';
      const stance = pinned || (!building && unit.pose === 'prone') ? 'pinned' : crouch ? 'crouch' : 'idle';
      assign(alive[k], unit, p, role, stance);
    }
  }
  return { boundEvent };
}
