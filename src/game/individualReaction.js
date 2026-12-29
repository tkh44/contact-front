import { computeMicroCoverSpots } from './microCover.js';
import { getCrossingAt, getTerrainTypeAt, isWaterAt } from './mapData.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { hedgeAt } from './hedges.js';

// Only a short, clear move within the squad's footprint. Reserve both
// endpoints so neighbours cannot independently choose the same position.
function reachable(state,u,s,p) {
  const dx=p.x-s.worldX,dz=p.z-s.worldZ;
  const length=Math.hypot(dx,dz);
  if (length>3.5 || length<.25 || Math.hypot(p.x-u.x,p.z-u.z)>9.5) return false;
  for (const other of u.soldiers) {
    if (!other.alive || other===s) continue;
    if (Math.hypot(other.worldX-p.x,other.worldZ-p.z)<1.55 ||
      other.shelter && Math.hypot(other.shelter.x-p.x,other.shelter.z-p.z)<1.55) return false;
  }
  const steps=Math.ceil(length/.55);
  for (let i=1;i<=steps;i++) {
    const x=s.worldX+dx*i/steps,z=s.worldZ+dz*i/steps;
    if (isWaterAt(x,z) || getCrossingAt(x,z) || getTerrainTypeAt(x,z)==='cliff' || hedgeAt(x,z)) return false;
    if (state.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,x,z,.6)) ||
        state.props.some(b=>Math.hypot(b.x-x,b.z-z)<b.radius+.15) ||
        state.wrecks?.[u.faction]?.some(b=>isInsideBuilding(b,x,z,.6))) return false;
    if (u.soldiers.some(o=>o!==s && o.alive && Math.hypot(o.worldX-x,o.worldZ-z)<1.2)) return false;
  }
  return true;
}

function shelterFor(state,u,s,yaw) {
  if (s.inMicroCover || s.coverQuality==='high') return null;
  const spots=computeMicroCoverSpots(state,s.worldX,s.worldZ,yaw,4,
    {exterior:true,faction:u.faction,hasThreat:true,maxSnapRadius:3.5});
  return spots.find(p=>p.inMicroCover && p.coverQuality!=='open' && reachable(state,u,s,p)) ?? null;
}

function moveToShelter(u,s,k) {
  const p=s.shelter;
  const dx=p.x-s.worldX,dz=p.z-s.worldZ;
  const step=Math.min(1,(s.injured ? .045 : .075)/Math.hypot(dx,dz));
  // Two valid paths can intersect. Yield rather than walk through the
  // soldier who reached the intersection first.
  if (u.soldiers.some(o=>o!==s && o.alive &&
    Math.hypot(o.worldX-(s.worldX+dx*step),o.worldZ-(s.worldZ+dz*step))<1.2)) {
    s.shelter=null;
    return false;
  }
  s.worldX+=dx*step;
  s.worldZ+=dz*step;
  s.coverOffsetX=s.offsetX=s.worldX-u.x;
  s.coverOffsetZ=s.offsetZ=s.worldZ-u.z;
  const arrived=step===1;
  if (arrived) {
    s.inMicroCover=true;
    s.coverKind=p.coverKind;
    s.coverQuality=p.coverQuality;
    s.shelter=null;
  }
  // Carry the same live station into the next cover evaluation. No shelter
  // bonus until the man is physically behind the obstacle.
  u.microCoverCache.spots[k]={x:s.worldX,z:s.worldZ,coverKind:s.coverKind,coverQuality:s.coverQuality,
    coverYaw:p.coverYaw,inMicroCover:s.inMicroCover};
  return !arrived;
}

export function updateIndividualReactions(state,u) {
  const fire=u.incomingFire;
  if (!fire) return;
  const now=state.tick;
  const active=now-fire.tick<=90 && u.alive && !u.isVehicle && !u.carrierId && !u.boardTargetId &&
    !u.garrisonBuildingId && !u.crewWeapon && u.speed<=.25 && u.moraleState!=='Routed';
  if (!active && !u.reacting) return;
  const canShift=active && !u.deployProne && !u.boundState?.active &&
    u.microCoverCache?.spots.length===u.aliveCount && !getCrossingAt(u.x,u.z);
  u.reacting=active;
  let k=-1;
  for (const s of u.soldiers) {
    if (!s.alive || !active) {
      s.reaction=null;
      s.shelter=null;
      continue;
    }
    k++;
    const shaken=s.shockUntil>now;
    const yaw=(shaken?s.shockSector:fire.sector)*Math.PI/4;
    const sentry=k===0 || (s.role==='mg' && !s.injured);
    // One man keeps watch while exposed neighbours break for cover.
    const duck=shaken && !sentry;
    if (!canShift || s.inMicroCover || s.shelter && (s.shelterTick!==u.microCoverCache.tick ||
        s.shelterSector!==s.shockSector)) s.shelter=null;
    if (duck && canShift && !s.shelter && !s.inMicroCover && now>=(s.seekAfter??0)) {
      s.shelter=shelterFor(state,u,s,yaw);
      s.seekAfter=now+54+s.index%7;
      s.shelterTick=u.microCoverCache.tick;
      s.shelterSector=s.shockSector;
    }
    s.reaction=s.shelter && moveToShelter(u,s,k) ? 'shelter' : duck ? 'duck' : 'watch';
    if (s.reaction==='shelter') s.animStance='crawl';
    else if (duck) s.animStance='pinned';
    else if (s.animStance==='idle') s.animStance='crouch';
    // An unengaged file screens the neighbouring sectors, not a perfect
    // lock on an unspotted shooter. Stationary sentries face the report.
    s.coverYaw=yaw+(sentry || shaken ? 0 : (s.index%2 ? -.6 : .6));
  }
}

export function reactionHash(u,mix) {
  const f=u.incomingFire;
  mix(7406); mix(f.tick); mix(f.sector); mix(f.reportTick); mix(f.reportSector);
  for (const s of u.soldiers) if (s.alive && s.shockUntil) {
    mix(s.index); mix(s.shockUntil); mix(s.shockSector); mix(s.seekAfter);
    mix(Math.round(s.worldX*100)); mix(Math.round(s.worldZ*100));
    if (s.shelter) { mix(Math.round(s.shelter.x*100)); mix(Math.round(s.shelter.z*100)); }
  }
}
