// The picker, inspector and simulation describe the same command effects.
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
