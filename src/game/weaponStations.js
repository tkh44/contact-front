import { hasContact, vehicleCondition } from './armor.js';
import { componentInfo } from './vehicleDamage.js';

// Like the coax, count belts in three-round bursts. The two feed systems
// have separate reloads, aim bearings and targets.
export const ROOF_LOAD = 60;
export const ROOF_RANGE = 150;

function roofContact(state, tank, clear) {
  let best, score = -Infinity;
  for (const foe of state.units) {
    if (foe.isVehicle || !hasContact(tank.faction,foe)) continue;
    const distance=Math.hypot(foe.x-tank.x,foe.z-tank.z);
    // The exposed mount cannot depress onto a team right beside the hull.
    if (distance<7 || distance>ROOF_RANGE) continue;
    const threat = foe.modelKey==='atgm' || (foe.rockets && distance<80);
    const rank = (threat ? 50 : 0) + (foe.id===tank.recentAttackerId ? 36 : 0)
      + (foe.id===tank.roofTargetId ? 18 : 0) + (foe.id===tank.fireOrder?.targetUnitId ? 200 : 0) - distance;
    if (rank<=score || !clear(state,tank,foe)) continue;
    best=foe;
    score=rank;
  }
  return best;
}

export function updateRoofStation(state,tank,hz,clear,random,record,damage) {
  const previous=tank.roofTargetId;
  const blocked=!tank.roofAmmo || tank.stunnedTicks || tank.holdFire || tank.order==='SNEAK' ||
    tank.suppression>=70 || ['Pinned','Cowering','Routed','Panicked'].includes(tank.moraleState);
  const target=blocked ? null : roofContact(state,tank,clear);
  tank.roofTargetId=target?.id || null;
  const bearing=target ? Math.atan2(target.x-tank.x,target.z-tank.z) : tank.turretYaw;
  const diff=bearing-tank.roofYaw;
  const turn=Math.atan2(Math.sin(diff),Math.cos(diff));
  tank.roofYaw+=Math.max(-2.6/hz,Math.min(2.6/hz,turn));
  if (!target) return;
  if (previous!==target.id) tank.roofAimTick=state.tick+Math.ceil(.65*hz);
  if (Math.abs(turn)>.13 || state.tick<tank.roofAimTick || state.tick<tank.roofReadyTick) return;

  const condition=vehicleCondition(tank);
  const reload=Math.max(condition==='critical'?1.4:condition==='damaged'?1.15:1,componentInfo(tank)?.reload ?? 1);
  tank.roofAmmo--;
  tank.roofReadyTick=state.tick+Math.ceil(1.35*hz*reload);
  tank.firingRevealTicks=Math.max(tank.firingRevealTicks,2*hz);
  record(state,tank,target,3);
  const distance=Math.hypot(target.x-tank.x,target.z-tank.z);
  const accuracy=(tank.speed>1 ? .62 : 1)*(1-.36*distance/ROOF_RANGE);
  const hit=random(state)<.70*accuracy;
  // Commander ring is left of the main gun. The pivot travels with the
  // turret while the gun itself aims in world space.
  const yaw=tank.roofYaw;
  const x=tank.x-.589*Math.cos(tank.turretYaw)+.082*Math.sin(tank.turretYaw)+1.5*Math.sin(yaw);
  const z=tank.z+.589*Math.sin(tank.turretYaw)+.082*Math.cos(tank.turretYaw)+1.5*Math.cos(yaw);
  const y=tank.y+2.699;
  const shot={unitId:tank.id,faction:tank.faction,weaponKind:'mg',caliberMm:12.7,roof:true};
  state.events.push({type:'MUZZLE_FLASH',...shot,x,y,z,yaw,intensity:.58});
  const spread=hit ? 1.5 : 7;
  state.events.push({type:'TRACER',...shot,fromX:x,fromY:y,fromZ:z,
    toX:target.x+(random(state)-.5)*spread,toY:target.y+1,toZ:target.z+(random(state)-.5)*spread,hit});
  damage(state,target,hit ? 34*accuracy : 0,11,tank);
}

// A 30 mm burst is three real shots, four ticks apart. Each passes through
// normal acquisition, ammunition, LOS and armor checks on its own tick.
// A new target cannot inherit a partially completed burst.
export function fireIfvRound(unit,target,reload,hz) {
  const key=target.id || (target.x+','+target.z);
  const remaining=unit.burstTarget===key ? unit.burstRemaining : 0;
  unit.burstRemaining=Math.min(unit.ammo-1,remaining ? remaining-1 : 2);
  unit.burstTarget=unit.burstRemaining ? key : null;
  unit.weaponCooldown=unit.burstRemaining ? (4/hz - 1e-9) : .60*reload;
  unit.ammo--;
}

export function preferIfvMissile(unit,target,distance,def) {
  // The missile rack is for hard armor, dry guns or a contact beyond
  // cannon range. An explicit focus order still authorizes a launch.
  return target.modelKey==='tank' || !unit.ammo || distance>def.mainRange ||
    unit.fireOrder?.targetUnitId===target.id || unit.targetUnitId===target.id;
}
