// A dressing restores some function once. It never revives casualties,
// replenishes the roster or turns a severe wound into full health.
export const AID_SECONDS=8;
export const AID_GAIN=22;
export const AID_LIMIT=60;

function nextPair(u) {
  let pair=null;
  for (const patient of u.soldiers) {
    if (!patient.alive || !patient.injured || patient.dressed || !(patient.hp>0)) continue;
    for (const helper of u.soldiers) {
      if (!helper.alive || helper.injured || helper===patient) continue;
      const d=Math.hypot(helper.worldX-patient.worldX,helper.worldZ-patient.worldZ);
      if (d>5) continue;
      if (!pair || patient.hp<pair.patient.hp || patient===pair.patient && d<pair.d)
        pair={patient,helper,d};
    }
  }
  return pair;
}

export function aidBlocked(state,u,rate) {
  return Boolean(!u.alive || u.carrierId || u.boardTargetId || u.fireOrder || u.speed>.1 || u.waypoints.length ||
      u.suppression>=15 || u.moraleState!=='Stable' || u.inContact || u.autoTargetId || u.targetUnitId || u.recentAttackerId || u.firingRevealTicks>0 ||
      u.assaultTicks || u.stunnedTicks || u.repairingId || u.drawingSupplies ||
      state.tick-u.incomingFire?.tick<rate*4);
}

export function stepAid(state,u,rate) {
  if (aidBlocked(state,u,rate)) {
    if (u.aid) u.aid=null;
    return;
  }
  const pair=nextPair(u);
  if (!pair) {
    if (u.aid) u.aid=null;
    return;
  }
  const {patient,helper}=pair;
  if (u.aid?.helperUnitId || u.aid?.patient!==patient.index || u.aid.helper!==helper.index)
    u.aid={patient:patient.index,helper:helper.index,ticks:0};
  if (!u.garrisonBuildingId && !u.crewWeapon) {
    helper.coverYaw=Math.atan2(patient.worldX-helper.worldX,patient.worldZ-helper.worldZ);
    if (helper.animStance==='idle') helper.animStance='crouch';
    patient.animStance='pinned';
  }
  if (++u.aid.ticks<rate*AID_SECONDS) return;
  dressWound(state,u,patient,helper,AID_LIMIT,AID_GAIN);
}

export function dressWound(state,u,patient,helper,limit,gain) {
  patient.hp=Math.min(limit,patient.hp+gain);
  patient.injured=patient.hp<=55;
  patient.dressed=true;
  u.hp=u.soldiers.reduce((sum,s)=>sum+(s.alive?s.hp:0),0);
  const medic=u.aid.medic;
  u.aid=null;
  state.events.push({type:'WOUND_DRESSED',unitId:u.id,faction:u.faction,x:u.x,z:u.z,
    patient:patient.index,helper:helper.index,injured:patient.injured,
    ...(medic ? {medic} : {})});
}

export function aidHash(u,mix) {
  if (u.aid) { mix(7491); mix(u.aid.patient); mix(u.aid.helper); mix(u.aid.ticks); }
  if (u.aid?.helperUnitId) {
    mix(7493); mix(u.aid.totalTicks);
    for (const c of u.aid.helperUnitId) mix(c.charCodeAt(0));
  }
  for (const s of u.soldiers) if (s.alive && (s.dressed || s.injured)) {
    mix(7492); mix(s.index); mix(Math.round(s.hp*100)); mix(s.dressed?1:0);
  }
}
