function cell(value, origin, scale, side) {
  if (!scale) return 0;
  return Math.max(0, Math.min(side - 1, Math.floor((value - origin) * scale)));
}

export class SpatialIndex {
  constructor() {
    this.count = this.side = 0;
    this.x = new Float64Array(0);
    this.z = new Float64Array(0);
    this.invalid = [];
  }

  rebuild(rows) {
    const n = this.count = rows.length;
    if (this.x.length < n) {
      const capacity = Math.max(n, this.x.length * 2);
      this.x = new Float64Array(capacity);
      this.z = new Float64Array(capacity);
    }
    this.invalid.length = 0;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = rows[i]?.x, z = rows[i]?.z;
      if (!Number.isFinite(x) || !Number.isFinite(z)) {
        this.invalid.push(i);
        this.x[i] = this.z[i] = NaN;
        continue;
      }
      this.x[i] = x;
      this.z[i] = z;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, z);
      bottom = Math.max(bottom, z);
    }

    // Bound grid storage by row count, even for sparse or extreme coordinates.
    this.side = 0;
    if (n < 40) return;
    const side = Math.ceil(Math.sqrt(n / 4));
    const sx = right === left ? 0 : side / (right - left);
    const sz = bottom === top ? 0 : side / (bottom - top);
    if (!Number.isFinite(sx + sz) || !(sx || sz)) return;
    this.side = side;
    this.left = left;
    this.top = top;
    this.sx = sx;
    this.sz = sz;
    if (!this.next || this.next.length < n) {
      const capacity = this.x.length;
      this.head = new Uint32Array(Math.ceil(Math.sqrt(capacity / 4)) ** 2);
      this.next = new Uint32Array(capacity);
      this.bits = new Uint32Array(Math.ceil(capacity / 32));
    }
    this.head.fill(0, 0, side * side);
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(this.x[i])) continue;
      const key = cell(this.x[i], left, sx, side) + side * cell(this.z[i], top, sz, side);
      this.next[i] = this.head[key];
      this.head[key] = i + 1; // Zero terminates each cell's linked list.
    }
  }

  query(x, z, radius, out) {
    out.length = 0;
    const { count, side, bits } = this;
    if (radius < 0) return out;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius)) {
      for (let i = 0; i < count; i++) out.push(i);
      return out;
    }
    if (!side) return this._scan(x, z, radius, out);

    // Pad cell lookup for rounding in (row - center), especially near cancellation.
    const r = radius + radius * Number.EPSILON;
    const x0 = cell(x - r, this.left, this.sx, side);
    const x1 = cell(x + r, this.left, this.sx, side);
    const z0 = cell(z - r, this.top, this.sz, side);
    const z1 = cell(z + r, this.top, this.sz, side);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) >= side * side / 2) return this._scan(x, z, radius, out);

    for (const i of this.invalid) bits[i >>> 5] |= 1 << (i & 31);
    for (let row = z0; row <= z1; row++) {
      for (let key = row * side + x0; key <= row * side + x1; key++) {
        for (let i = this.head[key] - 1; i >= 0; i = this.next[i] - 1) {
          if (Math.abs(this.x[i] - x) <= radius && Math.abs(this.z[i] - z) <= radius)
            bits[i >>> 5] |= 1 << (i & 31);
        }
      }
    }
    // Drain low bits first to restore original row order across cells.
    for (let word = 0; word < Math.ceil(count / 32); word++) {
      let mask = bits[word];
      if (!mask) continue;
      bits[word] = 0;
      while (mask) {
        out.push(word * 32 + 31 - Math.clz32(mask & -mask));
        mask &= mask - 1;
      }
    }
    return out;
  }

  _scan(x, z, radius, out) {
    // Tiny worlds and wide queries are cheaper to scan. NaN rows pass both checks.
    for (let i = 0; i < this.count; i++) {
      if (Math.abs(this.x[i] - x) > radius || Math.abs(this.z[i] - z) > radius) continue;
      out.push(i);
    }
    return out;
  }
}
