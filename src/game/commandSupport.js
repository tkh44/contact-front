// The picker, inspector and simulation describe the same command effects.
// Only the initial recognition delay changes. Reload, facing, suppression,
// shifting to another window and explicit fire orders retain their own timing.
export const RESPONSE_REDUCTION=20;
export function recognitionDelay(state,unit,delay) {
  return state.coordinationVersion && !unit.isOfficer && unit.inOfficerAura
    ? delay*(1-RESPONSE_REDUCTION/100) : delay;
}
export const RECOVERY_BONUS = 35;
export const RALLY_RELIEF = 45;
export const RALLY_MORALE = 18;

export function commandBenefits(radius) {
  return `Allies within ${radius} m recover morale and shed suppression ${RECOVERY_BONUS}% faster.`;
}

export function commandStatus(state, officer) {
  if (officer.carrierId) return 'Dismount to support allies and use the drone.';
  const count = state.units.filter(u => u !== officer && u.faction === officer.faction &&
    u.alive && !u.isConvoy && !u.carrierId && Math.hypot(u.x-officer.x,u.z-officer.z) <= officer.commandRadius).length;
  const allies = count === 1 ? '1 ally' : count+' allies';
  return `${allies} in ${officer.commandRadius} m · Auto scout drone`;
}
