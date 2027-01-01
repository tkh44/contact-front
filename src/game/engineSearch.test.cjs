'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { GridSearch } = require('./engine/search.js');

function grid(cols, rows, cell = 1) {
  const x = Float32Array.from({ length: cols * rows }, (_, i) => (i % cols) * cell);
  const z = Float32Array.from(x, (_, i) => Math.floor(i / cols) * cell);
  return new GridSearch(cols, cell, x, z);
}

const passable = () => true;
function route(search, first, last, options = {}) {
  const prev = search.find(first, last, { passable, ...options });
  if (!prev) return null;
  const path = [];
  for (let i = last; i !== -1; i = prev[i]) {
    assert.ok(path.length < prev.length, 'predecessor cycle');
    path.push(i);
  }
  return path.reverse();
}

test('grid steps are checked in row order and never wrap across rows', () => {
  const search = grid(3, 3);
  const neighbors = [];
  const edgeClear = (i, next) => {
    neighbors.push(next);
    return false;
  };
  assert.equal(route(search, 4, 8, { edgeClear }), null);
  assert.deepEqual(neighbors, [0, 1, 2, 3, 5, 6, 7, 8]);
  neighbors.length = 0;
  assert.equal(route(search, 2, 3, { edgeClear }), null);
  assert.deepEqual(neighbors, [1, 4, 5]);
});

test('diagonals require both side cells and their own clear edge', () => {
  const search = grid(2, 2);
  assert.deepEqual(route(search, 0, 3), [0, 3]);
  assert.deepEqual(route(search, 0, 3, { passable: i => i !== 1 }), [0, 2, 3]);
  assert.deepEqual(route(search, 0, 3, { passable: i => i !== 2 }), [0, 1, 3]);
  assert.equal(route(search, 0, 3, { passable: i => i === 0 || i === 3 }), null);
  assert.deepEqual(route(search, 0, 3, { edgeClear: (i, j) => i !== 0 || j !== 3 }), [0, 1, 3]);
});

test('symmetric detours preserve heap ties and the first equal-cost parent', () => {
  const expanded = [];
  const path = route(grid(7, 7), 45, 3, {
    passable: i => i !== 17 && i !== 24 && i !== 31,
    edgeClear(i) {
      if (expanded.at(-1) !== i) expanded.push(i);
      return true;
    },
  });
  assert.deepEqual(expanded, [45, 38, 37, 39, 30, 32, 23, 25, 16, 18, 9, 11]);
  assert.deepEqual(path, [45, 37, 30, 23, 16, 9, 3]);
});

test('link relaxation precedes equal grid steps and competes on cost', () => {
  const search = grid(3, 3);
  const edgeClear = (i, j) => i !== 4 && j !== 4;
  const link = { a: 5, b: 7, cost: Math.SQRT2 };
  assert.deepEqual(route(search, 7, 1, { edgeClear }), [7, 3, 1]);
  assert.deepEqual(route(search, 7, 1, { edgeClear, link }), [7, 5, 1]);
  assert.deepEqual(route(search, 7, 1, { edgeClear, link: { ...link, cost: 9 } }), [7, 3, 1]);
  const across = { passable: i => i === 5 || i === 7, link };
  assert.deepEqual(route(search, 5, 7, across), [5, 7]);
  assert.deepEqual(route(search, 7, 5, across), [7, 5]);
});

test('endpoint weights preserve sub-Float32 cost and priority differences', () => {
  const search = grid(3, 3, 6);
  const costs = new Float64Array(9).fill(1);
  costs[3] += 2 ** -30;
  const edgeClear = (i, j) => i !== 4 && j !== 4;
  assert.deepEqual(route(search, 7, 1, { edgeClear, costs }), [7, 5, 1]);
  assert.equal(search.dist[3], 6 * Math.SQRT2 * (1 + 2 ** -31));
  assert.equal(search.dist[1], 12 * Math.SQRT2);
});

test('reuse and stamp rollover clear prior searches without sharing scratch', () => {
  const search = grid(3, 2);
  const prev = search.find(0, 2, { passable });
  assert.ok(prev instanceof Int32Array);
  assert.notEqual(grid(3, 2).find(2, 0, { passable }), prev);
  assert.equal(prev[0], -1);
  search.runId = 0xffffffff;
  assert.equal(search.find(2, 0, { passable }), prev);
  assert.deepEqual(Array.from(prev.slice(0, 3)), [1, 2, -1]);
  assert.equal(search.find(2, 0, { passable: () => false }), null);
  assert.deepEqual(route(search, 4, 4), [4]);
});

test('a large frontier grows without losing deferred expensive nodes', () => {
  const search = grid(140, 140);
  const costs = Float32Array.from({ length: 140 * 140 }, (_, i) =>
    i % 2 && Math.floor(i / 140) % 2 ? 1000 : 1);
  const last = costs.length - 1;
  const prev = search.find(0, last, { passable, costs });
  assert.ok(prev);
  // One cardinal step, then 138 diagonals along cheap cells. Accumulate
  // each step in order to retain the exact rounding before the final step.
  let expected = 1;
  for (let i = 0; i < 138; i++) expected += Math.SQRT2;
  assert.equal(search.dist[last], expected + 500.5);
});

test('grid links remember dead ends and invalidate when a wall falls or replay restores it',()=>{
  const {GridLinks} = require('./engine/search.js');
  const search = grid(5,3), profile = new GridLinks(15);
  let probes=0;
  function cross(wall) {
    return route(search,5,9,{
      links:profile.forRevision(wall),
      passable(i){ probes++; return !wall || i%5!==2; }
    });
  }
  assert.equal(cross(true),null);
  const initial=probes;
  assert.equal(cross(true),null);
  assert.equal(probes,initial);
  assert.deepEqual(cross(false),[5,6,7,8,9]);
  assert.equal(cross(true),null);
  assert.ok(probes>initial);
});

test('a shared grid retains source order across changing goals and movement costs',()=>{
  const {GridLinks} = require('./engine/search.js');
  const graph = new GridLinks(120);
  const common = grid(12,10);
  const costs = Float32Array.from({length:120},(_,i)=>1+(i%7)/4);
  for (let k=0;k<100;k++) {
    const terrain = {passable:i=>i%11!==2, edgeClear:(a,b)=>(a+b)%13!==4,
      costs:k%2 ? costs : null, link:{a:1,b:90,cost:3+k%4}};
    const start = k%12, end = 119-k;
    assert.deepEqual(route(common,start,end,{...terrain,links:graph.forRevision(0)}),
      route(grid(12,10),start,end,terrain));
  }
});
