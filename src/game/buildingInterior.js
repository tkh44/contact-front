import * as THREE from 'three';
import { collapsedShell, ruinProfile } from './ruinKits.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A removable slice through the occupied floor. Bake the floorboards, reveals,
// doorways and furnishings into a single draw call for each opened building.
export function interior(b) {
  const parts = [];
  const box = (color,w,h,d,x,y,z,yaw=0) => {
    const geo = new THREE.BoxGeometry(w,h,d);
    geo.rotateY(yaw);
    geo.translate(x,y,z);
    const tint = new THREE.Color(color), colors = new Float32Array(3*geo.attributes.position.count);
    for (let i=0;i<colors.length;i+=3) tint.toArray(colors,i);
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(geo);
  };
  const industrial = b.kind==='silo';
  const w=b.width,d=b.depth, mortar=0x928977, plaster=industrial ? 0xb6b4a9 : 0xdbcdb0, oak=0x674b33;
  const y=.64;
  box(mortar,w,1.24,d,0,y-.67,0);
  const boards = Math.ceil(d/(industrial?1.6:.54));
  const colors = industrial ? [0x827f70,0x868377,0x888679] : [0x9f815c,0xa88b66,0x957959,0xac8d67];
  for (let i=0;i<boards;i++) {
    const z = -d/2+(i+.5)*d/boards;
    const available = w-.35;
    const cut = (.23+.53*((i*.38197)%1))*available;
    box(colors[i%colors.length],cut-.02,.06,d/boards-.025,(cut-available)/2,y-.03,z);
    box(colors[(i+1)%colors.length],available-cut-.02,.06,d/boards-.025,cut/2,y-.03,z);
  }
  // A clear front entrance, masonry sills and recessed windows in every wall.
  for (let side=0;side<4;side++) {
    const yaw=side*Math.PI/2;
    const along=side%2?d:w;
    const front=(side%2?w:d)*.5-.22;
    const count=Math.max(3,2*Math.floor(along/8)+1),pitch=(along-.8)/count;
    const wall=(color,x,width,h,v,depth=.42)=>{
      box(color,width,h,depth,Math.cos(yaw)*x+Math.sin(yaw)*front,y+v,
        -Math.sin(yaw)*x+Math.cos(yaw)*front,yaw);
    };
    for (let j=0;j<=count;j++) {
      const x=-along*.5+.4+j*pitch;
      wall(plaster,x,.84,1.58,.79);
      wall(oak,x,.9,.11,1.63,.48);
      if (j===count || (side===0 && j===(count-1)*.5)) continue;
      wall(mortar,x+pitch/2,pitch-.84,.55,.275);
      wall(0x514b3f,x+pitch/2,pitch-.74,.1,.6,.54);
    }
  }
  if (industrial) {
    for (let i=-2;i<=2;i++) {
      box(0x423a31,1.7,.12,6.2,i*2.8,y+.06,0);
      for (let j=0;j<3;j++) box(0xa38657,1.55,.85,1.72,i*2.8,y+.52,j*1.94-1.94);
    }
  } else if(b.style==='motel') {
    // Short room dividers and a contrasting strip of exterior gallery.
    const rooms=Math.round((w-1.86)/3.64), pitch=(w-1.86)/rooms;
    box(mortar,w-.89,.06,1.71,0,y+.03,d/2-1.37);
    for(let i=0;i<rooms;i++) {
      const x=-w/2+.12+(i+.5)*pitch;
      box(oak,1.63,.28,2.54,x,y+.14,-d*.18);
      box(0x8b5741,1.69,.19,2.46,x,y+.38,-d*.18);
      box(0xd8c9aa,1.41,.14,.48,x,y+.52,-d*.18-.87);
      box(plaster,.17,.83,d*.46,x+pitch/2,y+.41,-.69);
    }
  } else if(['bldg_smithy','bldg_wheel','bldg_cooper'].includes(b.id)) {
    // Work benches and bins lining a clear central shop aisle.
    for(const s of [-1,1]) {
      box(oak,1.38,.62,d*.5,s*w*.26,y+.31,0);
      box(0x8b694a,1.52,.15,d*.52,s*w*.26,y+.69,0);
      for(let j=-2;j<=2;j++)
        box(j%2?0x504f47:0x70553e,1.09,.13,.37,s*w*.26,y+.81,j*.94,s*j*.18);
    }
  } else if(b.id==='bldg_snack') {
    for(const s of [-1,1]) for(const t of [-1,1]) {
      const x=s*w*.22,z=t*d*.18;
      box(oak,.29,.56,.29,x,y+.28,z);
      box(0xb27951,1.47,.11,1.47,x,y+.62,z);
      for(const k of [-1,1]) box(0x804731,1.6,.43,.47,x,y+.21,z+k*1.05);
    }
  } else {
    // Inset rug, threshold runner and study desk stay below the soldiers.
    box(0x723b2d,w*.31,.035,d*.27,0,y+.02,0);
    box(0xa78252,w*.28,.034,d*.235,0,y+.04,0);
    box(0x783e31,w*.25,.03,d*.205,0,y+.06,0);
    // A low central divider and a desk with a folded field map.
    for (const side of [-1,1]) {
      for (let i=-3;i<=3;i++) box(0xab8a55,.12,.03,.12,side*w*.126,y+.095,d*.026*i,.785);
    }
    box(oak,.96,.72,2.08,-w*.19,y+.36,0);
    box(0xc3a375,1.04,.09,2.16,-w*.19,y+.76,0);
    box(0xd3cfac,.55,.04,.75,-w*.19,y+.83,.13,.35);
    for (const sign of [-1,1]) {
      box(plaster,.26,1.18,d*.19,w*.17,y+.59,d*.16*sign);
      box(oak,.3,.11,d*.2,w*.17,y+1.23,d*.16*sign);
    }
  }
  const room=bake(parts,b.name+' • open firing floor');
  if(b.id==='town_inn_center') room.rotation.y=Math.PI;
  return room;
}

function bake(parts,name) {
  const geometry=mergeGeometries(parts);
  for (const g of parts) g.dispose();
  const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94}));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.userData.privateModel=true;
  mesh.name=name;
  return mesh;
}

// Scorched remnants survive after roofs close. A standing, damaged house
// keeps its room. A collapse leaves only low cover and a traversable floor.
export function masonryDebris(b, collapsed) {
  const parts=[];
  let seed = (Math.abs(b.x*397+b.z*11)+977)>>>0;
  const random = ()=> (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const stone=[0x938377,0x4e4740,0x726658,0xad967c,0x8e5942,0x634739,0xaa795a];
  function piece(tint,x,y,z,w,h,d,roll=0,yaw=0,tilt=0) {
    const g = new THREE.BoxGeometry(w,h,d);
    g.rotateX(tilt); g.rotateZ(roll); g.rotateY(yaw); g.translate(x,y,z);
    const color = new THREE.Color(tint);
    const cs = new Float32Array(g.attributes.position.count*3);
    const positions=g.attributes.position;
    for (let i=0;i<positions.count;i++) {
      const level=positions.getY(i);
      const shade=Math.min(1,.52+Math.max(0,level)*.53);
      cs[i*3]=color.r*shade;
      cs[i*3+1]=color.g*shade;
      cs[i*3+2]=color.b*shade;
    }
    g.setAttribute('color',new THREE.BufferAttribute(cs,3));
    parts.push(g);
  }
  const w=b.width,d=b.depth;
  if (collapsed && ruinProfile(b)) {
    collapsedShell(b,piece,random);
    return bake(parts,b.name+' • '+ruinProfile(b)+' remnants');
  }
  if (collapsed) {
    piece(0x564941,0,-.17,0,w,.52,d);
    for (const side of [-1,1]) {
      for (let i=0;i<10;i++) {
        const height=.15+1.55*random()**2;
        piece(stone[i%7],w*(i-4.5)*.1,height/2,side*(d*.5-.25),w*.099,height,.45);
      }
    }
  }
  for (let i=0;i<(collapsed?115:29);i++) {
    const x=(random()-.5)*w, z=(random()-.5)*d;
    const h=collapsed ? .25+.75*random() : .12+random()*.24;
    const y=collapsed ? h*.35 : .64+h*.3;
    piece(stone[i%7],x,y,z,h*1.68,h*.6,h*1.2,random()-.5,random()*Math.PI,random()-.5);
  }
  for (let i=0;i<(collapsed?9:3);i++) {
    piece(i%2 ? 0x49382c:0x413a33,(random()-.5)*w*.7,collapsed?.72:.84,(random()-.5)*d*.7,
      w*(.15+.17*random()),.25,.31,random()*.19,random()*Math.PI);
  }
  return bake(parts,b.name+' • broken masonry');
}
