import { friendlyBlastRisk } from './blastRisk.js';
import { fireSolution } from './simCore.js';

// The support picker borrows idle tubes only. A manual fire order clears a
// move and releases hold fire, so neither may be sent to the simulation here.
function unavailable(u, reserved, smoke) {
  if (!(smoke ? u.crewSmoke : u.ammo)) return smoke ? 'No smoke rounds left' : 'No HE rounds left';
  if (reserved.has(u.id) || u.fireOrder || u.targetUnitId || u.autoTargetId) return 'Mortars already tasked';
  if (u.holdFire) return 'Mortars holding fire';
  if (u.stunnedTicks || ['Pinned','Panicked','Routed'].includes(u.moraleState)) return 'Mortar crews suppressed';
  if (u.waypoints?.length || u.speed>.05 || u.order!=='IDLE' || u.boardTargetId) return 'Mortars moving';
  if (u.setupTicks || u.handoffTicks) return 'Mortars setting up';
  if (u.reloadTicks) return 'Mortars reloading';
  return null;
}

// Prefer a safe footprint, then the full requested salvo. For equivalent
// missions compare time to first impact, dispersion, then a stable roster ID.
function compare(a,b) {
  return a.risk-b.risk || a.short-b.short || a.eta-b.eta || a.scatter-b.scatter ||
    (a.crew.id<b.crew.id ? -1 : a.crew.id>b.crew.id ? 1 : 0);
}

export function mortarSupport(state, faction, orders, mode, point=null) {
  const smoke=mode==='MORTAR_SMOKE';
  const reserved=new Set();
  for (const cmd of orders || []) {
    if (cmd.faction && cmd.faction!==faction) continue;
    for (const id of cmd.unitIds || []) reserved.add(id);
  }
  const crews=state.units.filter(u=>u.faction===faction && u.crewWeapon==='mortar' &&
    u.alive && !u.carrierId && !u.abandoned);
  let ready=0,best=null;
  const none=reason=>({crew:null,reason,ready,total:crews.length,solution:null});
  if (!crews.length) return none('No mortar crews deployed');
  if (!smoke && mode!=='MORTAR_HE') return none('Choose HE or smoke');
  if (state.done || state.phase!=='battle') return none('Available in battle');
  const blocked=new Set(),misses=new Set();
  // Always send coordinates. A hovered vehicle ID would change HE scatter
  // and commit a tracking order instead of the fixed point on the map.
  const aim=point && {x:point.x,z:point.z};
  const invalid=aim && (!Number.isFinite(aim.x) || !Number.isFinite(aim.z));
  for (const crew of crews) {
    const why=unavailable(crew,reserved,smoke);
    if (why) {blocked.add(why);continue;}
    ready++;
    if (invalid) continue;
    const candidate={crew,solution:null,short:!smoke && crew.ammo<2,risk:false,eta:0,scatter:0};
    if (aim) {
      const solution=fireSolution(state,crew,aim,smoke?'SMOKE_FIRE':'FIRE');
      if (solution.reason) {misses.add(solution.reason);continue;}
      candidate.solution=solution;
      candidate.risk=!smoke && friendlyBlastRisk(state,faction,aim.x,aim.z,solution.radius+solution.scatter);
      // Aim delay and traverse overlap in updatePiece.
      const yaw=Math.atan2(aim.x-crew.x,aim.z-crew.z)-crew.weaponYaw;
      const turn=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));
      candidate.eta=solution.flightSeconds+Math.max(.55,turn/3.4);
      candidate.scatter=solution.scatter;
    }
    if (!best || compare(candidate,best)<0) best=candidate;
  }
  if (best) return {crew:best.crew,reason:null,ready,total:crews.length,solution:best.solution};
  if (!ready) return none(blocked.size===1 ? [...blocked][0] : 'No mortar crew ready');
  if (invalid) return none('Choose a point on the map');
  if (misses.size===1 && misses.has('MIN_RANGE')) return none('Inside minimum mortar range');
  if (misses.size===1 && misses.has('OUT_OF_RANGE')) return none('Beyond mortar range');
  return none('No mortar covers this point');
}
