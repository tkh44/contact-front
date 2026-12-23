import { clampToMap, getTerrainTypeAt, isOnFord, isWaterAt, TERRAIN_COVER } from './mapData.js';
import { controlsObjective, planObjectiveDefense } from './objectiveDefense.js';
import { isOrchard } from './scenario.js';
import { ambushOrders } from './convoy.js';
// Pure Zero-DOM Deterministic Combined-Arms Tactical AI Commander for CONTACT FRONT: THE LAST SPAN
// Only stepGameState applies orders and updates faction memory.

import { canAssaultVehicle } from './armor.js';
import { SIM_TICK_RATE, sectorOf, isInsideBuilding, rallyInfo, boardingProblem, fireSolution, screenedVehicle, hasClearShot } from './simCore.js';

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

// Once in cover, keep the team watching its lane. In particular, don't
// drag a garrison back onto the open flag because its centre lies outside.
function defend(state,vl,u,cmds) {
  if (u.waypoints.length || u.moraleState!=='Stable') return;
  if (controlsObjective(state,vl,u) && (u.garrisonBuildingId || u.cover>=.5 || u.isVehicle)) return;
  const [order]=planObjectiveDefense(state,vl,[u],cmds);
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
      if (!fireSolution(state, tube, {x,z}, orderType).reason) {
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
    !(u.isVehicle && u.mobility !== 'amphibious' && isOnFord(x, z)) &&
    !(u.mobility === 'wheeled' && getTerrainTypeAt(x, z) === 'forest') &&
    !state.buildings.some(b => !b.passable && b.state !== 'rubbled' && isInsideBuilding(b, x, z, 3.5));
}

function rallyPoint({state, allies, enemies, home}, u, threat) {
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
      const exposed = enemies.some(e => distance(e, p) < 65);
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
  const {state, faction, allies, troops, busy, enemies, t, cmds, home} = ctx;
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
    const nearby = enemies.filter(e => distance(u,e) <= 220).sort((a,b) => distance(u,a) - distance(u,b));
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
      const urgency = danger ? (v.owner === faction ? 8 : 5) : lost ? 4 :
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
  const candidates = troops.filter(u => !enemies.some(e => distance(u,e) < 120) &&
    (!u.responseRoute || u.responseRoute !== to || !u.waypoints.length));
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
  if (state.timeSec < 45 || state.tick - t.lastCounterTick < 26 * SIM_TICK_RATE) return;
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
  const front = ctx.front = assess(ctx);
  const ranked = Object.values(front).sort((a,b) => b.score - a.score);
  const shifted = state.tick - t.lastShiftTick >= 10 * SIM_TICK_RATE && shiftFront(ctx, ranked);
  if (!shifted && state.tick - Math.max(t.lastReassessTick, t.lastShiftTick) >= 16 * SIM_TICK_RATE) {
    const main = ranked.find(f => f.enemy || f.urgency);
    if (main && main.sector !== t.mainSector && main.enemy >= 3 && main.delta >= 2.5 &&
        (!t.mainSector || main.score >= front[t.mainSector].score + 2.5)) {
      cmds.push({cmd:'AI_TACTIC_SYNC', faction, mainSector:main.sector});
    }
  }
  counterattack(ctx,ranked);
}

// Quantize before execution so the recorded and live orders are identical.
export function computeAiCommands(state, faction) {
  const orders = planCommands(state, faction);
  for (const order of orders) {
    if (Number.isFinite(order.x)) order.x = Math.round(order.x) || 0;
    if (Number.isFinite(order.z)) order.z = Math.round(order.z) || 0;
    if (Number.isFinite(order.facingYaw)) order.facingYaw = Math.round(order.facingYaw * 1000) / 1000 || 0;
  }
  return orders;
}

function planCommands(state, faction) {
  if (!state || state.done || state.phase !== 'battle') return [];
  if (faction !== 'orelia' && faction !== 'severia') return [];

  // Stagger AI planning cadence (tick 1 opening orders, then every 35 ticks ~ 1.15s)
  const tickOffset = faction === 'orelia' ? 5 : 22;
  if (state.tick !== 1 && (state.tick + tickOffset) % 35 !== 0) {
    return [];
  }

  if ((isOrchard && state.timeSec < 12) || (state.convoy && faction !== 'severia')) return [];
  // Give all planners (including objective placement and screening) the
  // same contact picture. Never read a hidden unit's position or orders.
  state = {...state, units:state.units.filter(u => u.faction === faction || isSpottedToFaction(u,faction))};
  const allies = state.units.filter(u => u.faction === faction && u.alive && !u.carrierId);
  const spottedEnemies = state.units.filter(u => u.faction !== faction && u.alive && !u.carrierId);
  const myUnits = allies.filter(u => u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun');
  const {tactics:t, offmap} = state.factions[faction];
  const isSouth = faction === 'orelia';
  const busyIds = new Set(myUnits.filter(u => u.autoDeploy || u.immobilized || u.waypoints[0]?.vehicleId ||
    t.withdrawing[u.id] || ['Routed','Panicked'].includes(u.moraleState)).map(u => u.id));
  const cmds = [];
  const ctx = {state, faction, allies, troops:myUnits, enemies:spottedEnemies, t, cmds, offmap,
    busy:busyIds, home:isSouth ? 1 : -1, retreating:new Set()};
  if (myUnits.length && (!isOrchard || state.timeSec >= 20)) breakContact(ctx);
  for (const u of myUnits) {
    if (u.moraleState === 'Pinned' || u.moraleState === 'Cowering') busyIds.add(u.id);
  }

  // The patrol leaves first. Carriers pick up their squads on the
  // main column's first planning tick. Preserve First Light's slower opening.
  const columnTick=14*SIM_TICK_RATE;
  if (!isOrchard && !state.convoy && (state.tick===1 || (state.tick>=columnTick && state.tick<columnTick+35))) {
    const near=state.vls.filter(v=>v.z*(faction==='orelia'?1:-1)>0);
    for (const car of myUnits) {
      if (!car.seats || car.passengerId || busyIds.has(car.id) ||
          (car.variant==='cavalry')!==(state.tick===1)) continue;
      const team=myUnits.filter(t=>!t.isOfficer && !busyIds.has(t.id) && !boardingProblem(state,t,car))
        .sort((a,b)=>b.aliveCount-a.aliveCount)[0];
      const goal=near.filter(v=>distance(v,car)>40).sort((a,b)=>distance(a,car)-distance(b,car))[0];
      if (!team || !goal) continue;
      busyIds.add(car.id);
      busyIds.add(team.id);
      // Scouts finish the ford crossing on foot. Wheeled vehicles need a
      // dry ramp position and cannot route directly onto the ford flag.
      // If the near-bank objective already has a team inbound, deliver
      // the assault squad to the bridge approach instead of doubling up.
      const covered = !isOnFord(goal.x,goal.z) && allies.some(a => a !== team && !a.isVehicle &&
        distance(a.waypoints.at(-1) || a, goal) <= goal.radius);
      const x = covered ? 12 : goal.x;
      const z = covered ? ctx.home*66 : isOnFord(goal.x,goal.z) ? goal.z+ctx.home*52 : goal.z;
      cmds.push({cmd:'ORDER_UNITS',faction,unitIds:[car.id,team.id],orderType:'RIDE',x,z});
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
      if (state.tick >= delay * SIM_TICK_RATE) defend(state,goal,u,cmds);
    }
    return cmds;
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

  // The opening detail expires after a reassignment. Keep the same wing
  // identity even if the original team has been lost.
  const wing = state.units.find(u => u.faction === faction && u.modelKey === 'infantry' &&
    u.crewWeapon !== 'mortar' && u.crewWeapon !== 'gun');
  const trestle = state.vls.find(v => v.id === 'vl6');
  // Vary the opening without rerolling orders at every planning tick.
  // One plan sends a second team west, the other commits the recon car
  // to the highway rather than doubling up on the silo.
  const reinforceFord = (state.seed & 1) === 0;
  const hasScout = myUnits.some(v => v.variant === 'scout');
  const flank = myUnits.filter(u => u.variant === 'scout' || u.mobility === 'amphibious' ||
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
    if (flank.includes(u) && !t.sectorAssignments[u.id] && trestle && !u.waypoints.length) {
      if (trestle.owner !== faction && (state.timeSec < 100 || u.x < -180)) {
        defend(state,trestle,u,cmds);
        continue;
      }
      if (trestle.owner === faction && u.x < -200) {
        const goal = state.vls.find(v => v.id === (isSouth ? 'vl3' : 'vl4'));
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

    // Keep the first element on the span until its relief is in position.
    if (vlBridge.owner === faction && controlsObjective(state,vlBridge,u) &&
        !myUnits.some(a => a !== u && !a.isOfficer && !a.isVehicle && controlsObjective(state,vlBridge,a))) continue;
    if (targetVl) defend(state,targetVl,u,cmds);
  }

  return cmds;
}
