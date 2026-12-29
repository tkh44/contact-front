import * as THREE from 'three';

// Weapon and pack meshes share geometry and paint but follow different bones.
// Keep the source nodes in their sockets so animation, crew visibility, muzzle
// transforms and picking retain their normal owners. Only batch opaque leaves
// without shadows. Skinned bodies and deployable launchers are never replaced.
export class EquipmentBatches {
  constructor(group) {
    this.group = group;
    this.batches = [];
    this.frustum = new THREE.Frustum();
    this.projection = new THREE.Matrix4();
    this.inverse = new THREE.Matrix4();
    this.local = new THREE.Matrix4();
  }

  rebuild(records) {
    this.dispose();
    const sets = new Map();
    for (const rec of records) {
      if (!rec.soldierRigs) continue;
      for (const rig of rec.soldierRigs) {
        for (const mesh of rig.kitMeshes) {
          if (mesh.children.length || mesh.castShadow || mesh.isSkinnedMesh ||
              mesh.material.transparent || mesh.layers.mask !== 1) continue;
          let matches = sets.get(mesh.geometry);
          if (!matches) sets.set(mesh.geometry,matches=[]);
          if (matches.length && matches[0].material !== mesh.material) continue;
          matches.push(mesh);
        }
      }
    }
    for (const sources of sets.values()) {
      if (sources.length < 3) continue;
      const first = sources[0];
      const batch = new THREE.InstancedMesh(first.geometry, first.material, sources.length);
      batch.name = 'Squad equipment · ' + first.name;
      batch.receiveShadow = first.receiveShadow;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      batch.frustumCulled = false; // test sockets individually, before upload
      batch.count = 0;
      for (const mesh of sources) mesh.layers.mask = 0;
      this.group.add(batch);
      this.batches.push({batch,sources});
    }
  }

  // Scene.onBeforeRender runs after the mixer and all world matrices have
  // advanced, before Three collects its draw list. No one-frame pose lag.
  update(camera) {
    if (!this.batches.length) return;
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection,camera.coordinateSystem,camera.reversedDepth);
    this.inverse.copy(this.group.matrixWorld).invert();
    for (const {batch,sources} of this.batches) {
      let count = 0;
      for (const mesh of sources) {
        let node = mesh;
        while (node && node !== this.group && node.visible) node = node.parent;
        if (node !== this.group || !this.frustum.intersectsObject(mesh)) continue;
        batch.setMatrixAt(count++,this.local.multiplyMatrices(this.inverse,mesh.matrixWorld));
      }
      batch.visible = count > 0;
      batch.count = count;
      if (count) batch.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const {batch,sources} of this.batches) {
      for (const mesh of sources) mesh.layers.mask = 1;
      batch.removeFromParent();
      batch.dispose(); // release instance buffers only, source resources are shared
    }
    this.batches.length = 0;
  }
}

// A concealed unit or off-camera formation can contain hundreds of bones.
// Suppress only the renderer's recursive walk. Explicit world-space queries
// use updateWorldMatrix, and the next visible pass updates all descendants.
export class UnitLayer extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}
