import { contactClips } from "./contactCalls.js";
import { getTerrainTypeAt } from './mapData.js';

// One short transmission per observation batch. Urgent warnings take priority
// over routine reports, and stale reports never queue behind the cooldown.
const reports = {
  AIR_STRIKE: { text:'Rolling in!', urgent:true, cooldown:5 },
  AIR_GUNS: { text:'Guns, guns, guns!', urgent:true, cooldown:5 },
  AIR_ALERT: { callsign:'ACTUAL', text:'Enemy aircraft, take cover!', urgent:true, cooldown:5 },
  CONTACT_DIRECTION: { text:'', urgent:true, cooldown:8 },
  FIRST_CONTACT_ARMOR: { callsign: 'BRAVO-2', text: 'Contact, enemy armor spotted.' },
  FIRST_CONTACT_INFANTRY: { callsign: 'ALPHA-1', text: 'Eyes on hostile infantry.' },
  BOUNDING_COVER: { text: 'Bounding into cover, set!' },
  ENTER_BUILDING: { text: 'In position. Covering the approaches.' },
  PINNED_SMOKE: { text: 'Pinned down! Requesting smoke!', urgent: true },
  ENEMY_WITHDRAW_SMOKE: { callsign: 'OVERWATCH', text: 'Enemy popping smoke, pulling back.' },
  COUNTERATTACK: { callsign: 'ACTUAL', text: 'Counterattack inbound! Hold the line.', urgent: true },
  VEHICLE_DESTROYED_ENEMY: { callsign: 'SABER-1', text: 'Target brewed up! Enemy armor down.', tone: 'good', cooldown: 14 },
  VEHICLE_LOST_FRIENDLY: { callsign: 'ACTUAL', text: 'Friendly armor knocked out!', urgent: true, cooldown: 14 },
  AMMO_RESUPPLY: { callsign: 'LOGISTICS', text: 'Resupply complete, ammo topped off.', tone: 'good' },
  LOW_AMMO: { text: 'Running low on ammunition. Request resupply.' },
  INCOMING_BARRAGE: { callsign: 'ACTUAL', text: 'Incoming artillery! Take cover!', urgent: true }
};

export const RADIO_CATEGORIES = Object.freeze(Object.fromEntries(Object.keys(reports).map(key => [key, key])));
const subscribers = new Set();
const lifetime = 5.8;
const withdraw = new Set(['ENEMY_WITHDRAW', 'AI_WITHDRAW', 'SQUAD_WITHDRAW', 'RETREAT', 'AI_SMOKE_WITHDRAW']);
const attack = new Set(['COUNTERATTACK', 'AI_COUNTERATTACK', 'AI_FLANK_SHIFT', 'RESERVE_REPORTED',
  'AI_REGROUP_COUNTERATTACK', 'FLANK_SHIFT']);
const armor = new Set(['tank', 'ifv', 'btr', 'cavalry']);

export function subscribeRadioChatter(listener) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}

function callsign(u, event) {
  const name = u?.shortName || event?.unitName || '';
  if (/^[a-z]{2,9}-\d{1,2}$/i.test(name)) return name.toUpperCase();
  const role = u?.variant || u?.modelKey || u?.role || '';
  const prefix = /scout|recon/i.test(role + name) ? 'RECON' :
    /breach|engineer/i.test(role + name) ? 'BRAVO' :
    /mg team|support|atgm/i.test(role + name) ? 'CHARLIE' : u?.isVehicle ? 'SABER' : 'ALPHA';
  const rawId = u?.id ?? event?.unitId ?? '';
  const number = String(rawId).match(/\d+$/)?.[0] || '1';
  return prefix + '-' + number;
}

function alive(u) {
  return u.alive !== false && !u.destroyed && !(typeof u.hp === 'number' && u.hp <= 0);
}

function spotted(u, faction) {
  const flag = faction === 'orelia' ? u.spottedByOrelia : u.spottedBySeveria;
  return !u.carrierId && Boolean(flag ?? u.spottedBy?.[faction] ?? u.spotted);
}

function inCover(soldier) {
  return soldier.alive !== false && soldier.inMicroCover;
}

// Measure the enemy's own motion toward friendly lines. Friendly movement
// alone must not turn a static defense into a counterattack warning.
function approaching(u, prev, units, side) {
  const vx = u.vx || (prev?.visible ? u.x - prev.x : 0);
  const vz = u.vz || (prev?.visible ? u.z - prev.z : 0);
  if (!vx && !vz) return false;
  for (const friend of units) {
    if (friend.faction !== side || !alive(friend) || friend.carrierId || friend.isConvoy) continue;
    const dx = friend.x - u.x, dz = friend.z - u.z;
    if (dx * dx + dz * dz < 150 * 150 && vx * dx + vz * dz > 0) return true;
  }
  return false;
}

export class RadioChatter {
  constructor({ emitGlobal = true, onContact } = {}) {
    this.onContact=onContact;
    this.emitGlobal = emitGlobal;
    this.units = new Map();
    this.categories = new Map();
    this.transmitters = new Map();
    this.entries = [];
    this.reset();
  }

  reset() {
    this.simTime = 0;
    this.lastTransmission = -Infinity;
    this.lastCheckIn = -Infinity;
    this.sequence = 0;
    this.units.clear();
    this.categories.clear();
    this.transmitters.clear();
    this.entries.length = 0;
    this.underAttack = false;
    this._pending = null;
  }

  getActiveEntries() {
    return this.entries;
  }

  advance(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.simTime += dt;
    while (this.entries.length && this.simTime - this.entries[0].createdAt >= lifetime) this.entries.shift();
    for (const entry of this.entries) entry.age = this.simTime - entry.createdAt;
  }

  _offer(category, unit, event) {
    const report = reports[category];
    if (this._pending && (!report.urgent || reports[this._pending.category].urgent)) return;
    const now = this.simTime, unitId = unit?.id ?? event?.unitId ?? null;
    // A check-in mustn't silence that squad's subsequent distress call.
    // Likewise the first armor sighting and its destruction share a unit ID.
    const repeat = category === 'PINNED_SMOKE' || category === 'VEHICLE_DESTROYED_ENEMY' ? 2 : 16;
    const contact = category === 'CONTACT_DIRECTION';
    // A shout may interrupt routine traffic, even if the caller just moved.
    if (now - this.lastTransmission < (category.startsWith('AIR_') ? 0 : contact ? .5 : report.urgent ? 2 : 4.5) ||
        now - (this.categories.get(category) ?? -Infinity) < (report.cooldown ?? 22) ||
        now - (this.transmitters.get(unitId) ?? -Infinity) < (contact ? .5 : repeat)) return;
    this._pending = { category, unitId, unit, event };
  }

  _dispatch(state, side) {
    if (!this._pending) return;
    const { category, unitId, unit, event } = this._pending;
    this._pending = null;
    const report = reports[category];
    this.lastTransmission = this.simTime;
    this.categories.set(category, this.simTime);
    if (unitId != null) this.transmitters.set(unitId, this.simTime);
    const entry = {
      id: ++this.sequence, callsign: report.callsign || callsign(unit, event), text: report.text,
      category, tone: report.urgent ? 'danger' : report.tone || 'info',
      urgency: report.urgent ? 'urgent' : 'normal',
      x: event?.x ?? event?.targetX ?? unit?.x ?? null,
      z: event?.z ?? event?.targetZ ?? unit?.z ?? null,
      unitId, createdAt: this.simTime
    };
    // Some recordings name a precise location or movement. A report
    // can still be useful as text without inventing an unseen detail.
    let speak = true;
    if (category==='AIR_STRIKE' || category==='AIR_GUNS') {
      entry.callsign = (side==='orelia'?'FALCON':'VIPER') + (category==='AIR_GUNS'?'-2':'-1');
      entry.tone='info';
      if (side==='severia' && category==='AIR_STRIKE') entry.text='In hot!';
    } else if (category === 'CONTACT_DIRECTION') {
      // Only use the reporting unit's own position and facing. Never expose
      // a hidden attacker, the incoming trajectory or the AI destination.
      const number = Number(String(unitId).match(/\d+$/)?.[0]) || 0;
      const net = side === 'orelia' ? 'KESTREL' : 'ROOK';
      entry.callsign = number ? net + '-' + String(number).padStart(2,'0') : callsign(unit);
      entry.x = unit.x;
      entry.z = unit.z;
      entry.direction = event.direction;
      entry.text = 'Contact ' + entry.direction + '! · Squad facing';
      // A two-way exchange is occasional, and requires a surviving HQ.
      if (!unit.isOfficer && contactClips[side]?.[number] && this.simTime - this.lastCheckIn >= 45 &&
          state.units.some(u=>u.faction===side && u.isOfficer && alive(u) &&
            !u.stunnedTicks && !['Panicked','Routed'].includes(u.moraleState))) {
        entry.checkIn = number;
        this.lastCheckIn = this.simTime;
      }
    } else if (category === 'ENTER_BUILDING') {
      const id = event?.buildingId ?? unit?.garrisonBuildingId;
      const building = state.buildings?.find(b=>b.id===id);
      const name = building?.name || event?.buildingName;
      if (name) entry.text = 'At ' + name + '. Covering approaches.';
      speak = Boolean(name && /\bfarm(house)?\b/i.test(name) && (!building || building.kind === 'house'));
    } else if (category === 'FIRST_CONTACT_ARMOR') {
      const target = event ? state.units?.find(u=>u.id===event.targetId) : unit;
      speak = Boolean(target && !target.isConvoy && spotted(target,side) &&
        ['asphalt','mud_road','cobblestone'].includes(getTerrainTypeAt(target.x,target.z)));
    } else if (category === 'ENEMY_WITHDRAW_SMOKE') {
      speak = Boolean(event?.smokeUsed);
      if (!speak) entry.text = event?.type === 'SMOKE_POP' ? 'Smoke near enemy position.' : 'Enemy pulling back.';
    } else if (category === 'VEHICLE_LOST_FRIENDLY' && unit?.isConvoy) {
      entry.text = 'Friendly supply truck lost.';
      speak = false;
    } else if (category === 'COUNTERATTACK' && event?.type === 'FLANK_SHIFT') {
      entry.text = 'Enemy shifting flank.';
      speak = false;
    }
    if (category==='CONTACT_DIRECTION' && this.onContact) this.onContact(entry);
    else this.entries.push({ ...entry, age: 0 });
    if (this.emitGlobal) for (const listener of subscribers) listener(entry, {side,speak});
  }

  update(state, playerFaction = state?.playerFaction) {
    if (state?.phase !== 'battle') return;
    const units = state.units || [];
    let advancing = 0, lead = null;
    for (const u of units) {
      if (!u || u.category === 'support' || u.convoyStatus === 'delivered') continue;
      const prev = this.units.get(u.id);
      const own = u.faction === playerFaction;
      const visible = own || spotted(u, playerFaction);
      const live = alive(u);
      const vehicle = u.isVehicle || u.category === 'vehicle' || armor.has(u.modelKey) || armor.has(u.variant);
      const squad = !vehicle && u.crewWeapon !== 'gun' && u.crewWeapon !== 'mortar';
      const pinned = u.moraleState === 'Pinned' || u.moraleState === 'Panicked';
      const bounding = !!(u.bounding || u.boundState?.active || u.tacticalState === 'bounding');
      const microCover = !!(u.inMicroCover || u.microCoverActive || (own && squad && u.soldiers?.some(inCover)));
      const high = u.coverQuality === 'high';
      const ammo = u.maxAmmo > 0 ? u.ammo / u.maxAmmo : null;

      if (vehicle && prev?.live && !live && visible) {
        this._offer(own ? 'VEHICLE_LOST_FRIENDLY' : 'VEHICLE_DESTROYED_ENEMY', u);
      } else if (live && visible && !own && !u.isConvoy && !u.abandoned) {
        // Simultaneous sightings can share a tick. Report each type once,
        // only while a contact of that type remains visible.
        const category = vehicle ? 'FIRST_CONTACT_ARMOR' : 'FIRST_CONTACT_INFANTRY';
        if (!this.categories.has(category)) this._offer(category, u);
        if (approaching(u, prev, units, playerFaction)) {
          advancing++;
          lead = u;
        }
      } else if (live && own && squad && prev?.live && !u.carrierId) {
        const engaged = u.speed > .06 || u.moving || u.underFire || u.engaged || u.autoTargetId ||
          u.targetUnitId || u.suppression > 0 || u.waypoints?.length;
        if (pinned && !prev.pinned) this._offer('PINNED_SMOKE', u);
        if (u.garrisonBuildingId != null && u.garrisonBuildingId !== prev.building) this._offer('ENTER_BUILDING', u);
        if ((bounding && !prev.bounding) || (microCover && !prev.microCover) ||
            (high && !prev.high && engaged)) this._offer('BOUNDING_COVER', u);
        if (ammo != null && prev.ammo != null) {
          if (ammo < .2 && prev.ammo >= .2) this._offer('LOW_AMMO', u);
          if (ammo - prev.ammo >= .15 - 1e-9) this._offer('AMMO_RESUPPLY', u);
        }
      }
      // Simulation mutates units in place, so never retain the unit as its own snapshot.
      const snapshot = prev || {};
      snapshot.live = live;
      snapshot.visible = visible;
      snapshot.x = u.x;
      snapshot.z = u.z;
      snapshot.pinned = pinned;
      snapshot.bounding = bounding;
      snapshot.microCover = microCover;
      snapshot.high = high;
      snapshot.building = u.garrisonBuildingId;
      snapshot.ammo = ammo;
      if (!prev) this.units.set(u.id, snapshot);
    }
    if (advancing >= 2 && !this.underAttack) this._offer('COUNTERATTACK', null, lead);
    this.underAttack = advancing >= 2;
    this._dispatch(state, playerFaction);
  }

  consumeEvents(events, state, playerFaction = state?.playerFaction) {
    if (state?.phase !== 'battle' || !events?.length) return;
    const units = state.units || [];
    for (const ev of events) {
      if (!ev) continue;
      const type = String(ev.type || ev.kind || '').toUpperCase();
      if (type === 'CONTACT_DIRECTION') {
        if (ev.faction !== playerFaction || !['left','right','front','rear'].includes(ev.direction)) continue;
        const u = units.find(unit=>unit.id===ev.unitId && unit.faction===playerFaction);
        if (u && alive(u) && !u.carrierId && !u.isVehicle && !u.isConvoy) this._offer(type,u,ev);
      } else if (type==='OFFMAP_CALLED' && ev.flight) {
        if (ev.faction===playerFaction) this._offer(ev.flight==='strafe'?'AIR_GUNS':'AIR_STRIKE',null,ev);
        else if (units.some(u=>u.faction===playerFaction && alive(u) && (ev.x-u.x)**2+(ev.z-u.z)**2<60**2)) {
          this._offer('AIR_ALERT',null,ev);
        }
      } else if (type === 'OFFMAP_INCOMING' ||
          (type === 'OFFMAP_CALLED' && ev.strikeKind === 'he' && ev.faction !== playerFaction &&
           units.some(u => u.faction === playerFaction && alive(u) && (ev.x - u.x) ** 2 + (ev.z - u.z) ** 2 < 60 ** 2))) {
        this._offer('INCOMING_BARRAGE', null, ev);
      } else if (type === 'SQUAD_CONTACT') {
        if (ev.faction === playerFaction) {
          const u = units.find(unit => unit.id === ev.unitId);
          if (ev.targetId != null && !units.some(t=>t.id===ev.targetId && t.faction!==playerFaction &&
              alive(t) && spotted(t,playerFaction))) continue;
          const armored = ev.targetKind === 'armor' || ev.targetKind === 'vehicle';
          this._offer(armored ? 'FIRST_CONTACT_ARMOR' : 'FIRST_CONTACT_INFANTRY', u, ev);
        }
      } else if (type === 'SQUAD_ENTER_BUILDING') {
        if (ev.faction === playerFaction) {
          const u = units.find(unit => unit.id === ev.unitId);
          if (!u || alive(u)) this._offer('ENTER_BUILDING', u, ev);
        }
      } else if (type === 'SQUAD_BOUND_COVER') {
        const u = units.find(unit => unit.id === ev.unitId);
        if (u && u.faction === playerFaction && alive(u)) this._offer('BOUNDING_COVER', u, ev);
      } else if (type === 'AMMO_RESUPPLY') {
        const u = units.find(unit => unit.id === ev.unitId);
        if ((u?.faction ?? ev.faction ?? playerFaction) === playerFaction) this._offer('AMMO_RESUPPLY', u, ev);
      } else if (ev.faction !== playerFaction) {
        if (type === 'SMOKE_POP') {
          const near = units.find(u => u.faction !== playerFaction && alive(u) && spotted(u, playerFaction) &&
            (ev.x - u.x) ** 2 + (ev.z - u.z) ** 2 <= 50 * 50);
          if (near) this._offer('ENEMY_WITHDRAW_SMOKE', near, ev);
        } else if (withdraw.has(type) || attack.has(type)) {
          // AI destinations and hidden maneuver participants are private.
          // Anchor the cue to an observed member, never the AI waypoint.
          const involved = ev.unitIds ?? (ev.unitId != null ? [ev.unitId] : null);
          const witness = involved && units.find(u=>involved.includes(u.id) &&
            u.faction !== playerFaction && alive(u) && spotted(u,playerFaction));
          if ((involved || type === 'AI_SMOKE_WITHDRAW') && !witness) continue;
          const observation = witness ? {type,x:witness.x,z:witness.z,smokeUsed:ev.smokeUsed} : ev;
          this._offer(attack.has(type) ? 'COUNTERATTACK' : 'ENEMY_WITHDRAW_SMOKE', witness, observation);
        }
      }
    }
    this._dispatch(state, playerFaction);
  }
}

// Keep the right-hand DOM radio feed free, including its clickable buttons.
// Search beside the roster if it occupies the entire left margin.
function tickerPosition(width, height, w, h, blocked) {
  const right = width * .67;
  for (let x = 12; x + w <= right; x += 24) {
    // Jump past whole panels rather than sampling every few pixels.
    let top = 12, bottom = height - h - 12;
    while (top <= bottom) {
      const previousTop = top, previousBottom = bottom;
      for (let i = 0; i < blocked.length; i++) {
        const b = blocked[i];
        if (x >= b.x + b.w + 4 || x + w + 4 <= b.x) continue;
        if (top < b.y + b.h + 4 && top + h + 4 > b.y) top = Math.ceil(b.y + b.h + 4);
        if (bottom < b.y + b.h + 4 && bottom + h + 4 > b.y) bottom = Math.floor(b.y - h - 4);
      }
      if (previousTop === top) return { x, y: top };
      if (previousBottom === bottom) return { x, y: bottom };
    }
  }
}

export function drawRadioChatterTicker(ctx, entries, width, height, blocked = []) {
  if (!entries?.length) return;
  let count = Math.min(3, entries.length);
  let w = Math.min(434, Math.floor(width * .67) - 12);
  if (w < 240) return;
  let pos;
  while (count && !pos) {
    pos = tickerPosition(width, height, w, count * 27 - 3, blocked);
    if (!pos && w > 332) w = 332;
    else if (!pos) count--;
  }
  if (!pos) return;
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (let i = 0; i < count; i++) {
    const e = entries[entries.length - count + i];
    const age = e.age ?? 0, x = pos.x, y = pos.y + i * 27;
    const accent = e.tone === 'danger' ? '#ff9969' : e.tone === 'good' ? '#a7d69d' : '#eaca80';
    const fade = Math.max(0, Math.min(1, (lifetime - age) / 1.05));
    ctx.globalAlpha = fade * fade * (3 - 2 * fade);
    ctx.fillStyle = 'rgba(13,21,22,.91)';
    ctx.fillRect(x, y, w, 24);
    ctx.fillStyle = accent;
    for (let j = 0; j < 4; j++) {
      const level = Math.round(4 + (age < 1.8 ? 9 : 3) * Math.abs(Math.sin(age * 11 + j * 1.7)));
      ctx.fillRect(x + 7 + j * 3, y + 17 - level, 2, level);
    }
    ctx.font = 'bold 11px ui-monospace, monospace';
    const pill = Math.ceil(ctx.measureText(e.callsign).width) + 12;
    ctx.beginPath();
    ctx.roundRect(x + 24, y + 4, pill, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#141b1a';
    ctx.fillText(e.callsign, x + 30, y + 12);
    ctx.fillStyle = '#f8f4e7';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(e.text, x + 32 + pill, y + 12, w - pill - 40);
  }
  ctx.restore();
}
