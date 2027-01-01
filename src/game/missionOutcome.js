import { advanceObjectives } from './engine/objectives.js';
import { controlsObjective, objectiveControlRange } from './objectiveDefense.js';
import { earthworkAt } from './earthworks.js';
import { watching } from './garrison.js';
import { observeFlag, ticketPressure } from './battleHistory.js';
import { checkConvoy } from './convoy.js';
import { stepCampaign } from './campaignBattle.js';
import { stepLaurelGateMission } from './laurelGateMission.js';
import { isLaurelGate } from './scenario.js';
import { SIM_TICK_RATE } from './tickRate.js';

const SIM_DT = 1 / SIM_TICK_RATE;

function presence(state, vl, u) {
  if (!u.alive || u.crewOut || u.isConvoy || u.variant === 'supply' || u.carrierId ||
      u.moraleState === 'Routed' || !controlsObjective(state, vl, u)) return 0;
  // A settled team watching the approach can beat equal numbers in the road.
  const defending = !u.isVehicle && u.speed <= .35 && !u.waypoints.length &&
    u.moraleState === 'Stable' && (u.garrisonBuildingId || earthworkAt(u.x, u.z, state)) && watching(u, vl);
  const weight = u.isVehicle ? 1.4 : 1 + u.aliveCount * .18 + (defending ? .45 : 0);
  return u.faction === 'orelia' ? weight : -weight;
}

function observe(state, vl, prevOwner, before, friendly, enemy) {
  if (state.convoy || state.campaign) vl.guarded = friendly > 0;
  if (state.campaign) vl.enemyPresent = enemy > 0;
  observeFlag(state, vl, prevOwner, before, SIM_TICK_RATE);
  if (vl.owner !== prevOwner && vl.owner) {
    state.events.push({
      type: 'VL_CAPTURED', vlId: vl.id, name: vl.name, vlName: vl.name,
      owner: vl.owner, faction: vl.owner, prevOwner, x: vl.x, z: vl.z
    });
  }
}

const control = {
  positive: 'orelia', negative: 'severia', take: 65, lose: 20,
  baseRate: 7.5, unitRate: 3.2, contestRate: 2,
  range: objectiveControlRange, presence, observe
};

function score(state) {
  const { orelia, severia } = state.factions;
  orelia.score = severia.score = orelia.vlsHeld = severia.vlsHeld = 0;
  for (const vl of state.vls) {
    if (!vl.owner) continue;
    const side = state.factions[vl.owner];
    side.score += vl.points;
    side.vlsHeld++;
  }
  state.scores.orelia = orelia.score;
  state.scores.severia = severia.score;
  state.stats.oreliaCasualties = orelia.stats.soldiersLost;
  state.stats.severiaCasualties = severia.stats.soldiersLost;
  state.stats.oreliaArmorLost = orelia.stats.vehiclesLost;
  state.stats.severiaArmorLost = severia.stats.vehiclesLost;
  state.stats.explosions = orelia.stats.explosionsCaused + severia.stats.explosionsCaused;
}

// Riders still count toward morale and elimination while their carrier moves.
function fightingForce(state, faction) {
  const side = state.factions[faction];
  let count = 0, morale = 0, broken = true;
  for (const u of state.units) {
    if (u.faction !== faction || !u.alive || u.crewOut || u.variant === 'supply') continue;
    count++;
    morale += u.morale;
    if (u.moraleState !== 'Routed') broken = false;
  }
  const average = count ? morale / count : 0;
  side.avgMorale = Number(average.toFixed(1));
  if (broken || average <= 15) side.routed = true;
  return count;
}

function finish(state, winner, reason) {
  state.done = true;
  state.phase = 'ended';
  state.winner = winner;
  state.winReason = reason;
}

function skirmish(state) {
  const pressure = ticketPressure(state);
  if (pressure) {
    const trailing = state.factions[pressure.side];
    trailing.tickets = Math.max(0, trailing.tickets - pressure.rate * SIM_DT);
  }
  const { orelia, severia } = state.factions;
  const south = fightingForce(state, 'orelia');
  const north = fightingForce(state, 'severia');
  // Preserve the existing side priority on simultaneous losses.
  if (orelia.routed) return finish(state, 'severia', south ? 'enemy_routed' : 'enemy_eliminated');
  if (severia.routed) return finish(state, 'orelia', north ? 'enemy_routed' : 'enemy_eliminated');
  const dominance = state.tick > SIM_TICK_RATE * 60;
  if (severia.tickets <= 0 || (dominance && orelia.vlsHeld === state.vls.length)) {
    return finish(state, 'orelia', 'vl_dominance');
  }
  if (orelia.tickets <= 0 || (dominance && severia.vlsHeld === state.vls.length)) {
    return finish(state, 'severia', 'vl_dominance');
  }
  if (state.tick >= state.maxTicks) {
    let lead = orelia.score - severia.score;
    if (!lead) {
      const gap = orelia.tickets - severia.tickets;
      lead = Math.abs(gap) > 1 ? gap : state.vls[0].capture;
    }
    finish(state, lead >= 0 ? 'orelia' : 'severia', 'time_limit');
  }
}

export function stepVictoryLocationsAndWinConditions(state, index) {
  advanceObjectives(state, state.vls, state.units, index, SIM_DT, control);
  score(state);

  // Campaign convoy pumps and ambushes still run before chapter resolution.
  if (state.convoy) checkConvoy(state, SIM_TICK_RATE);
  if (state.campaign) {
    if (state.campaign.chapter === 3) stepLaurelGateMission(state, SIM_TICK_RATE);
    return stepCampaign(state);
  }
  if (state.convoy) return;
  if (isLaurelGate) return stepLaurelGateMission(state, SIM_TICK_RATE);
  skirmish(state);
}
