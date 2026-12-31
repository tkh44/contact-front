// All callers in the lab's game bundle receive the same dimensions. The
// ordinary maps keep their original zone data and clamp implementation.
import * as original from '../game/mapData.js';
import {mapId} from './scenario.js';
export * from '../game/mapData.js';
export const MAP_BOUNDS=mapId==='estate'?Object.freeze({
  minX:-720,maxX:720,minZ:-720,maxZ:720,width:1440,depth:1440
}):original.MAP_BOUNDS;
export function clampToMap(x,z,margin=8){
  if(mapId!=='estate')return original.clampToMap(x,z,margin);
  const limit=720-margin;
  return {x:Math.min(limit,Math.max(-limit,x)),z:Math.min(limit,Math.max(-limit,z))};
}

// A mission key identifies a chapter, not a scenery layout. Keep custom
// battlefield IDs out of the stock maps' fixed-position landmark catalogs.
export const landscapeId = ({
  orchard:'orchard',light:'orchard',last:'orchard',
  anne:'axle',siversk:'siversk',gate:'laurelgate',right:'laurelgate'
})[mapId] ?? null;
export {landscapeScreens,houseStyle} from './terrain3D.js';
