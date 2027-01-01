import { hasContact } from './armor.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { garrisonSites, canEnter, canWatch } from './garrison.js';
import { getCrossingAt } from './mapData.js';

const BOUND = 10; // metres past the covering team
const HELPER_REACH = 90;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Only the last waypoint of a leg names its building. Never borrow the
// destination of a queued assault, even behind another ASSAULT order.
export function assaultGoal(u) {
  if (u.order !== 'ASSAULT' || !u.alive || !canEnter(u) || u.carrierId ||
      u.boardTargetId || u.garrisonBuildingId || u.abandoned || u.immobilized) return;
  for (const wp of u.waypoints) {
    if (wp.activate || wp.vehicleId || wp.orderType !== 'ASSAULT') return;
    if (wp.facingYaw !== null || wp.buildingId) return wp.buildingId;
  }
}

function canCover(state, u, defenders, canEngage) {
  return u.moraleState === 'Stable' && !u.stunnedTicks && !u.handoffTicks &&
    !u.holdFire && !u.fireOrder && !u.targetUnitId && u.ammo > 0 &&
    defenders.some(d => canWatch(state, u, d) && canEngage(state, u, d));
}

function mark(u, building, hold) {
  u.assaultSupport = { buildingId: building.id, hold };
}

function bound(state, teams, building, defenders, canEngage, previous) {
  // The order system reserves at most two entries. Leave the doorway
  // fight, pinning, and the last few metres of the rush to normal movement.
  if (teams.some(u => u.breach || u.moraleState !== 'Stable' || u.stunnedTicks ||
      isInsideBuilding(building, u.x, u.z, 5))) return;

  const shooters = teams.filter(u => !getCrossingAt(u.x, u.z) &&
    canCover(state, u, defenders, canEngage));
  if (!shooters.length) return;

  // Preserve the current role through reloads and while the teams pass.
  // From a standing start prefer an MG, then the better sheltered team.
  const [a, b] = shooters;
  const rank = u => (u.crewWeapon === 'mg' ? 1 : 0) + u.cover;
  let cover = b && rank(b) > rank(a) ? b : a;
  if (shooters.includes(previous)) cover = previous;
  const mover = shooters.find(u => u !== cover);
  if (mover) {
    const lead = distance(cover, building) - distance(mover, building);
    if (lead >= BOUND / 2) {
      // Start acquiring on the move. Keep the old gun in position until
      // its relief has a real firing solution and has finished aiming.
      const acquired = defenders.some(d => d.id === mover.autoTargetId);
      if (lead >= BOUND && acquired && mover.aimReadyTick <= state.tick && mover.weaponCooldown <= 1)
        cover = mover;
      else mark(mover, building, false);
    }
  }
  mark(cover, building, true);
}

function help(state, team, building, defenders, canEngage, entities) {
  let best, bestDistance = Infinity;
  const nearby = entities ? entities.nearby(team,HELPER_REACH) : state.units;
  for (const u of nearby) {
    if (u.faction !== team.faction || !u.alive || !canEnter(u) || u.carrierId ||
        u.boardTargetId || u.abandoned || u.repairingId || u.order !== 'IDLE' ||
        u.waypoints.length || u.speed > .05 || u.assaultSupport) continue;
    const d = distance(team, u);
    if (d > HELPER_REACH || !canCover(state, u, defenders, canEngage)) continue;
    if (!best || (u.crewWeapon === 'mg' && best.crewWeapon !== 'mg') ||
        (u.crewWeapon === best.crewWeapon && d < bestDistance)) {
      best = u;
      bestDistance = d;
    }
  }
  if (best) mark(best, building, false);
}

// Run once before movement. The only output is an automatic fire preference
// and, for the covering assaulter, a request to brake on its existing route.
export function planAssaultSupport(state, canEngage, entities) {
  let groups;
  for (const u of state.units) {
    const id = assaultGoal(u);
    const old = u.assaultSupport;
    if (old) delete u.assaultSupport;
    if (!id) continue;
    groups ??= new Map();
    const key = u.faction + '/' + id;
    if (!groups.has(key)) groups.set(key, { id, teams: [] });
    const group = groups.get(key);
    group.teams.push(u);
    if (old?.hold && old.buildingId === id) group.previous = u;
  }
  if (!groups) return;
  for (const { id, teams, previous } of groups.values()) {
    const building = garrisonSites(state).find(b => b.id === id && b.garrisonable && b.state !== 'rubbled');
    const defenders = building && state.units.filter(d =>
      hasContact(teams[0].faction, d) && d.garrisonBuildingId === id);
    if (!defenders?.length) continue;
    if (teams.length === 1) help(state, teams[0], building, defenders, canEngage, entities);
    else bound(state, teams, building, defenders, canEngage, previous);
  }
}
