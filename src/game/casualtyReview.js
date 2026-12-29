function location(state, event) {
  let closest = '', radius = Infinity;
  state.vls.forEach(flag=>{
    const distance = Math.hypot(flag.x-event.x,flag.z-event.z);
    if (distance<radius) {
      closest = ' · '+Math.round(distance)+' m from '+flag.name;
      radius = distance;
    }
  });
  return closest;
}

// Equal time windows keep bars comparable. Pick the earliest peak for the
// player. Enemy losses are counts only, never a link to a hidden position.
export function lossWindows(state, faction, tickRate) {
  const width = 15*tickRate*Math.max(1, Math.ceil(state.tick/(15*tickRate*16)));
  const bins = Array.from({length:Math.max(1,Math.ceil(state.tick/width))}, (_,i)=>({
    start:i*width, end:Math.min((i+1)*width,state.tick),
    orelia:0, severia:0, incidents:[]
  }));
  for (const loss of state.lossHistory || []) {
    const bin = bins[Math.min(bins.length-1, Math.floor(loss.tick/width))];
    bin[loss.faction] += loss.count;
    if (loss.faction !== faction) continue;
    const last = bin.incidents.at(-1);
    if (last && last.id === loss.id && last.tick === loss.tick && last.trapped === loss.trapped)
      last.count += loss.count;
    else bin.incidents.push({...loss});
  }
  const enemy = faction==='orelia' ? 'severia' : 'orelia';
  const peak = side=>bins.reduce((best,b)=>b[side]>best[side]?b:best);
  const worst = peak(faction);
  return {bins, selected:bins.indexOf(worst[faction] ? worst : peak(enemy))};
}

export function casualtyReview(review, state, {faction, callsign, time, tickRate, canReplay}) {
  if (!state.lossHistory?.length) return review;
  const {bins,selected} = lossWindows(state,faction,tickRate);
  const choices = [...review.choices];
  const high = Math.max(...bins.map(b=>Math.max(b.orelia,b.severia)));
  const span = b=>time(b.start)+'–'+time(b.end);
  const peak = bins[selected];
  const focus = peak[faction] ? 'Your peak · '+peak[faction]+' lost · '+span(peak) : 'No friendly losses';
  const bars = bins.map((b,i)=>{
    const label = span(b)+' · Orelia '+b.orelia+' · Severia '+b.severia;
    return `<button type="button" data-bin="${i}" aria-pressed="${i===selected}"
      title="${label}" aria-label="${label}" ${b.orelia+b.severia?'':'disabled'}>
      <i class="lead-orelia" style="height:${100*b.orelia/high}%"></i>
      <i class="lead-severia" style="height:${100*b.severia/high}%"></i>
    </button>`;
  }).join('');
  const panels = bins.map((b,i)=>{
    if (!b.orelia && !b.severia) return '';
    const rows = b.incidents.map(e=>{
      const unit = state.units.find(u=>u.id===e.id);
      const name = unit.campaignName || callsign(unit);
      const index = choices.length;
      choices.push({ tick:e.tick, flag:{name:name+' losses',x:e.x,z:e.z} });
      return `<div class="swing">
        <button type="button" class="inspect-swing" data-inspect="${index}" title="Inspect the final battlefield here">
          <time>${time(e.tick)}</time><span>${name} · ${e.count} lost${e.trapped?' in transport':''}${location(state,e)}</span><span aria-hidden="true">↗</span>
        </button>
        ${canReplay ? `<button type="button" data-watch="${index}" aria-label="Watch ${name} at ${time(e.tick)}">▶ Watch</button>` : ''}
      </div>`;
    }).join('');
    return `<div data-period="${i}" ${i===selected?'':'hidden'}>
      <div class="loss-key"><time>${span(b)}</time><b>Orelia ${b.orelia}</b><b>Severia ${b.severia}</b></div>
      ${rows || '<span>No friendly losses in this interval.</span>'}
    </div>`;
  }).join('');
  return {choices,html:review.html+`<details class="loss-review">
    <summary>Infantry losses <span>${focus}</span></summary>
    <div class="loss-bars" role="group" aria-label="Select a battle interval">${bars}</div>
    <div class="loss-endpoints"><time>${time(0)}</time><time>${time(state.tick)}</time></div>
    <div aria-live="polite">${panels}</div>
  </details>`};
}

export function bindCasualtyReview(root) {
  const review = root.querySelector('.loss-review');
  if (!review) return;
  const buttons = review.querySelectorAll('[data-bin]');
  const panels = review.querySelectorAll('[data-period]');
  for (const button of buttons) button.onclick = ()=>{
    for (const b of buttons) b.setAttribute('aria-pressed',String(b===button));
    for (const p of panels) p.hidden = p.dataset.period!==button.dataset.bin;
  };
}
