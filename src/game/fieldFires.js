// Scenery only. Combat visibility is controlled by tactical smoke elsewhere.
// A pre-destroyed site or a ruin carried into another chapter is already cold.
export function burnAge(tick, destroyedTick, rate) {
  if (!Number.isFinite(tick) || !Number.isFinite(destroyedTick) || destroyedTick > tick) return null;
  return (tick - destroyedTick) / rate;
}

// Pin the fires to repeatable pockets of timber in the rotated footprint.
// Hot spots die independently, leaving a trickle of smoke and a cold ruin.
export function fuelPockets(site, width, depth, age) {
  if (age == null || age >= 130 || site.concrete || site.kind === 'trestle') return [];
  const theta = site.rotY || 0, c = Math.cos(theta), s = Math.sin(theta);
  const phase = Math.sin(site.x * 3.71 + site.z * .42) * 5;
  const count = width * depth < 120 ? 2 : 3;
  return Array.from({length:count}, (_,i) => {
    const a = phase + i * 2.4;
    const x = width * Math.cos(a) * .24, z = depth * Math.sin(a) * .23;
    return {x:site.x + c*x - s*z, z:site.z + s*x + c*z, y:site.y,
      seed:a, intensity:1, emberHeat:0, nextFlame:0, nextSmoke:0, nextSpark:0,
      start:i * 1.85, end:51 + Math.sin(a*4)*18 + i*7, scale:1.05 + Math.cos(a)*.25};
  });
}

export function fireHeat(pocket, age) {
  const t = age - pocket.start;
  if (t <= 0 || age >= pocket.end) return 0;
  const flicker = Math.sin(pocket.seed + t*5) * .055 + Math.cos(t*13) * .038;
  return (.91 + flicker) * Math.min(1, t/.85, (pocket.end-age)/28);
}
