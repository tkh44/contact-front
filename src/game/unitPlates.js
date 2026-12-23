// Unit cards use the same designators as the roster. Resolve their screen-space
// footprints before drawing leaders so a dense formation stays selectable.
import { projectedDriver, pumpLabel } from './convoyPanel.js';
import { assaultSeconds } from './armor.js';
import { SIM_TICK_RATE } from './simCore.js';
const ink = '#101718';
const paper = '#fff9e7';
const font = '700 12px system-ui, sans-serif';
const widths = new Map();
const badgeFont = '700 10.5px system-ui, sans-serif';
const badgeWidths = new Map();
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const intersects = (a,b) => a.x < b.x+b.w+3 && a.x+a.w+3 > b.x && a.y < b.y+b.h+3 && a.y+a.h+3 > b.y;
const roleNames = {
  mortar_light: 'Light mortar', mortar_medium: 'Med. mortar', at_gun: 'AT gun', field_gun: 'Field gun',
  officer_drone: 'Command', infantry: 'Rifles', breach: 'Breach', atgm: 'ATGM', btr: 'Carrier',
  cavalry:'Cavalry', ifv: 'IFV', tank: 'Tank', scout: 'Scouts', support: 'MG team', recon: 'Recon car', engineer: 'Engineers'
};

const codes = {
  mortar_light: 'LM', mortar_medium: 'MM', at_gun: 'ATG', field_gun: 'FG',
  officer_drone: 'HQ', infantry: 'RFL', breach: 'CQB', atgm: 'AT', btr: 'APC',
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
  const passenger = view._latestState?.units?.find(t => t.id === passengerId)
    ?? view._unitRecords.get(passengerId)?.unitData;
  const occupied = passenger ? clamp(passenger.aliveCount ?? passenger.maxCount ?? 0, 0, seats) : seats;
  const passengerName = passenger ? unitLabel(passenger) : passengerId.split('_').pop();
  return {loaded:true, seats, occupied, passengerId, passengerName, text:`${occupied}/${seats} · ${passengerName}`};
}

function measureBadge(ctx, {text, seats}) {
  if (!badgeWidths.has(text)) {
    ctx.font = badgeFont;
    badgeWidths.set(text, Math.ceil(ctx.measureText(text).width));
    ctx.font = font;
  }
  // Allow at least four pixels per pip, two between seats and six on either end.
  return Math.max(badgeWidths.get(text), seats*6-2) + 12;
}

function drawTransportBadge(ctx, x, y, w, {loaded, seats, occupied, text}, hot) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x+.5,y+1.5,w-1,20,6);
  ctx.fillStyle = loaded ? (hot ? '#10523c' : '#113a2f') : (hot ? '#d7e3e4' : '#192427');
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = loaded ? '#5cf2b4' : '#648086';
  ctx.stroke();
  ctx.font = badgeFont;
  ctx.textAlign = 'center';
  ctx.fillStyle = loaded ? (hot ? '#ffffff' : '#eafff6') : (hot ? ink : '#b8d0d4');
  ctx.fillText(text,x+w/2,y+8.3);

  const step = Math.min(10,Math.floor((w-12+2)/seats));
  const start = x + Math.round((w-(step*seats-2))/2);
  for (let i=0; i<seats; i++) {
    const px = start + i*step;
    ctx.fillStyle = i<occupied ? (hot ? '#9cffd4' : '#67f5ba') : '#0a161aaa';
    ctx.fillRect(px,y+15.8,step-2,3.2);
    if (i>=occupied) {
      ctx.strokeStyle = '#b8d0d480';
      ctx.strokeRect(px+.5,y+16.3,step-3,2.2);
    }
  }
  ctx.restore();
}

// Search nearest to the unit first. If all nearby positions are busy, prefer
// a free position further out to an overlapping or unclickable marker.
export function placePlate(point, w, h, gap, screen, blocked, centers) {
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
        const x = point.x + sign*gap - (sign < 0 ? w : 0);
        if ((i || side < 0) && fit(x,point.y-h/2+side*offset)) return box;
      }
    }
  }
  // A group can be behind a HUD panel. Search outward in columns before
  // sacrificing a model centre or dropping a clickable unit altogether.
  for (let col=1; col<=4; col++) {
    for (const sign of [-1,1]) {
      const x = point.x + sign*(gap+col*(w+4)) - (sign < 0 ? w : 0);
      for (let j=0; j<15; j++) {
        const dy = Math.ceil(j/2)*(j%2 ? -1 : 1)*(h+4);
        if (fit(x,point.y-h/2+dy)) return box;
      }
    }
  }
  return fallback;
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
  entries.sort((a,b) => Number(b.rec.selected)-Number(a.rec.selected));
  const plates = view._plateHits;
  plates.length = 0;
  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'middle';
  for (const {rec, u, point, radius} of entries) {
    const own = u.faction === view.playerFaction;
    const color = u.isConvoy ? '#94f4d1' : u.faction === 'orelia' ? '#ffce4a' : '#ff7769';
    const callsign = u.isConvoy ? 'T'+u.truckNumber : own ? u.id.split('_').pop().padStart(2,'0') : 'EN';
    let compact = view.camHeight >= 175 && !rec.selected;
    if (!compact && !rec.selected && entries.length >= 9) {
      let nearby = 0;
      for (const entry of entries) {
        if (Math.abs(entry.point.x-point.x)<105 && Math.abs(entry.point.y-point.y)<75 && ++nearby >= 4) {
          compact = true;
          break;
        }
      }
    }
    // The useful moment to move is when the opposing squad is pinned.
    // Keep that visible at tactical zoom, without revealing hidden orders.
    const pressure = { Cowering:'Suppressed', Pinned:'Pinned', Panicked:'Panicked', Routed:'Routed' }[u.moraleState];
    const action = u.assaultTicks ? (own ? 'Charge ' : 'Assault ')+Math.ceil(assaultSeconds(u)-u.assaultTicks/SIM_TICK_RATE)+'s'
      : u.immobilized ? 'Tracks out' + (u.stunnedTicks ? ' · Stun '+Math.ceil(u.stunnedTicks/SIM_TICK_RATE)+'s' : '') : u.stunnedTicks ? 'Stunned '+Math.ceil(u.stunnedTicks/SIM_TICK_RATE)+'s' : '';
    const alert = action || pressure || (!own ? '' : u.breach ? 'Clearing' : u.abandoned ? 'Crew' : u.moraleState !== 'Stable' ? u.moraleState : u.repairingId ? 'Repair' : u.boardTargetId ? 'Boarding' : u.holdFire ? 'Ambush' : '');
    const tracked = !own && view._unitRecords.get(view.followId)?.unitData.autoTargetId === u.id;
    const name = compact && !tracked ? (codes[u.variant || u.modelKey] || u.shortName) : unitLabel(u);
    let label = name + (alert && (!compact || pressure || action || alert === 'Boarding') ? ' · ' + alert : '');
    if (u.isConvoy) {
      const {status,route,planned} = projectedDriver(u,view.plannedOrders || []);
      const driver = u.immobilized ? 'Disabled' : status==='held' ? 'Held' :
        route==='west' ? 'West' : route==='east' ? 'East' : 'Ready';
      label = (!planned && pumpLabel(u)) || (planned ? 'Plan · ' : 'Fuel · ')+driver;
    }
    if (!widths.has(label)) widths.set(label, Math.ceil(ctx.measureText(label).width));
    const transportBadge = describeTransportBadge(view, u, own);
    const badgeWidth = transportBadge ? measureBadge(ctx,transportBadge) : 0;
    const plateWidth = widths.get(label) + 42 + (transportBadge ? badgeWidth + 2 : 0);
    const box = placePlate(point, plateWidth, 26, radius + 7, screen, blocked, centers);
    if (!box) continue;
    blocked.push(box);
    const {x,y,w:width,h:height} = box;
    const hot = rec.selected || hovered === u.id;
    const tx = clamp(point.x,x,x+width);
    const ty = clamp(point.y,y,y+height);
    const distance = Math.max(1,Math.hypot(tx-point.x,ty-point.y));
    const inset = Math.min(radius * .66,distance-1)/distance;
    ctx.beginPath();
    ctx.moveTo(point.x+(tx-point.x)*inset,point.y+(ty-point.y)*inset);
    ctx.lineTo(tx,ty);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#101313be';
    ctx.stroke();
    ctx.strokeStyle = hot ? paper : color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    plates.push({...box, rec, label, callsign, color, hot, transportBadge, badgeWidth});
  }

  for (const {x,y,w,rec,label,callsign,color,hot,transportBadge,badgeWidth} of plates) {
    const u = rec.unitData;
    ctx.fillStyle = '#05080890';
    ctx.fillRect(x-2,y-1,w+4,30);
    ctx.fillStyle = hot ? paper : ink;
    ctx.fillRect(x,y,w,26);
    ctx.fillStyle = color;
    ctx.fillRect(x+1,y+1,26,21);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.fillText(callsign,x+14,y+11.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = hot ? ink : paper;
    ctx.fillText(label,x+33,y+11.5);
    if (transportBadge) drawTransportBadge(ctx,x+w-badgeWidth-2,y,badgeWidth,transportBadge,hot);
    const health = u.isVehicle ? u.hp / u.maxHp : u.aliveCount / u.maxCount;
    ctx.fillStyle = '#384040';
    ctx.fillRect(x,y+23,w,3);
    ctx.fillStyle = u.suppression > 55 || health < .3 ? '#ff603d' : color;
    ctx.fillRect(x,y+23,Math.round(w*clamp(health,0,1)),3);
    if (rec.selected) {
      ctx.strokeStyle = paper;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x-1,y-1,w+2,28);
    }
  }
  ctx.restore();
}
