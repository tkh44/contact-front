import { isInsideBuilding, segmentIntersectsBox2D } from './buildingFootprint.js';
import { isWaterAt } from './mapData.js';

// The simulation already assigned each man a legal station. Only his
// interpolated walk needs a corner when the straight line crosses a wreck.
// A rectangle has at most two corners on the shortest detour. Recheck
// visibility each frame so a changed order releases the old route.
const corners = new WeakMap();
function hullCorners(hull) {
  let result=corners.get(hull);
  if (result) return result;
  const c=Math.cos(hull.rotY), s=Math.sin(hull.rotY);
  const x=hull.width/2+1, z=hull.depth/2+1;
  result=[[-x,-z],[x,-z],[x,z],[-x,z]].map(([dx,dz])=>({
    x:hull.x+c*dx-s*dz, z:hull.z+s*dx+c*dz
  }));
  corners.set(hull,result);
  return result;
}

function blocked(state,p) {
  return isWaterAt(p.x,p.z) || state.buildings?.some(b=>
    !b.passable && b.state!=='rubbled' && isInsideBuilding(b,p.x,p.z,.45));
}

export function shelterCorner(state,side,x,z,tx,tz) {
  const wrecks=state?.wrecks?.[side];
  if (!wrecks?.length) return null;
  for (const w of wrecks) {
    if (Math.abs(x-w.x)>16 || Math.abs(z-w.z)>16 ||
        !segmentIntersectsBox2D(x,z,tx,tz,w,.75) ||
        isInsideBuilding(w,x,z,.75) || isInsideBuilding(w,tx,tz,.75)) continue;
    const ring=hullCorners(w);
    let cost=Infinity, next=null;
    for(let i=0;i<4;i++) {
      const a=ring[i];
      if (segmentIntersectsBox2D(x,z,a.x,a.z,w,.75) || blocked(state,a)) continue;
      const start=Math.hypot(a.x-x,a.z-z);
      if(start<.01) continue;
      for(let j=i-1;j<=i+1;j++) {
        const b=ring[(j+4)%4];
        if (segmentIntersectsBox2D(b.x,b.z,tx,tz,w,.75) || (a!==b && blocked(state,b))) continue;
        const d=start+Math.hypot(a.x-b.x,a.z-b.z)+Math.hypot(tx-b.x,tz-b.z);
        if(d<cost) {cost=d;next=a;}
      }
    }
    return next;
  }
  return null;
}
