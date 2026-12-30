// Derive damage from the replicated structure, never from the cutaway being
// displayed. Static map entries may have a starting state but no live HP yet.
export function buildingCondition(b) {
  if (b.state === 'rubbled') return 0;
  if (!(b.maxHp > 0) || !Number.isFinite(b.hp)) return b.state === 'cutaway2' ? .4 : 1;
  return Math.max(0, Math.min(1, b.hp / b.maxHp));
}

export function buildingDamageStage(b) {
  const remaining = buildingCondition(b);
  return remaining === 0 ? 4 : remaining < .30 ? 3 : remaining <= .62 ? 2 : remaining < 1 ? 1 : 0;
}

// The opening bombardment also cracks the two rifle positions overlooking
// the bridge and lodge. Apply this only on first contact. The return mission
// restores the actual structures left by the attack.
export function fractureGateBunkers(buildings) {
  for (const b of buildings) {
    if (b.id !== 'bunker_south_bridge' && b.id !== 'bunker_lodge_gate') continue;
    b.hp = Math.min(b.hp,270);
    if (b.hp > 0) b.state = 'cutaway2';
  }
}

// Impact energy is separate from the strike's infantry blast radius.
// A jet formerly inherited the calling side's 82/120 mm mortar profile.
export function concreteImpact(kind,mm,jet,distance,radius,version) {
  const direct = jet ? 115 : kind==='tank_he' || kind==='thermobaric' ? 135 :
    kind==='gun_he' ? (mm>=120 ? 170 : 90) :
    kind==='mortar_he' ? (mm>=120 ? 100 : mm>=82 ? (version>=7 ? 65 : 56) : 28) :
    kind==='strafe' ? 3 : 0;
  if (!direct || !distance) return direct;
  const reach = Math.min(radius,jet ? 7 : version>=7 && mm>=82 ? 5.5 : mm>=100 ? 5 : 3.5);
  return Math.round(direct * .45 * Math.max(0,1-distance/reach));
}

// Preview, friendly fire control and actual damage use one set of numbers.
export function structureImpact(b,kind,mm,version,{jet=false,distance=0,radius=0,pass=0}={}) {
  if (b.kind==='bunker') return concreteImpact(kind,mm,jet,distance,radius,version);
  const direct = jet ? 130 : kind==='tank_he' ? 125 : kind==='thermobaric' ? 120 :
    kind==='gun_he' ? (mm>=120 ? 155 : 100) :
    kind==='mortar_he' ? (mm>=120 ? 115 : mm>=82 ? 60 : 30) :
    kind==='strafe' ? (pass===1 ? 2 : 1) : 0;
  if (!distance || !direct) return direct;
  return Math.round(direct * .35 * Math.max(0,1-distance/(radius*.60)));
}

// After collapse the ground cover of the rubble is evaluated separately.
export function buildingProtection(b) {
  const remaining = buildingCondition(b);
  if (!remaining) return 0;
  const floor = b.kind === 'bunker' ? .40 : .28;
  return b.cover * (floor + (1 - floor) * remaining);
}
