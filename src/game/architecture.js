// Building-local detail, with one indexed batch per exterior. No lights,
// decals, extra samplers or per-frame work. Never modify the GLTF library.
import * as THREE from 'three';
import { villageHouse } from './village.js';

const unit = new THREE.BoxGeometry();
export function architecturalBatch(name) {
  const p=[],n=[],c=[],indices=[];
  const point=new THREE.Vector3(),normal=new THREE.Vector3(),tint=new THREE.Color();
  const rot=new THREE.Quaternion(),angles=new THREE.Euler();
  function box(color,x,y,z,w,h,d,yaw=0,pitch=0,roll=0) {
    const start=p.length/3;
    rot.setFromEuler(angles.set(pitch,yaw,roll,'YXZ'));
    tint.setHex(color);
    const a=unit.attributes;
    for(let i=0;i<24;i++) {
      point.fromBufferAttribute(a.position,i);
      point.set(point.x*w,point.y*h,point.z*d).applyQuaternion(rot);
      normal.fromBufferAttribute(a.normal,i).applyQuaternion(rot);
      p.push(point.x+x,point.y+y,point.z+z);
      n.push(normal.x,normal.y,normal.z);
      const light=normal.y>.5 ? 1 : normal.y<-.5 ? .48 : .78+a.position.getY(i)*.25;
      c.push(tint.r*light,tint.g*light,tint.b*light);
    }
    for(const index of unit.index.array) indices.push(index+start);
  }
  function finish() {
    const geo=new THREE.BufferGeometry();
    for(const [key,data] of [['position',p],['normal',n],['color',c]])
      geo.setAttribute(key,new THREE.Float32BufferAttribute(data,3));
    geo.setIndex(indices);
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87}));
    mesh.castShadow=mesh.receiveShadow=mesh.userData.privateModel=true;
    mesh.name=name;
    return mesh;
  }
  return {box,finish,get indexCount(){return indices.length;}};
}

export function plotSeed(b) {
  let seed=37;
  for(const ch of b.id) seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0;
  return seed;
}

const zinc=0x777973, tar=0x343535, cream=0xd3c7a3, steel=0x535856;
const paint=[0x507272,0x6f806c,0x586777,0x885443];

// Keep doors, ground floors and collision axes on their surveyed frontages.
// Cross ridges use hipped kits with no dormers or masonry gable ends.
const plots = {
  points:'shepherd', coal:'depot', stock:'croft', bakery:'baker',
  station:'station', shop:'post', school:'dovecote', exchange:'lodge',
  green:'orchard', laundry:'depot', gardens:'garden', gate:'dovecote',
  rail:'mill', pump:'station'
};
const crossRidges = new Set(['coal','school','exchange','laundry','gate','nb_east']);
export function siverskCottage(b) {
  const plot=b.id.replace(/^bldg_house_/,'');
  const model=villageHouse(plots[plot] ? {...b,style:plots[plot]} : b);
  dressCottage(model,b,crossRidges.has(plot));
  return model;
}

// Siversk cottages have patched sheet roofs, a stove flue, carved window
// hoods, and an exposed gas riser returning around the entrance.
function dressCottage(model,b,cross) {
  const {box,finish}=architecturalBatch('Village joinery and services');
  const seed=plotSeed(b), W=b.width/2,D=b.depth/2,H=b.height-.12;
  const trim=paint[seed%4],side=seed&1?1:-1;
  const roof=model.getObjectByName('roof');
  const clay=['baker','orchard','garden','lodge','dairy','shepherd'].includes(model.userData.architecture);
  // Dull saturated metal and fired tile without discarding the PBR maps.
  const surface=clay ? model.getObjectByName('plaster') : roof;
  const {position,color,normal}=surface.geometry.attributes;
  const ratio=(W+.4)/(D+.4);
  const age=.56+((seed>>>5)%7)*.056;
  const patina=clay ? [.86,.92,.94] : [[.66,1.32,1.61],[.57,1.21,1.33],[.79,1.09,.99],[1.43,.98,.83]][(seed>>>2)%4];
  for(let i=0;i<position.count;i++) {
    if(position.getY(i)<(clay ? 5.34 : 5.30))continue;
    if(cross) {
      position.setXYZ(i,position.getZ(i)*ratio,position.getY(i),-position.getX(i)/ratio);
      const nx=normal.getZ(i)/ratio,ny=normal.getY(i),nz=-normal.getX(i)*ratio;
      const len=Math.hypot(nx,ny,nz)||1;
      normal.setXYZ(i,nx/len,ny/len,nz/len);
    }
    const r=color.getX(i),g=color.getY(i),a=color.getZ(i),v=(r+g+a)/3;
    color.setXYZ(i,(r*.68+v*.32)*age*patina[0],(g*.68+v*.32)*age*patina[1],(a*.68+v*.32)*age*patina[2]);
  }
  const pitch=Math.atan2(H-5.35,(cross?W:D)+.4);
  const x=-side*(cross?D:W)*.26,z=-(cross?W:D)*.49,y=H+z*Math.tan(pitch);
  const patch=(color,x,y,z,w,h,d,pitch=0)=>box(color,cross?z:x,y,cross?-x:z,w,h,d,cross?Math.PI/2:0,pitch);
  // A folded patch on the back slope with side seams and a rain cap.
  // A ventilated clerestory already exhausts at the ridge. Older repairs
  // on the side streets keep the folded sheets without a second flue.
  const hasVent=model.userData.roofForm==='monitor';
  for(let j=-1;j<=(hasVent?0:1);j++) {
    patch(j===0?steel:zinc,x+j*.53,y+.115,z,.52,.052,1.88,-pitch);
    patch(tar,x+j*.53-.24,y+.15,z,.034,.054,1.88,-pitch);
  }
  if(!hasVent && seed%4!==0) {
    patch(tar,x,y+.61,z,.35,1.14,.35);
    patch(zinc,x,y+1.2,z,.45,.09,.45);
    patch(steel,x,y+1.46,z,.22,.47,.22);
    patch(tar,x,y+1.69,z,.56,.087,.56);
  }
  const step=(b.width-.74)/(W>=6.4?5:3);
  for(const s of [-1,1]) {
    const bay=s*step;
    box(trim,bay,4.99,D+.135,1.81,.14,.21);
    for(let i=-3;i<=3;i++) box(cream,bay+i*.219,5.08,D+.17,.15,.14+(3-Math.abs(i))*.056,.105);
    box(trim,bay,3.43,D+.27,1.56,.24,.26);
    for(let i=-2;i<=2;i++)box(i%2?0x54603a:0x68734c,bay+i*.28,3.59,D+.28,.32,.19,.26,i*.27);
  }
  const pipe=0x9d8240;
  box(pipe,W+.25,1.02,0,.066,.074,b.depth-.52);
  box(pipe,W+.25,2.53,-D+.29,.079,3.07,.078);
  box(steel,W+.28,1.33,D*.47,.42,.77,.58);
  box(trim,W+.51,1.33,D*.47,.04,.66,.47);
  model.add(finish());
}

// The four rail-quarter blocks share an imported hip roof. Replace only
// the three stock chimney stacks on the cloned cap. Keep its gutters,
// weathering, ventilators and textures and batch the new services below.
function districtRoof(model,b,ridge,box) {
  const layout={
    bldg_apt_sq_west:'dormers', bldg_apt_sq_north:'stacks',
    bldg_apt_river_east:'rooflights', bldg_apt_depot:'loft'
  }[b.id];
  if(!layout) return false;
  const cap=model.children.find(section=>section.name.startsWith('Roof_'));
  cap?.traverse(mesh=>{
    if(['Stack_Brick_1K','Concrete_Panel_1K'].includes(mesh.material?.name)) mesh.visible=false;
  });
  function flue(x,z,w,h) {
    const top=ridge+h;
    box(0x885544,x,ridge+(h-1.3)/2,z,w,h+1.3,.65);
    for(const lift of [-.21,-.06]) box(lift<-.1?0x6d4539:0xafa389,x,top+lift,z,w+.14,.12,.81);
    for(const side of [-1,1]) {
      box(steel,x+side*w*.24,top+.11,z,.21,.23,.23);
      box(tar,x+side*w*.24,top+.23,z,.155,.023,.17);
    }
  }
  if(layout==='rooflights') {
    flue(-2.92,-.82,1.03,.65);
    flue(2.92,-.82,1.03,.65);
    // Each glazing bar follows the actual slope. Set the lights clear of
    // the original service hatch on the east side.
    for(const x of [-3.23,-2.02,-.81,.4]) {
      box(steel,x,ridge-.85,2.02,1.06,.118,1.46,0,.422);
      box(0x628087,x,ridge-.78,2.05,.92,.087,1.29,0,.422);
      box(cream,x,ridge-.725,2.08,.04,.054,1.37,0,.422);
    }
  } else if(layout==='stacks') {
    // Tall paired brick stacks and rows of snow guards on the north block.
    for(const s of [-1,1]) {
      flue(s*2.32,.44,1.21,1.15);
      for(const z of [2.26,2.78]) {
        const y=ridge-z*.45+.19;
        box(zinc,0,y,s*z,9.57,.083,.065);
        for(let i=-5;i<=5;i++) box(steel,i*.93,y-.12,s*z,.058,.29,.07);
      }
    }
  } else if(layout==='dormers') {
    flue(0,-.68,.79,.71);
    for(const x of [-1.73,1.73]) {
      box(0x4a5a54,x,ridge-.66,1.62,1.46,1.27,1.76);
      box(0x29383c,x,ridge-.4,2.525,1.22,.65,.075);
      for(let j=0;j<5;j++) box(steel,x,ridge+.274,.62+j*.38,.075,.074,.385);
      for(const i of [-1,0,1]) box(cream,x+i*.608,ridge-.4,2.582,.058,.71,.059);
      for(const s of [-1,1]) {
        box(cream,x,ridge-.4+s*.34,2.584,1.32,.055,.07);
        box(0x435654,x+s*.41,ridge+.09,1.53,.97,.098,2.39,0,0,-s*.39);
        box(cream,x+s*.41,ridge+.05,2.728,.97,.1,.064,0,0,-s*.39);
      }
      for(let i=0;i<4;i++) box(steel,x,ridge-.012+.074*i,2.483,1.38-i*.37,.092,.076);
    }
  } else {
    // Platform Flats has an enclosed corrugated roof plant with louvres.
    box(0x695043,0,ridge-.18,-.37,3.61,2.02,1.69);
    for(const s of [-1,1]) {
      box(tar,s*.86,ridge+.39,.498,1.39,.7,.072);
      for(let j=0;j<5;j++)box(zinc,s*.86,ridge+.13+j*.138,.56,1.41,.054,.125,0,.29);
    }
    box(steel,0,ridge+.89,-.37,3.94,.15,2.03,0,-.068);
    for(let j=-7;j<=7;j++)box(zinc,j*.26,ridge+.98,-.37,.038,.044,2.04,0,-.068);
    // Access ladder returning over the west parapet.
    for(const x of [-1.73,-1.39]) box(0xa38247,x,ridge+.28,.673,.048,2.23,.061);
    for(let j=0;j<10;j++) box(0x9e834a,-1.56,ridge-.61+j*.219,.69,.37,.039,.056);
    flue(-3.38,.56,.72,.57);
  }
  return true;
}

// Measurements below are in the panel block's own model space. Enclose
// selected loggias in glazing and painted steel, leaving others open.
export function dressPanelBlock(model,b) {
  const {box,finish}=architecturalBatch('Glazed loggias and district heating');
  const seed=plotSeed(b), floors=b.stories===4?4:3;
  const ridge=9.24+(floors-3)*2.4;
  const customRoof=districtRoof(model,b,ridge,box);
  for(const s of [-1,1]) {
    for(let k=1;k<floors;k++) {
      const base=.38+k*2.4, x=4.08*s;
      const hue=paint[(seed+k+s+4)%4];
      if((seed+k+(s<0?1:0))%3===0) continue;
      box(hue,x,base+.47,3.929,2.19,.84,.054);
      for(let j=-4;j<=4;j++) box(steel,x+j*.242,base+.48,3.963,.023,.785,.021);
      if((seed+k+s)%2) continue;
      box(0x354448,x,base+1.57,3.894,2.17,1.05,.065);
      for(let j=-2;j<=2;j++)box(cream,x+j*.54,base+1.56,3.95,.05,1.18,.056);
      for(const h of [1,1.79,2.14])box(cream,x,base+h,3.957,2.21,.048,.057);
      for(const t of [-1,1])box(0x4f6160,x+t*1.07,base+1.55,3.46,.046,1.13,.86);
    }
    // Door lights, painted entrance surrounds and a corrugated rain hood.
    const x=s*1.26;
    box(tar,x,2.42,3.077,.46,.24,.14);
    box(cream,x,2.43,3.16,.36,.14,.052);
    for(let j=-6;j<=6;j++)box(j%2?steel:zinc,x+j*.17,2.29,3.56,.168,.075,1.17,0,.13);
    box(paint[seed%4],x,2.145,4.135,2.24,.18,.07);
    if(customRoof) continue;
    // Roof access catwalk and folded repairs on opposite slopes.
    const px=s*(1.38+(seed%3)*.27),z=s*2.11;
    for(let j=0;j<4;j++) {
      box(j===1?0x655849:j%2?0x777570:0x63645f,px+j*.238,ridge-.932,z,.234,.044,1.31,0,s*.422);
    }
  }
  if (b.id==='bldg_apt_clinic') {
    // Glazed roof lantern above the stairwell, with a deep turquoise
    // weather hood and green pharmacy sign over the paired entrances.
    const enamel=0x23725f;
    box(steel,0,ridge-.28,0,4.32,1.12,1.5);
    for(const side of [-1,1]) {
      box(0x759a9d,0,ridge+.06,side*.762,4.19,.39,.045);
      for(let j=-4;j<=4;j++) box(cream,j*.517,ridge+.06,side*.802,.046,.44,.05);
      box(enamel,0,ridge+.41,side*.47,4.61,.12,1.03,0,side*.26);
    }
    box(cream,0,2.36,3.68,5.33,.14,1.39,0,.13);
    box(enamel,0,2.23,4.37,5.36,.25,.1);
    box(cream,0,3.22,3.35,1.46,1.48,.41);
    box(enamel,0,3.22,3.58,1.19,.41,.08);
    box(enamel,0,3.22,3.58,.41,1.19,.085);
  } else if(!customRoof) {
    const x=seed%2?-.79:.86;
    box(tar,x,ridge+.04,0,1.57,.105,.64);
    for(let j=-3;j<=3;j++)box(zinc,x+.21*j,ridge+.109,0,.17,.038,.59);
  }
  const riser=0xa18b47;
  box(riser,-5.77,1.22,0,.057,.083,5.93);
  box(riser,-5.77,2.6,2.94,.066,2.84,.071);
  box(riser,-4.31,4.01,3.135,2.97,.074,.079);
  model.add(finish());
}


// Dress the scaled source in its own metres. The loading canopy remains
// on the road side, with the east elevator handed to face the other yard.
export function dressGranary(model,b) {
  const east=b.id==='bldg_east_grain';
  if (!east && b.id!=='bldg_west_grain') return;
  const {box,finish}=architecturalBatch(east?'Dryer stacks':'Monitor roof');
  for(const key of ['zinc','cast']) {
    const mesh=model.getObjectByName('grain_silo_'+key);
    if(!mesh?.material) continue;
    mesh.material=mesh.material.clone();
    mesh.material.userData.clonedForInstance=true;
    const color=key==='zinc' ? (east?[.66,1.28,1.38]:[1.68,.78,.46])
      : (east?[.83,.93,1.02]:[1.11,.99,.81]);
    mesh.material.color.multiply(new THREE.Color(...color));
  }
  if (east) {
    model.scale.x*=-1;
    for(const z of [-2.95,-.35]) {
      box(steel,-5.52,9.06,z,1.57,.31,1.63);
      box(0x8a4c34,-5.52,10.55,z,1.12,2.96,1.05);
      for(const h of [9.56,11.34,11.97]) box(zinc,-5.52,h,z,1.24,.13,1.19);
      box(tar,-5.52,12.04,z,.9,.05,.87);
    }
  } else {
    box(0x735343,-5.37,9.4,-1.63,2.13,1.1,3.92);
    for(const s of [-1,1]) {
      box(0x444d4c,-5.37+s*1.08,9.62,-1.63,.08,.57,3.83);
      for(let j=-4;j<=4;j++) box(cream,-5.37+s*1.13,9.61,-1.63+j*.46,.06,.64,.057);
      box(0x915740,-5.37+s*.64,10.13,-1.63,1.41,.13,4.23,0,0,-s*.36);
    }
    box(zinc,-5.37,10.38,-1.63,.21,.12,4.3);
  }
  model.add(finish());
}
