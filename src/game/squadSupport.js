import { hasContact } from './armor.js';
import { getCrossingAt } from './mapData.js';
import { canWatch } from './garrison.js';

const reach = 65;
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

// Only a stationary, uncommitted rifle section or MG can volunteer.
// Reserve one helper per attacker so a single contact never draws the
// entire platoon off its own frontage. The normal combat pass owns the
// actual aim, LOS, ammunition and fire rate.
export function planSquadCover(state, canEngage, definition, entities) {
  for (const u of state.units) {
    if (u.coveringBurstId && (!u.firingRevealTicks || u.weaponCooldown<=0)) u.coveringBurstId=null;
    u.coveringTargetId = null;
    u.coveredAdvance = false;
  }
  if (state.pairVersion>=2) coverPairs(state,canEngage);
  for (const mover of state.units) {
    if (!mover.recentAttackerId || mover.returnUntilTick<=state.tick || !mover.alive ||
        mover.isVehicle || mover.carrierId || mover.boardTargetId || mover.garrisonBuildingId ||
        mover.holdFire || !mover.waypoints.length || mover.assaultSupport ||
        (mover.order!=='ATTACK_MOVE' && mover.order!=='ASSAULT')) continue;
    const foe=state.units.find(u=>u.id===mover.recentAttackerId);
    if (!hasContact(mover.faction,foe) || foe.isVehicle ||
        state.units.some(u=>u.coveringTargetId===foe.id)) continue;

    let helper, best=-Infinity;
    const nearby = entities ? entities.nearby(mover,reach) : state.units;
    for (const u of nearby) {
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

// Two rifle squads given Advance together exchange roles every eight metres
// against a common contact. Losing the shot hands both back to normal AI.
function available(u) {
  return u.alive && u.order==='ATTACK_MOVE' && u.waypoints[0]?.boundWith &&
    !u.holdFire && !u.targetUnitId && !u.fireOrder && !u.carrierId && !u.boardTargetId &&
    !u.garrisonBuildingId && !u.stunnedTicks && !u.handoffTicks && u.ammo &&
    u.moraleState==='Stable' && !getCrossingAt(u.x,u.z);
}

function coverPairs(state,canEngage) {
  for (const u of state.units) {
    if (u.pairHold && !available(u)) u.pairHold=false;
  }
  for (const a of state.units) {
    if (!available(a)) continue;
    const b=state.units.find(u=>u.id===a.waypoints[0].boundWith);
    if (!b || !available(b) || b.waypoints[0].boundWith!==a.id) {
      a.pairHold=false;
      continue;
    }
    if (a.id>b.id) continue;
    const old=a.pairHold ? a : b.pairHold ? b : null;
    a.pairHold=b.pairHold=false;
    if (!a.autoTargetId || a.autoTargetId!==b.autoTargetId || gap(a,b)>reach) continue;
    const foe=state.units.find(u=>u.id===a.autoTargetId);
    if (!hasContact(a.faction,foe) || foe.isVehicle ||
        !canEngage(state,a,foe) || !canEngage(state,b,foe)) continue;
    const left=gap(a,foe), right=gap(b,foe);
    if (Math.min(left,right)<=45) continue;
    // A flanking or retreating order must not get stuck waiting for the
    // next handoff. Both active legs must still lead toward the contact.
    if (gap(a.waypoints[0],foe)>=left || gap(b.waypoints[0],foe)>=right) continue;
    let hold=old || (left<right ? a : b);
    let move=hold===a ? b : a;
    if (gap(hold,foe)-gap(move,foe)>=8) [hold,move]=[move,hold];
    hold.pairHold=true;
    hold.coveringTargetId=foe.id;
    move.coveredAdvance=hold.coveringBurstId===foe.id && hold.weaponCooldown>0 && hold.firingRevealTicks>0;
  }
}
