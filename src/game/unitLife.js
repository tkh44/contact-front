// Resolve against the same snapshot as the animation slots. Helpers may be
// ordinary squad members, or the medic of a nearby team. Keep gun crews and
// window positions fixed, and never follow an unseen unit.
export function aidStation(u,records) {
  if (u.crewWeapon || u.garrisonBuildingId || u.boardTargetId || !u.alive) return null;
  let target=u;
  if (u.medicTargetId && u.medicTargetId!==u.id) {
    const rec=records.get(u.medicTargetId);
    if (!rec?.root.visible || rec.unitData.faction!==u.faction) return null;
    target=rec.unitData;
  }
  const aid=target.aid;
  if (!aid || (aid.helperUnitId && aid.helperUnitId!==u.id)) return null;
  const helper=u.soldiers[aid.helper], patient=target.soldiers[aid.patient];
  if (!helper?.alive || !patient?.alive || helper.injured) return null;
  const dx=patient.worldX-helper.worldX,dz=patient.worldZ-helper.worldZ;
  const d=Math.hypot(dx,dz);
  if (!Number.isFinite(d)) return null;
  const yaw=d>.01 ? Math.atan2(dx,dz) : u.hullYaw;
  // Leave a knee's length of space instead of standing on the casualty.
  const x=patient.worldX-.98*Math.sin(yaw), z=patient.worldZ-.98*Math.cos(yaw);
  return {helper:aid.helper,x:x-u.x,z:z-u.z,yaw};
}

// Decelerate only the final step, never the simulation or an assigned
// movement leg. Keep a minimum speed to avoid asymptotically sliding.
export function arrivalRate(distance,rate) {
  return Math.min(rate,1.05+distance*2.5);
}

// Shoulder the rifle above a bank for the shot, then settle back behind
// it. Feet stay at the cover slot throughout. The rise is interrupted if
// the soldier starts moving or gets pinned.
export function settleCover(m,dt,eligible,speed) {
  const stopping=eligible && speed>.35 && speed<3;
  const exposed=eligible && m.aimHold>0 && speed<=.35;
  const target=stopping ? .17 : exposed ? -.08 : eligible ? .06 : 0;
  m.coverLean=(m.coverLean||0)+(target-(m.coverLean||0))*(1-Math.exp(-dt*10));
  return m.coverLean;
}
