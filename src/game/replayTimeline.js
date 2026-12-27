import { SIM_TICK_RATE } from './simCore.js';
import { SKIP } from './replaySession.js';

export function mountReplayTimeline(el, {seek, toggle, fork, cancel, clock}) {
  el.innerHTML = `
    <div class="review-transport">
      <button type="button" data-skip="-1" aria-label="Back five seconds">−5s</button>
      <button type="button" id="replay-play" aria-label="Pause replay">Ⅱ</button>
      <button type="button" data-skip="1" aria-label="Forward five seconds">+5s</button>
    </div>
    <div class="review-track">
      <div class="review-readout">
        <span id="replay-clock"></span>
        <select aria-label="Review changes of control" hidden></select>
        <span id="replay-status"></span>
      </div>
      <input type="range" id="replay-time" min="0" step="1" value="0" list="replay-marks"
        aria-label="Replay position" title="Arrows step one tick · Page Up and Down skip five seconds · Home and End jump to the bounds">
      <datalist id="replay-marks"></datalist>
    </div>
    <button type="button" id="replay-fork">Play from here</button>`;
  const range = el.querySelector('input');
  const play = el.querySelector('#replay-play');
  const takeover = el.querySelector('#replay-fork');
  const time = el.querySelector('#replay-clock');
  const status = el.querySelector('#replay-status');
  const marks = el.querySelector('datalist');
  const incidents = el.querySelector('select');
  let tick = 0;
  const at = t => clock(t / SIM_TICK_RATE);
  play.onclick = toggle;
  range.oninput = () => seek(range.valueAsNumber);
  range.onkeydown = e => {
    if (e.key === 'Escape') {
      if (!cancel()) range.blur();
    } else if (e.key === ' ') toggle();
    else if (e.key === 'PageUp' || e.key === 'PageDown') seek(tick + (e.key === 'PageUp' ? SKIP : -SKIP));
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  for (const button of el.querySelectorAll('[data-skip]')) {
    button.onclick = () => seek(tick + Number(button.dataset.skip) * SKIP);
  }
  incidents.onchange = () => {
    if (incidents.value) seek(Number(incidents.value) - 10 * SIM_TICK_RATE);
    incidents.selectedIndex = 0;
  };
  function bind(source, changes, flags) {
    range.max = source.finalTick;
    marks.replaceChildren();
    incidents.replaceChildren();
    const title = document.createElement('option');
    title.textContent = 'Events';
    title.value = '';
    incidents.append(title);
    for (const event of changes || []) {
      const option = document.createElement('option');
      option.value = event.tick;
      option.textContent = at(event.tick) + ' · ' + (flags.find(v => v.id === event.id)?.name || event.id);
      incidents.append(option);
      marks.append(option.cloneNode());
    }
    incidents.hidden = !changes?.length;
  }
  function render(state, paused, pending, error) {
    tick = pending ?? state.tick;
    const busy = pending !== null;
    el.setAttribute('aria-busy', String(busy));
    const position = at(tick) + ' / ' + at(Number(range.max));
    time.textContent = position;
    range.value = tick;
    range.setAttribute('aria-valuetext', position + ', tick ' + tick);
    status.textContent = error || (busy ? 'Seeking from ' + at(state.tick) : 'Tick ' + tick);
    play.textContent = state.done ? '↻' : paused ? '▶' : 'Ⅱ';
    play.setAttribute('aria-label', state.done ? 'Restart replay' : paused ? 'Resume replay' : 'Pause replay');
    play.disabled = busy;
    takeover.disabled = busy || Boolean(error);
    takeover.textContent = state.done ? 'Back 5 s' : state.phase === 'deploy' ? 'Battle start' : 'Play from here';
    takeover.onclick = state.done ? () => seek(state.tick - SKIP) : state.phase === 'deploy' ? () => seek(1) : fork;
  }
  return {render, bind};
}
