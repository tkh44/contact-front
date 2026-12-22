// Movement, spotting and command-post frontage share one rotated footprint.
export function isInsideBuilding(b, x, z, pad = 0) {
  if (!b) return false;
  const hw = b.width * 0.5 + pad;
  const hd = b.depth * 0.5 + pad;
  // Account for 90-deg rotated footprints cleanly
  const cosR = Math.cos(-b.rotY || 0);
  const sinR = Math.sin(-b.rotY || 0);
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * cosR - dz * sinR;
  const lz = dx * sinR + dz * cosR;
  return Math.abs(lx) <= hw && Math.abs(lz) <= hd;
}

export function segmentIntersectsBox2D(x1, z1, x2, z2, b, pad = 0, hit = null) {
  const cosR = Math.cos(-b.rotY || 0);
  const sinR = Math.sin(-b.rotY || 0);
  const ax = (x1 - b.x) * cosR - (z1 - b.z) * sinR;
  const az = (x1 - b.x) * sinR + (z1 - b.z) * cosR;
  const bx = (x2 - b.x) * cosR - (z2 - b.z) * sinR;
  const bz = (x2 - b.x) * sinR + (z2 - b.z) * cosR;
  const hw = b.width * 0.5 + pad;
  const hd = b.depth * 0.5 + pad;

  let tmin = 0;
  let tmax = 1;
  const dx = bx - ax;
  const dz = bz - az;

  if (Math.abs(dx) < 1e-6) {
    if (Math.abs(ax) > hw) return false;
  } else {
    let t1 = (-hw - ax) / dx;
    let t2 = (hw - ax) / dx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (Math.abs(az) > hd) return false;
  } else {
    let t1 = (-hd - az) / dz;
    let t2 = (hd - az) / dz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  if (hit) hit.t = tmin;
  return tmax >= tmin;
}
