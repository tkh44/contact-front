import { convoyLocation } from './convoyPanel.js';
import { isAxle } from './scenario.js';
import { previewOrders } from './objectiveOrders.js';
import { drawGarrison } from './garrisonView.js';
import { tacticalPreview, plannedPoint } from './tacticalPreview.js';
import { vehicleAssaultPreview, drawEngagements, drawFireLanes, visibleEnemy } from './fieldMap.js';
import { strikeProfile } from './strikeProfile.js';
import { getUnitDefinition, CRATE_REACH } from './simCore.js';
import { missionFor } from './mission.js';
import { objectiveNames } from './commandPlan.js';

export function mapFireTarget(state, side, x, z) {
  let nearest, distance=9;
  for (const u of state.units) {
    if (!visibleEnemy(side,u)) continue;
    const d=Math.hypot(x-u.x,z-u.z);
    if (d<=distance) { nearest=u; distance=d; }
  }
  return nearest;
}

// The expanded map shares the minimap projection. Positions are in world metres.
export function drawOperations(ctx, state, controls, project) {
  const { side, selected, pointer, targeting, width } = controls;
  const pending=previewOrders(state,controls.pending);
  const proposedOrders=previewOrders(state,controls.proposal,pending);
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
  // Exact remaining stores would reveal an unseen enemy drawing supplies.
  // Show fixed cache sites and their pickup radius, independent of occupancy.
  if (!targeting && !controls.proposal) {
    ctx.save();
    for (const p of state.props) {
      if (p.kind !== 'crates') continue;
      const [x,y] = project(p.x,p.z);
      labels.push({crate:p,x,y,hw:10*scale,hh:8*scale});
      const empty = p.ammoRemaining < 1 && state.units.some(u=>u.alive && u.faction===side &&
        Math.hypot(u.x-p.x,u.z-p.z) <= CRATE_REACH);
      ctx.strokeStyle = empty ? '#b4ab9e88' : '#80edaba6';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x,y,CRATE_REACH*m,0,Math.PI*2);
      ctx.stroke();
      ctx.fillStyle = '#0f2920';
      ctx.fillRect(x-10*scale,y-8*scale,20*scale,16*scale);
      ctx.strokeStyle = empty ? '#998f84' : '#9af5b6';
      ctx.lineWidth = 1.6*scale;
      ctx.strokeRect(x-8*scale,y-6*scale,16*scale,12*scale);
      ctx.beginPath();
      for (const dir of [-1,1]) {
        ctx.moveTo(x-dir*8*scale,y-6*scale);
        ctx.lineTo(x+dir*8*scale,y+6*scale);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const [index,vl] of state.vls.entries()) {
    const [x,y] = project(vl.x,vl.z);
    const color = isAxle && vl.contested ? '#ffac61' : vl.owner === 'orelia' ? '#ffda6c' : vl.owner === 'severia' ? '#ff9989' : '#ffffef';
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
    const task = isAxle ? 0 : 1 + tasks.findIndex(t => t.vl === index);
    // A label is itself a move target. Keep it off the crate markers
    // and leave room for a right-click, including on narrow maps.
    const caption=isAxle ? vl.name+' · '+convoyLocation(vl) : objectiveNames[index]+'  '+vl.points+(vl.contested?' !':'');
    const hw=(ctx.measureText(caption).width+12+(task?26*scale:0))/2;
    const tx=Math.max(hw+2,Math.min(width-hw-2,x+sign*(radius+hw+6*scale)));
    const ty=[0,-32,32,-64,64].map(d=>y+d*scale).find(cy=>!labels.some(l=>
      Math.abs(tx-l.x)<hw+l.hw+4 && Math.abs(cy-l.y)<14*scale+l.hh));
    tag(tx,ty ?? y,caption,color,vl,task);
  }

  for (const u of state.units) {
    if (!u.alive || u.carrierId || u.faction !== side) continue;
    const legs = proposedOrders.filter(c => c.unitIds.includes(u.id));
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
    if (u.faction !== side || !u.alive || u.carrierId) continue;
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
    if (u.isConvoy) labels.push({x:xi,y:yi,hw,hh});
    else contacts.push({x:xi, y:yi, unitId:u.id, hw, hh});
    const color = u.isConvoy ? '#94f4d1' : side === 'orelia' ? '#ffda6c' : '#ff9989';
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
    const id = u.isConvoy ? 'T'+u.truckNumber : u.id.split('_').pop().padStart(2,'0');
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
  for (const cmd of [...pending, ...proposedOrders]) if (cmd.cmd === 'CALL_OFFMAP') {
    const eta = strikeProfile(side,cmd.strikeKind).delaySec + (cmd.delayTicks || 0) / controls.tickRate;
    const caption = cmd.delayTicks ? 'Smoke in ' + Math.round(eta) + ' s' : 'Planned';
    strike(cmd.x,cmd.z,cmd.strikeKind,caption);
  }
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
  if (targeting==='ASSAULT' && pointer) {
    const vehicle=mapFireTarget(state,side,pointer.x,pointer.z);
    if (vehicle?.isVehicle) {
      const {label,risk}=vehicleAssaultPreview(state,side,shooters.filter(u=>selected.has(u.id)),vehicle);
      const [x,y]=project(vehicle.x,vehicle.z);
      tag(x,y-30*scale,label,risk?'#ff977c':'#a1edbc');
    }
  }
  drawFireLanes(ctx,state,shooters,pending,aim,(x,z) => {
    const [sx,sy] = project(x,z);
    return {x:sx,y:sy,visible:true};
  },(end,label,color,risk,gap) => {
    const dy = gap+13*scale;
    tag(end.x,end.y+(end.y < dy+13*scale ? dy : -dy),label,color);
  },side,controls.suggestion);
  if (pointer && !targeting && !controls.proposal) {
    const site=labels.find(l=>l.crate && Math.hypot(pointer.x-l.crate.x,pointer.z-l.crate.z)<CRATE_REACH);
    if (site) tag(site.x,site.y-29*scale,'Ammo · Stop within 16 m','#9af5b6');
  }
  ctx.restore();
  return contacts.concat(labels);
}
