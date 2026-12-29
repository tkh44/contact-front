import * as THREE from 'three';

// +Z forward, metres. Keep the two exhaust centres and the actual muzzle
// on the same coordinates used to emit the wake and rotary cannon traces.
export function strafeJet(faction) {
  const xyz=[],rgb=[],indices=[];
  const paint=new THREE.Color();
  const north=faction==='severia';
  const skin=north?0x647687:0x657063, pale=north?0x92a1ac:0x939d90;
  const slate=north?0x3f505f:0x424f48, stripe=north?0xb14a35:0xbf9747;
  const hardware=0x484949,iron=0x232725,black=0x0d1417,alloy=0x8e9087;
  const tau=Math.PI*2;

  function vertex(x,y,z,color,shade=1) {
    xyz.push(x,y,z);
    paint.setHex(color).multiplyScalar(shade);
    rgb.push(paint.r,paint.g,paint.b);
    return xyz.length/3-1;
  }
  function quad(a,b,c,d) {
    indices.push(a,b,c,a,c,d);
  }
  // Adjacent rings share normals. Tapered lips and curved sections catch
  // the sun differently from the nearly planar control surfaces.
  function pod(x,y,color,stations,n=16) {
    let prev;
    for (const [z,w,h=w,lift=0,tint=color] of stations) {
      const row=xyz.length/3;
      for (let i=0;i<n;i++) {
        const a=tau*i/n, up=Math.sin(a);
        const shade=.79+.16*up+.11*Math.cos(3*a);
        vertex(x+Math.cos(a)*w,y+lift+h*up,z,tint,shade);
        if (prev!==undefined) {
          const j=(i+1)%n;
          quad(prev+i,prev+j,row+j,row+i);
        }
      }
      prev=row;
    }
  }
  // Span, height, trailing edge, leading edge, section depth and paint.
  // Split the chord to build the curved nose, hinge line and movable flap.
  function foil(side,stations,vertical=false) {
    const profile=[[0,0],[.22,.63],[.236,.52],[.25,.69],[.68,1],[.9,.78],
      [.93,.7],[.988,.37],[1,0],[.955,-.53],[.58,-.71],[.23,-.38]];
    let prev;
    for (const [span,y,back,front,thick,tone] of stations) {
      const row=xyz.length/3;
      for(let i=0;i<profile.length;i++) {
        const [u,v]=profile[i];
        const shade=[1,.81,.34,1,1,1,.73,1.17,1,.69,.69,.69][i];
        const offset=v*thick;
        vertex(side*(span+(vertical?offset:0)),y+(vertical?0:offset),
          back+u*(front-back),tone,shade);
        if (prev!==undefined) {
          const j=(i+1)%profile.length;
          quad(prev+i,prev+j,row+j,row+i);
        }
      }
      prev=row;
    }
    for(let i=1;i<profile.length-1;i++) indices.push(prev,prev+i,prev+i+1);
  }

  pod(0,0,skin,[[-8,.03,.06,.56],[-7.72,.26,.38,.56],[-5.58,.45,.59,.43],
    [-4.36,.54,.7,.31,slate],[-2.96,.69,.83,.12],[-1,.85,1,0,pale],
    [1.84,.87,1.03],[2.34,.86,1.04,0,slate],[3.5,.82,1.01],[5.6,.8,.94],
    [6.4,.76,.83,-.02],[6.45,.75,.82,-.02,slate],[7.32,.57,.58,-.1],
    [7.68,.31,.35,-.14],[7.77,0,0,-.14]],24);
  // Cockpit sill, tinted bubble, armoured windscreen and transverse bow.
  pod(0,.74,slate,[[1.65,.03,.31],[3.9,.71,.66],[5.45,.64,.44],[6.6,.18,.19]]);
  pod(0,.96,black,[[3.54,.43,.3],[4.04,.6,.65],[4.72,.62,.755,0,0x29424b],
    [5.39,.56,.66,0,0x44616b],[5.47,.54,.64],[6.31,.26,.16],[6.42,.04,.01]]);
  pod(0,.96,alloy,[[5.34,.58,.701],[5.42,.57,.68]]);
  pod(0,1.02,skin,[[-1.35,.13,.035],[.15,.16,.10],[1.03,.11,.086],[1.24,.02,.01]]);
  foil(1,[[0,1,.13,.72,.043,slate],[0,1.44,.03,.29,.022,iron]],true);
  // Offset shroud and visible dark bore.
  pod(-.06,-.32,hardware,[[7.42,.215],[7.85,.215],[7.89,.18],[8.12,.18],
    [8.15,.225],[8.28,.225],[8.28,.16,.16,0,black],[8.13,0]]);
  for(const s of [-1,1]) {
    // Constant-chord centre panel, cranked outer wing and rounded tip.
    foil(s,[[0,-.22,-1.98,1.68,.28,slate],[1.12,-.22,-1.98,1.68,.28,slate],
      [1.23,-.22,-1.98,1.68,.28,skin],[2.45,-.22,-1.98,1.68,.27,pale],
      [3.6,-.22,-1.98,1.68,.23,skin],[3.66,-.22,-1.98,1.68,.23,slate],
      [3.72,-.22,-1.98,1.68,.23,skin],[5.48,-.06,-1.98,1.39,.18,skin],
      [5.58,-.05,-1.98,1.37,.18,slate],[5.65,-.04,-1.98,1.35,.18,pale],
      [6.56,.06,-1.98,1.16,.15,pale],[7.16,.12,-1.98,1.04,.14,skin],
      [7.95,.20,-1.98,.89,.123,skin],[8,.21,-1.98,.88,.122,stripe],
      [8.19,.23,-1.98,.84,.12,stripe],[8.23,.23,-1.98,.84,.12,slate],
      [8.74,.28,-1.98,.74,.11,slate],[8.91,.29,-1.78,.54,.085,skin]]);
    // Low-visibility roundel over the outer upper wing. The narrow patch
    // follows the outer wing's dihedral, chord taper and upper camber.
    const mark=(u,v,tint)=>{
      const span=6.48+u;
      const z=-.1+v;
      const chord=3.16-u*.2;
      const airfoil=(z+1.98)/chord;
      const bulge=airfoil<.68 ? .69+(airfoil-.25)*.72 : 1-(airfoil-.68);
      return vertex(s*span,.068+u*.099+(.153-u*.024)*bulge,z,tint);
    };
    const radius=.435;
    for (let j=0;j<24;j++) {
      const edge=(i,r,c)=>mark(r*Math.sin(i*tau/24),r*Math.cos(i*tau/24),c);
      quad(edge(j,radius,slate),edge(j+1,radius,slate),
        edge(j+1,.32,slate),edge(j,.32,slate));
    }
    const badge=north?slate:0x36403c;
    for (const wing of [-1,1]) {
      quad(mark(0,.23,badge),mark(wing*.24,-.04,badge),
        mark(wing*.24,-.18,badge),mark(0,.085,badge));
    }
    // Gear fairings and stores hung below the wing on individual pylons.
    pod(s*3.45,-.51,skin,[[-2.15,0],[-1.17,.28,.37],[.64,.49,.54],
      [1.65,.47,.5,0,pale],[1.91,.39,.42],[2.13,0]]);
    for(const [span,y,z] of [[2.12,-.84,.46],[4.54,-.72,.34],[5.93,-.58,.24],[7.31,-.46,.13]]) {
      foil(s,[[span,y,-.93,1,.067,iron],[span,y+.57,-1.19,1.26,.09,slate]],true);
      const x=s*span;
      pod(x,y,pale,[[-1.34,.085],[-1.3,.16],[1.32+z,.16],[1.36+z,.16,.16,0,stripe],
        [1.42+z,.16],[1.67+z,.135,.135,0,hardware],[1.93+z,0]],10);
      foil(s,[[span,y,-1.29,-.46,.026,hardware],[span,y-.36,-1.3,-1,.016,hardware]],true);
    }
    pod(s*8.81,.28,s<0?0x9a4338:0x508775,[[.23,0],[.47,.096],[.67,.052],[.69,0]],8);
    // Raised tailplane, rudders, cap bands and short engine mounts.
    foil(s,[[0,.56,-8.13,-6.09,.15,slate],[1.15,.55,-8.12,-6.18,.14,skin],
      [3.39,.54,-8.1,-6.41,.11,pale]]);
    foil(s,[[3.32,-.22,-8.17,-6.53,.08,slate],[3.32,.47,-8.21,-6.31,.115,skin],
      [3.32,1.73,-8.18,-6.42,.105,skin],[3.32,2.22,-8.13,-6.59,.087,slate],
      [3.32,2.28,-8.12,-6.6,.08,stripe],[3.32,2.44,-8.11,-6.65,.075,stripe],
      [3.32,2.49,-8.1,-6.67,.075,slate],[3.32,2.62,-7.98,-6.86,.062,slate]],true);
    foil(s,[[0,.52,-4.84,-2.28,.22,slate],[1.93,1.13,-4.99,-2.45,.19,hardware]]);

    const x=s*1.92,y=1.26;
    pod(x,y,hardware,[[-4.9,0],[-5.94,.52],[-5.94,.59],[-5.34,.68],[-5.29,.69,.69,0,iron],
      [-5.16,.73],[-4.81,.8]],24);
    pod(x,y,skin,[[-5.24,.75],[-5.06,.89],[-4.82,.95, .95,0,slate],[-4.77,.96],
      [-4.1,.99,.99,0,pale],[-4.05,.99,.99,0,slate],[-3.98,.995],
      [-3.07,1.01],[-2.97,1.01,1.01,0,pale],[-2.33,1,1,0,pale],
      [-2.25,1,1,0,slate],[-2.18,1],[-1.96,.995],[-1.84,.94,.94,0,alloy],
      [-1.8,.88,.88,0,alloy],[-1.84,.814,.814,0,iron],[-2.28,.8,.8,0,black],[-2.28,0]],24);
    // Recessed annular intake with swept fan blades and spinner.
    for(let i=0;i<20;i++) {
      const a=tau*i/20;
      const fan=(d,r,z,c)=>vertex(x+r*Math.cos(a+d),y+r*Math.sin(a+d),z,c);
      quad(fan(.13,.1,-2.13,black),fan(.33,.1,-2.11,iron),
        fan(.22,.78,-2.12,alloy),fan(0,.78,-2.18,iron));
    }
    pod(x,y,hardware,[[-2.28,.194],[-2.08,.18],[-1.87,.074],[-1.84,0]]);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.66,metalness:.24,side:THREE.DoubleSide,transparent:true
  }));
}
