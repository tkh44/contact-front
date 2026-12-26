import { inspectTransport } from './simCore.js';

// One team can own a reservation at a time. The live manifest only includes
// accepted orders. Also account for the local plan before the next sim tick.
export function boardingQueue(state, vehicle, pending = []) {
  const teams = new Map();
  for (const t of state.units) {
    if (t.alive && t.faction === vehicle.faction && !t.carrierId && t.boardTargetId === vehicle.id)
      teams.set(t.id,t);
  }
  for (const c of pending) {
    if (c.faction !== vehicle.faction) continue;
    const ids = c.unitIds || [];
    if (c.orderType === 'STOP') {
      if (ids.includes(vehicle.id)) teams.clear();
      else for (const id of ids) teams.delete(id);
    } else if (c.cmd === 'BOARD' || c.orderType === 'RIDE') {
      const targetsThis = c.cmd === 'BOARD' ? c.vehicleId === vehicle.id : ids.includes(vehicle.id);
      for (const t of state.units) if (t.alive && t.faction === vehicle.faction && !t.isVehicle &&
          !t.carrierId && (ids.includes(t.id) || t.id === c.teamId)) {
        if (targetsThis) teams.set(t.id,t);
        else teams.delete(t.id);
      }
    }
  }
  const incoming = Array.from(teams.values());
  return {incoming, reserved: incoming.reduce((n,t)=>n+t.aliveCount,0)};
}

export function boardingPreview(state, teams, vehicle, pending) {
  const {incoming,reserved} = boardingQueue(state,vehicle,pending);
  // Halt and a replacement order can release a reservation while paused.
  // Query the same validator against the projected manifest, including morale,
  // pickup lock and setup-zone checks, without mutating authoritative units.
  let projected = state;
  let car = vehicle;
  if (pending?.length) {
    if (vehicle.pickupTeamId && !incoming.some(t=>t.id===vehicle.pickupTeamId))
      car = {...vehicle,pickupTeamId:null};
    projected = {...state,units:state.units.map(t=>
      t.boardTargetId===vehicle.id && !incoming.includes(t) ? {...t,boardTargetId:null} : t)};
  }
  const checks = teams.map(team => inspectTransport(projected,team,car));
  const info = checks[0] || inspectTransport(projected,null,car);
  const free = Math.max(0,info.seats-info.occupied-reserved);
  const manifest = {...info, reserved, freeSeats:free};
  const newTeams = teams.filter(t=>!incoming.includes(t));
  const size = newTeams.reduce((n,t)=>n+t.aliveCount,0);
  const invalid = checks.find((c,i)=>!c.canBoard && newTeams.includes(teams[i]));
  if (invalid && !['TOO_LARGE','OCCUPIED','NO_SEATS'].includes(invalid.reason)) return invalid;
  if (!newTeams.length) return {...manifest,canBoard:false,reason:'PLANNED',
    reasonText:teams.some(t=>t.boardTargetId===vehicle.id) ? 'Boarding · H to cancel' : 'Boarding planned'};
  if (size > free) return {...manifest,canBoard:false,reason:'OCCUPIED',
    reasonText:`Need ${size} seats · ${free} free${reserved ? ' · '+reserved+' reserved' : ''}`};
  if (invalid) return invalid;
  const approach = checks.some(c=>c.needsApproach);
  return {...manifest, canBoard:true, teams:newTeams, after:info.occupied+reserved+size,
    needsApproach:approach, immediate:!approach, distance:Math.max(...checks.map(c=>c.distance))};
}

export function loadingStatus(team, vehicle) {
  if (team.boardTargetId!==vehicle.id) return 'Planned';
  if (team.boardTicks > 0) {
    const loaded = team.soldiers.filter(s=>s.alive && s.embarking).length;
    return `Boarding ${loaded}/${team.aliveCount}`;
  }
  const distance = Math.round(Math.hypot(vehicle.x-team.x,vehicle.z-team.z));
  if (distance <= 6 && (vehicle.speed > .3 || vehicle.waypoints.length)) return 'Waiting for halt';
  return distance > 5 ? `Approaching · ${distance} m` : 'At the ramp';
}
