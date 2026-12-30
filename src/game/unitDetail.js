// CSS pixel footprint of a reference dimension. Do not bias detail when a
// pressure controller changes drawing-buffer size. Matrix row 3 gives depth
// along the optical axis and works with off-centre and tilted cameras.
export function unitPixels(camera, point, viewHeight, metres) {
  const m = camera.matrixWorldInverse.elements;
  const depth = camera.isOrthographicCamera ? 1 :
    -(point.x*m[2] + point.y*m[6] + point.z*m[10] + m[14]);
  return depth > 0 ? camera.projectionMatrix.elements[5]*viewHeight*metres/(2*depth) : Infinity;
}

export function unitTier(pixels, cameraHeight, previous, pressure = 0) {
  // Tactical close-ups always keep the original rig, kit, material and shadows.
  if (!(cameraHeight > 120) || !(pixels > 0)) return 0;
  const apparent = pixels / (1 + .08 * pressure);
  if (apparent >= (previous ? 40 : 36)) return 0;
  return apparent < (previous === 2 ? 23 : 20) ? 2 : 1;
}
