// The radius of a single effect and the maximum dispersion of its centre
// are separate. Their sum is the outer possible footprint of the barrage.
export function strikeProfile(faction, strikeKind) {
  const heavy = faction === 'severia';
  const smoke = strikeKind === 'smoke';
  return {
    caliberMm: heavy ? 120 : 82,
    delaySec: smoke ? 3 : heavy ? 4.2 : 3.4,
    shellsCount: smoke || heavy ? 4 : 5,
    radius: smoke || heavy ? 22 : 15,
    scatter: smoke ? 14 : 16
  };
}
