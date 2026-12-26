// The two secondary spans share a reinforced deck, but were built at different
// times. Local X follows the crossing. All heights below are relative to deckY.
import * as THREE from 'three';
import { Batch } from './laurelCamp.js';
import { sampleRiver, roadPolylines } from './laurelGateData.js';

function texture(data, w, h) {
  const map = new THREE.DataTexture(data, w, h);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Bake the expansion gaps, faded paint, wheel paths and saw-cut repairs once,
// in metres. All share the same surface, even in the distant overhead view.
function roadSkin(c, town, random) {
  const w = 768, h = 320;
  const data = new Uint8ClampedArray(w * h * 4);
  // The spur curves a little where it meets the town landing. Follow the
  // grade's centre stripe at both ends without narrowing the actual slab.
  const line = town ? roadPolylines.mynattSpur : roadPolylines.bypass;
  const mid = line.findIndex(p => p.x === c.x && p.z === c.z);
  const slope = [line[mid-1], line[mid+1]].map(p => {
    const dx = p.x - c.x, dz = p.z - c.z;
    return (dz*c.cos - dx*c.sin) / (dx*c.cos + dz*c.sin);
  });
  for (let j = 0; j < h; j++) {
    const z = (.5 - (j + .5) / h) * c.width;
    const shoulder = Math.abs(z);
    const wheels = Math.min(Math.abs(shoulder - 1.79), Math.abs(shoulder - 3.63));
    const rubber = Math.max(0, 1 - 2.2 * wheels);
    for (let i = 0; i < w; i++) {
      const x = ((i + .5) / w - .5) * c.length;
      const p = (j * w + i) * 4;
      const cloud = Math.sin(x * .88 + z) + Math.cos(2 * z - x * .48) + Math.sin(x * 4.7 + z * 3.1);
      const grain = random() * 35 + cloud * 4.6;
      let grey = (town ? 56 : 68) + grain - 13 * rubber - Math.max(0, shoulder - 4.6) * 22;
      const patch = Math.min(Math.max(Math.abs(x + 4.9) - 2.2, Math.abs(z - 2) - 1.12),
        Math.max(Math.abs(x - 7.6) - 1.35, Math.abs(z + 3.4) - .81)) + cloud * .025;
      if (patch < 0) grey *= patch > -.08 ? .4 : .68;
      const end = c.halfLength - Math.abs(x);
      const paint = .61 * Math.min(1, Math.max(0, .55 + .22 * cloud + random() * .55));
      const offset = x * slope[x < 0 ? 0 : 1];
      const center = Math.abs(Math.abs(z - offset) - .133) < .072;
      const edge = Math.abs(Math.abs(z - offset * .46) - 5.35) < .072;
      if (end < 1.3 || Math.abs(x) < .036) grey *= .87;
      const gap = Math.abs(end - 1.29);
      const amount = (center || edge) && gap > .13 ? paint : 0;
      if (gap < .12) grey = gap < .055 ? 28 : 108;
      data[p] = grey + amount * (226 - grey);
      data[p+1] = grey + amount * ((center ? 174 : 218) - grey);
      data[p+2] = grey - 3 + amount * ((center ? 64 : 196) - grey);
      data[p+3] = 255;
    }
  }
  const map = texture(new Uint8Array(data.buffer), w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function buildRoadSpan(parent, c) {
  const town = c.id === 'c3_town_bridge';
  let seed = town ? 4451 : 3141;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(c.length, c.width),
    new THREE.MeshStandardMaterial({ map: roadSkin(c, town, random), roughness: .9 }));
  deck.name = 'bridge-deck';
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = c.deckY;
  deck.receiveShadow = true;
  parent.add(deck);

  const parts = new Batch(), cube = new THREE.BoxGeometry(), column = new THREE.CylinderGeometry(1,1,1,10);
  const frame = new THREE.Object3D();
  function part(x,y,z,w,h,d,color,shape = cube) {
    frame.position.set(x, c.deckY + y, z);
    frame.scale.set(w,h,d);
    frame.updateMatrix();
    parts.add(shape, frame.matrix, color);
  }
  const sides = [-1, 1], edge = c.halfWidth - .41;
  const concrete = 0x847f74, coping = 0x958d7e, steel = 0x586364, rust = 0x804c32;
  const bed = sampleRiver(c.x,c.z).bedY - c.deckY - 1;
  // Cast slab, paired end seats, girder webs and haunched central cap.
  part(0, -.21, 0, c.length, .415, c.width, concrete);
  for (const sign of sides) {
    const x = sign * (c.halfLength - 1.82);
    part(x, (bed - .41) / 2, 0, 3.6, -.41 - bed, c.width + .32, 0x746d60);
    part(x - sign * 1.68, -.69, 0, .55, .56, c.width + .4, concrete);
    for (const side of sides) {
      const z = side * (c.halfWidth - .18);
      part(x, (bed - .41) / 2, z, 3.68, -.41 - bed, .82, 0x8c8270);
    }
  }
  const span = c.length - 6.8;
  for (const z of [-5.77,-2.88,0,2.88,5.77]) {
    part(0,-.68,z,span,.54,.14,town ? 0x67615a : steel);
    part(0,-.92,z,span,.09,.36,town ? 0x746f66 : 0x455050);
    for (let i = -5; i <= 5; i++) part(i * span / 11,-.67,z,.074,.49,.32,i === 3 ? rust : steel);
  }
  part(0,-1.12,0,1.7,.34,c.width-.42,concrete);
  for (const z of [-4.72,0,4.72]) {
    part(0,(bed - 1.26)/2,z,.61,-1.26-bed,.61,0x736e62,column);
    part(0,-1.4,z,.77,.3,.77,concrete,column);
    part(0,bed + .6,z,.78,1.2,.78,0x4c5046,column);
  }

  for (const side of sides) {
    const z = side * edge;
    part(0,.088,z,c.length,.19,.82,concrete);
    // Scuppers under the curbs and corresponding steel drain grates.
    for (const x of [-10, -4, 4, 10]) {
      part(x,-.19,side * c.halfWidth,.52,.15,.022,0x292b25);
      part(x,.007,z - side * .58,.57,.018,.34,0x2c302b);
      for (let i = -2; i <= 2; i++) part(x + .1*i,.021,z - side*.58,.036,.02,.33,steel);
    }
    if (town) {
      // Three staggered courses of local fieldstone under capped coping.
      const rocks = [0x776e68,0x716b60,0x787877,0x565451,0x867867,0x796a60];
      part(0,.55,z,c.length,.78,.53,0x50493f);
      for (let row = 0; row < 4; row++) {
        let x = -c.halfLength;
        while (x < c.halfLength) {
          let width = .61 + random() * .74;
          if (x + width > c.halfLength - .4) width = c.halfLength - x;
          const cap = row === 3;
          part(x + width/2,cap ? 1.005 : .308 + row * .25,z,width - .022,
            cap ? .144 : .225,cap ? .78 : .58 + .09 * random(),
            cap ? coping : rocks[Math.floor(random() * rocks.length)]);
          x += width;
        }
      }
      for (const sign of sides) {
        const x = sign * (c.halfLength - .45);
        part(x,.61,z,.86,1.22,.79,0x776a5c);
        part(x,1.24,z,.91,.13,.82,coping);
      }
    } else {
      // Replacement open steel rails, bolted base plates and amber markers.
      for (let i = 0; i <= 16; i++) {
        const x = (i/16 - .5) * (c.length - .68);
        part(x,.217,z,.41,.08,.42,0x504537);
        part(x,.66,z,.166,.9,.173,steel);
        part(x,.78,z-side*.11,.34,.24,.12,i%5 ? steel : rust);
        if (!(i % 4)) {
          part(x,1.17,z,.135,.23,.14,0x4d4741);
          part(x,1.22,z,.146,.094,.152,0xffb142);
        }
      }
      for (const y of [.49,.75,1.055]) {
        part(0,y,z-side*.177,c.length,.144,.141,0xa5aaa1);
        part(0,y-.058,z-side*.18,c.length,.045,.17,0x5a6361);
      }
      for (const sign of sides) {
        const x = sign * (c.halfLength - .36);
        part(x,.51,z,.65,.98,.73,concrete);
        for (const y of [.38,.68,.98]) part(x + sign*.33,y,z,.03,.124,.68,0xe7b545);
      }
    }
  }
  const grit = new Uint8Array(128 * 128 * 4);
  for (let p = 0; p < grit.length; p += 4) {
    grit[p] = grit[p+1] = grit[p+2] = 251 - 97 * random() ** 2;
    grit[p+3] = 255;
  }
  const stone = texture(grit,128,128);
  parts.mount(parent, town ? 'river-road-masonry' : 'y-merge-steelwork',
    new THREE.MeshStandardMaterial({ vertexColors:true, map:stone, roughness:.83, bumpMap:stone, bumpScale:.035 }));
  cube.dispose();
  column.dispose();
}
