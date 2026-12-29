import * as THREE from 'three';
import { plotSeed } from './architecture.js';

// Cut two ragged panels from the original roof in building coordinates.
// This runs once at collapse. The panels share the rubble batch and tint
// shader so there's no clone of the standing house in the shadow pass.
export function salvageRoof(b, shell, bed, contact, face) {
  if (!shell || !['house','lodge','apartment','silo'].includes(b.kind)) return 0;
  shell.updateWorldMatrix(true,true);
  const inverse=shell.parent ? shell.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
  const W=b.width/2,D=b.depth/2,flip=plotSeed(b)%2?1:-1;
  const panels=[{x:-W*.45,z:D*.38*flip,s:.22},{x:W*.33,z:-D*.43*flip,s:-.33}];
  for (const p of panels) {
    p.y=bed(p.x,p.z);
    p.r=Math.min(W*.3,2.7);
    p.d=Math.min(D*.31,2.35);
  }
  const a=new THREE.Vector3(), edge=new THREE.Vector3(), normal=new THREE.Vector3();
  const color=new THREE.Color();
  let count=0;
  function clip(poly,distance) {
    if (!poly.length) return poly;
    const out=[];
    let last=poly.at(-1),prev=distance(last);
    for (const v of poly) {
      const cur=distance(v);
      if ((prev<0)!==(cur<0)) out.push(last.clone().lerp(v,prev/(prev-cur)));
      if (cur>=0) out.push(v);
      last=v;
      prev=cur;
    }
    return out;
  }
  shell.traverse(mesh=>{
    if (!mesh.isMesh || mesh.isInstancedMesh || count>=1100) return;
    const matrix=new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
    const {index,attributes:{position,color:tint}}=mesh.geometry;
    const vertex=i=>a.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(matrix).clone();
    for (let j=0;j<(index?.count??position.count) && count<1100;j+=3) {
      const v=vertex(j),w=vertex(j+1),u=vertex(j+2);
      if (Math.min(v.y,w.y,u.y)<b.height*.52) continue;
      normal.subVectors(w,v).cross(edge.subVectors(u,v)).normalize();
      if (normal.y<.45) continue;
      if (tint) color.fromBufferAttribute(tint,index?index.getX(j):j);
      else color.copy(mesh.material.color??new THREE.Color(0x716455));
      const shade=color.multiplyScalar(.29).getHex();
      for (const p of panels) {
        let poly=clip([v.clone(),w.clone(),u.clone()],q=>p.r+q.x-p.x+.19*(q.z-p.z));
        poly=clip(poly,q=>p.r-q.x+p.x+.14*(q.z-p.z));
        poly=clip(poly,q=>p.d+q.z-p.z);
        poly=clip(poly,q=>p.d-q.z+p.z+.21*(q.x-p.x));
        if(poly.length<3) continue;
        for(const q of poly) {
          const x=q.x-p.x,z=q.z-p.z;
          q.x=p.x+x*.91-p.s*z;
          q.z=p.z+z*.91+p.s*x;
          // One edge bites into the heap while the torn edge rides above it.
          q.y=.52*p.y+.48*bed(q.x,q.z)+.14+.24*(q.y-b.height*.8)+p.s*x*.67-.11*Math.abs(z);
        }
        for(let k=2;k<poly.length;k++) {
          face(shade,poly[0],poly[k-1],poly[k]);
          count++;
        }
      }
    }
  });
  if(count) for(const p of panels) contact(p.x,p.z,p.r,.46);
  return count;
}
