'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');

const THREE = require('three');
const {
  batchStaticProps,
  freezeStaticMatrices,
  unfreezeStaticMatrices,
  prepareCanopyFadeMaterial,
  prepareCanopyMeshes,
  setCanopyFade,
  precompileSceneAsync
} = require('./renderBatching.js');
const { BattleRenderer } = require('./battleRenderer.js');

function assertMatricesClose(a, b, eps = 1e-5, label = 'matrix') {
  for (let i = 0; i < 16; i++) {
    assert.ok(
      Math.abs(a.elements[i] - b.elements[i]) <= eps,
      `${label}[${i}] mismatch: ${a.elements[i]} vs ${b.elements[i]}`
    );
  }
}

test('batchStaticProps collapses repeated prop archetypes with exact world transforms and bounds', () => {
  const scene = new THREE.Scene();
  const propsGroup = new THREE.Group();
  // Non-identity parent transform to prove local-space transform inversion is exact
  propsGroup.position.set(12, 1.5, -8);
  propsGroup.rotation.y = 0.25;
  scene.add(propsGroup);

  const sandbagGeo = new THREE.BoxGeometry(3.2, 0.8, 0.8);
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x8d7e62 });
  const jerseyGeo = new THREE.BoxGeometry(3.4, 0.95, 0.65);
  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x808280 });
  const truckBodyGeo = new THREE.BoxGeometry(2.4, 1.1, 5.6);
  const truckCabGeo = new THREE.BoxGeometry(2.3, 1.65, 1.8);
  const truckMat = new THREE.MeshStandardMaterial({ color: 0x382e28 });

  const expectedByGeo = new Map([
    [sandbagGeo, []],
    [jerseyGeo, []],
    [truckBodyGeo, []],
    [truckCabGeo, []]
  ]);

  // Create 10 sandbags, 5 jersey barriers, 4 two-part wreck trucks = 23 source meshes
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    g.userData.propKind = 'sandbags';
    g.position.set(-100 + i * 21, 0.2 * i, 35 - i * 4);
    g.rotation.y = i * 0.37;
    const sub = new THREE.Mesh(sandbagGeo, sandbagMat);
    sub.position.set(0.1, 0.4, -0.2);
    sub.castShadow = true;
    sub.receiveShadow = true;
    g.add(sub);
    propsGroup.add(g);
  }

  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    g.userData.propKind = 'jersey';
    g.position.set(15 + i * 12, 0, -40 + i * 7);
    g.rotation.y = -0.3 * i;
    const sub = new THREE.Mesh(jerseyGeo, jerseyMat);
    sub.position.y = 0.475;
    sub.castShadow = true;
    sub.receiveShadow = true;
    g.add(sub);
    propsGroup.add(g);
  }

  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.userData.propKind = 'wreck_truck';
    g.position.set(-20 + i * 18, 0.5, -10 + i * 15);
    g.rotation.y = 0.5 * i;
    const bed = new THREE.Mesh(truckBodyGeo, truckMat);
    bed.position.y = 0.85;
    bed.castShadow = true;
    bed.receiveShadow = true;
    const cab = new THREE.Mesh(truckCabGeo, truckMat);
    cab.position.set(0, 1.25, 1.85);
    cab.castShadow = true;
    cab.receiveShadow = false;
    // Hidden helper node inside GLB should stay excluded
    const hidden = new THREE.Mesh(sandbagGeo, sandbagMat);
    hidden.visible = false;
    g.add(bed, cab, hidden);
    propsGroup.add(g);
  }

  // Record exact expected world matrices before batching
  scene.updateMatrixWorld(true);
  propsGroup.traverse((obj) => {
    if (obj.isMesh && obj.visible) {
      const list = expectedByGeo.get(obj.geometry);
      if (list) list.push(obj.matrixWorld.clone());
    }
  });

  const handle = batchStaticProps(propsGroup, { camHeight: 110 });
  assert.equal(handle.sourceMeshCount, 23);
  assert.equal(handle.batchCount, 4, '23 source meshes should collapse into 4 InstancedMesh batches');
  assert.equal(propsGroup.children.length, 1, 'propsGroup should only hold the batch container');

  // Verify every batched instance matches the exact pre-batch world transform
  scene.updateMatrixWorld(true);
  const instanceLocal = new THREE.Matrix4();
  const instanceWorld = new THREE.Matrix4();

  for (const batch of handle.batches) {
    assert.ok(batch.isInstancedMesh);
    assert.equal(batch.matrixAutoUpdate, false);
    assert.ok(batch.boundingSphere && batch.boundingSphere.radius > 0);
    assert.ok(batch.boundingBox && !batch.boundingBox.isEmpty());

    const expectedList = expectedByGeo.get(batch.geometry);
    assert.equal(batch.count, expectedList.length);
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, instanceLocal);
      instanceWorld.multiplyMatrices(batch.matrixWorld, instanceLocal);
      assertMatricesClose(instanceWorld, expectedList[i], 1e-4, `${batch.name}[${i}]`);
    }
  }

  // Small-prop shadow LOD: at overview height > 125, sandbags stop casting shadows while jersey & wreck_truck keep them
  const changedHigh = handle.updateForCameraHeight(280);
  assert.equal(changedHigh, true);
  assert.equal(handle.smallPropShadowsEnabled, false);
  for (const batch of handle.batches) {
    if (batch.userData.propKind === 'sandbags') {
      assert.equal(batch.castShadow, false);
    } else {
      assert.equal(batch.castShadow, true);
    }
  }

  // Returning to close-up altitude restores sandbag shadow casting
  const changedLow = handle.updateForCameraHeight(110);
  assert.equal(changedLow, true);
  assert.equal(handle.smallPropShadowsEnabled, true);
  for (const batch of handle.batches) {
    assert.equal(batch.castShadow, true);
  }

  // Disposal hygiene: removes batch container, releases InstancedMesh buffers, keeps shared geometry/material intact
  let geoDisposed = false;
  let matDisposed = false;
  sandbagGeo.addEventListener('dispose', () => { geoDisposed = true; });
  sandbagMat.addEventListener('dispose', () => { matDisposed = true; });

  handle.dispose();
  assert.equal(propsGroup.children.length, 0);
  assert.equal(handle.batches.length, 0);
  assert.equal(geoDisposed, false, 'batch dispose must not dispose shared GLB geometries');
  assert.equal(matDisposed, false, 'batch dispose must not dispose shared GLB materials');

  // Idempotent second dispose
  assert.doesNotThrow(() => handle.dispose());
});

test('batchStaticProps preserves crates near/far Ammo_Overview LOD hysteresis and unbatchable meshes', () => {
  const propsGroup = new THREE.Group();
  const nearGeo = new THREE.BoxGeometry(1.1, 0.7, 0.8);
  const farGeo = new THREE.BoxGeometry(2.9, 0.9, 2.2);
  const nearMat = new THREE.MeshStandardMaterial({ color: 0x485038 });
  const farMat = new THREE.MeshStandardMaterial({ color: 0x606540 });

  for (let i = 0; i < 4; i++) {
    const root = new THREE.Group();
    root.userData.propKind = 'crates';
    root.position.set(i * 15, 0, i * -8);

    const nearClone = new THREE.Group();
    const crateMesh = new THREE.Mesh(nearGeo, nearMat);
    crateMesh.castShadow = crateMesh.receiveShadow = true;
    nearClone.add(crateMesh);

    const farOverview = new THREE.Mesh(farGeo, farMat);
    farOverview.name = 'Ammo_Overview';
    farOverview.castShadow = farOverview.receiveShadow = true;
    farOverview.visible = false;

    root.add(nearClone, farOverview);
    propsGroup.add(root);
  }

  // Unbatchable special mesh must stay untouched in propsGroup
  const special = new THREE.Mesh(nearGeo, nearMat);
  special.userData.noBatch = true;
  propsGroup.add(special);

  const handle = batchStaticProps(propsGroup, { camHeight: 110 });
  assert.equal(handle.lodNearBatches.length, 1);
  assert.equal(handle.lodFarBatches.length, 1);
  assert.equal(handle.lodNearBatches[0].count, 4);
  assert.equal(handle.lodFarBatches[0].count, 4);
  assert.equal(handle.lodNearBatches[0].visible, true);
  assert.equal(handle.lodFarBatches[0].visible, false);
  assert.equal(special.parent, propsGroup, 'noBatch mesh must remain in propsGroup');

  // Cross above 155 -> switches to far Ammo_Overview + disables small-prop shadows
  handle.updateForCameraHeight(180);
  assert.equal(handle.supplyStackOverview, true);
  assert.equal(handle.lodNearBatches[0].visible, false);
  assert.equal(handle.lodFarBatches[0].visible, true);
  assert.equal(handle.lodFarBatches[0].castShadow, false);

  // Hysteresis band (145 > 140) keeps overview active
  handle.updateForCameraHeight(145);
  assert.equal(handle.supplyStackOverview, true);
  assert.equal(handle.lodFarBatches[0].visible, true);

  // Drop to 120 (<= 140 and <= 125) restores near detail and small-prop shadows
  handle.updateForCameraHeight(120);
  assert.equal(handle.supplyStackOverview, false);
  assert.equal(handle.lodNearBatches[0].visible, true);
  assert.equal(handle.lodFarBatches[0].visible, false);
  assert.equal(handle.lodNearBatches[0].castShadow, true);

  handle.dispose();
});

test('freezeStaticMatrices freezes static world/forest subtrees while keeping dynamic/animated nodes unfrozen', () => {
  const worldGroup = new THREE.Group();
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  terrain.name = 'terrain';
  terrain.position.set(1, 2, 3);

  const staticTree = new THREE.Group();
  staticTree.name = 'static_tree';
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1), new THREE.MeshBasicMaterial());
  trunk.position.set(5, 0, -4);
  staticTree.add(trunk);

  const waterSurface = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
  waterSurface.name = 'siversk-river-water';

  const windmillRotor = new THREE.Group();
  windmillRotor.name = 'windmill_rotor';
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5, 0.1), new THREE.MeshBasicMaterial());
  windmillRotor.add(blade);

  const dynamicBuilding = new THREE.Group();
  dynamicBuilding.userData.dynamicTransform = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 4), new THREE.MeshBasicMaterial());
  dynamicBuilding.add(roof);

  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'central-steel-bridge';
  const span = new THREE.Mesh(new THREE.BoxGeometry(10, 1, 20), new THREE.MeshBasicMaterial());
  bridgeGroup.add(span);

  worldGroup.add(terrain, staticTree, waterSurface, windmillRotor, dynamicBuilding, bridgeGroup);

  const stats = freezeStaticMatrices(worldGroup, { exclude: [waterSurface, bridgeGroup] });
  assert.ok(stats.frozenCount >= 3);
  assert.ok(stats.skippedCount >= 4);

  // Static nodes are frozen with computed matrices
  assert.equal(terrain.matrixAutoUpdate, false);
  assert.equal(staticTree.matrixAutoUpdate, false);
  assert.equal(trunk.matrixAutoUpdate, false);
  assert.equal(terrain.matrixWorld.elements[12], 1);
  assert.equal(terrain.matrixWorld.elements[13], 2);
  assert.equal(terrain.matrixWorld.elements[14], 3);

  // Dynamic / excluded / animated nodes stay unfrozen
  assert.equal(waterSurface.matrixAutoUpdate, true);
  assert.equal(windmillRotor.matrixAutoUpdate, true);
  assert.equal(blade.matrixAutoUpdate, true);
  assert.equal(dynamicBuilding.matrixAutoUpdate, true);
  assert.equal(roof.matrixAutoUpdate, true);
  assert.equal(bridgeGroup.matrixAutoUpdate, true);
  assert.equal(span.matrixAutoUpdate, true);

  // Verify animated child continues updating its world matrix after parent freeze
  windmillRotor.rotation.z = Math.PI * 0.5;
  worldGroup.updateMatrixWorld(false);
  assert.ok(Math.abs(windmillRotor.matrixWorld.elements[1] - 1) < 1e-5);

  const thawed = unfreezeStaticMatrices(worldGroup);
  assert.equal(thawed, stats.frozenCount);
  assert.equal(terrain.matrixAutoUpdate, true);
});

test('Zero-recompile canopy fade never toggles material.needsUpdate or material.transparent', () => {
  const mat = new THREE.MeshLambertMaterial({ alphaTest: 0.36, side: THREE.DoubleSide });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  canopy.castShadow = true;

  prepareCanopyMeshes([canopy]);
  const initialVersion = mat.version;

  // Verify onBeforeCompile injects Bayer 4x4 dither & uCanopyFade uniform cleanly
  const mockShader = {
    uniforms: {},
    fragmentShader: THREE.ShaderLib.lambert.fragmentShader
  };
  mat.onBeforeCompile(mockShader, null);
  assert.ok(mockShader.uniforms.uCanopyFade, 'uCanopyFade uniform must be attached');
  assert.equal(mockShader.uniforms.uCanopyFade.value, 0);
  assert.match(mockShader.fragmentShader, /uniform float uCanopyFade;/);
  assert.match(mockShader.fragmentShader, /cfBayer4x4\(gl_FragCoord\.xy\)/);

  // Repeatedly toggle via BattleRenderer.prototype._setForestCanopyFade
  const rec = { canopyMeshes: [canopy], faded: false };
  let shadowInvalidations = 0;
  const mockRendererCtx = { _shadowCache: { invalidate() { shadowInvalidations++; } } };
  for (let i = 0; i < 6; i++) {
    const fade = i % 2 === 0;
    BattleRenderer.prototype._setForestCanopyFade.call(mockRendererCtx, rec, fade);
    assert.equal(mat.version, initialVersion, 'material.needsUpdate must NEVER be set on canopy fade toggle');
    assert.equal(mat.transparent, false, 'material.transparent must remain false (opaque Bayer dither)');
    assert.equal(mat.depthWrite, !fade);
    assert.equal(canopy.castShadow, true, 'canopy castShadow must stay stable across tactical fades');
    if (fade) {
      assert.ok(mat.opacity < 0.1);
      assert.ok(mockShader.uniforms.uCanopyFade.value > 0.85);
    } else {
      assert.equal(mat.opacity, 1);
      assert.equal(mockShader.uniforms.uCanopyFade.value, 0);
    }
  }
  assert.equal(shadowInvalidations, 0, '_setForestCanopyFade must never invalidate StaticShadowCache');

  // Also test direct setCanopyFade on an unprepared material AND solid awning (alphaTest === 0)
  const freshMat = new THREE.MeshLambertMaterial({ alphaTest: 0.36 });
  const freshMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), freshMat);
  const v0 = freshMat.version;
  setCanopyFade([freshMesh], true);
  setCanopyFade([freshMesh], false);
  assert.equal(freshMat.version, v0);
  assert.equal(freshMat.transparent, false);

  const solidAwningMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  assert.equal(solidAwningMat.alphaTest, 0);
  const awningMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2), solidAwningMat);
  prepareCanopyMeshes([awningMesh]);
  const av0 = solidAwningMat.version;
  setCanopyFade([awningMesh], true);
  assert.equal(solidAwningMat.alphaTest, 0, 'solid awning must keep alphaTest=0 to avoid USE_ALPHATEST recompile');
  assert.equal(solidAwningMat.version, av0);
  setCanopyFade([awningMesh], false);
  assert.equal(solidAwningMat.alphaTest, 0);
  assert.equal(solidAwningMat.version, av0);
});

test('precompileSceneAsync invokes renderer.compileAsync safely and handles fallbacks/errors', async () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();

  // Normal WebGL2 path with KHR_parallel_shader_compile
  let calledWith = null;
  const mockRenderer = {
    getContext: () => ({
      isContextLost: () => false,
      getSupportedExtensions: () => ['KHR_parallel_shader_compile']
    }),
    compileAsync: async (s, c) => {
      calledWith = [s, c];
    }
  };
  assert.equal(await precompileSceneAsync(mockRenderer, scene, camera), true);
  assert.deepEqual(calledWith, [scene, camera]);

  // Without parallel compilation, leave startup work to normal visible draws.
  let syncCompiled = false;
  let asyncCalled = false;
  const noParallelRenderer = {
    getContext: () => ({
      isContextLost: () => false,
      getSupportedExtensions: () => ['EXT_color_buffer_float']
    }),
    compileAsync: async () => { asyncCalled = true; },
    compile: () => { syncCompiled = true; }
  };
  assert.equal(await precompileSceneAsync(noParallelRenderer, scene, camera), false);
  assert.equal(asyncCalled, false);
  assert.equal(syncCompiled, false);

  // Context lost -> safely skipped
  let calledWhileLost = false;
  const lostRenderer = {
    getContext: () => ({ isContextLost: () => true }),
    compileAsync: async () => { calledWhileLost = true; }
  };
  assert.equal(await precompileSceneAsync(lostRenderer, scene, camera), false);
  assert.equal(calledWhileLost, false);

  // Software renderer (no compileAsync) -> graceful false
  assert.equal(await precompileSceneAsync({}, scene, camera), false);

  // Throwing / rejecting compileAsync -> caught gracefully
  const throwingRenderer = {
    getContext: mockRenderer.getContext,
    compileAsync: () => { throw new Error('compile failed'); }
  };
  const rejectingRenderer = {
    getContext: mockRenderer.getContext,
    compileAsync: () => Promise.reject(new Error('async reject'))
  };
  assert.equal(await precompileSceneAsync(throwingRenderer, scene, camera), false);
  assert.equal(await precompileSceneAsync(rejectingRenderer, scene, camera), false);
});

test('mixed prop records draw every visible part once, including after late replacements', () => {
  const props = new THREE.Group(), root = new THREE.Group();
  const part = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const spare = part.clone();
  const skipped = part.clone();
  skipped.userData.noBatch = true;
  root.add(part, spare, skipped);
  props.add(root);
  // A new source can have a mix of instanced and individual parts even
  // when the procedural placeholder was detached in an earlier batch.
  for (let pass = 0; pass < 3; pass++) {
    const batches = batchStaticProps(props, {sourceRoots:[root], minInstances:2});
    let rendered = 0;
    props.traverseVisible(mesh => {
      if (mesh.isMesh) rendered += mesh.isInstancedMesh ? mesh.count : 1;
    });
    assert.equal(rendered, 3);
    assert.equal(batches.sourceMeshCount, 2);
    assert.equal(skipped.visible, true);
    batches.dispose();
    assert.ok(part.visible && spare.visible && skipped.visible);
    assert.equal(root.children.length, 3);
    skipped.userData.noBatch = false;
    skipped.material = new THREE.MeshBasicMaterial();
    props.remove(root);
  }
});

test('prop refresh preserves both LOD transitions and never recompiles the scene', () => {
  const root = new THREE.Group(), propsGroup = new THREE.Group();
  root.userData.propKind = 'crates';
  const near = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const far = near.clone();
  far.name = 'Ammo_Overview';
  root.add(near,far);
  propsGroup.add(root);
  let compiles = 0;
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    isWebGL:true, propsGroup, _propRecords:new Map([['crate',root]]),
    activeCamera:new THREE.PerspectiveCamera(), scene:new THREE.Scene(),
    renderer:{
      getContext: () => ({getSupportedExtensions:() => ['KHR_parallel_shader_compile']}),
      compileAsync() { compiles++; }, compile() { compiles++; }
    }
  });
  for (const [height,overview] of [[190,true],[148,true],[140,false],[148,false],[156,true]]) {
    renderer.camHeight = height;
    renderer._propBatchHandle?.updateForCameraHeight(height);
    renderer._rebuildPropBatches();
    const handle = renderer._propBatchHandle;
    assert.equal(handle.supplyStackOverview, overview);
    assert.equal(handle.lodNearBatches[0].visible, !overview);
    assert.equal(handle.lodFarBatches[0].visible, overview);
  }
  assert.equal(compiles,0);
  renderer._propBatchHandle.dispose();
});

test('restoring fruit after a seek preserves its non-shadowing material', () => {
  const fruit = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.106),new THREE.MeshLambertMaterial(),1);
  const version = fruit.material.version;
  prepareCanopyMeshes([fruit]);
  for (const fade of [true,true,false,true,false]) {
    setCanopyFade([fruit],fade);
    assert.equal(fruit.castShadow,false);
    assert.equal(fruit.material.version,version);
    assert.equal(fruit.material.alphaTest,0);
  }
});

test('repeat map sync leaves static matrices alone and still freezes a new forest', () => {
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    worldGroup:new THREE.Group(), forestsGroup:new THREE.Group(), isWebGL:true,
    _forestRecords:new Map(), _propRecords:new Map()
  });
  const state = {buildings:[],props:[],vls:[],forests:[]};
  renderer._ensureStaticMapEntities(state);
  const forests = require('./mapData.js').INITIAL_FORESTS;
  state.forests.push(forests[0]);
  renderer._ensureStaticMapEntities(state);
  let updates = 0;
  for (const group of [renderer.worldGroup,renderer.forestsGroup]) {
    group.traverse(object => { object.updateMatrix = () => { updates++; }; });
  }
  renderer._ensureStaticMapEntities(structuredClone(state));
  state.forests.push(forests[1]);
  renderer._ensureStaticMapEntities(state);
  assert.equal(updates,0);
  for (const rec of renderer._forestRecords.values()) {
    assert.equal(rec.group.matrixAutoUpdate,false);
    assert.ok(rec.canopyMeshes.length);
    assert.ok(rec.canopyMeshes.every(mesh => !mesh.matrixAutoUpdate));
  }
});
