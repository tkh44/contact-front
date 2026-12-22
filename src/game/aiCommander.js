import { isOnFord } from './mapData.js';
import { isOrchard } from './scenario.js';
// Pure Zero-DOM Deterministic Combined-Arms Tactical AI Commander for CONTACT FRONT: THE LAST SPAN
// Zero Math.random(), zero state mutation. Produces standard command batches for stepGameState().

import { canAssaultVehicle, hasContact } from './armor.js';
import { SIM_TICK_RATE, boardingProblem, fireSolution, screenedVehicle, hasClearShot } from './simCore.js';

function dist2D(x1, z1, x2, z2) {
  return Math.hypot(x2 - x1, z2 - z1);
}

function isSpottedToFaction(unit, faction) {
  return faction === 'orelia' ? Boolean(unit.spottedByOrelia) : Boolean(unit.spottedBySeveria);
}

function hasActiveSmokeNear(state, x, z, tol = 38) {
  for (let i = 0; i < state.smokes.length; i++) {
    const sm = state.smokes[i];
    if (sm.ttl > SIM_TICK_RATE * 3 && dist2D(sm.x, sm.z, x, z) <= tol) return true;
  }
  for (let i = 0; i < state.pendingStrikes.length; i++) {
    const st = state.pendingStrikes[i];
    if (st.strikeKind === 'smoke' && dist2D(st.x, st.z, x, z) <= tol) return true;
  }
  return false;
}

function hasPendingHeNear(state, x, z, tol = 36) {
  for (let i = 0; i < state.pendingStrikes.length; i++) {
    const st = state.pendingStrikes[i];
    if (st.strikeKind === 'he' && dist2D(st.x, st.z, x, z) <= tol) return true;
  }
  return false;
}

function findBestGarrisonBuilding(state, preferKind, nearX, nearZ) {
  let best = null;
  let bestScore = -1e9;
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (!b.garrisonable || b.state === 'rubbled') continue;
    // Leave occupied structures to their current defenders.
    if (b.garrisonIds.length) continue;

    let score = -dist2D(b.x, b.z, nearX, nearZ);
    if (preferKind && b.kind === preferKind) score += 85;
    score += b.stories * 14;
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

// A crew is a reserve, not another rifle squad to send across the road.
// Only respond to visible, actionable contacts. The teaching opponent covers
// pinned allies once, leaving lethal mortar missions to the player.
function planCrewMission(state, faction, allies) {
  if (state.timeSec < (isOrchard ? 65 : 45)) return null;
  const tubes = allies.filter(u => u.crewWeapon === 'mortar' && !u.abandoned);
  if (!tubes.length || tubes.some(u => u.fireOrder ||
    state.tick - (u.lastCrewShotTick || 0) < 32 * SIM_TICK_RATE)) return null;
  const targets = state.units.filter(u => u.alive && u.faction !== faction && isSpottedToFaction(u, faction));
  if (!targets.length) return null;
  const pinned = allies.find(u => u.moraleState === 'Pinned' && !u.isVehicle && u.crewWeapon !== 'mortar');
  const smoke = pinned && !hasActiveSmokeNear(state, pinned.x, pinned.z);
  if (isOrchard && (!smoke || tubes.some(u => u.lastCrewShotTick))) return null;
  for (const tube of tubes) {
    if (tube.moraleState !== 'Stable' || tube.waypoints.length || tube.reloadTicks || tube.setupTicks) continue;
    for (const foe of targets) {
      const orderType = smoke ? 'SMOKE_FIRE' : 'FIRE';
      let x = foe.x, z = foe.z;
      if (smoke) {
        const d = dist2D(x, z, pinned.x, pinned.z);
        if (d < 32 || d > 200) continue;
        x = pinned.x + 20 * (x - pinned.x) / d;
        z = pinned.z + 20 * (z - pinned.z) / d;
      } else if (foe.isVehicle || foe.speed > .5 || hasPendingHeNear(state, x, z) ||
          allies.some(u => dist2D(u.x, u.z, x, z) < 30)) continue;
      if (!fireSolution(state, tube, {x,z}, orderType).reason) {
        return {cmd:'ORDER_UNITS', faction, unitIds:[tube.id], orderType, x, z};
      }
    }
  }
  return null;
}

export function computeAiCommands(state, faction) {
  if (!state || state.done || state.phase !== 'battle') return [];
  if (faction !== 'orelia' && faction !== 'severia') return [];

  // Stagger AI planning cadence (tick 1 opening orders, then every 35 ticks ~ 1.15s)
  const tickOffset = faction === 'orelia' ? 5 : 22;
  if (state.tick !== 1 && (state.tick + tickOffset) % 35 !== 0) {
    return [];
  }

  const allies = state.units.filter((u) => u.alive && !u.carrierId && u.faction === faction);
  const mission = planCrewMission(state, faction, allies);
  const myUnits = allies.filter(u => u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun');
  if (myUnits.length === 0) return mission ? [mission] : [];

  // Only commit a team already alongside an isolated, stopped vehicle.
  // Protect the active leg from the regular movement planner.
  const busyIds = new Set(myUnits.filter(u=>u.autoDeploy || u.immobilized || u.waypoints[0]?.vehicleId).map(u=>u.id));
  const cmds = mission ? [mission] : [];
  // The patrol leaves first. Carriers pick up their squads on the
  // main column's first planning tick. Preserve First Light's slower opening.
  const columnTick=14*SIM_TICK_RATE;
  if (!isOrchard && (state.tick===1 || (state.tick>=columnTick && state.tick<columnTick+35))) {
    const near=state.vls.filter(v=>v.z*(faction==='orelia'?1:-1)>0);
    for (const car of myUnits) {
      if (!car.seats || car.passengerId || busyIds.has(car.id) ||
          (car.variant==='cavalry')!==(state.tick===1)) continue;
      const team=myUnits.filter(t=>!t.isOfficer && !busyIds.has(t.id) && !boardingProblem(state,t,car))
        .sort((a,b)=>b.aliveCount-a.aliveCount)[0];
      const distance=v=>dist2D(v.x,v.z,car.x,car.z);
      const goal=near.filter(v=>distance(v)>40).sort((a,b)=>distance(a)-distance(b))[0];
      if (!team || !goal) continue;
      busyIds.add(car.id);
      busyIds.add(team.id);
      // Scouts finish the ford crossing on foot. Wheeled vehicles need a
      // dry ramp position and cannot route directly onto the ford flag.
      const z=isOnFord(goal.x,goal.z) ? goal.z+Math.sign(car.z)*52 : goal.z;
      cmds.push({cmd:'ORDER_UNITS',faction,unitIds:[car.id,team.id],orderType:'RIDE',x:goal.x,z});
    }
  }
  for (const tank of state.units) {
    if (!tank.isVehicle || !hasContact(faction,tank) || tank.speed>.7 ||
        myUnits.some(u=>u.waypoints[0]?.vehicleId===tank.id) || screenedVehicle(state,tank,faction)) continue;
    const team=myUnits.find(u=>!busyIds.has(u.id) && canAssaultVehicle(u) && !u.isOfficer &&
      !u.garrisonBuildingId && !u.holdFire && u.moraleState==='Stable' &&
      dist2D(u.x,u.z,tank.x,tank.z)<=9 && hasClearShot(state,u,tank));
    if (!team) continue;
    busyIds.add(team.id);
    cmds.push({cmd:'ORDER_UNITS',faction,unitIds:[team.id],orderType:'ASSAULT',
      targetUnitId:tank.id,x:tank.x,z:tank.z});
  }

  // First Light teaches one pressure at a time. The defenders secure their
  // farm, contest the crossroads on foot, then commit their reserve.
  if (isOrchard) {
    const south = faction === 'orelia';
    const home = state.vls[south ? 1 : 2];
    for (const u of myUnits) {
      if (busyIds.has(u.id)) continue;
      const guards = u.variant === 'scout' || u.variant === 'support';
      const delay = guards ? 12 : u.isVehicle ? 60 : 32;
      const goal = guards ? home : state.vls[0];
      if (state.tick < delay * SIM_TICK_RATE || u.waypoints.length || u.garrisonBuildingId ||
          u.moraleState !== 'Stable' || dist2D(u.x,u.z,goal.x,goal.z) < goal.radius * 0.75) continue;
      cmds.push({ cmd:'ORDER_UNITS', faction, orderType:'ATTACK_MOVE', unitIds:[u.id],
        x:goal.x, z:goal.z, facingYaw:south ? Math.PI : 0 });
    }
    return cmds;
  }

  const enemyFaction = faction === 'orelia' ? 'severia' : 'orelia';
  const spottedEnemies = state.units.filter(
    (u) => u.alive && u.faction === enemyFaction && isSpottedToFaction(u, faction)
  );

  const fState = state.factions[faction];
  const offmap = fState?.offmap || { he: 0, smoke: 0, heCooldown: 0, smokeCooldown: 0 };
  const isSouth = faction === 'orelia';
  const forwardFacing = isSouth ? Math.PI : 0;

  // 1. Off-Map Smoke Doctrine: blind the Central Bridge killzone before pushing armor & assault squads across!
  const spearheadNearBridge = myUnits.some(
    (u) =>
      (u.modelKey === 'tank' || u.modelKey === 'btr' || u.modelKey === 'infantry' || u.modelKey === 'breach') &&
      Math.abs(u.x) < 65 &&
      Math.abs(u.z) < 155
  );
  if (
    offmap.smoke > 0 &&
    offmap.smokeCooldown <= 0 &&
    spearheadNearBridge
  ) {
    const smokeTargetZ = isSouth ? -32 : 32; // Drop smoke across far end of bridge span to blind defenders!
    if (!hasActiveSmokeNear(state, 0, smokeTargetZ, 38)) {
      cmds.push({
        cmd: 'CALL_OFFMAP',
        faction,
        strikeKind: 'smoke',
        x: 0,
        z: smokeTargetZ
      });
    }
  }

  // 2. Off-Map HE Mortar Doctrine: hammer spotted enemy garrisons, ATGM teams, or bridgehead clusters!
  if (offmap.he > 0 && offmap.heCooldown <= 0 && spottedEnemies.length > 0 && state.tick >= SIM_TICK_RATE * 45) {
    let bestTarget = null;
    let bestVal = 0;

    for (let i = 0; i < spottedEnemies.length; i++) {
      const foe = spottedEnemies[i];
      if (foe.speed > 4.8) continue; // Prefer stationary/slow targets for 3.5-4s mortar flight time
      if (hasPendingHeNear(state, foe.x, foe.z, 35)) continue;

      // Avoid friendly fire within 26m
      const friendlyClose = myUnits.some((ally) => dist2D(ally.x, ally.z, foe.x, foe.z) < 26);
      if (friendlyClose) continue;

      let val = foe.garrisonBuildingId ? 95 : foe.modelKey === 'atgm' ? 85 : foe.isVehicle ? 40 : 62;
      // Bonus for clustered enemy troops
      for (let j = 0; j < spottedEnemies.length; j++) {
        if (i !== j && dist2D(foe.x, foe.z, spottedEnemies[j].x, spottedEnemies[j].z) <= 28) {
          val += 32;
        }
      }

      if (val > bestVal) {
        bestVal = val;
        bestTarget = foe;
      }
    }

    if (bestTarget && bestVal >= 85) {
      cmds.push({
        cmd: 'CALL_OFFMAP',
        faction,
        strikeKind: 'he',
        x: bestTarget.x,
        z: bestTarget.z
      });
    }
  }

  // 3. Self-Preservation: heavily damaged vehicles or heavily suppressed squads pop organic unit smoke & reverse!
  for (const u of myUnits) {
    if (busyIds.has(u.id)) continue;
    if (u.moraleState === 'Routed' || u.moraleState === 'Panicked') {
      busyIds.add(u.id);
      continue;
    }

    // A disabled spearhead pulls back under fire, then rejoins the fight.
    // Permanent hull damage by itself must not trigger endless reverse orders.
    if (u.isVehicle && u.hp < u.maxHp * 0.36 && u.suppression > 8 && Math.abs(u.z) < 180) {
      if (u.smokeCharges > 0 && u.smokeCooldown <= 0) {
        cmds.push({
          cmd: 'POP_UNIT_SMOKE',
          faction,
          unitIds: [u.id],
          x: u.x + Math.sin(u.hullYaw) * 16,
          z: u.z + Math.cos(u.hullYaw) * 16
        });
      }
      if (u.order !== 'REVERSE') {
        const backZ = u.z + (isSouth ? 48 : -48);
        cmds.push({
          cmd: 'ORDER_UNITS',
          faction,
          unitIds: [u.id],
          orderType: 'REVERSE',
          x: u.x,
          z: backZ
        });
      }
      busyIds.add(u.id);
      continue;
    }

    // Pop squad smoke when crossing exposed bridge under fire
    if (
      !u.isVehicle &&
      u.suppression >= 42 &&
      u.smokeCharges > 0 &&
      u.smokeCooldown <= 0 &&
      Math.abs(u.z) < 75
    ) {
      cmds.push({
        cmd: 'POP_UNIT_SMOKE',
        faction,
        unitIds: [u.id],
        x: u.x + Math.sin(u.hullYaw) * 15,
        z: u.z + Math.cos(u.hullYaw) * 15
      });
    }
  }

  // Keep the original flank detail stable. Reassigning the westernmost
  // survivor each cycle pulls the last defenders off the bridge.
  const wing = state.units.find(u => u.faction === faction && u.modelKey === 'infantry' &&
    u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun');
  const trestle = state.vls.find(v => v.id === 'vl6');
  // Vary the opening without rerolling orders at every planning tick.
  // One plan sends a second team west, the other commits the recon car
  // to the highway rather than doubling up on the silo.
  const reinforceFord = (state.seed & 1) === 0;
  const hasScout = myUnits.some(v => v.variant === 'scout');
  const flank = myUnits.filter(u => u.variant === 'scout' || u.modelKey === 'ifv' ||
    (u === wing && (isSouth ? reinforceFord : !hasScout)));
  const main = myUnits.filter(u => !u.isOfficer && u.modelKey !== 'atgm' && !flank.includes(u));
  const supportOnly = myUnits.every(u => u.isOfficer || u.modelKey === 'atgm');

  for (const u of myUnits) {
    if (busyIds.has(u.id)) continue;
    // Let scouts find the opposition before committing the whole column.
    // Defenders still fire and can break contact during their staging time.
    const deployAt = u.variant === 'scout' ? 0 : u.modelKey === 'atgm' ? 8
      : u.variant === 'recon' ? 24 : u.modelKey === 'tank' ? 48 : u.isVehicle ? 36 : 14;
    if (state.timeSec < deployAt) continue;

    // Keep repair crews close to a damaged vehicle rather than sacrificing
    // them to the bridge fight. The vehicle only receives parts while halted.
    if (u.variant === 'engineer' && u.repairParts > 0) {
      const damaged = myUnits.find(v => v.isVehicle && v.hp < v.maxHp * 0.85 && v.speed < 0.1 && !v.waypoints.length);
      if (damaged && dist2D(u.x, u.z, damaged.x, damaged.z) <= 105) {
        if (!u.waypoints.length && dist2D(u.x, u.z, damaged.x, damaged.z) > 13) {
          cmds.push({cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'MOVE',
            x: damaged.x, z: damaged.z + (isSouth ? 7 : -7)});
        }
        continue;
      }
    }

    // A) ATGM Team: garrison Grain Silo (Orelia) or Town Square / Riverfront Apartments (Severia)!
    if (u.modelKey === 'atgm' && !supportOnly && u.atgmAmmo > 0) {
      if (u.garrisonBuildingId || (u.waypoints.length > 0 && u.order === 'GARRISON')) continue;
      const bldg = isSouth
        ? findBestGarrisonBuilding(state, 'silo', 140, 115) ||
          findBestGarrisonBuilding(state, 'house', -34, 84)
        : findBestGarrisonBuilding(state, 'apartment', -50, -130) ||
          findBestGarrisonBuilding(state, 'house', 32, -80);

      if (bldg) {
        cmds.push({
          cmd: 'ORDER_UNITS',
          faction,
          unitIds: [u.id],
          orderType: 'GARRISON',
          x: bldg.x,
          z: bldg.z,
          facingYaw: forwardFacing
        });
      }
      continue;
    }

    // Follow the lead element, keeping the command aura on the approach.
    // When only support teams remain, commit them to capturing objectives.
    if (u.isOfficer && main.length) {
      const lead = main.reduce((a, b) => (isSouth ? a.z < b.z : a.z > b.z) ? a : b);
      const desiredZ = lead.z + (isSouth ? 28 : -28);
      const desiredX = Math.abs(desiredZ) < 50 ? 0 : lead.x;
      if (!u.waypoints.length && dist2D(u.x, u.z, desiredX, desiredZ) > 28) {
        cmds.push({
          cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE',
          x: Math.round(desiredX), z: Math.round(desiredZ), facingYaw: forwardFacing
        });
      }
      continue;
    }

    // Take the ford, then push through to a real objective. A flank that
    // has reached the far bank rejoins the central force.
    if (flank.includes(u) && trestle && !u.waypoints.length) {
      if (trestle.owner !== faction && (state.timeSec < 100 || u.x < -180)) {
        if (dist2D(u.x, u.z, trestle.x, trestle.z) > trestle.radius * 0.8) {
          cmds.push({
            cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE',
            x: trestle.x, z: trestle.z, facingYaw: forwardFacing
          });
        }
        continue;
      }
      if (trestle.owner === faction && u.x < -200) {
        const goal = state.vls.find(v => v.id === (isSouth ? 'vl3' : 'vl4'));
        if (goal && goal.owner !== faction) {
          cmds.push({
            cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE',
            x: goal.x, z: goal.z, facingYaw: forwardFacing
          });
          continue;
        }
      }
    }

    // D) Main Combined-Arms Spearhead (MBTs, BTR-V4, Rifle & Breach Squads)
    if (u.waypoints.length > 0) continue;

    // Pick highest-priority unowned Victory Location reachable by this unit
    const vlBridge = state.vls.find((v) => v.id === 'vl1');
    const vlNorthBh = state.vls.find((v) => v.id === 'vl2');
    const vlTown = state.vls.find((v) => v.id === 'vl3');
    const vlSilo = state.vls.find((v) => v.id === 'vl4');
    const vlRidge = state.vls.find((v) => v.id === 'vl5');

    let targetVl = null;
    if (isSouth) {
      // Orelia (South -> North): secure Silo (VL4) if completely empty early, then seize Central Span (VL1) -> North Bridgehead (VL2) -> Town Square (VL3)
      if (vlSilo && vlSilo.owner !== 'orelia' && u.modelKey === 'btr' && (u.variant !== 'recon' || reinforceFord) && state.timeSec < 45) {
        targetVl = vlSilo;
      } else if (vlBridge && vlBridge.owner !== 'orelia') {
        // Stage at South Bridgehead sandbags for hull-down overwatch while Grain Silo ATGM & 82mm mortars soften North Bridgehead!
        if (state.tick < SIM_TICK_RATE * 23 && u.z > 74) {
          cmds.push({
            cmd: 'ORDER_UNITS',
            faction,
            unitIds: [u.id],
            orderType: u.z > 130 ? 'FAST_MOVE' : 'ATTACK_MOVE',
            x: u.isVehicle ? (u.modelKey === 'tank' ? -6 : 12) : (u.id.charCodeAt(u.id.length - 1) % 2 === 0 ? -18 : 18),
            z: 66,
            facingYaw: Number(Math.PI.toFixed(2))
          });
          continue;
        }
        if (state.tick < SIM_TICK_RATE * 23) {
          continue;
        }
        targetVl = vlBridge;
      } else if (vlNorthBh && vlNorthBh.owner !== 'orelia') {
        targetVl = vlNorthBh;
      } else if (vlTown && vlTown.owner !== 'orelia') {
        targetVl = vlTown;
      } else if (vlSilo && vlSilo.owner !== 'orelia') {
        targetVl = vlSilo;
      } else if (vlRidge && vlRidge.owner !== 'orelia') {
        targetVl = vlRidge;
      } else {
        targetVl = vlBridge;
      }
    } else {
      // Severia (North -> South): secure North Bridgehead (VL2) / Town Square (VL3) / NE Ridge (VL5), then push Central Span (VL1) -> Grain Silo (VL4)!
      if (vlTown && vlTown.owner !== 'severia' && u.modelKey === 'breach' && state.tick < SIM_TICK_RATE * 55) {
        targetVl = vlTown;
      } else if (vlNorthBh && vlNorthBh.owner !== 'severia') {
        targetVl = vlNorthBh;
      } else if (vlBridge && vlBridge.owner !== 'severia') {
        targetVl = vlBridge;
      } else if (vlSilo && vlSilo.owner !== 'severia') {
        targetVl = vlSilo;
      } else if (vlTown && vlTown.owner !== 'severia') {
        targetVl = vlTown;
      } else if (vlRidge && vlRidge.owner !== 'severia') {
        targetVl = vlRidge;
      } else {
        targetVl = vlBridge;
      }
    }

    if (targetVl) {
      const jitter = ((u.id.charCodeAt(u.id.length - 1) % 3) - 1) * (targetVl.id === 'vl1' ? 2.0 : 8.0);
      const gx = Math.round(targetVl.x + jitter);
      const gz = Math.round(targetVl.z);
      const holdRadius = Math.max(22, (targetVl.radius || 28) * 0.78);
      if (dist2D(u.x, u.z, targetVl.x, targetVl.z) > holdRadius) {
        const ord =
          u.modelKey === 'breach' && dist2D(u.x, u.z, gx, gz) < 110
            ? 'ASSAULT'
            : u.z * (isSouth ? 1 : -1) > 130
              ? 'FAST_MOVE'
              : 'ATTACK_MOVE';
        cmds.push({
          cmd: 'ORDER_UNITS',
          faction,
          unitIds: [u.id],
          orderType: ord,
          x: gx,
          z: gz,
          facingYaw: Number(forwardFacing.toFixed(2))
        });
      }
    }
  }

  return cmds;
}
