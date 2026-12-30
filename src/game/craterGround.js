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
  function near(x,z,margin) {
    for(let j=Math.floor((z-margin)/8);j<=Math.floor((z+margin)/8);j++) {
      for(let i=Math.floor((x-margin)/8);i<=Math.floor((x+margin)/8);i++) {
        const list=cells.get(i+j*1024);
        if(!list) continue;
        for(const c of list) if((x-c.cx)**2+(z-c.cz)**2<(1.2*c.radius+margin)**2) return true;
      }
    }
    return false;
  }
  return {texture,rebuild,sample,near};
}

// Both infantry annuli share two rings of twelve height samples per member.
// Keep depth testing on so a ring behind a wall stays hidden. Each pair of
// adjacent samples spans two of the 24 angular segments of RingGeometry.
export function installRingHeights(inner,outer,capacity) {
  const data=new THREE.InstancedInterleavedBuffer(new Float32Array(capacity*24),24);
  data.setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<6;i++) {
    const attr=new THREE.InterleavedBufferAttribute(data,4,i*4);
    for(const mesh of [inner,outer]) mesh.geometry.setAttribute('soil'+i,attr);
  }
  return data;
}

export const ringHeightShader = `
  attribute vec4 soil0,soil1,soil2,soil3,soil4,soil5;
  float ringHeight(float radius) {
    vec4 heights[6] = vec4[6](soil0,soil1,soil2,soil3,soil4,soil5);
    int segment = gl_VertexID % 25;
    int a = segment / 2 % 12;
    int b = (a+1) % 12;
    vec2 first = vec2(heights[a/4][a%4],heights[a/4+3][a%4]);
    vec2 nextHeight = vec2(heights[b/4][b%4],heights[b/4+3][b%4]);
    vec2 radial = mix(first,nextHeight,float(segment%2)*0.5);
    return mix(radial.x,radial.y,(radius-0.58)/0.565);
  }
`;

const directions=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),-Math.sin(i*Math.PI/6)]);
export function fitRing(ground,data,index,root,matrix) {
  const m=matrix.elements, start=index*24;
  const x=root.x+m[12], z=root.z+m[14];
  const reach=1.145*Math.sqrt(Math.max(m[0]*m[0]+m[2]*m[2],m[8]*m[8]+m[10]*m[10]));
  if(!ground.near(x,z,reach)) return false;
  // One moving squad member invalidates the whole formation buffer.
  // Reuse the other members' samples only if every input still matches.
  // The ground texture version advances on impact, eviction and replay seeks.
  const records=data.fits??=[];
  const fit=records[index]??={heights:new Float32Array(24)};
  const version=ground.texture.version;
  if(fit.ground===ground && fit.version===version && fit.x===x && fit.z===z &&
     fit.y===root.y && fit.lift===m[13] && fit.scale===m[5] &&
     fit.a===m[0] && fit.b===m[2] && fit.c===m[8] && fit.d===m[10]) {
    data.array.set(fit.heights,start);
    return true;
  }
  fit.ground=ground;
  fit.version=version;
  fit.x=x; fit.z=z; fit.y=root.y; fit.lift=m[13]; fit.scale=m[5];
  fit.a=m[0]; fit.b=m[2]; fit.c=m[8]; fit.d=m[10];
  for(let i=0;i<12;i++) {
    const [cos,sin]=directions[i];
    const dx=m[0]*cos+m[8]*sin, dz=m[2]*cos+m[10]*sin;
    // Heights are local to the marker. The active soldier's visual scale
    // cancels in Y so hovering the unit cannot move the rim off the soil.
    for(let j=0;j<2;j++) {
      const radius=j ? 1.145 : .58;
      const y=ground.sample(x+dx*radius,z+dz*radius);
      fit.heights[i+j*12]=(y-root.y-m[13]+.09)/m[5];
    }
  }
  data.array.set(fit.heights,start);
  return true;
}
