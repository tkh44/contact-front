import { commandBenefits, RALLY_RELIEF } from './commandSupport.js';
// Each faction has four rows in the preview sheet baked from the game meshes.
export const previewKeys = ['rifle','command','scout','breach','atgm','support','engineer','tank',
  'btr','ifv','cavalry','recon','mortar_light','mortar_medium','at_gun','field_gun'];

import { GUN_PASS } from './airSupport.js';
import { unitInsignia } from './insignia.js';
import { strikeProfile } from './strikeProfile.js';
import { buildTaskForce, FORCE_BUDGET, RELAY_LINK_RANGE, RELAY_FIRE_SECONDS, RALLY_COOLDOWN_SECONDS } from './simCore.js';

import { isLaurelGate } from './scenario.js';
import { LAUREL_GATE_BUDGET } from './laurelGateMission.js';

// Match applyLoadoutToFaction without altering the seed or replay header.
export const PLANNER_BUDGET = isLaurelGate ? Math.max(FORCE_BUDGET,LAUREL_GATE_BUDGET) : FORCE_BUDGET;

const presets = [
  ['balanced','Balanced','Infantry and armor','officer_drone'],
  ['armor','Armored column','Lead with two tanks','tank'],
  ['infantry','Light infantry','Clear and hold buildings','infantry'],
  ['mobile','Mechanized','Carry squads forward','ifv'],
  ['guns','Gun line','Mortars and field guns','field_gun']
];

const sections = [
  ['infantry','Infantry',['rifle','scout','command','support','atgm','breach','engineer']],
  ['vehicles','Vehicles',['tank','ifv','btr','cavalry','recon','supply']],
  ['guns','Crew weapons',['mortar_light','mortar_medium','at_gun','field_gun']],
  ['support','Fire support',['mortar_he','mortar_smoke']]
];

const fieldNotes = {
  infantry:`For ${RELAY_FIRE_SECONDS} s of suppression through one smoke screen, keep Command or Recon within ${RELAY_LINK_RANGE} m of your rifles or machine guns.`,
  guns:'Move a crew into position and let it set up. Guns fire at visible targets. Mortars wait for your fire order.',
  support:'These calls come from outside the map. Each purchase adds the listed number of calls. You still need a field unit to deploy.'
};

const labels={
  rifle:'Rifle squad', scout:'Scout patrol', command:'Command team', support:'Machine gun team',
  atgm:'Anti-tank missiles', breach:'Breach team', engineer:'Engineers', tank:'Battle tank',
  ifv:'Tracked IFV', btr:'Wheeled carrier', cavalry:'Light cavalry', recon:'Recon vehicle', supply:'Ammo truck',
  mortar_light:'60 mm light mortar', mortar_medium:'82 mm mortar', at_gun:'100 mm anti-tank gun',
  field_gun:'122 mm field gun', mortar_he:'Air support', mortar_smoke:'Smoke screen'
};

// Prefer the live faction's catalog. Orelia and Severia have different
// carrier capacities, rocket ranges, armor packages and off-map salvos.
function benefit(u,key) {
  if (u.category==='support') {
    const salvo=strikeProfile(u.faction,u.supportKind);
    if (u.supportKind==='he') return `Shared calls · ${salvo.shellsCount} blasts or ${GUN_PASS.length} m strafe · First impact in ${salvo.delaySec} s`;
    return `Screen an advance · ${salvo.shellsCount} × ${salvo.caliberMm} mm per call · First impact in ${salvo.delaySec} s`;
  }
  if (u.crewWeapon==='mortar')
    return `${u.minRange}–${u.mainRange} m · ${u.setupSeconds} s setup · ${u.maxAmmo} explosive rounds and ${u.maxCrewSmoke} smoke`;
  if (u.crewWeapon==='gun') {
    const role=key==='at_gun' ? 'Stop armor' : 'Break defended buildings';
    return `${role} · ${u.mainRange} m direct fire · ${u.setupSeconds} s setup · ${u.maxAmmo} rounds`;
  }
  switch (key) {
    case 'command': return commandBenefits(u.commandRadius)+
      ` Y cuts suppression by up to ${RALLY_RELIEF} every ${RALLY_COOLDOWN_SECONDS} s. Drone guides fire. Rescue specialist treats wounds within 16 m.`;
    case 'scout': return `Sniper + spotter · ${u.sniperRange} m fire · ${u.sightRange} m sight · Halt to aim`;
    case 'rifle': return `Field medic within 8 m · Smoke and ${u.rockets} anti-tank rounds to ${u.lightAtRange} m`;
    case 'breach': return `Clear bunkers · ${u.breachCharges} thermobaric rounds to ${u.breachRange} m`;
    case 'support': return `Stop to brace · Pin enemy troops out to ${u.rifleRange} m`;
    case 'atgm': return `Stop to fire · ${u.atgmAmmo} missiles at 32–${u.atgmRange} m · Keep sight of armor`;
    case 'engineer': return `Fix tracks and repair hulls to 85% · Stay idle within 24 m of stopped armor`;
    case 'tank': return `Engage armor to ${u.mainRange} m · ${u.eraBlocks} reactive armor blocks protect the front and sides`;
    case 'ifv': return `${u.seats} seats · ${u.mobility==='amphibious'?'Amphibious':'Tracked'} · ${u.atgmAmmo} guided missiles to ${u.atgmRange} m`;
    case 'btr': return `${u.seats} seats for a full rifle squad · 30 mm cannon · Fast on roads`;
    case 'cavalry': return `${u.seats} seats for a scout patrol · ${u.sightRange} m sight · Heavy machine gun`;
    case 'recon': return `${u.sightRange} m sight · Spot for rifles and machine guns within ${RELAY_LINK_RANGE} m to suppress through smoke`;
    default: return u.role;
  }
}

function portrait(u, key) {
  if (key==='supply') return `<span class="force-portrait force-supply" aria-hidden="true" style="background-position:0 ${u.faction==='orelia'?0:100}%"></span>`;
  if (u.category==='support') {
    const path = u.supportKind==='he'
      ? 'M12 1 14 8 22 14V16L14 14V18L17 21H7L10 18V14L2 16V14L10 8Z'
      : 'M2 20H22M5 16C0 16 2 10 5 10C4 6 9 4 12 8C13 1 22 4 19 9C21 14 13 14 14 10';
    return `<svg class="force-call" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="${path}"/></svg>`;
  }
  const n=previewKeys.indexOf(key)+(u.faction==='severia'?16:0);
  return `<span class="force-portrait" aria-hidden="true" style="background-position:${n%4*100/3}% ${Math.floor(n/4)*100/7}%"></span>`;
}

function row({u,key,qty},remaining,summary,solo) {
  const label=labels[key];
  const calls=u.category==='support';
  const spec=calls ? '+'+u.charges+' calls' : u.isVehicle ? u.shortName : u.squadSize+' troops';
  const description=benefit(u,key);
  const extra=key==='engineer' ? ' · '+u.role+' · Track repairs need no spare parts. Escort adds smoke cover.' : '';
  const deficit=u.cost-remaining;
  const shortage=deficit>0?' · Free '+deficit+' more points to add':'';
  const title=(u.name+' · '+summary(u)+extra+shortage).replaceAll('"','&quot;');
  return `
    <div class="force-line ${qty?'assigned':''}" data-unit="${u.id}" title="${title}">
      ${portrait(u,key)}
      <div class="force-info"><strong>${label}</strong> <span>${spec}</span><small>${description}</small></div>
      <span class="unit-price">${u.cost} pt${solo && deficit>0 ? `<em>${deficit} short</em>` : ''}</span>
      <div class="quantity">
        <button type="button" aria-label="Remove ${label}" data-req-remove="${u.id}" ${qty?'':'disabled'}>−</button>
        <output aria-label="${label} selected">${qty}</output>
        <button type="button" aria-label="Add ${label}" data-req-add="${u.id}"
          ${deficit>0?`disabled title="Free ${deficit} more points to add ${label}"`:''}>+</button>
      </div>
    </div>`;
}

export function forcePlanner({faction,catalog,loadout,spent,section,summary,solo,changed=false,mapName='',badge=''}) {
  const remaining=PLANNER_BUDGET-spent;
  const counts=new Map();
  for (const id of loadout) counts.set(id,(counts.get(id)||0)+1);
  const groups=sections.map(([id,name,keys])=>{
    const items=keys.flatMap(key=>{
      const u=catalog.find(entry=>entry.id.slice(4)===key);
      return u && (solo || key!=='supply') ? [{key,u,qty:counts.get(u.id)||0}] : [];
    });
    return {id,name,items,points:items.reduce((n,{u,qty})=>n+u.cost*qty,0),qty:items.reduce((n,item)=>n+item.qty,0)};
  });
  const size=groups.filter(g=>g.id!=='support').reduce((n,g)=>n+g.qty,0);
  const calls=groups.find(g=>g.id==='support').items.reduce((n,{u,qty})=>n+u.charges*qty,0);
  const presetButtons=presets.map(([id,name,detail,variant])=>{
    const preset=buildTaskForce(faction,id);
    const current=preset.length===loadout.length && preset.every((type,i)=>loadout[i]===type);
    return `<button type="button" ${id==='balanced'?'id="btn-req-preset"':''} data-force="${id}" aria-pressed="${current}">
      ${solo?unitInsignia({variant}):''}<strong>${name}</strong><small>${detail}</small></button>`;
  }).join('');
  const roster=groups.filter(g=>g.qty).map(g=>`
    <div class="force-group"><h4>${g.name}${solo?`<span>${g.points.toLocaleString('en-US')} pt</span>`:''}</h4>
      ${g.items.filter(item=>item.qty).map(({key,u,qty})=>`
        <button type="button" data-show-unit="${u.id}" data-section="${g.id}" title="Edit ${labels[key]}">
          ${unitInsignia(u.category==='support'?{variant:'mortar_medium'}:u)}
          <span>${labels[key]}</span><b>${u.category==='support'?qty*u.charges+' calls':'×'+qty}</b>
        </button>`).join('')}
    </div>`).join('');
  const ready=size>(counts.get((faction==='orelia'?'otf_':'sga_')+'supply')||0) && remaining>=0;
  const tip=remaining<0 ? 'Remove units to stay within budget.' :
    !ready ? 'Add at least one field unit. Trucks and fire support need a combat unit.' :
    catalog.every(u=>u.cost>remaining) ? 'Remove a unit with − to free up points.' :
    'Use + and − to adjust your force.';
  const budget=`
    <div class="force-total" role="status" aria-atomic="true">
      <div><strong>${Math.abs(remaining).toLocaleString('en-US')} pts ${remaining<0?'over':'left'}</strong>
        <span>${spent.toLocaleString('en-US')} / ${PLANNER_BUDGET.toLocaleString('en-US')} spent</span></div>
      <div class="force-budget"><i style="inline-size:${Math.min(100,100*spent/PLANNER_BUDGET)}%"></i></div>
    </div>`;
  return `
    ${solo?`<header class="choice-head">
      ${badge}
      <div>
        <p class="eyebrow">${faction==='orelia'?'Orelia':'Severia'}${mapName?' · '+mapName:''}</p>
        <h2>Choose force</h2>
      </div>
      ${budget}
    </header>`:''}
    <section class="force-workspace">
      <div class="force-presets" role="group" aria-label="Choose a starting force">${presetButtons}</div>
      <div class="force-editor">
        <section class="force-catalog" aria-label="Available units">
          <div class="force-filters" role="group" aria-label="Unit category">
            ${groups.map(g=>`<button type="button" data-unit-group="${g.id}" aria-pressed="${section===g.id}">${g.name}</button>`).join('')}
          </div>
          <div class="force-list" aria-label="Unit quantities">
            ${groups.map(g=>`<div data-catalog="${g.id}" aria-label="${g.name}" role="group" ${g.id===section?'':'hidden'}>
              ${g.items.map(item=>row(item,remaining,summary,solo)).join('')}
              ${fieldNotes[g.id]?`<p class="force-note">${fieldNotes[g.id]}</p>`:''}</div>`).join('')}
          </div>
        </section>
        <aside class="force-roster">
          <div class="force-heading"><h3>Your force</h3><button type="button" id="btn-req-clear" ${!loadout.length?'disabled':''}>Clear force</button></div>
          <div class="force-strength" role="status">${size} field unit${size===1?'':'s'} · ${calls} off-map call${calls===1?'':'s'}</div>
          <div class="force-group-list">${roster || '<p>Choose a starting force above or add units with +.</p>'}</div>
        </aside>
      </div>
    </section>
    <footer class="force-actions">
      ${solo?`
        <p class="choice-help" role="status">${ready && changed ? 'Applying a changed force will reposition your units.' : tip}</p>
        <div class="chip-row">
          <button type="button" class="btn" id="btn-close-briefing">Cancel</button>
          <button type="button" class="btn btn-primary" id="btn-deploy-arrange" ${ready?'':'disabled'}>Apply force
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m4 12 5 5L20 6"/></svg>
          </button>
        </div>`:`${budget}<p>${tip}</p>`}
    </footer>`;
}
