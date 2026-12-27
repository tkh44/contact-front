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

function gritMap(random) {
  const grit = new Uint8Array(128 * 128 * 4);
  for (let p = 0; p < grit.length; p += 4) {
    grit[p] = grit[p+1] = grit[p+2] = 251 - 97 * random() ** 2;
    grit[p+3] = 255;
  }
  return texture(grit,128,128);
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
  const stone = gritMap(random);
  parts.mount(parent, town ? 'river-road-masonry' : 'y-merge-steelwork',
    new THREE.MeshStandardMaterial({ vertexColors:true, map:stone, roughness:.83, bumpMap:stone, bumpScale:.035 }));
  cube.dispose();
  column.dispose();
}

// One continuous, mipmapped walking surface. Each cross-plank has its own
// grain direction and knot. Traffic scours the centre and leaves damp ends.
function boardwalk(random) {
  const boards = 100, pixels = 12, w = boards * pixels, h = 192;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < boards; i++) {
    const tone = 126 + 38 * random(), warm = 17 + 17 * random();
    const knot = random() * h * 2.4, centre = 3 + random() * 6, phase = random() * 7;
    const taper = .18 + .22*random();
    for (let j = 0; j < h; j++) {
      const edge = Math.min(j,h-1-j);
      const weather = Math.min(1,edge/55) * 18 - Math.max(0,26-edge) * 1.6
        + 6*Math.sin(.47*i + .06*j) + 4*Math.cos(.29*i - .09*j);
      for (let k = 0; k < pixels; k++) {
        const r = Math.hypot(k-centre,(j-knot)*taper);
        const u = k + Math.sin(phase+j*.08)*.3 + Math.max(0,4-r)*.52;
        const grain = 7*Math.sin(u*3+phase) + 5*Math.cos(u*7+j*.05);
        let y = tone + weather + grain + 23*(random()-.5);
        if (r < 1.7) y *= .65;
        if (k === 0) y *= .31;
        if (k === 1) y += 16;
        if ((edge === 16 || edge === 17) && (k === 3 || k === 9)) y *= .26;
        const p = 4*(j*w + i*pixels + k);
        data[p] = y;
        data[p+1] = y - warm;
        data[p+2] = y - warm*1.77;
        data[p+3] = 255;
      }
    }
  }
  const map = texture(new Uint8Array(data.buffer),w,h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function buildFootbridge(parent, c) {
  let seed = 228;
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(c.length,c.width),
    new THREE.MeshStandardMaterial({ map:boardwalk(random), roughness:.84 }));
  deck.name = 'bridge-deck';
  deck.rotation.x = -Math.PI/2;
  deck.position.y = c.deckY;
  deck.receiveShadow = true;
  parent.add(deck);

  const parts = new Batch(), cube = new THREE.BoxGeometry(), frame = new THREE.Object3D();
  function block(x,y,z,w,h,d,color,angle = 0, yaw = 0) {
    frame.position.set(x,c.deckY+y,z);
    frame.rotation.set(0,-yaw,angle);
    frame.scale.set(w,h,d);
    frame.updateMatrix();
    parts.add(cube,frame.matrix,color);
  }
  const sides = [-1,1], rail = c.halfWidth-.22;
  const iron = 0x303937, paint = 0x406061, rim = 0x75918b, oxide = 0x985739;
  const cap = 0xa99d87, wood = 0xbb8553;
  const radius = c.halfLength-1.5, pitch = radius/5;
  const rise = x => .16 + 3.65*(1-(x/radius)**2);

  // Open bowstring trusses. The lower tie and crossbeams carry the planks.
  block(0,-.10,0,c.length,.19,c.width,0x674834);
  for (let i=-5; i<=5; i++) block(i*pitch,-.39,0,.21,.38,c.width+.54,iron);
  for (const side of sides) {
    const z = side*c.halfWidth;
    block(0,-.23,z,c.length,.54,.19,paint);
    block(0,-.5,z,c.length,.09,.34,iron);
    block(0,.05,z,c.length,.09,.34,rim);
    for (const y of [.33,.68,1.06]) {
      block(0,y,side*rail,c.length,y===1.06 ? .125 : .062,.115,y===1.06 ? wood : iron);
    }
    for (let i=-5; i<=5; i++) {
      const x = i*pitch, y = rise(x);
      block(x,.55,side*rail,.095,1.1,.095,iron);
      block(x,(y-.19)/2,z,.16,y+.19,.17,paint);
      block(x,.02,z,.41,.42,.27,iron);
      if (i===5) continue;
      const y1 = rise(x+pitch), angle = Math.atan2(y1-y,pitch);
      const length = Math.hypot(pitch,y1-y);
      // Flanged upper chord, splice plates and inward-sloping diagonal webs.
      block(x+pitch/2,(y+y1)/2,z,length+.06,.33,.2,paint,angle);
      block(x+pitch/2,(y+y1)/2+.16,z,length+.05,.07,.34,rim,angle);
      block(x+pitch/2,(y+y1)/2-.16,z,length+.05,.07,.31,iron,angle);
      block(x,y+.19,z,.4,.095,.39,i%3 ? paint : oxide,angle);
      for (const offset of sides) {
        block(x,y+.251,z+offset*.11,.081,.052,.081,0xc5b38d,angle);
      }
      if (i !== -5 && i !== 4) {
        const top = i<0 ? y : y1;
        block(x+pitch/2,top/2,z,Math.hypot(pitch,top),.112,.125,iron,
          Math.atan2(i<0 ? -top : top,pitch));
      }
      block(x+pitch/2,.53,side*rail,.07,1.06,.07,iron);
    }
    // Return the handrails over the bearing seats to the stone newels.
    for (const sign of sides) {
      block(sign*(radius+.17),.53,side*rail,.13,1.06,.13,iron);
      block(sign*radius,-.58,z,.77,.23,.52,oxide);
    }
  }

  // Two high portals and a single pair of wind braces keep the squad visible.
  for (const sign of sides) {
    const x = sign*pitch, y = rise(x);
    block(x,y,0,.2,.26,c.width,paint);
    block(x,y+.13,0,.29,.053,c.width,rim);
    block(0,y,0,Math.hypot(pitch*2,c.width),.09,.10,iron,0,sign*Math.atan2(c.width,pitch*2));
    for (const side of sides) {
      block(x,y,side*c.halfWidth,.42,.46,.44,paint);
      block(x,y+.24,side*c.halfWidth,.3,.04,.32,oxide);
    }
  }

  // Staggered river stone under the bearings and four capped entry piers.
  const rock = [0x756f66,0x8c8175,0x645f58,0x998a75,0x716c69];
  const bed = sampleRiver(c.x,c.z).bedY-c.deckY-1;
  for (const sign of sides) {
    const footing = sign*(c.halfLength-2.18);
    block(footing,(bed-.69)/2,0,2.9,-bed-.69,c.width+.84,0x534e44);
    block(footing,-.8,0,3.09,.26,c.width+1.08,cap);
    for (let row=0; row<6; row++) {
      const n = row%2 ? 5 : 6, width = (c.width+.92)/n;
      for (let j=0; j<n; j++) {
        block(footing-sign*1.42,-1.1-row*.36,(j+.5-n/2)*width,
          .34+.11*random(),.341,width-.017,rock[Math.floor(random()*rock.length)]);
      }
    }
    for (const side of sides) {
      for (let row=0; row<4; row++) {
        for (let i=0; i<3; i++) {
          block(footing+sign*(i-1)*.93,-1.1-row*.36,side*(c.halfWidth+.42),
            .91,.34,.2,rock[Math.floor(random()*rock.length)]);
        }
      }
      const x = sign*(c.halfLength-.16), z = side*c.halfWidth;
      block(x,.15,z,.7,1.69,.68,0x504940);
      for (let i=0; i<5; i++) {
        block(x,.125+i*.246,z,.77,.227,.755,rock[Math.floor(random()*rock.length)]);
      }
      block(x,1.275,z,.87,.16,.87,cap);
      block(x,1.41,z,.48,.12,.48,iron);
      block(x,1.58,z,.31,.23,.31,0xe6ae55);
      block(x,1.72,z,.41,.08,.41,paint);
    }
  }
  const grit = gritMap(random);
  parts.mount(parent,'west-prong-truss',new THREE.MeshStandardMaterial({
    vertexColors:true,map:grit,bumpMap:grit,bumpScale:.024,roughness:.74,metalness:.1
  }));
  cube.dispose();
}
