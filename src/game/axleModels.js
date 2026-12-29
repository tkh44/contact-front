// Broken Axle landmarks and six-wheel tanker. Bake the painted parts into
// local metric coordinates, leaving only the six wheel pivots articulated.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const pi = Math.PI;
// Dirt lives in local coordinates, including on moving and rotating trucks.
// Reuse the standard renderer lighting and avoid extra texture fetches.
function weatheredPaint(material,masonry) {
  material.customProgramCacheKey=()=>masonry?'parish-plaster':'tanker-paint';
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 localSurface;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlocalSurface=position;');
    shader.fragmentShader=`
      varying vec3 localSurface;
      float fleck(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float mottle(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(fleck(i),fleck(i+vec2(1.,0.)),f.x),
          mix(fleck(i+vec2(0.,1.)),fleck(i+1.),f.x),f.y);
      }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=localSurface;
        vec2 q=p.xz+vec2(.62,.9)*p.y;
        float dirt=.55*mottle(3.9*q)+.29*mottle(14.*q)+.16*mottle(63.*q);
        float streak=mottle(vec2((p.x+p.z)*12.,p.y*1.27));
        diffuseColor.rgb*=.78+.29*dirt+.15*streak;
        ${masonry?`
          float splash=1.-smoothstep(.7,3.0,p.y+1.1*(dirt-.5)+.84*streak);
          float scar=length(vec3(p.x+5.,p.y-9.,p.z-1.5));
          float soot=1.-smoothstep(2.5,6.7,scar+1.13*dirt);
          diffuseColor.rgb*=1.-.36*splash-.66*soot;
          if(p.y>7.47 && p.y<11.65 && diffuseColor.r>diffuseColor.g*1.88){
            vec2 tile=vec2(p.z*2.7,abs(p.x)*2.5);
            tile.x+=mod(floor(tile.y),2.)*.5;
            vec2 groove=smoothstep(vec2(.35),vec2(.5),abs(fract(tile)-.5));
            diffuseColor.rgb*=.87+.22*fleck(floor(tile))-.27*max(groove.x,groove.y);
          }
          float chips=smoothstep(.61,.68,dirt+.11*(streak-.5));
          diffuseColor.rgb*=1.-chips*.24;
        `:`
          float dust=clamp(1.-p.y*.62+.57*(streak-.45),0.,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.175,.101),dust*(.04+.36*dirt));
          float chip=smoothstep(.71,.83,dirt+.16*(streak-.5));
          diffuseColor.rgb*=1.-chip*.31;
        `}
      `);
  };
}

function workshop() {
  const pieces = [];
  function part(g, color, x, y, z, pitch=0, yaw=0, roll=0) {
    g.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x,y,z);
    const p = g.attributes.position, tint = new THREE.Color(color);
    const colors = new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++) tint.toArray(colors,i*3);
    g.setAttribute('color', new THREE.BufferAttribute(colors,3));
    pieces.push(g);
  }
  const box = (c,w,h,d,...place) => part(new THREE.BoxGeometry(w,h,d),c,...place);
  const drum = (c,r,len,x,y,z,pitch=0,roll=0,n=16,top=r) =>
    part(new THREE.CylinderGeometry(top,r,len,n),c,x,y,z,pitch,0,roll);
  function bake(name) {
    const geometry = mergeGeometries(pieces);
    pieces.forEach(g=>g.dispose());
    pieces.length=0;
    const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.14});
    material.userData.clonedForInstance=true;
    weatheredPaint(material,name.startsWith('St. Anne'));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.privateModel = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name=name;
    return mesh;
  }
  return {part,box,drum,bake};
}

// Rounded pressing with a raked leading face. Keep indexed vertices so the
// entire cab, glazing and hardware still bake into the single chassis draw.
function cargoCab({box,drum,part}, paint, stripe) {
  const trim=0x404334, steel=0x54544b, black=0x232626, rim=0x81816c;
  const corner=v=>Math.abs(v)<.001 ? 0 : Math.sign(v);
  function pressing(color, y, h, w, rear, front, radius, rake=0) {
    const g=new THREE.CylinderGeometry(1,1,h,20);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i), z=p.getZ(i);
      const nose=front-rake*(p.getY(i)/h+.5);
      // Expand a circular ring into four rounded corners and flat panels.
      p.setX(i,corner(x)*(w/2-radius)+x*radius);
      p.setZ(i,(nose+rear)/2+corner(z)*((nose-rear)/2-radius)+z*radius);
    }
    g.computeVertexNormals();
    part(g,color,0,y,0);
  }
  pressing(paint,1.72,1.04,2.38,1.58,3.78,.27,.07);
  pressing(black,2.24,.09,2.37,1.59,3.72,.26);
  pressing(0x2a4653,2.595,.66,2.32,1.61,3.7,.24,.27);
  pressing(trim,2.955,.13,2.45,1.54,3.54,.22);
  pressing(0x737763,3.054,.105,2.34,1.59,3.43,.28,.11);
  box(trim,.075,.76,.06,0,2.57,3.596,-.39);
  box(black,1.54,.77,.13,0,1.78,3.75);
  for(let i=0;i<7;i++) box(steel,1.54,.039,.07,0,1.46+i*.104,3.806);
  box(rim,.29,.09,.09,0,2.03,3.82);
  pressing(steel,1.04,.29,2.54,3.43,4.01,.19);
  for(const s of [-1,1]) {
    box(paint,.095,.74,.36,s*1.145,2.58,1.85);
    box(paint,.064,.71,.08,s*1.16,2.58,2.78);
    box(paint,.118,.77,.115,s*1.119,2.59,3.392,-.39);
    box(black,.83,.029,.038,s*.55,2.425,3.658,0,0,.08*s);
    box(black,.037,.24,.045,s*.62,2.33,3.699,-.39,0,s*.48);
    box(trim,.05,.86,1.38,s*1.185,1.76,2.72);
    box(paint,.06,.81,1.33,s*1.19,1.76,2.72);
    box(black,.067,.068,.23,s*1.23,2.036,2.25);
    box(steel,.37,.077,.5,s*1.063,.79,1.77);
    box(steel,.37,.077,.5,s*1.063,1.04,1.77);
    box(trim,.43,.093,1.02,s*1.082,1.275,2.76);
    for(const d of [-1,1]) box(trim,.43,.088,.42,s*1.082,1.147,2.76+d*.65,d*.72);
    box(black,.4,.05,.05,s*1.35,2.81,3.27);
    box(black,.125,.396,.22,s*1.515,2.66,3.27);
    box(rim,.107,.34,.03,s*1.515,2.66,3.157);
    drum(black,.187,.195,s*.979,1.53,3.726,pi/2);
    drum(rim,.154,.075,s*.979,1.53,3.806,pi/2);
    drum(0xffeac2,.126,.08,s*.979,1.53,3.818,pi/2);
    box(0xf28b27,.2,.095,.124,s*.969,1.87,3.74);
    box(black,.119,.57,.17,s*.706,1.196,3.982);
    drum(steel,.31,1.39,s*.918,.843,.18,pi/2);
    for(const dz of [-.42,.42]) drum(black,.324,.09,s*.918,.843,.18+dz,pi/2);
    if(stripe) {
      box(stripe,.027,.23,.42,s*1.231,1.8,2.69);
      for(const z of [2.18,2.75]) box(stripe,.84,.025,.193,s*.354,3.114,z,0,s*.42);
      drum(0xfe8e26,.07,.132,s*.94,3.154,2.96);
    }
  }
}

// A tied-down canvas over the forward load. Sag the cloth between bows,
// pinch at the two cargo straps and let the skirt fall past the top rails.
function cargoCanvas({part,box}) {
  const section=[[-1.266,2.04],[-1.24,2.39],[-1.16,2.674],[-1,2.78],[-.61,2.88],
    [0,2.942],[.61,2.88],[1,2.78],[1.16,2.674],[1.24,2.39],[1.266,2.04]];
  function cloth(start,length,rows,lift,color) {
    const g=new THREE.PlaneGeometry(1,1,section.length-1,rows);
    for(let i=0;i<=rows;i++) {
      const z=start-length*(1-i/rows);
      const fold=Math.abs(Math.sin((z-.57)*pi/1.24));
      for(const [j,[x,y]] of section.entries()) {
        const ripple=Math.sin(z*22+y*6)*.026;
        const sag=fold*(.1+ripple);
        g.attributes.position.setXYZ(i*section.length+j,
          x*(1+lift+fold*ripple),y+lift-sag,z);
      }
    }
    g.computeVertexNormals();
    part(g,color,0,0,0);
  }
  cloth(1.23,2.55,40,0,0x85805e);
  // Tuck the ends inside the boards. No extra crate geometry under canvas.
  for(const z of [1.21,-1.30]) {
    const flap=new THREE.PlaneGeometry(1,1,section.length-1,1);
    for(const [j,[x,y]] of section.entries()) {
      const side=z<0 ? -x : x;
      flap.attributes.position.setXYZ(j,side,y-.106,z);
      flap.attributes.position.setXYZ(j+section.length,side,1.92,z);
    }
    flap.computeVertexNormals();
    part(flap,0x69694e,0,0,0);
  }
  box(0x514d3d,2.19,.78,2.45,0,1.79,-.04);
  for(const z of [.57,-.67]) cloth(z+.058,.116,4,.023,0x373729);
}

// Front is local +Z, as on the imported armored vehicles.
// Pass a faction for a loaded lorry or "parked" for empty scenery.
export function fuelTruck(number, cargoFaction=null) {
  const {box, drum, part, bake} = workshop();
  const truck = new THREE.Group(), wheels=[];
  const parked=cargoFaction==='parked';
  const paint=parked ? 0x897f69 : cargoFaction==='severia' ? 0x615e55 : 0x596148, trim=0x414a37, rim=0x747961, enamel=0x929578;
  const steel=0x48463e, black=0x272826, rubber=0x202120, glass=0x27404a;
  const gold=0xf7b632, reflective=0xffeac2;
  // Main rails, differential and leaf springs.
  box(black,1.45,.38,7.82,0,.89,-.08);
  for(const z of [-2.83,-1.41,2.76]) {
    drum(steel,.14,2.22,0,.6,z,0,pi/2);
    drum(black,.25,.59,0,.6,z,0,pi/2);
    for(const s of [-1,1]) box(steel,.1,.17,1.3,s*.81,.8,z);
  }
  box(trim,2.37,.21,5.3,0,1.29,-1.33);
  const stripe=parked ? null : cargoFaction==='orelia' ? gold : 0xc95a36;
  if(cargoFaction) {
    cargoCab({box,drum,part},paint,stripe);
  } else {
    // Flat-front cab, clearly separated engine grille and inset split windscreen.
    box(paint,2.38,1.08,2.06,0,1.78,2.65);
    box(trim,2.37,.79,1.94,0,2.51,2.6);
    box(rim,2.48,.14,2.09,0,2.97,2.58);
    box(black,1.69,.73,.09,0,1.76,3.71);
    for(let k=-3;k<=3;k++) {
      box(trim,.055,.054,1.64,k*.33,3.045,2.56);
      box(steel,.03,.69,.06,k*.214,1.78,3.774);
    }
    for(let i=0;i<6;i++) box(steel,1.69,.042,.124,0,1.47+i*.11,3.73);
    box(steel,2.55,.28,.29,0,1,3.69);
    for (const s of [-1,1]) {
      box(glass,1.06,.745,.095,s*.555,2.545,3.595,-.105);
      box(black,.59,.03,.055,s*.53,2.34,3.68,0,0,s*.22);
      box(black,.038,.35,.052,s*.62,2.3,3.685,0,0,s*.48);
      box(rim,.048,.97,1.48,s*1.19,1.78,2.71);
      box(paint,.062,.91,1.425,s*1.19,1.78,2.71);
      box(glass,.035,.68,1.34,s*1.194,2.57,2.71);
      box(paint,.042,.76,.066,s*1.2,2.56,3.01);
      box(steel,.082,.072,.26,s*1.23,2.05,2.25);
      box(trim,.31,.14,1.48,s*1.12,1.28,2.76);
      box(black,.41,.044,.055,s*1.36,2.8,3.46);
      box(black,.125,.396,.22,s*1.515,2.66,3.45);
      box(steel,.38,.084,.48,s*1.07,.96,1.78);
      box(steel,.38,.084,.48,s*1.07,.68,1.78);
      drum(black,.17,.07,s,1.43,3.715,pi/2);
      drum(reflective,.122,.078,s,1.43,3.72,pi/2);
      box(gold,.21,.093,.08,s,1.73,3.72);
      drum(steel,.098,.05,s*.97,3.07,2.98);
      drum(0xfe8e26,.074,.14,s*.97,3.16,2.98);
      box(black,1.02,.054,.31,s*.54,1.14,3.62);
      box(trim,.62,.65,1.37,s*.87,.88,.22);
      for(const dz of [-.31,.45]) box(steel,.66,.72,.06,s*.87,.88,.22+dz);
    }
  }
  for (const s of [-1,1]) {
    // Mud guards and side underride bars.
    box(trim,.49,.097,2.86,s*1.055,1.28,-2.14);
    box(rubber,.52,.68,.065,s*1.07,.89,-3.54);
    box(rim,.11,.1,1.65,s*1.235,.61,.22);
    box(0xa33520,.24,.17,.081,s*1.03,1.1,-4.01);
    box(reflective,.32,.098,.054,s*.82,.81,-4.035);
  }
  box(steel,2.49,.22,.16,0,.8,-3.95);
  drum(black,.087,2.07,1.02,2.21,1.382);
  drum(steel,.11,1.04,1.02,2.02,1.382);
  if (cargoFaction) {
    if(!parked) cargoCanvas({part,box});
    else for(let i=-4;i<=4;i++) box(i%2 ? 0x715942 : 0x81674f,.228,.06,5,i*.241,1.419,-1.32);
    for(const x of [-1.156,1.156]) {
      for(let i=0;i<4;i++) box(i%2 ? paint:trim,.09,.188,5.19,x,1.5+.21*i,-1.32);
      for(let i=0;i<5;i++) box(steel,.12,.93,.089,x,1.84,-3.85+1.25*i);
    }
    for(const z of parked ? [1.24] : [-3.89,1.24]) {
      for(let i=0;i<4;i++) box(paint,2.24,.188,.09,0,1.5+.21*i,z);
      for(const x of [-.94,.94]) box(steel,.08,.97,.14,x,1.84,z);
    }
    if(parked) {
      // Lowered tailgate and an empty deck identify scenery at a glance.
      for(let i=0;i<4;i++) box(paint,2.24,.09,.188,0,1.39,-4.05-.21*i);
      for(const x of [-.94,.94]) box(steel,.08,.12,.9,x,1.38,-4.35);
    } else for(let i=0;i<2;i++) {
      const z=-3.2+1.24*i;
      for(let j=0;j<3;j++) {
        const x=(j-1)*.71, layers=(i===0&&j===1) ? 2 : 3;
        for(let k=0;k<layers;k++) {
          const y=1.61+k*.425;
          box((i+j)%2 ? 0x7b7146 : trim,.68,.379,1.16,x,y,z);
          box((i+j)%2 ? 0xa19468 : paint,.68,.041,1.16,x,y+.187,z);
        }
        const top=1.399+layers*.425;
        box(stripe,.275,.012,.088,x,top,z);
        for(const dz of [-.35,.35]) box(steel,.687,.025,.062,x,top,z+dz);
      }
    }
    if(!parked) for(const s of [-1,1]) box(reflective,.29,.119,.033,s*.71,1.94,-3.945);
    truck.add(bake(parked ? 'Unloaded lorry' : 'Ammunition truck'));
  } else {
    // Sight-visible company ID even at the near-vertical camera angle.
    for(let k=0;k<number;k++) box(reflective,.16,.024,1.14,(k-(number-1)*.5)*.36,3.093,2.5);
    // Rolled elliptical tank with dished caps, retaining hoops and high-vis paint.
    const profile = [[.002,-2.6],[.61,-2.55],[.93,-2.46],[1.04,-2.32],
      [1.04,2.16],[.93,2.3],[.61,2.39],[.002,2.43]];
    const shell = new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),32);
    shell.scale(1,1,.84);
    part(shell,enamel,0,2.19,-1.39,pi/2);
    for(const z of [-3.42,-2.95,-1.35,.24,.63]) {
      const hoop = new THREE.CylinderGeometry(1.063,1.063,(z===-2.95 || z===.24) ? .24 : .088,32,1,true);
      hoop.scale(1,1,.84);
      part(hoop,z===-2.95||z===.24 ? gold:trim,0,2.19,z,pi/2);
    }
    for(const s of [-1,1]){
      box(trim,.07,.095,4.36,s*.428,3.04,-1.4);
      box(steel,.034,.044,4.46,s*.44,3.28,-1.42);
      for(const z of [-3.56,-2.08,-.61,.72]) box(steel,.04,.31,.04,s*.44,3.15,z);
      for(const z of [-3.25,-2.22,-1.2,-.17,.6]) box(reflective,.065,.069,.59,s*1.16,1.385,z);
    }
    for(const z of [-2.35,-.43]) {
      drum(trim,.38,.145,0,3.079,z);
      drum(steel,.31,.071,0,3.18,z);
      box(rim,.44,.079,.06,0,3.25,z);
    }
    for(const x of [-.79,-.31]) box(steel,.042,2.36,.044,x,2.13,-4.024);
    for(let i=0;i<9;i++) box(rim,.49,.04,.037,-.55,1.18+i*.254,-4.037);
    box(black,.56,.56,.047,.36,2.15,-4.014,0,0,pi/4);
    box(0xe88331,.48,.48,.053,.36,2.15,-4.021,0,0,pi/4);
    truck.add(bake('Fuel tanker '+number));
  }
  // Share the same tire across each axle, including the tread and lug nuts.
  drum(rubber,.57,.43,0,0,0,0,pi/2,24);
  for(let i=0;i<20;i++){
    const a=pi*i/10;
    box(0x292a28,.44,.05,.115,0,.563*Math.cos(a),.563*Math.sin(a),a);
  }
  drum(steel,.34,.45,0,0,0,0,pi/2);
  drum(paint,.257,.49,0,0,0,0,pi/2);
  drum(black,.115,.56,0,0,0,0,pi/2);
  for(let i=0;i<8;i++) drum(rim,.028,.522,0,.193*Math.cos(i*pi/4),.193*Math.sin(i*pi/4),0,pi/2,6);
  const tire=bake('Tanker wheel');
  for(const s of [-1,1]) for(const z of [-2.83,-1.41,2.76]) {
    const wheel=tire.clone();
    wheel.position.set(s*1.058,.593,z);
    wheels.push(wheel);
    truck.add(wheel);
  }
  return {truck,wheels};
}

export function churchExterior() {
  const {box,drum,bake} = workshop();
  const lime=0xe2d5b7, ash=0x938578, sandstone=0xb8a68c, wood=0x583526, glass=0x383c3a;
  const slate=0x475852, copper=0x788e80, cap=0xd0aa58;
  box(ash,15.9,1.94,23.85,0,.15,0);
  box(lime,14.8,6.78,21.4,0,4.26,-.9);
  box(sandstone,15.2,.38,21.82,0,1.13,-.9);
  // Roof with a ragged shell hole over the west aisle and exposed trusses.
  box(wood,13.9,.33,20.9,0,7.61,-.9);
  for(const s of [-1,1]){
    for(let i=0;i<22;i++){
      const z=i-11.4, damaged=s<0 && i>10 && i<16;
      const pitch=-s*.47;
      box(wood,9,.21,.133,s*3.95,9.2,z,0,0,pitch);
      if(damaged) {
        box(0x332b25,2.8+i%3,.19,.93,s*1.82,10.41,z,0,0,pitch);
      } else box(i%3===2 ? 0x984e38:0x9f5841,9,.24,1.01,s*3.95,9.5,z,0,0,pitch);
    }
    for(let i=0;i<6;i++) {
      const z=-11.36+i*4.15;
      box(sandstone,.82,7.36,.77,s*7.39,4.12,z);
      box(lime,1.02,.3,1.06,s*7.39,7.37,z);
      if(i===5)continue;
      for(const [size,color,off] of [[1.93,sandstone,.01],[1.47,glass,.08]]) {
        const x=s*(7.4+off);
        box(color,.092,3.08,size,x,4.17,z+2.1);
        drum(color,size*.5,.11,x,5.71,z+2.1,0,pi/2);
      }
      box(ash,.22,4.0,.105,s*7.51,4.53,z+2.1);
      box(ash,.22,.13,1.51,s*7.51,5.62,z+2.1);
      box(lime,.54,.26,2.25,s*7.47,2.54,z+2.1);
    }
  }
  // Worn cut-stone porch, eaves, brick quoins and narrow front windows.
  for(let i=0;i<5;i++) box(i%2 ? 0x938778:0xafa290,5.47-.19*i,.23,2.31-.43*i,0,.116+.23*i,12.67-.214*i);
  for(const s of [-1,1]) {
    box(sandstone,.32,.34,22.3,s*7.49,7.71,-.9);
    for(let i=0;i<16;i++){
      box(i%2 ? sandstone:0xc4b597,i%2 ? .77:.57,.374,.42,s*7.09,1.52+i*.395,9.76);
      box(i%2 ? sandstone:0xc4b597,i%2 ? .69:.47,.374,.29,s*2.56,1.52+i*.395,11.885);
    }
    for(const [r,c,off] of [[1.16,sandstone,0],[.89,glass,.1]]) {
      box(c,2*r,3.34,.19,s*5,4.16,9.86+off);
      drum(c,r,.19,s*5,5.82,9.86+off,pi/2);
    }
    box(lime,2.52,.24,.59,s*5,2.52,9.9);
    box(ash,.14,4.2,.19,s*5,4.57,10.03);
    box(ash,1.84,.12,.19,s*5,5.76,10.03);
    for(let i=0;i<6;i++) box(i%2 ? wood:0x694329,.224,3.46,.074,s*(.139+i*.264),2.9,11.97);
    for(const y of [1.48,3.92]) box(0x292923,1.38,.133,.113,s*.87,y,12);
    drum(cap,.087,.137,s*.25,2.48,12.075,pi/2);
    for(let i=0;i<6;i++) {
      const a=pi*i/6;
      box(wood,.082,.13,.105,.804*Math.sin(a)*s,7.57+.804*Math.cos(a)*s,12.13,0,0,-a);
    }
  }
  box(wood,.42,.31,22.43,0,11.56,-.9);
  for(const side of [-1,1]) for(let i=0;i<12;i++) {
    box(lime,14.9-i*1.22,.35,.44,0,7.64+i*.31,-.9+side*10.52);
  }
  // Village belfry, weathered copper steeple, cross and south portal.
  box(lime,5.75,12.4,5.47,0,6.78,9.1);
  for(const y of [1,7.6,9.5,12.75]) box(sandstone,6.06,.33,5.86,0,y,9.1);
  for(const s of [-1,1]) {
    box(wood,1.55,3.58,.27,s*.8,2.89,11.8);
    box(sandstone,.58,8.12,.48,s*2.5,4.65,11.78);
    box(glass,2.3,2.04,.15,0,11,9.1+s*2.71);
    box(glass,.16,2.04,2.3,s*2.87,11,9.1);
    for(let i=0;i<5;i++) {
      box(wood,2.24,.12,.26,0,10.14+i*.37,9.1+s*2.74);
      box(wood,.28,.12,2.23,s*2.88,10.14+i*.37,9.1);
    }
  }
  drum(wood,1.56,.2,0,4.65,11.87,pi/2);
  drum(ash,1.19,.22,0,7.57,11.97,pi/2);
  drum(0xf1e8ce,.95,.24,0,7.57,11.99,pi/2);
  box(0x332b25,.122,.8,.1,0,7.97,12.144);
  box(0x332b25,.6,.105,.1,.28,7.57,12.144);
  drum(slate,4.21,.87,0,13.31,9.1,0,0,8,2.59);
  drum(copper,2.67,3.78,0,15.54,9.1,0,0,8,.16);
  drum(cap,.18,.31,0,17.56,9.1);
  box(cap,.12,1.37,.13,0,18.22,9.1);
  box(cap,.79,.12,.13,0,18.4,9.1);
  return bake('St. Anne • damaged nave');
}
