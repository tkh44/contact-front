const LEAF_SIZE = 8;
const ALL_PLANES = 0x3f;

// Match Frustum.intersectsBox's corner, operation order and strict rejection.
// For branches, drop planes that even the nearest corner is inside.
function classify(bounds, offset, planes, mask, branch) {
  for (let i = 0; i < 6; i++) {
    const bit = 1 << i;
    if (!(mask & bit)) continue;
    const plane = planes[i], normal = plane.normal;
    const x = normal.x, y = normal.y, z = normal.z;
    if (x * bounds[offset + (x > 0 ? 3 : 0)] +
        y * bounds[offset + (y > 0 ? 4 : 1)] +
        z * bounds[offset + (z > 0 ? 5 : 2)] + plane.constant < 0) return -1;
    if (branch &&
        x * bounds[offset + (x > 0 ? 0 : 3)] +
        y * bounds[offset + (y > 0 ? 1 : 4)] +
        z * bounds[offset + (z > 0 ? 2 : 5)] + plane.constant >= 0) mask &= ~bit;
  }
  return mask;
}

// Snapshot immutable world bounds. Only the permutation is reordered, so
// flags always address the caller's original cells.
export function createRenderIndex(boxes) {
  const count = boxes.length;
  const cells = new Float64Array(6 * count);
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const { min, max } = boxes[i];
    cells.set([min.x, min.y, min.z, max.x, max.y, max.z], 6 * i);
    order[i] = i;
  }

  // Median splits make child ranges implicit. Only internal nodes need
  // bounds, with heap indices 1, 2, 3, ... up to the first full leaf level.
  let capacity = 1;
  while (capacity * LEAF_SIZE < count) capacity *= 2;
  const branches = new Float64Array(6 * capacity);
  function build(node, start, end) {
    if (end - start <= LEAF_SIZE) return;
    const offset = 6 * node;
    let axis = 0, widest = -1;
    for (let d = 0; d < 3; d++) {
      let lo = Infinity, hi = -Infinity;
      for (let i = start; i < end; i++) {
        const p = 6 * order[i] + d;
        // Enclose both endpoints even for an empty Box3.
        lo = Math.min(lo, cells[p], cells[p + 3]);
        hi = Math.max(hi, cells[p], cells[p + 3]);
      }
      branches[offset + d] = lo;
      branches[offset + d + 3] = hi;
      if (hi - lo > widest) {
        axis = d;
        widest = hi - lo;
      }
    }
    order.subarray(start, end).sort((a, b) =>
      (cells[6*a + axis] + cells[6*a + axis + 3]) -
      (cells[6*b + axis] + cells[6*b + axis + 3]));
    const mid = (start + end) >>> 1;
    build(2 * node, start, mid);
    build(2 * node + 1, mid, end);
  }
  build(1, 0, count);

  function visit(node, start, end, mask, planes, flags) {
    if (end - start > LEAF_SIZE) {
      mask = classify(branches, 6 * node, planes, mask, true);
      if (mask < 0) return 0;
      if (mask === 0) {
        for (let i = start; i < end; i++) flags[order[i]] = 1;
        return end - start;
      }
      const mid = (start + end) >>> 1;
      return visit(2 * node, start, mid, mask, planes, flags) +
        visit(2 * node + 1, mid, end, mask, planes, flags);
    }
    let visible = 0;
    for (let i = start; i < end; i++) {
      const id = order[i];
      if (classify(cells, 6 * id, planes, mask, false) < 0) continue;
      flags[id] = 1;
      visible++;
    }
    return visible;
  }

  return {
    query(planes, flags) {
      flags.fill(0);
      return visit(1, 0, count, ALL_PLANES, planes, flags);
    }
  };
}
