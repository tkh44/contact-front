import { postSlots } from './laurelFieldworks.js';

export const isPostId = id => typeof id==='string' && id.startsWith('fob_');
export function garrisonSites(state) {
  return state.fieldPosts?.length ? state.buildings.concat(state.fieldPosts) : state.buildings;
}
export function garrisonSite(state,id) {
  return (isPostId(id) ? state.fieldPosts : state.buildings)?.find(b=>b.id===id);
}

// One squad watches one face of a building. Its cone governs automatic fire
// and spotting, not the player's ability to explicitly shift to another room.
export const GARRISON_CAPACITY = 2;
export const WATCH_HALF_ANGLE = Math.PI * .4;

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

// The casemate has a continuous firing shelf, two return walls and a rear
// door. These are clear floor locations in the 10 × 8 m cutaway, in metres.
// The inner four positions are staggered behind gaps in the outer line.
const casemate = [
  [-3.17,2.31],[-1.24,2.49],[.72,2.23],[2.85,2.59],
  [3.44,.73],[3.26,-.99],[2.63,-2.48],[.81,-2.15],
  [-.89,-2.38],[-2.85,-2.26],[-3.54,-.58],[-3.3,.84],
  [-1.94,.83],[-.25,.58],[1.93,.83],[.83,-.71]
];

function bunkerSlots(b,yaw,count,unitId,firstYaw) {
  const r=b.rotY || 0, c=Math.cos(r), s=Math.sin(r);
  const second=unitId && b.garrisonIds?.indexOf(unitId)===1;
  // Reserve the first team's half even when two watches point in different
  // directions. A second team can take the rear ports without displacing it.
  const rank = angle => {
    const x=Math.sin(angle+r),z=Math.cos(angle+r);
    return (a,b)=>(b[0]-a[0])*x+(b[1]-a[1])*z;
  };
  const stations = casemate.slice().sort(rank(second ? firstYaw : yaw));
  // The loader works behind the two gun crews. Keep a fifth member on
  // a return wall rather than crowding all five onto the same sill.
  const reserve=stations.findIndex(([x,z])=>Math.abs(x)<1 && Math.abs(z)<1);
  stations.splice(3,0,...stations.splice(reserve,1));
  const bearing=(second ? firstYaw : yaw)+r;
  const flank=stations.findIndex(([x,z],i)=>i>=4 &&
    Math.abs(x*Math.cos(bearing)-z*Math.sin(bearing))>3);
  if (flank>=4 && flank<8) stations.splice(4,0,...stations.splice(flank,1));
  if (second) stations.splice(0,8);
  if (second && firstYaw!==yaw) stations.sort(rank(yaw));
  return stations.slice(0,count).map(([x,z])=>{
    const dx=x*c-z*s,dz=x*s+z*c;
    // Fan the flank guards out while keeping the centre on the ordered watch.
    const lateral=dx*Math.cos(yaw)-dz*Math.sin(yaw);
    return {x:b.x+dx,z:b.z+dz,coverQuality:'high',coverYaw:yaw+Math.atan2(lateral,5.4)};
  });
}

// In the simulator rotY is a positive turn from +X towards +Z.
export function windowSlots(b, yaw, count, unitId, firstYaw=yaw) {
  if (b.kind==='bunker') return bunkerSlots(b,yaw,count,unitId,firstYaw);
  if (b.kind==='fob') return postSlots(b,yaw,count,unitId);
  const r = b.rotY || 0;
  const a = yaw + r;
  const side = Math.abs(Math.sin(a)) > Math.abs(Math.cos(a));
  const sign = Math.sign(side ? Math.sin(a) : Math.cos(a));
  const across = (side ? b.depth : b.width) / 2;
  const forward = (side ? b.width : b.depth) / 2;
  const perRow = Math.min(5, Math.ceil(count / (count > 5 ? 2 : 1)));
  const second = unitId && b.garrisonIds?.indexOf(unitId) === 1;
  const places = [];
  for (let i=0;i<count;i++) {
    const row = Math.floor(i/perRow);
    const cols = Math.min(perRow, count-row*perRow);
    const lateral = (i%perRow-(cols-1)/2)*Math.min(2.45,(across-1.4)*2/Math.max(1,cols-1));
    const depth = forward - 1.5 - 1.62*row - (second ? 2.9 : 0);
    let x = side ? depth*sign : lateral;
    let z = side ? lateral : depth*sign;
    if (b.kind==='windmill') {
      const k = Math.min(1,3.42/Math.hypot(x,z));
      x *= k; z *= k;
    }
    const dx=x*Math.cos(r)-z*Math.sin(r),dz=x*Math.sin(r)+z*Math.cos(r);
    const drift=Math.atan2(dx*Math.cos(yaw)-dz*Math.sin(yaw),10);
    places.push({x:b.x+dx,z:b.z+dz,coverQuality:'high',coverYaw:yaw+drift});
  }
  return places;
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
  const damage = b.kind==='bunker' && b.maxHp>0 && Number.isFinite(b.hp)
    ? ' · Structure '+Math.max(1,Math.round(100*b.hp/b.maxHp))+'%'
    : b.state==='cutaway2' ? ' · DAMAGED' : '';
  if (b.kind==='fob') return 'FOB · '+b.name+' · '+status+
    (!assault && !enemy && progress===null && inside+reserved<GARRISON_CAPACITY ? ' · Right-click to occupy' : '');
  const floor=b.stories>1 ? b.stories+' floors · ' : '';
  return b.name+' · '+floor+status+damage;
}
