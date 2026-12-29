import { ROAD_SEGMENTS, getCrossingAt, getSpeedMultiplierAt, isWaterAt, MAP_BOUNDS } from './mapData.js';
import { isInsideBuilding } from './buildingFootprint.js';

// A road click sets the head of the file. Settle trailing vehicles along
// the road they came from, using the previous destination for queued legs.
export function vehicleFile(state, units, x, z, queued) {
  if (units.length < 2 || units.some(u=>!u.isVehicle)) return null;
  const from = units.map(u=>({u,p:queued && u.waypoints.at(-1) || u}));
  const dx=x-from.reduce((s,i)=>s+i.p.x,0)/from.length;
  const dz=z-from.reduce((s,i)=>s+i.p.z,0)/from.length;
  const distance=Math.hypot(dx,dz);
  if (distance<18 || getCrossingAt(x,z)) return null;
  let best=null, cost=Infinity;
  for (const road of ROAD_SEGMENTS) {
    const rx=road.x2-road.x1,rz=road.z2-road.z1;
    const len=Math.hypot(rx,rz);
    if (!len) continue;
    const ax=rx/len,az=rz/len;
    const along=(x-road.x1)*ax+(z-road.z1)*az;
    const across=(x-road.x1)*az-(z-road.z1)*ax;
    const alignment=(ax*dx+az*dz)/distance;
    if (along<0 || along>len || Math.abs(across)>road.halfWidth-2 || Math.abs(alignment)<.68) continue;
    const value=Math.abs(across)+5*(1-Math.abs(alignment));
    if (value>=cost) continue;
    cost=value;
    best={fx:ax*Math.sign(alignment),fz:az*Math.sign(alignment)};
  }
  if (!best) return null;
  const {fx,fz}=best;
  from.sort((a,b)=>(b.p.x-a.p.x)*fx+(b.p.z-a.p.z)*fz);
  const result=new Map();
  for (let i=0;i<from.length;i++) {
    const {u}=from[i];
    const tx=x-i*11*fx, tz=z-i*11*fz;
    if (tx<MAP_BOUNDS.minX+5||tx>MAP_BOUNDS.maxX-5||tz<MAP_BOUNDS.minZ+5||tz>MAP_BOUNDS.maxZ-5||
        isWaterAt(tx,tz)||getSpeedMultiplierAt(tx,tz,u)<=0||
        state.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,tx,tz,3))) return null;
    result.set(u.id,{x:tx,z:tz});
  }
  return result;
}

// Match speed before bumper contact, without blocking a turn, a pass,
// oncoming traffic or a vehicle going around a stationary obstruction.
export function followingLimit(state,unit,ux,uz,limit) {
  for (const lead of state.units) {
    if (lead===unit || !lead.alive || !lead.isVehicle || lead.faction!==unit.faction ||
        !lead.waypoints.length || lead.immobilized) continue;
    const dx=lead.x-unit.x,dz=lead.z-unit.z, gap=dx*ux+dz*uz;
    if (gap<=0 || gap>32 || Math.abs(dx*uz-dz*ux)>4.4) continue;
    const wp=lead.waypoints[0],lx=wp.x-lead.x,lz=wp.z-lead.z;
    if (lx*ux+lz*uz < .82*Math.hypot(lx,lz)) continue;
    const speed=Math.max(0,lead.vx*ux+lead.vz*uz);
    const stopping=Math.sqrt(speed*speed+10*Math.max(0,gap-8.4));
    limit=Math.min(limit,stopping,Math.max(0,speed+(gap-9)*1.35));
  }
  return limit;
}
