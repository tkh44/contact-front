'use strict';

const assert = require('node:assert/strict');
const { Worker, workerData } = require('node:worker_threads');
const { once } = require('node:events');
const test = require('node:test');

// Each theater has its own immutable terrain and module cache.
process.env.CONTACT_FRONT_MAP = workerData === 'orchard' ? 'orchard' : 'siversk';
require('./runSimCli.js');
const { getElevationAt, createInitialMapObjects } = require('./mapData.js');
const { terrainObstruction } = require('./terrainSight.js');
const map = createInitialMapObjects();

function check(state, a, b, expected) {
  assert.equal(terrainObstruction(state, a, b), expected);
  assert.equal(terrainObstruction(state, b, a), expected);
}

if (workerData === 'orchard') {
  check(map, { x: -200, z: 102 }, { x: -143, z: 102 }, 'WOODS');
  check(map, { x: -180, z: 102 }, { x: -160, z: 102 }, null);
  check(map, { x: 166, z: 138 }, { x: 475, z: 138 }, 'RIDGE');
  check(map, map.vls[1], map.vls[2], null);
  for (const x of [-118, 0, 118]) check(map, { x, z: -205 }, { x, z: 205 }, null);
} else {
  test('short forest edges remain visible while deep woodland blocks sight', () => {
    check(map, { x: -410, z: 92 }, { x: -302, z: 92 }, 'WOODS');
    check(map, { x: -386, z: 92 }, { x: -366, z: 92 }, null);
    check(map, { x: -410, z: 92 }, { x: -374, z: 92 }, null);
    check(map, { x: -398, z: 126 }, { x: -322, z: 126 }, null);
  });

  test('wood depth resets across roads and paved courtyards, and overlaps count only once', () => {
    const road = { forests: [{ x: 0, z: 110, radius: 26 }] };
    check(road, { x: -36, z: 110 }, { x: 36, z: 110 }, null);
    const town = { forests: [{ x: -60, z: -108, radius: 30 }] };
    check(town, { x: -96, z: -108 }, { x: -24, z: -108 }, null);
    const paired = { forests: [{ x: -150, z: 190, radius: 8 }, { x: -148, z: 190, radius: 8 }] };
    check(paired, { x: -180, z: 190 }, { x: -120, z: 190 }, null);
    const linked = { forests: [{ x: -150, z: 190, radius: 9 }, { x: -138, z: 190, radius: 9 }] };
    check(linked, { x: -180, z: 190 }, { x: -120, z: 190 }, 'WOODS');
  });

  test('a high ridge blocks fire and a raised observer can see over the low bridge approach', () => {
    check(map, { x: 150, z: -165 }, { x: 465, z: -165 }, 'RIDGE');
    const north = { x: 0, z: -100 };
    const south = { x: 0, z: 100 };
    check(map, north, south, 'RIDGE');
    check(map, { ...north, y: getElevationAt(north.x, north.z) + 4.2 }, south, null);
    check(map, { x: 0, z: -42 }, { x: 0, z: 42 }, null);
  });

  test('Orchard Vale blocks sight through fruit trees and hills, with clear flag and road lanes', async () => {
    const worker = new Worker(__filename, { workerData: 'orchard' });
    const [code] = await once(worker, 'exit');
    assert.equal(code, 0);
  });
}
