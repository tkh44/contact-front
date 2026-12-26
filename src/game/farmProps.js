import { nearEarthwork } from './earthworks.js';
import { parcels } from './farmland.js';
import { isOrchard, isAxle, mapId } from './scenario.js';
import { hedgeAt } from './hedges.js';
import { nearRoad, yards } from './yardArt.js';

// A short bonnet, narrow front wheels and a canvas sun roof distinguish
// parked civilian tractors from the playable armoured vehicles at map scale.
export function farmTractor(beam, paint) {
  const steel = 0x494439, tire = 0x282722, cream = 0xb49e76;
  beam(0,.83,0,.89,.48,3.86,steel);
  beam(0,.48,-1.9,.26,.78,.22,steel);
  beam(0,.3,-2.12,.23,.14,.67,steel);
  beam(0,1.34,1.03,1.29,.94,2.33,paint);
  beam(0,1.35,2.21,1.15,.75,.08,steel);
  beam(0,.79,2.35,1.77,.2,.23,steel);
  for (let i=0; i<6; i++) beam(0,1.08+i*.106,2.26,.91,.042,.04,0x84796a);
  beam(.44,2.23,.65,.135,1.52,.135,steel,0,0,true);
  beam(.44,2.98,.65,.25,.09,.26,steel,.24);
  beam(0,1.42,-.9,.83,.18,.71,tire);
  beam(0,1.73,-1.22,.83,.67,.15,tire,-.16);
  beam(0,1.79,-.22,.45,.086,.45,steel,.49,0,true);
  beam(0,1.49,-.09,.095,.62,.095,steel,-.45);
  for (const s of [-1,1]) {
    for (const [z,r,spacing,w] of [[-1.16,.93,1.08,.49],[1.53,.56,.97,.32]]) {
      beam(s*spacing,r-.02,z,r*2,w,r*2,tire,0,Math.PI/2,true);
      beam(s*(spacing+w/2),r-.02,z,r*1.18,.091,r*1.18,cream,0,Math.PI/2,true);
      beam(s*(spacing+w/2+.06),r-.02,z,r*.59,.115,r*.59,paint,0,Math.PI/2,true);
    }
    beam(s*1.04,1.97,-1.14,.7,.13,1.66,paint);
    beam(s*.78,1.06,-.19,.63,.11,.53,steel);
    for (const z of [-1.69,-.06]) beam(s*.7,2.16,z,.085,1.97,.085,steel);
    beam(s*.66,1.55,2.12,.235,.14,.235,cream,Math.PI/2,0,true);
    beam(s*.67,1.17,-2.02,.28,.15,.105,0x963920);
  }
  beam(0,3.18,-.88,1.91,.16,2.04,cream,.046);
  beam(0,3.28,-.88,1.53,.08,1.66,paint,.046);
}

// Rural set dressing only. Each implement is a single reusable, vertex-painted
// mesh. Placement follows the field rows and never enters the navigation data.
export function addFarmProps(THREE, worldGroup, map) {
  const { sin, cos, PI } = Math;
  const ground = map.getGroundElevationAt;
  let seed = 122172;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cube = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(.5, .5, 1, 12);
  const taper = new THREE.CylinderGeometry(.23, .53, 1, 10);
  const paint = new THREE.Color();
  const transform = new THREE.Object3D();
  const point = new THREE.Vector3();
  const models = new Map();
  const iron = 0x413d34, rubber = 0x252825, straw = 0xc09a58, linen = 0xe0bd77;

  function model(name, build) {
    const positions = [], colors = [], indices = [];
    function part(shape, color, x, y, z, w, h, d, pitch = 0, yaw = 0, roll = 0) {
      transform.position.set(x, y, z);
      transform.rotation.set(pitch, yaw, roll, 'YXZ');
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      paint.setHex(color);
      const offset = positions.length / 3;
      const xyz = shape.attributes.position;
      for (let i = 0; i < xyz.count; i++) {
        point.fromBufferAttribute(xyz, i).applyMatrix4(transform.matrix);
        positions.push(point.x, point.y, point.z);
        colors.push(paint.r, paint.g, paint.b);
      }
      for (const index of shape.index.array) indices.push(index + offset);
    }
    build(part);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    models.set(name, { geometry, instances: [] });
  }

  // Rolls have compressed dark edges, concentric cores, two lines of baling
  // twine and the occasional tuft catching the sun above the cylinder.
  function roll(part, x, y, z, tone) {
    part(tube, tone, x, y, z, 1.52, 1.7, 1.52, PI / 2);
    for (const side of [-1, 1]) {
      part(tube, 0x816339, x, y, z + side * .47, 1.555, .044, 1.555, PI / 2);
      part(tube, 0xa37c47, x, y, z + side * .853, 1.32, .022, 1.32, PI / 2);
      part(tube, linen, x, y, z + side * .87, .98, .02, .98, PI / 2);
      part(tube, 0x8f6b36, x, y, z + side * .88, .42, .018, .42, PI / 2);
    }
    for (let i = 0; i < 10; i++) {
      const a = (random() - .5) * 2.65;
      part(cube, i % 2 ? linen : 0x937348, x + .755 * sin(a), y + .755 * cos(a),
        z + (random() - .5) * 1.56, .24 + random() * .32, .027, .04, .03, .12, -a);
    }
  }
  model('hay-roll', p => roll(p, 0, .73, 0, straw));
  model('stacked-hay', p => {
    roll(p, -.8, .73, 0, straw);
    roll(p, .8, .73, 0, 0xb99356);
    roll(p, 0, 2.06, .07, linen);
    // Oilcloth draped over the highest roll, lashed down at both ends.
    for (let i = -5; i <= 5; i++) {
      const a = i * .17;
      p(cube, i % 3 === 0 ? 0x596258 : 0x646d5e, .82 * sin(a), 2.06 + .82 * cos(a),
        .06, .16, .075, 2.05, 0, 0, -a);
    }
    for (const s of [-1, 1]) {
      p(cube, 0x535c51, s * 1.03, 2.22, .06, 1.22, .065, 2.05, 0, 0, -s * .69);
      for (const j of [-1, 1]) p(cube, 0x72654d, s * 1.71, .92, j * .88, .038, 2, .034, 0, 0, s * .21);
    }
  });
  model('hayrick', p => {
    p(tube, 0xb49456, 0, .56, 0, 3.06, 1.22, 2.68);
    p(taper, 0xd3b475, 0, 1.69, 0, 3.3, 1.42, 2.96);
    p(taper, 0xbb954c, 0, 2.57, 0, 1.62, .6, 1.39);
    p(cube, iron, 0, 2.61, 0, .12, 1.22, .12);
    for (let j = 0; j < 27; j++) {
      const a = j * 2.4;
      p(cube, j % 3 ? straw : 0x886b3e, 1.235 * sin(a), 1.6 + random() * .28,
        1.12 * cos(a), .09, 1.52, .108, -.57, a);
    }
  });
  model('windrow', p => {
    for (let i = 0; i < 10; i++) {
      const h = .15 + random() * .17;
      p(taper, i % 3 ? 0xb79958 : 0xc5a464, (random() - .5) * .21,
        h * .34, i * .86 - 3.87, .97 + random() * .58, h, 1.64);
    }
  });

  function wheels(p, z, spacing, color) {
    p(cube, iron, 0, .48, z, spacing * 2, .16, .14);
    for (const s of [-1, 1]) {
      p(tube, rubber, s * spacing, .48, z, .99, .33, .99, 0, 0, PI / 2);
      p(tube, color, s * (spacing + .17), .48, z, .58, .045, .58, 0, 0, PI / 2);
      p(tube, iron, s * (spacing + .22), .48, z, .19, .09, .19, 0, 0, PI / 2);
    }
  }
  model('grain-trailer', p => {
    const green = 0x50655b;
    wheels(p, -1.21, 1.05, 0xa28961);
    wheels(p, 1.21, 1.05, 0xa28961);
    p(cube, iron, 0, .74, 0, 1.9, .28, 4.57);
    p(cube, 0x88704c, 0, 1.05, 0, 2.44, .16, 4.67);
    p(cube, iron, 0, .49, 2.95, .17, .18, 2.3, .18);
    for (const s of [-1, 1]) {
      p(cube, green, s * 1.18, 1.48, 0, .12, .85, 4.67);
      p(cube, green, 0, 1.48, s * 2.29, 2.32, .84, .12);
      for (let j = -2; j <= 2; j++) p(cube, 0x435248, s * 1.26, 1.46, j * 1.12, .085, .92, .125);
      p(cube, 0x92855d, s * 1.178, 1.926, 0, .14, .06, 4.73);
      p(cube, 0x963f2e, s * .97, .87, -2.32, .28, .18, .08);
    }
    for (let j = 0; j < 6; j++) p(cube, j % 2 ? 0x695532 : 0x544334, j * .36 - .9, 1.142, 0, .037, .032, 4.55);
  });
  model('disc-harrow', p => {
    const rust = 0x91482e;
    wheels(p, -.75, 2.22, 0xb99969);
    p(cube, rust, 0, .68, 1.64, .2, .18, 3.41, .145);
    for (const s of [-1, 1]) {
      p(cube, rust, .95 * s, .82, 1.15, .17, .19, 2.55, .1, -s * .83);
      p(cube, rust, s * 1.62, .75, 0, .22, .2, 2.46);
      p(cube, rust, 0, .77, s * .88, 4.7, .19, .2);
      for (let i = -5; i <= 5; i++) p(tube, i % 3 ? iron : 0x59483a, i * .41, .32, s * .84, .7, .076, .7, 0, s * .39, PI / 2);
    }
  });
  model('oil-drums', p => {
    for (let i = 0; i < 3; i++) {
      const x = i === 2 ? 0 : i ? -.38 : .38, z = i === 2 ? -.4 : .29;
      p(tube, [0x815039,0x535e59,0x786f57][i], x, .46, z, .64, .93, .64);
      for (const y of [.24, .66, .93]) p(tube, iron, x, y, z, .674, .032, .674);
      p(tube, 0x87785c, x + .16, .964, z, .09, .024, .09);
    }
  });
  model('post-box', p => {
    p(cube, 0x6c5540, 0, .67, 0, .15, 1.48, .16);
    p(cube, 0x486376, 0, 1.36, 0, .58, .44, .29);
    p(cube, 0x373b36, 0, 1.61, 0, .66, .07, .41, .14);
    p(cube, 0xddc498, 0, 1.38, .156, .29, .099, .025);
  });

  const siversk = mapId === 'siversk';
  if (siversk) model('tractor', p => {
    farmTractor((x,y,z,w,h,d,color,pitch=0,roll=0,round=false) =>
      p(round ? tube : cube,color,x,y,z,w,h,d,pitch,0,roll),0x925037);
  });

  const buildings = map.INITIAL_BUILDINGS.map(b => {
    const angle = siversk ? b.rotY || 0 : 0;
    const c = Math.abs(cos(angle)), s = Math.abs(sin(angle));
    return {x:b.x,z:b.z,rx:(b.width*c+b.depth*s)/2,rz:(b.depth*c+b.width*s)/2};
  });
  const placed = [];
  const stagingWidth = isAxle || isOrchard ? 137 : 76;
  function place(name, x, z, angle, radius, scale = 1, hitch = null) {
    const r = radius * scale;
    if (siversk && (yards.some(([l,h,n,s]) => x>l-r && x<h+r && z>n-r && z<s+r) ||
        (z>154-r && z<235+r && Math.abs(x+143+Math.max(0,z-199)*10/36)<4+r) ||
        hedgeAt(x,z,r) || nearRoad(map,x,z,r,r,1))) return;
    if (nearEarthwork(x,z,r) || Math.abs(x) + r > 476 || Math.abs(z) + r > 316 ||
        (Math.abs(x) < stagingWidth + r && Math.abs(z) > map.SETUP_ZONES.orelia.minZ - r) || ground(x,z) < 1.7) return;
    if (buildings.some(b => Math.abs(b.x-x)<b.rx+r+2 && Math.abs(b.z-z)<b.rz+r+2) ||
        map.INITIAL_PROPS.some(p => (p.x-x)**2 + (p.z-z)**2 < (p.radius+r+2)**2) ||
        placed.some(p => p!==hitch && (p.x-x)**2 + (p.z-z)**2 < (p.r+r+.33)**2)) return;
    for (const [dx,dz] of [[0,0],[r,0],[-r,0],[0,r],[0,-r]]) {
      if (map.getTerrainTypeAt(x+dx, z+dz) !== 'field') return;
    }
    const c = cos(angle), s = sin(angle);
    const dx = (ground(x+c, z+s) - ground(x-c, z-s)) / 2;
    const dz = (ground(x-s, z+c) - ground(x+s, z-c)) / 2;
    transform.rotation.set(-Math.atan(dz), -angle, Math.atan(dx), 'YXZ');
    transform.position.set(x, ground(x,z) - .045, z);
    transform.scale.setScalar(scale);
    transform.updateMatrix();
    models.get(name).instances.push({ matrix: transform.matrix.clone(), tint: .76 + random() * .35 });
    const footprint = {x,z,r};
    placed.push(footprint);
    return footprint;
  }
  // Leave a pair of working implements at the field headlands, out of the
  // turning court. Place these before hay so the drawbars have a clear run.
  if (siversk) {
    for (const [x,z,a] of [[-129,197,-.09],[168,178,.06],[-102,113,1.48],[395,210,-1.61]]) {
      const tractor = place('tractor',x,z,a,2.94);
      // Only the tow vehicle may overlap the drawbar clearance circle.
      if (tractor) place('grain-trailer',x+sin(a)*6.28,z-cos(a)*6.28,a,4.13,1,tractor);
    }
  }
  for (const [i, [cx,cz,w,d,angle,crop]] of parcels.entries()) {
    const c = cos(angle), s = sin(angle);
    const at = (name, u, v, radius, extra = 0, scale = 1) =>
      place(name, cx + u*c - v*s, cz + u*s + v*c, angle + extra, radius, scale);
    const edge = (i % 2 ? 1 : -1) * (w/2 - 8);
    const end = (i % 3 ? 1 : -1) * (d/2 - 8);
    if (crop === 0) {
      // Partially baled fields: broken windrows alternate with offset runs.
      for (let x = -w/2 + 11; x < w/2 - 8; x += 15 + random() * 3) {
        const loose = random() < .36;
        for (let z = -d/2 + 9 + random() * 5; z < d/2 - 6; z += loose ? 10.3 : 22 + random()*9) {
          if (random() < .16) continue;
          if (loose) at('windrow', x, z, 4.6, 0, .8 + random() * .22);
          else at('hay-roll', x + random() - .5, z, 1.4, PI/2 + (random()-.5)*.38, .84 + random()*.31);
        }
      }
      for (let j = 0; j < (i % 3 ? 2 : 3); j++) at('stacked-hay', edge, end - Math.sign(end)*j*4.4, 2);
    } else if (crop === 2) {
      at('hayrick', edge, end, 1.87, random(), .95 + random()*.24);
      at('hayrick', edge, end - Math.sign(end)*5.5, 1.87, random(), .81);
    }
    if (i % 3 !== 0) {
      at(crop === 1 ? 'disc-harrow' : 'grain-trailer', -edge, end, 4.35, random()*.63 + (end > 0 ? PI : 0));
      at('oil-drums', -edge, end - Math.sign(end)*6, 1, random());
    }
  }
  // Old metal post boxes at farm entrances. Keep the highway verges clear.
  const entrances = isAxle
    ? [[-54,226],[69,152],[-171,94],[121,123],[-198,-54],[-243,-107],[177,-63],[258,-143]]
    : isOrchard
    ? [[-54,-10],[-127,57],[-127,127],[127,-127],[127,-57],[189,-11],[-202,12],[312,-12]]
    : [[-93,224],[-126,246],[151,211],[196,222],[-204,-223],[109,-248],[175,151],[-302,211]];
  for (const [x,z] of entrances) {
    place('post-box', x, z, (Math.abs(z) > 235 ? PI : 0) + .08, .75);
  }

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const [name, { geometry, instances }] of models) {
    if (!instances.length) continue;
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    mesh.name = 'farm-' + name;
    mesh.castShadow = mesh.receiveShadow = true;
    instances.forEach(({matrix, tint}, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, paint.setScalar(tint));
    });
    worldGroup.add(mesh);
  }
}
