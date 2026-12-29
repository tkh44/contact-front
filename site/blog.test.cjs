const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const asset = name => readFileSync(path.join(__dirname, 'dist/assets', name));
const article = asset('blog/using-blood/index.html').toString();
const { assets } = require('./target/build-manifest.json');

test('the guide links to the Development Blog and its static article', () => {
  for (const entry of ['index.html', 'guide/index.html']) {
    assert.match(asset(entry).toString(), /href="\/blog\/"/);
  }
  assert.match(asset('blog/index.html').toString(), /href="\/blog\/using-blood\/"/);
  assert.match(article, /<h1>Using Blood<\/h1>/);
  assert.doesNotMatch(article, /<script\b/);
  for (const [,src] of article.matchAll(/<img [^>]*src="([^"]+)"/g)) {
    assert.ok(asset(src).length,src);
  }
  for (const [,anchor] of article.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(article.includes('id="' + anchor + '"'),anchor);
  }
  assert.match(article, /id="span"[^>]*checked/);
  assert.match(article, /for="north"/);
});

test('the plotted widths and text are medians of the published measurement file', () => {
  const url = assets['timings.json'];
  assert.ok(article.includes('href="' + url + '"'));
  const {results, pairs} = JSON.parse(asset(url));
  const charts = article.split('<figure class="plot">').slice(1);
  assert.equal(charts.length, 2);
  assert.equal(pairs, 12);
  assert.deepEqual(results.map(r => r.map), ['orchard','axle','siversk','laurelgate']);
  for (const [i,metric] of ['plotMs','replayMs'].entries()) {
    const chart = charts[i].split('</figure>')[0];
    const expected = results.flatMap(row => ['js','blood'].map(k => {
      const us = row[metric][k].map(ms => Math.round(ms * 1000)).sort((a,b) => a-b);
      assert.equal(us.length,pairs);
      // Round the middle pair once, to the nearest hundredth of a millisecond.
      return (Math.round((us[5]+us[6])/20)/100).toFixed(2);
    }));
    assert.deepEqual(Array.from(chart.matchAll(/--ms:([\d.]+)/g), m => m[1]),expected);
    assert.deepEqual(Array.from(chart.matchAll(/<strong>([\d.]+) ms<\/strong>/g), m => m[1]),expected);
  }
});

const rifleman = asset('blog/building-a-rifleman/index.html').toString();

test('the modeling post ships both comparisons without loading the game', () => {
  assert.match(asset('blog/index.html').toString(), /href="\/blog\/building-a-rifleman\/"/);
  assert.doesNotMatch(rifleman, /<script\b|\.glb\b/);
  assert.match(rifleman, /href="\/studio3d\/\?model=field&amp;pose=walk"/);
  for (const [,src] of rifleman.matchAll(/<img [^>]*src="([^"]+)"/g)) {
    assert.ok(asset(src).length,src);
  }
  for (const [,id] of rifleman.matchAll(/(?:href="#|for=")([^"]+)"/g)) {
    assert.equal(rifleman.split('id="' + id + '"').length, 2, id);
  }
  const groups = [...rifleman.matchAll(/<fieldset\b[\s\S]*?<\/fieldset>/g)];
  assert.equal(groups.length,2);
  for (const [group] of groups) {
    assert.equal(group.match(/type="radio"/g).length,3);
    assert.equal(group.match(/ checked/g).length,1);
    assert.equal(group.match(/<figure>/g).length,3);
  }
});

test('the published body count excludes the rifle and other attachments', () => {
  const glb = readFileSync(path.join(__dirname,'../assets/models/field_orelia.glb'));
  const model = JSON.parse(glb.subarray(20,20 + glb.readUInt32LE(12)));
  const body = model.nodes.find(node => node.name === 'Rig_Body');
  const tris = model.meshes[body.mesh].primitives.reduce((n,p) => n + model.accessors[p.indices].count / 3,0);
  assert.ok(rifleman.includes('<strong>' + tris.toLocaleString('en-US') + '</strong>'));
  assert.ok(rifleman.includes(model.skins[body.skin].joints.length + ' joints'));
  assert.ok(model.animations.some(clip => clip.name === 'walk'));
});
