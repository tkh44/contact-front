import { abutmentStone, strandMargins } from './siverskTown.js';
import { addRiverCraft } from './riverCraft.js';
import { createRubbleMaterial } from './rubbleSurface.js';

// The full approach is wider than the deck. Leave room for vehicles to turn
// on both banks, including the new eastern field bridge.
function approach(x) {
  return Math.abs(x) < 17 || Math.abs(x + 312) < 15 || (x > 258 && x < 294);
}

// The general verge pass also scatters along the river. Compact its still
// unuploaded batches in place, keeping colours paired with their transforms.
function clearBanks(THREE, group, open) {
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  for (const mesh of group.children) {
    const rock = mesh.name === 'river-gravel';
    if (!mesh.isInstancedMesh || (!rock && mesh.name !== 'verge-grass')) continue;
    let kept = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const x = matrix.elements[12], z = matrix.elements[14];
      if (Math.abs(z) < 80 && approach(x)) continue;
      // Let stretches of fine silt show through between the gravel fans.
      if (rock && Math.sin(x * .089 + z * .19) + Math.sin(x * .23) > .82) continue;
      if (!open(x, z)) continue;
      if (kept !== i) {
        mesh.setMatrixAt(kept, matrix);
        mesh.getColorAt(i, tint);
        mesh.setColorAt(kept, tint);
      }
      kept++;
    }
    mesh.count = kept;
    if (rock) mesh.castShadow = false;
  }
}

export function addRiparianDetails(THREE, group, map, roadMask) {
  const { minX, maxX, minZ, width } = map.MAP_BOUNDS;
  // Reuse the baked road and foundation distances, including yard tracks
  // which aren't speed modifiers in the simulation.
  const open = (x,z) => {
    if (roadMask) {
      const p = (Math.floor(z-minZ)*width + Math.floor(x-minX))*4;
      const data = roadMask.image.data;
      return data[p] > 140 && data[p+1] > 140 && data[p+2] > 149 && data[p+3] > 89;
    }
    const kind = map.getTerrainTypeAt(x,z);
    return (kind === 'water' || kind === 'field' || kind === 'forest') &&
      !map.INITIAL_BUILDINGS.some(b => Math.abs(b.x - x) < b.width / 2 + 4 &&
        Math.abs(b.z - z) < b.depth / 2 + 4);
  };
  clearBanks(THREE, group, open);
  const disposeBoats=addRiverCraft(group);
  let seed = 0x6f412b9;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const gravel = new THREE.IcosahedronGeometry(1, 0);
  // Flatten and weather the larger shale fragments. Smooth the strongest
  // facets and darken buried faces without increasing the rock count.
  const {position,normal}=gravel.attributes;
  const tones=[],p=new THREE.Vector3(),n=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    const vein=Math.sin(19*p.x+7*p.z+21*p.y);
    const tone=(1.06+.16*vein)*(.87+.13*p.y);
    tones.push(tone,tone,tone*.96);
    n.fromBufferAttribute(normal,i).lerp(p,.63).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
    position.setXYZ(i,p.x*(1+.16*vein),p.y*(.89+.17*vein),p.z*(.96-.11*vein));
  }
  gravel.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  const stoneMat = createRubbleMaterial();
  stoneMat.side = THREE.FrontSide;
  // The small stones in the original verge pass use the same texture and
  // normals. Their initial shared buffers have not reached the GPU yet.
  for(const mesh of group.children)if(mesh.name==='river-gravel'){
    mesh.geometry=gravel;
    mesh.material=stoneMat;
  }
  roadMask?.addEventListener?.('dispose',()=>{
    disposeBoats();
    stoneMat.dispose();
    gravel.dispose();
  });
  const reedMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const positions = [], colors = [];
  // Splayed outer leaves surround taller, upright rushes. Narrow brown
  // seed heads share the blade mesh and its per-clump tint.
  for (let i = 0; i < 14; i++) {
    const theta = i * 2.4;
    const x = Math.cos(theta), z = Math.sin(theta);
    const r = 0.12 + random() * 0.38;
    const stalk = i % 3 === 0;
    const h = (stalk ? 1.28 : .47) + random() * .63;
    const spread = r + (stalk ? .07 : .53);
    const tipX = x * spread + .17, tipZ = z * spread;
    positions.push(x*r - z*.11, -.14, z*r + x*.11,
                   x*r + z*.11, -.14, z*r - x*.11, tipX, h, tipZ);
    colors.push(.09,.08,.05, .28,.26,.14, 1,.94,.66);
    if (stalk) {
      positions.push(tipX-z*.075, h-.19, tipZ+x*.075, tipX+z*.075, h-.19, tipZ-x*.075, tipX+.06, h+.21, tipZ);
      colors.push(.54,.24,.08, .73,.35,.1, 1,.83,.57);
    }
  }
  const hummock = new THREE.BufferGeometry();
  hummock.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hummock.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  hummock.computeVertexNormals();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // Spatial groups cull together. Avoid one draw call per clump or per stone.
  for (let start = minX; start < maxX; start += 160) {
    const stones = [], reeds = [];
    for (const side of [-1, 1]) {
      for (let ax = start + random() * 12; ax < start + 160; ax += 9 + random() * 31) {
        if (approach(ax)) continue;
        const reach = 4 + random() * 5;
        const turn = 3 + 8 * random();
        const plant = random() < .58;
        const count = 19 + Math.floor(31 * random());
        const size = .68 + random() * .6;
        const green = random() < .55;
        for (let i = 0; i < count; i++) {
          const t = random();
          const x = ax + turn * t + (random() - .5) * (1.1 - t * .65) * 13;
          if (x <= minX + 2 || x >= maxX - 2 || approach(x)) continue;
          const offset = 5.5 - t * reach + (random() - .5) * 3.6;
          const z = map.getRiverZCenter(x) + side * (map.getRiverHalfWidth(x) + offset);
          if (!open(x,z)) continue;
          const reed = plant && offset > -1.6 && random() > .12;
          const scale = Math.min(1.8, size * (reed ? .63 + random() * .82 : .28 + random() ** 3 * 1.47));
          const y = map.getGroundElevationAt(x, z);
          if (y + scale * .35 < .06) continue;
          (reed ? reeds : stones).push({ x, y, z, scale, green, wet: offset < 2 });
        }
      }
    }
    // Preserve the original vegetation/stone stream outside the bridge.
    const ordinary = stones.length, originalReeds=reeds.length;
    if (start===-160 || start===0) {
      for (const bank of [-1,1]) {
        abutmentStone(map,stones,start===0?1:-1,bank);
        strandMargins(map,bank,start===0?1:-1,stones,reeds,open);
      }
    }
    for (const items of [stones, reeds]) {
      if (!items.length) continue;
      const rock = items === stones;
      const mesh = new THREE.InstancedMesh(rock ? gravel : hummock, rock ? stoneMat : reedMat, items.length);
      const tones = rock ? [0x524c44,0x7a7165,0x998b74,0x655c4b] : [0xbda455,0x9a8a4d,0xa39b56,0xb58d52];
      const rushes = [0x757a3f,0x878c43,0x6c763c,0x95a258];
      mesh.name = rock ? 'bank-shingle' : 'bank-reeds';
      mesh.receiveShadow = true;
      mesh.castShadow = rock;
      let resumeSeed;
      items.forEach(({x,y,z,scale,green,wet}, i) => {
        if (i===(rock?ordinary:originalReeds)) resumeSeed=seed;
        dummy.position.set(x,y,z);
        dummy.rotation.set(rock ? random() * .2 : 0, rock ? random() * 1.4 - .7 : random() * Math.PI * 2, random() * .18);
        dummy.scale.set(scale, scale * (rock ? .22 + random() * .29 : .96), scale * (.45 + random() * .51));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const palette = !rock && (green || wet) ? rushes : tones;
        color.setHex(palette[Math.floor(random() * palette.length)]);
        mesh.setColorAt(i, wet && rock ? color.multiplyScalar(.54) : color);
      });
      if (resumeSeed!==undefined) seed=resumeSeed;
      group.add(mesh);
    }
  }
}
