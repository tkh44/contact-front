// A legacy hull carries one fault. New battles keep independently
// damaged systems in repair order. Every entry changes one
// handling parameter. Keep the code stable for replay hashes and the text
// shared by the live inspector and the after-action report.
const components = {
  optics:    { code:1, label:'Optics', effect:'Spotting range −20%', sight:.8 },
  traverse:  { code:2, label:'Turret drive', effect:'Traverse −30%', traverse:.7 },
  engine:    { code:3, label:'Engine', effect:'Speed −24%', speed:.76 },
  tracks:    { code:4, label:'Track damage', effect:'Speed −36%', speed:.64 },
  secondary: { code:5, label:'Coax MG', effect:'Coax reload +50%', secondary:1.5 },
  crew:      { code:6, label:'Crew shaken', effect:'Main reload +30%', reload:1.3 },
  smoke:     { code:7, label:'Smoke launcher', effect:'Smoke cooldown +50%', smoke:1.5 }
};
for (const info of Object.values(components)) Object.freeze(info);

export function componentInfo(unit) {
  const key = unit?.damagedComponent;
  if (!key || !Object.hasOwn(components,key)) return null;
  if (!unit.otherFaults?.length) return components[key];
  const info={...components[key]};
  for (const next of unit.otherFaults) {
    const fault=components[next];
    info.label+=' + '+fault.label;
    info.effect+=' · '+fault.effect;
    for (const name of ['sight','traverse','speed','secondary','reload','smoke']) {
      if (fault[name]) info[name]=name==='speed' ? Math.min(info.speed ?? 1,fault.speed) : fault[name];
    }
  }
  return info;
}

// Vulnerability by aspect. Multiple entries weight exposed equipment.
// A rejected fit becomes a clean hit rather than another roll.
const vulnerable = {
  front:  ['optics','optics','traverse','secondary','crew','smoke','tracks'],
  side:   ['tracks','tracks','traverse','traverse','engine','secondary','crew','smoke'],
  rear:   ['engine','engine','engine','tracks','crew','smoke','traverse'],
  direct: ['optics','traverse','engine','tracks','secondary','crew','smoke']
};

function clearComponent(unit) {
  unit.damagedComponent = unit.otherFaults?.shift() ?? null;
  unit.componentService = 0;
}

// Called once after hull damage and the existing critical mobility check.
// Use the hit itself for variation: no draw from the shared combat RNG and
// no extra damage, ammunition loss, stun, or roll on a ricochet.
export function damageComponent(unit,source,arc,amount,tick,independent=false) {
  if (!unit.isVehicle || unit.isConvoy) return null;
  if (unit.hp<=0 || (!independent && unit.immobilized)) {
    delete unit.otherFaults;
    if (unit.damagedComponent) clearComponent(unit);
    return null;
  }
  if (!independent && componentInfo(unit)) return unit.damagedComponent;
  const fraction = amount/unit.maxHp;
  if (amount<16 || fraction<.08 || arc==='splash' || source==='charge') return null;

  // Roughly one in four moderate hits and up to three in five heavy hits.
  // Avalanche the tick so repeated shots at a fixed cadence still vary.
  let hash = tick ^ (Math.round(unit.hp)<<8) ^ (Math.round(amount)<<16);
  for (const text of [unit.id,source]) {
    for (let i=0; i<text.length; i++) hash = Math.imul(hash^text.charCodeAt(i),0x01000193);
  }
  hash = Math.imul(hash^(hash>>>16),0x7feb352d);
  hash = Math.imul(hash^(hash>>>15),0x846ca68b);
  hash ^= hash>>>16;
  if ((hash>>>16)/65536 >= Math.min(.60,.15+fraction)) return null;
  const choices = Object.hasOwn(vulnerable,arc) ? vulnerable[arc] : vulnerable.direct;
  const key = choices[(hash & 65535)%choices.length];
  if (key==='tracks' && unit.mobility!=='tracked' && unit.mobility!=='amphibious') return null;
  if (key==='secondary' && (unit.modelKey!=='tank' || !unit.coaxAmmo)) return null;
  // With only one canister left there is no second launch to delay.
  if (key==='smoke' && !(unit.smokeCharges>1)) return null;
  if (unit.damagedComponent) {
    if (key===unit.damagedComponent || unit.otherFaults?.includes(key)) return null;
    (unit.otherFaults ??= []).push(key);
    return key;
  }
  unit.damagedComponent = key;
  unit.componentService = 0;
  return key;
}

// Three engineer pulses. The caller reserves one part per pulse, sharing
// the existing limit, range and suppression rules with thrown-track work.
export const COMPONENT_STEPS = 3;
export function componentSteps(unit) {
  return componentInfo(unit) ? COMPONENT_STEPS*(1+(unit.otherFaults?.length || 0))-(unit.componentService || 0) : 0;
}

export function serviceComponent(unit) {
  if (!componentInfo(unit) || unit.hp<=0 || unit.immobilized) return null;
  unit.componentService = (unit.componentService || 0)+1;
  if (unit.componentService<COMPONENT_STEPS) return null;
  const key = unit.damagedComponent;
  clearComponent(unit);
  return key;
}

export function hashFaults(unit,mixInt) {
  for(const key of unit.otherFaults || []) mixInt(16300+components[key].code);
}
