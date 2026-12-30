import {
  missionDefs, missionBrief, newCampaign, readCampaign, writeCampaign, offers, requisition, operationalChoice, changeOrders
} from './campaign.js';
import { rewindCampaign, swapCampaign } from './campaignRewind.js';
import { contactBrief, decoration } from './campaignIntel.js';
import { attritionBrief } from './campaignAttrition.js';
import { enemyCommander } from './commanderProfiles.js';
import { componentInfo } from './vehicleDamage.js';
import { attachRouteMap } from './campaignRouteMap.js';
import { serviceRecord, dutyLabel, specialty, rollSection } from './serviceRecord.js';
import { optionalOrder, optionalResult } from './campaignGoals.js';
import { campaignObjective } from './campaignBattle.js';
import { unitInsignia } from './insignia.js';
import { getUnitDefinition, SIM_TICK_RATE } from './simCore.js';

// Positions in the reconnaissance artwork, not the simulation's metre grid.
const route = [
  {place:'Orchard Vale', action:'Advance', marks:[['Junction',50,50]], line:'M800 860V540'},
  {place:'Broken Axle', action:'Escort', marks:[['West depot',16,14],['The Fork',50,51],['East silos',84,14]],
    line:'M800 840V545 M730 415 Q375 270 315 180 M870 415 Q1250 268 1290 180'},
  {place:'Siversk', action:'Cross', marks:[['North bridgehead',50,31],['Steel span',50,52]], line:'M800 855V565'},
  {place:'Laurel Gate', action:'Assault'},
  {place:'Laurel Gate', action:'Defend'}
];
const ford = {marks:[['Trestle',11,50],['Grain silo',67,70]],
  line:'M405 850Q205 741 190 545 M935 860L1015 706'};
const number = i => String(i + 1).padStart(2,'0');
const esc = value => String(value).replace(/[&<>"']/g, s => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[s]);
function clock(tick) {
  const s = Math.floor(tick / SIM_TICK_RATE);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
const spanRelief = {marks:[['Steel Span',50,52],['Flats',39,26]], line:'M800 855V340L645 236'};
const railRelief = {marks:[['Rail Trestle',11,50],['Flats',39,26]], line:'M405 850Q205 741 190 545L190 300L590 233'};
function survey(i, fuel, relief) {
  const {marks, line} = i !== 2 ? route[i] : relief ? (fuel < 2 ? railRelief : spanRelief) : fuel < 2 ? ford : route[i];
  return `<div class="hq-frame"><div class="hq-survey" data-map="${missionDefs[i].mapId}" data-ford="${i === 2 && fuel < 2 && !relief}" aria-hidden="true">
    ${marks ? `<svg viewBox="0 0 1600 900" fill="none">
      <defs><marker id="hq-arrow" orient="auto" markerWidth="8" markerHeight="8" refX="5" refY="4"><path d="M0 0L8 4L0 8L2 4Z" fill="currentColor"/></marker></defs>
      ${relief ? `<g stroke="#a2efda" stroke-width="6">
        <path d="M1390 830 Q1450 590 1370 465 T1150 260 L932 249" stroke-dasharray="14 15"/>
        <path d="M969 224L925 249L968 277"/>
        <rect x="1324" y="346" width="24" height="114" transform="rotate(-20 1336 403)" fill="#193436"/>
        <rect x="1034" y="510" width="516" height="72" rx="6" fill="#0e2223" stroke="none"/>
        <text x="1292" y="560" text-anchor="middle" font-family="sans-serif" font-size="45" font-weight="600" fill="#a2efda" stroke="none">Pontoon · Armor flank</text>
      </g>` : ''}
      <path d="${line}" stroke="currentColor" stroke-width="7" stroke-dasharray="20 14" marker-end="url(#hq-arrow)" />
    </svg>${marks.map(([name,x,y])=>`<span class="hq-pin" data-align="${x>74?'end':'start'}" style="inset-inline-start:${x}%;inset-block-start:${y}%"><span>${name}</span></span>`).join('')}` : ''}
    </div><span class="hq-negative">OTF &nbsp; / &nbsp; ${number(i)} &nbsp; · &nbsp; ${marks ? 'Air survey' : 'Gate camera'}</span>
  </div>`;
}
function manifest(roster, roll) {
  if (!roster.length) return '<p class="hq-note">No teams returned.</p>';
  return `<ul class="hq-manifest">${roster.map((u,i)=>{
    const strength = u.isVehicle ? Math.ceil(u.hp / u.maxHp * 100) + '% hull' : u.soldiers + '/' + u.maxSoldiers + ' ready';
    const stores = [u.maxAmmo && u.ammo + '/' + u.maxAmmo + ' ammo',u.maxAtgmAmmo && u.atgmAmmo + '/' + u.maxAtgmAmmo + ' missiles', u.maxRockets && u.rockets + '/' + u.maxRockets + ' AT'].filter(Boolean);
    const fault = componentInfo(u);
    const era = u.eraBlocks===undefined ? '' : u.eraBlocks+'/'+getUnitDefinition(u.typeId).eraBlocks+' reactive armor';
    const team = roll?.[i];
    const lead = team?.[0];
    const decorated = team?.some(p=>decoration(p));
    return `<li><details class="hq-team"><summary>${unitInsignia(getUnitDefinition(u.typeId))}
      <span><b>${esc(u.name)}</b> · ${esc(u.role)}
        <small>${decorated ? '<b title="Decorations in team details">★</b> ' : ''}${lead ? lead.rank+' '+lead.name : 'Names unavailable'}${u.veteran ? ' · '+u.veteran+(u.veteran === 1 ? ' mission' : ' missions') : ''}</small></span>
      <span><b class="${fault || era || u.hp < u.maxHp || u.soldiers < u.maxSoldiers ? 'hq-worn' : ''}">${esc(strength)}</b>
        ${fault ? '<small class="hq-fault">'+fault.label+' · '+fault.effect+'</small>' : ''}
        ${era ? '<small class="hq-fault">'+era+'</small>' : ''}
        <small>${esc(stores.join(' · '))}</small></span></summary>
      ${team ? `<div class="hq-people">${team.map(p=>{
        const honor=decoration(p);
        return `<div>
        <span><b>${p.rank} ${p.name}</b><small>${dutyLabel(p)}</small></span>
        <span>${p.tours} ${p.tours===1?'mission':'missions'}<small>${specialty(p)}</small>${honor?'<small class="hq-task">★ '+honor+'</small>':''}</span>
      </div>`;
      }).join('')}</div>` : '<p class="hq-note">This mission predates individual service records.</p>'}
    </details></li>`;
  }).join('')}</ul>`;
}

function records(campaign,reports) {
  const lost = reports.flatMap(r=>r.lost);
  const missing = reports.flatMap(r=>r.missing);
  const totals = campaign.history.reduce((n,r)=>n+r.losses,0);
  return `<section class="hq-history">
    <h3>Company memorial</h3>
    ${totals ? `<p>${totals} ${totals===1?'soldier':'soldiers'} lost across the operation.</p>` : '<p>No infantry losses recorded.</p>'}
    ${rollSection('Roll of honor',lost)}
    ${rollSection('Crew unaccounted for',missing)}
    ${reports.some(r=>!r.recorded)?'<p>Earlier chapters recorded totals only. Individual records begin with the first named roll.</p>':''}
    <h3>After-action reports</h3>
    ${reports.length?'':'<p>Clear a mission to see its report here.</p>'}
    ${reports.map((report,i)=>{
      const entry = campaign.history[i];
      return `<details class="hq-chapter" ${i===reports.length-1?'open':''}>
        <summary>${number(i)} · ${missionDefs[i].title} <small>+${entry.earned} RP · ${entry.losses} lost · ${entry.vehiclesLost} vehicle${entry.vehiclesLost===1?'':'s'} lost</small></summary>
        ${optionalResult(entry) ? '<p>'+esc(optionalResult(entry))+'</p>' : ''}
        ${entry.delivered ? '<p>'+entry.delivered+' of 3 tanker crews delivered fuel.</p>':''}
        ${report.recorded ? `<p>${report.returned} returned · ${report.promoted.length} promoted</p>
        ${rollSection('Personnel lost',report.lost,true)}
        ${rollSection('Crew unaccounted for',report.missing)}
        ${rollSection('Promotions',report.promoted)}
        ${rollSection('First qualifications',report.qualified)}` : ''}
      </details>`;
    }).reverse().join('')}
    <p>One mission earns a qualification. Three earn veteran status. Promotions come after two and four missions. After two missions, a surviving engineer cuts workshop cost to 1 RP. After three, a surviving officer can bring in five replacements for 2 RP. Prioritize a squad led by a three-mission veteran for one additional recruit.</p>
  </section>`;
}
function orders(items) {
  if (!items.length) return '<p class="hq-note">No requests pending. Clear a mission to earn 4 requisition points (RP). Replacements cost 2 points. A workshop repair costs 1 or 2 points depending on your engineers. A supply drop costs 1 point. Save up to 8 points for the next mission.</p>';
  return `<p class="hq-note">Spend now or keep up to 8 requisition points (RP) for later. All purchases save immediately.</p>
    ${items.map(({title,detail,cost,disabled},i)=>`<button type="button" data-buy="${i}" ${disabled?'disabled':''}>
      <span><b>${esc(title)}</b><small>${esc(detail)}</small></span><strong>${cost} RP</strong></button>`).join('')}`;
}

// Called each time the headquarters opens. A mission retry uses its original
// starting roster. The result is replaced only after the post-battle decision.
export function mountCampaignHQ(el, { onClose, onLaunch, checkpoint=null }) {
  const doc = el.ownerDocument;
  const find = selector => el.querySelector(selector);
  let campaign, storage, selected, shopping = false, pending = null;
  const unmount = () => {
    el.removeEventListener('keydown', keys);
    el.removeEventListener('click', click);
    el.replaceChildren();
  };
  function keys(e) {
    if (find('dialog[open]')) {
      if (e.key === 'Escape') e.stopPropagation();
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  }
  el.addEventListener('keydown', keys);
  el.addEventListener('click', click);
  try {
    storage = doc.defaultView.localStorage;
    campaign = readCampaign(storage) || newCampaign();
  } catch {
    el.innerHTML = `<div class="campaign-hq"><section class="hq-error"><h2>Campaign unavailable</h2>
      <p>Check storage permissions or open the game in the browser that made this save. Your data is untouched.</p>
      <button type="button" data-back>Mission briefing</button></section></div>`;
    find('[data-back]').focus();
    return unmount;
  }
  let complete, showSurvivors, feedback, modal, logOpen;
  function drawDesk() {
    complete = campaign.chapter === route.length;
    selected = complete ? route.length - 1 : campaign.chapter;
    if (checkpoint?.revision !== campaign.revision || checkpoint?.chapter > campaign.chapter || !route[checkpoint?.chapter]) checkpoint = null;
    if (checkpoint) selected = checkpoint.chapter;
    showSurvivors = complete && !checkpoint;
    el.innerHTML = `<div class="campaign-hq">
      <header class="hq-header"><button data-back type="button">Mission briefing</button>
        <h1>The Relief Column</h1><span class="hq-label">${complete ? 'Campaign complete' : 'Campaign &nbsp; / &nbsp; '+campaign.chapter+' of 5 cleared'}</span></header>
      <nav aria-label="Campaign route" class="hq-route">${route.map(({place,action},i)=>{
        const state = i < campaign.chapter ? 'Cleared' : i === campaign.chapter ? 'Current' : 'Preview';
        return `<button type="button" data-stage="${i}" data-state="${state}" ${state==='Current'?'aria-current="step"':''} aria-label="${number(i)} · ${place} · ${action} · ${state}">
          <span>${number(i)}</span><div><strong>${place}</strong><small>${action}${state === 'Preview' ? ' · Locked' : ''}</small></div></button>`;
      }).join('')}</nav>
      <div class="hq-desk">
        <section class="hq-brief" aria-live="polite"></section>
        <section class="hq-company" aria-label="Company"></section>
      </div>
      <footer class="hq-actions"><span role="status"></span>
        <section class="hq-pace" aria-label="Enemy command pace"></section><div></div></footer>
      <dialog aria-labelledby="hq-confirm-title"><h2 id="hq-confirm-title"></h2><p></p>
        <label hidden class="hq-priority">Fill first<select data-priority></select></label>
        <output data-receipt aria-live="polite"></output><div>
        <button type="button" data-cancel autofocus>Cancel</button><button type="button" data-confirm class="hq-primary"></button>
      </div></dialog>
    </div>`;
    feedback = find('[role=status]');
    modal = find('dialog');
    attachRouteMap(el, campaign, checkpoint);
    logOpen = shopping = false;
  }
  drawDesk();
  function commitOrders(next) {
    writeCampaign(storage,next);
    campaign=next;
    drawDesk();
    render();
    find('[data-stage="'+selected+'"]').focus({preventScroll:true});
  }
  const button = (key, title, primary=false) => `<button type="button" data-${key} ${primary?'class="hq-primary"':''}>${title}</button>`;
  const confirm = (title,body,label,callback) => {
    modal.querySelector('h2').textContent = title;
    modal.querySelector('p').textContent = body;
    modal.querySelector('[data-confirm]').textContent = label;
    modal.querySelector('.hq-priority').hidden = true;
    modal.querySelector('[data-receipt]').textContent = '';
    pending = callback;
    modal.showModal();
  };
  function purchase(item) {
    let next = requisition(campaign,item.id);
    confirm(item.title,item.detail + ' This leaves ' + next.points + ' RP.', 'Spend '+item.cost+' RP', () => {
      writeCampaign(storage,next);
      campaign = next;
      shopping = false;
      render();
      find('[data-supply]').focus({preventScroll:true});
      feedback.textContent = item.title + ' · Saved in this browser';
    });
    if (item.id!=='people') return;
    const vacancies = campaign.roster.filter(u=>!u.isVehicle && u.soldiers<u.maxSoldiers);
    const select = modal.querySelector('[data-priority]');
    const preview = () => {
      modal.querySelector('[data-receipt]').textContent = next.roster.flatMap((u,i)=>{
        const before = campaign.roster[i].soldiers;
        return before===u.soldiers ? [] : [u.name+'  '+before+' → '+u.soldiers+'/'+u.maxSoldiers];
      }).join(' · ');
    };
    preview();
    if ((!item.veterans.length && vacancies.length<2) || vacancies.reduce((n,u)=>n+u.maxSoldiers-u.soldiers,0)<=item.quantity) return;
    select.innerHTML = '<option value="">Spread by need</option>'+vacancies.map(u=>
      '<option value="'+esc(u.name)+'">'+esc(u.name)+' · '+esc(u.role)+' · '+u.soldiers+'/'+u.maxSoldiers+(item.veterans.includes(u.name)?' · ★ +1 recruit':'')+'</option>').join('');
    select.onchange = () => {
      next = requisition(campaign,item.id,select.value);
      preview();
    };
    modal.querySelector('.hq-priority').hidden = false;
  }
  function render() {
    const past = campaign.history[selected];
    const {rolls,reports} = serviceRecord(campaign);
    const index = selected < campaign.chapter && !showSurvivors ? selected : campaign.chapter;
    const teamRoll = reports[index] && !reports[index].recorded ? null : rolls[index];
    const locked = selected > campaign.chapter;
    const resumable = checkpoint?.chapter === selected;
    const relief = selected === 2 && (!resumable || checkpoint.checkpoint?.history?.initialOpts?.campaign?.relief === true);
    const start = past?.start || campaign;
    const fuel = selected === 2 && campaign.chapter < 2 ? 2 : start.fuel;
    const {title} = missionDefs[selected];
    const commander=enemyCommander(selected);
    const choice=!past && !locked && !checkpoint ? operationalChoice(campaign) : null;
    const last = complete && selected === route.length - 1 && !resumable;
    const home = last && showSurvivors;
    el.querySelectorAll('[data-stage]').forEach(b => b.setAttribute('aria-pressed',+b.dataset.stage === selected));
    let note = '';
    if (past) note = `${past.delivered ? past.delivered + ' delivered · ' : ''}${past.losses} ${past.losses===1?'soldier':'soldiers'} lost · ${past.vehiclesLost} vehicle${past.vehiclesLost===1?'':'s'} lost · +${past.earned} RP`;
    else if (selected === 2 && locked) note = 'With one delivery, enter town by the western Rail Trestle instead.';
    else if (selected === 2) note = fuel === 2 ? 'Extra carrier attached' : campaign.history[1].alternative ? 'Spare fuel sent to Sugarlands · Scouts attached' : 'One delivery · No extra carrier';
    else if (selected === 4) note = start.craters?.length
      ? 'Building damage persists · '+start.craters.length+(start.craters.length===1?' shell hole offers cover.':' shell holes offer cover.')
      : 'Building damage from the assault carries over.';
    find('.hq-brief').innerHTML = `${survey(selected,fuel,relief)}<div class="hq-copy">
      <span class="hq-label">${number(selected)} &nbsp; / &nbsp; ${route[selected].place} · ${past?'Cleared':locked?'Preview':route[selected].action}</span>
      ${home ? `<h2>The column is home</h2>
      <p>The wounded cleared the pass. ${campaign.history[1].delivered} of 3 fuel trucks made their deliveries and ${campaign.roster.length} teams returned. To start over with your original force, retry First light and accept the new result.</p>
      <strong>${campaign.history.reduce((n,r)=>n+r.losses,0)} personnel lost · ${campaign.history.reduce((n,r)=>n+r.vehiclesLost,0)} vehicles lost across five missions</strong>
      ${past.optional ? '<small class="hq-task">'+esc(optionalResult(past))+'</small>' : ''}`
      : `<h2>${esc(title)}</h2>
      <p>${esc(missionBrief(selected,fuel,relief))}</p>
      <strong>${esc(campaignObjective(selected,fuel,relief))}</strong>
      <small><b>${esc(commander.name)} · ${esc(commander.style)}</b> · ${esc(commander.brief)}${start.enemyShortfall ? ' '+esc(attritionBrief(start.enemyShortfall)) : ''}</small>
      ${!locked && start.contact ? '<small><b>Intercept</b> '+esc(contactBrief(start.contact,route[selected-1].place))+'</small>' : ''}
      <small class="hq-task"><b>Optional</b> ${esc(optionalOrder(selected))}</small>
      ${optionalResult(past) ? '<small>'+esc(optionalResult(past))+'</small>' : ''}
      ${note ? `<small>${esc(note)}</small>` : ''}`}</div>`;
    const allowPurchase = !past && !locked && !checkpoint;
    if (!allowPurchase) shopping = false;
    const decision=choice ? `<div class="hq-decision"><small>Field orders · ${esc(campaign.roster[choice.slot].name)} · Choose one</small>
      <div>${choice.orders.map(([,label,detail],i)=>`<button type="button" data-order="${i}" aria-pressed="${i===choice.active}">
        <b>${esc(label)}</b><small>${esc(detail)}</small></button>`).join('')}</div></div>` : '';
    find('.hq-company').innerHTML = `<div class="hq-tabs">${last ?
      `<button data-home type="button" aria-pressed="${home && !logOpen}">Survivors</button>
       <button data-original type="button" aria-pressed="${!home && !logOpen}">Starting force</button>` : allowPurchase ?
      `<button data-roster type="button" aria-pressed="${!shopping && !logOpen}">Roster · ${start.roster.length}</button>
       <button data-supply type="button" aria-pressed="${shopping}">Requisition</button>` :
      `<button data-roster type="button" aria-pressed="${!logOpen}">${locked ? 'Current force' : 'Starting force'} · ${start.roster.length}</button>`}
      <button data-records type="button" aria-pressed="${logOpen}">Records</button>
      <span class="hq-points">${home ? campaign.points : start.points} RP</span></div>
      <div class="hq-scroll" tabindex="0">${logOpen ? records(campaign,reports) : shopping ? orders(offers(campaign)) : decision + manifest(home ? campaign.roster : start.roster,teamRoll)}</div>`;
    feedback.textContent = home ? 'Operation complete · Select a chapter to review or retry.' : resumable ? 'Saved at ' + clock(checkpoint.tick) + ' · Resume with the force already in the field.' :
      locked ? 'Clear ' + missionDefs[selected-1].title + ' to unlock.' :
      past ? 'Retry with the original force. Decide after victory whether to replace this result.' :
      campaign.revision ? 'Saved in this browser' : 'Your campaign saves in this browser.';
    const pace=find('.hq-pace');
    pace.hidden=locked || home;
    pace.innerHTML = allowPurchase ? `<small>Enemy orders after 25s</small>
      <button type="button" data-pace="standard" aria-pressed="${!start.slowOrders}">Standard · 1.2s</button>
      <button type="button" data-pace="slow" aria-pressed="${!!start.slowOrders}">Slower · 3.5s</button>`
      : `<small>Enemy orders · ${start.slowOrders?'Slower':'Standard'}</small>`;
    find('.hq-actions div').innerHTML =
      (campaign.alternate && !checkpoint ? button('swap','Switch timeline') : '') +
      (past && !checkpoint && !home ? button('rewind','Rewind here') : '') +
      (resumable ? button('restart','Restart mission') : '') +
      (locked || (past && !complete) ? button('current','Current mission') : '') +
      (home ? button('review','Review final mission',true) : !locked ? button('launch', resumable ? 'Resume battle' : past ? 'Retry mission' : 'Play →',true) : '');
  }
  function launch(resume) {
    if (!campaign.revision) writeCampaign(storage,campaign);
    else if (readCampaign(storage)?.revision !== campaign.revision) throw new Error('Save changed');
    onLaunch(campaign,selected,resume);
  }
  function click(e) {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if ('back' in d) return onClose();
    try {
      if ('confirm' in d || 'cancel' in d) {
        modal.close();
        if ('confirm' in d) pending();
        pending = null;
      } else if ('home' in d || 'original' in d || 'review' in d) {
        logOpen = false;
        showSurvivors = 'home' in d;
        render();
        find(showSurvivors?'[data-home]':'[data-original]').focus({preventScroll:true});
      } else if ('stage' in d || 'current' in d) {
        logOpen = false;
        showSurvivors = false;
        selected = 'current' in d ? campaign.chapter : +d.stage;
        render();
        find('[data-stage="'+selected+'"]').focus({preventScroll:true});
      } else if ('records' in d) {
        shopping = false;
        logOpen = true;
        render();
        find('[data-records]').focus({preventScroll:true});
      } else if ('supply' in d || 'roster' in d) {
        logOpen = false;
        shopping = 'supply' in d;
        render();
        find(shopping?'[data-supply]':'[data-roster]').focus({preventScroll:true});
      } else if ('pace' in d && selected===campaign.chapter && !checkpoint && !complete) {
        const slow=d.pace==='slow';
        if (!!campaign.slowOrders===slow) return;
        const next={...campaign};
        if (slow) next.slowOrders=true;
        else delete next.slowOrders;
        commitOrders(next);
        find('[data-pace="'+d.pace+'"]').focus({preventScroll:true});
        feedback.textContent=slow ? 'Slower orders saved. More time between enemy decisions. Weapons fire normally.'
          : 'Standard orders saved. Enemy commanders react at their usual pace.';
      } else if ('order' in d && !checkpoint && selected===campaign.chapter) {
        if (operationalChoice(campaign)?.active===+d.order) return;
        commitOrders(changeOrders(campaign));
        find('[data-order="'+d.order+'"]').focus({preventScroll:true});
        feedback.textContent = 'Orders saved · Change freely before deployment.';
      } else if ('rewind' in d && !checkpoint) {
        const start=campaign.history[selected].start;
        const warning=campaign.alternate ? ' This replaces the other saved timeline.' : '';
        confirm('Rewind to '+missionDefs[selected].title+'?',
          'Restore the original '+start.roster.length+' teams and '+start.points+' RP. Your current campaign stays available under Switch timeline.'+warning,
          'Rewind here',()=>commitOrders(rewindCampaign(campaign,selected)));
      } else if ('swap' in d && campaign.alternate && !checkpoint) {
        const summary=run=>run.chapter+' of 5 cleared · '+run.history.reduce((n,r)=>n+r.losses,0)+' lost · '+run.roster.length+' teams · '+run.points+' RP';
        confirm('Switch timeline?', 'Current · '+summary(campaign)+'. Other · '+summary(campaign.alternate)+'. Both runs stay saved.',
          'Switch timeline',()=>commitOrders(swapCampaign(campaign)));
      } else if ('buy' in d) {
        purchase(offers(campaign)[+d.buy]);
      } else if ('restart' in d || 'launch' in d) {
        if (checkpoint && ('restart' in d || checkpoint.chapter !== selected))
          confirm('Replace checkpoint?', 'Starting this mission discards the saved battle at ' + clock(checkpoint.tick) + '. Completed results stay in your campaign.', 'Replace checkpoint', () => launch(false));
        else launch(Boolean(checkpoint));
      }
    } catch {
      feedback.textContent = 'Could not save or start. Check browser storage and reopen the campaign.';
    }
  }
  render();
  find('[data-stage="'+selected+'"]').focus({preventScroll:true});
  return unmount;
}
