'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {
  createSeamlessFbmTexture,
  acquireSharedFbmTexture,
  releaseSharedFbmTexture,
  getSharedFbmRefCount,
  createHeightGrid,
  classifyWeaponProfile,
  CombatVfxBank
} = require('./combatVfx.js');
const { BattlefieldAtmosphere, FBM_GLSL } = require('./battlefieldAtmosphere.js');

let THREE;
before(async () => {
  THREE = await import('three');
});

test('createSeamlessFbmTexture produces 256x256 RGBA DataTexture with tileable wrap continuity and rich variance', () => {
  const { texture, data, size } = createSeamlessFbmTexture(256);
  assert.equal(size, 256);
  assert.equal(data.length, 256 * 256 * 4);
  assert.equal(texture.wrapS, THREE.RepeatWrapping);
  assert.equal(texture.wrapT, THREE.RepeatWrapping);
  assert.equal(texture.format, THREE.RGBAFormat);

  // Verify every channel has healthy variance (not flat/constant)
  for (let ch = 0; ch < 4; ch++) {
    let min = 255, max = 0;
    for (let i = ch; i < data.length; i += 4) {
      if (data[i] < min) min = data[i];
      if (data[i] > max) max = data[i];
    }
    assert.ok(max - min > 110, `channel ${ch} range too small: ${min}..${max}`);
  }

  // Verify seamless tileable continuity across x=255 -> x=0 and y=255 -> y=0
  let maxHorizJump = 0;
  let maxVertJump = 0;
  for (let y = 0; y < 256; y++) {
    const a = (y * 256 + 0) * 4;
    const b = (y * 256 + 255) * 4;
    maxHorizJump = Math.max(maxHorizJump, Math.abs(data[a] - data[b]));
  }
  for (let x = 0; x < 256; x++) {
    const a = (0 * 256 + x) * 4;
    const b = (255 * 256 + x) * 4;
    maxVertJump = Math.max(maxVertJump, Math.abs(data[a] - data[b]));
  }
  assert.ok(maxHorizJump < 28, `horizontal wrap seam detected: ${maxHorizJump}`);
  assert.ok(maxVertJump < 28, `vertical wrap seam detected: ${maxVertJump}`);
  texture.dispose();
});

test('createHeightGrid performs O(1) bilinear terrain lookup without re-querying getSurfaceY', () => {
  let calls = 0;
  const surfaceFn = (x, z) => {
    calls++;
    return 2.0 + x * 0.01 - z * 0.005;
  };
  const grid = createHeightGrid(surfaceFn, { minX: -100, maxX: 100, minZ: -100, maxZ: 100 }, 21, 21);
  grid.rebuild();
  const buildCalls = calls;
  assert.equal(buildCalls, 21 * 21);

  for (let i = 0; i < 1000; i++) {
    const x = -80 + (i % 160);
    const z = -75 + ((i * 7) % 150);
    const y = grid.sample(x, z);
    const expected = 2.0 + x * 0.01 - z * 0.005;
    assert.ok(Math.abs(y - expected) < 0.05, `bilinear error at (${x},${z}): ${y} vs ${expected}`);
  }
  // Zero extra getSurfaceY calls during 1,000 samples!
  assert.equal(calls, buildCalls);
});

test('classifyWeaponProfile cleanly differentiates 5.45mm, 7.62mm MG, 30mm autocannon, 84-93mm rocket, and 125mm cannon', () => {
  const rifle = classifyWeaponProfile({ caliberMm: 5.45, weaponKind: 'rifle', faction: 'orelia' });
  const mg = classifyWeaponProfile({ caliberMm: 7.62, weaponKind: 'mg', faction: 'severia' });
  const auto = classifyWeaponProfile({ caliberMm: 30, weaponKind: 'autocannon_30mm', faction: 'orelia' });
  const rocket = classifyWeaponProfile({ caliberMm: 84, weaponKind: 'thermobaric', faction: 'severia' });
  const cannon = classifyWeaponProfile({ caliberMm: 125, weaponKind: 'cannon_125mm', faction: 'orelia' });

  assert.equal(rifle.tier, 'rifle');
  assert.equal(rifle.burstCount, 2);
  assert.equal(rifle.burstDelaySec, 0.045);

  assert.equal(mg.tier, 'mg');
  assert.equal(mg.burstCount, 3);
  assert.equal(mg.burstDelaySec, 0.045);
  assert.ok(mg.trailR > mg.trailG * 2, 'severia tracer should be fiery red-orange');

  assert.equal(auto.tier, 'autocannon');
  assert.ok(auto.contrailStep > 0 && auto.brakeGain > rifle.brakeGain * 4);

  assert.equal(rocket.tier, 'rocket');
  assert.ok(rocket.contrailStep > 0 && rocket.contrailStep <= 5 && rocket.speed < rifle.speed);

  assert.equal(cannon.tier, 'cannon');
  assert.equal(cannon.shockRing, true);
  assert.ok(cannon.ribbonLen >= 22 && cannon.brakeGain >= 1.0 && cannon.speed >= 350);
});

test('CombatVfxBank renders full explosion, ricochet, multi-caliber tracers & 3 tactical smokes within <= 10 instanced draw calls (<= 9 at RTT zoom) and zero child mesh churn', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const scene = new THREE.Scene();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, {
    getSurfaceY: () => 1.5,
    getTerrainKind: (x) => (x < -20 ? 'water' : x > 20 ? 'bridge' : 'field'),
    isWaterSafe: (x) => x < -20,
    getMapBounds: () => ({ minX: -200, maxX: 200, minZ: -200, maxZ: 200 }),
    isWebGL: true
  });

  const initialVfxChildren = vfxGroup.children.length;
  const initialSmokeChildren = smokeGroup.children.length;
  assert.equal(bank.muzzleLights.length, 4);
  assert.equal(bank.getStats().activeDrawCalls, 0);

  for (const n of [21, 40, 80]) {
    const smokes = Array.from({length:n}, (_,i)=>({x:i*7,z:i*2,radius:12,ttl:350,maxTtl:400}));
    bank.syncTacticalSmokes({smokes});
    const pool = bank._tacticalSmokes;
    assert.ok(pool.mesh.count <= pool.cap);
    const perCloud = pool.mesh.count/n;
    assert.ok(Number.isInteger(perCloud) && perCloud > 0);
    for (const [i, smoke] of smokes.entries()) {
      const offset = 4*i*perCloud;
      assert.equal(pool.aPosSize[offset], smoke.x);
      assert.equal(pool.aPosSize[offset+2], smoke.z);
      assert.ok(pool.aParams[offset+3] > 0);
    }
  }
  bank.syncTacticalSmokes({smokes:[]});

  // Spawn heavy combined-arms battle burst
  bank.spawnExplosion(0, 0, 1.4, { isBuildingCollapse: true });
  bank.spawnExplosion(12, -8, 1.0, {});
  bank.spawnRicochet(5, 6, 1.4, { yaw: 0.4, caliberMm: 125 });
  bank.spawnMuzzleFlash(-10, 2.5, 10, 3.8, 95, { yaw: 0.3, caliberMm: 125, weaponKind: 'cannon_125mm' });
  bank.spawnMuzzleFlash(15, 2.2, 8, 2.1, 48, { yaw: -0.5, caliberMm: 30, weaponKind: 'autocannon_30mm' });
  bank.spawnMuzzleFlash(-2, 2.0, 14, 1.15, 26, { yaw: 0.1, caliberMm: 5.45, weaponKind: 'rifle' });
  bank.spawnMuzzleFlash(8, 2.0, 14, 1.15, 28, { yaw: -0.2, caliberMm: 7.62, weaponKind: 'mg' });

  // Multi-surface tracers (soil, water, bridge/concrete, armor)
  bank.spawnTracer(-15, 2.5, 20, -30, 1.5, -10, { caliberMm: 30, weaponKind: 'autocannon_30mm', impactSurface: 'water' });
  bank.spawnTracer(0, 2.5, 20, 0, 1.5, -10, { caliberMm: 5.45, weaponKind: 'rifle', impactSurface: 'soil' });
  bank.spawnTracer(25, 2.5, 20, 25, 1.5, -10, { caliberMm: 7.62, weaponKind: 'mg', impactSurface: 'building' });
  bank.spawnTracer(10, 2.5, 25, 10, 2.0, -5, { caliberMm: 125, weaponKind: 'cannon_125mm', impactSurface: 'armor' });

  bank.syncTacticalSmokes({
    smokes: [
      { id: 's1', x: -10, z: 0, radius: 18, remaining: 15, duration: 20 },
      { id: 's2', x: 10, z: 0, radius: 16, remaining: 15, duration: 20 },
      { id: 's3', x: 0, z: 12, radius: 18, remaining: 15, duration: 20 }
    ]
  });

  // Zero new child Meshes added to groups! Everything stays in pre-allocated static InstancedMeshes!
  assert.equal(vfxGroup.children.length, initialVfxChildren);
  assert.equal(smokeGroup.children.length, initialSmokeChildren);

  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 1500);
  cam.position.set(0, 80, 90);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();

  const strikes = [];
  bank.update(0.016, 1.0, cam, 1920, 1080, (x, z, terr, heavy) => strikes.push({ x, z, terr, heavy }));
  const midStats = bank.getStats();
  assert.ok(midStats.activeDrawCalls <= 10, `expected <= 10 combat VFX draw calls at closeup, got ${midStats.activeDrawCalls}`);
  assert.ok(midStats.pools.casings >= 3, `expected >= 3 ejected brass casings at closeup, got ${midStats.pools.casings}`);
  assert.ok(midStats.totalActiveInstances > 200, `expected >200 active pooled instances, got ${midStats.totalActiveInstances}`);
  assert.equal(midStats.activeMuzzleLights, 4, 'all 4 pooled muzzle light slots should be active simultaneously');
  assert.equal(midStats.pools.tacticalSmokes, 42, '3 tactical smokes * 14 puffs = 42 instances in 1 draw call');
  assert.ok(midStats.pendingShots >= 4, 'rifle/mg/30mm staggered micro-bursts should be queued');
  assert.equal(bank.hasActiveBloom(), true);

  // Advance 0.16s so micro-bursts fire, tracers impact surfaces, and muzzle lights decay smoothly
  for (let step = 0; step < 10; step++) {
    bank.update(0.016, 1.0 + step * 0.016, cam, 1920, 1080, (x, z, terr, heavy) => strikes.push({ x, z, terr, heavy }));
  }
  assert.ok(strikes.length >= 3, 'tracers should complete flight and report strikes');
  assert.ok(bank.getStats().pools.debris > 0 || bank.getStats().pools.rings > 0, 'surface-aware impacts should spawn debris/ripples');

  // Advance until all transient VFX expire cleanly (muzzle lights = 0, transient pools = 0)
  for (let step = 0; step < 260; step++) {
    bank.update(0.03, 2.0 + step * 0.03, cam, 1920, 1080);
  }
  const endStats = bank.getStats();
  assert.equal(endStats.pools.tracers, 0);
  assert.equal(endStats.pools.muzzles, 0);
  assert.equal(endStats.pools.flashes, 0);
  assert.equal(endStats.pools.fireballs, 0);
  assert.equal(endStats.pools.sparks, 0);
  assert.equal(endStats.pools.debris, 0);
  assert.equal(endStats.pools.casings, 0);
  assert.equal(endStats.activeMuzzleLights, 0);
  assert.equal(endStats.pools.tacticalSmokes, 42, 'persistent tactical smokes stay active until cleared');

  // Clear and dispose cleanly
  bank.clear();
  assert.equal(bank.getStats().activeDrawCalls, 0);
  bank.dispose();
  assert.equal(vfxGroup.children.length, 0);
  assert.equal(smokeGroup.children.length, 0);
});

test('ricochet emits high-angle deflected tracer streak, directional spark shower, embers, and muzzle flash light', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const scene = new THREE.Scene();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, {
    getSurfaceY: () => 2.0,
    getTerrainKind: () => 'field',
    isWaterSafe: () => false
  });

  bank.spawnRicochet(10, -5, 1.4, { yaw: 0.25, caliberMm: 125 });
  const s = bank.getStats();
  assert.equal(s.pools.tracers, 1, 'ricochet should emit a deflected tracer streak');
  assert.ok(s.pools.sparks >= 30, 'ricochet should emit 26 sparks + 6 embers');
  assert.equal(s.pools.flashes, 1, 'ricochet should emit metallic flash');
  assert.equal(s.activeMuzzleLights, 1);

  // Verify the deflected tracer climbs upward (ey > sy)
  assert.ok(bank._tracers.ey[0] > bank._tracers.sy[0] + 15, 'deflected ricochet tracer must climb at high angle');
  bank.dispose();
});

test('Gunfire Pass 2: shell-casing pooling, ground bounce, and auto-culling above 115m RTT zoom', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const scene = new THREE.Scene();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, {
    getSurfaceY: () => 2.0,
    getTerrainKind: () => 'field',
    isWaterSafe: () => false
  });

  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 1500);
  // Close zoom (75m <= 115m): rifle, MG, and 30mm autocannon eject brass casings to the right
  cam.position.set(0, 75, 80);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  bank.update(0.016, 0.1, cam, 1920, 1080);

  bank.spawnMuzzleFlash(0, 3.2, 0, 1.15, 26, { yaw: 0, caliberMm: 5.45, weaponKind: 'rifle' });
  bank.spawnMuzzleFlash(5, 3.2, 0, 1.25, 30, { yaw: 0, caliberMm: 7.62, weaponKind: 'mg' });
  bank.spawnMuzzleFlash(10, 3.5, 0, 2.1, 48, { yaw: 0, caliberMm: 30, weaponKind: 'autocannon_30mm' });
  // 125mm cannon & rocket should NOT eject small-arms/30mm brass casings
  bank.spawnMuzzleFlash(20, 3.8, 0, 3.8, 95, { yaw: 0, caliberMm: 125, weaponKind: 'cannon_125mm' });

  assert.equal(bank._casings.count, 3, 'rifle, MG, and 30mm should eject 3 brass casings');
  // Facing +Z (yaw=0), right of receiver is -X (cross(fwd, up) = (-1, 0, 0))
  assert.ok(bank._casings.vx[0] < -1.0, `casing should eject to right (-X for yaw=0), vx=${bank._casings.vx[0]}`);
  assert.ok(bank._casings.vy[0] > 2.5, 'casing should pop upward in an arc');
  assert.ok(bank._casings.aPosScale[2 * 4 + 3] > bank._casings.aPosScale[0 * 4 + 3], '30mm casing must be larger than 5.45mm');

  // Step physics so casings arc up, fall under gravity, and bounce on terrain (y >= 2.045)
  for (let s = 0; s < 40; s++) {
    bank.update(0.02, 0.1 + s * 0.02, cam, 1920, 1080);
    for (let i = 0; i < bank._casings.count; i++) {
      assert.ok(bank._casings.aPosScale[i * 4 + 1] >= 2.04, 'casing must bounce above terrain floor');
    }
  }
  assert.ok(bank._casings.mesh.count > 0, 'casings should be rendered at 75m zoom');

  // High overview zoom (165m > 115m): casings auto-cull to 0 rendered instances & new shots skip allocation
  cam.position.set(0, 165, 160);
  cam.updateMatrixWorld();
  bank.update(0.016, 1.0, cam, 1920, 1080);
  assert.equal(bank._casings.mesh.count, 0, 'casings mesh must auto-cull at 165m zoom');
  assert.equal(bank.getStats().pools.casings, 0, 'stats must report 0 active casings at 165m zoom');
  const countBeforeHighShot = bank._casings.count;
  bank.spawnMuzzleFlash(0, 3.2, 0, 1.15, 26, { yaw: 0, caliberMm: 7.62, weaponKind: 'mg' });
  assert.equal(bank._casings.count, countBeforeHighShot, 'no new casings allocated while camHeight > 115m');

  bank.dispose();
});

test('Gunfire Pass 2: 125mm/100mm muzzle ground-dust shockwave ring, lingering barrel smoke & thermal spark cooling', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const scene = new THREE.Scene();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, {
    getSurfaceY: () => 3.0,
    getTerrainKind: () => 'field',
    isWaterSafe: () => false
  });
  const cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.5, 1500);
  cam.position.set(0, 75, 80);
  cam.updateMatrixWorld();

  // 100mm AT gun should classify as cannon with shockRing enabled
  const atProf = classifyWeaponProfile({ caliberMm: 100, weaponKind: 'at_gun_100mm', faction: 'orelia' });
  assert.equal(atProf.tier, 'cannon');
  assert.equal(atProf.shockRing, true);

  bank.spawnMuzzleFlash(0, 4.4, 0, 3.8, 95, { yaw: 0, caliberMm: 100, weaponKind: 'at_gun_100mm' });
  assert.equal(bank._rings.count, 1, '100mm AT gun should emit low-altitude ground-dust shockwave ring');
  assert.equal(bank._rings.aParams[2], 3, 'muzzle blast ring should use mode 3');
  assert.ok(Math.abs(bank._rings.aPosScale[1] - 3.14) < 0.05, 'shockwave ring should hug terrain right below muzzle brake');
  // 1 main muzzle plume + 2 lingering barrel smoke curls + 5 directional blast-kick dust plumes = 8 plumes
  assert.ok(bank._plumes.count >= 8, `expected >= 8 plumes (barrel curls + directional blast kick), got ${bank._plumes.count}`);

  // Verify thermal spark cooling curve (white-hot -> bright amber -> deep crimson ember)
  bank.clear();
  bank.spawnImpactBurst(0, 4.0, 0, 3, 125, 0, 0, 1); // armor hit
  assert.ok(bank._sparks.count >= 22, 'armor impact should emit rich directional spark shower');
  bank.update(0.01, 0.01, cam, 1920, 1080);
  const earlyR = bank._sparks.aColor[0], earlyG = bank._sparks.aColor[1], earlyB = bank._sparks.aColor[2];
  assert.ok(earlyB > 1.2 && earlyG > 2.5, `early sparks should be white-hot, got (${earlyR},${earlyG},${earlyB})`);

  // Advance near end of first spark lifetime to verify cooling toward deep crimson
  const targetMax = bank._sparks.maxAge[0];
  bank.update(targetMax * 0.84, 0.5, cam, 1920, 1080);
  let foundCrimson = false;
  for (let i = 0; i < bank._sparks.count; i++) {
    if (bank._sparks.kind[i] !== 0) continue;
    const i4 = i * 4;
    if (bank._sparks.aColor[i4] > bank._sparks.aColor[i4 + 1] * 3.5 && bank._sparks.aColor[i4 + 2] < 0.2) {
      foundCrimson = true;
      break;
    }
  }
  assert.ok(foundCrimson, 'aging sparks must cool from white-hot through amber to deep crimson ember');

  bank.dispose();
});

test('Soft-particle shader safety, optional DepthTexture toggle, and shared FBM LUT disposal with BattlefieldAtmosphere', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const destructGroup = new THREE.Group();
  const scene = new THREE.Scene();

  const startRefs = getSharedFbmRefCount();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, { getSurfaceY: () => 1.0 });
  const atmo = new BattlefieldAtmosphere(vfxGroup, destructGroup, scene, { getSurfaceY: () => 1.0 });

  // Both subsystems automatically share the single 256x256 FBM DataTexture!
  assert.equal(bank.fbmTexture, atmo._fbmTexture, 'CombatVfxBank and BattlefieldAtmosphere must share 1 FBM LUT');
  assert.equal(getSharedFbmRefCount(), startRefs + 2);
  assert.ok(typeof FBM_GLSL === 'string' && FBM_GLSL.includes('float fbm('), 'FBM_GLSL export preserved for terrain/water');

  // BattlefieldAtmosphere wreck smoke & scorches use 2-tap uFbmTex instead of 8-octave runtime fbm()
  const atmoSmokeMat = atmo.smoke.mesh.material;
  assert.equal(atmoSmokeMat.uniforms.uFbmTex.value, bank.fbmTexture);
  assert.ok(!atmoSmokeMat.fragmentShader.includes('fbm('), 'wreck smoke shader must not invoke runtime 8-octave fbm()');
  assert.ok(atmoSmokeMat.fragmentShader.includes('texture2D(uFbmTex'), 'wreck smoke shader must sample uFbmTex');
  assert.ok(atmoSmokeMat.fragmentShader.includes('groundFeather'), 'wreck smoke shader must apply ground-height feathering');

  // Verify every CombatVfxBank ShaderMaterial compiles structurally cleanly with non-null textures
  for (const mat of bank._mats) {
    assert.ok(mat.vertexShader.includes('void main()'), 'vertexShader missing main()');
    assert.ok(mat.fragmentShader.includes('void main()'), 'fragmentShader missing main()');
    for (const [uname, u] of Object.entries(mat.uniforms || {})) {
      assert.notEqual(u.value, null, `uniform ${uname} must never be null (prevents WebGL2 unbound sampler warning)`);
    }
  }

  // Verify optional DepthTexture hook toggles cleanly without nulling sampler
  const fakeDepth = new THREE.DepthTexture(64, 64);
  bank.setSceneDepthTexture(fakeDepth, 0.5, 1500, 1920, 1080);
  assert.equal(bank._tacticalSmokes.mat.uniforms.uUseSceneDepth.value, 1.0);
  assert.equal(bank._tacticalSmokes.mat.uniforms.uSceneDepth.value, fakeDepth);
  bank.setSceneDepthTexture(null);
  assert.equal(bank._tacticalSmokes.mat.uniforms.uUseSceneDepth.value, 0.0);
  assert.equal(bank._tacticalSmokes.mat.uniforms.uSceneDepth.value, bank.fbmTexture);
  fakeDepth.dispose();

  // Verify ref-counted shared FBM LUT disposal: disposing atmo keeps LUT live for bank; disposing both frees it
  let texDisposed = 0;
  bank.fbmTexture.addEventListener('dispose', () => texDisposed++);
  atmo.dispose();
  assert.equal(texDisposed, 0, 'shared FBM LUT must remain alive while CombatVfxBank still holds a ref');
  assert.equal(getSharedFbmRefCount(), startRefs + 1);
  bank.dispose();
  assert.equal(getSharedFbmRefCount(), startRefs);
  if (startRefs === 0) {
    assert.equal(texDisposed, 1, 'shared FBM LUT must dispose exactly once when last consumer disposes');
  }
});

test('White-flash guard: combined muzzle light energy cap, inverse-square decay, crowd flash damping & HDR soft-knee ceilings', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const scene = new THREE.Scene();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, { getSurfaceY: () => 1.0 });

  for (const slot of bank.muzzleLights) {
    assert.equal(slot.light.decay, 2.0, 'muzzle PointLights must use physical inverse-square decay=2.0');
  }

  // Trigger 12 simultaneous heavy cannon muzzle flashes & 10 clustered HE explosions
  for (let i = 0; i < 12; i++) {
    bank.spawnMuzzleFlash(i * 3, 2.5, 0, 4.2, 140, { yaw: 0.2, caliberMm: 125, weaponKind: 'cannon_125mm' });
  }
  let totalLight = 0;
  for (const slot of bank.muzzleLights) totalLight += slot.light.intensity;
  assert.ok(totalLight <= 62.01, `combined muzzle PointLight energy must stay <= 62, got ${totalLight}`);

  for (let i = 0; i < 10; i++) {
    bank.spawnExplosion(i * 4 - 20, 0, 1.8, {});
  }
  // Later overlapping flashes must be crowd-damped below initial flash opacity
  const firstFlashOp = bank._flashes.aColor[3];
  const lastFlashOp = bank._flashes.aColor[(bank._flashes.count - 1) * 4 + 3];
  assert.ok(lastFlashOp < firstFlashOp * 0.7, `overlapping explosion flashes should dampen (${lastFlashOp} vs ${firstFlashOp})`);

  // Verify additive shaders apply soft-knee HDR clamping (prevents HalfFloatType bloom washout)
  assert.ok(bank._tracers.mesh.material.fragmentShader.includes('softHdr('), 'tracer shader must soft-cap HDR peak');
  assert.ok(bank._muzzles.mesh.material.fragmentShader.includes('softHdr('), 'muzzle shader must soft-cap HDR peak');
  assert.ok(bank._flashes.mesh.material.fragmentShader.includes('softHdr('), 'flash shader must soft-cap HDR peak');
  assert.ok(bank._sparks.mesh.material.fragmentShader.includes('2.65'), 'spark shader must clamp HDR peak');

  bank.dispose();
});

test('Recon-fire white-flash regression: all CombatVfxBank shaders include tone-mapping/colorspace chunks without early returns and guard NaN/pow(0)/near-camera blowup', () => {
  const vfxGroup = new THREE.Group();
  const smokeGroup = new THREE.Group();
  const scene = new THREE.Scene();
  const bank = new CombatVfxBank(vfxGroup, smokeGroup, scene, { getSurfaceY: () => 1.0 });

  for (const mat of bank._mats) {
    const fs = mat.fragmentShader;
    assert.ok(fs.includes('#include <tonemapping_fragment>'), 'every VFX fragment shader must include <tonemapping_fragment>');
    assert.ok(fs.includes('#include <colorspace_fragment>'), 'every VFX fragment shader must include <colorspace_fragment>');
    const mainBody = fs.slice(fs.indexOf('void main()'));
    assert.ok(!/\breturn\s*;/.test(mainBody), 'VFX fragment shader must not early-return before <tonemapping_fragment>/<colorspace_fragment>');
    assert.ok(!/pow\(\s*max\(\s*0\.0\s*,/.test(fs), 'VFX fragment shader must not pass 0.0 base to pow()');
    assert.ok(!/pow\(\s*1\.0\s*-\s*smoothstep/.test(fs), 'VFX fragment shader must clamp pow() base away from 0.0');
  }

  // Verify TRACER_VERT caps world-space halfWidth so near-camera tracers never blow up into screen-filling cones
  const tracerVs = bank._tracers.mesh.material.vertexShader;
  assert.ok(tracerVs.includes('maxHalfWidth'), 'TRACER_VERT must enforce a world-space halfWidth ceiling');

  // Verify CASING_FRAG guards half-vector length (L == -V) and pow() bases
  const casingFs = bank._casings.mesh.material.fragmentShader;
  assert.ok(casingFs.includes('hLen > 0.0001'), 'CASING_FRAG must guard normalize(L + V) against zero-length NaN');

  bank.dispose();

  // Verify BattleRenderer high-pass filter sanitizes NaN/Inf BEFORE luminance() and smoothstep()
  const fsMod = require('node:fs');
  const pathMod = require('node:path');
  const brSrc = fsMod.readFileSync(pathMod.join(__dirname, 'battleRenderer.js'), 'utf8');
  assert.ok(
    brSrc.includes('texel.r >= 0.0 && texel.r <= 65504.0'),
    'UnrealBloomPass materialHighPassFilter must sanitize NaN/Inf/negative texels before luminance()'
  );
  assert.ok(
    brSrc.includes('if (this.bloomPass) this.bloomPass.enabled = Boolean(needsBloom);'),
    'PBR battle loop must keep composer unified and toggle bloomPass.enabled instead of switching pipelines mid-burst'
  );
});

test('armor deflection uses world height and normal yaw and never emits a ground strike', t => {
  const { BattleRenderer } = require('./battleRenderer.js');
  const bank = new CombatVfxBank(new THREE.Group(),new THREE.Group(),new THREE.Scene(),{
    getSurfaceY:()=>22, getTerrainKind:()=> 'field', isWaterSafe:()=>false
  });
  t.after(()=>bank.dispose());
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    _consumedEvents:new WeakSet(), _combatVfx:bank, _simCraterRecords:new Map(),
    _triggerBlastLight(){}, _atmosphere:{recordImpact(x,z,scale,opts){
      assert.equal(opts.shell,true,'secondary AP flash must skip scorch and ground debris');
    }}
  });
  const hit={type:'RICOCHET',x:12,z:17,y:23.5,normalYaw:0,yaw:Math.PI,source:'autocannon'};
  renderer.consumeEvents([hit,hit]);
  assert.equal(bank._flashes.count,1);
  assert.equal(bank._flashes.aPosSize[1],23.5);
  assert.equal(bank._tracers.sy[0],23.5);
  assert.equal(bank._tracers.caliber[0],30);
  assert.ok(bank._tracers.ez[0]>hit.z,'deflection must leave the struck face');
  for(let i=0; i<bank._sparks.count; i++) {
    assert.equal(bank._sparks.aPos[i*3+1],23.5);
    if (i<26) assert.ok(bank._sparks.aVel[i*3+2]>0);
  }
  bank._stepTracers(1,()=>assert.fail('deflection reported a ground strike'));
  assert.equal(bank._tracers.count,0);
  assert.equal(bank._flashes.count,1);
  renderer.consumeEvents([{type:'EXPLOSION',kind:'tank_ap',x:12,z:17,y:23.5,radius:3}]);
  assert.equal(renderer._simCraterRecords.size,0);
});

test('fallback ricochet spray follows the plate normal at the event height', t => {
  const { BattleRenderer } = require('./battleRenderer.js');
  const spark=new THREE.BoxGeometry();
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    _consumedEvents:new WeakSet(), _tmpA:new THREE.Vector3(), _vfxGeos:{spark},
    vfxGroup:new THREE.Group(), vfxItems:[], _enforceVfxBudget(){}, _spawnContrailPuff(){}
  });
  t.after(()=>{spark.dispose(); for (const item of renderer.vfxItems) item.mat.dispose();});
  renderer.consumeEvents([{type:'RICOCHET',x:4,z:11,y:0,normalYaw:Math.PI/2}]);
  assert.equal(renderer.vfxItems.length,26);
  for (const item of renderer.vfxItems) {
    assert.equal(item.mesh.position.y,0);
    assert.ok(item.vel.x>0);
  }
});
