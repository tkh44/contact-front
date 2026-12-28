const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const assets = name => path.join(root, 'guide', name);
const html = fs.readFileSync(assets('index.html'), 'utf8');
const maps = ['orchard', 'axle', 'siversk', 'laurelgate'];

test('mission guide links to every battlefield even without JavaScript', () => {
  const links = [...html.matchAll(/<a [^>]*data-map="([^"]+)"[^>]*>/g)];
  assert.deepEqual(links.map(match => match[1]), maps);
  for (const [tag, map] of links) {
    assert.ok(tag.includes('href="/?map=' + map + '"'));
  }
});

test('a cold guide deep link stays under 1 MiB including all fonts', () => {
  const files = new Set([assets('index.html')]);
  const document = html.replace(/<noscript>.*?<\/noscript>/gs, '');
  for (const [, ref] of document.matchAll(/<(?:img|link|script) [^>]*?(?:src|href)="([^"]+)"/g)) {
    assert.match(ref, /^(?:\.\/|\/(?!\/))/);
    files.add(ref.startsWith('/') ? path.join(root, ref) : assets(ref));
  }
  for (const file of fs.readdirSync(path.join(root, 'assets/type'))) {
    if (file.endsWith('.woff2')) files.add(path.join(root, 'assets/type', file));
  }
  const bytes = file => fs.statSync(file).size;
  const initial = [...files].reduce((size, file) => size + bytes(file), 0);
  for (const map of maps) {
    const poster = assets(map + '.webp');
    const total = initial + (files.has(poster) ? 0 : bytes(poster));
    assert.ok(total < 1024 * 1024, map + ' requested ' + total + ' bytes');
  }
});
