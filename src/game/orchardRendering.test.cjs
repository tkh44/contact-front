const test = require('node:test');
const assert = require('node:assert/strict');
// Node's test runner gives each theater its own module cache, like a page load.
process.env.CONTACT_FRONT_MAP = 'orchard';
require('./runSimCli.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { createInitialMapObjects, getTerrainTypeAt, MAP_BOUNDS } = require('./mapData.js');
const { EARTHWORKS } = require('./earthworks.js');
const { orchardRows, clearTreeMargins } = require('./farmland.js');
const { buildWoodland, createWoodlandKit } = require('./worldModels.js');

test('Vale terrain has no bridge row or wet banks and follows the actual setup area', async () => {
  const { Group, Texture, ShaderLib } = await import('three');
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    worldGroup: new Group(), _fowTexture: new Texture()
  });
  renderer._initTerrainPbrTextures();
  renderer._buildTerrainAndRiver();
  assert.equal(renderer.waterMesh, undefined);
  // Ruts pass through each existing hedge gap. They carry no speed bonus.
  const { hedgeAt } = require('./hedges.js');
  const { width, minX, minZ } = MAP_BOUNDS;
  const offset = (x,z) => ((z-minZ)*width+x-minX)*4;
  const { uFieldMap, uRoadMask } = renderer._terrainUniforms;
  for (const [x,z] of [[266,177],[-284,-187]]) {
    assert.equal(hedgeAt(x,z,2.5), false);
    assert.equal(getTerrainTypeAt(x,z), 'field');
    assert.ok(uRoadMask.value.image.data[offset(x,z)+2] < 50);
  }
  // A cultivated parcel straddles the Outer Windbreak. The plough must
  // stop short of the tree line, then resume out in the working field.
  const fields = uFieldMap.value.image.data;
  assert.ok(fields[offset(-229,-266)] < 128);
  assert.equal(fields[offset(-207,-266)], 255);
  // Decorative trees arrive after the base texture. Only their immediate
  // turf changes, with the rest of the parcel and its crop channels intact.
  const at = offset(-207,-266);
  const crop = fields.slice(at+1,at+4);
  clearTreeMargins(uFieldMap.value, MAP_BOUNDS, [{trees:[{x:-207.4,z:-266.3}]}]);
  assert.ok(fields[at] < 128);
  assert.deepEqual(fields.slice(at+1,at+4), crop);
  assert.equal(fields[offset(-187,-266)], 255);
  const { position, aBiomeB } = renderer.terrainMesh.geometry.attributes;
  const {widthSegments:nx,heightSegments:nz,height} = renderer.terrainMesh.geometry.parameters;
  for (let i = 0; i < position.count; i++) {
    assert.equal(aBiomeB.getY(i), 0);
    // Only the excavated patches and their transition triangles subdivide
    // the 4 m grid. The Siversk bridge alignment must not leak into Vale.
    if (i<(nx+1)*(nz+1)) assert.equal(position.getZ(i),Math.floor(i/(nx+1))*4-height/2);
    else if (Math.abs(position.getZ(i)) % 4 !== 0)
      assert.ok(EARTHWORKS.some(w=>Math.hypot(w.x-position.getX(i),w.z-position.getZ(i)) < w.rx+17));
  }
  const shader = { ...ShaderLib.standard, uniforms: {} };
  renderer.terrainMesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /wp - uSetupRect.xy/);
  assert.match(shader.fragmentShader, /uSetupRect.zw - wp/);
  for (const [side,z] of [['orelia',180],['severia',-300]]) {
    renderer.playerFaction=side;
    renderer._syncSetupZone({phase:'deploy'});
    assert.deepEqual(shader.uniforms.uSetupRect.value.toArray(),[-456,z,456,z+120]);
    assert.equal(shader.uniforms.uDeployPhase.value,1);
  }
  renderer._syncSetupZone({phase:'battle'});
  assert.equal(shader.uniforms.uDeployPhase.value,0);
});

test('fruit rows stay inside cover and two adjacent groves never plant the same tree', async () => {
  const { Group } = await import('three');
  const kit = createWoodlandKit(), planted = new Set();
  for (const f of createInitialMapObjects().forests.filter(f => f.kind === 'orchard')) {
    const group = new Group(), canopy = [];
    buildWoodland(kit, group, f, canopy);
    const rows = orchardRows(f);
    assert.equal(group.getObjectByName('Canopy_birch').count, rows.length);
    assert.ok(canopy.includes(group.getObjectByName('Canopy_fruit')));
    for (const {x,z} of rows) {
      assert.equal(getTerrainTypeAt(x,z), 'forest');
      assert.ok(Math.hypot(x-f.x,z-f.z) < f.radius);
      assert.ok(!planted.has(x+','+z));
      planted.add(x+','+z);
    }
  }
  assert.ok(planted.size >= 60);
});

test('windmill sails are attached only to the intact tower and disappear on collapse', async () => {
  const { Group } = await import('three');
  const mill = createInitialMapObjects().buildings.find(b => b.kind === 'windmill');
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    buildingsGroup: new Group(), destructibleGroup: new Group(), _hoverWorld: {},
    _buildingRecords: new Map(), _forestRecords: new Map()
  });
  renderer._createBuildingRecord(mill);
  const rec = renderer._buildingRecords.get(mill.id);
  assert.equal(renderer._millRotor.parent, rec.variants.intact);
  for (const variant of ['intact', 'cutaway2', 'rubbled']) {
    mill.state = variant;
    renderer._hoverWorld.buildingId = variant === "cutaway2" ? mill.id : null;
    renderer._syncBuildingsAndForests({ buildings: [mill], units: [] });
    assert.equal(rec.activeVariant, variant);
    assert.equal(rec.rubbleApron.visible, variant === 'rubbled');
    for (const [key, mesh] of Object.entries(rec.variants)) {
      assert.equal(mesh.visible, key === variant);
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    }
  }
});
