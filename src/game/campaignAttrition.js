// The returning force has fresh armor and a fresh first wave. Replacements
// cover most of the previous garrison's losses. Only vacancies follow the
// column into the next morning, never yesterday's casualty events.
const maximum = 5;

export function reserveShortfall(state) {
  const lost = state.factions?.severia?.stats?.soldiersLost;
  if (state.campaign?.chapter!==3 || !Number.isInteger(lost) || lost<6) return 0;
  return Math.min(maximum,Math.floor(lost/6));
}

export function validShortfall(start) {
  const n=start.enemyShortfall;
  return n===undefined || (start.chapter===4 && Number.isInteger(n) && n>=1 && n<=maximum);
}

export function reserveVacancies(n) {
  // Keep both teams operational even at maximum losses.
  const breach=n>=3 ? 1 : 0;
  return {sga_rifle:n-breach,sga_breach:breach};
}

export function attritionBrief(n) {
  if (!n) return '';
  return 'Gate losses leave the second wave '+n+' '+(n===1?'soldier':'soldiers')+' short.';
}
