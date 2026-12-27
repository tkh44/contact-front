import { controlReview } from './battleHistory.js';
import { objectiveNames } from './commandPlan.js';

const sideName = owner => owner === 'orelia' ? 'Orelia' : 'Severia';
const control = n => n > 0 ? 'orelia' : n < 0 ? 'severia' : 'even';

export function reviewPanel(state, tickRate, clock, canReplay) {
  const {events,choices,key,initial} = controlReview(state);
  if (!key) return {choices,html:''};
  const end = Math.max(1,state.tick);
  const track = [];
  let last = 0, lead = initial;
  for (const e of events) {
    if (e.lead === lead) continue;
    if (e.tick > last) track.push({duration:e.tick-last,lead});
    lead = e.lead;
    last = e.tick;
  }
  if (last < end) track.push({duration:end-last,lead});
  const time = tick => clock(Math.floor(tick/tickRate));
  const name = e => objectiveNames[state.vls.indexOf(e.flag)];
  const rows = choices.map((e,i) => {
    const action = e.after ? sideName(e.after) + ' took ' : sideName(e.before) + ' lost ';
    const when = time(e.tick);
    return `<div class="swing">
      <button class="inspect-swing" data-inspect="${i}" title="Inspect ${name(e)} on the final battlefield">
        <time>${when}</time><span>${action}${name(e)}</span><span aria-hidden="true">↗</span>
      </button>
      ${canReplay ? `<button data-watch="${i}" aria-label="Watch the approach to ${name(e)} at ${when}">▶ Watch</button>` : ''}
    </div>`;
  }).join('');
  const summary = !key.changed ? 'Last change of control' : !key.lead ? 'Points level'
    : sideName(control(key.lead)) + ' took the lead';
  return {choices,html:`<section class="swing-review" aria-label="Changes of control">
    <div class="review-heading"><strong>Ground held</strong><span>${summary} at ${time(key.tick)}</span></div>
    <div class="lead-track" aria-label="Objective lead over time, gold for Orelia, red for Severia">
      ${track.map(t=>`<i class="lead-${control(t.lead)}" style="flex-grow:${t.duration}"></i>`).join('')}
    </div>
    ${rows}
  </section>`};
}

// Use the same incident shape as the control review. The camera and replay
// need only the friendly wreck's location, never the shooter's identity.
export function withVehicleLosses(review, state, { faction, callsign, time, canReplay, sources }) {
  const weapons = {
    ...sources, gun_he:'Gun HE', tank_he:'Tank HE', mortar_he:'Mortar HE',
    thermobaric:'Thermobaric rocket', mg:'Machine gun', rifle:'Rifle fire'
  };
  const aspects = { front:'front', side:'side', rear:'rear', direct:'direct hit', splash:'splash' };
  // Delivered fuel trucks are also removed from play, sometimes after a hit.
  const losses = state.units.filter(u => {
    const hit = u.lastHullHit;
    return u.faction === faction && u.isVehicle && !u.alive && u.hp === 0 &&
      u.convoyStatus !== 'delivered' && hit &&
      Number.isInteger(hit.tick) && hit.tick >= 0 && hit.tick <= state.tick &&
      Number.isFinite(hit.x) && Number.isFinite(hit.z) &&
      Object.hasOwn(weapons, hit.source) && Object.hasOwn(aspects, hit.arc);
  }).sort((a,b) => a.lastHullHit.tick - b.lastHullHit.tick);
  if (!losses.length) return review;

  const choices = [...review.choices];
  const rows = losses.map(u => {
    const { tick, source, arc, x, z } = u.lastHullHit;
    const name = u.isConvoy ? u.shortName : callsign(u);
    const when = time(tick);
    const index = choices.length;
    choices.push({ tick, flag:{ name:name + ' lost', x, z } });
    return `<div class="swing">
      <button class="inspect-swing" data-inspect="${index}" title="Inspect the loss of ${name} on the final battlefield">
        <time>${when}</time><span>${name} · ${weapons[source]} · ${aspects[arc]}</span><span aria-hidden="true">↗</span>
      </button>
      ${canReplay ? `<button data-watch="${index}" aria-label="Watch the loss of ${name} at ${when}">▶ Watch</button>` : ''}
    </div>`;
  }).join('');
  return { choices, html:review.html + `<details class="swing-review">
    <summary><strong>Your vehicle losses (${losses.length})</strong></summary>
    ${rows}
  </details>` };
}
