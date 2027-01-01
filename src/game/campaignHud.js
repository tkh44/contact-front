import { campaignSites, reliefSecured } from './campaignBattle.js';
import { optionalSite } from './campaignGoals.js';

// One ordered list for the buttons, flags, radio, minimap and expanded map.
// Leave the simulation's seven original slots untouched for orders and replays.
const routes = new Map();
const defenseSites = Object.freeze(['vl3',optionalSite(4)]);
export function crossingSites(op) {
  if (op?.bridgeDefense) return defenseSites;
  if (op?.chapter !== 2) return null;
  const key = (op.fuel >= 2 ? 1 : 0) + (op.relief ? 2 : 0);
  if (!routes.has(key)) {
    const required = campaignSites(op.chapter,op.fuel,op.relief);
    routes.set(key,Object.freeze([...required,optionalSite(op.chapter)]));
  }
  return routes.get(key);
}

export function crossingStatus(op,vl) {
  if (vl.id === optionalSite(op.chapter)) {
    return vl.contested ? 'Bonus !' : vl.owner === 'orelia' && vl.guarded ? 'Bonus ✓' : 'Bonus';
  }
  if (vl.contested) return 'Clear';
  if (op.relief) {
    if (reliefSecured(vl)) return 'Secure';
    if (vl.owner === 'orelia') return 'Clear';
    return vl.id === 'vl3' ? 'Relieve' : 'Take';
  }
  if (vl.owner !== 'orelia') return 'Take';
  return vl.guarded ? 'Held' : 'Guard';
}
