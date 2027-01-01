'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const { bindTreeVisibility } = require('./treeVisibility.js');
const { syncWarDamage } = require('./warDamage.js');
const { setCanopyFade } = require('./renderBatching.js');
let THREE;
test.before(async () => { THREE = await import('three'); });

function batch(name, xs, geometry = new THREE.BoxGeometry(2, 2, 2)) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), xs.length);
  mesh.name = name;
  mesh.castShadow = true;
  xs.forEach((x, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0));
    mesh.setColorAt(i, new THREE.Color(i, 1, 0));
  });
  return mesh;
}

function frustum(camera) {
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

function slice(x) {
  const camera = new THREE.OrthographicCamera(-1, 1, 15, -15, 1, 50);
  camera.position.set(x, 0, 25);
  return frustum(camera);
}

test('camera and shadow independently refine the old predicate without changing fade or instance order', () => {
  const root = new THREE.Group(), mesh = batch('Canopy_pine', [-20, 20]);
  root.add(mesh);
  setCanopyFade([mesh], true);
  const fade = mesh.material.userData.canopyFadeUniform.value;
  const matrices = mesh.instanceMatrix.array.slice(), colors = mesh.instanceColor.array.slice();
  const camera = slice(0), shadow = slice(20), veto = slice(-20);
  const previous = mesh.intersectsFrustum;
  mesh.intersectsFrustum = function (view) {
    assert.equal(this, mesh);
    return view !== veto && previous.call(this, view);
  };
  bindTreeVisibility(root);
  const installed = mesh.intersectsFrustum;
  bindTreeVisibility(root);
  assert.equal(mesh.intersectsFrustum, installed);
  assert.equal(camera.intersectsObject(mesh), true);
  assert.equal(mesh.intersectsFrustum(camera), false);
  assert.equal(mesh.intersectsFrustum(shadow), true);
  assert.equal(mesh.intersectsFrustum(veto), false);
  assert.equal(mesh.intersectsFrustum(camera), false);
  assert.equal(mesh.visible && mesh.castShadow, true);
  assert.ok(fade > 0);
  assert.equal(mesh.material.userData.canopyFadeUniform.value, fade);
  assert.equal(mesh.count, 2);
  assert.deepEqual(mesh.instanceMatrix.array, matrices);
  assert.deepEqual(mesh.instanceColor.array, colors);
});

test('shared orchard trunks and separate plots refine only real tree batches', () => {
  const root = new THREE.Group(), stand = new THREE.Group();
  root.add(stand);
  const trunks = batch('orchard-yard', [-20, 20]);
  const left = batch('orchard-canopy-yard', [-20]), right = batch('orchard-canopy-yard', [20]);
  const others = [batch('TreeImpostorOverview', [-20, 20]), batch('orchard-fence', [0]),
    batch('understory', [0]), new THREE.Mesh()];
  others.at(-1).name = 'Canopy_apple';
  const originals = others.map(mesh => mesh.intersectsFrustum);
  stand.add(trunks, left, right, ...others);
  bindTreeVisibility(root);
  others.forEach((mesh, i) => assert.equal(mesh.intersectsFrustum, originals[i]));
  assert.equal(trunks.intersectsFrustum(slice(0)), false);
  for (const x of [-20, 20]) {
    assert.equal(trunks.intersectsFrustum(slice(x)), true);
    assert.equal(left.intersectsFrustum(slice(x)), x < 0);
    assert.equal(right.intersectsFrustum(slice(x)), x > 0);
  }
});

test('cached boxes follow world transforms, boundary contact and active count', () => {
  const root = new THREE.Group(), mesh = batch('Trunk_snag', [-20, 5]);
  root.add(mesh);
  mesh.setMatrixAt(1, new THREE.Matrix4().makeRotationZ(Math.PI / 2)
    .scale(new THREE.Vector3(1, 4, 1)).setPosition(5, 0, 0));
  bindTreeVisibility(root);
  const view = slice(0);
  assert.equal(mesh.intersectsFrustum(view), true); // rotated tip touches x = 1
  root.position.x = 1;
  root.updateMatrixWorld(true);
  assert.equal(mesh.intersectsFrustum(view), false);
  mesh.count = 1;
  assert.equal(mesh.intersectsFrustum(slice(6)), false);
  mesh.count = 2;
  assert.equal(mesh.intersectsFrustum(slice(6)), true);
});

test('war damage and replay restore refresh both the aggregate sphere and instance boxes', () => {
  const view = { worldGroup: new THREE.Group(), forestsGroup: new THREE.Group(), playerFaction: 'orelia' };
  const tip = new THREE.BoxGeometry(1, 1, 1).translate(0, 9, 0);
  const trunk = batch('Trunk_maple', [0], tip), crown = batch('Canopy_maple', [0], tip);
  trunk.userData.crownId = crown.id;
  view.forestsGroup.add(trunk, crown);
  bindTreeVisibility(view.forestsGroup);
  function check(fallen) {
    for (const mesh of [trunk, crown]) {
      assert.equal(mesh.intersectsFrustum(slice(fallen ? 4.5 : 0)), true);
      assert.equal(mesh.intersectsFrustum(slice(fallen ? 0 : 4.5)), false);
    }
  }
  check(false);
  syncWarDamage(view, { tick: 18, sceneryHits: [{ tick: 1, mask: 1, x: -0.5, z: 0, radius: 1 }] });
  check(true);
  syncWarDamage(view, { tick: 0 }, true);
  check(false);
});

test('Pine Ridge perspective views reject whole batches only when every instance is outside', () => {
  const { createWoodlandKit, buildWoodland } = require('./worldModels.js');
  const { INITIAL_FORESTS } = require('./mapData.js');
  const kit = createWoodlandKit(), root = new THREE.Group();
  for (const forest of INITIAL_FORESTS) buildWoodland(kit, root, forest, []);
  root.updateMatrixWorld(true);
  bindTreeVisibility(root);

  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 1.5, 1100);
  const matrix = new THREE.Matrix4(), box = new THREE.Box3();
  for (const height of [25, 48]) {
    const back = height / Math.tan(48 * Math.PI / 180);
    camera.position.set(320 + Math.sin(Math.PI / 5) * back, 16.43 + height, -162 + Math.cos(Math.PI / 5) * back);
    camera.lookAt(320, 16.43, -162);
    const view = frustum(camera);
    let rejected = 0;
    root.traverse(mesh => {
      if (!mesh.isInstancedMesh || !view.intersectsObject(mesh) || mesh.intersectsFrustum(view)) return;
      rejected++;
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix.premultiply(mesh.matrixWorld));
        assert.equal(view.intersectsBox(box), false, mesh.name + ' instance ' + i);
      }
    });
    assert.ok(rejected > 0, 'expected aggregate false positives at ' + height + ' m');
  }
});
