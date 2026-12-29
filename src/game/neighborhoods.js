// Small signs of work set aside when the fighting arrived. Each shopfront is
// one static mesh. Positions are authored in metres, outside playable cover.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weatheredPaint } from './yardArt.js';

const {PI,cos,sin}=Math;
const oak=0x886140, sapwood=0xbb905a, iron=0x383933, ash=0x514333, rust=0x904128;
const pair=[-1,1];

export function addWorkshop(parent,site,ground) {
  const parts=[];
  const block=new THREE.BoxGeometry();
  const cylinder=new THREE.CylinderGeometry(.5,.5,1,16);
  const ring=new THREE.TorusGeometry(.46,.04,5,20);
  const sack=new THREE.SphereGeometry(.5,9,6);
  const color=new THREE.Color();
  let x,y,z,yaw,slopeX,slopeZ;
  function place(a,b,turn) {
    x=a; z=b; yaw=turn;
    y=ground(x,z);
    slopeX=Math.atan((ground(x+1,z)-ground(x-1,z))/2);
    slopeZ=Math.atan((ground(x,z+1)-ground(x,z-1))/2);
  }
  function put(shape,u,h,v,w,t,d,tone,roll=0,pitch=0,turn=0) {
    const g=shape.clone().scale(w,t,d).rotateZ(roll).rotateX(pitch).rotateY(turn)
      .translate(u,h,v).rotateY(yaw).rotateX(-slopeZ).rotateZ(slopeX).translate(x,y,z);
    const paint=new Float32Array(g.attributes.position.count*3);
    // Darken underframes, hubs and the bottom staves as they approach the ground.
    color.setHex(tone).multiplyScalar(.57+.39*Math.min(1,h/1.16));
    for(let i=0;i<paint.length;i+=3) color.toArray(paint,i);
    g.setAttribute('color',new THREE.BufferAttribute(paint,3));
    parts.push(g);
  }
  const plank=(...args)=>put(block,...args);
  const stem=(...args)=>put(cylinder,...args);
  function pallet() {
    for(const s of [-1,0,1]) plank(0,.035,s*.56,2.16,.19,.13,ash);
    for(let i=-5;i<=5;i++) plank(i*.2,.17,0,.18,.085,1.42,i%3?oak:sapwood);
  }
  function grain(u,h,v,lean) {
    put(sack,u,h,v,.91,.45,.51,0xd6bd8c,lean);
    for(const s of pair) plank(u+s*.38,h+s*lean*.38,v,.13,.10,.31,0xb9a277,lean);
    put(ring,u,h,v,.45,.45,.45,0x68462a,lean,0,PI/2);
  }
  function cart() {
    for(const s of pair) {
      for(const t of pair) {
        const a=s*1.07,b=t*.93;
        put(ring,a,.57,b,1.18,1.18,1.18,iron);
        put(ring,a,.57,b,1.04,1.04,1.04,oak);
        for(let i=0;i<5;i++) plank(a,.57,b,.97,.052,.06,sapwood,i*PI/5);
        stem(a,.57,b,.23,.27,.23,iron,0,PI/2);
      }
      stem(s*1.07,.58,0,.13,1.95,.13,iron,0,PI/2);
      plank(.5,.72,.49*s,4.25,.16,.16,ash);
      plank(2.98,.57,.39*s,2.81,.115,.10,oak,-.30);
      for(let i=0;i<3;i++) {
        plank(0,.99+i*.19,s*.79,3.3,.158,.079,i===2?sapwood:oak);
        plank(s*1.61,.99+i*.19,0,.09,.158,1.51,oak);
      }
      for(const a of [-1.46,0,1.46]) plank(a,1.19,s*.85,.085,.81,.06,iron);
    }
    plank(0,.845,0,3.32,.13,1.68,ash);
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) grain(i,1.13,.49*j,.06*i);
    for(let i=-1;i<=1;i++) grain(i-.31,1.49,-.18,.08*i);
  }
  function barrel(a,b,size) {
    const r=.49*size;
    stem(a,.61*size,b,r*1.83,1.22*size,r*1.83,oak);
    for(let i=0;i<16;i++){
      const ang=i*PI/8;
      for(const s of pair) plank(a+r*cos(ang),(.61+.30*s)*size,b-r*sin(ang),
        .064*size,.628*size,.19*size,i%3?oak:sapwood,.14*s,0,ang);
    }
    for(const h of [.1,.41,.84,1.12]) {
      const w=(1.125-Math.abs(.61-h)*.25)*size;
      stem(a,h*size,b,w,.075*size,w,iron);
    }
    stem(a,1.224*size,b,.825*size,.034,.825*size,sapwood);
    stem(a+.17*size,1.25*size,b,.094,.03,.094,ash);
  }
  if(site==='mill') {
    place(-30.5,-10.65,.24);
    cart();
    place(-41.8,-11,-.07);
    pallet();
    for(let i=0;i<3;i++) for(const s of pair) grain(.46*s,.41,i*.45-.45,s*.045);
    for(const s of pair) grain(.45*s,.79,0,s*.055);
    // Two worn millstones with bored hubs and radial dressing grooves.
    place(-44,-16.8,.28);
    for(const s of pair) {
      stem(0,.17,s,1.84,.41,1.84,0x958773);
      stem(0,.38,s,.36,.035,.36,iron);
      for(let i=0;i<12;i++) {
        const a=i*PI/6;
        plank(.53*cos(a),.382,s-.53*sin(a),.65,.022,.038,0x615845,0,0,a+.16);
      }
    }
  } else if(site==='freight') {
    place(-311.7,-248.7,-.16);
    for(let i=0;i<3;i++) for(const s of pair) barrel(1.17*(i-1),.59*s,1.04);
    place(-309.6,-247.4,.11);
    barrel(0,0,.78);
    // Rail cable drums chocked in pairs, a partly unspooled coil on the ground.
    place(-329,-258,-.18);
    for(const a of [-1.2,1.2]) {
      stem(a,1,0,1.56,1.25,1.56,iron,0,PI/2);
      for(let j=-6;j<=6;j++) put(ring,a,1,j*.094,1.65,1.65,1.65,0x272829);
      for(const s of pair) {
        stem(a,1,s*.67,2,.14,2,sapwood,0,PI/2);
        stem(a,1,s*.75,.58,.055,.58,ash,0,PI/2);
        stem(a,1,s*.79,.24,.033,.24,iron,0,PI/2);
        for(const t of pair) {
          plank(a+t*.43,1,s*.75,.13,1.71,.05,oak);
          plank(a+t*.51,.09,s*.68,.29,.26,.38,ash);
        }
      }
    }
    for(let j=0;j<4;j++) put(ring,2.72,.095+j*.091,1,1.24,1.24,1.24,iron,0,PI/2);
    place(-328.8,-254,.16);
    pallet();
    for(let level=0;level<3;level++) for(const side of [-1,0,1]) {
      plank(.08*level,.30+.18*level,.36*side,3.22,.178,.35,level%2?ash:oak);
    }
    for(const s of pair) plank(s*.86,.49,0,.075,.595,1.09,iron);
  } else if(site==='rental') {
    // A paddle return and hanging life jackets share a striped rain fly.
    place(-267.7,77.1,-.16);
    for(const s of pair) for(const t of pair) {
      plank(s*1.77,1.11,t*.69,.1,2.54,.1,ash);
      plank(s*1.77,.08,t*.69,.36,.22,.36,0x887f72);
    }
    for(const s of pair) {
      plank(0,2.25,.69*s,3.74,.14,.14,oak);
      for(let i=-5;i<=5;i++) plank(.36*i,2.53,.52*s,.361,.074,1.16,i%2?0x40655b:0xd2b886,0,.41*s);
    }
    plank(0,1.88,.57,3.62,.085,.095,iron);
    for(const s of pair) plank(1.77*s,2.44,0,.09,.48,.1,ash);
    for(let i=-2;i<=2;i++) {
      const a=i*.625;
      for(const s of pair) {
        plank(a+.144*s,1.51,.59,.24,.72,.24,i%2?0xc86b23:0xb14328,s*.09);
        plank(a+.164*s,1.69,.72,.16,.084,.035,0xefd88b);
      }
      for(const h of [1.18,1.36]) plank(a,h,.59,.535,.048,.26,iron);
    }
    place(-254.7,77.7,-.16);
    for(const s of pair) {
      plank(0,.78,s*.39,3.2,.10,.16,oak);
      plank(s*.86,.81,0,.16,.105,.95,sapwood);
      for(const t of pair) plank(t*1.26,.34,s*.48,.14,.96,.12,ash,0,-s*.21);
    }
    for(let i=-2;i<=2;i++) {
      const p=i*.17;
      stem(0,.90,p,.052,2.37,.052,sapwood,PI/2);
      for(const s of pair) put(sack,s*1.21,.90,p,.78,.082,.155,i%2?rust:0xc49843);
    }
  } else throw Error('Unknown workshop '+site);

  const geometry=mergeGeometries(parts);
  geometry.computeBoundingSphere();
  for(const g of [block,cylinder,ring,sack,...parts]) g.dispose();
  const paint=weatheredPaint(THREE);
  paint.vertexColors=true;
  const mesh=new THREE.Mesh(geometry,paint);
  mesh.name='Working yard · '+site;
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
