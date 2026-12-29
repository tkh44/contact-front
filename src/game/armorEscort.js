import { hasContact } from './armor.js';

// No hidden contact data is needed to pair friendly units or pace the column.
const range = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const escortCrew = u => u?.alive && u.variant==='engineer' && !u.carrierId &&
  !u.garrisonBuildingId && !u.boardTargetId && !u.abandoned;
export const escortVehicle = u => u?.alive && u.isVehicle && !u.isConvoy && !u.abandoned;

export function escortChoice(state,selected) {
  if (selected.length>2 || !selected.length) return null;
  const side=selected[0].faction;
  if (selected.some(u=>u.faction!==side)) return null;
  const own=state.units.filter(u=>u.faction===side);
  let crew=selected.find(escortCrew), vehicle=selected.find(escortVehicle);
  if (selected.length===2 && (!crew || !vehicle)) return null;
  if (crew?.escortId && !vehicle) vehicle=own.find(v=>v.id===crew.escortId);
  if (vehicle && !crew) crew=own.find(u=>escortCrew(u) && u.escortId===vehicle.id);
  if (crew && !vehicle) {
    // Prefer a nearby main tank. Selecting a pair always chooses that exact hull.
    const score=v=>range(crew,v)+(v.modelKey==='tank' ? 0 : 24);
    vehicle=own.filter(v=>escortVehicle(v) && range(crew,v)<=80 &&
      !own.some(t=>escortCrew(t) && t.escortId===v.id)).sort((a,b)=>score(a)-score(b))[0];
  } else if (vehicle && !crew) {
    crew=own.filter(u=>escortCrew(u) && !u.escortId && range(u,vehicle)<=80)
      .sort((a,b)=>range(a,vehicle)-range(b,vehicle))[0];
  }
  if (!crew || !vehicle || !escortVehicle(vehicle) ||
      own.some(t=>t!==crew && escortCrew(t) && t.escortId===vehicle.id)) return null;
  return {crew,vehicle,linked:crew.escortId===vehicle.id};
}

export function endEscort(crew) {
  if (!crew.escortId) return;
  if (crew.waypoints[0]?.escortLeg) {
    crew.waypoints.length=0;
    crew.order='IDLE';
  }
  delete crew.escortId;
  delete crew.escortRetry;
}

export function assignEscort(state,cmd) {
  if (state.phase!=='battle' || cmd.unitIds?.length!==1) return;
  const crew=state.units.find(u=>u.id===cmd.unitIds[0] && u.faction===cmd.faction);
  if (!escortCrew(crew)) return;
  if (cmd.vehicleId===null) { endEscort(crew); return; }
  const car=state.units.find(v=>v.id===cmd.vehicleId && v.faction===cmd.faction);
  if (!escortVehicle(car) || !escortChoice(state,[crew,car]) || crew.moraleState!=='Stable') return;
  crew.escortId=car.id;
  crew.escortRetry=0;
  crew.waypoints.length=0;
  crew.order='IDLE';
  crew.targetUnitId=crew.fireOrder=crew.repairingId=null;
  crew.repairInPlace=crew.deployProne=crew.holdFire=false;
}

// The crew never teleports to a moving hull. A normal advance makes room
// for infantry to catch up. A rush or reverse always keeps full speed.
export function columnSpeed(state,vehicle,speed,order) {
  if (order!=='MOVE' && order!=='ATTACK_MOVE') return speed;
  const crew=state.units.find(u=>u.escortId===vehicle.id && escortCrew(u));
  if (!crew || crew.moraleState!=='Stable' || crew.stunnedTicks) return speed;
  const gap=range(crew,vehicle);
  return Math.min(speed,gap>16 ? 2 : gap>10 ? 3 : 3.8);
}

// A missile screen takes priority. The throw uses the incoming
// bearing, never the hidden launch unit. Do not double up a manual screen.
export function screenPoint(state,crew,vehicle,delay,clearShot) {
  if (crew.holdFire || crew.smokeCharges<=0 || crew.smokeCooldown>0 ||
      crew.suppression>25 || range(crew,vehicle)>16 ||
      state.tick-vehicle.lastSmokeTick<delay*3) return null;
  const missile=state.projectiles.find(p=>p.kind==='atgm' && p.targetUnitId===vehicle.id &&
    p.faction!==crew.faction && p.warned && !p.guidanceLost && state.tick-p.warnedAt>=delay);
  if (!missile) {
    // Screen a recently disabled vehicle during track service. Keep the
    // last charge for a missile and never infer a hidden attacker's bearing.
    if (!(state.supportVersion>=2) || !vehicle.immobilized || crew.smokeCharges<2 ||
        !vehicle.lastHullHit || state.tick-vehicle.lastHullHit.tick<delay ||
        state.tick-vehicle.lastHullHit.tick>delay*5 || !(vehicle.returnUntilTick>state.tick)) return null;
    const enemy=state.units.find(u=>u.id===vehicle.recentAttackerId);
    if (!hasContact(crew.faction,enemy) || !clearShot?.(state,enemy,vehicle)) return null;
    const d=range(enemy,vehicle);
    if (d<38) return null;
    const point={x:vehicle.x+18*(enemy.x-vehicle.x)/d,z:vehicle.z+18*(enemy.z-vehicle.z)/d};
    if (range(crew,point)>30 || state.smokes.some(s=>s.ttl>0 && range(s,point)<(s.maxRadius||s.radius)+4)) return null;
    return point;
  }
  const t=Math.min(.55,12/(range(missile,vehicle)||1));
  const point={x:vehicle.x+(missile.x-vehicle.x)*t,z:vehicle.z+(missile.z-vehicle.z)*t};
  if (range(crew,point)>30 || state.smokes.some(s=>s.ttl>0 && range(s,point)<s.radius+4)) return null;
  return point;
}
