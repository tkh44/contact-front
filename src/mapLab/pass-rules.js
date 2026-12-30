// Keep the game's Gate terrain and starting garrisons. Campaign trial 07
// has its own relief, contact and two-site clock in pass.js.
export * from '../game/laurelGateMission.js';
export function stepLaurelGateMission(){}

import {initLaurelGateDefenders as manTheWall} from '../game/laurelGateMission.js';
import {mapId} from './scenario.js';
export function initLaurelGateDefenders(state){
  if(mapId!=='right')manTheWall(state);
}
