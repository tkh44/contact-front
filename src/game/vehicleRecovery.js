// Keep the crew with its disabled hull, outside the fighting compartment.
// No phantom infantry, extra capture weight, ticket refunds or roster changes.
export function checkBailout(state,hull,unload,cancelPickup) {
  if (!state.recoveryVersion || !hull.alive || !hull.immobilized || hull.crewOut ||
      hull.isConvoy || hull.variant==='supply' || hull.hp<=0 || hull.hp>hull.maxHp*.18) return;
  // Don't leave passengers trapped on a bridge with no valid exit.
  if (hull.passengerId && !unload(state,hull,true)) return;
  cancelPickup(state,hull,true);
  hull.crewOut=true;
  hull.waypoints.length=0;
  hull.fireOrder=hull.targetUnitId=hull.autoTargetId=null;
  hull.order='IDLE';
  hull.autoDeploy=false;
  hull.speed=hull.vx=hull.vz=0;
  state.events.push({type:'CREW_BAILED',unitId:hull.id,faction:hull.faction,x:hull.x,z:hull.z});
}

export function hashRecovery(u,mixInt) {
  if (u.crewOut) mixInt(17100);
  if (u.towingId) {
    mixInt(17101);
    for (const c of u.towingId) mixInt(c.charCodeAt(0));
    mixInt(Math.round(u.cableLength*1000));
  }
}
