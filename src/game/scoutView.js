import { SIM_TICK_RATE } from './simCore.js';

// Archived patrols have carbines only. Never advertise a precision shot or
// expose an opponent's aim, even when their unit is currently spotted.
export function scoutSniper(state, u, side) {
  return state?.scoutVersion >= 2 && u.faction === side && u.variant === 'scout' &&
    Number.isFinite(u.sniperAimTicks);
}

const remaining = ticks => (Math.ceil(Math.max(0, ticks) * 10 / SIM_TICK_RATE) / 10).toFixed(1) + 's';

function canShowRifle(u) {
  return u.ammo > 0 && !u.carrierId && !u.holdFire && !u.boardTargetId && !u.waypoints?.length &&
    u.moraleState === 'Stable' && u.soldiers.some(s => s.alive && s.role === 'sniper');
}

export function scoutAiming(u) {
  return u.sniperAimTicks > 0 && !!u.sniperTargetId && !u.sniperCooldownTicks && canShowRifle(u);
}

export function scoutAction(u, requiredTicks) {
  if (scoutAiming(u)) return 'Aim ' + remaining(requiredTicks - u.sniperAimTicks);
  if (u.sniperCooldownTicks > 0 && canShowRifle(u)) return 'Reload ' + remaining(u.sniperCooldownTicks);
  return '';
}

export function scoutDetail(state, u) {
  if (u.carrierId) return 'Dismount to spot and fire';
  if (!u.soldiers.some(s => s.alive && s.role === 'sniper')) return 'Sniper lost · Carbines to 140 m';
  if (state.phase === 'deploy') return 'Sniper + spotter · 300 m fire · 305 m sight';
  if (!u.ammo) return 'Sniper out of ammo · O for supplies';
  if (u.holdFire) return 'Holding fire · F to pick a target';
  if (u.waypoints?.length || u.speed >= .25) return 'Halt for a sniper shot · 45–300 m';
  if (!u.soldiers.some(s => s.alive && s.role === 'spotter'))
    return 'Spotter lost · Slower aim, lower accuracy';
  return 'Sniper · F on infantry at 45–300 m';
}
