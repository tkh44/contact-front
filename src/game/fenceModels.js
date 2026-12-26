import * as THREE from 'three';
import { getGroundElevationAt as ground } from './mapData.js';
import { clearPlantingSite } from './hedges.js';
import { BAY,fenceRuns } from './paddocks.js';

// One dynamic instance batch. Each rail rotates into the verge, splinters
// at the centre and stays on the ground. Seeking backwards restores it.
export function buildPaddocks(group,rand) {
  const pieces=[];
  for (const {x,start,count,base,sign} of fenceRuns) for (let i=0;i<count;i++) {
    const z=sign*(start+i*BAY);
    if (rand()<.13 || !clearPlantingSite(x,z,1)) continue;
    const id=base+i;
    const lean=(rand()-.5)*.16;
    const tilt=.38*Math.sin(id*4.76);
    pieces.push({x,z,id,lean,h:.52,post:true,tilt,color:0x634e39});
    if (i===count-1) continue;
    for (const h of [.43,.88]) {
      if (rand()<=.16) continue;
      const sag=rand()<.1?-.21:.01;
      for (const half of [0,1]) {
        const spread=Math.sin(3*id+h+half*2.1);
        pieces.push({x:x+.1,z:z+sign*BAY*(.25+.5*half),id,lean:sag,
          h:h+(half-.5)*BAY*-.5*sign*sag,tilt:spread*.78,color:0x958165});
      }
    }
  }
  if (!pieces.length) return;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({roughness:.94}),pieces.length);
  mesh.name='Paddock rails';
  mesh.castShadow=mesh.receiveShadow=true;
  const dummy=new THREE.Object3D();
  pieces.forEach((p,i)=>mesh.setColorAt(i,new THREE.Color(p.color)));
  group.add(mesh);
  function sync(damage,tick) {
    let changed=false;
    pieces.forEach((p,i)=>{
      const hit=damage?.[p.id];
      const t=hit==null ? 0 : Math.min(1,Math.max(0,(tick-hit)/10));
      if (t===p.progress) return;
      p.progress=t;
      const f=t*(2-t),x=p.x+f*p.tilt,z=p.z+f*Math.cos(i)*.44;
      const y=ground(x,z)+(1-f)*p.h+f*(p.post?.083:.057);
      dummy.position.set(x,y,z);
      dummy.rotation.set((1-f)*p.lean+f*(p.post?1.52:.04),p.tilt*f,0,'YXZ');
      dummy.scale.set(p.post?.17:.076,p.post?1.22:.16,p.post?.16:BAY*.5);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      changed=true;
    });
    if (changed) mesh.instanceMatrix.needsUpdate=true;
  }
  sync(null,0);
  return sync;
}
