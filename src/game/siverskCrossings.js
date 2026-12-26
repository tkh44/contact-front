// Engineering details are static and batched by crossing. The deck bounds,
// surface height and landing aprons are shared with pathfinding.
import * as THREE from 'three';
import { PONTOON_BOUNDS, getGroundElevationAt as ground } from './mapData.js';

function batch(parent, name) {
  const pieces = [];
  const transform = new THREE.Object3D();
  function block(x, y, z, w, h, d, color, yaw = 0, pitch = 0, roll = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(pitch, yaw, roll, 'YXZ');
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    pieces.push({ color, matrix: transform.matrix.clone() });
  }
  function build() {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ roughness: .79, metalness: .16 }), pieces.length);
    mesh.name = name;
    const paint = new THREE.Color();
    pieces.forEach(({matrix, color}, index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, paint.setHex(color));
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { block, build };
}

function ribbonBridge(parent) {
  const { block, build } = batch(parent, 'pine-ridge-pontoon');
  const { centerX: x, minZ, maxZ, deckY: y, minX, maxX } = PONTOON_BOUNDS;
  const steel = 0x343933, worn = 0x6c7059, white = 0xbfb992, black = 0x292c2b;
  const bay = 4, width = maxX - minX;
  for (let i = 0; i < (maxZ-minZ)/bay; i++) {
    const z = minZ + bay * (i+.5);
    const end = i === 0 || z > maxZ - bay;
    const body = [0x515647, 0x535844, 0x434a3d, 0x4a503f, 0x545847][i%5];
    // Shallow box hulls with tapered bow and stern, folding outer walkways,
    // wheel runners and a drainage gap at each hinge.
    block(x, y-.89, z, width+.8, 1.42, bay-.11, body);
    block(x, y-.11, z, width, .22, bay-.035, end ? 0x77674f : worn);
    for (const side of [-1,1]) {
      block(x+side*(width/2+.48), y-.78, z, .88, .89, bay-.21, body, 0, 0, -.64*side);
      block(x+side*5.82, y+.006, z, 1.88, .036, bay-.09, body);
      block(x+side*6.77, y+.108, z, .20, .23, bay-.08, steel);
      block(x+side*4.82, y+.085, z, .19, .18, bay-.27, i%3 === 0 ? white : steel);
      block(x+side*1.54, y+.007, z, 1.42, .024, bay-.08, [0x555748,0x5c5d4e,0x4d5144][i%3]);
      block(x+side*3.83, y+.01, z-bay*.42, .68, .046, .26, black);
      block(x+side*3.83, y+.041, z-bay*.42, .51, .03, .095, worn);
      for (let rib = -4; rib <= 4; rib++) {
        block(x+side*1.54, y+.023, z+rib*.42, 1.38, .035, .065, worn);
      }
      if (i%2 === 0) {
        block(x+side*6.67, y+.47, z-bay*.4, .108, .96, .108, steel);
        block(x+side*6.67, y+.94, z-bay*.4, .14, .13, .14, i%4 ? white : 0xe4ae4f);
      }
      if (end) {
        for (let j = -2; j<=2; j++) {
          block(x+side*4.96, y+.134, z+j*.65, .34, .12, .35, j%2 ? 0xd9ad48 : black);
        }
      }
    }
    if (i%2) block(x, y+.015, z, .12, .032, 2.3, white);
  }
  for (const side of [-1,1]) {
    for (const h of [.57,.88]) block(x+side*6.67, y+h, 4, .053, .053, maxZ-minZ, steel);
    for (const bank of [-1,1]) {
      const z = bank < 0 ? minZ : maxZ;
      const ax = x+side*8.4, az = z + bank*4.7;
      const elevation = ground(ax,az);
      block(ax, elevation+.69, az, .2, 1.95, .24, steel);
      block(ax, elevation+1.45, az, .76, .65, .09, black);
      block(ax, elevation+1.45, az, .53, .53, .12, 0xe9c870, 0, 0, Math.PI/4);
      block(ax, elevation+1.45, az, .28, .19, .15, steel);
      block(x+side*5.72, y-.38, z, 2.62, .7, 1.7, 0x686357);
    }
  }
  build();
}

function railBed(parent) {
  const { block, build } = batch(parent, 'western-freight-line');
  const x = -326;
  for (const side of [-1,1]) {
    // Broken masonry behind each pier. Rails and ties follow the rolling
    // contour inland, disappearing beneath the old approach road.
    const shore = side*39;
    block(x, ground(x,shore)-.44, shore, 6.8, 1.28, 2.5, 0x696357);
    block(x, ground(x,shore)+.19, shore, 7.2, .23, 2.8, 0x8d8879);
    for (let i=0; i<147; i++) {
      const z = side*(40+i);
      const h = ground(x,z);
      const pitch = Math.atan((ground(x,z-.5)-ground(x,z+.5)));
      const roll = Math.atan((ground(x+.5,z)-ground(x-.5,z)));
      block(x, h-.097, z, 4.43, .24, 1.03, [0x645f50,0x706756,0x6f6a5c][i%3], 0, pitch, roll);
      if ((i+side*3)%17 === 0 || (i>96 && i<100)) continue;
      block(x, h+.065, z, 3.28, .18, .32, i%3 ? 0x4b372b : 0x544231, .025*Math.sin(i), pitch, roll);
      for (const rail of [-1,1]) {
        if ((i+rail*7)%53 === 0) continue;
        const rx = x+.81*rail;
        block(rx, ground(rx,z)+.177, z, .134, .162, 1.03, 0x725549, 0, pitch);
      }
    }
  }
  build();
}

export function buildSiverskCrossings(parent) {
  ribbonBridge(parent);
  railBed(parent);
}
