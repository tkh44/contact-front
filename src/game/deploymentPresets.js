import { SETUP_ZONES, getSpeedMultiplierAt, isInSetupZone, isWaterAt } from './mapData.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { canEnter, GARRISON_CAPACITY } from './garrison.js';
import { defaultWindowYaw } from './objectiveDefense.js';
import { computeMicroCoverSpots } from './microCover.js';
import { isAxle, isOrchard, isLaurelGate } from './scenario.js';

export const DEPLOY_PRESETS = Object.freeze([
  { id: 'default', label: 'Default', description: 'Balanced starting formation across the approach lanes.' },
  { id: 'center', label: 'Center', description: 'Concentrated thrust along the main central axis with armor spearhead and close infantry support.' },
  { id: 'left_flank', label: 'Left Flank', description: 'Weighted left-flank assault group with overwatch screening the center.' },
  { id: 'right_flank', label: 'Right Flank', description: 'Weighted right-flank maneuver force with flanking armor and infantry screen.' },
  { id: 'ambush_line', label: 'Ambush Line', description: 'Concealed defensive line on hold-fire: infantry in cover/buildings and armor hulled back on overwatch.' }
].map(Object.freeze));
export const DEPLOY_PRESET_IDS = Object.freeze(DEPLOY_PRESETS.map(p => p.id));

// Search square rings around the desired rank. For an ambush, compare nearby
// sheltered positions before falling back to the nearest clear ground.
function openSlot(state, unit, taken, anchor, yaw, seekCover) {
  const zone = SETUP_ZONES[unit.faction];
  const vehicle = unit.isVehicle;
  function clear(x, z) {
    return isInSetupZone(unit.faction, x, z) && !isWaterAt(x, z) &&
      getSpeedMultiplierAt(x, z, unit) > 0 &&
      !taken.some(p => Math.hypot(p.x-x, p.z-z) < (vehicle && p.isVehicle ? 9.5 : 8)) &&
      !state.props.some(p => Math.hypot(p.x-x, p.z-z) < p.radius + (vehicle ? 3 : 2)) &&
      !state.buildings.some(b => !b.passable && b.state !== 'rubbled' &&
        isInsideBuilding(b, x, z, vehicle ? 3.2 : 1.8));
  }

  let best, score = -Infinity;
  const extent = Math.max(zone.maxX-zone.minX, zone.maxZ-zone.minZ);
  for (let r = 0; r <= extent; r += 5) {
    for (let dx = -r; dx <= r; dx += 5) {
      for (let dz = -r; dz <= r; dz += Math.abs(dx) === r ? 5 : 2*r) {
        const x = anchor.x + dx, z = anchor.z + dz;
        if (!clear(x, z)) continue;
        if (!seekCover) return { x, z };
        const spots = computeMicroCoverSpots(state, x, z, yaw, unit.aliveCount, { exterior: true });
        const shelter = spots.filter(p => p.inMicroCover).length / spots.length;
        const value = shelter * 32 - Math.hypot(dx, dz);
        if (value > score) {
          best = { x, z };
          score = value;
        }
      }
    }
    if (best && r >= 25) return best;
  }
  return best;
}

export function computeDeployPresetLayout(state, faction, presetId) {
  const zone = SETUP_ZONES[faction];
  const placements = [];
  if (!zone || !DEPLOY_PRESET_IDS.includes(presetId)) return { presetId, placements };

  const units = state.units.filter(u => u.alive && !u.isConvoy && u.faction === faction);
  const taken = state.units.filter(u => u.alive && (u.isConvoy || u.faction !== faction));
  if (isLaurelGate) {
    // West -> East breakthrough setup zones (Orelia faces +X = +PI/2; Severia faces -X = -PI/2)
    const dirX = faction === 'orelia' ? 1 : -1;
    const frontX = dirX > 0 ? zone.maxX : zone.minX;
    const yaw = dirX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const ambush = presetId === 'ambush_line';
    const flankZ = presetId === 'left_flank' ? -115 * dirX : presetId === 'right_flank' ? 135 * dirX : 10;
    const houses = ambush ? state.buildings.filter(b => b.garrisonable && b.state !== 'rubbled' &&
      isInSetupZone(faction, b.x, b.z) && !taken.some(u => u.garrisonBuildingId === b.id))
      .sort((a, b) => dirX * (b.x - a.x)) : [];
    let housed = 0, armor = 0, infantry = 0;
    for (const [i, u] of units.entries()) {
      const b = canEnter(u) && housed < houses.length * GARRISON_CAPACITY
        ? houses[housed++ % houses.length] : null;
      let point, facingYaw = yaw;
      if (b) {
        point = { x: b.x, z: b.z };
        facingYaw = defaultWindowYaw(state, b, { faction, x: b.x - dirX, z: b.z });
      } else {
        const n = u.isVehicle ? armor++ : infantry++;
        const file = [0, -1, 1, -2, 2][n % 5];
        const rank = Math.floor(n / 5);
        let z, depth;
        if (ambush) {
          z = file * 55 + (rank % 2) * 24;
          depth = u.isVehicle ? 56 : 14;
        } else if (presetId === 'default') {
          z = [10, -95, 115][i % 3] + 16 * [0, -1, 1][Math.floor(i / 3) % 3];
          depth = 18 + Math.floor(i / 6) * 22 + (u.isOfficer ? 32 : u.crewWeapon === 'mortar' ? 95 : u.isVehicle ? 16 : 0);
        } else if (presetId === 'center') {
          z = 10 + file * 14;
          depth = 16 + rank * 18 + (u.crewWeapon === 'mortar' ? 110 : u.isOfficer ? 34 : 0);
        } else {
          const screen = u.modelKey === 'atgm' || u.crewWeapon === 'mortar';
          z = screen ? 10 + file * 12 : flankZ + file * 15;
          depth = 18 + rank * 18 + (u.crewWeapon === 'mortar' ? 115 : u.isOfficer ? 28 : 0);
        }
        point = openSlot(state, u, taken, { x: frontX - dirX * depth, z }, yaw, ambush && !u.isVehicle);
        if (point) taken.push({ ...point, isVehicle: u.isVehicle });
      }
      if (point) {
        placements.push({
          unitId: u.id, ...point, facingYaw, garrisonBuildingId: b?.id ?? null, holdFire: ambush,
          pose: u.modelKey === 'atgm' ? 'atgm' : ambush && !u.isVehicle ? 'prone' : 'standing'
        });
      }
    }
    return { presetId, placements };
  }
  const forward = faction === 'orelia' ? -1 : 1;
  const front = forward < 0 ? zone.minZ : zone.maxZ;
  const yaw = forward < 0 ? Math.PI : 0;
  const ambush = presetId === 'ambush_line';
  const flank = presetId === 'left_flank' ? forward : presetId === 'right_flank' ? -forward : 0;
  const lane = isAxle ? 300 : isOrchard ? 118 : 312;
  const houses = ambush ? state.buildings.filter(b => b.garrisonable && b.state !== 'rubbled' &&
    isInSetupZone(faction, b.x, b.z) &&
    !taken.some(u => u.garrisonBuildingId === b.id))
    .sort((a, b) => forward * (b.z - a.z)) : [];
  let housed = 0, armor = 0, infantry = 0;
  for (const [i, u] of units.entries()) {
    // Spread teams across the forward facades before filling second rooms.
    const b = canEnter(u) && housed < houses.length * GARRISON_CAPACITY
      ? houses[housed++ % houses.length] : null;
    let point, facingYaw = yaw;
    if (b) {
      point = { x: b.x, z: b.z };
      // A virtual approach from the friendly rear keeps repeat applications
      // independent of where the squad was previously standing.
      facingYaw = defaultWindowYaw(state, b, { faction, x: b.x, z: b.z - forward });
      if (Math.cos(facingYaw) * forward < 0) facingYaw = yaw;
    } else {
      const n = u.isVehicle ? armor++ : infantry++;
      const file = [0, -1, 1, -2, 2][n % 5];
      const rank = Math.floor(n / 5);
      let x, depth;
      if (ambush) {
        x = file * lane * .5 + (rank % 2) * 32;
        depth = u.isVehicle ? 52 : 7;
      } else if (presetId === 'default') {
        x = [0, -lane, lane][i % 3] + 15 * [0, -1, 1][Math.floor(i / 3) % 3];
        depth = 12 + Math.floor(i / 9) * 15 + (u.isOfficer ? 35 : u.isVehicle ? 17 : 0);
      } else {
        const screen = flank && (u.modelKey === 'atgm' || u.variant === 'support');
        x = flank * (screen ? Math.round(lane * .2) : lane) + file * 14;
        depth = 8 + rank * 13 + (u.isVehicle ? 0 : 16) + (u.isOfficer || screen ? 18 : 0);
      }
      point = openSlot(state, u, taken, { x, z: front - forward * depth }, yaw, ambush && !u.isVehicle);
      taken.push({ ...point, isVehicle: u.isVehicle });
    }
    placements.push({
      unitId: u.id, ...point, facingYaw, garrisonBuildingId: b?.id ?? null, holdFire: ambush,
      pose: u.modelKey === 'atgm' ? 'atgm' : ambush && !u.isVehicle ? 'prone' : 'standing'
    });
  }
  return { presetId, placements };
}
