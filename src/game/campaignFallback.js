import { controlsObjective, planObjectiveDefense } from './objectiveDefense.js';
import { getTerrainTypeAt, TERRAIN_COVER } from './mapData.js';

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const retiring = u => u.waypoints.length && ['FALLBACK','REVERSE'].includes(u.order);
const depleted = u => u.isVehicle ? u.hp < .5*u.maxHp :
  (u.isOfficer || (u.modelKey==='atgm' && u.atgmAmmo)) && u.aliveCount <= u.maxCount/2;

// Keep a repairable vehicle near its engineers or put survivors behind a
// steady squad. The return march at Laurel Gate reverses the defensive axis.
function secondLine(ctx, unit, threat) {
  const {state, troops, busy, enemies, legal} = ctx;
  const chapter=state.campaign.chapter;
  const home=chapter<3 ? {x:0,z:-1} : {x:chapter===3?1:-1,z:0};
  let best, score=-Infinity;
  for (const anchor of troops) {
    if (anchor===unit || busy.has(anchor.id) || anchor.moraleState!=='Stable' ||
        anchor.waypoints.length || depleted(anchor) || anchor.suppression>=25 ||
        anchor.immobilized || anchor.isReserve || anchor.responseRoute || anchor.repairingId ||
        distance(anchor,unit)>100) continue;
    const depth=(anchor.x-unit.x)*home.x + (anchor.z-unit.z)*home.z;
    if (depth<18) continue;
    for (const side of [-1,1]) {
      const x=Math.round(anchor.x + home.x*7 + home.z*side*9);
      const z=Math.round(anchor.z + home.z*7 - home.x*side*9);
      const p={x,z};
      if (!legal(state,unit,p) || distance(p,threat)<distance(unit,threat)+15 ||
          enemies.some(e=>distance(p,e)<48) ||
          troops.some(a=>a!==unit && distance(a,p)<6)) continue;
      const repair=unit.isVehicle && anchor.variant==='engineer' && !anchor.garrisonBuildingId && anchor.repairParts>0;
      const cover=TERRAIN_COVER[getTerrainTypeAt(x,z)] || 0;
      const value=(repair?80:0) + (anchor.isOfficer?15:0) + 30*cover - distance(unit,p)*.45;
      if (value>score) { best={x,z,anchor}; score=value; }
    }
  }
  return best;
}

// Fill a gap with one nearby fresh squad. Do not empty a different post,
// interrupt an underway maneuver, or move the chapter's scripted reserve.
function relieve(ctx, post, anchor) {
  const {state,troops,busy,cmds,legal} = ctx;
  const reserve=troops.filter(u=>u!==anchor && !busy.has(u.id) && !u.isVehicle &&
    !u.isOfficer && (!u.variant || u.modelKey==='breach') && !u.isReserve && !u.lgRole && !u.responseRoute && !u.crewWeapon &&
    ['infantry','breach'].includes(u.modelKey) && u.ammo && !u.holdFire &&
    !u.garrisonBuildingId && !u.waypoints.length && !u.fireOrder && !u.targetUnitId &&
    !u.autoTargetId && u.moraleState==='Stable' && u.suppression<18 &&
    u.aliveCount>=u.maxCount*.7 && distance(u,post)<110 &&
    !state.vls.some(v=>controlsObjective(state,v,u)))
    .sort((a,b)=>distance(a,post)-distance(b,post))[0];
  if (!reserve) return;
  const [order]=planObjectiveDefense(state,post,[reserve],cmds);
  if (!order || (!order.buildingId && !legal(state,reserve,order))) return;
  cmds.push({...order,aiTag:'regroup_counterattack',aiObjectiveId:post.id});
  busy.add(reserve.id);
}

// This layer receives the commander's already-filtered contact list. It
// needs no new replay state. The sim records accepted retreats and relief.
export function campaignFallback(ctx) {
  const {state,troops,enemies,busy,cmds,commander,smokeNear}=ctx;
  const tactics=state.factions.severia.tactics;
  for (const u of troops) {
    const cooling=tactics.withdrawCooldown[u.id]>state.tick;
    if (retiring(u) || (tactics.ralliedIds.includes(u.id) && (depleted(u) || cooling))) busy.add(u.id);
    // The simulation can end shock before the actual reverse is complete.
    // Keep the nearest stationary team in place until the retreat arrives.
    if (!cooling || !retiring(u)) continue;
    const end=u.waypoints.at(-1);
    const anchor=troops.filter(a=>a!==u && !a.waypoints.length && !a.isReserve &&
      !a.responseRoute && !depleted(a) && a.suppression<25 && distance(a,end)<14)
      .sort((a,b)=>distance(a,end)-distance(b,end))[0];
    if (anchor) busy.add(anchor.id);
  }
  for (const u of troops) {
    if (busy.has(u.id) || !depleted(u) || u.passengerId || u.garrisonBuildingId ||
        u.repairingId || u.isReserve || u.lgRole==='screen' ||
        tactics.withdrawCooldown[u.id]>state.tick || !(u.recentAttackerId || u.suppression>=18)) continue;
    const threat=enemies.filter(e=>!e.isConvoy && distance(e,u)<=180)
      .sort((a,b)=>distance(a,u)-distance(b,u))[0];
    if (!threat) continue;
    const line=secondLine(ctx,u,threat);
    if (!line) continue; // Existing local retreat rules still apply.
    const {x,z,anchor}=line;
    const unitIds=[u.id], faction='severia';
    if (u.smokeCharges && u.smokeCooldown<=0 && !smokeNear(state,u.x,u.z,30)) {
      const fraction=Math.min(.6,17/Math.max(1,distance(u,threat)));
      cmds.push({cmd:'POP_UNIT_SMOKE',faction,unitIds,
        x:u.x+(threat.x-u.x)*fraction,z:u.z+(threat.z-u.z)*fraction});
    }
    cmds.push({cmd:'ORDER_UNITS',faction,unitIds,x,z,orderType:u.isVehicle?'REVERSE':'FALLBACK',
      aiTag:'smoke_withdraw',aiReason:u.isVehicle?'damaged':'casualties'});
    busy.add(u.id);
    busy.add(anchor.id);
    const post=state.vls.find(v=>controlsObjective(state,v,u) &&
      (v.contested || (v.attacked && v.owner===faction)));
    if (post && !state.convoy && !troops.some(a=>a!==u && !retiring(a) && controlsObjective(state,post,a)) &&
        state.tick-tactics.lastCounterTick>=commander.counterCooldown*state.campaign.tickRate)
      relieve(ctx,post,anchor);
    return; // Stagger withdrawals so the entire line never gets this order at once.
  }
}
