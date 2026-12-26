// Unit cards use the same designators as the roster. Resolve their screen-space
// footprints before drawing leaders so a dense formation stays selectable.
import { projectedDriver, pumpLabel } from './convoyPanel.js';
import { assaultSeconds } from './armor.js';
import { getElevationAt } from './mapData.js';
import { passengerTeams, SIM_TICK_RATE } from './simCore.js';
const ink = '#101718';
const paper = '#fff9e7';
const font = '700 12px system-ui, sans-serif';
const compactFont = '700 11px system-ui, sans-serif';
const badgeFont = '700 10.5px system-ui, sans-serif';
const widths = new Map();
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const intersects = (a,b) => a.x < b.x+b.w+3 && a.x+a.w+3 > b.x && a.y < b.y+b.h+3 && a.y+a.h+3 > b.y;
const roleNames = {
  mortar_light: 'Light mortar', mortar_medium: 'Med. mortar', at_gun: 'AT gun', field_gun: 'Field gun',
  officer_drone: 'Command', infantry: 'Rifles', breach: 'Breach', atgm: 'ATGM', btr: 'Carrier',
  cavalry:'Cavalry', ifv: 'IFV', tank: 'Tank', scout: 'Scouts', support: 'MG team', recon: 'Recon car', engineer: 'Engineers'
};

const codes = {
  mortar_light: 'LM', mortar_medium: 'MM', at_gun: 'ATG', field_gun: 'FG',
  officer_drone: 'HQ', infantry: 'RFL', breach: 'CQB', atgm: 'ATGM', btr: 'APC',
  cavalry:'CAV', ifv: 'IFV', tank: 'MBT', scout: 'SCT', support: 'MG', recon: 'REC', engineer: 'ENG'
};

export function unitLabel(u) {
  if (u.isConvoy) return 'Fuel truck';
  return roleNames[u.variant || u.modelKey] || u.shortName;
}

export function describeTransportBadge(view, u, own) {
  if (!own || u.isConvoy || !(u.seats > 0)) return null;
  const {seats, passengerId} = u;
  if (!passengerId) {
    return {loaded:false, seats, occupied:0, passengerId:null, passengerName:null, text:`0/${seats}`};
  }
  const teams = view._latestState?.units ? passengerTeams(view._latestState,u) : [];
  if (!teams.length) {
    const lead=view._unitRecords.get(passengerId)?.unitData;
    if (lead) teams.push(lead);
  }
  const occupied = teams.length ? clamp(teams.reduce((n,t)=>n+(t.aliveCount ?? t.maxCount ?? 0),0),0,seats) : seats;
  const passengerName = teams.length>1 ? teams.length+' teams' :
    teams.length ? unitLabel(teams[0]) : passengerId.split('_').pop();
  return {loaded:true, seats, occupied, passengerId, passengerName, text:`${occupied}/${seats} · ${passengerName}`};
}

function textWidth(ctx, face, text) {
  let cache = widths.get(face);
  if (!cache) widths.set(face, cache = new Map());
  if (!cache.has(text)) {
    ctx.font = face;
    cache.set(text, Math.ceil(ctx.measureText(text).width));
  }
  return cache.get(text);
}

function badgeLabel(badge, compact) {
  return compact ? badge.occupied+'/'+badge.seats : badge.text;
}

function drawTransportBadge(ctx, x, y, w, badge, hot, compact) {
  const {loaded, seats, occupied} = badge;
  ctx.save();
  ctx.beginPath();
  if (compact) ctx.roundRect(x+.5,y+.5,w-1,15,2);
  else ctx.roundRect(x+.5,y+1.5,w-1,20,6);
  ctx.fillStyle = loaded ? (hot ? '#10523c' : '#113a2f') : (hot ? '#d7e3e4' : '#192427');
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = loaded ? '#5cf2b4' : '#648086';
  ctx.stroke();
  ctx.font = badgeFont;
  ctx.textAlign = 'center';
  ctx.fillStyle = loaded ? (hot ? '#ffffff' : '#eafff6') : (hot ? ink : '#b8d0d4');
  ctx.fillText(badgeLabel(badge,compact),x+w/2,y+(compact ? 6 : 8.3));

  const gap = compact ? 1 : 2;
  const step = Math.min(10,Math.floor((w-(compact ? 4 : 12)+gap)/seats));
  const start = x + Math.round((w-(step*seats-gap))/2);
  for (let i=0; i<seats; i++) {
    const px = start + i*step;
    ctx.fillStyle = i<occupied ? (hot ? '#9cffd4' : '#67f5ba') : compact ? '#648086' : '#0a161aaa';
    ctx.fillRect(px,y+(compact ? 12 : 15.8),step-gap,compact ? 2 : 3.2);
    if (!compact && i>=occupied) {
      ctx.strokeStyle = '#b8d0d480';
      ctx.strokeRect(px+.5,y+16.3,step-3,2.2);
    }
  }
  ctx.restore();
}

// Search nearest to the unit first. If all nearby positions are busy, prefer
// a free position further out to an overlapping or unclickable marker.
export function placePlate(point, w, h, gap, screen, blocked, centers, sideGap = gap) {
  if (w+6 > screen.w || h+6 > screen.h) return;
  const box = { x: 0, y: 0, w, h };
  let fallback;
  const fit = (x,y) => {
    if (y < 3 || y+h > screen.h-3) return false;
    box.x = Math.round(clamp(x,3,screen.w-w-3));
    box.y = Math.round(y);
    if (blocked.some(b => intersects(b,box))) return false;
    if (!centers.some(b => intersects(b,box))) return true;
    fallback ??= { ...box };
    return false;
  };
  // Try beside the unit as well as above/below, especially when a bottom
  // command panel or minimap would otherwise force a long vertical leader.
  for (let i=0; i<9; i++) {
    const offset = (h+4) * i;
    for (const side of [-1,1]) {
      const y = point.y + side * (gap + offset) - (side < 0 ? h : 0);
      if (fit(point.x-w/2,y)) return box;
      for (const sign of [-1,1]) {
        if (fit(point.x-w/2+sign*w*.72,y)) return box;
        const x = point.x + sign*sideGap - (sign < 0 ? w : 0);
        if ((i || side < 0) && fit(x,point.y-h/2+side*offset)) return box;
      }
    }
    // A .72-width shift cannot clear another card on the same row.
    // Fill adjacent columns before growing a long stack over the fight.
    if (centers.length) {
      for (const side of [-1,1]) {
        const y = point.y + side * (gap + offset) - (side < 0 ? h : 0);
        for (const sign of [-1,1]) {
          if (fit(point.x-w/2+sign*(w+4),y)) return box;
        }
      }
    }
  }
  // A group can be behind a HUD panel. Search outward in columns before
  // sacrificing a model centre or dropping a clickable unit altogether.
  for (let col=1; col<=4; col++) {
    for (const sign of [-1,1]) {
      const x = point.x + sign*(sideGap+col*(w+4)) - (sign < 0 ? w : 0);
      for (let j=0; j<15; j++) {
        const dy = Math.ceil(j/2)*(j%2 ? -1 : 1)*(h+4);
        if (fit(x,point.y-h/2+dy)) return box;
      }
    }
  }
  return fallback;
}

// Count neighbors on screen, including enemies. Even three squads at a
// doorway can crowd one another when the rest of the map is out of view.
function crowded(point, entries) {
  let neighbors = 0;
  for (const other of entries) {
    if (other.point === point) continue;
    if (Math.abs(other.point.x-point.x)<110 && Math.abs(other.point.y-point.y)<75 && ++neighbors===2) return true;
  }
  return false;
}

function drawLeader(ctx, point, radius, {x,y,w,h}, color, quiet) {
  const tx = clamp(point.x,x,x+w);
  const ty = clamp(point.y,y,y+h);
  const distance = Math.max(1,Math.hypot(tx-point.x,ty-point.y));
  const inset = Math.min(radius * .66,distance-1)/distance;
  ctx.beginPath();
  ctx.moveTo(point.x+(tx-point.x)*inset,point.y+(ty-point.y)*inset);
  ctx.lineTo(tx,ty);
  ctx.lineWidth = quiet ? 2 : 3;
  ctx.strokeStyle = quiet ? '#10131388' : '#101313be';
  ctx.stroke();
  ctx.strokeStyle = quiet ? color+'ac' : color;
  ctx.lineWidth = quiet ? 1 : 1.4;
  ctx.stroke();
}

// The compact face sits inside a taller, collision-tested pointer target.
// Keep leaders attached to the visible edge, including on side placements.
function drawCard(ctx, {face,rec,label,callsign,color,hot,compact,threat,transportBadge,badgeWidth}) {
  const {x,y,w,h} = face;
  const u = rec.unitData;
  const bar = compact ? 2 : 3;
  const body = h-bar;
  const chip = compact ? 20 : 26;
  ctx.font = compact ? compactFont : font;
  ctx.fillStyle = compact && threat && !hot ? color : '#05080890';
  if (compact) ctx.fillRect(x-1,y-1,w+2,h+2);
  else ctx.fillRect(x-2,y-1,w+4,h+4);
  ctx.fillStyle = hot ? paper : compact ? '#101718e8' : ink;
  ctx.fillRect(x,y,w,h);
  ctx.fillStyle = color;
  ctx.fillRect(x+1,y+1,chip,body-2);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.fillText(callsign,x+1+chip/2,y+body/2);
  ctx.textAlign = 'left';
  ctx.fillStyle = hot ? ink : paper;
  ctx.fillText(label,x+(compact ? 24 : 33),y+body/2);
  if (transportBadge) drawTransportBadge(ctx,x+w-badgeWidth-2,y,badgeWidth,transportBadge,hot,compact);
  const health = u.isVehicle ? u.hp / u.maxHp : u.aliveCount / u.maxCount;
  ctx.fillStyle = '#384040';
  ctx.fillRect(x,y+body,w,bar);
  ctx.fillStyle = u.suppression > 55 || health < .3 ? '#ff603d' : color;
  ctx.fillRect(x,y+body,Math.round(w*clamp(health,0,1)),bar);
  if (rec.selected) {
    ctx.strokeStyle = paper;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x-1,y-1,w+2,h+2);
  }
}

// Contact reports are deliberately separate from selectable plates. Even
// while two teams contest an entrance, obscured targets cannot be locked.
function drawObscuredContacts(view,ctx,blocked,centers,screen) {
  const state=view._latestState, side=view.playerFaction;
  if (state?.phase!=='battle' || state.done) return;
  for (const u of state.units || []) {
    if (u.faction===side || (side==='orelia'?u.spottedByOrelia:u.spottedBySeveria)) continue;
    const close=u.alive && !u.carrierId && u.entranceContact;
    const last=u.lastKnownPos?.[side];
    // A lost marker uses only the recorded position, never the unit's path.
    if (!close && (!last || state.tick-last.tick>=4*SIM_TICK_RATE ||
        !state.smokes?.some(sm=>sm.density>=.25 &&
          (sm.x-last.x)**2+(sm.z-last.z)**2<=sm.radius**2))) continue;
    const {x,z}=close ? u : last;
    const p=view.worldToScreen(x,getElevationAt(x,z)+1.5,z);
    if (!p.visible || p.x<0 || p.y<0 || p.x>screen.w || p.y>screen.h) continue;
    const text=close ? 'EN · IN CONTACT' : '?  LAST SEEN';
    const color=close ? '#ff9c81' : '#d5c7ad';
    const box=placePlate(p,textWidth(ctx,badgeFont,text)+14,19,24,screen,blocked,centers);
    if (!box) continue;
    blocked.push(box);
    ctx.save();
    if (!close) ctx.globalAlpha=.86*clamp(4-(state.tick-last.tick)/SIM_TICK_RATE,0,1);
    ctx.setLineDash([3,3]);
    drawLeader(ctx,p,4,box,color,true);
    ctx.fillStyle=ink;
    ctx.fillRect(box.x,box.y,box.w,box.h);
    ctx.strokeStyle=color;
    ctx.strokeRect(box.x,box.y,box.w,box.h);
    ctx.fillStyle=color;
    ctx.font=badgeFont;
    ctx.textAlign='center';
    ctx.fillText(text,box.x+box.w/2,box.y+box.h/2);
    ctx.restore();
  }
}

export function drawUnitPlates(view, ctx, blocked, w, h) {
  const screen = { w,h };
  const entries = [];
  const centers = [];
  const hovered = view.rosterHoverId || view._hoverWorld.hoverUnitId;
  const scale = h / Math.max(24,view.camHeight);
  for (const rec of view._unitRecords.values()) {
    if (!rec.root.visible || rec.isDead || !rec.unitData || rec.unitData.carrierId) continue;
    const u = rec.unitData;
    if (u.entranceContact && u.faction!==view.playerFaction &&
        !(view.playerFaction==='orelia'?u.spottedByOrelia:u.spottedBySeveria)) continue;
    // Keep all enemy, convoy and warning cards. A quiet map still lets
    // players inspect any friendly by pointing at its model or roster row.
    if (view.quietLabels && u.faction === view.playerFaction && !rec.selected &&
        u.id !== hovered && !u.isConvoy && u.moraleState === 'Stable' &&
        !u.immobilized && !u.stunnedTicks && !u.assaultTicks && !u.breach &&
        !u.boardTargetId && !u.abandoned && !(u.suppression > 55)) continue;
    const p = rec.displayCenter || rec.root.position;
    const point = view.worldToScreen(p.x,p.y+1,p.z);
    if (!point.visible || point.x < -6 || point.x > w+6 || point.y < -6 || point.y > h+6) continue;
    // Keep the marker off helmets and roof weapons in close inspection.
    const close = clamp((25-view.camHeight)/16,0,1);
    const radius = clamp(scale * (u.isVehicle ? 5.2 : 3.5),13,86) +
      close * h * (u.isVehicle ? .16 : .128);
    centers.push({ x:point.x-radius, y:point.y-radius, w:2*radius, h:2*radius });
    entries.push({ rec, u, point, radius });
  }
  // Keep draw order stable across mouse movement. A hover must never move
  // or resize the button under the pointer.
  entries.sort((a,b) => Number(!!b.rec.selected)-Number(!!a.rec.selected));
  const plates = view._plateHits;
  plates.length = 0;
  let reveal;
  ctx.save();
  ctx.textBaseline = 'middle';
  for (const {rec, u, point, radius} of entries) {
    const own = u.faction === view.playerFaction;
    const color = u.isConvoy ? '#94f4d1' : u.faction === 'orelia' ? '#ffce4a' : '#ff7769';
    const callsign = u.isConvoy ? 'T'+u.truckNumber : own ? u.id.split('_').pop().padStart(2,'0') : 'EN';
    const compact = !rec.selected && (view.camHeight >= 175 || crowded(point,entries));
    // The useful moment to move is when the opposing squad is pinned.
    // Keep that visible at tactical zoom, without revealing hidden orders.
    const pressure = { Cowering:'Suppressed', Pinned:'Pinned', Panicked:'Panicked', Routed:'Routed' }[u.moraleState];
    const action = u.assaultTicks ? (own ? 'Charge ' : 'Assault ')+Math.ceil(assaultSeconds(u)-u.assaultTicks/SIM_TICK_RATE)+'s'
      : u.immobilized ? 'Tracks out' + (u.stunnedTicks ? ' · Stun '+Math.ceil(u.stunnedTicks/SIM_TICK_RATE)+'s' : '') : u.stunnedTicks ? 'Stunned '+Math.ceil(u.stunnedTicks/SIM_TICK_RATE)+'s' : '';
    const alert = action || pressure || (!own ? '' : u.breach ? 'Clearing' : u.assaultSupport?.hold || (u.assaultSupport && u.order==='IDLE') ? 'Covering' : u.abandoned ? 'Crew' : u.moraleState !== 'Stable' ? u.moraleState : u.repairingId ? 'Repair' : u.boardTargetId ? 'Boarding' : u.holdFire ? 'Ambush' : '');
    const tracked = !own && view._unitRecords.get(view.followId)?.unitData?.autoTargetId === u.id;
    const threat = !own && !u.isConvoy && (tracked || u.assaultTicks > 0 || u.firingRevealTicks > 0);
    const role = unitLabel(u);
    const name = compact && !tracked ? (codes[u.variant || u.modelKey] || role) : role;
    let label = name + (alert && (!compact || pressure || action || alert === 'Boarding') ? ' · ' + alert : '');
    if (u.isConvoy) {
      const {status,route,planned} = projectedDriver(u,view.plannedOrders || []);
      const driver = u.immobilized ? 'Disabled' : status==='held' ? 'Held' :
        route==='west' ? 'West' : route==='east' ? 'East' : 'Ready';
      label = (!planned && pumpLabel(u)) || (planned ? 'Plan · ' : 'Fuel · ')+driver;
    }
    const transportBadge = describeTransportBadge(view, u, own);
    let badgeWidth = 0;
    if (transportBadge) {
      const text = textWidth(ctx,badgeFont,badgeLabel(transportBadge,compact));
      // Minimum pitch for the row of seats, even on an empty eight-seater.
      badgeWidth = compact ? Math.max(text+6,transportBadge.seats*3+3)
        : Math.max(text+12,transportBadge.seats*6+10);
    }
    const plateWidth = textWidth(ctx,compact ? compactFont : font,label) +
      (compact ? 28 : 42) + (badgeWidth ? badgeWidth+2 : 0);
    const box = placePlate(point,plateWidth,compact ? 24 : 26,radius+(compact ? 4 : 7),screen,blocked,centers);
    if (!box) continue;
    blocked.push(box);
    const hot = rec.selected || hovered === u.id;
    const face = compact ? {...box,y:box.y+3,h:18} : box;
    plates.push({...box, face, rec, label, callsign, color, hot, compact, threat, transportBadge, badgeWidth});
    drawLeader(ctx,point,radius,face,hot ? paper : color,compact && !hot && !threat);

    if (compact && hot) {
      // Types such as IFV already use their full abbreviation at overview.
      const fullName = name === role && u.shortName ? u.shortName : role;
      const detail = u.isConvoy ? role+' · '+label : fullName+(alert ? ' · '+alert : '');
      if (detail !== label || transportBadge?.loaded) {
        const text = callsign+'  '+detail+(transportBadge?.loaded ? ' · '+transportBadge.text : '');
        reveal = {text,color,anchor:{x:box.x+box.w/2,y:box.y+box.h/2},sideGap:box.w/2+4};
      }
    }
  }

  // Reserve the readout only after every button is placed. Map and roster
  // hover share the same detail without moving any click or drag targets.
  if (reveal) {
    const {text,color,anchor} = reveal;
    const box = placePlate(anchor,textWidth(ctx,font,text)+16,22,15,screen,blocked,centers,reveal.sideGap);
    if (box) {
      blocked.push(box);
      drawLeader(ctx,anchor,0,box,paper,false);
      ctx.fillStyle = ink;
      ctx.fillRect(box.x,box.y,box.w,box.h);
      ctx.fillStyle = color;
      ctx.fillRect(box.x,box.y,3,box.h);
      ctx.font = font;
      ctx.textAlign = 'left';
      ctx.fillStyle = paper;
      ctx.fillText(text,box.x+9,box.y+11);
    }
  }
  drawObscuredContacts(view,ctx,blocked,centers,screen);
  for (const plate of plates) drawCard(ctx,plate);
  ctx.restore();
}
