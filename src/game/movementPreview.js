import { flagAt, markObjective } from './objectiveOrders.js';
import { canEnter } from './garrison.js';
import { isLaurelGate, mapId } from './scenario.js';
import {
  PONTOON_BOUNDS, BRIDGE_BOUNDS, CROSSINGS, getCrossingAt,
  isOnBridge, isOnFord, isWaterAt, isOnFootbridge, normalizeMobilityType
} from './mapData.js';
import { canAssaultVehicle } from './armor.js';
import { projectRoutes, getUnitDefinition } from './simCore.js';
import { orderProblems } from './commandPlan.js';

// Normalize pointer input before recording the order. Existing replay and AI
// coordinates keep their original meaning, including deliberate deck offsets.
export function groundOrder(state, raw) {
  const cmd=markObjective(state,raw);
  if (state.phase!=='battle' || cmd.cmd!=='ORDER_UNITS' ||
      cmd.buildingId || cmd.targetUnitId || cmd.objectiveId ||
      !['MOVE','ATTACK_MOVE','SNEAK','FAST_MOVE','ASSAULT'].includes(cmd.orderType) ||
      !Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return cmd;
  if (isOnFootbridge(cmd.x,cmd.z)) return {...cmd,footOnly:true};
  if (!isWaterAt(cmd.x,cmd.z)) return cmd;
  if (mapId==='siversk') {
    for (const span of [PONTOON_BOUNDS,BRIDGE_BOUNDS]) {
      if (cmd.z>=span.minZ && cmd.z<=span.maxZ &&
          Math.abs(cmd.x-span.centerX)<(span===PONTOON_BOUNDS?39:55)) return {...cmd,x:span.centerX};
    }
    return cmd;
  }
  if (isLaurelGate) {
    let best=null, bestAcross=42;
    for (const c of CROSSINGS) {
      if (c.kind!=='bridge') continue;
      const dx=cmd.x-c.x, dz=cmd.z-c.z;
      const along=dx*c.cos+dz*c.sin;
      const across=Math.abs(-dx*c.sin+dz*c.cos);
      if (Math.abs(along)<=c.halfLength+6 && across<bestAcross) {
        bestAcross=across;
        const clamped=Math.max(-c.halfLength+2,Math.min(c.halfLength-2,along));
        best={x:c.x+clamped*c.cos,z:c.z+clamped*c.sin};
      }
    }
    if (best) return {...cmd,x:best.x,z:best.z};
  }
  return cmd;
}

export function crossingNotice(group, point, cmd) {
  const vehicle = group.find(u=>u.isVehicle);
  if (vehicle && isOnFootbridge(point.x,point.z)) return 'Footbridge · Infantry only';
  const heavy = group.find(u=>u.isVehicle && u.mobility!=='amphibious');
  if (heavy && isOnFord(point.x,point.z)) {
    const who = group.length===1 ? heavy.shortName : 'Non-amphibious vehicles';
    return who + (cmd.objectiveId ? ' cannot ford · Covering the bank' : ' cannot ford · Use a bridge');
  }
  if (!isWaterAt(point.x,point.z)) return '';
  if (cmd.x!==point.x || cmd.z!==point.z) {
    if (isLaurelGate) return 'Water · Snapped to bridge';
    return cmd.x===PONTOON_BOUNDS.centerX ? 'Water · Snapped to pontoon' : 'Water · Snapped to span';
  }
  return 'Water · Nearest accessible ground';
}

// Classify deep-water right-click-drag orders for the live HUD tag and snapped ghost marker.
// Preserves crossingNotice() verbatim for existing tests and radio chatter.
export function waterDragReadout(group, point, cmd, destination, warning = crossingNotice(group, point, cmd)) {
  if (isWaterAt(point.x, point.z)) {
    if (destination && isOnFord(destination.x, destination.z)) {
      return { snapKind: 'ford', label: 'WATER · SNAPS TO FORD' };
    }
    if ((cmd && (cmd.x !== point.x || cmd.z !== point.z)) || (destination && isOnBridge(destination.x, destination.z))) {
      return { snapKind: 'bridge', label: 'WATER · SNAPS TO BRIDGE' };
    }
    if (destination) {
      return { snapKind: 'bank', label: 'WATER · STOPS AT BANK' };
    }
    return { snapKind: 'blocked', label: 'WATER · BLOCKED' };
  }
  if (!warning) return null;
  return { snapKind: destination ? 'crossing' : 'blocked', label: warning.toUpperCase() };
}

// Rank mobility classes from least to most constrained so mixed-group previews
// reflect the vehicle/armor detour rather than an infantry-only shortcut.
function mobilityRank(u) {
  if (!u?.isVehicle) return 0;
  const mob = normalizeMobilityType(u);
  return mob === 'wheeled' ? 3 : mob === 'tracked' ? 2 : mob === 'amphibious' ? 1 : 2;
}

function selectPreviewUnit(units) {
  let best = units[0], bestRank = mobilityRank(best);
  for (let i = 1; i < units.length; i++) {
    const rank = mobilityRank(units[i]);
    if (rank > bestRank) {
      best = units[i];
      bestRank = rank;
    }
  }
  return best;
}

const cache=new WeakMap();
const HOVER_QUANT_M = 1.5;
const HOVER_RING_SIZE = 16;
// Simulate order acceptance only. A queued hover includes its approach and
// prior Shift legs. Replacing/undoing any pending order invalidates the cache.
export function movementPreview(state, group, mode, aim, pending=[], queue=false, facingYaw) {
  pending ??= [];
  const units=mode==='SNEAK' ? group.filter(canEnter) : group;
  if (!units.length || state?.phase!=='battle' || !aim || aim.left) return null;
  const unit=selectPreviewUnit(units), ids=units.map(u=>u.id);
  const qx=Math.round(aim.x/HOVER_QUANT_M), qz=Math.round(aim.z/HOVER_QUANT_M);
  const hasFacing=Number.isFinite(facingYaw);
  const water=isWaterAt(aim.x,aim.z);
  const crossing=getCrossingAt(aim.x,aim.z);
  const flag=flagAt(state,aim.x,aim.z);
  let bucket=cache.get(state);
  if (!bucket || bucket.tick!==state.tick || bucket.mode!==mode || bucket.queue!==queue ||
      bucket.facingYaw!==facingYaw ||
      ids.length!==bucket.ids.length || !ids.every((id,i)=>bucket.ids[i]===id) ||
      pending.length!==bucket.pending.length || !pending.every((cmd,i)=>bucket.pending[i]===cmd)) {
    bucket={tick:state.tick,mode,queue,facingYaw,ids,pending:[...pending],entries:[]};
    cache.set(state,bucket);
  }
  const entries=bucket.entries;
  for (let i=entries.length-1; i>=0; i--) {
    const e=entries[i];
    if (hasFacing ? (e.x===aim.x && e.z===aim.z)
        : (e.qx===qx && e.qz===qz && e.water===water && e.crossing===crossing && e.flag===flag)) {
      return e.result;
    }
  }
  const cmd=groundOrder(state,{cmd:'ORDER_UNITS',orderType:mode,faction:unit.faction,unitIds:ids,
    x:aim.x,z:aim.z,queue,facingYaw});
  const rejected=new Map();
  const paths=projectRoutes(state,pending,rejected,cmd,{onlyUnitId:unit.id});
  const path=rejected.has(unit.id)?[]:paths.get(unit.id)||[];
  const destination=path.at(-1);
  const warning=crossingNotice(units,aim,cmd);
  let distance=0, prev=unit;
  for (const leg of path) {
    distance+=Math.hypot(leg.x-prev.x,leg.z-prev.z);
    prev=leg;
  }
  const action={MOVE:'Move',ATTACK_MOVE:'Advance',FAST_MOVE:'Fast move',SNEAK:'Sneak',ASSAULT:'Assault'}[mode];
  const seconds=mode==='SNEAK' ? Math.ceil(distance/(getUnitDefinition(unit.typeId).moveSpeed*.32)) : 0;
  const time=!seconds ? '' : seconds<60 ? ' · ~'+seconds+'s' : ' · ~'+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const label=destination ? (warning || action.toUpperCase())+' · '+Math.round(distance)+' m'+time :
    warning || orderProblems[rejected.get(unit.id)] || 'No route';
  const drag = waterDragReadout(units, aim, cmd, destination, warning);
  const result={path,destination,warning,dragLabel:drag?.label || '',snapKind:drag?.snapKind || null,label,distance,cmd,unit};
  if (entries.length>=HOVER_RING_SIZE) entries.shift();
  entries.push({x:aim.x,z:aim.z,qx,qz,water,crossing,flag,result});
  return result;
}

const assaultCache = new WeakMap();
// Project the real A* approach route for X (ASSAULT) on an enemy vehicle or infantry contact.
// Never draws a straight chord across rivers or buildings, and reports true routed distance.
export function assaultRoutePreview(state, group, target, pending = [], queue = false, closeContact = false) {
  pending ??= [];
  if (state?.phase !== 'battle' || !target || !group?.length) return null;
  const unit = closeContact ? group[0] : group.find(canAssaultVehicle);
  if (!unit) return null;
  const tx = Math.round(target.x / HOVER_QUANT_M);
  const tz = Math.round(target.z / HOVER_QUANT_M);
  let bucket = assaultCache.get(state);
  if (!bucket || bucket.tick !== state.tick || bucket.queue !== Boolean(queue) ||
      bucket.closeContact !== Boolean(closeContact) ||
      pending.length !== bucket.pending.length || !pending.every((cmd, i) => bucket.pending[i] === cmd)) {
    bucket = { tick: state.tick, queue: Boolean(queue), closeContact: Boolean(closeContact), pending: [...pending], entries: [] };
    assaultCache.set(state, bucket);
  }
  for (let i = bucket.entries.length - 1; i >= 0; i--) {
    const e = bucket.entries[i];
    if (e.unitId === unit.id && e.targetId === target.id && e.tx === tx && e.tz === tz) return e.result;
  }
  const cmd = {
    cmd: 'ORDER_UNITS',
    orderType: 'ASSAULT',
    faction: unit.faction,
    unitIds: [unit.id],
    x: target.x,
    z: target.z,
    targetUnitId: target.id,
    ...(closeContact ? { closeContact: true } : {}),
    queue: Boolean(queue)
  };
  const rejected = new Map();
  const paths = projectRoutes(state, pending, rejected, cmd, { onlyUnitId: unit.id });
  const path = rejected.has(unit.id) ? [] : (paths.get(unit.id) || []);
  const destination = path.at(-1) || null;
  let distance = 0, prev = unit;
  for (const leg of path) {
    distance += Math.hypot(leg.x - prev.x, leg.z - prev.z);
    prev = leg;
  }
  const result = {
    unit,
    path,
    destination,
    distance,
    rejected: rejected.get(unit.id) || null,
    cmd
  };
  if (bucket.entries.length >= HOVER_RING_SIZE) bucket.entries.shift();
  bucket.entries.push({ unitId: unit.id, targetId: target.id, tx, tz, result });
  return result;
}
