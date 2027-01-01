import { Box3, Matrix4 } from 'three';

const bound = new WeakSet();
const padding = 0.001; // metres, for float rounding at frustum edges

export function isTreeBatch(mesh) {
  if (!mesh.isInstancedMesh) return false;
  if (/^(Trunk_|Canopy_|orchard-canopy-)/.test(mesh.name)) return true;
  // A settlement trunk batch can serve several independently faded plots.
  if (!mesh.name.startsWith('orchard-')) return false;
  const crown = 'orchard-canopy-' + mesh.name.slice('orchard-'.length);
  return mesh.parent?.children.some(child => child.isInstancedMesh && child.name === crown);
}

function bindBatch(mesh) {
  const previous = mesh.intersectsFrustum;
  const boxes = [], world = new Matrix4(), transform = new Matrix4();
  let matrices, version, count, geometry, dirty = true;

  mesh.intersectsFrustum = function (frustum) {
    if (matrices !== this.instanceMatrix || version !== this.instanceMatrix.version ||
        count !== this.count || geometry !== this.geometry) {
      matrices = this.instanceMatrix;
      version = matrices.version;
      count = this.count;
      geometry = this.geometry;
      dirty = true;
      // Damage and replay restores change matrices without invalidating
      // Three's aggregate sphere. Refresh it before the original broad test.
      if (this.boundingSphere) this.computeBoundingSphere();
    }
    if (!previous.call(this, frustum)) return false;

    if (dirty || !world.equals(this.matrixWorld)) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      world.copy(this.matrixWorld);
      for (let i = 0; i < count; i++) {
        this.getMatrixAt(i, transform);
        transform.premultiply(world);
        const box = boxes[i] ??= new Box3();
        box.copy(geometry.boundingBox).applyMatrix4(transform).expandByScalar(padding);
      }
      dirty = false;
    }

    // Camera and shadow passes share bounds, never the visibility decision.
    for (let i = 0; i < count; i++) {
      if (frustum.intersectsBox(boxes[i])) return true;
    }
    return false;
  };
}

// Bind once after planting each scenery group. Rebinding picks up new stands.
export function bindTreeVisibility(root) {
  root.traverse(mesh => {
    if (!isTreeBatch(mesh) || bound.has(mesh)) return;
    bindBatch(mesh);
    bound.add(mesh);
  });
}
