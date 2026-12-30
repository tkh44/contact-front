import { friendlyBlastRisk } from './blastRisk.js';
import { movementPreview, assaultRoutePreview } from './movementPreview.js';
import { convoyLocation } from './convoyPanel.js';
import { isAxle, mapId } from './scenario.js';
import { PONTOON_BOUNDS } from './mapData.js';
import { previewOrders } from './objectiveOrders.js';
import { drawGarrison } from './garrisonView.js';
import { garrisonSites } from './garrison.js';
import { tacticalPreview, plannedRoutes } from './tacticalPreview.js';
import { vehicleAssaultPreview, drawEngagements, drawFireLanes, mortarPreview, visibleEnemy } from './fieldMap.js';
import { markRun } from './strafeAim.js';
import { airPlan, drawRun, showStrike, passLabel } from './airSupport.js';
import { strikeProfile } from './strikeProfile.js';
import { contactAssaultBlocked, contactAssaultPlan, getUnitDefinition, isInsideBuilding, CRATE_REACH } from './simCore.js';
import { missionFor } from './mission.js';
import { crossingSites, crossingStatus } from './campaignHud.js';
import { objectiveLabel } from './commandPlan.js';

export function mapFireTarget(state, side, x, z) {
  let nearest, distance=9;
  for (const u of state.units) {
    if (!visibleEnemy(side,u)) continue;
    const d=Math.hypot(x-u.x,z-u.z);
    if (d<=distance) { nearest=u; distance=d; }
  }
  return nearest;
}

// Both order surfaces describe the same lead and covering teams as X.
export function contactAssaultPreview(state, side, group, target, queue) {
  const plan = contactAssaultPlan(state, side, group, target, queue);
  if (!plan) {
    const blocked = contactAssaultBlocked(state, side, group, target, queue);
    return {label:blocked ? 'SMOKE BLOCKS APPROACH' : 'SELECT READY INFANTRY', color:'#ff977c'};
  }
  const n = plan.cover.length;
  return {lead:plan.lead, label:n ? 'CLOSE · '+n+' COVERING' : 'CLOSE · NO COVER FIRE',
    color:n ? '#a1edbc' : '#ffb274'};
}

// The expanded map shares the minimap projection. Positions are in world metres.
export function drawOperations(ctx, state, controls, project) {
  const { side, selected, pointer, targeting, width } = controls;
  const paths=plannedRoutes(state,controls.pending,controls.proposal);
  const pending=previewOrders(state,controls.pending);
  const proposedOrders=previewOrders(state,controls.proposal,pending);
  const m = width / 960;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'middle';
  const scale = Math.min(1.7, Math.max(1, 760 / (controls.displayWidth || width)));
  ctx.font = 'bold ' + Math.round(15 * scale) + 'px system-ui, sans-serif';
  const labels = [];
  const route = crossingSites(state.campaign);
  const tasks = state.campaign ? [] : missionFor(side).tasks;
  // Keep the approach readable behind a single, calibrated firing envelope.
  // The impact preview is still computed for every shooter in a group.
  const support = mortarPreview(state,side,controls.supportOrders || controls.pending,targeting,pointer);
  controls.onSupportAim?.(support?.aim || null);
  const piece = support ? support.rangeCrew : state.units.find(u=>selected.has(u.id) && u.alive && u.faction===side &&
    !u.abandoned && (u.crewWeapon==='mortar'||u.crewWeapon==='gun'));
  if (piece && !controls.proposal && (support || !targeting || targeting==='SMOKE_FIRE' || targeting==='FIRE')) {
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
    if (route && !route.includes(vl.id)) continue;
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
    const name = objectiveLabel(index,state.campaign);
    const caption = route ? name+' · '+crossingStatus(state.campaign,vl)
      : isAxle ? vl.name+' · '+convoyLocation(vl)
      : name+(state.campaign ? '' : '  '+vl.points)+(vl.contested?' !':'');
    const hw=(ctx.measureText(caption).width+12+(task?26*scale:0))/2;
    const tx=Math.max(hw+2,Math.min(width-hw-2,x+sign*(radius+hw+6*scale)));
    const ty=[0,-32,32,-64,64].map(d=>y+d*scale).find(cy=>!labels.some(l=>
      Math.abs(tx-l.x)<hw+l.hw+4 && Math.abs(cy-l.y)<14*scale+l.hh));
    tag(tx,ty ?? y,caption,color,vl,task);
  }

  // The engineer crossing has no victory ring. Render its deck crisply against
  // the river and add a subtle survey label matching Span / Ford without a capture ring.
  if (mapId === 'siversk') {
    const pontoon = PONTOON_BOUNDS;
    const [x0,y0] = project(pontoon.minX,pontoon.minZ);
    const [x1,y1] = project(pontoon.maxX,pontoon.maxZ);
    const [x,y] = project(pontoon.centerX,(pontoon.minZ+pontoon.maxZ)/2);
    const rx = Math.min(x0,x1), ry = Math.min(y0,y1);
    const rw = Math.max(4,Math.abs(x1-x0)), rh = Math.max(8,Math.abs(y1-y0));
    ctx.save();
    ctx.fillStyle = '#6c7e6a';
    ctx.fillRect(rx,ry,rw,rh);
    ctx.fillStyle = '#293a35';
    for (let z=pontoon.minZ+8; z<pontoon.maxZ-4; z+=8) {
      const [,py] = project(pontoon.centerX,z);
      ctx.fillRect(rx+1,py-0.7,rw-2,1.4);
    }
    ctx.strokeStyle = '#daf4ec';
    ctx.lineWidth = Math.max(1.5,1.6*scale);
    ctx.beginPath();
    ctx.moveTo(rx,ry); ctx.lineTo(rx,ry+rh);
    ctx.moveTo(rx+rw,ry); ctx.lineTo(rx+rw,ry+rh);
    ctx.stroke();
    ctx.fillStyle = '#d4eee5';
    ctx.fillRect(rx-2,ry-1.5,rw+4,3);
    ctx.fillRect(rx-2,ry+rh-1.5,rw+4,3);

    ctx.font = 'bold '+Math.round(14*scale)+'px system-ui, sans-serif';
    const text = 'Pontoon', hw = ctx.measureText(text).width/2 + 6*scale, hh = 11*scale;
    const occupied = state.units.filter(u=>u.alive && !u.carrierId &&
      (u.faction===side || visibleEnemy(side,u))).map(u=>project(u.x,u.z));
    let placed = false;
    for (const dy of [0,-26,26]) {
      const cy = y + dy*scale;
      if (cy-hh < 2 || cy+hh > ctx.canvas.height-2) continue;
      for (const sign of [1,-1]) {
        const cx = x + sign*(hw+21*scale);
        if (cx-hw<2 || cx+hw>width-2 || occupied.some(([ux,uy])=>
            Math.abs(cx-ux)<hw+14*scale && Math.abs(cy-uy)<hh+11*scale) ||
            labels.some(l=>Math.abs(cx-l.x)<hw+l.hw && Math.abs(cy-l.y)<hh+l.hh)) continue;
        ctx.lineWidth = 1.4*scale;
        ctx.strokeStyle = '#afe1d7cc';
        ctx.beginPath();
        ctx.moveTo(x+sign*(rw*.5+2),y);
        ctx.lineTo(cx-sign*hw,cy);
        ctx.stroke();
        ctx.fillStyle = '#101717ef';
        ctx.fillRect(cx-hw,cy-hh,2*hw,2*hh);
        ctx.strokeStyle = '#9ce4d588';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx-hw+0.5,cy-hh+0.5,2*hw-1,2*hh-1);
        ctx.fillStyle = '#cef6ec';
        ctx.fillText(text,cx-hw+6*scale,cy);
        labels.push({x:cx,y:cy,hw,hh});
        placed = true;
        break;
      }
      if (placed) break;
    }
    ctx.restore();
  }

  for (const u of state.units) {
    if (!u.alive || u.carrierId || u.faction !== side) continue;
    const legs = proposedOrders.filter(c => c.unitIds.includes(u.id));
    const proposed = legs?.length;
    if (!proposed && !selected.has(u.id) && !pending.some(c => c.cmd === 'ORDER_UNITS' && c.unitIds.includes(u.id))) continue;
    const route = paths?.get(u.id) ?? u.waypoints;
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
  // Match buildingAt() in the map click handler, including field posts.
  const hover = pointer && (targeting === 'ASSAULT'
    ? garrisonSites(state).find(b => b.garrisonable && b.state !== 'rubbled' && isInsideBuilding(b,pointer.x,pointer.z))
    : state.buildings.find(b => isInsideBuilding(b,pointer.x,pointer.z,2)));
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
  const strike = (x,z,kind,caption,run) => {
    if (run?.flight==='strafe') {
      const plan=airPlan(side,x,z,true,run.axis);
      const locate=(x,z)=>{const [a,b]=project(x,z);return {x:a,y:b};};
      const danger=drawRun(ctx,state,side,plan,locate);
      if (run.preview) markRun(ctx,plan,locate,danger,scale);
      const [a,b]=project(plan.x,plan.z);
      tag(a,b+(b<90?1:-1)*(32*m+17*scale),danger?'Friendlies at risk':passLabel(state,run)+' · '+caption,'#ffca6a');
      return;
    }
    const { radius, scatter } = strikeProfile(side,kind);
    const [cx,cy] = project(x,z);
    const danger = kind === 'he' && friendlyBlastRisk(state,side,x,z,radius+scatter);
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
  for (const s of state.pendingStrikes) if (s.faction === side && showStrike(state,s)) {
    const remaining=((s.impactTick ?? s.nextShellTick)-state.tick)/controls.tickRate;
    strike(s.x,s.z,s.strikeKind,s.pass && remaining<=0 ? 'Guns' : Math.max(0,remaining).toFixed(1)+' s',s);
  }
  for (const cmd of [...pending, ...proposedOrders]) if (cmd.cmd === 'CALL_OFFMAP') {
    const eta = strikeProfile(side,cmd.strikeKind).delaySec + (cmd.delayTicks || 0) / controls.tickRate;
    const caption = cmd.delayTicks ? 'Smoke in ' + Math.round(eta) + ' s' : 'Planned';
    strike(cmd.x,cmd.z,cmd.strikeKind,caption,cmd);
  }
  if (pointer && targeting?.startsWith('OFFMAP_')) {
    const kind = targeting === 'OFFMAP_SMOKE' ? 'smoke' : 'he';
    strike(pointer.x,pointer.z,kind,strikeProfile(side,kind).delaySec+' s',targeting==='OFFMAP_STRAFE'?{flight:'strafe',axis:controls.airAxis,preview:true}:null);
  }
  const aiming = targeting === 'FIRE' && pointer;
  const aim = targeting === 'SMOKE_FIRE' && pointer ? {...pointer,smoke:true} : aiming && (mapFireTarget(state,side,pointer.x,pointer.z) || pointer);
  const shooters = state.units.filter(u => u.alive && u.faction === side &&
    (selected.has(u.id) || (!aim && pending.some(c => (c.orderType === 'FIRE' || c.orderType === 'SMOKE_FIRE') && c.unitIds.includes(u.id)))));
  const group=shooters.filter(u=>selected.has(u.id));
  function previewTag(x,y,label,color) {
    const hw=ctx.measureText(label).width/2+6;
    const cx=Math.max(hw+2,Math.min(width-hw-2,x));
    const free=[-29,29,-58,58].map(d=>y+d*scale).find(cy=>cy>13*scale &&
      cy<ctx.canvas.height-13*scale && ![...contacts,...labels].some(l=>
        Math.abs(cx-l.x)<hw+l.hw+2 && Math.abs(cy-l.y)<13*scale+l.hh));
    tag(cx,free ?? y+(y<40*scale?29:-29)*scale,label,color);
  }
  const strokeRoute = (origin, routePath, color) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(...project(origin.x,origin.z));
    for (const p of routePath) ctx.lineTo(...project(p.x,p.z));
    ctx.setLineDash([6,4]);
    ctx.strokeStyle=color;
    ctx.lineWidth=2;
    ctx.stroke();
    ctx.restore();
  };
  const mapTarget = pointer && (targeting==='ATTACK_MOVE' || targeting==='ASSAULT')
    ? mapFireTarget(state,side,pointer.x,pointer.z) : null;
  if (pointer && !controls.proposal && ['FAST_MOVE','ATTACK_MOVE','SNEAK','ASSAULT'].includes(targeting) &&
      !((targeting==='ATTACK_MOVE' || targeting==='ASSAULT') && mapTarget) &&
      !(targeting==='ASSAULT' && hover)) {
    const move=movementPreview(state,group,targeting,pointer,controls.pending,!!pointer.shiftKey);
    if (move) {
      const color=move.warning || !move.destination ? '#ffb357' : '#8af1d0';
      if (move.path.length) strokeRoute(move.unit,move.path,color);
      if (!move.cmd.objectiveId || move.warning) {
        const dest=move.destination||pointer;
        const [x,y]=project(dest.x,dest.z);
        previewTag(x,y,move.label,color);
      }
    }
  }
  if (!controls.proposal) tacticalPreview(ctx,state,group,targeting,pointer,pending,
    (x,z) => { const [sx,sy] = project(x,z); return {x:sx,y:sy}; },
    (p,label,color,risk,gap) => {
      const offset = gap+14*scale;
      tag(p.x,p.y+(p.y<offset+16*scale ? offset : -offset),label,color);
    });
  if (targeting==='ASSAULT' && pointer && !controls.proposal) {
    const target = mapTarget;
    if (target?.isVehicle) {
      const {label,risk} = vehicleAssaultPreview(state,side,group,target);
      const route = assaultRoutePreview(state,group,target,controls.pending,!!pointer.shiftKey,false);
      if (route?.path.length) {
        const color = risk ? '#ff977c' : '#a1edbc';
        strokeRoute(route.unit,route.path,color);
        const dest = route.destination || target;
        previewTag(...project(dest.x,dest.z),label+' · '+Math.round(route.distance)+' m',color);
      } else {
        previewTag(...project(target.x,target.z),risk ? label : 'NO ROUTE','#ff977c');
      }
    } else if (target && !target.garrisonBuildingId && !hover && group.length) {
      const preview = contactAssaultPreview(state,side,group,target,pointer.shiftKey);
      if (preview.lead) {
        const route = assaultRoutePreview(state,[preview.lead],target,controls.pending,!!pointer.shiftKey,true);
        if (route?.path.length) strokeRoute(preview.lead,route.path,preview.color);
      }
      previewTag(...project(target.x,target.z),preview.label,preview.color);
    }
  }
  drawFireLanes(ctx,state,shooters,pending,aim,(x,z) => {
    const [sx,sy] = project(x,z);
    return {x:sx,y:sy,visible:true};
  },(end,label,color,risk,gap) => {
    const dy = gap+13*scale;
    tag(end.x,end.y+(end.y < dy+13*scale ? dy : -dy),label,color);
  },side,controls.suggestion,support);
  if (pointer && !targeting && !controls.proposal) {
    const site=labels.find(l=>l.crate && Math.hypot(pointer.x-l.crate.x,pointer.z-l.crate.z)<CRATE_REACH);
    if (site) tag(site.x,site.y-29*scale,'Ammo · Stop within 16 m','#9af5b6');
  }
  ctx.restore();
  return contacts.concat(labels);
}
