import { controlsObjective, planObjectiveDefense } from './objectiveDefense.js';
import { flagAt } from './objectiveOrders.js';
import { earthworkAt, earthworkPoint, traverse } from './earthworks.js';
import { objectiveNames } from './commandPlan.js';
import { canEnter } from './garrison.js';
import { seekCoverPoints, rallyInfo, SEEK_COVER_RADIUS } from './simCore.js';

// The map and the camera share the exact same simulation query. Cache by
// command within a paused plan, not by ID across games or damaged terrain.
const plans = new WeakMap();
export function plannedPoint(state, cmd, id) {
  if (cmd.orderType !== 'SEEK_COVER') return cmd;
  let record = plans.get(cmd);
  if (record?.state !== state || record.tick !== state.tick) {
    const group = state.units.filter(u=>cmd.unitIds.includes(u.id));
    record = {state,tick:state.tick,sites:seekCoverPoints(state,group,cmd.x,cmd.z)};
    plans.set(cmd,record);
  }
  return record.sites.get(id);
}

function perimeter(ctx,project,center,radius,color) {
  ctx.beginPath();
  for (let i=0; i<=48; i++) {
    const angle = i*Math.PI/24;
    const p = project(center.x+radius*Math.cos(angle),center.z+radius*Math.sin(angle));
    if (i) ctx.lineTo(p.x,p.y);
    else ctx.moveTo(p.x,p.y);
  }
  ctx.fillStyle = color+'10';
  ctx.fill();
  ctx.setLineDash([6,5]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#091c22a0';
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.setLineDash([]);
}

function mark(ctx,p,color,radius) {
  ctx.beginPath();
  ctx.arc(p.x,p.y,radius,0,Math.PI*2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#091c22db';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
}

// Selection order differs between the camera, roster and operations map.
export function rallyOfficer(state, group, pending) {
  const queued = pending.find(c=>c.cmd==='RALLY')?.unitIds[0];
  return group.find(u=>u.isOfficer && u.id===queued) ||
    state.units.find(u=>u.isOfficer && group.includes(u));
}

export function tacticalPreview(ctx,state,group,mode,aim,pending,project,tag) {
  if (state.phase !== 'battle' || !group.length) return;
  if (aim && (!mode || mode==='ATTACK_MOVE') && !aim.hoverUnitId && !aim.buildingId) {
    const flag=flagAt(state,aim.x,aim.z);
    const work=earthworkAt(aim.x,aim.z);
    const color='#9ceaca';
    if (flag && group.some(canEnter)) {
      const orders=planObjectiveDefense(state,flag,group.filter(u=>canEnter(u)||u.isVehicle),pending);
      const center=project(flag.x,flag.z);
      ctx.save();
      for (const order of orders) {
        const p=project(order.x,order.z);
        if (p.visible===false) continue;
        mark(ctx,p,color,7);
      }
      const name=objectiveNames[state.vls.indexOf(flag)];
      const house=orders.length===1 && state.buildings.find(b=>b.id===orders[0].buildingId);
      tag(center,house ? name+' · '+house.name : 'Secure '+name+' · Take positions',color,false,45);
      ctx.restore();
      return;
    }
    if (work && group.some(canEnter)) {
      const index=state.vls.findIndex(v=>controlsObjective(state,v,work));
      const label=(work.kind==='trench'?'Trench':'Crater')+' · High cover'+
        (index>=0 ? ' · Holds '+objectiveNames[index] : '');
      ctx.save();
      ctx.beginPath();
      for (let i=0;i<=48;i++) {
        const t=i/48, a=t*Math.PI*2;
        const x=work.rx*(work.kind==='trench' ? 1-Math.abs(4*t-2) : Math.cos(a));
        const z=work.kind==='trench' ? traverse(work,x)+(t<=.5?1:-1)*work.rz : work.rz*Math.sin(a);
        const p=earthworkPoint(work,x,z), v=project(p.x,p.z);
        if (i) ctx.lineTo(v.x,v.y); else ctx.moveTo(v.x,v.y);
      }
      ctx.closePath();
      ctx.strokeStyle=color;
      ctx.lineWidth=1.4;
      ctx.stroke();
      ctx.restore();
      tag(project(work.x,work.z),label,color,false,33);
      return;
    }
  }
  const officer = rallyOfficer(state,group,pending);
  if (mode === 'SEEK_COVER' && aim) {
    const sites = seekCoverPoints(state,group.filter(canEnter),aim.x,aim.z);
    const list = [...sites.values()];
    const protectedCount = list.filter(p=>p.found).length;
    const color = protectedCount ? '#8cf4c4' : '#ffb273';
    ctx.save();
    perimeter(ctx,project,aim,SEEK_COVER_RADIUS,color);
    const origin = project(aim.x,aim.z);
    let gap = 28;
    for (const p of list) {
      const destination = project(p.x,p.z);
      gap = Math.max(gap,Math.abs(destination.y-origin.y)+14);
      const tint = p.found ? color : '#ffb273';
      if (Math.hypot(destination.x-origin.x,destination.y-origin.y)>10) {
        ctx.beginPath();
        ctx.moveTo(origin.x,origin.y);
        ctx.lineTo(destination.x,destination.y);
        ctx.strokeStyle = tint;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      mark(ctx,destination,tint,6);
    }
    const text = !list.length ? 'NO POSITION' : !protectedCount ? 'OPEN GROUND' :
      list.length > 1 ? protectedCount + ' / ' + list.length + ' IN COVER' :
      (earthworkAt(list[0].x,list[0].z)?.kind.toUpperCase() || list[0].coverQuality.toUpperCase()) + ' COVER';
    tag(origin,text,color,!protectedCount,gap);
    ctx.restore();
  } else if (!mode && officer) {
    const {radius,targets,reason} = rallyInfo(state,officer);
    const planned = pending.some(c=>c.cmd==='RALLY' && c.unitIds.includes(officer.id));
    if (group.length > 1 && !targets.length && !planned) return;
    const color = reason ? '#c2d3df' : '#85f8ca';
    ctx.save();
    perimeter(ctx,project,officer,radius,color);
    for (const u of targets) mark(ctx,project(u.x,u.z),color,16);
    if (planned) tag(project(officer.x,officer.z),'RALLY PLANNED',color,false,35);
    ctx.restore();
  }
}
