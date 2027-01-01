'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createRenderIndex } = require('./renderIndex.js');

function checkViews(boxes, views) {
  const index = createRenderIndex(boxes);
  const flags = new Uint8Array(boxes.length).fill(255);
  for (const view of views) {
    const expected = Uint8Array.from(boxes, box => view.intersectsBox(box));
    const count = index.query(view.planes, flags);
    assert.deepEqual(flags, expected);
    assert.equal(count, expected.reduce((sum, bit) => sum + bit, 0));
  }
}

test('plane contact is inclusive down to one double-precision step on either side', async () => {
  const { Box3, Frustum, Matrix4, Vector3 } = await import('three');
  const view = new Frustum().setFromProjectionMatrix(new Matrix4());
  const boxes = [];
  for (const axis of ['x', 'y', 'z']) {
    for (const sign of [-1, 1]) {
      for (const distance of [1 - Number.EPSILON / 2, 1, 1 + Number.EPSILON]) {
        const near = new Vector3(), far = new Vector3();
        near[axis] = sign * distance;
        far[axis] = sign * 2;
        boxes.push(new Box3().setFromPoints([near, far]));
      }
    }
  }
  checkViews([], [view]);
  checkViews([boxes[2]], [view]);
  checkViews(boxes, [view]);
  checkViews([...boxes, new Box3()], [view]);
  const outside = new Frustum().setFromProjectionMatrix(new Matrix4().makeTranslation(10, 0, 0));
  const overview = new Frustum().setFromProjectionMatrix(new Matrix4().makeScale(.1, .1, .1));
  checkViews(boxes, [overview, outside, view, outside, overview]);
});

test('seeded world bounds match Three across moving perspective and orthographic views', async () => {
  const { Box3, Frustum, Matrix4, OrthographicCamera, PerspectiveCamera, Vector3 } = await import('three');
  let seed = 570;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const boxes = Array.from({ length: 513 }, (_, i) => {
    const center = new Vector3(random() * 960 - 480, random() * 80 - 40, random() * 640 - 320);
    const size = i % 9 ? new Vector3(random() * 96, random() * 60, random() * 96) : new Vector3();
    return new Box3().setFromCenterAndSize(center, size);
  });
  const views = Array.from({ length: 200 }, (_, i) => {
    const camera = i % 2 ? new PerspectiveCamera(25 + random() * 80, 1.6, .1, 600)
      : new OrthographicCamera(-160, 160, 90, -90, 1, 500);
    camera.position.set(random() * 1200 - 600, random() * 400, random() * 800 - 400);
    camera.lookAt(random() * 960 - 480, 0, random() * 640 - 320);
    camera.updateMatrixWorld();
    return new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  });
  checkViews(boxes, views);
});

test('10,000 dense cells match a linear Three scan during a camera sweep', async t => {
  const { Box3, Frustum, Matrix4, OrthographicCamera, Vector3 } = await import('three');
  const boxes = Array.from({ length: 10000 }, (_, i) => {
    const x = (i % 100 - 50) * 24, z = (Math.floor(i / 100) - 50) * 24;
    return new Box3(new Vector3(x - 2, -2, z - 2), new Vector3(x + 26, 16, z + 26));
  });
  const camera = new OrthographicCamera(-320, 320, 180, -180, 1, 1500);
  const views = Array.from({ length: 64 }, (_, i) => {
    const x = (i - 32) * 36;
    camera.position.set(x + 150, 600, 400);
    camera.lookAt(x, 0, 0);
    camera.updateMatrixWorld();
    return new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  });
  const flags = new Uint8Array(boxes.length), expected = new Uint8Array(boxes.length);
  const start = performance.now();
  const index = createRenderIndex(boxes);
  const build = performance.now() - start;
  function scan(view) {
    let count = 0;
    for (let i = 0; i < boxes.length; i++) {
      expected[i] = view.intersectsBox(boxes[i]);
      count += expected[i];
    }
    return count;
  }
  const query = view => index.query(view.planes, flags);
  for (const view of views) {
    assert.equal(query(view), scan(view));
    assert.deepEqual(flags, expected);
  }
  // Report timings without a machine-dependent pass threshold.
  function measure(fn) {
    const start = performance.now();
    let total = 0;
    for (let pass = 0; pass < 4; pass++) {
      for (const view of views) total += fn(view);
    }
    return { total, us: (performance.now() - start) * 1000 / (4 * views.length) };
  }
  const indexed = measure(query), linear = measure(scan);
  assert.equal(indexed.total, linear.total);
  t.diagnostic(`10k cells, build ${build.toFixed(2)} ms, mean query ${indexed.us.toFixed(1)} µs indexed vs ${linear.us.toFixed(1)} µs linear`);
});
