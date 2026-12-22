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

// In the simulator rotY is a positive turn from +X towards +Z.
export function windowSlots(b, yaw, count, unitId) {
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
    places.push({x:b.x+x*Math.cos(r)-z*Math.sin(r),z:b.z+x*Math.sin(r)+z*Math.cos(r),coverQuality:'high'});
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
  const damage = b.state==='cutaway2' ? ' · DAMAGED' : '';
  return b.name + ' · ' + b.stories + ' floors · ' + status + damage;
}
