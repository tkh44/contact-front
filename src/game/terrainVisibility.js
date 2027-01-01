import * as THREE from 'three';
import { compileView } from './renderView.js';

// Compile the original triangle stream, including all earthwork seam fans.
// Fully bound every triangle in a run, even where the next row wraps.
// Copy only indices. The vertices, derivatives and material stay identical.
export function bindTerrainView(mesh) {
  const geo = mesh.geometry;
  const index = geo.index, source = index.array;
  const position = geo.attributes.position;
  const boxes = [], offsets = [];
  const vertex = new THREE.Vector3();
  let box, x0, z0;
  for (let i = 0; i < source.length; i += 3) {
    const x = position.getX(source[i]), z = position.getZ(source[i]);
    if (!box || Math.abs(x-x0) > 24 || Math.abs(z-z0) > 24) {
      box = new THREE.Box3();
      boxes.push(box);
      offsets.push(i);
      x0 = x;
      z0 = z;
    }
    for (let j = i; j < i+3; j++) box.expandByPoint(vertex.fromBufferAttribute(position,source[j]));
  }
  offsets.push(source.length);
  for (const bounds of boxes) bounds.expandByScalar(.01);
  const view = compileView(boxes, 1.5);
  const visible = new source.constructor(source.length);
  index.setUsage(THREE.DynamicDrawUsage);
  let count = 0;
  // Three uploads ELEMENT_ARRAY_BUFFER in bindingStates.setup after this
  // hook. Keep one BufferAttribute so context restore and disposal still
  // belong to the original geometry. The cache pass uses the same hooks.
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (view.update(camera, mesh.matrixWorld)) {
      count = 0;
      for (let i = 0; i < view.flags.length;) {
        if (!view.flags[i]) { i++; continue; }
        const start = offsets[i];
        while (++i < view.flags.length && view.flags[i]) {}
        const end = offsets[i];
        visible.set(source.subarray(start,end),count);
        count += end-start;
      }
      index.clearUpdateRanges();
      if (count) {
        index.addUpdateRange(0,count);
        index.needsUpdate = true;
      }
    }
    index.array = visible;
    geo.setDrawRange(0,count);
  };
  mesh.onAfterRender = () => {
    index.array = source;
    geo.setDrawRange(0,Infinity);
  };
  return mesh.onAfterRender;
}
