import * as THREE from 'three';
import { forests, roads, trails, sampleRiver, props, buildings, crossingAt, objectives } from './laurelGateData.js';
import { nearEarthwork } from './earthworks.js';

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const paths = [...roads, ...trails];

function clearPath(x, z, margin) {
  for (const p of paths) {
    const dx = p.x2 - p.x1, dz = p.z2 - p.z1;
    const t = THREE.MathUtils.clamp(((x - p.x1) * dx + (z - p.z1) * dz) / (dx * dx + dz * dz), 0, 1);
    if ((x - p.x1 - t * dx) ** 2 + (z - p.z1 - t * dz) ** 2 < (p.halfWidth + margin) ** 2) return false;
  }
  return true;
}

// The terrain lookup is rasterized at 2 m. Test exact shoulders, including
// the trail through Mynatt Ravine whose terrain type is itself forest.
export function clearLaurelTree(x, z) {
  if (nearEarthwork(x, z, 1) || !clearPath(x, z, .85)) return false;
  const river = sampleRiver(x, z);
  return river.dist > river.halfWidth + 1.3 && !crossingAt(x, z, null, 2, 1);
}

// This is dressing only. Keep all foliage off the road shoulders, the
// infantry trail, water, prepared positions and garrison entrances.
function clear(x, z, radius) {
  if (Math.abs(x) + radius > 478 || Math.abs(z) + radius > 318) return false;
  if (x > -235 && x < -196 && z > 182 && z < 232) return false;
  if (x > 363 && z > -14 && z < 120) return false;
  const river = sampleRiver(x, z);
  if (river.dist < river.halfWidth + 4.8 + radius || crossingAt(x, z, null, 5, 5)) return false;
  if (!clearPath(x, z, 1.9 + radius)) return false;
  for (const b of buildings) {
    if (Math.hypot(x - b.x, z - b.z) < Math.hypot(b.width, b.depth) / 2 + 5 + radius) return false;
  }
  for (const p of props) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.radius + 2 + radius) ** 2) return false;
  if (nearEarthwork(x, z, radius)) return false;
  return !objectives.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (14 + radius) ** 2);
}

// Three hand-built branching patterns share an alpha-tested atlas. The
// upward arch of each frond is also modelled in the mesh for overhead views.
function plantAtlas(random) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const pick = a => a[Math.floor(random() * a.length)];
  function line(x, y, u, v, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.stroke();
  }
  function leaf(x, y, dx, dy, width, color) {
    const len = Math.hypot(dx, dy) || 1;
    const a = -dy / len * width, b = dx / len * width;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * .6 + a, y + dy * .6 + b, x + dx, y + dy);
    ctx.quadraticCurveTo(x + dx * .5 - a, y + dy * .5 - b, x, y); ctx.fill();
  }
  function tile(id, draw) {
    ctx.save(); ctx.translate((id % 2) * 256, (id >> 1) * 256);
    ctx.beginPath(); ctx.rect(3, 3, 250, 250); ctx.clip(); draw(); ctx.restore();
  }
  // Broad evergreen rosettes on crooked, forked stems.
  tile(0, () => {
    for (let i = 0; i < 13; i++) {
      const x = (random() - .5) * 196, h = 95 + random() * 128 - Math.abs(x) * .38;
      const base = 128 + x * .27;
      line(base, 250, 128 + x, 246 - h, 3.3, '#7c6141');
      for (let j = 1; j <= 6; j++) {
        const t = (j + random() * .3) / 6.5, px = base + x * .73 * t, py = 246 - t * h;
        for (let k = 0; k < 7; k++) {
          const a = random() * TAU, r = 13 + random() * 19;
          leaf(px, py, cos(a) * r, sin(a) * r * .67 - 7, 7 + random() * 7,
            pick(['#48502c', '#718040', '#94a353', '#5b6934', '#a9b26f', '#394b2a']));
        }
      }
    }
  });
  tile(1, () => {
    for (let i = 0; i < 11; i++) {
      const dx = (i - 5) * 21, h = 140 + random() * 87 - Math.abs(dx) * .65;
      let px = 128, py = 248;
      for (let j = 1; j <= 15; j++) {
        const t = j / 15, x = 128 + dx * t ** 1.4, y = 248 - h * (1 - (1 - t) ** 1.36);
        line(px, py, x, y, 2.3 - 1.4 * t, '#aa7c39');
        for (const sign of [-1, 1]) {
          const w = sign * (7 + 21 * sin(PI * t)) * (.75 + .32 * random());
          leaf(x, y, w + dx * .05, -8 + w * dx * .005, 5 + random() * 3.6,
            pick(['#a6803d', '#7c662d', '#d6a753', '#dfbf72', '#c38f4c']));
        }
        px = x; py = y;
      }
    }
  });
  tile(2, () => {
    line(128, 252, 128, 9, 5, '#514332');
    for (let j = 0; j < 31; j++) {
      const y = 210 - 6.5 * j;
      for (const side of [-1, 1]) {
        const l = (Math.min(89, y * .59) + 6) * side * (.54 + random() * .67);
        line(128, y, 128 + l, y + 16, 3.4, '#37462c');
        for (let k = 0; k < 22; k++) {
          const t = k / 22, x = 128 + l * t, z = y + 18 * t + 7 * sin(t * PI);
          leaf(x, z, side * (3 + random() * 15), (random() - .6) * 36, 5 + random() * 6,
            pick(['#213828', '#345036', '#4e673f', '#7a864c', '#657c4a']));
        }
      }
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function sprig(tile) {
  const xyz = [], uv = [], colors = [], indices = [];
  for (let i = 0; i < 3; i++) {
    const a = i * PI / 3, offset = xyz.length / 3;
    const bands = tile === 2 || i === 1 ? [0, 1] : [0, .5, 1];
    for (const t of bands) {
      for (const side of [-1, 1]) {
        const spread = tile === 2 ? .47 : .84;
        const x = side * spread;
        const arch = tile === 2 ? .15 * (1 - t) ** 2 : .57 * t ** 1.6;
        const z = arch * (i % 2 ? 1 : -1);
        xyz.push(x * cos(a) + z * sin(a), t * (1 + .065 * i) - .08, z * cos(a) - x * sin(a));
        uv.push(((tile % 2) + (side < 0 ? .01 : .99)) / 2, ((tile < 2 ? 1 : 0) + .01 + .98 * t) / 2);
        const tone = tile === 2 ? .68 + .7 * t : .23 + .9 * t;
        colors.push(tone, tone, tone);
      }
    }
    for (let k = offset; k < offset + 2 * (bands.length - 1); k += 2) indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

// Split weathered timber with tawny end grain and a few snapped branch stubs.
function deadfall() {
  const xyz = [], colors = [];
  function point(p, c) { xyz.push(...p); colors.push(c.r, c.g, c.b); }
  function limb(start, end, r, taper, vertical) {
    function vertex(origin, a, width) {
      const x = cos(a) * width, z = sin(a) * width;
      return [origin[0] + (vertical ? x : 0), origin[1] + (vertical ? 0 : x), origin[2] + z];
    }
    for (let n = 0; n < 7; n++) {
      const a = n * TAU / 7, b = (n + 1) * TAU / 7;
      const p = vertex(start, a, r), q = vertex(start, b, r), u = vertex(end, a, taper), v = vertex(end, b, taper);
      const bark = new THREE.Color([0x5f4833, 0x765d45, 0x4a3628, 0x524432][n % 4]);
      const heart = new THREE.Color(0xb68c5c);
      for (const t of [p, q, u, q, v, u]) point(t, bark);
      for (const t of [u, v, end]) point(t, heart);
      if (!vertical) for (const t of [q, p, start]) point(t, heart);
    }
  }
  limb([-.5,0,0], [.5,0,0], .056, .039, false);
  limb([-.25,0,0], [-.29,.13,.039], .022, .009, true);
  limb([.08,0,0], [.16,.093,-.12], .025, .012, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildLaurelUnderstory(group, ground) {
  let seed = 0xc8fd213;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const batches = Array.from({ length: 5 }, () => []);
  const root = new THREE.Group();
  root.name = 'laurel-understory';
  const anchor = new THREE.Object3D();
  // In the unrefined forest cells the terrain is two triangles per 4 m
  // square. Sample their actual diagonal so small rocks sit on the slope.
  function surface(x, z) {
    const a = 4 * Math.floor(x / 4), b = 4 * Math.floor(z / 4);
    const u = (x - a) / 4, v = (z - b) / 4;
    const left = ground(a, b + 4), right = ground(a + 4, b);
    return u + v <= 1
      ? ground(a, b) * (1 - u - v) + left * v + right * u
      : ground(a + 4, b + 4) * (u + v - 1) + left * (1 - u) + right * (1 - v);
  }
  function place(id, x, z, size, height, tint, yaw = random() * TAU) {
    if (!clear(x, z, (id === 4 ? .59 : .95) * size)) return;
    const y = surface(x, z);
    const grade = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
    if (grade > (id === 3 ? .84 : .45)) return;
    anchor.rotation.set(0, yaw, 0, 'YXZ');
    let base = y - .05;
    if (id === 4) {
      const dx = size * .46 * cos(yaw), dz = -size * .46 * sin(yaw);
      const left = surface(x - dx, z - dz), right = surface(x + dx, z + dz);
      if (Math.abs((left + right) / 2 - y) > .12 || grade > .22) return;
      base = (left + right) / 2 + .017 * size;
      anchor.rotation.z = Math.atan2(right - left, size * .92);
    } else if (id === 3) {
      anchor.rotation.x = (random() - .5) * .36;
      base = y - .12 * height;
    }
    anchor.position.set(x, base, z);
    anchor.scale.set(size, height, size * (id === 3 ? .56 + random() * .33 : 1));
    anchor.updateMatrix();
    batches[id].push([anchor.matrix.clone(), new THREE.Color(tint)]);
  }
  function patch(x, z, radius, maple, rocky) {
    const species = maple || random() < .34 ? 1 : 0;
    const n = 9 + Math.floor(radius * 1.5);
    for (let j = 0; j < n; j++) {
      const angle = random() * TAU, d = radius * random() ** .62;
      const px = x + cos(angle) * d, pz = z + sin(angle) * d * .58;
      const id = random() < .7 ? species : 1 - species;
      const h = (.65 + random() * .85) * (1.34 - .52 * d / radius) * (id === 1 ? .85 : 1);
      place(id, px, pz, h * (1.05 + random() * .55), h, [0xe8e4ac, 0xffebc7, 0xd3e6ad, 0xffdf9b][j % 4]);
    }
    if (rocky || random() < .44) {
      const k = rocky ? 7 : 3;
      for (let j = 0; j < k; j++) {
        const w = (.22 + random() ** 2 * 1.02) * (rocky ? 1.37 : 1);
        place(3, x + (random() - .5) * 7, z + (random() - .5) * 4, w, w * (.38 + .39 * random()), [0x817664,0x686958,0x77766d,0x65604f][j % 4]);
      }
    }
    if (random() < .23) {
      const size = 2.4 + random() * 2.7;
      place(4, x + 1.3, z - 1.5, size, size, 0xede1cb);
    }
  }
  // Scalloped margins bridge the sharp circular transition from grove to
  // field. Keep the large gaps between patches available to read manoeuvres.
  for (const f of forests) {
    for (let i = 0; i < 11; i++) {
      const a = TAU * (i + random()) / 11, r = f.radius * (.65 + .63 * random());
      const x = f.x + cos(a) * r, z = f.z + sin(a) * r;
      patch(x, z, 4 + random() * 6, f.foliage === 'maple', false);
      if (r > f.radius - 2.9) continue;
      for (let k = 0; k < 3; k++) {
        const h = 1.3 + random() * 2.15;
        place(2, x + random() * 4 - 2, z + random() * 4 - 2, h, h, 0xc9d491);
      }
    }
  }
  // Discontinuous boulder falls, tucked under the two outside canyon walls.
  for (const bank of [-1, 1]) {
    for (let x = -455; x < 453; x += 7 + random() * 21) {
      const toe = bank < 0 ? -254 : 244;
      patch(x, toe + (random() - .5) * 13, 5 + random() * 8, false, true);
      // Short, wind-pruned saplings below the rim. Leave gaps where
      // the rock face runs straight into a bypass or trail shoulder.
      if (sin(x * .069) > -.2) for (let j = 0; j < 4; j++) {
        const h = .95 + random() * 1.52;
        place(2, x + random() * 9 - 4.5, toe + bank * (random() * 6 - 1), h, h, 0xb5bca3);
      }
      for (let j = 0; j < 8; j++) {
        const h = 3.5 + random() * 7.5 + 1.3 * sin(x * .06);
        place(2, x + random() * 22 - 11, bank * (292 + random() * 18), h * (1 + .27 * sin(x * .14)), h, j % 2 ? 0xa8b1ac : 0x9ba9a2);
      }
    }
  }
  for (const [x,z] of [[-74,-124],[-51,-118],[-40,-103],[-25,-114],[8,-128],[32,-135],[95,-129],[128,-111],
    [99,76],[125,78],[156,93],[43,-227],[25,-241],[-11,-233],[-64,165],[-46,179],[-18,164],[16,151],[72,168]]) {
    patch(x, z, 9, false, true);
  }

  const leaves = new THREE.MeshLambertMaterial({ map: plantAtlas(random), alphaTest: .3, side: THREE.DoubleSide, vertexColors: true });
  const stone = new THREE.SphereGeometry(1, 7, 4);
  const pos = stone.attributes.position, colors = [];
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
    const f = 1 + .18 * sin(x * 12 + z * 3 + y * 5) + .09 * cos(z * 8 - y * 10);
    pos.setXYZ(j, x * f + .19 * y, Math.sign(y) * Math.abs(y) ** .65 * (.94 + .09 * sin(x * 8 + z * 5)), z * f);
    const tone = .21 + .59 * (y + 1) / 2 + .12 * sin(x * 32 + z * 13 + y * 54);
    colors.push(tone, tone, tone * .93);
  }
  stone.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  stone.computeVertexNormals();
  const solids = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const names = ['laurel', 'bracken', 'hemlock', 'talus', 'deadfall'];
  [sprig(0), sprig(1), sprig(2), stone, deadfall()].forEach((geometry, i) => {
    const batch = batches[i];
    const mesh = new THREE.InstancedMesh(geometry, i < 3 ? leaves : solids, batch.length);
    mesh.name = 'understory-' + names[i];
    mesh.receiveShadow = true;
    batch.forEach(([matrix, tint], j) => {
      mesh.setMatrixAt(j, matrix);
      mesh.setColorAt(j, tint);
    });
    root.add(mesh);
  });
  leaves.addEventListener('dispose', () => leaves.map.dispose());
  group.add(root);
}
