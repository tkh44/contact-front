import { SpatialIndex } from './engine/spatial.js';
import { friendlyBlastRisk } from './blastRisk.js';
import { strikeProfile } from './strikeProfile.js';
import { PONTOON_BOUNDS, FORD_BOUNDS, clampToMap, getElevationAt, getSpeedMultiplierAt, getTerrainTypeAt, isOnFord, isWaterAt, TERRAIN_COVER } from './mapData.js';
import { controlsObjective, planObjectiveDefense } from './objectiveDefense.js';
import { garrisonSite } from './garrison.js';
import { isOrchard, isLaurelGate, mapId } from './scenario.js';
import { riverCenterZ } from './laurelGateData.js';
import { campaignSites, gateCounterattack } from './campaignBattle.js';
import { guardCrossing, lastReports } from './campaignPatrol.js';
import { campaignFallback } from './campaignFallback.js';
import { enemyCommander } from './commanderProfiles.js';
import { ambushOrders } from './convoy.js';
// Pure Zero-DOM Deterministic Combined-Arms Tactical AI Commander for CONTACT FRONT: THE LAST SPAN
// Only stepGameState applies orders and updates faction memory.

import { canAssaultVehicle } from './armor.js';
import { SIM_TICK_RATE, sectorOf, isInsideBuilding, rallyInfo, boardingProblem, fireSolution, screenedVehicle, hasClearShot, canEngage, contactAssaultPlan } from './simCore.js';

function unsafeHe(state,faction,point,profile=strikeProfile(faction,'he')) {
  return state.mortarVersion>=2 &&
    friendlyBlastRisk(state,faction,point.x,point.z,profile.radius+profile.scatter);
}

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
    if (st.shellsLeft!==0 && st.strikeKind === 'he' && dist2D(st.x, st.z, x, z) <= tol) return true;
  }
  return false;
}

// Once in cover, keep the team watching its lane. In particular, don't
// drag a garrison back onto the open flag because its centre lies outside.
function defend(state,vl,u,cmds,crossFord=false) {
  if (u.waypoints.length || u.moraleState!=='Stable') return;
  if (controlsObjective(state,vl,u) && (u.garrisonBuildingId || u.cover>=.5 || u.isVehicle)) return;
  const [order]=planObjectiveDefense(state,vl,[u],cmds,crossFord);
  if (!order || (!order.buildingId && dist2D(u.x,u.z,order.x,order.z)<2)) return;
  cmds.push(order);
}

// A crew is a reserve, not another rifle squad to send across the road.
// Only respond to visible, actionable contacts. The teaching opponent covers
// pinned allies once, leaving lethal mortar missions to the player.
function planCrewMission(state, faction, allies, targets, screen = null) {
  if (state.timeSec < (isOrchard ? 65 : 45)) return null;
  const tubes = allies.filter(u => u.crewWeapon === 'mortar' && !u.abandoned);
  if (!tubes.length || tubes.some(u => u.fireOrder ||
    state.tick - (u.lastCrewShotTick || 0) < 32 * SIM_TICK_RATE)) return null;
  if (screen) {
    const tube = tubes.find(u => u.moraleState === 'Stable' && !u.waypoints.length &&
      !u.reloadTicks && !u.setupTicks && !fireSolution(state, u, screen, 'SMOKE_FIRE').reason);
    return tube ? {cmd:'ORDER_UNITS', faction, unitIds:[tube.id], orderType:'SMOKE_FIRE', ...screen} : null;
  }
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
      const solution=fireSolution(state,tube,{x,z},orderType);
      if (!solution.reason && (smoke || !unsafeHe(state,faction,{x,z},solution))) {
        return {cmd:'ORDER_UNITS', faction, unitIds:[tube.id], orderType, x, z};
      }
    }
  }
  return null;
}

const distance = (a, b) => dist2D(a.x, a.z, b.x, b.z);
const heavy = u => !u.isConvoy && (u.modelKey === 'tank' || u.modelKey === 'ifv');
const friendlyStrength = u => heavy(u) ? 3.5 : u.isVehicle ? 2 : 1.5;
const sectors = ['center', 'west', 'east'];

function legalGround(state, u, {x, z}) {
  const p = clampToMap(x, z, 6);
  return p.x === x && p.z === z && !isWaterAt(x, z) &&
    (!isLaurelGate || getSpeedMultiplierAt(x, z, u) > 0) &&
    !(u.isVehicle && u.mobility !== 'amphibious' && isOnFord(x, z)) &&
    !(u.mobility === 'wheeled' && getTerrainTypeAt(x, z) === 'forest') &&
    !state.buildings.some(b => !b.passable && b.state !== 'rubbled' && isInsideBuilding(b, x, z, 3.5));
}

// Scope this to one planning pass over known contacts. Neither hidden unit
// positions nor the previous tick's sightings belong in the commander's index.
function contactSearch(enemies) {
  // Sparse sightings are quicker to scan than to index.
  const index = enemies.length >= 8 ? new SpatialIndex() : null;
  const rows = index ? [] : enemies.map((_,i) => i);
  index?.rebuild(enemies);
  function candidates(p, radius) {
    index?.query(p.x, p.z, radius, rows);
    return rows;
  }
  return {
    // The broad phase returns roster order. Stable distance sorting preserves
    // the chosen threat on ties, including across different grid cells.
    nearest(p, radius) {
      const result = [];
      for (const i of candidates(p, radius)) {
        if (distance(p, enemies[i]) <= radius) result.push(enemies[i]);
      }
      return result.sort((a,b) => distance(p,a) - distance(p,b));
    },
    exposed(p) {
      for (const i of candidates(p, 65)) if (distance(p, enemies[i]) < 65) return true;
      return false;
    },
    cluster(foe, row) {
      let count = 0;
      for (const i of candidates(foe, 28)) {
        if (i !== row && distance(foe, enemies[i]) <= 28) count++;
      }
      return count;
    }
  };
}

function rallyPoint({state, allies, contacts, home}, u, threat) {
  const rear = {x:u.x, z:u.z + home * 55};
  // Only the implicit, straight fallback can break a pin immediately.
  if (u.moraleState === 'Pinned' && legalGround(state, u, rear) &&
      (!threat || distance(rear, threat) > distance(u, threat))) return {...rear, local:true};
  const officers = allies.filter(a => a.isOfficer);
  let best, high = -Infinity;
  for (const radius of [55, 45, 64]) {
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12;
      const p = {x:Math.round(u.x + radius * Math.sin(angle)), z:Math.round(u.z + home * radius * Math.cos(angle))};
      if (!legalGround(state, u, p)) continue;
      const separation = threat ? distance(p, threat) - distance(u, threat) : 0;
      const cover = TERRAIN_COVER[getTerrainTypeAt(p.x, p.z)] || 0;
      const aura = officers.some(a => distance(a, p) < a.commandRadius);
      const shelter = state.props.some(a => a.cover >= .4 && distance(a, p) < a.radius + 5);
      const exposed = contacts.exposed(p);
      const score = 34 * Math.cos(angle) + .65 * separation + 36 * cover +
        (aura ? 18 : 0) + (shelter ? 16 : 0) - (exposed ? 36 : 0) - Math.abs(radius - 55);
      if (score > high) { high = score; best = p; }
    }
  }
  return best;
}

function withdrawalReason(u, nearby) {
  const range = nearby.length ? distance(u, nearby[0]) : Infinity;
  if (u.isVehicle) {
    return u.hp < u.maxHp * .40 && (u.suppression >= 10 || u.recentAttackerId) ? 'damaged' : null;
  }
  if ((u.suppression >= 52 || u.moraleState === 'Pinned') && (u.recentAttackerId || range <= 220)) return 'suppression';
  if (u.aliveCount > 0 && u.aliveCount <= Math.ceil(u.maxCount / 2) &&
      (!u.garrisonBuildingId || u.suppression >= 44) &&
      (u.suppression >= 30 || u.moraleState !== 'Stable' || u.recentAttackerId)) return 'casualties';
  if (u.garrisonBuildingId) return null;
  if (!u.rockets && !u.atgmAmmo && !canAssaultVehicle(u) &&
      nearby.some(e => heavy(e) && distance(u, e) <= 95)) return 'armor_threat';
  if (u.cover < .45 && u.suppression >= 36 && nearby[1] && distance(u, nearby[1]) <= 140) return 'suppression';
  return null;
}

function supportSmoke(ctx, point) {
  const {state, faction, allies, enemies, cmds, offmap} = ctx;
  if (hasActiveSmokeNear(state, point.x, point.z, 30)) return false;
  const mission = !ctx.crewBusy && planCrewMission(state, faction, allies, enemies, point);
  if (mission) {
    cmds.push(mission);
    ctx.crewBusy = true;
  } else if (offmap.smoke && offmap.smokeCooldown <= 0 && !ctx.smokeCalled) {
    cmds.push({cmd:'CALL_OFFMAP', faction, strikeKind:'smoke', ...point});
    ctx.smokeCalled = true;
  } else return false;
  return true;
}

function breakContact(ctx) {
  const {state, faction, allies, troops, busy, contacts, t, cmds, home} = ctx;
  for (const officer of allies.filter(u => u.isOfficer)) {
    const {targets, reason} = rallyInfo(state, officer);
    if (!reason && targets.some(u => u !== officer && (u.suppression >= 38 || ['Pinned','Cowering'].includes(u.moraleState)))) {
      cmds.push({cmd:'RALLY', faction, unitIds:[officer.id]});
      break;
    }
  }
  for (const u of troops) {
    if (busy.has(u.id) || u.isOfficer || t.withdrawCooldown[u.id] > state.tick ||
        (state.convoy && u.typeId === 'sga_breach') ||
        (u.waypoints.length && ['REVERSE','FALLBACK'].includes(u.order))) continue;
    const nearby = contacts.nearest(u, 220);
    const reason = withdrawalReason(u, nearby);
    if (!reason) continue;
    // Pinned infantry automatically halt. An intact team that has reached
    // shelter can resume its advance when the pin lifts.
    if (u.moraleState === 'Pinned' && u.waypoints.length && !u.isVehicle &&
        u.cover >= .4 && u.aliveCount > u.maxCount/2) continue;
    // A team already in reserve needs renewed pressure before giving up
    // more ground. A recent shot alone does not warrant another retreat.
    if (t.ralliedIds.includes(u.id) && reason !== 'armor_threat' &&
        u.suppression < 30 && (!u.recentAttackerId || u.moraleState === 'Stable')) continue;
    // Finish a screened crossing while the team can still move. A pin,
    // a disabled vehicle or an unsupported armor contact takes priority.
    if (!u.isVehicle && reason !== 'armor_threat' && u.suppression < 52 && u.moraleState !== 'Pinned' &&
        state.smokes.some(sm => sm.faction === faction && sm.ttl > 3*SIM_TICK_RATE && distance(sm,u) < sm.radius) &&
        state.vls.some(v => distance(u,v) <= v.radius + 12)) continue;
    const threat = nearby.find(e => e.id === u.recentAttackerId) || nearby[0];
    const rally = rallyPoint(ctx, u, threat);
    if (!rally) continue;
    const d = threat ? distance(u, threat) : 0;
    const reach = Math.min(u.suppression >= 58 && u.cover < .45 ? 12 : 16, d * .65);
    const point = {x:Math.round(u.x + (d ? (threat.x-u.x)*reach/d : 0)),
      z:Math.round(u.z + (d ? (threat.z-u.z)*reach/d : -home*16))};
    const unitIds = [u.id], aiTag = 'smoke_withdraw';
    const screened = cmds.some(c => (c.cmd === 'POP_UNIT_SMOKE' || c.strikeKind === 'smoke' ||
      c.orderType === 'SMOKE_FIRE') && distance(c, u) <= 26);
    let externalSmoke = false;
    if (!screened && u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state,u.x,u.z,26)) {
      cmds.push({cmd:'POP_UNIT_SMOKE', faction, unitIds, ...point});
    } else if (!screened && !hasActiveSmokeNear(state,u.x,u.z,30)) {
      externalSmoke = supportSmoke(ctx, point);
    }
    cmds.push({cmd:'ORDER_UNITS', faction, unitIds, orderType:u.isVehicle ? 'REVERSE' : 'FALLBACK',
      ...(!rally.local && {x:rally.x, z:rally.z}), aiTag,
      aiReason:reason, ...(externalSmoke && {aiSmoke:1})});
    busy.add(u.id);
    ctx.retreating.add(u.id);
  }
}

function assess(ctx) {
  const {state, enemies, allies, troops, t, faction, home} = ctx;
  // Both sides know the route. A truck receipt alone cannot tell the
  // commander where to send help. Require an actual contest or sighting.
  const route = state.campaign?.chapter===2 && faction==='severia'
    ? campaignSites(2,state.campaign.fuel,state.campaign.relief) : [];
  const front = {};
  for (const sector of sectors) {
    front[sector] = {sector, enemy:0, friendly:0, urgency:0, losses:t.recentCasualties[sector] || 0,
      flags:state.vls.filter(v => sectorOf(state,v) === sector)};
  }
  for (const e of enemies) {
    front[sectorOf(state,e)].enemy += e.isConvoy ? 6 : heavy(e) ? 4 : e.isVehicle ? 2.5 : 1.5;
  }
  for (const u of allies) {
    if (!t.withdrawing[u.id] && !ctx.retreating.has(u.id))
      front[sectorOf(state,u)].friendly += friendlyStrength(u);
  }
  for (const f of Object.values(front)) {
    for (const v of f.flags) {
      const lost = v.owner !== faction && state.controlHistory?.some(h => h.id === v.id && h.before === faction);
      const priority = v.id === 'vl1' || v.z * home > 40;
      const danger = v.contested || (v.attacked && v.owner === faction);
      const crossingThreat = route.includes(v.id) &&
        (danger || enemies.some(e => distance(e,v)<v.radius+40));
      const urgency = crossingThreat ? 9 : danger ? (v.owner === faction ? 8 : 5) : lost ? 4 :
        v.owner && v.owner !== faction && priority ? 3 : 0;
      if (!f.goal || urgency > f.urgency) { f.goal = v; f.urgency = urgency; }
      if (v.owner && v.owner !== faction && v.direction !== home && f.enemy >= 4 &&
          troops.some(u => distance(u,v) <= 95 && !t.withdrawing[u.id] &&
            (u.suppression >= 26 || (u.speed < .5 && f.losses >= 2.5)))) f.stalled = true;
    }
    f.delta = f.enemy - f.friendly + f.urgency;
    f.score = f.delta + Math.min(f.losses, 4);
  }
  return front;
}

function available(ctx, u) {
  const {state, t, busy, enemies, faction} = ctx;
  // Sava holds the only tank for the junction, even if the depot is attacked.
  if (ctx.commander && isOrchard && u.isVehicle) return false;
  if (busy.has(u.id) || u.isOfficer || (u.modelKey === 'atgm' && u.atgmAmmo) || u.moraleState !== 'Stable' || u.suppression >= 22 ||
      u.fireOrder || u.repairingId || u.breach || u.passengerId ||
      state.tick - (t.sectorAssignments[u.id]?.sinceTick ?? -Infinity) < 14 * SIM_TICK_RATE) return false;
  // A rally clears shock, not damage. Do not send a crippled vehicle or
  // a handful of survivors straight back into the fight as a reserve.
  if (t.ralliedIds.includes(u.id) && (u.isVehicle ? u.hp < .4*u.maxHp : u.aliveCount < u.maxCount/2)) return false;
  if (enemies.some(e => (e.id === u.autoTargetId || e.id === u.targetUnitId) &&
      distance(u,e) <= (state.convoy ? 120 : 110))) return false;
  if (state.convoy && u.typeId === 'sga_breach') {
    return state.timeSec > 150 && !ctx.front.west.enemy && state.vls[2].attacked;
  }
  if (u.garrisonBuildingId || (state.convoy && u.typeId === 'sga_ifv' && !u.responseRoute && Math.abs(u.x) <= 50)) return false;
  return !state.vls.some(v => v.owner === faction && (v.contested || v.attacked) &&
    controlsObjective(state,v,u) && !ctx.allies.some(a => a !== u && controlsObjective(state,v,a)));
}

// Use a dry approach when the objective itself is a building, a ford or
// impassable woodland. A road change has a separate, untagged transit leg.
function approach(state, group, goal) {
  const valid = p => group.every(u => legalGround(state,u,p));
  const center = {x:Math.round(goal.x), z:Math.round(goal.z)};
  if (valid(center)) return center;
  for (const r of [12, 24, 36, 55, 66]) for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const p = {x:Math.round(goal.x + r * Math.sin(angle)),
      z:Math.round(goal.z + r * Math.cos(angle) * (group[0].z < goal.z ? -1 : 1))};
    if (valid(p)) return p;
  }
}

function shift(ctx, from, to, reason, goal, candidates, limit = 2) {
  const {state, faction, cmds, busy, t} = ctx;
  const group = candidates.filter(u => available(ctx,u) && sectorOf(state,u) === from &&
    // Finish an open pontoon crossing before recalling the scout car.
    // The far bank is much closer than the centre once the car is on deck.
    !(mapId === 'siversk' && ctx.reinforceFord && from === 'east' && u.variant === 'recon' &&
      u.x > 215 && u.z * ctx.home < 60 && state.timeSec < 115 &&
      ctx.front.east.flags.some(v => v.owner !== faction)) &&
    // The two crossings are a long march apart. Leave the far-bank
    // assault in place and redirect reserves from the near bank.
    !(to === 'west' && !isOrchard && !state.convoy && u.z * ctx.home < 0) &&
    !(t.sectorAssignments[u.id] && u.waypoints.length) &&
    t.sectorAssignments[u.id]?.sector !== to &&
    (!u.waypoints.length || sectorOf(state,u.waypoints.at(-1)) !== to))
    .sort((a,b) => distance(a,goal) - distance(b,goal)).slice(0,limit);
  if (!group.length) return false;
  const dest = approach(state, group, goal);
  if (!dest) return false;
  const move = {cmd:'ORDER_UNITS', faction, unitIds:group.map(u => u.id), orderType:'ATTACK_MOVE'};
  if (state.convoy) {
    const via = goal.road ? {x:20,z:-130} : {x:0,z:-245};
    if (!group.every(u => legalGround(state,u,via))) return false;
    cmds.push({...move, ...via});
  }
  cmds.push({...move, ...dest, ...(state.convoy && {queue:true, objectiveId:goal.id}),
    aiTag:'flank_shift', aiReason:reason});
  for (const u of group) busy.add(u.id);
  return true;
}

// A sighting on either freight road is actionable even when the other
// road is contested. Move one local patrol onto the bend. Never read a
// truck's route, planned stops or future escort orders.
function interceptTruck(ctx) {
  const {state, enemies, troops, t, busy, cmds, faction} = ctx;
  for (const truck of enemies) {
    if (!truck.isConvoy || Math.abs(truck.x) < 66 || truck.z < -145 ||
        enemies.some(e => !e.isConvoy && distance(e,truck) <= 65)) continue;
    const bend = state.vls[truck.x < 0 ? 3 : 4];
    if (distance(bend,truck) > 115) continue;
    const patrol = troops.find(u => (u.typeId==='sga_recon' || u.typeId==='sga_cavalry') &&
      u.x * truck.x > 0 && !u.responseRoute && !u.waypoints.length && !u.autoTargetId &&
      !u.targetUnitId && !u.holdFire && !t.sectorAssignments[u.id] && available(ctx,u) &&
      distance(u,bend) > bend.radius && distance(u,bend) < 125 && u.hp >= .6*u.maxHp &&
      !enemies.some(e => !e.isConvoy && distance(e,u) < 100));
    if (!patrol) continue;
    const [order] = planObjectiveDefense(state,bend,[patrol],cmds);
    if (!order || !legalGround(state,patrol,order)) continue;
    // Record a local response through the normal cooldown. The other road
    // keeps its own guard and the IFV remains under the depot dispatcher's orders.
    cmds.push({...order, aiTag:'regroup_counterattack', aiObjectiveId:bend.id});
    busy.add(patrol.id);
    return true;
  }
  return false;
}

// At the first village the reserve arrives on the same teaching schedule.
// Under a confirmed push choose the shoulder with a clear lane to a spotted
// team. No retargeting once the tank is committed or inside the junction.
function coverJunction(ctx, tank, goal) {
  if (tank.waypoints.length || tank.moraleState !== 'Stable' || tank.fireOrder ||
      tank.targetUnitId || tank.autoTargetId || controlsObjective(ctx.state,goal,tank)) return false;
  const nearby = ctx.enemies.filter(e => distance(e,goal) < 105 && Math.abs(e.x-goal.x) > 12);
  const pressure = nearby.reduce((n,e) => n + Math.sign(e.x-goal.x)*(heavy(e) ? 2 : 1),0);
  if (Math.abs(pressure) < 2) return false;
  const side = Math.sign(pressure);
  for (const [offset,depth] of [[17,15],[17,10],[12,20],[25,10]]) {
    const x = goal.x + side*offset, z = goal.z-depth;
    const post = {x,z,y:getElevationAt(x,z,ctx.state),isVehicle:true};
    if (!legalGround(ctx.state,tank,post) ||
        ctx.allies.some(u => u!==tank && distance(u.waypoints.at(-1) || u,post) < 7)) continue;
    const contact = nearby.find(e => side*(e.x-goal.x)>0 && hasClearShot(ctx.state,post,e));
    if (!contact) continue;
    ctx.cmds.push({cmd:'ORDER_UNITS', faction:ctx.faction, unitIds:[tank.id], orderType:'ATTACK_MOVE',
      x,z, facingYaw:Math.atan2(contact.x-x,contact.z-z)});
    return true;
  }
  return false;
}

function switchRoad(ctx) {
  const {state, front, enemies, troops} = ctx;
  // Flag pressure helps identify the threatened road, but only observed
  // combat strength can authorize a crossing.
  const pressure = f => f.enemy + f.flags.reduce((sum,v) => sum +
    (v.contested || v.attacked ? 2 : v.owner === 'orelia' ? 1 : 0), 0);
  const to = pressure(front.east) > pressure(front.west) ? 'east' : 'west';
  const from = to === 'east' ? 'west' : 'east';
  const hot = front[to], quiet = front[from];
  if (quiet.enemy || hot.enemy < 3 || hot.enemy - quiet.enemy < 2.5) return false;
  const [yard, bend] = hot.flags;
  const deep = yard.attacked || yard.contested || enemies.some(e =>
    sectorOf(state,e) === to && Math.abs(e.x) > 190 && e.z < -120);
  // Leave the initial relief call to the mission lookout. Until that call
  // a premature crossing can suppress the player's road warning entirely.
  if (!deep && !state.vls.some(v => v.reinforced) && !troops.some(u => u.responseRoute) &&
      !Object.keys(ctx.t.sectorAssignments).length &&
      !enemies.some(e => e.isConvoy && sectorOf(state,e) === to) && state.timeSec < 90) return false;
  const assigned = troops.filter(u => ctx.t.sectorAssignments[u.id]?.sector === to);
  if (assigned.some(u => u.waypoints.length || sectorOf(state,u) === to)) return false;
  // Scout cars respond at the bends. Keep a committed IFV on depot
  // defense until the opposite yard itself is threatened. Cutting across
  // the central firing line makes the reserve cover both roads at once.
  const candidates = troops.filter(u => !enemies.some(e => distance(u,e) < 120) &&
    (!u.responseRoute || u.responseRoute !== to || !u.waypoints.length) &&
    (u.typeId!=='sga_ifv' || !u.responseRoute || deep));
  const mobile = candidates.filter(u => u.isVehicle && sectorOf(state,u) === from && available(ctx,u));
  // Dismounted guards cannot keep pace with a change of road.
  return shift(ctx, from, to, 'feint_counter', deep ? yard : bend, mobile, 1);
}

function shiftFront(ctx, ranked) {
  const {state, front, troops, faction} = ctx;
  if (state.convoy) return switchRoad(ctx);
  const center = front.center;
  const open = [front.west,front.east].filter(f => f.enemy + 2.5 <= center.enemy &&
    f.flags.some(v => v.owner !== faction)).sort((a,b) => a.enemy - b.enemy)[0];
  const span = center.flags.find(v => v.id === 'vl1');
  // Protect a foothold while the assault is still closing on the far bank.
  // A suppressed point team alone does not mean the whole advance stalled.
  const crossing = !isOrchard && span.owner === faction && troops.some(u =>
    !u.isOfficer && !u.isVehicle && distance(u,span) < 85 && u.waypoints.length &&
    u.waypoints.at(-1).z * ctx.home < 0 && u.moraleState === 'Stable');
  if (center.stalled && open && !crossing) {
    const goal = open.flags.find(v => v.owner !== faction);
    if (shift(ctx,'center',open.sector,'stalled_push',goal,troops)) return true;
  }
  if (!isOrchard && front.west.goal.owner === faction && !front.west.enemy &&
      !(state.campaign?.chapter===2 && state.campaign.fuel===1) &&
      (center.delta >= 2.5 || center.flags.some(v => v.contested || v.attacked))) {
    if (shift(ctx,'west','center','main_effort',center.goal,troops)) return true;
  }
  for (const hot of ranked) {
    // Account for relief already on its way before stripping another
    // approach. Count only destinations, never enemy path information.
    const inbound = troops.filter(u => u.waypoints.length && sectorOf(state,u) !== hot.sector &&
      sectorOf(state,u.waypoints.at(-1)) === hot.sector && !ctx.busy.has(u.id))
      .reduce((sum,u) => sum + friendlyStrength(u),0);
    if (hot.delta - inbound < 2.5 || (!hot.enemy && !hot.flags.some(v => v.contested ||
        (v.attacked && v.owner === faction)))) continue;
    // An enemy holding its own bank is opposition, not a breach. Leave
    // the spearhead intact until the crossing itself is threatened.
    if (!isOrchard && hot.sector === 'west' &&
        !hot.flags.some(v => v.contested || v.attacked) &&
        !ctx.enemies.some(e => sectorOf(state,e) === 'west' && (e.z * ctx.home > 20 ||
          (hot.goal.owner === faction && distance(e,hot.goal) <= hot.goal.radius)))) continue;
    const quiet = ranked.filter(f => f !== hot && !f.enemy && !f.flags.some(v => v.contested || v.attacked));
    const reserve = troops.filter(u => available(ctx,u) && quiet.includes(front[sectorOf(state,u)]) &&
      (!u.waypoints.length || sectorOf(state,u.waypoints.at(-1)) !== hot.sector))
      .sort((a,b) => distance(a,hot.goal) - distance(b,hot.goal))[0];
    if (reserve && shift(ctx,sectorOf(state,reserve),hot.sector,
        hot.sector === 'center' ? 'main_effort' : 'flank_breach',hot.goal,troops,1)) return true;
  }
  return false;
}

function counterattack(ctx, ranked) {
  const {state, faction, t, troops, enemies, home, busy, cmds} = ctx;
  const {counterDelay=45, counterCooldown=26} = ctx.commander || {};
  if (state.timeSec < counterDelay || state.tick - t.lastCounterTick < counterCooldown * SIM_TICK_RATE) return;
  const push = enemies.find(e => e.z * home > 65);
  const target = ranked.find(f => f.urgency && (!state.convoy || f.sector !== 'center'))?.goal;
  const goal = target || push;
  if (!goal || (state.convoy && !target && Math.abs(push.x) < 50)) return;
  const sector = sectorOf(state,goal);
  const rallied = u => t.ralliedIds.includes(u.id);
  const ready = troops.filter(u => available(ctx,u) && (!u.waypoints.length || (rallied(u) &&
      ['FALLBACK','REVERSE'].includes(u.order))) && distance(u,goal) > (goal.radius || 18) &&
      (!state.convoy || sectorOf(state,u) === sector))
    .sort((a,b) => Number(rallied(b)) - Number(rallied(a)) || distance(a,goal) - distance(b,goal));
  if (ready.length < 2) return;
  const first = ready[0], second = ready.find(u => u.isVehicle !== first.isVehicle) || ready[1];
  const dest = approach(state, [first,second], goal);
  if (!dest) return;
  const screen = {x:dest.x, z:dest.z + home * 18};
  if (!hasActiveSmokeNear(state,dest.x,dest.z) && !hasActiveSmokeNear(state,screen.x,screen.z) &&
      !supportSmoke(ctx,screen) && !ctx.crewBusy) {
    const contacts = enemies.filter(e => distance(e,goal) < 45);
    const mission = planCrewMission(state,faction,ctx.allies,contacts);
    if (mission) {
      cmds.push(mission);
      ctx.crewBusy = true;
    }
  }
  const unitIds = [first.id,second.id];
  cmds.push({cmd:'ORDER_UNITS', faction, unitIds, orderType:'ATTACK_MOVE', ...dest,
    ...(target && {objectiveId:target.id}), aiTag:'regroup_counterattack'});
  for (const id of unitIds) busy.add(id);
}

function reassess(ctx) {
  const {state, t, faction, cmds} = ctx;
  // A local relief order already committed this cycle's reserve.
  if (cmds.some(c=>c.aiTag==='regroup_counterattack')) return;
  if (ctx.reports && guardCrossing(ctx,legalGround,SIM_TICK_RATE)) return;
  const front = ctx.front = assess(ctx);
  const ranked = Object.values(front).sort((a,b) => b.score - a.score);
  if (ctx.commander && state.convoy && state.tick - t.lastCounterTick >= ctx.commander.counterCooldown*SIM_TICK_RATE &&
      interceptTruck(ctx)) return;
  const shifted = state.tick - t.lastShiftTick >= (ctx.commander?.shiftCooldown ?? 10) * SIM_TICK_RATE &&
    shiftFront(ctx, ranked);
  if (!shifted && state.tick - Math.max(t.lastReassessTick, t.lastShiftTick) >= 16 * SIM_TICK_RATE) {
    const main = ranked.find(f => f.enemy || f.urgency);
    if (main && main.sector !== t.mainSector && main.enemy >= 3 && main.delta >= 2.5 &&
        (!t.mainSector || main.score >= front[t.mainSector].score + 2.5)) {
      cmds.push({cmd:'AI_TACTIC_SYNC', faction, mainSector:main.sector});
    }
  }
  counterattack(ctx,ranked);
}

// --- Laurel Gate (Map 04) 3-Chapter Elastic Defense & Combined-Arms Breakthrough AI ---

function lgWaypointsOrder(faction, unitIds, points, orderType = 'ATTACK_MOVE', extra = {}) {
  return points.map((pt, i) => ({
    cmd: 'ORDER_UNITS',
    faction,
    unitIds,
    orderType: pt.orderType || orderType,
    x: pt.x,
    z: pt.z,
    ...(pt.buildingId ? { buildingId: pt.buildingId } : {}),
    ...(pt.objectiveId ? { objectiveId: pt.objectiveId } : {}),
    ...(i > 0 ? { queue: true } : {}),
    ...(i === points.length - 1 ? extra : {})
  }));
}

function lgRequestSmoke(state, faction, allies, cmds, offmap, point, stateFlags) {
  if (hasActiveSmokeNear(state, point.x, point.z, 34)) return false;
  if (allies.some((u) => u.fireOrder && u.fireOrder.orderType === 'SMOKE_FIRE' && dist2D(u.fireOrder.x, u.fireOrder.z, point.x, point.z) <= 34)) {
    return false;
  }
  const mortar = !stateFlags.mortarUsed && allies.find((u) =>
    u.crewWeapon === 'mortar' && !u.abandoned && u.crewSmoke > 0 &&
    u.moraleState === 'Stable' && !u.waypoints.length && !u.fireOrder &&
    !u.reloadTicks && !u.setupTicks &&
    !fireSolution(state, u, point, 'SMOKE_FIRE').reason
  );
  if (mortar) {
    cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [mortar.id], orderType: 'SMOKE_FIRE', x: point.x, z: point.z });
    stateFlags.mortarUsed = true;
    return true;
  }
  if (!stateFlags.offmapSmokeUsed && offmap.smoke > 0 && offmap.smokeCooldown <= 0) {
    cmds.push({ cmd: 'CALL_OFFMAP', faction, strikeKind: 'smoke', x: point.x, z: point.z });
    stateFlags.offmapSmokeUsed = true;
    return true;
  }
  return false;
}

function lgFireMortarHe(state, faction, allies, enemies, cmds, offmap, stateFlags, priorityPoints = []) {
  const cooldownSec = faction === 'severia' ? 30 : 24;
  const mortar = !stateFlags.mortarUsed && allies.find((u) =>
    u.crewWeapon === 'mortar' && !u.abandoned && u.ammo > 0 &&
    u.moraleState === 'Stable' && !u.waypoints.length && !u.fireOrder &&
    !u.reloadTicks && !u.setupTicks &&
    state.tick - (u.lastCrewShotTick || -9999) >= cooldownSec * SIM_TICK_RATE
  );
  const canOffmap = !stateFlags.offmapHeUsed && offmap.he > 0 && offmap.heCooldown <= 0 && state.timeSec >= 22;
  if (!mortar && !canOffmap) return;

  let best = null, bestVal = 0;
  for (const foe of enemies) {
    if (foe.speed > 4.2 || hasPendingHeNear(state, foe.x, foe.z, 32)) continue;
    if (allies.some((a) => dist2D(a.x, a.z, foe.x, foe.z) < 28)) continue;
    let val = foe.garrisonBuildingId ? 105 : foe.crewWeapon === 'gun' ? 110
      : foe.crewWeapon === 'mortar' ? 108 : foe.modelKey === 'atgm' ? 95
      : foe.isVehicle ? 52 : 70;
    for (const other of enemies) {
      if (other !== foe && dist2D(foe.x, foe.z, other.x, other.z) <= 28) val += 26;
    }
    if (val > bestVal) { bestVal = val; best = foe; }
  }
  if (!best && priorityPoints.length) {
    for (const pt of priorityPoints) {
      if (hasPendingHeNear(state, pt.x, pt.z, 32)) continue;
      if (allies.some((a) => dist2D(a.x, a.z, pt.x, pt.z) < 28)) continue;
      best = pt; bestVal = 90; break;
    }
  }
  if (!best || bestVal < 75) return;

  const solution=mortar && fireSolution(state,mortar,{x:best.x,z:best.z},'FIRE');
  if (solution && !solution.reason && !unsafeHe(state,faction,best,solution)) {
    cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [mortar.id], orderType: 'FIRE', x: best.x, z: best.z });
    stateFlags.mortarUsed = true;
  } else if (canOffmap && bestVal >= 90 && !unsafeHe(state,faction,best)) {
    cmds.push({ cmd: 'CALL_OFFMAP', faction, strikeKind: 'he', x: best.x, z: best.z });
    stateFlags.offmapHeUsed = true;
  }
}

// A flag under friendly recapture is also marked "attacked". Only alarms
// on our own flags and contested fights call for immediate relief.
function laurelReserveThreats(state, enemies, fallback) {
  const [, highline, arch, shoulder, citadel] = state.vls;
  const underAttack = vl => vl.contested || (vl.owner === 'severia' && vl.attacked);
  if (underAttack(citadel) || enemies.some(e => e.x > 275)) {
    return [{ lane: 'citadel', vl: citadel, urgent: true }];
  }
  const threats = [
    ['ravine', shoulder], ['bypass', highline], ['center', arch]
  ].map(([lane, vl]) => {
    const alarm = underAttack(vl);
    const pressure = Math.min(4, enemies.filter(e => distance(e, vl) <= vl.radius + 64).length);
    // An active screen reinforces a local alarm or sighting. A lone smoke
    // cloud never reveals a unit or draws the reserve away from its post.
    const screened = (alarm || pressure > 0) && state.smokes.some(s =>
      s.faction === 'orelia' && s.ttl > 3 * SIM_TICK_RATE && distance(s, vl) <= vl.radius + s.radius);
    const score = (alarm ? 6 : 0) + pressure + (screened ? 4 : 0) +
      (vl.owner === 'orelia' && pressure ? 2 : 0);
    return { lane, vl, score, screened, alarm, urgent: alarm || pressure >= 2 };
  });
  threats.sort((a, b) => b.score - a.score);
  if (!threats[0].score) return [threats.find(t => t.lane === fallback) || threats.find(t => t.lane === 'center')];
  return threats;
}

function planLaurelGateSeveria(state, allies, enemies, myUnits, t, offmap, busyIds) {
  const contacts = contactSearch(enemies);
  const faction = 'severia';
  const cmds = [];
  const flags = { mortarUsed: false, offmapSmokeUsed: false, offmapHeUsed: false };
  const bt = state.breakthrough || { chapter: 1, reserveTriggered: false, reserveTargetLane: 'center' };
  const [vl1, vl2, vl3, vl4, vl5] = state.vls;

  // Officer rallies pinned/suppressed Citadel defenders
  for (const officer of allies.filter((u) => u.isOfficer)) {
    const { targets, reason } = rallyInfo(state, officer);
    if (!reason && targets.some((u) => u !== officer && (u.suppression >= 36 || ['Pinned', 'Cowering'].includes(u.moraleState)))) {
      cmds.push({ cmd: 'RALLY', faction, unitIds: [officer.id] });
      break;
    }
  }

  // Break contact early. Scouts can reach the river woods under a single screen.
  // The patrol reverses to the next bend instead of crossing the entire valley.
  for (const u of myUnits) {
    if (busyIds.has(u.id) || u.lgRole !== 'screen') continue;
    if (u.x > (u.isVehicle ? -85 : -115) || t.withdrawCooldown[u.id] > state.tick ||
        (u.waypoints.length && ['FALLBACK', 'REVERSE'].includes(u.order))) continue;
    const nearby = contacts.nearest(u, 185);
    const pressured = u.hp < u.maxHp * 0.86 || u.suppression >= 30 || u.moraleState !== 'Stable' ||
      vl1.contested || vl1.owner === 'orelia' ||
      (state.timeSec >= 6 && nearby.some(e => distance(u, e) <= (u.isVehicle ? 185 : 120))) ||
      (state.timeSec >= 55 && enemies.some((e) => e.x > -210));
    if (!pressured) continue;

    const threat = nearby[0];
    const d = threat ? distance(u, threat) : 0;
    const smokePt = {
      x: Math.round(u.x + (d ? (threat.x - u.x) * Math.min(18, d * 0.55) / d : -18)),
      z: Math.round(u.z + (d ? (threat.z - u.z) * Math.min(18, d * 0.55) / d : 0))
    };
    let smokeUsed = false;
    if (u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, u.x, u.z, 26)) {
      cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], ...smokePt });
      smokeUsed = true;
    } else {
      smokeUsed = lgRequestSmoke(state, faction, allies, cmds, offmap, smokePt, flags);
    }
    const rally = u.isVehicle ? { x: -54, z: -20 } : { x: -110, z: 74 };
    cmds.push({
      cmd: 'ORDER_UNITS', faction, unitIds: [u.id],
      orderType: u.isVehicle ? 'REVERSE' : 'FALLBACK',
      x: rally.x, z: rally.z,
      aiTag: 'smoke_withdraw', aiReason: 'screen_fallback',
      ...(smokeUsed ? { aiSmoke: 1 } : {})
    });
    busyIds.add(u.id);
  }

  // Chapter 2 & 3: Elastic fallback under smoke for battered or overrun forward defenders
  for (const u of myUnits) {
    if (busyIds.has(u.id) || u.isOfficer || u.isReserve || u.lgRole === 'screen' || u.lgRole === 'citadel') continue;
    if (t.withdrawCooldown[u.id] > state.tick || (u.waypoints.length && ['FALLBACK', 'REVERSE'].includes(u.order))) continue;
    const localVl = u.lgRole === 'overlook' ? vl2 : u.lgRole === 'knob' ? vl4 : vl3;
    const overrun = bt.chapter >= 3 && localVl.owner === 'orelia' && !u.garrisonBuildingId;
    const battered = !u.isVehicle && u.aliveCount <= Math.ceil(u.maxCount / 2) && (u.suppression >= 36 || u.recentAttackerId);
    const pinnedOpen = !u.garrisonBuildingId && (u.suppression >= 55 || u.moraleState === 'Pinned');
    if (!overrun && !battered && !pinnedOpen) continue;
    if (u.x > 295) continue;

    const threat = enemies.find((e) => e.id === u.recentAttackerId) ||
      contacts.nearest(u, 210)[0];
    const smokePt = threat
      ? { x: Math.round(u.x + (threat.x - u.x) * 0.25), z: Math.round(u.z + (threat.z - u.z) * 0.25) }
      : { x: Math.round(u.x - 16), z: Math.round(u.z) };
    let smokeUsed = false;
    if (u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, u.x, u.z, 26)) {
      cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], ...smokePt });
      smokeUsed = true;
    } else if (bt.chapter >= 3) {
      smokeUsed = lgRequestSmoke(state, faction, allies, cmds, offmap, smokePt, flags);
    }
    const citadelPoint = u.lgRole === 'overlook' ? { x: 347, z: -36 } : { x: 348, z: 57 };
    cmds.push({
      cmd: 'ORDER_UNITS', faction, unitIds: [u.id],
      orderType: u.isVehicle ? 'REVERSE' : 'FALLBACK',
      x: citadelPoint.x, z: citadelPoint.z,
      aiTag: 'smoke_withdraw', aiReason: overrun ? 'elastic_fallback' : 'casualties',
      ...(smokeUsed ? { aiSmoke: 1 } : {})
    });
    busyIds.add(u.id);
  }

  // Redirect the relief column while still in the rear. Once engaged or
  // committed to the last approach, let it finish the attack before retasking.
  if (bt.reserveTriggered) {
    const threats = laurelReserveThreats(state, enemies, bt.reserveTargetLane);
    const primary = threats[0];
    const ready = myUnits.filter(u => u.isReserve && !busyIds.has(u.id) && u.moraleState === 'Stable');
    // Infantry can clear an obscured approach while armor covers a second,
    // exposed attack. Stay together if the dismounts are unavailable.
    const flank = primary.screened && ready.some(u => !u.isVehicle) &&
      threats.find(t => t.alarm && !t.screened);
    let screenRequested = false;
    for (const u of ready) {
      const next = u.isVehicle && flank ? flank : primary;
      const { lane, vl: laneVl } = next;
      if (u.waypoints.length) {
        if (!next.urgent || u.order !== 'ATTACK_MOVE' || u.x <= 220 || u.autoTargetId || u.targetUnitId ||
            state.tick - t.lastCounterTick < 20 * SIM_TICK_RATE) continue;
        // Objective orders resolve to nearby cover, not the flag center.
        // The wheeled ravine overwatch position is 98 m from its flag.
        const current = threats.find(t => distance(u.waypoints.at(-1), t.vl) <= 100);
        if (current === next || (current && next.score < current.score + 2)) continue;
      }
      const laneQuiet = laneVl.owner === faction && !laneVl.contested && !laneVl.attacked;
      let route;
      if (lane === 'citadel') {
        route = [{ x: 360, z: 14, objectiveId: 'vl5' }];
      } else if (lane === 'bypass') {
        route = u.x > 290
          ? [{ x: 278, z: -92 }, { x: 35, z: -192, objectiveId: 'vl2' }]
          : [{ x: 35, z: -192, objectiveId: 'vl2' }];
      } else if (lane === 'ravine') {
        route = u.mobility === 'wheeled'
          ? [{ x: 175, z: 24 }]
          : [{ x: 178, z: 54 }, { x: 135, z: 114, objectiveId: 'vl4' }];
      } else {
        route = u.x > 160
          ? [{ x: 155, z: 12 }, { x: 12, z: 6, objectiveId: 'vl3' }]
          : [{ x: 12, z: 6, objectiveId: 'vl3' }];
      }
      const goal = route.at(-1);
      const holdDist = laneQuiet ? 58 : 38;
      if (!u.waypoints.length && (distance(u, goal) <= holdDist || controlsObjective(state, laneVl, u))) continue;
      if (!next.screened && !screenRequested) {
        const smokeSpot = lane === 'bypass' ? { x: 256, z: -120 }
          : lane === 'ravine' ? { x: 210, z: 118 }
          : lane === 'citadel' ? { x: 324, z: 14 }
          : { x: 118, z: 12 };
        lgRequestSmoke(state, faction, allies, cmds, offmap, smokeSpot, flags);
        screenRequested = true;
      }
      cmds.push(...lgWaypointsOrder(faction, [u.id], route, 'ATTACK_MOVE', { aiTag: 'regroup_counterattack' }));
      busyIds.add(u.id);
    }
  }

  // Re-anchor any displaced garrison troops back into Citadel defense
  for (const u of myUnits) {
    if (busyIds.has(u.id) || u.isOfficer || u.isReserve || u.waypoints.length || u.garrisonBuildingId || u.order === 'DEFEND') continue;
    if (u.x > 280 && distance(u, vl5) > 24 && !controlsObjective(state, vl5, u) && u.moraleState === 'Stable') {
      defend(state, vl5, u, cmds);
    }
  }

  // Defender 82mm Mortar HE fire on spotted attacker concentrations
  lgFireMortarHe(state, faction, allies, enemies, cmds, offmap, flags);
  return cmds;
}

function planLaurelGateOrelia(state, allies, enemies, myUnits, t, offmap, busyIds, doctrine) {
  const faction = 'orelia';
  const cmds = [];
  const flags = { mortarUsed: false, offmapSmokeUsed: false, offmapHeUsed: false };
  const [vl1, vl2, vl3, vl4, vl5] = state.vls;

  // 1. Naive Frontal Charge doctrine (validation baseline: no smoke, no HE prep, no flanks)
  if (doctrine === 'frontal_charge') {
    for (const u of myUnits) {
      if (busyIds.has(u.id) || u.waypoints.length || u.moraleState === 'Pinned' || u.moraleState === 'Cowering') continue;
      // Secure the near-side bridgehead on the approach, then rejoin the
      // same unscreened push. No flanking maneuver or indirect support.
      if (u.variant === 'scout' && u.x < -135 && vl1.owner !== faction) {
        if (!controlsObjective(state, vl1, u)) {
          cmds.push(...lgWaypointsOrder(faction, [u.id], [vl1], 'ATTACK_MOVE', { objectiveId: vl1.id }));
        }
        continue;
      }
      const goal = vl3.owner !== faction ? vl3 : vl5;
      if (distance(u, goal) <= 28) continue;
      const route = u.x < -40
        ? [{ x: -28, z: 6 }, { x: 12, z: 6, objectiveId: 'vl3' }, { x: 155, z: 12 }, { x: 368, z: -14, objectiveId: 'vl5' }]
        : [{ x: goal.x, z: goal.z, objectiveId: goal.id }];
      cmds.push(...lgWaypointsOrder(faction, [u.id], route, 'ATTACK_MOVE'));
    }
    return cmds;
  }

  const smokeBreach = doctrine === 'smoke_breach';
  const consolidateGate = smokeBreach && state.timeSec < 420;

  // Get overwatch onto the ridge ahead of the counterattack. The ATGM
  // team takes the IFV to the reverse slope, then covers the approach on foot.
  // Fall back to the ordinary march if the opening pickup cannot complete.
  if (smokeBreach && state.timeSec < 40) {
    const team = myUnits.find(u => u.modelKey === 'atgm' && !busyIds.has(u.id));
    const car = myUnits.find(u => u.modelKey === 'ifv' && !busyIds.has(u.id) && u.x < -300 &&
      !u.passengerId && !u.waypoints.length);
    if (team && car && team.moraleState === 'Stable') {
      if (!boardingProblem(state, team, car)) {
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [car.id, team.id], orderType: 'RIDE', x: -50, z: -220 });
      } else if (!team.waypoints.length && distance(team, car) > 12) {
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [team.id], orderType: 'MOVE', x: car.x + 6, z: car.z });
      }
      busyIds.add(car.id);
      busyIds.add(team.id);
    }
  }

  // Officer rallies suppressed spearhead squads
  for (const officer of allies.filter((u) => u.isOfficer)) {
    const { targets, reason } = rallyInfo(state, officer);
    if (!reason && targets.some((u) => u !== officer && (u.suppression >= 34 || ['Pinned', 'Cowering'].includes(u.moraleState)))) {
      cmds.push({ cmd: 'RALLY', faction, unitIds: [officer.id] });
      break;
    }
  }

  // Tactical smoke-withdraw for crippled attacker armor or battered infantry
  for (const u of myUnits) {
    if (busyIds.has(u.id) || u.isOfficer || t.withdrawCooldown[u.id] > state.tick) continue;
    const crippled = u.isVehicle && u.hp < u.maxHp * 0.34 && (u.recentAttackerId || u.suppression >= 14);
    const pinnedOpen = !u.isVehicle && !u.garrisonBuildingId && u.moraleState === 'Pinned' && u.cover < 0.4;
    if (!crippled && !pinnedOpen) continue;
    const rally = { x: Math.max(-440, Math.round(u.x - 48)), z: Math.round(u.z) };
    if (!legalGround(state, u, rally)) continue;
    if (u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, u.x, u.z, 26)) {
      cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], x: u.x + 14, z: u.z });
    }
    cmds.push({
      cmd: 'ORDER_UNITS', faction, unitIds: [u.id],
      orderType: u.isVehicle ? 'REVERSE' : 'FALLBACK',
      x: rally.x, z: rally.z, aiTag: 'smoke_withdraw', aiReason: crippled ? 'damaged' : 'suppression'
    });
    busyIds.add(u.id);
  }
  for (const u of myUnits) {
    if (u.moraleState === 'Pinned' || u.moraleState === 'Cowering' || u.order === 'ASSAULT') busyIds.add(u.id);
  }

  // Smoke Screening Doctrine: blind AT gun + B1/B2 on center push, blind B4 on Y-Merge push!
  const gateAttacking = myUnits.some((u) => u.x > -240 && u.x < 120 && Math.abs(u.z) < 75);
  const bypassDescending = myUnits.some((u) => u.x > 60 && u.z < -60);
  if (smokeBreach) {
    if (gateAttacking && state.timeSec >= 60 && vl3.owner !== faction && offmap.smoke > 2) {
      // Mortar blinds 100mm AT gun / B2 (+56, +6) fast; off-map smoke blinds Overlook ATGM (-14, -44)!
      if (!lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 56, z: 6 }, flags)) {
        lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 10, z: -18 }, flags);
      }
      lgRequestSmoke(state, faction, allies, cmds, offmap, { x: -14, z: -44 }, flags);
    } else if (vl3.owner === faction && consolidateGate) {
      // Screen the gun lane while holding the Arch. Save the far screen for the advance.
      lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 145, z: 0 }, flags);
    } else if (vl3.owner === faction && myUnits.some((u) => u.x > -20 && u.x < 290 && Math.abs(u.z) < 75) && vl5.owner !== faction) {
      // Keep 100mm AT gun / B4 (+145, 0 / +282, +24) and Overlook ATGM (+24, -62) smoked during the Citadel push!
      if (!lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 145, z: 0 }, flags)) {
        lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 282, z: 24 }, flags);
      }
      lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 24, z: -62 }, flags);
    }
  }
  if ((doctrine === 'bypass_hook' || doctrine === 'double_envelopment') && bypassDescending && vl5.owner !== faction) {
    if (!lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 292, z: 22 }, flags)) {
      lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 282, z: -34 }, flags);
    }
  }

  // Screen the Overlook when the main column leaves staging. The smaller
  // northern wing of a split attack waits until closer to conserve smoke.
  const screenStart = doctrine === 'bypass_hook' ? -200 : -150;
  if (state.scoutVersion >= 2 && (doctrine === 'bypass_hook' || doctrine === 'double_envelopment') &&
      vl2.owner !== faction && !bypassDescending && myUnits.some(u => u.z < -155 && u.x > screenStart && u.x < 30)) {
    lgRequestSmoke(state, faction, allies, cmds, offmap, { x: 30, z: -169 }, flags);
  }

  // 82mm Mortar + Off-map HE bunker / AT-gun / trench suppression
  const knownFortTargets = [];
  if (smokeBreach) {
    if (vl3.owner !== faction) {
      if (offmap.he > 1) knownFortTargets.push({ x: 30, z: -169 });
      knownFortTargets.push({ x: 169, z: -10 }, { x: 12, z: -34 }, { x: 82, z: 44 });
    } else if (vl5.owner !== faction) knownFortTargets.push({ x: 169, z: -10 }, { x: 302, z: 46 }, { x: 368, z: -14 });
  } else {
    // Flanking columns can suppress the gun and mortar covering their descent.
    // Retain the original fire priorities when resuming older saves.
    if (vl2.owner !== faction) {
      knownFortTargets.push({ x: 30, z: -169 });
      if (state.battlefieldVersion >= 4) knownFortTargets.push({ x: 169, z: -10 });
    } else if (vl5.owner !== faction) {
      if (state.battlefieldVersion >= 4) knownFortTargets.push({ x: 169, z: -10 }, { x: 228, z: 38 });
      knownFortTargets.push({ x: 302, z: 46 }, { x: 368, z: -14 });
    } else knownFortTargets.push({ x: 169, z: -10 }, { x: 12, z: -34 });
  }
  lgFireMortarHe(state, faction, allies, enemies, cmds, offmap, flags, knownFortTargets);
  if (!flags.offmapHeUsed && offmap.he > 0 && offmap.heCooldown <= 0 && state.timeSec >= 16 && knownFortTargets.length) {
    const pt = knownFortTargets.find((p) =>
      !hasPendingHeNear(state, p.x, p.z, 30) && !unsafeHe(state,faction,p) && !allies.some((a) => dist2D(a.x, a.z, p.x, p.z) < 28)
    );
    if (pt) {
      cmds.push({ cmd: 'CALL_OFFMAP', faction, strikeKind: 'he', x: pt.x, z: pt.z });
      flags.offmapHeUsed = true;
    }
  }

  // Send the mortar straight to its supporting lane. A detour via the town
  // left the flanking force without indirect fire during the counterattack.
  const mortar = allies.find((u) => u.crewWeapon === 'mortar' && !u.abandoned);
  if (mortar && !flags.mortarUsed && !mortar.waypoints.length && !mortar.fireOrder) {
    if (smokeBreach && mortar.x < -250) {
      cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [mortar.id], orderType: 'MOVE', x: -215, z: 10 });
    } else if (vl3.owner === faction && !consolidateGate && mortar.x < -40) {
      cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [mortar.id], orderType: 'MOVE', x: 8, z: 10 });
    } else if (!smokeBreach && mortar.x < -250) {
      cmds.push(...lgWaypointsOrder(faction, [mortar.id], [
        { x: -385, z: -120 }, { x: -340, z: -225 }, { x: -200, z: -242 }, { x: -22, z: -209 }
      ], 'MOVE'));
    }
  }

  // Engineer repair priority
  const eng = myUnits.find((u) => u.variant === 'engineer' && u.repairParts > 0 && !busyIds.has(u.id));
  if (eng) {
    const hurt = myUnits.find((v) => v.isVehicle && v.hp < v.maxHp * 0.8 && v.speed < 0.2 && !v.waypoints.length && distance(eng, v) <= 130);
    if (hurt) {
      if (!eng.waypoints.length && distance(eng, hurt) > 12) {
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [eng.id], orderType: 'MOVE', x: hurt.x - 7, z: hurt.z });
      }
      busyIds.add(eng.id);
    }
  }

  const breaches = myUnits.filter((u) => u.modelKey === 'breach');
  const bypassRouteToStaging = [
    { x: -385, z: -120 }, { x: -340, z: -225 }, { x: -195, z: -242 }
  ];
  const bypassRouteToVl2 = [
    { x: -385, z: -120 }, { x: -340, z: -225 }, { x: -200, z: -242 },
    { x: -35, z: -214 }, { x: 35, z: -192, objectiveId: 'vl2' }
  ];
  // Approach Visitor Lodge from the NORTH flank (+332, -26) to stay clear of B4's southwest embrasure!
  const bypassRouteToVl5 = [
    { x: 155, z: -166 }, { x: 255, z: -124 }, { x: 278, z: -92 },
    { x: 288, z: -36 }, { x: 332, z: -26 }, { x: 368, z: -14, objectiveId: 'vl5' }
  ];
  const ravineRouteToVl4 = [
    { x: -215, z: 216 }, { x: -110, z: 212 }, { x: 20, z: 214 },
    { x: 135, z: 208 }, { x: 118, z: 104, objectiveId: 'vl4' }
  ];

  function wingOf(u) {
    if (u.variant === 'scout') return 'ravine';
    // Secure the bridgehead with the fast scout car before it rejoins the ridge column.
    if (doctrine === 'bypass_hook') return u.typeId === 'otf_recon' ? 'anvil' : 'bypass';
    if (u.typeId === 'otf_rifle') {
      // Reinforce the ridge with the near-bank squad. The squad already
      // across the river and the scouts can secure the East Shoulder.
      if (smokeBreach && (u.z < 0 || (u.x < -235 && u.z < riverCenterZ(u.x)))) return 'bypass';
      return 'ravine';
    }
    if (smokeBreach) {
      return u.modelKey === 'btr' || u.modelKey === 'ifv' || u.modelKey === 'atgm' ? 'bypass' : 'center';
    }
    return u.typeId === 'otf_recon' ? 'anvil' : 'bypass';
  }

  // Opportunistic bunker-busting: Breach teams pop smoke & ASSAULT spotted bunkers; stationary MBT shells nearby bunkers cleanly!
  for (const u of myUnits) {
    if (busyIds.has(u.id)) continue;
    // The ravine wing has no dedicated breach section. Let its rifle teams
    // storm a spotted strongpoint from the back slope once they close in.
    const ravineRifles = doctrine === 'double_envelopment' && u.typeId === 'otf_rifle' &&
      u.z > vl4.z + vl4.radius / 2 && distance(u, vl4) < 91;
    if ((u.modelKey === 'breach' || ravineRifles) && u.moraleState === 'Stable' && u.order !== 'ASSAULT') {
      const targetBldg = state.buildings.find((b) =>
        (b.kind === 'bunker' || b.kind === 'lodge' || b.id === 'town_river_inn') &&
        b.state !== 'rubbled' && distance(u, b) <= 135 &&
        enemies.some((e) => e.garrisonBuildingId === b.id) &&
        !(u.z < -150 && b.z > -100)
      );
      if (targetBldg) {
        if (u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, targetBldg.x, targetBldg.z, 26) && distance(u, targetBldg) < 95) {
          cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], x: Math.round((u.x + targetBldg.x) / 2), z: Math.round((u.z + targetBldg.z) / 2) });
        }
        // Screen an assault already in progress, but leave the two places
        // inside to the committed pair and keep moving toward the Arch.
        if (smokeBreach && myUnits.filter(a => a !== u && (a.garrisonBuildingId === targetBldg.id ||
            a.waypoints.some(w => w.buildingId === targetBldg.id))).length >= 2) continue;
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ASSAULT', buildingId: targetBldg.id, x: targetBldg.x, z: targetBldg.z });
        busyIds.add(u.id);
        continue;
      }
    }
    if (u.modelKey === 'tank' && u.ammo > 4 && !u.fireOrder && !u.waypoints.length && u.moraleState === 'Stable' && (state.tick % 175 < 35)) {
      const bTarget = state.buildings.find((b) =>
        (b.kind === 'bunker' || b.kind === 'lodge') && b.state !== 'rubbled' &&
        enemies.some((e) => e.garrisonBuildingId === b.id) &&
        distance(u, b) <= 210 && !fireSolution(state, u, { x: b.x, z: b.z }, 'FIRE').reason
      );
      if (bTarget) {
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'FIRE', x: bTarget.x, z: bTarget.z });
        busyIds.add(u.id);
      }
    }
  }

  // Crisp synchronization so fast recon/BTR strike Overlook & Y-Merge TOGETHER with MBT/IFV/Breach!
  const bypassUnits = myUnits.filter((u) => !u.isOfficer && u.modelKey !== 'atgm' && wingOf(u) === 'bypass');
  const bypassStagedCount = bypassUnits.filter((u) => u.z < -175 && u.x > -260).length;
  // Let the relief squad march immediately. Release the fast cars when the
  // tank closes on the smoked Arch, with a timeout if the tank is stopped.
  const bypassReadyToStrike = smokeBreach
    ? state.timeSec >= 110 || myUnits.some(u => u.modelKey === 'tank' && u.x > -90)
    : state.timeSec >= 130 || bypassStagedCount >= Math.min(4, bypassUnits.length);
  // Wait for an infantry screen before pushing armor off the ridge.
  // If the foot column is lost or pinned, release the surviving vehicles.
  const awaitEscort = !smokeBreach && state.timeSec < 360 && bypassUnits.some(a => !a.isVehicle) &&
    !bypassUnits.some(a => !a.isVehicle && a.x > 50 && a.z < -120);
  const bypassAtOverlook = bypassUnits.filter((u) => u.x > -40 && u.z < -140).length;
  const bypassReadyToExploit = vl2.owner === faction && (state.timeSec >= 110 || bypassAtOverlook >= Math.min(3, bypassUnits.length));

  const smokeActiveGate = hasActiveSmokeNear(state, 56, 6, 54) || hasActiveSmokeNear(state, -14, -44, 54) || hasActiveSmokeNear(state, 10, -18, 54);

  for (const u of myUnits) {
    if (busyIds.has(u.id)) continue;
    const wing = wingOf(u);
    if (wing === 'center' && u.waypoints.length && u.x > -100 && u.x < 245 && u.smokeCharges > 0 && u.smokeCooldown <= 0 &&
        !hasActiveSmokeNear(state, u.x + 34, 6, 35) && !cmds.some(c => c.cmd === 'POP_UNIT_SMOKE')) {
      cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], x: u.x + 34, z: 6 });
    }
    if (u.waypoints.length) continue;

    // Officer follows its main effort along dry roads (NEVER cuts across the Highline cliff!)
    if (u.isOfficer) {
      if (doctrine === 'bypass_hook' || doctrine === 'double_envelopment') {
        const goal = vl2.owner !== faction ? { x: -35, z: -214 } : vl5.owner !== faction ? { x: 288, z: -32 } : { x: 155, z: 12 };
        if (distance(u, goal) > 38) {
          const pts = u.z > -160 && u.x < -120 ? [...bypassRouteToStaging, goal] : [goal];
          cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        }
      } else {
        const goal = consolidateGate || vl3.owner !== faction ? { x: -65, z: 6 } : vl5.owner !== faction ? { x: 250, z: 14 } : { x: 340, z: 14 };
        if (distance(u, goal) > 38) {
          cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE', x: goal.x, z: goal.z });
        }
      }
      continue;
    }

    // Overwatch the reserve approach from the Highline lip.
    if (u.modelKey === 'atgm' && u.atgmAmmo > 0 && state.timeSec < 620) {
      // The divided column needs overwatch on the descent once the ridge
      // is secure. Keep the launcher at the lip on a concentrated attack.
      const dest = vl2.owner !== faction ? { x: -45, z: -214 }
        : doctrine === 'double_envelopment' && bypassDescending ? bypassRouteToVl5[0]
        : { x: 30, z: -169 };
      if (distance(u, dest) > 30) {
        const pts = u.z > -150 && u.x < -120 ? [...bypassRouteToStaging, dest] : [dest];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
      }
      continue;
    }

    // North Bypass Hook Wing
    if (wing === 'bypass') {
      if (vl2.owner !== faction) {
        if (distance(u, vl2) <= 26 || (smokeBreach && controlsObjective(state, vl2, u))) continue;
        if (!bypassReadyToStrike && u.x < -120 && (!smokeBreach || u.isVehicle)) {
          if (distance(u, { x: -195, z: -242 }) > 30) {
            const pts = u.z > -160 ? bypassRouteToStaging : [{ x: -195, z: -242 }];
            cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
          }
          continue;
        }
        const pts = u.z > -160 && u.x < -120 ? bypassRouteToVl2
          : u.x < -120 ? bypassRouteToVl2.slice(2)
          : u.x < -25 ? bypassRouteToVl2.slice(3)
          : [{ x: 35, z: -192, objectiveId: 'vl2' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (!bypassReadyToExploit && distance(u, { x: 35, z: -192 }) > 40) {
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE', x: 35, z: -192 });
        continue;
      }
      if (!bypassReadyToExploit) continue;

      if (consolidateGate) continue;
      if (vl5.owner !== faction) {
        if (awaitEscort && u.isVehicle && u.x < 100) continue;
        if (distance(u, vl5) <= 26 || controlsObjective(state, vl5, u)) continue;
        if (u.x > 210 && u.z < -55 && u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, 294, 18, 34)) {
          cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], x: 294, z: 18 });
        }
        const pts = u.x < 140 && u.z < -120 ? bypassRouteToVl5
          : u.x < 245 && u.z < -105 ? bypassRouteToVl5.slice(1)
          : u.z < -40 ? bypassRouteToVl5.slice(2)
          : [{ x: 368, z: -14, objectiveId: 'vl5' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (vl3.owner !== faction) {
        if (controlsObjective(state, vl3, u)) continue;
        const pts = u.x > 170
          ? [{ x: 292, z: 14 }, { x: 155, z: 12 }, { x: 44, z: 6 }, { x: 12, z: 6, objectiveId: 'vl3' }]
          : [{ x: 12, z: 6, objectiveId: 'vl3' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (u.order !== 'DEFEND' && distance(u, vl5) > 28) defend(state, vl5, u, cmds);
      continue;
    }

    // Riverfront Anvil Wing (both flanking plans): Kite Recon claims VL-1 (forcing Severia Chapter 1 smoke withdrawal
    // & denying ticket bleed), then swings up the North Bypass to reinforce the decisive assault on VL-5 Citadel!
    if (wing === 'anvil') {
      if (vl1.owner !== faction && state.timeSec < 65) {
        if (distance(u, vl1) > 22 && !controlsObjective(state, vl1, u)) {
          cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE', x: -185, z: 58, objectiveId: 'vl1' });
        }
        continue;
      }
      if (vl2.owner !== faction) {
        if (distance(u, vl2) <= 26) continue;
        const pts = u.z > -160 && u.x < -120 ? bypassRouteToVl2
          : u.x < -120 ? bypassRouteToVl2.slice(2)
          : [{ x: 35, z: -192, objectiveId: 'vl2' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (vl5.owner !== faction) {
        if (distance(u, vl5) <= 26 || controlsObjective(state, vl5, u)) continue;
        const pts = u.z > -140 && u.x < 100 ? [...bypassRouteToVl2, ...bypassRouteToVl5]
          : u.x < 140 && u.z < -120 ? bypassRouteToVl5
          : u.x < 245 && u.z < -105 ? bypassRouteToVl5.slice(1)
          : u.z < -40 ? bypassRouteToVl5.slice(2)
          : [{ x: 368, z: -14, objectiveId: 'vl5' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (vl3.owner !== faction) {
        if (!controlsObjective(state, vl3, u)) {
          const pts = u.x > 170
            ? [{ x: 292, z: 14 }, { x: 155, z: 12 }, { x: 44, z: 6 }, { x: 12, z: 6, objectiveId: 'vl3' }]
            : [{ x: 12, z: 6, objectiveId: 'vl3' }];
          cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        }
        continue;
      }
      if (u.order !== 'DEFEND' && distance(u, vl5) > 28) defend(state, vl5, u, cmds);
      continue;
    }

    // South Mynatt Ravine Wing: claims VL-1 Riverfront (bypass_hook) or drives straight down Mynatt Ravine -> VL-4 -> VL-5!
    if (wing === 'ravine') {
      const claimVl1 = vl1.owner !== faction && state.timeSec < 65 && doctrine === 'bypass_hook' && u.variant === 'scout';
      if (claimVl1) {
        if (distance(u, vl1) > 24) {
          cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE', x: -185, z: 58, objectiveId: 'vl1' });
        }
        continue;
      }
      if (vl4.owner !== faction) {
        if (distance(u, vl4) <= 24 || controlsObjective(state, vl4, u)) continue;
        // Stay on the town bridge. A direct path from the north bank can
        // route all the way to the ford, leaving the southern wing split.
        const pts = u.x < -235 && u.z < riverCenterZ(u.x)
          ? [{ x: -368, z: 178 }, { x: -365, z: 196 }, { x: -361, z: 214 }, { x: -295, z: 212 }, ...ravineRouteToVl4]
          : u.x < -235 && u.z < 190 ? [{ x: -295, z: 212 }, ...ravineRouteToVl4]
          : u.x < -160 ? ravineRouteToVl4
          : u.x < 10 ? ravineRouteToVl4.slice(2)
          : [{ x: 118, z: 104, objectiveId: 'vl4' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (consolidateGate) continue;
      if (vl5.owner !== faction) {
        if (distance(u, vl5) <= 26 || controlsObjective(state, vl5, u)) continue;
        const pts = u.x < 210
          ? [{ x: 222, z: 176 }, { x: 285, z: 115 }, { x: 348, z: 57 }, { x: 368, z: -14, objectiveId: 'vl5' }]
          : [{ x: 348, z: 57 }, { x: 368, z: -14, objectiveId: 'vl5' }];
        cmds.push(...lgWaypointsOrder(faction, [u.id], pts, 'ATTACK_MOVE'));
        continue;
      }
      if (vl3.owner !== faction) {
        if (controlsObjective(state, vl3, u)) continue;
        cmds.push(...lgWaypointsOrder(faction, [u.id], [{ x: 12, z: 6, objectiveId: 'vl3' }], 'ATTACK_MOVE'));
        continue;
      }
      if (u.order !== 'DEFEND' && distance(u, vl4) > 28) defend(state, vl4, u, cmds);
      continue;
    }

    // Center Wing (smoke_breach: clear VL-1 -> synchronized smoked breach of VL-3 -> VL-5)
    if (vl1.owner !== faction && state.timeSec < 55 && u === breaches[0]) {
      if (distance(u, vl1) > 22 && !controlsObjective(state, vl1, u)) {
        cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE', x: -185, z: 58, objectiveId: 'vl1' });
      }
      continue;
    }
    if (vl3.owner !== faction) {
      if (distance(u, vl3) <= 22 || controlsObjective(state, vl3, u)) continue;
      // Stage armor west of the exposed approach until the first screen, with a timeout if support is exhausted.
      const holdArmor = u.isVehicle && (state.timeSec < 65 || (state.timeSec < 80 && !smokeActiveGate));
      if ((holdArmor || (state.timeSec < 24 && !smokeActiveGate)) && u.x < -115) {
        const stagPt = { x: u.isVehicle ? -226 : -135, z: u.isVehicle ? 10 : -16 };
        if (distance(u, stagPt) > 24) {
          cmds.push({ cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE', x: stagPt.x, z: stagPt.z });
        }
        continue;
      }
      if (u.x > -115 && u.x < 50 && u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, Math.min(72, u.x + 36), 4, 30)) {
        cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], x: Math.min(72, u.x + 36), z: 4 });
      }
      const route = u.modelKey === 'breach' && u.x < -20
        ? [{ x: -34, z: -18 }, { x: 12, z: -24 }, { x: 12, z: 6, objectiveId: 'vl3' }]
        : u.x < -45
        ? [{ x: -28, z: 6 }, { x: 12, z: 6, objectiveId: 'vl3' }]
        : [{ x: 12, z: 6, objectiveId: 'vl3' }];
      cmds.push(...lgWaypointsOrder(faction, [u.id], route, 'ATTACK_MOVE'));
      continue;
    }
    if (vl5.owner !== faction) {
      if (consolidateGate) {
        if (distance(u, vl3) > 40 && !controlsObjective(state, vl3, u)) defend(state, vl3, u, cmds);
        continue;
      }
      if (distance(u, vl5) <= 22 || controlsObjective(state, vl5, u)) continue;
      if (u.x > 60 && u.x < 270 && u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state, u.x + 35, 6, 30)) {
        cmds.push({ cmd: 'POP_UNIT_SMOKE', faction, unitIds: [u.id], x: Math.min(300, u.x + 35), z: 6 });
      }
      const route = u.x < 65
        ? [{ x: 44, z: 6 }, { x: 155, z: 12 }, { x: 292, z: 14 }, { x: 368, z: -14, objectiveId: 'vl5' }]
        : u.x < 260
        ? [{ x: 292, z: 14 }, { x: 368, z: -14, objectiveId: 'vl5' }]
        : [{ x: 368, z: -14, objectiveId: 'vl5' }];
      cmds.push(...lgWaypointsOrder(faction, [u.id], route, 'ATTACK_MOVE'));
      continue;
    }
    if (u.order !== 'DEFEND' && distance(u, vl5) > 28) defend(state, vl5, u, cmds);
  }

  return cmds;
}

// Quantize before execution so the recorded and live orders are identical.
export function computeAiCommands(state, faction, opts = null) {
  const orders = planCommands(state, faction, opts);
  for (const order of orders) {
    if (Number.isFinite(order.x)) order.x = Math.round(order.x) || 0;
    if (Number.isFinite(order.z)) order.z = Math.round(order.z) || 0;
    if (Number.isFinite(order.facingYaw)) order.facingYaw = Math.round(order.facingYaw * 1000) / 1000 || 0;
  }
  return orders;
}

// Convert a local contact into one paired entry order. The same simulation
// that handles a player's X order picks the covering shooter each tick.
function stormNearbyGarrison(state, faction, troops, contacts, busy) {
  for (const foe of contacts) {
    if (!foe.garrisonBuildingId) continue;
    const b = garrisonSite(state,foe.garrisonBuildingId);
    if (!b?.garrisonable || b.state === 'rubbled' || hasPendingHeNear(state,b.x,b.z) ||
        troops.some(u => u.waypoints.some(w => w.buildingId === b.id))) continue;
    const close = troops.filter(u => !busy.has(u.id) && !u.isVehicle && !u.isOfficer &&
      !u.garrisonBuildingId && u.guardYaw == null && !u.holdFire && !u.fireOrder && !u.targetUnitId &&
      !u.stunnedTicks && u.moraleState === 'Stable' && u.ammo && u.aliveCount >= 2 &&
      ['IDLE','MOVE','ATTACK_MOVE'].includes(u.order) && distance(u,b) <= 68 &&
      (!u.waypoints.length || distance(u.waypoints.at(-1),b) < 70) && canEngage(state,u,foe))
      .sort((a,b2) => distance(a,b)-distance(b2,b));
    const lead = close.find(u => u.modelKey === 'infantry' || u.modelKey === 'breach' || u.variant === 'scout');
    if (!lead || distance(lead,b) > 48) continue;
    const covers = close.filter(u => u !== lead && distance(u,lead) < 42);
    const support = covers.find(u => u.crewWeapon === 'mg') || covers[0];
    if (!support) continue;
    const unitIds = [lead.id, support.id];
    for (const id of unitIds) busy.add(id);
    return [{cmd:'ORDER_UNITS', faction, unitIds, orderType:'ASSAULT', buildingId:b.id, x:b.x, z:b.z}];
  }
  return [];
}

// Exploit a gun exposing its flank only with a second team already in
// position. Use the same approach and covering-fire orders as a player.
function flankCrew(ctx) {
  const {state, faction, enemies, troops, busy, cmds} = ctx;
  for (const gun of enemies) {
    if (!gun.crewWeapon || gun.garrisonBuildingId || gun.abandoned || gun.speed > .5 ||
        enemies.some(e=>e!==gun && distance(e,gun)<32) ||
        state.pendingStrikes.some(s=>s.shellsLeft!==0 && s.faction===faction && s.strikeKind==='he' && distance(s,gun)<32) ||
        state.projectiles.some(p=>p.faction===faction && p.kind==='mortar' && !p.smoke &&
          Math.hypot(p.aimX-gun.x,p.aimZ-gun.z)<24)) continue;
    const yaw=gun.weaponYaw ?? gun.hullYaw;
    const pair=troops.filter(u=>!busy.has(u.id) && !u.isVehicle && !u.isOfficer && !u.holdFire &&
      !u.fireOrder && u.guardYaw==null && !u.targetUnitId && !u.garrisonBuildingId &&
      !u.waypoints.length && u.moraleState==='Stable' && u.aliveCount>=2 &&
      !cmds.some(c=>c.unitIds?.includes(u.id)) && canEngage(state,u,gun) &&
      distance(u,gun)<=60 && (u.crewWeapon==='mg' || (u.grenades && distance(u,gun)>18 &&
        distance(u,gun)<=32 && (u.x-gun.x)*Math.sin(yaw)+(u.z-gun.z)*Math.cos(yaw)<0)));
    if (pair.length<2) continue;
    const plan=contactAssaultPlan(state,faction,pair,gun);
    const cover=plan?.cover.find(u=>u.crewWeapon==='mg') || plan?.cover[0];
    if (!cover) continue;
    const aim={cmd:'ORDER_UNITS', faction, targetUnitId:gun.id, x:gun.x, z:gun.z};
    cmds.push({...aim,unitIds:[plan.lead.id],orderType:'ASSAULT',closeContact:true},
      {...aim,unitIds:[cover.id],orderType:'FIRE'});
    busy.add(plan.lead.id);
    busy.add(cover.id);
    return;
  }
}

function planCommands(state, faction, opts = null) {
  if (!state || state.done || state.phase !== 'battle') return [];
  if (faction !== 'orelia' && faction !== 'severia') return [];

  // Stagger AI planning cadence (tick 1 opening orders, then every 35 ticks ~ 1.15s)
  const tickOffset = faction === 'orelia' ? 5 : 22;
  if (state.tick !== 1 && (state.tick + tickOffset) % 35 !== 0) {
    return [];
  }

  // Preserve authored opening orders (transport pickup, first screens and
  // Gate contact). Later decisions use every third normal planning slot.
  // The simulation still advances every tick, including individual fire.
  const slow = faction==='severia' && state.campaign?.slowOrders && state.tick>=25*SIM_TICK_RATE;
  if (slow && (state.tick+tickOffset)%105!==0) return [];

  if ((isOrchard && state.timeSec < 12) || (state.convoy && faction !== 'severia')) return [];
  // Give all planners (including objective placement and screening) the
  // same contact picture. Never read a hidden unit's position or orders.
  const reports = state.campaign?.chapter===2 && faction==='severia' ? lastReports(state,SIM_TICK_RATE) : null;
  state = {...state, units:state.units.filter(u => u.faction === faction || isSpottedToFaction(u,faction))};
  if ((isLaurelGate || state.campaign) && faction === 'severia') state.pendingStrikes = state.pendingStrikes.filter(s => s.faction === faction);
  const allies = state.units.filter(u => u.faction === faction && u.alive && !u.carrierId);
  const spottedEnemies = state.units.filter(u => u.faction !== faction && u.alive && !u.carrierId);
  const myUnits = allies.filter(u => u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun');
  const {tactics:t, offmap} = state.factions[faction];
  const isSouth = faction === 'orelia';
  const busyIds = new Set(myUnits.filter(u => u.escortId || u.order === 'ASSAULT' || u.boardTargetId || u.pickupTeamId || u.autoDeploy || u.immobilized || u.waypoints[0]?.vehicleId ||
    t.withdrawing[u.id] || ['Routed','Panicked'].includes(u.moraleState)).map(u => u.id));
  const profile = faction==='severia' ? enemyCommander(state.campaign?.chapter) : undefined;
  const commander = profile && slow ? {...profile, counterCooldown:profile.counterCooldown*1.5,
    shiftCooldown:profile.shiftCooldown*1.5} : profile;
  const cmds = [];
  if (commander && (!isOrchard || state.timeSec>=20)) {
    campaignFallback({state, troops:myUnits, enemies:spottedEnemies, busy:busyIds, cmds, commander,
      legal:legalGround, smokeNear:hasActiveSmokeNear});
  }
  if (opts?.doctrine !== 'frontal_charge' && (!isOrchard || state.timeSec>=42))
    cmds.push(...stormNearbyGarrison(state, faction, myUnits, spottedEnemies, busyIds));
  // An idle engineer that reaches a damaged main tank stays with it.
  // Leave the opening, convoy assignments and ordered assaults alone.
  if (state.escortVersion>=2 && !state.convoy && state.timeSec>40) {
    const team=myUnits.find(u=>u.variant==='engineer' && !busyIds.has(u.id) && u.order==='IDLE' &&
      !u.waypoints.length && !u.garrisonBuildingId && !u.holdFire && !u.fireOrder && u.moraleState==='Stable');
    const car=team && myUnits.find(v=>v.modelKey==='tank' && (v.immobilized || v.hp<v.maxHp*.85) &&
      distance(team,v)<=24 && !myUnits.some(u=>u.escortId===v.id));
    if (car) {
      busyIds.add(team.id);
      cmds.push({cmd:'ESCORT',faction,unitIds:[team.id],vehicleId:car.id});
    }
  }
  if (state.campaign?.chapter === 4 && faction === 'severia') {
    return cmds.concat(gateCounterattack(state,myUnits,busyIds,spottedEnemies));
  }
  if (isLaurelGate) {
    const strategic = faction === 'severia'
      ? planLaurelGateSeveria(state, allies, spottedEnemies, myUnits, t, offmap, busyIds)
      : planLaurelGateOrelia(state, allies, spottedEnemies, myUnits, t, offmap, busyIds, opts?.doctrine || 'double_envelopment');
    return cmds.concat(strategic);
  }
  const ctx = {state, faction, allies, troops:myUnits, enemies:spottedEnemies, t, cmds, offmap, commander, reports,
    contacts:contactSearch(spottedEnemies),
    busy:busyIds, home:isSouth ? 1 : -1, retreating:new Set()};
  if (myUnits.length && (!isOrchard || state.timeSec >= 20)) breakContact(ctx);
  for (const u of myUnits) {
    if (u.moraleState === 'Pinned' || u.moraleState === 'Cowering') busyIds.add(u.id);
  }

  // The patrol leaves first. Stage the main column's infantry while the
  // scouts move out, so loaded carriers can depart on the next signal.
  // With a second team going west, commit the scout car to the far
  // eastern objective. Otherwise keep it available for the main span.
  const reinforceFord = ctx.reinforceFord = (state.seed & 1) === 0;
  const columnTick=14*SIM_TICK_RATE;
  const assembling = state.tick>=3*SIM_TICK_RATE && state.tick<3*SIM_TICK_RATE+35;
  if (!isOrchard && !state.convoy && (state.tick===1 || assembling || (state.tick>=columnTick && state.tick<columnTick+35))) {
    const near=state.vls.filter(v=>v.z*(faction==='orelia'?1:-1)>0);
    for (const car of myUnits) {
      if (!car.seats || busyIds.has(car.id) || (car.variant==='cavalry') !== (state.tick===1)) continue;
      if (assembling && car.passengerId) continue;
      const team = car.passengerId ? state.units.find(t => t.id === car.passengerId) :
        myUnits.filter(t=>!t.isOfficer && !busyIds.has(t.id) && (!assembling || t.variant !== 'scout') &&
          !boardingProblem(state,t,car)).sort((a,b)=>b.aliveCount-a.aliveCount)[0];
      const goal=car.variant==='cavalry' ? state.vls[5] :
        near.filter(v=>distance(v,car)>40).sort((a,b)=>distance(a,car)-distance(b,car))[0];
      if (!team || !goal) continue;
      busyIds.add(car.id);
      busyIds.add(team.id);
      if (assembling) {
        cmds.push({cmd:'BOARD', faction, teamId:team.id, vehicleId:car.id, unitIds:[team.id,car.id]});
        continue;
      }
      // Scouts finish the ford crossing on foot. Wheeled vehicles need a
      // dry ramp position and cannot route directly onto the ford flag.
      // If the near-bank objective already has a team inbound, deliver
      // the assault squad to the bridge approach instead of doubling up.
      const covered = !isOnFord(goal.x,goal.z) && allies.some(a => a !== team && !a.isVehicle &&
        distance(a.waypoints.at(-1) || a, goal) <= goal.radius);
      const x = covered ? 12 : goal.x;
      // A supported assault unloads close to the water. A screening patrol
      // uses the second line behind the bank, clear of the return lane.
      const fordDrop = ctx.home * (reinforceFord ? 64 : 72);
      const z = covered ? ctx.home*66 : isOnFord(goal.x,goal.z) ? fordDrop : goal.z;
      cmds.push({cmd:'ORDER_UNITS',faction,unitIds:car.passengerId ? [car.id] : [car.id,team.id],orderType:'RIDE',x,z});
    }
  }
  for (const tank of spottedEnemies) {
    if (state.convoy || !tank.isVehicle || tank.speed>.7 ||
        myUnits.some(u=>u.waypoints[0]?.vehicleId===tank.id) || screenedVehicle(state,tank,faction)) continue;
    const team=myUnits.find(u=>!busyIds.has(u.id) && canAssaultVehicle(u) && !u.isOfficer &&
      !u.garrisonBuildingId && !u.holdFire && u.moraleState==='Stable' &&
      dist2D(u.x,u.z,tank.x,tank.z)<=9 && hasClearShot(state,u,tank));
    if (!team) continue;
    busyIds.add(team.id);
    cmds.push({cmd:'ORDER_UNITS',faction,unitIds:[team.id],orderType:'ASSAULT',
      targetUnitId:tank.id,x:tank.x,z:tank.z});
  }

  if (myUnits.length && (!isOrchard || state.timeSec >= 42)) reassess(ctx);
  if (state.convoy) {
    // Screen a reserve hit in its assembly area. Keep it available for
    // the road call instead of committing to a long-range duel.
    for (const u of myUnits) {
      if (heavy(u) && !u.responseRoute && u.recentAttackerId && !busyIds.has(u.id) &&
          u.smokeCharges > 0 && u.smokeCooldown <= 0 && !hasActiveSmokeNear(state,u.x,u.z,30)) {
        cmds.push({cmd:'POP_UNIT_SMOKE', faction, unitIds:[u.id]});
      }
    }
    for (const order of ambushOrders(state,faction)) {
      const id = order.unitIds[0];
      // A deliberate change of road supersedes the one-shot relief route.
      if (!busyIds.has(id) && !t.sectorAssignments[id]) cmds.push(order);
    }
    return cmds;
  }
  const mission = !ctx.crewBusy && planCrewMission(state, faction, allies, spottedEnemies);
  if (mission) cmds.push(mission);
  if (!myUnits.length) return cmds;
  for (const u of myUnits) {
    const assignment = t.sectorAssignments[u.id];
    if (assignment && state.tick - assignment.sinceTick < 14 * SIM_TICK_RATE) busyIds.add(u.id);
    // Losing sight of the attacker during fallback is not an all-clear.
    // Depleted teams wait for a coordinated counterattack or local defense.
    if (t.ralliedIds.includes(u.id) && (u.isVehicle ? u.hp < u.maxHp * .4 :
        u.aliveCount <= Math.ceil(u.maxCount / 2)))
      busyIds.add(u.id);
    if (u.garrisonBuildingId && state.vls.some(v => v.owner === faction && controlsObjective(state,v,u)))
      busyIds.add(u.id);
  }

  if (!ctx.crewBusy && state.timeSec >= 45 && !cmds.some(c=>c.orderType==='FIRE')) flankCrew(ctx);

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
      if (state.tick < delay * SIM_TICK_RATE) continue;
      if (commander && u.isVehicle && coverJunction(ctx,u,goal)) continue;
      defend(state,goal,u,cmds);
    }
    return cmds;
  }

  // On a quiet, tied front the last squads can all be guarding flags.
  // Release one rested team, keeping a rear guard. Consider only visible
  // threats and public flag status when choosing the shortest opening.
  const other = isSouth ? 'severia' : 'orelia';
  if (state.timeSec >= 300 && state.scores.orelia === state.scores.severia &&
      state.factions[faction].tickets < state.factions[other].tickets &&
      !cmds.some(c => c.cmd === 'ORDER_UNITS') &&
      myUnits.length >= 2 && !state.vls.some(v => v.attacked || v.contested) &&
      myUnits.every(a => !a.waypoints.length && state.tick - a.lastCombatTick >= 35 * SIM_TICK_RATE)) {
    let best = Infinity, team, goal;
    for (const a of myUnits) {
      if ((commander && busyIds.has(a.id)) || a.order !== 'IDLE' || a.isOfficer || !a.ammo || a.immobilized || a.pickupTeamId ||
          a.boardTargetId || a.passengerId || a.fireOrder || a.moraleState !== 'Stable') continue;
      for (const v of state.vls) {
        if (v.owner === faction || controlsObjective(state,v,a) ||
            spottedEnemies.some(e => distance(e,v) < v.radius + 10)) continue;
        const cost = distance(a,v);
        if (cost < best) { best = cost; team = a; goal = v; }
      }
    }
    if (team) {
      defend(state,goal,team,cmds);
      busyIds.add(team.id);
    }
  }

  const forwardFacing = isSouth ? Math.PI : 0;

  // 1. Off-Map Smoke Doctrine: blind the Central Bridge killzone before pushing armor & assault squads across!
  const spearheadNearBridge = myUnits.some(
    (u) =>
      (u.modelKey === 'tank' || u.modelKey === 'btr' || u.modelKey === 'infantry' || u.modelKey === 'breach') &&
      Math.abs(u.x) < 65 &&
      Math.abs(u.z) < 155
  );
  if (
    !ctx.crewBusy && !ctx.smokeCalled && offmap.smoke > 0 &&
    offmap.smokeCooldown <= 0 &&
    spearheadNearBridge
  ) {
    // Once the span is secured, carry the screen forward to the far
    // ramp. Smoke behind the column only blinds its supporting guns.
    const smokeTargetZ = -ctx.home * (state.vls[0].owner === faction ? 62 : 32);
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
      if (foe.speed > 4.8 || cmds.some(c=>c.closeContact && c.targetUnitId===foe.id)) continue; // Prefer stationary/slow targets for 3.5-4s mortar flight time
      if (hasPendingHeNear(state, foe.x, foe.z, 35)) continue;

      // Avoid friendly fire within 26m
      const friendlyClose = myUnits.some((ally) => dist2D(ally.x, ally.z, foe.x, foe.z) < 26);
      if (friendlyClose || unsafeHe(state,faction,foe)) continue;

      let val = foe.garrisonBuildingId ? 95 : foe.modelKey === 'atgm' ? 85 : foe.isVehicle ? 40 : 62;
      // Bonus for clustered enemy troops
      val += 32 * ctx.contacts.cluster(foe, i);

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

  // The opening detail expires after a reassignment. Keep the same wing
  // identity even if the original team has been lost.
  const wing = state.units.find(u => u.faction === faction && u.modelKey === 'infantry' &&
    u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun');
  const trestle = state.vls.find(v => v.id === 'vl6');
  const birch = state.vls.find(v => v.id === 'vl7');
  const farmGuard = myUnits.find(u => u.variant === 'support') ||
    myUnits.find(u => u.modelKey === 'breach') || wing;
  const hasScout = allies.some(v => v.variant === 'scout');
  // Leave an independent east detail. Recon exploits the empty landing.
  // A second tank can follow if the highway still has its lead vehicle.
  const reserveTank = myUnits.filter(u => u.modelKey === 'tank')[1];
  const eastContact = spottedEnemies.some(u => u.x > 185 && u.z*ctx.home > -55);
  // A carrier in the highway column frees the scout car to probe the
  // pontoon while the foot patrol takes the ford. The tank waits until
  // the scout has cleared the start line and the rifles are on board.
  const probeEast = hasScout && !eastContact && myUnits.length >= 5 &&
    myUnits.some(u => u.seats >= 12 && Math.abs(u.x) < 120);
  const escortReady = probeEast && myUnits.some(a => a.variant === 'recon' && a.z * ctx.home < 155) &&
    state.units.some(a => a.faction === faction && a.alive && a.carrierId &&
      a.modelKey === 'infantry' && !a.variant);
  const eastWing = myUnits.filter(u => u.variant === 'recon' || u === reserveTank);
  const eastTarget = state.vls[isSouth ? 4 : 3];
  // On the foot route, keep one infantry picket near the trestle.
  // Vehicles and any additional patrol are free to head for Birch Lane.
  const footRoute = !isSouth && state.campaign?.chapter===2 && state.campaign.fuel===1;
  const flank = myUnits.filter(u => u.variant === 'scout' || u.mobility === 'amphibious' ||
    (u === wing && (!hasScout || (isSouth && reinforceFord && myUnits.length >= 6))));
  const picket = footRoute && flank.find(u=>!u.isVehicle && !busyIds.has(u.id));
  const main = myUnits.filter(u => !u.isOfficer && u.modelKey !== 'atgm' && !flank.includes(u));
  const supportOnly = myUnits.every(u => u.isOfficer || u.modelKey === 'atgm');

  for (const u of myUnits) {
    if (busyIds.has(u.id)) continue;
    // Let scouts find the opposition before committing the whole column.
    // Defenders still fire and can break contact during their staging time.
    const deployAt = u.variant === 'scout' ? 0 : u.modelKey === 'atgm' ? 8
      : u.variant === 'recon' ? (probeEast ? 0 : 24)
      : u.modelKey === 'tank' ? (escortReady ? 32 : 48) : u.isVehicle ? 36 : 14;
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

    // One real MG section covers the north ramp. A spotted flanking
    // force can draw it back to the Flats, opening the road for armor.
    // Never pull a pinned team, interrupt a firefight or act on hidden units.
    if (!isSouth && state.campaign?.relief && u.variant === 'support' &&
        !t.sectorAssignments[u.id] && myUnits.length > 2) {
      const flats = state.vls.find(v => v.id === 'vl3');
      const ramp = state.vls.find(v => v.id === 'vl2');
      const turned = spottedEnemies.some(e => e.z < -45 && Math.abs(e.x) > 100);
      if (!u.targetUnitId && !u.autoTargetId && !u.fireOrder && u.ammo) {
        const fallBack = turned || flats.attacked || flats.contested ||
          flats.owner === 'orelia' || controlsObjective(state,flats,u);
        defend(state,fallBack ? flats : ramp,u,cmds);
      }
      continue;
    }

    // Controlling the farm protects the western approach to the fuel road.
    // Send one guard, keeping armor and the breach team on the main effort.
    if (isSouth && birch && u === farmGuard && !t.sectorAssignments[u.id] &&
        !u.waypoints.length && myUnits.length > 3 &&
        (birch.owner !== faction || birch.attacked || birch.contested)) {
      defend(state, birch, u, cmds);
      continue;
    }

    // Anchor the rear of the advance with a covered anti-armor team.
    if (u.modelKey === 'atgm' && !supportOnly && u.atgmAmmo > 0) {
      defend(state,state.vls[isSouth?3:2],u,cmds);
      continue;
    }

    // One infantry element holds each captured position under pressure;
    // other troops remain available to advance to the next objective.
    if (!u.isVehicle && !u.isOfficer && myUnits.length>3 && !u.waypoints.length) {
      const held=state.vls.find(v=>v.owner===faction && controlsObjective(state,v,u));
      if (held && (held.contested || u.garrisonBuildingId || u.variant==='support')) {
        const guard=myUnits.find(t=>!t.isVehicle && !t.isOfficer && !t.waypoints.length &&
          (t.garrisonBuildingId || t.variant==='support' || held.contested) && controlsObjective(state,held,t));
        if (guard===u) {
          defend(state,held,u,cmds);
          continue;
        }
      }
    }

    // Follow the lead element, keeping the command aura on the approach.
    // When only support teams remain, commit them to capturing objectives.
    if (u.isOfficer && main.length) {
      const lead = main.reduce((a, b) => (isSouth ? a.z < b.z : a.z > b.z) ? a : b);
      const desiredZ = lead.z + (isSouth ? 28 : -28);
      const desiredX = Math.abs(desiredZ) >= 50 ? lead.x :
        lead.x > 160 ? PONTOON_BOUNDS.centerX : lead.x < -175 ? FORD_BOUNDS.centerX : 0;
      if (!u.waypoints.length && dist2D(u.x, u.z, desiredX, desiredZ) > 28) {
        cmds.push({
          cmd: 'ORDER_UNITS', faction, unitIds: [u.id], orderType: 'ATTACK_MOVE',
          x: Math.round(desiredX), z: Math.round(desiredZ), facingYaw: forwardFacing
        });
      }
      continue;
    }

    // On a split advance the point patrol reaches the near bank at a
    // run. Screen the opposite bank as it slows to cross without the rifle
    // wing. The smoke and the foot advance are ordinary, separate orders.
    if (!reinforceFord && probeEast && u.variant === 'scout' &&
        !t.sectorAssignments[u.id] && trestle && !trestle.owner && state.timeSec < 50) {
      if (state.tick === 1 && !u.waypoints.length && u.z * ctx.home > 90 && Math.abs(u.x-trestle.x)<95) {
        cmds.push({cmd:'ORDER_UNITS',faction,unitIds:[u.id],orderType:'FAST_MOVE',
          x:trestle.x,z:ctx.home*48});
        continue;
      }
      if (distance(u,trestle) < 55 && !cmds.some(c => c.strikeKind === 'smoke'))
        supportSmoke(ctx,{x:trestle.x,z:-ctx.home*60});
    }
    // Secure the open landing first, then turn in on the far objective.
    // Cross on the low bridge rather than taking the shorter path via the
    // highway. A spotted raiding party changes the first stop to our bank.
    if (eastWing.includes(u) && !t.sectorAssignments[u.id] && !u.waypoints.length &&
        myUnits.length >= 5 && (eastContact || eastTarget.owner !== faction) &&
        (state.timeSec < 115 || u.x > 184)) {
      const x = PONTOON_BOUNDS.centerX;
      const z = 4 + (eastContact ? 68 : -81) * ctx.home;
      if (eastContact || (u.z - 4) * ctx.home > -55) {
        if (dist2D(u.x,u.z,x,z) > 15) cmds.push({cmd:'ORDER_UNITS', faction, unitIds:[u.id],
          orderType:'ATTACK_MOVE', x, z, facingYaw:forwardFacing});
      } else defend(state,eastTarget,u,cmds);
      continue;
    }

    // Take the ford, then push through to a real objective. A flank that
    // has reached the far bank rejoins the central force.
    if (flank.includes(u) && !t.sectorAssignments[u.id] && trestle && !u.waypoints.length) {
      if (trestle.owner !== faction && (state.timeSec < 100 || u.x < -180)) {
        // A flanking patrol is tasked to cross, unlike a Hold order that
        // secures the ford from an overlooking trench on the approach bank.
        defend(state,trestle,u,cmds,true);
        continue;
      }
      if (trestle.owner === faction && u.x < -200) {
        if (u===picket) {
          if (!controlsObjective(state,trestle,u)) defend(state,trestle,u,cmds);
          continue;
        }
        // Hold the shallow crossing under pressure until relieved. A lone
        // scout cannot both secure it and advance into the next sector.
        if (trestle.contested || (controlsObjective(state,trestle,u) &&
            spottedEnemies.some(e => distance(e,trestle) < 85) &&
            !flank.some(a => a !== u && controlsObjective(state,trestle,a)))) continue;
        const goal = isSouth ? state.vls[2] : birch;
        if (goal && goal.owner !== faction) {
          defend(state,goal,u,cmds);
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
      if (vlSilo && vlSilo.owner !== faction && u.modelKey === 'btr' && state.timeSec < 45 &&
          (u.variant !== 'recon' || reinforceFord) && !allies.some(a => !a.isVehicle && controlsObjective(state,vlSilo,a))) {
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
      } else if (birch && birch.owner !== faction) {
        targetVl = birch;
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
      } else if (birch && birch.owner !== faction) {
        targetVl = birch;
      } else if (vlRidge && vlRidge.owner !== 'severia') {
        targetVl = vlRidge;
      } else {
        targetVl = vlBridge;
      }
    }

    // Keep the first element on the span until its relief is in position.
    if (vlBridge.owner === faction && controlsObjective(state,vlBridge,u) &&
        !myUnits.some(a => a !== u && !a.isOfficer && !a.isVehicle && controlsObjective(state,vlBridge,a))) continue;
    if (targetVl) defend(state,targetVl,u,cmds);
  }

  return cmds;
}
