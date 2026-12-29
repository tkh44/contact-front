'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const lg = require('./laurelGateData.js');
const map = require('./mapData.js');
const ew = require('./earthworks.js');
const sight = require('./terrainSight.js');
const fp = require('./buildingFootprint.js');
const gar = require('./garrison.js');
const od = require('./objectiveDefense.js');
const sim = require('./simCore.js');
const { openings, openingOrders } = require('./openingOrders.js');

test('Laurel Gate meets map budgets, pre-owned VLs, and non-overlapping setup zones', () => {
  const state = map.createInitialMapObjects();
  assert.equal(map.MAP_BOUNDS.width, 960);
  assert.equal(map.MAP_BOUNDS.depth, 640);
  assert.equal(state.vls.length, 5);
  assert.equal(state.vls[0].owner, null);
  assert.equal(state.vls[0].capture, 0);
  for (let i = 1; i < 5; i++) {
    assert.equal(state.vls[i].owner, 'severia', `${state.vls[i].id} must start Severia-owned`);
    assert.equal(state.vls[i].capture, -100);
  }
  assert.ok(state.buildings.length <= 32, 'Uint32Array building mask cap <= 32');
  assert.equal(state.buildings.length, 31);
  for (const id of ['highline_timber_office', 'mynatt_mill', 'highline_fire_warden', 'orchard_packhouse']) {
    const b = state.buildings.find(b => b.id === id);
    assert.ok(b?.garrisonable && !b.passable, id + ' must offer real shelter');
  }
  assert.equal(map.CROSSINGS.length, 5);
  assert.equal(ew.EARTHWORKS.filter((w) => w.kind === 'trench').length, 25);
  assert.equal(ew.EARTHWORKS.filter((w) => w.kind === 'crater').length, 113);
  assert.ok(map.SETUP_ZONES.orelia.maxX < map.SETUP_ZONES.severia.minX, 'Setup zones must not overlap');
});

test('Laurel Gate wheeled roads stay clear of buildings, props, earthworks, and within grade limits', () => {
  const state = map.createInitialMapObjects();
  for (const [name, pts] of Object.entries(lg.roadPolylines)) {
    if (name === 'mynattTrail') continue;
    let maxGrade = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.ceil(len / 2);
      let prevY = map.getElevationAt(a.x, a.z);
      for (let j = 1; j <= steps; j++) {
        const x = a.x + (b.x - a.x) * j / steps;
        const z = a.z + (b.z - a.z) * j / steps;
        const y = map.getElevationAt(x, z);
        const terr = map.getTerrainTypeAt(x, z);
        assert.ok(['asphalt', 'cobblestone', 'bridge'].includes(terr), `${name} blocked at (${x.toFixed(1)},${z.toFixed(1)}): ${terr}`);
        assert.equal(ew.excavation(x, z), 0, `${name} overlaps earthwork at (${x.toFixed(1)},${z.toFixed(1)})`);
        assert.ok(!state.buildings.some((o) => !o.passable && fp.isInsideBuilding(o, x, z, 3.5)), `${name} overlaps building at (${x.toFixed(1)},${z.toFixed(1)})`);
        assert.ok(!state.props.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + 2.5), `${name} overlaps prop at (${x.toFixed(1)},${z.toFixed(1)})`);
        const grade = Math.abs(y - prevY) / (len / steps);
        if (terr !== 'bridge' && grade > maxGrade) maxGrade = grade;
        prevY = y;
      }
    }
    if (name === 'us441') assert.ok(maxGrade <= 0.026, `US-441 grade ${(maxGrade * 100).toFixed(2)}% > 2.6%`);
    if (name === 'bypass') assert.ok(maxGrade <= 0.065, `North Bypass grade ${(maxGrade * 100).toFixed(2)}% > 6.5%`);
  }
  // Visitor Lodge HQ is cleanly offset >= 24 m clear north of US-441 centerline
  const lodge = state.buildings.find((b) => b.id === 'visitor_lodge_hq');
  assert.ok(lodge && Math.abs(26 - lodge.z) - lodge.depth / 2 >= 24, 'Visitor Lodge must sit >= 24 m clear of US-441');
  // Mynatt Ravine Trail stays strictly south of the West Prong river and blocks wheeled vehicles
  for (const pt of lg.roadPolylines.mynattTrail) {
    assert.ok(pt.z > map.getRiverZCenter(pt.x) + map.getRiverHalfWidth(pt.x) + 20, 'Mynatt trail must stay south of river');
    assert.equal(map.getSpeedMultiplierAt(pt.x, pt.z, 'wheeled'), 0, 'Mynatt trail must block wheeled vehicles');
    assert.ok(map.getSpeedMultiplierAt(pt.x, pt.z, 'infantry') > 0.5, 'Mynatt trail must allow infantry');
  }
});

test('Laurel Gate channel and water checks agree with full river projections', () => {
  function check(x, z) {
    const r = lg.sampleRiver(x, z);
    const channel = r.dist <= r.halfWidth;
    const water = channel && !map.isOnBridge(x, z) && !map.isOnFord(x, z);
    assert.equal(map.isRiverChannelAt(x, z), channel, `channel at ${x},${z}`);
    assert.equal(map.isWaterAt(x, z), water, `water at ${x},${z}`);
  }
  // Farthest points from the nearest grid sample, including off-map edges.
  for (let z = -321; z <= 321; z += 2) {
    for (let x = -481; x <= 481; x += 2) check(x, z);
  }
  // Probe both banks within a fraction of a millimeter of the threshold.
  for (let i = 1; i < lg.riverPolyline.length; i++) {
    const a = lg.riverPolyline[i - 1], b = lg.riverPolyline[i];
    const r = lg.sampleRiver((a.x + b.x) / 2, (a.z + b.z) / 2);
    for (const side of [-1, 1]) {
      for (const delta of [-1e-7, 0, 1e-7]) {
        const offset = side * (r.halfWidth + delta);
        check(r.cx - r.tz * offset, r.cz + r.tx * offset);
      }
    }
  }
});

test('Laurel Gate crossings achieve bank-to-bank clearance and cliff slopes enforce impassability', () => {
  for (const c of map.CROSSINGS) {
    assert.ok(!map.isWaterAt(c.entryA.x, c.entryA.z), `${c.id} entryA must be dry land`);
    assert.ok(!map.isWaterAt(c.entryB.x, c.entryB.z), `${c.id} entryB must be dry land`);
    assert.ok(!map.isWaterAt(c.x, c.z), `${c.id} center must not be deep water`);
  }
  assert.equal(map.getTerrainTypeAt(44, 6), 'bridge');
  assert.ok(Math.abs(map.getElevationAt(44, 6) - 5.2) < 0.01);
  assert.equal(map.getTerrainTypeAt(-172, 154), 'footbridge');
  assert.equal(map.getSpeedMultiplierAt(-172, 154, 'infantry') > 0, true);
  assert.equal(map.getSpeedMultiplierAt(-172, 154, 'amphibious'), 0);
  assert.equal(map.getSpeedMultiplierAt(-172, 154, 'wheeled'), 0);
  assert.equal(map.getTerrainTypeAt(-64, 126), 'ford');
  assert.equal(map.getSpeedMultiplierAt(-64, 126, 'tracked'), 0);
  assert.equal(map.getSpeedMultiplierAt(-64, 126, 'wheeled'), 0);
  assert.ok(map.getSpeedMultiplierAt(-64, 126, 'amphibious') > 0.7);
  assert.ok(map.getSpeedMultiplierAt(-64, 126, 'infantry') > 0.7);

  // Cliff impassability: > 0.45 blocks all vehicles; > 0.75 blocks all units
  assert.equal(map.getTerrainTypeAt(20, -148), 'cliff');
  assert.ok(map.getSlopeAt(20, -148) > 0.45);
  assert.equal(map.getSpeedMultiplierAt(20, -148, 'tracked'), 0);
  assert.equal(map.getSpeedMultiplierAt(20, -148, 'wheeled'), 0);
  assert.equal(map.getSpeedMultiplierAt(20, -148, 'amphibious'), 0);
  assert.ok(map.getSlopeAt(0, -275) > 0.75);
  assert.equal(map.getSpeedMultiplierAt(0, -275, 'infantry'), 0);
  assert.ok(map.getSlopeAt(0, 265) > 0.75);
  assert.equal(map.getSpeedMultiplierAt(0, 265, 'infantry'), 0);
});

test('Laurel Gate heightfield LOS masks Bypass reverse slope and grants over-canopy Overlook sightlines', () => {
  const state = map.createInitialMapObjects();
  assert.equal(sight.terrainObstruction({ forests: [] }, { x: -28, z: 6 }, { x: -200, z: -242 }), 'RIDGE');
  assert.equal(sight.terrainObstruction(state, { x: 118, z: 104 }, { x: -200, z: -242 }), 'RIDGE');
  // Over-canopy plunging LOS from +22 m Highline Overlook (VL-2 & T8)
  assert.equal(sight.terrainObstruction(state, { x: 35, z: -192 }, { x: -28, z: 6 }), null);
  assert.equal(sight.terrainObstruction(state, { x: 35, z: -192 }, { x: 44, z: 6 }), null);
  assert.equal(sight.terrainObstruction(state, { x: 35, z: -192 }, { x: 278, z: -92 }), null);
  assert.equal(sight.terrainObstruction(state, { x: 30, z: -169 }, { x: 44, z: 6 }), null);
  // 100mm AT gun pit T5 down US-441 through CCC Bridge & Park Gate
  assert.equal(sight.terrainObstruction(state, { x: 169, z: -10 }, { x: 44, z: 6 }), null);
  assert.equal(sight.terrainObstruction(state, { x: 169, z: -10 }, { x: -28, z: 6 }), null);
});

test('Laurel Gate bunkers B1-B4 have verified +-72 deg watch arcs, objective reach, and legal earthworks', () => {
  const state = map.createInitialMapObjects();
  const checkArc = (bId, seenPts, blindPts) => {
    const b = state.buildings.find((x) => x.id === bId);
    assert.ok(b && b.kind === 'bunker' && b.cover === 0.90 && b.maxHp === 500, bId);
    const u = { x: b.x, z: b.z, garrisonBuildingId: b.id, windowYaw: b.watchYaw };
    for (const pt of seenPts) assert.equal(gar.watching(u, pt), true, `${bId} must cover (${pt.x},${pt.z})`);
    for (const pt of blindPts) assert.equal(gar.watching(u, pt), false, `${bId} must be blind to (${pt.x},${pt.z})`);
  };
  checkArc('bunker_north_gate', [{ x: -28, z: 6 }, { x: -182, z: 6 }, { x: -64, z: 126 }], [{ x: 35, z: -192 }]);
  checkArc('bunker_south_bridge', [{ x: 44, z: 6 }, { x: -28, z: 6 }, { x: -64, z: 126 }], [{ x: 135, z: 208 }]);
  checkArc('bunker_east_knob', [{ x: 44, z: 6 }, { x: -28, z: 6 }, { x: -64, z: 126 }], [{ x: 135, z: 208 }]);
  checkArc('bunker_lodge_gate', [{ x: 278, z: -92 }, { x: 155, z: 12 }], [{ x: 285, z: 115 }]);

  assert.equal(od.buildingControlsObjective(state, state.vls[2], state.buildings.find((b) => b.id === 'bunker_north_gate')), true);
  assert.equal(od.buildingControlsObjective(state, state.vls[3], state.buildings.find((b) => b.id === 'bunker_east_knob')), true);
  assert.equal(od.buildingControlsObjective(state, state.vls[4], state.buildings.find((b) => b.id === 'visitor_lodge_hq')), true);

  for (const w of ew.EARTHWORKS) {
    for (const p of ew.earthworkSpots(w)) {
      const t = map.getTerrainTypeAt(p.x, p.z);
      assert.ok(['field', 'urban', 'forest'].includes(t), `${w.id} spot on ${t}`);
      assert.ok(!state.buildings.some((b) => !b.passable && fp.isInsideBuilding(b, p.x, p.z, 1)));
    }
  }
});

test('Laurel Gate tactical deployment presets and 3 opening orders produce valid legal plans', () => {
  const st = sim.createGameState({ seed: 2026, autoStartBattle: false });
  assert.equal(st.factions.orelia.tickets, 320);
  assert.equal(st.factions.severia.tickets, 280);
  for (const presetId of sim.DEPLOY_PRESET_IDS) {
    const layout = sim.computeDeployPresetLayout(st, 'orelia', presetId);
    assert.equal(layout.placements.length, st.units.filter((u) => u.faction === 'orelia').length, presetId);
    for (const p of layout.placements) {
      assert.ok(map.isInSetupZone('orelia', p.x, p.z), `${presetId} placement outside Orelia setup zone`);
      assert.ok(!map.isWaterAt(p.x, p.z), `${presetId} placement in water`);
    }
  }
  assert.equal(openings.length, 3);
  sim.stepGameState(st, [{ cmd: 'START_BATTLE' }]);
  for (const op of openings) {
    const orders = openingOrders(st, 'orelia', op.id, [], new Set());
    assert.ok(orders.length >= 2, `Opening ${op.id} should issue orders`);
  }
});

test('Laurel Gate keeps the full road width clear and reserves the occupied camp', () => {
  for (const road of [...lg.roads, ...lg.ridgeTrails.filter(r => r.kind === 'mud_road')]) {
    const { x1, z1, x2, z2, halfWidth } = road;
    assert.ok(halfWidth >= 6.5, road.roadId);
    const dx = x2 - x1, dz = z2 - z1;
    for (const p of [...lg.props, ...lg.forests]) {
      const t = Math.max(0, Math.min(1, ((p.x-x1)*dx + (p.z-z1)*dz) / (dx*dx + dz*dz)));
      assert.ok(Math.hypot(p.x-x1-t*dx,p.z-z1-t*dz) >= halfWidth + p.radius, road.roadId + ' intersects ' + p.id);
    }
  }
  for (const site of lg.laurelCampBlockers) {
    for (const mobility of ['infantry','tracked','wheeled']) {
      assert.equal(map.getSpeedMultiplierAt(site.x, site.z, mobility), 0, site.id);
    }
  }
  assert.ok(map.getSpeedMultiplierAt(440, 98.4, 'infantry') > 0);
});

test('each long traverse seats a squad at the commanded bay, including both ends', () => {
  const state = map.createInitialMapObjects();
  const lines = ew.EARTHWORKS.filter(w => w.bays);
  assert.equal(lines.length, 13);
  for (const line of lines) {
    for (const u of [-line.rx + 2, 0, line.rx - 2]) {
      const aim = ew.earthworkPoint(line,u,ew.traverse(line,u));
      const squad = sim.getCoverPreviewSpots(state,aim.x,aim.z,0,7);
      assert.equal(new Set(squad.map(s => s.x + '/' + s.z)).size,7);
      for (const s of squad) {
        assert.equal(ew.earthworkAt(s.x,s.z),line,line.name);
        assert.ok(Math.hypot(s.x-aim.x,s.z-aim.z)<12,line.name);
        assert.equal(s.coverQuality,'high');
        assert.equal(s.coverKind,'trench');
      }
    }
  }
});

test('open field posts have accessible supply cases and directional cover at the baskets', () => {
  const {fieldPosts} = require('./laurelFieldworks.js');
  const state = map.createInitialMapObjects();
  assert.equal(fieldPosts.length,5);
  for(const site of fieldPosts) {
    const nearby = state.props.filter(p => Math.hypot(p.x-site.x,p.z-site.z)<13);
    const crate = nearby.find(p => p.kind==='crates');
    assert.ok(crate?.ammoRemaining > 0 && map.getSpeedMultiplierAt(crate.x,crate.z,'infantry') > 0,site.name);
    const baskets = nearby.filter(p => p.kind==='gabion');
    assert.ok(baskets.length >= 4);
    for (const p of baskets) {
      assert.ok(sim.getCoverPreviewSpots(state,p.x,p.z).some(s => s.coverKind==='sandbag' && s.coverQuality==='high'));
      assert.ok(!ew.earthworkAt(p.x,p.z));
    }
  }
});
