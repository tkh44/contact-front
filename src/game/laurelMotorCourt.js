// Laurel Gate · the old tourist strip. Keep the through lanes, muster points
// and flag perimeter open. Everything on the ground is a walkable surface.
import * as THREE from 'three';

const { cos, sin, PI } = Math;
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const sides = [-1,1];
const rubber = 0x20211f, iron = 0x414641, glass = 0x293b40, chrome = 0xbcb8a3;
const bone = 0xebd8b4, pine = 0x315a51, brick = 0x9c4933, oak = 0x866345;

// A single static indexed buffer for silhouettes and one for surface markings.
function batch() {
  const xyz = [], rgb = [], uv = [], indices = [], tint = new THREE.Color();
  function vertex(p, hex, shade = 1, opacity = 1) {
    const i = xyz.length / 3;
    xyz.push(p.x,p.y,p.z);
    tint.setHex(hex).multiplyScalar(shade);
    rgb.push(tint.r,tint.g,tint.b,opacity);
    uv.push((p.x + .67*p.y)/5, (p.z + .83*p.y)/5);
    return i;
  }
  function quad(a,b,c,d,hex,shade) {
    const i = vertex(a,hex,shade);
    vertex(b,hex,shade); vertex(c,hex,shade); vertex(d,hex,shade);
    indices.push(i,i+1,i+2, i,i+2,i+3);
  }
  function mesh(name, map, transparent) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,4));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const material = new THREE.MeshLambertMaterial({
      vertexColors:true, map, side:THREE.DoubleSide, transparent,
      depthWrite:!transparent, polygonOffset:transparent, polygonOffsetFactor:-1, polygonOffsetUnits:-1
    });
    material.forceSinglePass = true;
    const result = new THREE.Mesh(geo,material);
    result.name = name;
    result.castShadow = !transparent;
    result.receiveShadow = true;
    result.userData.privateModel = true;
    return result;
  }
  return { vertex, indices, quad, mesh };
}

export function buildLaurelMotorCourt(group, ground) {
  let seed = 14855;
  const random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296;
  const solid = batch(), pavement = batch();
  const cube = new THREE.BoxGeometry(), circle = new THREE.CylinderGeometry(.5,.5,1,12);
  const point = new THREE.Vector3(), q = new THREE.Quaternion(), euler = new THREE.Euler();
  const up = V(0,1,0);
  // Match the actual 4 m terrain triangles, including across lot entrances.
  function grade(x,z) {
    const a = Math.floor(x/4)*4, b = Math.floor(z/4)*4;
    const u = (x-a)/4, v = (z-b)/4;
    const h1 = ground(a+4,b), h2 = ground(a,b+4);
    return u+v <= 1 ? ground(a,b)*(1-u-v)+h1*u+h2*v
      : ground(a+4,b+4)*(u+v-1)+h1*(1-v)+h2*(1-u);
  }
  function stamp(shape,p,w,h,d,hex) {
    const pos = shape.attributes.position;
    const shade = .94 + .11*random();
    let base;
    for (let i=0; i<pos.count; i++) {
      point.fromBufferAttribute(pos,i);
      point.set(point.x*w,point.y*h,point.z*d).applyQuaternion(q).add(p);
      const index = solid.vertex(point,hex,shade);
      if (!i) base = index;
    }
    for (const k of shape.index.array) solid.indices.push(base+k);
  }
  function beam(a,b,w,color,round=false) {
    const dir = b.clone().sub(a), h = dir.length();
    q.setFromUnitVectors(up,dir.normalize());
    stamp(round ? circle : cube,a.clone().lerp(b,.5),w,h,w,color);
  }
  function frame(x,z,yaw=0) {
    const c = cos(yaw), s = sin(yaw);
    const at = (u,h,v) => {
      const xx = x+c*u+s*v, zz = z-s*u+c*v;
      return V(xx,grade(xx,zz)+h,zz);
    };
    const box = (u,h,v,w,height,d,hex,tilt=0) => {
      q.setFromEuler(euler.set(tilt,yaw,0,'YXZ'));
      stamp(cube,at(u,h,v),w,height,d,hex);
    };
    return {at,box};
  }

  // Worn asphalt, irregular gravel margins and wheel-polished seams. Fade
  // ends into the graded approaches instead of painting a second road over them.
  function strip(x,z,xx,zz,width,color,alpha,soft=.12) {
    const dx=xx-x, dz=zz-z, len=Math.hypot(dx,dz);
    const rows=Math.ceil(len/1.15), cols=width<.4 ? 2 : Math.max(4,Math.ceil(width/1.4));
    for(let i=0;i<=rows;i++) {
      for(let j=0;j<=cols;j++) {
        const t=i/rows, f=j/cols;
        const edge=Math.min(f,1-f), sideslip=(f-.5)*width*(edge===0 ? 1-random()*soft : 1);
        const px=x+t*dx-dz*sideslip/len, pz=z+t*dz+dx*sideslip/len;
        const fade=Math.min(1,edge/soft,Math.min(t,1-t)*len/Math.min(.95,width*.4));
        const n=pavement.vertex(V(px,grade(px,pz)+.037,pz),color,.82+.32*random(),alpha*fade);
        if(i && j) {
          const k=n-cols-1;
          pavement.indices.push(k-1,n-1,k, k,n-1,n);
        }
      }
    }
  }
  const asphalt=0x535454, gravel=0xb79e78, paint=0xf2dfaf;
  function lot(x,z,n,side,existing=false) {
    const half=n*1.57, end=z+side*2.5;
    strip(x-half-1.4,z,x+half+1.4,z,8.6,asphalt,.85);
    for(let i=0;i<=n;i++) {
      const u=x-half+i*3.14;
      strip(u,end+.2*side,u,end-5.7*side,.21,paint,.87);
      if(i===n) continue;
      const cx=u+1.57;
      if(!existing) frame(cx,end).box(0,.06,0,1.92,.17,.20,0xb9aa8e);
      for(const s of sides) {
        const tx=cx+s*.83;
        strip(tx,z+side*1.5,tx+.12,z-side*4.4,.43,0x29282a,.33);
      }
    }
  }
  // Occupy the existing parking bays. Their original stops and signs are
  // authored in laurelTown. Leave enough space for the central spawn column.
  lot(-405,-38,6,-1,true);
  lot(-310,31,6,1,true);
  lot(-250,-20,5,-1,true);
  lot(-246,44,7,1);
  lot(-310,-9,5,-1);
  lot(-337,-83,5,-1);
  lot(-403,74,5,1);
  lot(-238,-57,4,-1);
  // The inn, river trailhead and old recreation court share a service loop.
  const drives=[
    [-322,27,-297,27],[-297,27,-292,36],[-292,36,-286,40],
    [-286,40,-231,40],[-231,40,-228,31],[-228,31,-228,21.5],
    [-241,40,-240,21.5],[-231,40,-229,61],[-229,61,-239,67],[-239,67,-251,67],
    [-286,40,-285,63],[-285,63,-278,67],[-278,67,-274,67],
    [-285,61,-310,60],[-310,60,-324,57],[-324,57,-325,29],
    [-324,30,-347,30],[-347,30,-355,35],
    [-315,-6,-316,.2],[-317,-6,-298,-6],[-298,-6,-280,-15],[-280,-15,-254,-11],
    [-325,-12,-316,-6],[-325,-12,-354,-18],[-354,-18,-367,-21],
    [-329,-80,-297,-71],[-297,-71,-289,-59],[-289,-59,-277,-56],
    [-273,-57,-241,-53],[-241,-53,-234,-48],[-234,-48,-233,-15],[-233,-15,-244,-14],
    [-411,71,-391,70],[-391,70,-373,68],[-396,-36,-389,-36]
  ];
  for (const [x,z,a,b] of drives) {
    const yaw=Math.atan2(b-z,a-x), ux=cos(yaw), uz=sin(yaw);
    strip(x-ux,z-uz,a+ux,b+uz,6.95,gravel,.40,.19);
    strip(x-ux,z-uz,a+ux,b+uz,5.85,asphalt,.71,.14);
  }
  // Deteriorated shoulder seam, not continuous kerbs. Broken lengths leave
  // the mouths of the motel driveways and the two cover pockets untouched.
  for(const [a,b] of [[-355,-334],[-325,-320],[-299,-269],[-262,-248],[-238,-232],[-219,-200]]) {
    for(const s of sides) {
      const verge=x=>12+(x+335)*(x<-335 ? 4 : -2)/145+s*9.64;
      strip(a,verge(a),b,verge(b),2.62,gravel,.57,.25);
      strip(a,verge(a)+s*.58,b,verge(b)+s*.58,.34,0x757168,.77);
    }
  }
  function shade(x,z,w,d,yaw=0) {
    const dx=.5*d*sin(yaw), dz=.5*d*cos(yaw);
    strip(x-dx,z-dz,x+dx,z+dz,w,0x181613,.76,.34);
  }

  // Canoe hull with raised, swept ends, a dark interior and ash thwarts.
  function canoe(at,h,color) {
    const stations=[];
    for(let i=0;i<=10;i++) {
      const t=i/5-1, r=.47*(1-t*t)+.025, z=t*2.58, y=h+.30*t**4;
      stations.push([at(-r,y+.28,z),at(-r*.56,y,z),at(r*.56,y,z),at(r,y+.28,z)]);
    }
    for(let i=1;i<stations.length;i++) {
      const a=stations[i-1], b=stations[i];
      for(let k=0;k<3;k++) solid.quad(a[k],b[k],b[k+1],a[k+1],color,k===1?.63:1);
      for(const k of [0,3]) beam(a[k],b[k],.04,bone);
    }
    for (const i of [3,5,7]) beam(stations[i][0],stations[i][3],.083,oak);
  }

  // Local +Z is the nose. Stepped fenders, slanted windshield, a recessed
  // ribbed bed and a pale cab distinguish civilian pickups from tactical units.
  function pickup(x,z,yaw,color,cargo) {
    const {at,box}=frame(x,z,yaw);
    shade(x,z,3.28,6.15,yaw);
    box(0,.47,0,1.78,.33,4.96,rubber);
    box(0,.78,0,1.98,.46,5.1,color);
    box(0,1.08,1.22,2.03,.39,2.62,color);
    box(0,1.29,1.89,1.83,.088,1.21,color);
    box(0,1.05,-1.32,1.80,.11,2.21,0x49433b);
    for(let i=-5;i<=5;i++) box(i*.148,1.12,-1.29,.055,.025,2.18,0x655c4b);
    box(0,1.20,-2.47,1.95,.46,.13,color);
    box(0,1.20,-.17,1.98,.40,.15,color);
    box(0,1.58,.51,1.82,.60,1.13,glass);
    box(0,1.59,1.19,1.76,.66,.09,glass,-.37);
    box(0,1.93,.52,1.94,.15,1.41,bone);
    box(0,1.42,-.18,1.98,.065,.16,bone);
    box(0,1.01,2.56,1.4,.37,.07,rubber);
    for(const h of [.90,1,1.10])box(0,h,2.605,1.24,.034,.04,chrome);
    for(const s of sides) {
      box(0,.63,s*2.60,2.04,.16,.15,chrome);
      box(0,.66,s*2.69,.41,.18,.042,bone);
      box(s*.83,1.04,2.578,.35,.251,.075,0xffe3a3);
      box(s*.89,1.08,-2.56,.175,.29,.055,0xc24125);
      box(s*.945,1.20,-1.33,.163,.47,2.38,color);
      box(s*.945,1.454,-1.33,.174,.05,2.43,chrome);
      box(s*1.014,.946,0,.035,.10,4.99,bone);
      box(s*.905,1.60,-.058,.128,.61,.14,color);
      box(s*.925,1.59,1.19,.089,.75,.08,bone,-.37);
      box(s*1.04,1.48,1.02,.29,.14,.105,chrome);
      box(s*1.025,1.14,.15,.06,.05,.23,chrome);
      for(const z0 of [-1.63,1.67]) {
        box(s*1.005,.85,z0,.176,.138,1.04,color);
        for(const [dx,r,w,mat] of [[.96,.89,.323,rubber],[1.13,.52,.074,chrome],[1.17,.28,.033,iron]]) {
          q.setFromEuler(euler.set(0,yaw,PI/2,'YXZ'));
          stamp(circle,at(s*dx,.426,z0),r,w,r,mat);
        }
      }
    }
    if(cargo) {
      for(const v of [-1.56,.89]) {
        for(const s of sides)box(s*.84,1.73,v,.072,v<0?.83:.48,.083,iron);
        box(0,2.075,v,2.18,.08,.08,iron);
      }
      canoe(at,2.115,cargo);
    }
  }
  pickup(-412.85,-37.7,.05,pine);
  pickup(-400.29,-37.7,-.035,0xb65e32,0xbe792e);
  pickup(-317.85,30.6,PI+.025,0x994533);
  pickup(-305.29,30.6,PI-.026,0x447271,0xc07937);
  pickup(-246.86,-19.63,.036,0x996348);
  pickup(-313.14,-8.69,-.05,0x466472);
  pickup(-333.86,-82.64,.041,brick);
  pickup(-406.14,73.58,PI+.06,0x517b75,0xbb4e27);
  pickup(-252.28,43.62,PI-.04,0xb49a6d,0x437968);
  pickup(-239.72,43.60,PI+.052,0x934537);
  pickup(-239.57,-56.7,-.033,0xc8b88b);

  // Tournament lines on a faded outdoor shuffleboard slab, with two lanes.
  // The recreation area stays flat and fully traversable.
  strip(-284,50,-257,50,11.4,0xb7a58a,.94,.066);
  for(const z of [47.67,52.33]) {
    strip(-282.5,z,-258.5,z,4.56,0x58746b,.93,.035);
    for(const s of sides) {
      strip(-281.6,z+1.82*s,-259.4,z+1.82*s,.16,paint,.91);
      const end=-270.5+10*s;
      strip(end,z-1.83,end,z+1.83,.21,paint,.95);
      strip(end-2*s,z-1.12,end-2*s,z+1.12,.16,paint,.91);
      for(const dz of [-1.74,1.74])strip(end,z+dz,end-5.3*s,z,.18,paint,.95);
    }
  }
  function table(x,z,color,yaw) {
    const {at,box}=frame(x,z,yaw);
    shade(x,z,3.3,3.4,yaw);
    for(const s of sides) {
      for(const t of sides)beam(at(.85*s,-.08,t*.95),at(.85*s,.83,-t*.41),.12,oak);
      box(0,.43,s*.78,2.54,.12,.34,0xb08255);
    }
    for(let i=-2;i<=2;i++)box(0,.87,i*.19,2.55,.10,.18,0xa77747);
    if(!color)return;
    beam(at(0,.89,0),at(0,2.70,0),.068,iron,true);
    const rim=i=>at(1.48*cos(i*PI/6),2.06,1.48*sin(i*PI/6));
    for(let i=0;i<12;i++) {
      const a=rim(i), b=rim(i+1), peak=at(0,2.69,0);
      const fabric=i%2 ? bone : color;
      const n=solid.vertex(peak,fabric);
      solid.vertex(b,fabric); solid.vertex(a,fabric);
      solid.indices.push(n,n+1,n+2);
      solid.quad(a,b,b.clone().addScaledVector(up,-.15),a.clone().addScaledVector(up,-.15),fabric,.83);
    }
  }
  table(-291,46.5,brick,.1);
  table(-291.4,53.4,pine,-.11);
  table(-251.5,54.7,0xae6539,.25);
  table(-246,55,0,-.04);
  table(-346,63,pine,.05);
  table(-340,62.1,0,-.08);
  table(-286,-47.8,brick,.16);
  table(-400,-69,0,-.15);

  // Trail-rental racks sit on the outer edge of the court, well away from
  // the bridgehead. A few boats have already gone out on the water.
  function rack(x,z,yaw,upper) {
    const {at,box}=frame(x,z,yaw);
    shade(x,z,2.8,6.1,yaw);
    for (const s of sides) {
      box(-.54,.75,s*1.43,.16,1.82,.16,oak);
      for(const y of [.42,1.34])box(0,y,s*1.43,1.48,.142,.16,oak);
      box(-.05,.066,s*1.43,1.84,.157,.27,oak);
    }
    canoe(at,.49,0xb1552b);
    if(upper)canoe(at,1.41,upper);
  }
  rack(-234,51,1.53,pine);
  rack(-234,54.1,1.53,0xc99336);
  rack(-329,65,1.27,0x42797d);

  // Roadside flower borders and low mounds of autumn foliage. Broken runs
  // suggest the property line without making a continuous wall across a lane.
  function border(x,z,yaw,length) {
    const {at,box}=frame(x,z,yaw);
    const a=at(-length/2,0,0), b=at(length/2,0,0);
    strip(a.x,a.z,b.x,b.z,2.58,0x39291c,.89);
    for (const s of sides) {
      box(0,.085,s*.76,length,.19,.105,0x786b53);
      box(s*length/2,.085,0,.13,.19,1.55,0x786b53);
    }
    for(let i=0;i<length*2;i++) {
      const u=-length/2+.28+i*.50, v=random()*.68-.34;
      const height=.42+random()*.49;
      const col=[0x566036,0x66703a,0x727239,0x475135,0x6f682d,0x88462a][i%6];
      // Tilt the clusters so they read both in perspective and from overhead.
      for(let j=0;j<7;j++) {
        const r=.29+random()*.32, theta=j*2.4, dx=cos(theta), dz=sin(theta);
        const left=at(u-dz*.20,.16,v+dx*.20), right=at(u+dz*.20,.16,v-dx*.20);
        const outer=at(u+dx*r,height*.72,v+dz*r);
        const top=at(u+dx*.17,height,v+dz*.17);
        solid.quad(left,outer,top,right,col,.66+random()*.65);
        if(j%3===0) {
          const t=u+dx*.22,w=v+dz*.22;
          solid.quad(at(t-.092,height,w),at(t,height+.057,w+.105),
            at(t+.09,height,w),at(t,height+.03,w-.103),i%3 ? 0xc68932 : 0xbb5930);
        }
      }
    }
  }
  for(const site of [
    [-344,25,0,8],[-339,-7,0,7],[-317,-34,.03,7],[-298,-31,.03,6],
    [-296,45,PI/2,5],[-292,60,.08,8],[-278,58,0,8],[-263,58,0,7],
    [-249,49.6,0,6],[-235,46,PI/2,5],[-270,32,0,6],[-239,-25,PI/2,6],
    [-245,-44,.01,7],[-356,-39,-.05,7],[-405,-31,0,8],[-348,58,.13,6],
    [-329,79,.19,7],[-407,82,0,8],[-333,-75,0,7],[-286,-56,.06,5]
  ]) border(...site);

  // Low-contrast, mipmapped aggregate shared by both batches.
  const size=128, bytes=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++) {
    const shade=249-90*random()**3-15*random();
    bytes.set([shade,shade,shade,255],i*4);
  }
  const map=new THREE.DataTexture(bytes,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const detail=solid.mesh('laurel-motor-court',map,false);
  const lots=pavement.mesh('laurel-court-aprons',map,true);
  lots.renderOrder=1;
  detail.material.addEventListener('dispose',()=>map.dispose());
  cube.dispose(); circle.dispose();
  group.add(detail,lots);
}
