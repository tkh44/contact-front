import { checkBailout, hashRecovery } from './vehicleRecovery.js';
import { orderTow, pullHull, detach } from './vehicleTow.js';
import { supplyTruck, STOCK, stepLogistics } from './logistics.js';
import { issueBursts, redistribute, spendBurst } from './individualAmmo.js';
import { trenchAtPointer, trenchPositions, trenchTeam, trenchTraverse } from './trenchOrders.js';
import { rememberWreck, wreckAt } from './wreckCover.js';
import { blastDistanceToBuilding, friendlyBlastRisk, unitInBlast } from './blastRisk.js';
import { followingLimit, vehicleFile } from './fieldCommand.js';
import { assignEscort, columnSpeed, endEscort, escortCrew, escortVehicle, screenPoint } from './armorEscort.js';
import { stepMissile } from './missileGuidance.js';
import { ROOF_LOAD, updateRoofStation, fireIfvRound, preferIfvMissile } from './weaponStations.js';
import { componentInfo, componentSteps, damageComponent, serviceComponent, hashFaults } from './vehicleDamage.js';
import { organizeRifles } from './fireteams.js';
import { recognitionDelay, RECOVERY_BONUS, RALLY_RELIEF, RALLY_MORALE } from './commandSupport.js';
import { updateFences } from './paddocks.js';
import { hedgeConcealment } from './hedges.js';
import { rifleRoles, rifleBurst } from './rifleSection.js';
import { planSquadCover } from './squadSupport.js';
import { assaultGoal, planAssaultSupport } from './assaultSupport.js';
import { isDeploymentPlan } from './deploymentPlans.js';
import { DEPLOY_PRESETS, DEPLOY_PRESET_IDS, computeDeployPresetLayout } from './deploymentPresets.js';
export { DEPLOY_PRESETS, DEPLOY_PRESET_IDS, computeDeployPresetLayout };
import { earthworkAt } from './earthworks.js';
import { assignMedic, stepMedics } from './combatMedic.js';
import { stepAid, aidHash } from './casualtyAid.js';
import { canRecoverRout, recoverRout, stepSurrender } from './rally.js';
import { incomingFire } from './incomingFire.js';
import { updateIndividualReactions, reactionHash } from './individualReaction.js';
import { computeMicroCoverSpots, coverGrade, markSoldierDead, updateSquadMicroCover } from './microCover.js';
import { controlsObjective, defaultWindowYaw, planObjectiveDefense } from './objectiveDefense.js';
import { resolveObjectiveOrder } from './objectiveOrders.js';
import { isInsideBuilding, segmentIntersectsBox2D } from './buildingFootprint.js';
export { isInsideBuilding };
import { buildingCondition, buildingDamageStage, buildingProtection, structureImpact, fractureGateBunkers } from './buildingDamage.js';
export { buildingCondition, buildingDamageStage, buildingProtection };
import { armorArc as impactedArc, armorImpact, vehicleCondition, blastEffect, hasContact, canAssaultVehicle, assaultSeconds } from './armor.js';
import { perimeter, bookings } from './garrisonOverflow.js';
import { garrisonSites, garrisonSite, isPostId, canEnter, watching, canWatch, firingPort, flankSight, GARRISON_CAPACITY } from './garrison.js';
import { ticketPressure, observeFlag } from './battleHistory.js';
import { isAxle, isOrchard, isLaurelGate, mapId, mapName, RULESET_VERSION } from './scenario.js';
import { applyReserveLosses, applyVeteran, prepareCampaign, returnForce, returnSlot, stepCampaign } from './campaignBattle.js';
import { escortLoadouts, escortSlot, fuelTruck, initTruck, convoyOrder, driverCanRoll, afterTruckMove, checkConvoy } from './convoy.js';
import {
  LAUREL_GATE_BUDGET,
  LAUREL_GATE_TICKETS,
  laurelGateLoadouts,
  severiaLoadoutForSeed,
  laurelGateSlot,
  createBreakthroughState,
  initLaurelGateDefenders,
  stepLaurelGateMission
} from './laurelGateMission.js';
// 100% Pure Zero-DOM Deterministic Headless State-Machine Core for CONTACT FRONT: THE LAST SPAN
// Runs identically in browser modules, workers and the Node CLI.

import {
  MAP_BOUNDS,
  INITIAL_BUILDINGS,
  SETUP_ZONES,
  PONTOON_BOUNDS,
  CROSSINGS,
  FORD_BOUNDS,
  TERRAIN_COVER,
  clampToMap,
  clampToSetupZone,
  isInSetupZone,
  getRiverZCenter,
  getRiverHalfWidth,
  getRiverSample,
  getCrossingAt,
  getSlopeAt,
  isOnBridge,
  isOnFord,
  isOnFootbridge,
  isWaterAt,
  getElevationAt,
  getTerrainTypeAt,
  getSpeedMultiplierAt,
  getTerrainSpeedMultiplier,
  normalizeMobilityType,
  createInitialMapObjects
} from './mapData.js';
import { terrainObstruction, buildingCandidates, packObservers } from './terrainSight.js';
import { crewTeams, isOrdnance, initCrew, updateOperator, abandonWeapon, positionCrew,
  crewSolution, crewRole, GUARD_AMMO, stepRound } from './crewWeapons.js';
import { recordShellCrater } from './shellCraters.js';
import { airPlan, gunPoint, GUN_PASS } from './airSupport.js';
import { strikeProfile } from './strikeProfile.js';
import { riverMargin, riverZoneHint, getTraversabilityMask, traversabilityHint } from './laurelGateData.js';

import { SIM_TICK_RATE } from './tickRate.js';
export { SIM_TICK_RATE };
export const SIM_DT = 1 / SIM_TICK_RATE;
export const MAX_BATTLE_TICKS = SIM_TICK_RATE * 60 * (isOrchard || isAxle ? 8 : 15);
export const START_TICKETS = isLaurelGate ? LAUREL_GATE_TICKETS.orelia : isOrchard ? 160 : 500;

export const FORCE_BUDGET = 1650;
const COMMAND_RADIUS = 55;

// Both armies have access to the same specialist roles. The chassis and infantry
// kits come from their own faction. Shared handling keeps each role recognizable.
function specialistTeams(faction) {
  const south = faction === 'orelia';
  const prefix = south ? 'otf_' : 'sga_';
  const infantry = {
    faction, category: 'infantry', isVehicle: false, modelKey: 'infantry', mobility: 'infantry',
    baseMorale: 80, breachCharges: 0, atgmAmmo: 0, smokeCharges: 1
  };
  return [
    Object.freeze({
      ...infantry, id: prefix + 'scout', variant: 'scout', name: south ? 'Pathfinder Scout Snipers' : 'Ranger Scout Snipers',
      shortName: 'Scouts', role: '300 m precision fire · 305 m sight', weapons: 'Suppressed sniper rifle, carbines, 1× light AT, 2× smoke',
      lightAtRange: 95, lightAtPen: 270, rockets: 1,
      cost: 75, squadSize: 3, sniperRange: 300, roles: Object.freeze(['sniper', 'spotter', 'rifle']),
      moveSpeed: 3.65, sprintSpeed: 6.1, sightRange: 305, maxAmmo: 112, smokeCharges: 2,
      rifleRange: 140, rifleDps: 2.1, suppressionPower: 3.2, stealth: 0.48
    }),
    Object.freeze({
      ...infantry, id: prefix + 'support', variant: 'support', name: south ? 'Bastion Machine Gun Section' : 'Anvil Machine Gun Section',
      shortName: 'MG team', crewWeapon: 'mg', role: 'Heavy suppression · brace when stationary',
      weapons: '2× belt-fed machine guns',
      cost: 110, squadSize: 5, roles: Object.freeze(['leader', 'mg', 'mg', 'loader', 'rifle']),
      moveSpeed: 2.7, sprintSpeed: 4.6, sightRange: 222, maxAmmo: 220,
      rifleRange: 244, rifleDps: 4.7, suppressionPower: 12.5, stealth: 0.21
    }),
    Object.freeze({
      ...infantry, id: prefix + 'engineer', variant: 'engineer', name: south ? 'Field Engineers' : 'Guards Sappers',
      shortName: 'Engineers', role: 'Auto-repair · 20.7 hull/s · 90 parts', weapons: 'Rifles, repair kit, 3× smoke',
      cost: 100, squadSize: 5, roles: Object.freeze(['leader', 'engineer', 'engineer', 'rifle', 'rifle']),
      moveSpeed: 3.05, sprintSpeed: 5.05, sightRange: 178, maxAmmo: 100, smokeCharges: 3,
      rifleRange: 150, rifleDps: 3.65, suppressionPower: 5.5, stealth: 0.23, repairParts: 90
    }),
    Object.freeze({
      id: prefix + 'recon', faction, variant: 'recon', category: 'vehicle', modelKey: 'btr',
      mobility: 'wheeled', isVehicle: true, name: south ? 'Kite Recon Carrier' : 'Lynx Recon Carrier',
      shortName: 'Recon car', role: 'Fast road scout · 295 m sight · light armor', weapons: '30mm cannon, sensor mast, 3× smoke',
      cost: 155, squadSize: 1, baseMorale: 74, moveSpeed: 11.2, sprintSpeed: 12, reverseSpeed: 6.8,
      sightRange: 295, maxHp: 105, armor: Object.freeze({front: 24, side: 12, rear: 8}), eraBlocks: 0,
      turretTraverse: 2.25, maxAmmo: 168, atgmAmmo: 0, smokeCharges: 3,
      mainWeapon: 'autocannon_30mm', mainRange: 190, mainPen: 42, mainDamage: 16, suppressionPower: 8, stealth: 0.14
    }),
    Object.freeze({
      id: prefix+'cavalry', faction, variant:'cavalry', category:'vehicle', modelKey:'cavalry',
      mobility:'wheeled', isVehicle:true, name:south?'Kestrel Light Cavalry':'Jackal Light Cavalry',
      shortName:'Cavalry', role:'Fast scout truck · carries a patrol of three', weapons:'Mounted heavy MG, 2× smoke',
      cost:115, squadSize:1, baseMorale:74, moveSpeed:14.5, sprintSpeed:15, reverseSpeed:7.4,
      sightRange:290, maxHp:74, armor:Object.freeze({front:9,side:6,rear:4}), eraBlocks:0,
      turretTraverse:2.75, maxAmmo:144, atgmAmmo:0, smokeCharges:2, seats:3,
      mainWeapon:'heavy_mg', mainRange:168, suppressionPower:11, stealth:.17
    }),
    ...(south ? [Object.freeze({
      id:'otf_ifv', faction, category:'vehicle', modelKey:'ifv', mobility:'tracked', isVehicle:true,
      name:'Marten Tracked IFV', shortName:'Marten IFV', role:'Tracked fire support · 8 passenger seats',
      weapons:'30mm autocannon, 2× ATGM', cost:215, squadSize:1, baseMorale:78,
      moveSpeed:8.3, sprintSpeed:9.4, reverseSpeed:5.2, sightRange:230, maxHp:184, seats:8,
      armor:Object.freeze({front:55,side:28,rear:16}), eraBlocks:1, turretTraverse:1.7,
      maxAmmo:264, atgmAmmo:2, atgmRange:270, atgmPen:665, atgmDamage:118, smokeCharges:2,
      mainWeapon:'autocannon_30mm', mainRange:245, mainPen:65, mainDamage:27, suppressionPower:14, stealth:.04
    })] : []),
    supplyTruck(faction),
    ...crewTeams(infantry, prefix)
  ];
}

export const UNIT_CATALOG = Object.freeze({
  orelia: Object.freeze([
    Object.freeze({
      id: 'otf_rifle',
      faction: 'orelia',
      name: 'OTF Rifle Squad (12-man)',
      shortName: 'OTF Rifle',
      role: 'Core Line Infantry',
      weapons: '10× rifle, 2× LMG, 2× AT-4, smoke',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'infantry',
      mobility: 'infantry',
      cost: 90,
      squadSize: 12,
      roles: rifleRoles, fireteams: 2,
      baseMorale: 78,
      moveSpeed: 3.1,
      sprintSpeed: 5.15,
      sightRange: 190,
      maxAmmo: 300,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 175,
      rifleDps: 5.3,
      suppressionPower: 4.55,
      rockets: 2, lightAtRange: 115,
      lightAtPen: 280,
      stealth: 0.22
    }),
    Object.freeze({
      id: 'otf_atgm',
      faction: 'orelia',
      name: 'Spear-2 Guided ATGM (3-man)',
      shortName: 'Spear-2 ATGM',
      role: 'Anti-Armor Ambush',
      weapons: 'Spear-2 Top-Attack ATGM (4×)',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'atgm',
      mobility: 'infantry',
      cost: 115,
      squadSize: 3,
      roles: Object.freeze(['gunner', 'loader', 'spotter']),
      baseMorale: 84,
      moveSpeed: 2.85,
      sprintSpeed: 5.2,
      sightRange: 235,
      maxAmmo: 84,
      atgmAmmo: 4,
      atgmRange: 305,
      atgmPen: 760,
      atgmDamage: 138,
      topAttack: true,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 145,
      rifleDps: 1.5,
      suppressionPower: 3.4,
      stealth: 0.38
    }),
    Object.freeze({
      id: 'otf_command',
      faction: 'orelia',
      name: 'OTF Officer + Recon Drone (4-man)',
      shortName: 'OTF Command',
      role: 'Faster morale and suppression recovery · Drone spotting',
      weapons: 'Carbines + automatic recon drone',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'officer_drone',
      mobility: 'infantry',
      cost: 130,
      squadSize: 4,
      roles: Object.freeze(['officer', 'drone_op', 'rto', 'rifle']),
      baseMorale: 90,
      isOfficer: true,
      commandRadius: COMMAND_RADIUS,
      hasReconDrone: true,
      moveSpeed: 3.1,
      sprintSpeed: 5.05,
      sightRange: 260,
      maxAmmo: 116,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 2,
      rifleRange: 165,
      rifleDps: 2.5,
      suppressionPower: 4.5,
      stealth: 0.26
    }),
    Object.freeze({
      id: 'otf_breach',
      faction: 'orelia',
      name: 'OTF Urban Breach Team (5-man)',
      shortName: 'OTF Breach',
      role: 'Urban CQB & Thermobaric Assault',
      weapons: 'SMGs, 3× Thermobaric, Smoke',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'breach',
      mobility: 'infantry',
      cost: 120,
      squadSize: 5,
      roles: Object.freeze(['leader', 'breacher', 'thermobaric', 'assault', 'assault']),
      baseMorale: 86,
      moveSpeed: 3.3,
      sprintSpeed: 5.4,
      sightRange: 185,
      maxAmmo: 115,
      atgmAmmo: 0,
      breachCharges: 3,
      breachRange: 95,
      smokeCharges: 2,
      rifleRange: 140,
      rifleDps: 5.2,
      cqbMultiplier: 1.65,
      suppressionPower: 9.2,
      lightAtRange: 95,
      lightAtPen: 260,
      stealth: 0.24
    }),
    Object.freeze({
      id: 'otf_btr',
      faction: 'orelia',
      name: 'BTR-V4 "Korsar" 8x8 30mm IFV',
      shortName: 'BTR-V4 30mm',
      role: 'Wheeled fire support · 12 passenger seats', seats:12,
      weapons: '30mm Autocannon + Coax MG',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'btr',
      mobility: 'wheeled',
      cost: 185,
      squadSize: 1,
      baseMorale: 76,
      moveSpeed: 9.65, // 9.65 * 1.35 asphalt = 13.0 m/s on road!
      sprintSpeed: 10.4,
      reverseSpeed: 5.8,
      sightRange: 225,
      maxHp: 150,
      armor: Object.freeze({ front: 38, side: 20, rear: 12 }),
      eraBlocks: 0,
      turretTraverse: 1.95,
      maxAmmo: 270,
      atgmAmmo: 0,
      smokeCharges: 2,
      mainWeapon: 'autocannon_30mm',
      mainRange: 245,
      mainPen: 62,
      mainDamage: 26,
      suppressionPower: 13.5,
      stealth: 0.06
    }),
    Object.freeze({
      id: 'otf_tank',
      faction: 'orelia',
      name: 'O-72M "Volk" 125mm MBT',
      shortName: 'O-72M MBT',
      role: 'Modernized Main Battle Tank',
      weapons: '125mm Smoothbore, coax MG, 4× ERA',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'tank',
      mobility: 'tracked',
      cost: 340,
      squadSize: 1,
      baseMorale: 82,
      moveSpeed: 7.4,
      sprintSpeed: 8.3, // 8.3 * 1.15 road = 9.54 m/s!
      reverseSpeed: 4.2,
      sightRange: 245,
      maxHp: 300,
      armor: Object.freeze({ front: 610, side: 118, rear: 45 }),
      eraBlocks: 4,
      turretTraverse: 1.2,
      maxAmmo: 40,
      atgmAmmo: 0,
      smokeCharges: 2,
      mainWeapon: 'cannon_125mm',
      mainRange: 288,
      mainPen: 645,
      mainDamage: 145,
      suppressionPower: 18.0,
      stealth: 0.03
    }),
    ...specialistTeams('orelia'),
    Object.freeze({
      id: 'otf_mortar_he',
      faction: 'orelia',
      name: 'Tactical air support (+3)',
      shortName: 'Air support (+3)',
      role: 'Fast jet or strafing pass',
      weapons: '3× air support',
      category: 'support',
      supportKind: 'he',
      charges: 3,
      caliberMm: 82,
      cost: 80
    }),
    Object.freeze({
      id: 'otf_mortar_smoke',
      faction: 'orelia',
      name: '82mm Off-Map Smoke (+3)',
      shortName: '82mm Smoke (+3)',
      role: 'Off-Map Bridge Smoke Screen',
      weapons: '3× 82mm Smoke Screens',
      category: 'support',
      supportKind: 'smoke',
      charges: 3,
      caliberMm: 82,
      cost: 60
    })
  ]),
  severia: Object.freeze([
    Object.freeze({
      id: 'sga_rifle',
      faction: 'severia',
      name: 'SGA Motor-Rifle Squad (12-man)',
      shortName: 'SGA Rifle',
      role: 'Core Line Infantry',
      weapons: '10× rifle, 2× PKM, 2× RPG-29, smoke',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'infantry',
      mobility: 'infantry',
      cost: 85,
      squadSize: 12,
      roles: rifleRoles, fireteams: 2,
      baseMorale: 73,
      moveSpeed: 3.1,
      sprintSpeed: 5.15,
      sightRange: 190,
      maxAmmo: 300,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 175,
      rifleDps: 5.3,
      suppressionPower: 4.55,
      rockets: 2, lightAtRange: 120,
      lightAtPen: 310,
      stealth: 0.2
    }),
    Object.freeze({
      id: 'sga_atgm',
      faction: 'severia',
      name: 'Rubezh Tandem ATGM (3-man)',
      shortName: 'Rubezh ATGM',
      role: 'Long-Range Tandem Anti-Armor',
      weapons: 'Rubezh Tandem ATGM (4×)',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'atgm',
      mobility: 'infantry',
      cost: 120,
      squadSize: 3,
      roles: Object.freeze(['gunner', 'loader', 'spotter']),
      baseMorale: 78,
      moveSpeed: 2.8,
      sprintSpeed: 5.1,
      sightRange: 235,
      maxAmmo: 84,
      atgmAmmo: 4,
      atgmRange: 300,
      atgmPen: 760,
      atgmDamage: 132,
      breachCharges: 0,
      smokeCharges: 1,
      rifleRange: 145,
      rifleDps: 1.5,
      suppressionPower: 3.4,
      stealth: 0.35
    }),
    Object.freeze({
      id: 'sga_command',
      faction: 'severia',
      name: 'Guards Officer + Quad-Drone (4-man)',
      shortName: 'SGA Command',
      role: 'Faster morale and suppression recovery · Drone spotting',
      weapons: 'Carbines + automatic recon drone',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'officer_drone',
      mobility: 'infantry',
      cost: 130,
      squadSize: 4,
      roles: Object.freeze(['officer', 'drone_op', 'rto', 'rifle']),
      baseMorale: 88,
      isOfficer: true,
      commandRadius: COMMAND_RADIUS,
      hasReconDrone: true,
      moveSpeed: 3.1,
      sprintSpeed: 5.05,
      sightRange: 260,
      maxAmmo: 116,
      atgmAmmo: 0,
      breachCharges: 0,
      smokeCharges: 2,
      rifleRange: 165,
      rifleDps: 2.5,
      suppressionPower: 4.5,
      stealth: 0.25
    }),
    Object.freeze({
      id: 'sga_breach',
      faction: 'severia',
      name: 'Guards Thermobaric Breach (5-man)',
      shortName: 'SGA Breach',
      role: 'Thermobaric Urban Assault',
      weapons: 'Assault SMGs, 3× Thermobaric',
      category: 'infantry',
      isVehicle: false,
      modelKey: 'breach',
      mobility: 'infantry',
      cost: 125,
      squadSize: 5,
      roles: Object.freeze(['leader', 'thermobaric', 'breacher', 'assault', 'assault']),
      baseMorale: 88,
      moveSpeed: 3.25,
      sprintSpeed: 5.3,
      sightRange: 185,
      maxAmmo: 115,
      atgmAmmo: 0,
      breachCharges: 3,
      breachRange: 100,
      smokeCharges: 2,
      rifleRange: 140,
      rifleDps: 5.4,
      cqbMultiplier: 1.75,
      suppressionPower: 9.8,
      lightAtRange: 95,
      lightAtPen: 280,
      stealth: 0.22
    }),
    Object.freeze({
      id: 'sga_ifv',
      faction: 'severia',
      name: 'BMP-9 "Viper" Amphibious IFV',
      shortName: 'BMP-9 IFV',
      role: 'Amphibious fire support · 12 passenger seats', seats:12,
      weapons: '30mm Autocannon + 2× ATGM',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'ifv',
      mobility: 'amphibious',
      cost: 210,
      squadSize: 1,
      baseMorale: 76,
      moveSpeed: 8.1,
      sprintSpeed: 9.4,
      reverseSpeed: 4.6,
      sightRange: 230,
      maxHp: 175,
      armor: Object.freeze({ front: 48, side: 24, rear: 14 }),
      eraBlocks: 1,
      turretTraverse: 1.65,
      maxAmmo: 300,
      atgmAmmo: 2,
      atgmRange: 275,
      atgmPen: 660,
      atgmDamage: 118,
      smokeCharges: 2,
      mainWeapon: 'autocannon_30mm',
      mainRange: 245,
      mainPen: 65,
      mainDamage: 27,
      suppressionPower: 14.0,
      stealth: 0.05
    }),
    Object.freeze({
      id: 'sga_tank',
      faction: 'severia',
      name: 'T-88B "Molot" Heavy MBT',
      shortName: 'T-88B MBT',
      role: 'Heavy Breakthrough MBT + ERA',
      weapons: '125mm Cannon, coax MG, 6× Heavy ERA',
      category: 'vehicle',
      isVehicle: true,
      modelKey: 'tank',
      mobility: 'tracked',
      cost: 360,
      squadSize: 1,
      baseMorale: 81,
      moveSpeed: 7.1,
      sprintSpeed: 8.2,
      reverseSpeed: 3.6,
      sightRange: 245,
      maxHp: 315,
      armor: Object.freeze({ front: 620, side: 130, rear: 45 }),
      eraBlocks: 6,
      turretTraverse: 1.02,
      maxAmmo: 42,
      atgmAmmo: 0,
      smokeCharges: 2,
      mainWeapon: 'cannon_125mm',
      mainRange: 285,
      mainPen: 630,
      mainDamage: 142,
      suppressionPower: 18.8,
      stealth: 0.03
    }),
    ...specialistTeams('severia'),
    Object.freeze({
      id: 'sga_mortar_he',
      faction: 'severia',
      name: 'Heavy air support (+2)',
      shortName: 'Air support (+2)',
      role: 'Heavy strike or strafing pass',
      weapons: '2× air support',
      category: 'support',
      supportKind: 'he',
      charges: 2,
      caliberMm: 120,
      cost: 100
    }),
    Object.freeze({
      id: 'sga_mortar_smoke',
      faction: 'severia',
      name: '120mm Wide Smoke (+3)',
      shortName: '120mm Smoke (+3)',
      role: 'Wide River Crossing Smoke',
      weapons: '3× 120mm Wide Smoke Screens',
      category: 'support',
      supportKind: 'smoke',
      charges: 3,
      caliberMm: 120,
      cost: 60
    })
  ])
});

// First Light deploys a half platoon. The Last Span uses the full roster.
export const PRESET_LOADOUTS = isLaurelGate ? laurelGateLoadouts : isAxle ? escortLoadouts : Object.freeze(isOrchard ? {
  orelia: Object.freeze(['otf_command','otf_rifle','otf_scout','otf_support','otf_tank','otf_mortar_light','otf_mortar_smoke']),
  severia: Object.freeze(['sga_command','sga_rifle','sga_scout','sga_support','sga_tank','sga_mortar_light','sga_mortar_smoke'])
} : {
  orelia: Object.freeze([
    'otf_command',
    'otf_rifle',
    'otf_breach',
    'otf_atgm',
    'otf_btr',
    'otf_tank',
    'otf_scout',
    'otf_support',
    'otf_engineer',
    'otf_recon',
    'otf_mortar_he',
    'otf_mortar_smoke',
    'otf_mortar_smoke'
  ]),
  severia: Object.freeze([
    'sga_command',
    'sga_rifle',
    'sga_breach',
    'sga_atgm',
    'sga_ifv',
    'sga_tank',
    'sga_scout',
    'sga_support',
    'sga_engineer',
    'sga_recon',
    'sga_mortar_he',
    'sga_mortar_smoke'
  ])
});

// Force builder starting points. Support packages count toward the same cap.
export function buildTaskForce(faction, scheme) {
  const south = faction === 'orelia';
  const prefix = south ? 'otf_' : 'sga_';
  const carrier = south ? 'btr' : 'ifv';
  let roles;
  if (scheme === 'mobile') {
    roles = ['command','rifle','scout','support',carrier,'cavalry','engineer','tank','mortar_light','mortar_smoke'];
  } else if (scheme === 'guns') {
    roles = ['command','rifle','scout','support','rifle','mortar_light','mortar_medium','at_gun','field_gun'];
  } else if (scheme === 'armor') {
    roles = ['command','rifle','support','atgm',carrier,'tank','scout','engineer','tank','mortar_smoke'];
    if (south) roles.push('mortar_he');
  } else if (scheme === 'infantry') {
    roles = ['command','rifle','breach','atgm','support','rifle','scout','support','engineer','recon',
      'breach','atgm','scout','mortar_he','mortar_smoke','mortar_smoke'];
  } else {
    return [...PRESET_LOADOUTS[faction]];
  }
  return roles.map(role => prefix + role);
}

const UNIT_DEF_MAP = Object.create(null);
for (const faction of ['orelia', 'severia']) {
  for (const def of UNIT_CATALOG[faction]) {
    UNIT_DEF_MAP[def.id] = def;
  }
}

if (isAxle) UNIT_DEF_MAP[fuelTruck.id] = fuelTruck;

export function getUnitDefinition(typeId) {
  return UNIT_DEF_MAP[typeId] || null;
}

// Deterministic in-place 32-bit PRNG (Mulberry32 state) stored directly on state.rngState
function nextRand(state) {
  let a = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = a >>> 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function normalizeAngle(rad) {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function angleDiff(target, current) {
  return normalizeAngle(target - current);
}

function rotateToward(current, target, maxStep) {
  const diff = angleDiff(target, current);
  if (Math.abs(diff) <= maxStep) return normalizeAngle(target);
  return normalizeAngle(current + Math.sign(diff) * maxStep);
}

function dist2D(x1, z1, x2, z2) {
  return Math.hypot(x2 - x1, z2 - z1);
}

function pushOutOfBuilding(b, x, z, pad = 2.4) {
  const hw = b.width * 0.5 + pad;
  const hd = b.depth * 0.5 + pad;
  const cosR = Math.cos(-b.rotY || 0);
  const sinR = Math.sin(-b.rotY || 0);
  const dx = x - b.x;
  const dz = z - b.z;
  let lx = dx * cosR - dz * sinR;
  let lz = dx * sinR + dz * cosR;
  if (Math.abs(lx) > hw || Math.abs(lz) > hd) return { x, z };
  const penX = hw - Math.abs(lx);
  const penZ = hd - Math.abs(lz);
  if (penX < penZ) {
    lx = (lx >= 0 ? 1 : -1) * hw;
  } else {
    lz = (lz >= 0 ? 1 : -1) * hd;
  }
  const cosF = Math.cos(b.rotY || 0);
  const sinF = Math.sin(b.rotY || 0);
  return {
    x: b.x + lx * cosF - lz * sinF,
    z: b.z + lx * sinF + lz * cosF
  };
}

function segmentCircleDistSq(x1, z1, x2, z2, cx, cz) {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = cx - x1;
  const wz = cz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const dx = cx - (x1 + t * vx);
  const dz = cz - (z1 + t * vz);
  return dx * dx + dz * dz;
}

export function getCoverPreviewSpots(state, x, z, facingYaw = 0, count = 6) {
  return computeMicroCoverSpots(state, x, z, facingYaw, count);
}

const crewHelpers = { positionCrew };

function updateSoldierPositions(state, unit) {
  if (unit.isVehicle) return;
  if (unit.boardTargetId && formBoardingFile(state, unit)) return;
  const { boundEvent } = updateSquadMicroCover(state, unit, crewHelpers);
  if (state.battlefieldVersion >= 1 && state.phase === 'battle') updateIndividualReactions(state, unit);
  if (boundEvent && state.tick - unit.lastBoundEventTick >= 16 * SIM_TICK_RATE) {
    unit.lastBoundEventTick = state.tick;
    state.events.push({
      type: 'SQUAD_BOUND_COVER', faction: unit.faction, unitId: unit.id,
      unitName: unit.shortName || unit.name, ...boundEvent, x: unit.x, z: unit.z
    });
  }
}

const baseCoverCache = new WeakMap();
const stateCoverMeta = new WeakMap();

function computeCoverMeta(state) {
  let rubbledMask = 0;
  let passableMask = 0;
  const buildings = state.buildings;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (b.state === 'rubbled') rubbledMask |= 1 << i;
    else if (b.passable) passableMask |= 1 << i;
  }
  const craters = state.craters;
  const cLen = craters.length;
  return {
    tick: state.tick,
    rubbledMask,
    passableMask,
    cLen,
    lastCrater: cLen ? craters[cLen - 1] : null,
    pLen: state.props.length,
    combatVersion: state.combatVersion
  };
}

function baseUnitCover(state, unit) {
  if (unit.garrisonBuildingId) {
    const b = garrisonSite(state, unit.garrisonBuildingId);
    if (b && b.state !== 'rubbled') return buildingProtection(b);
  }
  const cached = baseCoverCache.get(unit);
  const wreckCount = state.wrecks?.[unit.faction]?.length || 0;
  if (unit.isVehicle) {
    if (cached && cached.isVehicle && cached.x === unit.x && cached.z === unit.z) return cached.cov;
    const cov = Math.min(.45, (TERRAIN_COVER[getTerrainTypeAt(unit.x, unit.z)] ?? .12) * .6);
    baseCoverCache.set(unit, { isVehicle: true, x: unit.x, z: unit.z, cov });
    return cov;
  }
  let meta = stateCoverMeta.get(state);
  if (!meta || meta.tick !== state.tick || meta.cLen !== state.craters.length ||
      (meta.cLen && meta.lastCrater !== state.craters[meta.cLen - 1])) {
    meta = computeCoverMeta(state);
  }
  if (cached && !cached.isVehicle && cached.wreckCount === wreckCount &&
      cached.x === unit.x && cached.z === unit.z &&
      cached.pose === unit.pose &&
      cached.cLen === meta.cLen && cached.lastCrater === meta.lastCrater &&
      cached.pLen === meta.pLen &&
      cached.rubbledMask === meta.rubbledMask && cached.passableMask === meta.passableMask &&
      cached.combatVersion === meta.combatVersion) {
    return cached.cov;
  }
  const cov = infantryCoverAt(state, unit.x, unit.z, unit.faction);
  const res = unit.pose === 'prone' ? Math.min(.88, cov + .18)
    : unit.pose === 'crouched' ? Math.min(.85, cov + .08) : cov;
  baseCoverCache.set(unit, {
    isVehicle: false, wreckCount, x: unit.x, z: unit.z, pose: unit.pose,
    cLen: meta.cLen, lastCrater: meta.lastCrater, pLen: meta.pLen,
    rubbledMask: meta.rubbledMask, passableMask: meta.passableMask,
    combatVersion: meta.combatVersion, cov: res
  });
  return res;
}

function evaluateUnitCover(state, unit) {
  // Crew stations inherit this tick's terrain protection before any bonuses.
  const cov = baseUnitCover(state, unit);
  unit.cover = cov;
  unit.coverQuality = coverGrade(cov);
  if (unit.isVehicle) return;
  updateSoldierPositions(state, unit);
  if (unit.garrisonBuildingId) return;

  // Dividing by all survivors weights the bonus by the sheltered fraction.
  let total = 0, alive = 0;
  for (const s of unit.soldiers) {
    if (!s.alive) continue;
    alive++;
    if (s.inMicroCover) total += s.coverQuality === 'high' ? .56 : s.coverQuality === 'medium' ? .42 : 0;
  }
  if (alive) unit.cover = Math.max(cov, total / alive);
  unit.coverQuality = coverGrade(unit.cover);
}

// Both movement previews and damage resolution use this protection value.
// Temporary pose bonuses are applied separately after arrival.
function infantryCoverAt(state, x, z, side) {
  const terr = getTerrainTypeAt(x, z);
  let cov = Math.max(TERRAIN_COVER[terr] ?? 0.12, earthworkAt(x,z,state)?.cover ?? 0);

  // Check nearby cover props, craters, or rubbled buildings (AABB pre-filter is bit-exact)
  for (let i = 0; i < state.props.length; i++) {
    const p = state.props[i];
    if (p.cover <= cov) continue;
    const r = p.radius + 4.5;
    if (Math.abs(x - p.x) <= r && Math.abs(z - p.z) <= r && dist2D(x, z, p.x, p.z) <= r) {
      cov = p.cover;
    }
  }
  for (let i = 0; i < state.craters.length; i++) {
    const c = state.craters[i];
    if (c.cover <= cov) continue;
    const r = c.radius + 2.5;
    if (Math.abs(x - c.x) <= r && Math.abs(z - c.z) <= r && dist2D(x, z, c.x, c.z) <= r) {
      cov = c.cover;
    }
  }
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.state === 'rubbled') {
      if (cov < 0.58) {
        const reach = (b.width + b.depth) * 0.5 + 3.0;
        if (Math.abs(x - b.x) <= reach && Math.abs(z - b.z) <= reach && isInsideBuilding(b, x, z, 3.0)) {
          cov = 0.58;
        }
      }
    } else if (b.passable && b.cover > cov) {
      const reach = (b.width + b.depth) * 0.5 + 2.0;
      if (Math.abs(x - b.x) <= reach && Math.abs(z - b.z) <= reach && isInsideBuilding(b, x, z, 2.0)) {
        cov = b.cover;
      }
    }
  }
  return Math.max(cov, wreckAt(state,x,z,side)?.cover ?? 0);
}

export const SEEK_COVER_RADIUS = 18;

// Sample a small disk around the click once for the entire group. Resolve in
// roster order even when the UI selected units in a different order. The
// search never consults hidden units or enters a building on its own.
export function seekCoverPoints(state, group, x, z) {
  const result = new Map();
  if (!Number.isFinite(x) || !Number.isFinite(z) || isWaterAt(x, z)) return result;
  const ids = new Set(group.map(u => u.id));
  const squads = state.units.filter(u => ids.has(u.id) && u.alive && canEnter(u) &&
    u.moraleState !== 'Routed' && u.moraleState !== 'Panicked');
  if (!squads.length) return result;

  // Mid-ford there is no dry position in the local search disk. Share the
  // bank planner with Hold so the preview, order and replay all agree.
  if (mapId==='siversk' && state.fordVersion!==1 && isOnFord(x,z)) {
    const flag=state.vls.find(v=>isOnFord(v.x,v.z));
    if (flag) {
      for (const site of planObjectiveDefense(state,flag,squads)) {
        const cover=infantryCoverAt(state,site.x,site.z,squads[0].faction);
        const coverQuality=coverGrade(cover);
        result.set(site.unitIds[0],{x:site.x,z:site.z,cover,coverQuality,found:coverQuality!=='open'});
      }
      return result;
    }
  }

  const sites = [];
  for (let dz = -SEEK_COVER_RADIUS; dz <= SEEK_COVER_RADIUS; dz += 3) {
    for (let dx = -SEEK_COVER_RADIUS; dx <= SEEK_COVER_RADIUS; dx += 3) {
      const distance = Math.hypot(dx, dz);
      if (distance > SEEK_COVER_RADIUS) continue;
      const px = x + dx, pz = z + dz;
      if (px < MAP_BOUNDS.minX + 6 || px > MAP_BOUNDS.maxX - 6 ||
          pz < MAP_BOUNDS.minZ + 6 || pz > MAP_BOUNDS.maxZ - 6) continue;
      // Stay inside the pathfinder's dry margin. Cover on a remote bank
      // must never turn a short hop into an order to cross the river.
      if (isOnBridge(px,pz) || isOnFord(px,pz) || !canTraverseRiver(px,pz,true)) continue;
      if (isLaurelGate && getSpeedMultiplierAt(px, pz, 'infantry') <= 0) continue;
      if (state.buildings.some(b => !b.passable && b.state !== 'rubbled' &&
          isInsideBuilding(b, px, pz, 3.25))) continue;
      // Aim beside a wreck, never at its engine block.
      if (wreckAt(state,px,pz,squads[0].faction,1)) continue;
      const cover = infantryCoverAt(state, px, pz, squads[0].faction);
      const coverQuality = coverGrade(cover);
      const found = coverQuality !== 'open';
      // In an empty field preserve the exact click instead of wandering
      // off in search of a marginally better patch of open terrain.
      const work=earthworkAt(px,pz,state);
      // Prefer the floor of the position over its exposed lip.
      const score = (found ? cover : 0) - distance * .008 - (work ? Math.hypot(px-work.x,pz-work.z)*.004 : 0);
      sites.push({ score, point:{x:px, z:pz, cover, coverQuality, found} });
    }
  }
  sites.sort((a,b) => b.score - a.score);
  for (const unit of squads) {
    const site = sites.find(({point}) => {
      const work=earthworkAt(point.x,point.z,state);
      return ![...result.values()].some(p=>dist2D(point.x,point.z,p.x,p.z)<6 ||
        (work && earthworkAt(p.x,p.z,state)===work));
    });
    if (site) result.set(unit.id, site.point);
  }
  return result;
}

export function seekCoverPoint(state, unit, x, z, group = [unit]) {
  return seekCoverPoints(state, group, x, z).get(unit.id) ?? null;
}

export const RALLY_COOLDOWN_SECONDS = 60;

export function rallyInfo(state, officer) {
  const radius = officer?.commandRadius || 0;
  if (!officer?.alive || !officer.isOfficer || !radius) {
    return { radius, targets:[], cooldown:0, reason:'NO_OFFICER' };
  }
  const next = state.factions[officer.faction].rallyReadyTick || 0;
  const cooldown = Math.max(0, Math.ceil((next - state.tick) / SIM_TICK_RATE));
  const targets = state.units.filter(u => u.alive && !u.carrierId && !u.isVehicle && u.faction === officer.faction &&
    (u.moraleState !== 'Routed' || canRecoverRout(state,officer,u)) && (u.suppression >= 25 || u.morale <= 42) &&
    dist2D(officer.x, officer.z, u.x, u.z) <= radius);
  const reason = officer.moraleState === 'Panicked' || officer.moraleState === 'Routed' ? 'BROKEN'
    : cooldown ? 'RALLY_COOLDOWN' : !targets.length ? 'NO_RALLY_TARGETS' : null;
  return { radius, targets, cooldown, reason };
}

function rally(state, officer) {
  const { targets, reason } = rallyInfo(state, officer);
  if (reason) {
    rejectOrder(state, officer, reason);
    return;
  }
  // A second command unit must not allow stacking the same intervention
  // while paused. The simulation clock controls readiness, even on replay.
  state.factions[officer.faction].rallyReadyTick = state.tick + RALLY_COOLDOWN_SECONDS * SIM_TICK_RATE;
  for (const u of targets) {
    if (state.battlefieldVersion>=2 && u.moraleState==='Routed') recoverRout(u);
    u.suppression = Math.max(0, u.suppression - RALLY_RELIEF);
    u.morale = Math.max(u.morale, Math.min(u.baseMorale, u.morale + RALLY_MORALE));
  }
  state.events.push({type:'RALLY', faction:officer.faction, unitId:officer.id,
    unitIds:targets.map(u => u.id), x:officer.x, z:officer.z});
}

function smokeScreenPoint(state, unit) {
  // The quick command follows the nearest detected threat, including when
  // the launcher's position is unknown. A manually placed screen still wins.
  if (state.missileVersion>=2 && unit.isVehicle) {
    let nearest=Infinity, approach;
    for (const p of state.projectiles) {
      if (p.kind!=='atgm' || p.targetUnitId!==unit.id || !p.warned || p.guidanceLost) continue;
      const d=dist2D(unit.x,unit.z,p.x,p.z);
      if (d<nearest) { nearest=d; approach=p; }
    }
    if (approach) {
      const t=Math.min(.55,14/(nearest || 1));
      return {x:unit.x+(approach.x-unit.x)*t,z:unit.z+(approach.z-unit.z)*t};
    }
  }
  let threat = null, best = Infinity;
  for (const enemy of state.units) {
    if (!enemy.alive || enemy.faction === unit.faction ||
        !(unit.faction === 'orelia' ? enemy.spottedByOrelia : enemy.spottedBySeveria)) continue;
    const distance = dist2D(unit.x, unit.z, enemy.x, enemy.z);
    // Prefer an attacker already shooting at this squad, then an incoming
    // aim, then any visible opponent with a clean shot. Ignore distant scouts.
    const incoming = enemy.autoTargetId === unit.id && !enemy.holdFire;
    if (!incoming && !canEngage(state, enemy, unit, distance)) continue;
    const score = distance - (incoming ? (enemy.firingRevealTicks > 0 ? 1000 : 500) : 0);
    if (score < best) {
      best = score;
      threat = enemy;
    }
  }
  if (!threat) return {x:unit.x + Math.sin(unit.hullYaw) * 18, z:unit.z + Math.cos(unit.hullYaw) * 18};
  const dx = threat.x - unit.x, dz = threat.z - unit.z;
  const offset = Math.min(.6, 18 / (Math.hypot(dx, dz) || 1));
  return { x:unit.x + dx * offset, z:unit.z + dz * offset };
}

function getDefaultDeploySlot(faction, def, slotIdx, duplicate) {
  const isSouth = faction === 'orelia';
  const dir = isSouth ? 1 : -1;
  const zFront = isSouth ? 222 : -222;
  const zRear = isSouth ? 248 : -248;
  const facingYaw = isSouth ? Math.PI : 0; // Orelia faces North (-Z -> pi), Severia faces South (+Z -> 0)

  if (isOrchard) {
    const slots = {
      supply: [0, 238], cavalry: [-106, 194], scout: [-118, 190], infantry: [-18, 189], officer_drone: [19, 216],
      mortar_light: [-37, 211], mortar_medium: [48, 216], at_gun: [-11, 185], field_gun: [9, 187],
      support: [35, 194], tank: [0, 202], btr: [-8, 190], ifv: [-8, 190]
    };
    const [x, z] = slots[def.variant || def.modelKey] || [12 * (slotIdx % 9 - 4), 235];
    return { x: x * dir, z: z * dir, facingYaw };
  }

  // Tactical combined-arms preset slots across Central Highway, Silo/Ridge Overwatch, and West Ford Flank
  const oreliaSlots = [
    { x: -16, z: zFront + 12 }, // Command behind main highway spearhead
    { x: -24, z: zFront },      // Rifle 1 center-west highway
    { x: 18, z: zFront },       // Breach / Rifle 2 center-east highway
    { x: 136, z: zFront + 4 },  // ATGM aligned to rush Riverside Grain Silo
    { x: 6, z: zRear - 8 },     // BTR-V4 on paved south highway
    { x: -6, z: zRear },        // O-72M MBT on paved south highway
    { x: -298, z: zFront + 6 }, // Flank unit near SW Birch trail -> Western Ford
    { x: 68, z: zFront + 8 },
    { x: -84, z: zFront + 8 },
    { x: 185, z: zRear }
  ];

  const severiaSlots = [
    { x: -18, z: zFront - 12 }, // Command behind north highway spearhead
    { x: -22, z: zFront },      // Rifle 1 north highway
    { x: -78, z: zFront + 2 },  // Breach aligned with Town Square Flats
    { x: 48, z: zFront + 2 },   // ATGM aligned with Riverfront Block / NE Ridge
    { x: -308, z: zFront - 4 }, // BMP-9 Amphibious IFV poised on Western Ford flank trail!
    { x: 4, z: zRear },         // T-88B Heavy MBT on north paved highway
    { x: 245, z: zFront - 6 },  // NE Pine Ridge flank slot
    { x: -155, z: zFront },
    { x: 96, z: zRear },
    { x: -245, z: zRear }
  ];

  const table = isSouth ? oreliaSlots : severiaSlots;

  // Smart archetype matching first so tanks/BTRs start on roads & BMPs/ATGMs start on prime axes
  let preferred;
  if (def.variant) {
    const positions = {
      supply: [6, 267], cavalry: [-288, 223], scout: [-300, 222], support: [32, 237], engineer: [-15, 258], recon: [0, 214],
      mortar_light: [-43, 231], mortar_medium: [46, 252], at_gun: [-14, 204], field_gun: [17, 206]
    };
    const [x, z] = positions[def.variant];
    return { x, z: z * dir, facingYaw };
  } else if (def.modelKey === 'tank') {
    // Keep road lanes independent of roster order. The lead tank and carrier
    // flank the recon car and can leave without crossing another parked hull.
    return !duplicate ? { x: -8 * dir, z: 235 * dir, facingYaw }
      : { x: 0, z: 258 * dir, facingYaw };
  } else if (def.modelKey === 'btr') {
    return { x: 8 * dir, z: 235 * dir, facingYaw };
  } else if (def.modelKey === 'ifv') {
    return isSouth ? { x: 8, z:235, facingYaw } : { x: -312, z: 215 * dir, facingYaw };
  } else if (def.modelKey === 'officer_drone') {
    preferred = { x: -19 + (slotIdx % 2) * 10, z: isSouth ? zFront + 14 : zFront - 14 };
  } else if (def.modelKey === 'atgm') {
    preferred = isSouth ? { x: 138, z: zFront + 2 } : { x: -62, z: zFront + 2 };
  } else if (def.modelKey === 'breach') {
    preferred = isSouth ? { x: 18, z: zFront } : { x: -84, z: zFront };
  } else {
    preferred = table[slotIdx % table.length];
  }

  // Offset duplicates deterministically so two tanks or three rifle squads never overlap
  const offsetRing = Math.floor(slotIdx / 2);
  const lateralJitter = ((slotIdx % 5) - 2) * 11;
  const x = preferred.x + (slotIdx > 5 ? lateralJitter : (slotIdx % 2 === 0 ? 0 : 14) * (offsetRing > 0 ? 1 : 0));
  const z = preferred.z + (isSouth ? 1 : -1) * (slotIdx > 6 ? 12 : 0);
  const clamped = clampToSetupZone(faction, x, z);
  return { x: clamped.x, z: clamped.z, facingYaw };
}

// A custom force can buy 22 copies of the same squad. Search successive
// rings around its preferred lane instead of reusing the last occupied slot.
function openDeploySlot(state, faction, def, slot) {
  const returning = state.campaign?.chapter === 4;
  const free = (x, z) => (returning || isInSetupZone(faction, x, z)) && getSpeedMultiplierAt(x, z, def) > 0 &&
    (!state.campaign || !state.buildings.some(b => !b.passable && b.state !== 'rubbled' &&
      isInsideBuilding(b,x,z,def.isVehicle ? 4.6 : 3))) &&
    !state.units.some(u => u.faction === faction && dist2D(u.x, u.z, x, z) < 8.5) &&
    !state.props.some(p => dist2D(p.x, p.z, x, z) < p.radius + (def.isVehicle ? 3 : 2));
  if (free(slot.x, slot.z)) return slot;
  const step = 11;
  const zone = SETUP_ZONES[faction];
  for (let radius = step; radius <= zone.maxX - zone.minX; radius += step) {
    for (let offset = -radius; offset < radius; offset += step) {
      for (const [dx, dz] of [[radius, offset], [-offset, radius], [-radius, -offset], [offset, -radius]]) {
        const x = slot.x + dx, z = slot.z + dz;
        if (free(x, z)) return { x, z };
      }
    }
  }
  throw new RangeError('No open deployment slot');
}

function createUnitInstance(state, faction, def, seqNum, slotIdx, mobile=false) {
  const sniper = def.variant === 'scout' && state.scoutVersion >= 2;
  if (def.variant === 'scout' && !sniper) def = {...def, roles:['leader','spotter','rifle'],
    name:faction === 'orelia' ? 'Pathfinder Patrol' : 'Ranger Patrol', role:'Fast, concealed spotters · 305 m sight'};
  const duplicate = state.units.some(u => u.faction === faction && u.typeId === def.id);
  const returning = state.campaign?.chapter === 4;
  const campaignEscort = state.campaign && isAxle && faction === 'orelia' && def !== fuelTruck;
  const slot = returning ? returnSlot(faction,slotIdx)
    : campaignEscort ? {x:[-15,17,0,-34,36][slotIdx%5], z:186+Math.floor(slotIdx/5)*18, facingYaw:Math.PI}
    : isLaurelGate ? laurelGateSlot(faction, def.id, slotIdx, state.seed)
    : isAxle ? escortSlot(def.id, slotIdx, state.seed)
    : getDefaultDeploySlot(faction, def, slotIdx, duplicate);
  // Pair line squads and full-size transports in either purchase order.
  // The independent breaching column keeps its default ford detachment.
  if (mobile && !isOrchard && !isAxle && !isLaurelGate) {
    const carrier = u => u.seats >= 12;
    const rifle = u => u.modelKey === 'infantry' && !u.variant;
    if (carrier(def) || rifle(def)) {
      const own = state.units.filter(u => u.faction === faction);
      const ordinal = own.filter(carrier(def) ? carrier : rifle).length;
      const partner = own.filter(carrier(def) ? rifle : carrier)[ordinal];
      if (partner) { slot.x = partner.x + (carrier(def) ? -11 : 11); slot.z = partner.z; }
    }
  }
  // Convoy patrols and Laurel Gate entrenched defenders occupy pre-authored positions.
  const fixed = (isAxle && !campaignEscort) || (isLaurelGate && faction === 'severia' && !returning);
  const { x: ux, z: uz } = fixed ? slot : openDeploySlot(state, faction, def, slot);

  const soldiers = [];
  if (!def.isVehicle) {
    for (let i = 0; i < def.squadSize; i++) {
      soldiers.push({
        id: `${faction}_${seqNum}_s${i + 1}`,
        index: i,
        role: def.roles?.[i] || 'rifle',
        alive: true,
        injured: false,
        hp: 100,
        worldX: ux,
        worldZ: uz,
        offsetX: 0,
        offsetZ: 0,
        coverQuality: 'open',
        coverOffsetX: 0, coverOffsetZ: 0,
        inMicroCover: false, coverKind: 'none', coverYaw: null,
        boundRole: 'idle', animStance: 'idle'
      });
    }
  }

  const maxHp = def.isVehicle ? def.maxHp : def.squadSize * 100;
  const unit = {
    id: `${faction}_${seqNum}`,
    typeId: def.id,
    faction,
    name: def.name,
    shortName: def.shortName,
    role: def.role,
    category: def.category,
    seats: def.seats || 0, passengerId: null, carrierId: null,
    boardTargetId: null, boardTicks: 0, pickupTeamId: null, pickupRoute: null, deployProne: false,
    isVehicle: Boolean(def.isVehicle),
    modelKey: def.modelKey,
    variant: def.variant || null,
    ...initCrew(def, slot.facingYaw),
    repairParts: def.repairParts || 0,
    repairingId: null,
    mobility: def.mobility,
    cost: def.cost,
    x: ux,
    y: getElevationAt(ux, uz,state),
    z: uz,
    vx: 0,
    vz: 0,
    speed: 0,
    hullYaw: slot.facingYaw,
    turretYaw: slot.facingYaw,
    targetFacingYaw: slot.facingYaw,
    order: 'IDLE',
    orderType: 'HOLD',
    waypoints: [],
    targetUnitId: null,
    autoTargetId: null,
    aimReadyTick: 0,
    ...(sniper ? {sniperAimTicks:0, sniperCooldownTicks:0, sniperTargetId:null, sniperCorrection:false} : {}),
    fireOrder: null,
    holdFire: isLaurelGate ? Boolean(slot.holdFire) : (isAxle && def.id==='sga_ifv'),
    garrisonBuildingId: null,
    garrisonedBuildingId: null,
    pose: def.modelKey === 'atgm' ? 'atgm' : 'standing',
    alive: true,
    hp: maxHp,
    maxHp,
    soldiers,
    boundState: { active: false, phase: 0, phaseTicks: 0 },
    lastContactEventTick: -9999, lastBoundEventTick: -9999, lastCombatTick: -9999, inContact: false,
    aliveCount: def.isVehicle ? 1 : def.squadSize,
    maxCount: def.isVehicle ? 1 : def.squadSize,
    morale: def.baseMorale,
    baseMorale: def.baseMorale,
    moraleState: 'Stable',
    suppression: 0,
    stamina: 100,
    staminaState: 'Rested',
    permanentlyFatigued: false,
    inOfficerAura: false,
    isOfficer: Boolean(def.isOfficer),
    commandRadius: def.commandRadius || 0,
    hasReconDrone: Boolean(def.hasReconDrone),
    sightRange: def.sightRange || 190,
    cover: 0.12,
    coverQuality: 'open',
    armor: def.armor ? { ...def.armor } : { front: 0, side: 0, rear: 0 },
    armorFront: def.armor ? def.armor.front : 0,
    armorSide: def.armor ? def.armor.side : 0,
    armorRear: def.armor ? def.armor.rear : 0,
    eraBlocks: def.eraBlocks || 0,
    maxEraBlocks: def.eraBlocks || 0,
    ammo: def.maxAmmo,
    maxAmmo: def.maxAmmo,
    ammoState: 'Green', drawingSupplies: false,
    reserveTicks: 0, reserveUsed: false,
    ...(state.battlefieldVersion>=1 && def.modelKey==='tank' ? {
      roofAmmo:ROOF_LOAD, roofYaw:slot.facingYaw, roofAimTick:0, roofReadyTick:0, roofTargetId:null
    } : {}),
    coaxAmmo: def.mainWeapon === 'cannon_125mm' ? COAX_LOAD : 0,
    rockets: def.rockets || (def.lightAtRange ? 2 : 0),
    maxRockets: def.rockets || (def.lightAtRange ? 2 : 0),
    assaultCharges: canEnter(def) ? 1 : 0,
    grenades: carriesFrag(def) ? 1 : 0,
    assaultTicks: 0, stunnedTicks: 0, immobilized: false,
    atgmAmmo: def.atgmAmmo || 0,
    maxAtgmAmmo: def.atgmAmmo || 0,
    breachCharges: def.breachCharges || 0,
    smokeCharges: def.smokeCharges || 0,
    weaponCooldown: 0,
    atgmCooldown: 0,
    smokeCooldown: 0,
    firingRevealTicks: 0,
    berserkTicks: 0,
    spottedByOrelia: faction === 'orelia',
    spottedBySeveria: faction === 'severia',
    lastKnownPos: {
      orelia: faction === 'orelia' ? { x: ux, z: uz, tick: 0 } : null,
      severia: faction === 'severia' ? { x: ux, z: uz, tick: 0 } : null
    }
  };

  if (def.variant==='supply') Object.assign(unit,{stock:STOCK,unloadTicks:0,supplyCursor:0,supplyingId:null});
  if (state.battlefieldVersion>=3) assignMedic(unit);
  if (state.battlefieldVersion>=2) issueBursts(unit);
  evaluateUnitCover(state, unit);
  return unit;
}

// Resolve the authored reserve before cloning the list into a recording.
// An explicit custom roster (including a replay) is already resolved.
function startingRoster(faction, typeIds, seed) {
  if (isLaurelGate && faction === 'severia' && typeIds === PRESET_LOADOUTS.severia)
    return severiaLoadoutForSeed(seed);
  return typeIds;
}

export function applyLoadoutToFaction(state, faction, typeIds, budget = state.budget || FORCE_BUDGET) {
  if (state.phase !== 'deploy') return state;
  if (faction !== 'orelia' && faction !== 'severia') return state;

  if (state.campaign?.chapter === 4 && faction === 'severia') {
    typeIds = returnForce;
    budget = LAUREL_GATE_BUDGET;
  } else if (isAxle && !(state.campaign && faction === 'orelia')) {
    typeIds = escortLoadouts[faction];
    budget = FORCE_BUDGET;
  } else if (isLaurelGate) {
    typeIds = startingRoster(faction, typeIds, state.seed);
    budget = Math.max(budget, LAUREL_GATE_BUDGET);
  }

  // Clear any garrison refs from old units of this faction
  const oldIds = new Set(state.units.filter((u) => u.faction === faction).map((u) => u.id));
  for (const b of garrisonSites(state)) {
    b.garrisonIds = b.garrisonIds.filter((id) => !oldIds.has(id));
  }
  state.units = state.units.filter((u) => u.faction !== faction);

  let spent = 0;
  let heCharges = 0;
  let smokeCharges = 0;
  const acceptedLoadout = [];
  let seqNum = 1;
  let slotIdx = 0;
  const mobile = typeIds?.some(id => getUnitDefinition(id)?.variant === 'cavalry') ||
    !typeIds?.some(id => getUnitDefinition(id)?.modelKey === 'breach');

  for (const typeId of typeIds || []) {
    const def = getUnitDefinition(typeId);
    if (!def || def.faction !== faction) continue;
    if (def.variant==='supply' && (!(state.battlefieldVersion>=2) || state.campaign)) continue;
    if (spent + def.cost > budget) continue;

    spent += def.cost;
    acceptedLoadout.push(def.id);

    if (def.category === 'support') {
      if (def.supportKind === 'he') heCharges += def.charges || 2;
      else if (def.supportKind === 'smoke') smokeCharges += def.charges || 3;
    } else {
      const unit = createUnitInstance(state, faction, def, seqNum++, slotIdx++,mobile);
      state.units.push(unit);
    }
  }

  if (isAxle && faction==='orelia') {
    state.convoy = {delivered:0, lost:0};
    for (let number=1; number<=3; number++) {
      const truck = createUnitInstance(state, faction, fuelTruck, seqNum++, number);
      initTruck(truck,number);
      state.units.push(truck);
    }
  }
  if (isLaurelGate && faction === 'severia' && state.campaign?.chapter !== 4) {
    initLaurelGateDefenders(state);
    for (const u of state.units) {
      if (u.faction === 'severia') evaluateUnitCover(state, u);
    }
  }

  const fState = state.factions[faction];
  fState.budget = budget;
  fState.spentPoints = spent;
  fState.loadout = acceptedLoadout;
  fState.offmap = {
    he: heCharges,
    smoke: smokeCharges,
    heCooldown: 0,
    smokeCooldown: 0
  };
  if (!state.offmap) state.offmap = {};
  state.offmap[faction] = fState.offmap;
  state.support = state.offmap;

  const myUnits = state.units.filter((u) => u.faction === faction);
  let soldiersInitial = 0;
  let vehiclesInitial = 0;
  for (const u of myUnits) {
    if (u.isVehicle) vehiclesInitial += 1;
    else soldiersInitial += u.maxCount;
  }
  fState.stats.soldiersInitial = soldiersInitial;
  fState.stats.vehiclesInitial = vehiclesInitial;

  refreshOfficerAuras(state);
  refreshSpotting(state);
  return state;
}

// Version 3 saves made before bank defense recorded raw objective clicks.
// Keep their interpretation when replaying or continuing those campaigns.
function fordRules(opts) {
  if (mapId!=='siversk') return {};
  const legacy=opts.ruleset===RULESET_VERSION && opts.fordVersion===undefined;
  return {fordVersion:legacy || opts.fordVersion===1 ? 1 : 2};
}

// Earlier ruleset 3 tapes record the same F order with lower pressure against
// earthworks and predate drainage cuts. Preserve those rules when replaying or resuming a save.
function combatRules(opts) {
  return {
    ...(opts.recoveryVersion===1 ? {recoveryVersion:1} : {}),
    ...(mapId === 'siversk' && !opts.campaign && opts.siverskScoring === 2 ? {siverskScoring:2} : {}),
    ...([1,2,3,4,5,6,7].includes(opts.battlefieldVersion) ? {battlefieldVersion:opts.battlefieldVersion} : {}),
    ...(opts.coordinationVersion===1 ? {coordinationVersion:1} : {}),
    // Legacy fixtures may specify an earlier combat generation directly.
    wreckVersion: opts.wreckVersion ?? (opts.ruleset===RULESET_VERSION || opts.pairVersion===1 ||
      opts.supportVersion===1 || opts.scoutVersion===1 || opts.mortarVersion===1 ? 1 : 2),
    // A replay written before coordinated squad fire must keep its old
    // target choices, including on a resumed local campaign checkpoint.
    pairVersion: opts.pairVersion ?? (opts.ruleset===RULESET_VERSION || opts.supportVersion===1 ? 1 : 2),
    supportVersion: opts.supportVersion ?? (opts.ruleset===RULESET_VERSION || opts.scoutVersion===1 || opts.mortarVersion===1 ? 1 : 2),
    scoutVersion: opts.scoutVersion ?? (opts.ruleset===RULESET_VERSION || opts.mortarVersion===1 ? 1 : 2),
    ordnanceVersion: opts.ordnanceVersion ?? (opts.ruleset===RULESET_VERSION || opts.mortarVersion===1 ? 1 : 2),
    mortarVersion: opts.mortarVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    gunBlastVersion: opts.gunBlastVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    escortVersion: opts.escortVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    trafficVersion: opts.trafficVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    repairVersion: opts.repairVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    // Earlier tapes steer missiles to the exact live position every tick.
    missileVersion: opts.missileVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    combatVersion: opts.combatVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    garrisonVersion: opts.garrisonVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2),
    // Earlier tapes rejected a directed shot across smoke, even with a spotter.
    relayVersion: opts.relayVersion ?? (opts.ruleset===RULESET_VERSION ? 1 : 2)
  };
}

export function createGameState(opts = {}) {
  const {
    seed = 2026,
    playerFaction = 'orelia',
    budget = FORCE_BUDGET,
    oreliaLoadout = PRESET_LOADOUTS.orelia,
    severiaLoadout = PRESET_LOADOUTS.severia,
    autoStartBattle = false
  } = opts;

  const mapObjs = createInitialMapObjects();

  const state = {
    version: 1,
    ...fordRules(opts),
    ...combatRules(opts),
    ...(opts.movementVersion >= 2 ? { movementVersion: opts.movementVersion } : {}),
    mapId: isOrchard || isAxle || isLaurelGate ? mapId : 'map01',
    mapName,
    ...(isLaurelGate ? { breakthrough: createBreakthroughState(seed) } : {}),
    seed: seed >>> 0,
    rngState: (seed >>> 0) || 2026,
    tick: 0,
    timeSec: 0,
    timeRemainingSec: MAX_BATTLE_TICKS / SIM_TICK_RATE,
    maxTicks: MAX_BATTLE_TICKS,
    phase: 'deploy',
    done: false,
    winner: null,
    winReason: null,
    playerFaction,
    budget,
    nextEntityId: 1,
    scores: { orelia: 0, severia: 0 },
    offmap: {},
    support: {},
    stats: {
      oreliaCasualties: 0,
      severiaCasualties: 0,
      oreliaArmorLost: 0,
      severiaArmorLost: 0,
      explosions: 0
    },
    factions: {
      orelia: {
        id: 'orelia',
        name: 'Republic of Orelia',
        shortName: 'OTF',
        budget,
        spentPoints: 0,
        loadout: [],
        offmap: { he: 0, smoke: 0, heCooldown: 0, smokeCooldown: 0 },
        score: 0,
        tickets: isLaurelGate ? LAUREL_GATE_TICKETS.orelia : START_TICKETS,
        vlsHeld: 0,
        tactics: createFactionTactics(),
        avgMorale: 80,
        routed: false,
        stats: {
          soldiersInitial: 0,
          soldiersLost: 0,
          vehiclesInitial: 0,
          vehiclesLost: 0,
          killsInfantry: 0,
          killsVehicles: 0,
          shotsFired: 0,
          explosionsCaused: 0
        }
      },
      severia: {
        id: 'severia',
        name: 'Severian Federation',
        shortName: 'SGA',
        budget,
        spentPoints: 0,
        loadout: [],
        offmap: { he: 0, smoke: 0, heCooldown: 0, smokeCooldown: 0 },
        score: isLaurelGate ? mapObjs.vls.filter(v => v.owner === 'severia').reduce((a, v) => a + v.points, 0) : 0,
        tickets: isLaurelGate ? LAUREL_GATE_TICKETS.severia : START_TICKETS,
        vlsHeld: isLaurelGate ? mapObjs.vls.filter(v => v.owner === 'severia').length : 0,
        tactics: createFactionTactics(),
        avgMorale: 78,
        routed: false,
        stats: {
          soldiersInitial: 0,
          soldiersLost: 0,
          vehiclesInitial: 0,
          vehiclesLost: 0,
          killsInfantry: 0,
          killsVehicles: 0,
          shotsFired: 0,
          explosionsCaused: 0
        }
      }
    },
    vls: mapObjs.vls,
    buildings: mapObjs.buildings,
    fieldPosts: mapObjs.fieldPosts,
    forests: mapObjs.forests,
    props: mapObjs.props,
    units: [],
    projectiles: [],
    pendingStrikes: [],
    smokes: [],
    craters: [],
    events: []
  };

  if (isLaurelGate && state.battlefieldVersion>=5 && opts.campaign?.chapter!==4) fractureGateBunkers(state.buildings);
  if (opts.campaign) prepareCampaign(state, opts.campaign, mapId, SIM_TICK_RATE);
  applyLoadoutToFaction(state, 'orelia', oreliaLoadout, budget);
  if (opts.campaign?.roster) {
    const units = state.units.filter(u => !u.isConvoy);
    if (units.length !== opts.campaign.roster.length) throw new Error('Incomplete campaign roster.');
    units.forEach((u,index) => {
      applyVeteran(u,opts.campaign.roster[index]);
      redistribute(u);
      updateOperator(state,u,SIM_TICK_RATE);
    });
    state.factions.orelia.stats.soldiersInitial = units.reduce((n,u) => n + (u.isVehicle ? 0 : u.aliveCount),0);
  }
  applyLoadoutToFaction(state, 'severia', severiaLoadout, budget);
  applyReserveLosses(state, opts.campaign);

  if (autoStartBattle) {
    state.phase = 'battle';
  }

  warmPathingCaches();
  return state;
}

// The map is static except for collapsed buildings. Sample terrain once and
// keep a separate building mask so demolition opens routes immediately.
const CELL = 6;
const footbridge = isLaurelGate && CROSSINGS.find(c => c.footOnly);
const HALF_X = Math.floor((MAP_BOUNDS.maxX - 6) / CELL);
const HALF_Z = Math.floor((MAP_BOUNDS.maxZ - 6) / CELL);
const COLS = HALF_X * 2 + 1;
const ROWS = HALF_Z * 2 + 1;
const NODE_COUNT = COLS * ROWS;
const nodeX = new Float32Array(NODE_COUNT);
const nodeZ = new Float32Array(NODE_COUNT);
for (let i = 0; i < NODE_COUNT; i++) {
  nodeX[i] = (i % COLS - HALF_X) * CELL;
  nodeZ[i] = (Math.floor(i / COLS) - HALF_Z) * CELL;
}
const gridX = i => nodeX[i];
const gridZ = i => nodeZ[i];
const terrainGrid = new Array(NODE_COUNT);
const buildingMasks = new Map();
const wheelClearance = new Uint8Array(COLS * ROWS * 4);
// Reusable zero-allocation A* scratch buffers & primitive parallel-array binary heap
const astarDist = new Float64Array(NODE_COUNT);
const astarPrev = new Int32Array(NODE_COUNT);
const astarStamp = new Uint32Array(NODE_COUNT);
const astarClosed = new Uint32Array(NODE_COUNT);
let astarRunId = 0;
let heapNodes = new Int32Array(4096);
let heapPrios = new Float64Array(4096);
const footbridgeCache = new Map();
const LG_MOB_SHIFT = { infantry: 0, wheeled: 2, tracked: 4, amphibious: 6 };
const lgTraversableFns = new Map();
let pathingWarmed = false;

function getLgTraversable(mobility) {
  let fn = lgTraversableFns.get(mobility);
  if (fn) return fn;
  const canFord = mobility === 'infantry' || mobility === 'amphibious';
  const wheeled = mobility === 'wheeled';
  const vehicle = mobility !== 'infantry';
  const shift = LG_MOB_SHIFT[mobility] ?? 0;
  getTraversabilityMask();
  fn = function lgTraversable(x, z) {
    const hint = traversabilityHint(x, z, shift);
    if (hint !== 2) return hint === 1;
    if (!canTraverseRiver(x, z, canFord, mobility)) return false;
    const t = getTerrainTypeAt(x, z);
    if (getSpeedMultiplierAt(x, z, mobility) <= 0) return false;
    if (t === 'cliff' && getSlopeAt(x, z) > 0.72) return false;
    if (vehicle && (getTerrainTypeAt(x - .65, z) === 'cliff' || getTerrainTypeAt(x + .65, z) === 'cliff' ||
        getTerrainTypeAt(x, z - .65) === 'cliff' || getTerrainTypeAt(x, z + .65) === 'cliff')) return false;
    if (!vehicle && (getSlopeAt(x - 1.5, z) > 0.72 || getSlopeAt(x + 1.5, z) > 0.72 ||
        getSlopeAt(x, z - 1.5) > 0.72 || getSlopeAt(x, z + 1.5) > 0.72)) return false;
    if (!wheeled) return true;
    return t !== 'forest' &&
      getTerrainTypeAt(x - 1, z) !== 'forest' && getTerrainTypeAt(x + 1, z) !== 'forest' &&
      getTerrainTypeAt(x, z - 1) !== 'forest' && getTerrainTypeAt(x, z + 1) !== 'forest';
  };
  lgTraversableFns.set(mobility, fn);
  return fn;
}

function warmPathingCaches() {
  if (pathingWarmed) return;
  pathingWarmed = true;
  getBuildingMask(3);
  getBuildingMask(4.6);
  if (isLaurelGate) {
    getTraversabilityMask();
    for (const mob of ['infantry', 'wheeled', 'tracked', 'amphibious']) {
      const trav = getLgTraversable(mob);
      const grid = getLgPassableGrid(mob, trav);
      const nodes = grid.nodes, edges = grid.edges;
      // Pre-populate static terrain edge clearances for passable neighbor pairs
      // so neither Tick-2 AI orders nor live hover previews stall lazily probing edges.
      for (let i = 0; i < NODE_COUNT; i++) {
        if (!nodes[i]) continue;
        const col = i % COLS;
        if (col + 1 < COLS && nodes[i + 1]) lgEdgeClear(edges, i, i + 1, trav);
        const south = i + COLS;
        if (south < NODE_COUNT) {
          if (col > 0 && nodes[south - 1]) lgEdgeClear(edges, i, south - 1, trav);
          if (nodes[south]) lgEdgeClear(edges, i, south, trav);
          if (col + 1 < COLS && nodes[south + 1]) lgEdgeClear(edges, i, south + 1, trav);
        }
      }
    }
  }
}

function getBuildingMask(pad) {
  if (buildingMasks.has(pad)) return buildingMasks.get(pad);
  const mask = new Uint32Array(NODE_COUNT);
  for (let i = 0; i < NODE_COUNT; i++) {
    const x = gridX(i), z = gridZ(i);
    terrainGrid[i] ??= getTerrainTypeAt(x, z);
    for (let j = 0; j < INITIAL_BUILDINGS.length; j++) {
      const b = INITIAL_BUILDINGS[j];
      if (Math.abs(x - b.x) < 45 && Math.abs(z - b.z) < 45 && isInsideBuilding(b, x, z, pad)) {
        mask[i] |= 1 << j;
      }
    }
  }
  buildingMasks.set(pad, mask);
  return mask;
}

// Leave clearance for the formation along both banks and at the ramps.
function canTraverseRiver(x, z, canFord, mobility = 'infantry') {
  if (isAxle) return true;
  if (isLaurelGate) {
    const zone = riverZoneHint(x, z);
    if (zone !== 2) return zone === 1;
    const c = getCrossingAt(x, z);
    if (c) {
      const across = Math.abs(-(x - c.x) * c.sin + (z - c.z) * c.cos);
      const maxAcross = Math.max(1.2, c.halfWidth - (c.footOnly ? 0.6 : 1.6));
      if (across > maxAcross) return false;
      if (c.kind === 'bridge') return true;
      if (c.footOnly) return mobility === 'infantry';
      return canFord;
    }
    return riverMargin(x, z) > 1.5;
  }
  if (!isOrchard && z > PONTOON_BOUNDS.minZ - 3 && z < PONTOON_BOUNDS.maxZ + 3 &&
      Math.abs(x - PONTOON_BOUNDS.centerX) < 11) return Math.abs(x - PONTOON_BOUNDS.centerX) <= 4;
  if (!isOrchard && Math.abs(z) < 49 && Math.abs(x) < 14) return Math.abs(x) <= 7;
  if (!isOrchard && Math.abs(z) < 47 && Math.abs(x - FORD_BOUNDS.centerX) < 14) {
    return canFord && Math.abs(x - FORD_BOUNDS.centerX) <= 7;
  }
  return Math.abs(z - getRiverZCenter(x)) > getRiverHalfWidth(x) + 1.5;
}

// Prefer graded roads and cuts over walking straight up bare rock. Scale
// travel time by the fastest surface so a straight-line A* heuristic remains
// admissible. Steep ground is a cost, not an artificial barrier.
function lgTravelCost(x, z, mobility) {
  const speed = getSpeedMultiplierAt(x, z, mobility);
  if (speed <= 0) return Infinity;
  const best = getTerrainSpeedMultiplier('asphalt', mobility);
  const grade = Math.max(0, getSlopeAt(x, z) - .25);
  return best / speed * (1 + 15 * grade * grade);
}

const lgPassableCache = new Map();
function getLgPassableGrid(mobility, traversable) {
  if (lgPassableCache.has(mobility)) return lgPassableCache.get(mobility);
  // Cache terrain only. Destructible buildings still use the live mask.
  const nodes = new Uint8Array(NODE_COUNT);
  const costs = new Float32Array(NODE_COUNT);
  for (let i = 0; i < NODE_COUNT; i++) {
    const x = gridX(i), z = gridZ(i);
    nodes[i] = +traversable(x, z);
    if (nodes[i]) costs[i] = lgTravelCost(x, z, mobility);
  }
  const grid = { nodes, costs, edges: new Uint8Array(NODE_COUNT * 4) };
  lgPassableCache.set(mobility, grid);
  return grid;
}

// A 2 m cliff strip can separate two legal 6 m cells. Cache each undirected
// edge once, using the four forward offsets (E, SW, S, SE) from the lower ID.
function lgEdgeClear(edges, i, next, traversable) {
  const a = Math.min(i, next), b = Math.max(i, next);
  const delta = b - a;
  const key = a * 4 + (delta === 1 ? 0 : delta - COLS + 2);
  if (!edges[key]) {
    const x = gridX(a), z = gridZ(a);
    const dx = (gridX(b) - x) / CELL, dz = (gridZ(b) - z) / CELL;
    edges[key] = 1;
    for (let k = 1; k < CELL; k++) {
      if (!traversable(x + dx * k, z + dz * k)) {
        edges[key] = 2;
        break;
      }
    }
  }
  return edges[key] === 1;
}

// A* with a stable neighbor order. Only needed when a direct order would
// cross water, a solid building or terrain impassable for this vehicle.
function clearTow(state,hull,end) {
  return routeAroundObstacles(state,hull,hull,end,null,true);
}

function routeAroundObstacles(state, unit, start, goal, buildingId, directOnly=false) {
  const pad = unit.isVehicle ? 4.6 : 3;
  const mobility = normalizeMobilityType(unit);
  const canFord = mobility === 'infantry' || mobility === 'amphibious';
  const wheeled = mobility === 'wheeled';
  const vehicle = unit.isVehicle;
  let blocked = 0;
  const solids = state.buildings.filter((b, i) => {
    if (b.passable || b.id === buildingId || b.state === 'rubbled') return false;
    blocked |= 1 << i;
    return true;
  });

  const traversable = isLaurelGate ? getLgTraversable(mobility) : function traversable(x, z) {
    if (!canTraverseRiver(x, z, canFord, mobility)) return false;
    if (!wheeled) return true;
    // The ridge road cuts through woodland. Sample the shoulders too, so a
    // wheel does not snag the treeline as the vehicle rounds a waypoint.
    return getTerrainTypeAt(x, z) !== 'forest' &&
      getTerrainTypeAt(x - 1, z) !== 'forest' && getTerrainTypeAt(x + 1, z) !== 'forest' &&
      getTerrainTypeAt(x, z - 1) !== 'forest' && getTerrainTypeAt(x, z + 1) !== 'forest';
  };

  function clear(a, b) {
    const minX = a.x < b.x ? a.x : b.x;
    const maxX = a.x > b.x ? a.x : b.x;
    const minZ = a.z < b.z ? a.z : b.z;
    const maxZ = a.z > b.z ? a.z : b.z;
    for (let s = 0; s < solids.length; s++) {
      const wall = solids[s];
      const reach = (wall.width + wall.depth) * 0.5 + pad;
      if (wall.x + reach < minX || wall.x - reach > maxX || wall.z + reach < minZ || wall.z - reach > maxZ) continue;
      if (segmentIntersectsBox2D(a.x, a.z, b.x, b.z, wall, pad)) return false;
    }
    const dx = b.x - a.x, dz = b.z - a.z;
    const n = Math.ceil(Math.hypot(dx, dz) / (isLaurelGate ? .5 : 2));
    if (n <= 0) return true;
    // Coarse-to-fine probe: mathematically identical boolean result (bit-exact coordinates
    // dx * j / n), while chords crossing rivers/cliffs/forests fail in a handful of O(1) checks.
    if (n >= 16) {
      for (let j = 16; j <= n; j += 16) {
        if (!traversable(a.x + dx * j / n, a.z + dz * j / n)) return false;
      }
    }
    if (n >= 4) {
      for (let j = 4; j <= n; j += 4) {
        if ((j & 15) === 0) continue;
        if (!traversable(a.x + dx * j / n, a.z + dz * j / n)) return false;
      }
    }
    for (let j = 1; j <= n; j++) {
      if (n >= 4 && (j & 3) === 0) continue;
      if (!traversable(a.x + dx * j / n, a.z + dz * j / n)) return false;
    }
    return true;
  }

  if (directOnly) return clear(start,goal);
  const covered=trenchTraverse(state,unit,start,goal,clear);
  if (covered) return covered;
  // Flat moves retain the fast direct route. On a significant climb or
  // descent compare travel costs even if a straight line is technically legal.
  const gradeRoute = isLaurelGate && Math.abs(getElevationAt(start.x, start.z,state) - getElevationAt(goal.x, goal.z,state)) > 6;
  if (!gradeRoute && clear(start, goal)) return [goal];
  const mask = getBuildingMask(pad);
  const lgGrid = isLaurelGate ? getLgPassableGrid(mobility, traversable) : null;
  function wheelCanPass(x, z) {
    // Grid nodes and edge midpoints share a half-cell lattice.
    const key = (z / (CELL / 2) + HALF_Z * 2) * COLS * 2 + x / (CELL / 2) + HALF_X * 2;
    if (!wheelClearance[key]) wheelClearance[key] = traversable(x, z) ? 1 : 2;
    return wheelClearance[key] === 1;
  }
  function passable(i) {
    if ((mask[i] & blocked) !== 0) return false;
    if (isLaurelGate) return lgGrid.nodes[i] === 1;
    const terr = terrainGrid[i];
    if (terr === 'water' || (terr === 'forest' && mobility === 'wheeled')) return false;
    if (wheeled) return wheelCanPass(gridX(i), gridZ(i));
    return Math.abs(gridZ(i)) > 55 || traversable(gridX(i), gridZ(i));
  }

  // A unit stopped on a narrow shoulder can be closer to a node on the
  // opposite side of a cliff. Test the actual approach, allowing it to move
  // out of the softer steering margin without crossing impassable terrain.
  function canJoinGrid(x, z) {
    const dx = x - start.x, dz = z - start.z;
    const n = Math.ceil(Math.hypot(dx, dz) / .5);
    for (let k = 1; k < n; k++) {
      if (getSpeedMultiplierAt(start.x + dx * k / n, start.z + dz * k / n, mobility) <= 0) return false;
    }
    return true;
  }

  function nearest(p) {
    const cx = Math.round(p.x / CELL) + HALF_X;
    const cz = Math.round(p.z / CELL) + HALF_Z;
    let best = -1, bestDist = Infinity;
    const joining = isLaurelGate && p === start;
    const rings = joining ? 4 : Math.max(COLS, ROWS);
    for (let r = 0; r < rings; r++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(COLS - 1, cx + r); x++) {
        for (let z = Math.max(0, cz - r); z <= Math.min(ROWS - 1, cz + r); z++) {
          if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue;
          const i = z * COLS + x;
          const d = (p.x - gridX(i)) ** 2 + (p.z - gridZ(i)) ** 2;
          if (d < bestDist && passable(i) && (!joining || canJoinGrid(gridX(i), gridZ(i)))) {
            best = i;
            bestDist = d;
          }
        }
      }
      if (bestDist < ((r + 0.5) * CELL) ** 2) break;
    }
    return best;
  }

  // A 4.5 m diagonal footbridge cannot be represented by a connected chain
  // of 6 m cells. Give infantry a bidirectional edge via the actual landings.
  // A* still compares the cost of walking there with the ford and road bridge.
  const deck = mobility === 'infantry' && footbridge;
  const cellPoint = i => ({ x: gridX(i), z: gridZ(i) });
  const length = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  let a = -1, b = -1, span = false, crossingCost = 0;
  if (deck) {
    let fb = footbridgeCache.get(blocked);
    if (!fb) {
      const fa = nearest(deck.entryA);
      const fbNode = nearest(deck.entryB);
      const fSpan = fa >= 0 && fbNode >= 0 && clear(cellPoint(fa), deck.entryA) &&
        clear(deck.entryA, deck.entryB) && clear(deck.entryB, cellPoint(fbNode));
      const fCost = fSpan ? (length(cellPoint(fa), deck.entryA) +
        length(deck.entryA, deck.entryB) + length(deck.entryB, cellPoint(fbNode))) : 0;
      fb = { a: fa, b: fbNode, span: fSpan, crossingCost: fCost };
      footbridgeCache.set(blocked, fb);
    }
    a = fb.a;
    b = fb.b;
    span = fb.span;
    crossingCost = fb.crossingCost;
  }
  // A stop or new order on the deck must join the bank facing the rest of
  // the route, never an isolated cell in the middle of the river.
  function landing(p, other) {
    if (!span || getCrossingAt(p.x, p.z) !== deck) return null;
    return length(other, deck.entryA) < length(other, deck.entryB) ? deck.entryA : deck.entryB;
  }
  const from = landing(start, goal), to = landing(goal, start);
  const first = nearest(from || start), last = nearest(to || goal);
  if (first < 0 || last < 0) return gradeRoute && clear(start, goal) ? [goal] : [];

  astarRunId = (astarRunId + 1) >>> 0;
  if (astarRunId === 0) {
    astarStamp.fill(0);
    astarClosed.fill(0);
    astarRunId = 1;
  }
  const runId = astarRunId;
  let heapLen = 0;
  const endX = gridX(last), endZ = gridZ(last);

  function enqueue(i, cost, parent) {
    if (astarStamp[i] === runId && cost >= astarDist[i]) return;
    astarStamp[i] = runId;
    astarDist[i] = cost;
    astarPrev[i] = parent;
    const priority = cost + Math.hypot(nodeX[i] - endX, nodeZ[i] - endZ);
    if (heapLen === heapNodes.length) {
      const nextN = new Int32Array(heapNodes.length * 2);
      const nextP = new Float64Array(heapPrios.length * 2);
      nextN.set(heapNodes);
      nextP.set(heapPrios);
      heapNodes = nextN;
      heapPrios = nextP;
    }
    let k = heapLen++;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapPrios[p] <= priority) break;
      heapNodes[k] = heapNodes[p];
      heapPrios[k] = heapPrios[p];
      k = p;
    }
    heapNodes[k] = i;
    heapPrios[k] = priority;
  }

  function dequeue() {
    const i = heapNodes[0];
    heapLen--;
    if (heapLen > 0) {
      const tailNode = heapNodes[heapLen];
      const tailPrio = heapPrios[heapLen];
      let k = 0;
      while (true) {
        let child = k * 2 + 1;
        if (child >= heapLen) break;
        if (child + 1 < heapLen && heapPrios[child + 1] < heapPrios[child]) child++;
        if (tailPrio <= heapPrios[child]) break;
        heapNodes[k] = heapNodes[child];
        heapPrios[k] = heapPrios[child];
        k = child;
      }
      heapNodes[k] = tailNode;
      heapPrios[k] = tailPrio;
    }
    return i;
  }

  const lgNodes = lgGrid ? lgGrid.nodes : null;
  const lgCosts = lgGrid ? lgGrid.costs : null;
  const lgEdges = lgGrid ? lgGrid.edges : null;
  enqueue(first, 0, -1);
  while (heapLen > 0) {
    const i = dequeue();
    if (astarClosed[i] === runId) continue;
    astarClosed[i] = runId;
    if (i === last) break;
    const curDist = astarDist[i];
    if (span && (i === a || i === b)) {
      enqueue(i === a ? b : a, curDist + crossingCost, i);
    }
    const iCol = i % COLS;
    if (lgNodes) {
      const pN = i >= COLS && (mask[i - COLS] & blocked) === 0 && lgNodes[i - COLS] === 1;
      const pS = i + COLS < NODE_COUNT && (mask[i + COLS] & blocked) === 0 && lgNodes[i + COLS] === 1;
      const pW = iCol > 0 && (mask[i - 1] & blocked) === 0 && lgNodes[i - 1] === 1;
      const pE = iCol + 1 < COLS && (mask[i + 1] & blocked) === 0 && lgNodes[i + 1] === 1;
      const curCost = gradeRoute ? lgCosts[i] : 0;
      for (let dz = -1; dz <= 1; dz++) {
        const rowBase = i + dz * COLS;
        if (dz === -1 && i < COLS) continue;
        if (dz === 1 && rowBase >= NODE_COUNT) continue;
        const pVert = dz === -1 ? pN : dz === 1 ? pS : true;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          if (dx === -1 && iCol === 0) continue;
          if (dx === 1 && iCol + 1 >= COLS) continue;
          const next = rowBase + dx;
          if (astarClosed[next] === runId) continue;
          if (dx && dz) {
            if (!pVert || !(dx === -1 ? pW : pE)) continue;
            if ((mask[next] & blocked) !== 0 || lgNodes[next] !== 1) continue;
          } else if (dx === 0) {
            if (!pVert) continue;
          } else {
            if (!(dx === -1 ? pW : pE)) continue;
          }
          const aId = i < next ? i : next;
          const delta = i < next ? next - i : i - next;
          const eKey = aId * 4 + (delta === 1 ? 0 : delta - COLS + 2);
          const eState = lgEdges[eKey];
          if (eState === 2 || (eState === 0 && !lgEdgeClear(lgEdges, i, next, traversable))) continue;
          const weight = gradeRoute ? (curCost + lgCosts[next]) * 0.5 : 1;
          enqueue(next, curDist + CELL * (dx && dz ? Math.SQRT2 : 1) * weight, i);
        }
      }
    } else {
      for (let dz = -1; dz <= 1; dz++) {
        const rowBase = i + dz * COLS;
        for (let dx = -1; dx <= 1; dx++) {
          const nextCol = iCol + dx;
          if (nextCol < 0 || nextCol >= COLS) continue;
          const next = rowBase + dx;
          if (next < 0 || next >= NODE_COUNT) continue;
          if (astarClosed[next] === runId || !passable(next)) continue;
          // Do not squeeze diagonally through a blocked corner.
          if (dx && dz && (!passable(i + dx) || !passable(rowBase))) continue;
          if (wheeled && !wheelCanPass((nodeX[i] + nodeX[next]) * 0.5, (nodeZ[i] + nodeZ[next]) * 0.5)) continue;
          enqueue(next, curDist + CELL * (dx && dz ? Math.SQRT2 : 1), i);
        }
      }
    }
  }
  if (astarClosed[last] !== runId) return gradeRoute && clear(start, goal) ? [goal] : [];
  const path = [];
  if (to) path.push(to);
  for (let i = last; i !== -1; i = astarPrev[i]) {
    path.push(cellPoint(i));
    if (span && i === b && astarPrev[i] === a) path.push(deck.entryB, deck.entryA);
    if (span && i === a && astarPrev[i] === b) path.push(deck.entryA, deck.entryB);
  }
  if (from) path.push(from);
  path.reverse();
  // Retain exact legal click coordinates. Orders inside walls or dense woods
  // terminate at the closest accessible cell instead of pushing indefinitely.
  if (clear(path.at(-1), goal)) path.push(goal);
  // Smoothing must respect the same costs or the final line-of-sight
  // shortcut will silently discard the switchback chosen by A*.
  const bestAsphalt = gradeRoute ? getTerrainSpeedMultiplier('asphalt', mobility) : 1;
  function travelCost(a, b, limit = Infinity) {
    const len = length(a, b);
    const n = Math.ceil(len / 2);
    if (!n) return 0;
    const scale = len / n;
    const maxSum = limit < Infinity ? limit / scale : Infinity;
    let cost = 0;
    for (let k = 0; k < n; k++) {
      const t = (k + .5) / n;
      const sx = a.x + (b.x - a.x) * t;
      const sz = a.z + (b.z - a.z) * t;
      const speed = getSpeedMultiplierAt(sx, sz, mobility);
      if (speed <= 0) return Infinity;
      const grade = Math.max(0, getSlopeAt(sx, sz) - .25);
      cost += bestAsphalt / speed * (1 + 15 * grade * grade);
      if (cost > maxSum) return Infinity;
    }
    return cost * scale;
  }
  const prefixCost = [0];
  if (gradeRoute) {
    for (let i = 0; i < path.length; i++) {
      prefixCost.push(prefixCost[i] + travelCost(i ? path[i - 1] : start, path[i]));
    }
  }
  const corners = [];
  let anchor = start;
  for (let i = 0; i < path.length;) {
    let j = path.length - 1;
    while (j > i && (!clear(anchor, path[j]) ||
      (gradeRoute && travelCost(anchor, path[j], (prefixCost[j + 1] - prefixCost[i]) * 1.02) > (prefixCost[j + 1] - prefixCost[i]) * 1.02))) j--;
    anchor = path[j];
    corners.push(anchor);
    i = j + 1;
  }
  return corners;
}

function buildTacticalWaypoints(state, unit, destX, destZ, orderType, facingYaw, buildingId = null, start = unit) {
  // Queued orders after a garrison start at the same exit as ungarrisonUnit.
  // Planning from the building centre can place the first waypoint across
  // an impassable wall.
  if (start.buildingId) {
    const previousBuilding = state.buildings.find(b => b.id === start.buildingId);
    if (previousBuilding) start = pushOutOfBuilding(previousBuilding, start.x, start.z, 3.25);
  }
  const goal = clampToMap(destX, destZ, 6);
  if (isLaurelGate) {
    if (isWaterAt(goal.x, goal.z) || getSpeedMultiplierAt(goal.x, goal.z, unit) <= 0) {
      const r = getRiverSample(goal.x, goal.z);
      if (r && r.dist <= r.halfWidth + 4) {
        const push = clampToMap(r.cx + r.nx * (r.halfWidth + 10), r.cz + r.nz * (r.halfWidth + 10), 8);
        goal.x = push.x;
        goal.z = push.z;
      }
    }
  } else if (isWaterAt(goal.x, goal.z) || isOnFord(goal.x, goal.z)) {
    const canFord = !unit.isVehicle || unit.mobility === 'amphibious';
    if (Math.abs(goal.x) < 55) goal.x = Math.max(-6, Math.min(6, goal.x));
    else if (Math.abs(goal.x - PONTOON_BOUNDS.centerX) < 39) {
      goal.x = Math.max(PONTOON_BOUNDS.minX + 3, Math.min(PONTOON_BOUNDS.maxX - 3, goal.x));
    } else if (canFord && Math.abs(goal.x - FORD_BOUNDS.centerX) < 65) {
      goal.x = Math.max(FORD_BOUNDS.minX + 4, Math.min(FORD_BOUNDS.maxX - 4, goal.x));
    } else {
      const side = Math.sign(start.z - getRiverZCenter(start.x)) || 1;
      goal.z = getRiverZCenter(goal.x) + side * (getRiverHalfWidth(goal.x) + 12);
    }
  }
  const route = routeAroundObstacles(state, unit, start, goal, buildingId);
  const yaw = Number.isFinite(facingYaw) ? normalizeAngle(facingYaw)
    : Math.atan2(goal.x - start.x, goal.z - start.z) + (orderType === 'REVERSE' ? Math.PI : 0);
  return route.map(({ x, z }, index) => {
    const final = index === route.length - 1;
    return { x, z, orderType, facingYaw: final ? normalizeAngle(yaw) : null, buildingId: final ? buildingId : null };
  });
}

// Chapter 05 reverses the Laurel Gate deployment edges. Both factions
// use the same direction for an ordered withdrawal and a forced exit.
function towardHome(state,u,meters,origin=u) {
  const sign=u.faction==='orelia' ? 1 : -1;
  return isLaurelGate
    ? {x:origin.x+meters*sign*(state.campaign?.chapter===4 ? 1 : -1),z:origin.z}
    : {x:origin.x,z:origin.z+meters*sign};
}

function withdrawalExit(state,u,b) {
  if (!b || b.passable) return null;
  const goal=towardHome(state,u,55);
  const c=Math.cos(b.rotY||0),s=Math.sin(b.rotY||0);
  const w=b.width/2+3.25,d=b.depth/2+3.25;
  let best=null,score=Infinity;
  // Prefer the home-facing wall. Separate the teams along it if possible.
  for (const side of [-1,1]) for (const offset of [0,-1,1]) {
    for (const [dx,dz] of [[side*w,offset*Math.min(5,d-4)],[offset*Math.min(5,w-4),side*d]]) {
      const x=b.x+dx*c-dz*s,z=b.z+dx*s+dz*c;
      const cost=dist2D(x,z,goal.x,goal.z);
      if (cost>=score || Math.abs(x)>MAP_BOUNDS.maxX-5 || Math.abs(z)>MAP_BOUNDS.maxZ-5 ||
          !getSpeedMultiplierAt(x,z,u) || state.buildings.some(other=>
            other!==b && !other.passable && other.state!=='rubbled' && isInsideBuilding(other,x,z,2))) continue;
      const occupied=state.units.some(other=>other!==u && other.alive && other.faction===u.faction &&
        !other.carrierId && !other.garrisonBuildingId && dist2D(x,z,other.x,other.z)<3);
      const rank=cost+(occupied?60:0);
      if (rank<score) { best={x,z}; score=rank; }
    }
  }
  return best;
}

function ungarrisonUnit(state, unit, exit) {
  if (!unit.garrisonBuildingId) return;
  const b = garrisonSite(state,unit.garrisonBuildingId);
  if (b) {
    b.garrisonIds = b.garrisonIds.filter((id) => id !== unit.id);
    if (b.kind!=='fob') {
      const pushed = exit || pushOutOfBuilding(b, unit.x, unit.z, 3.25);
      unit.x = pushed.x;
      unit.z = pushed.z;
    }
  }
  if (unit.garrisonPanicTicks) delete unit.garrisonPanicTicks;
  unit.garrisonBuildingId = unit.garrisonedBuildingId = null;
  unit.windowYaw = null;
  unit.windowPorts = null;
  unit.y = getElevationAt(unit.x, unit.z,state);
}

function rejectOrder(state, unit, reason, targetUnitId = null, buildingId = null, details = {}) {
  state.events.push({ type: 'ORDER_REJECTED', faction: unit.faction, unitId: unit.id, reason, targetUnitId, buildingId, ...details });
}

function activateLeg(unit, order, targetUnitId) {
  unit.fireOrder = null;
  unit.assaultTicks = 0;
  if (unit.autoDeploy) unit.autoDeploy=false;
  unit.order = order;
  unit.targetUnitId = targetUnitId;
  if (targetUnitId || order === 'ATTACK_MOVE' || order === 'ASSAULT') unit.holdFire = false;
}

// A lost target or refused entry ends this leg early. Replan the following
// order from the actual stop, not from the far side of a wall or river.
function skipLeg(state, unit) {
  unit.assaultTicks = 0;
  const end = unit.waypoints.findIndex(w => w.facingYaw !== null);
  unit.waypoints.splice(0, end < 0 ? unit.waypoints.length : end + 1);
  unit.order = 'IDLE';
  unit.targetUnitId = null;
  if (!unit.waypoints.length) return;
  const last = unit.waypoints.findIndex(w => w.facingYaw !== null);
  const goal = unit.waypoints[last];
  if (!goal) return;
  const route = buildTacticalWaypoints(state, unit, goal.x, goal.z, goal.orderType, goal.facingYaw, goal.buildingId);
  if (route.length) {
    route[0].activate = unit.waypoints[0].activate;
    if (goal.vehicleId) for (const wp of route) wp.vehicleId=goal.vehicleId;
    if (goal.contactId) for (const wp of route) wp.contactId=goal.contactId;
  }
  unit.waypoints.splice(0, last + 1, ...route);
}

// A nearby pair can be given a single Ride order. Loading itself happens at
// the hull, over a series of ticks, even when the pair starts inside this radius.
export const BOARD_RANGE = 18;
const FIRST_RIDER_TICKS = Math.round(.35 * SIM_TICK_RATE);
const PAIR_INTERVAL = Math.round(.43 * SIM_TICK_RATE);

function hullDistance(team, car) {
  const dx = team.x - car.x, dz = team.z - car.z;
  const c = Math.cos(car.hullYaw), s = Math.sin(car.hullYaw);
  const light = car.variant === 'cavalry';
  // Distance outside the oriented hull, ignoring barrels and stowage.
  const side = Math.max(0, Math.abs(dx*c - dz*s) - (light ? 1 : 1.45));
  const end = Math.max(0, Math.abs(dx*s + dz*c) - (light ? 2.35 : 3.25));
  return Math.hypot(side, end);
}

// A soldier already beside the vehicle should use the nearest edge instead
// of running across the hull to join a file on the other side.
function nearestEntry(rider, car) {
  const dx = rider.worldX-car.x, dz = rider.worldZ-car.z;
  const c = Math.cos(car.hullYaw), s = Math.sin(car.hullYaw);
  const light = car.variant==='cavalry';
  const width = light ? 1.4 : 1.95, length = light ? 3 : 4.15;
  const side = Math.max(-width,Math.min(width,dx*c-dz*s));
  const end = Math.max(-length,Math.min(length,dx*s+dz*c));
  const x = car.x+side*c+end*s, z = car.z-side*s+end*c;
  return {x,z,gap:Math.hypot(x-rider.worldX,z-rider.worldZ)};
}

// Smoke blocks fire but doesn't stop infantry from reaching a friendly hull.
function clearRamp(state, team, car) {
  return !isWaterAt((team.x+car.x)/2,(team.z+car.z)/2) &&
    !state.buildings.some(b => !b.passable && b.state !== 'rubbled' &&
      segmentIntersectsBox2D(team.x, team.z, car.x, car.z, b, 0));
}

// At the guardrail fold the two lanes in opposite directions along the deck.
function deckSlot(deck, x, z, lane) {
  const {cos=0, sin=1} = deck;
  const across = isLaurelGate ? (z-deck.z)*cos - (x-deck.x)*sin : deck.centerX-x;
  const limit = (isLaurelGate ? deck.halfWidth : (deck.maxX-deck.minX)/2) - .65;
  const excess = across - Math.max(-limit,Math.min(limit,across));
  const along = Math.abs(excess)*lane;
  return {x:x+sin*excess+cos*along, z:z-cos*excess+sin*along};
}

// Close up two abreast. Keep the same neighbours throughout the approach,
// even as the carrier turns. Only hide riders who have reached the hull.
function formBoardingFile(state, team) {
  const car = resolveUnit(state, team.boardTargetId);
  if (!car || hullDistance(team, car) > 14 || !clearRamp(state, team, car)) {
    team.boardFile = null;
    for (const s of team.soldiers) s.embarking = false;
    return false;
  }
  const yaw = Math.atan2(car.x - team.x, car.z - team.z);
  // Aim at the outer edge of the model, including rear stowage. The
  // rendered hull is slightly larger than the footprint used to stop the squad.
  const light = car.variant === 'cavalry', angle = yaw - car.hullYaw;
  const edge = Math.min((light ? 1.4 : 1.95) / Math.abs(Math.sin(angle)),
    (light ? 3 : 4.15) / Math.abs(Math.cos(angle)));
  const distance = Math.hypot(car.x-team.x, car.z-team.z);
  const entry = Math.min(0, distance - edge);
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const deck = getCrossingAt(team.x,team.z);
  const progress = (team.boardTicks - FIRST_RIDER_TICKS) / PAIR_INTERVAL;
  if (!team.boardFile) {
    team.boardFile = team.soldiers.filter(s=>s.alive)
      .map(s=>({index:s.index,gap:nearestEntry(s,car).gap})).sort((a,b)=>a.gap-b.gap).map(p=>p.index);
  }
  const file = team.boardFile.map(i=>team.soldiers[i]).filter(s=>s.alive);
  for (let i = 0; i < file.length; i++) {
    const s = file[i], row = Math.floor(i/2);
    const behind = Math.max(0, row - progress);
    const lateral = (i%2 ? .65 : -.65) * Math.min(1, .65 + behind);
    const forward = entry - behind * 1.25;
    let x = team.x + dx*forward + dz*lateral, z = team.z + dz*forward - dx*lateral;
    if (team.boardTicks && behind <= 1) ({x,z} = nearestEntry(s,car));
    if (deck) ({x,z} = deckSlot(deck,x,z,Math.sign(lateral)));
    if (isWaterAt(x,z) || state.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
        isInsideBuilding(b,x,z,.35))) {
      x = team.x;
      z = team.z;
    }
    const mx = x - s.worldX, mz = z - s.worldZ;
    const gap = Math.hypot(mx,mz);
    const step = Math.min(1, 6.5*SIM_DT / (gap || 1));
    s.embarking = team.boardTicks > 0 && (s.embarking || (behind === 0 && gap < .35));
    const nx = s.worldX + mx*step, nz = s.worldZ + mz*step;
    if (s.embarking) {
      s.worldX = car.x;
      s.worldZ = car.z;
    } else if (!isWaterAt(nx,nz)) {
      s.worldX = nx;
      s.worldZ = nz;
    } else if (!isWaterAt(nx,s.worldZ)) s.worldX = nx;
    else if (!isWaterAt(s.worldX,nz)) s.worldZ = nz;
    s.offsetX = s.coverOffsetX = s.worldX - team.x;
    s.offsetZ = s.coverOffsetZ = s.worldZ - team.z;
    s.coverYaw = yaw;
    s.inMicroCover = false;
    s.coverKind = 'none';
    s.coverQuality = 'open';
    s.boundRole = 'idle';
    s.animStance = 'sprint';
  }
  team.microCoverCache = null;
  return true;
}

function clearBoarding(state, team) {
  const car = resolveUnit(state, team.boardTargetId);
  if (car?.pickupTeamId) {
    car.pickupTeamId = car.pickupRoute = null;
    car.autoDeploy = false;
  }
  team.boardTargetId = null;
  team.boardTicks = 0;
  team.boardFile = team.boardCheckpoint = null;
  for (const s of team.soldiers) s.embarking = false;
}

// A rejected replacement must leave the approach and departure intact.
// Ordinary BOARD follows a moving carrier, but Halt cancels both ends.
function replaceBoardOrder(state, unit, halt = false) {
  if (unit.boardTargetId) clearBoarding(state,unit);
  if (unit.pickupTeamId || (halt && unit.seats)) {
    for (const team of approachingTeams(state,unit)) {
      clearBoarding(state,team);
      team.waypoints.length = 0;
      team.order = 'IDLE';
    }
  }
}

// Each team's carrierId is its seat assignment. Keep passengerId as the
// lead rider for legacy saves, AI destination choices and quick empty checks.
export function passengerTeams(state, vehicle) {
  if (!vehicle?.passengerId) return [];
  return state.units.filter(t=>t.alive!==false &&
    (t.carrierId===vehicle.id || t.id===vehicle.passengerId));
}

export function occupiedSeats(state, vehicle) {
  if (!vehicle?.passengerId) return 0;
  return passengerTeams(state,vehicle).reduce((n,t)=>n+t.aliveCount,0);
}

function approachingTeams(state, vehicle) {
  return vehicle?.seats ? state.units.filter(t=>t.alive && t.boardTargetId===vehicle.id) : [];
}

export function boardingProblem(state,team,vehicle) {
  if (!vehicle?.seats || !vehicle.alive || vehicle.crewOut || !team?.alive || team.faction!==vehicle.faction ||
      !canEnter(team) || team.abandoned || team.carrierId || team.garrisonBuildingId ||
      team.aliveCount+occupiedSeats(state,vehicle)+approachingTeams(state,vehicle)
        .reduce((n,t)=>n+(t.id===team.id ? 0 : t.aliveCount),0)>vehicle.seats ||
      (vehicle.pickupTeamId && team.boardTargetId!==vehicle.id)) return 'NO_SEATS';
  if (team.moraleState!=='Stable' || team.assaultTicks) return 'BOARD_UNDER_FIRE';
  if (vehicle.speed>.3 || team.speed>.3 || vehicle.waypoints.length || team.waypoints.length) return 'HALT_FIRST';
  if (dist2D(team.x,team.z,vehicle.x,vehicle.z)>BOARD_RANGE || !clearRamp(state,team,vehicle) ||
      !getSpeedMultiplierAt(vehicle.x,vehicle.z,team)) return 'BOARD_RANGE';
  return null;
}

const ROLE_LABELS = {
  mortar_light: 'Light mortar', mortar_medium: 'Med. mortar', at_gun: 'AT gun', field_gun: 'Field gun',
  officer_drone: 'Command', infantry: 'Rifles', breach: 'Breach', atgm: 'ATGM', btr: 'Carrier',
  cavalry: 'Cavalry', ifv: 'IFV', tank: 'Tank', scout: 'Scouts', support: 'MG team', recon: 'Recon car', engineer: 'Engineers'
};

export function inspectTransport(state, teamOrUnits, vehicle) {
  const veh = resolveUnit(state, vehicle);
  const seats = veh?.seats || 0;
  const passengers = passengerTeams(state,veh);
  const occupied = passengers.reduce((n,t)=>n+t.aliveCount,0);
  const approaching = approachingTeams(state,veh);
  const reserved = approaching.reduce((n,t)=>n+t.aliveCount,0);
  const passengerLabel = passengers.map(t=>ROLE_LABELS[t.variant || t.modelKey] || t.shortName || t.name).join(' + ') || null;
  const manifest = {
    seats, occupied, reserved, boardingIds: approaching.map(t=>t.id),
    freeSeats: Math.max(0, seats - occupied - reserved),
    passengerId: veh?.passengerId ?? null, passengerIds: passengers.map(t=>t.id), passengerLabel, passengerCount: occupied
  };
  const candidates = (Array.isArray(teamOrUnits) ? teamOrUnits : [teamOrUnits])
    .map(t => resolveUnit(state, t)).filter(t => t?.alive && t.id !== veh?.id);
  const infantry = candidates.filter(t => !t.isVehicle);
  function inspect(team) {
    const info = { ...manifest, teamId: team?.id ?? null, teamSize: team?.aliveCount ?? 0,
      distance: team && veh ? dist2D(team.x, team.z, veh.x, veh.z) : null };
    const deny = (reason, reasonText) => ({
      ...info, canBoard: false, immediate: false, needsApproach: false, reason, reasonText
    });
    if (!seats) return deny('NOT_TRANSPORT', 'Not a transport vehicle');
    if (veh.crewOut) return deny('IMMOBILIZED', 'Crew bailed out · Send engineers');
    if (!veh.alive) return deny('VEHICLE_DEAD', 'Vehicle destroyed');
    if (!team && reserved) return deny('NO_TEAM', `${occupied}/${seats} aboard · ${reserved} reserved`);
    if (!team) return deny('NO_TEAM', occupied ? `Carrying ${passengerLabel} (${occupied}/${seats})` : `Empty · 0/${seats} seats`);
    if (team.faction !== veh.faction) return deny('ENEMY_VEHICLE', 'Enemy vehicle');
    if (!canEnter(team) || team.abandoned || team.carrierId)
      return deny('INELIGIBLE_UNIT', team.carrierId ? 'Already aboard a transport' : 'Unit cannot board transports');
    if (team.aliveCount > seats) return deny('TOO_LARGE', `Too full: ${team.aliveCount} soldiers > ${seats} seats`);
    if (veh.pickupTeamId && team.boardTargetId !== veh.id) return deny('OCCUPIED', 'Picking up another squad');
    if (team.boardTargetId !== veh.id && team.aliveCount>manifest.freeSeats)
      return deny('OCCUPIED', `Need ${team.aliveCount} seats · ${manifest.freeSeats} free (${occupied+reserved}/${seats})`);
    if (state.phase === 'deploy') {
      if (!isInSetupZone(veh.faction, veh.x, veh.z, state.campaign?.chapter) || !isInSetupZone(team.faction, team.x, team.z, state.campaign?.chapter))
        return deny('OUTSIDE_SETUP_ZONE', 'Both units must be inside the setup zone');
    } else if (team.moraleState !== 'Stable' || team.assaultTicks) {
      return deny('BOARD_UNDER_FIRE', 'Squad is under fire or pinned');
    }
    const immediate = state.phase === 'deploy' || boardingProblem(state, team, veh) === null;
    return { ...info, canBoard: true, immediate, needsApproach: !immediate, reason: null, reasonText: null };
  }
  const results = (infantry.length ? infantry : candidates).map(inspect);
  return results.find(r => r.immediate) || results.find(r => r.canBoard) || results[0] || inspect(null);
}

function boardTeam(state,team,vehicle) {
  const departure = vehicle.pickupRoute;
  clearBoarding(state, team);
  if (departure) {
    const next = approachingTeams(state,vehicle)[0];
    if (next) {
      vehicle.pickupTeamId = next.id;
      vehicle.pickupRoute = departure;
    } else {
      vehicle.waypoints = departure;
      activateLeg(vehicle, 'ATTACK_MOVE', null);
    }
    vehicle.autoDeploy = true;
  }
  if (team.deployProne) setDeployProne(team, false);
  team.waypoints.length=0;
  activateLeg(team,'IDLE',null);
  team.speed=team.vx=team.vz=0;
  team.autoTargetId=team.repairingId=team.breach=null;
  team.carrierId=vehicle.id;
  vehicle.passengerId ??= team.id;
  team.spottedByOrelia=team.spottedBySeveria=false;
  if (state.phase === 'deploy') syncPassenger(state, team, vehicle);
  state.events.push({type:'BOARDED',unitId:vehicle.id,teamId:team.id,faction:vehicle.faction,x:vehicle.x,z:vehicle.z});
}

function unloadTeams(state,vehicle,emergency,teamId=null) {
  const deploy = state.phase === 'deploy';
  if (!deploy && !emergency && (vehicle.speed>.3 || vehicle.waypoints.length)) return false;
  const passengers=passengerTeams(state,vehicle);
  const leaving=teamId ? passengers.filter(t=>t.id===teamId) : passengers;
  if (!leaving.length) return false;
  // Prefer the ramp behind the vehicle. Check the flanks on bridges and in streets.
  const exits = [];
  for (const range of [6,4.75]) for (const turn of [6,4,-4,3,-3,5,-5,2,-2,1,-1,0]) {
    const yaw=vehicle.hullYaw+turn*Math.PI/6;
    const x=vehicle.x+Math.sin(yaw)*range, z=vehicle.z+Math.cos(yaw)*range;
    if (deploy && !isInSetupZone(vehicle.faction,x,z, state.campaign?.chapter)) continue;
    if (x<MAP_BOUNDS.minX+5 || x>MAP_BOUNDS.maxX-5 || z<MAP_BOUNDS.minZ+5 || z>MAP_BOUNDS.maxZ-5 ||
        isWaterAt(x,z) || !clearRamp(state,{x,z},vehicle) ||
        state.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,x,z,2)) ||
        state.units.some(u=>u!==vehicle && u.isVehicle && u.alive && dist2D(u.x,u.z,x,z)<4)) continue;
    exits.push({x,z});
  }
  // Find every exit before changing ownership. Prefer separate sectors so
  // teams don't spawn on top of one another. A narrow bridge may have just
  // one safe ramp, which is still preferable to losing a team in a wreck.
  const nearby=state.units.filter(u=>u.alive && !u.isVehicle && !u.carrierId && !u.garrisonBuildingId &&
    u.faction===vehicle.faction && dist2D(u.x,u.z,vehicle.x,vehicle.z)<11);
  const landings=[];
  for (const team of leaving) {
    const options=exits.filter(({x,z})=>getSpeedMultiplierAt(x,z,team)>0);
    const spaced=(p,group)=>group.every(q=>dist2D(p.x,p.z,q.x,q.z)>=5);
    const exit=options.find(p=>spaced(p,landings) && spaced(p,nearby)) ||
      options.find(p=>spaced(p,landings)) ||
      options.find(p=>landings.every(q=>dist2D(p.x,p.z,q.x,q.z)>=2)) ||
      (emergency && options[0]);
    if (!exit) return false;
    landings.push(exit);
  }
  if (vehicle.pickupTeamId) replaceBoardOrder(state,vehicle);
  vehicle.passengerId=passengers.find(t=>!leaving.includes(t))?.id ?? null;
  for (const [i,team] of leaving.entries()) {
    const {x,z}=landings[i];
    team.carrierId=null;
    team.boardTargetId = null;
    vehicle.autoDeploy=false;
    team.x=x; team.z=z; team.y=getElevationAt(x,z,state);
    team.hullYaw=team.targetFacingYaw=vehicle.hullYaw;
    if (emergency) team.suppression=Math.max(70,team.suppression);
    evaluateUnitCover(state, team);
    state.events.push({type:'DISEMBARKED',unitId:team.id,vehicleId:vehicle.id,faction:team.faction,emergency,x,z});
  }
  return true;
}

function atRamp(state, team, vehicle) {
  return hullDistance(team, vehicle) <= .65 &&
    clearRamp(state, team, vehicle) && getSpeedMultiplierAt(vehicle.x, vehicle.z, team) > 0;
}

function rampRoute(state, team, vehicle) {
  return buildTacticalWaypoints(state, team, vehicle.x, vehicle.z,
    team.stamina > 25 ? 'FAST_MOVE' : 'MOVE', null, null,
    team.garrisonBuildingId ? {x:team.x, z:team.z, buildingId:team.garrisonBuildingId} : team);
}

function orderBoard(state, cmd) {
  const ids = Array.isArray(cmd.unitIds) ? cmd.unitIds : [];
  const target = resolveUnit(state,cmd.targetUnitId);
  const vehicle = resolveUnit(state, cmd.boardVehicleId || cmd.vehicleId ||
    (target?.isVehicle ? target.id : ids.find(id=>resolveUnit(state,id)?.seats)));
  const teams = state.units.filter(t=>t.alive && !t.isVehicle && t.faction===cmd.faction &&
    (cmd.teamId ? t.id===cmd.teamId : ids.includes(t.id) || t===target));
  if (!teams.length) return;
  const plans = [];
  let size = 0;
  for (const team of teams) {
    const info = inspectTransport(state, team, vehicle);
    if (!info.canBoard) {
      const reason = ['TOO_LARGE', 'OCCUPIED'].includes(info.reason) ? 'NO_SEATS' : info.reason;
      return rejectOrder(state, team, reason, vehicle?.id, null, { reasonCode: info.reason, reasonText: info.reasonText });
    }
    if (team.boardTargetId === vehicle.id) continue;
    size += team.aliveCount;
    if (size > info.freeSeats) return rejectOrder(state, team, 'NO_SEATS', vehicle.id, null,
      {reasonCode:'OCCUPIED', reasonText:`Need ${size} seats · ${info.freeSeats} free`});
    const route = state.phase === 'deploy' ? [] : planApproach(state,team,vehicle);
    if (!route) return;
    plans.push({team,route});
  }
  for (const {team,route} of plans) {
    if (team.garrisonBuildingId) ungarrisonUnit(state, team);
    if (state.phase === 'deploy') boardTeam(state, team, vehicle);
    else startBoardApproach(state, team, vehicle, route);
  }
}

function planApproach(state, team, vehicle) {
  if (team.immobilized) return rejectOrder(state, team, 'IMMOBILIZED', vehicle.id);
  if (atRamp(state,team,vehicle)) return [];
  const route = rampRoute(state,team,vehicle);
  return route.length ? route : rejectOrder(state, team, 'NO_ROUTE', vehicle.id);
}

function startBoardApproach(state, team, vehicle, route) {
  endEscort(team);
  if (team.boardTargetId) clearBoarding(state, team);
  // Use the local formation at the current anchor, including a house exit
  // or scenario placement made before this tick's formation update.
  for (const s of team.soldiers) if (s.alive) {
    s.worldX = team.x + s.offsetX;
    s.worldZ = team.z + s.offsetZ;
  }
  team.boardTargetId = vehicle.id;
  team.deployProne = false;
  team.waypoints = route;
  activateLeg(team, team.waypoints[0]?.orderType || 'IDLE', null);
  state.events.push({ type: 'BOARD_APPROACH', faction: team.faction, unitId: team.id,
    vehicleId: vehicle.id, x: vehicle.x, z: vehicle.z });
}

function updateBoardApproach(state, unit) {
  const vehicle = resolveUnit(state, unit.boardTargetId);
  function cancel(reason) {
    clearBoarding(state, unit);
    unit.waypoints.length = 0;
    unit.order = 'IDLE';
    rejectOrder(state, unit, reason, vehicle?.id);
  }
  if (!vehicle?.alive) return cancel('VEHICLE_DEAD');
  if (unit.aliveCount+occupiedSeats(state,vehicle)>vehicle.seats) return cancel('NO_SEATS');
  if (vehicle.pickupTeamId && vehicle.immobilized) return cancel('IMMOBILIZED');
  if (vehicle.faction !== unit.faction ||
      unit.moraleState !== 'Stable' || unit.assaultTicks || unit.immobilized || unit.carrierId)
    return cancel('BOARD_UNDER_FIRE');
  // A snapped or obstructed endpoint must not tie up seats indefinitely.
  // Measure travel along the route so detours around buildings still count.
  const check = unit.boardCheckpoint;
  if (!check || dist2D(unit.x,unit.z,check.x,check.z) > 1 ||
      dist2D(vehicle.x,vehicle.z,check.vx,check.vz) > 1) {
    unit.boardCheckpoint = {tick:state.tick,x:unit.x,z:unit.z,vx:vehicle.x,vz:vehicle.z};
  } else if (state.tick-check.tick >= 6*SIM_TICK_RATE) return cancel('NO_ROUTE');
  if (atRamp(state, unit, vehicle)) {
    unit.waypoints.length = 0;
    unit.order = 'IDLE';
    unit.speed = unit.vx = unit.vz = 0;
    // A squad marker can already be at the hull while everyone is still
    // running in from cover. Start loading within one short stride of it.
    if (vehicle.speed <= .3 && !vehicle.waypoints.length &&
        (unit.boardTicks || unit.soldiers.some(s=>s.alive && nearestEntry(s,vehicle).gap<=2.5))) {
      unit.boardTicks++;
      if (unit.soldiers.every(s=>!s.alive || s.embarking)) boardTeam(state, unit, vehicle);
    } else unit.boardTicks = 0;
    return;
  }
  unit.boardTicks = 0;
  const end = unit.waypoints.at(-1);
  if (!end || (state.tick % 10 === 0 && dist2D(end.x, end.z, vehicle.x, vehicle.z) > 2)) {
    const route = rampRoute(state, unit, vehicle);
    if (!route.length) return cancel('NO_ROUTE');
    unit.waypoints = route;
    unit.order = route[0].orderType || 'MOVE';
  }
}

// An advance with passengers ends at contact. Keep crossing until the
// ramp can open on dry ground. A plain Move always keeps the team aboard.
function updateDeployment(state,vehicle) {
  if (!vehicle.passengerId || !vehicle.autoDeploy || vehicle.pickupTeamId) return;
  if (vehicle.waypoints.length) {
    if (isOnBridge(vehicle.x,vehicle.z) || isOnFord(vehicle.x,vehicle.z)) return;
    const contact=state.units.some(t=>hasContact(vehicle.faction,t) &&
      (t.id===vehicle.recentAttackerId || dist2D(t.x,t.z,vehicle.x,vehicle.z)<=110) && hasClearShot(state,vehicle,t));
    if (!contact) return;
    vehicle.waypoints.length=0;
    vehicle.order='IDLE';
    vehicle.targetFacingYaw=vehicle.hullYaw;
  }
  if (vehicle.speed>.3) return;
  if (!unloadTeams(state,vehicle,false)) {
    vehicle.autoDeploy=false;
    rejectOrder(state,vehicle,'NO_EXIT');
  }
}

function createFactionTactics() {
  return {
    lastReassessTick: -9999, lastShiftTick: -9999, lastCounterTick: -9999,
    mainSector: null, sectorAssignments: {}, withdrawing: {}, withdrawCooldown: {},
    ralliedIds: [], stallTicks: {}, recentCasualties: {}
  };
}

function sectorAt(x, z = 0) {
  if (isLaurelGate) {
    return z < -105 ? 'west' : z > 75 ? 'east' : 'center';
  }
  const edge = isAxle ? 50 : isOrchard ? 55 : 120;
  return x < -edge ? 'west' : x > edge ? 'east' : 'center';
}

export function sectorOf(state, point) {
  if (isLaurelGate) {
    if (point.id === 'vl2') return 'west';
    if (point.id === 'vl4') return 'east';
    if (point.id === 'vl1' || point.id === 'vl3' || point.id === 'vl5') return 'center';
    return sectorAt(point.x, point.z);
  }
  // Town and Silo belong to the approach they defend, even though their
  // flag poles fall on the opposite side of the nominal sector boundary.
  if (!state.convoy && !isOrchard) {
    if (point.id === 'vl3' || point.id === 'vl5') return 'east';
    if (point.id === 'vl4') return 'center';
  }
  return sectorAt(point.x, point.z);
}

function recordCasualties(state, unit, count = 1) {
  const losses = state.factions[unit.faction].tactics.recentCasualties;
  const sector = sectorAt(unit.x, unit.z);
  losses[sector] = (losses[sector] || 0) + count;
}

function stepFactionTactics(state) {
  const live = new Map();
  for (const u of state.units) if (u.alive) live.set(u.id, u);
  for (const { tactics: t } of Object.values(state.factions)) {
    t.ralliedIds = t.ralliedIds.filter(id => live.has(id));
    for (const id of Object.keys(t.sectorAssignments)) if (!live.has(id)) delete t.sectorAssignments[id];
    for (const [id, until] of Object.entries(t.withdrawCooldown)) {
      if (!live.has(id) || state.tick >= until) delete t.withdrawCooldown[id];
    }
    for (const [id, retreat] of Object.entries(t.withdrawing)) {
      const u = live.get(id);
      const elapsed = state.tick - retreat.sinceTick;
      if (u && elapsed < 24 * SIM_TICK_RATE &&
          dist2D(u.x, u.z, retreat.rallyX, retreat.rallyZ) > 6 &&
          !(elapsed >= 6 * SIM_TICK_RATE && u.suppression < 18 && u.morale >= 52)) continue;
      delete t.withdrawing[id];
      if (u && !t.ralliedIds.includes(id)) t.ralliedIds.push(id);
    }
    for (const sector of Object.keys(t.recentCasualties)) {
      t.recentCasualties[sector] *= .94;
      if (t.recentCasualties[sector] < .01) delete t.recentCasualties[sector];
    }
  }
}

// Apply tags only to accepted orders. Split objective orders, smoke support
// and individual movement legs can all describe the same tactical decision.
function recordTactic(state, cmd, unit) {
  if (!cmd.aiTag || state.phase !== 'battle') return;
  const { faction, id, x, z } = unit;
  const { tick, events } = state;
  const t = state.factions[faction].tactics;
  const meta = cmd.aiMeta || {};
  if (cmd.aiTag === 'smoke_withdraw') {
    const previous = t.withdrawing[id];
    // A legacy tagged smoke throw carries the screen point, not the rally.
    const destination = cmd.cmd === 'POP_UNIT_SMOKE'
      ? { x: previous?.rallyX, z: previous?.rallyZ }
      : cmd.cmd === 'ORDER_UNITS' ? unit.waypoints.at(-1) ?? cmd : cmd;
    const rallyX = Number.isFinite(meta.rallyX) ? meta.rallyX : destination.x ?? x;
    const rallyZ = Number.isFinite(meta.rallyZ) ? meta.rallyZ : destination.z ?? z;
    const reason = cmd.aiReason ?? meta.reason ?? previous?.reason ?? 'suppression';
    const smokeUsed = Boolean(cmd.aiSmoke || meta.smokeUsed || unit.lastSmokeTick === tick);
    t.withdrawing[id] = { sinceTick: tick, rallyX, rallyZ, reason };
    t.withdrawCooldown[id] = tick + 34 * SIM_TICK_RATE;
    t.ralliedIds = t.ralliedIds.filter(other => other !== id);
    if (previous?.sinceTick !== tick) {
      events.push({ type: 'AI_SMOKE_WITHDRAW', faction, unitId: id, unitName: unit.shortName || unit.name,
        x, z, rallyX, rallyZ, reason, smokeUsed });
    } else {
      const event = events.find(e => e.type === 'AI_SMOKE_WITHDRAW' && e.unitId === id);
      if (event) {
        Object.assign(event, { rallyX, rallyZ, reason });
        event.smokeUsed ||= smokeUsed;
      }
    }
    return;
  }
  const shift = cmd.aiTag === 'flank_shift';
  if (!shift && cmd.aiTag !== 'regroup_counterattack') return;
  const type = shift ? 'FLANK_SHIFT' : 'AI_REGROUP_COUNTERATTACK';
  const objectiveId = cmd.objectiveId ?? cmd.aiObjectiveId ?? meta.objectiveId;
  let vl = state.vls.find(v => v.id === objectiveId);
  if (!vl && Number.isFinite(cmd.x) && Number.isFinite(cmd.z)) {
    let nearest = 55;
    for (const v of state.vls) {
      const d = dist2D(cmd.x, cmd.z, v.x, v.z);
      if (d <= nearest) { nearest = d; vl = v; }
    }
  }
  const fromSector = meta.fromSector ?? t.sectorAssignments[id]?.sector ?? sectorAt(x, z);
  const toSector = meta.toSector ?? meta.sector ?? (vl ? sectorOf(state, vl) : sectorAt(cmd.x ?? x, cmd.z ?? z));
  if (shift) {
    t.sectorAssignments[id] = { sector: toSector, sinceTick: tick };
    t.lastShiftTick = tick;
    t.mainSector = toSector;
  } else {
    t.ralliedIds = t.ralliedIds.filter(other => other !== id);
    t.lastCounterTick = tick;
  }
  const event = events.find(e => e.type === type && e.faction === faction);
  if (event) {
    if (!event.unitIds.includes(id)) event.unitIds.push(id);
  } else if (shift) {
    events.push({ type, faction, unitIds: [id], fromSector, toSector, reason: cmd.aiReason ?? meta.reason ?? 'main_effort',
      x: cmd.x ?? x, z: cmd.z ?? z });
  } else {
    events.push({ type, faction, unitIds: [id], objectiveId: objectiveId ?? vl?.id ?? null,
      objectiveName: meta.objectiveName ?? vl?.name ?? null, sector: toSector, x: cmd.x ?? x, z: cmd.z ?? z });
  }
}

function recordFactionTactic(state, cmd) {
  const meta = cmd.aiMeta || {};
  const ids = meta.unitIds ?? cmd.unitIds ?? [meta.unitId ?? cmd.unitId];
  if (!Array.isArray(ids)) return;
  for (const u of state.units) {
    if (u.alive && u.faction === cmd.faction && ids.includes(u.id)) recordTactic(state, cmd, u);
  }
}

const DEPLOY_REASONS = {
  OUTSIDE_SETUP_ZONE: 'Outside the setup zone',
  BLOCKED_TERRAIN: 'Blocked terrain',
  GARRISON_FULL: 'Building is full',
  GARRISON_UNAVAILABLE: 'Building unavailable'
};

function deployTarget(state, unit, x, z, opts) {
  const building = garrisonSites(state).find(b => b.garrisonable && b.state !== 'rubbled' &&
    (opts.buildingId ? b.id === opts.buildingId :
      opts.allowGarrison !== false && canEnter(unit) && isInsideBuilding(b, x, z, b.kind==='fob' ? .3 : 3.5)));
  let reason = null;
  if (opts.buildingId && (!building || !canEnter(unit))) {
    reason = 'GARRISON_UNAVAILABLE';
  } else if (!isInSetupZone(unit.faction, building?.x ?? x, building?.z ?? z, state.campaign?.chapter)) {
    reason = 'OUTSIDE_SETUP_ZONE';
  } else if (building) {
    if (unit.garrisonBuildingId !== building.id) {
      const occupants = state.units.filter(u => u.id !== unit.id && u.alive && u.garrisonBuildingId === building.id);
      if (occupants.some(u => u.faction !== unit.faction)) reason = 'GARRISON_UNAVAILABLE';
      else if (occupants.filter(u => building.garrisonIds.includes(u.id)).length >= GARRISON_CAPACITY)
        reason = 'GARRISON_FULL';
    }
  } else if (isWaterAt(x, z) || getSpeedMultiplierAt(x, z, unit) <= 0 ||
      state.buildings.some(b => !b.passable && b.state !== 'rubbled' &&
        isInsideBuilding(b, x, z, unit.isVehicle ? 2.6 : 1.2))) {
    reason = 'BLOCKED_TERRAIN';
  }
  return { building, reason };
}

function setDeployProne(unit, prone) {
  unit.deployProne = prone;
  if (!unit.garrisonBuildingId)
    unit.pose = prone ? 'prone' : unit.modelKey === 'atgm' ? 'atgm' : 'standing';
}

function syncPassenger(state, team, vehicle) {
  team.x = vehicle.x;
  team.y = vehicle.y;
  team.z = vehicle.z;
  updateSoldierPositions(state, team);
}

function evaluateDeployCover(state, unit) {
  // A new facing must take effect even below the battle reorientation threshold.
  // During setup use the chosen bearing, independent of any spotted patrols.
  unit.microCoverCache = null;
  evaluateUnitCover({ ...state, units: [] }, unit);
}

function placeUnitInDeploy(state, unit, x, z, facingYaw, opts = {}) {
  const { building: b, reason } = deployTarget(state, unit, x, z, opts);
  if (reason) {
    rejectOrder(state, unit, reason, null, b?.id ?? opts.buildingId);
    return false;
  }
  const sameRoom = b && unit.garrisonBuildingId === b.id;
  if (unit.garrisonBuildingId && !sameRoom) {
    ungarrisonUnit(state, unit);
    setDeployProne(unit, unit.deployProne);
  }
  if (b) {
    const yaw = Number.isFinite(facingYaw) ? normalizeAngle(facingYaw) : defaultWindowYaw(state, b, unit);
    if (!b.garrisonIds.includes(unit.id)) b.garrisonIds.push(unit.id);
    unit.garrisonBuildingId = unit.garrisonedBuildingId = b.id;
    unit.x = b.x;
    unit.z = b.z;
    unit.y = getElevationAt(b.x, b.z,state) + Math.min(7.5, b.stories * 2.1);
    unit.windowYaw = unit.hullYaw = unit.turretYaw = unit.targetFacingYaw = yaw;
    if (!sameRoom) {
      unit.deployProne = false;
      unit.pose = unit.modelKey === 'atgm' ? 'atgm' : 'crouched';
      state.events.push({
        type: 'SQUAD_ENTER_BUILDING', faction: unit.faction, unitId: unit.id,
        unitName: unit.shortName || unit.name, buildingId: b.id, buildingName: b.name,
        cleared: false, x: b.x, z: b.z
      });
    }
  } else {
    unit.x = x;
    unit.z = z;
    unit.y = getElevationAt(x, z,state);
    if (Number.isFinite(facingYaw)) {
      unit.hullYaw = unit.turretYaw = unit.targetFacingYaw = normalizeAngle(facingYaw);
      if (unit.crewWeapon) unit.weaponYaw = unit.hullYaw;
      if (unit.roofAmmo) unit.roofYaw=unit.hullYaw;
    }
    if (typeof opts.setProne === 'boolean' && canEnter(unit)) setDeployProne(unit, opts.setProne);
    for (const team of passengerTeams(state,unit)) syncPassenger(state,team,unit);
  }
  evaluateDeployCover(state, unit);
  return true;
}

function resolveUnit(state, value) {
  return typeof value === 'string' ? state.units.find(u => u.id === value) : value;
}

export function previewDeploySpot(state, unitOrId, x, z, facingYaw, opts = {}) {
  const unit = resolveUnit(state, unitOrId);
  if (!unit) return null;
  const inSetupZone = isInSetupZone(unit.faction, x, z, state.campaign?.chapter);
  const clamped = clampToSetupZone(unit.faction, x, z, state.campaign?.chapter);
  // Run the real placement on isolated mutable records. This also previews
  // second-row window slots, crew stations and the exact survivor cover bonus.
  const copy = { ...unit, passengerId: null, boundState: { ...unit.boundState },
    soldiers: unit.soldiers.map(s => ({ ...s })) };
  const scratch = { ...state, events: [],
    fieldPosts: state.fieldPosts?.map(p=>({...p,garrisonIds:[...p.garrisonIds]})),
    buildings: state.buildings.map(b => b.garrisonable || b.id === unit.garrisonBuildingId
      ? { ...b, garrisonIds: [...b.garrisonIds] } : b) };
  const valid = placeUnitInDeploy(scratch, copy, x, z, facingYaw, opts);
  const reason = valid ? null : scratch.events[0].reason;
  const buildingId = valid ? copy.garrisonBuildingId : scratch.events[0].buildingId;
  const coverSpots = valid ? copy.soldiers.filter(s => s.alive).map(s => ({
    x: s.worldX, z: s.worldZ, coverKind: s.coverKind, coverQuality: s.coverQuality,
    inMicroCover: s.inMicroCover, coverYaw: s.coverYaw
  })) : [];
  const counts = new Map();
  for (const p of coverSpots) if (p.inMicroCover && p.coverKind !== 'none')
    counts.set(p.coverKind, (counts.get(p.coverKind) || 0) + 1);
  const dominant = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    valid, reason, reasonText: DEPLOY_REASONS[reason] ?? null, inSetupZone, clamped,
    clampedX: clamped.x, clampedZ: clamped.z,
    x: valid ? copy.x : x, y: valid ? copy.y : getElevationAt(x, z,state), z: valid ? copy.z : z,
    facingYaw: valid ? copy.hullYaw : facingYaw,
    buildingId, garrisonBuildingId: buildingId, coverSpots,
    cover: valid ? copy.cover : 0, coverQuality: valid ? copy.coverQuality : 'open',
    coverKind: isPostId(buildingId) ? 'FOB' : buildingId ? 'building' : dominant || getTerrainTypeAt(x, z),
    losRange: (unit.sightRange || 190) + (buildingId && !isPostId(buildingId) ? 35 : 0)
  };
}

function applyDeployPreset(state, faction, presetId) {
  if (state.phase !== 'deploy' || !['orelia', 'severia'].includes(faction) ||
      (!DEPLOY_PRESET_IDS.includes(presetId) && !isDeploymentPlan(presetId))) return;
  // Legacy recordings reset manifests. New formations move loaded carriers intact.
  if (!isDeploymentPlan(presetId)) for (const u of state.units) {
    if (u.faction !== faction || u.isConvoy) continue;
    u.carrierId = u.passengerId = null;
    u.autoDeploy = false;
    if (u.garrisonBuildingId) ungarrisonUnit(state, u);
  }
  const layout = computeDeployPresetLayout(state, faction, presetId);
  for (const p of layout.placements) {
    const u = resolveUnit(state, p.unitId);
    u.boardTargetId = null;
    u.waypoints.length = 0;
    activateLeg(u, 'IDLE', null);
    u.holdFire = Boolean(p.holdFire);
    placeUnitInDeploy(state, u, p.x, p.z, p.facingYaw, {
      buildingId: p.garrisonBuildingId, allowGarrison: false
    });
    u.deployProne = p.pose === 'prone' && canEnter(u) && !p.garrisonBuildingId;
    u.pose = p.pose;
    evaluateDeployCover(state, u);
  }
  state.events.push({ type: 'DEPLOY_PRESET_APPLIED', faction, presetId });
}

// Share static map data only. Cancelling a pickup can change individual
// soldiers on a different team, so isolate those records even on hover.
function cloneStateForProjection(state, commands, hover) {
  if (state.phase !== 'battle') return structuredClone(state);
  const needsConvoy = Boolean(state.convoy && (
    (commands && commands.some(c => c?.cmd === 'CONVOY')) || hover?.cmd === 'CONVOY'
  ));
  const cloneFaction = (f) => ({
    ...f,
    offmap: { ...f.offmap },
    tactics: f.tactics ? {
      ...f.tactics,
      sectorAssignments: { ...f.tactics.sectorAssignments },
      withdrawing: { ...f.tactics.withdrawing },
      withdrawCooldown: { ...f.tactics.withdrawCooldown },
      ralliedIds: [...f.tactics.ralliedIds],
      stallTicks: { ...f.tactics.stallTicks },
      recentCasualties: { ...f.tactics.recentCasualties }
    } : f.tactics
  });
  return {
    ...state,
    events: [],
    factions: {
      orelia: cloneFaction(state.factions.orelia),
      severia: cloneFaction(state.factions.severia)
    },
    buildings: state.buildings.map(b => ({ ...b, garrisonIds: [...b.garrisonIds] })),
    fieldPosts: state.fieldPosts ? state.fieldPosts.map(p => ({ ...p, garrisonIds: [...p.garrisonIds] })) : [],
    smokes: [...state.smokes],
    pendingStrikes: [...state.pendingStrikes],
    ...(needsConvoy ? { convoy: structuredClone(state.convoy) } : {}),
    units: state.units.map(u => ({
      ...u,
      soldiers: u.soldiers.map(s => ({ ...s })),
      waypoints: u.waypoints.map(w => ({ ...w })),
      ...(u.pickupRoute ? { pickupRoute: u.pickupRoute.map(w => ({ ...w })) } : {}),
      ...(u.fireOrder ? { fireOrder: { ...u.fireOrder } } : {})
    }))
  };
}

// Run only order acceptance on an isolated copy. This includes formation
// offsets, garrison exits, crossing selection and rejected orders. Advancing
// even one simulation tick here would reveal new contacts during pause.
export function projectRoutes(state, commands, rejected = null, hover = null, opts = null) {
  const copy = cloneStateForProjection(state, commands, hover);
  if (commands && commands.length) processCommands(copy, commands);
  if (hover) {
    copy.events = [];
    processCommands(copy, [hover], opts?.onlyUnitId || null);
    for (const ev of copy.events) {
      if (ev.type === 'ORDER_REJECTED') rejected?.set(ev.unitId, ev.reason);
    }
  }
  return new Map(copy.units.map(u => [u.id, u.waypoints]));
}

function processCommands(state, commands, onlyUnitId = null) {
  if (!Array.isArray(commands) || commands.length === 0) return;

  for (let c = 0; c < commands.length; c++) {
    const cmdObj = commands[c];
    if (!cmdObj || typeof cmdObj !== 'object') continue;
    const kind = cmdObj.cmd;

    if (kind === 'AI_TACTIC_SYNC') {
      if (state.phase !== 'battle') continue;
      const t = state.factions[cmdObj.faction]?.tactics;
      if (!t) continue;
      const meta = cmdObj.aiMeta || {};
      t.lastReassessTick = state.tick;
      const sector = cmdObj.mainSector ?? meta.mainSector;
      if (typeof sector === 'string') t.mainSector = sector;
      for (const [sector, ticks] of Object.entries(meta.stallTicks || {})) {
        if (Number.isFinite(ticks)) t.stallTicks[sector] = Math.max(0, Math.floor(ticks));
      }
      recordFactionTactic(state, cmdObj);
      continue;
    }

    if (kind === 'START_BATTLE') {
      if (state.phase === 'deploy') {
        state.phase = 'battle';
      }
      continue;
    }

    if (kind==='TOW') {
      orderTow(state,cmdObj,clearTow);
      continue;
    }
    if (kind==='ESCORT') {
      assignEscort(state,cmdObj);
      continue;
    }
    if (kind === 'CONVOY') {
      if (state.convoy) convoyOrder(state, cmdObj);
      continue;
    }

    if (kind === 'APPLY_DEPLOY_PRESET') {
      applyDeployPreset(state, cmdObj.faction, cmdObj.presetId || cmdObj.preset || 'default');
      continue;
    }

    if (kind==='DEPLOY_SPLIT' || kind==='DEPLOY_REJOIN') {
      organizeRifles(state,cmdObj,getUnitDefinition,
        (u,x,z)=>!deployTarget(state,u,x,z,{allowGarrison:false}).reason,
        u=>{
          u.y=getElevationAt(u.x,u.z,state);
          evaluateDeployCover(state,u);
        });
      continue;
    }

    if (kind === 'DEPLOY_PLACE') {
      if (state.phase !== 'deploy') continue;
      const unit = resolveUnit(state, cmdObj.unitId);
      if (!unit?.alive || unit.isConvoy || unit.carrierId || (cmdObj.faction && unit.faction !== cmdObj.faction)) continue;
      placeUnitInDeploy(state, unit, Number(cmdObj.x), Number(cmdObj.z), cmdObj.facingYaw, cmdObj);
      continue;
    }

    if (kind === 'BOARD' || (kind === 'ORDER_UNITS' && cmdObj.orderType === 'BOARD')) {
      if (state.phase === 'battle' || state.phase === 'deploy') orderBoard(state, cmdObj);
      continue;
    }

    if (kind === 'DISEMBARK' || kind === 'DISMOUNT') {
      if (state.phase !== 'battle' && state.phase !== 'deploy') continue;
      const vehicle = resolveUnit(state, cmdObj.vehicleId ||
        (Array.isArray(cmdObj.unitIds) ? cmdObj.unitIds.find(id => resolveUnit(state, id)?.seats) : null));
      if (vehicle?.alive && vehicle.faction === cmdObj.faction && vehicle.passengerId &&
          !unloadTeams(state, vehicle, false, cmdObj.teamId)) rejectOrder(state, vehicle, 'NO_EXIT');
      continue;
    }

    if (kind === 'SET_HOLD_FIRE' || kind === 'TOGGLE_HOLD_FIRE') {
      const ids = new Set(cmdObj.unitIds || []);
      const selected = state.units.filter(u => u.alive && !u.isConvoy && !u.carrierId && ids.has(u.id) &&
        (!cmdObj.faction || u.faction === cmdObj.faction));
      const hold = kind === 'TOGGLE_HOLD_FIRE' && typeof cmdObj.holdFire !== 'boolean'
        ? !selected.every(u => u.holdFire) : Boolean(cmdObj.holdFire);
      for (const u of selected) {
        u.holdFire = hold;
        if (hold) u.fireOrder = null;
      }
      continue;
    }

    if (kind === 'RALLY') {
      if (state.phase !== 'battle' || !Array.isArray(cmdObj.unitIds)) continue;
      const leader = state.units.find(u => u.isOfficer && u.alive && !u.carrierId && u.faction === cmdObj.faction &&
        cmdObj.unitIds.includes(u.id));
      if (leader) rally(state, leader);
      continue;
    }

    if (kind === 'POP_UNIT_SMOKE') {
      const ids = new Set(cmdObj.unitIds || []);
      for (const u of state.units) {
        if (!u.alive || u.crewOut || u.carrierId || !ids.has(u.id)) continue;
        if (cmdObj.faction && u.faction !== cmdObj.faction) continue;
        if (u.smokeCharges <= 0 || u.smokeCooldown > 0) continue;

        u.smokeCharges -= 1;
        u.smokeCooldown = 8 * (componentInfo(u)?.smoke ?? 1);
        u.lastSmokeTick = state.tick;
        const withdrawal = state.events.find(e => e.type === 'AI_SMOKE_WITHDRAW' && e.unitId === u.id);
        if (withdrawal) withdrawal.smokeUsed = true;

        let {x:sx, z:sz} = Number.isFinite(cmdObj.x) && Number.isFinite(cmdObj.z)
          ? cmdObj : smokeScreenPoint(state, u);
        const d = dist2D(u.x, u.z, sx, sz);
        const maxThrow = u.isVehicle ? 46 : 30;
        if (d > maxThrow) {
          const ratio = maxThrow / d;
          sx = u.x + (sx - u.x) * ratio;
          sz = u.z + (sz - u.z) * ratio;
        }
        const cPos = clampToMap(sx, sz, 4);
        spawnSmokeCloud(state, u.faction, cPos.x, cPos.z, u.isVehicle ? 18 : 14, 24);
        recordTactic(state, cmdObj, u);
      }
      continue;
    }

    if (kind === 'CALL_OFFMAP') {
      const faction = cmdObj.faction;
      if (faction !== 'orelia' && faction !== 'severia') continue;
      const fState = state.factions[faction];
      const strikeKind = cmdObj.strikeKind === 'smoke' ? 'smoke' : 'he';
      if (strikeKind === 'he') {
        if (fState.offmap.he <= 0 || fState.offmap.heCooldown > 0) continue;
        fState.offmap.he -= 1;
        fState.offmap.heCooldown = 6.0;
      } else {
        if (fState.offmap.smoke <= 0 || fState.offmap.smokeCooldown > 0) continue;
        fState.offmap.smoke -= 1;
        fState.offmap.smokeCooldown = 4.0;
      }

      const pos = clampToMap(Number(cmdObj.x) || 0, Number(cmdObj.z) || 0, 8);
      const { caliberMm, delaySec, shellsCount, radius, scatter } = strikeProfile(faction, strikeKind);

      // A scheduled opening barrage spends its charge when the plan is
      // accepted. Its delay travels with the ordinary recorded command.
      const delayTicks = isLaurelGate && strikeKind === 'smoke' && Number.isSafeInteger(cmdObj.delayTicks)
        ? Math.max(0, Math.min(cmdObj.delayTicks, 60 * SIM_TICK_RATE)) : 0;
      const arrival=state.tick+delayTicks+Math.round(delaySec*SIM_TICK_RATE);
      const run=state.battlefieldVersion>=3 && strikeKind==='he'
        ? airPlan(faction,pos.x,pos.z,cmdObj.flight==='strafe',
            state.battlefieldVersion>=4 || Number.isInteger(cmdObj.axis) ? cmdObj.axis : 0) : null;
      if (run) Object.assign(pos,run);
      const guns=run?.flight==='strafe';
      const paired=guns && state.battlefieldVersion>=4;
      const strike={
        id: `strike_${state.nextEntityId++}`,
        faction,
        strikeKind,
        caliberMm,
        x: pos.x,
        z: pos.z,
        radius, scatter,
        ...(run ? {...run,impactTick:arrival} : {}),
        ...(guns ? {radius:GUN_PASS.radius,scatter:GUN_PASS.scatter,caliberMm:30} : {}),
        shellsLeft: guns ? GUN_PASS.count : shellsCount,
        nextShellTick: arrival,
        ...(paired ? {pass:1} : {})
      };
      state.pendingStrikes.push(strike);
      if (paired) {
        // A single recorded order buys both aircraft. The wingman follows
        // the marked line, even if the target moves after the lead pass.
        const second=arrival+Math.round(GUN_PASS.spacingSeconds*SIM_TICK_RATE);
        state.pendingStrikes.push({...strike,id:`strike_${state.nextEntityId++}`,
          pass:2,leadId:strike.id,impactTick:second,nextShellTick:second});
      }

      state.events.push({
        type: 'OFFMAP_CALLED',
        faction,
        strikeKind,
        caliberMm,
        x: pos.x,
        y: getElevationAt(pos.x, pos.z,state),
        z: pos.z,
        ...(run ? {...run,caliberMm:guns?30:caliberMm} : {}),
        impactDelaySec: delaySec + delayTicks / SIM_TICK_RATE
      });
      if (cmdObj.aiTag) recordFactionTactic(state, cmdObj);
      continue;
    }

    if (kind === 'ORDER_UNITS' && cmdObj.objectiveId && state.phase==='battle') {
      const orders = resolveObjectiveOrder(state, cmdObj);
      if (cmdObj.aiTag) for (const order of orders) {
        order.aiTag = cmdObj.aiTag;
        // Preserve the flag after resolution without resolving the leg again.
        order.aiObjectiveId = cmdObj.objectiveId;
        order.aiReason = cmdObj.aiReason;
        order.aiSmoke = cmdObj.aiSmoke;
        order.aiMeta = cmdObj.aiMeta;
      }
      processCommands(state, orders, onlyUnitId);
      continue;
    }

    if (kind === 'ORDER_UNITS') {
      const ids = Array.isArray(cmdObj.unitIds) ? cmdObj.unitIds : [];
      const orderType = cmdObj.orderType || 'MOVE';
      if (orderType === 'FIRE' || orderType === 'SMOKE_FIRE') {
        if (state.phase !== 'battle') continue;
        const point = cmdObj.targetUnitId
          ? state.units.find(t => t.id === cmdObj.targetUnitId && t.alive)
          : Number.isFinite(cmdObj.x) && Number.isFinite(cmdObj.z) ? clampToMap(cmdObj.x, cmdObj.z, 0) : null;
        for (const u of state.units) {
          if (!u.alive || u.crewOut || u.isConvoy || u.carrierId || !ids.includes(u.id) || u.faction !== cmdObj.faction) continue;
          if (orderType === 'SMOKE_FIRE' && u.crewWeapon !== 'mortar') continue;
          if (u.moraleState === 'Panicked' || u.moraleState === 'Routed') {
            rejectOrder(state, u, 'BROKEN');
            continue;
          }
          const solution = point && fireSolution(state, u, point, orderType);
          if ((u.boardTargetId || u.pickupTeamId) && (!solution || solution.reason)) {
            rejectOrder(state, u, solution?.reason || 'NO_CONTACT');
            continue;
          }
          replaceBoardOrder(state,u);
          // A fire order never creates a path, even if the target is unreachable.
          u.waypoints.length = 0;
          u.targetFacingYaw = u.hullYaw;
          activateLeg(u, 'IDLE', null);
          if (!solution || solution.reason) {
            rejectOrder(state, u, solution?.reason || 'NO_CONTACT');
            continue;
          }
          if (u.garrisonBuildingId) u.windowYaw = Math.atan2(point.x-u.x, point.z-u.z);
          endEscort(u);
          setFireOrder(state, u, point, orderType, solution);
          recordTactic(state, cmdObj, u);
        }
        continue;
      }
      // Only new, explicitly marked X orders use the open-ground assault.
      // Older tapes with an infantry target retain their original route.
      const closeContact = orderType === 'ASSAULT' && cmdObj.closeContact === true;
      const seeking = orderType === 'SEEK_COVER';
      const deploySneak = orderType === 'SNEAK' && state.phase === 'deploy';
      const hasPoint = Number.isFinite(Number(cmdObj.x)) && Number.isFinite(Number(cmdObj.z));
      if ((seeking || (orderType === 'SNEAK' && !deploySneak)) && (state.phase !== 'battle' || !cmdObj.faction ||
          !Number.isFinite(cmdObj.x) || !Number.isFinite(cmdObj.z))) continue;
      const focus = (orderType === 'ATTACK_MOVE' || orderType === 'MOVE') && cmdObj.targetUnitId;
      const targetUnit = (focus || orderType === 'ASSAULT') && cmdObj.targetUnitId
        ? state.units.find((u) => u.id === cmdObj.targetUnitId && u.alive)
        : null;
      if (focus && !targetUnit) continue;
      if (state.phase === 'deploy' && !hasPoint && !cmdObj.buildingId && !deploySneak && orderType !== 'STOP') continue;

      // Check if clicking near a garrisonable building
      const baseX = Number.isFinite(Number(cmdObj.x))
        ? Number(cmdObj.x)
        : targetUnit
          ? targetUnit.x
          : 0;
      const baseZ = Number.isFinite(Number(cmdObj.z))
        ? Number(cmdObj.z)
        : targetUnit
          ? targetUnit.z
          : 0;

      const clickedBuilding = (isPostId(cmdObj.buildingId) || orderType==='GARRISON'
        ? garrisonSites(state) : state.buildings).find(b =>
        b.garrisonable && b.state !== 'rubbled' &&
        (cmdObj.buildingId ? b.id === cmdObj.buildingId : isInsideBuilding(b, baseX, baseZ, 3.5)));

      let selected = state.units.filter(
        (u) =>
          u.alive && !u.crewOut && !u.isConvoy && !u.carrierId &&
          ids.includes(u.id) && (!(seeking || orderType === 'SNEAK') || canEnter(u)) &&
          (!cmdObj.faction || u.faction === cmdObj.faction) &&
          u.moraleState !== 'Routed' &&
          u.moraleState !== 'Panicked'
      );
      // A group advance keeps the pair together. Orders to the team
      // alone take precedence over the standing escort.
      if (!focus && !clickedBuilding && ['MOVE','ATTACK_MOVE','FAST_MOVE','REVERSE'].includes(orderType))
        selected=selected.filter(u=>!u.escortId || !selected.some(v=>v.id===u.escortId));
      if (selected.length === 0) continue;

      if (deploySneak && !hasPoint) {
        const prone = typeof cmdObj.prone === 'boolean' ? cmdObj.prone : selected.some(u => !u.deployProne);
        for (const u of selected) {
          setDeployProne(u, prone);
          evaluateDeployCover(state, u);
        }
        continue;
      }

      // Validate all riders and paths before starting a shared departure.
      let pickup;
      if (orderType==='RIDE') {
        const car=selected.find(u=>u.seats);
        if (!car || state.phase!=='battle' || !cmdObj.faction || cmdObj.queue ||
            !Number.isFinite(cmdObj.x) || !Number.isFinite(cmdObj.z)) continue;
        if (approachingTeams(state,car).length) { rejectOrder(state,car,'HALT_FIRST'); continue; }
        if (!car.passengerId || selected.length>1) {
          pickup=selected.filter(u=>!u.isVehicle);
          const problem=pickup.map(t=>boardingProblem(state,t,car)).find(Boolean);
          const seats=pickup.reduce((n,t)=>n+t.aliveCount,0);
          if (problem || !pickup.length || pickup.length!==selected.length-1 ||
              seats>inspectTransport(state,null,car).freeSeats) {
            rejectOrder(state,car,problem || 'NO_SEATS'); continue;
          }
        }
        selected=[car];
      }
      const trench=cmdObj.trenchId && orderType==='MOVE' && !focus && !clickedBuilding &&
        selected.every(trenchTeam) && trenchAtPointer(state,cmdObj);
      const positions=trench && trench.id===cmdObj.trenchId && trenchPositions(state,trench,cmdObj,selected);
      const sites = seeking && seekCoverPoints(state, selected, baseX, baseZ);
      // Tag only legs of a shared ground advance. Another order, arriving or
      // falling back automatically breaks the pair, even with queued orders.
      const advance = state.pairVersion>=2 && orderType==='ATTACK_MOVE' && !focus && !clickedBuilding
        ? selected.filter(u=>getUnitDefinition(u.typeId).fireteams) : [];
      // Formation spread across multiple ordered units
      const avgX = selected.reduce((acc, u) => acc + u.x, 0) / selected.length;
      const avgZ = selected.reduce((acc, u) => acc + u.z, 0) / selected.length;
      const moveHeading =
        typeof cmdObj.facingYaw === 'number' && Number.isFinite(cmdObj.facingYaw)
          ? normalizeAngle(cmdObj.facingYaw)
          : Math.atan2(baseX - avgX, baseZ - avgZ);
      const rightX = Math.cos(moveHeading);
      const rightZ = -Math.sin(moveHeading);
      const spreadGroup=state.battlefieldVersion>=4 && state.phase==='battle' &&
        (orderType==='GARRISON' || clickedBuilding && (orderType==='MOVE' || orderType==='ASSAULT')) &&
        selected.filter(canEnter).length>1;
      let perimeterFor;
      const file = state.battlefieldVersion && state.phase==='battle' && !focus && !clickedBuilding &&
        ['MOVE','ATTACK_MOVE','FAST_MOVE'].includes(orderType) && vehicleFile(state,selected,baseX,baseZ,cmdObj.queue);

      for (let i = 0; i < selected.length; i++) {
        const u = selected[i];
        // Hovering a later team needs earlier reservations, never later ones.
        if (spreadGroup && onlyUnitId && selected[i-1]?.id===onlyUnitId) break;
        if (onlyUnitId && u.id !== onlyUnitId && orderType !== 'GARRISON' && !clickedBuilding) continue;

        if (orderType === 'STOP') {
          endEscort(u);
          if (state.repairVersion>=2 && u.variant==='engineer') u.repairInPlace=true;
          replaceBoardOrder(state,u,true);
          u.autoDeploy=false;
          u.fireOrder = null;
          u.order = 'IDLE';
          u.waypoints.length = 0;
          u.targetFacingYaw = u.hullYaw;
          u.targetUnitId = null;
          recordTactic(state, cmdObj, u);
          continue;
        }

        if (state.phase === 'deploy') {
          // A group sent to one house shares its capacity, without formation offsets.
          const snap = cmdObj.allowGarrison !== false && clickedBuilding && canEnter(u);
          const offset = snap ? 0 : (i - (selected.length - 1) * .5) * 11;
          placeUnitInDeploy(state, u, baseX + rightX * offset, baseZ + rightZ * offset,
            snap || cmdObj.buildingId ? cmdObj.facingYaw : moveHeading, {
              buildingId: cmdObj.buildingId, allowGarrison: cmdObj.allowGarrison, setProne: deploySneak
            });
          continue;
        }

        const queued = appendingRoute(u,cmdObj.queue);
        const start = queued ? u.waypoints.at(-1) : u.garrisonBuildingId
          ? { x: u.x, z: u.z, buildingId: u.garrisonBuildingId } : u;
        let redirected;
        if (closeContact) {
          if (!hasContact(u.faction,targetUnit) || targetUnit.isVehicle || targetUnit.garrisonBuildingId) {
            rejectOrder(state,u,'NO_CONTACT');
            continue;
          }
          if (!queued && state.smokes.some(sm=>crossesSmoke(u,targetUnit,sm))) {
            rejectOrder(state,u,'BLOCKED');
            continue;
          }
          if (!carriesFrag(u) || !u.ammo || u.abandoned) {
            rejectOrder(state,u,'NO_WEAPON');
            continue;
          }
        }
        if (orderType !== 'SNEAK') u.deployProne = false;
        const deploy = orderType==='RIDE' || (u.passengerId && orderType==='ATTACK_MOVE' && !focus && !cmdObj.queue);
        let effectiveOrder = deploy ? 'ATTACK_MOVE' : orderType;
        let destX = baseX;
        let destZ = baseZ;
        let bldgId = null;

        const localRetreat = (orderType === 'FALLBACK' || orderType === 'REVERSE') &&
          (!Number.isFinite(Number(cmdObj.x)) || !Number.isFinite(Number(cmdObj.z)));
        const retreatExit = state.battlefieldVersion>=7 && localRetreat && !queued && u.garrisonBuildingId
          ? withdrawalExit(state,u,garrisonSite(state,u.garrisonBuildingId)) : null;
        if (effectiveOrder === 'FALLBACK' || effectiveOrder === 'REVERSE') {
          effectiveOrder = u.isVehicle ? 'REVERSE' : 'FALLBACK';
          // A fallback without a waypoint retreats toward the friendly edge.
          if (localRetreat && state.battlefieldVersion>=7) {
            const goal=towardHome(state,u,55,retreatExit || u);
            destX=goal.x;
            destZ=goal.z;
          } else if (localRetreat) {
            const homeDirZ = u.faction === 'orelia' ? 1 : -1;
            destX = u.x;
            destZ = u.z + homeDirZ * 55;
          }
        }

        const enemy = targetUnit && targetUnit.faction !== u.faction ? targetUnit : null;
        const stormVehicle = orderType === 'ASSAULT' && enemy?.isVehicle;
        if (stormVehicle && (!canAssaultVehicle(u) || !hasContact(u.faction,enemy))) {
          rejectOrder(state,u,canAssaultVehicle(u)?'NO_CONTACT':'NO_CHARGE',enemy.id);
          continue;
        }
        if (u.immobilized && !(focus && enemy && canEngage(state,u,enemy))) {
          rejectOrder(state,u,'IMMOBILIZED');
          continue;
        }
        if (focus && enemy && isOrdnance(u)) {
          // A right-click on a contact should never drag a mortar or wheeled
          // piece forward to try to find a firing position.
          const solution = fireSolution(state, u, enemy);
          if (solution.reason) rejectOrder(state, u, solution.reason, enemy.id);
          else {
            u.waypoints.length = 0;
            u.targetFacingYaw = u.hullYaw;
            activateLeg(u, 'IDLE', null);
            setFireOrder(state, u, enemy, 'FIRE');
            recordTactic(state, cmdObj, u);
          }
          continue;
        }
        if (stormVehicle || closeContact) {
          destX=enemy.x;
          destZ=enemy.z;
        } else if (focus && enemy) {
          // A focused attack closes to effective range, never to point-blank
          // range with an unusable weapon. Preserve earlier orders on rejection.
          const origin = queued ? u.waypoints.at(-1) : u;
          const range = engagementRange(u, enemy, dist2D(origin.x, origin.z, enemy.x, enemy.z));
          if (!range) {
            rejectOrder(state, u, enemy.isVehicle && u.maxRockets ? 'NO_ROCKETS' : enemy.isVehicle && u.atgmAmmo > 0 ? 'MIN_RANGE' : 'NO_WEAPON', enemy.id);
            continue;
          }
          effectiveOrder = 'ATTACK_MOVE';
          destX = enemy.x;
          destZ = enemy.z;
          if (!queued && canEngage(state, u, enemy)) {
            replaceBoardOrder(state,u);
            endEscort(u);
            activateLeg(u, 'IDLE', enemy.id);
            u.waypoints.length = 0;
            u.targetFacingYaw = u.hullYaw;
            recordTactic(state, cmdObj, u);
            continue;
          }
        } else if (!u.isVehicle && (effectiveOrder === 'GARRISON' ||
            (clickedBuilding && (effectiveOrder === 'MOVE' || effectiveOrder === 'ASSAULT' ||
              (effectiveOrder==='ATTACK_MOVE' && cmdObj.buildingId))))) {
          const bTarget = clickedBuilding || (!cmdObj.buildingId && state.buildings.find(
            b => b.garrisonable && b.state !== 'rubbled' && dist2D(b.x, b.z, destX, destZ) < 28));
          if (!bTarget || !canEnter(u)) {
            rejectOrder(state, u, 'GARRISON_UNAVAILABLE', null, cmdObj.buildingId);
            continue;
          }
          // Reserve both places as orders are accepted. STOP, death and a
          // change of orders free a place without a separate reservation list.
          if (bookings(state,u,bTarget.id) >= GARRISON_CAPACITY) {
            if (spreadGroup) {
              perimeterFor ??= perimeter(state,bTarget,u.faction,infantryCoverAt,canTraverseRiver);
              redirected=perimeterFor(u,start,site=>{
                const yaw=cmdObj.facingYaw ?? Math.atan2(bTarget.x-site.x,bTarget.z-site.z);
                return buildTacticalWaypoints(state,u,site.x,site.z,site.buildingId ? 'GARRISON' : 'SEEK_COVER',
                  yaw,site.buildingId,start);
              });
            }
            if (!redirected) {
              rejectOrder(state,u,spreadGroup?'NO_ROUTE':'GARRISON_FULL',null,bTarget.id);
              continue;
            }
            const end=redirected.at(-1);
            bldgId=end.buildingId;
            effectiveOrder=end.orderType;
            state.events.push({type:'GARRISON_REDIRECT',faction:u.faction,unitId:u.id,buildingId:bTarget.id,
              assignedBuildingId:bldgId,x:end.x,z:end.z});
          } else {
            // The final waypoint controls entry. Preserve MOVE so the team
            // can bound on the approach without bounding on earlier legs.
            bldgId = bTarget.id;
            destX = bTarget.x;
            destZ = bTarget.z;
          }
        } else if (seeking) {
          const site = sites.get(u.id);
          if (!site) {
            rejectOrder(state, u, 'NO_ROUTE');
            continue;
          }
          destX = site.x;
          destZ = site.z;
        } else if (positions) {
          const point=positions.get(u.id);
          if (!point) {
            rejectOrder(state,u,'TRENCH_FULL');
            continue;
          }
          destX=point.x;
          destZ=point.z;
        } else if (file && !localRetreat) {
          const slot=file.get(u.id);
          destX=slot.x;
          destZ=slot.z;
        } else if (!localRetreat) {
          // Alternate short ranks around the requested point. The old
          // single line placed a ten-unit force more than 100 m apart.
          const columns = selected.length < 5 ? selected.length : Math.ceil(Math.sqrt(selected.length));
          const rows = Math.ceil(selected.length / columns);
          const row = Math.floor(i / columns);
          const count = Math.min(columns, selected.length - row * columns);
          const spread = (i % columns - (count-1) * .5) * 13;
          const depth = ((rows-1) * .5 - row) * 12;
          if (isOnBridge(baseX, baseZ) || isOnFord(baseX, baseZ)) {
            if (isLaurelGate) {
              const c = getCrossingAt(baseX, baseZ);
              const rank = Math.floor(i / 2) - (Math.ceil(selected.length / 2) - 1) * 0.5;
              const lat = selected.length === 1 ? 0 : (i % 2 ? 1 : -1) * Math.min(3.3, Math.max(0.6, (c?.halfWidth || 5) - 2));
              destX = baseX + (c ? rank * 8 * c.cos - lat * c.sin : 0);
              destZ = baseZ + (c ? rank * 8 * c.sin + lat * c.cos : 0);
            } else {
              // Compact two-abreast columns fit on the deck and stay inside the capture zone.
              const cx = getCrossingAt(baseX, baseZ).centerX;
              const rank = Math.floor(i / 2) - (Math.ceil(selected.length / 2) - 1) * 0.5;
              destX = selected.length === 1 ? baseX : cx + (i % 2 ? 3.3 : -3.3);
              destZ = baseZ + rank * 8;
            }
          } else {
            destX += rightX * spread - rightZ * depth;
            destZ += rightZ * spread + rightX * depth;
          }
        }

        if (u.garrisonBuildingId === bldgId && bldgId) {
          if (Number.isFinite(cmdObj.facingYaw)) {
            u.windowYaw = u.targetFacingYaw = normalizeAngle(cmdObj.facingYaw);
            u.fireOrder = null;
            u.targetUnitId = null;
            u.autoTargetId = null;
          }
          recordTactic(state, cmdObj, u);
          continue;
        }
        // Legacy amphibious orders aimed at a footbridge approach the
        // nearest bank. Only new pointer orders carry the deck constraint.
        if (!enemy && !localRetreat && u.isVehicle && (u.mobility !== 'amphibious'
          ? isOnFord(baseX, baseZ)
          : (cmdObj.footOnly || state.movementVersion >= 2) && isOnFootbridge(baseX, baseZ))) {
          rejectOrder(state, u, 'NO_ROUTE');
          continue;
        }
        if (onlyUnitId && u.id !== onlyUnitId && !spreadGroup) {
          if (bldgId) u.waypoints = [{ x: destX, z: destZ, orderType: effectiveOrder, facingYaw: null, buildingId: bldgId }];
          continue;
        }
        const facing = bldgId && !Number.isFinite(cmdObj.facingYaw)
          ? defaultWindowYaw(state,garrisonSite(state,bldgId),u) : cmdObj.facingYaw;
        const newWps = redirected || buildTacticalWaypoints(state, u, destX, destZ, effectiveOrder, facing, bldgId, retreatExit || start);
        if (!newWps.length) {
          rejectOrder(state, u, 'NO_ROUTE', enemy?.id, bldgId);
          continue;
        }
        // Only the short fallback toward home is legal while pinned.
        // Arbitrary map destinations and automatic rout paths must still stop.
        endEscort(u);
        if (state.repairVersion>=2 && u.variant==='engineer')
          u.repairInPlace = ['SNEAK','SEEK_COVER','FALLBACK'].includes(effectiveOrder);
        if (advance.length>=2) {
          const index=advance.indexOf(u);
          const buddy=index>=0 && advance[index^1];
          if (buddy && buddy.faction===u.faction) {
            for (const wp of newWps) wp.boundWith=buddy.id;
          }
        }
        if (positions) newWps.at(-1).trenchId=trench.id;
        if (stormVehicle) for (const wp of newWps) wp.vehicleId=enemy.id;
        if (closeContact) for (const wp of newWps) wp.contactId=enemy.id;
        if (localRetreat) for (const wp of newWps) wp.breakContact = true;
        if (queued) {
          newWps[0].activate = { targetUnitId: enemy?.id || null };
          u.waypoints.push(...newWps);
        } else {
          if (u.garrisonBuildingId) ungarrisonUnit(state, u, retreatExit);
          if (pickup) {
            const routes = pickup.map(team=>planApproach(state,team,u));
            if (routes.some(route=>!route)) continue;
            pickup.forEach((team,j)=>startBoardApproach(state,team,u,routes[j]));
            u.pickupTeamId = pickup[0].id;
            u.pickupRoute = newWps;
            u.autoDeploy = true;
            recordTactic(state, cmdObj, u);
            continue;
          }
          replaceBoardOrder(state,u);
          u.waypoints = newWps;
          activateLeg(u, effectiveOrder, enemy?.id || null);
          if (deploy) u.autoDeploy=true;
        }
        recordTactic(state, cmdObj, u);
      }
    }
  }
}

// Allied spotting shares contacts, but the firing unit still needs a clear
// line of fire, the correct ammunition and an appropriate weapon.
export function engagementRange(unit, target, distance = dist2D(unit.x, unit.z, target.x, target.z)) {
  if (unit.crewOut) return 0;
  const def = getUnitDefinition(unit.typeId);
  if (isOrdnance(unit)) return !unit.abandoned && unit.ammo && distance >= def.minRange ? def.mainRange : 0;
  if (target.isVehicle && unit.atgmAmmo > 0 && distance >= 32 && def.atgmRange) return def.atgmRange;
  // Distinguish a vehicle silhouette from identifying individual infantry.
  // Long-range weapons can still put area fire on a reported position.
  if (!unit.ammo && unit.coaxAmmo && !target.isVehicle) return 170;
  // Soft-skinned fuel trucks are vulnerable to sustained small-arms fire.
  if ((target.isConvoy || target.variant==='supply') && unit.ammo && (!unit.isVehicle || unit.variant==='cavalry'))
    return Math.min(def.rifleRange || def.mainRange, 135);
  if (unit.variant==='cavalry' && target.isVehicle) return 0;
  if (unit.isVehicle) return unit.ammo > 0 ? (target.isVehicle ? def.mainRange : Math.min(def.mainRange, 170)) : 0;
  if (target.isVehicle) return unit.rockets ? def.lightAtRange || 0 : 0;
  if (unit.ammo && target.id && hasSniper(unit)) return def.sniperRange;
  if (unit.ammo > 0) return Math.min(def.rifleRange, unit.variant === 'support' ? 180 : 155);
  return unit.breachCharges > 0 ? Math.min(59, def.breachRange) : 0;
}

export function canEngage(state, unit, target, distance = dist2D(unit.x, unit.z, target.x, target.z)) {
  const range = engagementRange(unit, target, distance);
  return range > 0 && distance <= range && (unit.crewWeapon === 'mortar' || hasClearShot(state, unit, target));
}

export const AREA_FIRE_SECONDS = 12;
export const RELAY_FIRE_SECONDS = 4;
export const RELAY_LINK_RANGE = COMMAND_RADIUS;
const COAX_LOAD = 100;
export const CRATE_REACH = 16.5;
export function lowAmmo(u) {
  return u.ammo < u.maxAmmo * .28;
}

function setFireOrder(state, u, point, orderType, solution) {
  u.holdFire = false;
  if (solution?.relay) {
    // Copy only the firing point and the friendly radio link. The order
    // must never acquire or remember an enemy ID after this handoff.
    u.fireOrder={...solution.target,relay:solution.relay,observerId:solution.observerId,
      targetUnitId:null,untilTick:state.tick+RELAY_FIRE_SECONDS*SIM_TICK_RATE};
    return;
  }
  const salvo = u.crewWeapon === 'mortar' || (u.crewWeapon === 'gun' && !point.id);
  u.fireOrder = { x:point.x, z:point.z, targetUnitId:point.id || null,
    untilTick:point.id || salvo ? 0 : state.tick + AREA_FIRE_SECONDS * SIM_TICK_RATE };
  if (isOrdnance(u)) {
    u.fireOrder.orderType = orderType;
    if (salvo) u.fireOrder.roundsLeft = orderType === 'SMOKE_FIRE' ? 1 : Math.min(2, u.ammo);
    u.aimReadyTick = state.tick + Math.ceil(SIM_TICK_RATE * .55);
  }
}

// Only a deliberate order on an identified infantry contact can open this
// exception. Recheck both physical rays, allowing one intervening cloud but
// no other obstruction. A shooter inside its own screen still cannot aim.
function singleScreen(state,unit,target,burstPort=null) {
  // An area burst leaves one opening. A second squad in the beaten zone
  // cannot be reached through another window or back through our own wall.
  if (burstPort && (target.x-burstPort.x)*Math.sin(burstPort.yaw) +
      (target.z-burstPort.z)*Math.cos(burstPort.yaw) <= 0) return false;
  const screen={cloud:null,burstPort};
  return !shotObstruction(state,unit,target,null,screen) && !!screen.cloud;
}

function relaySolution(state,unit,target,range,order) {
  if (!(state.relayVersion>=2) || !unit.alive || unit.carrierId || !unit.ammo ||
      !(getUnitDefinition(unit.typeId)?.fireteams || unit.crewWeapon==='mg') ||
      target.isVehicle || target.carrierId || !singleScreen(state,unit,target)) return null;
  const observer=state.units.find(o=>o.faction===unit.faction && o.alive && !o.carrierId &&
    (!order || o.id===order.observerId) && (o.hasReconDrone || o.variant==='recon') &&
    !o.stunnedTicks && !['Pinned','Panicked','Routed'].includes(o.moraleState) &&
    dist2D(unit.x,unit.z,o.x,o.z)<=RELAY_LINK_RANGE && hasLineOfSight(state,o,target));
  if (!observer) return null;
  const aim={x:target.x,y:target.y,z:target.z,area:true,isVehicle:false,
    garrisonBuildingId:target.garrisonBuildingId || null};
  return {range,reason:null,radius:12,target:aim,breachShot:false,
    relay:observer.hasReconDrone?'Drone':'Recon',observerId:observer.id};
}

// The pointer preview and authoritative simulation use the same firing test.
// A terrain order never consults hidden occupants to pick an aim point.
export function fireSolution(state, unit, point, orderType = 'FIRE') {
  if (unit.crewOut) return {range:0,target:point,reason:'NO_WEAPON'};
  const def = getUnitDefinition(unit.typeId);
  const direct = Boolean(point.id);
  if (point.relay && point===unit.fireOrder) {
    const range=engagementRange(unit,point);
    const inRange=range && dist2D(unit.x,unit.z,point.x,point.z)<=range;
    const link=inRange && relaySolution(state,unit,point,range,point);
    return link || {range,radius:12,target:point,reason:!range?'NO_WEAPON':inRange?'BLOCKED':'OUT_OF_RANGE'};
  }
  let target = point;
  if (!direct) {
    const building = state.buildings.find(b => !b.passable && b.state !== 'rubbled' && isInsideBuilding(b, point.x, point.z));
    target = { x:point.x, z:point.z, y:getElevationAt(point.x,point.z,state),
      garrisonBuildingId:building?.id, area:true, isVehicle:false };
    if (building && (state.battlefieldVersion>=6 || building.kind==='bunker')) target.breachable=true;
  }
  const distance = dist2D(unit.x, unit.z, target.x, target.z);
  if (isOrdnance(unit)) {
    const solution = crewSolution(unit, def, target, distance, orderType, state.missileVersion);
    if (direct && (!target.alive || unit.faction === target.faction ||
        !(unit.faction === 'orelia' ? target.spottedByOrelia : target.spottedBySeveria))) solution.reason = 'NO_CONTACT';
    else if (!solution.reason && unit.crewWeapon === 'gun') solution.reason = shotObstruction(state, unit, target);
    return solution;
  }
  const breachShot = unit.breachCharges>0 && distance<=(def.breachRange || 95) &&
    (direct ? !target.isVehicle && !!(target.garrisonBuildingId || target.cover>=.45 || distance<60) : !!target.breachable);
  const range = direct ? engagementRange(unit, target, distance)
    : breachShot && !unit.ammo ? def.breachRange : unit.ammo > 0 ? (def.mainRange || def.rifleRange || 0) : unit.coaxAmmo ? 170 : 0;
  const radius = direct ? 0 : breachShot ? 13 : def.mainWeapon === 'cannon_125mm' && unit.ammo ? 13.5 : 12;
  let reason = null;
  if (direct && (!target.alive || unit.faction === target.faction ||
      !(unit.faction === 'orelia' ? target.spottedByOrelia : target.spottedBySeveria))) reason = 'NO_CONTACT';
  else if (direct && target.isVehicle && unit.maxRockets && !unit.rockets &&
      !(state.mortarVersion>=2 && (target.isConvoy || target.variant==='supply') && unit.ammo)) reason = 'NO_ROCKETS';
  else if (!range) reason = target.isVehicle && unit.atgmAmmo > 0 && distance < 32 ? 'MIN_RANGE' : 'NO_WEAPON';
  else if (distance > range) reason = 'OUT_OF_RANGE';
  else reason = shotObstruction(state, unit, target);
  if (direct && reason==='BLOCKED' && orderType==='FIRE') {
    // The observer can direct carbine suppression, never a scoped shot through smoke.
    const link=hasSniper(unit) && distance>def.rifleRange ? null :
      relaySolution(state,unit,target,hasSniper(unit) ? def.rifleRange : range);
    if (link) return link;
  }
  return {range, reason, radius, target, breachShot,
    ...(direct && !reason && !target.isVehicle && distance>=45 && hasSniper(unit) ? {sniperShot:true} : {})};
}

function spawnSmokeCloud(state, faction, x, z, radius = 18, durationSec = 26) {
  const smokeId = `smoke_${state.nextEntityId++}`;
  const ttl = Math.round(durationSec * SIM_TICK_RATE);
  state.smokes.push({
    id: smokeId,
    faction,
    x,
    z,
    radius: radius * 0.45,
    maxRadius: radius,
    ttl,
    maxTtl: ttl,
    density: 1.0
  });
  state.events.push({
    type: 'SMOKE_POP',
    smokeId,
    faction,
    x,
    y: getElevationAt(x, z,state),
    z,
    radius,
    durationSec
  });
}

function refreshOfficerAuras(state) {
  const officers = state.units.filter((u) => u.alive && !u.carrierId && u.isOfficer);
  for (const u of state.units) {
    if (!u.alive) {
      u.inOfficerAura = false;
      continue;
    }
    let linked = false;
    for (const off of officers) {
      if (off.faction === u.faction && dist2D(u.x, u.z, off.x, off.z) <= off.commandRadius) {
        linked = true;
        break;
      }
    }
    u.inOfficerAura = linked;
  }
}

function opticalRange(viewer) {
  return (viewer.sightRange || 190) * (componentInfo(viewer)?.sight ?? 1);
}

function maximumSight(viewer) {
  return opticalRange(viewer) + (viewer.garrisonBuildingId ? 35 : 0);
}

function hasLineOfSight(state, viewer, target, targetCache = null) {
  if (viewer.crewOut) return false;
  const dx = target.x - viewer.x;
  const dz = target.z - viewer.z;
  const distSq = dx * dx + dz * dz;
  let maxSight = opticalRange(viewer);
  // Upper-bound distance rejection before canWatch/watching/getTerrainTypeAt:
  // effectiveSight = maxSight * (1 - conceal) is strictly <= maxSight (and <= maxSight + 35 in buildings).
  const upperSight = viewer.garrisonBuildingId ? maxSight + 35 : maxSight;
  if (distSq > upperSight * upperSight) return false;
  if (!canWatch(state, viewer, target)) return false;
  if (viewer.garrisonBuildingId) {
    if (watching(viewer, target)) {
      if (!isPostId(viewer.garrisonBuildingId)) maxSight += 35;
    } else if (!target.firingRevealTicks && viewer.recentAttackerId !== target.id) {
      maxSight = Math.min(maxSight, flankSight(garrisonSite(state, viewer.garrisonBuildingId)));
    }
  }
  if (distSq > maxSight * maxSight) return false;
  const dist = Math.hypot(dx, dz);
  if (dist > maxSight) return false;

  // A muzzle flash reveals the shooter more readily, but it cannot remove
  // the trees or masonry shielding the squad. Spotters get a modest advantage.
  const creeping = targetCache ? targetCache.creeping : (target.order === 'SNEAK' && canEnter(target));
  // A sentry watching the wrong side can still hear a squad at the door.
  // An escort looking the other way can also spot and share the contact.
  if (creeping && !target.firingRevealTicks && dist > 8 &&
      (viewer.garrisonBuildingId || viewer.crewWeapon === 'mg') && behindWatch(viewer, target)) return false;

  let baseConceal;
  if (targetCache) {
    if (!targetCache.hasConceal) {
      const def = getUnitDefinition(target.typeId);
      const moving = target.speed > 1.2 && !creeping;
      const firing = target.firingRevealTicks > 0;
      const terrain = getTerrainTypeAt(target.x, target.z);
      const enclosure = isPostId(target.garrisonBuildingId) ? .21 : target.garrisonBuildingId ? .40 : terrain === 'forest' ? .46 : hedgeConcealment(target);
      const concealment = enclosure * (firing ? .70 : moving ? .82 : 1);
      const signature = (def?.stealth || .1) * (firing ? .15 : moving ? .55 : 1);
      const low = creeping && !firing ? (terrain === 'asphalt' || terrain === 'mud_road' || terrain === 'bridge' ? .06 : .17) : 0;
      targetCache.baseConceal = concealment + signature + low;
      targetCache.hasConceal = true;
    }
    baseConceal = targetCache.baseConceal;
  } else {
    const def = getUnitDefinition(target.typeId);
    const moving = target.speed > 1.2 && !creeping;
    const firing = target.firingRevealTicks > 0;
    const terrain = getTerrainTypeAt(target.x, target.z);
    const enclosure = isPostId(target.garrisonBuildingId) ? .21 : target.garrisonBuildingId ? .40 : terrain === 'forest' ? .46 : hedgeConcealment(target);
    const concealment = enclosure * (firing ? .70 : moving ? .82 : 1);
    const signature = (def?.stealth || .1) * (firing ? .15 : moving ? .55 : 1);
    // Low movement matters most at the edge of vegetation. On a bare road
    // a prone figure is still visible, and a recent shot defeats the benefit.
    const low = creeping && !firing ? (terrain === 'asphalt' || terrain === 'mud_road' || terrain === 'bridge' ? .06 : .17) : 0;
    baseConceal = concealment + signature + low;
  }
  // A settled spotter resolves exposed soldiers out to the team's optical range.
  // This never bypasses the terrain, wall or smoke ray below.
  if (viewer.sniperAimTicks!=null && viewer.soldiers[1].alive && viewer.speed<.25 &&
      !target.isVehicle && !creeping && !target.garrisonBuildingId && target.cover<=.22 && baseConceal<=.26)
    baseConceal *= .05;
  const conceal = Math.min(.76, baseConceal * (viewer.hasReconDrone ? .78 : 1));
  const effectiveSight = maxSight * (1 - conceal);
  if (dist > effectiveSight) return false;
  return hasClearShot(state, viewer, target);
}

export function hasClearShot(state, viewer, target) {
  return !shotObstruction(state, viewer, target);
}

// Normal weapon and spotting checks bail out at the first denial. An aiming
// preview asks the same checks to retain the nearest intersection on the ray.
export function shotBlockPoint(state, viewer, target) {
  const hit = { t:Infinity };
  const reason = shotObstruction(state,viewer,target,hit);
  if (!reason) return null;
  const origin=hit.port || viewer;
  return {reason,t:hit.t,x:origin.x+(target.x-origin.x)*hit.t,z:origin.z+(target.z-origin.z)*hit.t};
}

export function sampleDeployLosArc(state, originX, originZ, centerYaw, range = 200,
    halfAngleRad = Math.PI * .35, rays = 36, opts = {}) {
  range = Math.max(10, Number(range) || 200);
  const rayCount = Math.max(3, Math.min(128, Math.round(Number(rays) || 36)));
  const half = Math.max(.02, Math.min(Math.PI, Number(halfAngleRad) || Math.PI * .35));
  const b = opts.garrisonBuildingId && state.buildings.find(item => item.id === opts.garrisonBuildingId);
  const originY = Number.isFinite(opts.originY) ? opts.originY :
    b ? getElevationAt(b.x, b.z,state) + Math.min(7.5, b.stories * 2.1) : getElevationAt(originX, originZ,state);
  const viewer = { x: originX, z: originZ, y: originY, garrisonBuildingId: opts.garrisonBuildingId || null };
  const result = [];
  // Clip the ray parameter, keeping both coordinates on the chosen bearing.
  function edgeDistance(origin, direction, min, max) {
    if (direction === 0) return Infinity;
    return ((direction > 0 ? max - 2 : min + 2) - origin) / direction;
  }
  for (let i = 0; i < rayCount; i++) {
    const angle = half >= Math.PI - 1e-4 ? i / rayCount * 2 * Math.PI - Math.PI :
      (i / (rayCount - 1) * 2 - 1) * half;
    const yaw = normalizeAngle(centerYaw + angle);
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const rayRange = Math.max(0, Math.min(range,
      edgeDistance(originX, dx, MAP_BOUNDS.minX, MAP_BOUNDS.maxX),
      edgeDistance(originZ, dz, MAP_BOUNDS.minZ, MAP_BOUNDS.maxZ)));
    const endX = originX + dx * rayRange, endZ = originZ + dz * rayRange;
    const target = { x: endX, z: endZ, y: getElevationAt(endX, endZ,state), garrisonBuildingId: null };
    const block = shotBlockPoint(state, viewer, target);
    const hitX = block?.x ?? endX, hitZ = block?.z ?? endZ;
    result.push({ yaw, endX, endZ, hitX, hitZ, rayRange, clearDist: dist2D(originX, originZ, hitX, hitZ),
      blocked: Boolean(block), reason: block?.reason ?? null });
  }
  return { originX, originZ, originY, centerYaw: normalizeAngle(centerYaw), range, halfAngleRad: half, rays: result };
}

function shotObstruction(state, viewer, target, hit = null, screen = null) {
  const blocked=rayObstruction(state,viewer,target,hit,screen);
  if (blocked || !viewer.garrisonBuildingId || !(state.garrisonVersion>=2)) return blocked;
  // The building center and the actual opening must both see out. A shifted
  // muzzle cannot peek around a wall or past haze that concealed the squad.
  const port=screen?.burstPort ? {...screen.burstPort} : firingPort(garrisonSite(state,viewer.garrisonBuildingId),target);
  if (!port) return null;
  port.y=viewer.y;
  port.garrisonBuildingId=viewer.garrisonBuildingId;
  if (hit) hit.port=port;
  return rayObstruction(state,port,target,hit,screen);
}

function crossesSmoke(viewer, target, sm) {
  return sm.density >= .25 &&
    segmentCircleDistSq(viewer.x,viewer.z,target.x,target.z,sm.x,sm.z) <= (sm.radius*.92)**2;
}

function rayObstruction(state, viewer, target, hit, screen) {
  const dx = target.x - viewer.x, dz = target.z - viewer.z;
  const rayLengthSq = dx * dx + dz * dz || 1;
  const sample = hit && {};
  for (const sm of state.smokes) {
    if (!crossesSmoke(viewer,target,sm)) continue;
    const r = sm.radius * 0.92;
    if (screen) {
      if ((screen.cloud && screen.cloud!==sm) || dist2D(viewer.x,viewer.z,sm.x,sm.z)<=r ||
          dist2D(target.x,target.z,sm.x,sm.z)<=r) return 'BLOCKED';
      screen.cloud=sm;
      continue;
    }
    if (!hit) return 'BLOCKED';
    const x = sm.x-viewer.x, z = sm.z-viewer.z;
    const projected = (x*dx+z*dz)/rayLengthSq;
    const delta = Math.sqrt(Math.max(0,projected*projected-(x*x+z*z-r*r)/rayLengthSq));
    hit.t = Math.min(hit.t,Math.max(0,projected-delta));
  }

  const viewerElev = (viewer.y ?? getElevationAt(viewer.x,viewer.z,state)) + 2.2;
  const targetElev = (target.y ?? getElevationAt(target.x,target.z,state)) + 2.0;
  const rayMinX = viewer.x < target.x ? viewer.x : target.x;
  const rayMaxX = viewer.x > target.x ? viewer.x : target.x;
  const rayMinZ = viewer.z < target.z ? viewer.z : target.z;
  const rayMaxZ = viewer.z > target.z ? viewer.z : target.z;
  // Pop low bits first to retain building order. A nullish mask uses the
  // original scalar scan. A zero mask means no footprint intersects.
  let mask = buildingCandidates?.(state.buildings,rayMinX,rayMaxX,rayMinZ,rayMaxZ);
  for (let i = 0; mask == null ? i < state.buildings.length : mask; i++) {
    if (mask) {
      i = 31 - Math.clz32(mask & -mask);
      mask &= mask - 1;
    }
    const b = state.buildings[i];
    if (b.passable || b.state === 'rubbled') continue;
    if (viewer.garrisonBuildingId === b.id || target.garrisonBuildingId === b.id) continue;
    if (mask == null) {
      const reach = (b.width + b.depth) * 0.5;
      if (b.x + reach < rayMinX || b.x - reach > rayMaxX || b.z + reach < rayMinZ || b.z - reach > rayMaxZ) continue;
    }
    if (!segmentIntersectsBox2D(viewer.x,viewer.z,target.x,target.z,b,0,sample)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - viewer.x) * dx + (b.z - viewer.z) * dz) / rayLengthSq));
    if (b.height + getElevationAt(b.x, b.z,state) < viewerElev + t * (targetElev - viewerElev)) continue;
    if (!hit) return 'BLOCKED';
    hit.t = Math.min(hit.t,sample.t);
  }

  const terrain = terrainObstruction(state,viewer,target,sample);
  if (!hit) return terrain;
  if (terrain && sample.t < hit.t) {
    hit.t = sample.t;
    return terrain;
  }
  return Number.isFinite(hit.t) ? 'BLOCKED' : null;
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

function refreshSpotting(state) {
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

  spotTargets(state, oreliaUnits, severiaUnits, 'orelia', 'spottedByOrelia');
  spotTargets(state, severiaUnits, oreliaUnits, 'severia', 'spottedBySeveria');
}

function spotTargets(state, viewers, targets, faction, flag) {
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

function updateMoraleAndStamina(state, unit) {
  // Decay firing reveal & cooldowns
  if (unit.firingRevealTicks > 0) unit.firingRevealTicks -= 1;
  if (unit.stunnedTicks > 0) unit.stunnedTicks--;
  if (unit.weaponCooldown > 0) unit.weaponCooldown = Math.max(0, unit.weaponCooldown - SIM_DT);
  if (unit.atgmCooldown > 0) unit.atgmCooldown = Math.max(0, unit.atgmCooldown - SIM_DT);
  if (unit.smokeCooldown > 0) unit.smokeCooldown = Math.max(0, unit.smokeCooldown - SIM_DT);

  const auraMult = unit.inOfficerAura ? 1 + RECOVERY_BONUS/100 : 1;
  const coverCalm = 1.0 + unit.cover * 0.45;

  // Home-Soil Grit trait for Orelia inside friendly VLs (+12% rout resistance / calm)
  let factionBonus = 1.0;
  if (unit.faction === 'orelia' && (unit.garrisonBuildingId || unit.cover >= 0.45)) {
    for (const vl of state.vls) {
      if (vl.owner === 'orelia' && (dist2D(unit.x,unit.z,vl.x,vl.z)<=vl.radius+10 || controlsObjective(state,vl,unit))) {
        factionBonus = 1.15;
        break;
      }
    }
  }

  // Suppression recovery
  const suppDecay = 5.4 * auraMult * coverCalm * SIM_DT;
  unit.suppression = Math.max(0, Math.min(100, unit.suppression - suppDecay));

  // Morale recovery toward dynamic ceiling (casualties lower morale ceiling slightly)
  const casualtyRatio = 1 - unit.aliveCount / Math.max(1, unit.maxCount);
  const targetMorale = Math.max(24, unit.baseMorale - casualtyRatio * 34 - unit.suppression * 0.42);
  if (unit.morale < targetMorale) {
    unit.morale = Math.min(targetMorale, unit.morale + 3.6 * auraMult * factionBonus * SIM_DT);
  } else if (unit.suppression > 35) {
    unit.morale = Math.max(0, unit.morale - (unit.suppression - 35) * 0.14 * SIM_DT);
  }

  const prevState = unit.moraleState;
  if (unit.berserkTicks > 0) {
    unit.berserkTicks -= 1;
    unit.moraleState = 'Berserk';
  } else if (unit.morale <= 14) {
    unit.moraleState = 'Routed';
  } else if (unit.morale <= 28 || unit.suppression >= 86) {
    unit.moraleState = 'Panicked';
  } else if (unit.suppression >= 58 || unit.morale <= 42) {
    unit.moraleState = 'Pinned';
  } else if (unit.suppression >= 30) {
    unit.moraleState = 'Cowering';
  } else {
    unit.moraleState = 'Stable';
  }

  // Elite troops can rally briefly under heavy fire.
  if (
    prevState !== 'Berserk' &&
    (unit.moraleState === 'Pinned' || unit.moraleState === 'Panicked') &&
    !unit.isVehicle &&
    unit.baseMorale >= 82 &&
    nextRand(state) < 0.0025
  ) {
    unit.berserkTicks = SIM_TICK_RATE * 7;
    unit.moraleState = 'Berserk';
    unit.suppression = Math.min(unit.suppression, 25);
  }

  // A team that panicked while the shelter was still sound must also get
  // a fallback order if the roof becomes critical on a later hit.
  const shelter = state.battlefieldVersion>=5 && unit.moraleState==='Panicked' &&
    unit.garrisonBuildingId && garrisonSite(state,unit.garrisonBuildingId);
  const openPost = state.battlefieldVersion>=6 && shelter?.kind==='fob';
  // A brief suppression spike should not empty a sound building. A team
  // in damaged rooms can recover between bursts, or break under sustained fire.
  const stage=shelter && buildingDamageStage(shelter);
  if (state.battlefieldVersion>=7 && stage===2) unit.garrisonPanicTicks=(unit.garrisonPanicTicks||0)+1;
  else if (unit.garrisonPanicTicks) delete unit.garrisonPanicTicks;
  const prolonged=unit.garrisonPanicTicks && unit.garrisonPanicTicks >= SIM_TICK_RATE*(shelter?.kind==='bunker' ? 4 : 2.5);
  const abandon = openPost || prolonged || (stage===3 && (state.battlefieldVersion>=6 || shelter.kind==='bunker'));
  // Open posts have no solid wall. Let the team walk out from its station.
  if (openPost) ungarrisonUnit(state,unit);
  else if (abandon) evacuateBuilding(state,unit,{b:shelter});
  if (unit.moraleState !== prevState) {
    state.events.push({
      type: 'MORALE_CHANGE',
      unitId: unit.id,
      faction: unit.faction,
      prevState,
      moraleState: unit.moraleState,
      x: unit.x,
      y: unit.y,
      z: unit.z
    });

    // Routed or panicked squads abandon forward orders and retreat toward home setup edge
    if (unit.moraleState === 'Routed') {
      abandonWeapon(state, unit);
      state.events.push({
        type: 'UNIT_ROUTED',
        unitId: unit.id,
        unitName: unit.shortName || unit.name,
        faction: unit.faction,
        x: unit.x,
        y: unit.y,
        z: unit.z
      });
    }
  }
  if (unit.moraleState !== prevState || (abandon && !unit.garrisonBuildingId)) {
    if (unit.moraleState === 'Routed' || unit.moraleState === 'Panicked') {
      unit.fireOrder = null;
      if (unit.garrisonBuildingId && unit.moraleState === 'Routed') {
        const site=garrisonSite(state,unit.garrisonBuildingId);
        ungarrisonUnit(state,unit,state.battlefieldVersion>=7 ? withdrawalExit(state,unit,site) : null);
      }
      if (!unit.garrisonBuildingId) {
        unit.targetUnitId = null;
        unit.order = unit.isVehicle ? 'REVERSE' : 'FALLBACK';
        if (state.battlefieldVersion>=7) {
          const home=towardHome(state,unit,65);
          unit.waypoints=buildTacticalWaypoints(state,unit,home.x,home.z,unit.order,null);
        } else if (isLaurelGate) {
          const homeX = unit.faction === 'orelia' ? Math.max(-465, unit.x - 65) : Math.min(465, unit.x + 65);
          unit.waypoints = buildTacticalWaypoints(state, unit, homeX, unit.z, unit.order, null, null);
        } else {
          const homeZ = unit.faction === 'orelia' ? Math.min(295, unit.z + 65) : Math.max(-295, unit.z - 65);
          unit.waypoints = buildTacticalWaypoints(state, unit, unit.x, homeZ, unit.order, null, null);
        }
      }
    }
  }

  // Stamina drain when sprinting/assaulting on foot, recovery when resting
  if (!unit.isVehicle) {
    const isSprinting =
      unit.speed > 0.5 && (unit.order === 'FAST_MOVE' || unit.order === 'ASSAULT' || unit.moraleState === 'Berserk');
    const terr = getTerrainTypeAt(unit.x, unit.z);
    const mudDrain = terr === 'mud_road' || terr === 'ford' || terr === 'forest' ? 1.35 : 1.0;

    if (isSprinting) {
      unit.stamina = Math.max(0, unit.stamina - 4.2 * mudDrain * SIM_DT);
      if (unit.stamina <= 10) unit.permanentlyFatigued = true;
    } else if (unit.speed > 0.4) {
      unit.stamina = Math.max(15, unit.stamina - 0.8 * SIM_DT);
    } else {
      const cap = unit.permanentlyFatigued ? 64 : 100;
      unit.stamina = Math.min(cap, unit.stamina + 4.8 * SIM_DT);
    }

    if (unit.permanentlyFatigued || unit.stamina < 28) {
      unit.staminaState = 'Fatigued';
    } else if (unit.stamina < 65) {
      unit.staminaState = 'Winded';
    } else {
      unit.staminaState = 'Rested';
    }
  }
}

// A unit opens its one packed reserve as it reaches the last 15%. This
// happens alongside combat, so the last few bursts are still available.
// Crates take priority and never spend a reserve that isn't needed.
function updateSupplies(state, u) {
  if (!u.alive || u.abandoned) return;
  if (u.variant==='supply') return;
  const carried=u.burstStore && u[u.burstStore];
  if (state.tick % 15 === 0) collectSupplies(state,u);
  if (!u.reserveUsed) {
    if (u.ammo > .15*u.maxAmmo) u.reserveTicks = 0;
    else if (!u.reserveTicks) u.reserveTicks = 8*SIM_TICK_RATE;
    else if (--u.reserveTicks === 0) {
      const amount = Math.ceil(u.maxAmmo/2);
      u.ammo += amount;
      u.reserveUsed = true;
      state.events.push({type:'RESERVE_OPENED',faction:u.faction,unitId:u.id,amount,x:u.x,z:u.z});
    }
  }
  if (u.burstStore && carried!==u[u.burstStore]) redistribute(u);
  u.ammoState = !u.ammo && !u.atgmAmmo && !u.coaxAmmo && !u.roofAmmo && !u.rockets ? 'Dry' : lowAmmo(u) ? 'Low' : 'Green';
}

function collectSupplies(state, unit) {
  const piece = isOrdnance(unit);
  const maxSmoke = piece ? getUnitDefinition(unit.typeId).maxCrewSmoke || 0 : 0;
  const hasCoax = unit.modelKey === 'tank';
  const hasRoof = hasCoax && unit.roofAmmo!=null;
  // Start drawing a fresh belt or box at three quarters. Once unpacked,
  // finish loading it. A single burst shouldn't tap a nearby cache.
  if (unit.ammo >= unit.maxAmmo * .75 && !unit.drawingSupplies && unit.atgmAmmo >= unit.maxAtgmAmmo && unit.rockets>=unit.maxRockets &&
      (!hasRoof || unit.roofAmmo>=ROOF_LOAD*.75) &&
      (!hasCoax || unit.coaxAmmo >= COAX_LOAD*.75) && (!maxSmoke || unit.crewSmoke >= maxSmoke) && (!piece || unit.guardAmmo>=GUARD_AMMO*.75)) return;
  unit.drawingSupplies = false;
  for (const p of state.props) {
    if (p.kind !== 'crates' || p.ammoRemaining <= 0 ||
        dist2D(unit.x,unit.z,p.x,p.z) > CRATE_REACH) continue;
    const draw = (key, capacity, step, cost) => {
      const amount = Math.min(capacity-unit[key],step,Math.floor(p.ammoRemaining/cost));
      unit[key] += amount;
      p.ammoRemaining -= amount*cost;
      return amount;
    };
    const guard = piece ? draw('guardAmmo',GUARD_AMMO,8,1) : 0;
    const shells = piece || hasCoax;
    const amount = draw('ammo',unit.maxAmmo,shells ? 2 : 24,shells ? 6 : 1);
    const smoke = maxSmoke ? draw('crewSmoke',maxSmoke,1,6) : 0;
    const rockets = unit.maxRockets ? draw('rockets',unit.maxRockets,1,18) : 0;
    const missiles = unit.maxAtgmAmmo ? draw('atgmAmmo',unit.maxAtgmAmmo,1,25) : 0;
    const coax = hasCoax ? draw('coaxAmmo',COAX_LOAD,12,1) : 0;
    const roof = hasRoof ? draw('roofAmmo',ROOF_LOAD,8,1) : 0;
    if (amount || smoke || rockets || missiles || coax || guard || roof) {
      unit.drawingSupplies = unit.ammo < unit.maxAmmo || (hasCoax && unit.coaxAmmo < COAX_LOAD) || (hasRoof && unit.roofAmmo<ROOF_LOAD);
      state.events.push({type:'AMMO_SCAVENGED',unitId:unit.id,faction:unit.faction,
        source:'crates',amount,smoke,rockets,missiles,coax,guard,...(roof ? {roof} : {}),x:unit.x,y:unit.y,z:unit.z});
      return;
    }
  }
  // Only man-portable magazines can be recovered from a fallen squad.
  if (!piece && !unit.isVehicle && unit.ammo < unit.maxAmmo*.72) {
    for (const dead of state.units) {
      if (dead.alive || dead.isVehicle || isOrdnance(dead) || dead.ammo <= 4) continue;
      if (dist2D(unit.x, unit.z, dead.x, dead.z) <= 10.5) {
        const take = Math.min(unit.maxAmmo - unit.ammo, 24, dead.ammo);
        unit.ammo += take;
        dead.ammo -= take;
        state.events.push({
          type: 'AMMO_SCAVENGED',
          unitId: unit.id,
          faction: unit.faction,
          source: 'fallen_squad',
          amount: take,
          x: unit.x,
          y: unit.y,
          z: unit.z
        });
        return;
      }
    }
  }
}

// Speeds are metres/second. Decelerate along the old velocity when a
// moving unit halts or receives a new order behind it. Even during braking
// the hull cannot coast through a wall, off a crossing, or into deep water.
function brakeUnit(state, unit) {
  const braking = unit.isVehicle ? 6.5 : 8.5;
  const remaining = Math.max(0, unit.speed - braking * SIM_DT);
  const factor = remaining / (unit.speed || 1);
  const x = unit.x + unit.vx * factor * SIM_DT;
  const z = unit.z + unit.vz * factor * SIM_DT;
  const pad = unit.isVehicle ? 3.6 : 2;
  const deck = getCrossingAt(x, z, 'bridge');
  const offBridge = isLaurelGate
    ? deck && Math.abs(-(x - deck.x) * deck.sin + (z - deck.z) * deck.cos) > deck.halfWidth - 2
    : deck && (x < deck.minX + 2.4 || x > deck.maxX - 2.4);
  if (remaining === 0 || Math.abs(x) > MAP_BOUNDS.maxX - 5 || Math.abs(z) > MAP_BOUNDS.maxZ - 5 ||
      !getSpeedMultiplierAt(x, z, unit) ||
      (unit.isVehicle && unit.mobility !== 'amphibious' && isOnFord(x, z)) ||
      offBridge ||
      state.buildings.some(b => !b.passable && b.state !== 'rubbled' && isInsideBuilding(b, x, z, pad))) {
    unit.speed = unit.vx = unit.vz = 0;
  } else {
    unit.speed = remaining;
    unit.vx *= factor;
    unit.vz *= factor;
    unit.x = x;
    unit.z = z;
    unit.y = getElevationAt(x, z,state);
  }
}

// Assault is an explicit, interruptible fight at the entrance. The defenders
// keep their cover and can break the attack until the threshold is secured.
function contestEntrance(state,unit,b,defenders) {
  if (!unit.breach) {
    unit.breach = {buildingId:b.id, progress:0};
    for (const participant of [unit,defenders[0]]) {
      state.events.push({type:'BUILDING_BREACH', buildingId:b.id, faction:participant.faction,
        unitId:participant.id, defending:participant!==unit, x:b.x, z:b.z});
    }
  }
  unit.speed = unit.vx = unit.vz = 0;
  unit.pose = 'crouched';
  unit.hullYaw = Math.atan2(b.x-unit.x, b.z-unit.z);
  const strength = u => u.aliveCount*(1-u.suppression*.008)*(u.ammo ? 1 : .25)*(u.inOfficerAura ? 1.12 : 1);
  // A stronger wall delays entry. Suppression and manpower still decide
  // whether the assault reaches the door and can finish clearing it.
  const modern=state.battlefieldVersion>=7;
  const defense=modern && b.kind!=='fob' ? .55+.66*buildingProtection(b) : 1;
  const resistance = defenders.reduce((sum,d)=>sum+strength(d),0)*defense;
  const attackers = state.units.filter(u=>u.alive && u.faction===unit.faction &&
    u.breach?.buildingId===b.id && u.moraleState!=='Pinned');
  const specialist=modern ? 2.7 : 1.65;
  const pressure = attackers.reduce((sum,u)=>sum+strength(u)*(u.modelKey==='breach'?specialist:1),0);
  const rate = Math.max(.30, Math.min(2.8,pressure/Math.max(1,resistance)));
  unit.breach.progress += SIM_DT*rate/7;
  if (unit.breach.progress < 1) return false;
  for (const defender of defenders) {
    ungarrisonUnit(state,defender,modern ? withdrawalExit(state,defender,b) : null);
    defender.entranceExit = {buildingId:b.id,clearedBy:unit.id,untilTick:state.tick+3*SIM_TICK_RATE};
    defender.suppression = Math.max(76,defender.suppression);
    defender.morale = Math.max(15,defender.morale-16);
    defender.fireOrder = null;
    defender.targetUnitId = null;
    defender.order = 'FALLBACK';
    if (modern) {
      const home=towardHome(state,defender,45);
      defender.waypoints=buildTacticalWaypoints(state,defender,home.x,home.z,'FALLBACK',null);
    } else if (isLaurelGate) {
      const fx = defender.x + (defender.faction === 'orelia' ? -45 : 45);
      defender.waypoints = buildTacticalWaypoints(state,defender,fx,defender.z,'FALLBACK',null);
    } else {
      const z = defender.z+(defender.faction==='orelia'?45:-45);
      defender.waypoints = buildTacticalWaypoints(state,defender,defender.x,z,'FALLBACK',null);
    }
    for (const wp of defender.waypoints) wp.breakContact = true;
  }
  return true;
}

// Only identified escorts appear in the preview. The actual attempt
// also checks unseen defenders once the squad reaches the vehicle.
export function screenedVehicle(state,vehicle,side,preview=true) {
  return state.units.some(u => u.alive && !u.carrierId && u.faction===vehicle.faction && canEnter(u) &&
    u.ammo>0 && !u.holdFire && u.order!=='SNEAK' && !u.abandoned &&
    !['Pinned','Cowering','Routed','Panicked'].includes(u.moraleState) &&
    (!preview || hasContact(side,u)) && dist2D(u.x,u.z,vehicle.x,vehicle.z)<=22 &&
    canWatch(state,u,vehicle) && hasClearShot(state,u,vehicle));
}

function closeAssault(state,u,wp) {
  const vehicle=state.units.find(t=>t.id===wp.vehicleId);
  const abort=reason=>{
    rejectOrder(state,u,reason,wp.vehicleId);
    skipLeg(state,u);
    brakeUnit(state,u);
    return true;
  };
  if (!hasContact(u.faction,vehicle)) return abort('NO_CONTACT');
  if (!canAssaultVehicle(u)) return abort('NO_CHARGE');
  if (u.moraleState==='Pinned' || u.moraleState==='Cowering') return abort('ASSAULT_PINNED');
  const range=dist2D(u.x,u.z,vehicle.x,vehicle.z);
  // Advance to the original contact along the normal obstacle-aware route.
  // No tracking a vehicle through fog or chasing a fast vehicle down a road.
  if (range>6 || !hasClearShot(state,u,vehicle)) {
    if (u.assaultTicks || (wp.facingYaw!==null && dist2D(u.x,u.z,wp.x,wp.z)<.6))
      return abort('MOVED_OFF');
    return false;
  }
  if (screenedVehicle(state,vehicle,u.faction,false)) return abort('ESCORTED');
  u.speed=u.vx=u.vz=0;
  u.pose='crouched';
  u.hullYaw=u.targetFacingYaw=Math.atan2(vehicle.x-u.x,vehicle.z-u.z);
  if (!u.assaultTicks) state.events.push({type:'CLOSE_ASSAULT',unitId:u.id,
    targetUnitId:vehicle.id,faction:u.faction,x:vehicle.x,z:vehicle.z});
  if (++u.assaultTicks < assaultSeconds(u)*SIM_TICK_RATE) return true;
  u.assaultCharges--;
  u.weaponCooldown=Math.max(u.weaponCooldown,2);
  skipLeg(state,u);
  vehicle.immobilized=true;
  vehicle.trackService=0;
  vehicle.waypoints.length=0;
  vehicle.order='IDLE';
  vehicle.targetFacingYaw=vehicle.hullYaw;
  vehicle.speed=vehicle.vx=vehicle.vz=0;
  const damage=Math.ceil(vehicle.maxHp*(vehicle.modelKey==='tank' ? .58 : .82));
  state.events.push({type:'EXPLOSION',kind:'close_assault',faction:u.faction,x:vehicle.x,
    y:vehicle.y+1,z:vehicle.z,radius:4,intensity:1.1,caliberMm:84});
  damageHull(state,vehicle,u,damage,'charge','direct',7);
  return true;
}

// Shift only defers a smoke check when there is a real approach leg to finish.
function appendingRoute(u, queue) {
  return Boolean(queue && u.waypoints.length && !u.boardTargetId);
}

function readyForContact(u, side) {
  return u.faction === side && u.alive && !u.carrierId && !u.abandoned &&
    canEnter(u) && u.ammo && !u.stunnedTicks && !['Routed','Panicked','Pinned'].includes(u.moraleState);
}

function blockedApproach(state,u,target,queue) {
  return !appendingRoute(u,queue) && state.smokes.some(sm=>crossesSmoke(u,target,sm));
}

export function contactAssaultBlocked(state,side,units,target,queue=false) {
  if (!hasContact(side,target) || target.isVehicle || target.garrisonBuildingId) return false;
  const candidates=units.filter(u=>readyForContact(u,side) && carriesFrag(u));
  return candidates.length>0 && candidates.every(u=>blockedApproach(state,u,target,queue));
}

// One fire team closes on the identified position. Other selected teams
// with a direct shot cover from here, never borrowing a spotter through smoke.
// The controller records both orders so a rewind never has to re-pick a lead.
export function contactAssaultPlan(state, side, units, target, queue = false) {
  if (!hasContact(side,target) || target.isVehicle || target.garrisonBuildingId) return null;
  const ready = units.filter(u=>readyForContact(u,side));
  const distance = u => dist2D(u.x,u.z,target.x,target.z);
  const lead = ready.filter(u => carriesFrag(u) && !blockedApproach(state,u,target,queue))
    .sort((a,b) => distance(a)-distance(b))[0];
  if (!lead) return null;
  const cover = queue ? [] : ready.filter(u => u !== lead && canEngage(state,u,target));
  return {lead, cover};
}

// Stop short of an exposed team instead of sprinting through its centre.
// The destination is fixed. A retreat does not pull the squad down the map.
function closeOnContact(state,u,wp) {
  const foe = state.units.find(t=>t.id===wp.contactId);
  const seen = hasContact(u.faction,foe);
  const obscured = seen && state.smokes.some(sm=>crossesSmoke(u,foe,sm));
  const lost = !seen || obscured || foe.garrisonBuildingId || u.holdFire || !u.ammo;
  if (state.projectiles.some(p=>p.kind==='grenade' && p.attackerId===u.id)) {
    u.speed = u.vx = u.vz = 0;
    u.pose = 'crouched';
    return true;
  }
  const distance = lost ? Infinity : dist2D(u.x,u.z,foe.x,foe.z);
  if (!lost && distance > 16 && !wp.settleTick) return false;
  if (!lost && distance > 8 && !wp.settleTick && !hasClearShot(state,u,foe)) return false;
  if (!lost && distance <= 18) {
    u.speed = u.vx = u.vz = 0;
    u.pose = 'crouched';
    u.targetFacingYaw = Math.atan2(foe.x-u.x,foe.z-u.z);
    // Let the throwing team finish the exchange before releasing a queued
    // move. A legal rifle burst takes the place of an unsafe or spent frag.
    wp.settleTick ??= state.tick + Math.ceil(1.6*SIM_TICK_RATE);
    if (state.tick < wp.settleTick) return true;
  }
  if (obscured) rejectOrder(state,u,'BLOCKED');
  skipLeg(state,u);
  if (!u.waypoints.length && !lost) u.targetUnitId=foe.id;
  if (u.speed) brakeUnit(state,u);
  return true;
}

// Pick a tangent to the nearest friendly hull on this leg. The normal
// separation force points straight backwards in a nose-on encounter. Using
// that reduced displacement as next tick's speed can stall an entire file.
function hullClearance(vehicle) {
  return vehicle.modelKey==='tank' ? 3.1 : 2.7;
}

function passFriendlyHull(state,unit,vehicle,dirX,dirZ) {
  const dx=vehicle.x-unit.x, dz=vehicle.z-unit.z;
  const ahead=dx*dirX+dz*dirZ, side=dx*dirZ-dz*dirX;
  const radius=hullClearance(vehicle);
  if (ahead<=0 || Math.abs(side)>=radius) return null;
  const distance=Math.hypot(dx,dz);
  const angle=Math.asin(Math.min(1,radius/distance));
  const bearing=Math.atan2(side,ahead);
  // Choose the shorter path first. On the centre line keep right.
  const preferred=side>0 ? -1 : 1;
  for (const sign of [preferred,-preferred]) {
    const turn=bearing+sign*angle;
    if (Math.abs(turn)>Math.PI/2+.01) continue;
    const x=dirX*Math.cos(turn)+dirZ*Math.sin(turn);
    const z=dirZ*Math.cos(turn)-dirX*Math.sin(turn);
    const reach=Math.min(4,Math.max(1.5,distance));
    const endX=unit.x+x*reach, endZ=unit.z+z*reach;
    if (state.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
        segmentIntersectsBox2D(unit.x,unit.z,endX,endZ,b,2))) continue;
    let clear=true;
    for (let n=1;n<=4;n++) {
      const px=unit.x+x*reach*n/4, pz=unit.z+z*reach*n/4;
      if (isWaterAt(px,pz) || (isLaurelGate && !getLgTraversable('infantry')(px,pz))) {
        clear=false; break;
      }
    }
    if (clear) return {x,z};
  }
  return null;
}

function updateUnitMovement(state, unit) {
  const def = getUnitDefinition(unit.typeId);
  if (!def) return;

  const approach=unit.waypoints[0]?.repairApproach;
  if (approach) {
    const vehicle=resolveUnit(state,approach);
    // A local assist is never a follow order. Yield to combat and player orders.
    if (!needsRepair(unit,vehicle) || !canApproachRepair(unit,state) ||
        (!unit.repairParts && !vehicle.immobilized) ||
        dist2D(unit.x,unit.z,vehicle.x,vehicle.z)>AUTO_REPAIR_RANGE || !hasClearShot(state,unit,vehicle)) {
      skipLeg(state,unit);
    }
  }
  if (!unit.waypoints[0]?.vehicleId) unit.assaultTicks=0;
  if (unit.immobilized) {
    unit.waypoints.length=0;
    unit.speed=unit.vx=unit.vz=0;
    unit.order='IDLE';
    return;
  }
  if (unit.breach && (unit.waypoints[0]?.orderType !== 'ASSAULT' ||
      unit.waypoints[0]?.buildingId !== unit.breach.buildingId ||
      !garrisonSites(state).some(b => b.id === unit.breach.buildingId && b.state !== 'rubbled'))) unit.breach = null;
  // Garrisoned infantry stay inside building until ordered out or building collapses
  if (unit.garrisonBuildingId) {
    const b = garrisonSite(state,unit.garrisonBuildingId);
    if (!b || b.state === 'rubbled' || unit.waypoints.length) {
      ungarrisonUnit(state, unit);
    } else {
      unit.vx = 0;
      unit.vz = 0;
      unit.speed = 0;
      unit.x = b.x;
      unit.z = b.z;
      if (!unit.autoTargetId && Number.isFinite(unit.windowYaw))
        unit.hullYaw = rotateToward(unit.hullYaw,unit.windowYaw,4.5*SIM_DT);
      unit.y = getElevationAt(b.x, b.z,state) + Math.min(7.5, b.stories * 2.1);
      unit.pose = def.modelKey === 'atgm' ? 'atgm' : 'crouched';
      return;
    }
  }

  if (unit.waypoints[0]?.vehicleId && unit.moraleState==='Pinned') {
    rejectOrder(state,unit,'ASSAULT_PINNED',unit.waypoints[0].vehicleId);
    skipLeg(state,unit);
  }

  // Pinning stops an advance. An explicit withdrawal can still get a
  // squad out of the beaten zone, slowly, while the rest cover it.
  if (unit.moraleState === 'Pinned' && !unit.waypoints[0]?.breakContact) {
    unit.vx = 0;
    unit.vz = 0;
    unit.speed = 0;
    unit.pose = unit.isVehicle ? 'standing' : 'prone';
    return;
  }

  if ((unit.pairHold && unit.order==='ATTACK_MOVE' && unit.moraleState==='Stable') ||
      (unit.assaultSupport?.hold && unit.moraleState === 'Stable' && unit.order === 'ASSAULT')) {
    if (unit.speed > 0) brakeUnit(state, unit);
    else unit.pose = 'crouched';
    return;
  }

  if (!unit.waypoints || unit.waypoints.length === 0) {
    unit.order = 'IDLE';
    if (unit.speed > 0) {
      brakeUnit(state, unit);
      return;
    }
    if (!unit.autoTargetId || unit.isVehicle) {
      unit.hullYaw = rotateToward(unit.hullYaw, unit.targetFacingYaw, (unit.isVehicle ? 1.8 : 4.5) * SIM_DT);
    }

    if (!unit.isVehicle) {
      if (def.modelKey === 'atgm') unit.pose = 'atgm';
      else if (unit.deployProne || unit.moraleState === 'Cowering' || unit.suppression > 24) unit.pose = 'prone';
      else if (unit.cover >= 0.4 || unit.autoTargetId) unit.pose = 'crouched';
      else unit.pose = 'standing';
    }
    return;
  }

  const wp = unit.waypoints[0];
  const activeOrder = wp.orderType || unit.order || 'MOVE';
  unit.order = activeOrder;

  if (wp.activate) {
    if (activeOrder === 'ATTACK_MOVE' && wp.activate.targetUnitId &&
        !state.units.some(t => t.alive && t.id === wp.activate.targetUnitId)) {
      skipLeg(state, unit);
      brakeUnit(state, unit);
      return;
    }
    activateLeg(unit, activeOrder, wp.activate.targetUnitId);
    delete wp.activate;
  }

  if (wp.vehicleId && closeAssault(state,unit,wp)) return;
  if (wp.contactId && closeOnContact(state,unit,wp)) return;

  // Focused fire stops at the first clear shot, including on a crossing.
  // A ground attack-move continues across the deck to avoid blocking traffic.
  if (activeOrder === 'ATTACK_MOVE' && unit.targetUnitId) {
    const foe = state.units.find(t => t.id === unit.targetUnitId && t.alive);
    const visible = foe && (unit.faction === 'orelia' ? foe.spottedByOrelia : foe.spottedBySeveria);
    if (!foe || unit.holdFire || (visible && !engagementRange(unit, foe))) {
      if (visible && !unit.holdFire) {
        rejectOrder(state, unit, foe.isVehicle && unit.atgmAmmo > 0 ? 'MIN_RANGE' : 'NO_WEAPON', foe.id);
      }
      skipLeg(state, unit);
      brakeUnit(state, unit);
      return;
    }
    if (visible && canEngage(state, unit, foe)) {
      // Once in position, an unqueued attack behaves exactly like a direct
      // shot from rest. Losing sight must not send the squad into the smoke.
      if (!unit.waypoints.some(w => w.activate)) {
        unit.waypoints.length = 0;
        unit.targetFacingYaw = unit.hullYaw;
        unit.order = 'IDLE';
      }
      if (!unit.isVehicle && unit.speed < 0.5) unit.pose = def.modelKey === 'atgm' ? 'atgm' : 'crouched';
      brakeUnit(state, unit);
      return;
    }
  } else if (
    activeOrder === 'ATTACK_MOVE' && !unit.holdFire && !unit.autoDeploy &&
    unit.autoTargetId && !unit.coveredAdvance &&
    unit.weaponCooldown <= 0.35 &&
    !isOnBridge(unit.x, unit.z) &&
    !isOnFord(unit.x, unit.z)
  ) {
    const foe = state.units.find((u) => u.id === unit.autoTargetId && u.alive);
    const d = foe ? dist2D(unit.x, unit.z, foe.x, foe.z) : Infinity;
    if (foe && canEngage(state, unit, foe, d) && d <= (hasSniper(unit) && !foe.isVehicle ? def.rifleRange : engagementRange(unit, foe, d)) * 0.86) {
      if (!unit.isVehicle && unit.speed < 0.5) unit.pose = def.modelKey === 'atgm' ? 'atgm' : 'crouched';
      brakeUnit(state, unit);
      return;
    }
  }

  const dx = wp.x - unit.x;
  const dz = wp.z - unit.z;
  const dist = Math.hypot(dx, dz);

  // Stack at the door or short of a friendly frag. An explicit move still
  // overrides the wait, and troops already retreating can keep moving away.
  if (activeOrder === 'ASSAULT' && state.projectiles.some(p => {
    if (p.kind !== 'grenade' || p.faction !== unit.faction) return false;
    if (p.attackerId === unit.id) return true;
    if (p.buildingId) return wp.buildingId === p.buildingId;
    const toward = (p.aimX-unit.x)*dx + (p.aimZ-unit.z)*dz;
    return toward > 0 && (state.mortarVersion>=2 ? unitInBlast(state,unit,p.aimX,p.aimZ,p.radius+3)
      : dist2D(unit.x,unit.z,p.aimX,p.aimZ) <= p.radius+3) &&
      segmentCircleDistSq(unit.x,unit.z,wp.x,wp.z,p.aimX,p.aimZ) <= (p.radius+1)**2;
  })) {
    unit.speed = unit.vx = unit.vz = 0;
    unit.pose = 'crouched';
    return;
  }

  // Check waypoint arrival or GARRISON entry
  if (wp.buildingId) {
    const bTarget = garrisonSite(state,wp.buildingId);
    if (!bTarget || bTarget.state === 'rubbled') {
      unit.breach = null;
      skipLeg(state,unit);
      return;
    }
    const assault = activeOrder === 'ASSAULT';
    // Walk into the open courtyard instead of snapping from outside its walls.
    const atEntrance=bTarget.kind==='fob' ? dist <= (assault ? 8 : 2.3)
      : isInsideBuilding(bTarget, unit.x, unit.z, assault ? 1.8 : 5);
    if (atEntrance) {
      const defenders = state.units.filter(gu=>gu.alive && gu.garrisonBuildingId===bTarget.id && gu.faction!==unit.faction);
      if (defenders.length && assault && !contestEntrance(state,unit,bTarget,defenders)) return;
      if ((!defenders.length || assault) && bTarget.garrisonIds.length < GARRISON_CAPACITY) {
        const hadBreach = Boolean(unit.breach);
        if (hadBreach) state.events.push({type:'BUILDING_CLEARED',faction:unit.faction,unitId:unit.id,
          buildingId:bTarget.id,x:bTarget.x,z:bTarget.z,defendersDrivenOut:defenders.length>0});
        unit.breach = null;
        unit.windowYaw = unit.targetFacingYaw = wp.facingYaw ?? unit.hullYaw;
        unit.hullYaw = unit.windowYaw;
        unit.targetUnitId = null;
        bTarget.garrisonIds.push(unit.id);
        state.events.push({
          type: 'SQUAD_ENTER_BUILDING', faction: unit.faction, unitId: unit.id,
          unitName: unit.shortName || unit.name, buildingId: bTarget.id, buildingName: bTarget.name,
          cleared: hadBreach, x: bTarget.x, z: bTarget.z
        });
        unit.garrisonBuildingId = bTarget.id;
        unit.waypoints.shift();
        unit.order = 'IDLE';
        unit.vx = 0;
        unit.vz = 0;
        unit.speed = 0;
        unit.x = bTarget.x;
        unit.z = bTarget.z;
        unit.y = getElevationAt(bTarget.x, bTarget.z,state) + Math.min(7.5, bTarget.stories * 2.1);
        return;
      }
      // Full or hostile garrison. Hold outside, never walk through the wall.
      unit.breach = null;
      rejectOrder(state, unit, defenders.length ? 'GARRISON_UNAVAILABLE' : 'GARRISON_FULL', null, bTarget.id);
      skipLeg(state, unit);
      unit.vx = unit.vz = unit.speed = 0;
      return;
    }
  }

  // A fraction of a metre at a treeline can mean the difference between
  // open ground and cover. Stop on the same side as the preview.
  const smoothSteering = state.movementVersion >= 2 && unit.isVehicle;
  const coverStop = wp.trenchId || (activeOrder === 'SEEK_COVER' && wp.facingYaw !== null);
  let smoothArrive = smoothSteering && unit.speed > 1.2 && !wp.escape && unit.waypoints.length > 1;
  if (smoothArrive) {
    const nextWp = unit.waypoints[1];
    const ndx = nextWp.x - wp.x, ndz = nextWp.z - wp.z;
    const nd = Math.hypot(ndx, ndz);
    if (nd > 1e-4 && (dx * ndx + dz * ndz) / ((dist || 1) * nd) < -0.1) smoothArrive = false;
  }
  const arriveRadius = coverStop ? .04 : unit.waypoints.length === 1 ? .22
    : wp.escape ? .22
    : (smoothArrive ? 1.6 : .5);
  if (dist <= arriveRadius) {
    if (coverStop) {
      unit.x = wp.x;
      unit.z = wp.z;
      unit.y = getElevationAt(wp.x, wp.z,state);
    }
    if (typeof wp.facingYaw === 'number' && Number.isFinite(wp.facingYaw)) {
      unit.targetFacingYaw = wp.facingYaw;
    }
    unit.waypoints.shift();
    if (unit.waypoints.length === 0) {
      unit.order = 'IDLE';
      unit.vx = 0;
      unit.vz = 0;
      unit.speed = 0;
    }
    return;
  }

  // Compute movement speed based on order, terrain, stamina, wounds, and morale
  const isSprint =
    activeOrder === 'FAST_MOVE' ||
    activeOrder === 'ASSAULT' ||
    unit.moraleState === 'Berserk' ||
    unit.moraleState === 'Routed';
  const isReverse = activeOrder === 'REVERSE' && unit.isVehicle;

  const baseSpeed = activeOrder === 'SNEAK' ? def.moveSpeed * .32 : isReverse
    ? def.reverseSpeed || 4.2
    : isSprint
      ? def.sprintSpeed
      : def.moveSpeed;

  const terrType = getTerrainTypeAt(unit.x, unit.z);
  let terrMult = getSpeedMultiplierAt(unit.x, unit.z, unit);
  if (terrMult <= 0) {
    // Safety recovery if unit starts on edge of forest (wheeled BTR)
    terrMult = 0.45;
  }

  let condMult = unit.stunnedTicks ? .28 : 1;
  if (!unit.isVehicle) {
    if (unit.staminaState === 'Fatigued') condMult *= 0.72;
    else if (unit.staminaState === 'Winded') condMult *= 0.88;

    // Injured soldiers slow squad slightly
    let injuredCount = 0;
    for (let i = 0; i < unit.soldiers.length; i++) {
      if (unit.soldiers[i].alive && unit.soldiers[i].injured) injuredCount += 1;
    }
    if (injuredCount > 0) {
      condMult *= Math.max(0.62, 1 - (injuredCount / Math.max(1, unit.aliveCount)) * 0.35);
    }
  }
  if (unit.moraleState === 'Pinned') condMult *= 0.38;
  else if (unit.moraleState === 'Cowering') condMult *= 0.65;

  const freeSpeed = baseSpeed * terrMult * condMult * (componentInfo(unit)?.speed ?? 1);
  const cruiseSpeed = unit.isVehicle ? columnSpeed(state,unit,unit.towingId ? Math.min(3,freeSpeed) : freeSpeed,activeOrder) : freeSpeed;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  // Desired hull yaw (REVERSE keeps front armor pointed AWAY from retreat direction!)
  const desiredHullYaw = isReverse
    ? normalizeAngle(Math.atan2(-dirX, -dirZ))
    : Math.atan2(dirX, dirZ);

  const turnRate = unit.isVehicle ? (unit.modelKey === 'tank' ? 1.18 : 1.6) : 5.4;
  const velocityAlignment = (unit.vx * dirX + unit.vz * dirZ) / (unit.speed || 1);
  // A U-turn cannot flip a moving tank's velocity instantly. Bleed off
  // momentum before pivoting. Reverse keeps the front armour facing out.
  if (unit.speed > (unit.isVehicle ? 1.3 : 0.9) && velocityAlignment < (unit.isVehicle ? (smoothSteering ? 0.55 : 0.72) : 0)) {
    brakeUnit(state, unit);
    return;
  }
  unit.hullYaw = rotateToward(unit.hullYaw, desiredHullYaw, turnRate * SIM_DT);
  const turnError = Math.abs(angleDiff(desiredHullYaw, unit.hullYaw));
  const steeringError = turnError * (unit.isVehicle ? 1.65 : 0.95);
  const alignment = steeringError >= Math.PI / 2 ? 0 : Math.cos(steeringError);
  const acceleration = unit.isVehicle ? (unit.modelKey === 'tank' ? 2.6 : 3.7) : (isSprint ? 6.5 : 5.4);
  const braking = unit.isVehicle ? 5.6 : 7.5;

  // Brake in advance of the final waypoint and sharp corners. Preserve
  // speed through straight queued legs, even with several control points.
  const next = unit.waypoints[1];
  let exitSpeed = 0;
  if (next) {
    const nx = next.x - wp.x, nz = next.z - wp.z;
    const straight = Math.max(0, (nx * dirX + nz * dirZ) / (Math.hypot(nx, nz) || 1));
    exitSpeed = cruiseSpeed * straight ** (unit.isVehicle ? (smoothSteering ? 2.5 : 5) : 2);
  }
  const stoppingSpeed = Math.sqrt(exitSpeed ** 2 + 2 * braking * Math.max(0.01, dist - arriveRadius));
  let desiredSpeed = Math.min(cruiseSpeed * alignment ** 2, stoppingSpeed);
  if (state.battlefieldVersion && unit.isVehicle && !isReverse)
    desiredSpeed=followingLimit(state,unit,dirX,dirZ,desiredSpeed);
  const moveSpeed = Math.max(unit.speed - braking * SIM_DT,
    Math.min(desiredSpeed, unit.speed + acceleration * SIM_DT));

  // Gentle unit-to-unit separation so squads/tanks don't stack identically
  let sepX = 0;
  let sepZ = 0;
  const minSep = unit.isVehicle ? 7.2 : 5.2;
  const footTraffic=state.trafficVersion>=2 && !unit.isVehicle;
  let blocker=null, nearest=Infinity;
  for (let i = 0; i < state.units.length; i++) {
    const other = state.units[i];
    if (other.id === unit.id || !other.alive || other.garrisonBuildingId) continue;
    const ox = unit.x - other.x;
    const oz = unit.z - other.z;
    const odSq = ox * ox + oz * oz;
    if (footTraffic && other.isVehicle && other.faction===unit.faction && other.id!==unit.boardTargetId &&
        other.speed<1 && odSq<minSep*minSep) {
      // Only divert for head-on obstructions. Ordinary glancing encounters
      // already have a lateral separation vector. Finish an initiated pass
      // even after the heading opens up, until the original leg is clear.
      const ahead=-(ox*dirX+oz*dirZ), lateral=Math.abs(ox*dirZ-oz*dirX);
      if (ahead>0 && ahead<dist && odSq<nearest &&
          (wp.passingHull===other.id || lateral<ahead*.4) &&
          lateral<hullClearance(other) &&
          Math.hypot(other.x-wp.x,other.z-wp.z)>3.2) {
        blocker=other;
        nearest=odSq;
      }
    }
    if (odSq > 1e-4 && odSq < minSep * minSep) {
      const od = Math.sqrt(odSq);
      const push = ((minSep - od) / minSep) * 0.48 * Math.min(1, dist / minSep);
      sepX += (ox / od) * push;
      sepZ += (oz / od) * push;
    }
  }
  if (wp.passingHull && wp.passingHull!==blocker?.id) delete wp.passingHull;
  if (blocker) {
    const pass=passFriendlyHull(state,unit,blocker,dirX,dirZ);
    if (pass) {
      wp.passingHull=blocker.id;
      sepX=pass.x-dirX;
      sepZ=pass.z-dirZ;
    }
  }
  // movementVersion >= 2: curb-aware lateral separation and opposing lane yield on narrow crossings.
  if (smoothSteering) {
    const span = getCrossingAt(unit.x, unit.z);
    if (span) {
      const ax = Number.isFinite(span.cos) ? span.cos : 0;
      const az = Number.isFinite(span.sin) ? span.sin : 1;
      const cx = span.x ?? span.centerX;
      const cz = span.z ?? 0;
      const halfW = span.halfWidth ?? (span.maxX - span.minX) * 0.5;
      const deckPad = isLaurelGate ? 2.0 : (span.id === 'western_ford' ? 1.8 : 2.4);
      const usableHalfW = Math.max(0.8, halfW - deckPad);
      const curbLimit = Math.max(0.4, usableHalfW - 1.2);
      const deckAcross = -(unit.x - cx) * az + (unit.z - cz) * ax;
      const myAlongDir = dirX * ax + dirZ * az;

      let opposingYield = 0;
      let opposingAhead = false;
      if (Math.abs(myAlongDir) > 0.35) {
        const targetLat = Math.min(4.4, usableHalfW * 1.4);
        for (let i = 0; i < state.units.length; i++) {
          const other = state.units[i];
          if (other.id === unit.id || !other.alive || !other.isVehicle || other.garrisonBuildingId) continue;
          const relX = other.x - unit.x;
          const relZ = other.z - unit.z;
          const aheadAlong = (relX * ax + relZ * az) * Math.sign(myAlongDir);
          if (aheadAlong < -3.0 || aheadAlong > 16.0) continue;
          let otherAlongDir = 0;
          if (other.waypoints && other.waypoints.length) {
            const owx = other.waypoints[0].x - other.x;
            const owz = other.waypoints[0].z - other.z;
            const owLen = Math.hypot(owx, owz);
            if (owLen > 0.1) otherAlongDir = (owx * ax + owz * az) / owLen;
          } else if (other.speed > 0.5) {
            otherAlongDir = (other.vx * ax + other.vz * az) / other.speed;
          }
          if (myAlongDir * otherAlongDir >= -0.35) continue;
          const otherAcross = -(other.x - cx) * az + (other.z - cz) * ax;
          const latDiff = deckAcross - otherAcross;
          if (Math.abs(latDiff) >= targetLat) continue;
          opposingAhead = true;
          const side = Math.abs(latDiff) > 0.25 ? Math.sign(latDiff) : (myAlongDir >= 0 ? 1 : -1);
          if (side * deckAcross < curbLimit) {
            const room = Math.min(1, (curbLimit - side * deckAcross) / 1.2);
            const need = 1 - Math.abs(latDiff) / targetLat;
            const proximity = 1 - Math.max(0, aheadAlong) / 18.0;
            opposingYield += side * 0.45 * need * proximity * room;
          }
        }
      }

      if (sepX || sepZ || opposingYield) {
        let along = sepX * ax + sepZ * az;
        let across = -sepX * az + sepZ * ax;
        if (opposingAhead && along * myAlongDir < 0) {
          along *= 0.2;
        }
        const nearCurb = Math.abs(deckAcross) > curbLimit;
        const towardCurb = nearCurb && (across * deckAcross > 0);
        let damped = across * (towardCurb ? 0.15 : opposingAhead ? 1.0 : 0.55) + opposingYield;
        if (nearCurb && damped * deckAcross > 0) damped *= 0.15;
        sepX = along * ax - damped * az;
        sepZ = along * az + damped * ax;
      }
    }
  }

  // While turning, follow the hull. Blend back onto the exact approach
  // line at low speed to thread narrow road and bridge corners.
  const steering = unit.isVehicle ? Math.min(1, dist / 6, moveSpeed / 2.5) : 0;
  const gear = isReverse ? -1 : 1;
  let stepX = (dirX * (1 - steering) + gear * Math.sin(unit.hullYaw) * steering + sepX) * moveSpeed * SIM_DT;
  let stepZ = (dirZ * (1 - steering) + gear * Math.cos(unit.hullYaw) * steering + sepZ) * moveSpeed * SIM_DT;
  const stepLen = Math.hypot(stepX, stepZ);
  const maxStep = Math.min(dist, moveSpeed * SIM_DT);
  if (stepLen > maxStep && stepLen > 1e-5) {
    stepX = (stepX / stepLen) * maxStep;
    stepZ = (stepZ / stepLen) * maxStep;
  }

  let nx = unit.x + stepX;
  let nz = unit.z + stepZ;

  // Crossing guardrails: keep units strictly on bridge deck / ford while crossing river!
  if (isLaurelGate) {
    const curCrossing = getCrossingAt(unit.x, unit.z);
    const rNext = curCrossing && getRiverSample(nx, nz);
    if (rNext && rNext.dist <= rNext.halfWidth + 2.0) {
      const pad = curCrossing.footOnly ? 0.6 : unit.isVehicle ? 2.0 : 1.2;
      const maxAcross = Math.max(0.8, curCrossing.halfWidth - pad);
      const dxC = nx - curCrossing.x, dzC = nz - curCrossing.z;
      const along = dxC * curCrossing.cos + dzC * curCrossing.sin;
      const across = Math.max(-maxAcross, Math.min(maxAcross, -dxC * curCrossing.sin + dzC * curCrossing.cos));
      nx = curCrossing.x + along * curCrossing.cos - across * curCrossing.sin;
      nz = curCrossing.z + along * curCrossing.sin + across * curCrossing.cos;
    }
  } else {
    const riverHalf = getRiverHalfWidth(nx);
    const nearRiverBand = Math.abs(nz - getRiverZCenter(nx)) <= riverHalf + 2.0;
    if (isOnBridge(unit.x, unit.z) && nearRiverBand) {
      const pad = unit.isVehicle ? 2.4 : 1.5;
      const deck = getCrossingAt(unit.x, unit.z, 'bridge');
      nx = Math.max(deck.minX + pad, Math.min(deck.maxX - pad, nx));
    } else if (isOnFord(unit.x, unit.z) && nearRiverBand) {
      const mob = normalizeMobilityType(unit);
      if (mob === 'infantry' || mob === 'amphibious') {
        nx = Math.max(FORD_BOUNDS.minX + 1.8, Math.min(FORD_BOUNDS.maxX - 1.8, nx));
      }
    }
  }

  // Solid building obstacle slide (AABB pre-filter skips 97% of trig calls bit-exact)
  const bPad = unit.isVehicle ? 3.6 : 2.0;
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.passable || b.state === 'rubbled') continue;
    if (wp.buildingId === b.id) continue;
    const reach = (b.width + b.depth) * 0.5 + bPad;
    if (Math.abs(nx - b.x) > reach || Math.abs(nz - b.z) > reach) continue;
    if (isInsideBuilding(b, nx, nz, bPad)) {
      const pushed = pushOutOfBuilding(b, nx, nz, bPad + 0.001);
      nx = pushed.x;
      nz = pushed.z;
    }
  }

  // Hard dry-land & cliff-impassability invariant: NEVER enter deep water, disallowed ford, or impassable cliff!
  const nextTerr = getTerrainTypeAt(nx, nz);
  const blockedNext = isWaterAt(nx, nz) || getTerrainSpeedMultiplierSafe(nextTerr, unit) <= 0 ||
      (isLaurelGate && getSpeedMultiplierAt(nx, nz, unit) <= 0) ||
      (unit.mobility === 'wheeled' && nextTerr === 'forest' && terrType !== 'forest');
  if (blockedNext) {
    // Replan only the current leg, preserving queued orders beyond it.
    const leg = unit.waypoints.findIndex(p => p.facingYaw !== null);
    const end = unit.waypoints[leg] || wp;
    const route = buildTacticalWaypoints(state, unit, end.x, end.z, activeOrder, end.facingYaw, end.buildingId);
    if (end.contactId) for (const legPoint of route) legPoint.contactId=end.contactId;
    if (smoothSteering && route.length > 1) route[0].escape = true;
    if (route.length) unit.waypoints.splice(0, Math.max(1, leg + 1), ...route);
    else { unit.waypoints.splice(0, Math.max(1, leg + 1)); unit.order = 'IDLE'; }
    nx = unit.x;
    nz = unit.z;
  }

  const clamped = clampToMap(nx, nz, 5);
  unit.vx = (clamped.x - unit.x) / SIM_DT;
  unit.vz = (clamped.z - unit.z) / SIM_DT;
  unit.speed = Math.hypot(unit.vx, unit.vz);
  unit.x = clamped.x;
  unit.z = clamped.z;
  unit.y = getElevationAt(unit.x, unit.z,state);

  if (!unit.isVehicle) {
    unit.pose = unit.moraleState === 'Pinned' || activeOrder === 'SNEAK' ? 'prone' : isSprint && unit.speed > 2.6 ? 'sprint' : terrType === 'ford' ? 'crouched' : 'standing';
  }
}

function getTerrainSpeedMultiplierSafe(terrType, unit) {
  const mob = normalizeMobilityType(unit);
  if (terrType === 'water') return 0;
  if (terrType === 'ford' && (mob === 'wheeled' || mob === 'tracked')) return 0;
  if (terrType === 'footbridge' && mob !== 'infantry') return 0;
  if (terrType === 'cliff' && mob !== 'infantry') return 0;
  return 1;
}

// Only direct bursts provide an incoming sector. A mortar landing must
// never reveal a hidden mortar team on the other side of the map.
function applyDirectFire(state, target, damage, pressure, attacker, cover = target.cover, struck = null, point = null) {
  if (state.battlefieldVersion >= 1) pressure = incomingFire(state,target,attacker,pressure,point);
  applyInfantryDamage(state,target,damage,pressure,attacker,cover,struck);
}

function applyInfantryDamage(state, target, rawDamage, suppressionSpike, attacker, cover = target.cover, struck = null) {
  if (!target.alive || target.isVehicle) return;

  // Preserve suppression as the early warning, with time to break contact
  // before attrition and casualty shock compound into an immediate rout.
  const coverReduction = .78 * (1 - cover * .93);
  const effSupp = suppressionSpike * (1 - cover * .58);
  target.suppression = Math.min(100, target.suppression + effSupp);

  const effDmg = rawDamage * coverReduction;
  if (effDmg <= 0.5) return;

  // A close HE burst has a specific exposed station. Other attacks retain
  // their original casualty draw and replay order.
  if (struck) return woundInfantry(state,target,struck,effDmg,attacker);

  const liveSoldiers = target.soldiers.filter((s) => s.alive);
  if (liveSoldiers.length === 0) return;

  const idx = Math.floor(nextRand(state) * liveSoldiers.length);
  woundInfantry(state,target,liveSoldiers[idx],effDmg,attacker);
}

// Rebuilt from the exact same ticks as the score, including on replay seeks.
// Like controlHistory this is derived report data, outside the rules and hash.
function recordInfantryLoss(state, team, x, z, count = 1, trapped = false) {
  if (!count) return;
  state.factions[team.faction].stats.soldiersLost += count;
  (state.lossHistory ??= []).push({tick:state.tick, id:team.id, faction:team.faction, x, z, count, trapped});
}

function woundInfantry(state,target,victim,effDmg,attacker) {
  victim.hp -= effDmg;

  if (victim.hp <= 55 && victim.hp > 0) {
    victim.injured = true;
  }

  if (victim.hp <= 0) {
    victim.hp = 0;
    victim.alive = false;
    markSoldierDead(victim, target);
    redistribute(target);
    recordCasualties(state, target);
    target.aliveCount = target.soldiers.filter((s) => s.alive).length;
    target.hp = target.soldiers.reduce((acc, s) => acc + (s.alive ? s.hp : 0), 0);

    // Casualty morale shock!
    target.morale = Math.max(0, target.morale - (9.5 - (target.inOfficerAura ? 2.5 : 0)));
    target.suppression = Math.min(100, target.suppression + 14);

    recordInfantryLoss(state, target, victim.worldX, victim.worldZ);
    if (attacker && attacker.faction!==target.faction) {
      state.factions[attacker.faction].stats.killsInfantry += 1;
    }

    state.events.push({
      type: 'CASUALTY',
      unitId: target.id,
      faction: target.faction,
      soldierId: victim.id,
      x: victim.worldX,
      y: getElevationAt(victim.worldX, victim.worldZ,state),
      z: victim.worldZ,
      remainingAlive: target.aliveCount
    });

    updateOperator(state, target, SIM_TICK_RATE);
    if (target.aliveCount <= 0) {
      destroyUnit(state, target, attacker);
    }
  } else {
    target.hp = target.soldiers.reduce((acc, s) => acc + (s.alive ? s.hp : 0), 0);
  }
}

// Directional Vehicle Armor: Front 60 deg (|angle| <= 30 deg), Side 120 deg (30..150 deg), Rear 60 deg (>150 deg)
function damageHull(state,target,attacker,damage,source,arc,seconds) {
  if (!target.alive || damage<=0) return;
  const previous=vehicleCondition(target);
  const amount=Math.min(target.hp,damage);
  target.hp-=amount;
  const condition=vehicleCondition(target);
  // A hard hit crossing into critical condition can throw a track.
  // Repairing mobility below the threshold still lets the crew withdraw.
  if (condition==='critical' && previous!=='critical' && amount>=50 &&
      !target.isConvoy && !target.immobilized) {
    target.immobilized=true;
    target.trackService=0;
    target.waypoints.length=0;
    target.order='IDLE';
    target.targetFacingYaw=target.hullYaw;
    target.speed=target.vx=target.vz=0;
  }
  target.stunnedTicks=Math.max(target.stunnedTicks,seconds*SIM_TICK_RATE);
  target.suppression=Math.min(100,target.suppression+(seconds?12:0));
  const component=state.missileVersion>=2 && damageComponent(target,source,arc,amount,state.tick,state.battlefieldVersion>=1);
  if (state.missileVersion>=2) target.lastHullHit={tick:state.tick,source:attacker?.flight || source,arc,amount,
    component:component || null,x:target.x,z:target.z};
  state.events.push({type:'HULL_DAMAGE',unitId:target.id,faction:target.faction,
    ...(component ? {component} : {}),
    hp:target.hp,maxHp:target.maxHp,condition,immobilized:target.immobilized,
    attackerId:attacker?.id,source:attacker?.flight || source,arc,amount,seconds,x:target.x,y:target.y,z:target.z});
  if (target.hp<=0) destroyUnit(state,target,attacker);
  else checkBailout(state,target,unloadTeams,replaceBoardOrder);
}

function applyVehicleHit(state, target, fromX, fromZ, penMm, damage, isShapedCharge, attacker, topAttack=false) {
  if (!target.alive || !target.isVehicle) return;

  const incomingYaw = Math.atan2(fromX - target.x, fromZ - target.z);
  const armorArc = impactedArc(target,fromX,fromZ);
  const lightRocket = isShapedCharge && attacker?.maxRockets > 0;
  const protectedHit = isShapedCharge && target.eraBlocks > 0 && armorArc !== 'rear';
  const source = isShapedCharge ? (lightRocket ? 'rocket' : 'atgm') :
    attacker?.crewWeapon==='gun' ? (penMm>56 ? 'gun_ap' : 'gun_he') :
    attacker?.modelKey==='tank' ? 'tank_ap' : 'autocannon';

  // Explosive Reactive Armor (ERA) block detonation on shaped-charge ATGM / RPG hits to Front or Side!
  if (protectedHit) {
    target.eraBlocks -= 1;
    target.morale = Math.max(0, target.morale - 6);
    state.events.push({
      type: 'ERA_BLAST',
      unitId: target.id,
      faction: target.faction,
      x: target.x + Math.sin(incomingYaw) * 2.1,
      y: target.y + 1.6,
      z: target.z + Math.cos(incomingYaw) * 2.1,
      normalYaw: incomingYaw,
      armorArc,
      lightRocket, remainingEra: target.eraBlocks
    });
  }

  const obliquity = lightRocket && target.modelKey==='tank' ? 1 : .9 + nextRand(state)*.22;
  const impact = armorImpact(target,armorArc,source,penMm,damage,protectedHit,obliquity,topAttack);
  if (!impact) {
    // Repeated 30mm bounces cannot panic a tank through its glacis.
    target.suppression = Math.min(100,target.suppression+(source==='autocannon'?2:8));
    state.events.push({
      type: 'RICOCHET',
      unitId: target.id,
      faction: target.faction,
      x: target.x + Math.sin(incomingYaw) * 1.9,
      y: target.y + 1.5,
      z: target.z + Math.cos(incomingYaw) * 1.9,
      normalYaw: incomingYaw,
      armorArc, source, attackerId:attacker?.id
    });
    return;
  }

  if (impact.penetrated) target.morale = Math.max(0,target.morale-(armorArc==='front'?12:16));
  target.suppression = Math.min(100,target.suppression+(impact.penetrated?20:6));
  damageHull(state,target,attacker,impact.amount,source,armorArc,impact.seconds);
}

function destroyUnit(state, unit, attacker) {
  if (!unit.alive) return;
  abandonWeapon(state, unit);
  if (unit.isVehicle) {
    unit.destroyedTick = state.tick;
    delete unit.crewOut;
    detach(state,unit,'lost');
    const lead=state.units.find(u=>u.towingId===unit.id);
    if (lead) detach(state,lead,'lost');
  }
  unit.alive = false;
  if (unit.boardTargetId) clearBoarding(state, unit);
  unit.hp = 0;
  unit.aliveCount = 0;
  unit.vx = 0;
  unit.vz = 0;
  unit.speed = 0;
  unit.waypoints = [];
  unit.breach = null;
  unit.assaultTicks = 0;

  if (unit.garrisonBuildingId) {
    ungarrisonUnit(state, unit);
  }

  unit.inContact = false;
  unit.boundState = { active: false, phase: 0, phaseTicks: 0 };
  for (const s of unit.soldiers) markSoldierDead(s, unit);

  if (unit.isConvoy) {
    unit.convoyStatus='lost';
    state.convoy.lost++;
    state.events.push({type:'CONVOY_LOST',unitId:unit.id,faction:unit.faction,
      route:unit.route,x:unit.x,z:unit.z});
  }
  if (unit.isVehicle) {
    if (unit.spottedByOrelia) rememberWreck(state,unit,'orelia');
    if (unit.spottedBySeveria) rememberWreck(state,unit,'severia');
    recordCasualties(state, unit);
    state.factions[unit.faction].stats.vehiclesLost += 1;
    if (unit.passengerId && !unloadTeams(state,unit,true)) {
      // No safe exit (for instance an amphibious vehicle lost midriver).
      const trapped=passengerTeams(state,unit);
      unit.passengerId=null;
      for (const team of trapped) {
        team.carrierId=null;
        recordCasualties(state, team, team.aliveCount);
        recordInfantryLoss(state, team, unit.x, unit.z, team.aliveCount, true);
        for (const soldier of team.soldiers) { soldier.alive=false; soldier.hp=0; }
        destroyUnit(state,team,attacker);
      }
    }
    if (attacker && attacker.faction!==unit.faction) {
      state.factions[attacker.faction].stats.killsVehicles += 1;
      state.factions[attacker.faction].stats.explosionsCaused += 1;
    }
    state.events.push({
      type: 'EXPLOSION',
      kind: 'vehicle_cookoff',
      faction: attacker ? attacker.faction : unit.faction,
      x: unit.x,
      y: unit.y + 1.2,
      z: unit.z,
      radius: 11,
      intensity: 1.35,
      caliberMm: 125
    });
  }

  // Nearby friendly units within 32m suffer morale shock from witnessing destruction
  for (const ally of state.units) {
    if (!ally.alive || ally.carrierId || ally.faction !== unit.faction) continue;
    if (dist2D(ally.x, ally.z, unit.x, unit.z) <= 32) {
      ally.morale = Math.max(0, ally.morale - (unit.isVehicle ? 11 : 6));
      ally.suppression = Math.min(100, ally.suppression + 12);
    }
  }

  state.events.push({
    type: 'UNIT_DESTROYED',
    unitId: unit.id,
    faction: unit.faction,
    modelKey: unit.modelKey,
    isVehicle: unit.isVehicle,
    x: unit.x,
    y: unit.y,
    z: unit.z
  });
}

function bunkerBlastDamage(kind,mm) {
  if (kind==='tank_he') return 135;
  if (kind==='thermobaric') return 120;
  if (kind==='gun_he') return mm>=120 ? 170 : 90;
  if (kind==='mortar_he') return mm>=120 ? 95 : mm>=82 ? 44 : 18;
  return 0;
}

function civilianBlastDamage(kind,mm,b) {
  if (kind==='strafe') return 3;
  // Successive direct-fire shells tear through previously fractured masonry.
  if (kind==='tank_he') return 70+36*(1-buildingCondition(b));
  if (kind==='thermobaric') return 105;
  if (kind==='gun_he') return mm>=120 ? 115 : 70;
  if (kind==='mortar_he') return mm>=120 ? 100 : mm>=82 ? 48 : 20;
  return 0;
}

function damageBuilding(state,b,amount,impactFaction) {
  if (amount<=0 || b.passable || b.state==='rubbled') return;
  const prevStage=buildingDamageStage(b), prevState=b.state;
  b.hp=Math.max(0,b.hp-amount);
  const stage=buildingDamageStage(b);
  if (stage===prevStage) return;
  if (stage===4) {
    b.state='rubbled';
    b.collapsedTick=state.tick;
  }
  else if (stage>=2) b.state='cutaway2';
  state.events.push({
    type:stage===4 ? 'BUILDING_RUBBLED' : 'BUILDING_DAMAGED',
    ...(impactFaction ? {impactFaction} : {}),
    buildingId:b.id, name:b.name, x:b.x, y:getElevationAt(b.x,b.z,state), z:b.z,
    width:b.width, depth:b.depth, prevState, state:b.state, stage, condition:buildingCondition(b)
  });
}

function collapseOnTeam(state,u,hit,attacker) {
  evacuateBuilding(state,u,hit);
  applyInfantryDamage(state,u,145,55,attacker,0);
  if (state.battlefieldVersion>=7 && u.alive && u.moraleState==='Panicked') {
    const home=towardHome(state,u,65);
    u.order='FALLBACK';
    u.waypoints=buildTacticalWaypoints(state,u,home.x,home.z,u.order,null);
  }
}

function legacyExit(state,u,hit) {
  const {b}=hit;
  const c=Math.cos(b.rotY||0), s=Math.sin(b.rotY||0);
  const w=b.width/2+3.25, d=b.depth/2+3.25;
  // Try the short exits first. Don't stack both squads on a single doorway
  // or force a survivor through the neighbouring wall into another house.
  const sides=w<d ? [[w,0],[-w,0],[0,d],[0,-d]] : [[0,d],[0,-d],[w,0],[-w,0]];
  let exit=hit.exit;
  for (const [dx,dz] of sides) {
    const x=b.x+dx*c-dz*s, z=b.z+dx*s+dz*c;
    if (x===exit?.x && z===exit.z) continue;
    if (Math.abs(x)>MAP_BOUNDS.maxX-5 || Math.abs(z)>MAP_BOUNDS.maxZ-5 ||
        !getSpeedMultiplierAt(x,z,u) || state.buildings.some(other=>
          other!==b && !other.passable && other.state!=='rubbled' && isInsideBuilding(other,x,z,2))) continue;
    exit={x,z};
    break;
  }
  return exit;
}

function evacuateBuilding(state,u,hit) {
  const {b}=hit;
  const exit=state.battlefieldVersion>=7 ? withdrawalExit(state,u,b) : legacyExit(state,u,hit);
  // A completely enclosed site is safer to leave through the rubble itself.
  if (!exit && b.state!=='rubbled') return;
  ungarrisonUnit(state,u);
  hit.exit=exit;
  u.x=exit?.x ?? b.x;
  u.z=exit?.z ?? b.z;
  u.y=getElevationAt(u.x,u.z,state);
  u.fireOrder=u.targetUnitId=u.autoTargetId=null;
  // Direct fire can arrive after this tick's formation pass.
  evaluateUnitCover(state,u);
}

// A trench stops distant fragments, but the gun and its working party have
// no roof. Resolve a close burst at the occupied stations before a handoff.
function hitGunPosition(state,u,x,z,d,mm,damage,pressure,attacker) {
  const reach=mm>=120 ? 7.5 : mm>=82 ? 6 : 4.25;
  if (d>=reach) return false;
  const proximity=1-d/reach;
  const loss=Math.round((mm>=120 ? 160 : mm>=82 ? 118 : attacker?.pass ? 30 : 60)*proximity**1.5);
  const stations=u.soldiers.filter(s=>s.alive).map(s=>({
    s, distance:dist2D(x,z,s.worldX,s.worldZ)
  })).sort((a,b)=>a.distance-b.distance);
  // Shock is applied once per team. A second crewman can catch fragments
  // only if his station is also within the burst core.
  for (const [i,station] of stations.slice(0,2).entries()) {
    const exposure=Math.max(0,1-station.distance/reach);
    if (i && exposure<.25) break;
    const cover=u.cover*(1-.9*exposure);
    const force=damage*(1+1.55*exposure)*(i ? .65 : 1);
    applyInfantryDamage(state,u,force,i ? 0 : pressure*(1+2*proximity),attacker,cover,station.s);
  }
  if (loss) {
    u.gunIntegrity=Math.max(0,(u.gunIntegrity ?? 100)-loss);
    if (!u.gunIntegrity) abandonWeapon(state,u);
    else if (!u.abandoned) state.events.push({type:'GUN_DAMAGED',unitId:u.id,faction:u.faction,
      x:u.x,y:u.y,z:u.z,integrity:u.gunIntegrity});
  }
  return true;
}

// Resolve fragments at occupied positions, not at the formation marker.
// A roof transmits shock across its footprint. Open-topped posts, trenches
// and field teams instead take the blast at the nearest exposed stations.
function hitBlastTeam(state,u,x,z,radius,mm,damage,pressure,attacker,hit,kind) {
  const mortar=kind==='mortar_he';
  const strafe=kind==='strafe' && state.battlefieldVersion>=4;
  const frag=kind==='grenade';
  const breach=kind==='thermobaric';
  const stations=[];
  for (const s of u.soldiers) {
    if (!s.alive) continue;
    const d=dist2D(x,z,s.worldX,s.worldZ);
    if (!hit && d>radius) continue;
    // A wall can screen one end of a section while leaving the other exposed.
    if (!hit && state.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
      !isInsideBuilding(b,x,z) && segmentIntersectsBox2D(x,z,s.worldX,s.worldZ,b))) continue;
    stations.push({s,d});
  }
  if (!stations.length) return;
  stations.sort((a,b)=>a.d-b.d);

  if (hit) {
    const direct=hit.distance===0;
    const falloff=direct ? 1 : .55*(1-.72*hit.distance/radius);
    const concrete=hit.b.kind==='bunker';
    const cover=breach ? u.cover*.45 : direct ? u.cover*(mm>=100 ? .62 : .84) : u.cover;
    let shock=direct ? (mm>=100 ? 1.65 : 1.23) : 1;
    // A fractured roof transmits the concussion of a hit into the room.
    if (state.battlefieldVersion>=7 && concrete && direct && mm>=60) {
      const stage=buildingDamageStage(hit.b);
      shock*=stage===3 ? 1.40 : stage===2 ? 1.12 : 1;
    }
    // Spall can reach a second station on a roof strike. Concrete contains
    // it until badly fractured. A near miss still has to get through a wall.
    const spall=direct && (!concrete || buildingDamageStage(hit.b)>=3);
    const first=nextRand(state)<.5 || stations.length===1 ? 0 : 1;
    applyInfantryDamage(state,u,damage*falloff,pressure*falloff*shock,attacker,cover,stations[first].s);
    if (spall && stations.length>1) applyInfantryDamage(state,u,damage*.45,0,attacker,cover,stations[1-first].s);
    if (!(state.battlefieldVersion>=6) && u.alive && u.suppression>=86 && !concrete && buildingDamageStage(hit.b)===3)
      evacuateBuilding(state,u,hit);
    return;
  }

  // Direct-fire HE has a smaller fragment core than a heavy mortar.
  const core=frag ? 3 : !mortar ? 4.5 : mm>=120 ? 6.5 : mm>=82 ? 5 : 3.5;
  const work=earthworkAt(u.x,u.z,state);
  const outside=work && earthworkAt(x,z,state)!==work;
  // One fragment pattern and one pressure spike per team, independent of
  // how many positions are occupied. Distant splinters thin out quickly.
  const pattern=.93+.14*nextRand(state);
  const limit=strafe ? 4 : frag ? 2 : !mortar ? 3 : mm>=120 ? 4 : mm>=82 ? 3 : 2;
  // Pin a fresh team on a close 82 mm hit. Panic still follows repeated
  // impacts, compound casualty shock or an already shaken formation.
  // A blast inside the perimeter bypasses the sandbags for shock only.
  // Fragments still have to reach an occupied station to inflict a wound.
  if (state.battlefieldVersion>=6 && mm>=60 && isPostId(u.garrisonBuildingId) &&
      isInsideBuilding(garrisonSite(state,u.garrisonBuildingId),x,z)) pressure*=1.3;
  const maxShock=frag ? 78 : mm>=120 ? 80 : mm>=82 ? 68 : 54;
  for (let i=0;i<stations.length && i<limit;i++) {
    const {s,d}=stations[i];
    const close=Math.max(0,1-d/core);
    if (i && d>=core*1.4) break;
    const falloff=1-d/radius;
    // A round outside the parapet hits the bank first. Inside the pit a
    // near burst defeats part of the cover, without stripping distant bays.
    const cover=u.cover*(breach ? .45 : frag ? .55 : 1)*(1-close*(outside ? .18 : work ? .65 : .85));
    // The 30 mm burst throws short-range splinters across adjacent
    // stations. Beyond 4 m it can still pin but cannot inflict a wound.
    const force=strafe
      ? damage*6*pattern*Math.max(0,1-d/4)*(.80**i)*(1-u.cover*.95)*(u.deployProne ? .72 : 1)
      : damage*pattern*falloff*(1+(frag ? .9 : 1.45)*close)*(.72**i);
    const shock=i ? 0 : Math.min(maxShock,pressure*(1-.72*d/radius)*(1+.7*close));
    applyInfantryDamage(state,u,force,shock,attacker,cover,s);
  }
}

// Snapshot before a carrier can eject its passengers. The next shell can
// hit dismounts, but their position after ejection did not exist at impact.
function exposedAtImpact(state) {
  return state.mortarVersion>=2 ? state.units.filter(u=>!u.carrierId) : state.units;
}

function triggerAreaExplosion(state, faction, x, z, radius, rawDamage, suppressionPower, caliberMm, kind,
    attacker = null, exposed = exposedAtImpact(state), hullImpact = false) {
  const y = getElevationAt(x, z,state);
  state.factions[faction].stats.explosionsCaused += 1;

  state.events.push({
    type: 'EXPLOSION',
    kind,
    faction,
    x,
    y,
    z,
    radius,
    ...(attacker?.flight ? {flight:attacker.flight} : {}),
    intensity: kind==='strafe' ? .28 : caliberMm >= 120 ? 1.3 : 0.95,
    caliberMm
  });

  if (!hullImpact && kind!=='strafe') recordShellCrater(state,x,z,caliberMm,kind);

  const paired=kind==='strafe' && state.battlefieldVersion>=4;
  const garrisons=new Map();
  for (const b of state.buildings) {
    if (b.passable || b.state==='rubbled') continue;
    const distance=blastDistanceToBuilding(b,x,z);
    if (distance>radius) continue;
    const bunker=b.kind==='bunker';
    if (state.battlefieldVersion>=6 || (bunker && state.battlefieldVersion>=5)) {
      const damage=structureImpact(b,kind,caliberMm,state.battlefieldVersion,
        {jet:attacker?.flight==='jet',distance,radius,pass:attacker?.pass});
      damageBuilding(state,b,damage,faction);
      // A near miss can still shake a team even if it did not chip the wall.
      if (b.garrisonIds.length && (damage || bunkerBlastDamage(kind,caliberMm) || (!bunker && paired))) {
        garrisons.set(b.id,{b,distance});
      }
      continue;
    }
    const damage=bunker ? bunkerBlastDamage(kind,caliberMm) :
      paired ? (attacker.pass===1 ? 2 : 1) : civilianBlastDamage(kind,caliberMm,b);
    if (!damage) continue;
    const reach=bunker ? 2.5 : radius*.60;
    const strength=distance===0 ? 1 : (bunker ? .18 : .35)*Math.max(0,1-distance/reach);
    damageBuilding(state,b,Math.round(damage*strength));
    if (b.garrisonIds.length) garrisons.set(b.id,{b,distance});
  }

  // Resolve each squad once, even when evacuation moves it into the blast.
  for (const u of exposed) {
    if (!u.alive || u.carrierId) continue;
    const hit=u.garrisonBuildingId && garrisons.get(u.garrisonBuildingId);
    if (hit?.b.state==='rubbled') {
      collapseOnTeam(state,u,hit,attacker);
      continue;
    }
    if (hit && !u.isVehicle) {
      u.cover=buildingProtection(hit.b);
      u.coverQuality=coverGrade(u.cover);
    }
    const mannedGun=u.crewWeapon==='gun' && !u.abandoned;
    if (state.mortarVersion>=2 && kind!=='gun_ap' && !u.isVehicle &&
        (!mannedGun || (state.ordnanceVersion>=2 && state.gunBlastVersion>=2))) {
      // Only a close HE hit can damage the gun. At the edge of the blast
      // its outlying crew are still exposed, even if the breech is clear.
      if (mannedGun && !hit && kind!=='thermobaric') {
        const distance=dist2D(x,z,u.x,u.z);
        const impact=1-distance/radius*.72;
        if (distance<=radius && hitGunPosition(state,u,x,z,distance,caliberMm,
          rawDamage*impact,suppressionPower*impact,attacker)) continue;
      }
      hitBlastTeam(state,u,x,z,radius,caliberMm,rawDamage,suppressionPower,attacker,hit,kind);
      continue;
    }
    const d=hit ? hit.distance : dist2D(x,z,u.x,u.z);
    if (d>radius) continue;
    const direct=hit && d===0;
    const falloff=(1-d/radius*.72)*(hit && !direct ? .55 : 1);
    if (!u.isVehicle) {
      if (state.gunBlastVersion>=2 && u.crewWeapon==='gun' && !u.abandoned && !u.garrisonBuildingId &&
          (kind==='mortar_he' || kind==='tank_he' || kind==='gun_he') &&
          hitGunPosition(state,u,x,z,d,caliberMm,rawDamage*falloff,suppressionPower*falloff,attacker)) continue;
      const cover=kind==='thermobaric' ? u.cover*.45 :
        direct ? u.cover*(caliberMm>=100 ? .62 : .84) : u.cover;
      const shock=direct ? (caliberMm>=100 ? 1.65 : 1.23) : 1;
      // The core of a tank HE burst can kill an exposed soldier outright.
      const core=kind==='tank_he' && !u.garrisonBuildingId && d<3 ? 2 : 1;
      applyInfantryDamage(state,u,rawDamage*falloff*core,suppressionPower*falloff*shock,attacker,cover);
      // A panicked team abandons a failing civilian roof. Concrete holds
      // until collapse unless the defenders rout or receive a move order.
      if (!(state.battlefieldVersion>=6) && hit && u.alive && u.suppression>=86 && hit.b.kind!=='bunker' && buildingDamageStage(hit.b)===3)
        evacuateBuilding(state,u,hit);
    } else {
      u.suppression = Math.min(100, u.suppression + suppressionPower * 0.45 * falloff);
      const impact=blastEffect(u,x,z,caliberMm,kind);
      if (kind==='strafe' && impact) {
        impact.damage=Math.round(impact.damage*(u.modelKey==='tank'?.24:.55)*(paired ? .46 : 1));
        impact.stun=0;
      }
      if (impact) damageHull(state,u,attacker,impact.damage,kind,impact.direct?'direct':'splash',impact.stun);
    }
  }
}

function recordShots(state,shooter,target,count) {
  state.factions[shooter.faction].stats.shotsFired+=count;
  if (shooter.coveringTargetId || shooter.coveringBurstId)
    shooter.coveringBurstId=target?.id && target.id===shooter.coveringTargetId ? target.id : null;
  if (!target?.id || target.area || target.faction===shooter.faction) return;
  // Keep tracking the current threat through a crossfire. Contact and
  // line of sight are still required before any return shot is allowed.
  if (target.recentAttackerId!==shooter.id && target.recentAttackerId &&
      target.autoTargetId===target.recentAttackerId && state.tick<target.returnUntilTick) return;
  target.recentAttackerId=shooter.id;
  target.returnUntilTick=state.tick+5*SIM_TICK_RATE;
}

// Friendly launchers wait for an in-flight shot and a short damage report.
// Return fire against an active tank can justify a staggered second shot.
// Deliberate Fire orders bypass the reservation, never suppression or LOS.
function coveredByMissile(state,unit,foe) {
  if (foe.missileReviewUntil>state.tick) return true;
  let inbound=0;
  for (const p of state.projectiles) {
    if (p.kind!=='atgm' || p.faction!==unit.faction || p.targetUnitId!==foe.id || p.guidanceLost) continue;
    if (++inbound>=2 || foe.modelKey!=='tank' || !foe.firingRevealTicks ||
        foe.hp<=foe.maxHp*.6 || state.tick-p.launchTick < 1.6*SIM_TICK_RATE) return true;
  }
  return false;
}

// Leave room for the initial climb and the terminal descent. A vehicle
// driving into the flight path after release can still intercept the shot.
function friendlyInLaunchLane(state,unit,target) {
  return state.units.some(u => u!==unit && u.faction===unit.faction && u.alive && u.isVehicle &&
    (dist2D(unit.x,unit.z,u.x,u.z)<16 || dist2D(target.x,target.z,u.x,u.z)<16) &&
    segmentCircleDistSq(unit.x,unit.z,target.x,target.z,u.x,u.z)<2.1**2);
}

// A team planting a charge is below the victim's guns, not invisible to
// other vehicles. Older commands granted the same blind spot to every hull.
function underOwnGuns(state,unit,target,distance) {
  return unit.isVehicle && target?.assaultTicks &&
    (!(state.mortarVersion>=2) || target.waypoints[0]?.vehicleId===unit.id) &&
    (distance ?? dist2D(unit.x,unit.z,target.x,target.z))<=6;
}

function selectTargetForUnit(state, unit, previous=unit.autoTargetId) {
  const enemyFaction = unit.faction === 'orelia' ? 'severia' : 'orelia';
  const isSpotted = (foe) => (unit.faction === 'orelia' ? foe.spottedByOrelia : foe.spottedBySeveria);
  const def = getUnitDefinition(unit.typeId);

  // Validate explicit player/AI focus target first
  if (unit.targetUnitId) {
    const t = state.units.find((u) => u.id === unit.targetUnitId && u.alive && u.faction === enemyFaction);
    if (!t && !unit.waypoints.length) unit.targetUnitId = null;
    if (t && isSpotted(t) && canEngage(state, unit, t)) {
      return t;
    }
  }

  let best = null;
  let bestScore = -1e9;
  const protectedHull=unit.escortId && resolveUnit(state,unit.escortId);

  for (let i = 0; i < state.units.length; i++) {
    const foe = state.units[i];
    if (!foe.alive || foe.faction !== enemyFaction || !isSpotted(foe) || !canWatch(state,unit,foe)) continue;
    const d = dist2D(unit.x, unit.z, foe.x, foe.z);
    if (!canEngage(state, unit, foe, d)) continue;
    if (hasSniper(unit) && unit.speed>=.25 && d>def.rifleRange && !foe.isVehicle) continue;

    // Save the last disposable rocket for a deliberate Fire order or
    // close defence. Ordinary area fire never spends one.
    if (underOwnGuns(state,unit,foe,d)) continue;
    if (foe.isVehicle && !(foe.isConvoy || foe.variant==='supply') && unit.rockets===1 && d>55 && impactedArc(foe,unit.x,unit.z)==='front') continue;

    // Score target priority: ATGM/MBTs prioritize enemy armor; rifles/breach prioritize infantry
    let score = -d * 0.6;
    if (hasSniper(unit) && d>=45 && (foe.crewWeapon || foe.modelKey==='atgm' || foe.hasReconDrone)) score+=35;
    if (foe.id===unit.recentAttackerId) score+=100;
    // Support can outweigh a closer routine target but never a deliberate
    // focus, an assault assignment, or an enemy in the same room.
    if (foe.id===unit.coveringTargetId) score+=80;
    // Score only visible, shootable threats. A close assault on the
    // escorted vehicle outranks an ordinary rifle exchange.
    if (protectedHull && !foe.isVehicle) {
      if (dist2D(foe.x,foe.z,protectedHull.x,protectedHull.z)<25) score+=240;
      else if (foe.id===protectedHull.recentAttackerId || foe.modelKey==='atgm' || foe.variant==='at_gun') score+=140;
    }
    // The occupants of the assigned house take precedence over distant fire.
    if (foe.garrisonBuildingId && foe.garrisonBuildingId === unit.assaultSupport?.buildingId) score += 270;
    else if (unit.order === 'ASSAULT' && foe.garrisonBuildingId &&
        foe.garrisonBuildingId === unit.waypoints[0]?.buildingId) score += 180;
    else if (!unit.isVehicle && !foe.isVehicle && d < 20 && unit.speed < .25) score += 120;
    if (foe.id===previous) score+=14;
    if (foe.isVehicle) {
      if (unit.atgmAmmo > 0 || def.mainWeapon === 'cannon_125mm' || unit.variant === 'at_gun') score += 160;
      else if (def.mainWeapon === 'autocannon_30mm') score += foe.modelKey === 'tank' ? -40 : 95;
      else if (def.lightAtRange && d <= def.lightAtRange) score += 75;
      else score -= 110; // Rifles don't waste magazines plinking MBT front glacis when infantry are near
      if (state.missileVersion>=2 && unit.atgmAmmo && coveredByMissile(state,unit,foe)) score-=185;
    } else {
      if (def.modelKey === 'atgm') score -= 45; // ATGM teams prefer saving reveal for armor
      else score += 85;
      if (foe.modelKey === 'atgm') score += 35;
    }
    if (score > bestScore) {
      bestScore = score;
      best = foe;
    }
  }

  return best;
}

// Build a fresh set of occupied ports from this tick's contacts before either
// team takes its seats. Do not retain references to enemies across fog changes.
function assignWindowFire(state,unit) {
  unit.windowPorts=null;
  if (unit.holdFire || unit.stunnedTicks || unit.moraleState==='Routed' || unit.moraleState==='Panicked') return;
  const b=garrisonSite(state,unit.garrisonBuildingId);
  if (!b || b.kind==='fob') return;
  const fire=unit.fireOrder;
  const main=fire ? fire.targetUnitId ? state.units.find(t=>t.id===fire.targetUnitId && hasContact(unit.faction,t)) : fire
    : selectTargetForUnit(state,unit);
  if (!main || (fire && fireSolution(state,unit,main,'TRACK').reason)) return;
  const port=firingPort(b,main);
  if (!port) return;
  unit.windowPorts=[{...port,targetId:main.id}];
  // Split only genuine rifle sections with both files still fighting.
  // An explicit focus, a single crew weapon or an anti-armor shot takes priority.
  if (fire || unit.targetUnitId || main.isVehicle || !getUnitDefinition(unit.typeId).fireteams ||
      unit.file || unit.aliveCount<4 || unit.assaultSupport) return;
  const alternate=[];
  for (const foe of state.units) {
    if (foe===main || foe.isVehicle || !hasContact(unit.faction,foe)) continue;
    const p=firingPort(b,foe);
    if (!p || p.side===port.side || !canEngage(state,unit,foe)) continue;
    const distance=dist2D(unit.x,unit.z,foe.x,foe.z);
    if (!alternate[p.side] || distance<alternate[p.side].distance)
      alternate[p.side]={...p,targetId:foe.id,distance};
  }
  for (const other of alternate) if (other) unit.windowPorts.push(other);
}

function suppressArea(state, unit, point, damage, suppression, burstPort=null) {
  // Keep the beaten zone fixed, even if a hidden squad enters or leaves it.
  // Masonry and intervening trees shield squads on the far side.
  const relay=unit.fireOrder?.relay;
  const observer=relay && state.units.find(o=>o.id===unit.fireOrder.observerId);
  for (const other of state.units) {
    if (!other.alive || other.carrierId || other.isVehicle || other.faction === unit.faction) continue;
    const d = dist2D(other.x,other.z,point.x,point.z);
    if (d > 12) continue;
    if (relay) {
      if (!observer || !hasContact(unit.faction,other) || !hasLineOfSight(state,observer,other) ||
          !singleScreen(state,unit,other,burstPort)) continue;
    } else if (!hasClearShot(state,unit,other)) continue;
    const weight = 1 - .7 * d / 12;
    // A full rifle squad can keep heads down with deliberate area fire.
    // A braced gun team already delivers stronger, more frequent bursts.
    const rifle = unit.modelKey === 'infantry' && !unit.variant;
    // Concentrate deliberate fire on the occupied parapet or windows until
    // heads go down. Keep ordinary cover, casualty and recovery rules intact.
    const parapet = rifle && state.combatVersion >= 2 && other.suppression < 64 &&
      (other.garrisonBuildingId || earthworkAt(other.x,other.z,state)?.kind === 'trench');
    const pressure = parapet ? 2.45 : rifle ? 1.65 : 1.2;
    applyDirectFire(state,other,relay ? 0 : damage * .28 * weight,
      suppression * pressure * weight * (relay ? .5 : 1),unit,other.cover,null,point);
  }
}

// The automatic gunner observes the same safe radius as the preview. A manual
// fire mission accepts the commander's risk, including troops arriving later.
function updatePiece(state, u, def) {
  const mortar = u.crewWeapon === 'mortar';
  const fire = u.fireOrder;
  const smoke = fire?.orderType === 'SMOKE_FIRE';
  const previous = u.autoTargetId;
  u.autoTargetId = null;
  u.weaponRecoil = Math.max(0, u.weaponRecoil - SIM_DT * 3.5);
  if (u.reloadTicks > 0) u.reloadTicks--;
  if (u.abandoned) return 'Abandoned';
  if (u.moraleState === 'Pinned' && u.speed <= .05) return 'Pinned';
  if (u.speed > .05 || u.waypoints.length) {
    u.setupTicks = Math.ceil(def.setupSeconds * SIM_TICK_RATE);
    u.weaponYaw = u.hullYaw;
    return 'Moving';
  }
  if (u.moraleState === 'Pinned' || u.moraleState === 'Routed' || u.moraleState === 'Panicked') {
    return u.moraleState;
  }
  if (u.handoffTicks > 0) {
    u.handoffTicks--;
    return 'Changing gunner';
  }
  if (u.setupTicks > 0) {
    // Honor the final facing chosen while dragging a move order.
    u.weaponYaw = u.hullYaw;
    u.setupTicks--;
    return 'Setting up';
  }
  if (u.holdFire) return 'Holding fire';
  const point = fire ? (fire.targetUnitId ? state.units.find(t => t.id === fire.targetUnitId) : fire)
    : !mortar && selectTargetForUnit(state, u, previous);
  if (!point) {
    if (fire) u.fireOrder = null;
    if (!u.ammo) return u.crewSmoke ? 'Smoke only' : 'Out of ammo';
    return u.reloadTicks ? 'Reloading' : mortar ? 'Ready' : 'Watching';
  }
  const solution = fireSolution(state, u, point, fire?.orderType);
  if (solution.reason) {
    if (fire && point.alive !== false) rejectOrder(state, u, solution.reason, point.id);
    u.fireOrder = null;
    return 'No shot';
  }
  if (fire) {
    fire.x = point.x;
    fire.z = point.z;
  }
  u.autoTargetId = point.id || null;
  if (!fire && previous !== point.id) u.aimReadyTick = state.tick + Math.ceil(recognitionDelay(state,u,u.recentAttackerId===point.id ? .8 : 1.65) * SIM_TICK_RATE);
  const aimYaw = Math.atan2(point.x - u.x, point.z - u.z);
  u.weaponYaw = rotateToward(u.weaponYaw, aimYaw, SIM_DT * (mortar ? 3.4 : 1.25));
  u.hullYaw = u.targetFacingYaw = u.weaponYaw;
  if (u.reloadTicks > 0) return 'Reloading';
  if (Math.abs(angleDiff(aimYaw, u.weaponYaw)) > .06 || state.tick < u.aimReadyTick) return 'Aiming';
  if (!fire && wouldDropAssaultSite(state,u,point,'gun_he',def.caliberMm)) return 'Covering assault';
  if (!fire && (state.mortarVersion>=2
      ? friendlyBlastRisk(state,u.faction,point.x,point.z,solution.radius+solution.scatter)
      : state.units.some(ally => ally.alive && ally.faction === u.faction &&
        dist2D(ally.x, ally.z, point.x, point.z) <= solution.radius + solution.scatter))) return 'Friendlies close';

  const bearing = nextRand(state) * Math.PI * 2;
  const drift = Math.sqrt(nextRand(state)) * solution.scatter;
  const dest = clampToMap(point.x + Math.sin(bearing)*drift, point.z + Math.cos(bearing)*drift, 0);
  const durationTicks = Math.ceil(SIM_TICK_RATE * solution.flightSeconds);
  const startY = u.y + (mortar ? 1.15 : 1.4);
  const id = 'proj_' + state.nextEntityId++;
  state.projectiles.push({
    id, faction:u.faction, kind:u.crewWeapon, smoke, attackerId:u.id, typeId:u.typeId,
    x:u.x, y:startY, z:u.z, startX:u.x, startY, startZ:u.z, vx:0, vy:0, vz:0,
    aimX:dest.x, aimZ:dest.z, endY:getElevationAt(dest.x,dest.z,state) + (mortar ? 0 : 1.2),
    ttl:durationTicks, durationTicks, arc:mortar ? 14 + solution.flightSeconds * 6 : .65,
    armorPiercing:u.variant === 'at_gun' && point.isVehicle, radius:solution.radius
  });
  u.weaponRecoil = 1;
  u.lastCrewShotTick = state.tick;
  u.firingRevealTicks = SIM_TICK_RATE * (mortar ? 3 : 5);
  if (smoke) u.crewSmoke--;
  else u.ammo--;
  u.reloadTicks = Math.ceil(def.reloadSeconds * SIM_TICK_RATE *
    (u.aliveCount < def.squadSize ? 1.25 : 1));
  recordShots(state,u,mortar ? null : point,1);
  state.events.push({type:'CREW_FIRE', faction:u.faction, unitId:u.id, weapon:u.crewWeapon,
    x:u.x, y:startY, z:u.z, yaw:u.weaponYaw, smoke, caliberMm:def.caliberMm,
    targetX:dest.x, targetZ:dest.z, projectileId:id, impactDelaySec:durationTicks / SIM_TICK_RATE});
  if (fire) {
    if (fire.roundsLeft) fire.roundsLeft--;
    if (fire.roundsLeft === 0 || (!smoke && !u.ammo)) u.fireOrder = null;
  }
  return smoke ? 'Firing smoke' : 'Firing';
}

function impactPiece(state, p) {
  const def = getUnitDefinition(p.typeId);
  const attacker = state.units.find(u => u.id === p.attackerId);
  if (p.smoke) {
    spawnSmokeCloud(state, p.faction, p.aimX, p.aimZ, p.radius, 24);
    return;
  }
  const exposed=exposedAtImpact(state);
  let hullImpact=false;
  // HE is already evaluated against the hull by blastEffect. Applying the
  // gun's penetration damage as well can make a ground shot deadlier than AP.
  if (p.kind === 'gun' && (p.armorPiercing || !(state.mortarVersion>=2))) {
    // A fired shell cannot follow a dodging vehicle or identify its side.
    // Resolve the closest hull in the impact footprint including allies.
    let struck;
    let nearest = 3.2;
    for (const unit of state.units) {
      if (!unit.isVehicle || !unit.alive) continue;
      const distance = dist2D(unit.x, unit.z, p.aimX, p.aimZ);
      if (distance < nearest) {
        struck = unit;
        nearest = distance;
      }
    }
    hullImpact=!!struck && state.mortarVersion>=2;
    if (struck) applyVehicleHit(state, struck, p.startX, p.startZ,
      p.armorPiercing ? def.mainPen : Math.min(56, def.mainPen), def.armorDamage, false, attacker);
  }
  triggerAreaExplosion(state, p.faction, p.aimX, p.aimZ, p.radius,
    def.mainDamage * (p.armorPiercing ? .25 : 1), def.suppressionPower, def.caliberMm,
    p.kind === 'mortar' ? 'mortar_he' : p.armorPiercing ? 'gun_ap' : 'gun_he', attacker, exposed, hullImpact);
}

// Only an uncommitted rifleman can defend the crew. He never changes
// the gunner's target, traverse, primary reload, or outstanding fire mission.
function updateCrewGuard(state,u) {
  if (u.abandoned || u.holdFire || u.waypoints.length || u.speed>.05 || u.handoffTicks ||
      u.aliveCount<3 || !u.guardAmmo || state.tick<u.guardReadyTick ||
      u.moraleState!=='Stable' || u.order==='SNEAK') return;
  const guard=u.soldiers.find(s=>s.alive && crewRole(u,s.index)==='spotter');
  if (!guard) return;
  const x=guard.worldX, z=guard.worldZ;
  let target, best=Infinity;
  for (const t of state.units) {
    if (t.isVehicle || !hasContact(u.faction,t)) continue;
    const d=dist2D(x,z,t.x,t.z);
    const incoming=t.id===u.recentAttackerId;
    if (d>(incoming?110:75) || !hasClearShot(state,{x,z},t)) continue;
    const score=d-(incoming?110:0);
    if (score<best) { target=t; best=score; }
  }
  if (!target) return;
  if (u.burstStore) spendBurst(u,guard);
  else u.guardAmmo--;
  u.guardReadyTick=state.tick+2*SIM_TICK_RATE;
  u.guardYaw=Math.atan2(target.x-x,target.z-z);
  u.firingRevealTicks=Math.max(u.firingRevealTicks,2*SIM_TICK_RATE);
  recordShots(state,u,target,2);
  const y=getElevationAt(x,z,state)+1, hit=nextRand(state)<.44;
  state.events.push({type:'MUZZLE_FLASH',unitId:u.id,faction:u.faction,weaponKind:'rifle',
    soldierIndex:guard.index,x,y,z,yaw:u.guardYaw,intensity:.35},
    {type:'TRACER',unitId:u.id,faction:u.faction,weaponKind:'rifle',fromX:x,fromY:y,fromZ:z,
      toX:target.x,toY:target.y+1,toZ:target.z,hit,caliberMm:5.45});
  applyDirectFire(state,target,hit ? 8 : state.mortarVersion>=2 ? 0 : 1,3,u);
}

function updateContact(state, unit) {
  if (!unit.alive) return;
  if (!(unit.autoTargetId || unit.targetUnitId || unit.firingRevealTicks > 0 || unit.recentAttackerId)) {
    if (state.tick - unit.lastCombatTick > 4 * SIM_TICK_RATE) unit.inContact = false;
    return;
  }
  unit.lastCombatTick = state.tick;
  if (unit.inContact || state.tick - unit.lastContactEventTick < 18 * SIM_TICK_RATE ||
      !(unit.autoTargetId || unit.targetUnitId)) return;
  const target = state.units.find(t => (t.id === unit.autoTargetId || t.id === unit.targetUnitId) &&
    hasContact(unit.faction, t));
  if (!target) return;
  unit.inContact = true;
  unit.lastContactEventTick = state.tick;
  const targetKind = target.modelKey === 'tank' || target.modelKey === 'ifv' ? 'armor' :
    target.isVehicle ? 'vehicle' : target.crewWeapon ? 'crew' : 'infantry';
  state.events.push({
    type: 'SQUAD_CONTACT', faction: unit.faction, unitId: unit.id, unitName: unit.shortName || unit.name,
    targetId: target.id, targetKind, x: unit.x, z: unit.z, targetX: target.x, targetZ: target.z
  });
}

function behindWatch(unit, target) {
  const yaw = unit.windowYaw ?? unit.hullYaw;
  return (target.x-unit.x)*Math.sin(yaw) + (target.z-unit.z)*Math.cos(yaw) < 0;
}

export function carriesFrag(def) {
  return def.modelKey === 'breach' || (def.modelKey === 'infantry' && !def.crewWeapon);
}

// A frag is a single squad resource. Throw at a fixed point on a spotted
// position. Smoke, the hold-fire switch and quiet movement all gate target
// selection before this point. A moving team only throws on an assault.
function throwGrenade(state, unit, target, dist) {
  if (!unit.grenades || unit.garrisonBuildingId || unit.moraleState !== 'Stable' ||
      target.area || target.isVehicle || target.faction === unit.faction ||
      (unit.speed > .25 && unit.order !== 'ASSAULT') || target.suppression >= 58) return false;
  const house = target.garrisonBuildingId && state.buildings.find(b => b.id === target.garrisonBuildingId);
  const radius = 6;
  let x = target.x, z = target.z;
  if (house) {
    // Aim just inside the near facade, including on rotated or deep buildings.
    const hit = {};
    if (!segmentIntersectsBox2D(unit.x,unit.z,x,z,house,0,hit)) return false;
    const t = Math.min(1, hit.t + 1/Math.max(1,dist));
    x = unit.x + (x-unit.x)*t;
    z = unit.z + (z-unit.z)*t;
    if (dist2D(unit.x,unit.z,x,z) > 17) return false;
  } else {
    if (dist < radius+2 || dist > 18 || target.speed > 1 ||
        (!target.crewWeapon && target.cover < .4 && unit.order !== 'ASSAULT')) return false;
  }
  const durationTicks = Math.ceil((.8 + dist2D(unit.x,unit.z,x,z)/30)*SIM_TICK_RATE);
  const flight = durationTicks * SIM_DT;
  // A buddy rushing into the blast can still be clear when the arm draws
  // back. Project his run through the fuse time. Walls contain indoor frags.
  if (state.units.some(a => {
    if (!a.alive || a.carrierId || a.faction !== unit.faction) return false;
    if (house) return a.garrisonBuildingId === house.id;
    if (dist2D(a.x,a.z,x,z)<=radius+2 || (state.mortarVersion>=2 && unitInBlast(state,a,x,z,radius))) return true;
    return a !== unit && a.speed > .25 && segmentCircleDistSq(a.x,a.z,
      a.x+a.vx*flight,a.z+a.vz*flight,x,z) <= (radius+1)**2;
  })) return false;
  if (state.projectiles.some(p => p.kind === 'grenade' && p.faction === unit.faction &&
      (house ? p.buildingId === house.id : dist2D(p.aimX,p.aimZ,x,z) <= radius))) return false;

  const startY = unit.y + 1.4;
  state.projectiles.push({
    id:'proj_'+state.nextEntityId++, kind:'grenade', faction:unit.faction, attackerId:unit.id,
    x:unit.x, y:startY, z:unit.z, startX:unit.x, startY, startZ:unit.z, vx:0, vy:0, vz:0,
    aimX:x, aimZ:z, endY:getElevationAt(x,z,state)+(house ? 1.45 : .15), buildingId:house?.id,
    ttl:durationTicks, durationTicks, arc:house ? 1.25 : 2.2, radius
  });
  unit.grenades--;
  unit.weaponCooldown = durationTicks*SIM_DT + .2;
  unit.firingRevealTicks = SIM_TICK_RATE * 2;
  recordShots(state,unit,target,1);
  state.events.push({type:'GRENADE_THROW', faction:unit.faction, unitId:unit.id,
    targetUnitId:target.id, buildingId:house?.id, x,z});
  return true;
}

function impactGrenade(state, p) {
  const attacker = state.units.find(u => u.id === p.attackerId);
  state.factions[p.faction].stats.explosionsCaused++;
  state.events.push({type:'EXPLOSION', kind:p.kind, faction:p.faction, x:p.x, y:p.y, z:p.z,
    radius:p.radius, intensity:.65, caliberMm:40});
  for (const u of state.units) {
    if (!u.alive || u.isVehicle || u.carrierId) continue;
    if (p.buildingId) {
      if (u.garrisonBuildingId !== p.buildingId) continue;
      if (!(state.ordnanceVersion>=2)) {
        applyInfantryDamage(state,u,78,74,attacker,u.cover*.25);
        continue;
      }
      // Concussion carries indoors, but fragments cannot reach every window
      // of a large building. Resolve the closest pair before any reassignment.
      const distance=s=>dist2D(p.x,p.z,s.worldX,s.worldZ);
      const near=u.soldiers.filter(s=>s.alive && distance(s)<=p.radius)
        .sort((a,b)=>distance(a)-distance(b)).slice(0,2);
      const cover=u.cover*.25;
      applyInfantryDamage(state,u,near.length ? 78 : 0,74,attacker,cover,near[0]);
      if (near[1]) applyInfantryDamage(state,u,78*.72,0,attacker,cover,near[1]);
    } else if (state.mortarVersion>=2) {
      if (!u.garrisonBuildingId || isPostId(u.garrisonBuildingId))
        hitBlastTeam(state,u,p.x,p.z,p.radius,40,85,76,attacker,null,'grenade');
    } else {
      const d = dist2D(u.x,u.z,p.x,p.z);
      if (d > p.radius || (u.garrisonBuildingId && !isPostId(u.garrisonBuildingId)) || state.buildings.some(b => !b.passable &&
          b.state !== 'rubbled' && segmentIntersectsBox2D(p.x,p.z,u.x,u.z,b))) continue;
      const effect = 1-.85*d/p.radius;
      applyInfantryDamage(state,u,85*effect,76*effect,attacker,u.cover*.45);
    }
  }
}

function hasSniper(unit) {
  return unit.sniperAimTicks!=null && unit.soldiers[0].alive;
}

export function sniperAimRequiredTicks(unit) {
  return Math.ceil((unit.soldiers[1].alive ? 1.6 : 2.5) * SIM_TICK_RATE);
}

// First-round probabilities against a stationary, exposed soldier every 50 metres.
const precisionCurve = [.95,.90,.85,.75,.65,.50];
function precisionShot(state, unit, target, dist, port) {
  unit.sniperAimTick=state.tick;
  if (unit.sniperTargetId!==target.id) {
    unit.sniperTargetId=target.id;
    unit.sniperAimTicks=0;
    unit.sniperCorrection=false;
  }
  if (unit.sniperCooldownTicks>0 || ++unit.sniperAimTicks<sniperAimRequiredTicks(unit)) return;

  const sniper=unit.soldiers[0];
  const x=port?.x ?? sniper.worldX, z=port?.z ?? sniper.worldZ;
  const origin={x,z,y:port ? unit.y : getElevationAt(x,z,state),garrisonBuildingId:unit.garrisonBuildingId};
  // Check each actual firing lane. A visible squad centre doesn't expose every crewman.
  let victim=null, best=-Infinity;
  for (const soldier of target.soldiers) {
    if (!soldier.alive) continue;
    const rank=(target.crewWeapon && soldier.index===target.operatorIndex ? 8 :
      ['officer','gunner','mg','sniper'].includes(soldier.role) ? 4 : 0) +
      (soldier.injured ? 1 : 0) - (soldier.inMicroCover ? 2 : 0);
    if (rank<=best) continue;
    const end={x:soldier.worldX,z:soldier.worldZ,garrisonBuildingId:target.garrisonBuildingId,
      y:target.garrisonBuildingId ? target.y : undefined};
    if (rayObstruction(state,origin,end,null,null)) continue;
    victim=soldier;
    best=rank;
  }
  unit.sniperAimTicks=0;
  if (!victim) return;
  const step=Math.max(0,Math.min(5,dist/50-1));
  const i=Math.floor(step);
  const base=precisionCurve[i]+(precisionCurve[Math.min(i+1,5)]-precisionCurve[i])*(step-i);
  const spotter=unit.soldiers[1].alive;
  const hitChance=Math.min(.97,base+(spotter && unit.sniperCorrection ? .05 : 0)) *
    (spotter ? 1 : .78) * (sniper.injured ? .72 : 1) *
    (1-Math.min(.45,target.speed*.085)) * (1-Math.min(.6,unit.suppression*.009)) *
    (1-.75*Math.max(0,target.cover-.20));
  const hit=nextRand(state)<hitChance;
  const tx=victim.worldX+(hit ? 0 : (nextRand(state)-.5)*5);
  const tz=victim.worldZ+(hit ? 0 : (nextRand(state)-.5)*5);
  const shot={unitId:unit.id,faction:unit.faction,weaponKind:'rifle',sniper:true,suppressed:true};
  state.events.push({type:'MUZZLE_FLASH',...shot,soldierIndex:0,x,y:origin.y+1.2,z,
    yaw:Math.atan2(tx-x,tz-z),intensity:.16});
  state.events.push({type:'TRACER',...shot,fromX:x,fromY:origin.y+1.2,fromZ:z,
    toX:tx,toY:(target.garrisonBuildingId ? target.y : getElevationAt(tx,tz,state))+1,toZ:tz,
    targetSoldierIndex:victim.index,hit,hitChance,caliberMm:7.62});
  // Repeated shots on the same lane give the defenders time to return fire.
  const reveal=unit.sniperCorrection ? 2.5 : 1;
  unit.sniperCorrection=true;
  unit.sniperCooldownTicks=4*SIM_TICK_RATE;
  if (unit.burstStore) spendBurst(unit,sniper);
  else unit.ammo--;
  unit.firingRevealTicks=Math.max(unit.firingRevealTicks,reveal*SIM_TICK_RATE);
  recordShots(state,unit,target,1);
  applyDirectFire(state,target,hit ? 126+nextRand(state)*36 : 0,hit ? 9 : 3,unit,target.cover,victim);
}

// An assault reserves the structure for entry. Keep the last wall up
// with automatic fire. Explicit fire missions remain demolition orders.
function wouldDropAssaultSite(state,unit,target,kind,mm,rounds=1) {
  if (!(state.battlefieldVersion>=7) || unit.fireOrder || !target.garrisonBuildingId) return false;
  const site=garrisonSite(state,target.garrisonBuildingId);
  if (!site || site.passable || site.state==='rubbled') return false;
  const damage=kind==='autocannon' ? rounds*(site.kind==='bunker' ? 2 : 3)
    : structureImpact(site,kind,mm,state.battlefieldVersion);
  if (site.hp>damage) return false;
  return state.units.some(u=>u.faction===unit.faction && assaultGoal(u)===site.id);
}

function updateUnitCombat(state, unit) {
  if (unit.alive && isOrdnance(unit)) {
    unit.crewActivity = updatePiece(state, unit, getUnitDefinition(unit.typeId));
    updateCrewGuard(state,unit);
    return;
  }
  if (unit.crewWeapon === 'mg') {
    unit.weaponYaw = unit.hullYaw;
    unit.weaponRecoil = Math.max(0, unit.weaponRecoil - SIM_DT * 8);
    unit.reloadTicks = Math.ceil(unit.weaponCooldown * SIM_TICK_RATE);
    unit.crewActivity = ['Pinned','Panicked','Routed'].includes(unit.moraleState) ? unit.moraleState
      : unit.holdFire ? 'Holding fire' : unit.speed > .25 ? 'Moving' : !unit.ammo ? 'Out of ammo'
      : unit.weaponCooldown > 0 ? 'Reloading' : unit.fireOrder || unit.autoTargetId ? 'Aiming' : 'Braced';
    if (unit.handoffTicks > 0) {
      unit.handoffTicks--;
      unit.crewActivity = 'Changing gunner';
      return;
    }
  }
  if (!unit.alive || unit.moraleState === 'Routed' || unit.moraleState === 'Panicked') {
    unit.autoTargetId = null;
    return;
  }

  const def = getUnitDefinition(unit.typeId);
  if (!def) return;

  // A quiet approach withholds automatic fire only for this leg. Never
  // overwrite the player's independent ambush setting or the next waypoint.
  if (unit.holdFire || unit.boardTicks>0 || unit.order === 'SNEAK' || unit.stunnedTicks || unit.waypoints[0]?.vehicleId) {
    unit.autoTargetId = null;
    return;
  }

  const fire = unit.fireOrder;
  let target;
  if (fire && (!fire.untilTick || state.tick <= fire.untilTick)) {
    const point = fire.targetUnitId ? state.units.find(t => t.id === fire.targetUnitId) : fire;
    // A previously clear focus must stop if smoke cuts the sight line. Only
    // a fresh deliberate order can authorize the shorter suppression burst.
    const solution = point && fireSolution(state,unit,point,'TRACK');
    if (!solution || solution.reason) {
      if (point?.alive !== false) rejectOrder(state,unit,solution?.reason || 'NO_CONTACT');
      unit.fireOrder = null;
      unit.autoTargetId = null;
      return;
    }
    target = solution.target;
    fire.x = target.x;
    fire.z = target.z;
  } else {
    unit.fireOrder = null;
    target = selectTargetForUnit(state, unit);
  }
  const previous = unit.autoTargetId;
  unit.autoTargetId = target?.id || null;

  if (underOwnGuns(state,unit,target)) return;
  if (!target) {
    // Return turret gently toward hull forward when out of combat
    if (unit.isVehicle) {
      unit.turretYaw = rotateToward(unit.turretYaw, unit.hullYaw, (def.turretTraverse || 1.4) * 0.7 * SIM_DT * (componentInfo(unit)?.traverse ?? 1));
    }
    return;
  }

  // Keep the primary aim lock while the second file takes its regular turn.
  // Never synthesize a second burst or bypass the shared ammunition budget.
  const lanes=unit.windowPorts;
  if (lanes?.length>1 && lanes[0].targetId===target.id && !unit.fireOrder && !unit.targetUnitId) {
    const lane=lanes[(unit.sectionBursts || 0)%lanes.length];
    const other=state.units.find(t=>t.id===lane.targetId);
    if (other && hasContact(unit.faction,other) && canEngage(state,unit,other)) target=other;
  }
  // An earlier unit can remove our first target during this same tick.
  const port=lanes?.find(p=>p.targetId===target.id) ??
    (unit.garrisonBuildingId && state.garrisonVersion>=2 ? firingPort(garrisonSite(state,unit.garrisonBuildingId),target) : null);
  const aimYaw = Math.atan2(target.x - unit.x, target.z - unit.z);
  const dist = dist2D(unit.x, unit.z, target.x, target.z);

  if (unit.garrisonBuildingId && unit.fireOrder) unit.windowYaw = aimYaw;
  // An automatic contact takes time to acquire. Player-designated fire
  // still respects the weapon's traverse, reload and ammunition.
  if (target.id && previous !== unit.autoTargetId) {
    const delay = unit.recentAttackerId===target.id ? .28 :
      !unit.isVehicle && dist<35 ? .23+dist/140 : .45 + Math.min(2.1, dist / 120);
    // Swinging a braced gun or switching rooms takes time. Deliberate Fire
    // still overrides automatic acquisition, including a sentry turned by hand.
    const turn = dist <= 21 && !target.isVehicle && behindWatch(unit,target)
      ? unit.crewWeapon === 'mg' ? 2 : unit.garrisonBuildingId ? 1.15 : 0 : 0;
    const shift = port && !watching(unit,target) ? (unit.crewWeapon==='mg' ? 1.5 : .45) : 0;
    const shake = state.missileVersion>=2 && target.isVehicle && unit.atgmAmmo
      ? Math.min(1,unit.suppression/65) : 0;
    unit.aimReadyTick = state.tick + Math.ceil((recognitionDelay(state,unit,delay) + turn + shift + shake) * SIM_TICK_RATE);
  }
  if (unit.isVehicle) {
    unit.turretYaw = rotateToward(unit.turretYaw, aimYaw, (def.turretTraverse || 1.4) * SIM_DT * (componentInfo(unit)?.traverse ?? 1));
    if (!unit.immobilized && unit.speed < 0.25) {
      // Stationary tanks subtly angle frontal armor toward heavy threats
      if (target.isVehicle || target.modelKey === 'atgm') {
        unit.hullYaw = rotateToward(unit.hullYaw, aimYaw, 0.85 * SIM_DT);
      }
    }
    if (Math.abs(angleDiff(aimYaw, unit.turretYaw)) > 0.14) {
      return; // Wait for turret traverse to line up!
    }
  } else if (unit.speed < 0.25) {
    unit.hullYaw = rotateToward(unit.hullYaw, aimYaw, 4.5 * SIM_DT);
  }

  // The spotter acquires the contact during the scoped aim. Stacking both
  // timers would make a dismount wait twice before returning fire.
  const scoped=hasSniper(unit) && !target.isVehicle && !target.area && dist>=45 &&
    unit.speed<.25 && unit.moraleState!=='Pinned' && unit.moraleState!=='Cowering';
  if (!unit.fireOrder && unit.targetUnitId !== target.id && state.tick < unit.aimReadyTick &&
      (!scoped || state.tick + sniperAimRequiredTicks(unit) - 1 < unit.aimReadyTick)) return;

  // Morale & movement accuracy modifiers
  const rangeRatio = dist / Math.max(1, target.area ? (def.mainRange || def.rifleRange) : engagementRange(unit, target, dist));
  let accMod = 1 - .32 * Math.max(0, Math.min(1, (rangeRatio - .45) / .55));
  if (unit.moraleState === 'Pinned') accMod *= 0.35;
  else if (unit.moraleState === 'Cowering') accMod *= 0.62;
  else if (unit.moraleState === 'Berserk') accMod *= 1.25;
  if (unit.speed > 1.0) accMod *= unit.isVehicle ? 0.68 : def.fireteams && unit.boundState.active ? .88 : .52;

  // Severia Shock Momentum trait: +15% suppression output when infantry advance within 45m of friendly armor
  let suppTrait = 1.0;
  if (unit.faction === 'severia' && !unit.isVehicle) {
    for (const ally of state.units) {
      if (ally.alive && ally.faction === 'severia' && ally.isVehicle && dist2D(unit.x, unit.z, ally.x, ally.z) <= 45) {
        suppTrait = 1.15;
        break;
      }
    }
  }

  // Reduced volume of effective return fire creates a maneuver window.
  // Explosions keep their physical blast even if the gunner is rattled.
  const burstPressure = suppTrait * (unit.moraleState === 'Pinned' ? .35 :
    unit.moraleState === 'Cowering' ? .65 : 1);
  const muzzleY = unit.y + (unit.isVehicle ? 2.1 : 1.3);
  const targetY = target.y + (target.isVehicle ? 1.5 : 1.0);

  // 1. Guided ATGM Launch (Spear-2 / Rubezh / BMP-9 ATGM against enemy vehicles)
  const condition=unit.isVehicle && vehicleCondition(unit);
  const hullReload=condition==='critical' ? 1.4 : condition==='damaged' ? 1.15 : 1;
  const fault=componentInfo(unit);
  const reloadFactor=Math.max(hullReload,fault?.reload ?? 1);
  const ifvBurst=state.battlefieldVersion>=1 && unit.modelKey==='ifv';
  if (
    target.isVehicle &&
    unit.atgmAmmo > 0 &&
    unit.atgmCooldown <= 0 &&
    dist >= 32 &&
    dist <= (def.atgmRange || 285) &&
    (!ifvBurst || preferIfvMissile(unit,target,dist,def)) &&
    (unit.isVehicle || unit.speed < 0.3) &&
    (!(state.missileVersion>=2) || (
      unit.moraleState!=='Pinned' && unit.suppression<70 && !friendlyInLaunchLane(state,unit,target) &&
      (unit.fireOrder?.targetUnitId===target.id || unit.targetUnitId===target.id || !coveredByMissile(state,unit,target))
    ))
  ) {
    unit.atgmAmmo -= 1;
    unit.atgmCooldown = 6.5 * reloadFactor;
    unit.firingRevealTicks = SIM_TICK_RATE * 5; // Backblast reveals ATGM position!
    recordShots(state,unit,target,1);

    const projId = `proj_${state.nextEntityId++}`;
    const speed = 78; // Guided ATGM flight (~3s across 230m river sightline so player sees smoke trail!)
    const dx = target.x - (port?.x ?? unit.x);
    const dy = targetY - muzzleY;
    const dz = target.z - (port?.z ?? unit.z);
    const len = Math.hypot(dx, dy, dz) || 1;

    state.projectiles.push({
      id: projId,
      kind: 'atgm',
      faction: unit.faction,
      attackerId: unit.id,
      targetUnitId: target.id,
      x: port?.x ?? unit.x + Math.sin(aimYaw) * 1.8,
      y: muzzleY,
      z: port?.z ?? unit.z + Math.cos(aimYaw) * 1.8,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      vz: (dz / len) * speed,
      speed,
      penMm: def.atgmPen || 700,
      damage: def.atgmDamage || 125,
      launchRange: dist,
      ...(state.missileVersion>=2 ? {launchTick:state.tick} : {}),
      topAttack: Boolean(def.topAttack),
      ttl: Math.ceil((dist / speed + 1.5) * SIM_TICK_RATE)
    });

    state.events.push({
      type: 'ATGM_LAUNCH',
      faction: unit.faction,
      unitId: unit.id,
      targetUnitId: target.id,
      projectileId: projId,
      fromX: port?.x ?? unit.x,
      fromY: muzzleY,
      fromZ: port?.z ?? unit.z,
      toX: target.x,
      toY: targetY,
      toZ: target.z
    });
    return;
  }

  // The gunner can sustain coax bursts on exposed troops while the
  // loader cycles the main gun. Keep area missions on their HE cadence.
  const coaxTarget = unit.modelKey==='tank' && !target.isVehicle && dist<=170;
  const betweenShells = coaxTarget && unit.weaponCooldown>0 && !target.area && !target.garrisonBuildingId;
  if ((unit.weaponCooldown > 0 && !betweenShells) || (unit.isVehicle && dist > def.mainRange)) return;

  if (throwGrenade(state,unit,target,dist)) return;

  // A breacher who holds a destructive round uses short suppressing bursts
  // at the windows instead. No damage bonus and no extra explosives.
  const coverEntry=unit.breachCharges>0 && wouldDropAssaultSite(state,unit,target,'thermobaric',115);
  // 2. Breach Team Thermobaric Rocket against garrisoned buildings / close entrenched infantry
  if (
    !unit.isVehicle &&
    unit.breachCharges > 0 && !coverEntry &&
    (!target.area || target.breachable) && !target.isVehicle &&
    dist <= (def.breachRange || 95) &&
    (unit.fireOrder || !(state.mortarVersion>=2 ? friendlyBlastRisk(state,unit.faction,target.x,target.z,16)
      : state.units.some(a => a.alive && !a.carrierId && a.faction === unit.faction &&
        dist2D(a.x,a.z,target.x,target.z) <= 16))) &&
    (target.garrisonBuildingId || target.cover >= 0.45 || dist < 60)
  ) {
    unit.breachCharges -= 1;
    // One deliberate FIRE against the structure spends one assault round.
    // Whether anyone is inside has no bearing on this decision.
    if (target.breachable) unit.fireOrder=null;
    unit.weaponCooldown = 3.6;
    unit.firingRevealTicks = SIM_TICK_RATE * 4;
    recordShots(state,unit,target,1);

    const scatter = (1 - accMod * 0.5) * 3.5;
    const ix = target.x + (nextRand(state) - 0.5) * scatter;
    const iz = target.z + (nextRand(state) - 0.5) * scatter;

    state.events.push({
      type: 'MUZZLE_FLASH',
      unitId: unit.id,
      faction: unit.faction,
      weaponKind: 'thermobaric',
      x: port?.x ?? unit.x,
      y: muzzleY,
      z: port?.z ?? unit.z,
      yaw: aimYaw,
      intensity: 1.25
    });
    state.events.push({
      type: 'TRACER',
      faction: unit.faction,
      unitId: unit.id,
      weaponKind: 'cannon_125mm',
      fromX: port?.x ?? unit.x,
      fromY: muzzleY,
      fromZ: port?.z ?? unit.z,
      toX: ix,
      toY: targetY,
      toZ: iz,
      hit: true,
      caliberMm: 93
    });
    triggerAreaExplosion(state, unit.faction, ix, iz, 13, 98, 42 * suppTrait, 115, 'thermobaric', unit);
    return;
  }

  // Automatic HE needs clearance for the full blast plus maximum scatter.
  const preserveSite=unit.modelKey==='tank' && wouldDropAssaultSite(state,unit,target,'tank_he',125);
  if (preserveSite && !coaxTarget) return;
  const patrol=unit.variant==='cavalry';
  if (coaxTarget || (patrol && (!target.isVehicle || (target.isConvoy || target.variant==='supply')))) {
    const unsafe = preserveSite || coaxTarget && !betweenShells && !unit.fireOrder && (state.mortarVersion>=2
      ? friendlyBlastRisk(state,unit.faction,target.x,target.z,22.5)
      : state.units.some(other => other.alive && !other.carrierId && other.faction === unit.faction &&
          dist2D(other.x,other.z,target.x,target.z) <= 22.5));
    if (patrol || betweenShells || unsafe || !unit.ammo || (!unit.fireOrder && !target.garrisonBuildingId &&
        unit.ammo <= unit.maxAmmo*.65 && unit.coaxAmmo)) {
      if (patrol) {
        if (!unit.ammo) return;
        unit.ammo--;
        unit.weaponCooldown = 1.05 * reloadFactor;
      } else {
        if (!unit.coaxAmmo || state.tick<(unit.coaxReadyTick || 0)) return;
        unit.coaxAmmo--;
        unit.coaxReadyTick=state.tick+Math.ceil(1.1*Math.max(hullReload,fault?.secondary ?? 1)*SIM_TICK_RATE);
      }
      unit.firingRevealTicks = Math.max(unit.firingRevealTicks,SIM_TICK_RATE * 2);
      recordShots(state,unit,target,3);
      const x = unit.x + Math.sin(unit.turretYaw)*2.2, z = unit.z + Math.cos(unit.turretYaw)*2.2;
      const hit = nextRand(state) < .63*accMod;
      const spread = target.area ? 12 : 3;
      state.events.push({type:'MUZZLE_FLASH',unitId:unit.id,faction:unit.faction,weaponKind:'mg',
        coax:!patrol,x,y:muzzleY,z,yaw:aimYaw,intensity:.5});
      state.events.push({type:'TRACER',unitId:unit.id,faction:unit.faction,weaponKind:'mg',
        coax:!patrol,fromX:x,fromY:muzzleY,fromZ:z,toX:target.x+(nextRand(state)-.5)*spread,
        toY:targetY,toZ:target.z+(nextRand(state)-.5)*spread,caliberMm:7.62,hit});
      const damage = (hit ? (patrol?22:31) : state.mortarVersion>=2 ? 0 : 6)*accMod;
      const pressure = (patrol?11:14)*burstPressure;
      if (target.area) suppressArea(state,unit,target,damage,pressure);
      else if ((target.isConvoy || target.variant==='supply')) {
        if (hit) damageHull(state,target,unit,damage*.6,'mg','direct',0);
      } else applyDirectFire(state,target,damage,pressure,unit);
      return;
    }
  }
  if (unit.ammo <= 0 && !(unit.rockets && target.isVehicle)) return;

  // 3. 125mm Main Battle Tank Smoothbore Cannon (APFSDS vs armor, HE-Frag vs infantry/buildings)
  if (def.mainWeapon === 'cannon_125mm') {
    unit.ammo -= 1;
    unit.weaponCooldown = 4.6 * reloadFactor;
    unit.coaxReadyTick = Math.max(unit.coaxReadyTick || 0,state.tick+SIM_TICK_RATE);
    unit.firingRevealTicks = SIM_TICK_RATE * 5;
    recordShots(state,unit,target,1);

    const muzzleX = unit.x + Math.sin(unit.turretYaw) * 4.2;
    const muzzleZ = unit.z + Math.cos(unit.turretYaw) * 4.2;

    state.events.push({
      type: 'MUZZLE_FLASH',
      unitId: unit.id,
      faction: unit.faction,
      weaponKind: 'cannon_125mm',
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      yaw: unit.turretYaw,
      intensity: 1.5
    });

    const hitProb = Math.min(0.92, (0.86 - (dist / 420) * 0.25) * accMod);
    const hit = nextRand(state) < hitProb;
    const missOffset = hit ? 0 : (3.5 + nextRand(state) * 5.5) * (nextRand(state) < 0.5 ? -1 : 1);
    const ix = target.x + Math.cos(aimYaw) * missOffset;
    const iz = target.z - Math.sin(aimYaw) * missOffset;

    state.events.push({
      type: 'TRACER',
      faction: unit.faction,
      unitId: unit.id,
      weaponKind: 'cannon_125mm',
      fromX: muzzleX,
      fromY: muzzleY,
      fromZ: muzzleZ,
      toX: ix,
      toY: targetY,
      toZ: iz,
      hit,
      caliberMm: 125
    });

    if (target.isVehicle) {
      // A sabot stays a kinetic round on a miss. Its impact is visual only.
      if (hit) applyVehicleHit(state, target, unit.x, unit.z, def.mainPen, def.mainDamage, false, unit);
      state.events.push({
        type: 'EXPLOSION',
        kind: 'tank_ap',
        faction: unit.faction,
        x: ix,
        y: hit ? targetY : getElevationAt(ix,iz,state),
        z: iz,
        radius: hit ? 3 : 1.5,
        intensity: hit ? .65 : .35,
        caliberMm: 125
      });
    } else {
      triggerAreaExplosion(state, unit.faction, ix, iz, 13.5, 92, 34 * suppTrait, 125, 'tank_he', unit);
    }
    return;
  }

  // 4. 30mm Rapid Autocannon Burst (BTR-V4 & BMP-9)
  if (def.mainWeapon === 'autocannon_30mm') {
    const burstRounds = ifvBurst ? 1 : Math.min(3, unit.ammo);
    if (wouldDropAssaultSite(state,unit,target,'autocannon',30,burstRounds)) return;
    if (ifvBurst) fireIfvRound(unit,target,reloadFactor,SIM_TICK_RATE);
    else {
      unit.ammo -= burstRounds;
      unit.weaponCooldown = 0.55 * reloadFactor;
    }
    unit.firingRevealTicks = SIM_TICK_RATE * 3;
    recordShots(state,unit,target,burstRounds);

    const muzzleX = unit.x + Math.sin(unit.turretYaw) * 2.8;
    const muzzleZ = unit.z + Math.cos(unit.turretYaw) * 2.8;
    const spread = (1.6 - accMod * 0.6) * 2.2;
    const ix = target.x + (nextRand(state) - 0.5) * spread;
    const iz = target.z + (nextRand(state) - 0.5) * spread;
    const hit = nextRand(state) < Math.min(0.85, 0.72 * accMod);

    state.events.push({
      type: 'MUZZLE_FLASH',
      unitId: unit.id,
      faction: unit.faction,
      weaponKind: 'autocannon_30mm',
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      yaw: unit.turretYaw,
      intensity: 0.85
    });
    state.events.push({
      type: 'TRACER',
      faction: unit.faction,
      unitId: unit.id,
      weaponKind: 'autocannon_30mm',
      fromX: muzzleX,
      fromY: muzzleY,
      fromZ: muzzleZ,
      toX: ix,
      toY: targetY,
      toZ: iz,
      hit,
      caliberMm: 30
    });

    if (target.isVehicle) {
      if (hit) {
        applyVehicleHit(state, target, unit.x, unit.z, def.mainPen, ifvBurst ? 17 : def.mainDamage, false, unit);
      }
    } else {
      // Only hits inside the targeted footprint chip a wall. An open
      // emplacement has no roof to collapse on the team.
      if ((state.battlefieldVersion>=6 || isLaurelGate) && hit && target.garrisonBuildingId) {
        const b=garrisonSite(state,target.garrisonBuildingId);
        if (b && !b.passable && (state.battlefieldVersion>=6 || b.kind==='bunker') &&
            b.state!=='rubbled' && isInsideBuilding(b,ix,iz)) {
          if (state.battlefieldVersion>=5) {
            damageBuilding(state,b,(b.kind==='bunker' ? 2 : 3)*burstRounds,unit.faction);
            const hitSite={b};
            for (const id of [...b.garrisonIds]) {
              const occupant=state.units.find(u=>u.id===id);
              if (!occupant?.alive || occupant.garrisonBuildingId!==b.id) continue;
              if (b.state==='rubbled') {
                collapseOnTeam(state,occupant,hitSite,unit);
              } else {
                occupant.cover=buildingProtection(b);
                occupant.coverQuality=coverGrade(occupant.cover);
              }
            }
          } else if (b.hp>b.maxHp*.4) damageBuilding(state,b,Math.min(b.hp-b.maxHp*.4,2*burstRounds));
        }
      }
      const burstDamage = (hit ? (ifvBurst ? 22 : 38) : state.mortarVersion>=2 ? 0 : 12) * accMod;
      const pressure=(ifvBurst ? 8 : def.suppressionPower)*burstPressure;
      if (target.area) suppressArea(state,unit,target,burstDamage,pressure);
      else applyDirectFire(state,target,burstDamage,pressure,unit);
    }
    return;
  }

  // 5. Squad Infantry Weapons: Disposable AT-4 / RPG-29 vs close armor, or Rifle + LMG bursts vs infantry
  if (target.isVehicle && (!(target.isConvoy || target.variant==='supply') || unit.rockets && dist<=def.lightAtRange)) {
    if (def.lightAtRange && dist <= def.lightAtRange && unit.rockets) {
      unit.rockets--;
      // F is a single deliberate launch. Never spend the last round
      // following up a distant frontal shot without a new order.
      if (unit.fireOrder) unit.fireOrder=null;
      unit.weaponCooldown = 4.2;
      unit.firingRevealTicks = SIM_TICK_RATE * 3;
      recordShots(state,unit,target,1);

      const hit = nextRand(state) < Math.min(.97, (.91 + (target.speed<.5 ? .08 : 0))*accMod);
      state.events.push({
        type: 'MUZZLE_FLASH',
        unitId: unit.id,
        faction: unit.faction,
        weaponKind: 'atgm',
        x: port?.x ?? unit.x,
        y: muzzleY,
        z: port?.z ?? unit.z,
        yaw: aimYaw,
        intensity: 0.95
      });
      state.events.push({
        type: 'TRACER',
        faction: unit.faction,
        unitId: unit.id,
        weaponKind: 'cannon_125mm',
        fromX: port?.x ?? unit.x,
        fromY: muzzleY,
        fromZ: port?.z ?? unit.z,
        toX: target.x,
        toY: targetY,
        toZ: target.z,
        hit,
        caliberMm: 84
      });
      if (!hit) state.events.push({type:'ROCKET_MISS',unitId:unit.id,faction:unit.faction,
        targetUnitId:target.id,x:target.x,z:target.z});
      if (hit) {
        applyVehicleHit(state, target, unit.x, unit.z, def.lightAtPen || 280, 96, true, unit);
      }
    }
    return;
  }

  if (hasSniper(unit) && !target.isVehicle && !target.area && dist>=45) {
    if (scoped) return precisionShot(state,unit,target,dist,port);
    if (dist>def.rifleRange) return;
  }

  // Rifle + LMG firefight burst
  // A moving or ducking soldier cannot fire this volley. Do not expend
  // ammunition if nobody in either file can return fire yet.
  const liveSoldiers = unit.soldiers.filter(s => s.alive && (!(state.battlefieldVersion >= 1) ||
    (s.reaction !== 'duck' && s.reaction !== 'shelter')));
  if (!liveSoldiers.length) return;
  if (unit.crewWeapon === 'mg') {
    unit.weaponRecoil = 1;
    unit.crewActivity = 'Firing';
    unit.weaponYaw = aimYaw;
  }
  const braced = unit.variant === 'support' && unit.speed < 0.25;
  const burst = def.fireteams ? rifleBurst(unit,liveSoldiers) : null;
  // Pick a live soldier position as tracer origin for authentic squad-wide muzzle flashes!
  const gunners = unit.variant === 'support' ? liveSoldiers.filter(s => s.role === 'mg') : [];
  const shooters = gunners.length ? gunners : liveSoldiers;
  const shooter = burst?.shooter ?? shooters[state.tick % shooters.length];
  if (unit.burstStore) spendBurst(unit,shooter);
  else unit.ammo--;
  // Conserve immediately on the burst that crosses the low-ammo threshold.
  const conserve = !unit.fireOrder && dist > 45 && lowAmmo(unit);
  if (burst) {
    unit.nextElement = burst.next;
    unit.sectionBursts = (unit.sectionBursts || 0)+1;
  }
  unit.weaponCooldown = ((braced ? 0.48 : 0.72) + nextRand(state) * 0.25) *
    (conserve ? 1.6 : 1) * (burst?.interval ?? 1);
  unit.firingRevealTicks = unit.sniperAimTicks!=null ?
    Math.max(unit.firingRevealTicks,.8*SIM_TICK_RATE) : SIM_TICK_RATE * 2;
  recordShots(state,unit,target,2);

  const manpowerScale = burst?.damage ?? liveSoldiers.length / Math.max(1, unit.maxCount);
  const rangeFalloff = Math.max(0.35, 1 - (dist / (def.rifleRange || 175)) * 0.55);
  const cqb = dist < 45 && def.cqbMultiplier ? def.cqbMultiplier : 1.0;

  const sx = port?.x ?? shooter?.worldX ?? unit.x;
  const sz = port?.z ?? shooter?.worldZ ?? unit.z;

  const hit = nextRand(state) < Math.min(0.85, 0.58 * accMod * rangeFalloff);
  const spread = target.area ? 14 : 3.4;
  const tx = target.x + (nextRand(state) - 0.5) * spread;
  const tz = target.z + (nextRand(state) - 0.5) * spread;

  state.events.push({
    type: 'MUZZLE_FLASH',
    unitId: unit.id,
    faction: unit.faction,
    soldierIndex: shooter.index,
    weaponKind: shooter.role === 'mg' ? 'mg' : 'rifle',
    ...(unit.sniperAimTicks!=null ? {suppressed:true} : {}),
    x: sx,
    y: (unit.garrisonBuildingId ? unit.y : getElevationAt(sx,sz,state)) + 1.2,
    z: sz,
    yaw: aimYaw,
    intensity: 0.45
  });
  state.events.push({
    type: 'TRACER',
    faction: unit.faction,
    unitId: unit.id,
    weaponKind: shooter.role === 'mg' ? 'mg' : 'rifle',
    ...(unit.sniperAimTicks!=null ? {suppressed:true} : {}),
    fromX: sx,
    fromY: (unit.garrisonBuildingId ? unit.y : getElevationAt(sx,sz,state)) + 1.2,
    fromZ: sz,
    toX: tx,
    toY: targetY,
    toZ: tz,
    hit:hit && !unit.fireOrder?.relay,
    caliberMm: 5.45
  });

  const rawDmg = (def.rifleDps || 4.2) * 7.8 * manpowerScale * rangeFalloff * accMod * cqb * (hit ? 1.25 : state.mortarVersion>=2 ? 0 : 0.35);
  const supp = (def.suppressionPower || 6.8) * (burst?.pressure ?? manpowerScale) * burstPressure * (0.65 + rangeFalloff * 0.5);
  if (target.area) suppressArea(state,unit,target,rawDmg,supp,port);
  else if ((target.isConvoy || target.variant==='supply')) {
    if (hit) damageHull(state,target,unit,rawDmg*.32,'rifle','direct',0);
  } else applyDirectFire(state, target, rawDmg, coverEntry ? supp*1.9 : supp, unit);
}

function missileNotice(state,p,target,type) {
  const dx=p.x-target.x, dz=p.z-target.z;
  state.events.push({type,unitId:target.id,faction:target.faction,projectileId:p.id,
    x:target.x,y:target.y,z:target.z,bearing:Math.atan2(dx,dz),
    eta:Math.hypot(dx,dz,p.y-target.y-1.5)/p.speed,
    smokeReady:target.smokeCharges>0 && target.smokeCooldown<=0});
}

function advanceMissile(state,p,target) {
  const shooter=state.units.find(u=>u.id===p.attackerId);
  const wasLost=p.guidanceLost;
  // A shared sighting of the launcher gives early notice. A hidden launch
  // is only detected by an alert crew with a view of the approaching round.
  if (target && !p.warned && !target.isConvoy && state.tick>p.launchTick &&
      (hasContact(target.faction,shooter) || (!target.stunnedTicks &&
        dist2D(p.x,p.z,target.x,target.z)<=120*(componentInfo(target)?.sight ?? 1) && hasClearShot(state,target,p)))) {
    p.warned=true;
    p.warnedAt=state.tick;
    missileNotice(state,p,target,'MISSILE_WARNING');
  }
  const impact=stepMissile(state,p,target,shooter,SIM_DT);
  if (!impact) {
    if (target && p.warned && p.guidanceLost && !wasLost && !p.lossReported) {
      missileNotice(state,p,target,'GUIDANCE_LOST');
      p.lossReported=true;
    }
    return false;
  }
  const hit=impact.kind==='vehicle' && state.units.find(u=>u.id===impact.unitId);
  if (hit) {
    applyVehicleHit(state,hit,p.x-p.vx,p.z-p.vz,p.penMm,p.damage,true,shooter,p.topAttack);
    hit.missileReviewUntil=state.tick+Math.ceil(1.25*SIM_TICK_RATE);
  }
  state.events.push({type:'EXPLOSION',kind:hit?'atgm_hit':'atgm_miss',faction:p.faction,
    x:impact.x,y:impact.y,z:impact.z,radius:hit?6.5:5.5,intensity:hit?1.1:.85,caliberMm:hit?130:100});
  return true;
}

function stepProjectiles(state) {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.ttl -= 1;
    if (p.kind === 'mortar' || p.kind === 'gun' || p.kind === 'grenade') {
      stepRound(p, SIM_TICK_RATE);
      if (p.ttl <= 0) {
        if (p.kind === 'grenade') impactGrenade(state,p);
        else impactPiece(state, p);
        state.projectiles.splice(i, 1);
      }
      continue;
    }

    const target = p.targetUnitId
      ? state.units.find((u) => u.id === p.targetUnitId && u.alive)
      : null;

    if (p.kind==='atgm' && state.missileVersion>=2) {
      if (advanceMissile(state,p,target)) state.projectiles.splice(i,1);
      continue;
    }
    if (p.kind === 'atgm' && target) {
      // Smooth SACLOS laser/wire guidance toward moving tank
      const tx = target.x;
      const ty = target.y + 1.5;
      const tz = target.z;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dz = tz - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (d <= p.speed * SIM_DT * 1.35 || d < 3.0) {
        const attacker = state.units.find((u) => u.id === p.attackerId);
        applyVehicleHit(state, target, p.x - p.vx, p.z - p.vz, p.penMm, p.damage, true, attacker, p.topAttack);
        state.events.push({
          type: 'EXPLOSION',
          kind: 'atgm_hit',
          faction: p.faction,
          x: tx,
          y: ty,
          z: tz,
          radius: 6.5,
          intensity: 1.1,
          caliberMm: 130
        });
        state.projectiles.splice(i, 1);
        continue;
      }
      // Clear the ramp below a valid sight line from a shoulder launcher.
      // Quadratic lift tapers to zero on approach, with a steeper roof dive
      // for top attack. Keep actual speed and terrain collision intact.
      const lift = (dx*dx+dz*dz) * (p.topAttack ? .42 : .13) / (p.launchRange || d);
      const scale = p.speed / Math.hypot(dx,dy+lift,dz);
      p.vx = dx * scale;
      p.vy = (dy+lift) * scale;
      p.vz = dz * scale;
    }

    p.x += p.vx * SIM_DT;
    p.y += p.vy * SIM_DT;
    p.z += p.vz * SIM_DT;

    const groundY = getElevationAt(p.x, p.z,state);
    if (p.ttl <= 0 || p.y <= groundY) {
      state.events.push({
        type: 'EXPLOSION',
        kind: 'atgm_hit',
        faction: p.faction,
        x: p.x,
        y: Math.max(groundY, p.y),
        z: p.z,
        radius: 5.5,
        intensity: 0.85,
        caliberMm: 100
      });
      state.projectiles.splice(i, 1);
    }
  }
}

function stepOffmapStrikesAndSmokes(state) {
  for (const faction of ['orelia', 'severia']) {
    const om = state.factions[faction].offmap;
    if (om.heCooldown > 0) om.heCooldown = Math.max(0, om.heCooldown - SIM_DT);
    if (om.smokeCooldown > 0) om.smokeCooldown = Math.max(0, om.smokeCooldown - SIM_DT);
  }

  for (let i = state.pendingStrikes.length - 1; i >= 0; i--) {
    const st = state.pendingStrikes[i];
    // Keep the departing aircraft on its recorded path after the last hit.
    if (st.flight && st.shellsLeft===0) {
      if (state.tick>=st.impactTick+2.5*SIM_TICK_RATE) state.pendingStrikes.splice(i,1);
      continue;
    }
    if (state.tick < st.nextShellTick) continue;

    const angle = nextRand(state) * Math.PI * 2;
    const rad = nextRand(state) * st.scatter;
    const guns=st.flight==='strafe';
    const center=guns ? gunPoint(st,GUN_PASS.count-st.shellsLeft) : st;
    const ix = clampToMap(center.x + Math.cos(angle) * rad, center.z + Math.sin(angle) * rad, 6);

    if (st.strikeKind === 'smoke') {
      spawnSmokeCloud(state, st.faction, ix.x, ix.z, st.radius, 28);
    } else if (guns) {
      triggerAreaExplosion(state,st.faction,ix.x,ix.z,st.radius,
        st.pass ? 25.5 : 51, st.pass ? 16 : 25,30,'strafe',{faction:st.faction,pass:st.pass});
    } else {
      const dmg = st.caliberMm >= 120 ? 105 : 74;
      const supp = st.caliberMm >= 120 ? 44 : 32;
      triggerAreaExplosion(
        state,
        st.faction,
        ix.x,
        ix.z,
        st.radius,
        dmg,
        supp,
        st.caliberMm,
        'mortar_he',
        {faction:st.faction,flight:st.flight}
      );
    }

    st.shellsLeft -= 1;
    if (st.flight) {
      st.nextShellTick=state.tick+(guns ? GUN_PASS.stepTicks : 10);
    } else if (st.shellsLeft <= 0) {
      state.pendingStrikes.splice(i, 1);
    } else {
      st.nextShellTick = state.tick + Math.round((0.55 + nextRand(state) * 0.45) * SIM_TICK_RATE);
    }
  }

  for (let i = state.smokes.length - 1; i >= 0; i--) {
    const sm = state.smokes[i];
    sm.ttl -= 1;
    if (sm.ttl <= 0) {
      state.smokes.splice(i, 1);
      continue;
    }
    const ageRatio = 1 - sm.ttl / sm.maxTtl;
    // Fixed-radius screens (including older saved fixtures) have no expansion target.
    if (Number.isFinite(sm.maxRadius)) sm.radius = sm.maxRadius * Math.min(1, 0.45 + ageRatio * 1.8);
    sm.density = sm.ttl < SIM_TICK_RATE * 5 ? sm.ttl / (SIM_TICK_RATE * 5) : 1.0;
  }
}

function stepVictoryLocationsAndWinConditions(state) {
  let oreliaScore = 0;
  let severiaScore = 0;
  let oreliaVls = 0;
  let severiaVls = 0;

  for (const vl of state.vls) {
    let oPresence = 0;
    let sPresence = 0;

    for (const u of state.units) {
      if (!u.alive || u.crewOut || u.isConvoy || u.variant==='supply' || u.carrierId || u.moraleState === 'Routed') continue;
      if (controlsObjective(state,vl,u)) {
        // A settled team covering the approach can edge out equal numbers
        // in the road. Pinning it or forcing it to turn removes that edge.
        const defending = !u.isVehicle && u.speed<=.35 && !u.waypoints.length &&
          u.moraleState==='Stable' && (u.garrisonBuildingId || earthworkAt(u.x,u.z,state)) && watching(u,vl);
        const weight = u.isVehicle ? 1.4 : 1.0 + u.aliveCount * .18 + (defending ? .45 : 0);
        if (u.faction === 'orelia') oPresence += weight;
        else sPresence += weight;
      }
    }

    if (state.convoy || state.campaign) vl.guarded = oPresence > 0;
    if (state.campaign) vl.enemyPresent = sPresence > 0;
    vl.contested = oPresence > 0 && sPresence > 0;
    const prevOwner = vl.owner;
    const before = vl.capture;

    if (oPresence > 0 && sPresence === 0) {
      vl.capture = Math.min(100, vl.capture + (7.5 + oPresence * 3.2) * SIM_DT);
    } else if (sPresence > 0 && oPresence === 0) {
      vl.capture = Math.max(-100, vl.capture - (7.5 + sPresence * 3.2) * SIM_DT);
    } else if (vl.contested) {
      const net = (oPresence - sPresence) * 2.0 * SIM_DT;
      vl.capture = Math.max(-100, Math.min(100, vl.capture + net));
    }

    if (vl.capture >= 65) vl.owner = 'orelia';
    else if (vl.capture <= -65) vl.owner = 'severia';
    else if (Math.abs(vl.capture) < 20) vl.owner = null;

    vl.progress = Math.round(Math.abs(vl.capture));
    observeFlag(state,vl,prevOwner,before,SIM_TICK_RATE);

    if (vl.owner !== prevOwner && vl.owner) {
      state.events.push({
        type: 'VL_CAPTURED',
        vlId: vl.id,
        name: vl.name,
        vlName: vl.name,
        owner: vl.owner,
        faction: vl.owner,
        prevOwner,
        x: vl.x,
        z: vl.z
      });
    }

    if (vl.owner === 'orelia') {
      oreliaScore += vl.points;
      oreliaVls += 1;
    } else if (vl.owner === 'severia') {
      severiaScore += vl.points;
      severiaVls += 1;
    }
  }

  state.factions.orelia.score = oreliaScore;
  state.factions.severia.score = severiaScore;
  state.scores.orelia = oreliaScore;
  state.scores.severia = severiaScore;
  state.factions.orelia.vlsHeld = oreliaVls;
  state.factions.severia.vlsHeld = severiaVls;

  state.stats.oreliaCasualties = state.factions.orelia.stats.soldiersLost;
  state.stats.severiaCasualties = state.factions.severia.stats.soldiersLost;
  state.stats.oreliaArmorLost = state.factions.orelia.stats.vehiclesLost;
  state.stats.severiaArmorLost = state.factions.severia.stats.vehiclesLost;
  state.stats.explosions =
    state.factions.orelia.stats.explosionsCaused + state.factions.severia.stats.explosionsCaused;

  // Keep the convoy pumps and staged Laurel Gate ambushes, but only
  // mission objectives can end a campaign battle.
  if (state.campaign) {
    if (state.convoy) checkConvoy(state,SIM_TICK_RATE);
    if (state.campaign.chapter === 3) stepLaurelGateMission(state,SIM_TICK_RATE);
    return stepCampaign(state);
  }

  // The depots are destinations. Clearing the map alone cannot deliver fuel.
  if (state.convoy) return checkConvoy(state,SIM_TICK_RATE);
  if (isLaurelGate) return stepLaurelGateMission(state, SIM_TICK_RATE);

  const pressure = ticketPressure(state);
  if (pressure) {
    const trailing = state.factions[pressure.side];
    trailing.tickets = Math.max(0, trailing.tickets - pressure.rate * SIM_DT);
  }

  // Update average faction morale & check elimination / army-wide rout
  for (const fac of ['orelia', 'severia']) {
    const live = state.units.filter((u) => u.faction === fac && u.alive && !u.crewOut && u.variant!=='supply');
    if (live.length === 0) {
      state.factions[fac].avgMorale = 0;
      state.factions[fac].routed = true;
      continue;
    }
    const avgM = live.reduce((acc, u) => acc + u.morale, 0) / live.length;
    state.factions[fac].avgMorale = Number(avgM.toFixed(1));
    const allBroken = live.every((u) => u.moraleState === 'Routed');
    if (allBroken || avgM <= 15) {
      state.factions[fac].routed = true;
    }
  }

  const oAlive = state.units.some((u) => u.faction === 'orelia' && u.alive && !u.crewOut && u.variant!=='supply');
  const sAlive = state.units.some((u) => u.faction === 'severia' && u.alive && !u.crewOut && u.variant!=='supply');

  if (!oAlive || state.factions.orelia.routed) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'severia';
    state.winReason = !oAlive ? 'enemy_eliminated' : 'enemy_routed';
  } else if (!sAlive || state.factions.severia.routed) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'orelia';
    state.winReason = !sAlive ? 'enemy_eliminated' : 'enemy_routed';
  } else if (state.factions.severia.tickets <= 0 || (oreliaVls === state.vls.length && state.tick > SIM_TICK_RATE * 60)) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'orelia';
    state.winReason = 'vl_dominance';
  } else if (state.factions.orelia.tickets <= 0 || (severiaVls === state.vls.length && state.tick > SIM_TICK_RATE * 60)) {
    state.done = true;
    state.phase = 'ended';
    state.winner = 'severia';
    state.winReason = 'vl_dominance';
  } else if (state.tick >= state.maxTicks) {
    state.done = true;
    state.phase = 'ended';
    state.winReason = 'time_limit';
    if (oreliaScore !== severiaScore) {
      state.winner = oreliaScore > severiaScore ? 'orelia' : 'severia';
    } else if (Math.abs(state.factions.orelia.tickets - state.factions.severia.tickets) > 1) {
      state.winner =
        state.factions.orelia.tickets > state.factions.severia.tickets ? 'orelia' : 'severia';
    } else {
      const oBridge = state.vls[0].capture;
      state.winner = oBridge >= 0 ? 'orelia' : 'severia';
    }
  }
}

const SERVICE_INTERVAL = SIM_TICK_RATE / 3;
const HULL_PER_SERVICE = 6;
const HANDS_ON_RANGE = 6;
const TRACK_STEPS = 2 * SIM_TICK_RATE / SERVICE_INTERVAL;
const fieldLimit = vehicle => Math.floor(vehicle.maxHp * .85);

// 23 service cycles in the time previously taken by 20. Use the simulation
// clock so a save in the middle of a repair needs no fractional timer.
const SERVICE_RATE = 23/20;
const AUTO_REPAIR_RANGE = 24;
function serviceDue(state,interval) {
  if (!(state.repairVersion>=2)) return state.tick%interval===0;
  return Math.floor(state.tick*23/(20*interval)) !== Math.floor((state.tick-1)*23/(20*interval));
}

function updateEscort(state,crew) {
  const car=resolveUnit(state,crew.escortId);
  if (!escortCrew(crew) || !escortVehicle(car) || crew.faction!==car.faction ||
      crew.moraleState==='Routed' || crew.moraleState==='Panicked') {
    endEscort(crew);
    return;
  }
  if (crew.moraleState!=='Stable' || crew.stunnedTicks || crew.fireOrder) return;
  const point=screenPoint(state,crew,car,Math.ceil(.35*SIM_TICK_RATE),hasClearShot);
  if (point && hasClearShot(state,crew,car) &&
      !state.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
        segmentIntersectsBox2D(crew.x,crew.z,point.x,point.z,b))) {
    processCommands(state,[{cmd:'POP_UNIT_SMOKE',faction:crew.faction,unitIds:[crew.id],...point}]);
    state.events.push({type:'ESCORT_SMOKE',faction:crew.faction,unitId:crew.id,vehicleId:car.id,x:car.x,z:car.z});
  }
  const gap=dist2D(crew.x,crew.z,car.x,car.z);
  const following=crew.waypoints[0]?.escortLeg;
  if (crew.waypoints.length && !following) return;
  // A little slack prevents constant shuffling at a halt. Close right up
  // to a damaged hull when smoke obscures the normal service position.
  // An escort returning fire from outside six metres can service only
  // one part of the hull at a time. Step in for sustained repairs, but
  // finish short jobs and track-only work immediately at normal reach.
  const handsOn=needsRepair(crew,car) && (!hasClearShot(state,crew,car) ||
    (state.supportVersion>=2 && !car.immobilized && crew.autoTargetId && !crew.holdFire &&
     Math.min(crew.repairParts,fieldLimit(car)-car.hp)>HULL_PER_SERVICE*2));
  if (gap <= (handsOn ? 5.7 : following ? 8 : 11)) {
    if (following) { crew.waypoints.length=0; crew.order='IDLE'; }
    return;
  }
  if (state.tick<crew.escortRetry) return;
  crew.escortRetry=state.tick+SIM_TICK_RATE/2;
  const pace=gap>14 || car.speed>3 ? 'FAST_MOVE' : 'MOVE';
  const t=1-(handsOn ? 4.5 : 6)/gap;
  const goalX=crew.x+(car.x-crew.x)*t, goalZ=crew.z+(car.z-crew.z)*t;
  const end=crew.waypoints.at(-1);
  if (end && dist2D(end.x,end.z,goalX,goalZ)<2 && end.orderType===pace) return;
  let path=buildTacticalWaypoints(state,crew,goalX,goalZ,pace,null);
  if (!path.length) path=buildTacticalWaypoints(state,crew,car.x,car.z,pace,null);
  for (const wp of path) wp.escortLeg=true;
  crew.waypoints=path;
  crew.order=path.length ? pace : 'IDLE';
}

function needsRepair(crew,u) {
  return u?.alive && u.isVehicle && u.faction===crew.faction && u.speed<=.1 && !u.waypoints.length &&
    (u.immobilized || u.damagedComponent || u.hp<fieldLimit(u));
}

function canApproachRepair(crew,state) {
  return !crew.repairInPlace && !crew.holdFire && !crew.deployProne && !crew.autoTargetId &&
    !crew.fireOrder && !crew.targetUnitId && !crew.boardTargetId && !crew.assaultSupport &&
    crew.suppression<=5 && crew.moraleState==='Stable' && !crew.stunnedTicks &&
    (crew.repairParts>0 || state.trafficVersion>=2);
}

export function repairEstimate(crew,target,repairVersion=2,trafficVersion=2) {
  const tracks = target.immobilized ? TRACK_STEPS - (target.trackService || 0) : 0;
  // Reserve one part per remaining track step, even on a near-empty kit.
  const hull = Math.min(crew.repairParts,Math.max(0,fieldLimit(target)-target.hp));
  const component=componentSteps(target);
  const steps = tracks || Math.max(component,Math.ceil(hull/HULL_PER_SERVICE));
  // Only one section can work from a distance while the rest are firing.
  // Getting beside the hull or holding fire frees the entire crew.
  const covering = !tracks && !!(crew.autoTargetId || crew.fireOrder) && !crew.holdFire &&
    dist2D(crew.x,crew.z,target.x,target.z)>HANDS_ON_RANGE;
  return { tracks, ...(component ? {component} : {}), covering, seconds:Math.ceil(steps*(covering ? 1 : SERVICE_INTERVAL/SIM_TICK_RATE)/(repairVersion>=2 ? SERVICE_RATE : 1)),
    short:!(tracks && trafficVersion>=2) && (tracks || component)>crew.repairParts, limited:hull<fieldLimit(target)-target.hp };
}

// Crews beside a hull can work through smoke. Farther away they need
// sight of the vehicle. Repair mobility independently of hull strength.
function serviceArmor(state, crew) {
  crew.repairingId = null;
  const recovery=state.trafficVersion>=2;
  if ((!crew.repairParts && !recovery) || crew.speed > .1 || crew.suppression > 25 || crew.garrisonBuildingId ||
      crew.moraleState !== 'Stable' || crew.waypoints.length || crew.boardTargetId) return;
  let target = null, best = Infinity;
  const walk = state.repairVersion>=2 && crew.order==='IDLE' && canApproachRepair(crew,state);
  for (const u of state.units) {
    if (crew.escortId && crew.escortId!==u.id) continue;
    if (!needsRepair(crew,u) || (u.immobilized && state.units.some(v=>v.towingId===u.id)) || (!crew.repairParts && !u.immobilized)) continue;
    const range = dist2D(u.x, u.z, crew.x, crew.z);
    // A thrown track takes priority over routine hull work, including
    // when an idle team must take a few steps to reach it.
    const score = range + (u.immobilized ? 0 : 25) + (!recovery && range>14 ? 50 : 0);
    if (range>(walk ? AUTO_REPAIR_RANGE : 14) || score>=best) continue;
    if (range>HANDS_ON_RANGE ? !hasClearShot(state,crew,u) :
        terrainObstruction(state,crew,u)==='RIDGE' || state.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
          segmentIntersectsBox2D(crew.x,crew.z,u.x,u.z,b))) continue;
    best=score;
    target=u;
  }
  if (!target) return;
  const distance=dist2D(crew.x,crew.z,target.x,target.z);
  if (distance>14) {
    // Only a short direct walk. Never take a detour or pursue a moving hull.
    const t=1-12/distance;
    const x=crew.x+(target.x-crew.x)*t, z=crew.z+(target.z-crew.z)*t;
    const path=buildTacticalWaypoints(state,crew,x,z,'MOVE',null);
    if (path.length===1 && dist2D(x,z,path[0].x,path[0].z)<.1) {
      path[0].repairApproach=target.id;
      crew.waypoints=path;
      activateLeg(crew,'MOVE',null);
    }
    return;
  }
  crew.repairingId = target.id;
  const {tracks,covering} = repairEstimate(crew,target,state.repairVersion,state.trafficVersion);
  if (covering && !serviceDue(state,SIM_TICK_RATE)) return;
  const service = tracks || componentSteps(target);
  // Reusable track tools can restore mobility with an empty kit. They
  // never grant free hull HP or repair other damaged components.
  const available = !crew.repairParts ? 0 : service ? Math.max(1,crew.repairParts-service+1) : crew.repairParts;
  const restored = Math.min(HULL_PER_SERVICE,available,Math.max(0,fieldLimit(target)-target.hp));
  target.hp += restored;
  crew.repairParts -= Math.max(service && crew.repairParts ? 1 : 0,restored);
  if (!tracks && target.damagedComponent) {
    const component=serviceComponent(target);
    if (component) state.events.push({type:'COMPONENT_RESTORED',unitId:target.id,faction:target.faction,
      component,x:target.x,y:target.y,z:target.z});
  }
  if (tracks) target.trackService=(target.trackService || 0)+1;
  if (target.trackService >= TRACK_STEPS) {
    target.trackService=0;
    target.immobilized=false;
    const recovered=!!target.crewOut;
    delete target.crewOut;
    state.events.push({type:recovered ? 'CREW_RETURNED' : 'MOBILITY_RESTORED',unitId:target.id,faction:target.faction,x:target.x,z:target.z});
  }
}

export function stepGameState(state, commands = []) {
  state.events = [];
  if (state.done) return state;

  // The final recorded frame advances the clock, but never executes orders,
  // resolves an incoming round or awards another objective after confirmation.
  const end=commands.length===1 && commands[0];
  if (state.phase==='battle' && end?.cmd==='RESIGN' && end.faction===state.playerFaction) {
    state.tick++;
    state.timeSec=state.tick*SIM_DT;
    state.timeRemainingSec=Math.max(0,(state.maxTicks-state.tick)*SIM_DT);
    state.done=true;
    state.phase='ended';
    state.winner=end.faction==='orelia'?'severia':'orelia';
    state.winReason='resigned';
    return state;
  }
  processCommands(state, commands);

  // While still in pre-battle 'deploy' phase, do not advance combat clock until START_BATTLE
  if (state.phase === 'deploy') {
    refreshOfficerAuras(state);
    refreshSpotting(state);
    return state;
  }

  state.tick += 1;
  state.timeSec = state.tick * SIM_DT;
  state.timeRemainingSec = Math.max(0, (state.maxTicks - state.tick) * SIM_DT);

  refreshOfficerAuras(state);
  stepOffmapStrikesAndSmokes(state);
  planAssaultSupport(state, canEngage);
  if (state.supportVersion>=2) planSquadCover(state,canEngage,getUnitDefinition);

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (!u.alive || u.carrierId) continue;
    if (u.crewOut) { if (u.stunnedTicks>0) u.stunnedTicks--; continue; }
    if (u.guardReadyTick && state.tick>=u.guardReadyTick) u.guardYaw=null;
    if (u.recentAttackerId && state.tick>=u.returnUntilTick) u.recentAttackerId=null;
    if (u.isConvoy) {
      // Drivers always follow dispatch. They brake for a hold order, never
      // flee into a field or use the gunner/automatic supply routines.
      if (u.stunnedTicks) u.stunnedTicks--;
      if (driverCanRoll(state,u)) {
        updateUnitMovement(state,u);
        u.turretYaw=u.hullYaw;
        afterTruckMove(state,u);
      } else if (u.speed>0) brakeUnit(state,u);
      continue;
    }
    updateMoraleAndStamina(state, u);
    if (u.escortId) updateEscort(state,u);
    updateUnitMovement(state, u);
    if (u.deployProne && u.speed > 0) u.deployProne = false;
    updateSupplies(state, u);
    if (u.variant === 'engineer' && serviceDue(state,SERVICE_INTERVAL)) serviceArmor(state, u);
  }

  if (state.battlefieldVersion>=2) stepLogistics(state,SIM_TICK_RATE,hasClearShot,getUnitDefinition,COAX_LOAD);
  if (state.recoveryVersion) for (const u of state.units) if (u.towingId) pullHull(state,u,clearTow,getElevationAt);
  // Check ramps after every vehicle has moved, independent of roster order.
  for (const u of state.units) if (u.alive && !u.carrierId && u.boardTargetId) updateBoardApproach(state, u);
  for (const u of state.units) if (u.carrierId) syncPassenger(state, u, resolveUnit(state, u.carrierId));
  refreshSpotting(state);
  for (const u of state.units) if (u.alive && u.autoDeploy) updateDeployment(state,u);

  if (state.garrisonVersion>=2) for (const u of state.units)
    if (u.alive && u.garrisonBuildingId) assignWindowFire(state,u);

  // Resolve all formations against the same fresh spotting picture before
  // anyone fires. Even a halted or pinned team gets one update per tick.
  stateCoverMeta.set(state, computeCoverMeta(state));
  for (const u of state.units) if (u.alive && !u.carrierId) evaluateUnitCover(state, u);

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (u.sniperCooldownTicks>0) u.sniperCooldownTicks--;
    const active=u.alive && !u.crewOut && !u.isConvoy && !u.carrierId;
    if (active && u.variant==='supply') u.turretYaw=u.hullYaw;
    else if (active) {
      if (u.roofAmmo!=null) updateRoofStation(state,u,SIM_TICK_RATE,hasClearShot,nextRand,recordShots,applyDirectFire);
      updateUnitCombat(state, u);
    }
    if (u.sniperTargetId && u.sniperAimTick!==state.tick) {
      u.sniperTargetId=null;
      u.sniperAimTicks=0;
      u.sniperCorrection=false;
    }
    if (active) updateContact(state, u);
  }

  stepProjectiles(state);
  if (state.battlefieldVersion>=3) stepMedics(state,SIM_TICK_RATE,isLaurelGate ? getLgTraversable('infantry') : canTraverseRiver);
  if (state.battlefieldVersion>=2) for (const u of state.units) {
    if (!u.alive || u.isVehicle || u.isConvoy) continue;
    if (state.battlefieldVersion===2) stepAid(state,u,SIM_TICK_RATE);
    if (u.moraleState==='Routed' || u.isolatedTicks) stepSurrender(state,u,SIM_TICK_RATE,hasClearShot);
  }
  updateFences(state);
  if (state.tick % SIM_TICK_RATE === 0) stepFactionTactics(state);
  stepVictoryLocationsAndWinConditions(state);

  // Sync UI convenience aliases on units
  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    u.orderType = u.order === 'IDLE' ? 'HOLD' : u.order;
    u.garrisonedBuildingId = u.garrisonBuildingId;
    if (!u.isVehicle) {
      u.turretYaw = u.hullYaw;
    }
  }

  return state;
}

// Deterministic 32-bit FNV-1a hex hash '0x...' for lockstep verification & replay integrity
export function computeStateHash(state) {
  let h = 0x811c9dc5 >>> 0;
  const mixInt = (n) => {
    const v = n | 0;
    h ^= v & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 8) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 16) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 24) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };

  for (const post of state.fieldPosts || []) {
    for (const id of post.garrisonIds) mixInt(1+state.units.findIndex(u=>u.id===id));
    mixInt(-1);
  }
  mixInt(state.tick);
  if (state.battlefieldVersion>=3) for (const s of state.pendingStrikes) if (s.flight) {
    mixInt(s.flight==='strafe'?701:702);
    if (s.pass) mixInt(s.pass);
    mixInt(s.pass ? Math.round(s.axis*45) : s.axis); mixInt(s.impactTick); mixInt(s.shellsLeft);
    mixInt(Math.round(s.x*100)); mixInt(Math.round(s.z*100));
    mixInt(s.faction==='orelia'?1:2);
  }
  mixInt(state.rngState);
  if (state.campaign) {
    const op = state.campaign;
    mixInt(op.chapter);
    mixInt(op.fuel);
    if (op.relief) mixInt(1);
    mixInt(op.holdTicks);
    mixInt(op.lostTicks);
    mixInt(op.contact ? 1 : 0);
  }
  if (state.factions.orelia.rallyReadyTick || state.factions.severia.rallyReadyTick) {
    mixInt(state.factions.orelia.rallyReadyTick || 0);
    mixInt(state.factions.severia.rallyReadyTick || 0);
  }
  mixInt(state.done ? 1 : 0);
  mixInt(state.winner === 'orelia' ? 1 : state.winner === 'severia' ? 2 : 0);

  for (let i = 0; i < state.vls.length; i++) {
    const vl = state.vls[i];
    mixInt(Math.round(vl.capture * 100));
    mixInt(vl.owner === 'orelia' ? 1 : vl.owner === 'severia' ? 2 : 0);
  }

  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    mixInt(Math.round(b.hp * 10));
    mixInt(b.state === 'rubbled' ? 2 : b.state === 'cutaway2' ? 1 : 0);
  }

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    mixInt(u.alive ? 1 : 0);
    if (u.responseRoute) mixInt(u.responseRoute==='west' ? 1 : 2);
    if (u.isConvoy) {
      mixInt(u.route==='west' ? 1 : u.route==='east' ? 2 : 0);
      mixInt(['waiting','moving','held','delivered','lost','queued','blocked','unloading','staged'].indexOf(u.convoyStatus));
      mixInt(u.nextStop);
      if (u.arrivalTick) {
        mixInt(u.arrivalTick);
        mixInt(u.unloadTicks);
      }
    }
    mixInt(Math.round(u.x * 100));
    mixInt(Math.round(u.z * 100));
    mixInt(Math.round(u.hullYaw * 1000));
    if (Number.isFinite(u.windowYaw)) mixInt(Math.round(u.windowYaw*1000));
    if (u.breach) mixInt(Math.round(u.breach.progress * 100000));
    if (u.garrisonPanicTicks) mixInt(u.garrisonPanicTicks);
    mixInt(Math.round(u.hp * 10));
    mixInt(u.aliveCount);
    mixInt(Math.round(u.morale * 10));
    mixInt(Math.round(u.suppression * 10));
    if (state.battlefieldVersion >= 1 && u.incomingFire) reactionHash(u,mixInt);
    if (state.battlefieldVersion>=2 && !u.isVehicle && !u.isConvoy) {
      aidHash(u,mixInt);
      if (u.isolatedTicks || u.surrendered) {
        mixInt(7493); mixInt(u.isolatedTicks); mixInt(u.surrendered || 0);
      }
    }
    if (u.burstStore) {
      mixInt(u.burstsShared);
      for (const s of u.soldiers) mixInt(s.bursts);
    }
    if (u.variant==='supply') {
      mixInt(u.stock);
      mixInt(u.supplyCursor);
      mixInt(u.unloadTicks);
    }
    mixInt(u.ammo);
    mixInt(u.coaxAmmo);
    if (state.battlefieldVersion>=1 && u.isVehicle) {
      mixInt(Math.round(u.weaponCooldown*1000));
      mixInt(Math.round(u.atgmCooldown*1000));
      mixInt(Math.round(u.turretYaw*1000));
      if (u.roofAmmo!=null) {
        mixInt(u.roofAmmo);
        mixInt(Math.round(u.roofYaw*1000));
        mixInt(u.roofAimTick);
        mixInt(u.roofReadyTick);
        mixInt(u.roofTargetId ? state.units.findIndex(t=>t.id===u.roofTargetId)+1 : 0);
      }
      if (u.burstRemaining) {
        mixInt(u.burstRemaining);
        for (const ch of u.burstTarget) mixInt(ch.charCodeAt(0));
      }
      if (u.otherFaults?.length) hashFaults(u,mixInt);
    }
    if (u.sectionBursts) {
      mixInt(u.sectionBursts);
      mixInt(u.nextElement);
    }
    // A dead automatic rifleman now changes subsequent combat outcomes.
    if (u.maxCount === 12 || u.file) for (const soldier of u.soldiers) mixInt(Math.round(soldier.hp*10));
    if (u.boardTargetId) {
      mixInt(Number(u.boardTargetId.split('_').pop()) + 10000);
      mixInt(u.boardTicks);
    }
    if (u.pickupRoute) {
      mixInt(Number(u.pickupTeamId.split('_').pop()));
      for (const wp of u.pickupRoute) {
        mixInt(Math.round(wp.x * 100));
        mixInt(Math.round(wp.z * 100));
      }
    }
    if (u.assaultSupport?.hold) mixInt(7431);
    if (u.pairHold) mixInt(7432);
    if (u.coveringBurstId) mixInt(7800+Number(u.coveringBurstId.split('_').pop()));
    if (u.deployProne) mixInt(7331);
    if (u.crewOut || u.towingId) hashRecovery(u,mixInt);
    if (u.carrierId) mixInt(Number(u.carrierId.split('_').pop()));
    if (u.autoDeploy) mixInt(2);
    if (u.recentAttackerId) {
      mixInt(Number(u.recentAttackerId.split('_').pop()));
      mixInt(u.returnUntilTick);
    }
    if (u.guardReadyTick) {
      mixInt(u.guardReadyTick);
      mixInt(u.guardAmmo);
    }
    if (u.drawingSupplies) mixInt(1);
    mixInt(u.reserveUsed ? -1 : u.reserveTicks);
    mixInt(u.atgmAmmo);
    if (!u.grenades && carriesFrag(u)) mixInt(7413);
    // Preserve older checkpoint hashes until the new mechanics affect play.
    if (u.rockets!==u.maxRockets || u.stunnedTicks || u.assaultTicks || u.immobilized ||
        u.assaultCharges!==(canEnter(u)?1:0)) {
      mixInt(u.rockets);
      mixInt(u.stunnedTicks);
      mixInt(u.assaultCharges);
      mixInt(u.assaultTicks);
      mixInt(u.immobilized ? 1 : 0);
    }
    for (const wp of u.waypoints) {
      if (wp.passingHull) {
        mixInt(7532);
        mixInt(Number(wp.passingHull.split('_').pop()));
      }
      if (wp.vehicleId) mixInt(Number(wp.vehicleId.split('_').pop()));
      if (wp.contactId) {
        mixInt(7531);
        mixInt(Number(wp.contactId.split('_').pop()));
        mixInt(wp.settleTick || 0);
      }
    }
    mixInt(u.eraBlocks);
    if (u.fireOrder) {
      mixInt(u.fireOrder.untilTick);
      if (u.fireOrder.relay) {
        mixInt(u.fireOrder.relay==='Drone' ? 9021 : 9022);
        mixInt(Number(u.fireOrder.observerId.split('_').at(-1)));
      }
      mixInt(Math.round(u.fireOrder.x * 100));
      mixInt(Math.round(u.fireOrder.z * 100));
      mixInt(Number(u.fireOrder.targetUnitId?.split('_').at(-1)) || 0);
    }
    if (u.sniperTargetId || u.sniperCooldownTicks) {
      mixInt(u.sniperAimTicks);
      mixInt(u.sniperCooldownTicks);
      mixInt(u.sniperCorrection ? 1 : 0);
      mixInt(Number(u.sniperTargetId?.split('_').at(-1)) || 0);
    }
    if (u.crewWeapon === 'mg' && u.operatorIndex !== 1) {
      mixInt(u.operatorIndex);
      mixInt(u.handoffTicks);
    }
    if (isOrdnance(u)) {
      if (u.gunIntegrity!=null) mixInt(17100+u.gunIntegrity);
      mixInt(u.lastCrewShotTick || 0);
      mixInt(u.crewSmoke);
      mixInt(u.setupTicks);
      mixInt(u.reloadTicks);
      mixInt(u.operatorIndex);
      mixInt(u.handoffTicks);
      mixInt(Math.round(u.weaponYaw * 1000));
      mixInt(u.fireOrder?.roundsLeft || 0);
      mixInt(u.fireOrder?.orderType === 'SMOKE_FIRE' ? 1 : 0);
    }
    if (u.damagedComponent) {
      mixInt(16200+componentInfo(u).code);
      mixInt(u.componentService || 0);
    }
    if (u.missileReviewUntil>state.tick) mixInt(u.missileReviewUntil);
    if (u.trackService) mixInt(15000+u.trackService);
    if (u.variant === 'engineer') {
      mixInt(Math.round(u.repairParts * 10));
      if (u.escortId) {
        mixInt(7441);
        mixInt(Number(u.escortId.split('_').pop()));
        mixInt(u.escortRetry);
      }
      if (u.repairInPlace) mixInt(7421);
      if (u.waypoints[0]?.repairApproach) mixInt(7422);
    }
  }

  for (const prop of state.props) if (prop.kind==='crates') mixInt(prop.ammoRemaining);
  for (const p of state.projectiles) {
    if (p.kind==='atgm' && state.missileVersion>=2) {
      mixInt(p.launchTick);
      mixInt(p.guidance?.broken ? 1 : 0);
      mixInt(Math.round((p.guidance?.blind || 0)*SIM_TICK_RATE));
      mixInt(Number(p.targetUnitId?.split('_').at(-1)) || 0);
      for (const value of [p.x,p.y,p.z,p.vx,p.vy,p.vz]) mixInt(Math.round(value*100));
      mixInt(p.warned ? 1 : 0);
      mixInt(p.guidanceLost ? 1 : 0);
      continue;
    }
    if (p.kind === 'grenade') {
      mixInt(7414);
      mixInt(Number(p.attackerId.split('_').pop()));
    } else if (p.kind !== 'gun' && p.kind !== 'mortar') continue;
    mixInt(Math.round(p.aimX * 100));
    mixInt(Math.round(p.aimZ * 100));
    mixInt(p.ttl);
    mixInt(p.smoke ? 1 : 0);
  }
  return '0x' + h.toString(16).padStart(8, '0').toUpperCase();
}

// Ultra-compact ~15 KB deterministic replay recorder & playback helpers
export function createReplayRecorder(initialOpts = {}) {
  const cleanOpts = {
    mapId, ruleset: RULESET_VERSION,
    ...(initialOpts.campaign ? {campaign:structuredClone(initialOpts.campaign)} : {}),
    ...fordRules(initialOpts),
    ...combatRules(initialOpts),
    ...(initialOpts.movementVersion >= 2 ? { movementVersion: initialOpts.movementVersion } : {}),
    ...(isAxle ? {axleVersion:2} : {}),
    seed: (initialOpts.seed ?? 2026) >>> 0,
    playerFaction: initialOpts.playerFaction || 'orelia',
    budget: initialOpts.budget || FORCE_BUDGET,
    oreliaLoadout: [...(initialOpts.oreliaLoadout || PRESET_LOADOUTS.orelia)],
    severiaLoadout: [...startingRoster('severia', initialOpts.severiaLoadout || PRESET_LOADOUTS.severia, initialOpts.seed)],
    autoStartBattle: Boolean(initialOpts.autoStartBattle)
  };

  return {
    format: 'contact-front-replay-v1',
    initialOpts: cleanOpts,
    frames: [], // Sparse [[tick, commands[]], ...]
    finalTick: 0,
    finalHash: null,
    winner: null,
    record(tick, commands) {
      if (Array.isArray(commands) && commands.length > 0) {
        this.frames.push([tick, structuredClone(commands)]);
        delete this._frameMap;
      }
    },
    finalize(state) {
      this.finalTick = state.tick;
      this.finalHash = computeStateHash(state);
      this.winner = state.winner;
      return this.toJSON();
    },
    toJSON() {
      return {
        format: this.format,
        initialOpts: this.initialOpts,
        frames: this.frames,
        finalTick: this.finalTick,
        finalHash: this.finalHash,
        winner: this.winner
      };
    }
  };
}

export function stepReplayPlayback(replay, targetTick, cachedState = null) {
  if ((replay?.initialOpts?.mapId ?? 'siversk') !== mapId) throw new Error('Open the matching mission before playing this replay.');
  if (replay?.initialOpts?.ruleset !== RULESET_VERSION) throw new Error('This replay requires a different battle ruleset.');
  const frames = replay?.frames || [];
  let frameMap = replay?._frameMap;
  if (!frameMap) {
    frameMap = new Map();
    for (let i = 0; i < frames.length; i++) {
      const [t, cmds] = frames[i];
      if (!frameMap.has(t)) frameMap.set(t, []);
      frameMap.get(t).push(...cmds);
    }
    if (replay && typeof replay === 'object' && !Object.isFrozen(replay)) {
      Object.defineProperty(replay, '_frameMap', {
        value: frameMap,
        enumerable: false,
        configurable: true
      });
    }
  }

  let st = cachedState;

  if (!st || st.tick > targetTick) {
    st = createGameState(replay?.initialOpts || {});
    const preCmds = frameMap.get(0);
    if (preCmds && preCmds.length > 0) {
      processCommands(st, preCmds);
    }
  }

  while (st.tick < targetTick && !st.done) {
    const nextTickNum = st.tick + 1;
    const cmds = frameMap.get(nextTickNum) || [];
    if (st.phase === 'deploy' && !cmds.some((c) => c.cmd === 'START_BATTLE')) {
      stepGameState(st, [{ cmd: 'START_BATTLE' }, ...cmds]);
    } else {
      stepGameState(st, cmds);
    }
  }

  if (!Object.prototype.hasOwnProperty.call(st, 'state')) {
    Object.defineProperty(st, 'state', {
      get() {
        return this;
      },
      enumerable: false,
      configurable: true
    });
  }
  return st;
}
