'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const map = require('./mapData.js');
const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');

const timber = map.ROAD_SEGMENTS.filter(r => r.roadId === 'timberGrade');
const trails = new Map();
for (const seg of map.RIDGE_TRAILS) {
  if (!trails.has(seg.roadId)) trails.set(seg.roadId, []);
  trails.get(seg.roadId).push(seg);
}

test('Highline has a continuous timber road and three graded walking routes through the escarpment', () => {
  assert.equal(trails.size, 3);
  for (const path of [timber, ...trails.values()]) {
    const paved = path === timber;
    assert.ok(path[0].z1 > -110 && path.at(-1).z2 < -175);
    let steep = false;
    for (const r of path) {
      const n = Math.ceil(Math.hypot(r.x2-r.x1, r.z2-r.z1));
      for (let i = 0; i <= n; i++) {
        const x = r.x1 + (r.x2-r.x1)*i/n, z = r.z1 + (r.z2-r.z1)*i/n;
        const terrain = map.getTerrainTypeAt(x, z);
        const grade = map.getSlopeAt(x, z);
        const where = r.roadId + ' at ' + x + ', ' + z;
        assert.ok(terrain === 'asphalt' || (!paved && terrain === 'trail'), where);
        assert.ok(grade < (paved ? .11 : .29), where + ' gradient ' + grade);
        assert.ok(map.getSpeedMultiplierAt(x,z,'infantry') >= 1, where);
        if (paved) assert.ok(map.getSpeedMultiplierAt(x,z,'wheeled') > 1, where);
        if (!paved && grade > .16) {
          assert.equal(map.getSpeedMultiplierAt(x,z,'wheeled'), 0, where);
          steep = true;
        }
      }
    }
    assert.ok(paved || steep, path[0].roadId + ' needs a climbing section');
  }
});

function checkMove(path, modelKey, downhill) {
  const start = { x: path[0].x1, z: path[0].z1 };
  const end = { x: path.at(-1).x2, z: path.at(-1).z2 };
  const [from, to] = downhill ? [end, start] : [start, end];
  const state = createGameState({ seed: 2026, autoStartBattle: true });
  const unit = state.units.find(u => u.faction === 'orelia' && u.modelKey === modelKey && !u.variant);
  const guard = state.units.find(u => u.faction === 'severia' && !u.isVehicle && !u.garrisonBuildingId);
  state.units = [unit,guard];
  Object.assign(unit, from, { y: map.getElevationAt(from.x,from.z), holdFire: true });
  Object.assign(guard, { x: 460, z: 225, holdFire: true });
  const order = { cmd:'ORDER_UNITS', faction:unit.faction, unitIds:[unit.id], orderType:'MOVE', ...to };
  const name = path[0].roadId + ' ' + modelKey + (downhill ? ' downhill' : ' uphill');
  let onRoute = 0, ticks = 0, steepest = 0;
  for (; ticks < 75 * SIM_TICK_RATE; ticks++) {
    stepGameState(state, ticks ? [] : [order]);
    const { x, z } = unit;
    assert.ok(map.getSpeedMultiplierAt(x,z,unit) > 0, name + ' hit impassable terrain');
    steepest = Math.max(steepest,map.getSlopeAt(x,z));
    if (map.getTerrainTypeAt(x,z) === path[0].kind) onRoute++;
    if (!unit.waypoints.length) break;
  }
  assert.ok(Math.hypot(unit.x-to.x, unit.z-to.z) < .25, name + ' missed destination');
  assert.ok(steepest < .47, name + ' climbed the rock face instead of using the cut');
  const fraction = modelKey === 'btr' ? .90 : modelKey === 'tank' ? .70 : .20;
  assert.ok(onRoute > ticks * fraction, name + ' cut too far off route');
}

test('A single order in either direction follows the hillside instead of shortcutting the rock face', () => {
  for (const downhill of [false,true]) {
    for (const model of ['btr','tank']) checkMove(timber,model,downhill);
    for (const path of trails.values()) checkMove(path,'infantry',downhill);
  }
});
