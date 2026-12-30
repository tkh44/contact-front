import * as THREE from 'three';

// The regional houses have unique geometry but use the same set of dressed
// materials. Keep every building selectable and fracture its original mesh.
// Multi-draw only replaces the submission of intact, unmodified exteriors.
export class VillageBatches {
  constructor(group) {
    this.group=group;
    this.sets=[];
    this.hidden=[];
    this.dirty=false;
  }

  rebuild(records) {
    this.dispose();
    this.dirty=false;
    const byFinish=new Map();
    for (const rec of records) {
      const shell=rec.variants?.intact;
      if (!shell?.userData.architecture || rec.exteriorStage) continue;
      for (const mesh of shell.children) {
        const m=mesh.material,g=mesh.geometry;
        if (!mesh.isMesh || !mesh.userData.privateModel || !m?.isMeshStandardMaterial ||
            !m.map || !m.vertexColors || m.transparent || !g.index || !mesh.castShadow ||
            !mesh.receiveShadow || mesh.children.length || mesh.layers.mask!==1 ||
            mesh.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender) continue;
        const key=[mesh.name,m.map.id,m.normalMap?.id,m.roughnessMap?.id,m.metalnessMap?.id,
          m.emissiveMap?.id,m.color.r,m.color.g,m.color.b,m.metalness,m.roughness,m.side].join('/');
        if(!byFinish.has(key)) byFinish.set(key,[]);
        byFinish.get(key).push({rec,shell,mesh,g,m});
      }
    }
    for (const entries of byFinish.values()) {
      if(entries.length<3) continue;
      const batch=new THREE.BatchedMesh(entries.length,
        entries.reduce((sum,{g})=>sum+g.attributes.position.count,0),
        entries.reduce((sum,{g})=>sum+g.index.count,0),entries[0].m);
      batch.name='Regional houses · '+entries[0].mesh.name;
      batch.castShadow=batch.receiveShadow=true;
      batch.sortObjects=false;
      batch.raycast=()=>{};
      for(const entry of entries) {
        const id=batch.addInstance(batch.addGeometry(entry.g));
        entry.matrix=entry.mesh.matrixWorld.clone();
        batch.setMatrixAt(id,entry.matrix);
        entry.id=id;
      }
      this.group.add(batch);
      this.sets.push({batch,entries});
    }
  }

  update(view) {
    this.restore();
    if (this.dirty) this.rebuild(view._buildingRecords.values());
    const active=view.camHeight>120;
    for(const {batch,entries} of this.sets) {
      batch.visible=active;
      if(!active) continue;
      for(const {mesh,rec,shell,m,g,id,matrix} of entries) {
        const draw=mesh.visible && shell.visible && rec.group.visible &&
          !rec.exteriorStage && mesh.geometry===g && mesh.material===m &&
          mesh.layers.mask===1 && matrix.equals(mesh.matrixWorld);
        batch.setVisibleAt(id,draw);
        if(draw) {
          mesh.layers.mask=0;
          this.hidden.push(mesh);
        }
      }
    }
  }

  restore() {
    for (const mesh of this.hidden) mesh.layers.mask=1;
    this.hidden.length=0;
  }

  dispose() {
    this.restore();
    for(const {batch} of this.sets) {
      batch.removeFromParent();
      batch.dispose();
    }
    this.sets.length=0;
  }
}
