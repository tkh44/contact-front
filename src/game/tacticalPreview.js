import { hudPath as path } from './hudClip.js';
import { wreckAt } from './wreckCover.js';
import { mapId } from './scenario.js';
import { controlsObjective, planObjectiveDefense } from './objectiveDefense.js';
import { flagAt, fieldObjective } from './objectiveOrders.js';
import { trenchAtPointer } from './trenchOrders.js';
import { EARTHWORKS, workAvailable, earthworkAt, earthworkPoint, traverse } from './earthworks.js';
import { objectiveLabel } from './commandPlan.js';
import { garrisonSite, canEnter, WATCH_HALF_ANGLE } from './garrison.js';
import * as SimCore from './simCore.js';
import { BRIDGE_BOUNDS, PONTOON_BOUNDS, setupZoneFor, getElevationAt, isOnFord, isWaterAt } from './mapData.js';

// The plan arrays are mutated by undo. Cache a snapshot of the order
// identities rather than the arrays, and keep tentative openings separate.
const projections = new WeakMap();
export function plannedRoutes(state, pending, proposal) {
  if (state.phase !== 'battle' || (!pending?.length && !proposal?.length)) return null;
  const commands = proposal?.length ? [...(pending || []), ...proposal] : pending;
  let cache = projections.get(state);
  if (!cache || cache.tick !== state.tick) {
    cache = { tick: state.tick };
    projections.set(state, cache);
  }
  const slot = proposal?.length ? 'opening' : 'pending';
  const entry = cache[slot];
  if (entry && entry.orders.length === commands.length &&
      commands.every((cmd, i) => entry.orders[i] === cmd)) return entry.routes;
  const routes = SimCore.projectRoutes(state, commands);
  cache[slot] = { orders: [...commands], routes };
  return routes;
}

function perimeter(ctx,project,center,radius,color) {
  const points=[];
  for (let i=0; i<=48; i++) {
    const angle = i*Math.PI/24;
    const p = project(center.x+radius*Math.cos(angle),center.z+radius*Math.sin(angle));
    points.push(p);
  }
  path(ctx,points,true);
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

// Show only the surveyed deck where a screen covers it. The overlay never
// samples units or visibility, and stays quiet outside the cloud.
export function drawSmokedDeck(ctx,smokes,project) {
  if (mapId!=='siversk' || !smokes?.length) return;
  for (const span of [BRIDGE_BOUNDS,PONTOON_BOUNDS]) {
    const runs=[];
    for (const smoke of smokes) {
      const radius=smoke.radius||18;
      const dx=Math.max(0,span.minX-smoke.x,smoke.x-span.maxX);
      if (dx>=radius) continue;
      const reach=Math.sqrt(radius*radius-dx*dx)+3;
      const start=Math.max(span.minZ,smoke.z-reach),end=Math.min(span.maxZ,smoke.z+reach);
      if (end>start) runs.push([start,end]);
    }
    if (!runs.length) continue;
    runs.sort((a,b)=>a[0]-b[0]);
    ctx.save();
    ctx.beginPath();
    let last=-Infinity;
    for (const [start,end] of runs) {
      if (end<=last) continue;
      for (const x of [span.minX+.8,span.maxX-.8]) {
        const a=project(x,Math.max(last,start),span.deckY);
        const b=project(x,end,span.deckY);
        if (a.visible===false && b.visible===false) continue;
        ctx.moveTo(a.x,a.y);
        ctx.lineTo(b.x,b.y);
      }
      last=end;
    }
    ctx.setLineDash([6,6]);
    ctx.lineWidth=3;
    ctx.strokeStyle='#17242bd0';
    ctx.stroke();
    ctx.lineWidth=1.25;
    ctx.strokeStyle='#d2ece7e0';
    ctx.stroke();
    ctx.restore();
  }
}

function outlineWork(ctx,work,project,color,selected) {
  ctx.save();
  ctx.beginPath();
  for (let i=0;i<=48;i++) {
    const t=i/48, a=t*Math.PI*2;
    const cut=work.kind!=='crater';
    const x=work.rx*(cut ? 1-Math.abs(4*t-2) : Math.cos(a));
    const z=cut ? traverse(work,x)+(t<=.5?1:-1)*work.rz : work.rz*Math.sin(a);
    const p=earthworkPoint(work,x,z), v=project(p.x,p.z);
    if (!i) ctx.moveTo(v.x,v.y); else ctx.lineTo(v.x,v.y);
  }
  ctx.closePath();
  ctx.fillStyle=color+(selected?'36':'1b');
  ctx.fill();
  ctx.lineWidth=selected?3.7:2.5;
  ctx.strokeStyle='#112724bc';
  ctx.stroke();
  ctx.strokeStyle=color;
  ctx.lineWidth=selected?1.8:1.1;
  ctx.stroke();
  ctx.restore();
}

export function tacticalPreview(ctx,state,group,mode,aim,pending,project,tag,canOrder=false) {
  if (state.phase !== 'battle' || !group.length) return;
  if (aim && (!mode || mode==='ATTACK_MOVE') && (!aim.hoverUnitId || aim.trenchHint) && !aim.buildingId) {
    const flag=flagAt(state,aim.x,aim.z);
    const work=aim.trenchHint ? trenchAtPointer(state,aim) : earthworkAt(aim.x,aim.z,state);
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
      const name=objectiveLabel(state.vls.indexOf(flag),state.campaign);
      const house=orders.length===1 && garrisonSite(state,orders[0].buildingId);
      tag(center,house ? name+' · '+house.name : 'Secure '+name+' · Take positions',color,false,45);
      ctx.restore();
      return;
    }
    const wreck = wreckAt(state,aim.x,aim.z,group[0].faction);
    if (wreck && !work && group.some(canEnter)) {
      const occupant = group.find(u=>canEnter(u) && !u.garrisonBuildingId && !u.carrierId &&
        wreckAt(state,u.x,u.z,u.faction)===wreck);
      const grade = wreck.cover>=.52 ? 'High' : 'Medium';
      const detail = occupant?.coverQuality==='high' && grade==='Medium'
        ? 'Medium base · Squad high' : grade+' cover';
      const hint = canOrder && !occupant ? ' · K to seek' : '';
      tag(project(wreck.x,wreck.z),'Wreck · '+detail+hint,color,false,33);
      return;
    }
    if (work && group.some(canEnter)) {
      const index=state.vls.findIndex(v=>fieldObjective(state,v) && controlsObjective(state,v,work));
      const label=(work.kind==='ditch'?'Drainage ditch · Medium cover':
        work.kind==='trench'?(aim.trenchHint || 'Trench')+' · High cover':'Crater · High cover')+
        (index>=0 ? ' · Holds '+objectiveLabel(index,state.campaign) : '');
      outlineWork(ctx,work,project,color,true);
      tag(project(work.x,work.z),label,color,false,33);
      return;
    }
  }
  const officer = rallyOfficer(state,group,pending);
  if (mode === 'SEEK_COVER' && aim) {
    const sites = SimCore.seekCoverPoints(state,group.filter(canEnter),aim.x,aim.z);
    const list = [...sites.values()];
    const protectedCount = list.filter(p=>p.found).length;
    const color = protectedCount ? '#8cf4c4' : '#ffb273';
    ctx.save();
    const ford=mapId==='siversk' && state.fordVersion!==1 && isOnFord(aim.x,aim.z);
    // Aiming Seek Cover reveals nearby positions without persistent icons.
    const chosen=new Set(list.map(p=>earthworkAt(p.x,p.z,state)));
    for (const work of EARTHWORKS) {
      if (!workAvailable(work,state)) continue;
      const selected=chosen.has(work);
      if (!selected && (work.x-aim.x)**2+(work.z-aim.z)**2>(work.rx+65)**2) continue;
      if (project(work.x,work.z).visible===false) continue;
      outlineWork(ctx,work,project,selected?'#fcf3ae':work.kind==='ditch'?'#9fc7ed':'#8cf4c4',selected);
    }
    if (!ford) perimeter(ctx,project,aim,SimCore.SEEK_COVER_RADIUS,color);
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
    const text = !list.length ? (ford || isWaterAt(aim.x,aim.z) ? 'NO COVER IN WATER · CHOOSE BANK' : 'NO POSITION') :
      ford && protectedCount ? 'FORD · BANK COVER' : !protectedCount ? 'OPEN GROUND' :
      list.length > 1 ? protectedCount + ' / ' + list.length + ' IN COVER' :
      wreckAt(state,list[0].x,list[0].z,group[0].faction)?.cover===list[0].cover ? 'WRECK · '+list[0].coverQuality.toUpperCase()+' COVER' :
      earthworkAt(list[0].x,list[0].z,state)?.kind==='ditch' ? 'DITCH · MEDIUM COVER' :
      (earthworkAt(list[0].x,list[0].z,state)?.kind.toUpperCase() || list[0].coverQuality.toUpperCase()) + ' COVER';
    tag(origin,text,color,!protectedCount,ford ? 18 : gap);
    ctx.restore();
  } else if (!mode && officer && !officer.carrierId) {
    const {radius,targets,reason} = SimCore.rallyInfo(state,officer);
    const planned = pending.some(c=>c.cmd==='RALLY' && c.unitIds.includes(officer.id));
    if (group.length > 1 && !targets.length && !planned) return;
    const color = '#85f8ca';
    ctx.save();
    perimeter(ctx,project,officer,radius,color);
    for (const u of targets) mark(ctx,project(u.x,u.z),reason ? '#c2d3df' : color,16);
    if (planned) tag(project(officer.x,officer.z),'RALLY PLANNED',color,false,35);
    ctx.restore();
  }
}

function stroke(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function haloStroke(ctx, color, width) {
  stroke(ctx, '#081b20bb', width + 2);
  stroke(ctx, color, width);
}

export function drawSetupZoneOverlay(ctx, state, playerFaction, project, W, H, blocked = []) {
  const zone = setupZoneFor(playerFaction,state.campaign);
  if (!zone || state.phase !== 'deploy') return;
  const { minX, maxX, minZ, maxZ } = zone;
  const vertical = mapId === 'laurelgate';
  const forward = playerFaction === 'orelia' && state.campaign?.chapter !== 4;
  const start = vertical ? minZ : minX;
  const end = vertical ? maxZ : maxX;
  const front = vertical ? (forward ? maxX : minX) : (forward ? minZ : maxZ);
  const along = (distance,inset=0) => vertical
    ? project(front + (forward ? -inset : inset),distance)
    : project(distance,front + (forward ? inset : -inset));
  const gold = '#ffce4a';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const candidates = [];
  let previous;
  for (let x = start; x < end + 16; x += 16) {
    const p = along(Math.min(x, end));
    if (p.visible === false) {
      previous = null;
      continue;
    }
    if (previous) {
      ctx.lineTo(p.x,p.y);
      // At close zoom even a single 16 m segment can cross the whole view.
      const offscreen = Math.max(p.x,previous.x)<0 || Math.min(p.x,previous.x)>W ||
        Math.max(p.y,previous.y)<0 || Math.min(p.y,previous.y)>H;
      const n = offscreen ? 0 : Math.ceil(Math.hypot(p.x-previous.x,p.y-previous.y) / 32);
      for (let i=0; i<n; i++) {
        const cx = previous.x + (p.x-previous.x)*i/n;
        const cy = previous.y + (p.y-previous.y)*i/n;
        if (cx>55 && cx<W-55 && cy>0 && cy<H) candidates.push({x:cx,y:cy});
      }
    } else ctx.moveTo(p.x,p.y);
    previous = p;
  }
  ctx.shadowColor = gold;
  ctx.shadowBlur = 6;
  haloStroke(ctx,gold,2.8);
  ctx.shadowBlur = 0;
  ctx.setLineDash([7,14]);
  stroke(ctx,'#6be8ff',1.6);
  ctx.setLineDash([]);
  for (const x of [start,end]) {
    const corner = [along(x,9),along(x),along(x+(x===start?9:-9))];
    if (corner.every(p=>p.visible!==false)) {
      path(ctx,corner);
      haloStroke(ctx,gold,3.5);
    }
  }
  // Keep the marker on the line and reserve its box before placing unit plates.
  const mid = Math.floor((candidates.length-1)/2);
  let placed = false;
  for (let i=0; i<candidates.length && !placed; i++) {
    const p = candidates[mid+(i%2 ? 1 : -1)*Math.ceil(i/2)];
    for (const dy of [-25,7]) {
      const w = 98, h = 18, x = Math.round(p.x)-w/2, y = Math.round(p.y)+dy;
      if (y<4 || y+h>H-4 || blocked.some(b=>x<b.x+b.w+3 && x+w+3>b.x && y<b.y+b.h+3 && y+h+3>b.y)) continue;
      blocked.push({x,y,w,h});
      ctx.fillStyle = '#101a20ed';
      ctx.fillRect(x,y,w,h);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 1;
      ctx.strokeRect(x+.5,y+.5,w-1,h-1);
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = gold;
      ctx.fillText('SETUP ZONE',x+w/2,y+h/2);
      placed = true;
      break;
    }
  }
  ctx.restore();
}

function friendly(state, view, id) {
  if (!id) return;
  const rec = view._unitRecords?.get(id);
  const u = state.units?.find(unit=>unit.id===id) ?? rec?.unitData;
  if (u && u.faction===view.playerFaction && u.alive!==false && !rec?.isDead && !u.carrierId) return u;
}

function groundRing(ctx, project, center, radius, color, pulse = 0) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 4 + 5*pulse;
  for (const scale of [1,.78]) {
    const r = radius*scale;
    const points = Array.from({length:40}, (_,i)=>{
      const a = i*Math.PI/20;
      return project(center.x+r*Math.sin(a),center.z+r*Math.cos(a));
    });
    path(ctx,points,true);
    if (scale === 1) {
      ctx.fillStyle = color+'18';
      ctx.fill();
      haloStroke(ctx,color,2+pulse);
    } else stroke(ctx,color+'bb',1);
  }
  ctx.restore();
}

function cross(ctx, p, size, color) {
  ctx.beginPath();
  for (const sign of [-1,1]) {
    ctx.moveTo(p.x-size,p.y+sign*size);
    ctx.lineTo(p.x+size,p.y-sign*size);
  }
  haloStroke(ctx,color,2.8);
}

function chevron(ctx, from, to, color, size) {
  const d = Math.hypot(to.x-from.x,to.y-from.y);
  if (d < 1) return;
  const dx = (to.x-from.x)*size/d, dy = (to.y-from.y)*size/d;
  path(ctx,[{x:to.x-dx-dy*.6,y:to.y-dy+dx*.6},to,{x:to.x-dx+dy*.6,y:to.y-dy-dx*.6}]);
  haloStroke(ctx,color,2);
}

function tether(ctx, project, unit, vehicle, color, elapsed) {
  const a = project(unit.x,unit.z), b = project(vehicle.x,vehicle.z);
  const d = Math.hypot(b.x-a.x,b.y-a.y);
  if (d < 1) return;
  ctx.save();
  path(ctx,[a,b]);
  ctx.setLineDash([8,5]);
  ctx.lineDashOffset = -(elapsed*26 % 13);
  haloStroke(ctx,color,1.9);
  ctx.setLineDash([]);
  const t = Math.max(.6,1-9/d);
  chevron(ctx,a,{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},color,Math.min(9,d*.35));
  ctx.restore();
}

export function drawTransportHoverOverlay(ctx, state, view, project, tag, elapsed = 0) {
  const hover = view._transportHover;
  if (!hover || (state.phase!=='deploy' && state.phase!=='battle')) return;
  const vehicle = friendly(state,view,hover.vehicleId);
  if (!vehicle || !vehicle.isVehicle || vehicle.isConvoy) return;
  // A snapped placement has its own carrier ring, tether and validity label.
  if (state.phase==='deploy' && view._deployPreview?.boardVehicleId===vehicle.id) return;
  const pulse = .5 + .5*Math.sin(elapsed*5.2);
  const color = hover.eligible ? '#48f5a2' : '#ff5e52';
  const radius = 5.4 + .45*pulse;
  const center = project(vehicle.x,vehicle.z);
  ctx.save();
  ctx.lineJoin = 'round';
  if (hover.eligible) {
    for (const id of hover.fromUnitIds ?? view.selectedUnitIds ?? []) {
      const unit = friendly(state,view,id);
      if (unit && !unit.isVehicle && !unit.isConvoy) tether(ctx,project,unit,vehicle,color,elapsed);
    }
  } else {
    // Leave the right side clear for the controller's boarding tooltip.
    const edge = project(vehicle.x-radius,vehicle.z);
    cross(ctx,{x:center.x-Math.hypot(edge.x-center.x,edge.y-center.y)-8,y:center.y},5,color);
  }
  groundRing(ctx,project,vehicle,radius,color,pulse);
  ctx.restore();
}

// Selection is a terrain read, not a target lock. Use the deployment
// sampler, with no contact queries, and leave occupied rooms to drawWatch.
const selectionSamples = new WeakMap();
export function drawSelectionArc(ctx, state, view, project) {
  if (state.phase !== 'battle' || state.done || view.selectedUnitIds?.size !== 1 ||
      view.targetingMode || view._rightDrag || view._leftDrag || view._transportHover) return;
  const unit = friendly(state, view, view.selectedUnitIds.values().next().value);
  if (!unit || unit.isConvoy || unit.garrisonBuildingId || unit.crewOut || unit.abandoned) return;
  const def = SimCore.getUnitDefinition(unit.typeId);
  if (!def) return;
  if (unit.crewWeapon === 'mortar') {
    if (!unit.ammo && !unit.crewSmoke) return;
    ctx.save();
    ctx.globalAlpha *= .43;
    view._drawMortarEnvelope(ctx,unit);
    ctx.restore();
    return;
  }

  const missile = unit.modelKey === 'atgm' && unit.atgmAmmo > 0;
  const sniper = unit.sniperAimTicks != null && unit.soldiers[0]?.alive;
  const range = missile ? def.atgmRange : unit.ammo > 0
    ? (sniper && def.sniperRange) || def.mainRange || def.rifleRange : unit.coaxAmmo ? 170 : 0;
  if (!range) return;
  const yaw = unit.isVehicle ? unit.turretYaw ?? unit.hullYaw : unit.hullYaw;
  // Cache only world coordinates. Reproject every frame for smooth camera
  // motion, and invalidate on a seek, new unit or change in weapon reach.
  let arc = selectionSamples.get(view);
  if (!arc || arc.unit !== unit || arc.range !== range || state.tick < arc.tick ||
      state.tick - arc.tick >= 5 || Math.abs(arc.yaw-yaw) > .035 ||
      Math.abs(unit.x-arc.x) + Math.abs(unit.z-arc.z) > .75) {
    const {rays} = SimCore.sampleDeployLosArc(state,unit.x,unit.z,yaw,range,Math.PI*.35,37);
    arc = {unit,range,tick:state.tick,yaw,x:unit.x,z:unit.z,rays};
    selectionSamples.set(view,arc);
  }

  const minimum = missile ? 32 : def.minRange || 0;
  const hits = arc.rays.map(r=>project(r.hitX,r.hitZ));
  const inner = minimum ? arc.rays.map(r=>{
    const d=Math.min(minimum,r.clearDist);
    return project(arc.x+Math.sin(r.yaw)*d,arc.z+Math.cos(r.yaw)*d);
  }).reverse() : [project(unit.x,unit.z)];
  ctx.save();
  ctx.lineJoin='round';
  path(ctx,[...hits,...inner],true);
  ctx.fillStyle='rgba(95,245,173,.052)';
  ctx.fill();
  stroke(ctx,'rgba(149,255,204,.32)',1);
  // Leave blocked terrain untinted. The dotted edge shows nominal reach.
  if (arc.rays.some(r=>r.blocked)) {
    path(ctx,arc.rays.map(r=>project(r.endX,r.endZ)));
    ctx.setLineDash([4,6]);
    stroke(ctx,'rgba(210,255,230,.32)',1);
  }
  ctx.restore();
}

function sampleRays(state, x, z, yaw, range, half, buildingId) {
  const arc = SimCore.sampleDeployLosArc?.(state,x,z,yaw,range,half,half===Math.PI ? 80 : 36,{garrisonBuildingId:buildingId});
  if (arc) return arc.rays;
  const building = buildingId && garrisonSite(state,buildingId);
  const viewer = {x,z,garrisonBuildingId:buildingId,
    y:getElevationAt(x,z)+(building ? Math.min(7.5,building.stories*2.1) : 0)};
  return Array.from({length:32},(_,i)=>{
    const a = yaw + half*(2*i/31-1);
    const endX = x+range*Math.sin(a), endZ = z+range*Math.cos(a);
    const hit = SimCore.shotBlockPoint(state,viewer,{x:endX,z:endZ});
    return {endX,endZ,hitX:hit?.x ?? endX,hitZ:hit?.z ?? endZ,blocked:!!hit};
  });
}

function sightlines(ctx, project, origin, rays, yaw, allSides) {
  if (rays.length<2) return;
  const start = project(origin.x,origin.z);
  const ends = rays.map(r=>project(r.endX,r.endZ));
  const hits = rays.map((r,i)=>r.blocked ? project(r.hitX,r.hitZ) : ends[i]);
  // A complete sweep wraps at the rear. Avoid drawing a false boundary
  // from that seam back through the squad.
  path(ctx,allSides ? hits : [start,...hits],true);
  ctx.fillStyle = allSides ? 'rgba(58, 240, 148, 0.08)' : 'rgba(58, 240, 148, 0.20)';
  ctx.fill();
  stroke(ctx,'rgba(92, 255, 174, 0.72)',1.5);

  if (allSides) {
    const flank = Math.round(rays.length * WATCH_HALF_ANGLE / (2*Math.PI));
    path(ctx,[start,...hits.slice(rays.length/2-flank,rays.length/2+flank+1)],true);
    ctx.fillStyle = 'rgba(58, 240, 148, 0.12)';
    ctx.fill();
  }
  // Close each shadow against its adjacent clear rays, including isolated hits.
  for (let i=0; i<rays.length; i++) {
    if (!rays[i].blocked) continue;
    const first = i;
    while (rays[i+1]?.blocked) i++;
    const lo = Math.max(0,first-1), hi = Math.min(rays.length,i+2);
    path(ctx,[...hits.slice(lo,hi),...ends.slice(lo,hi).reverse()],true);
    ctx.fillStyle = 'rgba(235, 76, 68, 0.16)';
    ctx.fill();
    for (let j=first; j<=i; j+=2) {
      const p = hits[j];
      ctx.beginPath();
      ctx.arc(p.x,p.y,2.3,0,Math.PI*2);
      ctx.fillStyle = '#ff7461';
      ctx.fill();
      stroke(ctx,'#ffd07c',.9);
    }
  }
  path(ctx,ends,allSides);
  ctx.setLineDash([7,5]);
  haloStroke(ctx,'#b9ffdf',1.4);
  const mid = rays[Math.floor(rays.length/2)];
  const length = mid.clearDist ?? Math.hypot((mid.hitX ?? mid.endX)-origin.x,(mid.hitZ ?? mid.endZ)-origin.z);
  const tip = project(origin.x+length*Math.sin(yaw),origin.z+length*Math.cos(yaw));
  path(ctx,[start,tip]);
  ctx.setLineDash([4,5]);
  stroke(ctx,'#baffdd99',1.3);
  ctx.setLineDash([]);
  chevron(ctx,start,{x:start.x+(tip.x-start.x)*.56,y:start.y+(tip.y-start.y)*.56},'#a2ffd0',7);
}

function coverGrade(spot) {
  const explicit = spot.coverQuality || spot.quality;
  if (explicit === 'high' || explicit === 'medium' || explicit === 'open') return explicit;
  const kind = spot.coverKind || spot.kind;
  if (/wall|sandbag|hedge|trench|crater|barrier/.test(kind)) return 'high';
  if (/forest|scrub/.test(kind)) return 'medium';
  return 'open';
}

const coverColors = {high:'#32f288',medium:'#f5bc36',open:'#e57a4c'};
function coverDots(ctx, project, spots, preview, tag, center) {
  let high = 0, medium = 0;
  ctx.save();
  ctx.shadowBlur = 5;
  for (const spot of spots) {
    const p = project(spot.x,spot.z);
    const grade = coverGrade(spot);
    if (grade==='high') high++;
    if (grade==='medium') medium++;
    ctx.shadowColor = ctx.fillStyle = coverColors[grade] || coverColors.open;
    ctx.beginPath();
    ctx.arc(p.x,p.y,3.2,0,Math.PI*2);
    stroke(ctx,'#081719ee',3.5);
    ctx.fill();
  }
  ctx.restore();
  const grade = high ? 'high' : medium ? 'medium' : spots.length ? 'open' : coverGrade(preview);
  const label = grade==='high' ? 'HIGH COVER' : grade==='medium' ? 'MEDIUM COVER' : 'OPEN GROUND';
  const covered = grade==='high' ? high : grade==='medium' ? medium : 0;
  tag(center,label+(covered ? ' · '+covered+'/'+spots.length : ''),coverColors[grade] || coverColors.open,false,30);
}

export function drawDeployPreview(ctx, state, view, preview, project, tag, elapsed = 0) {
  if (state.phase!=='deploy') return;
  preview ??= view._deployPreview;
  const rd = view._rightDrag;
  if (!preview && rd) preview = {x:rd.anchorX,z:rd.anchorZ,yaw:rd.facingYaw,
    buildingId:rd.buildingId,coverSpots:rd.coverSpots};
  const placing = !!preview;
  const id = preview?.unitId ?? (view.selectedUnitIds?.size===1 ? view.selectedUnitIds.values().next().value : null);
  const unit = friendly(state,view,id);
  if (!placing && !unit) return;
  if (preview?.unitId && !unit) return;
  preview ??= {x:unit.x,z:unit.z,buildingId:unit.garrisonBuildingId};
  const {x,z,buildingId,boardVehicleId} = preview;
  const yaw = preview.yaw ?? unit?.hullYaw ?? unit?.facingYaw ?? (view.playerFaction==='orelia' ? Math.PI : 0);
  const range = Math.max(40,Math.min(320,preview.range || unit?.weaponRange || unit?.sightRange || 200));
  const half = preview.halfAngleRad || (buildingId && state.garrisonVersion>=2 ? Math.PI : Math.PI*.35);
  const center = project(x,z);
  const pulse = .5+.5*Math.sin(elapsed*5.2);
  const radius = unit?.isVehicle ? 4.5 : 3.4;
  ctx.save();
  ctx.lineJoin = 'round';
  if (preview.valid!==false && !boardVehicleId) {
    const rays = preview.losArc?.rays ?? preview.losArc ?? sampleRays(state,x,z,yaw,range,half,buildingId);
    ctx.save();
    ctx.globalAlpha *= .8;
    sightlines(ctx,project,preview,rays,yaw,half===Math.PI);
    ctx.restore();
    if (unit?.isOfficer && !unit.carrierId) perimeter(ctx,project,preview,unit.commandRadius,'#85f8ca');
  }
  if (placing && preview.valid===false) {
    const color = '#ff5a4a';
    groundRing(ctx,project,preview,radius+.4*pulse,color,pulse);
    cross(ctx,center,8,color);
    tag(center,preview.reason || 'OUTSIDE SETUP ZONE',color,true,24);
  } else if (placing && boardVehicleId) {
    const vehicle = friendly(state,view,boardVehicleId);
    if (vehicle?.isVehicle) {
      const color = '#5cf2b4';
      if (unit && !unit.isVehicle) tether(ctx,project,unit,vehicle,color,elapsed);
      groundRing(ctx,project,vehicle,5.4+.45*pulse,color,pulse);
      tag(project(vehicle.x,vehicle.z),'PRE-BOARD',color,false,32);
    }
  } else if (placing && buildingId) {
    const color = '#4cebff';
    const b = garrisonSite(state,buildingId);
    if (b) {
      const c = Math.cos(b.rotY || 0), s = Math.sin(b.rotY || 0);
      const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
        const dx = i*b.width/2, dz = j*b.depth/2;
        return project(b.x+c*dx-s*dz,b.z+s*dx+c*dz);
      });
      path(ctx,corners,true);
      haloStroke(ctx,color,2);
    }
    groundRing(ctx,project,b || preview,radius,color,pulse);
    tag(b ? project(b.x,b.z) : center,b?.kind==='fob'?'OCCUPY FOB':'GARRISON',color,false,35);
  } else if (placing) {
    const color = '#3ef294';
    groundRing(ctx,project,preview,radius,color);
    const tip = project(x+Math.sin(yaw)*(radius+3),z+Math.cos(yaw)*(radius+3));
    path(ctx,[center,tip]);
    haloStroke(ctx,color,1.6);
    chevron(ctx,center,tip,color,7);
    if (!unit?.isVehicle) {
      const spots = preview.coverSpots ??
        (unit?.soldiers && SimCore.previewDeploySpot?.(state,unit,x,z,yaw)?.coverSpots) ??
        view._computeCoverSpots?.(x,z,yaw,unit?.aliveCount) ?? [];
      coverDots(ctx,project,spots,preview,tag,center);
    }
  }
  ctx.restore();
}
