import { planObjectiveDefense } from './objectiveDefense.js';
import { canEnter } from './garrison.js';
import { crossingSites } from './campaignHud.js';

// The simulation still records every location. Only visible markers intercept
// a pointer order. A replay's explicit objectiveId goes straight to resolution.
export function fieldObjective(state,vl) {
  const route = crossingSites(state.campaign);
  return !route || route.includes(vl.id);
}

// A click on the flag delegates placement. A drag, a unit target, a named
// building, and clicks elsewhere in the circle retain precise manual control.
export function flagAt(state,x,z) {
  return state.vls.find(v=>fieldObjective(state,v) && Math.hypot(v.x-x,v.z-z)<=Math.min(v.radius*.28,8));
}

export function markObjective(state,cmd) {
  if (state.phase!=='battle' || cmd.cmd!=='ORDER_UNITS' || cmd.targetUnitId || cmd.buildingId ||
      Number.isFinite(cmd.facingYaw) || !['ATTACK_MOVE','MOVE'].includes(cmd.orderType)) return cmd;
  const flag=flagAt(state,cmd.x,cmd.z);
  return flag ? {...cmd,objectiveId:flag.id} : cmd;
}

// Keep a group order intact for undo and replays. Split it into ordinary
// individual orders when the sim accepts it, using only friendly reservations.
export function resolveObjectiveOrder(state,cmd,planned=[]) {
  const flag=state.vls.find(v=>v.id===cmd.objectiveId);
  if (!flag || !cmd.faction || !Array.isArray(cmd.unitIds) || cmd.targetUnitId || cmd.buildingId ||
      !['ATTACK_MOVE','MOVE'].includes(cmd.orderType)) return [];
  const units=state.units.filter(u=>u.alive && u.faction===cmd.faction && !u.carrierId &&
    cmd.unitIds.includes(u.id));
  const mobile=units.filter(u=>canEnter(u)||u.isVehicle);
  const assignments=planObjectiveDefense(state,flag,mobile,planned);
  const orders=assignments.map(leg=>({
    ...leg, queue:!!cmd.queue,
    orderType:cmd.orderType==='ATTACK_MOVE' ? 'ATTACK_MOVE' : leg.buildingId ? 'GARRISON' : 'MOVE'
  }));
  // Directly ordered mortars and guns stay in their original formation.
  const assigned=new Set(orders.flatMap(c=>c.unitIds));
  const rest=units.filter(u=>!assigned.has(u.id)).map(u=>u.id);
  if (rest.length) orders.push({cmd:'ORDER_UNITS',faction:cmd.faction,unitIds:rest,
    x:flag.x,z:flag.z,orderType:cmd.orderType,queue:!!cmd.queue,facingYaw:cmd.facingYaw});
  return orders;
}

// The map and perspective view both display the commander's chosen positions.
// During pause, earlier orders reserve the same houses as they do on resume.
export function previewOrders(state,commands,earlier=[]) {
  if (!commands?.some(c=>c.objectiveId)) return commands || [];
  const result=[];
  for (const cmd of commands) {
    if (!cmd.objectiveId) result.push(cmd);
    else result.push(...resolveObjectiveOrder(state,cmd,[...earlier,...result]));
  }
  return result;
}
