import { fuelPockets, fireHeat } from './fieldFires.js';
import * as THREE from 'three';
import { createRubbleMaterial } from './rubbleSurface.js';
import { acquireSharedFbmTexture, releaseSharedFbmTexture } from './combatVfx.js';

export const WRECK_STAGES = Object.freeze({
  FIRE: 'fire',
  SMOKE: 'smoke',
  HAZE: 'haze'
});

// UnrealBloomPass high-pass threshold is 1.85 (Rec.709 luminance).
// Smoke-flame peak luminance is ~2.21 * heat^2 and additive ember peak
// luminance is ~1.07 * glow; below these cutoffs zero pixels cross 1.85.
export const WRECK_BLOOM_HEAT_THRESHOLD = 0.70;
export const EMBER_BLOOM_GLOW_THRESHOLD = 0.78;

// The renderer passes the wreck itself as the output to avoid allocating a
// thermal sample every frame. Keep the curves continuous at both transitions.
export function getWreckThermalState(age, out = {}) {
  const t = Math.max(0, age || 0);
  if (t < 35) {
    out.stage = WRECK_STAGES.FIRE;
    out.emberHeat = .95 - .4 * (t / 35);
    out.opacity = .82 - .04 * (t / 35);
  } else if (t < 165) {
    const f = (t - 35) / 130;
    out.stage = WRECK_STAGES.SMOKE;
    out.emberHeat = .55 - .47 * f;
    out.opacity = .78 - .26 * f;
  } else {
    const seconds = t - 165;
    out.stage = WRECK_STAGES.HAZE;
    out.emberHeat = .08 * Math.exp(-seconds / 5);
    out.opacity = .1 + .32 * Math.exp(-seconds / 152) + .1 * Math.exp(-seconds / 6);
  }
  return out;
}

export function getWind(time, out = {}) {
  const angle = .34 + .18 * Math.sin(time * .057) + .09 * Math.sin(time * .137);
  out.speed = 2.2 + .52 * Math.sin(time * .19) + .24 * Math.cos(time * .43);
  out.x = Math.cos(angle) * out.speed;
  out.z = Math.sin(angle) * out.speed;
  return out;
}

// Shared by the renderer's terrain, water and transient blast shaders.
export const FBM_GLSL = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(17.3, 9.2);
      a *= 0.5;
    }
    return v;
  }
`;

const smokeVertex = `
  attribute vec4 aParams;
  attribute vec4 aColor;
  attribute float aGroundY;
  varying vec4 vParams;
  varying vec3 vColor;
  varying vec2 vP;
  varying float vWorldY;
  varying float vGroundY;
  varying float vSoftRange;
  void main() {
    vParams = aParams;
    vColor = aColor.rgb;
    float c = cos(aColor.w), s = sin(aColor.w);
    mat2 turn = mat2(c, s, -s, c);
    vP = uv * 2.0 - 1.0;
    vec2 sz = vec2(instanceMatrix[0].x, instanceMatrix[1].y);
    vec2 rotPos = turn * (position.xy * sz);
    vec3 worldCenter = instanceMatrix[3].xyz;
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 worldPos = worldCenter + camRight * rotPos.x + camUp * rotPos.y;
    vWorldY = worldPos.y;
    vGroundY = aGroundY;
    vSoftRange = clamp(sz.y * 0.24, 0.55, 3.2);
    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    mvPos.z += min(sz.x * 0.16, max(0.0, (-mvPos.z - 2.0) * 0.12));
    gl_Position = projectionMatrix * mvPos;
  }
`;

// 2-tap pre-baked 256x256 seamless FBM DataTexture + ground-height soft feathering (~5x cheaper than 8-octave FBM!)
const smokeFragment = `
  uniform sampler2D uFbmTex;
  varying vec4 vParams;
  varying vec3 vColor;
  varying vec2 vP;
  varying float vWorldY;
  varying float vGroundY;
  varying float vSoftRange;
  void main() {
    float r2 = dot(vP, vP);
    if (r2 > 1.0) discard;
    if (vWorldY < vGroundY - vSoftRange * 0.65) discard;
    float age = vParams.x;
    vec2 uvBase = vP * 0.5 + 0.5;
    vec2 drift = vec2(vParams.y * 0.11 + age * 0.18, vParams.y * 0.23 - age * 0.52);
    vec4 s1 = texture2D(uFbmTex, uvBase * 0.78 + drift);
    vec4 s2 = texture2D(uFbmTex, uvBase * 1.56 - drift * 0.64 + (s1.rg - 0.5) * 0.28);
    float n1 = s1.r;
    float n2 = s2.g * 0.68 + s2.b * 0.32;
    float n = n1 * 0.62 + n2 * 0.38;
    float edge = 1.0 - smoothstep(0.14, 0.95, sqrt(r2) + (0.50 - n) * 0.52);
    float hAbove = (vWorldY - vGroundY) + (n - 0.5) * vSoftRange * 0.50;
    float groundFeather = smoothstep(-vSoftRange * 0.30, vSoftRange * 0.90, hAbove);
    float fade = smoothstep(0.0, 0.055, age) * (1.0 - smoothstep(0.52, 1.0, age));
    float alpha = edge * groundFeather * fade * vParams.w;
    if (alpha < 0.004) discard;

    // Negative heat identifies a short tongue of fire in this same pool.
    // Thin, broken edges and a bright root stay visible from overhead.
    if (vParams.z < 0.0) {
      float taper = mix(0.62, 0.20, uvBase.y);
      float across = abs(vP.x + (n2 - .5)*.72) / taper;
      float body = 1.0 - smoothstep(.30, 1.08, across + .34*vP.y + .9*(.55-n));
      float power = clamp(-vParams.z * (body + .5*(n1-.52) - .4*vP.y), 0., 1.);
      vec3 flame = mix(vec3(1.8,.11,.008),vec3(3.7,1.05,.09),power);
      gl_FragColor = vec4(flame, body * fade * groundFeather * vParams.w * (1.0 - smoothstep(.42,.99,r2)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    vec3 normal = normalize(vec3(vP + vec2(n1 - 0.5, n2 - 0.5) * 1.05, sqrt(max(0.001, 1.0 - r2))));
    float sun = max(0.0, dot(normal, normalize(vec3(0.46, 0.75, 0.47))));
    vec3 sootCol = mix(vec3(0.022, 0.020, 0.022), vColor, smoothstep(0.08, 0.55, age));
    vec3 lit = sootCol * (0.34 + 0.96 * sun + 0.54 * n) + vec3(0.056, 0.052, 0.046) * sun * (0.28 + 0.72 * age);
    float heat = vParams.z * (1.0 - smoothstep(0.03, 0.30, age));
    float flameDist = length(vec2(vP.x * 1.28, vP.y + 0.36));
    float flameMask = max(0.0, 1.0 - flameDist * (1.05 + (1.0 - n1) * 0.38));
    // Carve dark turbulent soot licks through the fire core so cook-off flames read as burning oil.
    float sootLick = 1.0 - 0.68 * smoothstep(0.36, 0.78, n2) * smoothstep(0.15, 0.85, flameDist);
    float core = flameMask * sootLick;
    vec3 fireCol = mix(vec3(1.65, 0.28, 0.02), vec3(2.85, 0.96, 0.14), smoothstep(0.18, 0.78, core * (0.65 + n1 * 0.7)));
    lit += fireCol * heat * heat * core * (0.45 + n * 1.25);
    gl_FragColor = vec4(lit, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const scorchFragment = `
  uniform sampler2D uFbmTex;
  varying vec2 vP;
  void main() {
    vec2 uv = vP * 0.5 + 0.5;
    vec4 s = texture2D(uFbmTex, uv * 1.65);
    float ash = s.r * 0.65 + s.g * 0.35;
    float r = length(vP) + (ash - 0.5) * 0.34;
    float center = 1.0 - smoothstep(0.08, 0.52, r);
    float ring = 1.0 - smoothstep(0.0, 0.19, abs(r - 0.58));
    float alpha = (1.0 - smoothstep(0.30, 0.92, r)) * (0.58 + ash * 0.26 + ring * 0.32 + center * 0.18);
    vec3 col = mix(vec3(0.036, 0.028, 0.022), vec3(0.012, 0.010, 0.009), clamp(center * 0.85 + ring * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col * (0.55 + ash * 0.65), clamp(alpha, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const TAU = Math.PI * 2;
const brick = [0x383331, 0x774839, 0x8b8175, 0x584f47];
const concreteChips = [0x747069, 0x4a4947, 0x8b887f, 0x535252];
const wood = [0x33261d, 0x62472f, 0x826349];
const oil = [.026, .024, .026];
const ash = [.28, .255, .23];
const dust = [.39, .31, .225];
const spray = [.56, .66, .67];
const acrid = [.36, .36, .32];

// A stamp is one chipped fragment with a short tail of smaller splinters.
// The lowest vertices are buried. Bake shadows in the cracks and vary the
// exposed faces without submitting one draw call per chip.
function fragmentCluster(timber) {
  const positions = [], shades = [];
  function face(a,b,c,k) {
    for (const v of [a,b,c]) {
      positions.push(...v);
      const light = k * (v[1] < 0 ? .21 : .97);
      shades.push(light,light,light);
    }
  }
  function flake(x,z,w,d,h,angle) {
    const point = (a,y,b) => [x+a*w*Math.cos(angle)-b*d*Math.sin(angle),y*h,
      z+a*w*Math.sin(angle)+b*d*Math.cos(angle)];
    const ring = [point(-1,.36,-.75),point(-.27,.91,-1),point(.94,.62,-.84),
      point(.6,.33,.67),point(-.41,.49,1),point(-.92,.18,.73)];
    const peak = point(.15,1,.08);
    for (let i=0;i<ring.length;i++) {
      const a=ring[i],b=ring[(i+1)%ring.length],l=[a[0],-h*.68,a[2]],r=[b[0],-h*.68,b[2]];
      face(a,peak,b,i%3===0?1.3:1);
      face(a,b,r,.77); face(a,r,l,.72);
    }
  }
  if (timber) {
    flake(0,0,.57,.068,.09,0);
    flake(.41,.03,.24,.025,.052,.31);
  } else {
    flake(0,0,.21,.13,.145,.14);
    flake(-.13,-.12,.08,.095,.083,.57);
    flake(.12,.16,.097,.055,.069,-.75);
    flake(.29,.24,.044,.042,.054,.33);
    flake(-.23,.15,.05,.039,.048,.68);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
  geometry.computeVertexNormals();
  return geometry;
}

function instances(parent, name, geometry, material, capacity, colored = false) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (colored) {
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
  parent.add(mesh);
  return mesh;
}

// Static scars overwrite the oldest slot. Moving particles stay tightly packed
// by swapping the last live record into any expired slot.
function stamp(mesh) {
  const i = mesh.userData.head || 0;
  mesh.userData.head = (i + 1) % mesh.instanceMatrix.count;
  mesh.count = Math.min(mesh.count + 1, mesh.instanceMatrix.count);
  return i;
}

class ParticlePool {
  constructor(mesh) {
    this.mesh = mesh;
    this.slots = Array.from({ length: mesh.instanceMatrix.count }, () => ({
      x: 0, y: 0, z: 0, groundY: 0, born: 0, age: 0, life: 0, size: 0, seed: 0,
      color: null, opacity: 0, heat: 0, rise: 0, vx: 0, vz: 0, spin: 0, angle: 0
    }));
    this.count = this.head = 0;
  }

  take() {
    if (this.count < this.slots.length) return this.slots[this.count++];
    const slot = this.slots[this.head];
    this.head = (this.head + 1) % this.slots.length;
    return slot;
  }

  expire(i) {
    const old = this.slots[i];
    this.slots[i] = this.slots[--this.count];
    this.slots[this.count] = old;
  }

  upload() {
    this.mesh.count = this.count;
    if (this.count) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class BattlefieldAtmosphere {
  constructor(vfxGroup, destructibleGroup, scene, { getSurfaceY = () => 0, fbmTexture = null } = {}) {
    this.getSurfaceY = getSurfaceY;
    this.simTime = 0;
    this.wind = getWind(0);
    this._fbmTexture = fbmTexture || acquireSharedFbmTexture(256);
    this._ownsSharedFbm = !fbmTexture;
    this._matrix = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._scale = new THREE.Vector3();
    this._rotation = new THREE.Quaternion();
    this._yawQuat = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);
    this._normal = new THREE.Vector3(0, 1, 0);
    this._euler = new THREE.Euler();
    this._color = new THREE.Color();
    this.wrecks = new Map();
    this.ruins = new Map();
    // Indexed traversal avoids Map iterator allocations in the hot loop.
    this._wreckList = [];
    this._ruinList = [];

    const plane = new THREE.PlaneGeometry(1, 1);
    this._params = new THREE.InstancedBufferAttribute(new Float32Array(280 * 4), 4);
    this._colors = new THREE.InstancedBufferAttribute(new Float32Array(280 * 4), 4);
    this._groundY = new THREE.InstancedBufferAttribute(new Float32Array(280), 1);
    plane.setAttribute('aParams', this._params.setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('aColor', this._colors.setUsage(THREE.DynamicDrawUsage));
    plane.setAttribute('aGroundY', this._groundY.setUsage(THREE.DynamicDrawUsage));
    this.smoke = new ParticlePool(instances(vfxGroup, 'Drifting smoke and dust', plane,
      new THREE.ShaderMaterial({
        uniforms: { uFbmTex: { value: this._fbmTexture } },
        vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false
      }), 280));
    this.smoke.mesh.renderOrder = 3;
    this.embers = new ParticlePool(instances(vfxGroup, 'Cook-off sparks',
      new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }), 180, true));
    this.embers.mesh.renderOrder = 4;
    this.scorches = instances(destructibleGroup, 'Soot rings',
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        uniforms: { uFbmTex: { value: this._fbmTexture } },
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        vertexShader: `
          varying vec2 vP;
          void main() {
            vP = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: scorchFragment
      }), 96);
    this._ruinMarks = new Uint8Array(this.scorches.instanceMatrix.count);
    this.masonry = instances(destructibleGroup, 'Broken masonry',
      fragmentCluster(false), createRubbleMaterial(), 260, true);
    this.timber = instances(destructibleGroup, 'Splintered timber',
      fragmentCluster(true), createRubbleMaterial(), 140, true);
    this._meshes = [this.smoke.mesh, this.embers.mesh, this.scorches, this.masonry, this.timber];

    this.lights = Array.from({ length: 3 }, () => {
      const light = new THREE.PointLight(0xff6b1c, 0, 34, 1.55);
      scene.add(light);
      return light;
    });
    this._scores = new Float64Array(3);
    this._sources = [null, null, null];
  }

  getWind(time = this.simTime) {
    return getWind(time);
  }

  registerWreck(id, pos, opts = {}) {
    if (this.wrecks.has(id)) return this.wrecks.get(id);
    const age = opts.age ?? 0;
    const wreck = getWreckThermalState(age, {
      id, x: pos.x, y: pos.y ?? this.getSurfaceY(pos.x, pos.z), z: pos.z,
      radius: opts.radius ?? (opts.isHeavy ? 3.2 : 2.4), intensity: opts.isHeavy ? 1.15 : .9,
      seed: Math.random() * TAU, age, puffTimer: 0, sparkTimer: 0
    });
    this.wrecks.set(id, wreck);
    this._wreckList.push(wreck);
    this._scorch(wreck.x, wreck.z, wreck.radius * 1.8);
    return wreck;
  }

  registerRuinedBuilding(id, pos, w = 10, d = 10, age = null) {
    if (this.ruins.has(id)) return this.ruins.get(id);
    const ruin = {
      id, x: pos.x, y: pos.y ?? this.getSurfaceY(pos.x, pos.z), z: pos.z,
      w, d, age: age ?? 0, puffTimer: 0, sparkTimer: 0,
      pockets: fuelPockets(pos, w, d, age), cold: age >= 130 || (age == null && !!pos.kind)
    };
    for (const p of ruin.pockets) p.y = this.getSurfaceY(p.x,p.z) + .48;
    this.ruins.set(id, ruin);
    this._ruinList.push(ruin);
    this._rubbleScars(pos.x, pos.z, w, d, pos.concrete);
    return ruin;
  }

  _rubbleScars(x, z, w, d, concrete) {
    // A collapse event and its state snapshot can arrive in either order.
    // Use the bounded decal pool itself to recognize an existing foundation.
    const transforms = this.scorches.instanceMatrix.array;
    for (let i = 0; i < this.scorches.count; i++) {
      if (this._ruinMarks[i] && Math.abs(transforms[i * 16 + 12] - x) < .1 &&
          Math.abs(transforms[i * 16 + 14] - z) < .1) return;
    }
    this._scorch(x, z, Math.max(w, d) * .83, true);
    this._scatter(x, z, w * .83, d * .83, 18, 9, concrete);
  }

  _scorch(x, z, radius, ruin = false) {
    const mesh = this.scorches;
    const h = Math.max(1.0, radius * .35);
    const yC = this.getSurfaceY(x, z);
    const yL = this.getSurfaceY(x - h, z);
    const yR = this.getSurfaceY(x + h, z);
    const yB = this.getSurfaceY(x, z - h);
    const yF = this.getSurfaceY(x, z + h);
    this._normal.set((yL - yR) / (2 * h), 1, (yB - yF) / (2 * h)).normalize();
    this._rotation.setFromUnitVectors(this._up, this._normal);
    this._yawQuat.setFromAxisAngle(this._normal, Math.random() * TAU);
    this._rotation.premultiply(this._yawQuat);
    this._pos.set(x, yC, z).addScaledVector(this._normal, .065);
    this._scale.set(radius * 2, 1, radius * 1.74);
    this._matrix.compose(this._pos, this._rotation, this._scale);
    const slot = stamp(mesh);
    this._ruinMarks[slot] = ruin;
    mesh.setMatrixAt(slot, this._matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  _scatter(x, z, rx, rz, chunks, planks, concrete = false) {
    for (let i = 0; i < chunks + planks; i++) {
      const isWood = i >= chunks;
      const mesh = isWood ? this.timber : this.masonry;
      const palette = concrete ? concreteChips : isWood ? wood : brick;
      const a = TAU * Math.random();
      const r = .53 + Math.random() * .65;
      const px = x + rx * Math.cos(a) * r, pz = z + rz * Math.sin(a) * r;
      const size = .42 + Math.random() ** 1.6 * 1.03;
      this._pos.set(px, this.getSurfaceY(px, pz) + .015 * size, pz);
      this._euler.set((Math.random() - .5) * .16, Math.random() * TAU, (Math.random() - .5) * (isWood ? .06 : .18), 'YXZ');
      this._rotation.setFromEuler(this._euler);
      this._scale.set(size, size * (.46 + Math.random() * .54), size * (.78 + Math.random()));
      const slot = stamp(mesh);
      mesh.setMatrixAt(slot, this._matrix.compose(this._pos, this._rotation, this._scale));
      mesh.setColorAt(slot, this._color.setHex(palette[Math.floor(Math.random() * palette.length)]));
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }

  // These short-lived impacts share the wreck particle buffers. No per-round
  // material, draw call or persistent debris on the river surface.
  recordStrike(x, z, terrain, heavy = false) {
    const water = terrain === 'water' || terrain === 'ford';
    const hard = terrain === 'bridge' || terrain === 'asphalt' || terrain === 'cobble';
    const floor = this.getSurfaceY(x, z);
    const y = water ? Math.max(0, floor) : floor;
    this._puff(x, y + .14, z, heavy ? 1.32 : .76, water ? .48 : .74,
      water ? spray : hard ? ash : dust, water ? .84 : .65, 0, water ? 3.2 : 1.35, .35);
    if (heavy || water) this._puff(x, y + .08, z, .62, .32, water ? spray : dust, .67, 0, 2.7, 1.72);
  }

  recordHullHit(x, y, z, heavy) {
    this._puff(x, y + 1.5, z, heavy ? 1.8 : .86, heavy ? 1.8 : .85, acrid, .7, .18, 1.7, .42);
    for (let i = 0; i < (heavy ? 11 : 4); i++) {
      const p = this.embers.take();
      p.x = x;
      p.y = y + 1.42;
      p.z = z;
      p.born = this.simTime;
      p.age = 0;
      p.life = .21 + Math.random() * .28;
      p.angle = Math.random() * TAU;
      p.rise = 1 + Math.random() * 5;
      p.speed = 3 + Math.random() * 7;
      p.size = .065 + Math.random() * .055;
      p.heat = 2.4;
    }
  }

  recordWallDamage({ x, y, z, width, depth, stage }, concrete) {
    // Plaster vents out of the footprint. Leave the centre readable while
    // the player checks whether the occupants are pinned or withdrawing.
    const count = stage * 3;
    for (let i = 0; i < count; i++) {
      const angle = (i + .5) * TAU / count;
      this._puff(x + .48 * width * Math.cos(angle), y + 1.3, z + .48 * depth * Math.sin(angle),
        1.2 + stage * .4, 1.7 + stage * .52, ash, .68, 0, .82, .62);
    }
    if (stage >= 2) this._scatter(x, z, width * .58, depth * .58, stage * 3, stage, concrete);
  }

  recordImpact(x, z, scale = 1, opts = {}) {
    if (opts.isEra) return this.recordEraBlast(x, z, opts.y);
    if (opts.isBuildingCollapse) return this.recordBuildingCollapse(x, z, opts.width ?? scale * 6, opts.depth ?? scale * 6, opts);
    const s = Math.min(2.2, Math.max(.55, scale));
    const y = opts.y ?? this.getSurfaceY(x, z);
    // Shell holes supply their own persistent soot and ejecta. A generic
    // scorch would dwarf a mortar crater or leave one floating over water.
    if (!opts.shell) {
      this._scorch(x, z, 5.2 * s);
      this._scatter(x, z, 4.8 * s, 4.8 * s, 6, 2);
    }
    for (let i = 0; i < 6; i++) {
      this._puff(x, y + .45, z, 2.2 * s, 9 + Math.random() * 8, i < 4 ? dust : ash,
        .48, .12, i < 4 ? .48 : 1.32, 2.4 * s);
    }
  }

  recordEraBlast(x, z, y = this.getSurfaceY(x, z)) {
    this._scorch(x, z, 2.8);
    for (let i = 0; i < 4; i++) this._puff(x, y + .6, z, 1.6, 6 + Math.random() * 5, acrid, .58, .25, .85, 1.3);
  }

  recordBuildingCollapse(x, z, w = 10, d = 10, opts = {}) {
    const y = opts.y ?? this.getSurfaceY(x, z);
    const radius = Math.min(8, Math.sqrt(w * d) * .45);
    this._rubbleScars(x, z, w, d, opts.concrete);
    for (let i = 0; i < 12; i++) {
      this._puff(x + (Math.random() - .5) * w, y + .7, z + (Math.random() - .5) * d,
        radius * .61, 3.4 + Math.random() * 3.2, dust, .46, .05, .53, radius * .52);
    }
  }

  engineSmoke(p) {
    this._puff(p.x,p.y+.24,p.z,.8,3.6,oil,.48,0,1.28,.19);
  }

  _puff(x, y, z, size, life, color, opacity, heat, rise, spread) {
    const p = this.smoke.take();
    p.x = x;
    p.y = y;
    p.z = z;
    p.groundY = this.getSurfaceY(x, z);
    p.born = this.simTime;
    p.age = 0;
    p.life = life;
    p.size = size * (.86 + Math.random() * .38);
    p.seed = Math.random() * 79;
    p.color = color;
    p.opacity = opacity;
    p.heat = heat;
    p.rise = rise * (.86 + Math.random() * .28);
    p.vx = Math.sin(p.seed) * spread;
    p.vz = Math.cos(p.seed) * spread;
    p.spin = (Math.random() - .5) * .26;
  }

  _spark(source, radius, heat) {
    const p = this.embers.take();
    p.speed = 0;
    p.angle = Math.random() * TAU;
    p.x = source.x + Math.cos(p.angle) * radius * Math.random();
    p.z = source.z + Math.sin(p.angle) * radius * Math.random();
    p.y = source.y + 1.1;
    p.born = this.simTime;
    p.age = 0;
    p.life = 1.75 + Math.random() * 2.8;
    p.rise = 3.0 + Math.random() * 2.8;
    p.size = .034 + Math.random() * .052;
    p.heat = heat;
  }

  _lightCandidate(w,heat,focus) {
    const dist2 = (w.x - (focus?.x ?? 0)) ** 2 + (w.z - (focus?.z ?? 0)) ** 2;
    if (dist2 > 180 * 180) return;
    const score = heat / (1 + dist2 / 3600);
    // Three-place insertion avoids sorting or allocating a candidate list.
    let slot = 3;
    while (slot > 0 && score > this._scores[slot - 1]) slot--;
    if (slot === 3) return;
    for (let j = 2; j > slot; j--) {
      this._sources[j] = this._sources[j - 1];
      this._scores[j] = this._scores[j - 1];
    }
    this._sources[slot] = w;
    this._scores[slot] = score;
  }

  _burnDebris(b,focus) {
    const distance = (b.x-(focus?.x ?? 0))**2 + (b.z-(focus?.z ?? 0))**2;
    // Reserve the shared impact pool for close action on busy maps.
    const distant = distance > 170**2;
    for (const p of b.pockets) {
      const age = b.age;
      if (age < p.start || age > p.end + 38) continue;
      const heat = p.emberHeat = fireHeat(p,age);
      if (age >= p.nextSmoke) {
        p.nextSmoke = age + (distant ? 2.4 : .49 + .65*(1-heat));
        const tail = Math.min(1,(p.end+38-age)/38);
        this._puff(p.x,p.y+1.2,p.z,1.85*p.scale,7.4,oil,(.29+.27*heat)*tail,
          .35*heat,1.4+heat,.23);
      }
      if (heat < .08 || distant) continue;
      this._lightCandidate(p,heat,focus);
      if (age >= p.nextFlame) {
        p.nextFlame = age + .083;
        const offset = Math.sin(age*9+p.seed)*.43;
        this._puff(p.x+offset,p.y+.29,p.z+Math.cos(age*11)*.37,
          (1.2+heat)*p.scale,.44,oil,.89*heat,-heat,2.3*heat,.38);
      }
      if (age >= p.nextSpark) {
        p.nextSpark = age + .17 + .26*(1-heat);
        this._spark(p,.61,.95*heat);
      }
    }
  }

  _updateSources(dt, focus) {
    this._scores.fill(0);
    this._sources.fill(null);
    for (let i = 0; i < this._wreckList.length; i++) {
      const w = this._wreckList[i];
      w.age += dt;
      getWreckThermalState(w.age, w);
      const haze = w.stage === WRECK_STAGES.HAZE;
      const heat = w.emberHeat * w.intensity;
      w.puffTimer -= dt;
      if (w.puffTimer <= 0) {
        w.puffTimer = (haze ? 1.7 : .39) * (.82 + Math.random() * .36);
        this._puff(w.x, w.y + 1.65, w.z, w.radius * 1.48, haze ? 13 : 10.5,
          haze ? ash : oil, w.opacity * w.intensity, heat, haze ? .68 : 2.75, .48);
      }
      if (haze) continue;
      w.sparkTimer -= dt;
      if (w.sparkTimer <= 0) {
        w.sparkTimer = (.065 + Math.random() * .065) / (heat * heat);
        this._spark(w, w.radius * .46, heat);
      }

      this._lightCandidate(w,heat,focus);
    }

    for (let i = 0; i < this._ruinList.length; i++) {
      const b = this._ruinList[i];
      b.age += dt;
      if (b.cold) continue;
      if (b.pockets.length) {
        this._burnDebris(b,focus);
        continue;
      }
      b.puffTimer -= dt;
      if (b.puffTimer <= 0) {
        b.puffTimer = 1.3 + Math.random() * 1.8;
        this._puff(b.x + (Math.random() - .5) * b.w, b.y + .95, b.z + (Math.random() - .5) * b.d,
          2.6, 11, Math.random() < .28 ? oil : dust, .14 + .19 * Math.exp(-b.age / 48), 0, .55, .21);
      }
      b.sparkTimer -= dt;
      if (b.age < 24 && b.sparkTimer <= 0) {
        b.sparkTimer = .38 + Math.random() * .53;
        this._spark(b, Math.min(b.w, b.d) * .43, .54 * (1 - b.age / 24));
      }
    }

    for (let i = 0; i < this.lights.length; i++) {
      const light = this.lights[i], w = this._sources[i];
      if (!w) {
        light.intensity = 0;
        continue;
      }
      const t = this.simTime, seed = w.seed;
      const flicker = .93 + .14 * Math.sin(t * 17 + seed) + .1 * Math.sin(t * 31 + seed * 3)
        + .22 * Math.sin(t * 3.7 + seed) ** 8;
      light.position.set(w.x, w.y + 2.35, w.z);
      light.intensity = 88 * (w.emberHeat * w.intensity) ** 2 * flicker;
    }
  }

  update(dt, cameraFocus) {
    if (!dt || dt <= 0 || !Number.isFinite(dt)) return;
    this.simTime += dt;
    const wind = getWind(this.simTime, this.wind);
    this._updateSources(dt, cameraFocus);
    const smoke = this.smoke, embers = this.embers;
    for (let i = 0; i < smoke.count;) {
      const p = smoke.slots[i];
      // Bursts recorded between frames age by dt. A source that just emitted
      // at this simulation instant must survive even a multi-minute time step.
      p.age = this.simTime - p.born;
      if (p.age >= p.life) {
        smoke.expire(i);
        continue;
      }
      const f = p.age / p.life;
      const drift = .23 + .8 * f, kick = Math.exp(-p.age * .72);
      const step = Math.min(dt, p.age);
      p.x += (wind.x * drift + p.vx * kick) * step;
      p.z += (wind.z * drift + p.vz * kick) * step;
      p.y += p.rise * (1 - .48 * f) * step;
      const size = p.size * (p.heat < 0 ? 1.18 - .64*f : 1 + 3.2 * f);
      this._matrix.makeScale(size, size * 1.14, 1).setPosition(p.x, p.y, p.z);
      smoke.mesh.setMatrixAt(i, this._matrix);
      this._params.setXYZW(i, f, p.seed, p.heat, p.opacity);
      this._colors.setXYZW(i, p.color[0], p.color[1], p.color[2], Math.sin(p.seed) * .54 + p.spin * p.age);
      this._groundY.setX(i, p.groundY);
      i++;
    }
    smoke.upload();
    if (smoke.count) this._params.needsUpdate = this._colors.needsUpdate = this._groundY.needsUpdate = true;

    for (let i = 0; i < embers.count;) {
      const p = embers.slots[i];
      p.age = this.simTime - p.born;
      if (p.age >= p.life) {
        embers.expire(i);
        continue;
      }
      const f = p.age / p.life;
      const step = Math.min(dt, p.age);
      if (p.speed) {
        p.x += step * Math.sin(p.angle) * p.speed;
        p.z += step * Math.cos(p.angle) * p.speed;
        p.y += step * (p.rise - 9.81 * (p.age - step / 2));
      } else {
        p.angle += step * 4.5;
        p.x += step * (wind.x * .66 + Math.sin(p.angle) * 1.6);
        p.z += step * (wind.z * .66 + Math.cos(p.angle) * 1.6);
        p.y += step * p.rise * (1 - f * .57);
      }
      const size = p.size * (1 - f * f);
      this._matrix.makeScale(size, size * 2.35, size).setPosition(p.x, p.y, p.z);
      embers.mesh.setMatrixAt(i, this._matrix);
      const glow = p.heat * (1 - f);
      const pulse = Math.sin(p.angle);
      embers.mesh.setColorAt(i, this._color.setRGB(
        (1.85 + .55 * pulse) * glow,
        (.56 + .22 * pulse) * glow * (1 - .65 * f),
        .03 * glow
      ));
      i++;
    }
    embers.upload();
    if (embers.count) embers.mesh.instanceColor.needsUpdate = true;
  }

  hasActiveBloom() {
    for (let i = 0; i < this._wreckList.length; i++) {
      const w = this._wreckList[i];
      if (w.stage === WRECK_STAGES.FIRE && w.emberHeat * w.intensity > WRECK_BLOOM_HEAT_THRESHOLD) {
        return true;
      }
    }
    const slots = this.embers.slots;
    for (let i = 0; i < this.embers.count; i++) {
      const p = slots[i];
      if (p.life <= 0) continue;
      const age = Math.max(0, this.simTime - p.born);
      if (age >= p.life) continue;
      if (p.heat * (1 - age / p.life) > EMBER_BLOOM_GLOW_THRESHOLD) return true;
    }
    return false;
  }

  hasActiveFire() {
    return this.hasActiveBloom();
  }

  getNearestBurningWreck(x, z, maxDist = 140) {
    let nearest = null, best = maxDist * maxDist;
    for (let i = 0; i < this._wreckList.length; i++) {
      const w = this._wreckList[i];
      if (w.stage === WRECK_STAGES.HAZE) continue;
      const dist2 = (x - w.x) ** 2 + (z - w.z) ** 2;
      if (dist2 <= best) {
        nearest = w;
        best = dist2;
      }
    }
    return nearest;
  }

  getStats() {
    return {
      simTime: this.simTime, wrecks: this.wrecks.size, ruins: this.ruins.size,
      smoke: this.smoke.count, embers: this.embers.count, scorches: this.scorches.count,
      masonry: this.masonry.count, timber: this.timber.count,
      lights: this.lights.filter(light => light.intensity > 0).length
    };
  }

  clear() {
    this.simTime = 0;
    getWind(0, this.wind);
    this.wrecks.clear();
    this.ruins.clear();
    this._wreckList.length = this._ruinList.length = 0;
    this.smoke.head = this.smoke.count = this.embers.head = this.embers.count = 0;
    this._sources.fill(null);
    this._scores.fill(0);
    this._ruinMarks.fill(0);
    for (const mesh of this._meshes) mesh.count = mesh.userData.head = 0;
    for (const light of this.lights) light.intensity = 0;
  }

  dispose() {
    this.clear();
    for (const mesh of this._meshes) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const light of this.lights) {
      light.removeFromParent();
      light.dispose();
    }
    if (this._ownsSharedFbm && this._fbmTexture) {
      releaseSharedFbmTexture(this._fbmTexture);
    }
    this._fbmTexture = null;
  }
}
