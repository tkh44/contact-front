import { findBattlefield } from './battlefieldCatalog.mjs';

// Each document owns one immutable map, including offline builds. The CLI
// keeps its original Siversk default so older audit and replay fixtures work.
// Replays contain orders. A different order interpreter or starting roster
// cannot reconstruct the same match, even if the JSON format is unchanged.
export const RULESET_VERSION = 3;

function initialMap() {
  if (typeof window === 'undefined') {
    // Workers cannot read the document URL or the player's localStorage.
    const map = typeof self !== 'undefined' && self.location
      ? new URLSearchParams(self.location.search).get('map')
      : typeof process !== 'undefined' && process.env.CONTACT_FRONT_MAP;
    return findBattlefield(map)?.id ?? 'siversk';
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('stress') === '1') return 'orchard';
  const requested = findBattlefield(params.get('map'))?.id;
  const key = 'contact-front.last-map';
  if (requested) {
    if (params.get('explore') === '1') return requested;
    try { window.localStorage.setItem(key, requested); } catch { /* Storage is optional. */ }
    return requested;
  }
  try {
    const previous = findBattlefield(window.localStorage.getItem(key))?.id;
    if (previous) return previous;
    if (window.localStorage.getItem('contact-front.siversk.solo.' + RULESET_VERSION) ||
        window.localStorage.getItem('contact-front.siversk.solo.1')) return 'siversk';
  } catch { /* Private browsing and local files may deny storage. */ }
  return 'orchard';
}

export const mapId = initialMap();
export const isOrchard = mapId === 'orchard';
export const isAxle = mapId === 'axle';
export const isLaurelGate = mapId === 'laurelgate';
export const mapName = findBattlefield(mapId).name;
