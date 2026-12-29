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
    return map === 'orchard' || map === 'axle' || map === 'laurelgate' ? map : 'siversk';
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('stress') === '1') return 'orchard';
  const requested = params.get('map');
  const key = 'contact-front.last-map';
  if (requested === 'axle' || requested === 'orchard' || requested === 'siversk' || requested === 'laurelgate') {
    if (params.get('explore') === '1') return requested;
    try { window.localStorage.setItem(key,requested); } catch { /* Storage is optional. */ }
    return requested;
  }
  try {
    const previous = window.localStorage.getItem(key);
    if (previous === 'axle' || previous === 'orchard' || previous === 'siversk' || previous === 'laurelgate') return previous;
    if (window.localStorage.getItem('contact-front.siversk.solo.' + RULESET_VERSION) ||
        window.localStorage.getItem('contact-front.siversk.solo.1')) return 'siversk';
  } catch { /* Private browsing and local files may deny storage. */ }
  return 'orchard';
}

export const mapId = initialMap();
export const isOrchard = mapId === 'orchard';
export const isAxle = mapId === 'axle';
export const isLaurelGate = mapId === 'laurelgate';
export const mapName = isLaurelGate ? 'Laurel Gate' : isAxle ? 'Broken Axle' : isOrchard ? 'Orchard Vale' : 'Siversk Steel Bridge';
