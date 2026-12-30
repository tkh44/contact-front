import * as THREE from 'three';
import { sampleRiver } from './laurelGateData.js';
import { FBM_GLSL } from './battlefieldAtmosphere.js';

// All distances are metres in river coordinates. Downstream starts at the NE
// boundary. Moving imagery and stationary pressure waves share this frame.
const REACH = 15;
const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;

// Water downstream of Boulder Shoal runs lower than the upstream reach.
const downstreamDepth = .26;
export function millWheelSite(b) {
  const offset = -13;
  const x = b.x-offset*Math.sin(b.rotY), z = b.z+offset*Math.cos(b.rotY);
  return { x, z, offset, y:sampleRiver(x,z).bedY+downstreamDepth, bearingReach:1.77, pierOffset:1.06 };
}

function channel(poly, ford) {
  const raw = [];
  let distance = 0, shoal = 0;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(length / 1.35);
    if (ford.x === a.x && ford.z === a.z) shoal = distance;
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      raw.push({
        x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z),
        bed: a.bedY + t * (b.bedY - a.bedY), s: distance + t * length
      });
    }
    distance += length;
  }
  const last = poly.at(-1);
  raw.push({ x: last.x, z: last.z, bed: last.bedY, s: distance });
  // Round only the tight corners. A global spline can miss the surveyed bed
  // by several metres in the gorge, leaving dry seams along the inside bends.
  const rows = raw.map(({ s, bed }, i) => {
    const n = Math.min(9, i, raw.length - 1 - i);
    let x = 0, z = 0;
    for (let j = i - n; j <= i + n; j++) {
      x += raw[j].x;
      z += raw[j].z;
    }
    // Shallow, smoothly descending sill at the ford. Keep the downstream
    // waterline lower, so the shallows never drain into an uphill current.
    const y = bed + 0.79 - (0.79-downstreamDepth) * smooth(s, shoal - 22, shoal - 5);
    return { x: x / (2 * n + 1), z: z / (2 * n + 1), y, s };
  });
  rows.forEach((row, i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    row.tx = (b.x - a.x) / length;
    row.tz = (b.z - a.z) / length;
  });
  return rows;
}

// Use the drawn triangles for gravel contact and water depth. Near the
// bridges these differ from the simulation's elevated road and bank raster.
// Refinement splits each original plane cell without crossing its edges.
export function bedSampler(geometry, bounds) {
  const { widthSegments: nx, heightSegments: nz } = geometry.parameters;
  const pos = geometry.attributes.position.array, index = geometry.index.array;
  const head = new Int32Array(nx * nz).fill(-1);
  const next = new Int32Array(index.length / 3);
  const cell = (x, z) => clamp(Math.floor((x - bounds.minX) * nx / bounds.width), 0, nx - 1)
    + nx * clamp(Math.floor((z - bounds.minZ) * nz / bounds.depth), 0, nz - 1);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    const key = cell((pos[a] + pos[b] + pos[c]) / 3, (pos[a+2] + pos[b+2] + pos[c+2]) / 3);
    next[i / 3] = head[key];
    head[key] = i;
  }
  return (x, z) => {
    for (let i = head[cell(x, z)]; i >= 0; i = next[i / 3]) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      const bx = pos[b] - pos[a], bz = pos[b+2] - pos[a+2];
      const cx = pos[c] - pos[a], cz = pos[c+2] - pos[a+2];
      const det = bx * cz - bz * cx;
      const u = ((x - pos[a]) * cz - (z - pos[a+2]) * cx) / det;
      const v = ((z - pos[a+2]) * bx - (x - pos[a]) * bz) / det;
      if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001) {
        return pos[a+1] * (1 - u - v) + pos[b+1] * u + pos[c+1] * v;
      }
    }
    return Infinity;
  };
}

function surface(rows, map, bounds, ford, bedAt) {
  const positions = [], flow = [], bank = [], indices = [];
  const cols = 33;
  for (const [i, row] of rows.entries()) {
    const { x, z, y, tx, tz, s } = row;
    // Square off the two map exits before clipping. Clamping a skewed
    // cross-section directly collapses several strips onto the boundary.
    const skew = smooth(Math.min(s, rows.at(-1).s - s), 0, 10);
    for (let j = 0; j < cols; j++) {
      const v = (j * 2 / (cols - 1) - 1) * REACH;
      const px = clamp(x - tz * v * skew, bounds.minX, bounds.maxX);
      const pz = clamp(z + tx * v, bounds.minZ, bounds.maxZ);
      const dx = px - ford.x, dz = pz - ford.z;
      const sill = 1 - smooth(Math.abs(-dx * ford.sin + dz * ford.cos), ford.halfWidth - 1, ford.halfWidth + 2);
      const depth = Math.max(-4, y - bedAt(px, pz));
      const bridge = map.getCrossingAt(px, pz, null, 3, 6);
      let shade = 0;
      if (bridge && bridge.id !== ford.id) {
        const across = Math.abs((px - bridge.x) * bridge.sin - (pz - bridge.z) * bridge.cos);
        shade = 1 - smooth(across, bridge.halfWidth - 0.8, bridge.halfWidth + 3.4);
      }
      positions.push(px, y, pz);
      flow.push(s, v, tx, tz);
      bank.push(depth, sill, shade);
      if (i && j) {
        const e = i * cols + j;
        indices.push(e - cols - 1, e - cols, e - 1, e - cols, e, e - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  geo.setAttribute('aBank', new THREE.Float32BufferAttribute(bank, 3));
  geo.setIndex(indices);
  return geo;
}

// One static field for the whole stream. R is the trailing wake, G is the
// upstream pressure collar, B is contact shade. No per-fragment rock loops.
function wakeField(rows) {
  const width = 4096, height = 96;
  const pixels = new Uint8Array(width * height * 4);
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  const ds = rows.at(-1).s / width, dv = REACH * 2 / height;
  function stamp(s, v, r) {
    const x0 = Math.max(0, Math.floor((s - r * 2.4) / ds));
    const x1 = Math.min(width, Math.ceil((s + r * 8) / ds));
    const y0 = Math.max(0, Math.floor((v + REACH - r * 3) / dv));
    const y1 = Math.min(height, Math.ceil((v + REACH + r * 3) / dv));
    const phase = Math.sin(v*7.57+s*12.23);
    for (let y = y0; y < y1; y++) {
      const lateral = ((y + 0.5) * dv - REACH - v) / r;
      for (let x = x0; x < x1; x++) {
        const downstream = ((x + 0.5) * ds - s) / r;
        const radial = Math.hypot(downstream, lateral);
        // A short bow splash, then two unequal streaks of aerated water.
        // Vary the deflection with each stone so a rock bar reads as a riffle.
        const collar = .66 * (1-smooth(Math.hypot(downstream*1.14,lateral),.68,1.55))
          * (1-smooth(downstream,-.45,.8));
        const offset = lateral - downstream*.066*phase - .13*Math.sin(downstream*1.9 + phase*3);
        const wave = Math.abs(Math.abs(offset) - .71 - downstream*.095);
        const strength = .79 + .17*Math.sign(offset)*phase;
        const wake = strength*smooth(downstream,-.65,.75)*(1-smooth(downstream,1.1,7.5))
          * (1-smooth(wave,.035,.69+downstream*.047));
        const p = (y * width + x) * 4;
        pixels[p] = Math.max(pixels[p], 255 * wake);
        pixels[p + 1] = Math.max(pixels[p + 1], 255 * collar);
        pixels[p + 2] = Math.max(pixels[p + 2], 255 * (1 - smooth(radial, 0.65, 2.3)));
      }
    }
  }
  function rock(x, y, z, rx, ry) {
    let near, d2 = Infinity;
    for (const row of rows) {
      const d = (x - row.x) ** 2 + (z - row.z) ** 2;
      if (d < d2) { near = row; d2 = d; }
    }
    if (d2 > (REACH + rx) ** 2 || y + ry < near.y - 0.08 || y - ry > near.y) return;
    const dx = x - near.x, dz = z - near.z;
    const radius = rx * Math.sqrt(Math.max(0.14, 1 - ((near.y - y) / ry) ** 2));
    stamp(near.s + dx * near.tx + dz * near.tz, dz * near.tx - dx * near.tz, radius);
  }
  return { texture, stamp, rock };
}

function dressBanks(rows, map, group, wakes, bedAt) {
  let seed = 0x2b0418;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const gravel = [], rocks = [];
  const palette = [0x74736a, 0x857662, 0x756b5f, 0x626863, 0x969385, 0xa69680];
  for (let i = 13; i < rows.length - 13; i += 2 + Math.floor(rand() * 7)) {
    const side = rand() < 0.5 ? -1 : 1;
    const rapid = rand() < 0.18;
    const n = rapid ? 4 + rand() * 7 : 10 + rand() * 21;
    const offset = rapid ? (rand() - 0.5) * 10 : side * (9.8 + rand() * 2.5);
    for (let k = 0; k < n; k++) {
      const row = rows[i + Math.floor((rand() - 0.5) * (rapid ? 4 : 8))];
      const v = offset + (rand() - 0.5) * (rapid ? 11 : 3.5);
      const x = row.x - row.tz * v, z = row.z + row.tx * v;
      if (map.getCrossingAt(x, z, null, 6, 6)) continue;
      const bed = bedAt(x, z);
      const depth = row.y - bed;
      if (depth < -0.85 || (!rapid && depth > 0.45)) continue;
      const r = rapid ? 0.49 + rand() ** 1.5 * 0.96 : 0.08 + rand() ** 2 * 0.36;
      const ry = rapid ? Math.max(r * 0.59, depth * (0.64 + rand() * 0.15)) : r * (0.45 + rand() * 0.32);
      const y = bed + ry * (rapid ? 0.68 : -0.1);
      if (y + ry < row.y - 0.05) continue;
      (rapid ? rocks : gravel).push({ x, y, z, r, ry });
      if (rapid) wakes.stamp(row.s, v, r * 0.85);
    }
  }
  // One coarse batch for the small pebbles. Only riffle stones need
  // the denser mesh when the camera is down at stream level.
  function batch(stones, detail, name) {
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const pos = geo.attributes.position;
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const f = 1 + 0.15 * Math.sin(x * 4 + z * 3) * Math.cos(y * 4 - z);
      const wet = 0.28 + 0.62 * smooth(y + f * 0.19, 0.3, 1.03);
      colors.push(wet, wet, wet);
      pos.setXYZ(i, x * f, Math.sign(y) * Math.pow(Math.abs(y), 0.72) * f, z * f);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.79, vertexColors: true }), stones.length);
    mesh.name = name;
    mesh.receiveShadow = true;
    stones.forEach(({ x, y, z, r, ry }, i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(r, ry, r * (0.58 + rand() * 0.46));
      dummy.rotation.set(rand() * 0.21, rand() * Math.PI, rand() * 0.21);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.setHex(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.41 + rand() * 0.5));
    });
    group.add(mesh);
  }
  batch(gravel, 0, 'west-prong-gravel-bars');
  batch(rocks, 1, 'west-prong-riffle-stones');
}

export function buildWestProng(map, bounds, group, uniforms, geometry, bedAt = bedSampler(geometry, bounds)) {
  const ford = map.CROSSINGS.find(c => c.id === 'c5_boulder_ford');
  const rows = channel(map.RIVER_POLYLINE, ford);
  const wakes = wakeField(rows);
  dressBanks(rows, map, group, wakes, bedAt);
  uniforms.uWake = { value: wakes.texture };
  uniforms.uLength = { value: rows.at(-1).s };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, vertexShader, fragmentShader
  });
  material.addEventListener('dispose', () => wakes.texture.dispose());
  const water = new THREE.Mesh(surface(rows, map, bounds, ford, bedAt), material);
  water.name = 'west-prong-river-water';
  water.renderOrder = 1;
  // Crossings and bank instances are constructed after the river. Bake their
  // real positions once on first draw, including the transformed ford rocks.
  water.onBeforeRender = () => {
    const shoal = group.getObjectByName('crossing-' + ford.id);
    const point = new THREE.Vector3();
    for (const child of shoal?.children || []) {
      if (child.geometry?.type !== 'IcosahedronGeometry') continue;
      point.setFromMatrixPosition(child.matrixWorld);
      wakes.rock(point.x, point.y, point.z, child.scale.x, child.scale.y);
    }
    const banks = group.getObjectByName('laurel-gate-boulders');
    const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
    for (let i = 0; i < (banks?.count ?? 0); i++) {
      banks.getMatrixAt(i, matrix);
      point.setFromMatrixPosition(matrix);
      size.setFromMatrixScale(matrix);
      wakes.rock(point.x, point.y, point.z, (size.x + size.z) * 0.5, size.y);
    }
    const mill = map.INITIAL_BUILDINGS.find(b => b.id === 'mynatt_mill');
    if (mill) {
      const site = millWheelSite(mill);
      // The two stone bearing piers remain in the water even after collapse.
      const c = Math.cos(mill.rotY), s = Math.sin(mill.rotY);
      for (const u of [-site.pierOffset,site.pierOffset]) {
        wakes.rock(site.x+u*c+site.bearingReach*s, site.y, site.z+u*s-site.bearingReach*c, .67, 1);
      }
      wakes.rock(site.x-1.1*c, site.y, site.z-1.1*s, 1.3, 1);
    }
    const pier = map.CROSSINGS.find(c => c.id === 'c1_ccc_bridge');
    wakes.rock(pier.x, 3, pier.z + pier.halfWidth, 1.45, 3);
    wakes.texture.needsUpdate = true;
    water.onBeforeRender = THREE.Object3D.prototype.onBeforeRender;
  };
  group.add(water);
  return water;
}

const vertexShader = `
  attribute vec4 aFlow;
  attribute vec3 aBank;
  varying vec4 vFlow;
  varying vec3 vBank;
  varying vec3 vWorldPos;
  void main() {
    vFlow = aFlow;
    vBank = aBank;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }`;

const fragmentShader = `
  uniform float uTime, uLength, uBlastIntensity;
  uniform vec3 uSunDir, uBlastPos, uSkyTint;
  uniform sampler2D uRiverNormal, uWake, uFowMap;
  uniform vec2 uMapMin, uMapSize;
  varying vec4 vFlow;
  varying vec3 vBank;
  varying vec3 vWorldPos;
  ${FBM_GLSL}

  void main() {
    vec2 wp = vWorldPos.xz;
    float depth = vBank.x;
    float shoal = vBank.y;
    float edge = (1.0 - smoothstep(12.0, 14.9, abs(vFlow.y))) * smoothstep(-0.04, 0.17, depth);
    if (edge < 0.005) discard;

    // Stationary back-curl and wake envelopes, with finer water shearing
    // through them at two current speeds. Coordinates follow every bend.
    vec2 st = vFlow.xy;
    vec2 uv = st - vec2(1.83, 0.0) * uTime;
    float swell = vnoise(uv * vec2(0.27, 0.65));
    uv.y += (swell - 0.5) * 0.62;
    float chop = vnoise(uv * vec2(1.28, 2.64) + vec2(0.48 * uTime, 1.43 * swell));
    vec2 wakeUV = (st + vec2(chop - .5, swell - .5) * 0.55) / vec2(uLength, ${REACH * 2}.0);
    vec3 wake = texture2D(uWake, wakeUV + vec2(0.0, 0.5)).rgb;
    float breaker = clamp(wake.g + wake.r * 0.75, 0.0, 1.0);
    vec2 fineUv = (uv + vec2(chop * 0.34, swell * 0.1)) * vec2(0.052, 0.085);
    vec2 crossUv = (st - vec2(1.23 * uTime, chop * 0.12)) * vec2(0.115, 0.173);
    // The common river normal atlas includes a concrete deck in its
    // left half. Mirror only the open-water strip, away from both edges.
    fineUv.x = 0.465 + abs(fract(fineUv.x) - 0.5);
    crossUv.x = 0.465 + abs(fract(crossUv.x) - 0.5);
    vec2 n1 = texture2D(uRiverNormal, fineUv).xy * 2.0 - 1.0;
    vec2 n2 = texture2D(uRiverNormal, crossUv).yx * 2.0 - 1.0;
    vec2 local = (n1 + 0.67 * n2) * (0.22 + 0.21 * breaker)
      + vec2(chop - 0.5, swell - 0.5) * vec2(0.22, 0.17);
    vec2 t = normalize(vFlow.zw);
    vec2 tilt = t * local.x + vec2(-t.y, t.x) * local.y;
    vec3 N = normalize(vec3(tilt.x, 1.0, tilt.y));
    vec3 V = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)
      : normalize(cameraPosition - vWorldPos);
    float fresnel = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.4);

    // A stationary gravel bed refracted by moving surface normals. Preserve
    // warm shallow bars and a clear transverse line across the ford.
    vec2 bed = wp + tilt * 0.42;
    float gravel = vnoise(bed * 2.8) * 0.56 + vnoise(bed * 6.4) * 0.44;
    float pool = smoothstep(0.10, 1.36, depth + 0.15 * (gravel - 0.5)) * (1.0 - 0.57 * shoal);
    vec3 stones = mix(vec3(0.052, 0.057, 0.038), vec3(0.24, 0.198, 0.116), gravel);
    vec3 jade = mix(vec3(0.031, 0.126, 0.102), vec3(0.009, 0.048, 0.047), pool);
    vec3 col = mix(stones, jade, smoothstep(0.0, 0.83, depth) * (1.0 - 0.43 * shoal));
    col *= (0.81 + 0.36 * swell + 0.32 * (chop - 0.5)) * (1.0 - 0.53 * wake.b);

    vec3 reflected = reflect(-V, N);
    float sky = smoothstep(0.02, 0.57, reflected.y + (swell - 0.5) * 0.24);
    vec3 horizon = mix(vec3(0.052, 0.085, 0.08), vec3(0.30, 0.415, 0.49), sky);
    col = mix(col, horizon, (0.048 + fresnel * 0.76) * (1.0 - 0.34 * wake.b));
    float spec = pow(max(0.0, dot(N, normalize(uSunDir + V))), 108.0);
    col += vec3(1.0, 0.84, 0.62) * spec * 0.94;

    // Break the contact foam into separate curls and tiny entrained bubbles.
    float bubbles = vnoise(uv * vec2(3.8, 7.2) + 1.6 * local);
    float broken = 0.43 * chop + 0.36 * bubbles + 0.21 * swell;
    float white = smoothstep(0.52, 0.84, broken + 0.32 * breaker);
    float aeration = smoothstep(0.42, 0.71, bubbles + 0.34 * chop);
    float foam = white * breaker * (0.49 + 0.51 * aeration) + 0.28 * smoothstep(0.69, 0.86, broken) * (0.28 + shoal);
    col = mix(col, vec3(0.56, 0.68, 0.65), clamp(foam, 0.0, 1.0));
    col *= 1.0 - vBank.z * 0.6;
    if (uBlastIntensity > 0.5) {
      vec3 delta = uBlastPos - vWorldPos;
      float dist = length(delta) + 1.0;
      float glint = pow(max(0.0, dot(N, normalize(delta / dist + V))), 18.0);
      float energy = clamp(uBlastIntensity / (dist * dist * 0.22 + 6.0), 0.0, 1.8);
      col += vec3(1.45, 0.65, 0.18) * energy * (0.35 + glint * 1.4);
    }
    float vis = texture2D(uFowMap, clamp((wp - uMapMin) / uMapSize, 0.002, 0.998)).r;
    col *= mix(0.62, 1.0, smoothstep(0.30, 0.88, vis));
    gl_FragColor = vec4(col*uSkyTint, edge * mix(0.63, 0.98, max(pool, foam)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
