// One draw per material, even at overview. For the camera pass, only draw
// instances in intersecting cells. Keep the culled suffix for shadow passes:
// a tree or wall just outside the viewport can still cast into the scene.
import * as THREE from 'three';

const CELL = 24;
const margin = 2; // foliage sway and camera jitter, in metres

function pack(attribute, source, cells, count, cameraOnly) {
  if (!attribute) return;
  const stride = attribute.itemSize, out = attribute.array;
  let front = 0, back = count * stride;
  // Preserve original order within both partitions and keep vertex colors
  // paired with their transform. There are no per-instance allocations here.
  for (let i = 0; i < cells.length; i++) {
    const visible = cells[i].visible;
    const dst = visible ? front : back;
    for (let j = 0; j < stride; j++) out[dst+j] = source[i*stride+j];
    if (visible) front += stride;
    else back += stride;
  }
  // Non-casting ground cover only uploads its camera prefix. Keep the
  // complete CPU arrays for bounds and re-entry after a camera change.
  if (cameraOnly) {
    attribute.clearUpdateRanges();
    if (count < cells.length) attribute.addUpdateRange(0, count * stride);
  }
  attribute.needsUpdate = true;
}

function canReorder(mesh) {
  return mesh.isInstancedMesh && !mesh.userData.damageable && !mesh.material.transparent &&
    !Array.isArray(mesh.material) && !mesh.morphTexture &&
    mesh.onBeforeRender === THREE.Object3D.prototype.onBeforeRender &&
    mesh.onAfterRender === THREE.Object3D.prototype.onAfterRender &&
    !Object.values(mesh.geometry.attributes).some(a=>a.isInstancedBufferAttribute);
}

const sectors = new Set(['field-margin','understory','verge-grass','river-gravel']);
const identity = new THREE.Matrix4();

// These four scatterers store world coordinates directly in their instance
// buffers. Combine frozen siblings before the first upload. Keep the shared
// geometry and material, including the riverbank's replacement stone shader.
function combineSectors(root) {
  const groups = new Map();
  for (const mesh of root.children) {
    if (!sectors.has(mesh.name) || !canReorder(mesh) || !mesh.visible ||
        !mesh.count || mesh.matrixAutoUpdate || !mesh.matrix.equals(identity) ||
        !mesh.frustumCulled || mesh.children.length || mesh.customDepthMaterial ||
        mesh.customDistanceMaterial || mesh.instanceColor?.itemSize !== 3 ||
        mesh.instanceColor.normalized || !(mesh.instanceColor.array instanceof Float32Array) ||
        mesh.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow ||
        mesh.onAfterShadow !== THREE.Object3D.prototype.onAfterShadow) continue;
    const key = [mesh.name, mesh.geometry.id, mesh.material.id, mesh.layers.mask,
      mesh.renderOrder, mesh.castShadow, mesh.receiveShadow].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  }
  for (const sources of groups.values()) {
    if (sources.length < 2) continue;
    const first = sources[0], count = sources.reduce((n,m)=>n+m.count,0);
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(count*16),16);
    const tints = new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
    let offset = 0;
    for (const source of sources) {
      // Riparian clearance can leave unused slots at the end of each buffer.
      matrices.array.set(source.instanceMatrix.array.subarray(0,source.count*16),offset*16);
      tints.array.set(source.instanceColor.array.subarray(0,source.count*3),offset*3);
      offset += source.count;
      if (source !== first) {
        source.removeFromParent();
        source.dispose();
      }
    }
    first.instanceMatrix = matrices;
    first.instanceColor = tints;
    first.count = count;
    first.boundingBox = first.boundingSphere = null;
  }
}

function partition(mesh) {
  const { geometry, instanceMatrix, instanceColor, count } = mesh;
  if (count < 2 || !canReorder(mesh)) return;
  const indices = geometry.index?.count ?? geometry.attributes.position?.count;
  if (!indices || count * indices < 3600) return;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  if (!mesh.boundingSphere) mesh.computeBoundingSphere();
  const partitions = new Map(), cells = [];
  const box = new THREE.Box3(), matrix = new THREE.Matrix4(), center = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    mesh.getMatrixAt(i, matrix);
    matrix.premultiply(mesh.matrixWorld);
    box.copy(geometry.boundingBox).applyMatrix4(matrix).getCenter(center);
    const id = Math.floor(center.x/CELL) + 1024 * Math.floor(center.z/CELL);
    let cell = partitions.get(id);
    if (!cell) {
      cell = { bounds:new THREE.Box3(), visible:true, count:0 };
      partitions.set(id, cell);
    }
    cell.bounds.union(box);
    cell.count++;
    cells.push(cell);
  }
  if (partitions.size <= 1) return;
  for (const c of partitions.values()) c.bounds.expandByScalar(margin);

  const matrices = instanceMatrix.array.slice(), colors = instanceColor?.array.slice();
  let visibleCount = count;
  mesh.onBeforeRender = () => { mesh.count = visibleCount; };
  mesh.onAfterRender = () => { mesh.count = count; };
  return frustum => {
    let n = 0, changed = false;
    for (const cell of partitions.values()) {
      const visible = frustum.intersectsBox(cell.bounds);
      if (visible) n += cell.count;
      if (visible !== cell.visible) changed = true;
      cell.visible = visible;
    }
    if (!changed) return;
    visibleCount = n;
    if (n > 0) {
      const cameraOnly = !mesh.castShadow && sectors.has(mesh.name);
      pack(instanceMatrix, matrices, cells, n, cameraOnly);
      pack(instanceColor, colors, cells, n, cameraOnly);
    }
  };
}

// Register only immutable world dressing and static prop batches. Dynamic
// pools, tree impostors, fading canopies and movable models are separate.
export function worldVisibility(root) {
  const update = [];
  root.updateMatrixWorld(true);
  combineSectors(root);
  root.traverse(mesh=>{
    if (!mesh.isInstancedMesh || /^(Canopy_|Trunk_)/.test(mesh.name)) return;
    const apply = partition(mesh);
    if (apply) update.push(apply);
  });
  const view = new THREE.Matrix4(), previous = new THREE.Matrix4(), frustum = new THREE.Frustum();
  let first = true;
  return camera => {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!first && previous.equals(view)) return;
    first = false;
    previous.copy(view);
    frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth);
    for (const apply of update) apply(frustum);
  };
}
