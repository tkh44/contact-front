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
