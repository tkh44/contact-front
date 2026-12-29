import { garrisonSites, GARRISON_CAPACITY } from './garrison.js';
import { buildingDamageStage, buildingProtection } from './buildingDamage.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { MAP_BOUNDS, getTerrainTypeAt, getSpeedMultiplierAt, getCrossingAt } from './mapData.js';
import { earthworkAt } from './earthworks.js';
import { wreckAt } from './wreckCover.js';
import { hasContact } from './armor.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Count the whole route once per team. An existing booking belongs to its
// holder even if a new order replaces the approach to that same building.
export function bookings(state,unit,id) {
  return state.units.filter(u=>u!==unit && u.alive && u.faction===unit.faction &&
    (u.garrisonBuildingId===id || u.waypoints.some(w=>w.buildingId===id))).length;
}

function length(origin,path) {
  let result=0;
  for (const p of path) {
    result+=distance(origin,p);
    origin=p;
  }
  return result;
}

// Sample one compact perimeter per group order. The commander may know the
// map and friendly reservations, but never consults unseen enemy occupants.
export function perimeter(state,target,side,coverAt,canCross) {
  const contacts=state.units.filter(u=>hasContact(side,u));
  const sites=garrisonSites(state);
  const candidates=[];
  function nearby(x,z) {
    if (x<MAP_BOUNDS.minX+6 || x>MAP_BOUNDS.maxX-6 || z<MAP_BOUNDS.minZ+6 || z>MAP_BOUNDS.maxZ-6 ||
        contacts.some(u=>Math.hypot(u.x-x,u.z-z)<10)) return false;
    // Do not turn a local assignment into a second crossing or cliff ascent.
    const dx=x-target.x,dz=z-target.z;
    const steps=Math.ceil(Math.hypot(dx,dz)/2);
    for(let i=1;i<=steps;i++) {
      const px=target.x+dx*i/steps,pz=target.z+dz*i/steps;
      if (getCrossingAt(px,pz) || !canCross(px,pz,true) || getSpeedMultiplierAt(px,pz,'infantry')<=0) return false;
    }
    return true;
  }
  for(const b of sites) {
    if (b===target || !b.garrisonable || distance(b,target)>40 || buildingDamageStage(b)>=3 ||
        contacts.some(u=>u.garrisonBuildingId===b.id) || !nearby(b.x,b.z)) continue;
    candidates.push({x:b.x,z:b.z,buildingId:b.id,score:100*buildingProtection(b)+22-distance(b,target)});
  }
  for(let dx=-28;dx<=28;dx+=4) for(let dz=-28;dz<=28;dz+=4) {
    const d=Math.hypot(dx,dz),x=target.x+dx,z=target.z+dz;
    if(d<8 || d>30 || sites.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,x,z,3.5)) ||
        wreckAt(state,x,z,side,1) || !nearby(x,z)) continue;
    const road=['asphalt','cobblestone','mud_road'].includes(getTerrainTypeAt(x,z));
    const score=100*coverAt(state,x,z,side)-d*.65-(road ? 18 : 0);
    candidates.push({x,z,score,work:earthworkAt(x,z,state)});
  }

  // Re-evaluate reservations after each accepted order, including projected
  // waypoints in a paused plan. Preserve aim order and favor the near side.
  return (unit,start,route)=>{
    const reserved=state.units.filter(u=>u!==unit && u.faction===side && u.alive && !u.carrierId)
      .map(u=>u.waypoints.at(-1) || u);
    const choices=[];
    const range=distance(start,target);
    for(const site of candidates) {
      let score=site.score;
      if(site.buildingId) {
        const count=bookings(state,unit,site.buildingId);
        if(count>=GARRISON_CAPACITY) continue;
        score-=count*25;
      } else if(reserved.some(p=>distance(p,site)<9 || (site.work && earthworkAt(p.x,p.z,state)===site.work))) continue;
      const extra=distance(site,start)-range;
      if (extra>14) continue;
      choices.push({site,score:score-.9*extra});
    }
    choices.sort((a,b)=>b.score-a.score);
    // Bound route searches during hover. Compare long paths with the route
    // to the requested door so necessary detours around the river still work.
    let limit=range+26;
    let checked=false;
    const attempted=[];
    for(const {site} of choices) {
      if (attempted.length>=6) break;
      if (!site.buildingId && attempted.some(p=>distance(site,p)<9)) continue;
      attempted.push(site);
      const path=route(site);
      if(!path.length || distance(path.at(-1),site)>1) continue;
      const travel=length(start,path);
      if (travel>limit && !checked) {
        checked=true;
        limit=Math.max(limit,length(start,route({...target,buildingId:target.id}))+20);
      }
      if(travel<=limit) return path;
    }
    return null;
  };
}
