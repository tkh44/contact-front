// Pure Zero-DOM Deterministic Combined-Arms Tactical AI Commander for CONTACT FRONT: THE LAST SPAN
// Zero Math.random(), zero state mutation. Produces standard command batches for stepGameState().

import { SIM_TICK_RATE } from './simCore.js';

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

function findBestGarrisonBuilding(state, faction, preferKind, nearX, nearZ) {
  let best = null;
  let bestScore = -1e9;
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (!b.garrisonable || b.state === 'rubbled') continue;
    // Skip if already full or occupied by enemy
    const friendlyCount = b.garrisonIds.filter((gid) => {
      const u = state.units.find((item) => item.id === gid && item.alive);
      return u && u.faction === faction;
    }).length;
    if (friendlyCount >= 1) continue;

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

export function computeAiCommands(state, faction) {
  if (!state || state.done || state.phase !== 'battle') return [];
  if (faction !== 'orelia' && faction !== 'severia') return [];

  // Stagger AI planning cadence (tick 1 opening orders, then every 35 ticks ~ 1.15s)
  const tickOffset = faction === 'orelia' ? 5 : 22;
  if (state.tick !== 1 && (state.tick + tickOffset) % 35 !== 0) {
    return [];
  }

  const myUnits = state.units.filter((u) => u.alive && u.faction === faction);
  if (myUnits.length === 0) return [];

  const enemyFaction = faction === 'orelia' ? 'severia' : 'orelia';
  const spottedEnemies = state.units.filter(
    (u) => u.alive && u.faction === enemyFaction && isSpottedToFaction(u, faction)
  );

  const cmds = [];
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
    (spearheadNearBridge || state.tick >= SIM_TICK_RATE * 12)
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
  if (offmap.he > 0 && offmap.heCooldown <= 0 && spottedEnemies.length > 0 && state.tick >= SIM_TICK_RATE * 8) {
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

    if (bestTarget && bestVal >= 58) {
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
  const busyIds = new Set();
  for (const u of myUnits) {
    if (u.moraleState === 'Routed' || u.moraleState === 'Panicked') {
      busyIds.add(u.id);
      continue;
    }

    if (u.isVehicle && u.hp < u.maxHp * 0.36) {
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
        const backZ = isSouth ? Math.min(240, u.z + 48) : Math.max(-240, u.z - 48);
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

  // 4. Role-Based Combined-Arms Unit Assignments
  // Identify Western Ford flankers (amphibious BMP-9 IFV + 1 infantry/breach flanker)
  const fordFlankers = [];
  for (const u of myUnits) {
    if (u.modelKey === 'ifv') {
      fordFlankers.push(u.id);
    }
  }
  // Assign westernmost rifle or breach squad (or 1 squad if no amphibious IFV) to Western Trestle Ford (`vl6`)
  const infCandidates = myUnits
    .filter((u) => !u.isVehicle && !u.isOfficer && u.modelKey !== 'atgm')
    .sort((a, b) => a.x - b.x);
  if (infCandidates.length > 0) {
    fordFlankers.push(infCandidates[0].id);
  }
  const fordSet = new Set(fordFlankers);

  // Track frontline assault centroid for the Officer Command Section
  let assaultSumX = 0;
  let assaultSumZ = 0;
  let assaultCount = 0;

  for (const u of myUnits) {
    if (!u.isOfficer && !fordSet.has(u.id)) {
      assaultSumX += u.x;
      assaultSumZ += u.z;
      assaultCount += 1;
    }
  }

  for (const u of myUnits) {
    if (busyIds.has(u.id)) continue;

    // A) ATGM Team: garrison Grain Silo (Orelia) or Town Square / Riverfront Apartments (Severia)!
    if (u.modelKey === 'atgm') {
      if (u.garrisonBuildingId || (u.waypoints.length > 0 && u.order === 'GARRISON')) continue;
      const bldg = isSouth
        ? findBestGarrisonBuilding(state, faction, 'silo', 140, 115) ||
          findBestGarrisonBuilding(state, faction, 'house', -34, 84)
        : findBestGarrisonBuilding(state, faction, 'apartment', -50, -130) ||
          findBestGarrisonBuilding(state, faction, 'house', 32, -80);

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

    // B) Officer + Recon Drone Section: stay ~28m behind frontline assault centroid to provide +35% morale aura!
    if (u.isOfficer) {
      const cx = assaultCount > 0 ? assaultSumX / assaultCount : 0;
      const cz = assaultCount > 0 ? assaultSumZ / assaultCount : isSouth ? 90 : -90;
      const desiredX = Math.max(-95, Math.min(140, cx));
      const desiredZ = isSouth ? Math.max(58, cz + 28) : Math.min(-58, cz - 28);
      if (u.waypoints.length === 0 && dist2D(u.x, u.z, desiredX, desiredZ) > 26) {
        cmds.push({
          cmd: 'ORDER_UNITS',
          faction,
          unitIds: [u.id],
          orderType: 'ATTACK_MOVE',
          x: Math.round(desiredX),
          z: Math.round(desiredZ),
          facingYaw: Number(forwardFacing.toFixed(2))
        });
      }
      continue;
    }

    // C) Western Ruined Rail Trestle Ford Flankers (BMP-9 & flank infantry)
    if (fordSet.has(u.id)) {
      if (u.waypoints.length > 0) continue;
      const vlTrestle = state.vls.find((v) => v.id === 'vl6');
      const vlTown = state.vls.find((v) => v.id === 'vl3');
      const vlBridgehead = state.vls.find((v) => v.id === 'vl2');

      let goalX = -312;
      let goalZ = 8;
      if (vlTrestle && vlTrestle.owner === faction) {
        // Once Western Trestle VL6 is secured, hook east into enemy rear/flank!
        if (isSouth) {
          goalX = vlTown && vlTown.owner !== faction ? vlTown.x : 0;
          goalZ = vlTown && vlTown.owner !== faction ? vlTown.z : -78;
        } else {
          goalX = -24;
          goalZ = 86;
        }
      } else if (!isSouth && vlBridgehead && state.tick > SIM_TICK_RATE * 110 && vlTrestle?.contested) {
        goalX = -312;
        goalZ = 14;
      }

      if (dist2D(u.x, u.z, goalX, goalZ) > 24) {
        cmds.push({
          cmd: 'ORDER_UNITS',
          faction,
          unitIds: [u.id],
          orderType: 'ATTACK_MOVE',
          x: Math.round(goalX),
          z: Math.round(goalZ),
          facingYaw: Number(forwardFacing.toFixed(2))
        });
      }
      continue;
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
      if (vlSilo && vlSilo.owner !== 'orelia' && u.modelKey === 'btr' && state.tick < SIM_TICK_RATE * 45) {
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
