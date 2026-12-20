// Broken stretches of shingle and sparse reed beds on the margins of the
// existing watercourse. The dry lanes on either side of each crossing stay clear.
export function addRiparianDetails(THREE, group, map) {
  let seed = 0x6f412b9;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const gravel = new THREE.IcosahedronGeometry(1, 0);
  const stoneMat = new THREE.MeshLambertMaterial();
  const reedMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const positions = [], colors = [];
  // Each hummock shares a dark, dense base with ochre blades and pale seed heads.
  for (let i = 0; i < 14; i++) {
    const theta = i * 2.4;
    const x = Math.cos(theta), z = Math.sin(theta);
    const r = 0.12 + random() * 0.38;
    const h = 0.58 + random() * 0.72;
    const tipX = x * (r + .32) + .17, tipZ = z * (r + .32);
    positions.push(x*r - z*.11, -.14, z*r + x*.11,
                   x*r + z*.11, -.14, z*r - x*.11, tipX, h, tipZ);
    colors.push(.14,.12,.07, .29,.21,.09, 1,.93,.64);
    if (i % 3 === 0) {
      positions.push(tipX-.07, h-.17, tipZ+.04, tipX+.06, h-.16, tipZ-.04, tipX+.1, h+.12, tipZ);
      colors.push(.62,.40,.21, .88,.62,.25, 1,.93,.75);
    }
  }
  const hummock = new THREE.BufferGeometry();
  hummock.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hummock.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  hummock.computeVertexNormals();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const { minX, maxX } = map.MAP_BOUNDS;
  // Spatial groups cull together. Avoid one draw call per clump or per stone.
  for (let start = minX; start < maxX; start += 160) {
    const stones = [], reeds = [];
    for (const side of [-1, 1]) {
      for (let ax = start + random() * 12; ax < start + 160; ax += 10 + random() * 28) {
        if (Math.abs(ax) < 19 || Math.abs(ax + 312) < 20) continue;
        const reach = 3 + random() * 5;
        const turn = 3 - 6 * random();
        const plant = random() < .57;
        const count = 16 + Math.floor(26 * random());
        for (let i = 0; i < count; i++) {
          const t = random();
          const x = ax + turn * t + (random() - .5) * (1.1 - t * .65) * 11;
          if (x <= minX + 1.5 || x >= maxX - 1.5 || Math.abs(x) < 13 || Math.abs(x + 312) < 13) continue;
          const offset = 5 - t * reach + (random() - .5) * 2.7;
          const z = map.getRiverZCenter(x) + side * (map.getRiverHalfWidth(x) + offset);
          const reed = plant && offset > .4 && random() > .16;
          const scale = reed ? .42 + random() * .87 : .22 + random() ** 3 * 1.38;
          const y = map.getGroundElevationAt(x, z);
          if (y + scale * .4 < .045) continue;
          (reed ? reeds : stones).push({ x, y, z, scale });
        }
      }
    }
    for (const items of [stones, reeds]) {
      if (!items.length) continue;
      const rock = items === stones;
      const mesh = new THREE.InstancedMesh(rock ? gravel : hummock, rock ? stoneMat : reedMat, items.length);
      const tones = rock ? [0x524c44,0x7a7165,0x877e70,0x655c4b] : [0xbda455,0x9a8a4d,0x9e984d,0xb58d52];
      mesh.name = rock ? 'bank-shingle' : 'bank-reeds';
      mesh.receiveShadow = true;
      mesh.castShadow = rock;
      items.forEach(({x,y,z,scale}, i) => {
        dummy.position.set(x,y,z);
        dummy.rotation.set(rock ? random() * .2 : 0, random() * Math.PI * 2, random() * .18);
        dummy.scale.set(scale, scale * (rock ? .24 + random() * .26 : .96), scale * (.52 + random() * .45));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, color.setHex(tones[Math.floor(random() * tones.length)]));
      });
      group.add(mesh);
    }
  }
}
