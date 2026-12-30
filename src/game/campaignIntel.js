// Only roles fielded on all three onward routes. Callsigns identify a
// detachment across maps, not a slot (slots change with each formation).
const roles = new Map([
  ['sga_rifle',['Rifles',3]], ['sga_support',['MG team',1]],
  ['sga_scout',['Scouts',1]], ['sga_command',['Command',1]]
]);
const calls = ['Wolf','Viper','Fox'];

export function returningContact(state) {
  const chapter=state.campaign.chapter;
  // The Gate counterattack already draws replacements from its own reserve.
  if (chapter>=calls.length) return;
  let best, score=0;
  for (const u of state.units) {
    if (u.faction!=='severia' || !u.alive || !roles.has(u.typeId) ||
        !(u.spottedByOrelia || u.lastKnownPos?.orelia)) continue;
    // Consolidate the survivors with replacements. Preserve one recognizable
    // opponent, preferring a known or withdrawing team. No position follows.
    const vacancies=Math.min(roles.get(u.typeId)[1],u.maxCount-u.aliveCount);
    const priority=1+vacancies+(u.campaignName ? 4 : 0)+
      (u.moraleState==='Routed' || u.order==='FALLBACK' ? 2 : 0);
    if (priority<=score) continue;
    score=priority;
    best={typeId:u.typeId,call:u.campaignName || calls[chapter],vacancies};
  }
  return best;
}

export function validContact({chapter,contact}) {
  if (contact===undefined) return true;
  return !!contact && chapter>=1 && chapter<=calls.length &&
    calls.slice(0,chapter).includes(contact.call) && roles.has(contact.typeId) &&
    Number.isInteger(contact.vacancies) && contact.vacancies>=0 &&
    contact.vacancies<=roles.get(contact.typeId)[1];
}

export function contactBrief(contact,origin) {
  const {typeId,call,vacancies}=contact;
  return call+' · '+roles.get(typeId)[0]+' withdrew from '+origin+
    (vacancies ? ' and will return '+vacancies+' short.' : ' and regrouped at full strength.');
}

export function decoration(p) {
  if (p.trade==='officer' && p.tours>=3) return 'Command Cross · Five replacements for 2 RP';
  if (p.trade==='engineer' && p.tours>=2) return 'Engineer Medal · Workshop costs 1 RP';
  if (p.trade==='leader' && p.tours>=3) return 'Service Star · One extra recruit when prioritized';
  return p.tours>=3 ? 'Service Star' : '';
}
