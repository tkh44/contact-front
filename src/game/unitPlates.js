// Unit cards use the same designators as the roster. Resolve their screen-space
// footprints before drawing leaders so a dense formation stays selectable.
import { projectedDriver, pumpLabel } from './convoyPanel.js';
import { assaultSeconds } from './armor.js';
import { getElevationAt } from './mapData.js';
import { passengerTeams, SIM_TICK_RATE } from './simCore.js';
import { scoutSniper, scoutAiming } from './scoutView.js';
import { boardingQueue } from './transportView.js';
const ink = '#101718';
const paper = '#fff9e7';
// Two CSS-pixel sizes keep glyphs sharp and the measurement cache bounded.
const small = {
  font:'700 13px system-ui, sans-serif', compactFont:'700 12px system-ui, sans-serif',
  badgeFont:'700 11px system-ui, sans-serif', height:26, compactHeight:20, chip:26, compactChip:21
};
const large = {
  font:'700 15px system-ui, sans-serif', compactFont:'700 13px system-ui, sans-serif',
  badgeFont:'700 12px system-ui, sans-serif', height:30, compactHeight:22, chip:30, compactChip:24
};
const widths = new Map();
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const intersects = (a,b) => a.x < b.x+b.w+3 && a.x+a.w+3 > b.x && a.y < b.y+b.h+3 && a.y+a.h+3 > b.y;
const pressureNames = { Cowering:'Suppressed', Pinned:'Pinned', Panicked:'Panicked', Routed:'Routed' };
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
  if (u.abandoned && u.crewWeapon==='gun') return 'Gun crew';
  if (u.file) return 'Rifles '+u.file;
  const label=roleNames[u.variant || u.modelKey] || u.shortName;
  return u.campaignName && u.faction==='severia' ? u.campaignName+' · '+label : label;
}

export function describeTransportBadge(view, u, own) {
  if (!own || u.isConvoy || u.crewOut || !(u.seats > 0)) return null;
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
    if (cache.size >= 512) cache.clear();
    cache.set(text, Math.ceil(ctx.measureText(text).width));
  }
  return cache.get(text);
}

function badgeLabel(badge, compact) {
  const label = compact ? badge.occupied+'/'+badge.seats : badge.text;
  return badge.reserved ? label+' +'+badge.reserved+(compact ? '' : ' boarding') : label;
}

function drawTransportBadge(ctx, x, y, w, body, badge, hot, compact, badgeFont) {
  const {loaded, seats, occupied, reserved=0} = badge;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x+.5,y+1.5,w-1,body-3,3);
  ctx.fillStyle = loaded ? (hot ? '#10523c' : '#113a2f') : (hot ? '#d7e3e4' : '#192427');
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = reserved ? '#ffc460' : loaded ? '#5cf2b4' : '#648086';
  ctx.stroke();
  ctx.font = badgeFont;
  ctx.textAlign = 'center';
  ctx.fillStyle = loaded ? (hot ? '#ffffff' : '#eafff6') : (hot ? ink : '#b8d0d4');
  ctx.fillText(badgeLabel(badge,compact),x+w/2,y+body/2-(compact ? 2 : 3));

  const gap = compact ? 1 : 2;
  const step = Math.min(10,Math.floor((w-(compact ? 4 : 12)+gap)/seats));
  const start = x + Math.round((w-(step*seats-gap))/2);
  for (let i=0; i<seats; i++) {
    const px = start + i*step;
    ctx.fillStyle = i<occupied ? (hot ? '#9cffd4' : '#67f5ba') :
      i<occupied+reserved ? (hot && !loaded ? '#935100' : '#ffc460') : compact ? '#648086' : '#0a161aaa';
    ctx.fillRect(px,y+body-(compact ? 5 : 7),step-gap,compact ? 2 : 3);
    if (!compact && i>=occupied+reserved) {
      ctx.strokeStyle = '#b8d0d480';
      ctx.strokeRect(px+.5,y+body-6.5,step-3,2);
    }
  }
  ctx.restore();
}

const sides = [-1,1];
function obstruction(rects, box) {
  for (let i=0; i<rects.length; i++) if (intersects(rects[i],box)) return rects[i];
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
    if (obstruction(blocked,box)) return false;
    if (!obstruction(centers,box)) return true;
    fallback ??= { ...box };
    return false;
  };
  // A wide formation beside the roster can block every fixed column even
  // when a card fits directly against its flank. Slide to the obstacle edge
  // on nearby rows before extending the leader across another unit.
  const slide = (y,beside=false) => {
    if (y<3 || y+h>screen.h-3) return false;
    const start=Math.round(point.x-w/2);
    box.y=Math.round(y);
    let best;
    for (const sign of sides) {
      box.x=beside ? Math.round(point.x+sign*sideGap-(sign<0 ? w : 0)) : clamp(start,3,screen.w-w-3);
      if (box.x<3 || box.x+w>screen.w-3) continue;
      for (let step=0;step<4;step++) {
        const b=obstruction(blocked,box) || obstruction(centers,box);
        if (!b) {
          if (best===undefined || Math.abs(box.x-start)<Math.abs(best-start)) best=box.x;
          break;
        }
        box.x=sign<0 ? Math.floor(b.x-w-3) : Math.ceil(b.x+b.w+3);
        if (box.x<3 || box.x+w>screen.w-3 || Math.abs(box.x-start)>w+sideGap) break;
      }
    }
    if (best===undefined) return false;
    box.x=best;
    return true;
  };
  // Try beside the unit as well as above/below, especially when a bottom
  // command panel or minimap would otherwise force a long vertical leader.
  if (fit(point.x-w/2,point.y-gap-h) || fit(point.x-w/2,point.y+gap)) return box;
  if (slide(point.y-h/2,true) || slide(point.y-gap-h) || slide(point.y+gap) ||
      slide(point.y+h/2+4,true) || slide(point.y-h*1.5-4,true)) return box;
  for (let i=0; i<9; i++) {
    const offset = (h+4) * i;
    for (const side of sides) {
      const y = point.y + side * (gap + offset) - (side < 0 ? h : 0);
      if (i && fit(point.x-w/2,y)) return box;
      for (const sign of sides) {
        if (fit(point.x-w/2+sign*w*.72,y)) return box;
        const x = point.x + sign*sideGap - (sign < 0 ? w : 0);
        if (i && fit(x,point.y-h/2+side*offset)) return box;
      }
    }
    // A .72-width shift cannot clear another card on the same row.
    // Fill adjacent columns before growing a long stack over the fight.
    if (centers.length) {
      for (const side of sides) {
        const y = point.y + side * (gap + offset) - (side < 0 ? h : 0);
        for (const sign of sides) {
          if (fit(point.x-w/2+sign*(w+4),y)) return box;
        }
      }
    }
  }
  // A group can be behind a HUD panel. Search outward in columns before
  // sacrificing a model centre or dropping a clickable unit altogether.
  for (let col=1; col<=4; col++) {
    for (const sign of sides) {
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
function crowded(point, entries, size) {
  let neighbors = 0;
  for (const other of entries) {
    if (other.point === point) continue;
    if (Math.abs(other.point.x-point.x)<size.chip*4.5 && Math.abs(other.point.y-point.y)<size.height*3 && ++neighbors===2) return true;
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
function drawCard(ctx, {face,rec,label,callsign,color,hot,compact,threat,strength,transportBadge,badgeWidth}, size) {
  const {x,y,w,h} = face;
  const u = rec.unitData;
  const bar = compact ? 2 : 3;
  const body = h-bar;
  const chip = compact ? size.compactChip : size.chip;
  ctx.font = compact ? size.compactFont : size.font;
  ctx.fillStyle = threat && !hot ? color : '#050808a8';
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
  ctx.fillText(label,x+chip+(compact ? 5 : 7),y+body/2);
  if (strength) {
    ctx.font = size.badgeFont;
    ctx.textAlign = 'right';
    ctx.fillStyle = hot ? '#344946' : '#c0d3cd';
    ctx.fillText(strength,x+w-7,y+body/2);
  }
  if (transportBadge) drawTransportBadge(ctx,x+w-badgeWidth-2,y,badgeWidth,body,transportBadge,hot,compact,size.badgeFont);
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
function spotted(side,u) {
  return side === 'orelia' ? u.spottedByOrelia === true :
    side === 'severia' && u.spottedBySeveria === true;
}

function drawObscuredContacts(view,ctx,blocked,centers,screen,size) {
  const state=view._latestState, side=view.playerFaction;
  if (state?.phase!=='battle' || state.done) return;
  const reports=[];
  for (const u of state.units || []) {
    if (u.faction===side || spotted(side,u)) continue;
    // Only the renderer-authorized doorway encounter has a live anchor.
    // Ordinary reports cannot follow a hidden move, boarding or death.
    const rec=u.entranceContact && u.alive && !u.carrierId && view._unitRecords.get(u.id);
    const close=rec?.root?.visible && (rec.displayCenter || rec.root.position);
    const last=close || u.lastKnownPos?.[side];
    if (!Number.isFinite(last?.x) || !Number.isFinite(last.z) || (!close && !Number.isFinite(last.tick))) continue;
    const age=close ? -1 : (state.tick-last.tick)/SIM_TICK_RATE;
    if (!close && !(age>=0 && age<4)) continue;
    const {x,z}=last;
    const p=view.worldToScreen(x,getElevationAt(x,z)+1.5,z);
    if (!p.visible || p.x<0 || p.y<0 || p.x>screen.w || p.y>screen.h) continue;
    reports.push({p,age});
  }
  reports.sort((a,b)=>a.age-b.age);
  const drawn=[];
  for (const {p,age} of reports) {
    const close=age<0;
    // Merge nearby reports at overview. Do not send a long leader across
    // the fight to annotate an old position behind the control panel.
    if (!close && drawn.length>=6) break;
    if (drawn.some(q=>Math.abs(q.x-p.x)<28 && Math.abs(q.y-p.y)<24)) continue;
    const marker={x:p.x-7,y:p.y-7,w:14,h:14};
    // A report whose diamond is buried under a live card can be mistaken
    // for a status on that card. Leave the actionable target undisturbed.
    if (!close && obstruction(blocked,marker)) continue;
    const text=close ? 'EN · IN CONTACT' : 'LAST SEEN  '+(age<1 ? '<1' : Math.floor(age))+'s';
    const color=close ? '#ff9c81' : '#ffe1ad';
    const box=placePlate(p,textWidth(ctx,size.badgeFont,text)+14,size.compactHeight,16,screen,blocked,centers);
    if (!box || (!close && Math.hypot(box.x+box.w/2-p.x,box.y+box.h/2-p.y)>110)) continue;
    drawn.push(p);
    // Keep later readouts and the radio ticker clear of the position itself.
    blocked.push(box,marker);
    ctx.save();
    if (!close) ctx.globalAlpha=.92*clamp(4-age,0,1);
    ctx.setLineDash([3,3]);
    drawLeader(ctx,p,9,box,color,true);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(p.x,p.y-6);
    ctx.lineTo(p.x+6,p.y);
    ctx.lineTo(p.x,p.y+6);
    ctx.lineTo(p.x-6,p.y);
    ctx.closePath();
    ctx.strokeStyle=ink;
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.lineWidth=1.5;
    ctx.strokeStyle=color;
    ctx.stroke();
    ctx.fillStyle=ink;
    ctx.fillRect(box.x,box.y,box.w,box.h);
    ctx.lineWidth=1;
    if (!close) ctx.setLineDash([4,3]);
    ctx.strokeRect(box.x+.5,box.y+.5,box.w-1,box.h-1);
    ctx.fillStyle=color;
    ctx.font=size.badgeFont;
    ctx.textAlign='center';
    ctx.fillText(text,box.x+box.w/2,box.y+box.h/2);
    ctx.restore();
  }
}

export function drawUnitPlates(view, ctx, blocked, w, h) {
  const screen = { w,h };
  const size = h>=900 && w>=1440 ? large : small;
  const {font, compactFont, badgeFont} = size;
  const entries = [];
  const centers = [];
  const hovered = view.rosterHoverId || view._hoverWorld.hoverUnitId;
  const scale = h / Math.max(24,view.camHeight);
  const close = clamp((25-view.camHeight)/16,0,1);
  const trackedId = view._unitRecords.get(view.followId)?.unitData?.autoTargetId;
  const state = view._latestState;
  // Avoid building a queue per carrier on ordinary frames.
  const boarding = state?.units && (view.plannedOrders?.length ||
    state.units.some(t=>t.faction===view.playerFaction && t.boardTargetId));
  for (const rec of view._unitRecords.values()) {
    if (!rec.root.visible || rec.isDead || !rec.unitData || rec.unitData.carrierId) continue;
    const u = rec.unitData;
    const own = u.faction === view.playerFaction;
    if (u.alive===false || u.destroyed || u.convoyStatus==='delivered') continue;
    // A visible mesh (e.g. a doorway fight) is not a spotting grant.
    if (!own && !state?.done && state?.phase!=='ended' && !spotted(view.playerFaction,u)) continue;
    const p = rec.displayCenter || rec.root.position;
    const point = view.worldToScreen(p.x,p.y+1,p.z);
    if (!point.visible || point.x < -6 || point.x > w+6 || point.y < -6 || point.y > h+6) continue;
    // Keep the marker off helmets and roof weapons in close inspection.
    // Reserve the full hover path, so the HQ plate stays still as the drone bobs.
    const radius = clamp(scale * (u.isVehicle ? 5.2 : rec.droneObj ? 7 : 3.5),13,rec.droneObj ? 120 : 86) +
      close * h * (u.isVehicle ? .16 : .128);
    let left=point.x-radius, right=point.x+radius, top=point.y-radius, bottom=point.y+radius;
    // One rectangle per squad even for two spread-out rifle elements.
    // At overview the minimum protected radius already covers the models.
    if (!u.isVehicle && view.camHeight<175 && rec.soldierSlots) {
      // A prone body extends about a metre either side of its slot, before
      // applying the tactical size boost. Clear the boots as well as the hips.
      const root=rec.root.position;
      const pad=rec.activePose==='prone' ? clamp(2.1*scale,8,88) : clamp(scale,6,16);
      for (const slot of rec.soldierSlots) {
        if (!slot.visible) continue;
        const s=slot.position;
        const q=view.worldToScreen(root.x+s.x,root.y+s.y+1,root.z+s.z);
        if (!q.visible) continue;
        left=Math.min(left,q.x-pad); right=Math.max(right,q.x+pad);
        top=Math.min(top,q.y-pad); bottom=Math.max(bottom,q.y+pad);
      }
    }
    centers.push({x:left,y:top,w:right-left,h:bottom-top});
    const tracked = !own && trackedId===u.id;
    const threat = !own && !u.isConvoy && (tracked || u.assaultTicks > 0 || u.firingRevealTicks > 0);
    const transportBadge = describeTransportBadge(view,u,own);
    if (transportBadge && boarding) {
      const {reserved}=boardingQueue(state,u,view.plannedOrders || undefined);
      if (reserved>0) transportBadge.reserved=reserved;
    }
    const warning = u.immobilized || (own && u.towingId) || u.stunnedTicks || u.assaultTicks || pressureNames[u.moraleState] ||
      (own && (u.breach || u.boardTargetId || u.abandoned || u.suppression>55 || transportBadge?.reserved));
    // Only friendly contacts may use private fire orders or recent damage.
    // Keep their marker through short gaps between bursts, even in Focus.
    const engaged = own && (u.firingRevealTicks>0 || (u.recentAttackerId && state?.tick<u.returnUntilTick));
    const quiet = view.quietLabels && own && !rec.selected && !u.isConvoy && !warning && !engaged && u.moraleState==='Stable';
    const priority = rec.selected ? 5 : tracked ? 4 : threat ? 3 : warning || u.isConvoy || engaged ? 2 : quiet ? 0 : 1;
    entries.push({rec,u,point,radius,own,tracked,threat,transportBadge,priority});
  }
  // Keep draw order stable across mouse movement. A hover must never move
  // or resize the button under the pointer.
  entries.sort((a,b) => b.priority-a.priority);
  const plates = view._plateHits;
  plates.length = 0;
  let reveal;
  ctx.save();
  ctx.textBaseline = 'middle';
  // Show actual links only for the selected friendly HQ. Lines sit behind
  // all cards and never change the hit areas or reveal an enemy.
  const hq=entries.find(e=>e.own && e.rec.selected && e.u.isOfficer);
  if (hq) {
    ctx.save();
    ctx.strokeStyle='rgba(133,248,202,.68)';
    ctx.lineWidth=1.5;
    ctx.setLineDash([4,5]);
    ctx.beginPath();
    for (const e of entries) if (e.own && e!==hq && !e.u.isConvoy &&
      Math.hypot(e.u.x-hq.u.x,e.u.z-hq.u.z)<=hq.u.commandRadius) {
      ctx.moveTo(hq.point.x,hq.point.y);
      ctx.lineTo(e.point.x,e.point.y);
    }
    ctx.stroke();
    ctx.restore();
  }
  for (const {rec,u,point,radius,own,tracked,threat,transportBadge,priority} of entries) {
    if (!priority && u.id!==hovered) continue;
    const color = own && u.isConvoy ? '#94f4d1' : u.faction === 'orelia' ? '#ffce4a' : '#ff7769';
    const callsign = !own ? 'EN' : u.isConvoy ? 'T'+u.truckNumber : u.id.split('_').pop().padStart(2,'0');
    // At mid zoom, shrink routine cards before units in contact. Preserve
    // crowded hit targets and always expand the player's selection.
    const threshold=priority>=2 ? 245 : 140;
    const compact = !rec.selected && (view.compactLabels || view.camHeight >= threshold || crowded(point,entries,size));
    // The useful moment to move is when the opposing squad is pinned.
    // Keep that visible at tactical zoom, without revealing hidden orders.
    const pressure = pressureNames[u.moraleState];
    const action = own && u.crewOut ? 'Crew out'
      : own && u.towingId ? 'Towing'
      : u.assaultTicks ? (own ? 'Charge ' : 'Assault ')+Math.ceil(assaultSeconds(u)-u.assaultTicks/SIM_TICK_RATE)+'s'
      : u.immobilized ? 'Tracks out' + (u.stunnedTicks ? ' · Stun '+Math.ceil(u.stunnedTicks/SIM_TICK_RATE)+'s' : '') : u.stunnedTicks ? 'Stunned '+Math.ceil(u.stunnedTicks/SIM_TICK_RATE)+'s' : '';
    const alert = action || pressure || (!own ? '' : u.breach ? 'Clearing' : u.assaultSupport?.hold || (u.assaultSupport && u.order==='IDLE') ? 'Covering' : u.abandoned ? (u.crewWeapon==='gun' ? '' : 'Crew') : u.moraleState !== 'Stable' ? u.moraleState : u.repairingId ? 'Repair' : u.boardTargetId ? 'Boarding' : u.holdFire ? 'Ambush' : '');
    const aiming = !alert && !compact && scoutSniper(state,u,view.playerFaction) && scoutAiming(u);
    const role = unitLabel(u);
    const name = compact && !tracked && !u.abandoned ? (u.file ? 'RF '+u.file : codes[u.variant || u.modelKey] || role) : role;
    let label = name + (alert && (!compact || pressure || action || alert === 'Boarding') ? ' · ' + alert : aiming ? ' · Aim' : '');
    if (own && u.isConvoy) {
      const {status,route,planned} = projectedDriver(u,view.plannedOrders || []);
      const driver = u.immobilized ? 'Disabled' : status==='held' ? 'Held' :
        route==='west' ? 'West' : route==='east' ? 'East' : 'Ready';
      label = (!planned && pumpLabel(u)) || (planned ? 'Plan · ' : 'Fuel · ')+driver;
    }
    const strength = own && !compact && !u.isVehicle && u.maxCount>1 ? u.aliveCount+'/'+u.maxCount : '';
    let badgeWidth = 0;
    if (transportBadge) {
      const text = textWidth(ctx,badgeFont,badgeLabel(transportBadge,compact));
      // Minimum pitch keeps each seat visible even on a full 12-seat carrier.
      badgeWidth = compact ? Math.max(text+6,transportBadge.seats*3+3)
        : Math.max(text+12,transportBadge.seats*6+10);
    }
    const plateWidth = Math.max(44,textWidth(ctx,compact ? compactFont : font,label) +
      (compact ? size.compactChip+9 : size.chip+14) + (badgeWidth ? badgeWidth+2 : 0) +
      (strength ? textWidth(ctx,badgeFont,strength)+9 : 0));
    const box = placePlate(point,plateWidth,compact ? size.height-2 : size.height,radius+(compact ? 4 : 7),screen,blocked,centers);
    if (!box) continue;
    blocked.push(box);
    const hot = rec.selected || hovered === u.id;
    const face = compact ? {...box,y:box.y+(box.h-size.compactHeight)/2,h:size.compactHeight} : box;
    plates.push({...box, face, rec, label, callsign, color, hot, compact, threat, strength, transportBadge, badgeWidth});
    drawLeader(ctx,point,radius,face,hot ? paper : color,compact && !hot && !threat);

    if (compact && hot) {
      // Types such as IFV already use their full abbreviation at overview.
      const fullName = name === role && u.shortName ? u.shortName : role;
      const detail = own && u.isConvoy ? role+' · '+label : fullName+(alert ? ' · '+alert : '');
      if (detail !== label || transportBadge?.loaded || transportBadge?.reserved) {
        const text = callsign+'  '+detail+(transportBadge?.loaded || transportBadge?.reserved ? ' · '+badgeLabel(transportBadge,false) : '');
        reveal = {text,color,anchor:{x:box.x+box.w/2,y:box.y+box.h/2},sideGap:box.w/2+4};
      }
    }
  }

  // Reserve the readout only after every button is placed. Map and roster
  // hover share the same detail without moving any click or drag targets.
  if (reveal) {
    const {text,color,anchor} = reveal;
    const box = placePlate(anchor,textWidth(ctx,font,text)+16,size.height-4,size.height/2+3,screen,blocked,centers,reveal.sideGap);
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
      ctx.fillText(text,box.x+9,box.y+box.h/2);
    }
  }
  drawObscuredContacts(view,ctx,blocked,centers,screen,size);
  for (const plate of plates) drawCard(ctx,plate,size);
  ctx.restore();
  return centers;
}
