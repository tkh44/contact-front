import { aidBlocked, dressWound, stepAid } from './casualtyAid.js';
import { segmentIntersectsBox2D } from './buildingFootprint.js';

export const MEDICS = {
  field: { label:'Field medic', range:8, seconds:5, gain:32, limit:70 },
  rescue: { label:'Elite rescue medic', range:16, seconds:3, gain:44, limit:80 }
};

// A secondary duty. Keep the rifleman's weapon, fireteam and ammunition.
export function assignMedic(unit) {
  const role = unit.isOfficer ? 'rescue' : unit.typeId.endsWith('_rifle') ? 'field' : null;
  if (!role) return;
  const member = unit.soldiers.find(s=>s.role==='rifle');
  if (member) {
    member.medic=role;
    unit.medicIndex=member.index;
  }
}

function accessible(state,helper,patient,d,passable) {
  const {worldX:x,worldZ:z}=helper;
  if (state.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
      segmentIntersectsBox2D(x,z,patient.worldX,patient.worldZ,b))) return false;
  for (let i=1;i<d;i++)
    if (!passable(x+(patient.worldX-x)*i/d,z+(patient.worldZ-z)*i/d,true)) return false;
  return true;
}

function findMedic(state,u,patient,available,busy,passable) {
  let best=null;
  for (const team of available) {
    if (busy.has(team) || team.faction!==u.faction || team.garrisonBuildingId!==u.garrisonBuildingId) continue;
    const helper=team.soldiers[team.medicIndex];
    const spec=MEDICS[helper.medic];
    const d=Math.hypot(helper.worldX-patient.worldX,helper.worldZ-patient.worldZ);
    const continuing=u.aid?.helperUnitId===team.id && u.aid.patient===patient.index;
    if (d>spec.range || (!continuing && best && (spec.gain<best.spec.gain || spec===best.spec && d>=best.d))) continue;
    if (!u.garrisonBuildingId && !accessible(state,helper,patient,d,passable)) continue;
    best={team,helper,spec,d};
    if (continuing) break;
  }
  return best;
}

function treat(state,u,patient,{team,helper,spec,d},rate) {
  // Allow time to cover open ground at the soldier's jogging speed.
  const travel=u.garrisonBuildingId ? 0 : Math.ceil(Math.max(0,d-1)*rate/4);
  if (u.aid?.helperUnitId!==team.id || u.aid.patient!==patient.index)
    u.aid={patient:patient.index,helper:helper.index,helperUnitId:team.id,
      medic:helper.medic,ticks:0,totalTicks:travel+rate*spec.seconds};
  if (++u.aid.ticks>=u.aid.totalTicks) {
    dressWound(state,u,patient,helper,spec.limit,spec.gain);
    return;
  }
  team.medicTargetId=u.id;
  if (!u.garrisonBuildingId) {
    const dx=patient.worldX-helper.worldX,dz=patient.worldZ-helper.worldZ;
    const t=Math.max(0,1-1/Math.max(1,d));
    team.medicApproach={x:helper.worldX+dx*t,z:helper.worldZ+dz*t};
    helper.coverYaw=Math.atan2(dx,dz);
    helper.animStance=u.aid.ticks<travel ? 'walk' : 'crouch';
    if (!u.crewWeapon) patient.animStance='pinned';
  }
}

// Resolve both sides together after incoming fire. One treatment per team,
// worst wounds first, with stable ties in roster order.
export function stepMedics(state,rate,passable) {
  const available=[],wounded=[],busy=new Set();
  for (const u of state.units) {
    if (u.isVehicle || u.isConvoy) continue;
    if (u.medicTargetId) { u.medicTargetId=null; u.medicApproach=null; }
    if (aidBlocked(state,u,rate) || u.isolatedTicks) {
      if (u.aid) u.aid=null;
      continue;
    }
    const medic=u.soldiers[u.medicIndex];
    if (medic?.alive && !medic.injured) available.push(u);
    let patient=null;
    for (const s of u.soldiers) if (s.alive && s.hp>0 && s.injured && !s.dressed &&
        (!patient || s.hp<patient.hp)) patient=s;
    if (patient) wounded.push({u,patient});
    else if (u.aid) u.aid=null;
  }
  wounded.sort((a,b)=>a.patient.hp-b.patient.hp);
  for (const {u,patient} of wounded) {
    if (busy.has(u)) continue;
    const pair=findMedic(state,u,patient,available,busy,passable);
    if (pair) {
      if (pair.team!==u) pair.team.aid=null;
      treat(state,u,patient,pair,rate);
      busy.add(pair.team);
    } else stepAid(state,u,rate);
    busy.add(u);
  }
}
