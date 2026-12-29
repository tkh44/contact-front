// The normal landscape uses 4 m triangles. Subdivide only under earthworks,
// sewing the boundary to the original grid with a ring of transition fans.
// The terrain stays one indexed draw, with the same lighting, fog and picking.
import * as THREE from 'three';
import { EARTHWORKS, nearEarthwork, earthworkPoint, traverse } from './earthworks.js';
import { getGroundElevationAt as ground } from './mapData.js';

// The terrain shader uses world coordinates. Build only positions and indices,
// with the original coarse grid first for the map surround and the original
// triangle order for the renderer's row-based draw range.
export function earthworkGrid({width,depth}, refineCell) {
  const cell=4, steps=6;
  const nx=width/cell, nz=depth/cell;
  const x0=-width/2, z0=-depth/2;
  const fine=new Uint8Array(nx*nz);
  for(let j=0;j<nz;j++) for(let i=0;i<nx;i++) {
    const x=x0+(i+.5)*cell, z=z0+(j+.5)*cell;
    fine[i+j*nx]=nearEarthwork(x,z,2.9) || refineCell?.(x,z) ? 1 : 0;
  }

  // Count indices exactly. Allow for all fine edges in the vertex budget,
  // then trim away shared points once neighbouring cells have been joined.
  let vertices=(nx+1)*(nz+1), count=0;
  for(let k=0;k<fine.length;k++) {
    if(fine[k]) {
      vertices+=(steps+1)**2-4;
      count+=6*steps*steps;
    } else {
      const edges=(fine[k-1]||0)+(fine[k+nx]||0)+(fine[k+1]||0)+(fine[k-nx]||0);
      if(edges) vertices+=1+edges*(steps-1);
      count+=edges ? 3*(4+edges*(steps-1)) : 6;
    }
  }
  const positions=new Float32Array(vertices*3);
  const indices=new Uint32Array(count);
  let p=0,q=0;
  for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
    positions[p++]=x0+i*cell;
    positions[p++]=0; // The elevation pass grades every vertex.
    positions[p++]=z0+j*cell;
  }

  // A strip shares vertices with the previous strip only along its top edge.
  // Retain those IDs and reuse the other six rows rather than indexing the
  // entire battlefield. Zero marks an unused slot (base corners already exist).
  const stride=nx*steps+1;
  const strip=new Uint32Array(stride*(steps+1));
  let row=0;
  function point(x,z) {
    if(x%steps===0 && z%steps===0) return (x+z*(nx+1))/steps;
    const key=x+(z-row)*stride;
    if(strip[key]) return strip[key];
    const id=p/3;
    positions[p++]=x0+x*cell/steps;
    positions[p++]=0;
    positions[p++]=z0+z*cell/steps;
    strip[key]=id;
    return id;
  }
  function quad(a,b,c,d) {
    indices[q++]=a; indices[q++]=b; indices[q++]=d;
    indices[q++]=b; indices[q++]=c; indices[q++]=d;
  }
  function edge(center,u,v,dx,dz,detail) {
    const step=detail ? 1 : steps;
    for(let n=0;n<steps;n+=step) {
      indices[q++]=center;
      indices[q++]=point(u+n*dx,v+n*dz);
      indices[q++]=point(u+(n+step)*dx,v+(n+step)*dz);
    }
  }
  for(let j=0;j<nz;j++) {
    row=j*steps;
    if(j) {
      strip.copyWithin(0,steps*stride);
      strip.fill(0,stride);
    }
    for(let i=0;i<nx;i++) {
      const k=i+j*nx,x=i*steps,z=row;
      if(fine[k]) {
        for(let u=x;u<x+steps;u++) for(let v=z;v<z+steps;v++) {
          quad(point(u,v),point(u,v+1),point(u+1,v+1),point(u+1,v));
        }
      } else if(fine[k-1] || fine[k+nx] || fine[k+1] || fine[k-nx]) {
        const center=point(x+steps/2,z+steps/2);
        edge(center,x,z,0,1,fine[k-1]);
        edge(center,x,z+steps,1,0,fine[k+nx]);
        edge(center,x+steps,z+steps,0,-1,fine[k+1]);
        edge(center,x+steps,z,-1,0,fine[k-nx]);
      } else {
        const a=i+j*(nx+1),b=a+nx+1;
        quad(a,b,b+1,a+1);
      }
    }
  }
  if(q!==count || p>positions.length) throw new Error('Earthwork grid size mismatch');
  const geo=new THREE.BufferGeometry();
  geo.parameters={width,height:depth,widthSegments:nx,heightSegments:nz};
  geo.setIndex(new THREE.BufferAttribute(p/3>65535 ? indices : new Uint16Array(indices),1));
  geo.setAttribute('position',new THREE.BufferAttribute(positions.slice(0,p),3));
  return geo;
}

// A small tile for each material keeps the end grain and hessian visible at
// close zoom without a network fetch. In the distance mipmaps average the weave.
function surface(type,rand) {
  const wood=type==='trench-timber';
  const mat=new THREE.MeshStandardMaterial({roughness:.95});
  if (type==='blast-spoil') return mat;
  const n=128, bytes=new Uint8Array(4*n*n);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=4*(y*n+x);
    const u=x/n*Math.PI*2,v=y/n*Math.PI*2;
    const grain=v+.28*Math.sin(u)+.063*Math.sin(3*u+v);
    const knot=Math.hypot((x-48)*.48,y-62+Math.cos(2*u));
    const line=wood ? .71+.14*Math.cos(grain*13)+.06*Math.cos(grain*26)
      -.29*Math.max(0,1-knot/13)*(.75+.5*Math.cos(knot*2)) :
      .77+.094*Math.cos(u*32)+.11*Math.cos(v*45+Math.cos(u*16)*Math.PI);
    const tone=Math.min(255,Math.max(0,(line+.31*(rand()-.5))*255));
    bytes.set([tone,tone,tone,255],i);
  }
  const map=new THREE.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  mat.map=map;
  mat.addEventListener('dispose',()=>map.dispose());
  return mat;
}

// Three shared geometries for the whole battlefield. Low, irregular sandbag
// courses leave gaps for the gunner, with old timber facing and duckboards
// below the lip. The remaining geometry is scattered blast debris.
export function dressEarthworks(group) {
  let seed=0x3512a;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const choose=colors=>colors[Math.floor(rand()*colors.length)];
  const wood=[0x68503b,0x554230,0x624e39,0x7a6246,0x594634];
  const rock=[0x503b2c,0x70583f,0x856954,0x554639,0x453c30,0x806247];
  const sack=[0x8b805d,0x9d906c,0x887855,0x716a51,0xada17b];
  const timber=[], rubble=[], sandbags=[];
  const part=(batch,p,color,w,h,d,y,yaw,pitch=0,roll=0)=>{
    batch.push({x:p.x,y,z:p.z,color,w,h,d,yaw,pitch,roll});
  };
  for (const w of EARTHWORKS) {
    if (w.kind==='ditch') {
      // Gravel in the wash and clumps of dry rushes on the damp banks.
      // Reuse the spoil and timber batches. No extra scene nodes per plant.
      for (let i=0;i<8*w.rx;i++) {
        const u=(rand()-.5)*2*(w.rx-1), side=rand()<.5?-1:1;
        const p=earthworkPoint(w,u,traverse(w,u)+side*rand()*.94);
        const size=.05+rand()**2*.29;
        part(rubble,p,choose([0x433e32,0x555045,0x3d4139,0x6b624a]),
          size*1.56,size*.63,size,ground(p.x,p.z)+.015,rand()*3);
        if (i%3) continue;
        const bank=traverse(w,u)+side*(1.26+.58*rand());
        for(let j=0;j<6;j++) {
          const q=earthworkPoint(w,u+rand()*.42,bank+rand()*.2);
          const h=.21+rand()*.49;
          part(timber,q,choose([0x97804a,0x726c32,0xb59e61,0x807342]),
            .052,h,.045,ground(q.x,q.z)+h*.34,rand()*3,(rand()-.5)*1.1);
        }
      }
      continue;
    }
    const cut=w.kind==='trench';
    if (cut) {
      const half=w.rx-1.8;
      const at=(u,v)=>earthworkPoint(w,u,traverse(w,u)+v);
      const deck=u=>{
        const p=at(u,0);
        return ground(p.x,p.z);
      };
      // Interrupted runs of crosspieces, set into the bottom of the cut.
      for(let u=-half;u<=half;u+=.376) {
        if (rand()<.12) continue;
        part(timber,at(u,(rand()-.5)*.16),choose(wood),.339,.115,1.22+rand()*.34,
          deck(u)+.026,-w.yaw+rand()*.11-.055,(rand()-.5)*.065);
      }
      for(const side of [-1,1]) {
        const n=Math.ceil(half*1.13), pitch=2*half/n;
        for(let i=0;i<=n;i++) {
          const u=-half+i*pitch;
          const y=deck(u);
          part(timber,at(u,side*1.14),0x4e3c2e,.174,1.18+rand()*.16,.194,
            y+.48,-w.yaw,side*.11,(rand()-.5)*.12);
          if (i===n) break;
          const bend=traverse(w,u+pitch)-traverse(w,u);
          const mid=u+pitch*.5;
          const yaw=-w.yaw-Math.atan2(bend,pitch);
          const endY=deck(u+pitch);
          const run=Math.hypot(pitch,bend);
          // Lining boards follow the bends and the uneven ground.
          for(let row=0;row<4;row++) {
            if (row===3 && rand()<.24) continue;
            const v=side*(1.22+row*.117)+traverse(w,u)+bend*.5;
            part(timber,earthworkPoint(w,mid,v),choose(wood),run+.085,.234,.11,
              (y+endY)*.5+.135+row*.235,yaw,side*.35,Math.atan2(endY-y,run));
          }
          if (i%4===1 || (side===1 && rand()<.5)) continue;
          const count=rand()>.42?3:2;
          for(let j=0;j<count;j++) {
            const q=at(u+pitch*(j===2?.5:j*.5+.25),side*(2.46+rand()*.12));
            part(sandbags,q,choose(sack),.57*run,.278,.58,ground(q.x,q.z)+.063+(j===2?.205:0),
              yaw+rand()*.22-.11,(rand()-.5)*.21,(rand()-.5)*.13);
          }
        }
      }
    }
    const count=cut?55:Math.round(w.rx*8);
    for(let i=0;i<count;i++) {
      const a=rand()*Math.PI*2, radius=1.1+rand()**1.7*.76;
      const u=(rand()-.5)*w.rx*2;
      const p=cut ? earthworkPoint(w,u,traverse(w,u)+(rand()<.5?1:-1)*(2.12+rand()*1.92))
        : earthworkPoint(w,Math.cos(a)*w.rx*radius,Math.sin(a)*w.rz*radius);
      const s=.09+rand()**1.64*(cut?.27:.48);
      const y=ground(p.x,p.z);
      part(rubble,p,choose(rock),s*1.57,s*.85,s,y+s*.047,a,rand()*.53,rand()*.6);
      if (!cut && i%13===0) {
        part(timber,p,choose(wood),s*2.9,.078,.131,y+.032,a*.83,rand()*.55,rand()*.31);
      }
    }
  }
  // Pinch the end of each sack and give the upper course a slumped profile.
  const bag=new THREE.SphereGeometry(.5,8,6);
  const pos=bag.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const round=t=>Math.sign(t)*Math.pow(Math.abs(t)*2,.63)*.5;
    const seam=Math.abs(y)<.01?1.045:1;
    pos.setXYZ(i,round(x)*seam,round(y)*(1-.92*x*x)+.18*x*x,round(z)*seam);
  }
  bag.computeVertexNormals();
  const transform=new THREE.Object3D(), tint=new THREE.Color();
  for(const [name,items,shape] of [
    ['trench-timber',timber,new THREE.BoxGeometry()],
    ['trench-sandbags',sandbags,bag],
    ['blast-spoil',rubble,new THREE.IcosahedronGeometry(.5,0)]
  ]) {
    const mesh=new THREE.InstancedMesh(shape,surface(name,rand),items.length);
    mesh.name=name;
    items.forEach((v,i)=>{
      transform.position.set(v.x,v.y,v.z);
      transform.rotation.set(v.pitch,v.yaw,v.roll,'YXZ');
      transform.scale.set(v.w,v.h,v.d);
      transform.updateMatrix();
      mesh.setMatrixAt(i,transform.matrix);
      mesh.setColorAt(i,tint.setHex(v.color));
    });
    mesh.castShadow=items!==rubble;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}
