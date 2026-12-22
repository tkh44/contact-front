import { nearEarthwork } from './earthworks.js';
// Street furniture and planted yards are cosmetic. Avoid the simulation's
// garrison footprints and leave the entrance to every road and yard open.
export function addSettlement(THREE, worldGroup, map, kit) {
  const { INITIAL_BUILDINGS: buildings, INITIAL_PROPS: cover, getGroundElevationAt: ground } = map;
  const cube = new THREE.BoxGeometry();
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 10);
  const matte = new THREE.MeshLambertMaterial();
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
  const open = (x, z, clearance = 1) =>
    !nearEarthwork(x,z,clearance) &&
    !buildings.some(b => Math.abs(b.x - x) < b.width / 2 + clearance && Math.abs(b.z - z) < b.depth / 2 + clearance) &&
    !cover.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.radius + clearance) ** 2) &&
    ['urban', 'field'].includes(map.getTerrainTypeAt(x, z));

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

  const foliage = [0xfcf2bf, 0xc6864a, 0xecaa67, 0xc5c79b, 0x939f71];
  function plant(x, z, h, w) {
    if (!kit || !open(x, z, 1.7)) return;
    const trees = section(x, z).trees;
    if (trees.some(t => (x-t.x)**2 + (z-t.z)**2 < (1.5*(w+t.w))**2)) return;
    trees.push({ x, z, w, h, yaw: random() * Math.PI * 2, color: pick(foliage) });
  }

  // Cast concrete pedestals, painted iron, a cantilevered sodium lamp and
  // weathered shade. Offset these from the existing overhead distribution line.
  function light(x, z, yaw) {
    if (!open(x, z, 1.15)) return;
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

  const paving = [0x716e64, 0x676561, 0x676664, 0x77726a, 0x68665b];
  for (const road of map.ROAD_SEGMENTS) {
    if (road.kind !== 'cobblestone') continue;
    const { x1, z1, x2, z2, halfWidth } = road;
    const length = Math.hypot(x2-x1, z2-z1);
    const dx = (x2-x1)/length, dz = (z2-z1)/length;
    const yaw = Math.atan2(dx, dz);
    for (const sign of [-1,1]) {
      for (let i = 0; i < Math.floor(length / 2.45); i++) {
        const along = (i+.5)*2.45;
        const x = x1 + dx*along + dz*sign*(halfWidth+1.17);
        const z = z1 + dz*along - dx*sign*(halfWidth+1.17);
        if (x < -197 || x > 100 || z < -203 || !open(x, z, 1.6) ||
            !open(x+dx*2.2, z+dz*2.2, .5) || !open(x-dx*2.2, z-dz*2.2, .5)) continue;
        const broken = random() < .07;
        slab(x, z, 1.91, 2.427, broken ? .042 : .097, broken ? 0x5d5b53 : pick(paving), yaw);
        const cx = x - dz*sign*1.06, cz = z + dx*sign*1.06;
        if (!broken || random() > .4) slab(cx, cz, .265, 2.42, .135, pick([0x827d72,0x888377,0x827d71]), yaw);
        if (sign < 0 && i % 14 === 3) light(x, z, yaw + Math.PI/2);
        if (i % 5 === 2 && random() < .65) {
          plant(x + dz*sign*3.9, z - dx*sign*3.9, .42+random()*.32, .67+random()*.29);
        }
      }
    }
  }

  // Short interrupted picket runs and autumn plantings mark the backs of
  // residential plots. Keep them well below a standing rifleman's eyeline.
  for (const b of buildings) {
    if (b.kind !== 'house' || b.x > 110) continue;
    const back = b.z < 0 ? -1 : 1;
    const x0 = b.x - b.width/2 - 5, z0 = b.z + back*(b.depth/2+7);
    const bays = Math.round((b.width+10)/2.5);
    for (let i=0; i<bays; i++) {
      const x = x0 + (i+.5)*2.5;
      if (!open(x,z0,1.2) || i === 2 || random() < .12) continue;
      const y = ground(x,z0);
      const tilt = (random() - .5) * .11;
      part(x, y+.44, z0, 2.47, .13, .09, 0x655342, 0, 0, tilt);
      for (let j=0; j<7; j++) {
        if (random()<.11) continue;
        const bx = x+(j-3)*.35, h = .59 + random()*.29;
        part(bx, ground(bx,z0) + h*.46, z0+.087, .235, h, .062,
          pick([0x907457,0xb19b79,0x80705d,0x796854]), 0, 0, tilt);
      }
      if (i%2 === 0) plant(x, z0-back*1.45, .095 + random()*.11, .39 + random()*.19);
    }
    for (const side of [-1,1]) {
      const x = b.x + side*(b.width/2+5);
      plant(x, z0 - 3*back, .48+random()*.3, .88);
      plant(x, z0 - 6*back, .16, .48);
    }
  }
  for (const x of [-12.3,12.3]) {
    for (const z of [-107, -171, 93]) light(x, z, x < 0 ? Math.PI/2 : -Math.PI/2);
  }

  // Grain terminal truck scales with a recessed deck, tire-polished rails
  // and faded warning blocks. A low rack holds oxidized pipe offcuts.
  const mill = buildings.find(b => b.kind === 'silo');
  if (mill) {
    const sx = mill.x + mill.width/2 + 9;
    for (let i = 0; i < 10; i++) {
      const z = mill.z - 11 + i*2;
      slab(sx, z, 5.55, 1.99, .08, pick(paving));
      slab(sx, z, 4.03, 1.96, .12, pick([0x534f44,0x635e50,0x59574d]));
      for (const side of [-1,1]) {
        slab(sx+side*1.17, z, .48, 1.94, .146, 0x423e37);
        slab(sx+side*2.31, z, .32, 1.96, .19, i%2 ? 0xb89a56 : 0x434340);
      }
    }
    for (const x of [sx-3.95, sx+3.95]) light(x, mill.z-10.2, x < sx ? Math.PI/2 : -Math.PI/2);
    for (const x of [mill.x - 20, mill.x + 28, mill.x + 46]) {
      const z = mill.z - 16;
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
  const plots = [];
  const roofs = new Map();
  const colors = [0x813e2d,0x995947,0x9c6953,0x776951,0x636c69,0x6d8281,0x747a7c];
  const wood = [0x8d6b49,0x836043,0x73614d,0x5b4b3a,0x806043];
  const sizes = {
    granary: [9.2,4.8], kiosk: [5.8,3.6], garden: [6,4.6], frame: [5.5,3.1],
    bench: [3.1,1.1], lumber: [4.1,2.05], rack: [3.7,1.55], drums: [2.25,1.6]
  };
  const orchards = [...sections.values()].flatMap(s => s.trees);
  function furnish(type, x, z, turn) {
    const yaw = turn * Math.PI/2;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const [width, depth] = sizes[type];
    const rx = (turn%2 ? depth : width)/2, rz = (turn%2 ? width : depth)/2;
    if (plots.some(p => Math.abs(x - p.x) < p.rx+rx+.9 && Math.abs(z - p.z) < p.rz+rz+.9)) return;
    if (orchards.some(t => Math.abs(x - t.x) < rx + t.w*1.4 && Math.abs(z - t.z) < rz + t.w*1.4)) return;
    if (buildings.some(b => Math.abs(b.x - x) < b.width/2 + rx + 2 && Math.abs(b.z - z) < b.depth/2 + rz + 2)) return;
    const floor = ground(x,z);
    for (const u of [-1,0,1]) for (const v of [-1,0,1]) {
      const px = x+u*(rx+1.2), pz = z+v*(rz+1.2);
      if (!open(px,pz,1) || Math.abs(ground(px,pz) - floor) > .33) return;
    }
    plots.push({x,z,rx,rz,type});
    const beam = (a,h,b,w,t,d,shade,pitch = 0,roll = 0,round = false,destination = null) =>
      part(x+cs*a+sn*b, floor+h, z-sn*a+cs*b, w,t,d,shade,yaw,pitch,roll,round,destination);
    const plank = pick(wood);
    const iron = pick([0x50493e,0x434447,0x474d4d]);
    const sides = [-1,1];
    if (type === 'kiosk' || type === 'granary') {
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
      slab(x,z,width+.25,depth+.22,.085, pick([0x716859,0x756758,0x766f62]));
      for (const sign of sides) {
        for (const side of sides) {
          beam(sign*(width/2-.43), (eave-.2)/2, side*(depth/2-.42), .17,eave+.54,.17,plank);
        }
        beam(0,eave+.085,sign*(depth/2-.42),width-.42,.24,.16,plank);
        for (let i=0; i<sheetCount; i++) {
          if (barn && i===1 && sign<0 && random()<.35) continue;
          const w = width/sheetCount, a = -width/2+(i+.5)*w;
          const sheet = !barn && i%2 ? 0xb4a380 : shade;
          const surface = new THREE.Color(sheet).multiplyScalar(.83+random()*.31).getHex();
          beam(a,eave+rise*.5+.26,sign*depth*.25,w+.008,.083,Math.hypot(depth/2,rise),surface,sign*pitch,0,false,group.pieces);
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
        for (let j=0; j<4; j++) beam(-1.65+j*1.07,1.043,.72,.85,.09,.72,pick([0x633d28,0x9c7549,0x5b443d]));
      }
    } else if (type === 'garden' || type === 'frame') {
      const cold = type === 'frame';
      slab(x,z,width,depth,.07, pick([0x504230,0x594635,0x413c2e]));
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
  }
  // The square has a regular street market. Cottage backyards are laid out in
  // parallel strips. Broken-down service equipment follows the freight lanes.
  for (const x of [-167,-155,-143,-131,-119,-107]) {
    for (const z of [-102,-110]) furnish('kiosk',x,z,z===-102?0:2);
  }
  const allotments = [
    [-237,-198,-182,-89],[-172,-101,-205,-159],[-172,-100,-132,-91],
    [-70,-18,-200,-154],[-72,-16,-138,-94],[17,117,-201,-157],
    [18,126,-136,-92],[134,187,-127,-93],[-165,-126,127,171],
    [105,198,91,132],[-65,-24,94,114]
  ];
  for (const [left,right,top,bottom] of allotments) {
    const freight = top > 0 && left > 0;
    const crop = top>0 || left>110 || left< -170;
    const layout = crop ? ['granary','garden','garden','frame','lumber'] : ['granary','kiosk','garden','frame'];
    for (let z=top+4; z<bottom-3; z+=11+random()*4) {
      for (let x=left+5; x<right-3; x+=14+random()*5) {
        if (random()<.29) continue;
        const type = freight ? pick(['granary','lumber','rack']) : pick(layout);
        furnish(type,x,z,random()<.79 ? 0 : 1);
      }
    }
    for (let k=0; k<(right-left)*(bottom-top)/136; k++) {
      const x = left+random()*(right-left), z = top+random()*(bottom-top);
      const type = freight || crop ? pick(['drums','lumber','rack']) : pick(['bench','rack','bench','drums']);
      furnish(type,x,z,Math.floor(random()*4));
    }
  }

  // Surviving timber plot boundaries follow the shops and apartment yards.
  // Leave gaps at each path, around all supplied cover, and at courtyard gates.
  const boundaries = [
    [-172,-119,28,0],[-172,-120,0,24],[-141,-126,37,0],[-99,-125,0,32],
    [-151,-191,0,29],[-171,-165,52,0],[-119,-193,0,28],[-66,-190,45,0],
    [-67,-102,40,0],[-28,-134,0,33],[23,-97,59,0],[79,-133,0,35],
    [91,-117,34,0],[110,-133,0,34],[52,-191,0,28],[64,-181,47,0],
    [109,95,0,30],[108,96,38,0],[159,93,29,0],[193,94,0,31],
    [-167,125,32,0],[-127,126,0,37],[-66,111,42,0]
  ];
  for (const [x0,z0,dx,dz] of boundaries) {
    const yaw = dx ? 0 : Math.PI/2;
    const bays = Math.round((dx+dz)/2.8);
    const tint = pick(wood);
    for (let i=0; i<bays; i++) {
      const x = x0 + dx*(i+.5)/bays, z = z0 + dz*(i+.5)/bays;
      if (i === 3 || !open(x,z,2) || random()<.13 ||
          plots.some(p=>Math.abs(p.x-x)<p.rx+1.3 && Math.abs(p.z-z)<p.rz+1.3)) continue;
      const px = x-dx*.5/bays, pz = z-dz*.5/bays;
      part(px, ground(px,pz)+.39, pz, .19, 1.04, .19, tint);
      for (const level of [.32,.71]) {
        part(x,ground(x,z)+level,z,(dx+dz)/bays+.08,.16,.095,pick(wood),yaw,0,random()*.09-.045);
      }
      if (random()<.42) plant(x + (dz ? .75 : 0),z + (dx ? .75 : 0),.08+random()*.067,.31+random()*.16);
    }
  }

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

  for (const [area, {blocks, pipes, trees}] of sections) {
    if (blocks.length) batch('settlement-' + area, cube, matte, blocks);
    if (pipes.length) batch('hardware-' + area, cylinder, matte, pipes);
    if (!trees.length) continue;
    const crowns = trees.map(({x,z,w,h,yaw,color}) => {
      transform.position.set(x, ground(x,z)-.055, z);
      transform.rotation.set(0,yaw,0);
      transform.scale.set(w,h,w);
      transform.updateMatrix();
      return {matrix: transform.matrix.clone(), color};
    });
    batch('orchard-' + area, kit.birch.trunk, kit.bark, crowns.map(({matrix}) => ({matrix})));
    // Fading a whole district for one nearby squad strips the skyline.
    // Only fade its block and keep the low planting visible at all times.
    const plots = new Map();
    trees.forEach((tree, i) => {
      const key = tree.h <= .21 ? 'shrubs' : area === 'mill' || area === 'farm' ? area
        : (tree.x < 0 ? 'west' : 'east') + (tree.z < -112 ? '-north' : '-south');
      if (!plots.has(key)) plots.set(key, { trees: [], leaves: [] });
      plots.get(key).trees.push(tree);
      plots.get(key).leaves.push(crowns[i]);
    });
    for (const [key, plot] of plots) {
      const material = new THREE.MeshLambertMaterial({
        vertexColors:true, map:kit.birch.map, side:THREE.DoubleSide, alphaTest:.36
      });
      const canopy = batch('orchard-canopy-' + area, kit.birch.crown, material, plot.leaves);
      if (key !== 'shrubs') screens.push({trees:plot.trees, canopyMeshes:[canopy], faded:false});
    }
  }
  for (const [key, {trees,pieces}] of roofs) {
    const mesh = batch('awning-' + key, cube, matte.clone(), pieces);
    screens.push({trees, canopyMeshes:[mesh], faded:false});
  }
  return screens;
}
