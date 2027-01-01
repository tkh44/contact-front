'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { SpatialIndex } = require('./engine/spatial.js');

function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

test('seeded square parity and exact circle coverage across rebuilds', () => {
  const rand = randomSource(579);
  const coord = () => rand() * 2000 - 1000;
  const index = new SpatialIndex(), out = [999];
  for (const n of [0, 1, 39, 40, 63, 64, 65, 1024, 127, 40, 7, 0]) {
    const rows = Array.from({ length: n }, () => ({ x: coord(), z: coord() }));
    index.rebuild(rows);
    assert.ok(index.x instanceof Float64Array && index.z instanceof Float64Array);
    for (let q = 0; q < 100; q++) {
      const x = coord(), z = coord();
      const radius = n && q % 2 ? Math.hypot(rows[0].x - x, rows[0].z - z) : rand() ** 3 * 900;
      assert.equal(index.query(x, z, radius, out), out);
      const expected = [];
      for (let i = 0; i < n; i++) {
        const dx = rows[i].x - x, dz = rows[i].z - z;
        if (Math.hypot(dx, dz) <= radius) assert.ok(out.includes(i));
        if (Math.max(Math.abs(dx), Math.abs(dz)) <= radius) expected.push(i);
      }
      assert.deepEqual(out, expected);
    }
  }
});

test('independent snapshots retain duplicates and row order across bit boundaries', () => {
  const a = new SpatialIndex(), b = new SpatialIndex();
  const rows = Array.from({ length: 96 }, (_, x) => ({ x, z: -1 }));
  for (const i of [0, 31, 32, 63, 95]) rows[i].x = -2;
  a.rebuild(rows);
  rows[0].x = 50;
  b.rebuild(rows);
  const first = a.query(-2, -1, 0, []);
  assert.deepEqual(b.query(-2, -1, 0, []), [31, 32, 63, 95]);
  b.rebuild([]);
  assert.deepEqual(first, [0, 31, 32, 63, 95]);
  assert.deepEqual(a.query(-2, -1, 0, []), first);
  assert.deepEqual(b.query(0, 0, Infinity, first), []);
});

test('invalid coordinates are conservative and extreme bounds stay finite in cost', () => {
  const index = new SpatialIndex(), out = [];
  const rows = [{ x: NaN, z: 1e8 }, { x: 99 }, { x: Infinity, z: 0 }, { x: -1, z: -1 }];
  for (const n of [4, 100]) {
    while (rows.length < n) rows.push({ x: rows.length, z: 10 });
    index.rebuild(rows);
    assert.deepEqual(index.query(-2, -2, 1, out), [0, 1, 2, 3]);
    assert.deepEqual(index.query(0, 0, -1, out), []);
    assert.equal(index.query(NaN, 0, 0, out).length, n);
    assert.equal(index.query(0, 0, Number.MAX_VALUE, out).length, n);
    assert.equal(index.query(0, 0, Infinity, out).length, n);
  }
  // Subtraction rounds the distance from -1000 to 1e20 down to 1e20.
  rows[4] = { x: -1000, z: -1 };
  rows[5].z = 1e22;
  index.rebuild(rows);
  assert.equal(index.query(1e20, 0, 1e20, out).length, rows.length - 1);
  assert.ok(out.includes(4));
  rows[4].x = -Number.MAX_VALUE;
  rows[5].x = Number.MAX_VALUE;
  index.rebuild(rows);
  assert.deepEqual(index.query(-Number.MAX_VALUE, -1, 0, out), [0, 1, 2, 4]);
});
