// Shared game rules for the aim preview, the command map and combat.
import { canEnter } from './garrison.js';

export function armorArc(target, x, z) {
  const angle=Math.atan2(x-target.x,z-target.z)-target.hullYaw;
  const facing=Math.cos(angle);
  return facing >= Math.cos(Math.PI/6) ? 'front' : facing <= -Math.cos(Math.PI/6) ? 'rear' : 'side';
}

// Derived from the live hull so repairs immediately restore gun handling.
export function vehicleCondition(u) {
  if (u.hp<=0) return 'destroyed';
  if (u.hp<=u.maxHp*.30) return 'critical';
  return u.hp<=u.maxHp*.60 ? 'damaged' : 'operational';
}

// ERA blunts even a tandem charge, but cannot eat a specialist team's
// entire missile rack. A carrier's smaller missile needs a flank or support.
export function armorImpact(target,arc,source,pen,damage,screened,obliquity,topAttack) {
  const tank=target.modelKey==='tank';
  if (tank && source==='rocket') {
    const amount=arc==='rear' ? 164 : arc==='side' ? (screened?84:126) : (screened?20:34);
    return {amount,seconds:arc==='front'?1:arc==='side'?2:3};
  }
  const tandem=source==='atgm' && pen>=740;
  const plate=topAttack ? Math.min(180,target.armor[arc]) : target.armor[arc];
  if (screened) {
    pen*=tandem ? .94 : .55;
    damage*=tandem ? (topAttack ? .90 : .86) : .60;
  }
  if (pen<plate*obliquity) {
    // A direct heavy hit can damage external gear through the glacis.
    if (tank && (source==='gun_ap' || source==='atgm')) {
      return {amount:Math.round(damage*.36),seconds:1};
    }
    return null;
  }
  const flank=arc==='rear' ? 1.45 : arc==='side' ? (tandem ? 1.34 : 1.2) : 1;
  return {amount:Math.round(damage*flank),seconds:damage>=90 ? 2 : 0,penetrated:true};
}

export function assaultSeconds(unit) {
  return unit.variant === 'engineer' || unit.modelKey === 'breach' ? 2 : 3;
}

export function hasContact(side,target) {
  return target?.alive && !target.carrierId && target.faction!==side &&
    (side==='orelia' ? target.spottedByOrelia : target.spottedBySeveria);
}

export function canAssaultVehicle(u) {
  return u.alive && canEnter(u) && u.assaultCharges>0 && !u.abandoned;
}

// Vehicle blast damage uses the actual impact point and the hull at the
// instant of impact. Shells have no access to a moving target after release.
export function blastEffect(u,x,z,caliber,kind) {
  if (kind==='gun_ap') return null;
  const dx=x-u.x,dz=z-u.z,cs=Math.cos(u.hullYaw),sn=Math.sin(u.hullYaw);
  const heavy=u.modelKey==='tank', truck=u.variant==='cavalry';
  const across=Math.max(0,Math.abs(dx*cs-dz*sn)-(heavy ? 1.9 : truck ? 1.16 : 1.55));
  const along=Math.max(0,Math.abs(dx*sn+dz*cs)-(heavy ? 3.6 : truck ? 2.4 : 3.2));
  const gap=Math.hypot(across,along);
  const reach=caliber>=115 ? 4.5 : 3.2;
  if (gap>=reach) return null;
  const direct=gap===0;
  const power=caliber>=115 ? 96 : caliber>=80 ? 77 : 58;
  const weight=direct ? 1 : .54*(1-gap/reach);
  const damage=Math.round(power*weight*(heavy?1:1.42)*(kind==='mortar_he'?1:.67));
  if (!damage) return null;
  return {direct,damage,stun:direct ? 4 : 0};
}
