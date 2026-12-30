// The hull has different side and end exits. Work in its local frame so
// dismounts leave the same actual edge, even after a flank or bridge exit.
export function rampSlot(carrier,root,index) {
  const dx=carrier.x-root.x,dz=carrier.z-root.z,d=Math.hypot(dx,dz);
  if (d<1 || d>9) return null;
  const yaw=Math.atan2(dx,dz);
  const angle=yaw-carrier.hullYaw;
  const light=carrier.variant==='cavalry';
  const edge=Math.min((light?1.4:1.95)/Math.abs(Math.sin(angle)),
    (light?3:4.15)/Math.abs(Math.cos(angle)));
  const along=Math.max(0,d-edge),side=index%2 ? .55:-.55;
  return {x:(along*dx+side*dz)/d,z:(along*dz-side*dx)/d,
    yaw:Math.atan2(-dx,-dz),delay:.11*Math.floor(index/2),lift:light ? .32:.56};
}

// Use distance to the sill, not wall time. The last step rises onto the
// footplate, and remains in sync across pauses and changes in game speed.
export function boardingLift(carrier,soldier) {
  if (!carrier || !Number.isFinite(soldier?.worldX) || !Number.isFinite(soldier?.worldZ)) return 0;
  const dx=soldier.worldX-carrier.x,dz=soldier.worldZ-carrier.z;
  const c=Math.cos(carrier.hullYaw),s=Math.sin(carrier.hullYaw);
  const light=carrier.variant==='cavalry';
  const side=Math.max(0,Math.abs(dx*c-dz*s)-(light?1.4:1.95));
  const end=Math.max(0,Math.abs(dx*s+dz*c)-(light?3:4.15));
  const t=Math.max(0,1-Math.hypot(side,end)/1.45);
  return (light ? .32:.56)*t*t*(3-2*t);
}
