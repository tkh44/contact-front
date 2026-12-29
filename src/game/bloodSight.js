// Each battle or replay worker owns one immutable map. Copy both rasters once, beyond
// the module's static data and stack. The freestanding cast export allocates
// nothing and borrows the two slices (byte offset, element count) per ray.
export function createBloodSight(encoded, heights, woods) {
  try {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    const { memory, cast } = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    if (typeof cast !== 'function' || cast.length !== 12) return null;
    const page = 65536;
    const start = memory.grow(Math.ceil((heights.byteLength + woods.byteLength) / page)) * page;
    const mask = start + heights.byteLength;
    new Float32Array(memory.buffer, start, heights.length).set(heights);
    new Uint8Array(memory.buffer, mask, woods.length).set(woods);
    return (x, z, dx, dz, fromY, toY, steps, spacing, wooded) =>
      cast(start, heights.length, mask, wooded ? woods.length : 0,
        x, z, dx, dz, fromY, toY, steps, spacing);
  } catch {
    // A CSP can disable Wasm compilation independently of worker support.
    return null;
  }
}
