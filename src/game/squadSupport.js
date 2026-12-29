import { hasContact } from './armor.js';
import { canWatch } from './garrison.js';

const reach = 65;
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

// Only a stationary, uncommitted rifle section or MG can volunteer.
// Reserve one helper per attacker so a single contact never draws the
// entire platoon off its own frontage. The normal combat pass owns the
// actual aim, LOS, ammunition and fire rate.
export function planSquadCover(state, canEngage, definition) {
  for (const u of state.units) {
    if (u.coveringBurstId && (!u.firingRevealTicks || u.weaponCooldown<=0)) u.coveringBurstId=null;
    u.coveringTargetId = null;
    u.coveredAdvance = false;
  }
  for (const mover of state.units) {
    if (!mover.recentAttackerId || mover.returnUntilTick<=state.tick || !mover.alive ||
        mover.isVehicle || mover.carrierId || mover.boardTargetId || mover.garrisonBuildingId ||
        mover.holdFire || !mover.waypoints.length || mover.assaultSupport ||
        (mover.order!=='ATTACK_MOVE' && mover.order!=='ASSAULT')) continue;
    const foe=state.units.find(u=>u.id===mover.recentAttackerId);
    if (!hasContact(mover.faction,foe) || foe.isVehicle ||
        state.units.some(u=>u.coveringTargetId===foe.id)) continue;

    let helper, best=-Infinity;
    for (const u of state.units) {
      if (u.faction!==mover.faction || !u.alive || u.carrierId || u.boardTargetId ||
          !(u.crewWeapon==='mg' || definition(u.typeId)?.fireteams) || u.abandoned || u.holdFire ||
          u.fireOrder || u.targetUnitId || u.assaultSupport || u.coveringTargetId ||
          u.order!=='IDLE' || u.waypoints.length || u.speed>.05 || !u.ammo ||
          u.moraleState!=='Stable' || u.stunnedTicks || u.handoffTicks ||
          (u.recentAttackerId && u.recentAttackerId!==foe.id && u.returnUntilTick>state.tick)) continue;
      const distance=gap(u,mover);
      if (distance>reach || !canWatch(state,u,foe) || !canEngage(state,u,foe)) continue;
      // Prefer a team already on target over swinging a second gun around.
      const score=(u.autoTargetId===foe.id ? 150 : 0)+(u.crewWeapon==='mg' ? 70 : 0)-distance;
      if (score>best) { helper=u; best=score; }
    }
    if (!helper) continue;
    helper.coveringTargetId=foe.id;
    // Only advance through an actual covering burst, never just an aim
    // marker. Close enemies and explicit attack orders still stop movement.
    mover.coveredAdvance=helper.autoTargetId===foe.id && helper.coveringBurstId===foe.id &&
      helper.firingRevealTicks>0 && helper.weaponCooldown>0 && mover.moraleState==='Stable' &&
      mover.autoTargetId===foe.id && gap(mover,foe)>45;
  }
}
