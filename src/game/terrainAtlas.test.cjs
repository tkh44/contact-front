const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const guide = path.resolve(__dirname, '../../guide');
const asset = name => fs.readFileSync(path.join(guide, 'terrain', name));
const wasm = asset('atlas.wasm');

test('the guide links to the standalone Blood viewer without loading it', () => {
  const html = fs.readFileSync(path.join(guide, 'index.html'), 'utf8');
  assert.match(html, /<a [^>]*href="\.\/terrain\//);
  assert.doesNotMatch(html, /<(?:script|link|img) [^>]*terrain\//);
  const viewer = asset('index.html').toString();
  assert.match(viewer, /data-bw-src="\.\/atlas.wasm"/);
  assert.match(viewer, /src="\.\/blood-dom.js"/);
  assert.ok(asset('blood-dom.js').length + wasm.length < 140 * 1024);
  const module = new WebAssembly.Module(wasm);
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  const { exports } = new WebAssembly.Instance(module);
  for (const name of ['bw_open', 'bw_mount', 'bw_event', 'bw_close']) {
    assert.equal(typeof exports[name], 'function');
  }
});

for (const [map, count] of Object.entries({orchard:3, axle:5, siversk:7, laurelgate:5})) {
  test(map + ' has a packaged terrain plot for each objective', () => {
    for (let i = 0; i < count; i++) {
      const name = map + '-' + i + '.png';
      assert.ok(wasm.includes(name), name);
      const png = asset(name);
      assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16), 240);
      assert.equal(png.readUInt32BE(20), 160);
    }
  });
}
