import { drawGarrison } from './garrisonView.js';
import { tacticalPreview, plannedPoint } from './tacticalPreview.js';
import { drawEngagements, drawFireLanes, visibleEnemy } from './fieldMap.js';
import { strikeProfile } from './strikeProfile.js';
import { getUnitDefinition } from './simCore.js';
import { missionFor } from './mission.js';
import { objectiveNames } from './commandPlan.js';

export function mapFireTarget(state, side, x, z) {
  return state.units.find(u => visibleEnemy(side,u) && Math.hypot(x-u.x,z-u.z) <= 9);
}

// The expanded map shares the minimap projection. Positions are in world metres.
export function drawOperations(ctx, state, controls, project) {
  const { side, pending, selected, pointer, targeting, width } = controls;
  const m = width / 960;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'middle';
  const scale = Math.min(1.7, Math.max(1, 760 / (controls.displayWidth || width)));
  ctx.font = 'bold ' + Math.round(15 * scale) + 'px system-ui, sans-serif';
  const labels = [];
  const tasks = missionFor(side).tasks;
  // Keep the approach readable behind a single, calibrated firing envelope.
  // The impact preview is still computed for every shooter in a group.
  const piece = state.units.find(u=>selected.has(u.id) && u.alive && u.faction===side &&
    !u.abandoned && (u.crewWeapon==='mortar'||u.crewWeapon==='gun'));
  if (piece && !controls.proposal && (!targeting || targeting==='SMOKE_FIRE' || targeting==='FIRE')) {
    const def = getUnitDefinition(piece.typeId);
    const [x,y] = project(piece.x,piece.z);
    ctx.save();
    ctx.lineWidth = 1.8;
    ctx.setLineDash([7,5]);
    ctx.beginPath();
    ctx.arc(x,y,def.mainRange*m,0,Math.PI*2);
    ctx.fillStyle = '#91f8d10c';
    ctx.fill();
    ctx.strokeStyle = '#91f8d1d0';
    ctx.stroke();
    if (def.minRange) {
      ctx.beginPath();
      ctx.arc(x,y,def.minRange*m,0,Math.PI*2);
      ctx.fillStyle = '#ff9e7733';
      ctx.fill();
      ctx.strokeStyle = '#ff9e77da';
      ctx.stroke();
    }
    ctx.restore();
  }
  function tag(x,y,label,color,vl,task = 0) {
    const pad = task ? Math.round(26*scale) : 0;
    const w = Math.ceil(ctx.measureText(label).width) + 12 + pad;
    x = Math.max(2,Math.min(width-w-2,x-w/2));
    ctx.fillStyle = '#101717ef';
    ctx.fillRect(x,y-12*scale,w,24*scale);
    if (task) {
      ctx.fillStyle = '#f4c358';
      ctx.fillRect(x,y-12*scale,pad,24*scale);
      ctx.fillStyle = '#111917';
      ctx.fillText('0'+task,x+3*scale,y);
    }
    ctx.fillStyle = color;
    ctx.fillText(label,x+pad+6,y);
    if (vl) labels.push({vl,x:x+w/2,y,hw:w/2,hh:12*scale});
  }
  for (const [index,vl] of state.vls.entries()) {
    const [x,y] = project(vl.x,vl.z);
    const color = vl.owner === 'orelia' ? '#ffda6c' : vl.owner === 'severia' ? '#ff9989' : '#ffffef';
    const radius = vl.radius*m;
    ctx.strokeStyle = color;
    ctx.fillStyle = color+'1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
    // Put labels beside the approaches, leaving the crossing free for orders.
    // On small fields Ford and Span need opposite sides of the western crossing.
    const sign = index === 0 || index === 2 || (index === 5 && scale > 1.15) ? -1 : 1;
    const task = 1 + tasks.findIndex(t => t.vl === index);
    tag(x + sign*(radius+(task ? 61 : 50)*scale),y,objectiveNames[index]+'  '+vl.points+(vl.contested?' !':''),color,vl,task);
  }

  for (const u of state.units) {
    if (!u.alive || u.faction !== side) continue;
    const legs = controls.proposal?.filter(c => c.unitIds.includes(u.id));
    const proposed = legs?.length;
    if (!proposed && !selected.has(u.id) && !pending.some(c => c.cmd === 'ORDER_UNITS' && c.unitIds.includes(u.id))) continue;
    const route = [...u.waypoints];
    for (const cmd of pending) {
      if (cmd.cmd !== 'ORDER_UNITS' || !cmd.unitIds.includes(u.id)) continue;
      if (!cmd.queue || cmd.orderType === 'FIRE' || cmd.orderType === 'SMOKE_FIRE') route.length = 0;
      if (cmd.orderType !== 'SMOKE_FIRE' && cmd.orderType !== 'FIRE' && Number.isFinite(cmd.x) && Number.isFinite(cmd.z)) {
        const end = plannedPoint(state,cmd,u.id);
        if (end) route.push(end);
      }
    }
    if (proposed) route.push(...legs);
    if (!route.length) continue;
    ctx.beginPath();
    ctx.moveTo(...project(u.x,u.z));
    for (const p of route) ctx.lineTo(...project(p.x,p.z));
    ctx.setLineDash([7,5]);
    ctx.strokeStyle = proposed ? '#89e2ff' : selected.size > 3 ? '#f3f0c79a' : '#f3f0c7';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const hover = pointer && state.buildings.find(b=>{
    const c=Math.cos(b.rotY||0), s=Math.sin(b.rotY||0);
    const dx=pointer.x-b.x,dz=pointer.z-b.z;
    return Math.abs(dx*c+dz*s)<=b.width/2+2 && Math.abs(dz*c-dx*s)<=b.depth/2+2;
  });
  if (!controls.proposal) drawGarrison(ctx,state,{side,selected,pending,targeting,hoverId:hover?.id},
    (x,z)=>{ const [sx,sy]=project(x,z); return {x:sx,y:sy}; },
    (p,label,color)=>tag(p.x,p.y+(p.y<48*scale?36:-36)*scale,label,color));
  const contacts = [];
  if (!targeting && !controls.proposal?.length) {
    const own = state.units.filter(u => u.alive && u.faction === side && selected.has(u.id));
    drawEngagements(ctx,state,own,u => {
      const [x,y] = project(u.x,u.z);
      return {x,y,visible:true};
    },(p,label,color) => {
      const y = p.y + (p.y < 50*scale ? 1 : -1)*29*scale;
      const hw = ctx.measureText(label).width/2 + 6;
      if (labels.some(l => Math.abs(l.x-p.x) < l.hw+hw && Math.abs(l.y-y) < l.hh+12*scale)) return;
      tag(p.x,y,label,color);
      labels.push({x:p.x,y,hw,hh:12*scale});
    },width,ctx.canvas.height,true);
  }
  for (const u of state.units) {
    if (u.faction !== side || !u.alive) continue;
    const [x,y] = project(u.x,u.z);
    const hw = Math.round(14*scale), hh = Math.round(11*scale);
    let xi, yi;
    // Test nearby positions in rings. Narrow maps need room in both axes.
    for (let slot=0; slot<121; slot++) {
      const ring = Math.ceil((Math.sqrt(slot+1)-1)/2);
      const phase = ring ? (slot-(2*ring-1)**2) / (8*ring) * 2*Math.PI : 0;
      xi = Math.max(hw+1,Math.min(width-hw-1, x + Math.round(ring*Math.cos(phase))*(2*hw+4)));
      yi = Math.max(hh+1,Math.min(ctx.canvas.height-hh-1, y + Math.round(ring*Math.sin(phase))*(2*hh+4)));
      if (![...contacts,...labels].some(c=>Math.abs(c.x-xi)<hw+c.hw+2 && Math.abs(c.y-yi)<hh+c.hh+2)) break;
    }
    contacts.push({x:xi, y:yi, unitId:u.id, hw, hh});
    const color = side === 'orelia' ? '#ffda6c' : '#ff9989';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(xi,yi);
    ctx.stroke();
    const active = selected.has(u.id);
    const proposed = controls.proposal?.some(c => c.unitIds.includes(u.id));
    ctx.fillStyle = active ? '#fffcec' : '#101819';
    ctx.fillRect(xi-hw,yi-hh,2*hw,2*hh);
    ctx.strokeStyle = proposed ? '#89e2ff' : active ? '#fffcec' : color;
    ctx.strokeRect(xi-hw,yi-hh,2*hw,2*hh);
    ctx.fillStyle = active ? '#101819' : color;
    const id = u.id.split('_').pop().padStart(2,'0');
    ctx.fillText(id,xi-ctx.measureText(id).width/2,yi);
  }
  const strike = (x,z,kind,caption) => {
    const { radius, scatter } = strikeProfile(side,kind);
    const [cx,cy] = project(x,z);
    const danger = kind === 'he' && state.units.some(u => u.faction === side && u.alive &&
      Math.hypot(u.x-x,u.z-z) <= radius+scatter);
    const color = kind === 'he' ? '#ff9d7d' : '#bbecff';
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.fillStyle = color+'36';
    ctx.beginPath();
    ctx.arc(cx,cy,(radius+scatter)*m,0,2*Math.PI);
    ctx.fill();
    ctx.stroke();
    tag(cx,cy+(cy < 90 ? 1 : -1)*((radius+scatter)*m+17*scale),danger?'Friendlies at risk':caption,color);
  };
  for (const s of state.pendingStrikes) if (s.faction === side) {
    strike(s.x,s.z,s.strikeKind,Math.max(0,(s.nextShellTick-state.tick)/controls.tickRate).toFixed(1)+' s');
  }
  for (const cmd of pending) if (cmd.cmd === 'CALL_OFFMAP') strike(cmd.x,cmd.z,cmd.strikeKind,'Planned');
  if (pointer && targeting?.startsWith('OFFMAP_')) {
    const kind = targeting === 'OFFMAP_HE' ? 'he' : 'smoke';
    strike(pointer.x,pointer.z,kind,strikeProfile(side,kind).delaySec+' s');
  }
  const aiming = targeting === 'FIRE' && pointer;
  const aim = targeting === 'SMOKE_FIRE' && pointer ? {...pointer,smoke:true} : aiming && (mapFireTarget(state,side,pointer.x,pointer.z) || pointer);
  const shooters = state.units.filter(u => u.alive && u.faction === side &&
    (selected.has(u.id) || (!aim && pending.some(c => (c.orderType === 'FIRE' || c.orderType === 'SMOKE_FIRE') && c.unitIds.includes(u.id)))));
  if (!controls.proposal) tacticalPreview(ctx,state,shooters.filter(u=>selected.has(u.id)),targeting,pointer,pending,
    (x,z) => { const [sx,sy] = project(x,z); return {x:sx,y:sy}; },
    (p,label,color,risk,gap) => {
      const offset = gap+14*scale;
      tag(p.x,p.y+(p.y<offset+16*scale ? offset : -offset),label,color);
    });
  drawFireLanes(ctx,state,shooters,pending,aim,(x,z) => {
    const [sx,sy] = project(x,z);
    return {x:sx,y:sy,visible:true};
  },(end,label,color,risk,gap) => {
    const dy = gap+13*scale;
    tag(end.x,end.y+(end.y < dy+13*scale ? dy : -dy),label,color);
  },side,controls.suggestion);
  ctx.restore();
  return contacts.concat(labels);
}
