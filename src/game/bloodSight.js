// Each battle or replay worker owns one immutable map. Copy both rasters once, beyond
// the module's static data and stack. The freestanding cast export allocates
// nothing and borrows the two slices (byte offset, element count) per ray.
export function createBloodSight(encoded, heights, woods, buildings = []) {
  try {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const { memory, cast, candidates, observers } = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    if (typeof cast !== 'function' || cast.length !== 12) return null;
    const page = 65536;
    // Each SIMD pair holds eight doubles aligned after the byte raster.
    const boxesAt = Math.ceil((heights.byteLength + woods.byteLength)/8)*8;
    const pairs = buildings.length <= 32 ? Math.ceil(buildings.length/2) : 0;
    const squadAt = boxesAt + pairs*64;
    const start = memory.grow(Math.ceil((squadAt + 32*24)/page)) * page;
    const mask = start + heights.byteLength;
    new Float32Array(memory.buffer, start, heights.length).set(heights);
    new Uint8Array(memory.buffer, mask, woods.length).set(woods);
    const ray = (x, z, dx, dz, fromY, toY, steps, spacing, wooded) =>
      cast(start, heights.length, mask, wooded ? woods.length : 0,
        x, z, dx, dz, fromY, toY, steps, spacing);
    if (pairs && candidates?.length === 6) {
      const boxes = new Float64Array(memory.buffer, start + boxesAt, pairs*8);
      for (let i=0; i<buildings.length; i++) {
        const b = buildings[i], reach = (b.width + b.depth)*.5;
        const j = (i >> 1)*8 + (i & 1);
        boxes[j] = b.x - reach;
        boxes[j+2] = b.x + reach;
        boxes[j+4] = b.z - reach;
        boxes[j+6] = b.z + reach;
      }
      // A padded left edge must fail even for a ray through the origin.
      if (buildings.length & 1) boxes[boxes.length - 7] = NaN;
      ray.candidates = (x1,x2,z1,z2) => candidates(boxes.byteOffset,boxes.length,x1,x2,z1,z2);
    }
    if (observers?.length === 4) {
      // A synchronous spotting pass consumes both coordinates before the
      // other side packs its observers. Never retain this across ticks.
      const data = new Float64Array(memory.buffer, start + squadAt, 32*3);
      let size = 0;
      const maskAt = (x,z) => observers(data.byteOffset,size,x,z);
      ray.packObservers = (units, range) => {
        if (!units.length || units.length>32) return null;
        size = Math.ceil(units.length/2)*6;
        for (let i=0;i<units.length;i++) {
          const u=units[i], j=(i>>1)*6+(i&1), r=range(u);
          data[j]=u.x;
          data[j+2]=u.z;
          data[j+4]=r*r;
        }
        if (units.length&1) data[size-1]=-1;
        return maskAt;
      };
    }
    return ray;
  } catch {
    // A CSP can disable Wasm compilation independently of worker support.
    return null;
  }
}
