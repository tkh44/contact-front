// Run from the checkout with Node 24+ and optional jsdom + @napi-rs/canvas
// available locally or on NODE_PATH. The WebSocket peer is an in-memory stub.
// For an isolated install, use
//   npm install --prefix /tmp/cf-qa jsdom@31 @napi-rs/canvas@0.1
//   NODE_PATH=/tmp/cf-qa/node_modules node scripts/controller_smoke.cjs
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name));

// The real field map runs on the Canvas fallback. JSDOM has no layout, pointer
// capture or network, so supply a stable viewport and local asset reader.
const errors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', error => errors.push(error.cause || error));
const orchard = process.argv.includes('--orchard');
const axle = process.argv.includes('--axle');
const laurelgate = process.argv.includes('--laurelgate');
const { window } = new JSDOM(read('index.html'), {
  virtualConsole,
  url: laurelgate ? 'http://localhost/?map=laurelgate#play'
    : axle ? 'http://localhost/?map=axle#play'
    : orchard ? 'http://localhost/#play'
    : 'http://localhost/?map=siversk#play',
  pretendToBeVisual: true
});
const { document } = window;
const nativeFetch = globalThis.fetch;
const callbacks = new Map();
let raf = 0, clock = performance.now();
Object.assign(globalThis, {
  document, window, self: window, getComputedStyle: window.getComputedStyle,
  ProgressEvent: window.ProgressEvent,
  requestAnimationFrame(fn) { callbacks.set(++raf, fn); return raf; },
  cancelAnimationFrame(id) { callbacks.delete(id); },
  Request: class extends Request {
    constructor(input, init) {
      super(typeof input === 'string' ? new URL(input, window.location.href) : input, init);
    }
  },
  async fetch(input) {
    const url = new URL(input.url || input, window.location.href);
    if (url.protocol === 'blob:') return nativeFetch(input);
    assert.equal(url.origin, window.location.origin);
    return new Response(read(url.pathname));
  },
  async createImageBitmap(blob) { return loadImage(Buffer.from(await blob.arrayBuffer())); },
  OffscreenCanvas: class { constructor(w, h) { return createCanvas(w, h); } }
});
window.URL.createObjectURL = URL.createObjectURL;
window.URL.revokeObjectURL = URL.revokeObjectURL;
for (const size of ['width', 'height']) {
  const proto = window.HTMLCanvasElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, size);
  Object.defineProperty(proto, size, {
    ...descriptor, set(value) {
      descriptor.set.call(this, value);
      if (this.surface) this.surface[size] = this[size];
    }
  });
}
window.HTMLCanvasElement.prototype.getContext = function (type) {
  if (type !== '2d') return null;
  this.surface ??= createCanvas(this.width, this.height);
  return this.surface.getContext('2d');
};
window.HTMLElement.prototype.getBoundingClientRect = function () {
  return new window.DOMRect(0, 0, 1366, 768);
};

class Peer extends window.EventTarget {
  static OPEN = 1;
  constructor(url) { super(); Peer.socket = this; this.url = new URL(url); }
  open() { this.readyState = Peer.OPEN; this.dispatchEvent(new window.Event('open')); }
  send(json) { this.sent = JSON.parse(json); }
  receive(data) { this.dispatchEvent(new window.MessageEvent('message', { data: JSON.stringify(data) })); }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    queueMicrotask(() => this.dispatchEvent(new window.Event('close')));
  }
}
globalThis.WebSocket = Peer;
require('../src/game/runSimCli.js'); // The same ESM loader used by the simulation tests.
const { initPlayableGame } = require('../src/game/gameController.js');
const { createReplayRecorder, stepReplayPlayback, computeStateHash } = require('../src/game/simCore.js');

function el(selector) {
  const result = document.querySelector(selector);
  assert.ok(result, 'Missing ' + selector);
  return result;
}
function check() { if (errors.length) throw errors.shift(); }
function click(selector) {
  const button = el(selector);
  if (button.matches('.deploy-preset-chip')) click('#deploy-formations summary');
  assert.ok(!button.closest('[hidden]') && !button.disabled, 'Unavailable ' + selector);
  button.click();
  check();
}
function key(key, options = {}) {
  window.dispatchEvent(new window.KeyboardEvent('keydown', { key, cancelable: true, ...options }));
  check();
}
function pointer(type, x, y, button = 0) {
  const event = new window.MouseEvent(type, {
    bubbles: true, cancelable: true, clientX: x, clientY: y, button
  });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  el('#game-battle-canvas').dispatchEvent(event);
  check();
}
function frames(count = 3) {
  for (let i = 0; i < count; i++) {
    clock += 34;
    const frame = Array.from(callbacks.values());
    callbacks.clear();
    for (const callback of frame) callback(clock);
    check();
  }
}
async function settled() {
  const deadline = performance.now() + 10000;
  while (el('#replay-timeline').getAttribute('aria-busy') === 'true') {
    assert.ok(performance.now() < deadline, 'Replay seek timed out');
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  check();
}

async function upload(replay) {
  const input = el('#replay-file-input');
  const file = new window.File([JSON.stringify(replay)], 'fixture.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Replay file was not read')), 2000);
    globalThis.FileReader = class extends window.FileReader {
      constructor() { super(); this.addEventListener('loadend', () => { clearTimeout(timer); resolve(); }); }
    };
    input.dispatchEvent(new window.Event('change'));
    check();
  });
  check();
}

async function run(game) {
  // Three probes multiple contexts before falling back to the chart.
  const logError = console.error;
  console.error = (...args) => {
    if (!args.join(' ').includes('Error creating WebGL context')) logError(...args);
  };
  try { game.setActive(true); } finally { console.error = logError; }
  frames(1);
  const state = () => game.getState();
  const renderer = game.getRenderer();
  assert.ok(renderer, el('#game-error-detail').textContent);
  await Promise.all(renderer._gltfPromises.values());
  frames();
  assert.equal(state().phase, 'preview');
  assert.ok(el('#game-battle-canvas').getContext('2d').getImageData(682, 384, 1, 1).data[3],
    'Field map should paint the center of the canvas');
  function deploy({guided=false,keyboard=false}={}) {
    assert.equal(state().phase, 'preview');
    assert.equal(document.querySelector('#quick-battle, #custom-battle'), null);
    if (axle) assert.equal(document.querySelector('#guided-battle'), null);
    else {
      const coach = el('#guided-battle');
      assert.equal(coach.type, 'checkbox');
      if (coach.checked !== guided) click('#guided-battle');
    }
    if (keyboard) key('Enter');
    else click('#place-battle');
    frames();
    assert.equal(state().phase, 'deploy');
    assert.equal(state().tick, 0);
    assert.ok(!el('#game-deploy-bar').hidden);
    assert.equal(el('#btn-open-req-shop').hidden, axle);
    assert.ok(el('#deploy-goal').textContent && el('#deploy-condition').textContent);
    assert.equal(el('#deploy-formations').open, false);
    assert.ok(el('#field-coach').hidden, 'Coaching waits until the battle starts');
  }
  function startBattle(guided=false) {
    click('#btn-start-battle-now');
    assert.equal(state().phase, 'battle');
    assert.equal(state().tick, 1, 'Start battle commits synchronously');
    assert.ok(el('#game-deploy-bar').hidden);
    frames(6);
    if (guided) {
      assert.equal(state().tick, 1, 'Coaching starts paused');
      assert.ok(!el('#coach-close').closest('[hidden]'));
    } else assert.ok(state().tick > 1, 'Unguided battles start running');
  }
  const positions = () => state().units.filter(u => u.faction === renderer.playerFaction).map(u => [u.id,u.x,u.z]);
  if (laurelgate) {
    assert.equal(state().mapId, 'laurelgate');
    assert.equal(renderer.liveCamera, true, 'open the briefing on the playable gate');
    assert.equal(el('.missions a[aria-current]').getAttribute('href'), '?map=laurelgate');
    assert.equal(document.querySelectorAll('.missions a').length, 4);
    assert.equal(state().vls.length, 5);
    assert.equal(state().vls[0].owner, null);
    assert.equal(state().vls.slice(1).every(v => v.owner === 'severia'), true);
    click('[data-site="1"]');
    assert.match(el('.recon-tip').textContent, /Highline Overlook|Bypass/i);
    click('.recon-switch');
    assert.equal(el('.brief-photo').inert, true);
    assert.equal(renderer.liveCamera, true);
    key('Escape');
    assert.equal(renderer.liveCamera, false);
    click('[data-side="severia"]');
    frames();
    assert.match(el('.brief-story').textContent, /Sugarlands|kill-box|Motor Pool/i);
    deploy();
    assert.equal(el('[data-deploy-preset="plan_main"]').textContent, 'Gate guard');
    click('[data-deploy-preset="plan_west"]');
    frames();
    startBattle();
    click('#opening-toggle');
    assert.equal(el('[data-opening="screen"]').getAttribute('aria-pressed'),'true');
    assert.match(el('#order-summary').textContent,/Keep vehicles back/);
    key('Escape');
    click('#btn-hud-briefing');
    assert.ok(el('#leave-check').hidden, 'Discard needs confirmation');
    click('#leave-battle');
    click('#btn-main-menu');
    click('[data-side="orelia"]');
    frames();
    const assertNorthUp = () => {
      const { x, y, z, yaw } = renderer.getCameraFocus();
      assert.equal(yaw, 0, 'Laurel Gate defaults to the minimap orientation');
      const center = renderer.worldToScreen(x, y, z);
      const east = renderer.worldToScreen(x + 30, y, z);
      const north = renderer.worldToScreen(x, y, z - 30);
      assert.ok(east.x > center.x && Math.abs(east.y - center.y) < .01);
      assert.ok(north.y < center.y && Math.abs(north.x - center.x) < .01);
    };
    deploy({guided:true});
    const originalSeed = state().seed;
    click('[data-deploy-preset="plan_west"]');
    frames();
    click('#btn-open-req-shop');
    assert.match(el('.force-total').textContent, /2,600 spent/);
    click('[data-force="armor"]');
    click('#btn-deploy-arrange');
    frames();
    assert.equal(state().seed, originalSeed, 'Editing a force must not reroll the battle');
    assert.equal(el('[data-deploy-preset="plan_west"]').getAttribute('aria-pressed'), 'true');
    assert.equal(state().phase, 'deploy');
    startBattle(true);
    click('#btn-hud-briefing');
    assert.ok(el('#leave-check').hidden, 'Discard needs confirmation');
    click('#leave-battle');
    click('#btn-main-menu');
    deploy();
    assertNorthUp();
    assert.deepEqual([...document.querySelectorAll('[data-deploy-preset]')].map(b => [b.dataset.deployPreset,b.textContent]),
      [['plan_main','Riverfront'],['plan_west','Highline'],['plan_east','Mynatt Ravine']]);
    for (const plan of ['plan_west','plan_east','plan_main']) {
      const previous = positions();
      const selector = '[data-deploy-preset="' + plan + '"]';
      click(selector);
      frames();
      assert.equal(el(selector).getAttribute('aria-pressed'), 'true');
      assert.notDeepEqual(positions(), previous, 'Formation should reposition the force');
    }
    assertNorthUp();
    // Verify raymarched screenToWorld accuracy on +22 m Highline Overlook ridge
    const { getElevationAt } = require('../src/game/mapData.js');
    renderer.framePosition(35, -192, 92, -0.8);
    const ridgeY = getElevationAt(35, -192);
    assert.ok(ridgeY >= 21.5, 'Highline Overlook should be >= 21.5m');
    const ridgeScr = renderer.worldToScreen(35, ridgeY, -192);
    assert.ok(ridgeScr.visible);
    const ridgeHit = renderer.screenToWorld(ridgeScr.x, ridgeScr.y);
    assert.ok(Math.hypot(ridgeHit.x - 35, ridgeHit.z - (-192)) < .5,
      `Raymarched ridge pick drifted: (${ridgeHit.x.toFixed(1)}, ${ridgeHit.z.toFixed(1)})`);
    // Verify battle launch, opening plans, expanded minimap, and save/resume
    startBattle();
    assert.match(el('#territory').textContent, /Riverfront/);
    assert.doesNotMatch(el('#territory').textContent, /out ~/);
    key(' ');
    click('#opening-toggle');
    assert.equal(el('[data-opening="gorge_breach"]').getAttribute('aria-pressed'), 'true');
    click('[data-opening="highline_hook"]');
    click('#orders-apply');
    assert.ok(renderer.plannedOrders.length >= 1, 'Highline Hook opening plan should stage orders');
    key('Backspace');
    key('o');
    assert.equal(el('#map-toggle').getAttribute('aria-expanded'), 'true');
    assert.ok(el('#game-minimap-canvas').getContext('2d').getImageData(480, 320, 1, 1).data[3],
      'Laurel Gate expanded minimap should render terrain');
    key('Escape');
    key(' ');
    frames(6);
    assert.ok(state().tick > 0);
    click('#btn-hud-briefing');
    click('#save-battle');
    assert.equal(state().phase, 'preview');
    click('#continue-battle');
    await new Promise(resolve => setTimeout(resolve, 1));
    frames(4);
    await Promise.resolve();
    frames(3);
    assert.equal(state().phase, 'battle');
    assertNorthUp();
    console.log('PASS  Laurel Gate briefing, presets, +22m raymarch, openings, minimap, save & resume');
    return;
  }
  if (axle) {
    assert.equal(state().mapId,'axle');
    assert.equal(el('.missions a[aria-current]').getAttribute('href'),'?map=axle');
    click('[data-site="1"]');
    assert.match(el('.recon-tip').textContent,/west road/i);
    deploy();
    startBattle();
    click('#btn-hud-pause');
    assert.equal(document.querySelectorAll('#platoon .squad').length,6);
    assert.equal(document.querySelectorAll('.driver').length,3);
    const first = '[data-number="1"] ';
    const truck = () => state().units.find(u=>u.truckNumber===1);
    click(first+'[data-driver=west]');
    click(first+'[data-driver=east]');
    assert.equal(truck().route,null,'A paused order should not move the truck');
    assert.match(el(first+'.find-truck').textContent,/East/);
    key('Backspace');
    assert.match(el(first+'.find-truck').textContent,/West/);
    click(first+'[data-driver=hold]');
    click('#btn-hud-pause');
    frames(5);
    assert.equal(truck().convoyStatus,'held');
    click(first+'[data-driver=resume]');
    frames(10);
    assert.equal(truck().route,'west');
    assert.ok(truck().z<240);
    click('#btn-hud-pause');
    click('#opening-toggle');
    click('[data-opening=east]');
    click('#orders-apply');
    assert.equal(truck().route,'west','Opening orders must not redirect a driver');
    click(first+'[data-driver=east]');
    click('#btn-hud-briefing');
    click('#save-battle');
    click('#continue-battle');
    await new Promise(resolve=>setTimeout(resolve,1));
    frames(4);
    await Promise.resolve();
    frames(3);
    assert.equal(state().phase,'battle');
    assert.match(el(first+'.find-truck').textContent,/East/);
    click('#btn-hud-pause');
    frames(6);
    assert.equal(truck().route,'east');
    assert.equal(truck().convoyStatus,'moving');
    console.log('PASS  Broken Axle briefing, dispatch, undo, hold, reroute, save and resume');
    return;
  }
  if (orchard) {
    deploy({guided:true});
    startBattle(true);
    key('6');
    key('o');
    frames();
    const map = el('#game-minimap-canvas');
    const rect = map.getBoundingClientRect();
    for (const site of state().props.filter(p=>p.kind==='crates')) {
      map.dispatchEvent(new window.MouseEvent('contextmenu',{
        bubbles:true,cancelable:true,button:2,
        clientX:rect.left+rect.width*(.5+site.x/960), clientY:rect.top+rect.height*(.5+site.z/640)
      }));
      assert.equal(renderer.plannedOrders[0].x, site.x);
      assert.equal(renderer.plannedOrders[0].z, site.z);
      key('Backspace');
    }
    key('o');
    console.log('PASS  Every Orchard ammo crate accepts a move independently of the flag labels');
    key('2');
    const preserved=[...renderer.selectedUnitIds];
    const tube=state().units.find(u=>u.id==='orelia_6');
    const support=el('.fire-support');
    const mortarHE=el('[data-cmd="MORTAR_HE"]');
    assert.deepEqual(Array.from(support.querySelectorAll('button'), b=>b.dataset.cmd),
      ['MORTAR_HE','MORTAR_SMOKE','OFFMAP_HE','OFFMAP_STRAFE','OFFMAP_SMOKE']);
    assert.ok(!support.closest('[hidden]'));
    const inventory={...state().factions.orelia.offmap};
    key('B',{shiftKey:true});
    assert.equal(renderer.targetingMode,'MORTAR_SMOKE');
    key('E',{shiftKey:true});
    assert.equal(renderer.targetingMode,'MORTAR_HE');
    assert.equal(mortarHE.getAttribute('aria-pressed'),'true');
    key('Escape');
    assert.equal(mortarHE.getAttribute('aria-pressed'),'false');
    assert.deepEqual([...renderer.selectedUnitIds],preserved);
    click('[data-cmd="MORTAR_HE"]');
    assert.ok(!support.closest('[hidden]'));
    renderer.callbacks.onWorldClick({x:tube.x,z:tube.z-5});
    assert.equal(renderer.targetingMode,'MORTAR_HE');
    assert.equal(renderer.plannedOrders.length,0);
    renderer.callbacks.onWorldClick({x:0,z:-30,targetUnitId:state().units.at(-1).id});
    assert.equal(renderer.plannedOrders.length,1);
    assert.deepEqual(renderer.plannedOrders[0].unitIds,[tube.id]);
    assert.equal(renderer.plannedOrders[0].orderType,'FIRE');
    assert.ok(!renderer.plannedOrders[0].targetUnitId);
    assert.deepEqual([...renderer.selectedUnitIds],preserved);
    assert.ok(el('[data-cmd="MORTAR_SMOKE"]').disabled);
    key('Backspace');
    assert.ok(!el('[data-cmd="MORTAR_SMOKE"]').disabled);
    key('Escape');
    assert.equal(renderer.selectedUnitIds.size,0);
    key('o');
    click('[data-cmd="MORTAR_SMOKE"]');
    frames();
    const aimPoint={bubbles:true,cancelable:true,button:0,
      clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*(.5-65/640)};
    map.dispatchEvent(new window.MouseEvent('pointermove',aimPoint));
    frames();
    map.dispatchEvent(new window.MouseEvent('pointerdown',aimPoint));
    assert.equal(renderer.plannedOrders.length,1,'Guided smoke target rejected · ' + el('#game-radio-feed').textContent);
    assert.equal(renderer.plannedOrders[0].orderType,'SMOKE_FIRE');
    assert.deepEqual(renderer.plannedOrders[0].unitIds,[tube.id]);
    assert.equal(renderer.selectedUnitIds.size,0);
    assert.deepEqual(state().factions.orelia.offmap,inventory);
    key('Backspace');
    key('o');
    key('6');
    console.log('PASS  Fire support keeps selection, rejects short shots, reserves one crew and accepts smoke from an empty selection on the command map');
    click('[data-tool="POP_SMOKE"]');
    const crew = state().units.find(u=>u.id==='orelia_6');
    renderer.callbacks.onWorldClick({x:crew.x,z:crew.z-10});
    assert.equal(renderer.plannedOrders.length,0);
    assert.equal(renderer.targetingMode,'SMOKE_FIRE');
    assert.equal(renderer.screenSuggestion.z,-65);
    renderer.callbacks.onWorldClick({x:0,z:-65});
    assert.equal(renderer.plannedOrders[0].orderType,'SMOKE_FIRE');
    assert.equal(renderer.screenSuggestion,null);
    key('Backspace');
    key('f');
    renderer.callbacks.onWorldClick({x:0,z:-30});
    assert.equal(renderer.plannedOrders[0].orderType,'FIRE');
    key('Backspace');
    key('2');
    key('u');
    renderer.callbacks.onWorldClick({x:-16,z:160});
    assert.equal(renderer.plannedOrders[0].orderType,'SNEAK');
    key('Backspace');
    const b = state().buildings.find(b=>b.id==='bldg_post_office');
    key('x');
    renderer.callbacks.onWorldClick({x:b.x,z:b.z,buildingId:b.id});
    assert.equal(renderer.plannedOrders[0].orderType,'ASSAULT');
    assert.equal(renderer.plannedOrders[0].buildingId,b.id);
    key('Backspace');
    const armor = state().units.find(u=>u.id==='severia_5');
    armor.spottedByOrelia=true;
    key('x');
    renderer.callbacks.onWorldClick({x:armor.x,z:armor.z,buildingId:b.id,targetUnitId:armor.id});
    assert.equal(renderer.plannedOrders[0].orderType,'ASSAULT');
    assert.equal(renderer.plannedOrders[0].targetUnitId,armor.id);
    assert.equal(renderer.plannedOrders[0].buildingId,undefined);
    armor.spottedByOrelia=false;
    console.log('PASS  Vehicle assault selects a spotted tank in front of a building');
    key('Backspace');
    key('z');
    assert.equal(renderer.selectedUnitIds.size,6);
    click('[data-filter="guns"]');
    assert.deepEqual([...renderer.selectedUnitIds],[crew.id]);
    key('z');
    console.log('PASS  Mortar range and re-aim, HE, smoke, sneak, building assault and ordnance selection');
    click('[data-filter="infantry"]');
    assert.equal(renderer.selectedUnitIds.size,4);
    click('[data-tool="SEEK_COVER"]');
    renderer.callbacks.onWorldClick({x:-42,z:156});
    assert.equal(renderer.plannedOrders[0].orderType,'SEEK_COVER');
    assert.equal(renderer.plannedOrders[0].unitIds.length,4);
    key('i');
    assert.ok(renderer.selectedUnitIds.has('orelia_5'));
    key('Backspace');
    const officer = state().units.find(u=>u.faction==='orelia' && u.isOfficer);
    officer.suppression=67;
    key('1');
    click('[data-tool="RALLY"]');
    key('y');
    assert.equal(renderer.plannedOrders.length,1);
    assert.equal(renderer.plannedOrders[0].cmd,'RALLY');
    key('Backspace');
    officer.suppression=0;
    key('3');
    console.log('PASS  Group filters, Seek cover, idle cycle and single-use Rally planning');
    key('q');
    click('[data-focus-vl="1"]');
    key('p');
    click('#orders-apply');
    key(' ');
    frames(6);
    assert.match(el('#coach-step').textContent,/Watch the Junction/);
    // Reproduce a sighting while the player is watching another squad.
    key('2');
    const [own, foe] = ['orelia','severia'].map(faction =>
      state().units.find(u => u.faction === faction && u.variant === 'scout'));
    Object.assign(own, { x:0, z:62 });
    Object.assign(foe, { x:0, z:22 });
    frames(18);
    assert.match(el('#coach-step').textContent,/First contact/);
    const tick = state().tick;
    frames(8);
    assert.equal(state().tick,tick);
    assert.equal(renderer.followId,own.id);
    assert.ok(renderer.selectedUnitIds.has(own.id));
    assert.equal(own.autoTargetId,foe.id);
    const buddy=state().units.find(u=>u.faction==='orelia' && u.maxCount===12);
    const old={x:buddy.x,y:buddy.y,z:buddy.z};
    Object.assign(buddy,{x:own.x+4,y:own.y,z:own.z+6});
    renderer.callbacks.onSelectUnits([own.id,buddy.id]);
    key('x');
    renderer.callbacks.onWorldClick({x:foe.x,z:foe.z,targetUnitId:foe.id,buildingId:state().buildings[0].id});
    assert.deepEqual(renderer.plannedOrders.map(c=>[c.orderType,c.unitIds[0],c.targetUnitId]),[
      ['ASSAULT',own.id,foe.id],['FIRE',buddy.id,foe.id]
    ]);
    assert.equal(renderer.plannedOrders[0].closeContact,true);
    key('Backspace');
    assert.equal(renderer.plannedOrders.length,0);
    key('x');
    const mapHouse=state().buildings.find(b=>b.garrisonable);
    renderer.callbacks.onWorldClick({x:mapHouse.x,z:mapHouse.z,fromMap:true,targetUnitId:foe.id,buildingId:mapHouse.id});
    assert.equal(renderer.plannedOrders[0].buildingId,mapHouse.id);
    assert.equal(renderer.plannedOrders[0].targetUnitId,null);
    key('Backspace');
    assert.equal(renderer.plannedOrders.length,0);
    Object.assign(buddy,old);
    renderer.callbacks.onSelectUnits([own.id]);
    console.log('PASS  Assault on exposed infantry pairs a closing squad with covering fire and undoes both together');
    key('f');
    renderer.callbacks.onWorldClick({x:foe.x,z:foe.z,targetUnitId:foe.id});
    assert.equal(renderer.plannedOrders[0].orderType,'FIRE');
    key(' ');
    frames(12);
    assert.ok(state().tick > tick);
    assert.equal(own.fireOrder.targetUnitId,foe.id);
    assert.match(el('#coach-step').textContent,/Hold two flags/);
    click('#coach-close');
    console.log('PASS  Orchard guided engagement pauses once, follows the shooter and accepts a Fire order');
    // Deposit an objective change late in the fixture and end on the next tick.
    const final = state();
    final.tick = 900;
    final.maxTicks = 901;
    final.controlHistory = [{tick:720,id:final.vls[0].id,before:null,after:'orelia',points:20}];
    frames(5);
    assert.match(el('#game-aar-modal').textContent,/FIRST LIGHT/);
    click('[data-inspect="0"]');
    assert.ok(el('#game-aar-modal').hidden);
    click('#btn-hud-briefing');
    click('[data-watch="0"]');
    await settled();
    assert.equal(state().tick,420);
    assert.equal(el('#hud-phase-badge').textContent,'REPLAY');
    assert.ok(el('[data-cmd="FIRE"]').disabled);
    assert.ok(el('#game-hud-cmdbar').hidden);
    assert.equal(el('#replay-time').max,'901');
    click('[data-skip="-1"]');
    await settled();
    assert.equal(state().tick,270);
    click('[data-skip="1"]');
    await settled();
    const source = state();
    const snapshot = structuredClone(source);
    click('#replay-fork');
    frames();
    assert.equal(state().tick,420);
    assert.notEqual(state(), source);
    assert.deepEqual(state(),snapshot);
    assert.match(el('#hud-phase-badge').textContent,/PRACTICE/);
    assert.ok(el('#replay-timeline').hidden);
    key('2');
    click('[data-cmd="STOP"]');
    assert.equal(renderer.plannedOrders.at(-1).orderType,'STOP');
    key(' ');
    frames(4);
    assert.ok(state().tick>420);
    click('#btn-hud-briefing');
    click('#discard-attempt');
    frames();
    assert.equal(state(),source);
    assert.deepEqual(state(),snapshot);
    key('Escape');
    assert.equal(state(),final);
    assert.ok(!el('#game-aar-modal').hidden);
    assert.ok(el('#btn-aar-rematch'));
    console.log('PASS  Inspect a control change, watch its approach and return to the original solo report');
    return;
  }
  assert.match(el('.brief-story').textContent, /fuel convoy/);
  const tasks = () => [...document.querySelectorAll('[data-task]')].map(n => n.dataset.task);
  assert.deepEqual(tasks(), ['3','5','0']);
  assert.match(el('.task-heading').textContent, /65 pts/);
  click('[data-task="5"]');
  assert.equal(el('[data-site="5"]').getAttribute('aria-pressed'), 'true');
  assert.match(el('.recon-tip').textContent, /shallow route/);
  click('[data-site="4"]');
  assert.match(el('.recon-tip').textContent, /eastern pontoon/);
  click('.recon-switch');
  assert.equal(el('.brief-photo').inert, true);
  assert.equal(renderer.liveCamera, true);
  key('Escape');
  assert.equal(el('.brief-photo').inert, false);
  assert.equal(renderer.liveCamera, false);
  click('[data-side="severia"]');
  frames();
  assert.deepEqual(tasks(), ['2','1','0']);
  assert.match(el('.task-heading').textContent, /65 pts/);
  assert.equal(el('[data-site="2"] i').textContent, '01');
  assert.equal(state().tick, 0);
  click('[data-side="orelia"]');
  console.log('PASS  Two-sided mission, map links, objective values and bridge camera');
  deploy();
  const deployRifles=state().units.find(u=>u.typeId==='otf_rifle');
  click(`#platoon [data-unit="${deployRifles.id}"]`);
  click('[data-tool="DEPLOY_SPLIT"]');
  frames();
  assert.equal(deployRifles.aliveCount,6);
  click('[data-tool="DEPLOY_REJOIN"]');
  frames();
  assert.equal(deployRifles.aliveCount,12);
  startBattle();
  // Simulate a hit after deployment. Exercise the actual inspector buttons,
  // order queue, cable validation and release with the default roster.
  const towLead=state().units.find(u=>u.typeId==='otf_tank');
  const towHull=state().units.find(u=>u.typeId==='otf_btr');
  Object.assign(towLead,{x:0,z:190,speed:0,waypoints:[]});
  Object.assign(towHull,{x:0,z:180,speed:0,waypoints:[],immobilized:true,crewOut:true});
  click(`#platoon [data-unit="${towHull.id}"]`);
  click(`[data-tow="${towLead.id}"][data-load="${towHull.id}"]`);
  frames(8);
  assert.equal(towLead.towingId,towHull.id);
  click(`[data-tow="${towLead.id}"][data-load=""]`);
  frames(8);
  assert.equal(towLead.towingId,undefined);
  key(' ');
  click('#btn-hud-briefing');
  click('#leave-battle');
  click('#btn-main-menu');
  console.log('PASS  Split, reunite, attach tow and release through the inspector');
  deploy();
  click('[data-deploy-preset="plan_west"]');
  frames();
  const formation = positions();
  renderer.callbacks.onRightClickOrder({ x:-250, z:248 });
  frames();
  const previous = positions();
  assert.notDeepEqual(previous, formation, 'Manual placement should adjust the selected formation');
  const deployed = state();
  click('#btn-open-req-shop');
  assert.match(el('.choice-head').textContent, /Orelia/);
  assert.equal(document.querySelector('[data-set-faction], #btn-deploy-launch'), null);
  assert.match(el('.force-strength').textContent, /10 field units/);
  assert.match(el('.force-total').textContent, /30 pts left/);
  assert.equal(el('[data-req-add="otf_rifle"]').disabled, true);
  click('[data-show-unit="otf_tank"]');
  assert.equal(el('[data-unit-group="vehicles"]').getAttribute('aria-pressed'), 'true');
  assert.equal(document.activeElement.dataset.reqRemove, 'otf_tank');
  click('[data-unit-group="infantry"]');
  click('[data-req-remove="otf_rifle"]');
  assert.match(el('.force-strength').textContent, /9 field units/);
  assert.match(el('.force-total').textContent, /120 pts left/);
  assert.equal(el('[data-req-remove="otf_rifle"]').disabled, true);
  click('[data-req-add="otf_rifle"]');
  assert.equal(el('[data-req-remove="otf_rifle"]').disabled, false);
  click('#btn-req-clear');
  click('#btn-close-briefing');
  assert.ok(state() === deployed);
  assert.deepEqual(positions(), previous, 'Cancel must preserve a custom deployment');
  click('#btn-open-req-shop');
  assert.match(el('.force-total').textContent, /30 pts left/);
  click('#btn-req-clear');
  key('Escape');
  click('#btn-open-req-shop');
  assert.match(el('.force-total').textContent, /30 pts left/, 'Escape also discards draft edits');
  click('#btn-deploy-arrange');
  assert.ok(state() === deployed);
  assert.deepEqual(positions(), previous, 'Applying unchanged force preserves positions');
  click('#deploy-back');
  click('[data-side="severia"]');
  deploy();
  assert.equal(renderer.playerFaction, 'severia');
  click('#btn-open-req-shop');
  assert.match(el('.choice-head').textContent, /Severia/);
  click('#btn-req-clear');
  assert.ok(el('#btn-deploy-arrange').disabled);
  click('[data-unit-group="support"]');
  click('[data-req-add="sga_mortar_smoke"]');
  assert.match(el('.force-strength').textContent, /0 field units · 3 off-map calls/);
  assert.ok(el('#btn-deploy-arrange').disabled, 'Support alone cannot deploy');
  click('[data-unit-group="vehicles"]');
  click('[data-req-add="sga_tank"]');
  assert.match(el('.choice-help').textContent, /reposition/);
  click('#btn-deploy-arrange');
  frames();
  const own = state().units.filter(u => u.faction === 'severia');
  assert.equal(own.length, 1);
  const tank = own[0];
  assert.equal(state().phase, 'deploy');
  assert.equal(state().tick, 0);
  assert.ok(el('[data-cmd="ATTACK_MOVE"]').disabled);
  const { getElevationAt } = require('../src/game/mapData.js');
  const point = renderer.worldToScreen(33, getElevationAt(33, -230), -230);
  assert.ok(point.visible);
  pointer('pointerdown', point.x, point.y, 2);
  pointer('pointerup', point.x, point.y, 2);
  frames();
  renderer.callbacks.onRightClickOrder({ x: 0, z: 0 });
  frames();
  assert.deepEqual([Math.round(tank.x), Math.round(tank.z)], [33, -230], 'Reject invalid placement without moving unit');
  startBattle();
  assert.match(el('#game-radio-feed').textContent, /Battle started/);
  assert.doesNotMatch(el('#game-radio-feed').textContent, /click Start battle|inside your deployment zone/i, 'Deployment prompt was retired on battle start');
  console.log('PASS  Draft, cancel, unchanged and changed forces, side selection, manual placement, battle start');

  key('q');
  pointer('pointerdown', 603, 410, 2);
  pointer('pointerup', 603, 410, 2);
  assert.equal(renderer.targetingMode, null, 'Right-click cancels targeting');
  assert.equal(tank.waypoints.length, 0);
  key(' ');
  const pausedAt = state().tick;
  key('q');
  click('[data-focus-vl="0"]');
  frames();
  assert.equal(state().tick, pausedAt);
  assert.equal(renderer.plannedOrders.length, 1);
  key('Backspace');
  assert.equal(renderer.plannedOrders.length, 0);
  key('f');
  assert.equal(renderer.targetingMode,'FIRE');
  renderer.callbacks.onWorldClick({ x:tank.x, z:tank.z - 70 });
  assert.equal(renderer.plannedOrders.at(-1).orderType,'FIRE');
  key('Backspace');
  assert.equal(renderer.plannedOrders.length,0);
  key('F', {shiftKey:true}); key('F', {shiftKey:true});
  key('g'); key('g');
  assert.equal(renderer.plannedOrders.filter(c => c.cmd === 'POP_UNIT_SMOKE').length, 1);
  key('q');
  click('#btn-hud-briefing');
  assert.equal(document.querySelector('#btn-deploy-launch'), null, 'Battle menu keeps restart separate');
  const volume = el('#mix-volume');
  volume.value = '37';
  volume.dispatchEvent(new window.Event('input'));
  click('#review-mission');
  frames();
  assert.match(el('.brief-story').textContent, /Force the crossing/);
  assert.equal(document.querySelectorAll('.site-status').length, 3);
  assert.match(el('.task-heading').textContent, /3 held/);
  assert.equal(document.querySelector('[data-side], #quick-battle'), null);
  assert.equal(state().tick, pausedAt);
  key('Escape');
  assert.ok(el('#review-mission'));
  assert.equal(el('#mix-volume').value, '37', 'Volume survives mission review');
  click('#btn-change-battle');
  click('#btn-req-clear');
  key('Escape');
  frames();
  assert.equal(renderer.targetingMode, null);
  assert.equal(renderer.playerFaction, 'severia');
  assert.equal(state().tick, pausedAt);
  key(' ');
  frames();
  assert.equal(tank.holdFire, false, 'Two toggles must cancel while paused');
  assert.ok(state().tick > pausedAt);
  game.setActive(false);
  const inactiveAt = state().tick;
  frames();
  assert.equal(state().tick, inactiveAt);
  game.setActive(true);
  frames();
  assert.ok(state().tick > inactiveAt);
  console.log('PASS  Tactical pause, undo, menu resume, studio suspension');

  // Shorten only this live match to exercise the after-action UI promptly.
  state().maxTicks = state().tick + 1;
  frames();
  assert.equal(state().phase, 'ended');
  assert.match(el('#game-aar-modal .dispatch').textContent, /convoy|fuel trucks/);
  click('#btn-aar-inspect');
  assert.ok(el('#game-aar-modal').hidden);
  click('#btn-hud-briefing');
  click('#btn-aar-rematch');
  frames();
  assert.equal(state().phase, 'deploy');
  assert.deepEqual(state().units.filter(u => u.faction === 'severia').map(u => u.modelKey), ['tank']);
  assert.equal(state().factions.severia.offmap.smoke, 3, 'Rematch must retain purchased support');
  renderer.callbacks.onRightClickOrder({ x: 33, z: -230 });
  frames();
  click('#btn-start-battle-now');
  frames();
  state().maxTicks = state().tick + 1;
  frames();
  assert.equal(state().phase, 'ended');
  click('#btn-aar-watch');
  assert.ok(el('#game-deploy-bar').hidden, 'Replay should have no placement UI');
  frames();
  assert.equal(Math.round(state().units.find(u => u.id === tank.id).x), 33);
  assert.ok(el('[data-cmd="ATTACK_MOVE"]').disabled);
  key(' ');
  assert.doesNotMatch(el('#field-hint').textContent, /planned|undo/i);
  const replayAt = state().tick;
  frames();
  assert.equal(state().tick, replayAt);
  click('#btn-hud-briefing');
  click('#btn-main-menu');
  assert.equal(state().phase, 'preview');
  console.log('PASS  Inspect, rematch, read-only replay deployment, pause and exit');

  click('[data-choice="replay"]');
  await upload({ format: 'unrelated', frames: [] });
  assert.equal(state().phase, 'preview');
  // Empty opposing side creates an actual one-tick elimination. Use a distinct
  // seed and faction to detect accidental playback of the earlier match.
  const recording = createReplayRecorder({ playerFaction: 'orelia', seed: 1128,
    oreliaLoadout: ['otf_tank'], severiaLoadout: [], autoStartBattle: true });
  const replay = recording.finalize(stepReplayPlayback(recording, 1));
  await upload({ ...replay, frames: [null] });
  assert.ok(el('#replay-file-input').validity.customError);
  assert.equal(state().phase, 'preview');
  await upload({...replay, initialOpts:{...replay.initialOpts, ruleset:0}});
  assert.match(el('#replay-file-input').validationMessage,/different battle rules/);
  await upload({...replay,finalHash:'0xFFFFFFFF'});
  assert.match(el('#replay-message').textContent,/does not reproduce/);
  assert.equal(state().phase,'preview');
  await upload(replay);
  assert.ok(!el('#replay-file-input').validity.customError);
  frames();
  assert.equal(computeStateHash(state()), replay.finalHash);
  assert.equal(state().phase, 'ended');
  click('#btn-aar-inspect');
  assert.ok(el('#game-aar-modal').hidden);
  click('#btn-hud-briefing');
  assert.ok(!el('#game-aar-modal').hidden, 'Report reopens after inspecting the field');
  // Resolve the blob synchronously before the download handler revokes its URL.
  let download;
  const clickLink = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () {
    download = nativeFetch(this.href).then(response => response.json());
  };
  try { click('#btn-aar-download'); } finally { window.HTMLAnchorElement.prototype.click = clickLink; }
  assert.equal((await download).finalHash, replay.finalHash, 'Download must match the imported replay');
  click('#btn-aar-watch');
  frames();
  assert.equal(computeStateHash(state()), replay.finalHash, 'Watch again must use the imported match');
  click('#btn-aar-rewind');
  await settled();
  assert.equal(state().tick,0);
  const normalSlot = window.localStorage.getItem('contact-front.siversk.solo.3');
  click('#replay-fork');
  frames();
  assert.equal(state().tick,0);
  click('#btn-hud-briefing');
  click('#save-battle');
  const slot = Object.keys(window.localStorage).find(k=>k.includes('.practice.'));
  assert.deepEqual(JSON.parse(window.localStorage.getItem(slot)).source, replay);
  assert.equal(window.localStorage.getItem('contact-front.siversk.solo.3'), normalSlot);
  click('#btn-hud-briefing');
  click('#btn-main-menu');
  const originalAttempt = window.localStorage.getItem(slot);
  for (const issue of ['plan','seed','hash','groups','commands','winner']) {
    const changed = JSON.parse(originalAttempt);
    if (issue === 'plan') delete changed.checkpoint.plan;
    if (issue === 'groups') changed.checkpoint.groups = [null];
    if (issue === 'commands') changed.checkpoint.plan.commands = [null];
    if (issue === 'seed') changed.source.initialOpts.seed = 2001;
    if (issue === 'winner') changed.source.winner = 'draw';
    if (issue === 'hash') changed.hash = '0x00000000';
    window.localStorage.setItem(slot, JSON.stringify(changed));
    click('[data-choice="replay"]');
    click('.practice-entry button');
    assert.equal(state().phase,'preview');
    assert.match(el('#replay-message').textContent,/Unable to restore|bookmark has changed/);
    key('Escape');
    assert.ok(el('.brief-board'));
  }
  window.localStorage.setItem(slot, originalAttempt);
  click('[data-choice="replay"]');
  click('.practice-entry button');
  frames();
  assert.equal(state().tick,0);
  key(' ');
  frames();
  assert.equal(state().phase,'ended');
  assert.ok(JSON.parse(window.localStorage.getItem(slot)).result);
  click('#btn-aar-original');
  await settled();
  assert.equal(state().tick,0);
  click('#replay-play');
  frames();
  assert.equal(computeStateHash(state()), replay.finalHash);
  click('#btn-aar-again');
  assert.equal(state().phase, 'preview');
  assert.ok(el('.brief-board'));
  console.log('PASS  Import checks, rewind, practice, save, resume, finish and Watch Again');

  click('[data-side="orelia"]');
  deploy({guided:true});
  startBattle(true);
  key('o');
  assert.equal(el('#map-toggle').getAttribute('aria-expanded'), 'true');
  el('#game-minimap-canvas').dispatchEvent(new window.MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, clientX: 683, clientY: 384, button: 2
  }));
  check();
  assert.equal(renderer.plannedOrders[0].orderType, 'MOVE');
  assert.equal(renderer.plannedOrders[0].x, 0);
  assert.equal(renderer.plannedOrders[0].z, 0);
  key('Backspace');
  // The Span label is left of the river crossing. It should send the order
  // to the middle of the bridge, even though the text is over water.
  el('#game-minimap-canvas').dispatchEvent(new window.MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, clientX: 398 / 960 * 1366, clientY: 384, button: 2
  }));
  assert.equal(renderer.plannedOrders[0].x, 0, 'Map label must snap to its objective');
  key('Backspace');
  key('Escape');
  assert.equal(el('#map-toggle').getAttribute('aria-expanded'), 'false');
  const { drawOperations } = require('../src/game/operationsMap.js');
  const ctx = createCanvas(960, 640).getContext('2d');
  for (const displayWidth of [440, 640, 960]) {
    const marks = drawOperations(ctx, state(), {
      side:'orelia', selected:new Set(), pending:[], width:960, displayWidth
    }, (x,z) => [480+x,320+z]);
    assert.equal(marks.filter(m=>m.unitId || m.vl).length,10 + state().vls.length);
    assert.equal(marks.filter(m=>m.crate).length,state().props.filter(p=>p.kind==='crates').length);
    for (const [i,a] of marks.entries()) for (const b of marks.slice(i+1)) {
      assert.ok(Math.abs(a.x-b.x) >= a.hw+b.hw || Math.abs(a.y-b.y) >= a.hh+b.hh,
        'Unobstructed command map markers at ' + displayWidth);
    }
  }
  const guideStep = n => assert.ok(el('#coach-step').textContent.startsWith(n + ' / 4'), el('#coach-step').textContent);
  guideStep(1);
  assert.ok(el('[data-cmd="MORTAR_HE"]').disabled);
  // The down point stays fixed through the drag. Escape and abandoning
  // the canvas discard the gesture without spending a call.
  const retained=[...renderer.selectedUnitIds];
  key('J',{shiftKey:true});
  pointer('pointerdown',683,384);
  pointer('pointermove',785,384);
  frames();
  assert.equal(renderer.plannedOrders.length,0);
  key('Escape');
  pointer('pointerup',785,384);
  assert.equal(renderer.targetingMode,null);
  assert.equal(renderer.plannedOrders.length,0);
  key('J',{shiftKey:true});
  pointer('pointerdown',683,384);
  pointer('pointerup',1400,384);
  assert.equal(renderer.plannedOrders.length,0);
  const pressed=renderer.screenToWorld(683,384);
  pointer('pointerdown',683,384);
  pointer('pointermove',775,384);
  frames();
  const heading=renderer.airAxis;
  assert.equal(heading,2);
  pointer('pointerup',775,384);
  const run=renderer.plannedOrders[0];
  assert.equal(run.axis,heading);
  assert.ok(Math.abs(run.x-pressed.x)<1e-5 && Math.abs(run.z-pressed.z)<1e-5);
  assert.deepEqual([...renderer.selectedUnitIds],retained);
  key('Backspace');
  key('o');
  click('[data-cmd="OFFMAP_STRAFE"]');
  const dragMap=(type,x,y)=>el('#game-minimap-canvas').dispatchEvent(new window.MouseEvent(type,{
    bubbles:true,cancelable:true,clientX:x,clientY:y,button:0
  }));
  dragMap('pointerdown',683,384);
  dragMap('pointermove',571,384);
  frames();
  assert.equal(renderer.airAxis,6);
  assert.equal(renderer.plannedOrders.length,0);
  dragMap('pointercancel',571,384);
  dragMap('pointerup',571,384);
  assert.equal(renderer.plannedOrders.length,0);
  dragMap('pointerdown',683,384);
  dragMap('pointerup',683,482);
  assert.deepEqual(renderer.plannedOrders.map(({x,z,axis})=>[x,z,axis]),[[0,0,4]]);
  key('Backspace');
  click('[data-cmd="OFFMAP_STRAFE"]');
  dragMap('pointerdown',683,384);
  dragMap('pointermove',788,322);
  const axis=renderer.airAxis;
  assert.equal(axis,55/45);
  dragMap('pointerup',788,322);
  assert.equal(renderer.plannedOrders[0].axis,axis);
  key('Backspace');
  key('o');
  console.log('PASS  Strafe drags anchor world and map targets, preserve selection and cancel safely');
  key('J',{shiftKey:true});
  assert.equal(renderer.targetingMode,'OFFMAP_STRAFE');
  key('r');
  pointer('pointerdown',683,384);
  pointer('pointerup',685,387);
  assert.equal(renderer.plannedOrders[0].flight,'strafe');
  assert.equal(renderer.plannedOrders[0].axis,1);
  assert.ok(el('[data-cmd="OFFMAP_HE"]').disabled);
  key('Backspace');
  click('[data-cmd="OFFMAP_HE"]');
  renderer.callbacks.onWorldClick({x:20,z:-40});
  assert.equal(renderer.plannedOrders[0].strikeKind,'he');
  assert.equal(el('[data-cmd="OFFMAP_HE"] .support-status').textContent,'Planned');
  assert.ok(el('[data-cmd="OFFMAP_HE"]').disabled);
  key('Backspace');
  assert.ok(!el('[data-cmd="OFFMAP_HE"]').disabled);
  click('[data-cmd="OFFMAP_SMOKE"]');
  assert.equal(renderer.targetingMode,'OFFMAP_SMOKE');
  key('Escape');
  key('e');
  assert.equal(renderer.targetingMode,'OFFMAP_HE');
  key('Escape');
  key('b');
  click('[data-focus-vl="0"]');
  frames();
  guideStep(2);
  key('6');
  key('q');
  click('[data-focus-vl="0"]');
  frames();
  guideStep(3);
  key(' ');
  frames(5);
  guideStep(4);
  click('#coach-close');
  assert.ok(el('#field-coach').hidden);
  assert.ok(state().tick > 1);
  key(' ');
  key('z');
  const selected = state().units.filter(u => renderer.selectedUnitIds.has(u.id));
  assert.ok(selected.some(u => u.isVehicle) && selected.some(u => !u.isVehicle));
  const house = state().buildings.find(b => b.garrisonable);
  renderer.callbacks.onRightClickOrder({ x: house.x, z: house.z, buildingId: house.id });
  assert.deepEqual(renderer.plannedOrders.map(c => c.orderType), ['GARRISON', 'MOVE']);
  key('Backspace');
  assert.equal(renderer.plannedOrders.length, 0, 'Undo must remove both halves of one garrison command');
  key('1');
  key('j');
  assert.equal(renderer.targetingMode, 'FAST_MOVE');
  click('[data-focus-vl="0"]');
  assert.equal(renderer.plannedOrders[0].orderType, 'FAST_MOVE');
  const lead = selected.find(u => renderer.selectedUnitIds.has(u.id));
  key(' ');
  frames(5);
  assert.equal(lead.order, 'FAST_MOVE');
  click('#btn-hud-briefing');
  click('#resign-battle');
  click('#cancel-resign');
  assert.equal(state().phase,'battle');
  if (!el('#btn-hud-pause').textContent.includes('▶')) key(' ');
  const beforeResign=state().tick;
  click('#btn-hud-briefing');
  click('#resign-battle');
  click('#confirm-resign');
  assert.equal(state().tick,beforeResign+1);
  assert.equal(state().winReason,'resigned');
  assert.match(el('#end-reason').textContent,/Orelia resigned/);
  assert.ok(!el('#btn-aar-download').disabled && !el('#game-aar-modal').hidden);
  click('#btn-aar-again');
  console.log('PASS  Guided battle, mixed garrison undo, rush and resignation report');

  click('[data-side="severia"]');
  deploy({keyboard:true});
  startBattle();
  assert.equal(renderer.playerFaction, 'severia');
  assert.ok(state().units.filter(u => u.faction === 'severia').length > 1, 'Play must restore starting force');
  key('1');
  key('@', { code: 'Digit2', shiftKey: true });
  assert.equal(renderer.selectedUnitIds.size, 2, 'Shift+digit should extend the selection');
  key('0', { altKey: true });
  key('Escape');
  key('0');
  assert.equal(renderer.selectedUnitIds.size, 2, 'Custom group should restore both units');
  const backgroundTick = state().tick;
  for (const hidden of [true, false]) {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new window.Event('visibilitychange'));
    frames();
    assert.equal(state().tick, backgroundTick, 'Returning from a hidden tab should leave the battle paused');
  }
  // Inject a single sighting while paused so spotting rolls cannot move it
  // before the next HUD refresh. L should preserve the custom group.
  const contact = state().units.find(u => u.faction === 'orelia');
  contact.spottedBySeveria = true;
  frames(8);
  const group = [...renderer.selectedUnitIds];
  key('L', { shiftKey:true });
  assert.equal(renderer.quietLabels, true);
  key('L', { shiftKey:true });
  assert.equal(renderer.quietLabels, false);
  key('o');
  key('l');
  assert.equal(el('#map-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(renderer._desiredCamTarget.x, contact.x);
  assert.equal(renderer._desiredCamTarget.z, contact.z);
  assert.deepEqual([...renderer.selectedUnitIds], group);
  click('#game-radio-feed button');
  assert.deepEqual([...renderer.selectedUnitIds], group);
  key(' ');
  frames();
  assert.ok(state().tick > backgroundTick);
  click('#btn-hud-briefing');
  assert.ok(el('#leave-check').hidden, 'Discard needs confirmation');
  click('#leave-battle');
  click('#btn-main-menu');
  console.log('PASS  Keyboard deployment, control groups, tab visibility and radio focus');

  // A click on an opening is a preview until the player accepts it.
  deploy();
  startBattle();
  key(' ');
  key('6');
  key('q');
  click('[data-focus-vl="0"]');
  key('p');
  assert.equal(el('#orders-desk').hidden, false);
  click('[data-opening="ford"]');
  assert.equal(renderer.plannedOrders.length, 1);
  click('#orders-apply');
  const drafted = renderer.plannedOrders.flatMap(c=>c.unitIds);
  assert.equal(drafted.length, 10);
  assert.equal(new Set(drafted).size, 10, 'Player order respected by opening plan');
  key('Backspace');
  assert.equal(renderer.plannedOrders.length, 1, 'One undo removes entire opening plan');
  key('p');
  click('#orders-apply');
  key(' ');
  frames(16);
  assert.equal(state().units.filter(u=>u.faction === 'severia' && u.waypoints.length).length, 10);
  const enemyAdvance = state().units.filter(u=>u.faction === 'orelia' && u.waypoints.length);
  assert.deepEqual(enemyAdvance.map(u=>u.variant), ['scout','recon'], 'The ford patrol and eastern reconnaissance move before the main column');
  assert.ok(enemyAdvance[0].waypoints.at(-1).x < -200 && enemyAdvance[1].waypoints.at(-1).x > 200);
  key(' ');
  key('1');
  key('@', { code:'Digit2', shiftKey:true });
  key('8', {altKey:true});
  key('F', {shiftKey:true});
  const savedTick = state().tick;
  const savedHash = computeStateHash(state());
  click('#btn-hud-briefing');
  click('#save-battle');
  assert.equal(state().phase, 'preview');
  click('#continue-battle');
  frames(3);
  await Promise.resolve();
  frames(4);
  assert.equal(state().phase, 'battle');
  assert.equal(state().tick, savedTick);
  assert.equal(computeStateHash(state()), savedHash);
  assert.equal(renderer.plannedOrders[0].cmd, 'SET_HOLD_FIRE');
  key('Backspace');
  key('Escape');
  key('8');
  assert.equal(renderer.selectedUnitIds.size, 2, 'Custom groups restored');
  key(' ');
  frames();
  assert.ok(state().tick > savedTick);
  click('#btn-hud-briefing');
  assert.ok(el('#leave-check').hidden, 'Discard needs confirmation');
  click('#leave-battle');
  click('#btn-main-menu');
  console.log('PASS  Opening plan preview, undo, save and continue with pending orders and groups');

  click('[data-side="orelia"]');
  click('[data-choice="mp"]');
  const room = el('#mp-room-input');
  room.value = 'qa';
  room.dispatchEvent(new window.Event('input'));
  click('#btn-mp-create');
  const peer = Peer.socket;
  peer.open();
  assert.equal(peer.sent.type, 'CREATE_ROOM');
  assert.equal(peer.url.searchParams.get('room'), 'QA');
  assert.equal(peer.sent.roomCode, 'QA');
  peer.receive({ type: 'ROOM_JOINED', faction: 'orelia', roomCode: 'QA', seed: 479, isHost: true });
  peer.receive({ type: 'PEER_JOINED', players: { orelia: true, severia: true } });
  click('#btn-mp-ready');
  assert.equal(peer.sent.type, 'SET_LOADOUT');
  assert.ok(peer.sent.ready && peer.sent.loadout.length);
  peer.receive({ type: 'MATCH_START', seed: 479,
    loadouts: { orelia: peer.sent.loadout, severia: ['sga_rifle'] } });
  const initialHash = computeStateHash(state());
  frames(8);
  assert.equal(state().units.filter(u => u.faction === 'severia').length, 1);
  assert.equal(peer.sent.type, 'TICK_CMDS');
  const waitingAt = state().tick;
  frames(3);
  assert.equal(state().tick, waitingAt, 'Lockstep waits for the peer');
  peer.receive({ type: 'TICK_CMDS', tick: waitingAt, cmds: [], hash: initialHash });
  frames(3);
  assert.equal(state().tick, waitingAt + 1);
  assert.ok(el('#btn-hud-briefing').disabled, 'Connected match must not exit silently');
  peer.receive({ type: 'PEER_LEFT', players: { orelia: true }, roomCode: 'QA' });
  frames();
  if (el('#game-briefing-modal').hidden) click('#btn-hud-briefing');
  const back = document.querySelector('#btn-close-briefing');
  assert.ok(!back || back.disabled || !/resume/i.test(back.textContent), 'No Resume on disconnected match');
  check();
  console.log('PASS  Multiplayer connection and peer-loss recovery');

  click('#btn-mp-join');
  const retry = Peer.socket;
  retry.open();
  assert.equal(retry.sent.type, 'JOIN_ROOM');
  retry.receive({ type: 'ROOM_JOINED', faction: 'severia', roomCode: 'QA', seed: 479 });
  retry.receive({ type: 'MATCH_START', seed: 479,
    loadouts: { orelia: ['otf_rifle'], severia: ['sga_rifle'] } });
  frames(8);
  retry.receive({ type: 'TICK_CMDS', tick: state().tick, cmds: [], hash: 'mismatch' });
  frames(3);
  assert.equal(retry.readyState, 3);
  assert.match(el('#game-briefing-modal').textContent, /out of sync at tick 0/);
  console.log('PASS  Direct room join and tick-aligned desync detection');
}

el('#panel-play').hidden = false;
const game = initPlayableGame(el('#panel-play'));
run(game).catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => { game.destroy(); window.close(); });
