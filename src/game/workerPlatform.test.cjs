'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { installPlatform } = require('./workerPlatform.js');

function fixture() {
  class Surface extends EventTarget {
    getContext() {
      return { drawImage: (...args) => { this.draw = args; } };
    }
  }
  const bitmap = {width: 1024, height: 512, close() { this.closed = true; }};
  const scope = {
    OffscreenCanvas: Surface,
    async fetch(url, init) {
      this.request = { url, init };
      return { ok: !url.endsWith('missing.jpg'), blob: () => ({}) };
    },
    createImageBitmap: () => bitmap
  };
  const canvas = new Surface(), hud = new Surface();
  const manager = {setURLModifier(fn) { this.resolve = fn; }};
  const platform = installPlatform({
    href: 'https://game.test/play/?map=orchard', baseURI: 'https://game.test/',
    canvas, hud, width: 1000, height: 700, dpr: 2, reducedMotion: true
  }, scope, manager);
  return { scope, canvas, hud, manager, platform, bitmap };
}

test('scene layout follows viewport updates without changing the GPU buffer', () => {
  const { scope, canvas, hud, platform } = fixture();
  assert.equal(scope.window.location.search, '?map=orchard');
  assert.ok(scope.window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  assert.equal(scope.window.devicePixelRatio, 2);
  assert.equal(canvas.parentElement, hud.parentElement);
  assert.equal(hud.getBoundingClientRect().width, 1000);
  canvas.width = 2000;
  platform.resize({width: 640, height: 360, dpr: 1, rect: {left: 42, top: 3}});
  assert.equal(canvas.width, 2000);
  assert.equal(scope.window.devicePixelRatio, 1);
  assert.equal(canvas.parentElement.clientHeight, 360);
  assert.equal(canvas.getBoundingClientRect().right, 682);
  assert.equal(hud.getBoundingClientRect().bottom, 363);
});

test('terrain and Three resolve page assets independently of the runtime folder', async () => {
  const { scope, manager, bitmap } = fixture();
  assert.equal(manager.resolve('./assets/models/a.glb?v=3'), 'https://game.test/assets/models/a.glb?v=3');
  assert.equal(manager.resolve('blob:https://game.test/xyz'), 'blob:https://game.test/xyz');
  const image = new scope.Image();
  image.fetchPriority = 'high';
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = './assets/normal.jpg';
  });
  assert.deepEqual(scope.request, {url:'https://game.test/assets/normal.jpg', init:{priority:'high'}});
  assert.equal(image.naturalWidth, 1024);
  assert.equal(image.height, 512);
  assert.deepEqual(image.draw, [bitmap, 0, 0]);
  assert.ok(bitmap.closed);
});

test('failed loads signal both image and Three listeners without drawing', async () => {
  const { scope } = fixture();
  const image = scope.document.createElementNS(null, 'img');
  let error;
  image.addEventListener('error', event => { error = event; });
  const result = await new Promise(resolve => {
    image.onerror = resolve;
    image.src = 'missing.jpg';
  });
  assert.equal(result, error);
  assert.equal(result.type, 'error');
  assert.equal(image.draw, undefined);
});
