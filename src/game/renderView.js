import * as THREE from 'three';
import { createRenderIndex } from './renderIndex.js';

// A view owns the immutable bounds and two masks. Output indices always
// refer to source order. No worker round trip or stale result on a fast pan.
export function compileView(bounds) {
  const index = createRenderIndex(bounds);
  const clip = new THREE.Matrix4(), previous = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  let coordinateSystem, reversedDepth, first = true;
  const flags = new Uint8Array(bounds.length);
  const last = new Uint8Array(bounds.length);
  return {
    flags,
    update(camera, localToWorld) {
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (localToWorld) clip.multiply(localToWorld);
      if (!first && coordinateSystem === camera.coordinateSystem &&
          reversedDepth === camera.reversedDepth && previous.equals(clip)) return false;
      previous.copy(clip);
      coordinateSystem = camera.coordinateSystem;
      reversedDepth = camera.reversedDepth;
      frustum.setFromProjectionMatrix(clip, coordinateSystem, reversedDepth);
      index.query(frustum.planes, flags);
      if (!first) {
        let i = 0;
        while (i < flags.length && flags[i] === last[i]) i++;
        if (i === flags.length) return false;
      }
      first = false;
      last.set(flags);
      return true;
    }
  };
}
