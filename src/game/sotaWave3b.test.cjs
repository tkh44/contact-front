'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');

const THREE = require('three');
const {
  FRAME_UBO_NAME,
  FRAME_UBO_ALIGNMENT_BYTES,
  FRAME_UBO_BYTE_SIZE,
  FRAME_UBO_LAYOUT,
  FRAME_UBO_GLSL_BLOCK,
  FRAME_UNIFORMS_FALLBACK_GLSL,
  validateStd140Layout,
  createFrameUbo
} = require('./frameUbo.js');
const {
  IMPOSTOR_SPECIES,
  IMPOSTOR_ATLAS_SIZE,
  IMPOSTOR_GRID_COLS,
  IMPOSTOR_GRID_ROWS,
  IMPOSTOR_ENTER_HEIGHT,
  IMPOSTOR_EXIT_HEIGHT,
  resolveImpostorActive,
  computeSpeciesMetrics,
  TreeImpostorSystem
} = require('./treeImpostors.js');
const { createWoodlandKit, placeTrees } = require('./worldModels.js');

function createMockWebGLRenderer({ isWebGL2 = true, halfFloat = true, contextLost = false } = {}) {
  let target = null;
  let viewport = new THREE.Vector4(0, 0, 1920, 1080);
  let scissor = new THREE.Vector4(0, 0, 1920, 1080);
  let scissorTest = false;
  let clearColor = new THREE.Color(0x181e24);
  let clearAlpha = 1;
  const renderCalls = [];

  return {
    capabilities: { isWebGL2 },
    extensions: {
      has: (ext) => halfFloat && (ext === 'EXT_color_buffer_half_float' || ext === 'EXT_color_buffer_float')
    },
    shadowMap: { enabled: true },
    autoClear: true,
    toneMapping: THREE.ACESFilmicToneMapping,
    getContext: () => ({ isContextLost: () => contextLost }),
    getRenderTarget: () => target,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: (rt) => { target = rt; },
    getViewport: (v) => v.copy(viewport),
    setViewport: (x, y, w, h) => {
      if (x && x.isVector4) viewport.copy(x);
      else viewport.set(x, y, w, h);
    },
    getScissor: (v) => v.copy(scissor),
    setScissor: (x, y, w, h) => {
      if (x && x.isVector4) scissor.copy(x);
      else scissor.set(x, y, w, h);
    },
    getScissorTest: () => scissorTest,
    setScissorTest: (b) => { scissorTest = Boolean(b); },
    getClearColor: (c) => c.copy(clearColor),
    getClearAlpha: () => clearAlpha,
    setClearColor: (c, a = 1) => {
      clearColor.set(c);
      clearAlpha = a;
    },
    clear: () => {},
    clearDepth: () => {},
    render: (scene, cam) => {
      renderCalls.push({
        target,
        viewport: viewport.clone(),
        scissor: scissor.clone(),
        shadowEnabled: false,
        camIsOrtho: Boolean(cam?.isOrthographicCamera)
      });
    },
    _renderCalls: renderCalls,
    _setContextLost: (v) => { contextLost = Boolean(v); }
  };
}

function buildMockForestRecords(kit, forestsGroup) {
  const recA = { id: 'forest_a', x: -60, z: -40, radius: 28, group: new THREE.Group(), canopyMeshes: [], faded: false };
  const recB = { id: 'forest_b', x: 75, z: 35, radius: 26, group: new THREE.Group(), canopyMeshes: [], faded: false };
  forestsGroup.add(recA.group, recB.group);

  placeTrees(
    kit,
    recA.group,
    [
      { species: 'birch', x: -62, z: -42, w: 1.1, h: 1.0, angle: 0.4, tint: new THREE.Color(0xd2d4ad) },
      { species: 'birch', x: -55, z: -36, w: 1.2, h: 1.1, angle: 1.2, tint: new THREE.Color(0xb7be9b) },
      { species: 'pine', x: -66, z: -32, w: 1.3, h: 1.15, angle: 2.1, tint: new THREE.Color(0xdedcc5) }
    ],
    recA.canopyMeshes
  );

  placeTrees(
    kit,
    recB.group,
    [
      { species: 'hemlock', x: 72, z: 32, w: 1.25, h: 1.2, angle: 0.7, tint: new THREE.Color(0xc9d8bd) },
      { species: 'maple', x: 80, z: 40, w: 1.15, h: 0.95, angle: 1.9, tint: new THREE.Color(0xe8bd79) }
    ],
    recB.canopyMeshes
  );

  // Add a non-woodland orchard fruit canopy mesh to verify it stays untouched
  const fruitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial(), 2);
  fruitMesh.name = 'Canopy_fruit';
  recB.group.add(fruitMesh);
  recB.canopyMeshes.push(fruitMesh);

  forestsGroup.updateMatrixWorld(true);
  return { recA, recB, fruitMesh, forestMap: new Map([[recA.id, recA], [recB.id, recB]]) };
}

test('FrameUniforms UBO enforces strict std140 16-byte vec4 alignment and zero-alloc updates', () => {
  assert.equal(FRAME_UBO_NAME, 'FrameUniforms');
  assert.equal(FRAME_UBO_ALIGNMENT_BYTES, 16);
  assert.equal(FRAME_UBO_BYTE_SIZE, 48);
  assert.equal(FRAME_UBO_LAYOUT.length, 3);

  for (let i = 0; i < FRAME_UBO_LAYOUT.length; i++) {
    const entry = FRAME_UBO_LAYOUT[i];
    assert.equal(entry.type, 'vec4');
    assert.equal(entry.size, 16);
    assert.equal(entry.offset, i * 16);
    assert.equal(entry.offset % 16, 0);
  }

  const ubo = createFrameUbo({ capabilities: { isWebGL2: true } });
  assert.equal(ubo.isWebGL2, true);
  assert.ok(ubo.group && ubo.group.isUniformsGroup);
  assert.equal(ubo.group.name, 'FrameUniforms');
  assert.equal(ubo.group.usage, THREE.DynamicDrawUsage);
  assert.equal(ubo.glslDeclaration, FRAME_UBO_GLSL_BLOCK);

  const check = validateStd140Layout(ubo.group);
  assert.equal(check.valid, true, check.errors.join('; '));
  assert.equal(check.byteSize, 48);
  assert.deepEqual(
    check.offsets.map((o) => o.offset),
    [0, 16, 32]
  );

  // Verify validator rejects vec3 padding hazards
  const badGroup = new THREE.UniformsGroup();
  badGroup.setName('BadBlock');
  badGroup.add(new THREE.Uniform(new THREE.Vector3(1, 2, 3)));
  const badCheck = validateStd140Layout(badGroup);
  assert.equal(badCheck.valid, false);
  assert.ok(badCheck.errors.some((e) => e.includes('Vector4')));

  // Verify in-place updates (exact same Vector4 identities, NaN-safe)
  const refTime = ubo.timeWind;
  const refSun = ubo.sunDirHeight;
  const refCam = ubo.camPosZoom;
  ubo.update({
    elapsed: 12.5,
    windStrength: 0.8,
    windDirX: 0.6,
    windDirZ: -0.8,
    sunDir: new THREE.Vector3(0.7, 0.6, -0.3),
    camHeight: 175,
    camPos: new THREE.Vector3(10, 175, 90),
    zoom: 1.0
  });
  assert.equal(ubo.timeWind, refTime);
  assert.equal(ubo.sunDirHeight, refSun);
  assert.equal(ubo.camPosZoom, refCam);
  assert.equal(ubo.timeWind.x, 12.5);
  assert.equal(ubo.sunDirHeight.w, 175);
  assert.equal(ubo.camPosZoom.z, 90);
  assert.equal(ubo.updateCount, 1);

  // NaN values should be ignored without corrupting UBO state
  ubo.update({ elapsed: Number.NaN, camHeight: Number.POSITIVE_INFINITY });
  assert.equal(ubo.timeWind.x, 12.5);
  assert.equal(ubo.sunDirHeight.w, 175);

  // Attaching to ShaderMaterial binds uniformsGroups once (idempotent)
  const mat = new THREE.ShaderMaterial();
  ubo.attachToMaterial(mat);
  ubo.attachToMaterial(mat);
  assert.equal(mat.uniformsGroups.length, 1);
  assert.equal(mat.uniformsGroups[0], ubo.group);

  ubo.dispose();
  assert.equal(ubo.group, null);
  assert.equal(ubo.update({ elapsed: 99 }), false);
});

test('FrameUboController degrades cleanly to standard uniforms when WebGL2 is unavailable', () => {
  const ubo = createFrameUbo({ capabilities: { isWebGL2: false } });
  assert.equal(ubo.isWebGL2, false);
  assert.equal(ubo.glslDeclaration, FRAME_UNIFORMS_FALLBACK_GLSL);

  const mat = new THREE.ShaderMaterial();
  ubo.attachToMaterial(mat);
  assert.equal(mat.uniformsGroups?.length ?? 0, 0);
  assert.equal(mat.uniforms.uTimeWind.value, ubo.timeWind);
  assert.equal(mat.uniforms.uSunDirHeight.value, ubo.sunDirHeight);
  assert.equal(mat.uniforms.uCamPosZoom.value, ubo.camPosZoom);

  ubo.update({ elapsed: 4.25, camHeight: 220 });
  assert.equal(mat.uniforms.uTimeWind.value.x, 4.25);
  assert.equal(mat.uniforms.uSunDirHeight.value.w, 220);

  ubo.dispose();
});

test('TreeImpostorSystem enforces 118-128m hysteresis without pop-flicker', () => {
  assert.equal(IMPOSTOR_EXIT_HEIGHT, 118);
  assert.equal(IMPOSTOR_ENTER_HEIGHT, 128);

  // Pure state transitions
  assert.equal(resolveImpostorActive(80, false), false);
  assert.equal(resolveImpostorActive(118, false), false);
  assert.equal(resolveImpostorActive(125, false), false);
  assert.equal(resolveImpostorActive(127.9, false), false);
  assert.equal(resolveImpostorActive(128, false), true);
  assert.equal(resolveImpostorActive(175, false), true);

  // Inside hysteresis band (118, 128): stays active when descending
  assert.equal(resolveImpostorActive(127, true), true);
  assert.equal(resolveImpostorActive(125, true), true);
  assert.equal(resolveImpostorActive(118.1, true), true);
  assert.equal(resolveImpostorActive(118, true), false);
  assert.equal(resolveImpostorActive(80, true), false);

  const kit = createWoodlandKit();
  const forestsGroup = new THREE.Group();
  const { recA, recB, fruitMesh, forestMap } = buildMockForestRecords(kit, forestsGroup);
  const mockRenderer = createMockWebGLRenderer({ isWebGL2: true, halfFloat: true });
  const frameUbo = createFrameUbo(mockRenderer);

  const system = new TreeImpostorSystem({ kit, forestsGroup, frameUbo });
  assert.equal(system.bakeAtlas(mockRenderer), true);
  assert.equal(system.atlasBaked, true);
  assert.equal(system.needsRebake, false);
  assert.equal(mockRenderer._renderCalls.length, IMPOSTOR_GRID_COLS * IMPOSTOR_GRID_ROWS);
  assert.equal(mockRenderer.shadowMap.enabled, true, 'shadowMap state must be restored after bake');
  assert.equal(mockRenderer.toneMapping, THREE.ACESFilmicToneMapping, 'toneMapping must be restored');
  assert.equal(mockRenderer.getRenderTarget(), null, 'renderTarget must be restored');

  const count = system.collectTrees(forestMap, []);
  assert.equal(count, 5, 'Should collect 3 trees in forest_a + 2 trees in forest_b (excluding Canopy_fruit)');
  assert.equal(system.impostorMesh.count, 5);
  assert.equal(system.impostorMesh.visible, false);
  assert.ok(system.impostorMesh.customDepthMaterial, 'Overview impostors must supply customDepthMaterial for shadows');
  assert.equal(system.impostorMesh.material.uniformsGroups[0], frameUbo.group);

  // Tactical height (80m, 115m, 125m): 3D crowns visible, impostor hidden
  assert.equal(system.updateForCameraHeight(80), false);
  assert.equal(system.updateForCameraHeight(125), false);
  assert.equal(system.active, false);
  assert.equal(system.impostorMesh.visible, false);
  for (const m of recA.canopyMeshes) assert.equal(m.visible, true);
  assert.equal(fruitMesh.visible, true);

  // Cross upper threshold (128m): impostors activate, 3D woodland canopies + sibling trunks hide
  assert.equal(system.updateForCameraHeight(128), true);
  assert.equal(system.active, true);
  assert.equal(system.impostorMesh.visible, true);
  for (const m of recA.canopyMeshes) assert.equal(m.visible, false);
  assert.equal(recA.group.getObjectByName('Trunk_birch').visible, false);
  assert.equal(recA.group.getObjectByName('Trunk_pine').visible, false);
  assert.equal(fruitMesh.visible, true, 'Canopy_fruit must remain untouched');

  // Descend into hysteresis band (122m): remains ON (no flicker!)
  assert.equal(system.updateForCameraHeight(122), false);
  assert.equal(system.active, true);
  assert.equal(system.impostorMesh.visible, true);

  // Cross lower threshold (118m): impostors deactivate, 3D canopies + trunks restore
  assert.equal(system.updateForCameraHeight(118), true);
  assert.equal(system.active, false);
  assert.equal(system.impostorMesh.visible, false);
  for (const m of recA.canopyMeshes) assert.equal(m.visible, true);
  assert.equal(recA.group.getObjectByName('Trunk_birch').visible, true);

  system.dispose();
  frameUbo.dispose();
});

test('TreeImpostorSystem never hides faded forests (troops inside woods stay 3D)', () => {
  const kit = createWoodlandKit();
  const forestsGroup = new THREE.Group();
  const { recA, recB, forestMap } = buildMockForestRecords(kit, forestsGroup);
  const mockRenderer = createMockWebGLRenderer({ isWebGL2: true, halfFloat: false });
  const frameUbo = createFrameUbo(mockRenderer);

  // Fade forest A before entering overview
  recA.faded = true;

  const system = new TreeImpostorSystem({ kit, forestsGroup, frameUbo });
  assert.equal(system.bakeAtlas(mockRenderer), true);
  assert.equal(system.atlasRenderTarget.texture.type, THREE.UnsignedByteType, 'Falls back cleanly when half-float RT unavailable');
  system.collectTrees(forestMap, []);

  // Enter overview altitude (175m)
  system.updateForCameraHeight(175);
  assert.equal(system.active, true);
  assert.equal(system.impostorMesh.visible, true);

  // Faded forest A MUST keep 3D crowns + trunks visible, and its impostor instances masked out (aVisible == 0)
  for (const m of recA.canopyMeshes) assert.equal(m.visible, true, 'Faded forest canopy must remain 3D');
  assert.equal(recA.group.getObjectByName('Trunk_birch').visible, true);
  // Non-faded forest B MUST use overview impostors
  assert.equal(recB.group.getObjectByName('Canopy_hemlock').visible, false);
  assert.equal(recB.group.getObjectByName('Canopy_maple').visible, false);

  const visArr = system.impostorMesh.geometry.getAttribute('aVisible').array;
  assert.deepEqual(Array.from(visArr), [0, 0, 0, 1, 1]);

  // Troops enter forest B while still in overview -> forest B immediately swaps back to 3D!
  assert.equal(system.setSourceFaded(recB, true), true);
  assert.equal(recB.group.getObjectByName('Canopy_hemlock').visible, true);
  assert.equal(recB.group.getObjectByName('Canopy_maple').visible, true);
  assert.deepEqual(Array.from(visArr), [0, 0, 0, 0, 0]);

  // Troops leave forest A while still in overview -> forest A switches cleanly to impostors!
  assert.equal(system.setSourceFaded(recA, false), true);
  for (const m of recA.canopyMeshes) assert.equal(m.visible, false);
  assert.deepEqual(Array.from(visArr), [1, 1, 1, 0, 0]);

  system.dispose();
  frameUbo.dispose();
});

test('TreeImpostorSystem keeps shared settlement trunks visible if any linked canopy fades', () => {
  const kit = createWoodlandKit();
  const worldGroup = new THREE.Group();
  const forestsGroup = new THREE.Group();
  const mockRenderer = createMockWebGLRenderer({ isWebGL2: true, halfFloat: true });
  const frameUbo = createFrameUbo(mockRenderer);

  const sharedTrunks = new THREE.InstancedMesh(kit.birch.trunk, kit.bark, 2);
  sharedTrunks.name = 'orchard-town';
  const c1 = new THREE.InstancedMesh(kit.birch.crown, new THREE.MeshLambertMaterial(), 1);
  c1.name = 'orchard-canopy-town';
  const c2 = new THREE.InstancedMesh(kit.birch.crown, new THREE.MeshLambertMaterial(), 1);
  c2.name = 'orchard-canopy-town';
  const m1 = new THREE.Matrix4().makeTranslation(10, 0, 10);
  const m2 = new THREE.Matrix4().makeTranslation(20, 0, 20);
  sharedTrunks.setMatrixAt(0, m1);
  sharedTrunks.setMatrixAt(1, m2);
  c1.setMatrixAt(0, m1);
  c2.setMatrixAt(0, m2);
  worldGroup.add(sharedTrunks, c1, c2);
  worldGroup.updateMatrixWorld(true);

  const s1 = { trees: [{ x: 10, z: 10 }], canopyMeshes: [c1], faded: false };
  const s2 = { trees: [{ x: 20, z: 20 }], canopyMeshes: [c2], faded: false };

  const system = new TreeImpostorSystem({ kit, forestsGroup, frameUbo });
  system.bakeAtlas(mockRenderer);
  assert.equal(system.collectTrees(new Map(), [s1, s2]), 2);

  system.updateForCameraHeight(180);
  assert.equal(c1.visible, false);
  assert.equal(c2.visible, false);
  assert.equal(sharedTrunks.visible, false, 'Shared settlement trunks hide when all linked plots are non-faded');

  system.setSourceFaded(s1, true);
  assert.equal(c1.visible, true);
  assert.equal(c2.visible, false);
  assert.equal(sharedTrunks.visible, true, 'Shared settlement trunks restore immediately if any linked plot fades');

  system.setSourceFaded(s1, false);
  assert.equal(sharedTrunks.visible, false);

  system.dispose();
  assert.equal(sharedTrunks.visible, true);
  frameUbo.dispose();
});

test('TreeImpostorSystem handles context loss, re-bake flags, and clean disposal', () => {
  const kit = createWoodlandKit();
  const metrics = computeSpeciesMetrics(kit);
  assert.equal(metrics.size, IMPOSTOR_SPECIES.length);
  for (const sp of IMPOSTOR_SPECIES) {
    assert.ok(metrics.get(sp).orthoHalf > 2, `${sp} orthoHalf must be positive`);
  }

  const forestsGroup = new THREE.Group();
  const { recA, forestMap } = buildMockForestRecords(kit, forestsGroup);
  const mockRenderer = createMockWebGLRenderer({ isWebGL2: true, halfFloat: true });
  const frameUbo = createFrameUbo(mockRenderer);

  const system = new TreeImpostorSystem({ kit, forestsGroup, frameUbo });
  system.bakeAtlas(mockRenderer);
  system.collectTrees(forestMap, []);
  system.updateForCameraHeight(200);
  assert.equal(system.active, true);
  assert.equal(recA.group.getObjectByName('Canopy_birch').visible, false);

  // Simulate webglcontextlost
  mockRenderer._setContextLost(true);
  system.onContextLost();
  frameUbo.onContextLost();
  assert.equal(system.atlasBaked, false);
  assert.equal(system.needsRebake, true);
  assert.equal(system.atlasRenderTarget, null);
  assert.equal(system.active, false);
  assert.equal(recA.group.getObjectByName('Canopy_birch').visible, true, '3D crowns restored when context is lost');
  // Cannot re-activate while lost
  assert.equal(system.updateForCameraHeight(240), false);
  assert.equal(system.active, false);

  // Simulate webglcontextrestored -> re-bakes atlas & re-activates overview impostors
  mockRenderer._setContextLost(false);
  frameUbo.onContextRestored();
  const restored = system.onContextRestored(mockRenderer, {}, 240);
  assert.equal(restored, true);
  assert.equal(system.atlasBaked, true);
  assert.equal(system.needsRebake, false);
  assert.equal(system.active, true);
  assert.ok(system.atlasRenderTarget?.texture);
  assert.equal(system.impostorMesh.material.uniforms.uAtlas.value, system.atlasRenderTarget.texture);
  assert.equal(system.impostorMesh.customDepthMaterial.uniforms.uAtlas.value, system.atlasRenderTarget.texture);
  assert.equal(recA.group.getObjectByName('Canopy_birch').visible, false);

  // Clean disposal restores all 3D meshes, removes impostor mesh from forestsGroup, and disposes RT
  const meshRef = system.impostorMesh;
  system.dispose();
  assert.equal(system.disposed, true);
  assert.equal(system.active, false);
  assert.equal(system.atlasRenderTarget, null);
  assert.equal(system.impostorMesh, null);
  assert.equal(meshRef.parent, null);
  assert.equal(recA.group.getObjectByName('Canopy_birch').visible, true);
  assert.equal(system.updateForCameraHeight(280), false);

  frameUbo.dispose();
});
