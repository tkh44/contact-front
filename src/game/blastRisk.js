// Use the same rotated footprint as HE damage, including the nearest corner.
export function blastDistanceToBuilding(b,x,z) {
  const dx=x-b.x, dz=z-b.z, c=Math.cos(b.rotY||0), s=Math.sin(b.rotY||0);
  return Math.hypot(Math.max(0,Math.abs(dx*c+dz*s)-b.width/2),
    Math.max(0,Math.abs(dz*c-dx*s)-b.depth/2));
}

// A platoon marker is not the limit of its formation. Keep the conservative
// center check for vehicles, weapon carriages and teams still reforming.
// Passengers are protected by the carrier and do not occupy their old spots.
export function unitInBlast(state,unit,x,z,reach) {
  if (!unit.alive || unit.carrierId) return false;
  const limit=reach*reach;
  if ((unit.x-x)**2+(unit.z-z)**2<=limit) return true;
  if (unit.isVehicle) return false;
  if (unit.garrisonBuildingId) {
    const b=state.buildings?.find(b=>b.id===unit.garrisonBuildingId);
    if (b && !b.passable && b.state!=='rubbled' && blastDistanceToBuilding(b,x,z)<=reach) return true;
  }
  for (const s of unit.soldiers || []) {
    if (s.alive && (s.worldX-x)**2+(s.worldZ-z)**2<=limit) return true;
  }
  return false;
}

// Planned fire passes the full dispersion envelope. Airborne mortar rounds
// already have an impact point and use their actual blast radius.
export function friendlyBlastRisk(state,faction,x,z,reach) {
  return state.units.some(u=>u.faction===faction && unitInBlast(state,u,x,z,reach));
}
