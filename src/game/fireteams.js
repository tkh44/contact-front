// The live worker uses fixed soldier rows. Organize during Tactical Deployment,
// before those rows exist. Campaign names and losses still belong to whole squads.
const stores = ['ammo','maxAmmo','rockets','maxRockets','assaultCharges','grenades','smokeCharges','cost'];
const free = u => u?.alive && !u.carrierId && !u.boardTargetId && !u.garrisonBuildingId;
export function fireteamAction(state,u) {
  if (state.phase!=='deploy' || state.campaign || !u?.alive ||
      !['otf_rifle','sga_rifle'].includes(u.typeId)) return null;
  const mate = u.pairedId && state.units.find(t=>t.id===u.pairedId && t.pairedId===u.id);
  if (u.pairedId ? !mate : u.maxCount!==12) return null;
  const reason = free(u) && (!mate || free(mate)) ? '' :
    mate ? 'Dismount both teams and place them outside to rejoin.' : 'Dismount and place the squad outside to split.';
  return {cmd:mate ? 'DEPLOY_REJOIN' : 'DEPLOY_SPLIT', reason, mate};
}

function setMembers(team,members) {
  team.soldiers=members;
  members.forEach((s,i)=>s.index=i);
  team.aliveCount=team.maxCount=members.length;
  team.hp=team.maxHp=100*members.length;
  const medic=members.findIndex(s=>s.medic);
  if (medic<0) delete team.medicIndex;
  else team.medicIndex=medic;
}

function findSpace(state,u,valid) {
  for (const radius of [12,18,24]) {
    for (const turn of [0,4,2,6,1,3,5,7]) {
      const angle=u.hullYaw+turn*Math.PI/4;
      const x=u.x+radius*Math.cos(angle), z=u.z-radius*Math.sin(angle);
      if (valid(x,z) && !state.units.some(t=>t.faction===u.faction && t.alive &&
        !t.carrierId && Math.hypot(t.x-x,t.z-z)<10)) return {x,z};
    }
  }
}

export function organizeRifles(state,order,definition,valid,refresh) {
  const u=state.units.find(t=>t.id===order.unitId && t.faction===order.faction);
  const action=fireteamAction(state,u);
  if (action?.cmd!==order.cmd || action.reason) return;
  if (action.mate) {
    const a=u.file==='A' ? u : action.mate, b=a===u ? action.mate : u;
    for (const key of stores) a[key]+=b[key];
    setMembers(a,a.soldiers.flatMap((s,i)=>[s,b.soldiers[i]]));
    a.name=definition(a.typeId).name;
    delete a.pairedId;
    delete a.file;
    state.units.splice(state.units.indexOf(b),1);
    refresh(a);
    return a;
  }
  const spot=findSpace(state,u,(x,z)=>valid(u,x,z));
  if (!spot) return;
  const b=structuredClone(u);
  const last=state.units.reduce((n,t)=>t.faction===u.faction ? Math.max(n,Number(t.id.split('_').pop())||0) : n,0);
  b.id=u.faction+'_'+(last+1);
  for (const key of stores) {
    // The packed smoke goes with Bravo. Alpha keeps the assault kit.
    b[key]=key==='smokeCharges' ? u[key] : Math.floor(u[key]/2);
    u[key]-=b[key];
  }
  setMembers(u,u.soldiers.filter((s,i)=>!(i&1)));
  setMembers(b,b.soldiers.filter((s,i)=>i&1));
  Object.assign(u,{file:'A',pairedId:b.id,name:'Rifles · Alpha'});
  Object.assign(b,{file:'B',pairedId:u.id,name:'Rifles · Bravo',...spot});
  state.units.push(b);
  refresh(u);
  refresh(b);
  return u;
}
