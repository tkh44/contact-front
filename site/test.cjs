const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const read = file => readFileSync(path.join(__dirname, file));
const asset = file => read('dist/assets/' + file);
const manifest = JSON.parse(read('target/build-manifest.json'));
const home = asset('index.html').toString();

test('Two Bells includes the 3D battle client and reconnaissance imagery', () => {
  assert.ok(home.includes('href="/two-bells/"'));
  assert.ok(home.includes("Two Bells · Preview"));
  assert.ok(home.includes('href="/play/?map=orchard&amp;campaign=hq" id="campaign"'));
  assert.deepEqual(readdirSync(path.join(__dirname, 'dist/assets/two-bells')), ['battle.js','index.html','plates']);
  assert.equal(readdirSync(path.join(__dirname,'dist/assets/two-bells/plates')).filter(f=>f.endsWith('.webp')).length,10);
  const page = asset('two-bells/index.html').toString();
  assert.match(page, /data-edition="tactical"/);
  assert.match(page, /id="atlas"/);
  assert.match(page, /name="robots" content="noindex/);
  assert.ok(asset('src/game/type.css').length);
});

test('both landing routes serve the Blood-rendered guide before hydration', () => {
  assert.equal(asset('guide/index.html').toString(), home);
  assert.match(home, /data-bw-island="guide"/);
  assert.match(home, /data-bw-mode="resume"|data-b="\d+"/);
  assert.match(home, /\/play\/\?map=orchard&amp;campaign=hq/);
  for (const map of ['orchard', 'axle', 'siversk', 'laurelgate']) {
    assert.ok(home.includes('href="/play/?map=' + map + '"'));
    assert.ok(asset('guide/' + map + '.webp').length > 0);
  }
  assert.ok(home.includes(manifest.assets['page.wasm']));
  assert.doesNotMatch(home, /guide\.js|\/runtime\/|atlas\.|\.glb/);
  assert.ok(asset('guide/terrain/index.html').toString().includes(manifest.assets['atlas.wasm']));
  assert.doesNotMatch(asset('404.html').toString(), /<script/);
});

test('all fingerprinted resources exist and all three Blood modules load', () => {
  for (const file of Object.values(manifest.assets)) assert.ok(asset(file).length > 0, file);
  for (const file of ['page.wasm','atlas.wasm']) {
    const module = new WebAssembly.Module(asset(manifest.assets[file]));
    assert.deepEqual(WebAssembly.Module.imports(module), []);
    assert.equal(typeof new WebAssembly.Instance(module).exports.bw_open, 'function');
  }
  const server = new WebAssembly.Module(read('dist/worker/server.wasm'));
  assert.equal(typeof new WebAssembly.Instance(server).exports.bw_http_handle, 'function');
});

test('game and campaign continue on the same origin with root-relative assets', () => {
  const play = asset('play/index.html').toString();
  assert.ok(play.includes('<base href="/">'));
  const runtime = play.match(/src="\.\/(runtime\/app-[\w-]+\.js)"/)[1];
  assert.ok(asset(runtime).length > 0);
  assert.match(asset('_headers').toString(), /noindex, nofollow/);
  const routes = JSON.parse(read('wrangler.jsonc')).assets.run_worker_first;
  assert.deepEqual(routes, ['/', '/play/', '/guide/', '/guide/terrain/']);
});

test('the solo entry references each separately fingerprinted worker', async () => {
  const { bundles } = await import('../scripts/releaseSolo.mjs');
  const { createHash } = require('node:crypto');
  const files = bundles(path.join(__dirname, 'dist'));
  assert.deepEqual(files.map(file => file.split('-')[0]), ['app', 'replayWorker', 'liveWorker', 'sceneWorker']);
  for (const name of files) {
    const hash = createHash('sha256').update(asset('runtime/' + name)).digest('hex').slice(0, 16);
    assert.ok(name.endsWith('-' + hash + '.js'), name);
  }
});

test('Studio links every original section to a working game entry point', () => {
  const studio = asset('studio/index.html').toString();
  for (const page of [home, asset('guide/terrain/index.html'), asset('map-room/index.html'), asset('map-room/first-look.html')]) {
    assert.ok(page.includes('href="/studio/"'));
  }
  assert.doesNotMatch(studio, /src=".*?runtime\//);
  const play = asset('play/index.html').toString();
  for (const id of ['overview', 'studio3d', 'gallery', 'textures', 'maps', 'engine', 'audio']) {
    assert.ok(studio.includes('href="/' + id + '/"'), id);
    const shell = asset(id + '/index.html').toString();
    assert.ok(shell.includes('data-initial-tab="' + id + '"'), id);
    assert.ok(shell.includes('data-panel="' + id + '"'), id);
    assert.ok(shell.includes(play.match(/runtime\/app-[\w-]+\.js/)[0]));
  }
});

test('Studio ships its map studies, previews and on-demand footage', () => {
  const studio = asset('studio/index.html').toString();
  for (const href of ['/map-room/', '/map-room/first-look', '/guide/terrain/', '/campaign-endings/']) {
    assert.ok(studio.includes('href="' + href + '"'));
  }
  const videos = studio.match(/<video\b[^>]*>/g) || [];
  assert.ok(videos.length >= 6);
  for (const video of videos) {
    for (const attr of ['controls', 'playsinline', 'preload="none"', 'poster=', 'src=']) {
      assert.ok(video.includes(attr), attr);
    }
  }
  for (const [,url] of studio.matchAll(/(?:href|src|poster)="(\/[^"]*)"/g)) {
    const file = url.split(/[?#]/)[0];
    const suffix = file.endsWith('/') ? 'index.html' : path.extname(file) ? '' : '.html';
    assert.ok(asset(file + suffix).length > 0, url);
  }
});

test('legacy audio bookmarks open the player and every clip has a mobile fallback', () => {
  const location = asset(manifest.assets['location.js']).toString();
  for (const hash of ['#audio', '#gallery', '#orchard']) {
    let target;
    require('node:vm').runInNewContext(location, {
      location: { pathname: '/', hash, replace(url) { target = url; } },
      window: { addEventListener() {} },
      document: { querySelector() { return null; } }
    });
    assert.equal(target, hash === '#orchard' ? undefined : '/' + hash.slice(1) + '/');
  }
  const { samples } = JSON.parse(asset('assets/audio/radio/manifest.json'));
  assert.ok(samples.length >= 10);
  for (const clip of samples) {
    assert.equal(asset(clip.url).toString('ascii', 0, 4), 'OggS');
    assert.equal(asset(clip.url.replace(/\.ogg$/, '.m4a')).toString('ascii', 4, 8), 'ftyp');
  }
});

test('every model and battlefield view has a deployed WebP preview', () => {
  // Resolve the data-only catalog without changing the game's CommonJS package type.
  const {buildSync} = require('esbuild');
  function records(file, name) {
    const result = buildSync({entryPoints:[path.join(__dirname, '../src', file)], bundle:true, platform:'node', write:false});
    const module = { exports:{} };
    require('node:vm').runInNewContext(result.outputFiles[0].text, {module});
    return module.exports[name];
  }
  const cards = records('studioCatalog.js','STUDIO_ASSETS');
  const shots = records('fieldPhotos.js','FIELD_PHOTOS');
  const check = url => {
    const bytes = asset(url);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', url);
  };
  for (const {id} of cards) check('assets/model-previews/' + id + '.webp');
  for (const {src, thumb} of shots) { check(src); check(thumb); }
  for (const map of ['orchard','axle','siversk','laurelgate']) {
    assert.ok(shots.filter(shot => shot.mapId === map).length >= 3, map);
  }
  for (const [, id] of asset('studio/index.html').toString().matchAll(/href="\/studio3d\/\?model=([\w-]+)/g)) {
    assert.ok(cards.some(item => id === item.id), id);
  }
});

test('standalone aircraft studies share no battle shell or map loader', () => {
  const page=asset('aircraft/index.html').toString();
  assert.match(asset('studio/index.html').toString(), /href="\/aircraft\/"/);
  assert.match(page,/href="\/studio\/"/);
  assert.doesNotMatch(page,/node_modules|runtime\/|game-entry/);
  for(const file of ['viewer.js','viewer.css','cover.webp','field.webp','impact.wav']) assert.ok(asset('aircraft/'+file).length);
  assert.doesNotMatch(asset('aircraft/viewer.js').toString(), /__ironCrossingGame|contact-front-replay|\.glb\b|bldg_house_sw_farm/);
});

test('shared header and full directory ship on guide, game, study and blog routes', () => {
  const entries = ['','guide/','guide/terrain/','play/','studio/','studio3d/','gallery/','audio/',
    'maps/','overview/','textures/','engine/','aircraft/','map-room/','campaign-endings/',
    'blog/','blog/using-blood/','blog/building-a-rifleman/'];
  for (const path of entries.map(p => p+'index.html').concat(['map-room/first-look.html','404.html'])) {
    const page = asset(path).toString();
    assert.equal(page.match(/id="signal-index"/g)?.length, 1, path);
    assert.ok(page.includes('popovertarget="signal-index"'), path);
    assert.doesNotMatch(page.split('id="signal-index"')[0], /href="\/guide\/terrain\//);
    assert.ok(page.indexOf('>Terrain sight<') > page.indexOf('>Simulation<'));
    assert.ok(page.includes('href="/signal.css"'), path);
    const row = page.split('class="signal-row"')[1].split('popovertarget=')[0];
    assert.ok(row.includes('/play/?map=orchard&amp;campaign=hq'), path);
    const menu = page.split('id="signal-index"')[1].split('</div></div></div>')[0];
    for (const href of ['/studio3d/','/gallery/','/audio/','/maps/','/guide/','/studio/#footage','/blog/']) {
      assert.ok(menu.includes('href="'+href+'"'), path + ' missing ' + href);
    }
  }
  const studio = asset('studio/index.html').toString();
  assert.match(studio, /id="footage"/);
  assert.match(studio, /id="studies"/);
  assert.equal(studio.match(/<video\b/g).length, 9);
  assert.equal(studio.match(/<script\b/g).length, 1);
  assert.match(studio, /src="\/studio\/films.js"/);
  assert.match(asset("studio/films.js").toString(), /video.play\(\)/);
});

test('campaign bookmarks resolve to the same solo HQ used by the header', () => {
  const redirects = asset('_redirects').toString().trim().split('\n');
  for (const path of ['/campaign', '/campaign/']) {
    assert.ok(redirects.includes(path + ' /play/?map=orchard&campaign=hq 301'));
  }
});
