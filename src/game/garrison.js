import { buildingCondition, buildingDamageStage, buildingProtection } from './buildingDamage.js';
import { postSlots } from './laurelFieldworks.js';

export const isPostId = id => typeof id==='string' && id.startsWith('fob_');
export function garrisonSites(state) {
  return state.fieldPosts?.length ? state.buildings.concat(state.fieldPosts) : state.buildings;
}
export function garrisonSite(state,id) {
  return (isPostId(id) ? state.fieldPosts : state.buildings)?.find(b=>b.id===id);
}

// Each squad can prioritize a different part of the perimeter.
export const GARRISON_CAPACITY = 2;
export const WATCH_HALF_ANGLE = Math.PI * .4;

// A narrow gun slit is easier to fight through than to search through.
// Shared reports and muzzle flashes can still cue the whole perimeter.
export function flankSight(b) {
  return b?.kind==='bunker' ? 75 : 120;
}

export function canEnter(u) {
  return !u.isVehicle && u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun';
}

export function watching(u, target) {
  if (!u.garrisonBuildingId || !Number.isFinite(u.windowYaw)) return true;
  const dx = target.x-u.x, dz = target.z-u.z;
  const d = Math.hypot(dx,dz);
  // Sentries still defend the entrances at close range.
  return d <= 21 || dx*Math.sin(u.windowYaw)+dz*Math.cos(u.windowYaw) >= d*Math.cos(WATCH_HALF_ANGLE);
}

// The ordered watch retains its observation bonus and controls nearby flags.
// Flank sentries can use the other doors, low parapets and windows too.
export function canWatch(state,u,target) {
  return watching(u,target) || (state.garrisonVersion>=2 && !!garrisonSite(state,u.garrisonBuildingId)?.garrisonable);
}

// Match the cutaway's local walls (+Z, +X, -Z, -X). Offset to a real opening
// instead of projecting an interior shooter through a pier or a solid corner.
export function firingPort(b,target) {
  if (!b || b.kind==='fob') return null;
  const r=b.rotY || 0, c=Math.cos(r), s=Math.sin(r);
  const dx=target.x-b.x,dz=target.z-b.z;
  const x=c*dx+s*dz,z=c*dz-s*dx;
  if (b.kind==='windmill') {
    // Vale's round tower has a doorway and five window stacks, with
    // the whole sweep turned to clear the sails (see windmill.js).
    if (Math.hypot(x,z)<4.6) return null;
    const step=Math.PI/3;
    const side=(Math.round((Math.atan2(x,z)+.28)/step)+6)%6;
    const yaw=side*step-.28-r;
    return {side,yaw,x:b.x+4.6*Math.sin(yaw),z:b.z+4.6*Math.cos(yaw)};
  }
  const side=Math.abs(x)*b.depth>Math.abs(z)*b.width ? (x>0?1:3) : (z>0?0:2);
  const across=side%2 ? b.depth : b.width, front=(side%2 ? b.width : b.depth)/2;
  const normal=side%2 ? Math.abs(x) : Math.abs(z);
  if (normal<front) return null;
  const along=[x,-z,-x,z][side]*front/normal;
  let slot;
  if (b.kind==='bunker') {
    const limit=across/2-1.1;
    slot=Math.max(-limit,Math.min(limit,along));
    if (side===2 && Math.abs(slot)>.81 && Math.abs(slot)<1.4) slot=Math.sign(slot)*1.4;
  } else {
    const count=Math.max(3,2*Math.floor(across/8)+1),pitch=(across-.8)/count;
    const half=(count-1)/2;
    slot=Math.max(-half,Math.min(half,Math.round(along/pitch)))*pitch;
  }
  const yaw=side*Math.PI/2-r,ns=Math.sin(yaw),nc=Math.cos(yaw);
  return {side,yaw,x:b.x+ns*front+nc*slot,z:b.z+nc*front-ns*slot};
}

// The cutaway has four staggered firing rows clear of ammunition boxes,
// duckboards and the rear door. A full pair of rifle teams needs 24 places.
const casemate = [
  [-3.48,2.28],[-2.10,2.51],[-.71,2.23],[.70,2.49],[2.14,2.34],[3.50,2.49],
  [-3.38,.73],[-1.98,.91],[-.57,.79],[.82,.91],[2.22,.72],[3.61,.88],
  [-3.62,-.74],[-2.24,-.62],[-.86,-.91],[.57,-.69],[1.98,-.85],[3.38,-.67],
  [-3.43,-2.38],[-2.06,-2.22],[-.69,-2.52],[.69,-2.38],[2.08,-2.24],[3.46,-2.44]
];

// Windows on every facade, then four inboard positions for the relief file.
// Work from fixed local stations so the two watches cannot claim one place.
function roomStations(b) {
  if (b.kind==='bunker') return casemate;
  const points=[];
  if (b.kind==='windmill') {
    for (const [n,r] of [[16,3.34],[8,1.78]]) for(let i=0;i<n;i++) {
      const a=(i+.5)*Math.PI*2/n;
      points.push([Math.cos(a)*r,Math.sin(a)*r]);
    }
    return points;
  }
  const w=b.width*.5-1.32,d=b.depth*.5-1.32;
  for (const sign of [-1,1]) {
    for (let i=0;i<6;i++) points.push([(i/2.5-1)*w,sign*(d-(i%2)*.18)]);
    for (let i=0;i<4;i++) points.push([sign*(w-(i%2)*.18),(i/2.5-.6)*d]);
    for (const other of [-1,1]) points.push([sign*(w-1.55),other*(d-1.5)]);
  }
  return points;
}

// In the simulator rotY is a positive turn from +X towards +Z.
export function windowSlots(b, yaw, count, unitId, firstYaw=yaw, ports=null, firstPorts=null) {
  if (b.kind==='fob') return postSlots(b,yaw,count,unitId);
  const r=b.rotY || 0, c=Math.cos(r), s=Math.sin(r);
  const second=unitId && b.garrisonIds?.indexOf(unitId)===1;
  const rank = angle => {
    const x=Math.sin(angle+r),z=Math.cos(angle+r);
    return (a,b)=>(b[0]-a[0])*x+(b[1]-a[1])*z;
  };
  const stations=roomStations(b).slice();
  // Allocate in the same order for both occupants, even if the lead squad
  // has casualties. The rear team never takes a seat from the first twelve.
  function take(n,angle,faces) {
    if (!faces?.length) return stations.sort(rank(angle)).splice(0,n);
    const result=[];
    for (let i=0;i<n;i++) {
      const port=faces[i%faces.length];
      let pick=0,best=Infinity;
      for (let j=0;j<stations.length;j++) {
        const [x,z]=stations[j];
        const distance=(b.x+x*c-z*s-port.x)**2+(b.z+x*s+z*c-port.z)**2;
        if (distance<best) {pick=j;best=distance;}
      }
      result.push([...stations.splice(pick,1)[0],port]);
    }
    return result;
  }
  if (second) take(12,firstYaw,firstPorts);
  return take(count,yaw,ports).map(([x,z,port])=>{
    const dx=x*c-z*s,dz=x*s+z*c;
    if (port) return {x:b.x+dx,z:b.z+dz,coverQuality:'high',
      coverYaw:Math.atan2(port.x-b.x-dx,port.z-b.z-dz)};
    // Keep the ordered sector while assigning flank guards their own arcs.
    const lateral=dx*Math.cos(yaw)-dz*Math.sin(yaw);
    const fan=Math.atan2(lateral,b.kind==='bunker' ? 5.4 : Math.max(8,b.width*.56));
    return {x:b.x+dx,z:b.z+dz,coverQuality:'high',coverYaw:yaw+fan};
  });
}

// Deliberately ignore enemy reservation lists and unseen occupants. A hostile
// house should look no different from an empty one until there is contact.
export function buildingIntel(state,b,side,pending=[]) {
  let inside = 0, enemy = false, progress = null;
  const reserved = new Set();
  for (const u of state.units) {
    if (!u.alive) continue;
    if (u.faction !== side) {
      if (u.garrisonBuildingId===b.id && (side==='orelia'?u.spottedByOrelia:u.spottedBySeveria)) enemy=true;
      continue;
    }
    if (u.garrisonBuildingId === b.id) inside++;
    else {
      if (u.breach?.buildingId===b.id) progress = Math.max(progress||0,u.breach.progress);
      if (u.waypoints?.some(w=>w.buildingId===b.id)) reserved.add(u.id);
    }
  }
  for (const c of pending) {
    if (c.faction!==side || c.cmd!=='ORDER_UNITS') continue;
    for (const id of c.unitIds || []) {
      if (!c.queue) reserved.delete(id);
      if (c.buildingId===b.id && (c.orderType==='GARRISON'||c.orderType==='ASSAULT'||c.orderType==='ATTACK_MOVE') &&
          state.units.some(u=>u.id===id && u.alive && u.faction===side && canEnter(u) && u.garrisonBuildingId!==b.id)) reserved.add(id);
    }
  }
  return {inside, reserved:Math.min(GARRISON_CAPACITY-inside,reserved.size), enemy, progress};
}

export function buildingLabel(b, intel, assault=false) {
  const {inside, reserved, enemy, progress} = intel;
  const status = progress !== null ? 'CLEARING ' + Math.floor(progress*100) + '%' :
    assault ? 'ASSAULT' : enemy ? 'HOSTILE · X TO CLEAR' :
    inside + '/' + GARRISON_CAPACITY + ' TEAMS' + (reserved ? ' · +' + reserved + ' EN ROUTE' : '');
  const stage=buildingDamageStage(b);
  const label=['Intact','Light damage','Damaged','Critical','Destroyed'][stage];
  const damage = b.maxHp>0 && Number.isFinite(b.hp)
    ? ' · '+label+' · Structure '+Math.max(0,Math.round(100*buildingCondition(b)))+
      '% · Cover '+Math.round(100*buildingProtection(b))+'%'
    : stage ? ' · '+label.toUpperCase() : '';
  if (b.kind==='fob') return 'FOB · '+b.name+' · '+status+
    (!assault && !enemy && progress===null && inside+reserved<GARRISON_CAPACITY ? ' · Right-click to occupy' : '');
  const floor=b.stories>1 ? b.stories+' floors · ' : '';
  return b.name+' · '+floor+status+damage;
}
