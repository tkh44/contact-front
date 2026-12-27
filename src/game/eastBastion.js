import * as THREE from 'three';
import { Batch } from './laurelCamp.js';
import { createRubbleMaterial } from './rubbleSurface.js';

// One static apron shared by both views, plus the remaining roof over the
// protected half. Local +Z is the firing face. The hit is at its right bay.
export function eastBastion(b, ground) {
  const body = new Batch(), roof = new Batch();
  const frame = new THREE.Object3D(), cube = new THREE.BoxGeometry();
  const rubble = new THREE.OctahedronGeometry(.8);
  rubble.setIndex(Array.from({length:rubble.attributes.position.count},(_,i)=>i));
  const vent = new THREE.CylinderGeometry(.5,.5,1,12);
  const up = new THREE.Vector3(0,1,0), v = new THREE.Vector3();
  let seed = 85431;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296);
  const rock = () => [0x928e7d,0x69665a,0x554f46,0xaea696,0x777268][Math.floor(random()*5)];
  const iron = 0x302e28, rust = 0x754327, char = 0x302b26;
  function block(batch,col,x,y,z,w,h,d,yaw=0,tilt=0,roll=0,shape=cube) {
    frame.position.set(x,y,z);
    frame.rotation.set(tilt,yaw,roll,'YXZ');
    frame.scale.set(w,h,d);
    frame.updateMatrix();
    batch.add(shape,frame.matrix,col);
  }
  function bar(batch,col,a,b,width) {
    v.subVectors(b,a);
    frame.scale.set(width,v.length()+.02,width);
    frame.quaternion.setFromUnitVectors(up,v.normalize());
    frame.position.lerpVectors(a,b,.5);
    frame.updateMatrix();
    batch.add(cube,frame.matrix,col);
  }
  // Sample the same diagonals as the 4 m terrain grid on East Knob. A
  // raised far corner of the slope would swallow debris placed at floor Y.
  const cos = Math.cos(b.rotY), sin = Math.sin(b.rotY), base = ground(b.x,b.z);
  function height(x,z) {
    const X=b.x+x*cos-z*sin, Z=b.z+x*sin+z*cos;
    const a=Math.floor(X/4)*4, d=Math.floor(Z/4)*4, u=(X-a)/4, v=(Z-d)/4;
    const h1=ground(a+4,d), h2=ground(a,d+4);
    return (u+v<=1 ? ground(a,d)*(1-u-v)+u*h1+v*h2 :
      ground(a+4,d+4)*(u+v-1)+(1-v)*h1+(1-u)*h2) - base;
  }
  // Charred earth and a spray of concrete fragments extending out of the
  // breach. Each wedge follows the slope and fades into undisturbed grass.
  const scorch = new Batch();
  const rings = [];
  for (let i=0; i<32; i++) {
    const a=i*Math.PI/16, radius=.75+.37*random();
    rings.push([0,.42,.71,1].map(t=>{
      const x=2.6+5.6*Math.cos(a)*radius*t, z=4.3+4.6*Math.sin(a)*radius*t;
      return [x,height(x,z)+.047,z];
    }));
  }
  for(let i=0;i<32;i++) for(let j=0;j<3;j++) {
    const a=rings[i], d=rings[(i+1)%32], fade=[.97,.92,.57,0];
    scorch.quad(a[j],d[j],d[j+1],a[j+1],0x1a1510,undefined,[fade[j],fade[j],fade[j+1],fade[j+1]]);
  }
  for (let i=0;i<215;i++) {
    const a=random()*Math.PI*1.19-.4, r=.22+5.3*random()**1.8;
    const x=2.53+Math.cos(a)*r, z=4.36+Math.sin(a)*r*.8;
    if (x<5 && z<4.29) continue;
    const size=(.065+.54*random()**2)*(1.1-.12*r);
    block(body,rock(),x,height(x,z)+size*.18,z,size*1.33,size*.74,size,random()*6,random()*.8,random()*.7,i%4 ? rubble : cube);
  }
  // Fallen slabs on the downhill lip, with reinforcement still projecting.
  for (const [x,z,yaw,tilt,w] of [[2.25,5.12,.28,.41,2.6],[4.48,4.95,-.42,-.35,1.42],[5.59,2.38,.6,.56,1.72]]) {
    const y=height(x,z)+.35;
    block(body,0x827b6b,x,y,z,w,.48,1.19,yaw,tilt,.14);
    for(const dx of [-.3,0,.3]) {
      const a=new THREE.Vector3(x+dx,y,z);
      bar(body,rust,a,a.clone().add(new THREE.Vector3(.23,.45+random()*.42,.91)),.05);
    }
  }

  // Broken wall stubs stay on the sill, clear of all garrison stations.
  for (const [x,z,h] of [[-4.55,-3.55,2.36],[-4.55,3.55,2.23],[4.55,-3.55,2.49]]) {
    block(body,0x777569,x,(h+1.5)/2,z,.82,h-1.5,.82);
    for(let i=0;i<6;i++) {
      const dx=random()*.6-.3, dz=random()*.6-.3;
      block(body,rock(),x+dx,h,z+dz,.24,.12+random()*.29,.25,random(),.3);
    }
    for (const dx of [-.22,.22]) block(body,rust,x+dx,h+.15,z,.05,.42,.05);
  }
  for(let i=0;i<38;i++) {
    const x=.54+random()*4.37,z=3.28+random()*.62;
    const size=.07+.26*random();
    block(body,rock(),x,x>1.38 && x<2.75 ? .92 : 1.25,z,size,.76*size,1.26*size,random()*4,random(),.2);
  }
  // A flared gouge through the slab. Cast concrete changes to burned
  // aggregate along the torn edge. A few kinked bars bridge the fracture.
  const edge=[4.1,4.1,4.1,4.1,4.1,3.8,3.96,3.23,2.99,2.11,2.44,1.52,.98,1.11,.2,.4,-.41,-.29,-1.25,-.84,-1.51,-1.27,-1.8,-1.41,-1.58];
  const top=3.38, soffit=2.61, rear=-4.09;
  const line=edge.map((z,i)=>{
    const x=(i/24-.5)*10.28, chip=i>4 ? random()*.19 : 0;
    return [[x,top,rear],[x,top,z-1.02],[x,top-.02,z-.47],[x,top-chip,z],
      [x,soffit+chip*.42,z+.1],[x,soffit,rear]];
  });
  for(let i=0;i<24;i++) {
    const a=line[i],d=line[i+1];
    const tones=[0x898879,0x777366,0x504c40,0x635d51,0x423d34,0x716d60];
    for(let j=0;j<6;j++) {
      const k=(j+1)%6;
      roof.quad(a[j],a[k],d[k],d[j],j===3 ? rock() : i<4 && j<3 ? 0x898879 : tones[j]);
    }
    if (i<5) continue;
    const [x,y,z]=a[3];
    for(let k=0;k<6;k++) {
      const size=.068+random()*.225;
      // Stay on the broken face even where the next rib falls sharply away.
      const t=random()*.84;
      block(roof,rock(),x+(d[3][0]-x)*t,y-.08,z+(d[3][2]-z)*t-random()*.22,
        size,.22,size*1.6,random()*3,.37,random(),rubble);
    }
    if (i%2) {
      const end=new THREE.Vector3(x+.15,y-.26,z+.28+random()*.68);
      bar(roof,rust,new THREE.Vector3(x,y-.3,z-.44),end,.059);
      bar(roof,iron,end,end.clone().add(new THREE.Vector3(random()*.48,.44-random()*.78,.42)),.055);
    }
  }
  for (const i of [0,24]) {
    const a=line[i];
    roof.quad(a[0],a[3],a[4],a[5],0x7f7d71);
  }
  // Rear door, deep firing slit, surviving shoulders and front lintel.
  for (const s of [-1,1]) {
    block(roof,0x797768,s*3,1.9,-3.6,4,1.58,.79);
    block(roof,0x66655a,s*4.56,2.21,-3.54,.88,.91,.86);
  }
  block(roof,0x716e61,0,2.31,-3.6,2.04,.62,.8);
  block(roof,0x7c7b6f,-4.58,2.36,0,.8,.59,8);
  block(roof,0x746f63,-4.58,1.88,3.57,.84,1.49,.84);
  block(roof,0x746f63,-3.74,2.36,3.62,2.5,.58,.77);
  block(roof,0x746f63,4.58,2.31,-2.87,.8,.7,2.25);
  // Roof vent and the charred remnants of the timber earth-retaining rim.
  block(roof,iron,-3.51,top+.08,-2.67,1.04,.19,1.04);
  block(roof,0x525047,-3.51,top+.35,-2.67,.62,.51,.62,0,0,0,vent);
  block(roof,iron,-3.51,top+.62,-2.67,.89,.1,.89,0,0,0,vent);
  for(const [x,z,w,d] of [[0,-3.8,9.91,.18],[-4.83,0,.18,7.72],[4.83,-3.12,.18,1.7],[-3.81,3.79,2.12,.18]]) {
    block(roof,0x504131,x,top+.1,z,w,.24,d);
  }
  for(const i of [5,9,14,19,22]) {
    let a=new THREE.Vector3(line[i][3][0],top+.012,line[i][3][2]-.42);
    for(let j=0;j<5;j++) {
      const next=a.clone().add(new THREE.Vector3(random()*.8-.56,0,-.24-random()*.33));
      if(next.z<rear)break;
      bar(roof,char,a,next,.044);
      a=next;
    }
  }
  // Crushed fill, bent ties and dark sheets of reinforcing mesh torn out
  // of the exposed half. Keep the mound clear of the rear exit.
  for (let i=0;i<120;i++) {
    const x=random()*8.8-4.4, z=random()*6.9-3.45;
    const lip=edge[Math.floor((x/10.28+.5)*24)];
    if(z>lip-.32 || z<lip-1.57)continue;
    const size=.1+random()*.32;
    block(roof,rock(),x,top-.035,z,size*1.33,size*.7,size,random()*3,random(),.2,rubble);
  }
  for (let i=0;i<6;i++) {
    const x=.06+i*.32;
    const end=new THREE.Vector3(x+.29,2.66+random()*.27,1.74+random()*.67);
    bar(roof,rust,new THREE.Vector3(x,3.02,-.43),end,.054);
    bar(roof,iron,end,end.clone().add(new THREE.Vector3(.17,.37-random()*.62,.37)),.047);
  }
  for(const z of [1.4,1.76])bar(roof,iron,new THREE.Vector3(.13,2.92,z),new THREE.Vector3(1.92,2.8,z),.05);
  const group=new THREE.Group();
  group.name='East Shoulder · breached casemate';
  const material=createRubbleMaterial(.74);
  body.mount(group,'Fractured shoulders and fallen concrete',material);
  roof.mount(group,'Shattered roof',material);
  scorch.mount(group,'Blast stain',new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}));
  for(const child of group.children)child.userData.privateModel=true;
  rubble.dispose();
  cube.dispose();
  vent.dispose();
  return group;
}
