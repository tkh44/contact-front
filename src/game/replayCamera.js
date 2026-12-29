import { SIM_TICK_RATE } from './simCore.js';
import { combatContacts } from './fieldMap.js';

const eligible=(u,side)=>u?.faction===side && u.alive && !u.carrierId && u.convoyStatus!=='delivered';

// Pick the friendly end of a visible exchange. The ordinary camera rig
// frames its opponent under the same visibility rules as live play.
function interest(state,unit) {
  if (unit.assaultTicks>0 || unit.breach) return 6;
  if (combatContacts(state,unit).length) return 5;
  if (unit.firingRevealTicks>0 || (unit.recentAttackerId && state.tick<unit.returnUntilTick)) return 4;
  if (unit.speed>.3) return unit.isConvoy ? 3 : 2;
  return 1;
}

export function createReplayCamera() {
  let previous, subject=null, cut=0, lastTick=0, nextCheck=0;
  let mode='free';
  function reset() {
    previous=null;
    subject=null;
    mode='free';
    cut=lastTick=nextCheck=0;
  }
  function update(state,view,primary,request) {
    if (!view) return {mode:'free',canFollow:false};
    const side=view.playerFaction;
    const team=id=>state.units.find(u=>u.id===id && eligible(u,side));
    const selected=team(primary);
    const seek=previous?.deref()!==state || state.tick<lastTick;
    const current=team(subject);
    if (request==='free') {
      view.followId=null;
      mode='free';
    } else if (request==='follow' && selected) {
      view.followId=selected.id;
      mode='follow';
    } else if (request==='director') {
      mode='director';
    } else if (seek && mode==='follow' && current) {
      // Rebuilding the renderer clears its tracking rig on every seek.
      view.followId=current.id;
    } else if (!seek && view.followId!==subject && (current || view.followId)) {
      // Pan, map clicks, roster changes and the ordinary T shortcut always
      // have priority. Do not recapture a manual camera on the next tick.
      mode=view.followId?'follow':'free';
    }
    if (mode==='director') {
      const force=seek || request==='director' || !current;
      if (force || (state.tick-cut>=6*SIM_TICK_RATE && state.tick>=nextCheck)) {
        let best=force ? selected : current;
        let score=best ? interest(state,best) : 0;
        // Rotate between equally active engagements after a long hold.
        const rotate=!force && score>1 && state.tick-cut>=12*SIM_TICK_RATE;
        for (const unit of state.units) {
          if (!eligible(unit,side) || unit===best) continue;
          const value=interest(state,unit);
          if (value>score || (rotate && value===score && best===current)) {
            score=value;
            best=unit;
          }
        }
        if (!best) {
          view.followId=null;
          mode='free';
        } else if (force || best!==current) {
          view.focusWorldPos(best.x,best.z,best.isVehicle?96:74);
          view.followId=best.id;
          cut=state.tick;
        }
        nextCheck=state.tick+Math.ceil(SIM_TICK_RATE/2);
      }
    } else {
      if (!team(view.followId)) view.followId=null;
      mode=view.followId?'follow':'free';
    }
    subject=view.followId;
    if (seek) previous=new WeakRef(state);
    lastTick=state.tick;
    return {mode,canFollow:Boolean(selected),unit:team(subject)};
  }
  return {reset,update};
}
