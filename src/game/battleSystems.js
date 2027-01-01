import { createRuntime, nextRand } from './engine/runtime.js';
import { SIM_TICK_RATE } from './tickRate.js';
import { planAssaultSupport } from './assaultSupport.js';
import { planSquadCover } from './squadSupport.js';
import { driverCanRoll, afterTruckMove } from './convoy.js';
import { stepLogistics } from './logistics.js';
import { pullHull } from './vehicleTow.js';
import { updateRoofStation } from './weaponStations.js';
import { stepMedics } from './combatMedic.js';
import { stepAid } from './casualtyAid.js';
import { stepSurrender } from './rally.js';
import { updateFences } from './paddocks.js';
import { stepVictoryLocationsAndWinConditions } from './missionOutcome.js';

function resign(state,orders) {
  const order = orders.length === 1 && orders[0];
  if (state.phase !== 'battle' || order?.cmd !== 'RESIGN' || order.faction !== state.playerFaction) return false;
  state.done = true;
  state.phase = 'ended';
  state.winner = order.faction === 'orelia' ? 'severia' : 'orelia';
  state.winReason = 'resigned';
  return true;
}

function publish(state,u) {
  u.orderType = u.order === 'IDLE' ? 'HOLD' : u.order;
  u.garrisonedBuildingId = u.garrisonBuildingId;
  if (!u.isVehicle) u.turretYaw = u.hullYaw;
}

// One explicit replay order for the worker, local simulation and playback.
// Only this adapter knows the game's unit types, rules versions and modes.
export function createBattleRuntime(rules) {
  const hz = SIM_TICK_RATE;
  const command = {name:'leadership', spatial:true, run:rules.auras};
  const observe = {name:'spotting', run:rules.spot};

  function move(state,u) {
    if (!u.alive || u.carrierId) return;
    if (u.crewOut) {
      if (u.stunnedTicks>0) u.stunnedTicks--;
      return;
    }
    if (u.guardReadyTick && state.tick>=u.guardReadyTick) u.guardYaw=null;
    if (u.recentAttackerId && state.tick>=u.returnUntilTick) u.recentAttackerId=null;
    if (u.isConvoy) {
      if (u.stunnedTicks) u.stunnedTicks--;
      if (driverCanRoll(state,u)) {
        rules.move(state,u);
        u.turretYaw=u.hullYaw;
        afterTruckMove(state,u);
      } else if (u.speed>0) rules.brake(state,u);
      return;
    }
    rules.morale(state,u);
    if (u.escortId) rules.escort(state,u);
    rules.move(state,u);
    if (u.deployProne && u.speed>0) u.deployProne=false;
    rules.supplies(state,u);
    if (u.variant==='engineer') rules.service(state,u);
  }

  function fire(state,u) {
    if (u.sniperCooldownTicks>0) u.sniperCooldownTicks--;
    const active = u.alive && !u.crewOut && !u.isConvoy && !u.carrierId;
    if (active && u.variant==='supply') u.turretYaw=u.hullYaw;
    else if (active) {
      if (u.roofAmmo!=null)
        updateRoofStation(state,u,hz,rules.clearShot,nextRand,rules.recordShots,rules.directFire);
      rules.combat(state,u);
    }
    if (u.sniperTargetId && u.sniperAimTick!==state.tick) {
      u.sniperTargetId=null;
      u.sniperAimTicks=0;
      u.sniperCorrection=false;
    }
    if (active) rules.contact(state,u);
  }

  return createRuntime({
    hz, maxTicks:rules.maxTicks, defaultSeed:2026, initialize:rules.initialize, commands:rules.commands, terminal:resign,
    setup:[command,observe],
    systems:[
      command,
      {name:'strikes', run:rules.strikes},
      // Strikes may force occupants out of cover. Query their new positions.
      {name:'support', spatial:true, run(state,entities) {
        planAssaultSupport(state,rules.engage,entities);
        if (state.supportVersion>=2) planSquadCover(state,rules.engage,rules.definition,entities);
      }},
      {name:'movement', each:move},
      {name:'logistics', run(state) {
        if (state.battlefieldVersion>=2) stepLogistics(state,hz,rules.clearShot,rules.definition,rules.coax);
      }},
      {name:'towing', each(state,u) {
        if (state.recoveryVersion && u.towingId) pullHull(state,u,rules.clearTow,rules.elevation);
      }},
      // Finish all movement before testing ramps, then sync every passenger.
      {name:'boarding', each(state,u) {
        if (u.alive && !u.carrierId && u.boardTargetId) rules.board(state,u);
      }},
      {name:'passengers', each(state,u,byId) {
        if (u.carrierId) rules.sync(state,u,byId.get(u.carrierId));
      }},
      observe,
      {name:'deployment', each(state,u) {
        if (u.alive && u.autoDeploy) rules.deploy(state,u);
      }},
      {name:'windows', each(state,u) {
        if (state.garrisonVersion>=2 && u.alive && u.garrisonBuildingId) rules.windows(state,u);
      }},
      {name:'cover', run:rules.prepareCover},
      {name:'formation', each(state,u) {
        if (u.alive && !u.carrierId) rules.cover(state,u);
      }},
      {name:'weapons', each:fire},
      {name:'projectiles', run:rules.projectiles},
      {name:'medics', run(state) {
        if (state.battlefieldVersion>=3) stepMedics(state,hz,rules.traversable());
      }},
      {name:'recovery', each(state,u) {
        if (!(state.battlefieldVersion>=2) || !u.alive || u.isVehicle || u.isConvoy) return;
        if (state.battlefieldVersion===2) stepAid(state,u,hz);
        if (u.moraleState==='Routed' || u.isolatedTicks) stepSurrender(state,u,hz,rules.clearShot);
      }},
      {name:'fences', run:updateFences},
      {name:'tactics', run(state) {
        if (state.tick % hz === 0) rules.tactics(state);
      }},
      {name:'objectives', spatial:true, run(state,entities) {
        stepVictoryLocationsAndWinConditions(state,entities.index);
      }},
      {name:'presentation', each:publish}
    ]
  });
}
