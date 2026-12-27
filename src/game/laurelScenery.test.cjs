'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { INITIAL_FORESTS, CROSSINGS, MAP_BOUNDS } = require('./mapData.js');
const { createWoodlandKit } = require('./worldModels.js');
const { EARTHWORKS, nearEarthwork, earthworkSpots } = require('./earthworks.js');
const { roads, trails, sampleRiver } = require('./laurelGateData.js');
const { buildRoadSpan, buildFootbridge } = require('./laurelBridges.js');

test('Smoky Motor Inn ruts meet the service loop clear of the rear windows', async () => {
  const { Texture } = await import('three');
  const fow = new Texture();
  const mask = BattleRenderer.prototype._buildRoadMask.call({ _fowTexture:fow }, MAP_BOUNDS);
  const { width, minX, minZ } = MAP_BOUNDS;
  const rut = (x,z) => mask.image.data[((z-minZ)*width+x-minX)*4+2];
  for (let x=-320; x<-300; x++) assert.equal(rut(x,51), 255);
  assert.ok(rut(-301,61)<64);
  fow.dispose();
});

test('Laurel trees leave paths, river banks, earthwork rims and fighting bays clear', async () => {
  const { Group, Matrix4 } = await import('three');
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), { _woodlandKit:createWoodlandKit() });
  const slots = EARTHWORKS.flatMap(earthworkSpots);
  const paths = [...roads, ...trails], species = new Set();
  const m = new Matrix4();
  for (const f of INITIAL_FORESTS) {
    const group = new Group(), canopyMeshes = [];
    renderer._buildLaurelGateForest(group, f, canopyMeshes);
    assert.ok(canopyMeshes.length && group.children.length <= 5, f.name);
    for (const mesh of group.children) {
      assert.ok(mesh.isInstancedMesh && mesh.geometry.attributes.position.array.every(Number.isFinite));
      if (canopyMeshes.includes(mesh)) continue;
      species.add(mesh.name);
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const x = m.elements[12], z = m.elements[14];
        const river = sampleRiver(x, z);
        assert.ok(river.dist > river.halfWidth + 1, f.name);
        assert.equal(nearEarthwork(x, z, .99), false, f.name);
        assert.ok(slots.every(p => (x-p.x)**2 + (z-p.z)**2 > 3**2), f.name);
        for (const p of paths) {
          const dx = p.x2 - p.x1, dz = p.z2 - p.z1;
          const t = Math.max(0, Math.min(1, ((x-p.x1)*dx + (z-p.z1)*dz) / (dx*dx + dz*dz)));
          assert.ok((x-p.x1-t*dx)**2 + (z-p.z1-t*dz)**2 > (p.halfWidth+.8)**2, f.name);
        }
      }
    }
    const rec = { canopyMeshes, faded:false };
    renderer._setForestCanopyFade(rec, true);
    assert.ok(canopyMeshes.every(m => m.material.opacity < .1 && !m.castShadow));
    renderer._setForestCanopyFade(rec, false);
    assert.ok(canopyMeshes.every(m => m.material.opacity === 1 && m.castShadow));
  }
  assert.deepEqual([...species].sort(), ['Trunk_birch','Trunk_hemlock','Trunk_maple','Trunk_pine','Trunk_snag']);
});

test('both secondary crossings preserve the authored deck, clear lanes and grounded supports in two draws', async () => {
  const { Group, Box3 } = await import('three');
  for (const c of CROSSINGS.slice(1, 3)) {
    const parent = new Group();
    buildRoadSpan(parent, c);
    assert.equal(parent.children.length, 2);
    const deck = parent.getObjectByName('bridge-deck');
    const aabb = new Box3().setFromObject(deck);
    assert.equal(aabb.max.x, c.halfLength);
    assert.equal(aabb.min.x, -c.halfLength);
    assert.equal(aabb.max.z, c.halfWidth);
    assert.equal(aabb.min.z, -c.halfWidth);
    assert.ok(Math.abs(aabb.min.y - c.deckY) < .001 && Math.abs(aabb.max.y - c.deckY) < .001);
    const structure = parent.children.find(m => m !== deck);
    assert.ok(structure.geometry.index.count / 3 < 5500);
    assert.ok(new Box3().setFromObject(structure).min.y < sampleRiver(c.x,c.z).bedY - .65);
    const p = structure.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      assert.ok(Number.isFinite(p.getY(i)));
      if (p.getY(i) > c.deckY + .05) assert.ok(Math.abs(p.getZ(i)) >= c.halfWidth - .85);
    }
  }
});

test('West Prong footbridge keeps the authored walking plane and an open infantry corridor', async () => {
  const { Group, Box3, Vector3, Triangle } = await import('three');
  const c = CROSSINGS.find(c => c.footOnly), parent = new Group();
  buildFootbridge(parent, c);
  assert.equal(parent.children.length, 2);
  const deck = new Box3().setFromObject(parent.getObjectByName('bridge-deck'));
  assert.equal(deck.max.x, c.halfLength);
  assert.equal(deck.min.x, -c.halfLength);
  assert.equal(deck.max.z, c.halfWidth);
  assert.equal(deck.min.z, -c.halfWidth);
  assert.ok(Math.abs(deck.min.y-c.deckY) < .001 && Math.abs(deck.max.y-c.deckY) < .001);
  const truss = parent.getObjectByName('west-prong-truss');
  assert.ok(new Box3().setFromObject(truss).min.y < sampleRiver(c.x,c.z).bedY-.65);
  const p = truss.geometry.attributes.position;
  assert.ok(p.array.every(Number.isFinite));
  const corridor = new Box3(new Vector3(-c.halfLength,c.deckY+.01,-1.8),
    new Vector3(c.halfLength,c.deckY+2.6,1.8));
  const face = new Triangle(), indices = truss.geometry.index.array;
  for (let i=0; i<indices.length; i+=3) {
    face.setFromAttributeAndIndices(p,indices[i],indices[i+1],indices[i+2]);
    assert.ok(!corridor.intersectsTriangle(face));
  }
});

test('Mynatt and the eastern orchards use branch silhouettes and independently fading leaf rows', async () => {
  const { Group } = await import('three');
  const { buildAppleRows } = require('./laurelOrchard.js');
  const { getGroundElevationAt } = require('./mapData.js');
  const group = new Group();
  const rows = buildAppleRows(group, createWoodlandKit(), getGroundElevationAt);
  assert.equal(rows.length, 5);
  assert.ok(rows[0].trees.some(t => t.x === -241 && t.z === 196));
  assert.ok(rows[1].trees.some(t => t.x === -229 && t.z === 202));
  assert.ok(group.children.length <= 11);
  for (const m of group.children) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
  for (const { trees, canopyMeshes } of rows) {
    const [crown] = canopyMeshes;
    assert.ok(trees.every(t => !nearEarthwork(t.x, t.z, 1)));
    assert.ok(crown.material.map.image.data.some((n,i) => i%4 === 3 && n === 0));
    assert.ok(crown.material.map.image.data.some((n,i) => i%4 === 3 && n === 255));
    assert.ok(crown.geometry.index.count > 300 * trees.length);
  }
  BattleRenderer.prototype._setForestCanopyFade(rows[0],true);
  assert.equal(rows[0].canopyMeshes[0].material.depthWrite, false);
  assert.equal(rows[1].canopyMeshes[0].material.depthWrite, true);
});
