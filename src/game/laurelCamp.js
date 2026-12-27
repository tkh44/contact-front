import * as THREE from 'three';

const { sin, cos, PI } = Math;
const sides = [-1, 1];
const steel = 0x393c36, black = 0x222620, wood = 0x906942, brass = 0xb59760;
const rope = 0xc3ac7c, webbing = 0x575436, enamel = 0xc8c3a9, army = 0x656946;

// A metre of worn fabric, or a perforated scrim with larger irregular patches.
// Periodic frequencies keep both tiles continuous across the draped panels.
function clothTexture(random, net = false) {
  const size = 128, data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size, y = Math.floor(i / size);
    const u = x * 2 * PI / size, v = y * 2 * PI / size;
    const stain = sin(3*u + sin(5*v)) + cos(4*v + sin(2*u)) + .5*sin(9*u + 7*v);
    const grain = 32 * random() + 6 * ((x & 1) + (y & 1));
    const tone = net ? 97 + grain + (stain > .65 ? 101 : stain < -.6 ? 0 : 50)
      : 207 + grain + 9 * stain;
    const hole = net && sin(6*u + .8*sin(7*v)) * cos(6*v + .7*cos(5*u)) > .37;
    data.set([tone, tone, tone, hole ? 0 : 255], i * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Bake indexed primitives and custom cloth panels directly into static batches.
export class Batch {
  positions = [];
  colors = [];
  uv = [];
  indices = [];
  tint = new THREE.Color();

  vertex([x, y, z], color, u, v, alpha = 1) {
    this.positions.push(x, y, z);
    this.tint.setHex(color);
    this.colors.push(this.tint.r, this.tint.g, this.tint.b, alpha);
    this.uv.push(u, v);
  }

  quad(a, b, c, d, color, uv = [0, 0, 1, 1], opacity = [1, 1, 1, 1]) {
    const n = this.positions.length / 3;
    const [u, v, s, t] = uv;
    this.vertex(a, color, u, v, opacity[0]);
    this.vertex(b, color, s, v, opacity[1]);
    this.vertex(c, color, s, t, opacity[2]);
    this.vertex(d, color, u, t, opacity[3]);
    this.indices.push(n, n+1, n+2, n, n+2, n+3);
  }

  add(shape, matrix, color) {
    const start = this.positions.length / 3;
    const { position, uv } = shape.attributes;
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.vertex(point, color, uv.getX(i), uv.getY(i));
    }
    for (const index of shape.index.array) this.indices.push(start + index);
  }

  mount(parent, name, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 4));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.indices);
    if (!material.isMeshBasicMaterial) geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
    parent.add(mesh);
  }
}

export function buildLaurelCamp(parent, getSurfaceY) {
  let seed = 44198;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const camp = new Batch(), hq = new Batch(), scrim = new Batch();
  const lights = new Batch(), ground = new Batch();
  const cube = new THREE.BoxGeometry(), tube = new THREE.CylinderGeometry(1, 1, 1, 8);
  const cord = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true);
  const sack = new THREE.SphereGeometry(1, 8, 5);
  const object = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3();
  let solid = camp;

  function box(x, y, z, w, h, d, color, yaw = 0, batch = solid) {
    object.position.set(x, y, z);
    object.rotation.set(0, yaw, 0);
    object.scale.set(w, h, d);
    object.updateMatrix();
    batch.add(cube, object.matrix, color);
  }

  function rod(a, b, radius, color, batch = solid) {
    axis.fromArray(b).sub(object.position.fromArray(a));
    object.position.addScaledVector(axis, .5);
    object.scale.set(radius, axis.length(), radius);
    object.quaternion.setFromUnitVectors(up, axis.normalize());
    object.updateMatrix();
    batch.add(radius < .04 ? cord : tube, object.matrix, color);
  }

  function post(x, z, height, radius, color) {
    const y = getSurfaceY(x, z);
    rod([x, y-.07, z], [x, y+height, z], radius, color);
    return y + height;
  }

  const surface = (x, z) => [x, getSurfaceY(x, z) + .018, z];
  function stain(x, z, w, d, color = 0x170f08, strength = .58) {
    const rim = (i, r) => {
      const a = i * PI / 10;
      const k = r * (1 + .07*sin(5*a + x) + .055*cos(7*a + z));
      return surface(x + w*k*cos(a), z + d*k*sin(a));
    };
    for (let i = 0; i < 20; i++) {
      ground.quad(rim(i, .45), rim(i+1, .45), rim(i+1, 1), rim(i, 1),
        color, undefined, [strength, strength, 0, 0]);
      ground.quad(surface(x, z), rim(i, .45), rim(i+.5, .45), rim(i+1, .45),
        color, undefined, Array(4).fill(strength));
    }
  }

  function guy(top, x, z) {
    const y = post(x, z, .16, .033, wood);
    rod(top, [x, y-.035, z], .014, rope);
  }

  function lamp(x, y, z) {
    rod([x,y-.19,z], [x,y,z], .093, 0xffcf77, lights);
    rod([x,y,z], [x,y+.06,z], .16, steel);
    rod([x,y-.21,z], [x,y-.18,z], .11, steel);
    stain(x, z, 1.24, 1.17, 0xffa12b, .18);
  }

  // Three field tents. Ribs pull the canvas taut at the ties, with a shallow
  // catenary along the ridge and a deeper scallop at each unsupported hem.
  function tent(x, z, fabric, peak, number) {
    const y = getSurfaceY(x,z), front = z+2.55;
    stain(x,z,2.83,3.92);
    const roof = (s, u, v) => {
      const sag = sin(v*PI) ** 2;
      return [x+s*(1.85*u - .055*u*sag),
        y+peak+(1.51-peak)*u - .085*sin(PI*u) - (.035+.072*u)*sag,
        z-2.68+v*1.34];
    };
    // Follow the roof tessellation so the weather fly and canvas repairs
    // keep their sag and never intersect a ridge or a guy line.
    function fly(s, u0, u1, v0, v1, lift, shade) {
      const corner = (u,v) => {
        const a = roof(s,u,v);
        a[1] += lift;
        a[0] += s*lift*.32;
        return a;
      };
      for (let i=v0; i<v1; i+=.25) for (let j=u0; j<u1; j+=.25) {
        solid.quad(corner(j,i),corner(j+.25,i),corner(j+.25,i+.25),corner(j,i+.25),
          shade,[2*j,i,2*j+.5,i+.25]);
      }
    }
    for (const s of sides) {
      const edge = x+s*1.7;
      if (number === 1) {
        fly(s,.25,.75,s>0 ? .5 : 2.25,s>0 ? 1.25 : 2.75,.024,0x534936);
      } else if (number === 2) {
        fly(s,0,.75,0,4,.064,0x474f39);
        for (let i=0; i<=4; i++) {
          const a=roof(s,.75,i);
          rod([a[0]+s*.02,a[1]+.069,a[2]],roof(s,1,i),.03,rope);
        }
      }
      const wallTop = v => {
        const u = 1.7 / (1.85 - .055*sin(v*PI)**2);
        return [edge,roof(s,u,v)[1],z-2.55+v*1.275];
      };
      for (let i = 0; i < 16; i++) {
        const v = i/4, t = (i+1)/4;
        for (let j = 0; j < 4; j++) {
          const a = j/4, b = (j+1)/4;
          solid.quad(roof(s,a,v), roof(s,b,v), roof(s,b,t), roof(s,a,t), fabric,
            [a*2.3,v*1.34,b*2.3,t*1.34]);
          if (!(i%4)) rod(roof(s,a,v), roof(s,b,v), .022, webbing);
        }
        const p = roof(s,1,v), q = roof(s,1,t);
        const skirt = ([px,py,pz]) => [px,py-.15,pz];
        solid.quad(p,q,skirt(q),skirt(p),fabric,[v,0,t,.13]);
        const a = wallTop(v), b = wallTop(t);
        solid.quad(a,b,[edge,y-.04,b[2]],[edge,y-.04,a[2]],fabric,[v*1.27,0,t*1.27,1.5]);
        if (s === 1) rod(roof(s,0,v),roof(s,0,t),.042,webbing);
        if (!(i%4)) guy(p, x+s*2.51, p[2]+(v-2)*.19);
      }
      for (let j=0; j<4; j++) rod(roof(s,j/4,4),roof(s,(j+1)/4,4),.025,webbing);
      guy(roof(s,1,4),x+s*2.51,z+3.06);
      box(edge,y+.11,z,.06,.28,5.14,webbing);
      for (const offset of [-1.25,1.25]) {
        box(edge+s*.031,y+.91,z+offset,.032,.53,1.04,black);
        for (const k of [-.25,0,.25]) box(edge+s*.06,y+.91,z+offset+k,.03,.55,.035,webbing);
        rod([edge+s*.065,y+1.21,z+offset-.57],[edge+s*.065,y+1.21,z+offset+.57],.076,army);
      }

      // Gable halves, tied-open doors and the dark interior beyond them.
      for (const end of sides) {
        const f = z+end*2.55;
        const lintel = end === 1 ? 1.96 : 1.42;
        solid.quad([x,y+lintel,f],[edge,y+1.42,f],[edge,y+1.59,f],[x,y+peak-.01,f],fabric);
      }
      solid.quad([x+s*.97,y+1.67,front],[edge,y+1.44,front],
        [edge,y-.04,front],[x+s*.97,y-.04,front],fabric);
      if (number === 3) {
        // The sleeping tent is buttoned down. Two slightly overlapping
        // panels give the entrance a seam and an uneven hem.
        const f = front + (s>0 ? .062 : .041);
        solid.quad([x-s*.032,y+1.965,f],[x+s*1.02,y+1.64,f],
          [x+s*1.02,y-.03,f+.05],[x-s*.032,y+.034,f+.11],fabric);
        rod([x+s*.054,y+1.93,f+.021],[x+s*.054,y+.04,f+.133],.019,webbing);
      } else {
        const tie = [x+s*1.14,y+.69,front+.135];
        solid.quad([x+s*.26,y+1.86,front+.03],[x+s*1.04,y+1.49,front+.03],tie,
          [x+s*.92,y+.71,front+.17],fabric);
        solid.quad([x+s*.92,y+.71,front+.17],tie,[x+s*1.01,y-.03,front+.04],
          [x+s*.65,y-.03,front+.12],fabric);
        rod([x+s*.26,y+1.86,front+.04],[x+s*.92,y+.71,front+.18],.034,rope);
        box(x+s*1.04,y+.7,front+.17,.27,.065,.055,webbing);
      }
      box(x+s*1.02,y+.3,z+.6,.73,.13,1.99,webbing);
      for (const dz of [-.28,1.48]) box(x+s*1.02,y+.12,z+dz,.62,.29,.05,steel);
      rod([x+s*1.32,y+.48,z-.15],[x+s*.72,y+.48,z-.15],.14,0x786d52);
    }
    if (number === 2) {
      // An open-fronted dispatch porch inside the existing guy-line apron.
      const high = [x,y+2.37,front+.14], low = [x,y+2.03,front+1.32];
      for (const s of sides) {
        const a = [x+s*1.29,y+1.87,front+.14], b = [x+s*1.29,y+1.73,front+1.32];
        solid.quad(high,a,b,low,0x565d40);
        rod(a,b,.034,webbing);
        rod(b,[b[0],getSurfaceY(b[0],b[2])-.03,b[2]],.034,steel);
        rod(b,low,.028,army);
        rod(a,[a[0],a[1]-.3,front],.032,steel);
      }
      rod(high,low,.038,webbing);
    }
    if (number === 3) {
      // Stove jack and capped flue on the far end of the closed tent.
      const [px,py,pz] = roof(1,.5,1);
      fly(1,.25,.75,.75,1.25,.032,0x504b3a);
      rod([px,py-.35,pz],[px,y+peak+.58,pz],.103,steel);
      rod([px,y+peak+.58,pz],[px,y+peak+.66,pz],.152,black);
      rod([px,y+peak+.67,pz],[px,y+peak+.713,pz],.201,steel);
    }
    box(x,y+.73,z-2.55,3.43,1.55,.04,army);
    box(x,y+.031,z,3.42,.045,5.1,0x393528);
    box(x,y+1.94,front+.03,1.18,.2,.048,fabric);
    for (let i=0; i<number; i++) box(x+.05*i*2-.05*(number-1),y+2.13,front+.009,.055,.22,.022,enamel);
    rod([x,y+peak-.04,front],[x,y+1.96,front+.23],.021,steel);
    lamp(x,y+1.96,front+.23);
    // Slatted duckboard and a pair of muddy boots left at the door.
    for (let i=0; i<5; i++) box(x,y+.026,front+.1+i*.176,1.15,.063,.156,i%2 ? wood : 0x80613f);
    for (const s of sides) {
      const bx = x+.89+s*.103;
      box(bx,y+.069,front+.46,.16,.16,.32,0x352c22,s*.14);
      box(bx,y+.17,front+.39,.16,.18,.17,0x473a28);
    }
  }

  for (const [i, x] of [434.8,440,445.2].entries()) {
    tent(x,93.7,[0x8c7351,0x71784b,0x979364][i],[2.60,3.12,2.78][i],i+1);
  }

  function pallet(x,z) {
    const y = getSurfaceY(x,z);
    stain(x,z,1.24,1.03);
    for (const dx of [-.66,0,.66]) box(x+dx,y+.047,z,.13,.14,1.18,wood);
    for (let i=0; i<6; i++) box(x,y+.145,z-.49+.196*i,1.65,.065,.17,brass);
    for (let i=0; i<5; i++) {
      const px = x + (i===4 ? -.09 : i%2 ? .398 : -.398);
      const py = y + (i===4 ? .795 : .385);
      const pz = z + (i===4 ? .067 : i<2 ? -.27 : .27);
      box(px,py,pz,.768,.42,.523,i%3 ? army : wood);
      for (const dx of [-.265,.265]) box(px+dx,py,pz,.048,.442,.544,steel);
      box(px,py,pz+.264,.252,.095,.013,0xcdb989);
      box(px,py+.095,pz+.275,.18,.045,.033,black);
    }
  }

  function bags(x,z,count) {
    const y = getSurfaceY(x,z);
    for (let row=0; row<3; row++) {
      const n = count - row%2;
      for (let i=0; i<n; i++) {
        const t = i-(n-1)/2;
        object.position.set(x+t*.65, y+.082+row*.185, z-.035*t*t+random()*.05);
        object.rotation.set(0,t*.1+random()*.12,random()*.08-.04);
        object.scale.set(.388,.134,.228);
        object.updateMatrix();
        solid.add(sack, object.matrix, [0xb19a67,0xa18e5d,0x908559][(random()*3)|0]);
      }
    }
  }

  function table(x,z) {
    const y = getSurfaceY(x,z);
    for (const s of sides) {
      for (const t of sides) rod([x+s*.97,y-.04,z+t*.39],[x+s*.88,y+.78,z-t*.34],.039,steel);
    }
    box(x,y+.8,z,2.4,.09,.86,wood);
    return y+.845;
  }

  function cup(x,y,z) {
    rod([x,y,z],[x,y+.147,z],.076,enamel);
    rod([x,y+.146,z],[x,y+.151,z],.062,0x4b3523);
    box(x+.085,y+.075,z,.07,.073,.03,enamel);
  }

  // Twin tyre ruts curve around the east end of the depot and fade at signals.
  const route = new THREE.CatmullRomCurve3([[423,81],[425,89],[430,96],[436,98.35],[446,98.35]]
    .map(([x,z]) => new THREE.Vector3(x,0,z)));
  const points = route.getSpacedPoints(102);
  for (let i=0; i<points.length-1; i++) {
    const a = points[i], b = points[i+1];
    const dir = b.clone().sub(a).normalize();
    const fade = Math.min(1,i/13,(102-i)/16);
    const track = (p,r,t=0) => surface(p.x-dir.z*r+dir.x*t,p.z+dir.x*r+dir.z*t);
    for (const s of sides) {
      const r = s*.88;
      ground.quad(track(a,r-.24),track(a,r+.24),track(b,r+.24),track(b,r-.24),
        0x513421,undefined,Array(4).fill(.29*fade));
      for (const k of sides) {
        ground.quad(track(a,r,.03),track(a,r+.18*k,.12),track(a,r+.18*k,.2),track(a,r,.11),
          0x23180f,undefined,Array(4).fill((.23+random()*.23)*fade));
      }
    }
  }

  function shelter(x,z,net) {
    const y = getSurfaceY(x,z);
    stain(x,z,3.15,3.35);
    const sheet = net ? scrim : solid;
    const cloth = net ? 0x838357 : 0xa69668;
    const point = (i,j) => {
      const u = i/12, v = j/12;
      const drop = .29*sin(PI*u) + .23*sin(PI*v);
      const lift = net ? .89*sin(PI*u)*sin(PI*v) : .68*v;
      return [x+4.04*(u-.5), y+2.26+lift-drop, z+3.54*(v-.5)];
    };
    for (let i=0; i<12; i++) {
      for (let j=0; j<12; j++) {
        sheet.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),cloth,
          [i/4,j/4,(i+1)/4,(j+1)/4]);
      }
      for (const edge of [0,12]) {
        const a = point(edge,i), b = point(edge,i+1);
        rod(a,b,.021,webbing);
        rod(point(i,edge),point(i+1,edge),.021,webbing);
        if (net) {
          const flap = ([px,py,pz],k) => [px+(edge ? .13 : -.13),py-.45-.17*sin(k*4),pz];
          sheet.quad(a,b,flap(b,i+1),flap(a,i),cloth,[i/4,0,(i+1)/4,.45]);
        }
      }
    }
    for (const a of [0,12]) for (const b of [0,12]) {
      const p = point(a,b);
      post(p[0],p[2],p[1]-getSurfaceY(p[0],p[2])+.055,.052,wood);
      guy(p,x+(a ? 2.55 : -2.55),z+(b ? 2.48 : -2.48));
    }
    if (net) post(x,z,point(6,6)[1]-y,.054,wood);
    const [lx,ly,lz] = point(6,12);
    rod([lx,ly,lz],[lx,ly-.18,lz],.015,steel);
    lamp(lx,ly-.18,lz);
  }

  // Galley with a wood-fired range, paired stockpots and a capped outside flue.
  shelter(434.8,102.35,false);
  {
    const x = 434.25, z = 101.29, y = getSurfaceY(x,z);
    box(x,y+.39,z,1.78,.83,.94,steel);
    box(x,y+.82,z,1.9,.083,1.03,black);
    for (const s of sides) {
      const px = x+s*.442;
      box(px,y+.42,z+.478,.67,.45,.045,black);
      for (let i=0; i<4; i++) box(px-.15+i*.1,y+.317,z+.506,.043,.092,.016,0xd77432,0,lights);
      box(px,y+.55,z+.53,.26,.045,.056,brass);
      rod([px,y+.85,z],[px,y+1.25,z],.337,0x777a6e);
      rod([px,y+1.25,z],[px,y+1.295,z],.356,0x9e9f8e);
      box(px,y+1.327,z,.17,.07,.06,black);
      box(px,y+1.17,z,.84,.045,.055,steel);
    }
    const fx = x-.56, fz = 100.12;
    rod([fx,y+.59,z],[fx,y+.59,fz],.13,steel);
    rod([fx,y+.5,fz],[fx,y+3.55,fz],.114,steel);
    for (const h of [.7,1.8,3.43]) rod([fx,y+h,fz],[fx,y+h+.064,fz],.14,black);
    rod([fx,y+3.54,fz],[fx,y+3.61,fz],.217,steel);
    const counter = table(434.57,103.53);
    for (let i=0; i<4; i++) {
      const px = 433.74+i*.51;
      rod([px,counter,103.57],[px,counter+.055,103.57],.179,enamel);
      cup(px+.15,counter,103.27);
    }
    for (const dz of [101.1,101.81]) {
      const px = 436.12, py = getSurfaceY(px,dz);
      rod([px,py-.03,dz],[px,py+.91,dz],.31,army);
      for (const h of [.09,.47,.87]) rod([px,py+h,dz],[px,py+h+.047,dz],.322,steel);
      rod([px+.16,py+.9,dz],[px+.16,py+.95,dz],.055,black);
    }
    bags(434.77,105.04,6);
  }

  // Mess benches, half-finished meals, a field notebook and drying laundry.
  {
    const x = 440, z = 102.33, y = table(x,z);
    stain(x,z,2.2,1.95);
    for (const s of sides) {
      box(x,y-.36,z+s*.87,2.64,.093,.33,0x9e774e);
      for (const t of sides) box(x+t*1.03,y-.64,z+s*.87,.11,.51,.29,webbing);
      cup(x+s*.85,y,z+s*.19);
      box(x+s*.45,y+.024,z+s*.11,.38,.05,.28,0x929685,.15*s);
    }
    box(x,y+.017,z,.33,.034,.39,0xc6b889,-.14);
    const line = i => [438.45+i*.31, y+1.05-.23*sin(PI*i/10),104.34];
    for (const i of [0,10]) post(line(i)[0],104.34,1.96,.037,wood);
    for (let i=0; i<10; i++) {
      const a = line(i), b = line(i+1);
      rod(a,b,.012,rope);
      if (i%3 === 2) continue;
      const len = [.58,.48,.72][Math.floor(i/3)%3];
      const hem = ([px,py,pz]) => [px+.062,py-len,pz+.15+.06*cos(px*12)];
      solid.quad(a,b,hem(b),hem(a),[0x888765,0xb4aa88,0x636953,0x999281][Math.floor(i/3)]);
    }
  }

  function radio(x,y,z) {
    box(x,y+.207,z,.64,.414,.425,army);
    box(x,y+.212,z+.217,.56,.324,.025,black);
    box(x-.111,y+.258,z+.237,.214,.082,.012,0xffb758,0,lights);
    for (const dx of [-.18,-.06,.12,.2]) rod([x+dx,y+.121,z+.22],[x+dx,y+.121,z+.267],.033,brass);
    rod([x+.26,y+.37,z-.11],[x+.33,y+1.03,z-.11],.012,steel);
  }

  function mast(x,z,height) {
    const y = post(x,z,height,.081,steel);
    rod([x,y,z],[x,y+1.34,z],.036,steel);
    for (const h of [-1.7,-.25,.74]) {
      rod([x,y+h,z],[x,y+h+.115,z],.097,brass);
    }
    rod([x,y+.55,z-.94],[x,y+.55,z+.94],.032,steel);
    for (let i=0; i<5; i++) {
      const dz = z-.79+i*.395, w = .79-.08*i;
      rod([x-w,y+.55,dz],[x+w,y+.55,dz],.027,0x989684);
    }
    rod([x,y+1.33,z],[x,y+1.49,z],.063,0xff6331,lights);
    return [x,y-.87,z];
  }

  shelter(445.2,102.53,true);
  {
    const x = 444.15, z = 101.74, y = getSurfaceY(x,z);
    // Skid generator, louvred radiator and conduit to the signals desk.
    for (const s of sides) box(x,y+.051,z+s*.332,1.47,.15,.098,black);
    box(x,y+.51,z,1.32,.79,.78,army);
    box(x,y+.923,z,1.39,.085,.84,webbing);
    for (let i=0; i<8; i++) box(x-.526+i*.091,y+.525,z+.399,.046,.49,.034,black);
    box(x+.401,y+.52,z+.41,.36,.29,.072,steel);
    rod([x-.46,y+.9,z],[x-.46,y+1.32,z],.059,steel);
    rod([x-.46,y+1.32,z],[x-.72,y+1.32,z],.06,steel);
    const desk = table(444.95,103.69);
    radio(444.36,desk,103.68);
    box(445.49,desk+.012,103.71,.71,.022,.51,0xd5c698,-.19);
    cup(445.95,desk,103.84);
    pallet(446.22,101.81);
    const top = mast(447.05,100.31,6.17);
    guy(top,444.15,99.56);
    guy(top,447.82,103.36);
    bags(445.43,105.34,6);
  }

  // An outdoor dispatch station off the east edge of the lodge forecourt.
  // Keep all furniture outside the plaza curb and the entrance axis clear.
  solid = hq;
  {
    const x = 386.6, z = -6, y = getSurfaceY(x,z);
    stain(x,z,3.25,2.63);
    const top = mast(388.49,-7.66,5.5);
    guy(top,386.12,-8.12);
    guy(top,389.04,-4.31);
    pallet(384.89,-6.56);
    const desk = table(387,-5.99);
    radio(387.76,desk,-5.99);
    cup(386.85,desk,-5.86);
    box(386.42,desk+.012,-6,.62,.023,.48,0xcabb96,.18);
    for (const s of sides) post(387+s*1.16,-6.87,2.37,.066,wood);
    box(387,y+1.63,-6.87,2.47,1.44,.11,wood);
    box(387,y+1.63,-6.803,2.24,1.22,.028,0xb8b48d);
    // Pinned route map with a river, a road and a trail of orders.
    for (const s of sides) {
      const point = i => [386.02+i*.158,y+1.64+s*(.32*sin(i*.55)+.08)+.09*cos(i*1.3),-6.78+s*.008];
      for (let i=0; i<12; i++) {
        rod(point(i),point(i+1),s===1 ? .022 : .033,s===1 ? 0x904331 : 0x5a7476);
        if (s===1 && i%3===1) rod(point(i),[...point(i).slice(0,2),-6.72],.047,0xb53720);
      }
    }
    box(387,y+2.39,-6.87,2.68,.083,.47,webbing);
    rod([385.84,y+2.32,-6.87],[385.84,y+2.32,-6.31],.036,steel);
    lamp(385.84,y+2.32,-6.31);
    bags(387.12,-4.1,5);
  }

  const material = new THREE.MeshStandardMaterial({
    map: clothTexture(random), vertexColors: true, roughness: .93, side: THREE.DoubleSide
  });
  camp.mount(parent,'laurel-camp-equipment',material);
  hq.mount(parent,'laurel-lodge-dispatch',material);
  scrim.mount(parent,'laurel-signals-net',new THREE.MeshStandardMaterial({
    map: clothTexture(random,true), vertexColors: true, roughness: 1, alphaTest: .43, side: THREE.DoubleSide
  }));
  lights.mount(parent,'laurel-camp-lanterns',new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false
  }));
  ground.mount(parent,'laurel-camp-wear',new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  }));
}
