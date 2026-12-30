import { getRiverSample } from './mapData.js';

// Project the current listening position onto the nearest bend. Alternate
// wind gusts should never move the water to the other bank.
export function riverBed(x,z,cos,sin) {
  const sample=getRiverSample(x,z);
  if (!sample) return null;
  const {dist,halfWidth,cx,cz}=sample;
  const bank=Math.max(0,dist-halfWidth);
  if (bank>=126) return null;
  const right=(cx-x)*cos-(cz-z)*sin;
  return {level:.055*(1-bank/126), pan:.57*right/Math.hypot(dist,halfWidth,24)};
}
