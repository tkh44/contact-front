import { SIM_TICK_RATE } from './simCore.js';

// Classify the first intersection returned by shotBlockPoint, not every cloud
// on the ray. A distant screen mustn't hide a nearer wall in the readout.
export function fireProblem(state,u,point,solution,hit) {
  const {reason,range}=solution;
  if (u.moraleState==='Routed' || u.moraleState==='Panicked') return 'RETREATING';
  if (!reason) return '';
  if (reason==='BLOCKED' && hit) {
    if (hit.reason==='WOODS' || hit.reason==='RIDGE') return hit.reason+' · BLOCKED';
    const smoke=state.smokes.some(s=>s.density>=.25 && Math.hypot(hit.x-s.x,hit.z-s.z)<=s.radius*.92+.001);
    return smoke ? 'SMOKE · BLOCKED' : 'BUILDING · BLOCKED';
  }
  if (reason==='NO_WEAPON') {
    if (point.isVehicle && !u.crewWeapon && !u.isVehicle && !u.rockets && !u.atgmAmmo) return 'NO ANTI-ARMOR';
    return !u.ammo ? 'OUT OF AMMO' : 'NO SUITABLE WEAPON';
  }
  const distance=Math.hypot(u.x-point.x,u.z-point.z);
  if (reason==='OUT_OF_RANGE' && range) return 'OUT OF RANGE · '+Math.ceil(distance-range)+' m SHORT';
  if (reason==='MIN_RANGE') {
    const min=solution.minRange || (u.atgmAmmo ? 32 : 0);
    return min ? 'TOO CLOSE · BACK UP '+Math.ceil(min-distance)+' m' : 'TOO CLOSE';
  }
  return ({
    WOODS:'WOODS BLOCK FIRE', RIDGE:'RIDGE BLOCKS FIRE', BLOCKED:'LINE BLOCKED',
    NO_CONTACT:'CONTACT LOST', NO_ROCKETS:'OUT OF AT ROUNDS', CREW_ABANDONED:'GUN ABANDONED'
  })[reason] || reason.replaceAll('_',' ');
}

// A legal order can still be waiting on the crew. Keep these delays distinct
// from a rejected shot, including on the active fire lane after clicking.
export function fireDelay(u) {
  const seconds=ticks=>Math.ceil(ticks/SIM_TICK_RATE)+'s';
  const piece=u.crewWeapon==='gun' || u.crewWeapon==='mortar';
  if (piece && u.moraleState==='Pinned') return 'CREW PINNED';
  if (u.handoffTicks && u.crewWeapon) return 'NEW GUNNER '+seconds(u.handoffTicks);
  if (piece && u.setupTicks) return 'SETUP '+seconds(u.setupTicks);
  if (piece && u.reloadTicks) return 'RELOAD '+seconds(u.reloadTicks);
  if (!piece && u.stunnedTicks) return 'STUNNED '+seconds(u.stunnedTicks);
  return '';
}
