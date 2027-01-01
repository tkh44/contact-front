import { garrisonSite, canEnter } from './garrison.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { rememberWreck } from './wreckCover.js';
import { packObservers } from './terrainSight.js';

// Crew visibility and command are distinct. An embarked unit can be linked
// but cannot relay orders. Loadout previews run before a world is bound.
export function refreshOfficerAuras(state,entities) {
  for (const u of state.units) u.inOfficerAura = false;
  for (const off of state.units) {
    if (!off.alive || off.carrierId || !off.isOfficer) continue;
    const rows = entities ? entities.nearby(off,off.commandRadius) : state.units;
    for (const u of rows) {
      if (u.alive && off.faction === u.faction &&
          Math.hypot(off.x-u.x,off.z-u.z) <= off.commandRadius) u.inOfficerAura = true;
    }
  }
}

// A team wrestling for an entrance knows who is on the other side even
// when smoke obscures the actual sightline. This is presentation only. It
// must never grant shared spotting, a target lock or a last-known position.
function refreshEntranceContacts(state) {
  for (const u of state.units) u.entranceContact = false;
  for (const u of state.units) {
    const exit = u.entranceExit;
    if (!u.breach && !exit) continue;
    if (!u.alive || u.carrierId || u.garrisonBuildingId) {
      if (exit) delete u.entranceExit;
      continue;
    }
    if (exit) {
      // Stay with the specific pair only while the original assault team
      // still holds this site and the retreat is at its immediate perimeter.
      const site = garrisonSite(state,exit.buildingId);
      const victor = state.units.find(t=>t.id===exit.clearedBy);
      if (state.tick >= exit.untilTick || !victor?.alive || victor.carrierId ||
          victor.garrisonBuildingId !== exit.buildingId || !site || site.state === 'rubbled' ||
          !isInsideBuilding(site,u.x,u.z,5)) {
        delete u.entranceExit;
      } else {
        u.entranceContact = victor.entranceContact = true;
      }
    }
    if (!u.breach) continue;
    const site = garrisonSite(state,u.breach.buildingId);
    if (!site || site.state === 'rubbled' || !isInsideBuilding(site,u.x,u.z,1.8)) continue;
    for (const defender of state.units) {
      if (defender.alive && !defender.carrierId && defender.faction!==u.faction &&
          defender.garrisonBuildingId===site.id) u.entranceContact = defender.entranceContact = true;
    }
  }
}

export function refreshSpotting(state, hasLineOfSight, maximumSight) {
  refreshEntranceContacts(state);
  const oreliaUnits = [];
  const severiaUnits = [];
  for (const u of state.units) {
    if (!u.alive || u.carrierId) continue;
    if (u.faction === 'orelia') {
      u.spottedByOrelia = true;
      u.spottedBySeveria = false;
      oreliaUnits.push(u);
    } else {
      u.spottedBySeveria = true;
      u.spottedByOrelia = false;
      severiaUnits.push(u);
    }
  }

  // The renderer persists a spotted wreck. A previously unseen loss can
  // still be discovered later, with the same sight rules as a live hull.
  if (state.wrecks) for (const hull of state.units) {
    if (hull.alive || !hull.isVehicle || hull.convoyStatus==='delivered') continue;
    const north = hull.faction === 'severia';
    const flag = north ? 'spottedByOrelia' : 'spottedBySeveria';
    if (hull[flag]) continue;
    const viewers = north ? oreliaUnits : severiaUnits;
    if (viewers.some(v => hasLineOfSight(state,v,hull))) {
      hull[flag] = true;
      rememberWreck(state,hull,north ? 'orelia' : 'severia');
    }
  }

  spotTargets(state, hasLineOfSight, maximumSight, oreliaUnits, severiaUnits, 'orelia', 'spottedByOrelia');
  spotTargets(state, hasLineOfSight, maximumSight, severiaUnits, oreliaUnits, 'severia', 'spottedBySeveria');
}

function spotTargets(state, hasLineOfSight, maximumSight, viewers, targets, faction, flag) {
  const spotCache = { creeping: false, hasConceal: false, baseConceal: 0 };
  const inRange = targets.length >= 4 ? packObservers?.(viewers, maximumSight) : null;
  for (const target of targets) {
    let mask = inRange?.(target.x, target.z);
    if (mask === 0) continue;
    spotCache.creeping = target.order === 'SNEAK' && canEnter(target);
    spotCache.hasConceal = false;
    // Preserve observer order and the full JS rules for every possible hit.
    for (let vi = 0; mask == null ? vi < viewers.length : mask; vi++) {
      if (mask) {
        vi = 31 - Math.clz32(mask & -mask);
        mask &= mask - 1;
      }
      if (hasLineOfSight(state, viewers[vi], target, spotCache)) {
        target[flag] = true;
        target.lastKnownPos[faction] = { x: target.x, z: target.z, tick: state.tick };
        break;
      }
    }
  }
}
