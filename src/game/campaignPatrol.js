import { controlsObjective, objectiveSites } from './objectiveDefense.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Same four-second reports as the player's contact markers. Only retain
// a point and its age, never identity, movement, boarding or death.
export function lastReports(state,tickRate) {
  const reports=[];
  for (const u of state.units) {
    if (u.faction==='severia' || u.spottedBySeveria) continue;
    const seen=u.lastKnownPos?.severia;
    if (!Number.isFinite(seen?.x) || !Number.isFinite(seen.z) || !Number.isInteger(seen.tick)) continue;
    const age=state.tick-seen.tick;
    if (age>=0 && age<4*tickRate) reports.push({x:seen.x,z:seen.z,age});
  }
  return reports.sort((a,b)=>a.age-b.age);
}

function eligible(ctx,u,post) {
  return !ctx.busy.has(u.id) && !u.passengerId && !u.garrisonBuildingId &&
    !u.targetUnitId && !u.autoTargetId && !u.fireOrder && !u.holdFire && !u.repairingId &&
    !u.responseRoute && !u.stunnedTicks && !u.immobilized && !u.isOfficer &&
    !ctx.t.sectorAssignments[u.id] && u.moraleState==='Stable' && u.suppression<18 &&
    (u.isVehicle ? u.hp>=u.maxHp*.65 : u.aliveCount>u.maxCount/2) && u.ammo &&
    !ctx.state.vls.some(v=>v!==post && controlsObjective(ctx.state,v,u));
}

function position(ctx,unit,post,contact,legal) {
  const {state,allies}=ctx;
  return objectiveSites(state,post).filter(p=>!p.buildingId && !p.unsafe && p.cover>=.5 &&
      p.z<0 && (p.x-post.x)*(contact.x-post.x)>0 && legal(state,unit,p) &&
      !allies.some(a=>a!==unit && distance(a.waypoints.at(-1)||a,p)<7))
    .sort((a,b)=>distance(a,contact)-distance(b,contact) || b.cover-a.cover)[0];
}

function move(ctx,u,p,contact,tag) {
  const {cmds,busy,faction}=ctx;
  const facingYaw=Math.atan2(contact.x-p.x,contact.z-p.z);
  cmds.push({cmd:'ORDER_UNITS', faction, unitIds:[u.id], x:p.x, z:p.z,
    orderType:tag ? 'ATTACK_MOVE' : 'SNEAK', facingYaw, ...tag});
  busy.add(u.id);
}

// The river commander has two decisions. A fading report earns a scout
// at a prepared observation site. Only confirmed pressure can commit a
// combat pair. Keep both on the north bank and off the crossing itself.
export function guardCrossing(ctx,legal,tickRate) {
  const {state,t,commander,troops,enemies,reports,cmds}=ctx;
  const foot=state.campaign.fuel===1;
  if (state.timeSec<(foot ? 36 : 55) || cmds.some(c=>c.aiTag==='regroup_counterattack')) return false;
  const post=state.vls.find(v=>v.id===(foot?'vl6':'vl2'));
  const crossing=foot ? post : state.vls.find(v=>v.id==='vl1');
  const local=c=>distance(c,crossing)<108 || distance(c,post)<75;
  const nearby=enemies.filter(local);
  // On the foot route a scout already moving to the ford can take a
  // covered approach instead. Never cancel a queued move or change lanes.
  const inbound=foot && troops.find(u=>u.variant==='scout' && u.z<-78 &&
    u.order==='ATTACK_MOVE' && u.waypoints.length===1 && distance(u.waypoints[0],post)<post.radius &&
    eligible(ctx,u,post));
  const ready=troops.filter(u=>u.z<-26 && !u.waypoints.length && eligible(ctx,u,post) &&
    (distance(u,post)<135 || (inbound && u.modelKey==='ifv' && Math.abs(u.x-post.x)<50)))
    .sort((a,b)=>distance(a,post)-distance(b,post));
  if (!nearby.length) {
    const report=reports.find(local);
    if (!report || post.contested || post.attacked) return false;
    const scout=inbound || ready.find(u=>u.variant==='scout' && !controlsObjective(state,post,u));
    if (!scout) return false;
    const site=position(ctx,scout,post,report,legal);
    if (!site || distance(scout,site)<10 || distance(scout,site)>76) return false;
    move(ctx,scout,site,report);
    return false; // Recon does not consume the counterattack.
  }
  if (state.tick-t.lastCounterTick<commander.counterCooldown*tickRate) return false;
  const pressure=nearby.reduce((sum,c)=>sum+Math.sign(c.x-post.x),0);
  // A patrol already inbound needs one sighting to choose the safer
  // bank. Drawing a fresh pair from reserve requires stronger evidence.
  if (Math.abs(pressure)<(inbound?1:2)) return false;
  const contact=nearby.find(e=>(e.x-post.x)*pressure>0);
  const infantry=inbound || ready.find(u=>!u.isVehicle && !u.variant && !u.crewWeapon &&
    ['infantry','breach'].includes(u.modelKey));
  const armor=ready.find(u=>(!inbound || u.modelKey==='ifv') && u.isVehicle && ['tank','ifv'].includes(u.modelKey));
  if (!infantry || !armor) return false;
  const site=position(ctx,infantry,post,contact,legal);
  if (!site) return false;
  const backup=[18,25,33].map(d=>({x:Math.round(site.x-Math.sign(pressure)*10),z:Math.round(site.z-d)}))
    .find(p=>legal(state,armor,p) && !ctx.allies.some(a=>a!==armor && distance(a.waypoints.at(-1)||a,p)<7));
  if (!backup || distance(infantry,site)<6 || distance(armor,backup)<6) return false;
  const tag={aiTag:'regroup_counterattack',aiObjectiveId:post.id};
  move(ctx,infantry,site,contact,tag);
  move(ctx,armor,backup,contact,tag);
  return true;
}
