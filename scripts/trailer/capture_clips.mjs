#!/usr/bin/env node
// node scripts/trailer/capture_clips.mjs [--clips=2,3] [--url=http://127.0.0.1:4173] [--out=...]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WIDTH = 1920, HEIGHT = 1080, FPS = 30;
const clips = [
  ['01_map_siversk_flyover', 240],
  ['02_cc_deploy_los', 270],
  ['03_boarding_mechanized', 300],
  ['04_sculpted_squad_cover', 300],
  ['05_living_battle_combat', 510],
  ['06_studio_showcase', 180],
];

function options() {
  const args = { clips: '1,2,3,4,5,6', url: 'http://127.0.0.1:4173', out: resolve(import.meta.dirname, '../../playtest/clips') };
  for (const arg of process.argv.slice(2)) {
    const match = /^--(clips|url|out)=(.+)$/.exec(arg);
    if (!match) throw new Error('Invalid option: ' + arg);
    args[match[1]] = match[2];
  }
  if (!/^[1-6](,[1-6])*$/.test(args.clips)) throw new Error('Expected --clips=1,2,...,6');
  const url = new URL(args.url);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Expected an HTTP(S) server');
  url.searchParams.set('map', 'siversk');
  url.searchParams.set('renderWorker', '0'); // This tool directly manipulates Three objects.
  return { url, out: resolve(args.out), ids: new Set(args.clips.split(',').map(Number)) };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const profile = '/tmp/ic-trailer-chrome-' + process.pid;
let chrome, encoder, socket, browserLog, interrupted = false;

async function launchChrome() {
  mkdirSync(profile, { mode: 0o700 }); // Never reuse or delete somebody else's profile.
  chrome = spawn('/usr/bin/google-chrome-stable', [
    '--headless=new', '--use-gl=angle',
    '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist',
    '--window-size=1920,1080', '--force-device-scale-factor=1', '--hide-scrollbars',
    '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let failure;
  browserLog = '';
  chrome.stderr.on('data', data => { browserLog = (browserLog + data).slice(-3000); });
  chrome.on('error', error => { failure = error; });
  const deadline = Date.now() + 30000;
  while (!interrupted && Date.now() < deadline && chrome.exitCode === null && !chrome.signalCode) {
    if (failure) throw failure;
    try {
      const port = parseInt(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8'), 10);
      const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2000) });
      const page = (await response.json()).find(t => t.type === 'page' && t.url === 'about:blank');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* The port file and the page target appear asynchronously. */ }
    await sleep(100);
  }
  throw new Error('Chrome did not expose its page target. ' + browserLog);
}

async function connect(endpoint) {
  // Screenshots are already PNGs. Avoid compressing the multi-megabyte
  // protocol messages again on the local DevTools connection.
  const ws = socket = new WebSocket(endpoint);
  const pending = new Map(), errors = [];
  let serial = 0;
  function rejectAll(error) {
    for (const p of pending.values()) p.reject(error);
    pending.clear();
  }
  ws.onclose = e => rejectAll(new Error('Chrome disconnected: ' + e.code + ' ' + e.reason));
  ws.onerror = e => rejectAll(new Error('DevTools socket error: ' + e.message));
  ws.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (id) {
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (error) p.reject(new Error(p.method + ': ' + error.message));
      else p.resolve(result);
      return;
    }
    let message;
    if (method === 'Runtime.exceptionThrown') {
      const e = params.exceptionDetails;
      message = e.exception?.description || e.text;
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      message = params.args.map(v => v.description ?? v.value ?? v.type).join(' ');
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      message = params.entry.text;
    } else if (method === 'Inspector.targetCrashed') {
      rejectAll(new Error('Chrome renderer crashed'));
    }
    if (message !== undefined) {
      errors.push(message);
      console.error('[browser]', message);
    }
  };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DevTools connection timed out')), 15000);
    ws.onopen = () => { clearTimeout(timer); resolve(); };
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Cannot open DevTools')); }, { once: true });
  });
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (interrupted || ws.readyState !== WebSocket.OPEN) return reject(new Error('Capture interrupted'));
      const id = ++serial;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(method + ' timed out'));
      }, 120000);
      pending.set(id, {
        method, resolve: v => { clearTimeout(timer); resolve(v); },
        reject: e => { clearTimeout(timer); reject(e); },
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(fn, ...args) {
    const expression = '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')';
    const { result, exceptionDetails: e } = await send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true, userGesture: true,
    });
    if (e) throw new Error(e.exception?.description || e.text);
    return result.value;
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installClock.toString() + ')()' });
  return { send, evaluate, errors };
}

// Runs before any ES module. Track native requests even during boot so an already
// scheduled game loop cannot leak a real-time tick into the first manual frame.
function installClock() {
  // Seed cosmetic randomness separately from the battle RNG, including Studio FX.
  let seed = 123;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const nativeRAF = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance), realDate = Date.now;
  const queue = new Map();
  let manual = false, time, epoch, serial = 0;
  function schedule(id, entry) {
    entry.handle = nativeRAF(stamp => {
      if (manual || !queue.delete(id)) return;
      entry.fn.call(window, stamp);
    });
  }
  window.requestAnimationFrame = fn => {
    const id = ++serial, entry = { fn };
    queue.set(id, entry);
    if (!manual) schedule(id, entry);
    return id;
  };
  window.cancelAnimationFrame = id => {
    const entry = queue.get(id);
    if (entry && !manual) cancel(entry.handle);
    queue.delete(id);
  };
  window.__captureClock = {
    nativeRAF,
    enterManual() {
      if (manual) return;
      seed = 123;
      time = realNow();
      epoch = realDate() - time;
      manual = true;
      for (const entry of queue.values()) cancel(entry.handle);
      Object.defineProperty(performance, 'now', { configurable: true, value: () => time });
      Date.now = () => Math.round(epoch + time);
    },
    stepMs(ms) {
      if (!manual || !Number.isFinite(ms) || ms < 0) throw new Error('Invalid manual clock step');
      time += ms;
      for (const [id, entry] of [...queue]) {
        if (queue.delete(id)) entry.fn.call(window, time);
      }
    },
    stepFrames(count, fps = 30, substeps = 2) {
      if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(substeps) || substeps < 1 || !(fps > 0))
        throw new Error('Invalid frame step');
      for (let i = 0; i < count * substeps; i++) this.stepMs(1000 / fps / substeps);
    },
    exitManual() {
      if (!manual) return;
      manual = false;
      delete performance.now;
      Date.now = realDate;
      for (const [id, entry] of queue) schedule(id, entry);
    },
  };
}

async function navigate(cdp, url, studio) {
  const { errorText } = await cdp.send('Page.navigate', { url: url.href });
  if (errorText) throw new Error(errorText);
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    try {
      const ready = await cdp.evaluate((href, studio) => {
        if (location.href !== href) return false;
        if (href === 'about:blank') return true;
        if (!window.__captureClock) return false;
        if (studio) return !!window.__studio3d;
        return !!window.__ironCrossingGame?.getRenderer() && !!document.querySelector('#place-battle');
      }, url.href, studio);
      if (ready) return;
    } catch (e) {
      if (!/context.*(destroyed|found)|navigat/i.test(e.message)) throw e;
    }
    await sleep(100);
  }
  throw new Error('No initialized renderer at ' + url);
}

function verifyGPU(studio) {
  const scene = studio ? window.__studio3d : window.__ironCrossingGame.getRenderer();
  if (scene.isWebGL !== true) throw new Error('WebGL unavailable: ' + scene.webglFallbackReason);
  const gl = scene.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  if (!(gl instanceof WebGL2RenderingContext) || gl.isContextLost() || !/Vulkan/i.test(name) ||
      !/9070\s*XT|GFX1201|NAVI48/i.test(name) || /SwiftShader|llvmpipe|lavapipe/i.test(name))
    throw new Error('Expected Radeon RX 9070 XT Vulkan WebGL2, got ' + name);
  if (gl.drawingBufferWidth !== 1920 || gl.drawingBufferHeight !== 1080)
    throw new Error('Unexpected WebGL buffer ' + gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight);
  return name;
}

async function waitForGameReady(cdp, id) {
  await cdp.evaluate(async id => {
    const game = window.__ironCrossingGame, renderer = game.getRenderer();
    if (renderer.isWebGL !== true) throw new Error(renderer.webglFallbackReason);
    const deploy = id === 2 || id === 3;
    document.querySelector('[data-side="orelia"]')?.click();
    const map = new URL(location.href).searchParams.get('map');
    if (map === 'orchard') {
      // Retain First Light's rifle platoon and 60 mm tube. Requisition the
      // off-map HE battery for the pullback or two escorts for the montage.
      game.planForce('orelia', ['otf_command', 'otf_rifle', 'otf_scout', 'otf_support',
        'otf_tank', 'otf_mortar_light', 'otf_mortar_smoke',
        ...(id === 4 ? ['otf_mortar_he'] : ['otf_btr', 'otf_recon'])]);
    }
    // Seed before match creation too (the Axle ambush depends on seed parity).
    const random = Math.random;
    Math.random = () => 123 / 4294967296;
    try {
      if (map === 'orchard') document.querySelector('#btn-deploy-arrange').click();
      else document.querySelector('#place-battle').click();
    }
    finally { Math.random = random; }
    // Pause in the same JS task as launch. Loading time must never change the battle.
    if (!deploy) {
      document.querySelector('#btn-start-battle-now').click();
      document.querySelector('#btn-hud-pause').click();
    }
    const state = game.getState();
    if (state.phase !== (deploy ? 'deploy' : 'battle') || state.playerFaction !== 'orelia')
      throw new Error('Unexpected match or player faction');
    if (state.mapId !== (map === 'siversk' ? 'map01' : map) || state.seed !== 123)
      throw new Error('Unexpected map or match seed ' + state.mapId + '/' + state.seed);
    state.rngState = 123;
    await document.fonts.ready;
    await Promise.all(renderer._gltfPromises.values());
    for (let i = 0; i < 10; i++) {
      renderer._redraw = true;
      await new Promise(requestAnimationFrame);
    }
    await Promise.all(renderer._gltfPromises.values());
    if (state.tick !== (deploy ? 0 : 1) || renderer._soldierRigTemplates.size < 2) throw new Error('Warmup failed or soldier rigs missing');
    window.__captureClock.enterManual();
    // Reset the controller accumulator and establish a 25 ms phase offset. Each
    // pair of RAFs then advances one sim tick on its first half, away from rounding boundaries.
    game.setActive(false);
    game.setActive(true);
    if (!deploy) document.querySelector('#btn-hud-pause').click();
    window.__captureClock.stepMs(0);
    window.__captureClock.stepMs(25);
  }, id);
}

// The page owns the authoritative sim and renderer. All orders go through the
// same controller callbacks as the HUD, including replay, audio and radio events.
function prepareBattle(id) {
  const game = window.__ironCrossingGame, r = game.getRenderer(), state = game.getState();
  const clock = window.__captureClock;
  const orchard = state.mapId === 'orchard', axle = state.mapId === 'axle';
  // Broaden the perspective for the long sight lines without changing the
  // camera height or the command-scale model LOD.
  if (id !== 1) {
    r.perspCamera.fov = id === 5 ? 45 : id === 2 ? 44 : id === 3 ? 38 : id === 6 ? 40 : 32;
    r.perspCamera.updateProjectionMatrix();
  }
  const unit = type => {
    const u = state.units.find(u => u.typeId === type || (u.isConvoy && u.truckNumber === Number(type)));
    if (!u) throw new Error('Missing preset unit ' + type);
    return u;
  };
  const select = (...types) => r.callbacks.onSelectUnits(types.map(t => unit(t).id));
  const click = selector => {
    const el = document.querySelector(selector);
    if (!el || el.disabled) throw new Error('Control unavailable: ' + selector);
    el.click();
  };
  const order = (type, x, z, queue = false) => {
    select(type);
    r.callbacks.onRightClickOrder({ x, z, queue, facingYaw: Math.PI });
  };
  const target = (cmd, x, z, enemy) => {
    click('[data-cmd="' + cmd + '"]');
    if (r.targetingMode !== cmd) throw new Error('Failed targeting ' + cmd);
    r.callbacks.onWorldClick({ x, z, targetUnitId: enemy && unit(enemy).id });
  };
  const advance = (type, x, z, cmd = 'ATTACK_MOVE') => {
    select(type);
    target(cmd, x, z);
  };
  const stage = positions => {
    for (const [type, [x, z]] of Object.entries(positions)) {
      const u = unit(type), yaw = u.faction === 'orelia' ? Math.PI : 0;
      const y = r._atmosphere.getSurfaceY(x, z);
      for (const s of u.soldiers) {
        s.worldX += x - u.x;
        s.worldZ += z - u.z;
      }
      Object.assign(u, { x, y, z, hullYaw: yaw, turretYaw: yaw, targetFacingYaw: yaw,
        microCoverCache: null, spottedByOrelia: true, spottedBySeveria: true });
      const rec = r._unitRecords.get(u.id);
      rec.initializedPos = false;
      rec.motion = null;
    }
    if (id >= 4) {
      // Keep the staged cast visible after simCore recomputes spotting. Combat
      // still performs its own LOS and obstruction tests before firing.
      const cast = Object.keys(positions).map(unit);
      const sync = r.syncState.bind(r);
      r.syncState = (snapshot, options) => {
        for (const u of cast) if (u.alive) u.spottedByOrelia = u.spottedBySeveria = true;
        sync(snapshot, options);
      };
    }
    r.syncState(state);
  };
  window.__shot = { r, state, unit, select, order, click, target, advance };
  if (id === 1 || id === 4 || id === 6) {
    const style = document.createElement('style');
    style.textContent = `.game-hud, .game-hud-layer, .brief-modal, #game-briefing-modal, .field-coach, .game-radio-feed {
      opacity: 0 !important; pointer-events: none !important;
    }`;
    document.head.append(style);
    r.hudCanvas.style.opacity = '0';
    r.vlsGroup.visible = false;
    for (const rec of r._unitRecords.values()) {
      rec.selRing.material.visible = rec.outerSelRing.material.visible = false;
    }
  }
  if (id === 1) {
    stage({ otf_tank: [-4, 118], otf_btr: [5, 134], otf_scout: [-20, 97] });
    order('otf_tank', -3, 36);
    order('otf_btr', 3, 48);
    advance('otf_scout', -18, 72);
    select();
    const wreck = r._atmosphere.registerWreck('roadside', { x: -14.4, z: 64 }, { radius: 1.5 });
    Object.assign(wreck, { age: 60, intensity: .35 });
    clock.stepFrames(10);
  }
  // Keep a record of actual renderer events for the take, including pre-roll.
  const evidence = window.__shot.events = [];
  const consume = r.consumeEvents.bind(r);
  r.consumeEvents = events => {
    for (const e of events) evidence.push({ ...e, frame: window.__shot.frame ?? -1 });
    return consume(events);
  };
  const deploy = layout => {
    for (const [type, [x, z]] of Object.entries(layout)) order(type, x, z);
  };
  const reinforce = (type, hp) => Object.assign(unit(type), { hp, maxHp: hp });
  if (id === 2) {
    const bar = document.querySelector('#game-deploy-bar');
    const badge = bar.querySelector('.badge');
    if (bar.hidden || bar.querySelectorAll('[data-deploy-preset]').length !== 3 ||
        !badge?.checkVisibility({ opacityProperty: true }) || !/TACTICAL DEPLOYMENT/i.test(badge.textContent) ||
        /close combat/i.test(bar.textContent)) throw new Error('Unexpected deployment UI: ' + bar.textContent);
    deploy({ otf_scout: [-54, 224], otf_atgm: [49, 228], otf_engineer: [-40, 253] });
    select('otf_tank');
    clock.stepFrames(2);
  }
  if (id === 3) {
    deploy({ otf_command: [-24, 238], otf_breach: [21, 234], otf_support: [33, 224],
      otf_scout: [-34, 214], otf_atgm: [-36, 231], otf_engineer: [12, 246],
      otf_recon: [-5, 237], otf_btr: [2, 218], otf_rifle: [-22.15, 226], otf_tank: [13, 224] });
    clock.stepFrames(2);
    click('#btn-start-battle-now');
    clock.stepFrames(3);
    if (state.phase !== 'battle' || unit('otf_btr').seats !== 8 || unit('otf_rifle').aliveCount !== 7)
      throw new Error('Invalid transport setup');
  }
  if (orchard) {
    stage({
      ...(id === 6 && { otf_btr: [-3, 57], otf_recon: [4, 70] }),
      otf_command: [-26, 43], otf_scout: [26, 38], otf_support: [-15, 66],
      otf_rifle: [-15, 33], otf_tank: [3, 46],
      sga_command: [-30, -10], sga_rifle: [-13, -8], sga_scout: [24, -7],
      sga_support: [16, -25], sga_tank: [-3, -34],
    });
    unit('otf_rifle').morale = 100;
    reinforce('otf_tank', 900);
    reinforce('sga_tank', 900);
    order('otf_tank', 3, -10);
    advance('otf_command', -32, 6, 'FAST_MOVE');
    advance('otf_scout', 29, 2, 'FAST_MOVE');
    advance('otf_rifle', -15, 25, 'FAST_MOVE');
    advance('otf_support', -18, 37);
    if (id === 6) {
      order('otf_btr', -3, 7);
      order('otf_recon', 4, 20);
      target('OFFMAP_SMOKE', 26, -12);
      advance('otf_mortar_light', -15, -9, 'FIRE');
      select();
      clock.stepFrames(122);
    } else {
      select();
      clock.stepFrames(8);
    }
  }
  if (id === 5) {
    // Join an engagement already in progress. The commander only reassesses
    // counterattacks after 45s. A captured north ramp gives it a real objective.
    state.tick = 1378; // First planning tick after 45 seconds.
    state.timeSec = state.tick / 30;
    state.factions.severia.offmap.smokeCooldown = 6;
    Object.assign(state.vls[1], { owner: 'orelia', capture: 100 });
    stage({
      otf_tank: [1, 23], otf_atgm: [-6, 42], otf_rifle: [-5, 30], otf_breach: [6, 43],
      otf_command: [-17, 64], otf_btr: [4, 66], otf_support: [-151, 39],
      otf_scout: [-314, 53], otf_engineer: [-296, 61], otf_recon: [-291, 48],
      sga_tank: [0, -45], sga_ifv: [4, -19], sga_rifle: [-6, -34], sga_support: [-18, -74],
      sga_command: [16, -83], sga_atgm: [37, -58], sga_breach: [-147, -61],
      sga_recon: [-291, -55], sga_scout: [-313, -42], sga_engineer: [-327, -54],
    });
    for (const t of ['otf_tank', 'sga_tank']) reinforce(t, 1200);
    for (const t of ['otf_btr', 'otf_recon', 'sga_recon']) reinforce(t, 540);
    Object.assign(unit('sga_ifv'), { hp: 12, weaponCooldown: 1.6, smokeCooldown: 2 });
    Object.assign(unit('sga_tank'), { targetUnitId: unit('otf_tank').id, weaponCooldown: .12 });
    unit('otf_tank').weaponCooldown = .54;
    unit('otf_atgm').atgmCooldown = .35;
    unit('otf_btr').weaponCooldown = 1.65;
    select('otf_atgm');
    target('FIRE', 4, -19, 'sga_ifv');
    select('otf_tank');
    target('FIRE', 0, -45, 'sga_tank');
    order('otf_rifle', -4, -61);
    order('otf_breach', 5, -54);
    order('otf_btr', 3, 31);
    order('otf_command', -6, 12);
    advance('otf_scout', -313, -35, 'FAST_MOVE');
    advance('otf_engineer', -306, -46, 'FAST_MOVE');
    select('otf_tank');
  }
  if (axle) {
    stage({
      1: [-3, 80], 2: [4, 95], 3: [10, 110],
      otf_ifv: [-8, 61], otf_cavalry: [15, 58], otf_rifle: [-23, 51],
      otf_scout: [21, 42], otf_command: [-12, 76], otf_engineer: [20, 81],
      sga_rifle: [-45, 27], sga_support: [15, 22], sga_command: [-14, 15],
      sga_recon: [-41, 37], sga_scout: [45, 37], sga_cavalry: [47, 23],
      sga_breach: [-10, 5], sga_engineer: [18, 4], sga_ifv: [-56, 12],
    });
    for (const t of state.units.filter(u => u.isConvoy)) {
      t.nextStop = 2;
      t.hp = t.maxHp = 500;
    }
    // The lead truck must be approaching the Fork, not returning to the farm.
    Object.assign(state.vls[0], { owner: 'orelia', capture: 100 });
    reinforce('otf_ifv', 620);
    Object.assign(unit('sga_recon'), { hp: 10, smokeCooldown: 5 });
    select('otf_ifv');
    target('FIRE', -41, 37, 'sga_recon');
    target('OFFMAP_SMOKE', 35, 28);
    target('OFFMAP_HE', -43, 23);
    advance('otf_rifle', -33, 32, 'FAST_MOVE');
    order('otf_cavalry', 54, 19);
    select();
    clock.stepFrames(90);
    for (const t of state.units.filter(u => u.isConvoy)) {
      click('.driver[data-number="' + t.truckNumber + '"] [data-driver="west"]');
    }
    clock.stepFrames(10);
    window.__shot.trucks = state.units.filter(u => u.isConvoy).map(u => [u, u.z]);
  }
}

// [normalized time, x, z, height, yaw]. Use time-weighted Catmull-Rom
// tangents, with zero velocity at holds, extrema and the two endpoints.
function evalCameraTrack(keyframes, tNorm) {
  const keys = keyframes.map(k => [...k]);
  for (let i = 1; i < keys.length; i++) {
    const prev = keys[i - 1][4], delta = keys[i][4] - prev;
    keys[i][4] = prev + Math.atan2(Math.sin(delta), Math.cos(delta));
  }
  const t = Math.max(0, Math.min(1, tNorm));
  const i = keys.findLastIndex(k => k[0] <= t);
  if (i === keys.length - 1) return keys[i].slice(1);
  const a = keys[i], b = keys[i + 1], span = b[0] - a[0], u = (t - a[0]) / span;
  function tangent(j, k) {
    const p = keys[j - 1], q = keys[j], n = keys[j + 1];
    if (!p || !n || (q[k] - p[k]) * (n[k] - q[k]) <= 0) return 0;
    const slope = (n[k] - p[k]) / (n[0] - p[0]);
    if (k !== 3 || keyframes === tracks[1]) return span * slope;
    // Limit vertical velocity at either end of a short hold so the steep
    // pullback cannot drag the preceding close-up below its minimum.
    const limit = 2 * Math.min(Math.abs((q[k] - p[k]) / (q[0] - p[0])),
      Math.abs((n[k] - q[k]) / (n[0] - q[0])));
    return span * Math.sign(slope) * Math.min(Math.abs(slope), limit);
  }
  return [1, 2, 3, 4].map(k => a[k] + (b[k] - a[k]) * u * u * (3 - 2 * u)
    + u * (1 - u) * ((1 - u) * tangent(i, k) - u * tangent(i + 1, k)));
}

const tracks = {
  1: [[0, 138, 112, 54, .48], [.28, 32, 54, 42, .52], [.54, 0, -2, 36, .58],
      [.78, -24, -84, 48, .28], [1, -82, -152, 68, -.18]],
  2: [[0, 1, 243, 134, -.16], [73/269, -9, 228, 114, -.09], [133/269, -14, 212, 104, -.04],
      [205/269, -7, 201, 109, .07], [1, 0, 207, 112, .14]],
  3: [[0, -3, 225, 56, -.24], [85/299, -5, 222, 54, -.16], [135/299, -4, 221, 56, -.12],
      [226/299, 0, 203, 88, .05], [1, 1, 183, 104, .22]],
  4: [[0, -9, 17, 74, -.34], [64/299, -7, 19, 56, -.12], [105/299, -12, 22, 38, .1],
      [143/299, -15, 25, 18, .32], [188/299, -15, 25, 15.5, -.1], [221/299, -15, 24, 18, -.34],
      [269/299, -9, 8, 64, -.17], [1, -4, 0, 84, .13]],
  5: [[0, 6, 11, 82, -.44], [70/509, -5, -9, 91, -.15], [115/509, -56, -4, 104, .08],
      [170/509, -199, 13, 112, .24], [223/509, -299, 12, 101, .4],
      [264/509, -312, -26, 90, .19], [310/509, -232, -52, 104, -.23],
      [374/509, -61, -58, 112, -.36], [422/509, -7, -48, 93, -.22],
      [1, 7, -58, 83, .35]],
  orchard: [[0, -24, -1, 84, -.47], [1, 6, 11, 98, .07]],
  axle: [[0, 13, 66, 96, .42], [.6, -6, 54, 88, .09], [1, -21, 42, 104, -.19]],
};

function battleFrame(id, f, camera) {
  const shot = window.__shot;
  shot.frame = f;
  const { r, state, unit, select, order, click, advance, target, events } = shot;
  if (id === 2) {
    if (f === 43) {
      if (!unit('otf_rifle').holdFire || !unit('otf_rifle').deployProne) throw new Error('Ambush Line click missed');
      // Preserve the ambush stance and regroup the distant files at the two checkpoints.
      for (const [type, x, z] of [['otf_rifle', -42, 232], ['otf_breach', 19, 217],
        ['otf_command', -6, 222], ['otf_tank', -6, 238], ['otf_recon', 28, 238], ['otf_atgm', -54, 215],
        ['otf_scout', 54, 218], ['otf_btr', 6, 234]]) order(type, x, z);
      select('otf_rifle');
    }
    if (f === 126 && (!r._deployPreview?.coverSpots?.some(s => s.inMicroCover) ||
        !['high', 'medium'].includes(r._deployPreview.coverQuality))) throw new Error('Missing drag cover preview');
    if ([157, 184, 220].includes(f) && (!r._rightDrag?.dragged || !(r._deployPreview?.losArc?.rays.length > 0)))
      throw new Error('Missing LOS drag preview');
    if (f === 235) {
      if (state.phase !== 'battle') throw new Error('Start Battle click missed');
      advance('otf_rifle', -19, 75);
      advance('otf_command', -9, 82);
      advance('otf_breach', 14, 69, 'FAST_MOVE');
      order('otf_btr', 3, 37);
      order('otf_tank', -4, 48);
      select('otf_rifle', 'otf_command', 'otf_btr', 'otf_tank', 'otf_breach');
    }
  }
  if (id === 3) {
    const btr = unit('otf_btr'), rifle = unit('otf_rifle');
    if (f === 58) {
      const tip = document.querySelector('#transport-hover-tip');
      if (tip.hidden || tip.dataset.tone !== 'good' || !tip.textContent.includes('0/8'))
        throw new Error('Missing eligible 0/8 boarding tooltip');
    }
    if (f === 75 && (rifle.boardTargetId !== btr.id || rifle.order !== 'FAST_MOVE'))
      throw new Error('Boarding approach did not start');
    if (btr.passengerId === rifle.id && !shot.boarded) {
      shot.boarded = f;
      select('otf_btr');
    }
    if (f === 130) {
      const row = document.querySelector('#platoon [data-unit="' + btr.id + '"]');
      if (!(shot.boarded >= 118 && shot.boarded <= 129) || btr.passengerId !== rifle.id || rifle.aliveCount !== 7 || !row.textContent.includes('7/8 · Rifles') ||
          document.querySelectorAll('.seat-pip.is-filled').length !== 7)
        throw new Error('Missing loaded carrier: ' + row.textContent + ' boarded=' + shot.boarded);
    }
    if (f === 135) {
      for (const [type, x] of [['otf_btr', 0], ['otf_tank', 5], ['otf_recon', -5]]) {
        order(type, x, 30);
        order(type, x, -20, true);
      }
      for (const [type, x] of [['otf_command', -18], ['otf_breach', 16], ['otf_support', 27], ['otf_scout', -33]])
        advance(type, x, 82, 'FAST_MOVE');
      select('otf_btr', 'otf_tank', 'otf_recon');
      target('OFFMAP_SMOKE', -8, 135);
    }
    if (f === 299 && (btr.passengerId !== rifle.id || btr.z >= 200 || !state.smokes.length))
      throw new Error('Missing loaded advance or screen');
  }
  if (id === 4) {
    // Time the crew and off-map battery separately for their different flight times.
    if (f === 93) {
      advance('otf_mortar_light', -13, -6, 'FIRE');
      select();
    }
    if (f === 125) {
      select('otf_command');
      click('[data-tool="RALLY"]');
      select();
    }
    if (f === 138) target('OFFMAP_HE', -26, -12);
    if (f === 145) target('OFFMAP_SMOKE', 17, -9);
    if (f === 215 && (!unit('otf_rifle').soldiers.some(s => s.inMicroCover) ||
        !events.some(e => e.type === 'TRACER' && e.unitId === unit('otf_rifle').id && e.frame >= 135)))
      throw new Error('Rifles did not reach sandbag cover');
    if (f === 299 && (!events.some(e => e.type === 'CREW_FIRE' && e.faction === 'orelia') ||
        !state.smokes.length || !events.some(e => e.kind === 'mortar_he' && e.frame >= 225)))
      throw new Error('Missing Orchard mortar impacts');
  }
  if (id === 5) {
    if (f === 2) target('OFFMAP_HE', -12, -76);
    if (f === 121) target('OFFMAP_SMOKE', -6, -22);
    if (f === 195) target('OFFMAP_HE', -23, -84);
    if (f === 218) {
      const car = unit('sga_recon');
      car.hp = 10;
      select('otf_recon');
      target('FIRE', car.x, car.z, 'sga_recon');
    }
    if (f === 288) target('OFFMAP_SMOKE', 14, -59);
    if (f === 355) {
      select('otf_btr');
      click('[data-cmd="POP_SMOKE"]');
      select('otf_tank');
    }
    if (f === 386) target('OFFMAP_HE', 4, -77);
    if ([45, 250, 440].includes(f)) {
      const feed = document.querySelector('.game-radio-feed');
      if (!feed.checkVisibility({ opacityProperty: true }) || !feed.innerText.trim() ||
          !r._radioChatter.getActiveEntries().length) throw new Error('No live radio feed or VHF ticker');
    }
    if (f === 46 || f === 291) {
      const [type, first] = f === 46 ? ['sga_ifv', 25] : ['sga_recon', 220];
      const kill = events.find(e => e.type === 'UNIT_DESTROYED' && e.unitId === unit(type).id);
      if (!(kill?.frame >= first) || !r._atmosphere.wrecks.has(unit(type).id))
        throw new Error('Missing timed wreck: ' + type);
    }
    if (f === 509 && (!events.some(e => e.type === 'AI_REGROUP_COUNTERATTACK') ||
        !events.some(e => e.type === 'AI_SMOKE_WITHDRAW' && e.smokeUsed) ||
        ['otf_tank', 'sga_tank'].some(t => events.filter(e => e.type === 'TRACER' &&
          e.unitId === unit(t).id && e.caliberMm === 125).length < 2)))
      throw new Error('Missing AI response or tank duel');
    if (f === 509 && (state.factions.orelia.offmap.he !== 0 || state.factions.orelia.offmap.smoke !== 4 ||
        !unit('otf_btr').lastSmokeTick)) throw new Error('Support or smoke order failed');
  }
  if (id === 6 && (f === 59 || f === 119)) {
    if (!state.smokes.length || !['TRACER', 'EXPLOSION'].every(type =>
        events.some(e => e.type === type && e.frame >= 0))) throw new Error('Quiet montage segment');
  }
  if (id === 6 && f === 119) {
    if (shot.trucks.length !== 3 || shot.trucks.some(([u, z]) => u.route !== 'west' ||
        u.convoyStatus !== 'moving' || u.z >= z - 2)) throw new Error('Fuel convoy failed to roll');
    if (!r._atmosphere.wrecks.size) throw new Error('No burning wreck at Fork');
  }
  r.framePosition(...camera);
  if ((id === 2 && r.camHeight < 96) || (id === 5 && r.camHeight < 76)) throw new Error('Camera below minimum');
}

async function worldToClient(cdp, x, y, z) {
  return cdp.evaluate((x, y, z) => {
    const { r } = window.__shot;
    const p = r.worldToScreen(x, y ?? r._atmosphere.getSurfaceY(x, z), z);
    const rect = r.canvas.getBoundingClientRect();
    if (!p.visible) throw new Error('World point behind camera');
    return { x: rect.left + p.x * rect.width / r._viewW, y: rect.top + p.y * rect.height / r._viewH };
  }, x, y, z);
}

function createPointer(cdp) {
  let pointer = { x: 960, y: 540 }, dragStart, startButton;
  const ease = t => t * t * (3 - 2 * t);
  const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * ease(t), y: a.y + (b.y - a.y) * ease(t) });
  async function mouse(type, point, button = 'none') {
    pointer = point;
    const buttons = type === 'mouseReleased' ? 0 : button === 'left' ? 1 : button === 'right' ? 2 : 0;
    await cdp.send('Input.dispatchMouseEvent', {
      type, ...point, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1,
    });
  }
  async function click(point, button = 'left') {
    await mouse('mouseMoved', point);
    await mouse('mousePressed', point, button);
    await mouse('mouseReleased', point, button);
  }
  const center = selector => cdp.evaluate(selector => {
    const { unit } = window.__shot;
    if (selector === 'rifle') selector = '#platoon [data-unit="' + unit('otf_rifle').id + '"]';
    const el = document.querySelector(selector), rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    if (!el.contains(document.elementFromPoint(x, y)) || el.disabled) throw new Error('Obscured: ' + selector);
    return { x, y };
  }, selector);
  async function unitPoint(type) {
    const p = await cdp.evaluate(type => {
      const { r, unit } = window.__shot;
      const { x, y, z } = r._unitRecords.get(unit(type).id).displayCenter;
      return [x, y + 1, z];
    }, type);
    return worldToClient(cdp, ...p);
  }
  return async (id, f) => {
    if (id === 2) {
      if (f === 25) await click(await center('#deploy-formations summary'));
      if (f === 40) await click(await center('[data-deploy-preset="plan_west"]'));
      if (f === 70) await click(await center('rifle'));
      if (f === 85) {
        dragStart = await unitPoint('otf_rifle');
        await mouse('mouseMoved', dragStart);
        await mouse('mousePressed', dragStart, 'left');
      }
      if (f > 85 && f <= 128) {
        const end = await worldToClient(cdp, -21, null, 217.5);
        await mouse('mouseMoved', between(dragStart, end, Math.min(1, (f - 85) / 36)), 'left');
        if (f === 128) await mouse('mouseReleased', end, 'left');
      }
      if (f === 138) {
        const point = await worldToClient(cdp, -21, null, 217.5);
        await mouse('mouseMoved', point);
        await mouse('mousePressed', point, 'right');
      }
      if (f > 138 && f < 224) {
        const a = (-47 + 105 * ease((f - 139) / 84)) * Math.PI / 180;
        const radius = 68 * ease(Math.min(1, (f - 138) / 9));
        await mouse('mouseMoved', await worldToClient(cdp, -21 + radius * Math.sin(a), null,
          217.5 - radius * Math.cos(a)), 'right');
      }
      if (f === 224) {
        await mouse('mouseReleased', pointer, 'right');
        dragStart = pointer;
        startButton = await center('#btn-start-battle-now');
      }
      if (f > 224 && f < 234) await mouse('mouseMoved', between(dragStart, startButton, (f - 224) / 10));
      if (f === 234) await click(startButton);
    }
    if (id === 3) {
      if (f === 0) await click(await center('rifle'));
      if (f === 14) dragStart = await unitPoint('otf_rifle');
      if (f >= 14 && f <= 48) await mouse('mouseMoved', between(dragStart, await unitPoint('otf_btr'), (f - 14) / 34));
      if (f === 68) await click(await unitPoint('otf_btr'), 'right');
      if (f === 71) await mouse('mouseMoved', { x: 910, y: 720 });
    }
  };
}

const orbits = [
  // Start, end (exclusive), asset, radius, start/end Y, target Y, start angle, sweep.
  [120, 140, { asset: 'tank', faction: 'orelia' }, 10.6, 3.6, 2.8, 1.25, 26, 58],
  [140, 152, { asset: 'infantry', faction: 'orelia', pose: 'crouched' }, 4.2, 1.75, 1.75, .95, -34, 48],
  [152, 164, { asset: 'infantry', faction: 'severia', pose: 'atgm' }, 4.2, 1.75, 1.75, .95, 38, -48],
  [164, 180, { asset: 'apartment', buildingState: 'rubbled' }, 19.2, 9.4, 7.4, 4.2, -38, 56],
];

async function prepareStudio(orbits) {
  const s = window.__studio3d;
  const style = document.createElement('style');
  style.textContent = `html, body { overflow: clip !important; scrollbar-gutter: auto !important; }
    #panel-studio3d .viewport-frame {
      position: fixed !important; inset: 0 !important; inline-size: 100vw !important;
      block-size: 100vh !important; z-index: 99999 !important; border: 0 !important; border-radius: 0 !important;
    }
    .viewport-hud-top, .viewport-hud-bottom { display: none !important; }`;
  document.head.append(style);
  s.setState({ renderMode: 'studio', autoRotate: false });
  s.controls.autoRotate = s.controls.enableDamping = false;
  s.resize();
  await document.fonts.ready;
  // Prime the exact URLs selected by Studio, without changing the visible asset.
  await Promise.all([...s._gltfCache.values(), ...orbits.map(([, , patch]) =>
    s._loadGltfCached(s._getModelUrl.call({ state: { ...s.state, ...patch } })))]);
  for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
  window.__captureClock.enterManual();
  s._elapsed = 0;
  s._lastTime = performance.now();
}

async function studioFrame(f, [start, end, patch, radius, y0, y1, targetY, angle, sweep]) {
  const s = window.__studio3d;
  if (f === start) {
    const previous = s.assetGroup.children[0];
    s.setState({ ...patch, autoRotate: false });
    const token = s._loadToken;
    await s._loadGltfCached(s._getModelUrl());
    // rebuildAsset installs the clone in a separate Promise.all continuation.
    await new Promise(window.__captureClock.nativeRAF);
    const model = s.assetGroup.children[0];
    if (token !== s._loadToken || model === previous || !model?.userData.isGltfInstance)
      throw new Error('Studio failed to install ' + s._getModelUrl());
  }
  const t = (f - start) / (end - start - 1);
  const a = (angle + sweep * t) * Math.PI / 180;
  s.controls.target.set(0, targetY, 0);
  s.activeCamera.position.set(Math.sin(a) * radius, y0 + (y1 - y0) * t, Math.cos(a) * radius);
  s.controls.update();
  if (f === start) s._renderOnce();
  if (f === 125) s.triggerGunfireBurst();
  if (f === 166) s.triggerArtilleryBlast();
}

async function compositeFrame() {
  const scene = window.__shot?.r ?? window.__studio3d;
  const state = window.__shot?.state, tick = state?.tick;
  window.__captureClock.stepFrames(1, 30, 2);
  await Promise.resolve();
  await new Promise(resolve => window.__captureClock.nativeRAF(() => resolve()));
  if (document.hidden || scene._contextLost || scene.renderer.getContext().isContextLost())
    throw new Error('Document hidden or WebGL context lost');
  if (state && state.phase !== 'deploy' && state.tick !== tick + 1)
    throw new Error('Expected one battle tick, got ' + (state.tick - tick));
}

function openEncoder(path) {
  const child = encoder = spawn('/usr/bin/ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-xerror', '-y',
    '-f', 'image2pipe', '-vcodec', 'png', '-framerate', '30', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', path,
  ], { stdio: ['pipe', 'pipe', 'inherit'] });
  let progress = '', failure;
  child.stdout.on('data', chunk => { progress = (progress + chunk).slice(-4096); });
  child.on('error', error => { failure = error; });
  const input = child.stdin;
  input.on('error', error => { failure = error; });
  const closed = new Promise(resolve => child.once('close', (code, signal) => {
    if (code !== 0) failure ??= new Error('FFmpeg exited with ' + (signal ?? code));
    resolve();
  }));
  return {
    async write(png) {
      if (failure || !input.writable) throw failure ?? new Error('FFmpeg input closed');
      if (!input.write(png)) {
        await new Promise((resolve, reject) => {
          function done() {
            input.off('drain', done);
            input.off('close', done);
            if (failure || !input.writable) reject(failure ?? new Error('FFmpeg pipe closed'));
            else resolve();
          }
          input.once('drain', done);
          input.once('close', done);
        });
      }
    },
    async finish(expected) {
      input.end();
      await closed;
      if (failure) throw failure;
      const stats = Object.fromEntries(progress.trim().split('\n').map(line => line.split('=')));
      if (Number(stats.frame) !== expected || stats.progress !== 'end' ||
          Number(stats.drop_frames) !== 0 || Number(stats.dup_frames) !== 0)
        throw new Error(`Expected ${expected} frames with no drops or duplicates. FFmpeg: ${JSON.stringify(stats)}`);
    },
    async stop() {
      input.destroy();
      if (child.exitCode === null) child.kill('SIGKILL');
      await closed;
      encoder = null;
    },
  };
}

async function record(cdp, id, url, out) {
  const [name, frames] = clips[id - 1];
  const segments = id === 6
    ? [[0, 60, 'orchard'], [60, 120, 'axle'], [120, 180, 'siversk', true]]
    : [[0, frames, id === 4 ? 'orchard' : 'siversk']];
  const path = join(out, name + '.mp4'), temp = join(out, '.' + name + '.' + process.pid + '.mp4');
  if (id === 1 && statSync(path, { throwIfNoEntry: false })) throw new Error('Protected flyover already exists');
  const started = Date.now();
  cdp.errors.length = 0;
  let pipe, f = 0;
  try {
    pipe = openEncoder(temp);
    for (const [start, end, map, studio = false] of segments) {
      url.searchParams.set('map', map);
      url.hash = studio ? 'studio3d' : 'play';
      console.log('Preparing', name, url.href);
      await navigate(cdp, url, studio);
      if (studio) await cdp.evaluate(prepareStudio, orbits);
      else await waitForGameReady(cdp, id);
      console.log(await cdp.evaluate(verifyGPU, studio));
      if (!studio) await cdp.evaluate(prepareBattle, id);
      const pointer = createPointer(cdp);
      for (; f < end; f++) {
        if (studio) {
          await cdp.evaluate(studioFrame, f, orbits.find(([start, end]) => f >= start && f < end));
        } else {
          const camera = evalCameraTrack(tracks[id === 6 ? map : id], (f - start) / (end - start - 1));
          await cdp.evaluate(battleFrame, id, f, camera);
          await pointer(id, f);
          // Roster clicks also ask the controller to focus the squad. Keep the authored shot.
          if ((id === 2 && f === 70) || (id === 3 && f === 0))
            await cdp.evaluate(pose => window.__shot.r.framePosition(...pose), camera);
        }
        await cdp.evaluate(compositeFrame);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, optimizeForSpeed: true });
        const png = Buffer.from(data, 'base64');
        if (png.readUInt32BE(0) !== 0x89504e47 || png.readUInt32BE(16) !== WIDTH || png.readUInt32BE(20) !== HEIGHT)
          throw new Error('Invalid screenshot or unexpected resolution');
        await pipe.write(png);
        if ((f + 1) % 30 === 0) console.log(`${name}  ${f + 1}/${frames}`);
      }
      if (!studio) console.log(await cdp.evaluate(() => {
        const { state, events, boarded, trucks, r } = window.__shot;
        const count = type => events.filter(e => e.frame >= 0 && e.type === type).length;
        return {
          map: state.mapName, boarded, tracers: count('TRACER'), explosions: count('EXPLOSION'),
          smoke: count('SMOKE_POP'), counterattacks: count('AI_REGROUP_COUNTERATTACK'),
          destroyed: events.filter(e => e.type === 'UNIT_DESTROYED' && e.frame >= 0)
            .map(e => [state.units.find(u => u.id === e.unitId)?.typeId, e.frame]),
          wrecks: r._atmosphere.wrecks.size,
          convoyMeters: trucks?.map(([u, z]) => +(z - u.z).toFixed(1)),
        };
      }));
      if (cdp.errors.length) throw new Error(cdp.errors.join('\n'));
      if (end < frames) await navigate(cdp, new URL('about:blank'), false);
    }
    await pipe.finish(frames);
    renameSync(temp, path);
    console.log(`${name}  ${frames / FPS}s  ${frames} frames  ${(statSync(path).size / 1e6).toFixed(2)} MB  ` +
      `${cdp.errors.length} browser errors  ${((Date.now() - started) / 1000).toFixed(1)}s elapsed`);
  } catch (error) {
    throw new Error(`${name}, frame ${f}, ${cdp.errors.length} browser errors: ${error.message}`, { cause: error });
  } finally {
    if (pipe) {
      await pipe.stop();
      rmSync(temp, { force: true });
    }
  }
}

async function main() {
  const { url, out, ids } = options();
  mkdirSync(out, { recursive: true });
  function interrupt() {
    interrupted = true;
    socket?.close();
    encoder?.kill('SIGKILL');
    chrome?.kill();
  }
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  // Give each take a fresh GPU process and DevTools connection. The three
  // segments of the montage still share a single clock rate and encoder.
  for (const id of ids) {
    if (interrupted) throw new Error('Capture interrupted');
    await captureTake(id, url, out);
  }
}

async function captureTake(id, url, out) {
  try {
    const cdp = await connect(await launchChrome());
    await record(cdp, id, url, out);
  } catch (error) {
    if (/disconnected|socket error|crashed/i.test(error.message)) console.error(browserLog);
    throw error;
  } finally {
    socket?.close();
    if (chrome) {
      if (chrome.pid && chrome.exitCode === null && !chrome.signalCode) {
        const quit = new Promise(resolve => chrome.once('exit', resolve));
        chrome.kill();
        const timer = setTimeout(() => chrome.kill('SIGKILL'), 5000);
        await quit;
        clearTimeout(timer);
      }
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      chrome = socket = null;
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
