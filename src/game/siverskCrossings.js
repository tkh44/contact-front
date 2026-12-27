// Engineering details are static and batched by crossing. The deck bounds,
// surface height and landing aprons are shared with pathfinding.
import * as THREE from 'three';
import { createRubbleMaterial } from './rubbleSurface.js';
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
    return mesh;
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

// Freight siding on the western shoulder. All steel, timber and hardware
// join the rail batch. Keep the loading apron low and clear of the ford.
function freightStop(x, grade, block, rand, pos, color, indices) {
  const rust=0x814a31, dark=0x39322c, timber=0x604536, chalk=0xe5d9b7, red=0xa73a21;
  const top=grade(192.15)+1.02;
  for(const s of [-1,1]) {
    const rx=x+s*.81;
    // Paired steel shoes clamp to the rail. Raking braces transfer the
    // buffer load back to the last sleepers beneath the stop board.
    block(rx,grade(192.52)+.06,192.52,.48,.17,2.84,dark);
    for(const z of [191.24,193.76]) {
      const y=grade(z),rise=top-y,run=z-192.15;
      block(rx,(top+y)/2,(z+192.15)/2,.26,.26,Math.hypot(run,rise),rust,0,Math.atan2(rise,run));
      block(rx,y+.18,z,.56,.19,.38,0x706151);
    }
    block(rx,top-.47,192.15,.24,1.16,.27,dark);
    block(rx,top,191.86,.5,.46,.63,dark);
    block(rx,top,191.51,.64,.56,.14,0x76695a);
    block(rx,top,191.43,.51,.45,.04,0x433831);
  }
  for(const level of [-1,1]) block(x,top+level*.19,192.15,3.83,.37,.42,timber);
  for(let i=-3;i<=3;i++) block(x+i*.537,top,192.15,.531,.79,.44,i%2?chalk:red);
  block(x,top+.8,192.15,.12,1.25,.14,dark);
  block(x,top+1.32,192.15,.92,.84,.1,chalk);
  block(x,top+1.32,192.15,.74,.66,.13,red);
  for(const side of [-1,1]) block(x,top+1.32,192.15+side*.08,.58,.14,.04,chalk);

  // A weathered, irregular fan of ballast joins the existing fill. The
  // first and last rows sink into the terrain, including the rear berm.
  const tint=new THREE.Color();
  for(let row=0;row<=27;row++) for(let col=0;col<=14;col++) {
    const edge=Math.min(row,27-row,col,14-col);
    const px=x-13.6+col+(rand()-.5)*.73;
    const z=173+row+(rand()-.5)*.79;
    const raised=col>9 && row>=21 && row<26;
    const toe=edge+.68*Math.sin(row*.72+col*.54)-Math.max(0,Math.abs(row-13)-10)*.31;
    const h=edge===0?-.105:Math.min(.037+rand()*.02,(toe-.45)*.08)+(raised ? .26*rand() : 0);
    pos.push(px,ground(px,z)+h,z);
    tint.setHex(raised?0x6e6152:toe<1.75?0x544e39:0x736857).multiplyScalar(.66+rand()*.57);
    color.push(tint.r,tint.g,tint.b);
    const i=pos.length/3-1;
    if (row&&col) indices.push(i-16,i-1,i,i-16,i,i-15);
  }
  // Loose ballast migrates beyond the graded shoulder.
  for(let i=0;i<106;i++) {
    const end=i%3, px=x-(end===0?12.65+rand()*1.36:rand()*12.66);
    const z=end===0?174+rand()*24:(end===1?174:198)+rand()*2.3-1.15;
    const size=.08+rand()*.23;
    block(px,ground(px,z)+.023,z,size*1.2,size*.77,size,
      [0x837868,0x62564b,0x4f473d][i%3],rand()*3,rand(),rand());
  }
  // Low freight landing, board seams, coping stones, bollards and steps.
  const y=grade(184)+.52;
  for(let i=0;i<10;i++) {
    const z=176.8+i*1.51;
    block(x-4.46,y-.64,z,4.23,1.02,1.5,i%2?0x746959:0x625b50);
    for(const side of [-1,1]) block(x-4.46+side*2.05,y-.09,z,.32,.22,1.48,0xa59980);
  }
  for(let i=0;i<48;i++) block(x-4.46,y-.075,176.2+i*.314,3.88,.15,.301,
    [0x765b43,0x5d4939,0x83694d,0x705a46][i%4]);
  for(let i=0;i<4;i++) block(x-4.46,y-.18-i*.225,191.32+i*.52,2.37,.42,.57,0x978a73);
  for(const z of [177.1,183.6,190.1]) {
    block(x-2.68,y+.23,z,.19,.51,.21,dark);
    block(x-2.68,y+.47,z,.33,.09,.36,rust);
  }
  // Strapped stacks of spare ties and replacement rails on timber bearers.
  for(const [dx,z,layers] of [[-5.24,178.1,3],[-5.24,181.43,2],[-9.43,192.81,4],[-9.43,196.07,3]]) {
    const px=x+dx, base=dx>-7 ? y : ground(px,z)+.055;
    for(let i=0;i<layers;i++) for(let j=-2;j<=2;j++)
      block(px+j*.38,base+.11+i*.225,z+rand()*.13,.358,.223,2.86,
        [0x483629,0x594635,0x775c45][(i+j+3)%3]);
    for(const s of [-1,1]) {
      block(px,base+layers*.225,z+s*.91,1.92,.034,.087,dark);
      for(const side of [-1,1])
        block(px+side*.96,base+layers*.112,z+s*.91,.026,layers*.225,.087,dark);
    }
  }
  for(const z of [177.6,182,186.4]) block(x-9.27,ground(x-9.27,z)+.14,z,3.41,.19,.29,timber);
  for(let i=0;i<6;i++) {
    const px=x-10.54+i*.5, base=ground(px,182)+.24;
    block(px,base+.12,182,.13,.22,11.45,rust);
    block(px,base+.24,182,.23,.065,11.45,0x71665a);
  }
}

function railBed(parent) {
  const { block, build } = batch(parent, 'western-freight-line');
  const x = -326;
  const pos = [], color = [], indices = [];
  const stone = new THREE.Color();
  let seed = 211;
  const rand = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296;
  const rust = 0x674734, oxide = 0x46362e;
  // Rail heads match the outer shoes of the stretched trestle model. The
  // approach grade bridges the churned ground instead of tracing each crater.
  const gauge = s => .81 + .298*(1-THREE.MathUtils.smoothstep(s,34,47));
  for (const bank of [-1,1]) {
    const grade = s => THREE.MathUtils.lerp(1.90, ground(x,bank*Math.max(s,68))+.43,
      THREE.MathUtils.smoothstep(s,42,68));
    const lip = bank<0 ? 29.3 : 33.3;
    // Cut stone buttresses, capped wing walls, bearings and longitudinal
    // steel beams support the deck. The north end sheared over the water.
    for (let row=0;row<6;row++) {
      for (let j=0;j<6;j++) {
        block(x+(j-2.5)*1.02,-1.645+row*.45,bank*35.1,
          1.005,.441,2.71+rand()*.135,[0x736c5e,0x605c54,0x80796a][Math.floor(rand()*3)]);
      }
    }
    block(x,.963,bank*35.1,6.47,.251,3.17,0x968c76);
    for (const side of [-1,1]) {
      const bx = x+side*1.82;
      block(bx,1.15,bank*35,.72,.13,1.28,oxide);
      block(bx,1.36,bank*(lip+40)/2,.16,.36,40-lip,rust);
      for (const y of [1.21,1.51]) block(bx,y,bank*(lip+40)/2,.48,.087,40-lip,oxide);
      for(let i=0;i<6;i++) {
        block(bx,1.35,bank*(lip+i+.24),.39,.34,.077,0x75513d);
        const wx=x+side*(2.63+i*.106);
        block(wx,.39,bank*(37+i*1.15),.72,2.02-i*.105,1.17,0x6b665e,bank*side*.09);
        block(wx,1.48-i*.053,bank*(37+i*1.15),.87,.2,1.14,0x938a75,bank*side*.09);
      }
    }

    if (bank<0) {
      // Torn rails curling down from the last cross member over the water.
      for (const side of [-1,1]) {
        let last=new THREE.Vector3(x+side*gauge(lip),1.87,-lip);
        for (let j=1;j<=5;j++) {
          const t=j/5;
          const tip=new THREE.Vector3(last.x+side*.14*t,1.87-t*t*(side<0?1.86:1.14),-lip+t*(side<0?1.7:2.38));
          const delta=tip.clone().sub(last);
          const mid=tip.clone().lerp(last,.5);
          block(mid.x,mid.y,mid.z,.112,.13,delta.length()+.029,rust,
            Math.atan2(delta.x,delta.z),Math.atan2(-delta.y,Math.hypot(delta.x,delta.z)));
          last=tip;
        }
      }
    }

    // One continuous, gritted ballast loft with tapered shoulders. Random
    // toe widths meet the sampled ground individually on each side.
    for(let s=36;s<=198;s++) {
      const start=pos.length/3, y=grade(s)-.365, z=bank*s;
      const fade=THREE.MathUtils.smoothstep(s,193,198);
      for (const k of [-3,-2,-1,0,1,2,3]) {
        const r=Math.abs(k);
        // The ford sandbags at x=-324, |z|=50 sit in a narrow cut into
        // the east shoulder. Retain the full formation under both rails.
        const cut=k>0 ? 1-THREE.MathUtils.smoothstep(Math.abs(s-50),1,4) : 0;
        const dx=Math.sign(k)*[0,.86,1.62+rand()*.18-.45*cut,2.44+rand()*.69-1.01*cut][r];
        const edge=ground(x+dx,z)-.075;
        const h=r===3 ? edge : THREE.MathUtils.lerp(y+rand()*.035-(r===2?.049+.1*cut:0),edge,fade);
        pos.push(x+dx,h,z);
        stone.setHex([0x796f61,0x675c51,0x908578,0x534935][r]).multiplyScalar(.72+rand()*.5);
        color.push(stone.r,stone.g,stone.b);
        const a=pos.length/3-1;
        if (s>36 && a>start) indices.push(a-8,a-7,a,a-8,a,a-1);
      }
      for(let i=0;i<6;i++) {
        const offset=(i%2?1:-1)*(1.52+1.3*rand());
        // Edge stones sit on the fill where it is shallow. Avoid suspended
        // gravel over the steep retaining walls and blast depressions.
        const h=ground(x+offset,z);
        if (Math.abs(y-h)>.28) continue;
        const size=.075+.18*rand();
        block(x+offset,h+.005,z+rand()-.5,size,size*.77,size*1.21,
          [0x514b43,0x716357,0x998e78][i%3],rand()*3,rand(),rand());
      }
    }
    for (let s=lip+.32;s<194;s+=.79) {
      const z=bank*s, y=grade(s);
      const angle=Math.atan(bank*(grade(s-.5)-grade(s+.5)));
      const tie=s<39 ? 4.44 : 2.94+rand()*.24;
      block(x+.065*(rand()-.5),y-.275,z,tie,.185,.29,
        [0x48392f,0x513e31,0x5e4835,0x3e342d][Math.floor(rand()*4)],.034*(rand()-.5),angle);
      for (const side of [-1,1]) {
        const rx=x+side*gauge(s);
        block(rx,y-.17,z,.39,.04,.237,oxide,0,angle);
        for(const offset of [-.132,.132]) block(rx+offset,y-.137,z,.062,.06,.081,0x907a5b,0,angle);
      }
    }
    for (let s=lip;s<194;s+=2) {
      const end=Math.min(194,s+2), run=end-s, dy=grade(end)-grade(s);
      for (const side of [-1,1]) {
        const dx=side*(gauge(end)-gauge(s));
        const rx=x+side*gauge(s)+dx/2, z=bank*(s+end)/2, y=grade(s)+dy/2;
        const yaw=Math.atan2(bank*dx,run), pitch=-Math.atan2(bank*dy,Math.hypot(dx,run));
        const span=Math.hypot(dx,dy,run)+.002;
        block(rx,y-.139,z,.19,.035,span,oxide,yaw,pitch);
        block(rx,y-.09,z,.064,.096,span,rust,yaw,pitch);
        block(rx,y-.023,z,.111,.046,span,0x89837b,yaw,pitch);
        if (Math.floor(s)%12===5) block(rx,y-.09,z,.14,.088,.57,0x775538,yaw,pitch);
      }
    }
    if (bank>0) {
      freightStop(x,grade,block,rand,pos,color,indices);
      continue;
    }
    // The quiet northern end retains the original short timber stop.
    for(const side of [-1,1]) {
      block(x+side*.81,grade(193)+.36,bank*193,.18,1.14,.21,oxide);
      block(x+side*.81,grade(193)+.37,bank*193.45,.14,.15,1.4,rust,0,bank*.75);
    }
    block(x,grade(193)+.78,bank*193,3.17,.35,.24,0x533925);
    for (const side of [-1,1]) block(x+side*.92,grade(193)+.78,bank*192.865,.47,.26,.04,0xaba085);
  }
  const rails=build();
  // Use the same weathering tile as the fill and masonry ruins. The rails
  // get their underlying tint from the instances, not a vertex attribute.
  rails.material.dispose();
  rails.material=createRubbleMaterial(.16);
  rails.material.vertexColors=false;
  rails.material.side=THREE.FrontSide;
  const bed=new THREE.BufferGeometry();
  bed.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  bed.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  bed.setIndex(indices);
  bed.computeVertexNormals();
  const ballast = new THREE.Mesh(bed,createRubbleMaterial());
  ballast.name='Crushed stone ballast';
  ballast.receiveShadow=true;
  rails.add(ballast);
}

export function buildSiverskCrossings(parent) {
  ribbonBridge(parent);
  railBed(parent);
}

// Render the same broken span while the textured landmark streams in.
// Coordinates are local to its riverbed anchor. Only the south half
// reaches the abutment. The fallen north half dives into the water.
export function buildTrestleFallback(parent) {
  const { block, build } = batch(parent, 'trestle-loading');
  for (const bank of [1,-1]) {
    const pitch = bank > 0 ? 0 : .135;
    const height = z => bank > 0 ? 4.10 : 3.25 + (z+7)*Math.tan(pitch);
    const pier = bank > 0 ? 21 : -7;
    const h = height(pier)-.91;
    const rust=0x854a2d, flange=0x56392c, steel=0x3d3b36;
    // Staggered ashlar, tide marks, capstones and bearing plates.
    const course=(h-.35)/6;
    for(let row=0;row<6;row++) {
      const count=4+row%2, width=4.92/count;
      for(let i=0;i<count;i++) {
        block((i+.5-count/2)*width,(row+.5)*course,pier,width-.02,course-.014,2.8,
          (row+.5)*course<2.2?0x58554a:[0x827868,0x696357,0x948673][(row+i)%3]);
      }
    }
    block(0,h-.23,pier,5.53,.27,3.19,0x978d78);
    for(const side of [-1,1]) block(side*1.85,h-.05,pier,.94,.15,1.58,steel);
    const start = bank > 0 ? 11 : -31, end = bank > 0 ? 33.4 : -3;
    const z = (start+end)/2, length = (end-start)/Math.cos(pitch);
    for (const side of [-1,1]) {
      block(side*1.85,height(z)-.66,z,.24,.53,length,flange,0,-pitch);
      for(const y of [-.92,-.4]) block(side*1.85,height(z)+y,z,.53,.09,length,steel,0,-pitch);
      block(side*1.108,height(z)-.065,z,.15,.13,length,0x947058,0,-pitch);
      // Low riveted pony trusses. The last bay tears downward where the
      // deck failed, with the two broken chords ending at different lengths.
      const x=side*2.35;
      function member(a,ya,b,yb,width,color) {
        const rise=height(b)+yb-height(a)-ya;
        block(x,(height(a)+height(b)+ya+yb)/2,(a+b)/2,width,width,
          Math.hypot(rise,b-a),color,0,-Math.atan2(rise,b-a));
      }
      const bays=bank>0?6:8;
      const station=i=>start+(end-start)*i/bays;
      const crown=i=>i===(bank>0?0:bays) ? .24 : i===0||i===bays ? .68 : 1.82;
      member(start,-.38,end,-.38,.31,flange);
      for(let i=0;i<=bays;i++) {
        const a=station(i),top=crown(i);
        member(a,-.41,a,top,.21,steel);
        block(x,height(a)+top,a,.32,.36,.49,rust,0,-pitch);
        block(x,height(a)-.44,a,.38,.53,.47,rust,0,-pitch);
        if(i===bays) continue;
        const b=station(i+1);
        member(a,top,b,crown(i+1),.27,flange);
        member(a,i%2?top:-.33,b,i%2?-.33:crown(i+1),.19,rust);
      }
      const tip=bank>0?start:end, torn=tip-bank*(2.6+.82*side);
      member(Math.min(tip,torn),bank>0?-1.89:.18,Math.max(tip,torn),bank>0?.18:-1.89,.23,rust);
      block(1.108*side,height(tip)-.68,tip-bank*1.32,.135,.13,3.08,flange,side*.11,-bank*.44);

    }
    for (let t=start+.45; t<end; t+=.93) {
      const index=Math.floor((t-start)/.93);
      block(0,height(t)-.245,t,4.68,.23,.36,[0x67503a,0x45372d,0x806446][index%3],0,-pitch);
      if(index%4===0) block(0,height(t)-.57,t,4.89,.36,.24,steel,0,-pitch);
    }
  }
  build();
}
