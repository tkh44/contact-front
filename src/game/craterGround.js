// Local to one renderer. Each impact replaces a small disc of coarse ground
// with its own fine triangles, without editing the global height/route tables.
import * as THREE from 'three';

const bin = (x,z) => Math.floor(x/8) + Math.floor(z/8)*1024;

// Index a bowl's faces once. Reuse this index for every soldier, wheel and
// pointer sample and retain it for unchanged impacts across replay seeks.
function faces(geo) {
  const p=geo.attributes.position.array, idx=geo.index.array;
  const cells=new Map();
  for(let i=0;i<idx.length;i+=3) {
    const a=3*idx[i], b=3*idx[i+1], c=3*idx[i+2];
    const minX=Math.floor(Math.min(p[a],p[b],p[c])), maxX=Math.floor(Math.max(p[a],p[b],p[c]));
    const minZ=Math.floor(Math.min(p[a+2],p[b+2],p[c+2])), maxZ=Math.floor(Math.max(p[a+2],p[b+2],p[c+2]));
    for(let z=minZ;z<=maxZ;z++) for(let x=minX;x<=maxX;x++) {
      const key=x+z*2048;
      let cell=cells.get(key);
      if(!cell) cells.set(key,cell=[]);
      cell.push(i);
    }
  }
  return (x,z)=>{
    const cell=cells.get(Math.floor(x)+Math.floor(z)*2048);
    if(!cell) return -Infinity;
    for(const i of cell) {
      const a=3*idx[i], b=3*idx[i+1], c=3*idx[i+2];
      const bx=p[b]-p[a], bz=p[b+2]-p[a+2], cx=p[c]-p[a], cz=p[c+2]-p[a+2];
      const dx=x-p[a], dz=z-p[a+2], det=bx*cz-bz*cx;
      const u=(dx*cz-dz*cx)/det, v=(dz*bx-dx*bz)/det;
      if(u>=-1e-6 && v>=-1e-6 && u+v<=1.000001) return p[a+1]*(1-u-v)+p[b+1]*u+p[c+1]*v;
    }
    return -Infinity;
  };
}

export function craterGround(bounds,base,isDeck) {
  const width=bounds.width*2, depth=bounds.depth*2;
  const cells=new Map();
  // A single channel, half-metre texels. A narrow distance ramp inside the
  // fully opaque rings leaves ample overlap between soil and the new bowl.
  const texture=new THREE.DataTexture(new Uint8Array(width*depth),width,depth,THREE.RedFormat);
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  function rebuild(records) {
    cells.clear();
    const data=texture.image.data;
    data.fill(0);
    for(const group of records.values()) {
      const c=group.userData;
      const {cx,cz,radius}=c;
      c.heightAt ??= faces(c.bowlGeo);
      for(let z=Math.floor((cz-radius*1.2)/8);z<=Math.floor((cz+radius*1.2)/8);z++) {
        for(let x=Math.floor((cx-radius*1.2)/8);x<=Math.floor((cx+radius*1.2)/8);x++) {
          const key=x+z*1024;
          let list=cells.get(key);
          if(!list) cells.set(key,list=[]);
          list.push(c);
        }
      }
      if(!c.excavated) continue;
      const px=(cx-bounds.minX)*2-.5, pz=(cz-bounds.minZ)*2-.5;
      const cut=radius*1.14;
      for(let z=Math.max(0,Math.floor(pz-cut-1));z<=Math.min(depth-1,pz+cut+1);z++) {
        for(let x=Math.max(0,Math.floor(px-cut-1));x<=Math.min(width-1,px+cut+1);x++) {
          const n=x+z*width;
          data[n]=Math.max(data[n],Math.min(255,128+127*(cut-Math.hypot(x-px,z-pz))));
        }
      }
    }
    texture.needsUpdate=true;
  }
  function sample(x,z) {
    const list=cells.get(bin(x,z));
    if(!list || isDeck(x,z)) return base(x,z);
    let y=-Infinity,cut=false;
    for(const c of list) {
      const d2=(x-c.cx)**2+(z-c.cz)**2, r2=c.radius**2;
      if(d2>r2*1.44) continue;
      if(c.excavated && d2<.57*.57*r2) cut=true;
      y=Math.max(y,c.heightAt(x,z));
    }
    return cut && Number.isFinite(y) ? y : Math.max(y,base(x,z));
  }
  return {texture,rebuild,sample};
}
