// Shared linear paint modulation for the small batched equipment meshes. A
// seamless tile keeps cast metal, canvas and rubber from reading as solid
// plastic, without a separate shader, draw or texture for each moving part.
import * as THREE from 'three';

let patina;
function paintTile() {
  if (patina) return patina;
  const n=256, pixels=new Uint8Array(n*n*4);
  let seed=317;
  function rand() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const noise=Float32Array.from({length:n*n},rand);
  const at=(i,j)=>noise[(i&255)+((j&255)<<8)];
  for (let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=(y*n+x)*4;
    let grime=0;
    for (const k of [2,8,32]) {
      const a=x%k/k, b=y%k/k;
      const X=x-x%k, Y=y-y%k;
      const top=(1-a)*at(X,Y)+a*at(X+k,Y);
      const bot=(1-a)*at(X,Y+k)+a*at(X+k,Y+k);
      grime+=top*(1-b)+bot*b;
    }
    const dust=Math.max(0,1.5-grime);
    const brightness=144+grime*34+rand()*38-(rand()<.043 ? 74 : 0);
    pixels[i]=Math.min(255,brightness+11*dust);
    pixels[i+1]=Math.min(255,brightness);
    pixels[i+2]=Math.min(255,brightness-18*dust);
    pixels[i+3]=255;
  }
  for (let i=0;i<164;i++) {
    const x=rand()*n, y=rand()*n, angle=rand()*Math.PI, len=2+rand()*14;
    const tint=rand()<.64?96:251;
    for (let t=0;t<len;t++) {
      if (rand()<.2) continue;
      const j=(((x+Math.sin(angle)*t)&255)+(((y+Math.cos(angle)*t)&255)<<8))*4;
      pixels[j]=pixels[j+1]=pixels[j+2]=tint;
    }
  }
  patina=new THREE.DataTexture(pixels,n,n);
  patina.name='Mottled field paint';
  patina.wrapS=patina.wrapT=THREE.RepeatWrapping;
  patina.magFilter=THREE.LinearFilter;
  patina.minFilter=THREE.LinearMipmapLinearFilter;
  patina.generateMipmaps=patina.needsUpdate=true;
  return patina;
}

// Both input batch builders emit non-indexed triangles. Select a plane
// once per face so there are no giant smeared UVs along a curved seam.
export function finishEquipment(mesh, repeats=1.15) {
  const {position:p,normal:n,color:c}=mesh.geometry.attributes;
  const uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i+=3) {
    const nx=Math.abs(n.getX(i)+n.getX(i+1)+n.getX(i+2));
    const ny=Math.abs(n.getY(i)+n.getY(i+1)+n.getY(i+2));
    const nz=Math.abs(n.getZ(i)+n.getZ(i+1)+n.getZ(i+2));
    for(let j=i;j<i+3;j++) {
      uv[j*2]=repeats*(nx>ny && nx>nz ? p.getZ(j) : p.getX(j));
      uv[j*2+1]=repeats*(ny>nx && ny>nz ? p.getZ(j) : p.getY(j));
      const light=1.03+.125*n.getY(j);
      c.setXYZ(j,c.getX(j)*light,c.getY(j)*light,c.getZ(j)*light);
    }
  }
  mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  mesh.material.map=paintTile();
  mesh.material.roughness=.83;
  return mesh;
}

export function disposeEquipmentFinish() {
  patina?.dispose();
  patina=null;
}
