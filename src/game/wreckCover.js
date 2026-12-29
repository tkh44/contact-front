import { isInsideBuilding } from './buildingFootprint.js';
import { isWaterAt } from './mapData.js';

// Each faction learns a hull once. Reuse the charred vehicle model and its
// final orientation, never spawn a second prop or consume a building slot.
export function rememberWreck(state, hull, side) {
  if (!(state.wreckVersion >= 2) || isWaterAt(hull.x,hull.z)) return;
  const lists = state.wrecks ??= {orelia:[],severia:[]};
  if (lists[side].some(w => w.id === hull.id)) return;
  const heavy = hull.modelKey === 'tank';
  const light = hull.variant === 'cavalry' || hull.variant === 'recon' || hull.isConvoy;
  lists[side].push({
    id:hull.id, kind:'hull', x:hull.x, z:hull.z, rotY:-hull.hullYaw || 0,
    width:heavy ? 3.8 : light ? 2.5 : 3.2, depth:heavy ? 7.5 : light ? 5 : 7,
    cover:heavy ? .56 : light ? .35 : .48
  });
}

export function wreckAt(state, x, z, side=state.playerFaction, pad=2.8) {
  const list = state.wrecks?.[side];
  if (!list) return null;
  let best=null;
  for (const w of list) {
    if (Math.abs(w.x-x)>8 || Math.abs(w.z-z)>8 || (best && best.cover>=w.cover)) continue;
    if (isInsideBuilding(w,x,z,pad)) best=w;
  }
  return best;
}
