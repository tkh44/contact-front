// Map 04 scenery only. Local +X follows the frontage, +Z points out into the lot.
import { dressFieldPosts } from './laurelFieldPostModels.js';
import * as THREE from 'three';
import { buildings, crossings, ridgeTrails } from './laurelGateData.js';

// Dirt tracks are wear, not new roads. They use the existing terrain material,
// without granting wheeled vehicles passage through the woods or changing grade.
const trackRuns = [
  // Foot traffic fans out into the field-post entrances. Keep the uphill
  // tracks on the shelf instead of drawing paths through the cliff face.
  [1.75, [-343,-117],[-331,-116],[-320,-117],[-307,-119],[-297,-122],[-284,-127],[-275,-126]],
  [1.35, [-34,-92],[-27,-97],[-18,-98],[-10,-95],[-4,-94],[2,-90]],
  [1.7, [162,-167],[170,-174],[174,-187],[170,-194],[181,-197],[194,-203],[209,-202]],
  [1.55, [20,214],[15,191],[20,171],[23,152],[28,142],[34,144],[48,151],[62,155]],
  [1.8, [337,-52],[340,-60],[347,-63],[355,-67],[368,-73],[391,-70],[405,-57]],
  [3, [-381,-40],[-361,-43],[-346,-39],[-326,-36],[-310,-35],[-289,-33],[-280,-22],[-277,10]],
  [2.6, [-349,-25],[-348,-11],[-356,8]],
  [2.4, [-306,-18],[-307,-7],[-298,9]],
  [2.3, [-336,-91],[-319,-82],[-299,-63],[-284,-60],[-268,-58],[-250,-44]],
  [2.2, [-403,53],[-395,69],[-365,78],[-343,83]],
  [2.6, [-306,51],[-301,70],[-284,83],[-264,84],[-258,99]],
  [2.3, [-214,65],[-205,90],[-183,108],[-178,130],[-176,137]],
  [1.8, [-160,96],[-158,109],[-172,121],[-176,137]],
  [2.3, [-168,171],[-165,179],[-161,187],[-150,193],[-127,187],[-105,173],[-76,162],[-59,150],[-58,142]],
  [1.8, [-164,183],[-189,190],[-215,206],[-247,214],[-286,212],[-314,210],[-359,216]],
  [1.9, [-151,193],[-142,200],[-119,209],[-64,214],[-16,214],[19,209],[62,214],[105,209],[137,206],[179,195],[220,176],[251,143],[285,115],[335,78]],
  [3.2, [-224,-240],[-207,-231],[-190,-227],[-168,-228],[-144,-230],[-133,-234]],
  [2.6, [-207,-229],[-209,-212],[-190,-204],[-173,-208],[-166,-219],[-168,-228]],
  [2, [33,-195],[30,-203],[42,-204],[66,-196],[83,-184]],
  [3.2, [204,-147],[222,-157],[237,-155],[259,-151],[267,-139],[255,-124]],
  [1.6, [257,-154],[271,-164],[283,-169]],
  [3.1, [176,12],[163,29],[162,45],[174,56],[191,64],[203,81],[199,96]],
  [2.4, [199,96],[185,99],[182,110],[195,117],[213,116],[222,128],[213,141],[201,149],[196,161],[219,175]],
  [2.2, [182,110],[163,110],[153,122],[135,131],[132,149],[137,193],[136,205]],
  [2.4, [282,116],[298,121],[312,126],[336,134],[350,124],[351,98],[370,85],[410,88]],
  [3.6, [411,25],[424,40],[426,65],[413,88],[388,91]],
  [2.6, [383,-16],[386,-33],[402,-39],[424,-33],[423,-12],[410,23]],
  [2.4, [348,22],[363,4],[378,3],[391,12],[397,23]]
];
export const wornTracks = trackRuns.flatMap(([halfWidth, ...points]) =>
  points.slice(1).map(([x2,z2], i) => ({
    x1:points[i][0], z1:points[i][1], x2, z2, kind:'mud_road', halfWidth
  }))
);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const timber = 0x795338, iron = 0x434342, cream = 0xeddbab;
const slate = [0x837c70, 0x746f69, 0x938878, 0x686767, 0x988e82];

function frame(x, z, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return (u, y, v) => V(x + c*u - s*v, y, z + s*u + c*v);
}

// Mipmapped grit also breaks up the flat colours of sawn wood and masonry.
function grit(random) {
  const n = 128, data = new Uint8Array(n*n*4);
  for (let i = 0; i < n*n; i++) {
    const u = 2*Math.PI*(i%n)/n, v = 2*Math.PI*Math.floor(i/n)/n;
    const vein = v*7 + .56*Math.sin(u*3+v) + .25*Math.cos(u*7);
    const stain = 12*Math.sin(2*u+Math.cos(3*v)) + 8*Math.cos(vein);
    const k = Math.min(255, 242 + stain - 105*random()**3 - 19*random());
    data.set([k, k, k, 255], i*4);
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Bake straight into indexed buffers. No retained per-stone or per-branch objects.
function batch() {
  const xyz = [], rgb = [], uv = [], indices = [];
  function vertex(p, color, u, v, alpha = 1) {
    xyz.push(p.x, p.y, p.z);
    rgb.push(color.r, color.g, color.b, alpha);
    uv.push(u, v);
    return xyz.length/3 - 1;
  }
  function finish(parent, name, options, shadows) {
    if (!indices.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 4));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, ...options }));
    mesh.name = name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { vertex, indices, finish };
}

// Two-sided porcelain and painted wood share one atlas. Draw separate fronts
// and backs so the lettering stays right-reading from both directions of travel.
function paintSigns(labels, random) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256 * labels.length;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  labels.forEach(([name, caption, ground, trim, motel], i) => {
    ctx.save();
    ctx.translate(0, i*256);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#f6e4b7';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, 484, 228);
    ctx.fillStyle = trim;
    ctx.fillRect(22, 156, 468, 78);
    // Painted ridges behind the name, picking out a pale sunrise.
    ctx.fillStyle = '#edb055';
    ctx.beginPath();
    ctx.arc(276, 50, 23, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = '#e1c894';
    ctx.beginPath();
    for (const [x,y] of [[48,70],[137,39],[181,54],[226,28],[295,59],[348,40],[464,70]]) ctx.lineTo(x,y);
    ctx.fill();
    ctx.fillStyle = '#fff1ca';
    ctx.font = motel ? 'italic 900 84px Georgia, serif' : 'bold 74px Georgia, serif';
    ctx.fillText(name, 256, 142, 440);
    ctx.font = '900 65px sans-serif';
    ctx.fillText(caption, 256, 218, 427);
    for (const x of [30,482]) for (const y of [30,225]) {
      ctx.fillStyle = '#302b27';
      ctx.fillRect(x-4, y-4, 8, 8);
    }
    for (let j = 0; j < 1900; j++) {
      ctx.fillStyle = random() < .6 ? '#321e1644' : '#f0dfb532';
      ctx.fillRect(random()*508, random()*254, 1+random()**4*10, 1+random()*2);
    }
    ctx.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildLaurelTown(parent, getSurfaceY) {
  let seed = 4104;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = list => list[Math.floor(random()*list.length)];
  const solid = batch(), gravel = batch(), paint = batch();
  const cube = new THREE.BoxGeometry(), limb = new THREE.CylinderGeometry(.32, .5, 1, 6);
  const crown = new THREE.IcosahedronGeometry(1);
  const color = new THREE.Color(), temp = V(0,0,0), rotation = new THREE.Quaternion();
  const angles = new THREE.Euler(), up = V(0,1,0);
  const ground = p => getSurfaceY(p.x, p.z);
  function bake(geo, p, w, h, d, hex, shade = 1) {
    const { position, uv } = geo.attributes;
    color.setHex(hex).multiplyScalar(shade);
    let first;
    for (let i = 0; i < position.count; i++) {
      temp.fromBufferAttribute(position, i);
      temp.set(temp.x*w, temp.y*h, temp.z*d).applyQuaternion(rotation).add(p);
      const index = solid.vertex(temp, color, uv.getX(i), uv.getY(i));
      if (!i) first = index;
      if (!geo.index) solid.indices.push(index);
    }
    if (geo.index) for (const i of geo.index.array) solid.indices.push(first+i);
  }
  function box(p, w, h, d, hex, yaw = 0, tilt = 0) {
    rotation.setFromEuler(angles.set(tilt, -yaw, 0, 'YXZ'));
    bake(cube, p, w, h, d, hex);
  }
  function beam(a, b, width, hex, round = false) {
    const dir = b.clone().sub(a), length = dir.length();
    rotation.setFromUnitVectors(up, dir.normalize());
    bake(round ? limb : cube, a.clone().lerp(b,.5), width, length+.018, width, hex);
  }
  function post(p, width, hex, yaw = 0) {
    const bottom = ground(p) - .26;
    box(V(p.x,(bottom+p.y)/2,p.z), width,p.y-bottom,width,hex,yaw);
  }

  const labels = [];
  function board(p, yaw, width, label) {
    const i = labels.push(label)-1, half = width/2;
    const at = frame(p.x,p.z,yaw);
    box(p, width+.09, half+.09, .21, label[4] ? iron : timber, yaw);
    box(at(0,p.y+half/2+.06,0), width+.22,.075,.28, label[4] ? cream : 0x594231,yaw);
    for (const side of [-1,1]) {
      const white = color.setHex(0xffffff);
      const n = paint.vertex(at(-side*half,p.y-half/2,side*.112), white,0,-i-1+.01);
      paint.vertex(at( side*half,p.y-half/2,side*.112), white,1,-i-1+.01);
      paint.vertex(at( side*half,p.y+half/2,side*.112), white,1,-i-.01);
      paint.vertex(at(-side*half,p.y+half/2,side*.112), white,0,-i-.01);
      paint.indices.push(n,n+1,n+2,n,n+2,n+3);
    }
  }

  // Match the renderer's 4 m terrain triangles across the graded verges.
  // Sampling only the analytic height here clips track marks into the slope.
  function terrain(x,z) {
    const a = Math.floor(x/4)*4, b = Math.floor(z/4)*4;
    const u = (x-a)/4, v = (z-b)/4;
    const h1 = getSurfaceY(a+4,b), h2 = getSurfaceY(a,b+4);
    return u+v <= 1 ? getSurfaceY(a,b)*(1-u-v)+h1*u+h2*v
      : getSurfaceY(a+4,b+4)*(u+v-1)+h1*(1-v)+h2*(1-u);
  }
  function track(x,z, ex,ez, width, opacity = .42) {
    const length = Math.hypot(ex-x,ez-z), rows = Math.ceil(length/1.05);
    const at = frame(x,z,Math.atan2(ez-z,ex-x));
    const bands = [-.5,-.36,-.2,0,.2,.36,.5];
    const chalk = width < .2;
    for (let i = 0; i <= rows; i++) {
      const end = Math.min(1,i,rows-i);
      for (let j = 0; j < bands.length; j++) {
        const edge = j === 0 || j === bands.length-1;
        const p = at(length*i/rows,0,width*bands[j]*(edge ? .87+.2*random() : 1));
        p.y = terrain(p.x,p.z)+.027;
        color.setHex(chalk ? 0xc7b99a : j===2 || j===4 ? 0x9c9280 : 0x867b69).multiplyScalar(.82+.34*random());
        const n = gravel.vertex(p,color,p.x*.43,p.z*.43,edge ? 0 : opacity*end);
        const k = n-bands.length;
        if (i && j) gravel.indices.push(k-1,k,n-1, k,n,n-1);
      }
    }
  }
  function court(x,z, bays, side) {
    const half = bays*1.57;
    track(x-half-2,z,x+half+2,z,9,.52);
    for (let i = 0; i < bays; i++) {
      const u = x-half+(i+.5)*3.14, v = z+side*2.48;
      // Salvaged sleeper stops, with rusted retaining pins.
      const y = terrain(u,v);
      box(V(u,y+.04,v),1.94,.18,.21,0x796855,.035*(random()-.5));
      for (const dx of [-.68,.68]) box(V(u+dx,y+.135,v),.065,.024,.065,iron);
      if (i) track(u-1.57,v,u-1.57,v-side*5,.17,.69);
    }
  }

  // Drive mouths fade at the shoulder. Leave the US-441 sandbag pockets
  // and the forward screen on the inside of the loop open.
  court(-310,31,6,1);
  court(-405,-38,6,-1);
  court(-250,-20,5,-1);
  track(-317,20.2,-317,30,5.5);
  track(-302,20.1,-302,30,5.5);
  track(-397,-38,-389,-38,5);
  track(-389,-38,-386.9,-35.5,4.1);
  track(-256,-20,-256,1.85,5.5);
  track(-244,-20,-244,1.85,5.5);
  track(-275,-60,-275,2.1,4.1,.31);
  track(-283,-60,-267,-60,7);
  track(-191,-14,-173,-14,7);
  track(-180,-14,-180,1.4,5);
  track(-412,70,-372,68,4.4);
  track(-375,-86,-340,-84,4);
  track(-358,101,-342,102,3.8);
  track(-342,102,-341,113,3.6);
  track(-216,64,-216,75.7,3.5);
  track(-183,76,-173,85,4);
  track(-173,85,-170,99,4);
  track(-170,99,-156,99,4);
  track(-170,99,-176.7,133.6,2.8,.37);
  track(-285,211,-284,218.3,3.2);
  track(-215,204,-215,211.1,2.8);

  // Tall twin-pole motor court markers set obliquely to oncoming traffic.
  function motel(x,z,yaw,text,sub,base,accent) {
    const at = frame(x,z,yaw), y = getSurfaceY(x,z);
    for (const s of [-1,1]) {
      const u = s*1.33;
      post(at(u,y+5.45,0),.17,iron,yaw);
      post(at(u,y+.53,0),.46,0x958777,yaw);
      box(at(u,y+.56,0),.51,.09,.51,0xb3a187,yaw);
      for (const side of [-1,1]) {
        beam(at(u,y+5.3,0),at(u,y+5.48,side*.54),.055,iron);
        box(at(u,y+5.445,side*.54),.42,.13,.27,0x706455,yaw);
      }
    }
    board(at(0,y+4.23,0),yaw,4.2,[text,sub,base,accent,true]);
    // Painted arrow on the crossbar below the main cabinet.
    box(at(0,y+2.52,0),3.42,.62,.2,0x963e2b,yaw);
    for (const side of [-1,1]) {
      const p = (u,h) => at(u,y+2.52+h,side*.115);
      beam(p(-1.32,0),p(1.32,0),.08,cream);
      for (const h of [-.21,.21]) beam(p(.92,h),p(1.32,0),.075,cream);
    }
  }
  motel(-392,-28,3.53,'Alpine','M O T E L','#285451','#a43e27');
  motel(-296,25,2.06,'Smoky','MOTOR INN','#8c3827','#24504e');
  motel(-263,-4.8,-1.14,'Parkway','L O D G E','#263f46','#91552e');

  // Independent open market sheds, clear of the shop porches and entrances.
  function merchant(id, offset, width, stripe, label) {
    const b = buildings.find(row => row.id === id);
    const yaw = b.rotY, local = frame(b.x,b.z,yaw);
    const center = local(offset,0,b.depth/2+4.65);
    const at = frame(center.x,center.z,yaw), y = ground(center);
    const half = width/2, end = half-.24;
    for (const u of [-end,end]) {
      for (const v of [-1.12,1.12]) {
        const h = y+2.95-v*.23;
        post(at(u,h,v),.135,timber,yaw);
        beam(at(u,h-.59,v),at(u-Math.sign(u)*.58,h,v),.09,timber);
        post(at(u,y+.32,v),.24,0x796e5d,yaw);
      }
      beam(at(u,y+3.37,-1.43),at(u,y+2.71,1.43),.12,timber);
    }
    for (const v of [-1.12,1.12]) box(at(0,y+2.975-v*.23,v),width,.16,.14,timber,yaw);
    const count = 2*Math.round(width/.82)+1, panel = width/count;
    for (let i=0; i<count; i++) {
      const u = -half+(i+.5)*panel, tint = i%2 ? 0xdacba5 : stripe;
      box(at(u,y+3.07,0),panel+.005,.063,3.15,tint,yaw,.227);
      box(at(u,y+2.56,1.51),panel,.31,.06,tint,yaw);
      box(at(u,y+2.41,1.51),panel*.77,.09,.055,tint,yaw);
    }
    // Wrought bracket and short chain drops on the projecting gable sign.
    const s = offset > 0 ? 1 : -1, u = s*end;
    beam(at(u,y+2.58,1.1),at(u,y+2.58,3.66),.09,iron);
    beam(at(u,y+1.88,1.12),at(u,y+2.58,1.94),.075,iron);
    for (const v of [2,3.26]) beam(at(u,y+2.6,v),at(u,y+2.18,v),.043,iron);
    board(at(u,y+1.76,2.63),yaw+Math.PI/2,1.78,label);
    // A few slatted apple / dry goods boxes under one end of the canvas.
    for (let i=0; i<3; i++) {
      const cx = s*(end-.69-(i%2)*.89), z = -.34;
      const base = ground(at(cx,0,z)) + (i===2 ? .42 : -.06);
      box(at(cx,base+.21,z),.78,.42,.55,0x62472d,yaw);
      for (let row=0; row<3; row++) {
        box(at(cx,base+.08+.14*row,z),.82,.108,.59,pick([0xa17b50,0xb68b5c,0x916b45]),yaw);
      }
      for (const side of [-1,1]) box(at(cx+side*.34,base+.21,z+.3),.075,.42,.05,timber,yaw);
    }
  }
  merchant('town_shop_w1',-2.6,7.2,0x9d4431,['TRAILHEAD','DRY GOODS','#3f4937','#8e422f']);
  merchant('town_chalet_n2',2.4,6.3,0x395a51,['Timberline','CAMP SUPPLY','#733c27','#314a41']);
  merchant('town_outfitter_e2',-2.9,6.9,0x976435,['Gateway','FLY SHOP','#244748','#87351e']);
  merchant('town_river_inn',4.2,6.4,0x4c685d,['West Prong','RIVER INN','#724332','#2e4945']);

  // C4 abutments end 20 cm beyond the timber deck. Keep the entire walk
  // clear, with stone cheeks returning along the contour on either bank.
  const bridge = crossings.find(c => c.footOnly);
  const bank = frame(bridge.x,bridge.z,bridge.yaw);
  for (const sign of [-1,1]) {
    const abut = bridge.halfLength+.2, deck = bridge.deckY;
    const at = (u,h,v) => bank(sign*u,h,v);
    const landing = sign < 0 ? 18.55 : 17.35;
    const length = (landing-abut)/4;
    for (let i=0; i<4; i++) {
      const u = abut+length*(i+.5);
      const top = deck+.025+Math.max(0,ground(at(landing,0,0))-deck)*i/4;
      box(at(u,top-.65,0),length+.01,1.19,4.28,0x71685c,bridge.yaw);
      box(at(u,top-.065,0),length-.016,.13,4.38,pick(slate),bridge.yaw);
    }
    for (const side of [-1,1]) {
      const rail = side*(bridge.halfWidth-.22);
      for (const u of [15,landing]) {
        box(at(u,deck+.55,rail),.15,1.13,.15,iron,bridge.yaw);
        box(at(u,deck+1.14,rail),.2,.09,.2,0x7c6850,bridge.yaw);
      }
      for (const h of [.53,1.05]) beam(at(15,deck+h,rail),at(landing,deck+h,rail),.09,iron);

      const run = sign < 0 ? (side > 0 ? 33 : 24) : (side > 0 ? 18 : 13);
      const wall = (v,h=0) => at(17.25,h,side*v);
      // Stagger the courses, vary the stone faces and tuck the footing
      // into the river slope. Gaps lead to short flights of fishing steps.
      const gap = sign < 0 ? 11 : 8;
      for (const [from,to] of [[2.23,gap],[gap+2.55,run]]) {
        for (let row=0; row<4; row++) {
          let start = from;
          while (start < to-.01) {
            let end = start+.62+random()*.75;
            if (end > to-.43) end = to;
            const mid = (start+end)/2;
            const h = ground(wall(mid))+.43;
            const cap = row===3, height = row===0 ? .72 : cap ? .145 : .235;
            const top = h + (cap ? 0 : -.135-(2-row)*.225);
            box(wall(mid,top-height/2),cap ? .87 : .68+random()*.095,
              height,end-start-.009,pick(slate),bridge.yaw);
            start = end;
          }
        }
        const count = Math.max(1, Math.round((to-from)/2.3));
        let prev;
        for (let i=0; i<=count; i++) {
          const v = from+.14+(to-from-.28)*i/count;
          const y = ground(wall(v))+.43;
          const p = wall(v,y+.69);
          box(wall(v,y+.31),.105,.78,.105,iron,bridge.yaw);
          box(wall(v,y+.03),.22,.08,.22,0x55483a,bridge.yaw);
          if (prev && !(i===count-1 && count>4)) {
            beam(prev,p,.095,iron);
            beam(prev.clone().addScaledVector(up,-.33),p.clone().addScaledVector(up,-.33),.06,iron);
          }
          prev = p;
        }
      }
      for (let i=0; i<8; i++) {
        const u = 18.1-i*.43, v = side*(gap+1.275);
        const top = ground(at(u,0,v))+.14;
        box(at(u,top-.32,v),.445,.62,2.43,0x6c6459,bridge.yaw);
        box(at(u,top-.06,v),.465,.12,2.45,pick(slate),bridge.yaw);
      }
    }
  }

  // Mynatt's old orchard: riven chestnut rails, missing bays, pollarded
  // apple trunks and sparse bronze leaf clusters on the surviving leaders.
  function fence(x,z,ex,ez) {
    const yaw = Math.atan2(ez-z,ex-x), n = Math.round(Math.hypot(ex-x,ez-z)/3.25);
    let prev;
    for (let i=0; i<=n; i++) {
      const p = V(x+(ex-x)*i/n,0,z+(ez-z)*i/n);
      p.y = ground(p);
      post(p.clone().addScaledVector(up,1.13+random()*.16),.17,0x68503d,yaw+.17*random());
      if (prev) for (const h of [.43,.9]) {
        const a = prev.clone().addScaledVector(up,h);
        const b = p.clone().addScaledVector(up,h===.9 && i===n && n>4 ? .59 : h);
        beam(a,b,.124,pick([0x886849,0x9b7953,0x795c42]));
      }
      prev = p;
    }
  }
  fence(-308,213,-291,214);
  fence(-280,214,-259,212);
  fence(-252,211,-225,208);
  fence(-274,213.4,-276,196);
  fence(-267,194,-243,190);
  fence(-235,189,-224,188);
  fence(-224,188,-225,201);
  const leaves = [0x96602b,0x996b2d,0x80502a,0xaf7330,0x787332,0x9b451e];
  const oldRows = [
    [-268,201],[-259,199],[-250,198,true],[-241,196],[-232,195],
    [-263,207,true],[-254,205],[-245,204],[-229,202],[-299,204]
  ];
  function appleTree(x,z,bare) {
    const y = getSurfaceY(x,z), phase = random()*6.28;
    const fork = V(x+random()*.4,y+1.25+random()*.4,z-.14);
    beam(V(x,y-.29,z),fork,.5,0x54402e,true);
    const tint = pick(leaves);
    for (let j=0; j<5; j++) {
      const a = phase+j*2.4, dx = Math.cos(a), dz = Math.sin(a);
      const bend = fork.clone().add(V(dx,.45+random()*.65,dz));
      beam(fork,bend,.23,0x5e4834,true);
      for (const k of [-1,1]) {
        const tip = bend.clone().add(V(dx*.56-dz*k*.46,.45+random(),dz*.56+dx*k*.46));
        beam(bend,tip,.113,0x71543c,true);
        if (bare || random()<.16) {
          beam(tip,tip.clone().add(V(dx*.55,.5,dz*.55)),.048,0x644e3c,true);
          continue;
        }
        for (let m=0; m<4; m++) {
          const p = tip.clone().addScaledVector(V(random()-.5,random()*.63-.2,random()-.5),m ? 1 : .2);
          rotation.setFromEuler(angles.set(random()*.5,a,random()*.4));
          bake(crown,p,.58+random()*.4,.42+random()*.33,.65+random()*.3,
            m===0 ? pick(leaves) : tint,.76+random()*.41);
        }
      }
    }
  }

  for (const row of oldRows) appleTree(...row);
  // Trace the old apple rows with gaps where the ravine footpath and the
  // approach to the barn pass through. Keep crowns low under the unit plates.
  for (const [x,z,cols,rows] of [[166,81,4,3], [177,125,4,4], [302,147,6,3]]) {
    for (let i=0;i<cols;i++) for (let j=0;j<rows;j++) {
      const px=x+7*i+1.2*j+random(), pz=z+7*j-1.1*i+random();
      if (random()<.1 || (x===166 && pz>92 && px>182)) continue;
      appleTree(px,pz,random()<.11);
    }
  }
  fence(159,79,186,75);
  fence(161,125,169,146);
  fence(171,150,200,145);
  fence(214,147,222,143);
  fence(295,144,312,141);
  fence(323,138,342,136);
  fence(345,141,348,159);
  fence(301,168,325,165);
  fence(173,101,161,101);
  fence(-189,182,-172,179);
  fence(-162,176,-158,175);
  fence(-138,191,-118,182);
  fence(216,-169,232,-176);
  fence(234,-176,245,-178);
  fence(260,-143,268,-148);
  fence(-225,-217,-212,-211);
  fence(-171,-204,-152,-207);

  function placeSign(x,z,yaw,width,caption,sub) {
    const at=frame(x,z,yaw), y=ground(at(0,0,0))+2.2;
    for (const k of [-1,1]) post(at(k*width*.38,y+.28,0),.17,timber,yaw);
    board(at(0,y,0),yaw,width,[caption,sub,'#28463e','#8e4028']);
  }
  placeSign(-210,-231,.04,3.6,'Highline','TIMBER CO.');
  placeSign(-163,-5,.45,3.6,'Highline','TIMBER GRADE');
  // Trail blazes alternate at the bends. Seat posts on the visible triangles,
  // especially where the uphill and downhill shoulders differ by several metres.
  const blaze = { loggersTrace: 0xe8ad3a, gateSteps: 0xe37247, riverCut: 0x6eb5bb };
  for (const seg of ridgeTrails) {
    const dx = seg.x2 - seg.x1, dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const offset = (seg.halfWidth + .76) / len;
    for (const side of [-1,1]) {
      const x = (seg.x1 + seg.x2) / 2 - side*dz*offset;
      const z = (seg.z1 + seg.z2) / 2 + side*dx*offset;
      // Leave the paved junctions open.
      if (z < -212 || (x > 70 && z < -165) || (x < -150 && z > -105)) continue;
      const y = terrain(x,z), yaw = Math.atan2(dz,dx);
      box(V(x,y+.41,z),.22,1.45,.22,0x59422e,yaw);
      box(V(x,y+.86,z),.234,.28,.234,cream,yaw);
      box(V(x,y+.86,z),.24,.17,.24,blaze[seg.roadId],yaw);
    }
  }
  placeSign(265,-151,.38,3.2,'FIRE WATCH','RANGER  04');
  placeSign(-137,188,-.22,3.4,'West Prong','GRIST MILL');
  placeSign(215,112,.12,3.6,'Sugarlands','APPLE HOUSE');
  merchant('orchard_packhouse',-2.4,6.8,0x923823,['CIDER','WIND FALLS','#744023','#554627']);

  // Cordwood stacks with sawn ends and individual crib stakes.
  for (const [x,z,yaw] of [[-187,-218,.12],[-178,-217,.12],[-188,-214,.12],
    [-212,-222,-.25],[-222,-225,-.12],[-149,194,-.21],[-136,174,-.21]]) {
    const at=frame(x,z,yaw);
    for (const d of [-1,1]) {
      const p=at(d*2.45,0,0);
      box(at(d*2.45,ground(p)+.035,0),.32,.24,3.46,timber,yaw);
      for (const side of [-1,1]) {
        const q=at(d*2.45,0,side*1.48);
        post(at(d*2.45,ground(q)+1.6,side*1.48),.17,0x564532,yaw);
      }
    }
    for (let row=0;row<4;row++) for (let i=0;i<6-row;i++) {
      const v=(i-(5-row)*.5)*.46, length=3+random()*.62;
      const ends=[-1,1].map(k=>{
        const p=at(k*length,0,v);
        p.y=ground(p)+.32+row*.39;
        return p;
      });
      beam(...ends,.55,pick([0x624535,0x664933,0x473428,0x503b2c]),true);
      for (const k of [0,1]) {
        const p=ends[k];
        beam(p,p.clone().lerp(ends[1-k],-.005),.35,pick([0xc3915a,0xd9ad75,0xb98850]),true);
      }
    }
  }

  // The mill's dry overshot wheel faces the footbridge. The wooden race
  // stays on its own trestles so the deck and its railings remain clear.
  {
    const mill=frame(-147,184,-.18), hub=ground(mill(0,0,-6.2))+2.46;
    const rim=(angle,d,r=2.25)=>mill(r*Math.cos(angle),hub+r*Math.sin(angle),d);
    const step=Math.PI/12;
    for (let i=0;i<24;i++) {
      const a=i*step;
      for (const d of [-5.52,-6.86]) {
        beam(rim(a,d),rim(a+step,d),.22,0x5d3820);
        beam(rim(a,d,2.39),rim(a+step,d,2.39),.067,iron);
        if (!(i%3)) beam(mill(0,hub,d),rim(a,d),.19,timber);
      }
      beam(rim(a,-5.54),rim(a,-6.84),.25,0x94643c);
    }
    beam(mill(0,hub,-4.1),mill(0,hub,-7.5),.46,iron,true);
    for (const k of [-1,1]) {
      post(mill(k*.83,hub,-7.25),.24,0x4f3420,-.18);
      beam(mill(k*.83,hub-1.3,-7.25),mill(0,hub,-7.25),.15,timber);
      for (const x of [2.4,6.4,10.4]) post(mill(x,hub+2.83,-6.2+k*.62),.22,timber,-.18);
      box(mill(6.1,hub+2.96,-6.2+k*.64),10.4,.46,.13,0x775131,-.18);
    }
    box(mill(0,hub-.14,-7.25),2.4,.26,.36,timber,-.18);
    box(mill(6.1,hub+2.76,-6.2),10.5,.16,1.3,0x523823,-.18);
  }

  // Triangulated fire-watch radio mast and white/red obstruction bands.
  {
    const x=266,z=-165,y=getSurfaceY(x,z);
    const point=(i,j)=>V(x+(1.45-j*.105)*Math.cos(i*2.0944),y+j*1.85,z+(1.45-j*.105)*Math.sin(i*2.0944));
    for (let i=0;i<3;i++) {
      post(point(i,.3),.55,0x847c71);
      for (let j=0;j<7;j++) {
        const color=j%4<2 ? 0x973526 : 0xbdb7ac;
        beam(point(i,j),point(i,j+1),.13,color);
        beam(point(i,j+1),point((i+1)%3,j+1),.086,color);
        beam(point(i,j),point((i+1)%3,j+1),.067,color);
      }
      beam(point(i,7),V(x,y+14,z),.12,iron);
    }
    beam(V(x,y+14,z),V(x,y+16,z),.11,cream);
    box(V(x,y+16,z),.31,.46,.31,0xd65728);
  }

  dressFieldPosts({frame, ground, beam, box, post, random});
  cube.dispose();
  limb.dispose();
  crown.dispose();
  const map = grit(random);
  solid.finish(parent,'laurel-town-timber-and-stone',{map},true);
  gravel.finish(parent,'laurel-town-gravel',{
    map, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
  },false);
  if (typeof document !== 'undefined') {
    const signs = paintSigns(labels,random);
    signs.repeat.y = 1/labels.length;
    signs.offset.y = 1;
    paint.finish(parent,'laurel-town-painted-signs',{
      map:signs, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
    },false);
  }
}
