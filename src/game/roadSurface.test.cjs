'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { rasterizeRoads } = require('./roadSurface.js');

const fifthMap = {
  id: 'crossroads',
  bounds: { minX: 20, minZ: -30, width: 16, depth: 14 },
  roads: [
    { kind: 'asphalt', x1: 18, z1: -27.5, x2: 38, z2: -27.5, halfWidth: 2 },
    { kind: 'cobblestone', x1: 22.5, z1: -32, x2: 22.5, z2: -12, halfWidth: 1 },
    { kind: 'mud_road', x1: 18, z1: -19.5, x2: 38, z2: -19.5, halfWidth: 2 }
  ],
  tracks: [
    { kind: 'trail', x1: 30.5, z1: -32, x2: 30.5, z2: -12, halfWidth: 2 },
    { kind: 'trail', x1: 24.5, z1: -25.5, x2: 36.5, z2: -13.5, halfWidth: 2 }
  ],
  buildings: []
};

function pixel(data, x, z) {
  const { minX, minZ, width } = fifthMap.bounds;
  const i = ((z - minZ) * width + x - minX) * 4;
  return Array.from(data.subarray(i, i + 4));
}

test('offset bounds clip roads and keep paved surfaces in separate channels', () => {
  const data = rasterizeRoads(fifthMap);
  assert.ok(data instanceof Uint8Array);
  assert.equal(data.length, 16 * 14 * 4);
  assert.deepEqual(pixel(data, 20, -30), [128, 255, 255, 255]);
  assert.deepEqual(pixel(data, 22, -28), [0, 0, 180, 255]);
  assert.deepEqual(pixel(data, 35, -25), [191, 255, 255, 255]);
  assert.deepEqual(pixel(data, 35, -24), [255, 255, 255, 255]);
});

test('mud and trails round the intersection in road-then-track order', () => {
  const data = rasterizeRoads(fifthMap);
  assert.equal(pixel(data, 30, -20)[2], 0);
  // All three shoulders overlap here. Reordering changes the rounded byte.
  assert.equal(pixel(data, 32, -23)[2], 124);
  assert.equal(pixel(data, 32, -22)[2], 102);
});

test('movement barriers leave the surface unchanged', () => {
  const barrier = { kind: 'barrier', x1: 20, z1: -24, x2: 36, z2: -24, halfWidth: 3 };
  const roads = [...fifthMap.roads, barrier];
  assert.deepEqual(rasterizeRoads({ ...fifthMap, roads }), rasterizeRoads(fifthMap));
});

test('a closer visual track does not redirect the porch path from the road', () => {
  const buildings = [{ kind: 'house', x: 26.5, z: -27.5, width: 4, depth: 2 }];
  const tracks = [{ kind: 'trail', x1: 20, z1: -24.5, x2: 36, z2: -24.5, halfWidth: 1 }];
  const data = rasterizeRoads({ ...fifthMap, tracks, buildings });
  const withoutTrack = rasterizeRoads({ ...fifthMap, tracks: [], buildings });
  assert.equal(pixel(data, 26, -28)[3], 0);
  assert.equal(pixel(data, 26, -25)[2], 0);
  assert.equal(pixel(data, 26, -21)[3], 77);
  for (let i = 3; i < data.length; i += 4) assert.equal(data[i], withoutTrack[i]);
});
