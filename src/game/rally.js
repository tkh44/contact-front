export const ROUT_RALLY_RANGE=28;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function canRecoverRout(state,officer,u) {
  return state.battlefieldVersion>=2 && !officer.carrierId && !officer.stunnedTicks &&
    distance(officer,u)<=ROUT_RALLY_RANGE;
}

// Preserve the existing command cooldown and relief. Getting a routed
// team to stop running does not make them immune to continued pressure.
export function recoverRout(u) {
  u.isolatedTicks=0;
  if (u.order==='FALLBACK') {
    u.order='IDLE';
    u.waypoints=[];
  }
}

function overrun(state,u,clear) {
  if (u.moraleState!=='Routed' || u.aliveCount>2 || u.aliveCount*2>u.maxCount ||
      !u.aliveCount || u.garrisonBuildingId || u.carrierId || u.boardTargetId) return false;
  let opposition=0;
  const ours=u.faction==='orelia'?'spottedByOrelia':'spottedBySeveria';
  const theirs=u.faction==='orelia'?'spottedBySeveria':'spottedByOrelia';
  if (!u[theirs]) return false;
  for (const v of state.units) {
    if (!v.alive || v===u || v.carrierId || v.isConvoy) continue;
    if (v.faction===u.faction) {
      if (distance(u,v)<=32 && !['Routed','Panicked'].includes(v.moraleState)) return false;
    } else if (!v.isVehicle && !v.garrisonBuildingId && !v.crewWeapon && !v.stunnedTicks &&
        v.moraleState==='Stable' && v[ours] && distance(u,v)<=16 && clear(state,v,u)) {
      opposition+=v.aliveCount;
    }
  }
  return opposition>=u.aliveCount*2;
}

export function stepSurrender(state,u,rate,clear) {
  if (!overrun(state,u,clear)) {
    if (u.isolatedTicks) u.isolatedTicks=0;
    return;
  }
  u.isolatedTicks=(u.isolatedTicks || 0)+1;
  if (u.isolatedTicks<rate*2) return;
  // Removed from the field, separately accounted for. No death effects,
  // kills, ticket bonus, wreck, body or casualty morale shock.
  u.surrendered=u.aliveCount;
  for (const s of u.soldiers) if (s.alive) {
    s.captured=true;
    s.alive=false;
  }
  Object.assign(u,{alive:false,aliveCount:0,moraleState:'Surrendered',hp:0,order:'IDLE',
    waypoints:[],fireOrder:null,autoTargetId:null,targetUnitId:null,inContact:false,
    breach:null,assaultTicks:0,aid:null,speed:0,vx:0,vz:0});
  state.events.push({type:'UNIT_SURRENDERED',unitId:u.id,faction:u.faction,
    count:u.surrendered,x:u.x,z:u.z});
}
