// Laurel Gate (Map 04) Asymmetric Entrenched-Breakthrough Scenario Module
// Pure Zero-DOM deterministic mission logic: asymmetric rosters, initial entrenched
// bunker/trench garrisons, 3-chapter state machine, seed & 1 adaptive counterattack
// reserve, and asymmetric breakthrough victory / ticket-bleed rules.

import { getElevationAt } from './mapData.js';

export const LAUREL_GATE_BUDGET = 2600;
export const LAUREL_GATE_TICKETS = Object.freeze({ orelia: 320, severia: 280 });
export const GATE_CITADEL_HOLD_SEC = 45;
export const FOUR_VL_HOLD_SEC = 90;

// Orelia Breakthrough Task Force (13 combat units + off-map smoke/HE)
// Severia Entrenched Garrison (10 base fortified/screen units + seed & 1 adaptive reserve + off-map smoke)
export const laurelGateBaseSeveria = Object.freeze([
  'sga_scout',         // 0: Chapter 1 VL-1 Riverfront screen (town_river_inn)
  'sga_cavalry',       // 1: Chapter 1 Riverfront Loop patrol
  'sga_support',       // 2: Chapter 2 B1 North Gate HMG
  'sga_rifle',         // 3: Chapter 2 B2 South Bridge rifle
  'sga_at_gun',        // 4: Chapter 2 T5 100mm AT Gun (US-441 kill-lane)
  'sga_atgm',          // 5: Chapter 2 T8 Highline Overlook ATGM
  'sga_support',       // 6: Chapter 2 B3 East Knob HMG
  'sga_rifle',         // 7: Chapter 3 B4 Lodge Gate rifle
  'sga_command',       // 8: Chapter 3 VL-5 Visitor Lodge HQ officer + drone
  'sga_mortar_medium', // 9: Chapter 3 Rear Citadel 82mm Mortar
  'sga_mortar_smoke'   // Support: Emergency elastic fallback & counterattack smoke
]);

export function severiaLoadoutForSeed(seed = 2026) {
  const reserve = (seed & 1) === 0
    ? ['sga_ifv', 'sga_breach', 'sga_recon'] // Even seed: Mechanized BMP-9 + Breach + Recon
    : ['sga_tank', 'sga_rifle'];             // Odd seed: Heavy ERA MBT + Motor-Rifle
  return [...laurelGateBaseSeveria, ...reserve];
}

export const laurelGateLoadouts = Object.freeze({
  orelia: Object.freeze([
    'otf_command',
    'otf_scout',
    'otf_recon',
    'otf_tank',
    'otf_ifv',
    'otf_btr',
    'otf_atgm',
    'otf_breach',
    'otf_breach',
    'otf_rifle',
    'otf_rifle',
    'otf_engineer',
    'otf_mortar_medium',
    'otf_mortar_smoke',
    'otf_mortar_smoke',
    'otf_mortar_he',
    'otf_mortar_he'
  ]),
  severia: Object.freeze(severiaLoadoutForSeed(2026))
});

// Explicit authored slots for Orelia (all strictly inside Orelia setup zone X in [-465,-245], Z in [-155,+245])
const oreliaSlots = [
  { type: 'otf_command',       x: -350, z:   -6, yaw: Math.PI * 0.5 },
  { type: 'otf_scout',         x: -292, z:  162, yaw: Math.PI * 0.5 },
  { type: 'otf_recon',         x: -384, z: -112, yaw: Math.PI * 0.2 },
  { type: 'otf_tank',          x: -316, z:   12, yaw: Math.PI * 0.5 },
  { type: 'otf_ifv',           x: -348, z:   12, yaw: Math.PI * 0.5 },
  { type: 'otf_btr',           x: -380, z:  -78, yaw: Math.PI * 0.1 },
  { type: 'otf_atgm',          x: -292, z:  -22, yaw: Math.PI * 0.5 },
  { type: 'otf_breach',        x: -286, z:    0, yaw: Math.PI * 0.5 },
  { type: 'otf_breach',        x: -358, z:  -52, yaw: Math.PI * 0.35 },
  { type: 'otf_rifle',         x: -278, z:   28, yaw: Math.PI * 0.5 },
  { type: 'otf_rifle',         x: -300, z:  224, yaw: Math.PI * 0.5 },
  { type: 'otf_engineer',      x: -332, z:   26, yaw: Math.PI * 0.5 },
  { type: 'otf_mortar_medium', x: -422, z:   12, yaw: Math.PI * 0.5 }
];

// Explicit authored entrenched positions for Severia (by slot index into severiaLoadoutForSeed)
const severiaBaseSlots = [
  // Chapter 1: Riverfront forward screen
  { x: -158, z:   88, yaw: -Math.PI * 0.5, buildingId: 'town_river_inn',       role: 'screen',   holdFire: false },
  // The patrol watches the north approach from the meadow, clear of the tank lane.
  { x: -110, z:  -32, yaw: -Math.PI * 0.5, buildingId: null,                   role: 'screen',   holdFire: false },
  // Chapter 2: Laurel Gate kill-box, Bypass Overlook & East Shoulder Bastion
  { x:   12, z:  -34, yaw: -55  * Math.PI / 180, buildingId: 'bunker_north_gate',   role: 'gate',     holdFire: true },
  { x:   82, z:   44, yaw: -105 * Math.PI / 180, buildingId: 'bunker_south_bridge', role: 'gate',     holdFire: true },
  { x:  169, z:  -10, yaw: -Math.PI * 0.5,       buildingId: null,                  role: 'at_gun',   holdFire: true },
  { x:   30, z: -169, yaw: -Math.PI * 0.65,      buildingId: null,                  role: 'overlook', holdFire: true },
  { x:  118, z:  104, yaw: -120 * Math.PI / 180, buildingId: 'bunker_east_knob',    role: 'knob',     holdFire: true },
  // Chapter 3: Sugarlands Citadel inner defense
  { x:  302, z:   46, yaw: -130 * Math.PI / 180, buildingId: 'bunker_lodge_gate',   role: 'citadel',  holdFire: true },
  { x:  368, z:  -14, yaw: -Math.PI * 0.5,       buildingId: 'visitor_lodge_hq',    role: 'citadel',  holdFire: false },
  { x:  228, z:   38, yaw: -Math.PI * 0.5,       buildingId: null,                  role: 'mortar',   holdFire: false }
];

const severiaEvenReserveSlots = [
  { x: 400, z: 54, yaw: -Math.PI * 0.5, buildingId: null, role: 'reserve', holdFire: true }, // BMP-9
  { x: 416, z: 54, yaw: -Math.PI * 0.5, buildingId: null, role: 'reserve', holdFire: true }, // Breach
  { x: 400, z: 32, yaw: -Math.PI * 0.5, buildingId: null, role: 'reserve', holdFire: true }  // Recon
];

const severiaOddReserveSlots = [
  { x: 400, z: 54, yaw: -Math.PI * 0.5, buildingId: null, role: 'reserve', holdFire: true }, // T-88B ERA MBT
  { x: 416, z: 54, yaw: -Math.PI * 0.5, buildingId: null, role: 'reserve', holdFire: true }  // Motor-Rifle
];

export function laurelGateSlot(faction, typeId, slotIdx, seed = 2026) {
  if (faction === 'orelia') {
    const s = oreliaSlots[slotIdx] || { x: -360 + (slotIdx % 4) * 18, z: -20 + Math.floor(slotIdx / 4) * 24, yaw: Math.PI * 0.5 };
    return { x: s.x, z: s.z, facingYaw: s.yaw };
  }
  const reserveSlots = (seed & 1) === 0 ? severiaEvenReserveSlots : severiaOddReserveSlots;
  const all = [...severiaBaseSlots, ...reserveSlots];
  const s = all[slotIdx] || { x: 392, z: 36 + (slotIdx % 4) * 12, yaw: -Math.PI * 0.5, role: 'citadel', holdFire: false };
  return {
    x: s.x, z: s.z, facingYaw: s.yaw,
    buildingId: s.buildingId || null,
    lgRole: s.role || 'citadel',
    holdFire: Boolean(s.holdFire)
  };
}

export function createBreakthroughState(seed = 2026) {
  return {
    chapter: 1,
    reserveTriggered: false,
    reserveSeedParity: seed & 1, // 0 = BMP-9 + Breach + Recon, 1 = ERA MBT + Rifle
    reserveTargetLane: null,
    reserveTriggerTick: null,
    gateAndCitadelHoldTicks: 0,
    fourVlHoldTicks: 0,
    prevOreliaCasualties: 0,
    prevOreliaArmorLost: 0,
    prevSeveriaCasualties: 0,
    prevSeveriaArmorLost: 0
  };
}

// Garrison Severia's starting bunkers and ranger outposts immediately after loadout creation
export function initLaurelGateDefenders(state) {
  let slotIdx = 0;
  for (const u of state.units) {
    if (u.faction !== 'severia') continue;
    const spec = laurelGateSlot('severia', u.typeId, slotIdx++, state.seed);
    if (u.variant==='supply') continue;
    u.lgRole = spec.lgRole;
    u.holdFire = spec.holdFire;
    if (spec.lgRole === 'reserve') u.isReserve = true;
    if (spec.buildingId) {
      const b = state.buildings.find((item) => item.id === spec.buildingId && item.garrisonable && item.state !== 'rubbled');
      if (b && !b.garrisonIds.includes(u.id)) {
        b.garrisonIds.push(u.id);
        u.garrisonBuildingId = b.id;
        u.garrisonedBuildingId = b.id;
        u.x = b.x;
        u.z = b.z;
        u.y = getElevationAt(b.x, b.z);
        const watchYaw = Number.isFinite(b.watchYaw) ? b.watchYaw : spec.facingYaw;
        u.windowYaw = watchYaw;
        u.hullYaw = watchYaw;
        u.turretYaw = watchYaw;
        u.targetFacingYaw = watchYaw;
      }
    }
  }
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

// Evaluate 3-chapter triggers, hold-fire ambush release, asymmetric ticket bleed, and breakthrough win rules
export function stepLaurelGateMission(state, tickRate) {
  const bt = (state.breakthrough ??= createBreakthroughState(state.seed));
  const dt = 1 / tickRate;

  const oreliaUnits = state.units.filter((u) => u.alive && !u.crewOut && u.variant!=='supply' && !u.carrierId && u.faction === 'orelia');
  const spottedOrelia = oreliaUnits.filter((u) => u.spottedBySeveria);
  const severiaUnits = state.units.filter((u) => u.alive && !u.crewOut && u.variant!=='supply' && !u.carrierId && u.faction === 'severia');

  const vl1 = state.vls[0]; // Riverfront Bridgehead
  const vl2 = state.vls[1]; // Highline Overlook
  const vl3 = state.vls[2]; // Laurel Gate Arch
  const vl4 = state.vls[3]; // East Shoulder Bastion
  const vl5 = state.vls[4]; // Sugarlands Citadel

  // 1. Chapter progression & Chapter 2 ambush holdFire release (< 210 m kill-box discipline)
  if (bt.chapter < 2 && (
    vl1.owner === 'orelia' || vl1.contested ||
    spottedOrelia.some((e) => e.x > -135) ||
    vl2.capture > -90 || vl3.capture > -90 || vl4.capture > -90
  )) {
    bt.chapter = 2;
  }

  for (const u of severiaUnits) {
    if (!u.holdFire) continue;
    if (u.isReserve && !bt.reserveTriggered) {
      // Reserve stays concealed unless directly engaged/spotted at close range
      if (u.recentAttackerId || spottedOrelia.some((e) => dist2D(u.x, u.z, e.x, e.z) <= 130)) {
        u.holdFire = false;
      }
      continue;
    }
    const ambushRange = u.lgRole === 'at_gun' ? 255 : u.lgRole === 'overlook' ? 245 : 210;
    if (u.recentAttackerId || spottedOrelia.some((e) => dist2D(u.x, u.z, e.x, e.z) <= ambushRange)) {
      u.holdFire = false;
    }
  }

  // 2. Chapter 3 Trigger: Adaptive Mobile Counterattack Reserve (seed & 1)
  if (!bt.reserveTriggered) {
    const vl2Drop = vl2.capture > -50;
    const vl3Drop = vl3.capture > -50;
    const vl4Drop = vl4.capture > -50;
    const armorDeep = spottedOrelia.some((e) => (e.isVehicle && e.x > 140) || e.x > 210);
    if (vl2Drop || vl3Drop || vl4Drop || armorDeep) {
      bt.chapter = 3;
      bt.reserveTriggered = true;
      bt.reserveTriggerTick = state.tick;
      if (vl2Drop || spottedOrelia.some((e) => e.x > 0 && e.z < -100)) bt.reserveTargetLane = 'bypass';
      else if (vl4Drop || spottedOrelia.some((e) => e.x > 90 && e.z > 90)) bt.reserveTargetLane = 'ravine';
      else bt.reserveTargetLane = 'center';

      for (const u of severiaUnits) {
        if (u.isReserve) u.holdFire = false;
      }
      state.events.push({
        type: 'RESERVE_COMMITTED',
        faction: 'severia',
        parity: bt.reserveSeedParity,
        lane: bt.reserveTargetLane,
        x: 412,
        z: 76
      });
    }
  }

  if (state.campaign) return; // Campaign requires defenders physically present at both sites.

  // 3. Asymmetric Breakthrough Ticket Pressure & Combat Attrition
  const oScore = state.factions.orelia.score;
  const sScore = state.factions.severia.score;
  const oVls = state.factions.orelia.vlsHeld;

  // Steady assault clock pressure while Severia holds all 4 fortified lines (>= 90 / 120 pts): -0.28 tickets/s
  // Cracking ANY fortified objective (VL-2/3/4/5) relieves passive clock bleed and rewards momentum!
  if (sScore >= 90) {
    state.factions.orelia.tickets = Math.max(0, state.factions.orelia.tickets - 0.28 * dt);
  } else if (oScore > sScore) {
    const bleed = (0.45 + ((oScore - sScore) / 60) * 0.55) * dt;
    state.factions.severia.tickets = Math.max(0, state.factions.severia.tickets - bleed);
  }

  // Incremental combat casualty ticket losses (punishes suicidal unsmoked charges)
  const dOCas = state.stats.oreliaCasualties - bt.prevOreliaCasualties;
  const dOArm = state.stats.oreliaArmorLost - bt.prevOreliaArmorLost;
  const dSCas = state.stats.severiaCasualties - bt.prevSeveriaCasualties;
  const dSArm = state.stats.severiaArmorLost - bt.prevSeveriaArmorLost;
  if (dOCas > 0 || dOArm > 0) {
    state.factions.orelia.tickets = Math.max(0, state.factions.orelia.tickets - (dOCas * 1.4 + dOArm * 16));
    bt.prevOreliaCasualties = state.stats.oreliaCasualties;
    bt.prevOreliaArmorLost = state.stats.oreliaArmorLost;
  }
  if (dSCas > 0 || dSArm > 0) {
    state.factions.severia.tickets = Math.max(0, state.factions.severia.tickets - (dSCas * 2.2 + dSArm * 22));
    bt.prevSeveriaCasualties = state.stats.severiaCasualties;
    bt.prevSeveriaArmorLost = state.stats.severiaArmorLost;
  }

  // 4. Breakthrough Consolidation Timers
  if (vl3.owner === 'orelia' && vl5.owner === 'orelia') bt.gateAndCitadelHoldTicks += 1;
  else bt.gateAndCitadelHoldTicks = 0;

  if (oVls >= 4) bt.fourVlHoldTicks += 1;
  else bt.fourVlHoldTicks = 0;

  // 5. Morale / Elimination / Rout Checks
  for (const fac of ['orelia', 'severia']) {
    const live = state.units.filter((u) => u.faction === fac && u.alive && !u.crewOut && u.variant!=='supply');
    if (live.length === 0) {
      state.factions[fac].avgMorale = 0;
      state.factions[fac].routed = true;
      continue;
    }
    const avgM = live.reduce((acc, u) => acc + u.morale, 0) / live.length;
    state.factions[fac].avgMorale = Number(avgM.toFixed(1));
    if (live.every((u) => u.moraleState === 'Routed') || avgM <= 15) {
      state.factions[fac].routed = true;
    }
  }

  const oAlive = state.units.some((u) => u.faction === 'orelia' && u.alive && !u.crewOut && u.variant!=='supply');
  const sAlive = state.units.some((u) => u.faction === 'severia' && u.alive && !u.crewOut && u.variant!=='supply');

  if (!oAlive || state.factions.orelia.routed) {
    state.done = true; state.phase = 'ended';
    state.winner = 'severia'; state.winReason = !oAlive ? 'enemy_eliminated' : 'enemy_routed';
  } else if (!sAlive || state.factions.severia.routed) {
    state.done = true; state.phase = 'ended';
    state.winner = 'orelia'; state.winReason = !sAlive ? 'enemy_eliminated' : 'enemy_routed';
  } else if (bt.gateAndCitadelHoldTicks >= GATE_CITADEL_HOLD_SEC * tickRate) {
    state.done = true; state.phase = 'ended';
    state.winner = 'orelia'; state.winReason = 'breakthrough_citadel';
  } else if (bt.fourVlHoldTicks >= FOUR_VL_HOLD_SEC * tickRate) {
    state.done = true; state.phase = 'ended';
    state.winner = 'orelia'; state.winReason = 'breakthrough_dominance';
  } else if (state.factions.severia.tickets <= 0) {
    state.done = true; state.phase = 'ended';
    state.winner = 'orelia'; state.winReason = 'vl_dominance';
  } else if (state.factions.orelia.tickets <= 0) {
    state.done = true; state.phase = 'ended';
    state.winner = 'severia'; state.winReason = 'hold_tickets';
  } else if (state.tick >= state.maxTicks) {
    state.done = true; state.phase = 'ended';
    if (vl5.owner === 'orelia' && oScore > sScore) {
      state.winner = 'orelia'; state.winReason = 'breakthrough_points';
    } else {
      state.winner = 'severia'; state.winReason = 'hold_timeout';
    }
  }
}
