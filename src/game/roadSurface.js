import { bakeHousePlots } from './housePlots.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// RGB stores normalized distances to asphalt, cobblestone and dirt. Each
// intersection blends against the previous byte, so segment order matters.
export function rasterizeRoads({ bounds, roads, tracks, buildings }) {
  const { width, depth, minX, minZ } = bounds;
  const data = new Uint8Array(width * depth * 4).fill(255);
  const channels = { asphalt: 0, cobblestone: 1, mud_road: 2, trail: 2 };
  const segments = [...roads, ...tracks];
  for (const { kind, x1, z1, x2, z2, halfWidth } of segments) {
    // The movement graph also uses road-shaped barriers for impassable masonry.
    if (!Object.hasOwn(channels, kind)) continue;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const invLenSq = 1 / Math.max(0.001, dx * dx + dz * dz);
    const extent = Math.ceil(2 * halfWidth);
    const left = Math.max(minX, Math.floor(Math.min(x1, x2)) - extent);
    const right = Math.min(minX + width, Math.ceil(Math.max(x1, x2)) + extent);
    const top = Math.max(minZ, Math.floor(Math.min(z1, z2)) - extent);
    const bottom = Math.min(minZ + depth, Math.ceil(Math.max(z1, z2)) + extent);
    for (let z = top; z < bottom; z++) {
      for (let x = left; x < right; x++) {
        const px = x + 0.5 - x1;
        const pz = z + 0.5 - z1;
        const t = clamp((px * dx + pz * dz) * invLenSq, 0, 1);
        const distance = Math.sqrt((px - dx * t) ** 2 + (pz - dz * t) ** 2);
        const i = ((z - minZ) * width + x - minX) * 4 + channels[kind];
        // Smooth union of the distance bands gives trucks a rounded turning
        // apron at intersections while keeping centerlines crisp at polyline joints.
        const d = distance / halfWidth;
        const old = data[i] / 127.5;
        // Unpainted texels are a sentinel, not a second road. Blending with
        // them makes a visible seam along the outer edge of every shoulder.
        if (d >= 2 || data[i] === 255) {
          if (d < 2) data[i] = Math.round(d * 127.5);
          continue;
        }
        const minD = Math.min(d, old);
        const smoothWeight = clamp((minD - 0.55) / 0.30, 0, 1);
        const blend = Math.max(0, 0.78 - Math.abs(d - old)) * smoothWeight;
        const rounded = minD - blend * blend / (4 * 0.78);
        data[i] = Math.max(0, Math.round(rounded * 127.5));
      }
    }
  }
  // Only simulation roads guide porch paths in the alpha channel.
  bakeHousePlots(data, bounds, buildings, roads);
  return data;
}
