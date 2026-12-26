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

// Concrete retains more protection than an equally damaged civilian wall.
// After collapse the ground cover of the rubble is evaluated separately.
export function buildingProtection(b) {
  const remaining = buildingCondition(b);
  if (!remaining) return 0;
  const floor = b.kind === 'bunker' ? .40 : .28;
  return b.cover * (floor + (1 - floor) * remaining);
}
