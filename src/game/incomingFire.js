// A contact is relative to the receiving squad, never the player's camera.
// North is -Z. Facing north, a shot from +X is on the right.
export function relativeContact(yaw,dx,dz) {
  const forward = dx*Math.sin(yaw) + dz*Math.cos(yaw);
  const left = dx*Math.cos(yaw) - dz*Math.sin(yaw);
  if (Math.abs(forward) >= Math.abs(left)) return forward >= 0 ? 'front' : 'rear';
  return left > 0 ? 'left' : 'right';
}

// Only direct weapons pass through here. Store a rough incoming sector,
// never an attacker ID or a point that could be used to acquire a target.
export function incomingFire(state,team,attacker,pressure,point=null) {
  if (!team.alive || team.carrierId || team.isVehicle || !attacker || team.faction===attacker.faction ||
      !(pressure>0) || state.phase!=='battle') return pressure;
  const dx=attacker.x-team.x,dz=attacker.z-team.z;
  if (!(Math.hypot(dx,dz) >= 1)) return pressure;
  // A stationary man's weapon may already be swinging to auto-fire.
  // Use the last ordered facing for the call, not the tracking weapon.
  const facing=team.garrisonBuildingId ? team.windowYaw ?? team.hullYaw
    : team.speed>.25 ? team.hullYaw : team.targetFacingYaw ?? team.hullYaw;
  const tracer=state.events.at(-1);
  const direction=relativeContact(facing,dx,dz);
  const sector=(8+Math.round(Math.atan2(dx,dz)*4/Math.PI))%8;
  const now=state.tick, old=team.incomingFire;
  const speak=!old || now-old.reportTick >= (old.reportSector===sector ? 450 : 150);
  team.incomingFire={sector,tick:now,reportTick:speak?now:old.reportTick,reportSector:speak?sector:old.reportSector};
  if (speak) state.events.push({type:'CONTACT_DIRECTION',unitId:team.id,faction:team.faction,
    direction,x:team.x,z:team.z});

  // The near side of the file and those beside a tracer take the shock.
  // The other file can keep watching, including in a crossfire.
  const traced=!point && tracer?.type==='TRACER' && tracer.unitId===attacker.id;
  const x=point?.x ?? (traced ? tracer.toX : team.x);
  const z=point?.z ?? (traced ? tracer.toZ : team.z);
  const yaw=sector*Math.PI/4, sx=Math.sin(yaw), sz=Math.cos(yaw);
  let exposed=0, sheltered=0, active=0;
  for (const s of team.soldiers) {
    if (!s.alive) continue;
    const a=s.worldX-x,b=s.worldZ-z;
    const lateral=Math.abs(a*sz-b*sx);
    const depth=a*sx+b*sz;
    const distance=Math.hypot(lateral, Math.min(0,depth));
    // A man looking over his shoulder does not rotate his sandbag wall.
    const coverYaw=team.microCoverCache?.spots[active]?.coverYaw ?? s.coverYaw;
    const protectedSide=s.inMicroCover && (coverYaw==null || Math.cos(coverYaw-yaw)>.25);
    if (protectedSide) sheltered++;
    active++;
    const weight=(protectedSide ? .5 : 1) * Math.max(0,1-distance/5);
    if (weight>0) {
      exposed+=weight;
      const shock=Math.round(Math.min(42,weight*(15+pressure*1.5)));
      if (shock>3 && (s.shockUntil??0)<now+shock) {
        s.shockUntil=now+shock;
        s.shockSector=sector;
      }
    }
  }
  // The base damage resolver already counts ordinary terrain protection.
  // Limit the extra suppression to 18%, never multiply lethality.
  const flank=direction==='front' ? 0 : direction==='rear' ? .18 : .12;
  return pressure*(1+flank*(1-sheltered/Math.max(1,active))-.08*(1-exposed/Math.max(1,active)));
}
