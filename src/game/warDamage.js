import * as THREE from 'three';
import { getGroundElevationAt as ground } from './mapData.js';

// All of these batches already store world-space transforms. Only keep old
// matrices for objects actually hit. One lookup per new impact, no per-tick
// traversal of forests, and no new meshes or materials during combat.
const cell = 12;
const key = (x,z)=>x*256+z;
const dummy=new THREE.Object3D();
const axis=new THREE.Vector3();
const tilt=new THREE.Quaternion();
const color=new THREE.Color();
const names={
  'Field drums':'drum',
  'laurel-gate-split-rail-fences':'rail',
  'laurel-gate-retaining-walls':'stone'
};

function indexScenery(view) {
  const cells=new Map(),shelters=new Map();
  function insert(obj) {
    const k=key(Math.floor(obj.x/cell),Math.floor(obj.z/cell));
    if (!cells.has(k)) cells.set(k,[]);
    cells.get(k).push(obj);
  }
  function index(mesh) {
    if (!mesh.isInstancedMesh) return;
    for (const {index,shelter} of mesh.userData.shelterParts || []) {
      if (!shelters.has(shelter)) {
        const tent={kind:'tent',x:shelter[0],z:shelter[1],members:[],i:0};
        shelters.set(shelter,tent);
        insert(tent);
      }
      shelters.get(shelter).members.push({mesh,index});
    }
    const crown=mesh.userData.crownId && mesh.parent.children.find(m=>m.id===mesh.userData.crownId);
    const kind=crown ? 'tree' : names[mesh.name];
    if (!kind) return;
    const data=mesh.instanceMatrix.array;
    for (let i=0;i<mesh.count;i+=kind==='drum'?4:1) {
      const x=data[16*i+12],z=data[16*i+14];
      insert({kind,mesh,i,x,z,crown});
    }
  }
  view.worldGroup.traverse(index);
  view.forestsGroup.traverse(index);
  return {cells,affected:[],moving:[],cursor:0};
}

function part(mesh,i) {
  const base=new THREE.Matrix4();
  mesh.getMatrixAt(i,base);
  const tint=mesh.instanceColor && new THREE.Color();
  if (tint) mesh.getColorAt(i,tint);
  return {mesh,i,base,tint};
}

function mark(view,obj,hit) {
  const {mesh,crown,i,x,z,kind}=obj;
  const parts=obj.members ? obj.members.map(m=>part(m.mesh,m.index)) : [part(mesh,i)];
  if (kind==='drum') for (let j=1;j<4;j++) parts.push(part(mesh,i+j));
  if (crown) parts.push(part(crown,i));
  const angle=Math.atan2(z-hit.z,x-hit.x)+.42*Math.sin(i*3.3+x);
  const drift=kind==='tree'?0:kind==='stone'?.41:.95;
  const dx=Math.cos(angle),dz=Math.sin(angle);
  const floor=ground(x+dx*drift,z+dz*drift);
  const change={obj,parts,dx,dz,drift,floor,tick:hit.tick};
  if (crown) {
    const attr=view._treeImpostors?._geometry?.getAttribute('aScaleSpec');
    const index=crown.userData.impostorStart+i;
    if (attr && Number.isInteger(index)) change.billboard={attr,index,w:attr.getX(index),h:attr.getY(index)};
  }
  obj.broken=true;
  return change;
}

function transform(change,t,reset=false) {
  const {obj,parts,dx,dz,drift,floor,billboard}=change;
  const {kind,x,z}=obj;
  const f=t*t*(3-2*t);
  const jitter=Math.sin(obj.i*2.17+x);
  if (billboard) {
    billboard.attr.setXY(billboard.index,billboard.w*(1-f),billboard.h*(1-f));
    billboard.attr.needsUpdate=true;
  }
  for (const {mesh,i,base,tint} of parts) {
    if (reset) mesh.setMatrixAt(i,base);
    else {
      base.decompose(dummy.position,dummy.quaternion,dummy.scale);
      const p=dummy.position,s=dummy.scale;
      if (kind==='tree') {
        // Blow the crown down into a charred, broken trunk. Keep the root
        // planted and leave enough branch mass to read as woodland cover.
        axis.set(dz,0,-dx);
        dummy.quaternion.premultiply(tilt.setFromAxisAngle(axis,f*(1.29+.12*jitter)));
        s.y*=1-.48*f;
        if (mesh===obj.crown) { s.x*=1-.63*f; s.z*=1-.63*f; }
      } else if (kind==='tent') {
        const pole=s.y>1.5, cloth=s.x>5;
        const roll=cloth ? Math.cos((p.z-z)*2.1) : Math.sin(i*2.4);
        // Adjacent canvas strips stay joined as the posts buckle.
        p.x+=f*(dx+(cloth?.06:.31)*roll);
        p.z+=f*(dz+(cloth?(z-p.z)*.23:.39*roll));
        if (pole) dummy.rotateZ(f*Math.PI*.5);
        dummy.rotateY((cloth?.035:.25)*f*roll);
        dummy.rotateX(.13*f*roll);
        const y=ground(p.x,p.z)+(pole?.086:.22+.09*roll);
        p.y+=(y-p.y)*f;
      } else if (kind==='drum') {
        // Body and three hoops roll as one rigid piece.
        const angle=f*Math.PI/2;
        const offset=p.y-ground(x,z)-.43;
        axis.set(dz,0,-dx);
        dummy.quaternion.setFromAxisAngle(axis,angle);
        const run=drift*f+offset*Math.sin(angle);
        p.set(x+dx*run,ground(x+dx*run,z+dz*run)+.43-.12*f+offset*Math.cos(angle),z+dz*run);
      } else {
        const stone=kind==='stone';
        p.x+=dx*drift*f;
        p.z+=dz*drift*f;
        dummy.rotateY(jitter*f*(stone?.42:.82));
        if (stone) {
          s.y*=1-f*(.51+.24*jitter);
          s.x*=1-.18*f;
          dummy.rotateX(f*jitter*.68);
          p.y+=(floor+s.y*.41-p.y)*f;
        } else {
          if(s.y>.5) dummy.rotateZ(f*Math.PI*.49);
          p.y+=(floor+.085+.03*jitter-p.y)*f;
        }
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
    if (tint) {
      mesh.setColorAt(i,color.copy(tint).multiplyScalar(1-f*.57));
      mesh.instanceColor.needsUpdate=true;
    }
  }
}

export function syncWarDamage(view,state,reset=false) {
  const hits=state.sceneryHits;
  if (!hits?.length && !view._warDamage) return;
  const d=view._warDamage??=indexScenery(view);
  let changed=false;
  if (reset || d.side!==view.playerFaction || d.cursor>(hits?.length||0)) {
    for (const mark of d.affected) {
      transform(mark,0,true);
      mark.obj.broken=false;
    }
    changed=!!d.affected.length;
    d.cursor=d.moving.length=d.affected.length=0;
    d.side=view.playerFaction;
  }
  while (d.cursor<hits?.length) {
    const hit=hits[d.cursor++];
    if (!(hit.mask&(d.side==='severia'?2:1))) continue;
    const {x,z,radius}=hit;
    for (let a=Math.floor((x-radius)/cell);a<=Math.floor((x+radius)/cell);a++) {
      for (let b=Math.floor((z-radius)/cell);b<=Math.floor((z+radius)/cell);b++) {
        const batch=d.cells.get(key(a,b));
        if (!batch) continue;
        for (const obj of batch) {
          if (obj.broken || (obj.x-x)**2+(obj.z-z)**2>radius*radius) continue;
          const record=mark(view,obj,hit);
          d.affected.push(record);
          d.moving.push(record);
        }
      }
    }
  }
  for (let i=d.moving.length-1;i>=0;i--) {
    const m=d.moving[i];
    const t=Math.min(1,Math.max(0,(state.tick-m.tick)/(m.obj.kind==='tree'?17:10)));
    transform(m,t);
    changed=true;
    if (t>=1) d.moving.splice(i,1);
  }
  if (changed) {
    if (!d.moving.length || state.tick%8===0) view._shadowCache?.invalidate?.();
    view._redraw=true;
  }
}
