'use strict';

const { test, before } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {
  createSeamlessFbmTexture,
  createHeightGrid,
  classifyWeaponProfile,
  CombatVfxBank
} = require('./combatVfx.js');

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

test('CombatVfxBank renders full explosion, ricochet, multi-caliber tracers & 3 tactical smokes within <= 9 instanced draw calls and zero child mesh churn', () => {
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
  assert.ok(midStats.activeDrawCalls <= 9, `expected <= 9 combat VFX draw calls, got ${midStats.activeDrawCalls}`);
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
