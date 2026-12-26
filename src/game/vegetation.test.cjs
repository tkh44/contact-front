'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { once } = require('node:events');
const { Worker, workerData } = require('node:worker_threads');

// Each map has one immutable planting plan, just as in the browser. Laurel
// Gate's separate forest and understory builders are covered by laurelScenery.
if (workerData) {
  process.env.CONTACT_FRONT_MAP = workerData;
  require('./runSimCli.js');
  import('three').then(three => checkVegetation(workerData, three));
} else {
  for (const map of ['siversk', 'orchard', 'axle']) {
    test(map + ' vegetation matches hedge cover, leaves roads open and stays batched', async () => {
      const [code] = await once(new Worker(__filename, { workerData:map }), 'exit');
      assert.equal(code, 0);
    });
  }
}

function checkVegetation(map, { Group, Matrix4 }) {
  const { INITIAL_FORESTS, INITIAL_BUILDINGS, ROAD_SEGMENTS, getGroundElevationAt } = require('./mapData.js');
  const { hedgePlants, hedgeAt } = require('./hedges.js');
  const { isInsideBuilding } = require('./buildingFootprint.js');
  const { createWoodlandKit, buildWoodland, buildHedgerows, buildWorldDressing } = require('./worldModels.js');
  const kit = createWoodlandKit(), group = new Group(), matrix = new Matrix4();
  const roads = [...ROAD_SEGMENTS];
  if (map === 'siversk') roads.push(
    { x1:-143, z1:158, x2:-143, z2:199, halfWidth:2.6 },
    { x1:-143, z1:199, x2:-153, z2:235, halfWidth:2.6 },
    { x1:165, z1:137, x2:165, z2:113, halfWidth:3.4 }
  );
  const key = (x,z) => Math.fround(x) + ',' + Math.fround(z);
  const planned = new Map(hedgePlants.map(h => [key(h.x,h.z), h]));
  assert.ok(planned.size > 0 && planned.size === hedgePlants.length);
  buildHedgerows(kit, group);
  assert.ok(group.children.length <= 16);
  const screens = buildWorldDressing(kit, group);
  const trees = screens.flatMap(s => s.trees);
  assert.ok(screens.every(s => s.canopyMeshes.every(m => m.name.startsWith('Canopy_'))));
  if (map === 'siversk') {
    assert.ok(trees.filter(t => t.x > -187 && t.x < -165 && t.z > 138 && t.z < 173).length >= 10);
    assert.ok(trees.filter(t => t.x > -225 && t.x < 180 && t.z > -70 && t.z < -34).length >= 50);
  }
  for (const f of INITIAL_FORESTS) buildWoodland(kit, group, f, []);
  const scrub = group.children.filter(m => m.name === 'understory');
  assert.ok(scrub.length <= 16 && scrub.reduce((n,m) => n + m.count, 0) > 1000);
  assert.ok(scrub.every(m => !m.castShadow && m.receiveShadow));
  assert.ok(kit.shrub.index.count / 3 <= 48 && kit.scrub.index.count / 3 <= 36);

  // Rebuilding the world on a restart must preserve all locations and tones.
  const rebuilt = new Group();
  buildHedgerows(kit, rebuilt);
  buildWorldDressing(kit, rebuilt);
  for (const f of INITIAL_FORESTS) buildWoodland(kit, rebuilt, f, []);
  assert.equal(rebuilt.children.length, group.children.length);
  for (const [index, mesh] of group.children.entries()) {
    const copy = rebuilt.children[index];
    if (mesh.name) {
      assert.equal(copy.name, mesh.name);
      assert.deepEqual(copy.instanceMatrix.array, mesh.instanceMatrix.array);
      assert.deepEqual(copy.instanceColor?.array, mesh.instanceColor?.array);
    }
    const hedge = mesh.name === 'field-margin', low = mesh.name === 'understory';
    if (!hedge && !low && !mesh.name.startsWith('Trunk_')) continue;
    assert.ok(mesh.isInstancedMesh);
    if (low || hedge) assert.equal(mesh.geometry, low ? kit.scrub : kit.shrub);
    const footprint = kit[mesh.name.slice(6)]?.crown || mesh.geometry;
    const p = footprint.attributes.position;
    let reach = 0;
    for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)));
    if (hedge || low) {
      assert.ok(Math.abs(reach-1) < 1e-6);
      assert.ok(Math.abs(footprint.boundingBox.max.y-1) < 1e-6);
    }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const m = matrix.elements, x = m[12], y = m[13], z = m[14];
      const width = Math.hypot(m[0],m[2]);
      const radius = width * reach;
      const label = mesh.name + ' at ' + key(x,z);
      assert.ok(Math.abs(y - getGroundElevationAt(x,z) + (low || hedge ? .04 : .06)) < .002, label);
      if (hedge) {
        const h = planned.get(key(x,z));
        assert.ok(h && Math.abs(h.radius-width) < 1e-6 && Math.abs(h.height-m[5]) < 1e-6, label);
        planned.delete(key(x,z));
      }
      if (low) assert.ok(!hedgeAt(x,z,radius + 1.9), label);
      for (const { x1, z1, x2, z2, halfWidth } of roads) {
        const dx = x2-x1, dz = z2-z1;
        const t = Math.max(0, Math.min(1, ((x-x1)*dx + (z-z1)*dz) / (dx*dx + dz*dz)));
        const distance = Math.hypot(x-x1-t*dx, z-z1-t*dz);
        assert.ok(distance >= halfWidth + Math.max(2.749, radius-.001), label + ' overlaps road ' + x1 + ',' + z1);
      }
      assert.ok(!INITIAL_BUILDINGS.some(b => isInsideBuilding(b,x,z,radius+3)), label);
      if (map !== 'siversk') continue;
      if (z >= -97-radius && z <= -78+radius) {
        for (const gate of [-144,-65,63,108]) assert.ok(Math.abs(x-gate) > 3.45+radius, label);
      }
      assert.ok(Math.abs(x+326) >= 3.5+radius || Math.abs(z) < 37-radius || Math.abs(z) > 190+radius, label);
      assert.ok(Math.abs(x-276) >= 16+radius || z < -40-radius || z > 48+radius, label);
      assert.ok(x < -164-radius || x > -113+radius || z < 136-radius || z > 181+radius, label);
    }
  }
  assert.equal(planned.size, 0, 'every simulated hedge has one visible shrub');
}
