// The mill is a destructible building. Bake its masonry and sails separately
// so the only ongoing animation is the rotation of a single shaft.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = Math.PI * 2;
const oak = 0x553826, timber = 0x795338, plaster = 0xe4d6ac, iron = 0x363637;
const tiles = [0x933d2c, 0xbb5433, 0xae472b, 0xa3402b, 0xc06038];

// Tileable limewash grain with long rain trails and patches of exposed
// aggregate. Work in linear light so it can also modulate timber and linen.
function limewash() {
  const w = 512, h = 256;
  const bytes = new Uint8Array(w*h*4);
  let seed = 773;
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function layer(cols, rows) {
    const samples = Float32Array.from({length: cols*rows}, next);
    return (x,y) => {
      const u = x*cols/w, v = y*rows/h;
      const i = Math.floor(u), j = Math.floor(v);
      const row = k => THREE.MathUtils.lerp(samples[k*cols+i], samples[k*cols+(i+1)%cols], u-i);
      return THREE.MathUtils.lerp(row(j), row((j+1)%rows), v-j);
    };
  }
  const rain = layer(193,6), stain = layer(19,9), patina = layer(68,33);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = .66*patina(x,y) + .34*next();
    const value = Math.min(255, 164 + 34*t + 44*stain(x,y) + rain(x,y)*32 - (t<.19 ? 48 : 0));
    const i = (y*w+x)*4;
    bytes[i] = bytes[i+1] = bytes[i+2] = value;
    bytes[i+3] = 255;
  }
  const map = new THREE.DataTexture(bytes,w,h);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function buildWindmill() {
  const parts = [];
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .83, map: limewash() });
  function part(geometry, color, x, y, z, yaw = 0, roll = 0, pitch = 0) {
    // Preserve a consistent scale on short slate courses and tiny spars.
    const uv = geometry.attributes.uv;
    const {height, width, radiusBottom} = geometry.parameters;
    for (let i=0; i<uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (width || radiusBottom*tau)/25, uv.getY(i) * height/12.5);
    }
    geometry.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x, y, z);
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function box(color, w, h, d, ...pose) {
    part(new THREE.BoxGeometry(w, h, d), color, ...pose);
  }
  function tier(color, bottom, top, y, height) {
    part(new THREE.CylinderGeometry(top, bottom, height, 24), color, 0, y, 0);
  }
  function bake(name) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.name = name;
    for (const p of parts) p.dispose();
    parts.length = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  // Whitewashed tapered tower with a stone plinth and timber gallery.
  tier(plaster, 4.65, 3.03, 5.96, 12.5);
  tier(0x8c8170, 4.88, 4.71, .34, 1.32);
  tier(0x9d8d73, 4.8, 4.76, 1.09, .24);
  tier(oak, 5.28, 5.28, 4.73, .29);
  tier(timber, 5.3, 5.3, 4.92, .14);
  tier(iron, 3.35, 3.35, 11.9, .37);
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24, s = Math.sin(a), c = Math.cos(a);
    box(oak, .1, 1.16, .1, 5.16*s, 5.5, 5.16*c, a);
    for (const y of [5.38,6]) box(timber, 1.42, .1, .1, 5.12*s, y, 5.12*c, a);
    if (i % 2 === 0) box(oak, .17, 1.63, .18, 4.62*s, 4.02, 4.62*c, a, 0, .64);
    if (i % 4 === 0) for (const y of [2.58, 7.62, 10.37]) {
      const door = i === 0 && y < 4;
      const w = door ? 1.96 : .89;
      const h = door ? 3.07 : 1.35, v = door ? 1.54 : y;
      const r = 4.65 - (v+.29) * 1.62/12.5;
      box(0xc0ab83, w+.3, h+.35, .18, r*s, v, r*c, a, 0, -.13);
      box(door ? 0x426663 : 0x233439, w, h, .14, (r+.1)*s, v, (r+.1)*c, a, 0, -.13);
      box(oak, .076, h, .08, (r+.18)*s, v, (r+.18)*c, a, 0, -.13);
      box(timber, w+.12, .094, .08, (r+.18)*s, v, (r+.18)*c, a, 0, -.13);
    }
  }
  tier(oak, 4.15, 4.15, 12.16, .27);
  for (let i = 0; i < 10; i++) {
    const r = 4.24 - i*.407;
    tier(tiles[i % tiles.length], r, r-.465, 12.49 + i*.332, .38);
  }
  tier(iron, .3, .17, 15.86, .92);
  part(new THREE.CylinderGeometry(.34, .34, 6.28, 16), iron, 0, 11.53, 3.04, 0, 0, Math.PI/2);
  const intact = bake('Vale mill • gallery and tower');

  // Linen panels are broken by horizontal battens and a brick-red reef band.
  // All four blades live in shaft-local coordinates, clear of the gallery.
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4, s = Math.sin(a), c = Math.cos(a);
    const blade = (color, w, h, d, x, y, z) =>
      box(color, w, h, d, x*c - y*s, x*s + y*c, z, 0, a);
    blade(oak, .29, 10.75, .31, 0, 5.38, 0);
    blade(timber, .105, 8.47, .11, 1.76, 6.47, 0);
    for (let j = 0; j < 15; j++) {
      const y = 2.4 + .56*j;
      blade(j === 12 ? 0xb84c31 : j % 2 ? 0xecdfba : 0xf7edcf, 1.59, .56, .045, .92, y, -.035);
      blade(timber, 2.11, .059, .085, .83, y+.27, .05);
    }
    blade(iron, .34, .48, .39, 0, 1.14, 0);
  }
  part(new THREE.CylinderGeometry(.56,.69,.63,12), iron, 0, 0, .17, 0, 0, Math.PI/2);
  part(new THREE.CylinderGeometry(.26,.31,.18,12), 0xc29152, 0, 0, .53, 0, 0, Math.PI/2);
  const rotor = bake('Vale mill • sails');
  rotor.position.set(0, 11.53, 6.05);
  rotor.rotation.z = .61;
  intact.add(rotor);
  intact.rotation.y = -.28;

  // The floor stays open in cutaway mode so garrisoned units are visible.
  tier(0x8f826e, 4.81, 4.72, -.04, .43);
  for (let i = 1; i < 24; i++) {
    const a = i * tau/24 - .28;
    box(plaster, 1.23, 1.21, .56, 4.36*Math.sin(a), .66, 4.36*Math.cos(a), a);
  }
  const cutaway2 = bake('Vale mill • open floor');

  tier(0x756655, 4.84, 4.06, .31, 1.04);
  for (let i = 0; i < 73; i++) {
    const a = i * 2.4, r = .59 * Math.sqrt(i);
    box(i%3 ? 0xb9a585 : tiles[i%5], 1.25, .88, .76, r*Math.sin(a), 1.6-.27*r, r*Math.cos(a), a, i*.17, i);
  }
  for (let i = 0; i < 6; i++) box(oak, .24, 5.4, .28, Math.sin(i)*3, 1.22, Math.cos(i)*3, i, 1.31+i*.09);
  return { intact, cutaway2, rubbled: bake('Vale mill • collapsed tower'), rotor };
}
