import { getElevationAt } from './mapData.js';
import { syncFlightScene } from './flightScene.js';
export { disposeAircraft } from './flightScene.js';

export function syncAircraft(renderer,state) {
  syncFlightScene(renderer,state,getElevationAt);
}
