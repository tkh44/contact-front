import * as THREE from 'three';
import { createRenderIndex } from './renderIndex.js';

// A view owns the immutable bounds and two masks. Output indices always
// refer to source order. No worker round trip or stale result on a fast pan.
export function compileView(bounds, padding = 0) {
  const index = createRenderIndex(bounds);
  const clip = new THREE.Matrix4(), previous = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  let coordinateSystem, reversedDepth, first = true;
  const envelope = padding ? new THREE.Frustum() : null;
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
      if (envelope) {
        // Camera kick translates the six planes. A new frustum entirely
        // inside the last query cannot reveal a previously rejected cell.
        // Re-query on any rotation or zoom, or when the guard band runs out.
        let reuse = !first;
        for (let i=0; i<6 && reuse; i++) {
          const a = frustum.planes[i], b = envelope.planes[i];
          const slack = b.constant - a.constant;
          reuse = slack >= 0 && slack <= 2*padding && a.normal.equals(b.normal);
        }
        if (reuse) return false;
        envelope.copy(frustum);
        for (const plane of envelope.planes) plane.constant += padding;
      }
      index.query((envelope || frustum).planes, flags);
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
