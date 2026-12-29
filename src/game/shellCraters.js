import { isOnBridge, isOnFord, isOnFootbridge, isWaterAt } from './mapData.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { craterLimit as LIMIT } from './campaignScars.js';

function occupied(state, c) {
  const reach = (c.radius + 2.5) ** 2;
  return state.units.some(u => u.alive && !u.carrierId && !u.isVehicle && !u.garrisonBuildingId &&
    ((u.x-c.x)**2 + (u.z-c.z)**2 <= reach ||
      u.soldiers.some(s => s.alive && (s.worldX-c.x)**2 + (s.worldZ-c.z)**2 <= reach)));
}

// One record drives visible earth, cover search and individual firing spots.
// Never bury an intact roof or bridge deck beneath a patch of excavated soil.
export function recordShellCrater(state,x,z,mm,kind) {
  if (isOnBridge(x,z) || isWaterAt(x,z)) return;
  const holes=state.craters;
  const current=state.mortarVersion>=2;
  const mortar=current && kind==='mortar_he';
  const radius=mortar ? (mm>=120 ? 2.65 : mm>=82 ? 1.85 : 1.35) : (mm>=120 ? 4.4 : 2.9);
  if (current) {
    if (isOnFootbridge(x,z) || isOnFord(x,z) ||
        state.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,x,z))) return;
    // Repeated strikes at the same point should not stack near-identical
    // meshes or offer a second set of cover slots. Keep the deeper hole.
    const overlap=holes.findIndex(c=>(c.x-x)**2+(c.z-z)**2 < (.6*Math.min(c.radius,radius))**2);
    if (overlap>=0) {
      if (holes[overlap].radius>=radius) return;
      holes.splice(overlap,1);
    } else if (holes.length>=LIMIT) {
      // Recycle the oldest unused crater instead of making late fire cosmetic.
      const vacant=holes.findIndex(c=>!occupied(state,c));
      if (vacant<0) return;
      holes.splice(vacant,1);
    }
  } else if (holes.length>=LIMIT) return;
  holes.push({id:'crater_'+state.nextEntityId++,x,z,radius,cover:.42,...(mortar ? {caliberMm:mm} : {})});
}
