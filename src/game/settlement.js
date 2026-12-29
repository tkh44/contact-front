import { rearGardens, brewery, nursery, barrow, busStop } from './siverskLanes.js';
import { crossingYards, matureCrown, plantTownMargins, bridgeWings, nearTowpath, riversideGroves, cornerRails, revetment } from './siverskTown.js';
import { nearEarthwork } from './earthworks.js';
import { hedgeAt } from './hedges.js';
import { nearRoad, yards, workshop, yardUtility, weatheredPaint } from './yardArt.js';
import { farmTractor } from './farmProps.js';

// Street furniture and planted yards are cosmetic. Avoid the simulation's
// garrison footprints and leave the entrance to every road and yard open.
export function addSettlement(THREE, worldGroup, map, kit, woodland=[]) {
  const { INITIAL_BUILDINGS: buildings, INITIAL_PROPS: cover, getGroundElevationAt: ground } = map;
  const cube = new THREE.BoxGeometry();
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 10);
  const matte = weatheredPaint(THREE);
  const sections = new Map();
  const screens = [];
  const transform = new THREE.Object3D();
  let seed = 17475;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pick = palette => palette[Math.floor(random() * palette.length)];
  function section(x, z) {
    const key = z > 0 ? (x > 100 ? 'mill' : 'farm') : x < -95 ? 'west' : 'town';
    if (!sections.has(key)) sections.set(key, { blocks: [], pipes: [], trees: [] });
    return sections.get(key);
  }
  const plots = [];
  const roofs = new Map();
  const orchards = [];
  const gates = [[-165,-131,[-136,-66,48,96]],[-97,-78,[-144,-65,63,108]]];
  const footprints = buildings.map(b => {
    const c = Math.abs(Math.cos(b.rotY || 0)), s = Math.abs(Math.sin(b.rotY || 0));
    return { x:b.x, z:b.z, rx:(c*b.width+s*b.depth)/2, rz:(s*b.width+c*b.depth)/2,
      sideways:s > .7, apartment:b.kind === 'apartment' };
  });
  function entry(x,z,rx,rz) {
    if (gates.some(([from,to,xs]) => z+rz>from && z-rz<to && xs.some(g=>Math.abs(x-g)<3.45+rx))) return true;
    if (z+rz>155 && z-rz<201 && Math.abs(x+143)<3.7+rx) return true;
    if (z+rz>111 && z-rz<140 && Math.abs(x-165)<3.6+rx) return true;
    return footprints.some(b => {
      const dx = Math.abs(x-b.x)-rx, dz = Math.abs(z-b.z)-rz;
      const front = b.apartment ? 5.8 : 2.7;
      return b.sideways ? dz<front && dx<b.rx+6 : dx<front && dz<b.rz+6;
    });
  }
  function clear(x,z,rx,rz,pad) {
    if (entry(x,z,rx,rz) || nearRoad(map,x,z,rx,rz,pad) ||
        footprints.some(b => Math.abs(b.x-x)<b.rx+rx+pad && Math.abs(b.z-z)<b.rz+rz+pad) ||
        cover.some(p => Math.max(0,Math.abs(p.x-x)-rx)**2 + Math.max(0,Math.abs(p.z-z)-rz)**2 < (p.radius+1)**2)) return false;
    const terrain = map.getTerrainTypeAt(x,z);
    return (terrain==='urban' || terrain==='field') && !nearEarthwork(x,z,Math.hypot(rx,rz)) &&
      !hedgeAt(x,z,Math.hypot(rx,rz));
  }
  const open = (x,z,r) => clear(x,z,r,r,.24);
  const occupied = (x,z,rx,rz,gap) =>
    plots.some(p => Math.abs(x-p.x)<p.rx+rx+gap && Math.abs(z-p.z)<p.rz+rz+gap) ||
    orchards.some(t => Math.abs(x-t.x)<rx+t.w*1.6 && Math.abs(z-t.z)<rz+t.w*1.6);

  function part(x, y, z, width, height, depth, color, yaw = 0, pitch = 0, roll = 0, round = false, destination = null) {
    transform.position.set(x, y, z);
    transform.rotation.set(pitch, yaw, roll, 'YXZ');
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    const batch = section(x, z);
    const pieces = destination ?? (round ? batch.pipes : batch.blocks);
    pieces.push({ matrix: transform.matrix.clone(), color });
  }

  // A slab follows the local slope, particularly on the mill embankment.
  function slab(x, z, width, depth, top, color, yaw = 0) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const dx = (ground(x + cs, z - sn) - ground(x - cs, z + sn)) / 2;
    const dz = (ground(x + sn, z + cs) - ground(x - sn, z - cs)) / 2;
    part(x, ground(x, z) + top - .14, z, width, .28, depth, color, yaw, -Math.atan(dz), Math.atan(dx));
  }

  const foliage = [0xc3bb88, 0xa49761, 0xa88757, 0xc5c79b, 0x939f71, 0x819264];
  function plant(x, z, h, w) {
    if (!kit || !open(x,z,w*1.7) || occupied(x,z,w,w,.3)) return;
    const trees = section(x, z).trees;
    if (trees.some(t => (x-t.x)**2 + (z-t.z)**2 < (1.5*(w+t.w))**2)) return;
    const tree = { x, z, w, h, yaw: random() * Math.PI * 2, color: pick(foliage) };
    trees.push(tree);
    orchards.push(tree);
  }

  // Cast concrete pedestals, painted iron, a cantilevered sodium lamp and
  // weathered shade. Offset these from the existing overhead distribution line.
  function light(x, z, yaw) {
    if (!open(x,z,.4) || occupied(x,z,.4,.4,.4)) return;
    plots.push({x,z,rx:.38,rz:.38});
    const y = ground(x, z);
    const arm = (reach, level, width, height, length, color, pitch = 0) =>
      part(x + Math.sin(yaw)*reach, y + level, z + Math.cos(yaw)*reach,
        width, height, length, color, yaw, pitch);
    const iron = pick([0x494c49, 0x616667, 0x505958]);
    part(x, y + .46, z, .58, 1.06, .58, 0x99917e);
    part(x, y + 3.7, z, .21, 5.68, .21, iron, 0, 0, 0, true);
    arm(.58, 6.79, .145, .15, 1.4, iron, -.48);
    arm(1.48, 7.09, .15, .15, .94, iron);
    arm(2.19, 7.1, .56, .22, 1.13, 0x535551);
    arm(2.19, 6.96, .49, .12, 1.00, 0xddd0ac);
  }

  const paving = [0x585650, 0x595851, 0x55544f, 0x605c55, 0x5b5952];
  for (const road of map.ROAD_SEGMENTS) {
    if (road.kind !== 'cobblestone') continue;
    const { x1, z1, x2, z2, halfWidth } = road;
    const length = Math.hypot(x2-x1, z2-z1);
    const dx = (x2-x1)/length, dz = (z2-z1)/length;
    const yaw = Math.atan2(dx, dz);
    for (const sign of [-1,1]) {
      let missing = 0;
      for (let i = 0; i < Math.floor(length / 2.45); i++) {
        const along = (i+.5)*2.45;
        const x = x1 + dx*along + dz*sign*(halfWidth+1.17);
        const z = z1 + dz*along - dx*sign*(halfWidth+1.17);
        if (x < -236 || x > 130 || z < -203 || !clear(x,z,dx ? 1.22 : .87,dx ? .87 : 1.22,.12)) continue;
        if (random()<.035) missing = 1+Math.floor(random()*3);
        if (missing>0) { missing--; continue; }
        const broken = random() < .12;
        slab(x,z,1.72,2.418,broken ? .038 : .074,broken ? 0x4e4b44 : pick(paving),yaw);
        const cx = x - dz*sign*.985, cz = z + dx*sign*.985;
        if (!broken) slab(cx,cz,.22,2.414,.105,pick([0x6b675f,0x66635c,0x6e6a60]),yaw);
        if (sign < 0 && i % 14 === 3) light(x, z, yaw + Math.PI/2);
        if (i % 5 === 2 && random() < .65) {
          plant(x + dz*sign*3.9, z - dx*sign*3.9, .42+random()*.32, .67+random()*.29);
        }
      }
    }
  }

  for (const x of [-12.3,12.3]) {
    for (const z of [-107, -171, 93]) light(x, z, x < 0 ? Math.PI/2 : -Math.PI/2);
  }

  // Grain terminal truck scales with a recessed deck, tire-polished rails
  // and faded warning blocks. A low rack holds oxidized pipe offcuts.
  const mill = buildings.find(b => b.kind === 'silo');
  if (mill) {
    const sx = 165;
    // The northern end of the old scale was destroyed by the shell hole.
    // The replacement deck starts below its lip and opens onto the highway.
    for (let i = 0; i < 8; i++) {
      const z = 114 + i*2;
      if (nearRoad(map,sx,z,2.8,1,.5) || nearEarthwork(sx,z,1)) continue;
      slab(sx, z, 5.55, 1.99, .08, pick(paving));
      slab(sx, z, 4.03, 1.96, .12, pick([0x534f44,0x635e50,0x59574d]));
      for (const side of [-1,1]) {
        slab(sx+side*1.17, z, .48, 1.94, .146, 0x423e37);
        slab(sx+side*2.31, z, .32, 1.96, .19, i%2 ? 0xb89a56 : 0x434340);
      }
    }
    for (const x of [sx-4.45, sx+4.45]) light(x, 116, x < sx ? Math.PI/2 : -Math.PI/2);
    for (const [x,z] of [[114,121],[188,110],[196,96]]) {
      if (!clear(x,z,3.2,1.45,1) || occupied(x,z,3.2,1.45,.5)) continue;
      plots.push({x,z,rx:3.2,rz:1.45});
      for (const side of [-1,1]) part(x+side*1.8, ground(x+side*1.8,z)+.07, z, .35, .23, 2.7, 0x624933);
      for (let j=0; j<5; j++) {
        const pz = z - 1 + j*.49;
        const color = pick([0x8a5034,0x6d4937,0x70503e,0x625b53]);
        const span = 5.3 + .9 * random();
        const roll = Math.PI/2 + Math.atan((ground(x+2,pz)-ground(x-2,pz))/4);
        part(x, ground(x,pz)+.41, pz, .44, span, .44, color, 0, 0, roll, true);
        for (const side of [-1,1]) {
          part(x+side*span*.5, ground(x,pz)+.41-side*span*.5*Math.cos(roll), pz,
            .34,.025,.34,0x272723,0,0,roll,true);
        }
      }
    }
    for (let x=110; x<200; x+=3.7) plant(x, 85+random()*2, random()<.27 ? .56 : .16, .55);
    for (let z=90; z<131; z+=6.5) plant(201+random()*2, z, .47+random()*.3, .85);
  }

  // Each loosely surveyed block has a purpose. Place large assemblies first
  // and reserve their footprints before filling the smaller usable lots.
  const colors = [0x813e2d,0x995947,0x9c6953,0x776951,0x636c69,0x6d8281,0x747a7c];
  const wood = [0x8d6b49,0x836043,0x73614d,0x5b4b3a,0x806043];
  const sizes = {
    barrow: [3.5,1.8], stop: [8.4,2.7], vat: [3.8,3.9], casks: [3.3,2.4], nursery: [12.2,5.1], works: [9.6,5.6], burnt: [8.8,5.2], tank: [5.6,2.5], tractor: [3.3,5.5],
    station: [3.7,2.5], washing: [6.4,1.9], granary: [9.2,4.8], kiosk: [5.8,3.6], garden: [6,4.6], frame: [5.5,3.1],
    bench: [3.1,1.1], lumber: [4.1,2.05], rack: [3.7,1.55], drums: [2.25,1.6]
  };
  function furnish(type, x, z, turn) {
    const yaw = turn * Math.PI/2;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const [width, depth] = sizes[type];
    const rx = (turn%2 ? depth : width)/2, rz = (turn%2 ? width : depth)/2;
    if (!clear(x,z,rx,rz,2.45) || occupied(x,z,rx,rz,.85)) return false;
    const floor = ground(x,z);
    for (const u of [-1,1]) for (const v of [-1,1]) {
      const px = x+u*rx, pz = z+v*rz;
      if (Math.abs(ground(px,pz) - floor) > .24 || map.getTerrainTypeAt(px,pz)==='forest') return false;
    }
    plots.push({x,z,rx,rz,type});
    // Use a single tangent frame for the assembly. Wheel hubs, worktops
    // and roof seams stay together even on the grain terminal's embankment.
    const dx = (ground(x+cs,z-sn)-ground(x-cs,z+sn))/2;
    const dz = (ground(x+sn,z+cs)-ground(x-sn,z-cs))/2;
    const base = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.atan(dz),yaw,Math.atan(dx),'YXZ'));
    base.setPosition(x,floor,z);
    const batch = section(x,z);
    function beam(a,h,b,w,t,d,color,pitch=0,roll=0,round=false,destination=null) {
      transform.position.set(a,h,b);
      transform.rotation.set(pitch,0,roll,'YXZ');
      transform.scale.set(w,t,d);
      transform.updateMatrix();
      const pieces = destination ?? (round ? batch.pipes : batch.blocks);
      pieces.push({matrix:transform.matrix.clone().premultiply(base), color});
    }
    const plank = pick(wood);
    const iron = pick([0x50493e,0x434447,0x474d4d]);
    const sides = [-1,1];
    if (type === 'barrow') {
      barrow(beam);
    } else if (type === 'vat' || type === 'casks') {
      brewery(beam,type==='vat');
    } else if (type === 'tractor') {
      farmTractor(beam,pick([0x885039,0x526e74,0x806436]));
    } else if (['tank','washing','station'].includes(type)) {
      yardUtility({beam,pick},type);
    } else if (['kiosk','granary','works','burnt','nursery','stop'].includes(type)) {
      // Open bays distinguish the tin awnings and striped market stalls from
      // garrisonable buildings. Their roofs fade when a visible unit walks in.
      const barn = type === 'granary';
      const eave = barn ? 2.55 : 2.03;
      const rise = barn ? .83 : .49;
      const shade = pick(colors);
      const sheetCount = barn ? 9 : 6;
      const pitch = Math.atan2(rise, depth/2);
      const key = Math.floor((x+14)/74)+','+Math.floor((z+8)/71);
      if (!roofs.has(key)) roofs.set(key, {trees:[],pieces:[]});
      const group = roofs.get(key);
      group.trees.push({x,z});
      const burnt = type === 'burnt';
      slab(x,z,width+.18,depth+.14,.067,burnt ? 0x403c34 : pick([0x605c51,0x645b4d,0x58554d]),yaw);
      if (type==='works' || burnt || type==='nursery' || type==='stop') {
        const roof = (a,h,b,w,t,d,shade,pitch,roll) => beam(a,h,b,w,t,d,shade,pitch,roll,false,group.pieces);
        if(type==='nursery') nursery(beam,roof,random);
        else if(type==='stop') busStop(beam,roof);
        else workshop({beam,roof,pick,random},burnt,width,depth);
        return true;
      }
      for (const sign of sides) {
        for (const side of sides) {
          beam(sign*(width/2-.43), (eave-.2)/2, side*(depth/2-.42), .17,eave+.54,.17,plank);
        }
        beam(0,eave+.085,sign*(depth/2-.42),width-.42,.24,.16,plank);
        for (let i=0; i<sheetCount; i++) {
          if (barn && i===1 && sign<0 && random()<.35) continue;
          const w = width/sheetCount, a = -width/2+(i+.5)*w;
          const sheet = !barn && i%2 ? 0x9c8e72 : shade;
          const surface = new THREE.Color(sheet).multiplyScalar(.83+random()*.31).getHex();
          const length = Math.hypot(depth/2,rise);
          beam(a,eave+rise*.5+.26,sign*depth*.25,w+.008,.083,length,surface,sign*pitch,0,false,group.pieces);
          if (barn) beam(a-w*.47,eave+rise*.5+.32,sign*depth*.25,.046,.064,length,iron,sign*pitch,0,false,group.pieces);
          else beam(a,eave+.16,sign*depth*.49,w,.24,.055,surface,0,0,false,group.pieces);
        }
      }
      beam(0,eave+rise+.32,0,width+.04,.14,.24,iron,0,0,false,group.pieces);
      if (barn) {
        for (let i=0; i<3; i++) {
          beam(0,.26+i*.16,-depth*.31,width*.74+random()*.7,.145,.74,pick(wood));
        }
        for (let i=0; i<6; i++) beam(-3.55+i*.33,1.24,-depth*.41,.28,2.52,.08,pick(wood));
      } else {
        for (const s of sides) beam(s*1.7,.46,.72,.16,1.02,.91,plank);
        beam(0,.94,.72,4.72,.13,1.03,pick(wood));
        for (let j=0; j<4; j++) {
          const a = -1.65+j*1.07;
          beam(a,1.09,.72,.93,.19,.79,pick(wood));
          beam(a,1.21,.72,.79,.09,.66,pick([0x965030,0x97713b,0x5b6431,0x403627]));
        }
        for (const h of [.71,1.18,1.64]) beam(0,h,-1.31,4.96,.18,.1,pick(wood));
      }
    } else if (type === 'garden' || type === 'frame') {
      const cold = type === 'frame';
      slab(x,z,width,depth,.07, pick([0x504230,0x594635,0x413c2e]),yaw);
      for (const s of sides) {
        beam(0,.06,s*depth*.49,width,.34,.12,plank);
        beam(s*width*.49,.06,0,.12,.34,depth,plank);
      }
      if (cold) {
        for (let j=0; j<5; j++) {
          const a = j*1.05-2.1;
          beam(a,.275,0,.11,.55,depth-.17,plank);
          if (j<4 && random()<.8) beam(a+.52,.56,0,.97,.04,depth-.22,pick([0x666d68,0x8a968c,0x778686]),-.088);
        }
      } else {
        for (let j=0; j<5; j++) {
          const b = -1.65+j*.82;
          beam(0,.105,b,5.65,.18,.49,pick([0x504531,0x685541,0x7c6848]));
          for (let k=0; k<6; k++) if (random()>.2) {
            beam(-2.23+k*.86,.218,b,.48+random()*.25,.19+random()*.18,.45,pick([0x59552f,0x666439,0x5d612f,0x876b38]),0,0,true);
          }
        }
      }
    } else if (type === 'bench') {
      for (const s of sides) {
        beam(s*1.05,.21,0,.19,.61,.71,iron);
        beam(s*1.05,.68,-.36,.12,.83,.095,iron,-.12);
      }
      for (let i=0; i<3; i++) beam(0,.53,i*.2-.17,2.95,.09,.172,plank);
      for (const h of [.81,1.026]) beam(0,h,-.39,2.95,.164,.09,pick(wood),-.12);
    } else if (type === 'drums') {
      for (const a of [-.72,0,.72]) for (const b of [-.35,.35]) {
        if (random() < .21) continue;
        beam(a,.39,b,.605,.89,.605,pick([0x485353,0x7c4436,0x676248]),0,0,true);
        for (const h of [.23,.68]) beam(a,h,b,.65,.044,.65,iron,0,0,true);
      }
    } else {
      for (const side of sides) beam(side*1.31,.06,0,.29,.37,depth,plank);
      if (type === 'rack') {
        for (const a of [-1.4,1.4]) beam(a,.55,-.62,.144,1.31,.144,iron);
        for (const h of [.32,.98]) beam(0,h,-.62,3.48,.083,.1,iron);
        for (let i=0;i<5;i++) beam(-1.06+i*.47,.53,-.16,.36,1.09,.13,pick(wood),-.43);
      } else {
        for (let i=0;i<4;i++) for (const s of sides) {
          beam(random()*.22,.29+i*.14,s*.43,3.3+random()*.55,.128,.805,pick(wood));
        }
      }
    }
    return true;
  }
  // Birch Lane. The two work bays face each other across the cart court.
  // Leave the centre open all the way from the south gate to the front step.
  const sites = [
    ['works',-119,163,3],['granary',-152,163,1],['tractor',-130,170,2],
    ['tank',-119,174,0],['drums',-126,173,0],['lumber',-120,153,1],
    ['rack',-152,172,0],['washing',-157,144,1],['garden',-130,142,1],
    ['garden',-124,142,1],['frame',-118,142,1],['station',-135,175,0],
    // Freight sheds and the remains of the loading yard above the scale.
    ['works',192,105,3],['burnt',118,98,0],['tank',112,92,0],
    ['tractor',177,107,2],['station',120,117,1],['drums',193,116,0],
    ['lumber',110,124,0],['rack',160,123,1],['drums',171,124,0],
    ['tank',193,91,0],['drums',117,117,0],['station',170,112,1],
    // The market wraps the two shell holes. Keep the middle and the
    // connection to the trench open, including the crossing at -85.
    ['burnt',-148,-109,1],['kiosk',-135,-95,2],['kiosk',-128,-93,2],
    ['kiosk',-121,-95,2],['kiosk',-109,-111,3],['kiosk',-102,-111,1],
    ['kiosk',-127,-134,0],['kiosk',-120,-134,0],['kiosk',-113,-134,0],
    ['bench',-148,-102,1],['bench',-148,-96,1],['station',-168,-115,0],
    ['works',-140,-179,1],['washing',-160,-187,0],
    ['station',-102,-181,1],['works',-214,-189,0],['washing',-215,-94,0],['works',-32,-170,3],
    ['burnt',-62,-172,0],['works',-69,-102,1],['station',-57,-105,0],
    ['works',67,-133,0],['washing',56,-133,0],['burnt',87,-125,1],
    ['works',108,-99,3],['station',72,-93,0],['works',114,-157,3],
    ['burnt',22,-184,1],['tank',97,-171,1],['granary',151,-110,0],
    ['granary',-58,101,1],['tractor',-46,105,1]
  ];
  for (const site of sites) furnish(...site);

  // Capped brick piers flank the open gate. The two iron leaves have
  // been swung back against the fence, leaving a full cart width clear.
  for (const side of [-1,1]) {
    const x = -143+side*4.3, z = 179;
    if (!open(x,z,.42)) continue;
    const floor = ground(x,z);
    part(x,floor+.82,z,.71,1.92,.71,0x85604c);
    part(x,floor+1.81,z,.83,.16,.83,0xa39b87);
    part(x,floor+.19,z,.84,.52,.84,0x797568);
    for (const h of [.37,1.28]) part(x+side*1.95,floor+h,z-.49,3.78,.114,.1,0x424945);
    for (let i=1; i<=9; i++) part(x+side*i*.42,floor+.84,z-.49,.092,1.22,.092,0x4a5650);
    part(x+side*1.95,floor+.82,z-.53,3.7,.105,.096,0x4a5650,0,0,side*.25);
  }

  // Street walls have masonry footings and intermittent brick piers. The
  // outer strips switch to split rail or salvaged boards. Omit whole bays
  // at shell holes and entrances, keeping the runs between them continuous.
  const boundaries = [
    // x, z, eastward length, southward length, material
    [-225,-196,31,0,1],[-226,-194,0,33,2],[-224,-135,27,0,0],[-196,-137,0,45,1],
    [-174,-193,76,0,1],[-176,-193,0,33,0],[-136,-192,0,34,1],[-97,-192,0,33,0],
    [-175,-137,0,47,1],[-176,-90,79,0,1],[-97,-137,0,47,0],[-152,-138,0,25,2],
    [-74,-191,54,0,0],[-74,-160,54,0,1],[-37,-190,0,29,2],[-17,-191,0,32,0],
    [-74,-137,0,46,1],[-74,-90,55,0,0],[-37,-138,0,30,1],[-16,-137,0,45,2],
    [16,-190,86,0,0],[16,-159,90,0,1],[54,-190,0,30,2],[104,-182,0,22,0],
    [16,-137,0,46,2],[17,-90,102,0,1],[76,-137,0,41,1],[94,-137,0,46,2],
    [18,-137,106,0,1],[117,-135,0,42,0],[136,-124,29,0,2],[149,-125,0,26,0],
    [105,88,93,0,1],[105,89,0,36,1],[198,88,0,41,1],[172,89,0,19,2],
    [107,127,13,0,0],[171,115,26,0,1],[-164,135,51,0,0],[-164,135,0,44,2],
    [-113,135,0,44,0],[-164,179,16,0,0],[-138,179,25,0,0],[-134,148,20,0,2],
    [-67,94,0,22,0],[-67,116,43,0,2]
  ];
  for (const [x0,z0,dx,dz,style] of boundaries) {
    const yaw = dx ? 0 : -Math.PI/2;
    const bays = Math.round((dx+dz)/3.1), length = (dx+dz)/bays;
    const tint = pick(wood), brick = pick([0x795643,0x7c6554,0x89604a]);
    const gate = Math.floor(bays*(.26+random()*.45));
    // Reserve the whole run together. Adjacent bays deliberately share a pier.
    const run = [];
    let start = true;
    for (let i=0; i<bays; i++) {
      const x = x0+dx*(i+.5)/bays, z = z0+dz*(i+.5)/bays;
      const rx = dx ? length/2 : .26, rz = dz ? length/2 : .26;
      if ((i===gate && bays>7 && z0!==179) || !clear(x,z,rx,rz,1.58) || occupied(x,z,rx,rz,.36)) {
        start = true;
        continue;
      }
      const px = x-dx*.5/bays, pz = z-dz*.5/bays;
      const endX = x+dx*.5/bays, endZ = z+dz*.5/bays;
      const slope = Math.atan((ground(endX,endZ)-ground(px,pz))/length);
      const y = ground(x,z);
      const wall = style===1, broken = random()<.11;
      const pier = (a,b) => {
        const h = ground(a,b);
        if (wall) {
          part(a,h+.58,b,.44,1.42,.44,brick);
          part(a,h+1.31,b,.52,.12,.52,0x928775);
        } else part(a,h+.48,b,.18,1.32,.18,tint);
      };
      if (start) pier(px,pz);
      pier(endX,endZ);
      start = false;
      if (wall) {
        const h = broken ? .32 : .88;
        part(x,y+h*.5-.08,z,length,h+.2,.29,pick([0x807669,0x776f63,0x796e5e]),yaw,0,slope);
        if (!broken) part(x,y+h+.064,z,length,.115,.36,brick,yaw,0,slope);
        else for (let k=0; k<7; k++) {
          const a = x+(random()-.5)*(dx ? 2.5 : .96), b = z+(random()-.5)*(dz ? 2.5 : .96);
          part(a,ground(a,b)+.17,b,.47,.25,.23,brick,random()*3,.34,random()-.5);
        }
      } else {
        for (const level of [.37,.88]) part(x,y+level,z,length,.15,.093,pick(wood),yaw,0,slope+(broken ? -.21 : 0));
        if (style===2) for (let k=0; k<7; k++) {
          if (broken && k>3) continue;
          const u = (k-3)*length/7, h = .98+random()*.29;
          const a = x+(dx ? u : -.09), b = z+(dz ? u : .09);
          part(a,ground(a,b)+h*.45,b,length*.12,h,.087,pick(wood),yaw,0,random()*.09-.045);
        }
      }
      run.push({x,z,rx,rz});
    }
    plots.push(...run);
    for (const {x,z} of run) {
      if (random()<.2) plant(x+(dz ? 1.14 : 0),z+(dx ? 1.14 : 0),.11+random()*.08,.36);
    }
  }

  // Small items belong to a wall or a yard margin. Keep the central work
  // space empty, and allow clearance checks to remove a whole pair of beds.
  for (const [left,right,top,bottom,use] of yards) {
    if (use==='market' || use==='farm' || use==='mill') continue;
    const crop = use==='garden';
    const layout = crop ? ['garden','frame','granary','garden','works'] :
      use==='works' ? ['tank','works','burnt','station'] : ['washing','works','station','garden','washing'];
    for (const side of [-1,1]) {
      const z = side<0 ? top+6 : bottom-6;
      for (let x=left+7; x<right-4; x+=12+random()*3) {
        const type = pick(layout);
        const turn = side<0 ? 0 : 2;
        if (!furnish(type,x,z,turn)) {
          furnish(pick(crop ? ['lumber','rack','frame'] : ['bench','rack','drums']),x,z,turn);
        } else if (type==='garden') furnish('garden',x,z-side*5.8,turn);
        else if (type==='works') furnish('drums',x+6.83,z,turn);
      }
    }
    for (let z=top+12; z<bottom-8; z+=9.5) {
      for (const s of [-1,1]) {
        const x = s<0 ? left+4 : right-4;
        furnish(pick(crop ? ['rack','garden','lumber'] : ['bench','washing','rack']),x,z,s<0 ? 1 : 3);
      }
    }
  }

  // Older trees grow in loose clumps along lot corners and the backs of
  // the flats. Keep the market, farm court, scale and gate sightlines open.
  const corners = [
    [-222,-134],[-198,-104],[-190,-177],[-173,-186],[-148,-183],[-145,-161],
    [-102,-194],[-156,-118],[-172,-105],[-99,-103],[-144,-131],[-72,-181],
    [-59,-165],[-21,-181],[-26,-163],[-66,-111],[-48,-105],[-23,-137],
    [24,-181],[51,-178],[93,-184],[108,-167],[40,-106],[73,-110],
    [93,-117],[117,-105],[141,-116],[-159,152],[-157,174],[-132,151],
    [-118,136],[113,115],[196,119],[184,109],[-50,110]
  ];
  for (const [cx,cz] of corners) {
    for (let i=0; i<7; i++) {
      const a = i*2.4+random()*.83, r = Math.sqrt(i)*2.77;
      const high = i<4;
      const z = cz+Math.cos(a)*r;
      if (z<0 && z>-97) continue;
      plant(cx+Math.sin(a)*r,z,high ? .55+random()*.4 : .12+random()*.08,
        high ? .83+random()*.37 : .42+random()*.24);
    }
  }

  // Rows of pollarded trees along the town boundary. Use underplanting
  // and groups of three beside the back lanes, with breaks at every gate.
  // Keep the market forecourt and the road silhouettes open at a distance.
  for(const [left,right,top,bottom,use] of yards) {
    if(top>0 || use==='market') continue;
    for(const side of [-1,1]) {
      for(let x=left+5; x<right-3; x+=5.3+random()*4) {
        const z=(side<0?top+3.4:bottom-3.4)+random()-.5;
        const w=.72+random()*.29;
        if(!nearRoad(map,x,z,3.9*w,3.9*w,.35))plant(x,z,.62+random()*.35,w);
        for(let i=0;i<4;i++) plant(x-3+i*1.66,z+side*(.7+random()*.9),.12+random()*.08,.35+random()*.18);
      }
    }
    for(let j=0;j<9;j++) {
      const x=left+5+random()*(right-left-10),z=top+7+random()*(bottom-top-14);
      if(!nearRoad(map,x,z,3.8,3.8,.4))plant(x,z,.58+random()*.37,.76+random()*.23);
    }
  }
  // Existing riverside copses come from a different placement pass.
  const bankTrees = woodland.flatMap(screen=>screen.trees).filter(t=>Math.abs(t.z)<82 && Math.abs(t.x)<175);
  plantTownMargins((x,z,h,w)=>{
    if (Math.abs(z)<80 && bankTrees.some(t=>(t.x-x)**2+(t.z-z)**2 < (h>.21?10:1.7))) return;
    plant(x,z,h,w);
  },random);
  const groveColours = [0x769557,0x637c49,0x879a56,0xb09150,0xb56329,0x688653];
  riversideGroves(map,(x,z,h,w)=>{
    if (!kit || !open(x,z,.68) || nearTowpath(x,z,1.4) ||
        plots.some(p=>Math.abs(p.x-x)<p.rx+.61 && Math.abs(p.z-z)<p.rz+.61)) return;
    const high=h>.21;
    if (bankTrees.some(t=>(t.x-x)**2+(t.z-z)**2<(high?11:1.7)) ||
        orchards.some(t=>(t.x-x)**2+(t.z-z)**2<(high && t.h>.21 ? 12:1.6))) return;
    const tree={x,z,h,w,yaw:random()*Math.PI*2,color:pick(groveColours)};
    section(x,z).trees.push(tree);
    orchards.push(tree);
  },random);
  cornerRails(map,part,(x,z,r)=>open(x,z,r) && !occupied(x,z,r,r,.16));
  bridgeWings(part,random);
  revetment(map,part,random);
  crossingYards(map,part,(x,z,rx,rz)=>{
    if(!clear(x,z,rx,rz,.18) || occupied(x,z,rx,rz,0)) return false;
    plots.push({x,z,rx,rz});
    return true;
  },plant,random);
  rearGardens(furnish,plant);
  for (const tree of orchards) matureCrown(map,footprints,kit.birch.radius,tree);

  function batch(name, geometry, material, entries) {
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    const tint = new THREE.Color();
    entries.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      if (color != null) mesh.setColorAt(i, tint.setHex(color));
    });
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    worldGroup.add(mesh);
    return mesh;
  }

  const shrubs = [];
  const leafMaterial = () => new THREE.MeshLambertMaterial({
    vertexColors:true, map:kit.birch.map, side:THREE.DoubleSide, alphaTest:.36
  });
  for (const [area, {blocks, pipes, trees}] of sections) {
    if (blocks.length) batch('settlement-' + area, cube, matte, blocks);
    if (pipes.length) batch('hardware-' + area, cylinder, matte, pipes);
    if (!trees.length) continue;
    // Low growth shares the hedge cutout without the full birch trunk and
    // branch cost. Only tall crowns participate in the block fade checks.
    const trunks = [], canopies = new Map();
    for (const tree of trees) {
      const {x,z,w,h,yaw,color} = tree;
      if (nearTowpath(x,z,1.2)) continue;
      transform.position.set(x,ground(x,z)-.055,z);
      transform.rotation.set(0,yaw,0);
      if (h<=.21 && kit.shrub) {
        transform.scale.set(w*2.1,h*7.6,w*2.1);
        transform.updateMatrix();
        shrubs.push({matrix:transform.matrix.clone(),color:pick([0x716e3c,0x626331,0x947844,0x535d33])});
        continue;
      }
      transform.scale.set(w,h,w);
      transform.updateMatrix();
      const matrix = transform.matrix.clone();
      trunks.push({matrix});
      const key = area==='mill' || area==='farm' ? area :
        (x<0 ? 'west' : 'east') + (z < -112 ? '-north' : '-south');
      if (!canopies.has(key)) canopies.set(key,{trees:[],leaves:[]});
      canopies.get(key).trees.push(tree);
      canopies.get(key).leaves.push({matrix,color});
    }
    if (trunks.length) batch('orchard-' + area,kit.birch.trunk,kit.bark,trunks);
    for (const plot of canopies.values()) {
      const canopy = batch('orchard-canopy-' + area,kit.birch.crown,leafMaterial(),plot.leaves);
      screens.push({trees:plot.trees,canopyMeshes:[canopy],faded:false});
    }
  }
  if (shrubs.length) batch('yard-shrubs',kit.shrub,leafMaterial(),shrubs);
  for (const [key, {trees,pieces}] of roofs) {
    const mesh = batch('awning-' + key, cube, matte.clone(), pieces);
    screens.push({trees, canopyMeshes:[mesh], faded:false});
  }
  return screens;
}
