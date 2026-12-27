import { getUnitDefinition, SIM_TICK_RATE, lowAmmo } from './simCore.js';
import { crewRole } from './crewWeapons.js';
import { unitInsignia } from './insignia.js';

// Keep the command visible while the weapon is busy. Only the owning commander
// sees the gunner, ammunition ledger and time until the next action.
export function crewPanel(state, u, projected, targeting, readOnly) {
  const def = getUnitDefinition(u.typeId);
  const tube = u.crewWeapon === 'mortar';
  const seconds = ticks => (ticks / SIM_TICK_RATE).toFixed(1) + 's';
  const order = projected || u.fireOrder?.orderType || u.order;
  const fire = order === 'FIRE' || order === 'SMOKE_FIRE';
  const intent = order === 'SMOKE_FIRE' ? 'Smoke' : fire ? tube ? 'HE salvo' : 'Fire'
    : u.holdFire ? 'Hold fire' : order === 'IDLE' ? tube ? 'Stand by' : 'Defend' : order.replaceAll('_',' ');
  const loading = u.crewActivity === 'Reloading' ? u.reloadTicks : u.crewActivity === 'Setting up' ? u.setupTicks
    : u.crewActivity === 'Changing gunner' ? u.handoffTicks : 0;
  const flying = state.projectiles.filter(p=>p.attackerId === u.id && p.kind === u.crewWeapon);
  const first = flying[0];
  const flight = first ? (first.smoke ? 'Smoke' : 'Round') + ' in flight · ' + seconds(first.ttl) : '';
  const pieces = u.soldiers.map(s=>{
    const operator = s.index === u.operatorIndex;
    const station = crewRole(u,s.index);
    const role = operator ? 'Gunner' : station==='loader' ? 'Loader' : station==='spotter' ? 'Guard' : 'Asst.';
    const detail = station==='spotter' ? ' · '+u.guardAmmo+' rifle bursts' : '';
    const health = !s.alive ? 'Lost' : s.injured ? 'Hurt' : 'Fit';
    return `<span class="crew-member ${!s.alive ? 'lost' : operator ? 'operator' : ''}" title="${role} · ${health}${detail}">${!s.alive ? '×' : operator ? 'Gunner' : s.injured ? 'Hurt' : role}</span>`;
  }).join('');
  const ready = u.moraleState === 'Stable';
  const status = u.gunIntegrity===0 ? 'Gun knocked out' : u.abandoned ? 'Weapon abandoned' : u.crewActivity || 'Ready';
  const tools = readOnly || u.abandoned ? '' : `<div class="squad-tools">
    <button data-tool="FIRE" aria-pressed="${targeting==='FIRE'}" ${!u.ammo ? 'disabled':''}><kbd>F</kbd> ${tube ? 'Fire HE' : 'Fire'} · ${u.ammo}</button>
    ${tube ? `<button data-tool="POP_SMOKE" aria-pressed="${targeting==='SMOKE_FIRE'}" ${!u.crewSmoke ? 'disabled':''}><kbd>G</kbd> Smoke · ${u.crewSmoke}</button>` : ''}
    </div>`;
  const hint = u.abandoned ? 'Move the survivors to cover.'
    : u.guardYaw!=null ? 'Guard firing · '+u.guardAmmo+' bursts left'
    : u.drawingSupplies ? 'Resupplying at crate'
    : u.reserveTicks ? 'Reserve opens in ' + seconds(u.reserveTicks)
    : lowAmmo(u) || !u.crewSmoke && tube ? 'O · Right-click a green ammo crate'
    : u.waypoints.length ? 'Stop to set up · ' + def.setupSeconds + 's'
    : tube ? def.minRange + '–' + def.mainRange + ' m · O for range map' : 'Direct · ' + def.mainRange + ' m';
  return `<div class="card-meta">${unitInsignia(u)}<div><strong>${u.shortName}</strong>
    <div class="muted">${projected ? 'Planned · ' : ''}${intent}${!u.abandoned && u.gunIntegrity!=null ? ' · Gun '+u.gunIntegrity+'%' : ''}</div></div>
    <span class="badge ${ready ? '' : 'crew-warning'}">${u.moraleState}</span></div>
    <div class="crew-line"><strong>${status}</strong><span>${loading ? seconds(loading) : u.aliveCount + '/' + u.soldiers.length + ' crew'}</span></div>
    ${tools}
    <div class="crew-hint">${flight || hint}</div>
    <div class="crew-members" aria-label="Weapon crew">${pieces}</div>
    ${readOnly ? `<div class="supply-strip">Rounds ${u.ammo}${tube ? ' · Smoke ' + u.crewSmoke : ''}</div>` : ''}`;
}
