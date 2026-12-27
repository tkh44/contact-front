'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');

const { createGameState, computeStateHash } = require('./simCore.js');
const { isWaterAt, isOnBridge, isOnFord, getElevationAt, PONTOON_BOUNDS } = require('./mapData.js');
const { movementPreview, assaultRoutePreview, waterDragReadout } = require('./movementPreview.js');
const { drawOperations } = require('./operationsMap.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { createPanelRectCache } = require('./layoutCache.js');

function makeRecordingCtx(width = 960, height = 640) {
  const texts = [];
  const strokes = [];
  const rects = [];
  const arcs = [];
  let currentPath = [];
  const base = {
    canvas: { width, height },
    measureText: label => ({ width: String(label).length * 7 }),
    beginPath() { currentPath = []; },
    moveTo(x, y) { currentPath.push({ op: 'moveTo', x, y }); },
    lineTo(x, y) { currentPath.push({ op: 'lineTo', x, y }); },
    arc(x, y, r) { arcs.push({ x, y, r }); },
    stroke() {
      if (currentPath.length) strokes.push({ color: this.strokeStyle, pts: currentPath.slice() });
    },
    fillRect(x, y, w, h) { rects.push({ fill: this.fillStyle, x, y, w, h }); },
    fillText(label, x, y) { texts.push({ label: String(label), x, y, fill: this.fillStyle }); },
    save() {}, restore() {}, setLineDash() {}, setTransform() {}, clearRect() {},
    strokeRect() {}, fill() {}, closePath() {}, translate() {}, rotate() {}
  };
  return { ctx: base, texts, strokes, rects, arcs };
}

async function makeProjectedView(height = 180) {
  const THREE = await import('three');
  const rect = { left: 0, top: 0, width: 1280, height: 720 };
  const perspCamera = new THREE.PerspectiveCamera(32, 16 / 9, 1.5, 1100);
  const orthoCamera = new THREE.OrthographicCamera(-80, 80, 45, -45, 1.5, 1100);
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _viewW: rect.width, _viewH: rect.height, _tmpProj: new THREE.Vector3(),
    _ndc: new THREE.Vector2(), _raycaster: new THREE.Raycaster(),
    _groundPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    canvas: { getBoundingClientRect: () => rect }, _updateShadowFrustum() {},
    camPitch: 48 * Math.PI / 180, camTarget: new THREE.Vector3(), _desiredCamTarget: new THREE.Vector3(),
    perspCamera, orthoCamera, activeCamera: perspCamera,
    renderStyle: 'pbr', _unitRecords: new Map(), _plateHits: [], _vlRecords: new Map(),
    playerFaction: 'orelia', _hoverWorld: {}, selectedUnitIds: new Set(),
    previewGroup: new THREE.Group(), plannedOrders: [], hudObstacles: []
  });
  view._buildTacticalPreviewGizmos();
  view.framePosition(240, 0, height, 0);
  return view;
}

function assertPathDry(from, path, msg) {
  assert.ok(path.length >= 2, `${msg}: expected multi-leg A* route, got ${path.length} leg(s)`);
  let prev = from;
  for (const wp of path) {
    const steps = Math.max(8, Math.ceil(Math.hypot(wp.x - prev.x, wp.z - prev.z) / 2));
    for (let i = 0; i <= steps; i++) {
      const sx = prev.x + (wp.x - prev.x) * (i / steps);
      const sz = prev.z + (wp.z - prev.z) * (i / steps);
      assert.ok(!isWaterAt(sx, sz), `${msg}: route entered water at (${sx.toFixed(1)}, ${sz.toFixed(1)})`);
    }
    prev = wp;
  }
}

test('vehicle ASSAULT (X) ground hover across river draws routed A* path on battlefield and Operations Map', async () => {
  const view = await makeProjectedView(240);
  const state = view._latestState = createGameState({ seed: 2026, autoStartBattle: true });
  const tank = state.units.find(u => u.typeId === 'otf_tank');
  Object.assign(tank, { x: 180, z: 120, y: getElevationAt(180, 120) });
  const startHash = computeStateHash(state);
  view._unitRecords.set(tank.id, { id: tank.id, unitData: tank, faction: tank.faction, root: { visible: true, position: tank } });
  view.selectedUnitIds = new Set([tank.id]);
  view.targetingMode = 'ASSAULT';
  view._pointer = { x: 640, y: 360 };
  view._hoverWorld = { x: 180, y: getElevationAt(180, -120), z: -120, hoverUnitId: null, buildingId: null };
  view.framePosition(180, -80, 360, 0);

  const preview = movementPreview(state, [tank], 'ASSAULT', view._hoverWorld, [], false);
  assertPathDry(tank, preview.path, 'tank ground ASSAULT');
  const chord = Math.hypot(180 - tank.x, -120 - tank.z);
  assert.ok(preview.distance > chord + 40, `routed distance (${preview.distance.toFixed(1)}) must exceed straight chord (${chord})`);
  assert.match(preview.label, new RegExp(`ASSAULT · ${Math.round(preview.distance)} m`));

  // Battlefield _drawRoutes must trace multi-point routed path, not a 2-point straight chord
  const bf = makeRecordingCtx(1280, 720);
  const tags = [];
  view._drawRoutes(bf.ctx, tags);
  const routeStroke = bf.strokes.find(s => s.color === '#8af1d0');
  assert.ok(routeStroke && routeStroke.pts.length === preview.path.length + 1, 'battlefield ASSAULT draws full A* polyline');
  assert.ok(tags.some(t => t.label === preview.label), 'battlefield ASSAULT tag reports routed meters');

  // Expanded Operations Map must also draw the routed A* polyline and routed meters
  const ops = makeRecordingCtx(960, 640);
  drawOperations(ops.ctx, state, {
    side: 'orelia', selected: view.selectedUnitIds, pending: [],
    pointer: view._hoverWorld, targeting: 'ASSAULT', width: 960, displayWidth: 960, tickRate: 30
  }, (x, z) => [480 + x, 320 + z]);
  const opsRoute = ops.strokes.find(s => s.color === '#8af1d0');
  assert.ok(opsRoute && opsRoute.pts.length === preview.path.length + 1, 'operations map ASSAULT draws full A* polyline');
  assert.ok(ops.texts.some(t => t.label === preview.label), 'operations map ASSAULT tag reports routed meters');

  assert.equal(computeStateHash(state), startHash, 'ASSAULT preview must never mutate simulation state');
});

test('enemy-vehicle ASSAULT (X) across river routes assaulting infantry around water with routed distance on both views', async () => {
  const view = await makeProjectedView(240);
  const state = view._latestState = createGameState({ seed: 2026, autoStartBattle: true });
  const tank = state.units.find(u => u.typeId === 'otf_tank');
  const rifle = state.units.find(u => u.typeId === 'otf_rifle');
  const foeTank = state.units.find(u => u.typeId === 'sga_tank');
  Object.assign(tank, { x: 160, z: 120, y: getElevationAt(160, 120) });
  Object.assign(rifle, { x: 180, z: 120, y: getElevationAt(180, 120) });
  Object.assign(foeTank, { x: 180, z: -120, y: getElevationAt(180, -120), spottedByOrelia: true, speed: 0 });
  const startHash = computeStateHash(state);
  for (const u of [tank, rifle, foeTank]) {
    view._unitRecords.set(u.id, { id: u.id, unitData: u, faction: u.faction, root: { visible: true, position: u } });
  }
  view.framePosition(180, -80, 360, 0);
  // Put tank first in selection to verify the assaulting squad (rifle) owns the preview route!
  view.selectedUnitIds = new Set([tank.id, rifle.id]);
  view.targetingMode = 'ASSAULT';
  view._pointer = { x: 640, y: 360 };
  view._hoverWorld = { x: foeTank.x, y: foeTank.y, z: foeTank.z, hoverUnitId: foeTank.id, buildingId: null };

  const route = assaultRoutePreview(state, [tank, rifle], foeTank, [], false, false);
  assert.equal(route.unit.id, rifle.id, 'must route the AT-charge squad, not selected[0] tank');
  assertPathDry(rifle, route.path, 'enemy-vehicle ASSAULT');
  const chord = Math.hypot(foeTank.x - rifle.x, foeTank.z - rifle.z);
  assert.ok(route.distance > chord + 40, `routed distance (${route.distance.toFixed(1)}) must exceed straight chord (${chord})`);
  const expectedMeters = `${Math.round(route.distance)} m`;

  const bf = makeRecordingCtx(1280, 720);
  const tags = [];
  view._drawRoutes(bf.ctx, tags);
  const bfRoute = bf.strokes.find(s => s.color === '#a1edbc' || s.color === '#ff977c');
  assert.ok(bfRoute && bfRoute.pts.length === route.path.length + 1, 'battlefield vehicle assault uses full A* path');
  assert.ok(tags.some(t => t.label.includes('CLOSE ASSAULT') && t.label.includes(expectedMeters)), 'battlefield label shows routed meters');

  const ops = makeRecordingCtx(960, 640);
  drawOperations(ops.ctx, state, {
    side: 'orelia', selected: view.selectedUnitIds, pending: [],
    pointer: view._hoverWorld, targeting: 'ASSAULT', width: 960, displayWidth: 960, tickRate: 30
  }, (x, z) => [480 + x, 320 + z]);
  const opsRoute = ops.strokes.find(s => s.color === '#a1edbc' || s.color === '#ff977c');
  assert.ok(opsRoute && opsRoute.pts.length === route.path.length + 1, 'operations map vehicle assault draws full A* path');
  assert.ok(ops.texts.some(t => t.label.includes('CLOSE ASSAULT') && t.label.includes(expectedMeters)), 'operations map label shows routed meters');

  // Tank-only selection cannot assault a vehicle: show NO CHARGE without drawing a straight chord through water
  view.selectedUnitIds = new Set([tank.id]);
  const bfNoCharge = makeRecordingCtx(1280, 720);
  const tagsNoCharge = [];
  view._drawRoutes(bfNoCharge.ctx, tagsNoCharge);
  assert.equal(bfNoCharge.strokes.filter(s => s.color === '#ff977c' || s.color === '#a1edbc').length, 0, 'no fake straight chord when tank has NO CHARGE');
  assert.ok(tagsNoCharge.some(t => t.label === 'NO CHARGE'));

  assert.equal(computeStateHash(state), startHash);
});

test('deep-water right-click-drag classifies bridge snap, ford snap, and dry-bank clamp with live ghost marker', async () => {
  const view = await makeProjectedView(160);
  const state = view._latestState = createGameState({ seed: 2026, autoStartBattle: true });
  const tank = state.units.find(u => u.typeId === 'otf_tank');
  const rifle = state.units.find(u => u.typeId === 'otf_rifle');

  // 1. 17 m W of East Pontoon (252, 4) -> WATER · SNAPS TO BRIDGE at (276, 4)
  assert.ok(isWaterAt(252, 4));
  const nearPontoon = movementPreview(state, [tank], 'MOVE', { x: 252, z: 4 }, [], false, 0.5);
  assert.equal(nearPontoon.warning, 'Water · Snapped to pontoon', 'preserve backward-compatible warning string');
  assert.equal(nearPontoon.snapKind, 'bridge');
  assert.equal(nearPontoon.dragLabel, 'WATER · SNAPS TO BRIDGE');
  assert.equal(nearPontoon.destination.x, PONTOON_BOUNDS.centerX);
  assert.ok(isOnBridge(nearPontoon.destination.x, nearPontoon.destination.z));

  // 2. Open river (230, 4) -> WATER · STOPS AT BANK at clamped dry bank
  assert.ok(isWaterAt(230, 4));
  const openRiver = movementPreview(state, [tank], 'MOVE', { x: 230, z: 4 }, [], false, 0.5);
  assert.equal(openRiver.snapKind, 'bank');
  assert.equal(openRiver.dragLabel, 'WATER · STOPS AT BANK');
  assert.ok(openRiver.destination && !isWaterAt(openRiver.destination.x, openRiver.destination.z), 'clamped destination must be dry bank');

  // 3. Water next to Western Ford (-295, 4): infantry snaps to ford, heavy tank stops at bank
  assert.ok(isWaterAt(-295, 4));
  const infFord = movementPreview(state, [rifle], 'MOVE', { x: -295, z: 4 }, [], false, 0);
  assert.equal(infFord.snapKind, 'ford');
  assert.equal(infFord.dragLabel, 'WATER · SNAPS TO FORD');
  assert.ok(isOnFord(infFord.destination.x, infFord.destination.z));

  const tankFord = movementPreview(state, [tank], 'MOVE', { x: -295, z: 4 }, [], false, 0);
  assert.equal(tankFord.snapKind, 'bank');
  assert.equal(tankFord.dragLabel, 'WATER · STOPS AT BANK');
  assert.ok(!isWaterAt(tankFord.destination.x, tankFord.destination.z) && !isOnFord(tankFord.destination.x, tankFord.destination.z));

  // 4. Verify BattleRenderer HUD overlay + 3D amber facing cone & ghost destination marker
  const prevWin = globalThis.window;
  globalThis.window = { devicePixelRatio: 1 };
  try {
    view.framePosition(264, 4, 160, 0);
    view.hudCanvas = { width: 1280, height: 720 };
    const hud = makeRecordingCtx(1280, 720);
    view.hudCtx = hud.ctx;
    view._rightDrag = {
      anchorX: 252, anchorY: -2, anchorZ: 4,
      destination: nearPontoon.destination,
      warning: nearPontoon.warning,
      dragLabel: nearPontoon.dragLabel,
      snapKind: nearPontoon.snapKind,
      blocked: false,
      facingYaw: 0,
      dragged: true,
      coverSpots: []
    };
    view._updateRightDragGizmos();
    assert.equal(view._fireConeMesh.visible, true);
    assert.equal(view._fireConeMesh.position.x, PONTOON_BOUNDS.centerX, 'facing cone placed at snapped bridge deck');
    assert.equal(view._fireConeMat.color.getHex(), 0xf5b82e, 'facing cone switches from green to amber warning');

    view._renderHudOverlay();
    assert.ok(hud.texts.some(t => t.label === 'WATER · SNAPS TO BRIDGE · HDG 0°'), 'HUD displays crisp WATER · SNAPS TO BRIDGE readout');
    assert.ok(!hud.texts.some(t => t.label.includes('OPEN GROUND')), 'never displays OPEN GROUND in deep water');
    assert.ok(hud.arcs.some(a => a.r >= 8), 'renders snapped ghost destination marker ring');

    // Switch to open river (230, 4)
    view.framePosition(230, 30, 160, 0);
    const hudBank = makeRecordingCtx(1280, 720);
    view.hudCtx = hudBank.ctx;
    view._rightDrag = {
      anchorX: 230, anchorY: -2, anchorZ: 4,
      destination: openRiver.destination,
      warning: openRiver.warning,
      dragLabel: openRiver.dragLabel,
      snapKind: openRiver.snapKind,
      blocked: false,
      facingYaw: 0,
      dragged: false,
      coverSpots: []
    };
    view._updateRightDragGizmos();
    assert.equal(view._fireConeMesh.position.x, openRiver.destination.x);
    assert.equal(view._fireConeMesh.position.z, openRiver.destination.z);
    view._renderHudOverlay();
    assert.ok(hudBank.texts.some(t => t.label === 'WATER · STOPS AT BANK'), 'HUD displays WATER · STOPS AT BANK');
    assert.ok(waterDragReadout([tank], { x: 252, z: 4 }, { x: 276, z: 4 }, { x: 276, z: 4 }).label === 'WATER · SNAPS TO BRIDGE');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('Operations Map renders legible East Pontoon deck and crisp Pontoon label matching Span/Ford', () => {
  const state = createGameState({ seed: 2026, autoStartBattle: true });
  const ops = makeRecordingCtx(960, 640);
  drawOperations(ops.ctx, state, {
    side: 'orelia', selected: new Set(), pending: [],
    pointer: null, targeting: null, width: 960, displayWidth: 960, tickRate: 30
  }, (x, z) => [480 + x, 320 + z]);

  assert.ok(ops.texts.some(t => t.label === 'Pontoon'), 'Operations Map displays crisp Pontoon label');
  const deckRect = ops.rects.find(r =>
    r.fill === '#6c7e6a' &&
    Math.abs(r.x - (480 + PONTOON_BOUNDS.minX)) <= 1 &&
    Math.abs(r.w - (PONTOON_BOUNDS.maxX - PONTOON_BOUNDS.minX)) <= 1
  );
  assert.ok(deckRect, 'Operations Map overprints clearly legible East Pontoon deck over the river');

  // Even when friendly units sit right on the east side of the pontoon, label shifts cleanly and stays present
  const rifle = state.units.find(u => u.typeId === 'otf_rifle');
  Object.assign(rifle, { x: PONTOON_BOUNDS.centerX + 35, z: 4 });
  const opsBusy = makeRecordingCtx(960, 640);
  drawOperations(opsBusy.ctx, state, {
    side: 'orelia', selected: new Set(), pending: [],
    pointer: null, targeting: null, width: 960, displayWidth: 960, tickRate: 30
  }, (x, z) => [480 + x, 320 + z]);
  assert.ok(opsBusy.texts.some(t => t.label === 'Pontoon'), 'Pontoon label stays visible when troops approach');
});

test('ResizeObserver DOM panel rect cache avoids redundant getBoundingClientRect calls between resizes', () => {
  let resizeCb = null;
  const observed = [];
  let disconnected = false;
  class FakeResizeObserver {
    constructor(cb) { resizeCb = cb; }
    observe(el) { observed.push(el); }
    disconnect() { disconnected = true; }
  }
  const listeners = new Map();
  const fakeWindow = {
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); }
  };

  function makeEl(rect) {
    let calls = 0;
    return {
      rect,
      get calls() { return calls; },
      getBoundingClientRect() { calls++; return { ...this.rect }; }
    };
  }

  const hud = makeEl({ left: 0, top: 0, width: 1280, height: 720 });
  const panels = [
    makeEl({ left: 0, top: 0, width: 1280, height: 52 }),
    makeEl({ left: 1000, top: 500, width: 260, height: 200 }),
    makeEl({ left: 12, top: 620, width: 320, height: 88 })
  ];
  const all = [hud, ...panels];
  const cache = createPanelRectCache(all, { ResizeObserver: FakeResizeObserver, window: fakeWindow });

  assert.equal(cache.hasObserver(), true);
  assert.equal(observed.length, all.length);
  assert.equal(cache.getMeasureCount(), 0);

  // First poll reads each element once
  assert.equal(cache.getRect(hud).width, 1280);
  for (const p of panels) cache.getRect(p);
  assert.equal(cache.getMeasureCount(), all.length);
  assert.ok(all.every(el => el.calls === 1));

  // 50 subsequent 140 ms HUD polls trigger ZERO redundant getBoundingClientRect() calls
  for (let i = 0; i < 50; i++) {
    cache.getRect(hud);
    for (const p of panels) cache.getRect(p);
  }
  assert.equal(cache.getMeasureCount(), all.length, '0 redundant layout reads between resizes');
  assert.ok(all.every(el => el.calls === 1));

  // ResizeObserver invalidation triggers exactly one fresh read pass
  panels[1].rect = { left: 960, top: 480, width: 300, height: 220 };
  resizeCb();
  assert.equal(cache.isDirty(), true);
  assert.equal(cache.getRect(panels[1]).width, 300);
  assert.equal(cache.getMeasureCount(), all.length * 2);

  // Window resize invalidates cache cleanly
  hud.rect = { left: 0, top: 0, width: 1920, height: 1080 };
  listeners.get('resize')();
  assert.equal(cache.getRect(hud).width, 1920);
  assert.equal(cache.getMeasureCount(), all.length * 3);

  // Dispose disconnects ResizeObserver and unbinds window resize listener
  cache.dispose();
  assert.equal(disconnected, true);
  assert.equal(listeners.has('resize'), false);

  // Fallback without ResizeObserver (Node / minimal jsdom) works cleanly without throwing
  const fallbackEl = makeEl({ left: 4, top: 8, width: 200, height: 100 });
  const fallback = createPanelRectCache([fallbackEl], { ResizeObserver: null, window: null });
  assert.equal(fallback.hasObserver(), false);
  assert.equal(fallback.getRect(fallbackEl).width, 200);
  assert.equal(fallback.getRect(fallbackEl).height, 100);
  assert.equal(fallbackEl.calls, 1);
  fallbackEl.rect = { left: 4, top: 8, width: 240, height: 100 };
  fallback.invalidate();
  assert.equal(fallback.getRect(fallbackEl).width, 240);
  assert.equal(fallbackEl.calls, 2);
  fallback.dispose();
});
