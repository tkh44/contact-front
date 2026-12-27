// Only the victim receives the warning. Bearing and ETA describe the incoming
// round, never the launcher's position, and freeze naturally during a pause.
const bearings = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
function missileBearing(yaw) {
  return bearings[Math.round(yaw * 4 / Math.PI) & 7];
}

export function missileThreat(projectiles, target, side) {
  if (!target?.alive || !target.isVehicle || target.faction !== side) return null;
  let closest = null;
  for (const p of projectiles || []) {
    if (p.kind !== 'atgm' || !p.warned || p.targetUnitId !== target.id || p.faction === side) continue;
    if (p.guidanceLost) {
      closest ??= {lost:true, id:p.id};
      continue;
    }
    const dx = p.x-target.x, dz = p.z-target.z;
    const eta = Math.hypot(dx, dz, p.y-target.y-1.5) / p.speed;
    if (!Number.isFinite(eta) || eta < 0 || (closest && !closest.lost && closest.eta <= eta)) continue;
    const yaw = Math.atan2(dx, dz);
    closest = {id:p.id, yaw, bearing:missileBearing(yaw), eta, time:Math.max(.1,eta).toFixed(1)+'s'};
  }
  return closest;
}

export function missileSmokeHint(unit, orders, selected, replay) {
  if (replay) return '';
  if (orders?.some(c=>c.cmd==='POP_UNIT_SMOKE' && c.unitIds?.includes(unit.id))) return 'Smoke queued';
  if (!(unit.smokeCharges>0)) return 'No smoke';
  if (unit.smokeCooldown>0) return 'Smoke in '+Math.ceil(unit.smokeCooldown)+'s';
  return selected ? 'G smoke' : 'Select for smoke';
}

// Project a short ray at hull height. Camera rotation and foreshortening
// apply to the sector, while the printed compass point stays map-relative.
export function drawMissileWarnings(view, ctx, state, tags, width, height) {
  if (state?.phase !== 'battle' || !state.projectiles?.some(p=>p.warned)) return;
  for (const u of state.units) {
    const threat = missileThreat(state.projectiles, u, view.playerFaction);
    if (!threat) continue;
    const root = view._unitRecords.get(u.id)?.root;
    if (!root?.visible) continue;
    const {x,y,z} = root.position;
    const center = view.worldToScreen(x,y+1.2,z);
    if (!center.visible || center.x<0 || center.y<0 || center.x>width || center.y>height) continue;
    const gap = Math.max(27,Math.min(118,height*6.8/Math.max(24,view.camHeight || 95)));
    if (threat.lost) {
      tags.push({p:center, label:'MISSILE · TRACK LOST', color:'#ffd48b', gap});
      continue;
    }
    const from = view.worldToScreen(x+4*Math.sin(threat.yaw),y+1.2,z+4*Math.cos(threat.yaw));
    const dx = from.x-center.x, dy = from.y-center.y;
    const radius = Math.max(24,Math.min(97,Math.hypot(dx,dy)*1.34));
    ctx.save();
    ctx.translate(center.x,center.y);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.beginPath();
    ctx.arc(0,0,radius,-.67,.67);
    ctx.moveTo(radius+6,-6);
    ctx.lineTo(radius-1,0);
    ctx.lineTo(radius+6,6);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#29160e';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ff7850';
    ctx.stroke();
    ctx.restore();
    const hint = missileSmokeHint(u,view.supportOrders,view.selectedUnitIds.has(u.id),view.replayMode);
    const label = ['MISSILE',threat.bearing,threat.time,hint.toUpperCase()].filter(Boolean).join(' · ');
    tags.push({p:center,label,color:'#ff996a',risk:true,gap:Math.max(gap,radius+6)});
  }
}
