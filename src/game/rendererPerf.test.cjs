'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { BattleRenderer } = require('./battleRenderer.js');

test('terrain keeps every potentially visible triangle in one ordered indexed draw', async () => {
  const { Box3, Frustum, Group, Matrix4, OrthographicCamera, PerspectiveCamera, Texture, Vector3 } = await import('three');
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    worldGroup: new Group(), _fowTexture: new Texture(), _sunDir: new Vector3(0, 1, 0)
  });
  view._initTerrainPbrTextures();
  view._buildTerrainAndRiver();
  const mesh = view.terrainMesh, geo = mesh.geometry;
  const indices = geo.index.array, position = geo.attributes.position;
  mesh.position.set(5, 2, -3);
  mesh.updateMatrixWorld();
  const perspective = new PerspectiveCamera(32, 16 / 9, 1.5, 1100);
  perspective.setViewOffset(1280, 720, -197, 0, 1280, 720);
  const overhead = new OrthographicCamera(-75, 75, 50, -50, 1.5, 1100);
  for (const [camera, x, z] of [[perspective, 0, 0], [overhead, -438, 280], [overhead, 410, -299]]) {
    camera.position.set(x + 32, 90, z + 65);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    mesh.onBeforeRender(null, null, camera);
    const {start, count} = geo.drawRange;
    assert.ok(count > 0 && count < indices.length * .8);
    assert.equal(start % 3, 0);
    assert.equal(count % 3, 0);
    assert.ok(start >= 0 && start + count <= indices.length);
    const submitted = geo.index.array;
    const version = geo.index.version;
    mesh.onAfterRender();
    assert.equal(geo.index.array, indices);
    mesh.onBeforeRender(null, null, camera);
    assert.equal(geo.index.version, version, 'stable camera reuses its element buffer');
    let cursor = 0;
    // Independent world-space check of each rejected triangle's bounds.
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const box = new Box3(), point = new Vector3();
    for (let i = 0; i < indices.length; i += 3) {
      if (cursor < count && submitted[cursor] === indices[i] &&
          submitted[cursor+1] === indices[i+1] && submitted[cursor+2] === indices[i+2]) {
        cursor += 3;
        continue;
      }
      box.makeEmpty();
      for (let j = i; j < i + 3; j++) {
        box.expandByPoint(point.fromBufferAttribute(position, indices[j]).applyMatrix4(mesh.matrixWorld));
      }
      assert.equal(frustum.intersectsBox(box), false);
    }
    assert.equal(cursor, count, 'submitted triangles preserve authored order');
    mesh.onAfterRender();
    assert.deepEqual(geo.drawRange, {start:0, count:Infinity});
    assert.equal(geo.index.array, indices);
  }
});

test('unit marker bounds follow individual soldiers into view and shrink again', async () => {
  const { Group, Frustum, Matrix4, OrthographicCamera } = await import('three');
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    unitsGroup: new Group(), _ensureSoldierTemplates() {}
  });
  const rec = view._createUnitRecord({id:'team', faction:'orelia', soldiers:[{}, {}]});
  rec.soldierSlots = [new Group(), new Group()];
  rec.root.position.x = 24;
  rec.root.updateMatrixWorld();
  const camera = new OrthographicCamera(-10, 10, 10, -10, 1, 100);
  camera.position.set(0, 30, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const [x, visible] of [[0,false], [-18,true], [0,false]]) {
    rec.soldierSlots[1].position.x = x;
    view._updateUnitReadability(rec);
    for (const base of [rec.selRing, rec.outerSelRing, rec.contactShadow]) {
      assert.equal(base.frustumCulled, true);
      assert.equal(base.intersectsFrustum(frustum), visible);
    }
  }
});

test('ground cache follows the exact camera and loaded textures, leaving LOS and craters live', async () => {
  const { Mesh, MeshStandardMaterial, PlaneGeometry, PerspectiveCamera, Texture } = await import('three');
  const { createTerrainCache } = require('./terrainCache.js');
  const mesh = new Mesh(new PlaneGeometry(2,2), new MeshStandardMaterial());
  const camera = new PerspectiveCamera();
  const source = mesh.material;
  const uniforms = { uFieldMap: {value:new Texture()}, uFowMap: {value:new Texture()}, uCraterCut: {value:new Texture()} };
  const cache = createTerrainCache(mesh, uniforms);
  const buffer = { width:1280, height:720 };
  const previous = {};
  let current = previous, passes = 0, supported = true;
  const renderer = {
    extensions: { has:() => supported },
    getContext:() => ({ FRAMEBUFFER_COMPLETE:1, checkFramebufferStatus:() => 1 }),
    getRenderTarget:() => current,
    setRenderTarget:target => { current = target; },
    render(pass) {
      assert.equal(current.textures.length, 2);
      assert.equal(current.width, buffer.width);
      assert.equal(pass.geometry, mesh.geometry);
      passes++;
    }
  };
  function frame() {
    cache.prepare(renderer, camera, buffer);
    const hit = mesh.material !== source;
    if (hit) assert.ok(mesh.material.color.equals(source.color));
    cache.restore();
    assert.equal(mesh.material, source);
    assert.equal(current, previous);
    return hit;
  }
  function settle() {
    for (let i=0; i<5; i++) assert.equal(frame(), false);
    assert.equal(frame(), true);
  }
  settle();
  source.color.setHex(0xacc5ea);
  uniforms.uFowMap.value.needsUpdate = true;
  uniforms.uCraterCut.value.needsUpdate = true;
  assert.equal(frame(), true);
  assert.equal(passes, 1);
  camera.position.x += 0.00001;
  settle();
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  settle();
  buffer.width = 1240;
  settle();
  uniforms.uFieldMap.value = new Texture();
  settle();
  uniforms.uFieldMap.value.needsUpdate = true;
  settle();
  assert.equal(passes, 6);
  supported = false;
  assert.equal(frame(), false);
  supported = true;
  settle();
  buffer.width = 3840;
  buffer.height = 2160;
  for (let i=0; i<10; i++) assert.equal(frame(), false);
  assert.equal(passes, 7);
  cache.dispose();
});
