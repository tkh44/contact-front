// Battlefield-only 3D assets. Seeded placement keeps the two sides' scenery identical.
import * as THREE from 'three';
import { finishEquipment } from './equipmentFinish.js';
import { scopedBarrel } from './scoutModels.js';
import { sensorParts, chassisParts, bustleParts } from './vehicleKits.js';
import { depots } from './scenerySites.js';
import { buildPaddocks } from './fenceModels.js';
import { orchardRows } from './farmland.js';
import { clearPlantingSite, hedgeAt, hedgePlants } from './hedges.js';
import { nearEarthwork } from './earthworks.js';
import { mapId, isOrchard, isAxle, isLaurelGate } from './scenario.js';
import { INITIAL_FORESTS, INITIAL_PROPS, ROAD_SEGMENTS, getGroundElevationAt as ground,
  getRiverZCenter, getRiverHalfWidth, getTerrainTypeAt } from './mapData.js';

const siversk = mapId === 'siversk';
const plantingMargin = 2.75;
const TAU = Math.PI * 2;
const { sin, cos } = Math;
function randomStream(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Eight poses, shared by all marching riflemen. Uses smooth hip-hinge + knee-hinge
// articulation with a continuous cross-midline groin blend so continuous sculpted
// meshes march naturally with zero groin tearing (< 1.40x max edge stretch).
export function prepareMarch(mesh) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [];
  const smooth = THREE.MathUtils.smoothstep;
  const lerp = THREE.MathUtils.lerp;

  // Compute rigid hip+knee hinged leg displacement for a given leg phase.
  function legHingeDelta(y, z, phase) {
    const swing = sin(phase); // + forward, - back
    const lift = Math.max(0, cos(phase - 0.55));
    // Hip pitch rotates leg forward/back around hipY=0.86
    const hipY = 0.86;
    const thighAng = 0.21 * swing; // ~12 deg each way (natural tactical patrol stride)
    const kneeBend = 0.28 * lift;  // bends shin backward as leg lifts
    // Smooth blend from hips (y=0.86) down through thigh and shin
    const thighW = 1 - smooth(y, 0.44, 0.86);
    const shinW = 1 - smooth(y, 0.18, 0.50);

    // Rotate around hip pivot (0, hipY, 0) in YZ plane
    const ry = y - hipY;
    const rz = z;
    const ang1 = thighAng * thighW;
    const c1 = cos(ang1), s1 = sin(ang1);
    const y1 = hipY + ry * c1 - rz * s1;
    const z1 = ry * s1 + rz * c1;

    // Bend shin backward around knee pivot (0, kneeY, kneeZ)
    const kneeY = hipY + (0.49 - hipY) * c1;
    const kneeZ = (0.49 - hipY) * s1;
    const ky = y1 - kneeY;
    const kz = z1 - kneeZ;
    const ang2 = -kneeBend * shinW;
    const c2 = cos(ang2), s2 = sin(ang2);
    const y2 = kneeY + ky * c2 - kz * s2 + 0.036 * lift * thighW;
    const z2 = kneeZ + ky * s2 + kz * c2;

    return [y2 - y, z2 - z];
  }

  for (let frame = 0; frame < 8; frame++) {
    const deltas = new Float32Array(pos.count * 3);
    const basePhase = frame * TAU / 8;
    const phaseL = basePhase;
    const phaseR = (basePhase + Math.PI) % TAU;
    const hipBob = 0.018 * Math.abs(sin(basePhase));
    const pelvisDy = hipBob - 0.024;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const [dyL, dzL] = legHingeDelta(y, z, phaseL);
      const [dyR, dzR] = legHingeDelta(y, z, phaseR);

      // Continuous cross-midline blend + groin attenuation (above y=0.42, fade near x=0)
      const sideBlend = smooth(x, -0.14, 0.14);
      const lateralClear = smooth(Math.abs(x), 0.02, 0.14);
      const upperThigh = smooth(y, 0.42, 0.78);
      const legMask = lerp(1, lateralClear, upperThigh) * (1 - smooth(y, 0.52, 0.88));

      const legDy = lerp(dyR, dyL, sideBlend);
      const legDz = lerp(dzR, dzL, sideBlend);
      const torsoLeanZ = Math.max(0, y - 0.90) * 0.075;

      deltas[3 * i + 1] = lerp(pelvisDy, legDy, legMask);
      deltas[3 * i + 2] = legDz * legMask + torsoLeanZ;
    }
    geo.morphAttributes.position.push(new THREE.BufferAttribute(deltas, 3));
  }
  // Two additional low-ready poses share the standing mesh. The arms
  // pivot about the shoulder, the weight shifts over one leg and the head
  // turns independently. Boot positions stay planted.
  for (const side of [-1,1]) {
    const deltas = new Float32Array(pos.count*3);
    for (let i=0; i<pos.count; i++) {
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      const upper=smooth(y,.15,1.14);
      // Folded optical pods extend farther forward than the face. Keep
      // everything above the rifle sight rigid with the helmet as it turns.
      const crown=smooth(y,1.63,1.685);
      const head=smooth(y,1.50,1.63)*(1-(1-crown)*smooth(z,.24,.31));
      const angle=.32*head*side;
      const level=smooth(z,.105,.31)*smooth(y,1.09,1.25);
      const pitch=.265*level*(1-crown);
      const px=x+.045, py=y-1.46, pz=z-.115;
      deltas[i*3]=side*.047*upper+px*(cos(angle)-1)+pz*sin(angle);
      deltas[i*3+1]=-.029*upper+py*(cos(pitch)-1)-pz*sin(pitch);
      deltas[i*3+2]=pz*(cos(angle)-1)-px*sin(angle)+py*sin(pitch)+pz*(cos(pitch)-1);
    }
    geo.morphAttributes.position.push(new THREE.BufferAttribute(deltas,3));
  }
  mesh.updateMorphTargets();
}

// The prone field kit lies along +Z. Smoothly abducts/rotates one leg outward
// around the hip socket while the opposite arm reaches forward, using a
// continuous cross-midline blend so zero groin or shoulder edges tear.
export function prepareCrawl(mesh) {
  const geo = mesh.geometry, p = geo.attributes.position;
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [];
  const ease = THREE.MathUtils.smoothstep;
  const lerp = THREE.MathUtils.lerp;

  function crawlSide(sideSign, angle, x, z) {
    const phase = angle + (sideSign < 0 ? Math.PI : 0);
    const tuck = .5 - .5 * cos(phase);
    const lift = Math.max(0, sin(phase));
    // Smooth leg mask ramping across the full pelvis-to-mid-thigh zone (0.52m span)
    const leg = 1 - ease(z, -.70, -.12);
    const foot = 1 - ease(z, -1.06, -.62);
    // Rigid rotation around hip socket (sideSign * 0.11, -0.18) in XZ plane
    const hx = sideSign * 0.11, hz = -0.18;
    const rx = x - hx, rz = z - hz;
    const rotAng = sideSign * 0.42 * tuck * leg;
    const ca = cos(rotAng), sa = sin(rotAng);
    // Rotate (rx, rz) outward: +X leg swings toward +X, +Z when rotAng > 0
    const rotDx = (rx * ca - rz * sa) - rx;
    const rotDz = (rx * sa + rz * ca) - rz;
    // Gentle arm reach with wide smooth transition (avoids shoulder shear)
    const arm = ease(z, .04, .54) * (1 - ease(z, .68, 1.05)) * ease(Math.abs(x), .03, .28);
    const dx = rotDx + sideSign * (arm * .030 * (1 - tuck));
    const dy = leg * (.020 * tuck + .038 * lift * foot) + arm * .022 * Math.max(0, -sin(phase));
    const dz = rotDz + arm * .050 * cos(phase);
    return [dx, dy, dz];
  }

  for (let f = 0; f < 8; f++) {
    const d = new Float32Array(p.count * 3);
    const angle = f * TAU / 8;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const sideBlend = ease(x, -.14, .14);
      const [dxR, dyR, dzR] = crawlSide(-1, angle, x, z);
      const [dxL, dyL, dzL] = crawlSide(1, angle, x, z);
      const upper = ease(z, -.42, .12);
      const sway = .030 * sin(angle) * upper;
      d[i * 3] = sway + lerp(dxR, dxL, sideBlend);
      d[i * 3 + 1] = lerp(dyR, dyL, sideBlend) + upper * .020 * sin(angle) ** 2;
      d[i * 3 + 2] = lerp(dzR, dzL, sideBlend);
    }
    geo.morphAttributes.position.push(new THREE.BufferAttribute(d, 3));
  }
  mesh.updateMorphTargets();
}

export function setStride(mesh, phase, strength) {
  const weights = mesh.morphTargetInfluences;
  if (!weights?.length) return;
  weights.fill(0);
  if (strength < .001) return;
  const i = Math.floor(phase);
  weights[i % 8] = (1 - (phase - i)) * strength;
  weights[(i + 1) % 8] = (phase - i) * strength;
}

// Watch different sectors instead of turning a whole section in unison.
// Aiming and movement always take precedence over these cosmetic offsets.
export function watchSector(mesh, motion, i, clock, active) {
  const weights=mesh.morphTargetInfluences;
  if (!active || !weights || weights.length < 10) return 0;
  const phase=i*2.39996+motion.seed;
  const side=sin(phase)>0 ? 1 : -1;
  const pace=.52+.18*cos(phase);
  const sweep=sin(clock*pace+phase);
  const ready=(.51+.31*cos(phase*3.1)+.10*sweep);
  weights[side<0 ? 8 : 9]=ready;
  const kit=mesh.children[0];
  if (kit) {
    kit.position.set(side*.047*ready,-.029*ready,0);
    if (kit.name==='kit_mg') {
      kit.rotation.x=.265*ready;
      kit.position.y+=1.46*(1-cos(kit.rotation.x))+.115*sin(kit.rotation.x);
      kit.position.z+=.115*(1-cos(kit.rotation.x))-1.46*sin(kit.rotation.x);
    }
  }
  return .46*sin(phase)+.16*sweep;
}

// A small mesh builder for painted branch sprays and tapered woody stems.
export class BranchMesh {
  positions = [];
  colors = [];
  uv = [];
  indices = [];

  point(x, y, z, color, u = 0, v = 0) {
    this.positions.push(x, y, z);
    this.colors.push(color.r, color.g, color.b);
    this.uv.push(u, v);
  }

  stem(a, b, radius, tip, color, count = 5) {
    const axis = b.clone().sub(a).normalize();
    const right = new THREE.Vector3(1, 0, 0).cross(axis).normalize();
    const up = axis.clone().cross(right);
    const start = this.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const angle = i * TAU / count;
      const dir = right.clone().multiplyScalar(cos(angle)).addScaledVector(up, sin(angle));
      const base = a.clone().addScaledVector(dir, radius);
      const end = b.clone().addScaledVector(dir, tip);
      this.point(base.x, base.y, base.z, color, i / count, base.y * .42);
      this.point(end.x, end.y, end.z, color, i / count, end.y * .42);
      const j = start + i * 2, k = start + (i + 1) % count * 2;
      this.indices.push(j, k, k + 1, j, k + 1, j + 1);
    }
  }

  spray(root, angle, reach, width, rise, droop, tint, bank) {
    const start = this.positions.length / 3;
    // Four triangles meet at a raised midrib. Its curvature and the branch
    // angle keep the foliage volumetric as the camera rotates overhead.
    const dx = cos(angle), dz = sin(angle);
    const vertex = (t, j) => {
      const side = width * j;
      const shade = tint.clone().multiplyScalar(.54 + .6 * t);
      this.point(root.x + dx * reach * t - dz * side,
        root.y + rise * t - droop * t * t + side * bank - Math.abs(side) * .24,
        root.z + dz * reach * t + dx * side, shade, (j + 1) / 2, t);
    };
    vertex(0, -1); vertex(0, 1); vertex(1, 1); vertex(1, -1); vertex(.5, 0);
    for (let i = 0; i < 4; i++) this.indices.push(start + i, start + (i + 1) % 4, start + 4);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}

// Procedural alpha-tested leaf clusters. No camera-facing planes and no alpha
// blending between adjacent crowns. Thin twigs remain visible through gaps.
function leafTexture(pine) {
  const rand = randomStream(pine ? 741 : 991);
  const size = 256;
  const bytes = new Uint8Array(size * size * 4);
  // Mip filtering averages RGB even when the texel is transparent. Give the
  // gaps a leaf tone so silhouettes keep their color in the overhead view.
  for (let p = 0; p < bytes.length; p += 4) bytes[p] = bytes[p + 1] = bytes[p + 2] = 155;
  function dab(x, y, rx, ry, shade) {
    for (let v = Math.max(0, Math.floor(y - ry)); v <= Math.min(size - 1, y + ry); v++) {
      for (let u = Math.max(0, Math.floor(x - rx)); u <= Math.min(size - 1, x + rx); u++) {
        if (((u - x) / rx) ** 2 + ((v - y) / ry) ** 2 > 1) continue;
        const p = (v * size + u) * 4;
        bytes[p] = bytes[p + 1] = bytes[p + 2] = shade;
        bytes[p + 3] = 255;
      }
    }
  }
  for (let y = 0; y < 249; y++) dab(128, y, 3 - y / 108, 1, 88);
  for (let i = 0; i < 32; i++) {
    const y = 5 + i * 6.75;
    const side = i % 2 ? -1 : 1;
    const reach = (pine ? 122 - y * .43 : 108 * sin(Math.PI * (y + 18) / 270)) * (.6 + .4 * rand());
    const rise = Math.min(238 - y, 32 + rand() * 45);
    for (let k = 0; k < 52; k++) {
      const t = k / 52, x = 128 + reach * t * side, z = y + rise * t;
      dab(x, z, 1.4, 1.4, 95);
      const spread = (pine ? 13 : 25) * (1.2 - .5 * t);
      const value = 107 + rand() * 146;
      dab(x + (rand() - .5) * 2 * spread, z + (rand() - .5) * 2 * spread,
        pine ? 1.17 + rand() * 1.65 : 1.5 + rand() * 2.7, 2.4 + rand() * 3.2, value);
    }
  }
  // Maples carry broad, lobed leaves on forked shoots. Hemlock needles
  // taper in pairs. Keep small holes between sprigs so the dark interior
  // of the crown reads through its sunlit edge when the camera is close.
  if(isLaurelGate) {
    for(let i=0;i<26;i++) {
      const side=i%2?1:-1,base=10+i*8.3;
      const extent=(pine?109-base*.37:104*sin(Math.PI*(base+18)/272))*(.56+.49*rand());
      const rise=24+rand()*31;
      for(let j=0;j<23;j++) {
        const t=j/23,dx=extent*t*side,dz=rise*t;
        const x=128+dx,y=base+dz,dir=j%2?1:-1;
        const value=121+rand()*125;
        if(pine) {
          for(let k=0;k<6;k++)dab(x+side*k*1.17,y+k*dir*1.35,.99,1.22,value);
        } else {
          const tx=x+side*(4+rand()*6),ty=y+dir*(3+rand()*8);
          const w=2+rand()*2.2;
          dab(tx,ty,w*1.11,w,value);
          dab(tx+w*.93*side,ty+dir*w*.85,w*.51,w*.91,value*.95);
          dab(tx+w*side,ty-dir*w*.24,w*.85,w*.51,value*.82);
          dab(tx-w*.22*side,ty+dir*w,w*.64,w*.83,value*.89);
          dab(tx-w*.2,ty,w*.34,.72,value*.52);
        }
      }
    }
  }
  const map = new THREE.DataTexture(bytes, size, size);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function makeTree(pine) {
  const rand = randomStream(pine ? 87 : 33);
  const trunk = new BranchMesh(), leaves = new BranchMesh();
  const height = pine ? 12 : 10;
  const bark = new THREE.Color(pine ? 0x584233 : 0xdad3bd);
  const stem = t => new THREE.Vector3(.24 * sin(t * 5), height * t, .31 * t);
  for (let n = 0; n < 12; n++) {
    const r = .205 - n * .015;
    trunk.stem(stem(n ? n / 12 : -.04), stem((n + 1) / 12), r + .003, r - .015,
      bark.clone().multiplyScalar(.54 + .46 * rand()), 5);
  }
  const count = pine ? 69 : 43;
  for (let i = 0; i < count; i++) {
    const t = i / count, a = i * 2.399963 + rand() * .48;
    const y = pine ? .22 + .78 * t : .31 + .66 * t;
    const root = stem(y);
    const reach = (.83 + .32 * rand()) * (pine ? 2.6 - 2.15 * t : 1.25 + 1.45 * sin(t * Math.PI));
    const tint = new THREE.Color(pine ? 0x63785f : isOrchard ? 0x94ad5a : siversk ? 0xaaa477 : 0xb8a370).multiplyScalar((.72 + .48 * rand()) * (.62 + t * .58));
    if (pine) {
      leaves.spray(root, a, reach, reach * .34, -.51 * reach, -.37 * reach, tint, rand() * .6 - .3);
    } else {
      const tip = root.clone().add(new THREE.Vector3(cos(a) * reach * .58, .54 + rand() * .71, sin(a) * reach * .58));
      trunk.stem(root, tip, .057 * (1 - .5 * t), .012, bark.clone().multiplyScalar(.54), 3);
      for (const j of [-1, 1]) {
        leaves.spray(tip, a + .58 * j, reach * .63, .64 + rand() * .44,
          .7 + 1.15 * rand(), .8 + .72 * rand(), tint, j * (.18 + rand() * .79));
      }
    }
  }
  // The outer branches leave a hollow ring around the pale leader from
  // overhead. Cross the leader with shorter, staggered sprays at the top.
  if (!pine) {
    const tint = new THREE.Color(isOrchard ? 0x94ad5a : siversk ? 0xaaa477 : 0xb8a370);
    for (let i=0; i<9; i++) {
      const a = i*2.4 + rand()*.62;
      const root = stem(.91 + i*.01);
      root.x -= .64*cos(a);
      root.z -= .64*sin(a);
      leaves.spray(root, a, 1.89+rand()*.55, .73+rand()*.4, 1.72+rand()*.86,
        .94+rand()*.68, tint.clone().multiplyScalar(.99+rand()*.46), .79*rand()-.39);
    }
  }
  return { trunk: trunk.geometry(), crown: leaves.geometry(), map: leafTexture(pine) };
}

// Prebake a second pair of silhouettes at the same triangle budget as the
// pine and birch. One conifer and one hardwood per grove keeps batches small.
function mountainTree(evergreen, map) {
  const rand = randomStream(evergreen ? 1967 : 1794);
  const trunk = new BranchMesh(), crown = new BranchMesh();
  const bark = new THREE.Color(evergreen ? 0x564236 : 0x756052);
  const leader = t => new THREE.Vector3(.34 * sin(4 * t) + t * t, (evergreen ? 13 : 8.4) * t, .48 * t);
  for (let i = 0; i < 10; i++) {
    const r = .26 - .023 * i;
    trunk.stem(leader(i ? i / 10 : -.075), leader((i + 1) / 10), r, r - .022,
      bark.clone().multiplyScalar(.68 + .3 * rand()));
  }
  if (evergreen) {
    // Deep, drooping whorls, exposed lower stem and a crooked leader. Skip
    // occasional tiers on the sheltered side to leave sky between the boughs.
    for (let tier = 0; tier < 13; tier++) {
      const t = tier / 13, a = tier * 2.39;
      for (let j = 0; j < 6; j++) {
        const angle = a + j * TAU / 6 + .36 * rand();
        if (cos(angle) < -.3 && rand() < .4) continue;
        const base = leader(.19 + .81 * t + .04 * rand());
        const reach = (2.8 - 2.32 * t) * (.74 + .43 * rand()) * (1 + .18 * sin(5 * tier));
        const shade = new THREE.Color(siversk ? 0x64735a : isLaurelGate ? 0x677a62 : 0x557768).multiplyScalar(.52 + .65 * t + .35 * rand());
        crown.spray(base, angle, reach, .45 * reach, -.92 * reach + .95 * t,
          -.57 * reach, shade, rand() * .72 - .36);
      }
    }
  } else {
    // Broad maple. Tufts fan from a handful of unequal forked limbs rather
    // than a sphere, giving each crown a scalloped rim in overhead views.
    for (let i = 0; i < 10; i++) {
      const t = i / 10, a = i * 2.4 + .38 * rand();
      const root = leader(.28 + t * .68);
      const reach = (1.9 + rand() * .86) * (1 - t ** 3);
      const fork = root.clone().add(new THREE.Vector3(cos(a) * reach * .54, 1.2, sin(a) * reach * .54));
      trunk.stem(root, fork, .144 - .06 * t, .076, bark, 4);
      for (const side of [-1, 1]) {
        const angle = a + side * .77;
        const tip = fork.clone().add(new THREE.Vector3(cos(angle) * reach * .72, .45 + rand(), sin(angle) * reach * .72));
        trunk.stem(fork, tip, .082, .018, bark, 3);
        const shade = new THREE.Color(isOrchard ? 0x9fb969 : siversk ? 0x9e945f : isLaurelGate ? 0xaf9f78 : 0xb69968).multiplyScalar(.54 + .6 * t + .45 * rand());
        for (let j = 0; j < 4; j++) {
          const length = 1.24 + rand() * .86;
          crown.spray(tip, angle + j * 1.59, length, .79 + .42 * rand(), 1.58 + rand(),
            1.33 + .72 * rand(), shade, rand() - .5);
        }
      }
    }
  }
  return { trunk: trunk.geometry(), crown: crown.geometry(), map };
}

function shatteredTree() {
  const trunk = new BranchMesh(), char = new THREE.Color(0x48382b), wood = new THREE.Color(0xc09a68);
  const v = (x,y,z) => new THREE.Vector3(x,y,z);
  const base = v(.12, 2.1, 0), split = v(.4, 4.5, .23);
  trunk.stem(v(0,-1,0), base, .34, .27, char, 7);
  trunk.stem(base, split, .27, .18, char, 7);
  trunk.stem(split, v(.46,4.67,.24), .18, 0, wood, 7);
  for (let i = 0; i < 6; i++) {
    const a = TAU * i / 6;
    const shard = v(.4 + .12*cos(a), 4.44, .23 + .12*sin(a));
    trunk.stem(shard, v(shard.x + .11, 4.7 + .3 * (i%3), shard.z), .084, .008, wood, 3);
    const limb = base.clone().lerp(split, .15 * i);
    const end = limb.clone().add(v(cos(i*2.4)*(1.6-.2*i), .45+.12*i, sin(i*2.4)*(1.6-.2*i)));
    trunk.stem(limb, end, .12, .049, char, 4);
    trunk.stem(end, end.clone().lerp(limb, -.08), .05, .012, wood, 4);
  }
  return { trunk: trunk.geometry() };
}

export function createWoodlandKit() {
  // Horizontal fissures and water stains across the pale birch bark.
  const rand = randomStream(15416);
  const width = 128, height = 256;
  const bytes = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    let fissure = 0;
    for (let x = 0; x < width; x++) {
      if (rand() < .018) fissure = Math.floor(rand() * 14);
      const tone = (fissure-- > 0 ? 42 : 190) + Math.floor(65 * rand());
      const p = (y * width + x) * 4;
      bytes[p] = bytes[p + 1] = bytes[p + 2] = tone;
      bytes[p + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(bytes, width, height);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const birch = makeTree(false), pine = makeTree(true);
  const hemlock = mountainTree(true, pine.map), maple = mountainTree(false, birch.map);
  const snag = shatteredTree();
  for (const asset of [birch, pine, hemlock, maple, snag]) {
    asset.radius = horizontalRadius(asset.crown || asset.trunk);
  }
  return { birch, pine, hemlock, maple, shrub: shrubGeometry(false), scrub: shrubGeometry(true),
    snag,
    bark: new THREE.MeshLambertMaterial({ vertexColors: true, map }) };
}

export function placeTrees(kit, group, placements, canopy, stand) {
  if (stand) {
    const phase = sin(stand.x * .42 + stand.z * .12);
    const conifer = phase < (isLaurelGate ? -.78 : -.12) ? 'pine' : 'hemlock';
    const hardwood = phase > (isLaurelGate ? .87 : .33) ? 'birch' : 'maple';
    for (const p of placements) {
      p.species = p.species === 'pine' ? conifer : hardwood;
      if (p.species === 'maple') p.w *= .87;
      if ((isLaurelGate || isAxle) && nearEarthwork(p.x, p.z, 7)) {
        // Blast damage thins only the edge of a stand, outside the fighting bays.
        if (sin(p.x * 26 + p.z * 7) < .15) p.species = 'snag';
        else p.w *= .63;
      }
    }
  }
  for (const species of new Set(placements.map(p => p.species))) {
    const trees = placements.filter(p => p.species === species);
    if (!trees.length) continue;
    const asset = kit[species];
    const bark = new THREE.InstancedMesh(asset.trunk, kit.bark, trees.length);
    bark.name = 'Trunk_' + species;
    const crown = asset.crown && new THREE.InstancedMesh(asset.crown, new THREE.MeshLambertMaterial({
      map: asset.map, vertexColors: true, alphaTest: .36, side: THREE.DoubleSide
    }), trees.length);
    const dummy = new THREE.Object3D();
    trees.forEach((tree, i) => {
      const { x, z, angle, tint } = tree;
      // Narrow young trees beside roads and porches. The reserved footprint
      // includes the tips of the widest sprays even after species substitution.
      const reach = asset.radius * tree.w;
      if (!isLaurelGate && reach > plantingMargin && !clearPlantingSite(x, z, reach)) {
        tree.w *= plantingMargin / reach;
        tree.h *= .82;
      }
      const { w, h } = tree;
      dummy.position.set(x, ground(x, z) - .06, z);
      dummy.rotation.y = angle;
      dummy.scale.set(w, h, w*(tree.aspect ?? 1));
      dummy.updateMatrix();
      bark.setMatrixAt(i, dummy.matrix);
      crown?.setMatrixAt(i, dummy.matrix);
      crown?.setColorAt(i, tint);
    });
    bark.castShadow = bark.receiveShadow = true;
    group.add(bark);
    if (crown) {
      crown.name = 'Canopy_' + species;
      crown.castShadow = crown.receiveShadow = true;
      group.add(crown);
      canopy.push(crown);
      bark.userData.crownId = crown.id;
    }
  }
}

function horizontalRadius(geometry) {
  const p = geometry.attributes.position;
  let radius = 0;
  for (let i = 0; i < p.count; i++) radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
  return radius;
}

// A dark skirt, spreading middle branches and upright shoots share the
// birch cutout. One unit of radial reach and height per planted stool.
function shrubGeometry(scrub) {
  const mesh = new BranchMesh(), rand = randomStream(6317);
  const root = new THREE.Vector3();
  const count = scrub ? 9 : 12;
  for (let i = 0; i < count; i++) {
    const low = i < count * .4, high = i >= count * .75;
    const reach = (low ? .88 : high ? .43 : .72) * (.91 + .09 * rand());
    const width = low ? .46 : high ? .38 : .54;
    const tint = new THREE.Color().setScalar(low ? .59 : high ? 1.16 : .93);
    root.y = low ? .04 : high ? .33 : .18;
    mesh.spray(root, i * 2.4 + rand() * .35, reach, width,
      low ? 1.05 : high ? .98 : 1.24, low ? .76 : high ? .31 : .71, tint, rand() * .54 - .27);
  }
  const geometry = mesh.geometry();
  geometry.computeBoundingBox();
  const scale = 1 / horizontalRadius(geometry);
  return geometry.scale(scale, 1 / geometry.boundingBox.max.y, scale);
}

const shrubTints = isOrchard
  ? [0x819747,0x97a34d,0x647733,0x697d40,0x9c933a,0x506535]
  : [0x768044,0x8a8047,0x596339,0x948153,0x747447,0x515c39];

function plantShrubs(kit, group, plants, hedge) {
  const sectors = new Map();
  const material = new THREE.MeshLambertMaterial({
    vertexColors:true, side:THREE.DoubleSide, alphaTest:.31, map:kit.birch.map
  });
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  for (const plant of plants) {
    const key = Math.floor(plant.x / 240) + 4 * Math.floor(plant.z / 160);
    if (!sectors.has(key)) sectors.set(key, []);
    sectors.get(key).push(plant);
  }
  for (const batch of sectors.values()) {
    const mesh = new THREE.InstancedMesh(hedge ? kit.shrub : kit.scrub, material, batch.length);
    mesh.name = hedge ? 'field-margin' : 'understory';
    mesh.castShadow = hedge;
    mesh.receiveShadow = true;
    batch.forEach(({ x, z, radius, height, tone }, i) => {
      dummy.position.set(x, ground(x,z) - .04, z);
      dummy.rotation.y = x * 7.13 + z * 3.71;
      dummy.scale.set(radius, height, radius);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.setHex(shrubTints[tone]).multiplyScalar(.94 + .16 * sin(x * 3 + z)));
    });
    group.add(mesh);
  }
}

// Keep gates and firing positions identical to the simulation on every map.
export function buildHedgerows(kit, group) {
  plantShrubs(kit, group, hedgePlants, true);
}

// Irregular colonies of low growth along the margins and in canopy gaps.
// Batch across stands and leave the low layer out of the canopy fade scans.
function addUnderstory(kit, group, screens) {
  const plants = [];
  function thicket(x, z, rand) {
    const tone = Math.floor(rand() * shrubTints.length);
    const count = 3 + Math.floor(rand() * 5);
    const angle = rand() * TAU;
    for (let i = 0; i < count; i++) {
      const a = angle + i * 2.4, r = Math.sqrt(i) * (1 + rand());
      const px = x + cos(a) * r, pz = z + sin(a) * r;
      const radius = .62 + rand() * .97, height = .38 + rand() * .84;
      if (!clearPlantingSite(px, pz, plantingMargin) || hedgeAt(px, pz, radius + 2)) continue;
      plants.push({ x:px, z:pz, radius, height, tone });
    }
  }
  for (const f of INITIAL_FORESTS) {
    if (f.kind === 'orchard') continue;
    const rand = randomStream(34277 + f.x * 47 + f.z * 853);
    for (let i = 0; i < f.radius * .94; i++) {
      const a = rand() * TAU, r = f.radius * (.51 + .58 * Math.sqrt(rand()));
      thicket(f.x + cos(a) * r, f.z + sin(a) * r, rand);
    }
  }
  if (siversk) {
    // Broken drifts behind the riverfront hedges. Grow outwards from the
    // shared line, keeping its gaps and both infantry firing strips visible.
    const bank = randomStream(1597);
    for (const h of hedgePlants) {
      if (h.z < -65 || h.z > -48 || Math.abs(h.x) > 195 || bank() > .26) continue;
      const offset = (bank() < .5 ? -1 : 1) * (4.6 + 1.5 * bank());
      thicket(h.x + h.nx * offset, h.z + h.nz * offset, bank);
    }
  }
  const rand = randomStream(38147);
  for (const { trees } of screens) {
    for (const tree of trees) {
      if (tree.h < .5 || rand() < .33) continue;
      const a = rand() * TAU;
      thicket(tree.x + 2.9 * cos(a), tree.z + 2.9 * sin(a), rand);
    }
  }
  plantShrubs(kit, group, plants, false);
}

export function buildWoodland(kit, group, f, canopy) {
  const rand = randomStream(3849 + f.x * 13 + f.z * 311);
  const trees = [];
  if (f.kind === 'orchard') {
    // Low, open fruit trees let players see the avenues between rows. Small
    // variations in crown height and rotation avoid a cloned silhouette.
    for (const { x, z } of orchardRows(f)) {
      if (!clearPlantingSite(x, z, plantingMargin)) continue;
      const tree = treePlacement(x, z, rand, 0);
      if (isAxle) {
        // Use the forked broadleaf canopy here. Its upper sprays fill the
        // ring of bare branches seen from above on an open birch crown.
        tree.species = 'maple';
        tree.w = .52 + rand()*.24;
        tree.h = .38 + rand()*.15;
        tree.aspect = .72 + rand()*.28;
        tree.tint.setHex([0xb8dc8a,0xd9df9a,0xefbd72,0xc4cf87,0xafd39e][Math.floor(rand()*5)]);
      } else {
        tree.w = .76 + rand() * .15;
        tree.h = .39 + rand() * .084;
        tree.tint.setHex([0xf3fbbd,0xd4ecae,0xdbe797,0xc9eac0][Math.floor(rand()*4)]);
      }
      trees.push(tree);
    }
    placeTrees(kit, group, trees, canopy);
    const fruit = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.106),
      new THREE.MeshLambertMaterial(), trees.length * 18);
    const matrix = new THREE.Matrix4();
    const tint = new THREE.Color();
    let index = 0;
    for (const {x, z, w, h} of trees) {
      for (let i = 0; i < 18; i++) {
        const a = rand()*TAU, r = (1.56 + rand()*1.18)*w;
        matrix.makeTranslation(x + cos(a)*r, ground(x,z) + h*(4.1 + rand()*4.5), z + sin(a)*r);
        fruit.setMatrixAt(index, matrix);
        fruit.setColorAt(index++, tint.setHex(i%4 ? 0xc44427 : 0xebb346));
      }
    }
    fruit.name = 'Canopy_fruit';
    group.add(fruit);
    canopy.push(fruit);
    return;
  }
  // Mixed stands with a taller conifer-dominated ridge in the northeast.
  // Let the species and maturity drift in patches across grove boundaries.
  const ridge = f.z < -100 && f.x > 200;
  for (let i = 0; i < f.radius ** 2 * .23; i++) {
    const angle = rand() * TAU, radius = f.radius * Math.sqrt(rand());
    const x = f.x + cos(angle) * radius, z = f.z + sin(angle) * radius;
    const edge = THREE.MathUtils.smoothstep(radius / f.radius, .66, 1);
    const exposure = edge * (.62 + .38 * sin(angle * 6 + f.z * .1));
    if (rand() < exposure * .55 || !clearPlantingSite(x, z, plantingMargin) ||
        trees.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 13.5)) continue;
    const patch = .16 * sin(x * .155 + z * .064) + .15 * cos(z * .227 - x * .052);
    const tree = treePlacement(x, z, rand, (ridge ? .73 : .33) + patch);
    const maturity = .99 + .11 * sin(x * .104 - z * .15) + .08 * cos(z * .24);
    tree.h *= maturity * (ridge ? 1.18 : 1.07) * (1 - exposure * .41);
    tree.w *= maturity * (tree.species === 'pine' ? 1.53 : 1.36) * (1 - exposure * .26);
    trees.push(tree);
  }
  placeTrees(kit, group, trees, canopy, f);
}

const needleTints = siversk
  ? [0xdedcc5, 0xe0e1bc, 0xb7c3b9, 0xf4e9bd, 0xc7cfb4, 0xaab8b2]
  : [0xdce6df, 0xeae9b7, 0xb9d0c1, 0xfff8bd, 0xcddcb2, 0xb0c4b3];
const leafTints = siversk
  ? [0xd2d4ad, 0xb7be9b, 0xdbceae, 0xabb998, 0xf4c18d, 0x9baa91, 0xdcc591]
  : [0xf5e9d0, 0xe5c9b9, 0xfff3df, 0xcedabe, 0xd7b59a, 0xaac3a1, 0xe9dcb4];
function treePlacement(x, z, rand, pineChance) {
  const pine = rand() < pineChance;
  const h = .64 + rand() * .61;
  const palette = pine ? needleTints : leafTints;
  // Pine tints follow sun exposure without perturbing the seeded sequence
  // used by adjacent roadside features.
  const tone = pine ? .499 + .32 * sin(x * .33) + .17 * cos(z * .93) : rand();
  const tint = new THREE.Color(palette[Math.floor(tone * palette.length)]);
  return { species: pine ? 'pine' : 'birch', x, z, w: h * (.9 + .4 * rand()), h, angle: rand() * TAU, tint };
}

// Small clusters around the bridge, hedgerows along farm tracks and broken
// windbreaks on the approaches. These are scenery, never LOS-blocking forests.
export function buildWorldDressing(kit, group) {
  const rand = randomStream(61691);
  const batches = new Map();
  const sector = (x, z) => {
    const key = Math.floor(x / 112) + ',' + Math.floor(z / 112);
    if (!batches.has(key)) batches.set(key, { trees: [], pieces: [] });
    return batches.get(key);
  };
  const cluster = (x, z, count, random = rand, pineChance = .27) => {
    for (let i = 0; i < count; i++) {
      const a = random() * TAU, r = Math.sqrt(random()) * 13;
      const tx = x + cos(a) * r, tz = z + sin(a) * r;
      const { trees } = sector(tx, tz);
      if (!clearPlantingSite(tx, tz, plantingMargin) || hedgeAt(tx, tz, 2) || getTerrainTypeAt(tx, tz) === 'forest' ||
        trees.some(p => (p.x - tx) ** 2 + (p.z - tz) ** 2 < 21)) continue;
      const tree = treePlacement(tx, tz, random, pineChance);
      tree.h *= .88;
      trees.push(tree);
    }
  };
  if (isAxle) {
    for (const [x,z] of [[-35,230],[37,249],[-78,175],[41,128],[-109,46],[-29,-23],[42,52],
      [93,98],[113,-25],[-212,-62],[-348,-220],[309,-183],[92,-136]]) cluster(x,z,6);
  } else if (isOrchard) {
    // Short windbreaks around farmyards frame the avenues of approach.
    // Leave the mill's face and all three objective circles clear.
    for (const sign of [-1, 1]) {
      for (const [x,z] of [[-46,-33],[-29,-39],[-146,53],[-167,149],[-91,119],
        [89,170],[152,77],[199,32],[276,13],[320,-32],[367,242],[36,253]]) {
        cluster(sign*x, sign*z, 8);
      }
    }
  } else for (const sign of [-1, 1]) {
    for (let x = -455; x <= 450; x += 39 + rand() * 63) {
      const z = getRiverZCenter(x) + sign * (getRiverHalfWidth(x) + 15 + rand() * 12);
      if (Math.abs(x) > 48 && Math.abs(x + 312) > 24) cluster(x, z, 10);
    }
    for (const [x, z] of [[32, 53], [-37, 56], [33, 177], [-41, 196], [-28, 273], [45, 264],
      [85, 255], [-103, 213], [-209, 263], [236, 217], [-291, 194]]) cluster(x, sign * z, 11);
  }

  if (siversk) {
    // Broadleaf pockets on the backs of the waterfront lots. Break the
    // line at the ramp and leave views through the narrow northern gardens.
    const bank = randomStream(99243);
    for (const [x, z] of [
      [-212,-62], [-181,-63], [-127,-60], [-99,-59], [-42,-59],
      [39,-53], [69,-47], [115,-62], [144,-53], [161,-52],
      [-200,39], [-132,42], [-54,55], [51,58], [104,62], [178,68], [211,69]
    ]) cluster(x, z, 15, bank, 0);

    // Market Stores and Riverside Laundry, between the cart gates and
    // the corners of the shops. Keep the stalls and doorways in view.
    for (const [x, z] of [[-131,-89.5], [-124,-88.5], [72,-88.5], [96.5,-95], [98,-89]]) {
      if (!clearPlantingSite(x, z, plantingMargin)) continue;
      const tree = treePlacement(x, z, bank, 0);
      tree.h = .67 + bank() * .36;
      tree.w = .78 + bank() * .24;
      sector(x, z).trees.push(tree);
    }

    // A few missing trees interrupt three old rows west of Birch Lane.
    const orchard = randomStream(77213);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        const x = -185 + row * 7.7 + orchard() - .5;
        const z = 140 + i * 6.2 + orchard() - .5;
        if (orchard() < .16 || !clearPlantingSite(x, z, 3.5) || hedgeAt(x, z, 3)) continue;
        const tree = treePlacement(x, z, orchard, 0);
        tree.h = .37 + orchard() * .12;
        tree.w = .63 + orchard() * .21;
        sector(x, z).trees.push(tree);
      }
    }
  }

  const dummy = new THREE.Object3D();
  let shelter;
  function piece(x, y, z, w, h, d, color, yaw = 0, tilt = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, yaw, 0, 'YXZ');
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    sector(x, z).pieces.push({ matrix: dummy.matrix.clone(), color, shelter });
  }

  // Weathered service poles, ceramic insulators, paired sagging lines.
  for (const seg of ROAD_SEGMENTS) {
    if (seg.kind === 'mud_road' || (isOrchard && seg.x1 !== seg.x2 && seg.z1 !== seg.z2)) continue;
    const length = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    const yaw = Math.atan2(seg.x2 - seg.x1, seg.z2 - seg.z1);
    const n = Math.ceil(length / 36);
    const side = seg.z1 < 0 ? 1 : -1;
    let previous = null;
    for (let i = 0; i < n; i++) {
      const t = (i + .45) / n;
      const x = seg.x1 + (seg.x2 - seg.x1) * t + side * cos(yaw) * (seg.halfWidth + 2.4);
      const z = seg.z1 + (seg.z2 - seg.z1) * t - side * sin(yaw) * (seg.halfWidth + 2.4);
      // Keep service poles outside the initial armour lanes. Different
      // custom loadouts use the shoulder as well as the road itself.
      if (!clearPlantingSite(x, z, 1) || (Math.abs(x)<33 && Math.abs(z)>176)) {
        previous = null;
        continue;
      }
      const y = ground(x, z);
      const urban = seg.kind === 'cobblestone';
      piece(x, y + 3.46, z, .21, 7.25, .2, urban ? 0x666867 : 0x584838, yaw);
      piece(x, y + .66, z, .32, 1.52, .31, 0x85857a, yaw);
      piece(x, y + 6.81, z, 2.28, .14, .12, 0x493e33, yaw);
      for (const offset of [-.92, .92]) {
        const ox = offset * cos(yaw), oz = -offset * sin(yaw);
        piece(x + ox, y + 6.98, z + oz, .115, .24, .115, 0x90a9a5, yaw);
        if (!previous) continue;
        const run = length / n;
        let last = previous.y + 7;
        for (let j = 1; j <= 6; j++) {
          const p = j / 6;
          const next = 7 + previous.y + (y - previous.y) * p - 3.8 * p * (1 - p);
          const back = (1 - p + 1 / 12) * run;
          piece(x + ox - back * sin(yaw), (next + last) / 2, z + oz - back * cos(yaw),
            .029, .029, Math.hypot(run / 6, next - last) + .035, 0x302f2e, yaw, -Math.atan2(next - last, run / 6));
          last = next;
        }
      }
      previous = { y };
    }
  }

  kit.syncPaddocks=buildPaddocks(group,rand);

  // Broken masonry, splintered planks, oily wheel stops and spent tread pads
  // gather around actual sim cover. Keep the road centre clear for vehicles.
  const rubble = [0x756b5f, 0x534b43, 0x604e42, 0x837e71, 0x4a443c, 0x9a9284];
  for (const p of INITIAL_PROPS) {
    if (p.kind !== 'wreck_truck' && p.kind !== 'jersey' && p.kind !== 'crates') continue;
    const wreck = p.kind === 'wreck_truck';
    const count = wreck ? 58 : p.kind === 'crates' ? 12 : 19;
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, r = (wreck ? 1.3 : .65) + rand() ** 1.5 * (wreck ? 4.95 : 2.5);
      const x = p.x + cos(a) * r, z = p.z + sin(a) * r;
      if (Math.abs(x) < 2.6) continue;
      const y = !isAxle && !isOrchard && Math.abs(x) < 9.4 && Math.abs(z) <= 46 ? 4.5 : ground(x, z);
      if (y < 0) continue;
      const size = .06 + rand() ** 2 * .31;
      const scrap = wreck && i % 8 === 0;
      piece(x, y + size * .12 + .03, z, size * (scrap ? 4 : 1.4), size * .61, size * .93,
        scrap ? 0x392d23 : rubble[Math.floor(rand() * rubble.length)], a, rand() * 1.2 - .6);
    }
  }

  // Two supply dumps on the protected sides of each crossroads. Folded
  // tarpaulin on ridge poles, open ends, guy stakes, stacked dunnage and drums.
  const barrels = [];
  for (const yard of depots) {
    const [x,z]=yard;
    shelter=yard;
    const y = ground(x,z);
    for (const side of [-1, 1]) {
      piece(x + side * 2.4, y + 1.12, z, .095, 2.32, .095, 0x514437);
      for (const edge of [-1, 1]) {
        piece(x + side * 2.4, y + .87, z + edge * 1.95, .08, 1.84, .08, 0x5a4a38);
      }
      for (let i = 0; i < 8; i++) {
        const t = (i + .5) / 8;
        piece(x, y + 2.33 - .63 * t - sin(Math.PI * t) * .105, z + side * 2.23 * t,
          5.22, .066, .302, i % 3 === 0 ? 0x66684b : 0x6d7156, 0, side * (.278 + cos(Math.PI * t) * .146));
      }
      piece(x, y + 1.48, z + side * 2.19, 5.17, .47, .054, 0x55563f);
    }
    for (let j = 0; j < 5; j++) {
      const bx = x + 3.1 + (j % 2) * .77, bz = z + Math.floor(j / 2) * .77 - .6;
      barrels.push({ x: bx, z: bz, y: ground(bx, bz), color: [0x4e5745, 0x706348, 0x6d4834][j % 3] });
    }
    for (let j = 0; j < 6; j++) {
      piece(x - 3.4, y + .13 + .105 * j, z, 1.02, .09, 2.3, j % 2 ? 0x776245 : 0x584735, .09 * rand());
    }
  }
  const drums = new THREE.InstancedMesh(new THREE.CylinderGeometry(.306, .306, 1, 12),
    new THREE.MeshStandardMaterial({ roughness: .78, metalness: .39 }), barrels.length * 4);
  let drumIndex = 0;
  for (const b of barrels) {
    for (const h of [0, .19, .64, .87]) {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(b.x, b.y + (h || .43), b.z);
      dummy.scale.set(h ? 1.055 : 1, h ? .042 : .86, h ? 1.055 : 1);
      dummy.updateMatrix();
      drums.setMatrixAt(drumIndex, dummy.matrix);
      drums.setColorAt(drumIndex++, new THREE.Color(h ? 0x433c2f : b.color));
    }
  }
  drums.userData.damageable=true;
  drums.name='Field drums';
  drums.castShadow = drums.receiveShadow = true;
  group.add(drums);

  const box = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial({ roughness: .91 });
  const screens = [];
  for (const {trees, pieces} of batches.values()) {
    if (trees.length) {
      const canopyMeshes = [];
      placeTrees(kit, group, trees, canopyMeshes);
      screens.push({ trees, canopyMeshes, faded: false });
    }
    if (!pieces.length) continue;
    const mesh = new THREE.InstancedMesh(box, material, pieces.length);
    pieces.forEach(({matrix, color, shelter}, index) => {
      if (shelter) {
        mesh.userData.damageable=true;
        (mesh.userData.shelterParts??=[]).push({index,shelter});
      }
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, new THREE.Color(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  addUnderstory(kit, group, screens);
  return screens;
}

// Preserve the scale of the authored details near ground level and compensate
// continuously as a human silhouette approaches single-pixel width.
export function tacticalModelScale(height, vehicle) {
  const distance = Math.max(0, height - 22);
  const boost = 1 - Math.exp(-distance / 79);
  return vehicle ? 1.13 + .316 * boost : 1.31 + .89 * boost;
}

// Bolt-on field equipment. Bake the paint and hardware into one draw per kit,
// then share it between members without duplicating the body or its gait data.
export function equipmentMesh(parts) {
  const position = [], normal = [], color = [];
  for (const [shape, tint, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0] of parts) {
    const geo = shape === 'tube' ? new THREE.CylinderGeometry(.5, .5, 1, 10)
      : shape === 'taper' ? new THREE.CylinderGeometry(.23, .5, 1, 12)
      : shape === 'rim' ? new THREE.TorusGeometry(.43, .07, 6, 20)
      : shape === 'scrim' ? new THREE.IcosahedronGeometry(.5, 0) : new THREE.BoxGeometry();
    geo.scale(w, h, d);
    geo.rotateX(rx);
    geo.rotateY(ry);
    geo.rotateZ(rz);
    geo.translate(x, y, z);
    const paint = new THREE.Color(tint);
    const p = geo.attributes.position, n = geo.attributes.normal;
    const count = geo.index?.count ?? p.count;
    for (let i = 0; i < count; i++) {
      const k = geo.index ? geo.index.getX(i) : i;
      position.push(p.getX(k), p.getY(k), p.getZ(k));
      normal.push(n.getX(k), n.getY(k), n.getZ(k));
      color.push(paint.r, paint.g, paint.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .72, metalness: .18
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function fitSpecialistKit(cache, target, variant, role, faction) {
  if (!variant && !['standing','crouched','prone'].includes(target.name)) return;
  const key = [variant || 'line', role, faction, target.name].join('/');

  if (!cache.has(key)) {
    const parts = [];
    let muzzleTip;
    // The field GLBs have distinct kneeling, standing and prone weapon anchors.
    const low = target.name === 'crouched' || target.name === 'crew', prone = target.name === 'prone';
    const top = low ? 1.25 : 1.78;
    const z = low ? -.12 : .12;
    const tape = faction === 'orelia' ? 0xe4b349 : 0xd75c4c;
    const webbing = faction === 'orelia' ? 0x706847 : 0x495547;
    if (!variant && (role === 'leader' || role === 'rto' || role === 'at' || role === 'loader' || role === 'rifle')) {
      // Upright packs are centred behind the vest. A prone soldier carries
      // the same load on top of the shoulders, parallel to the spine.
      const x = -.018, y = prone ? .417 : top-.465, back = prone ? .008 : z-.399;
      const roll = prone ? Math.PI/2 : 0;
      const outward = prone ? [0,1,0] : [0,0,-1];
      const up = prone ? [0,0,1] : [0,1,0];
      function pack(shape,tint,dx,dy,dz,w,h,d,rx=0,ry=0,rz=0) {
        parts.push([shape,tint,x+dx,y+dy*up[1]+dz*outward[1],back+dy*up[2]+dz*outward[2],
          w,h,d,roll+rx,ry,rz]);
      }
      const radio=role==='leader' || role==='rto';
      pack('box',webbing,0,0,0,.332,.37,.161);
      pack('box',0x353d31,0,.166,0,.348,.069,.186);
      pack('box',radio?tape:0x4d5138,0,.103,.083,.286,.052,.024);
      for(const side of [-1,1]) {
        pack('box',0x373d2a,side*.103,-.013,.08,.028,.357,.037);
        pack('box',webbing,side*.082,-.055,.114,.138,.164,.068);
        pack('box',0x292c25,side*.082,.01,.15,.149,.027,.019);
      }
      if (radio && !prone) {
        pack('box',0x30342c,.148,.092,.024,.095,.318,.138);
        pack('tube',0x171d18,.143,.462,.024,.017,.445,.017,0,0,-.065);
        pack('tube',0x333429,.143,.275,.024,.036,.115,.036);
      } else if (role === 'at' || role === 'loader') {
        // The tube seats against the rear webbing. Both retaining straps
        // run through the pack and around the tube, including when prone.
        for (const [dy,d,span,tint] of [[0,.141,.86,0x5d6544],[.425,.163,.078,0x292d28],[-.425,.163,.08,0x292d28],[.245,.145,.068,0xbbae71]]) {
          pack('tube',tint,-.116,dy,.113,d,span,d);
        }
        for (const dy of [-.132,.132]) {
          pack('tube',0x37392d,-.116,dy,.113,.155,.045,.155);
          pack('box',0x4d5039,-.08,dy,.105,.214,.04,.091);
          pack('box',0x858168,.008,dy,.15,.051,.051,.018);
        }
      } else {
        pack('tube',0x8d7c58,0,-.205,.017,.141,.385,.141,0,0,Math.PI/2);
        for (const side of [-1,1]) pack('tube',0x35392c,side*.125,-.205,.017,.147,.033,.147,0,0,Math.PI/2);
      }
    } else if (variant === 'scout' && role === 'sniper') {
      const anchor = prone ? [-.05,.27,1.14] : low ? [-.01,.966,.703] : [-.03,1.51,.94];
      const barrel = scopedBarrel(faction === 'severia',...anchor);
      parts.push(...barrel.parts);
      muzzleTip = barrel.muzzleTip;
      const rand = randomStream(631);
      for (let i=0;i<38;i++) {
        const a = (rand()-.5)*.53;
        parts.push(['scrim',i%2 ? webbing : 0x49502d, a, prone ? .421 : top-.323+rand()*.108,
          prone ? rand()*.308 : z-.132-rand()*.159, .121,.145,.091,rand(),rand()]);
      }
    } else if (variant === 'scout' && !prone) {
      const rand = randomStream(686);
      // Tie the scrim along the rear rim, clear of the hinged optics,
      // face and identification strobe. Never draw a solid bush over them.
      for (let i = 0; i < 15; i++) {
        const angle = -.55 + i * (Math.PI + 1.1) / 14;
        const r = .113 + rand()*.016;
        parts.push(['scrim', [0x42472e, 0x737745, 0x948a55, 0x515530][i % 4],
          -.035 + cos(angle)*r, top - .086 + rand()*.042, z - sin(angle)*r,
          .084, .105, .092, angle, rand(), angle]);
      }
      parts.push(['tube', 0x494e36, 0, top - .48, z - .366, .19, .48, .19, 0, 0, Math.PI / 2],
        ['tube', 0x232920, .17, top - .04, z - .35, .016, .75, .016]);
    } else if ((!variant || variant === 'support') && role === 'mg') {
      const [x, y, muzzle] = prone ? [-.05, .27, 1.14] : low ? [-.01, .966, .703] : [-.03, 1.51, .94];
      muzzleTip = [x, y, muzzle + .306 + .095 / 2];
      parts.push(['tube', 0x30332e, x, y, muzzle + .092, .06, .42, .06, Math.PI / 2],
        ['tube', 0x191b19, x, y, muzzle + .306, .082, .095, .082, Math.PI / 2],
        ['box', 0x373932, x, y, muzzle - .187, .103, .119, .45],
        ['box', 0x6a6545, x + .06, y - .106, muzzle - .39, .19, .168, .25],
        ['box', 0x252822, x + .06, y - .036, muzzle - .39, .197, .032, .26]);
      for (const side of [-1, 1]) {
        parts.push(['tube', 0x252520, x + .048 * side, y - .055, muzzle - .13, .024, .32, .024,
          low || prone ? -.25 : 1.32, 0, side * .34]);
      }
      if (variant === 'support' && low) {
        // Rest the receiver on a deployed tripod. Travel and prone poses
        // keep the folded bipod on the gun, clear of the ground.
        const pivot = muzzle - .245;
        parts.push(['box',webbing,x,y-.155,pivot,.16,.16,.18],
          ['tube',0x34382c,x,.734,pivot,.106,.221,.106],
          ['tube',tape,x,.76,pivot,.112,.027,.112]);
        for (const side of [-1,1]) {
          parts.push(['tube',0x484c38,x+side*.227,.34,pivot-.255,.048,.912,.048,.657,0,side*.6],
            ['box',0x292d27,x+side*.45,.029,pivot-.51,.157,.06,.156]);
        }
        parts.push(['tube',0x434738,x,.34,pivot+.28,.049,.85,.049,-.72],
          ['box',0x2b3027,x,.029,pivot+.56,.157,.06,.156],
          ['box',webbing,x-.41,.15,pivot,.295,.285,.416],
          ['box',0x303227,x-.41,.291,pivot,.31,.047,.437]);
        for (let i=0;i<15;i++) {
          const t=i/14;
          parts.push(['tube',i%3===0?0x64472f:0xca9b58,x-.076-.34*t,.928-.61*t*t,pivot,.037,.15,.037,Math.PI/2]);
        }
      }
    } else if (target.name==='crew' && role==='loader') {
      // The loader's gloved palms follow the original two-point grip.
      // A banded round rests along that line, clear of the chest webbing.
      const gun=variant.endsWith('_gun');
      const shell=(shape,paint,t,d,length)=>{
        parts.push([shape,paint,-.066+t*.17,.889+t*.23,.368+t*.958,d,length,d,1.34,.175]);
      };
      const brass=0xb99050, rim=0x534936, olive=0x495039;
      if (gun) {
        shell('tube',brass,-.102,.105,.36);
        shell('tube',rim,-.282,.117,.021);
        shell('tube',olive,.176,.099,.198);
        shell('tube',0xd7ac59,.223,.103,.026);
        shell('taper',0x303630,.326,.099,.105);
      } else {
        shell('tube',rim,-.164,.046,.176);
        for(let i=0;i<3;i++) parts.push(['box',olive,-.105,.84,.158,.102,.078,.012,1.34,.175,i*Math.PI/3]);
        shell('taper',olive,-.06,.104,.101);
        shell('tube',olive,.044,.099,.167);
        shell('tube',0xe2b443,.099,.103,.023);
        shell('taper',olive,.173,.099,.096);
        shell('tube',0x8f9184,.235,.042,.037);
      }
    } else if (variant === 'engineer' && !prone) {
      parts.push(['box', 0x41463b, 0, top - .51, z - .413, .39, .525, .215],
        ['box', 0xc67838, 0, top - .49, z - .416, .398, .087, .223],
        ['box', 0x30342b, 0, top - .28, z - .413, .404, .073, .23],
        ['tube', 0x735a39, .18, top - .38, z - .52, .039, .81, .039, 0, 0, -.19],
        ['box', 0x434941, .242, top + .015, z - .52, .22, .092, .102, 0, 0, -.19]);
    }
    const kit = variant === 'recon' ? finishEquipment(equipmentMesh(sensorParts(faction))) : parts.length ? equipmentMesh(parts) : null;
    if (kit) kit.name = 'kit_' + (variant || role);
    if (muzzleTip) kit.userData.muzzleTip = muzzleTip;
    cache.set(key, kit);
  }
  const mesh = cache.get(key)?.clone();
  if (mesh) target.add(mesh);
}

// Strapped tarpaulins, radio cases and a rolled net on the rear deck.
// The tank's basket belongs to the turret, so the load slews with it.
export function fitVehicleStores(cache, model, type, faction, recon) {
  if (recon) {
    const turret=model.getObjectByName('Turret');
    if (turret) turret.scale.set(.88,.81,.88);
    const pods=model.getObjectByName('ATGM_Pods');
    if (pods) pods.visible=false;
  }
  // A fixed skirt must stay on the hull while the basket turns independently.
  if (type==='tank' && faction==='severia') {
    const hullKey='skirt/'+faction;
    if (!cache.has(hullKey)) cache.set(hullKey,finishEquipment(equipmentMesh(chassisParts(type,faction,false))));
    const skirts=cache.get(hullKey).clone();
    skirts.name='Side_skirts';
    model.add(skirts);
  }
  const mount = type === 'tank' ? model.getObjectByName('Turret') : model;
  if (!mount) return;
  const key = [type,faction,Boolean(recon)].join('/');
  if (!cache.has(key)) {
    const canvas=faction==='orelia' ? 0x958461 : 0x667054;
    const strap=0x37392b, buckle=0x908875;
    const parts=type==='tank' ? [] : chassisParts(type,faction,recon);
    const tank=type==='tank';
    if (tank && faction==='severia') parts.push(...bustleParts());
    if (type!=='cavalry') addDeckStores(parts, type, recon, faction, canvas, strap, buckle);
    const kit=finishEquipment(equipmentMesh(parts));
    kit.name='Field_stores';
    cache.set(key,kit);
  }
  const kit=cache.get(key).clone();
  mount.add(kit);
  return kit;
}

function addDeckStores(parts, type, recon, faction, canvas, strap, buckle) {
  const tank=type==='tank';
  const y=tank ? .65 : type==='ifv' ? 1.53 : 1.97;
  const z=tank ? -1.99 : type==='ifv' ? -2.36 : -2.11;
  const x=tank ? -.55 : recon ? -.99 : -.76;
  const length=tank ? .91 : recon ? .45 : .82;
  if (!recon) {
    // Tie-downs close around the bedroll, with folds at the ends.
    const rollY=y+.132;
    for(const [dx,span,r,tint] of [[0,length,.32,canvas],[-.486,.036,.31,0x4a4832],[.486,.036,.31,0x4a4832],
      [-.509,.018,.221,canvas],[.509,.018,.221,canvas],[-.527,.025,.116,0x524731],[.527,.025,.116,0x524731]]) {
      parts.push(['tube',tint,x+dx*length,rollY,z,r,span,r,0,0,Math.PI/2]);
    }
    for(const side of [-1,1]) {
      parts.push(['tube',strap,x+side*length*.31,rollY,z,.34,.071,.34,0,0,Math.PI/2],
        ['box',buckle,x+side*length*.31,rollY+.171,z,.087,.026,.058]);
    }
  }
  const crateX=recon ? (faction==='orelia' ? -.95 : .95) : .568;
  const crateZ=recon ? -2.996 : z;
  const width=recon ? .414 : .683;
  parts.push(['box',0x424735,crateX,y+.098,crateZ,width,.28,.437],
    ['box',0x696951,crateX,y+.253,crateZ,width+.037,.059,.475],
    ['box',0x393c31,crateX,y+.294,crateZ,.19,.03,.046]);
  for (const side of [-1,1]) {
    const cx=crateX+side*width*.325;
    parts.push(['box',strap,cx,y+.136,crateZ,.052,.314,.489],
      ['box',buckle,cx,y+.204,crateZ-.25,.066,.089,.025]);
  }
  if (!tank && !recon) {
    for (const dx of [-.23,0,.23]) {
      parts.push(['box',canvas,dx,y+.052,z-.58,.211,.247,.352],
        ['box',strap,dx,y+.174,z-.58,.214,.044,.356],
        ['box',0x33342e,dx,y+.198,z-.58,.046,.015,.365]);
    }
  }
}
