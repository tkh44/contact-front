import { markObjective } from './objectiveOrders.js';
import { canEnter } from './garrison.js';
import { mapId } from './scenario.js';
import { PONTOON_BOUNDS, BRIDGE_BOUNDS, isOnFord, isWaterAt, isOnFootbridge } from './mapData.js';
import { projectRoutes, getUnitDefinition } from './simCore.js';
import { orderProblems } from './commandPlan.js';

// Normalize pointer input before recording the order. Existing replay and AI
// coordinates keep their original meaning, including deliberate deck offsets.
export function groundOrder(state, raw) {
  const cmd=markObjective(state,raw);
  if (state.phase!=='battle' || mapId!=='siversk' || cmd.cmd!=='ORDER_UNITS' ||
      cmd.buildingId || cmd.targetUnitId || cmd.objectiveId ||
      !['MOVE','ATTACK_MOVE','SNEAK','FAST_MOVE'].includes(cmd.orderType) ||
      !Number.isFinite(cmd.x) || !Number.isFinite(cmd.z) || !isWaterAt(cmd.x,cmd.z)) return cmd;
  for (const span of [PONTOON_BOUNDS,BRIDGE_BOUNDS]) {
    if (cmd.z>=span.minZ && cmd.z<=span.maxZ &&
        Math.abs(cmd.x-span.centerX)<(span===PONTOON_BOUNDS?39:55)) return {...cmd,x:span.centerX};
  }
  return cmd;
}

export function crossingNotice(group, point, cmd) {
  const heavy = group.find(u=>u.isVehicle && u.mobility!=='amphibious');
  if (heavy && isOnFord(point.x,point.z)) {
    const who = group.length===1 ? heavy.shortName : 'Non-amphibious vehicles';
    return who + (cmd.objectiveId ? ' cannot ford · Covering the bank' : ' cannot ford · Use a bridge');
  }
  if (heavy && isOnFootbridge(point.x,point.z)) return 'Footbridge · Infantry only';
  if (!isWaterAt(point.x,point.z)) return '';
  if (cmd.x!==point.x) return cmd.x===PONTOON_BOUNDS.centerX ? 'Water · Snapped to pontoon' : 'Water · Snapped to span';
  return 'Water · Nearest accessible ground';
}

const cache=new WeakMap();
// Simulate order acceptance only. A queued hover includes its approach and
// prior Shift legs. Replacing/undoing any pending order invalidates the cache.
export function movementPreview(state, group, mode, aim, pending=[], queue=false, facingYaw) {
  pending ??= [];
  const units=mode==='SNEAK' ? group.filter(canEnter) : group;
  if (!units.length || state?.phase!=='battle' || !aim || aim.left) return null;
  const unit=units[0], ids=units.map(u=>u.id);
  const last=cache.get(state);
  if (last && last.tick===state.tick && last.mode===mode && last.queue===queue &&
      last.x===aim.x && last.z===aim.z && last.facingYaw===facingYaw &&
      ids.length===last.ids.length && ids.every((id,i)=>last.ids[i]===id) &&
      pending.length===last.pending.length && pending.every((cmd,i)=>last.pending[i]===cmd)) return last.result;
  const cmd=groundOrder(state,{cmd:'ORDER_UNITS',orderType:mode,faction:unit.faction,unitIds:ids,
    x:aim.x,z:aim.z,queue,facingYaw});
  const rejected=new Map();
  const paths=projectRoutes(state,pending,rejected,cmd);
  const path=rejected.has(unit.id)?[]:paths.get(unit.id)||[];
  const destination=path.at(-1);
  const warning=crossingNotice(units,aim,cmd);
  let distance=0, prev=unit;
  for (const leg of path) {
    distance+=Math.hypot(leg.x-prev.x,leg.z-prev.z);
    prev=leg;
  }
  const action={MOVE:'Move',ATTACK_MOVE:'Advance',FAST_MOVE:'Fast move',SNEAK:'Sneak'}[mode];
  const seconds=mode==='SNEAK' ? Math.ceil(distance/(getUnitDefinition(unit.typeId).moveSpeed*.32)) : 0;
  const time=!seconds ? '' : seconds<60 ? ' · ~'+seconds+'s' : ' · ~'+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const label=destination ? (warning || action.toUpperCase())+' · '+Math.round(distance)+' m'+time :
    warning || orderProblems[rejected.get(unit.id)] || 'No route';
  const result={path,destination,warning,label,distance,cmd,unit};
  cache.set(state,{tick:state.tick,mode,queue,x:aim.x,z:aim.z,facingYaw,ids,pending:[...pending],result});
  return result;
}
