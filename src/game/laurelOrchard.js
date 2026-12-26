import * as THREE from 'three';
import { BranchMesh } from './worldModels.js';
import { Batch } from './laurelCamp.js';
import { clearLaurelTree } from './laurelUnderstory.js';

// Low, heavily pruned apple trees. Their open centres and spreading limbs
// distinguish the old rows from the tall woods on the slope behind them.
const { cos, sin, PI } = Math;
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const color = hex => new THREE.Color(hex);

// Single-spray cutout with branching petioles, folded, pointed leaves and a
// vein down each leaf. Paint into RGBA directly so headless tests and offline
// builds get exactly the same silhouettes, with no image loader or extra URL.
function appleSpray(random) {
  const n = 256, pixels = new Uint8ClampedArray(n*n*4);
  for (let i=0;i<pixels.length;i+=4) pixels.set([151,140,116,0],i);
  function brush(x,y,angle,length,radius,tone,leaf) {
    const dx = cos(angle), dy = sin(angle);
    const r = Math.ceil(Math.max(length, radius)) + 1;
    for (let j = Math.max(0,Math.floor(y-r)); j <= Math.min(n-1,y+r); j++) {
      for (let i = Math.max(0,Math.floor(x-r)); i <= Math.min(n-1,x+r); i++) {
        const u = ((i-x)*dx + (j-y)*dy)/length;
        const t = ((j-y)*dx - (i-x)*dy)/radius;
        if (Math.abs(u) >= 1 || Math.abs(t) > 1-u*u) continue;
        const k = (j*n+i)*4;
        const value = leaf ? tone * (Math.abs(t)<.073 ? 1.27 : t<0 ? .79 : 1.03) + random()*19 : tone;
        pixels[k] = value;
        pixels[k+1] = value * (leaf ? .94 + .1*u : .74);
        pixels[k+2] = value * (leaf ? .8 : .57);
        pixels[k+3] = 255;
      }
    }
  }
  brush(128,119,PI/2,120,3.25,62,false);
  for (let i=0;i<13;i++) {
    const side = i%2 ? 1 : -1, y = 7 + i * 16.5;
    const dx = side * (32 + 57 * sin((i+1)/14*PI))*(.78 + random()*.37);
    const dy = Math.min(230-y,35+random()*45);
    brush(128+dx/2,y+dy/2,Math.atan2(dy,dx),Math.hypot(dx,dy)/2,1.9,64,false);
    for (let j=0;j<16;j++) {
      const t = .04+j/16, a = Math.atan2(dy,dx)+(j%2 ? 1 : -1)*(.54+random()*.99);
      const half = 9+random()*9;
      brush(128+dx*t+cos(a)*half,y+dy*t+sin(a)*half,a,half,half*(.45+random()*.22),99+random()*122,true);
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer),n,n);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Join rings across each crook in the trunk. Continuous normals keep the
// cut ends of the underlying tubes from showing when looking up the tree.
function bough(mesh, path, radii, bark, sides) {
  const line = new THREE.CatmullRomCurve3(path);
  const steps = (path.length - 1) * 2;
  const { normals, binormals } = line.computeFrenetFrames(steps, false);
  for (let i=0; i<=steps; i++) {
    const start = mesh.positions.length/3;
    const p = line.getPoint(i/steps);
    const r = (radii[Math.floor(i/2)] + radii[Math.ceil(i/2)]) * .5;
    for (let j=0; j<sides; j++) {
      const a = PI*2*j/sides;
      const rib = r * (1 + .1*sin(3*a+i*.39));
      const q = p.clone().addScaledVector(normals[i],cos(a)*rib).addScaledVector(binormals[i],sin(a)*rib);
      mesh.point(q.x,q.y,q.z,bark,j/sides,q.y*.52);
      if (i) {
        const k = start+j, next = start+(j+1)%sides;
        mesh.indices.push(k-sides,next-sides,next,k-sides,next,k);
      }
    }
  }
}

// One ground batch for root contact and windblown leaves beneath all rows.
function windfall(parent, trees, ground) {
  const batch = new Batch();
  let state = 572;
  const rand = () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for (const {x,z} of trees) {
    const point = (a,r) => {
      const u=x+r*cos(a), w=z+r*sin(a);
      return [u,ground(u,w)+.039,w];
    };
    for (let j=0; j<16; j++) {
      const a = PI*j/8, b = PI*(j+1)/8;
      batch.quad(point(a,.17),point(b,.17),point(b,1.73),point(a,1.73),0x1a110b,undefined,[.68,.68,0,0]);
    }
    for (let i=0;i<122;i++) {
      const [u,y,w] = point(rand()*PI*2,.22 + rand()**1.35*2.64);
      const a = rand()*PI*2, r=.056+.068*rand(), dx = cos(a)*r, dz = sin(a)*r;
      batch.quad([u-dx,y,w-dz],[u-dz*.57,y+.018,w+dx*.57],[u+dx,y,w+dz],[u+dz*.57,y,w-dx*.57],
        [0x87512c,0xa87834,0xa39145,0x694628][i%4],undefined,[.42,.89,.66,.55]);
    }
  }
  batch.mount(parent,'Mynatt_windfall',new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
  }));
}

export function buildAppleRows(parent, kit, ground) {
  let state = 971;
  const rand = () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const pick = array => array[Math.floor(rand()*array.length)];
  const map = appleSpray(rand), screens = [];
  const rows = [
    [[-268,201],[-259,199],[-250,198,true],[-241,196],[-232,195]],
    [[-263,207,true],[-254,205],[-245,204],[-229,202],[-299,204]]
  ];
  for (const [x,z,cols,count] of [[166,81,4,3], [177,125,4,4], [302,147,6,3]]) {
    const row = [];
    for (let i=0;i<cols;i++) for (let j=0;j<count;j++) {
      const px=x+7*i+1.2*j+rand(), pz=z+7*j-1.1*i+rand();
      if (rand()<.1 || (x===166 && pz>92 && px>182)) continue;
      row.push([px,pz,rand()<.11]);
    }
    rows.push(row);
  }
  const russets = [0xcb7935,0xe7a54b,0xbb7630,0xae622f,0xe1ac49,0x9b9c4e,0xa6a248,0xb99945];
  for (const row of rows) {
    const wood = new BranchMesh(), leaves = new BranchMesh(), trees = [];
    for (const [x,z,bare] of row) {
      if (!clearLaurelTree(x,z)) continue;
      trees.push({ x,z });
      const y = ground(x,z), phase = rand()*PI*2, height = .84 + .32*rand();
      const at = (a,r,h) => v(x+r*cos(a),y+h*height,z+r*sin(a));
      const bark = color(pick([0x604833,0x655043,0x635241,0x554339]));
      const base = at(phase,0,.17), knee = at(phase,.19,.85), fork = at(phase+.78,.28,1.32);
      bough(wood,[at(phase,0,-.44),base,knee,fork,fork.clone().add(v(0,.22,0))],
        [.36,.27,.218,.255,0],bark,9);
      const tint = color(pick(russets));
      for (let i=0;i<6;i++) {
        const a = phase + i*2.4 + .3*rand();
        const reach = 1.05 + rand()*.9;
        const limb = at(a,.54*reach,1.54+rand()*.6);
        const bend = at(a+.22,reach*.81,2.27+rand()*.78);
        wood.stem(at(a,.85,-.17),base,.032,.185,bark,5);
        bough(wood,[fork,limb,bend,bend.clone().add(v(0,.07,0))],[.163,.116,.067,0],bark,6);
        for (let k=-1;k<=1;k++) {
          const angle = a + .47*k;
          const tip = at(angle,k ? reach+.19 : reach*.65,3.2 + .78*rand() + (k ? -.38 : .31));
          wood.stem(bend,tip,.063,.026,bark,4);
          const dry = bare || rand()<.092;
          const shade = tint.clone().lerp(color(pick(russets)),rand()*.42).multiplyScalar(.79+.43*rand());
          for (let j=0;j<3;j++) {
            const yaw = angle+j*2.39+.5*rand();
            const end = tip.clone().add(v(.49*cos(yaw),.23+.29*rand(),.49*sin(yaw)));
            wood.stem(tip,end,.03,.008,bark,3);
            if (dry) {
              const spur = end.clone().add(v(.23*sin(yaw),rand()*.44,-.23*cos(yaw)));
              wood.stem(end,spur,.012,.002,bark,3);
            } else {
              const rise = .39 + rand()*.94;
              leaves.spray(tip,yaw,.84+rand()*.61,.44+rand()*.29,rise,.5+rand()*.66,shade,rand()-.5);
              leaves.spray(end,yaw+.62,.49+rand()*.42,.32+rand()*.21,.66+.65*rand(),.68,shade,rand()-.5);
            }
          }
        }
      }
    }
    if (!trees.length) continue;
    const trunk = new THREE.Mesh(wood.geometry(), kit.bark);
    trunk.name = 'Mynatt_apple_boughs';
    trunk.castShadow = trunk.receiveShadow = true;
    const crown = new THREE.Mesh(leaves.geometry(), new THREE.MeshLambertMaterial({
      map, vertexColors:true, alphaTest:.36, side:THREE.DoubleSide
    }));
    crown.name = 'Canopy_apple';
    crown.castShadow = crown.receiveShadow = true;
    parent.add(trunk,crown);
    screens.push({ trees, canopyMeshes:[crown], faded:false });
  }
  windfall(parent,screens.flatMap(screen => screen.trees),ground);
  return screens;
}
