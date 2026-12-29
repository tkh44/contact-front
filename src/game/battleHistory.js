// Keep the history derived from the simulation. A replay or restored game
// reconstructs it along with the match, without changing the save format.
export const ticketRate = margin => Math.abs(margin) / 25 * 1.15;

// A smaller opening roster or a pile of unused requisition cannot earn
// relief. Count only the strength advantage gained since deployment. Bands
// keep the public rate from disclosing individual hits through fog of war.
function reliefPercent(state, trailing) {
  if (state.siverskScoring !== 2) return 0;
  let openingLead = 0, liveLead = 0;
  for (const unit of state.units) {
    if (unit.variant === 'supply' || unit.isConvoy) continue;
    const value = unit.faction === trailing ? unit.cost : -unit.cost;
    openingLead += value;
    if (unit.alive) liveLead += unit.isVehicle ? value : value * unit.aliveCount / unit.maxCount;
  }
  const earnedLead = liveLead - Math.max(0, openingLead);
  return earnedLead >= 750 ? 60 : earnedLead >= 500 ? 40 : earnedLead >= 250 ? 20 : 0;
}

// Positive control always drains tickets. Only the speed can change.
export function ticketPressure(state) {
  const margin = state.factions.orelia.score - state.factions.severia.score;
  if (!margin) return null;
  const side = margin < 0 ? 'orelia' : 'severia';
  const relief = reliefPercent(state, side);
  return {side, relief, rate:ticketRate(margin) * (1 - relief / 100)};
}

export function observeFlag(state, flag, previousOwner, before, tickRate) {
  const direction = Math.sign(flag.capture - before);
  const sign = flag.owner === 'orelia' ? 1 : flag.owner === 'severia' ? -1 : 0;
  const attacked = sign !== 0 && (flag.contested || direction === -sign);
  if (attacked && !flag.attacked && state.tick - (flag.alertTick ?? -Infinity) >= 12 * tickRate) {
    flag.alertTick = state.tick;
    state.events.push({type:'FLAG_THREAT', faction:flag.owner, vlId:flag.id,
      name:flag.name, x:flag.x, z:flag.z});
  }
  flag.attacked = attacked;
  flag.direction = direction;
  if (flag.owner !== previousOwner) {
    (state.controlHistory ??= []).push({tick:state.tick, id:flag.id,
      before:previousOwner, after:flag.owner, points:flag.points});
  }
}

export function flagStatus(vl, side) {
  if (vl.contested) return 'Contested';
  if (vl.attacked) return vl.owner === side ? 'At risk' : 'Clearing';
  if (!vl.owner && vl.direction) {
    const taking = vl.direction === (side === 'orelia' ? 1 : -1);
    return taking ? 'Taking' : 'Losing';
  }
  if (!vl.owner && Math.abs(vl.capture) >= 1) return 'Stalled';
  return '';
}

export function ticketForecast(state) {
  const pressure = !state.done && ticketPressure(state);
  if (!pressure) return null;
  const seconds = Math.ceil(state.factions[pressure.side].tickets / pressure.rate);
  return {...pressure, seconds};
}

const sign = owner => owner === 'orelia' ? 1 : owner === 'severia' ? -1 : 0;

// Work back from the actual final score, including maps which start with
// occupied locations. Treat simultaneous changes as a single change of lead.
export function controlReview(state) {
  const history = state.controlHistory || [];
  const events = [];
  let margin = state.factions.orelia.score - state.factions.severia.score;
  for (let i=history.length-1; i>=0;) {
    const end = i;
    const after = margin;
    while (i>=0 && history[i].tick === history[end].tick) {
      const change = history[i--];
      margin -= (sign(change.after)-sign(change.before))*change.points;
    }
    for (let j=end;j>i;j--) {
      const e = history[j];
      const flag = state.vls.find(v=>v.id===e.id);
      if (flag) events.push({...e, flag, lead:Math.sign(after), changed:Math.sign(margin)!==Math.sign(after)});
    }
  }
  events.reverse();
  const swings = events.filter(e=>e.changed);
  const key = swings.at(-1) || events.at(-1);
  const choices = [...new Set([key, ...swings.slice(-2), ...events.slice(-3)])]
    .filter(Boolean).slice(0,3).sort((a,b)=>a.tick-b.tick);
  return {events,choices,key,initial:Math.sign(margin)};
}
