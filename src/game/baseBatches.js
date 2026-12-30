import * as THREE from 'three';
import { installRingHeights } from './craterGround.js';

const parts=['contactShadow','outerSelRing','selRing'];

// Every base belongs to a translation-only unit root. The local instance
// matrices still own yaw, pitch, prone scaling, vehicle tilt and crater fit.
// Keep selected/hovered sources separate to preserve their exact paint.
export class BaseBatches {
  constructor(group) {
    this.group=group;
    this.draws=new Map();
    this.hidden=[];
  }

  make(source,capacity) {
    const geometry=source.geometry.clone();
    if (geometry.attributes.soil0) {
      // The terrain attributes share one interleaved buffer. Cloning only a
      // squad's original capacity would read past the end on the next squad.
      installRingHeights({geometry},{geometry},capacity);
    }
    const material=source.material.clone();
    material.onBeforeCompile=source.material.onBeforeCompile;
    const mesh=new THREE.InstancedMesh(geometry,material,capacity);
    mesh.renderOrder=source.renderOrder;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.raycast=()=>{};
    mesh.name='Formation bases';
    mesh.count=0;
    this.group.add(mesh);
    return mesh;
  }

  update(view) {
    this.restore();
    for(const mesh of this.draws.values()) mesh.count=0;
    if(!view.inMenu && view.camHeight>=65) {
      const records=view._unitRecords;
      for(const rec of records.values()) {
        if(!rec.root.visible || rec.preview || rec.selected || rec.id===view.rosterHoverId ||
           rec.id===view._hoverWorld?.hoverUnitId) continue;
        const p=rec.root.position;
        for(let k=0;k<3;k++) {
          const src=rec[parts[k]];
          if(!src?.visible || !src.count || src.layers.mask!==1) continue;
          // The first two layers have identical paint across factions.
          const key=k+(rec.isVehicle?4:0)+(k===2 && rec.faction==='severia'?1:0);
          let batch=this.draws.get(key);
          if(!batch) {
            batch=this.make(src,rec.isVehicle ? Math.max(16,records.size) : Math.max(128,records.size*12));
            this.draws.set(key,batch);
          }
          // A late reinforcement can safely use its own original draw.
          if(batch.count+src.count>batch.instanceMatrix.count) continue;
          if(!batch.count) {
            batch.material.opacity=src.material.opacity;
            batch.material.color.copy(src.material.color);
          } else if(batch.material.opacity!==src.material.opacity ||
              !batch.material.color.equals(src.material.color)) continue;
          const dst=batch.instanceMatrix.array, start=batch.count*16;
          const input=src.instanceMatrix.array;
          dst.set(src.count===src.instanceMatrix.count?input:input.subarray(0,src.count*16),start);
          for(let i=start+12;i<start+16*src.count;i+=16) {
            dst[i]+=p.x;
            dst[i+1]+=p.y;
            dst[i+2]+=p.z;
          }
          const heights=src.geometry.attributes.soil0?.data;
          if(heights) batch.geometry.attributes.soil0.data.array.set(
            heights.array.subarray(0,src.count*24),batch.count*24);
          batch.count+=src.count;
          src.visible=false;
          this.hidden.push(src);
        }
      }
    }
    for(const mesh of this.draws.values()) {
      mesh.visible=mesh.count>0;
      if(mesh.visible) {
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.geometry.attributes.soil0) mesh.geometry.attributes.soil0.data.needsUpdate=true;
      }
    }
  }

  restore() {
    for(const source of this.hidden) source.visible=true;
    this.hidden.length=0;
  }

  dispose() {
    this.restore();
    for(const mesh of this.draws.values()) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
    this.draws.clear();
  }
}
