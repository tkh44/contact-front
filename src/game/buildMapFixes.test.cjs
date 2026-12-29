'use strict';

process.env.CONTACT_FRONT_MAP = 'laurelgate';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
require('./runSimCli.js');

const ROOT = path.resolve(__dirname, '../..');
const { drawFieldMap, drawOrderTerrain } = require('./fieldMap.js');
const {
  MAP_BOUNDS, CROSSINGS, LANDMARKS, setupZoneFor, PONTOON_BOUNDS, BRIDGE_BOUNDS, FORD_BOUNDS
} = require('./mapData.js');

function createRecordingCtx(width = MAP_BOUNDS.width, height = MAP_BOUNDS.depth) {
  let currentPath = [];
  const fills = [];
  const rects = [];
  const fronts = [];
  const stack = [];
  let tx = 0, ty = 0, rot = 0;

  return {
    canvas: { width, height },
    fills,
    rects,
    fronts,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() { stack.push([tx, ty, rot]); },
    restore() { [tx, ty, rot] = stack.pop() || [0, 0, 0]; },
    scale() {},
    translate(x, y) { tx += x; ty += y; },
    rotate(a) { rot += a; },
    clip() {},
    setLineDash() {},
    beginPath() { currentPath = []; },
    moveTo(x, y) { currentPath.push([x, y]); },
    lineTo(x, y) { currentPath.push([x, y]); },
    arc() {},
    ellipse() {},
    quadraticCurveTo() {},
    closePath() {},
    createPattern() { return '#000'; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(s) { return { width: s.length * 6 }; },
    fillText() {},
    strokeRect() {},
    getImageData() { return { data: new Uint8ClampedArray(4) }; },
    putImageData() {},
    drawImage() {},
    fillRect(x, y, w, h) {
      rects.push({ x, y, w, h, tx, ty, rot, fillStyle: this.fillStyle });
    },
    fill() {
      if (currentPath.length >= 3) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const [px, py] of currentPath) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        fills.push({
          cx: (minX + maxX) * 0.5 + MAP_BOUNDS.minX,
          cz: (minY + maxY) * 0.5 + MAP_BOUNDS.minZ,
          w: maxX - minX,
          h: maxY - minY,
          fillStyle: this.fillStyle,
          pts: currentPath.length
        });
      }
    },
    stroke() { if (this.lineWidth === 4.2) fronts.push(currentPath); }
  };
}

function makeMinimalState(phase = 'battle') {
  return {
    phase,
    tick: 0,
    vls: [],
    craters: [],
    units: [],
    smokes: [],
    buildings: [],
    forests: [],
    props: []
  };
}

test('#1013 Laurel Gate Canvas2D terrain draws Laurel crossings/arch and omits Siversk crossings', () => {
  const ctx = createRecordingCtx();
  const owner = {
    _latestState: makeMinimalState('battle'),
    camTarget: { x: 0, y: 0, z: 0 },
    camYaw: 0,
    camHeight: MAP_BOUNDS.depth,
    renderStyle: 'chart',
    playerFaction: 'orelia',
    inMenu: true,
    selectedUnitIds: new Set(),
    vfxItems: [],
    _isUnitVisibleToPlayer: () => false
  };
  const project = (x, y, z, out) => {
    out[0] = x - MAP_BOUNDS.minX;
    out[1] = z - MAP_BOUNDS.minZ;
    return true;
  };

  drawFieldMap(ctx, owner, project, MAP_BOUNDS.width, MAP_BOUNDS.depth);

  // Every Laurel Gate crossing (3 bridges, 1 footbridge, 1 boulder ford) must be drawn at its own coords.
  for (const c of CROSSINGS) {
    const matched = ctx.fills.some((f) => Math.hypot(f.cx - c.x, f.cz - c.z) < 2.5 && f.w >= 4 && f.h >= 4);
    assert.ok(matched, `Expected Laurel Gate crossing ${c.id} drawn at (${c.x}, ${c.z})`);
  }

  // Laurel Gate Stone Arch landmark must be drawn at (-28, 6).
  const arch = LANDMARKS.gatewayArch;
  assert.ok(
    ctx.fills.some((f) => Math.hypot(f.cx - arch.x, f.cz - arch.z) < 2 && f.fillStyle === '#a59c87'),
    'Expected Laurel Gate Stone Arch landmark drawn at (-28, 6)'
  );

  // None of Siversk's hardcoded crossings or pads may appear on Laurel Gate!
  const hasSiverskCentralBridge = ctx.fills.some(
    (f) => Math.abs(f.cx) < 1 && Math.abs(f.cz) < 1 && Math.abs(f.w - 20) < 1 && Math.abs(f.h - 92) < 1
  );
  const hasSiverskPontoon = ctx.fills.some(
    (f) => Math.abs(f.cx - PONTOON_BOUNDS.centerX) < 1 &&
      Math.abs(f.cz - (PONTOON_BOUNDS.minZ + PONTOON_BOUNDS.maxZ) * 0.5) < 1 &&
      Math.abs(f.h - (PONTOON_BOUNDS.maxZ - PONTOON_BOUNDS.minZ)) < 1
  );
  const hasSiverskWesternFord = ctx.fills.some(
    (f) => Math.abs(f.cx - FORD_BOUNDS.centerX) < 1 && Math.abs(f.cz) < 1 && Math.abs(f.w - 19) < 1 && Math.abs(f.h - 88) < 1
  );
  const hasSiverskTownPad = ctx.fills.some(
    (f) => Math.abs(f.cx - (-49)) < 1 && Math.abs(f.cz - (-133)) < 1 && Math.abs(f.w - 262) < 1
  );

  assert.equal(hasSiverskCentralBridge, false, 'Laurel Gate must NOT draw Siversk central steel bridge at (0, 0)');
  assert.equal(hasSiverskPontoon, false, 'Laurel Gate must NOT draw Siversk east pontoon at x=276');
  assert.equal(hasSiverskWesternFord, false, 'Laurel Gate must NOT draw Siversk western ford at (-312, 0)');
  assert.equal(hasSiverskTownPad, false, 'Laurel Gate must NOT draw Siversk town square pad at (-49, -133)');
});

test('#1013 Laurel Gate order map overprints all 5 oriented crossings and omits Siversk overprints', () => {
  const ctx = createRecordingCtx();
  drawOrderTerrain(ctx, makeMinimalState('deploy'), 'orelia');

  for (const c of CROSSINGS) {
    const expectedX = c.x - MAP_BOUNDS.minX;
    const expectedY = c.z - MAP_BOUNDS.minZ;
    const overprinted = ctx.rects.some(
      (r) => Math.abs(r.tx - expectedX) < 0.5 && Math.abs(r.ty - expectedY) < 0.5 &&
        Math.abs(r.rot - c.yaw) < 1e-6 && Math.abs(r.w - c.length) < 0.5 && Math.abs(r.h - c.width) < 0.5
    );
    assert.ok(overprinted, `Expected order map to overprint Laurel crossing ${c.id}`);
  }

  // Must NOT draw Siversk's unrotated BRIDGE_BOUNDS / FORD_BOUNDS / PONTOON_BOUNDS rects.
  for (const lane of [FORD_BOUNDS, BRIDGE_BOUNDS, PONTOON_BOUNDS]) {
    const sx = lane.minX - MAP_BOUNDS.minX;
    const sy = lane.minZ - MAP_BOUNDS.minZ;
    const sw = lane.maxX - lane.minX;
    const sh = lane.maxZ - lane.minZ;
    const found = ctx.rects.some(
      (r) => r.tx === 0 && r.ty === 0 &&
        Math.abs(r.x - sx) < 0.5 && Math.abs(r.y - sy) < 0.5 &&
        Math.abs(r.w - sw) < 0.5 && Math.abs(r.h - sh) < 0.5
    );
    assert.equal(found, false, `Laurel Gate order map must NOT overprint Siversk ${lane.id}`);
  }
});

test('Laurel deployment front switches banks in the final chapter even on the same canvas', () => {
  const ctx = createRecordingCtx();
  for (const chapter of [3, 4]) {
    drawOrderTerrain(ctx, {...makeMinimalState('deploy'), campaign:{chapter}}, 'orelia');
    const zone = setupZoneFor('orelia',chapter);
    const frontX = (chapter === 4 ? zone.minX : zone.maxX) - MAP_BOUNDS.minX;
    assert.deepEqual(ctx.fronts.at(-1), [[frontX, zone.minZ-MAP_BOUNDS.minZ], [frontX, zone.maxZ-MAP_BOUNDS.minZ]]);
  }
});

test('#1013 Siversk Canvas2D fallback remains untouched and still draws its 3 crossings', () => {
  const script = `
    process.env.CONTACT_FRONT_MAP = 'siversk';
    require('./src/game/runSimCli.js');
    const { drawFieldMap } = require('./src/game/fieldMap.js');
    const { MAP_BOUNDS } = require('./src/game/mapData.js');
    let cur = []; const fills = [];
    const ctx = {
      canvas: { width: 960, height: 640 }, fillStyle: '', strokeStyle: '', lineWidth: 1,
      save() {}, restore() {}, clip() {}, setLineDash() {}, beginPath() { cur = []; },
      moveTo(x,y) { cur.push([x,y]); }, lineTo(x,y) { cur.push([x,y]); },
      arc() {}, closePath() {}, fillRect() {}, stroke() {},
      createRadialGradient() { return { addColorStop() {} }; },
      fill() {
        if (cur.length >= 3) {
          const xs = cur.map(p => p[0]), zs = cur.map(p => p[1]);
          fills.push({
            cx: (Math.min(...xs)+Math.max(...xs))/2 + MAP_BOUNDS.minX,
            cz: (Math.min(...zs)+Math.max(...zs))/2 + MAP_BOUNDS.minZ,
            w: Math.max(...xs)-Math.min(...xs), h: Math.max(...zs)-Math.min(...zs)
          });
        }
      }
    };
    drawFieldMap(ctx, {
      _latestState: { phase: 'battle', vls: [], craters: [], units: [], smokes: [], buildings: [], forests: [], props: [] },
      camTarget: { x: 0, y: 0, z: 0 }, camYaw: 0, camHeight: 640, renderStyle: 'chart',
      playerFaction: 'orelia', inMenu: true, selectedUnitIds: new Set(), vfxItems: [], _isUnitVisibleToPlayer: () => false
    }, (x, y, z, out) => { out[0] = x - MAP_BOUNDS.minX; out[1] = z - MAP_BOUNDS.minZ; return true; }, 960, 640);
    const hasBridge = fills.some(f => Math.abs(f.cx) < 1 && Math.abs(f.cz) < 1 && Math.abs(f.w - 20) < 1 && Math.abs(f.h - 92) < 1);
    const hasFord = fills.some(f => Math.abs(f.cx + 312) < 1 && Math.abs(f.cz) < 1 && Math.abs(f.w - 19) < 1 && Math.abs(f.h - 88) < 1);
    const hasPontoon = fills.some(f => Math.abs(f.cx - 276) < 1 && Math.abs(f.cz - 4) < 1 && Math.abs(f.h - 88) < 1);
    if (!hasBridge || !hasFord || !hasPontoon) {
      throw new Error('Missing Siversk crossings: ' + JSON.stringify({ hasBridge, hasFord, hasPontoon }));
    }
  `;
  execFileSync(process.execPath, ['-e', script], { cwd: ROOT, stdio: 'pipe' });
});

test('#1017 build_dist.mjs _headers uses short revalidating cache TTL for unversioned /assets/audio/*', async () => {
  const { buildHeadersContent } = await import('../../scripts/build_dist.mjs');
  const prodHeaders = buildHeadersContent(false);
  const soloHeaders = buildHeadersContent(true);

  assert.match(soloHeaders, /X-Robots-Tag: noindex, nofollow/);
  assert.doesNotMatch(prodHeaders, /X-Robots-Tag:/);

  // Parse Cloudflare _headers blocks into { path -> [headerLines] }
  const parseBlocks = (text) => {
    const blocks = new Map();
    let current = null;
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trimEnd();
      if (!line.trim()) { current = null; continue; }
      if (!line.startsWith(' ')) {
        current = line.trim();
        blocks.set(current, []);
      } else if (current) {
        blocks.get(current).push(line.trim());
      }
    }
    return blocks;
  };

  const blocks = parseBlocks(prodHeaders);
  assert.ok(blocks.has('/assets/audio/*'), '_headers must have a /assets/audio/* rule');
  const audioCc = blocks.get('/assets/audio/*').find((h) => h.startsWith('Cache-Control:'));
  assert.equal(audioCc, 'Cache-Control: public, max-age=300, must-revalidate');

  // No audio rule may keep 7-day / 30-day stale-while-revalidate or immutable caching.
  for (const [route, headers] of blocks.entries()) {
    if (!route.startsWith('/assets/audio/')) continue;
    for (const h of headers) {
      if (!h.startsWith('Cache-Control:')) continue;
      assert.doesNotMatch(h, /stale-while-revalidate|immutable|max-age=604800|max-age=3600/, `Stale cache policy on ${route}: ${h}`);
    }
  }

  // Content-Type rules remain intact for radio and contact clips + manifest.
  assert.ok(blocks.get('/assets/audio/radio/*.ogg')?.includes('Content-Type: audio/ogg'));
  assert.ok(blocks.get('/assets/audio/radio/*.m4a')?.includes('Content-Type: audio/mp4'));
  assert.ok(blocks.get('/assets/audio/contact/*.ogg')?.includes('Content-Type: audio/ogg'));
  assert.ok(blocks.get('/assets/audio/contact/*.m4a')?.includes('Content-Type: audio/mp4'));
  assert.ok(blocks.get('/assets/audio/radio/manifest.json')?.includes('Content-Type: application/json; charset=utf-8'));

  // Fingerprinted models & runtime remain immutable.
  assert.ok(blocks.get('/assets/models/*.glb')?.includes('Cache-Control: public, max-age=31536000, immutable'));
  assert.ok(blocks.get('/runtime/*')?.includes('Cache-Control: public, max-age=31536000, immutable'));
});

test('#1019 build_offline.mjs cleans stale files in playtest/ safely before rebuilding', async (t) => {
  const { cleanOfflineDir, buildOffline, OFFLINE_COPY_LIST } = await import('../../scripts/build_offline.mjs');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-offline-clean-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  // 1. Safety guard rejects directories outside rootDir or not named playtest.
  const decoyDir = path.join(tmpRoot, 'assets');
  fs.mkdirSync(decoyDir, { recursive: true });
  fs.writeFileSync(path.join(decoyDir, 'keep.txt'), 'safe');
  await assert.rejects(() => cleanOfflineDir(tmpRoot, decoyDir), /Refusing to clean unsafe/);
  await assert.rejects(() => cleanOfflineDir(tmpRoot, tmpRoot), /Refusing to clean unsafe/);
  await assert.rejects(() => cleanOfflineDir(tmpRoot, path.join(tmpRoot, '..', 'playtest')), /Refusing to clean unsafe/);
  await assert.rejects(() => cleanOfflineDir(tmpRoot, path.join(tmpRoot, 'nested', 'playtest')), /Refusing to clean unsafe/);
  assert.ok(fs.existsSync(path.join(decoyDir, 'keep.txt')), 'Rejected cleanup must never touch existing files');

  // 2. Full buildOffline removes pre-existing stale files (deleted wav, old glb.js, stray root file) and writes fresh output.
  for (const rel of OFFLINE_COPY_LIST) {
    const full = path.join(tmpRoot, rel);
    if (path.extname(rel)) {
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, '/* fixture */');
    } else {
      fs.mkdirSync(full, { recursive: true });
    }
  }
  fs.mkdirSync(path.join(tmpRoot, 'assets/audio/radio'), { recursive: true });
  fs.writeFileSync(path.join(tmpRoot, 'assets/audio/radio/manifest.json'), JSON.stringify({ samples: [] }));
  fs.mkdirSync(path.join(tmpRoot, 'assets/textures/terrain'), { recursive: true });
  fs.writeFileSync(path.join(tmpRoot, 'assets/textures/terrain/ground.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  fs.mkdirSync(path.join(tmpRoot, 'assets/models'), { recursive: true });
  fs.writeFileSync(path.join(tmpRoot, 'assets/models/fresh_unit.glb'), Buffer.from('glTF'));
  fs.mkdirSync(path.join(tmpRoot, 'node_modules/three'), { recursive: true });
  fs.writeFileSync(path.join(tmpRoot, 'node_modules/three/LICENSE'), 'MIT');
  fs.mkdirSync(path.join(tmpRoot, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(tmpRoot, 'scripts/localAssets.js'), 'export const local = true;');
  fs.writeFileSync(path.join(tmpRoot, 'src/app.js'), 'console.log(__AUDIO_MANIFEST__);');
  fs.writeFileSync(
    path.join(tmpRoot, 'index.html'),
    '<!doctype html><script type="importmap">{}</script><script type="module" src="./src/app.js"></script>'
  );

  // Seed stale files inside playtest/ before running buildOffline.
  const outDir = path.join(tmpRoot, 'playtest');
  fs.mkdirSync(path.join(outDir, 'assets/models'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'assets/audio'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'battlefield.wav'), 'stale-wav');
  fs.writeFileSync(path.join(outDir, 'assets/models/deleted_unit.glb.js'), 'stale-model');
  fs.writeFileSync(path.join(outDir, 'assets/audio/removed_clip.ogg'), 'stale-audio');

  await buildOffline({ rootDir: tmpRoot });

  // Stale files must be completely gone.
  assert.equal(fs.existsSync(path.join(outDir, 'battlefield.wav')), false, 'Stale battlefield.wav must be removed');
  assert.equal(fs.existsSync(path.join(outDir, 'assets/models/deleted_unit.glb.js')), false, 'Stale .glb.js must be removed');
  assert.equal(fs.existsSync(path.join(outDir, 'assets/audio/removed_clip.ogg')), false, 'Stale audio file must be removed');

  // Fresh build outputs must exist.
  assert.ok(fs.existsSync(path.join(outDir, 'index.html')));
  assert.ok(fs.existsSync(path.join(outDir, 'game.js')));
  assert.ok(fs.existsSync(path.join(outDir, 'terrain.js')));
  assert.ok(fs.existsSync(path.join(outDir, 'THREE-LICENSE.txt')));
  assert.ok(fs.existsSync(path.join(outDir, 'assets/models/fresh_unit.glb.js')));
});

test('local preview rejects invalid file paths and keeps serving the aircraft report', {timeout:10000}, async t => {
  const {spawn} = require('node:child_process');
  const {once} = require('node:events');
  const preview = spawn(process.execPath, ['server.js'], {
    cwd: ROOT, env:{...process.env, PORT:'0'}, stdio:['ignore','pipe','inherit']
  });
  t.after(() => preview.kill());
  const [line] = await once(preview.stdout, 'data');
  const base = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  for (const path of ['/%00', '/%zz']) {
    assert.equal((await fetch(base + path, {method:'HEAD'})).status, 400);
  }
  const hit = await fetch(base + '/aircraft/impact.wav', {method:'HEAD'});
  assert.equal(hit.status, 200);
  assert.equal(hit.headers.get('content-type'), 'audio/wav');
});
