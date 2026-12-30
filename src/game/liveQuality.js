import * as THREE from 'three';

const identity = new THREE.Matrix4();

// Three's color and shadow passes recurse even when every mesh has an empty layer mask.
// The field rigs have a fixed skeleton branch and a separate skinned body.
// A tripod or another object attached directly to the root stays independent.
function batchedSkeleton(rig) {
  const hips = rig.bones?.hips;
  if (!hips || !rig.root || hips.parent !== rig.root) return null;
  let safe = true;
  hips.traverse(node=>{
    if (node.isMesh) {
      if (node.layers.mask !== 0 || !rig.kitMeshes.includes(node)) safe = false;
    } else if (!node.isBone && !node.isGroup && node.type !== 'Object3D') {
      safe = false;
    }
  });
  if (!safe) return null;
  const body = rig.mesh;
  const whole = body?.parent === rig.root && body.children.length === 0 &&
    rig.root.children.length === 2;
  return {hips, body, root:whole ? rig.root : null};
}

// Weapon and pack meshes share geometry and paint but follow different bones.
// Keep the source nodes in their sockets so animation, crew visibility, muzzle
// transforms and picking retain their normal owners. Only batch opaque leaves
// without shadows. Skinned bodies and deployable launchers are never replaced.
export class EquipmentBatches {
  constructor(group) {
    this.group = group;
    this.batches = [];
    this.skeletons = [];
    this.hidden = [];
    this.frustum = new THREE.Frustum();
    this.projection = new THREE.Matrix4();
    this.inverse = new THREE.Matrix4();
    this.local = new THREE.Matrix4();
  }

  rebuild(records) {
    this.dispose();
    const sets = new Map(), rigs = [];
    for (const rec of records) {
      if (!rec.soldierRigs) continue;
      for (const rig of rec.soldierRigs) {
        rigs.push(rig);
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
    for (const rig of rigs) {
      const skeleton = batchedSkeleton(rig);
      if (skeleton) this.skeletons.push(skeleton);
    }
  }

  // Scene.onBeforeRender runs after the mixer and all world matrices have
  // advanced, before Three collects its draw list. No one-frame pose lag.
  update(camera) {
    this.restore();
    if (!this.batches.length) return;
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection,camera.coordinateSystem,camera.reversedDepth);
    const worldSpace = this.group.matrixWorld.equals(identity);
    if (!worldSpace) this.inverse.copy(this.group.matrixWorld).invert();
    for (const {batch,sources} of this.batches) {
      let count = 0;
      for (const mesh of sources) {
        let node = mesh;
        while (node && node !== this.group && node.visible) node = node.parent;
        if (node !== this.group || !this.frustum.intersectsObject(mesh)) continue;
        const matrix = worldSpace ? mesh.matrixWorld : this.local.multiplyMatrices(this.inverse,mesh.matrixWorld);
        batch.setMatrixAt(count++,matrix);
      }
      batch.visible = count > 0;
      batch.count = count;
      if (count) batch.instanceMatrix.needsUpdate = true;
    }
    // Only prune after all sockets have supplied their world transforms.
    // Selection, hover and close-ups can switch the body layer every frame.
    for (const {hips, body, root} of this.skeletons) {
      const branch = root && body.layers.mask === 0 ? root : hips;
      if (!branch.visible) continue;
      this.hidden.push(branch);
      branch.visible = false;
    }
  }

  // Called by scene.onAfterRender and in the renderer's exception path.
  restore() {
    for (const branch of this.hidden) branch.visible = true;
    this.hidden.length = 0;
  }

  dispose() {
    this.restore();
    this.skeletons.length = 0;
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
