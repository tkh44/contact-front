import * as THREE from 'three';

// One indexed mesh, +Z nose. Hard edges have separate strips, while the
// radome, glass and nacelles share normals around each curved section.
export function strikeJet(faction) {
  const xyz=[], rgb=[], index=[];
  const paint=new THREE.Color();
  function vertex(p,c,k=1) {
    paint.setHex(c);
    rgb.push(paint.r*k,paint.g*k,paint.b*k);
    xyz.push(...p);
    return xyz.length/3-1;
  }
  function bridge(a,b,closed=false) {
    for(let i=0;i<a.length-(closed?0:1);i++) {
      const j=(i+1)%a.length;
      index.push(a[i],a[j],b[i],b[i],a[j],b[j]);
    }
  }
  // Stations run aft to fore. The fifth value offsets a station sideways.
  function body(x,sections,color,facets=20) {
    let last;
    for(const [z,y,w,h=w,shift=0] of sections) {
      const row=[];
      for(let i=0;i<facets;i++) {
        const t=i*2*Math.PI/facets, u=Math.cos(t), v=Math.sin(t);
        const c=typeof color==='function'?color(z,u,v,i):color;
        row.push(vertex([x+shift+w*u,y+h*v,z],c,.86+.14*v));
      }
      if(last) bridge(last,row,true);
      last=row;
    }
  }
  const dark=0x202933, rim=0x9cabb1, soot=0x10171c, metal=0x46515b;
  const enemy=faction==='severia';
  const skin=enemy?0x737775:0x617788, trim=enemy?0x4b5151:0x405665;
  const marking=enemy?0xb44d31:0xd09b46;
  // Chordwise strips give the control surfaces a narrow dark hinge and
  // a rounded leading edge that catches light at a bank.
  function foil(stations,fin=false) {
    for(const side of [-1,1]) {
      let last;
      for(const [x,y,back,front,h,c=skin] of stations) {
        const row=[];
        for(const [s,t,tint] of [[0,0,trim],[.17,.5,trim],[.175,.48,dark],[.19,.58,c],
            [.46,1,c],[.79,.86,c],[.82,.78,trim],[.84,.75,c],[.955,.42,rim],[1,0,trim]]) {
          const d=h*t*side;
          row.push(vertex([x+(fin?d:0),y+(fin?0:d),back+(front-back)*s],tint,side>0?1:.84));
        }
        if(last) bridge(last,row);
        last=row;
      }
    }
  }
  body(0,[[-6.8,.03,.05],[-5.6,.08,.53,.34],[-3,.05,1.14,.61],[-1,.08,1.39,.71],
    [1.5,0,1.18,.82],[3.3,.02,.85,.76],[4.8,0,.71,.69],[5.96,-.07,.57,.6]],skin);
  body(0,[[5.95,-.07,.58,.61],[6.04,-.07,.57,.6],[6.88,-.14,.42,.44],
    [7.68,-.23,.19,.19],[8.33,-.26,.015]],trim);
  body(0,[[7.96,-.25,.04],[8.56,-.27,.013]],rim,8);
  // Tinted, two-seat canopy with a dark sill, bow frame and a specular strip.
  body(0,[[-3,.51,.34,.17],[.5,.59,.61,.42],[2.1,.67,.66,.45],[4.65,.56,.62,.27],[5.48,.5,.1,.06]],trim);
  body(0,[[1.41,.84,.15,.1],[2.33,.85,.49,.46],[3.26,.83,.56,.63],
    [4.48,.78,.51,.6],[4.99,.7,.37,.38],[5.4,.55,.12,.12]],
    (z,u,v)=>v<.22?soot:v>.88?0x58757e:u>.1&&v>.6?0x90a6aa:0x162932,28);
  for(const [z,y,w,h] of [[3.5,.82,.567,.64],[4.56,.78,.517,.602]]) {
    body(0,[[z,y,w,h],[z+.082,y,w,h]],dark);
  }
  for(const k of [-1,1]) {
    // Shoulder, swept leading edge extension and slotted elevons.
    foil([[k*.62,-.03,-4.94,4.96,.21],[k*1.38,.07,-4.65,3.08,.31],
      [k*1.92,.09,-4.14,1.79,.21],[k*2.06,.09,-4.08,1.38,.19],
      [k*3.22,.03,-3.86,.08,.15],[k*3.29,.03,-3.85,.01,.15,trim],
      [k*4.46,-.02,-3.6,-1.22,.1],[k*5.34,-.05,-3.46,-2.15,.06]]);
    foil([[k*.79,.02,-7.5,-4.6,.1],[k*1.73,-.08,-7.36,-4.31,.12],
      [k*3.4,-.25,-7.02,-6.01,.038,trim]]);
    foil([[k*1.33,.3,-6.76,-2.2,.11,trim],[k*1.58,1.14,-6.72,-3.76,.1],
      [k*2,2.67,-6.67,-5.1,.07,trim],[k*2.06,2.91,-6.65,-5.29,.065,marking],
      [k*2.09,3.06,-6.64,-5.4,.04,marking]],true);
    // Split intakes, raised engine covers and a fluted, recessed exhaust.
    const x=k*.83;
    body(x,[[-6.16,-.1,.65],[-5.64,-.1,.75],[-4.69,-.08,.78,.82],[-2,.03,.82,.86],
      [0,0,.76,.69],[1.68,-.26,.67,.54,k*.18],[2.33,-.29,.56,.43,k*.24]],skin);
    body(x+k*.24,[[2.33,-.29,.57,.44],[2.44,-.29,.55,.42],[2.43,-.29,.46,.35]],rim);
    body(x+k*.24,[[2.36,-.29,0],[2.426,-.29,.47,.355]],soot);
    body(x,[[-6.33,-.1,.66],[-6.07,-.1,.69],[-5.54,-.1,.76]],metal);
    body(x,[[-6.27,-.1,.68],[-6.16,-.1,.7]],rim);
    body(x,[[-7.12,-.1,.55],[-6.92,-.1,.59],[-6.34,-.1,.67]],(z,u,v,i)=>i%2?dark:metal,32);
    body(x,[[-7.12,-.1,.55],[-7.1,-.1,.45],[-6.86,-.1,.35]],soot);
    body(x,[[-6.98,-.1,.34],[-6.95,-.1,0]],0xb46239);
    // Low-visibility identification bars, inspection panels, cooling slots.
    for (const [z,c] of [[-2.86,marking],[-2.62,0xc4c5b5],[-2.38,trim]]) {
      foil([[k*3.68,.185,z,z+.15,.008,c],[k*4.46,.102,z+.08,z+.23,.008,c]]);
    }
    for(let i=0;i<5;i++){
      const z=-1.16+i*.19;
      body(k*1.02,[[z,.805-i*.01,.16,.028],[z+.075,.8-i*.01,.16,.028]],dark,8);
    }
    for (const [p,z] of [[5.3,-2.66],[3.63,-1.65]]) {
      body(k*p,[[z-1.34,-.14,.072],[z+1.06,-.14,.105],[z+1.53,-.14,.01]],rim,10);
      body(k*p,[[z+.78,-.14,.109],[z+.89,-.14,.11]],dark,10);
      foil([[k*p,-.14,z-1.32,z-.81,.04],[k*(p+.22),-.14,z-1.41,z-1.14,.02,trim]]);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.55,metalness:.26,transparent:true
  }));
}
