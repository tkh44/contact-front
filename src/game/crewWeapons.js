// A piece uses one infantry team slot. Artillery ammunition is distinct from
// magazines and hand smoke, and the crew takes individual casualties.
export function crewTeams(infantry, prefix) {
  const teams = [
    {
      variant: 'mortar_light', crewWeapon: 'mortar', shortName: '60mm mortar',
      name: '60mm Light Mortar Team', role: 'Mobile indirect fire · 45–320 m · 2 s setup',
      weapons: '24 HE rounds, 5 smoke rounds', cost: 105, squadSize: 3,
      moveSpeed: 2.65, sprintSpeed: 3.7, sightRange: 150, maxAmmo: 24, maxCrewSmoke: 5,
      caliberMm: 60, minRange: 45, mainRange: 320, setupSeconds: 2, reloadSeconds: 2.7,
      blastRadius: 12, mainDamage: 64, suppressionPower: 43
    },
    {
      variant: 'mortar_medium', crewWeapon: 'mortar', shortName: '82mm mortar',
      name: '82mm Medium Mortar Section', role: 'Heavy indirect fire · 65–420 m · 3 s setup',
      weapons: '18 HE rounds, 4 smoke rounds', cost: 140, squadSize: 4,
      moveSpeed: 2.1, sprintSpeed: 2.75, sightRange: 150, maxAmmo: 18, maxCrewSmoke: 4,
      caliberMm: 82, minRange: 65, mainRange: 420, setupSeconds: 3, reloadSeconds: 3.6,
      blastRadius: 15, mainDamage: 88, suppressionPower: 53
    },
    {
      variant: 'at_gun', crewWeapon: 'gun', shortName: 'AT gun',
      name: '100mm Anti-Tank Gun', role: 'Direct fire against armor · 275 m · 4 s setup',
      weapons: '24 rounds · armor piercing or HE', cost: 170, squadSize: 4,
      moveSpeed: 1.65, sprintSpeed: 1.65, sightRange: 230, maxAmmo: 24,
      caliberMm: 100, minRange: 0, mainRange: 275, setupSeconds: 4, reloadSeconds: 4.1,
      blastRadius: 8, mainPen: 450, armorDamage: 155, mainDamage: 75, suppressionPower: 39
    },
    {
      variant: 'field_gun', crewWeapon: 'gun', shortName: 'Field gun',
      name: '122mm Field Gun', role: 'Direct HE against buildings · 255 m · 5 s setup',
      weapons: '20 high-explosive rounds', cost: 190, squadSize: 5,
      moveSpeed: 1.3, sprintSpeed: 1.3, sightRange: 215, maxAmmo: 20,
      caliberMm: 122, minRange: 0, mainRange: 255, setupSeconds: 5, reloadSeconds: 5.2,
      blastRadius: 14, mainPen: 56, armorDamage: 54, mainDamage: 115, suppressionPower: 56
    }
  ];
  return teams.map(d => Object.freeze({
    ...infantry, ...d, id: prefix + d.variant, smokeCharges: 0, stealth: .1,
    roles: Object.freeze(['gunner', 'loader', ...Array(d.squadSize - 2).fill('rifle')])
  }));
}

export function isOrdnance(u) {
  return u.crewWeapon === 'mortar' || u.crewWeapon === 'gun';
}

export const GUARD_AMMO=30;

export function initCrew(def, yaw) {
  if (!def.crewWeapon) return;
  return {
    ...(def.crewWeapon==='mg' ? {} : {guardAmmo:GUARD_AMMO,guardReadyTick:0}),
    crewWeapon: def.crewWeapon, operatorIndex: def.crewWeapon === 'mg' ? 1 : 0,
    weaponYaw: yaw, weaponRecoil: 0, crewSmoke: def.maxCrewSmoke || 0,
    setupTicks: 0, reloadTicks: 0, handoffTicks: 0, abandoned: false, crewActivity: 'Ready'
  };
}

// A knocked-out piece stays at its last position even as survivors withdraw.
export function abandonWeapon(state, u) {
  if (!isOrdnance(u) || u.abandoned) return;
  u.abandoned = true;
  u.abandonedX = u.x;
  u.abandonedZ = u.z;
  u.operatorIndex = -1;
  u.fireOrder = u.autoTargetId = u.targetUnitId = null;
  u.setupTicks = u.reloadTicks = u.handoffTicks = u.weaponRecoil = 0;
  u.crewActivity = 'Abandoned';
  state.events.push({type:'GUN_ABANDONED', faction:u.faction, unitId:u.id, x:u.x, y:u.y, z:u.z});
}

export function updateOperator(state, u, tickRate) {
  if (!u.crewWeapon || u.abandoned) return;
  if (isOrdnance(u) && u.aliveCount < 2) return abandonWeapon(state, u);
  if (u.soldiers[u.operatorIndex]?.alive || !u.aliveCount) return;
  const previous = u.operatorIndex;
  // Prefer trained assistants. Handing off never refills ammunition.
  const deputy = u.soldiers.find(s => s.alive && (s.role === 'mg' || s.role === 'loader'))
    || u.soldiers.find(s => s.alive);
  u.operatorIndex = deputy.index;
  u.handoffTicks = Math.round(tickRate * (deputy.role === 'mg' ? .6 : 2.5));
  u.crewActivity = 'Changing gunner';
  state.events.push({type:'CREW_HANDOFF', unitId:u.id, faction:u.faction, previous,
    operatorIndex:u.operatorIndex, x:u.x, y:u.y, z:u.z});
}

// Reassign stations by surviving roster order, including after a handoff.
// The first spare rifle guards the team while the other two work the piece.
export function crewRole(u,index) {
  if (u.abandoned || !u.soldiers[index].alive) return 'rifle';
  if (index===u.operatorIndex) return 'gunner';
  let rank=0;
  for (let i=0;i<index;i++) if (i!==u.operatorIndex && u.soldiers[i].alive) rank++;
  return rank===0 ? 'loader' : rank===1 ? 'spotter' : 'rifle';
}

export function positionCrew(u) {
  const moving = u.speed > .1;
  const yaw = moving ? u.hullYaw : u.weaponYaw;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  let next = 1;
  for (const s of u.soldiers) {
    if (!s.alive) continue;
    const k = s.index === u.operatorIndex ? 0 : next++;
    const gun = u.crewWeapon === 'gun';
    const spread = k < 2 ? (moving ? .65 : gun ? .85 : .68) : k === 4 ? 0 : 1.8;
    const side = k % 2 ? spread : -spread;
    const front = k < 2 ? (moving ? .9 : gun ? -1 : -.5) : k === 4 ? -2.6 : -1.8;
    s.offsetX = side * cos + front * sin;
    s.offsetZ = front * cos - side * sin;
    s.worldX = u.x + s.offsetX;
    s.worldZ = u.z + s.offsetZ;
    s.coverQuality = u.coverQuality;
  }
}

export function crewSolution(unit, def, target, distance, orderType, missileVersion) {
  const mortar = unit.crewWeapon === 'mortar';
  const smoke = orderType === 'SMOKE_FIRE';
  const reason = unit.abandoned ? 'CREW_ABANDONED'
    : smoke && (!mortar || !unit.crewSmoke) ? 'NO_SMOKE'
    : !smoke && !unit.ammo ? 'NO_WEAPON'
    : distance < def.minRange ? 'MIN_RANGE' : distance > def.mainRange ? 'OUT_OF_RANGE' : null;
  const stress = unit.moraleState === 'Cowering' ? 1.5 : 1;
  // Observers can correct onto a stationary vehicle. A moving vehicle
  // can still leave the fixed impact area during flight.
  const observed = target.isVehicle && target.speed < .75;
  const heScatter = observed ? 1.75 + distance / 180 : 3.5 + distance / 65;
  const flightSeconds = mortar ? 2.75 + distance / 135 : Math.max(.2, distance / 350);
  let scatter = mortar ? smoke ? 2.4 : heScatter : .65 + distance / 175;
  if (missileVersion>=2 && unit.variant==='at_gun' && target.isVehicle && distance>0 && target.speed>.75) {
    // A close broadside crossing is harder to track through the sights.
    // Fade the error before travel alone carries the hull out of the
    // 3.2 m footprint. More dispersion there would *increase* hit rates.
    const cross = Math.abs((target.x-unit.x)*target.vz - (target.z-unit.z)*target.vx);
    const angularSpeed = cross / (distance*distance);
    const travel = target.speed * flightSeconds;
    const weight = Math.max(0,Math.min(1,(2.8-travel)/.8));
    if (Number.isFinite(angularSpeed)) scatter += Math.min(.88,angularSpeed*9.5)*weight;
  }
  scatter *= stress;
  return {reason, range:def.mainRange, minRange:def.minRange, target, scatter, flightSeconds,
    radius: smoke ? 17 : def.blastRadius};
}

// Direct LOS is checked on release. A ballistic round never consults a
// target in flight, so moving out of the blast zone really works.
export function stepRound(p, rate) {
  const t = Math.min(1, 1 - p.ttl / p.durationTicks);
  const x = p.startX + (p.aimX - p.startX) * t;
  const z = p.startZ + (p.aimZ - p.startZ) * t;
  const y = p.startY + (p.endY - p.startY) * t + 4 * p.arc * t * (1 - t);
  p.vx = (x - p.x) * rate;
  p.vy = (y - p.y) * rate;
  p.vz = (z - p.z) * rate;
  p.x = x;
  p.y = y;
  p.z = z;
}
