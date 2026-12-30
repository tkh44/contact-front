// A short cable takes up slack before moving the casualty. Never warp a
// disabled vehicle to the tractor, or route it through a different terrain class.
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const eligible=u=>u?.alive && u.isVehicle && !u.isConvoy;
function canPull(lead,hull) {
  return eligible(lead) && eligible(hull) && lead.faction===hull.faction &&
    !lead.immobilized && hull.immobilized && !hull.towingId &&
    (lead.modelKey==='tank' || (lead.modelKey==='ifv' && hull.modelKey!=='tank'));
}

export function towChoice(state,selected) {
  if (!state.recoveryVersion || state.phase!=='battle' || !selected.length ||
      selected.length>2 || !selected.every(eligible)) return null;
  const hull=selected.find(v=>v.immobilized);
  const lead=selected.find(v=>!v.immobilized);
  if (selected.length===2 && (!lead || !hull)) return null;
  const linked=lead || state.units.find(u=>u.towingId===hull.id);
  if (linked?.towingId) {
    if (hull && hull.id!==linked.towingId) return null;
    return {lead:linked,hull:state.units.find(u=>u.id===linked.towingId),release:true};
  }
  if (!hull || state.units.some(v=>v.towingId===hull.id)) return null;
  let best=null, distance=16;
  for (const v of lead ? [lead] : state.units) {
    if (!canPull(v,hull) || v.towingId || v.speed>.1 || v.waypoints.length) continue;
    const d=gap(v,hull);
    if (d>=6 && d<=distance) {best=v;distance=d;}
  }
  return best ? {lead:best,hull,release:false} : null;
}

export function detach(state,lead,reason) {
  if (!lead?.towingId) return;
  state.events.push({type:'TOW_END',unitId:lead.id,faction:lead.faction,vehicleId:lead.towingId,
    x:lead.x,z:lead.z,reason});
  delete lead.towingId;
  delete lead.cableLength;
}

export function orderTow(state,cmd,clear) {
  if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length!==1) return;
  const lead=state.units.find(u=>u.id===cmd.unitIds[0] && u.faction===cmd.faction);
  if (!lead || !state.recoveryVersion || state.phase!=='battle') return;
  if (cmd.vehicleId===null) return detach(state,lead,'released');
  const hull=state.units.find(u=>u.id===cmd.vehicleId);
  const choice=towChoice(state,[lead,hull]);
  if (!choice || choice.release || choice.lead!==lead) return;
  if (!clear(state,hull,lead)) {
    state.events.push({type:'TOW_END',unitId:lead.id,faction:lead.faction,x:lead.x,z:lead.z,reason:'blocked'});
    return;
  }
  lead.towingId=hull.id;
  lead.cableLength=Math.max(8,gap(lead,hull));
  state.events.push({type:'TOW_START',unitId:lead.id,faction:lead.faction,x:lead.x,z:lead.z,vehicleId:hull.id});
}

export function pullHull(state,lead,clear,elevation) {
  const hull=state.units.find(u=>u.id===lead.towingId);
  if (!canPull(lead,hull)) return detach(state,lead,'ended');
  const d=gap(lead,hull), delta=d-lead.cableLength;
  if (d<5 || delta>1) return detach(state,lead,'slack');
  if (delta<=0) return;
  const dx=lead.x-hull.x,dz=lead.z-hull.z;
  const next={x:hull.x+dx*delta/d,z:hull.z+dz*delta/d};
  if (!clear(state,hull,next)) return detach(state,lead,'blocked');
  hull.x=next.x;
  hull.z=next.z;
  hull.y=elevation(hull.x,hull.z,state);
  // Align gradually with the cable, preserving the turret's world bearing.
  const diff=Math.atan2(dx,dz)-hull.hullYaw;
  hull.hullYaw+=Math.max(-.035,Math.min(.035,Math.atan2(Math.sin(diff),Math.cos(diff))));
  hull.targetFacingYaw=hull.hullYaw;
}
