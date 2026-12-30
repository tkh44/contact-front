// One operation, one accepted history. A retry reads the original launch
// snapshot. Only committing its proposed result replaces the later chapters.
import { returningContact, validContact } from './campaignIntel.js';
import { reserveShortfall, validShortfall } from './campaignAttrition.js';
import { survivingHoles, validHoles } from './campaignScars.js';
import { optionalStatus } from './campaignGoals.js';
import { lossMask, validLosses, serviceRecord } from './serviceRecord.js';
import { componentInfo, COMPONENT_STEPS } from './vehicleDamage.js';
import { getUnitDefinition } from './simCore.js';
import { buildings as laurelBuildings } from './laurelGateData.js';

export const campaignKey = 'contact-front.operation.relief';
export const missionDefs = [
  { mapId:'orchard', title:'First light', seed:2026,
    brief:'The garrison at Sugarlands has one night of fuel left. Three tanker crews are waiting behind the orchard. They need a clear road through the village.' },
  { mapId:'axle', title:'The fuel run', seed:2027,
    brief:'The tankers made it out of the orchard. Two loads will get the carriers rolling at Siversk. With only one, the relief column will have to cross on foot.' },
  { mapId:'siversk', title:'Across the river', seed:2028,
    brief:'Two loads made it through. The carriers are fueled, but the far bank is still under fire. Get a foothold so the column can cross behind you.' },
  { mapId:'laurelgate', title:'Break the line', seed:2030,
    brief:'The garrison has fallen back to the lodge. Break through and reopen the pass. Save what shelter you can. Your people will need it on the way home.' },
  { mapId:'laurelgate', title:'The road home', seed:2031,
    brief:'The wounded are on the road. A Severian column is closing from the west. Press P to position the rear guard in surviving bunkers and trenches. Hold until the last vehicle clears the pass.' }
];

export function missionBrief(chapter, fuel, relief) {
  if (chapter === 2 && relief) return 'A section is cut off in the Flats. The north bank houses cover the bridge. ' +
    (fuel === 2 ? 'Screen your carrier with smoke or take armor over the east pontoon and hit the bridge from behind.'
      : 'Cross at the western trestle on foot. Work through the rail houses toward the Flats.');
  return chapter === 2 && fuel === 1
    ? 'One load is available for the crossing. The spare carrier stays behind. Clear a way through the grain yards so the relief teams can use the old rail crossing on foot.'
    : missionDefs[chapter]?.brief;
}

const caps = [6, 9, 12, 14, 14];
const support = ['otf_mortar_smoke','otf_mortar_he'];
const classNames = ['command','rifle','scout','support','tank','mortar_light','engineer','ifv','btr','breach','atgm','mortar_medium'];
const names = ['Kestrel','Lark','Finch','Rook','Bison','Ember','Flint','Marten','Osprey','Pike','Iris','Cedar','Ash','Wren','Otter','Frost','Grove','Copper','Raven','Stone','Maple','Merlin'];

function team(typeId, name) {
  const def = getUnitDefinition(typeId);
  const isVehicle = !!def.isVehicle;
  const maxHp = isVehicle ? def.maxHp : def.squadSize * 100;
  const maxRockets = def.rockets || (def.lightAtRange ? 2 : 0);
  return {typeId, name, role:def.shortName, isVehicle, veteran:0, hp:maxHp, maxHp,
    soldiers:def.squadSize, maxSoldiers:def.squadSize, ammo:def.maxAmmo, maxAmmo:def.maxAmmo,
    rockets:maxRockets, maxRockets, atgmAmmo:def.atgmAmmo || 0, maxAtgmAmmo:def.atgmAmmo || 0};
}

export function newCampaign() {
  return {version:1,revision:null,chapter:0,fuel:0,points:0,buildings:[],history:[],
    roster:classNames.slice(0,6).map((role,i)=>team('otf_'+role,names[i]))};
}

function snapshot(c, chapter) {
  if (chapter === c.chapter) {
    const {fuel,points,roster,buildings} = c;
    return {chapter, fuel, points, roster, buildings, ...(c.craters ? {craters:c.craters} : {}),
      ...(c.contact ? {contact:c.contact} : {}),
      ...(c.enemyShortfall ? {enemyShortfall:c.enemyShortfall} : {}),
      ...(c.slowOrders ? {slowOrders:true} : {})};
  }
  return c.history[chapter]?.start;
}

export function campaignOptions(c, chapter=c.chapter) {
  const start = snapshot(c,chapter);
  if (!start || !missionDefs[chapter]) throw new Error('Mission unavailable');
  const {mapId,seed} = missionDefs[chapter];
  return {mapId,seed,movementVersion:2,budget:5000,playerFaction:'orelia',autoStartBattle:false,
    oreliaLoadout:[...start.roster.map(u=>u.typeId),...support,...(chapter===0?[]:support)],
    campaign:{...structuredClone(start), ...(chapter===2 ? {relief:true} : {})}};
}

// Only the arriving detachment can be reassigned. Keep its callsign and slot
// so existing soldiers and purchases retain their service records.
const assignments = {
  1: [['ifv','Marten escort','Carry a team under armor alongside the tankers.'],
      ['rifle','Foot escort','Send twelve more riflemen to clear the depots.']],
  2: [['btr','Steel Span','Fuel the carrier. Open the span and relieve the Flats.'],
      ['scout','Rail trestle','Send spare fuel to the lodge. Take scouts through the trestle to the Flats.']],
  3: [['mortar_medium','Mortar section','Bring an 82 mm mortar to suppress the gate.'],
      ['breach','Breach team','Take another assault team into the bunkers.']]
};

export function operationalChoice(c) {
  const i=c.chapter, orders=assignments[i];
  const last=c.history[i-1];
  if (!orders || !last || (i===2 && last.delivered<2)) return null;
  const active=Number(last.alternative===true);
  const slot=c.roster.findIndex(u=>!u.veteran && u.name.endsWith('-'+(i+1)) && u.typeId==='otf_'+orders[active][0]);
  if (slot<0) return null;
  return {slot,active,orders};
}

export function changeOrders(c) {
  const choice=operationalChoice(c);
  if (!choice) throw new Error('Orders unavailable');
  const {slot,active,orders}=choice;
  const next=structuredClone(c);
  const last=next.history.at(-1);
  if (active) delete last.alternative;
  else last.alternative=true;
  next.roster[slot]=team('otf_'+orders[1-active][0],c.roster[slot].name);
  // The delivery receipt stays intact. Only fuel allocated to the column
  // determines which sites the existing battle and AI will contest.
  if (c.chapter===2) next.fuel=active ? 2 : 1;
  return next;
}

// Replacements go to the most depleted teams first. Infantry recover
// between actions, but hull repairs cost requisition points.
function reinforce(roster, n, priority) {
  const first = priority && roster.find(u=>u.name===priority && !u.isVehicle && u.soldiers<u.maxSoldiers);
  if (priority && !first) throw new Error('Replacement priority unavailable');

  while (n-- > 0) {
    const unit = first && first.soldiers<first.maxSoldiers ? first : roster.filter(u=>!u.isVehicle && u.soldiers<u.maxSoldiers)
      .sort((a,b)=>a.soldiers/a.maxSoldiers-b.soldiers/b.maxSoldiers)[0];
    if (!unit) break;
    unit.soldiers++;
    unit.hp = unit.soldiers * 100;
  }
}
function addTeam(c, role) {
  if (c.roster.length >= caps[c.chapter]) return;
  const taken = new Set(c.roster.map(u=>u.name.split('-')[0]));
  const call = names.find(name=>!taken.has(name));
  c.roster.push(team('otf_'+role, call+'-'+(c.chapter+1)));
}

// Missing fields mean factory condition, including on older saves. Store
// only damage so an untouched vehicle keeps its exact legacy launch record.
function clearWear(u) {
  delete u.damagedComponent;
  delete u.componentService;
  delete u.eraBlocks;
}

function needsWorkshop(u) {
  return u.isVehicle && (u.hp<u.maxHp || u.damagedComponent || u.eraBlocks!==undefined);
}

export function offers(c) {
  if (c.chapter === 0 || c.chapter >= missionDefs.length) return [];
  const open = c.roster.length < caps[c.chapter];
  const roster = c.roster;
  const result = [];
  const add = (id,title,detail,cost)=>result.push({id,title,detail,cost,disabled:c.points<cost});
  // The benefit belongs to the surviving specialist. Newly assigned
  // replacements do not inherit the departed soldier’s qualifications.
  const rolls = serviceRecord(c).rolls[c.chapter];
  const people = rolls.flat();
  if (roster.some(u=>u.soldiers<u.maxSoldiers)) {
    const officer = people.find(p=>p.trade==='officer' && p.tours>=3);
    add('people','Replacements',officer
      ? officer.rank+' '+officer.name+' can bring in five replacements instead of four.'
      : 'Fill up to four empty infantry slots.',2);
    const item = result.at(-1);
    item.quantity = officer ? 5 : 4;
    item.veterans = roster.filter((u,i)=>!u.isVehicle && u.soldiers<u.maxSoldiers &&
      rolls[i].some(p=>p.trade==='leader' && p.tours>=3)).map(u=>u.name);
    if (item.veterans.length) item.detail+=' Prioritize a veteran leader for one extra recruit.';
  }
  if (roster.some(needsWorkshop)) {
    const tech = people.find(p=>p.trade==='engineer' && p.tours>=2);
    add('repair','Workshop','Restore hulls, damaged parts and reactive armor on '+
      roster.filter(needsWorkshop).map(u=>u.name).join(', ')+'.'+
      (tech ? ' '+tech.rank+' '+tech.name+' saves 1 RP.' : ''),tech ? 1 : 2);
  }
  if (roster.some(u=>u.ammo<u.maxAmmo || u.rockets<u.maxRockets || u.atgmAmmo<u.maxAtgmAmmo))
    add('supply','Supply drop','Restock all teams, including rockets and missiles.',1);
  if (open) {
    add('rifle','Rifle reserve','Attach a fresh twelve-person squad.',4);
    if (!roster.some(u=>u.typeId==='otf_engineer'))
      add('engineer','Engineer reserve','Attach fresh engineers to escort armor, lay smoke and repair damaged parts in the field.',3);
    const emergency = c.chapter === 4 && !roster.some(u=>u.isVehicle);
    add('ifv','Armored reserve',emergency ? 'No armor survived. Attach a relief Marten at reduced cost.' :
      'Bring a tracked Marten with eight passenger seats.', emergency ? 4 : 5);
  }
  return result;
}

function restock(u) {
  u.ammo=u.maxAmmo;
  u.rockets=u.maxRockets;
  u.atgmAmmo=u.maxAtgmAmmo;
}

export function requisition(c,id,priority) {
  const item = offers(c).find(o=>o.id===id);
  if (!item || item.disabled) throw new Error('Requisition unavailable');
  const next = structuredClone(c);
  next.points -= item.cost;
  if (id==='people') reinforce(next.roster,item.quantity+Number(item.veterans.includes(priority)),priority);
  else if (id==='repair') next.roster.forEach(u=>{ if (u.isVehicle) { u.hp = u.maxHp; clearWear(u); } });
  else if (id==='supply') next.roster.forEach(restock);
  else addTeam(next,id);
  return next;
}

// Scheduled attachments arrive at each rendezvous. If the column was nearly
// wiped out, the relief detail supplies infantry instead of reviving dead teams.
function rendezvous(c) {
  const {roster,chapter} = c;
  for (const u of roster) {
    u.ammo = Math.max(u.ammo, Math.ceil(u.maxAmmo * .4));
    if (u.maxAtgmAmmo) u.atgmAmmo = Math.max(u.atgmAmmo,1);
  }
  if (chapter===1) {
    addTeam(c,'engineer');
    addTeam(c,'ifv');
  } else if (chapter===2) {
    addTeam(c,'breach');
    if (c.fuel===2) addTeam(c,'btr');
  } else if (chapter===3) {
    addTeam(c,'atgm');
    addTeam(c,'mortar_medium');
  }
  const line = () => roster.filter(u=>!u.isVehicle && u.soldiers>=3).length;
  if (line()<3) reinforce(roster,6);
  while (line()<3 && roster.length<caps[chapter]) addTeam(c,'rifle');
  const min = [6,6,8,10,8][chapter];
  const relief = ['rifle','support','engineer','rifle','atgm','scout','mortar_light','breach'];
  for (const role of relief) {
    if (roster.length>=min) break;
    addTeam(c,role);
  }
}

function survivingMember(old,u) {
  const member = {...old,veteran:old.veteran+1,soldiers:u.aliveCount,
    hp:old.isVehicle ? Math.min(old.maxHp,u.hp) : u.aliveCount*100,
    ammo:Math.max(0,u.ammo),rockets:Math.max(0,u.rockets),atgmAmmo:Math.max(0,u.atgmAmmo)};
  if (old.isVehicle) {
    clearWear(member);
    const def = getUnitDefinition(old.typeId);
    if (u.eraBlocks<def.eraBlocks) member.eraBlocks=u.eraBlocks;
    // The column tows disabled hulls to the rendezvous. Crews get them
    // rolling, but a full repair still needs engineers or the workshop.
    if (u.immobilized) member.damagedComponent = def.mobility==='tracked' ? 'tracks' : 'engine';
    else if (componentInfo(u) && u.damagedComponent!=='crew') {
      member.damagedComponent = u.damagedComponent;
      if (u.componentService) member.componentService = u.componentService;
    }
  }
  return member;
}

export function finishCampaign(c,state,lossTimes) {
  const chapter = state.campaign?.chapter;
  const start = snapshot(c,chapter);
  if (!state.done || !start || !missionDefs[chapter]) throw new Error('Incomplete mission');
  if (state.winner!=='orelia') return c;
  const teams = state.units.filter(u=>u.faction==='orelia' && !u.isConvoy);
  const roster = [];
  const lostSlots = [];
  let losses=0, vehiclesLost=0;
  for (const old of start.roster) {
    const u=teams.find(team=>team.campaignName===old.name);
    if (!u || u.typeId!==old.typeId) throw new Error('Unexpected force at debrief');
    lostSlots.push(lossMask(u,old));
    if (u.alive) roster.push(survivingMember(old,u));
    if (old.isVehicle) vehiclesLost+=Number(!u.alive);
    else losses+=old.soldiers-(u.alive ? u.aliveCount : 0);
  }
  const delivered = chapter===1 ? state.convoy?.delivered : 0;
  // Both yards can finish pumping in the same tick. Keep the actual receipt,
  // but a third tanker cannot earn the two-load reward twice.
  if (chapter===1 && !count(delivered,1,3)) throw new Error('Missing delivery receipt');
  const bonus = delivered>=2 ? 2 : Number(roster.length===start.roster.length);
  const earned = Math.min(8-start.points,4+bonus);
  const buildings = chapter>=3
    ? state.buildings.map(b=>({id:b.id,hp:Math.max(0,b.hp)})) : [];
  const optional = optionalStatus(state).met;
  if (optional && chapter+1<missionDefs.length) roster.forEach(restock);
  const report = {start,losses,vehiclesLost,delivered,earned,lostSlots,optional};
  if (lossTimes) report.lossTimes = lossTimes;
  const next = {version:c.version, revision:c.revision, chapter:chapter+1, fuel:Math.min(2,delivered)||start.fuel,
    points:start.points+earned,roster,buildings,
    history:structuredClone([...c.history.slice(0,chapter),report])};
  const contact=returningContact(state);
  if (contact) next.contact=contact;
  if (start.slowOrders) next.slowOrders=true;
  if (chapter===3) {
    const shortfall=reserveShortfall(state);
    if (shortfall) next.enemyShortfall=shortfall;
    const holes=survivingHoles(state.craters);
    if (holes.length) next.craters=holes;
  }
  if (c.alternate) next.alternate=structuredClone(c.alternate);
  if (next.chapter<missionDefs.length) rendezvous(next);
  return next;
}

function count(value, min, max) {
  return Number.isInteger(value) && value>=min && value<=max;
}

function validTeam(u,chapter) {
  if (!u || typeof u.typeId!=='string' || !u.typeId.startsWith('otf_') ||
    !classNames.includes(u.typeId.slice(4)) || typeof u.name!=='string' ||
    !/^[A-Za-z]{1,16}(-[2-5])?$/.test(u.name)) return false;
  const base = team(u.typeId,u.name);
  const def = getUnitDefinition(u.typeId);
  if (u.eraBlocks!==undefined && (!base.isVehicle || !count(u.eraBlocks,0,def.eraBlocks-1))) return false;
  if (u.damagedComponent!==undefined && (!base.isVehicle || typeof u.damagedComponent!=='string' ||
      !componentInfo(u) || u.damagedComponent==='crew' ||
      (u.damagedComponent==='tracks' && def.mobility!=='tracked') ||
      (u.damagedComponent==='secondary' && def.modelKey!=='tank'))) return false;
  if (u.componentService!==undefined && (!u.damagedComponent || !count(u.componentService,1,COMPONENT_STEPS-1))) return false;
  return ['role','isVehicle','maxHp','maxSoldiers','maxAmmo','maxRockets','maxAtgmAmmo']
    .every(k=>u[k]===base[k]) && count(u.veteran,0,chapter) &&
    count(u.soldiers,1,u.maxSoldiers) && Number.isFinite(u.hp) && u.hp>0 && u.hp<=u.maxHp &&
    (u.isVehicle || u.hp===u.soldiers*100) && count(u.ammo,0,u.maxAmmo) &&
    count(u.rockets,0,u.maxRockets) && count(u.atgmAmmo,0,u.maxAtgmAmmo);
}

function validStart(s) {
  if (!s || !count(s.chapter,0,missionDefs.length) || !count(s.points,0,8) ||
      !(s.chapter<2 ? s.fuel===0 : count(s.fuel,1,2))) return false;
  if (s.slowOrders!==undefined && s.slowOrders!==true) return false;
  const {chapter,roster,buildings}=s;
  const complete = chapter===missionDefs.length;
  return validContact(s) && validHoles(s) && validShortfall(s) && Array.isArray(roster) && count(roster.length,complete?0:6,caps[chapter]??14) &&
    roster.every(u=>validTeam(u,chapter)) && new Set(roster.map(u=>u.name)).size===roster.length &&
    Array.isArray(buildings) && buildings.length===(chapter>=4?laurelBuildings.length:0) &&
    buildings.every(b=>{
      const def=laurelBuildings.find(d=>d.id===b?.id);
      return def && Number.isFinite(b.hp) && b.hp>=0 && b.hp<=def.maxHp;
    }) && new Set(buildings.map(b=>b.id)).size===buildings.length;
}

export function validCampaignSetup(opts) {
  const s = opts?.campaign;
  if (!validStart(s) || s.chapter>=missionDefs.length) return false;
  if (s.relief !== undefined && (s.chapter !== 2 || s.relief !== true)) return false;
  const expected = campaignOptions(s);
  // Older Axle and return-to-Gate checkpoints opened directly in battle.
  const legacyStart = opts.autoStartBattle === true && (s.chapter === 1 || s.chapter === 4);
  return (opts.autoStartBattle === false || legacyStart) &&
    ['mapId','seed','playerFaction','budget','movementVersion'].every(k=>opts[k]===expected[k]) &&
    Array.isArray(opts.oreliaLoadout) && opts.oreliaLoadout.length===expected.oreliaLoadout.length &&
    opts.oreliaLoadout.every((id,i)=>id===expected.oreliaLoadout[i]) &&
    (opts.severiaLoadout===undefined || Array.isArray(opts.severiaLoadout) &&
      (!s.contact || s.chapter===1 || opts.severiaLoadout.includes(s.contact.typeId)) &&
      opts.severiaLoadout.length<=20 && opts.severiaLoadout.every(id=>typeof id==='string' &&
        getUnitDefinition(id)?.faction==='severia'));
}

function validTimeline(c) {
  return c?.version===1 && typeof c.revision==='string' && c.revision.length>0 &&
    validStart(c) && Array.isArray(c.history) && c.history.length===c.chapter &&
    c.history.every((entry,i)=>entry?.start?.chapter===i && validStart(entry.start) &&
      (i<2 || entry.start.fuel===c.fuel) &&
      (entry.optional===undefined || typeof entry.optional==='boolean') &&
      count(entry.losses,0,168) && count(entry.vehiclesLost,0,14) && count(entry.earned,0,6) && validLosses(entry) &&
      (entry.alternative===undefined || (entry.alternative===true && i<3)) &&
      (i===1 ? count(entry.delivered,1,3) && (entry.alternative
        ? entry.delivered>=2 && c.fuel===1
        : Math.min(2,entry.delivered)===c.fuel) : entry.delivered===0));
}

function validCampaign(c) {
  return validTimeline(c) && (c.alternate===undefined ||
    (validTimeline(c.alternate) && c.alternate.alternate===undefined));
}

export function readCampaign(storage) {
  const raw=storage.getItem(campaignKey);
  if (raw==null) return null;
  let c;
  try { c=JSON.parse(raw); } catch { /* Preserve unreadable data for recovery. */ }
  if (!validCampaign(c)) throw new Error('Campaign save damaged or incompatible.');
  return c;
}

// Reject stale tabs and failed writes without marking a proposal as accepted.
export function writeCampaign(storage,c,expectedRevision=c.revision) {
  if ((readCampaign(storage)?.revision??null)!==expectedRevision) {
    throw new Error('Campaign changed. Reopen headquarters to load the latest orders.');
  }
  const updated={...c,revision:crypto.randomUUID()};
  if (!validCampaign(updated)) throw new Error('Cannot save an invalid campaign.');
  storage.setItem(campaignKey,JSON.stringify(updated));
  c.revision=updated.revision;
  return c;
}
