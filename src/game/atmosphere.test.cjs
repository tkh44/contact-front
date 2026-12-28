const { test, before } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {
  BattlefieldAtmosphere,
  WRECK_STAGES,
  WRECK_BLOOM_HEAT_THRESHOLD,
  EMBER_BLOOM_GLOW_THRESHOLD,
  getWreckThermalState,
  getWind
} = require('./battlefieldAtmosphere.js');
const { RadioChatter, RADIO_CATEGORIES, subscribeRadioChatter, drawRadioChatterTicker } = require('./radioChatter.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { SKELETAL_CLIP_NAMES, extractSoldierRigTemplate, disposeRoleKitCache } = require('./soldierRig.js');

let THREE;
before(async () => { THREE = await import('three'); });
const origin = { x: 0, y: 0, z: 0 };

function field(t) {
  const scene = new THREE.Scene(), air = new THREE.Group(), ground = new THREE.Group();
  const a = new BattlefieldAtmosphere(air, ground, scene, { getSurfaceY: (x, z) => 2 + x * .01 + z * .02 });
  t.after(() => a.dispose());
  return { a, air, ground, scene };
}

test('wreck heat and opacity decay continuously across both transitions and persist past seven minutes', t => {
  let last = getWreckThermalState(0);
  assert.equal(last.emberHeat, .95);
  for (let tick = 0; tick <= 7200; tick++) {
    const age = tick / 10;
    const sample = getWreckThermalState(age);
    assert.equal(sample.stage, age < 35 ? WRECK_STAGES.FIRE : age < 165 ? WRECK_STAGES.SMOKE : WRECK_STAGES.HAZE);
    for (const key of ['emberHeat', 'opacity']) {
      assert.ok(Number.isFinite(sample[key]) && sample[key] >= 0);
      assert.ok(last[key] >= sample[key] && last[key] - sample[key] < .003);
    }
    last = sample;
  }
  assert.ok(Math.abs(getWreckThermalState(35).emberHeat - .55) < .001);
  assert.ok(Math.abs(getWreckThermalState(165).emberHeat - .08) < .001);
  assert.ok(Math.abs(getWreckThermalState(420).opacity - .16) < .01);
  assert.ok(last.opacity > 0 && last.emberHeat < .001);
  const { a } = field(t);
  const w = a.registerWreck('tank', origin, { isHeavy: true });
  assert.equal(a.registerWreck('tank', { x: 77, z: 11 }), w);
  assert.equal(w.intensity, 1.15);
  assert.equal(a.scorches.count, 1);
  for (let i = 1; i <= 500; i++) {
    a.update(1, origin);
    assert.equal(w.stage, getWreckThermalState(i).stage);
    assert.ok(a.getStats().smoke > 0);
  }
  assert.equal(a.getStats().lights, 0);
  assert.equal(a.getStats().embers, 0);
  assert.equal(a.getNearestBurningWreck(0, 0), null);
});

test('wind is coherent, drifts plumes, and impacts have finite lifetimes above persistent scars', t => {
  const { a } = field(t);
  const wind = getWind(4);
  assert.deepEqual(a.getWind(4), wind);
  assert.ok(Math.abs(wind.speed - Math.hypot(wind.x, wind.z)) < 1e-10);
  assert.ok(Math.abs(getWind(4.01).x - wind.x) < .01);
  assert.notDeepEqual(getWind(30), wind);
  a.recordImpact(2, 3, 1);
  a.recordImpact(0, 0, .8, { isEra: true, y: 4 });
  a.recordImpact(4, 6, 1.65, { isBuildingCollapse: true });
  a.update(.1, origin);
  const p = a.smoke.slots[0];
  const { x, y } = p;
  for (let i = 0; i < 50; i++) a.update(.1, origin);
  assert.ok(p.x > x && p.y > y);
  assert.ok(a.scorches.count >= 2);
  assert.ok(Math.abs(a.scorches.instanceMatrix.array[13] - 2.145) < .001);
  a.update(25, origin);
  assert.equal(a.smoke.mesh.count, 0);
  assert.ok(a.masonry.count && a.timber.count && a.scorches.count);
});

test('600 impacts and mass cook-offs saturate fixed GPU buffers without adding scene objects', t => {
  const { a, scene, air, ground } = field(t);
  const meshes = [...air.children, ...ground.children];
  const arrays = meshes.map(m => m.instanceMatrix.array);
  const slots = new Set([...a.smoke.slots, ...a.embers.slots]);
  assert.equal(slots.size, 460);
  for (let i = 0; i < 200; i++) a.registerWreck(i, { x: i, z: 0 });
  for (let i = 0; i < 600; i++) {
    a.recordImpact(i, 2, 1.4, { isEra: i % 5 === 0, isBuildingCollapse: i % 7 === 0 });
    a.update(1 / 60, origin);
    for (const m of meshes) assert.ok(m.count <= m.instanceMatrix.count);
  }
  assert.deepEqual(meshes.map(m => m.count), [280, 180, 96, 260, 140]);
  assert.equal(air.children.length, 2);
  assert.equal(ground.children.length, 3);
  assert.equal(scene.children.length, 3);
  for (const [i, m] of meshes.entries()) {
    assert.equal(m.instanceMatrix.array, arrays[i]);
    assert.ok(arrays[i].every(Number.isFinite));
  }
  for (const p of [...a.smoke.slots, ...a.embers.slots]) assert.ok(slots.has(p));
  for (const key of ['aParams', 'aColor']) {
    const attr = a.smoke.mesh.geometry.getAttribute(key);
    assert.ok(attr.isInstancedBufferAttribute && attr.itemSize === 4 && attr.count === 280);
    assert.ok(attr.array.every(Number.isFinite));
  }
});

test('three fixed warm lights follow the closest hot sources and respect focus range', t => {
  const { a, scene } = field(t);
  for (let i = 0; i < 10; i++) a.registerWreck(i, { x: 20 * i, z: 0 });
  a.update(.1, origin);
  assert.deepEqual(scene.children.map(l => l.position.x), [0, 20, 40]);
  for (const l of scene.children) {
    assert.ok(l.isPointLight && l.intensity > 0);
    assert.equal(l.color.getHex(), 0xff6b1c);
    assert.equal(l.distance, 34);
    assert.equal(l.decay, 1.55);
  }
  a.update(.1, { x: 180, z: 0 });
  assert.deepEqual(scene.children.map(l => l.position.x), [180, 160, 140]);
  a.registerWreck('heavy', { x: 181, z: 0 }, { isHeavy: true });
  a.update(.1, { x: 180, z: 0 });
  assert.equal(scene.children[0].position.x, 181);
  assert.equal(a.getNearestBurningWreck(178, 0).id, 9);
  assert.equal(a.getNearestBurningWreck(178, 0, 1), null);
  a.update(.1, { x: 400, z: 0 });
  assert.equal(a.getStats().lights, 0);
});

test('tactical pause freezes particles, GPU attributes, wrecks, wind, timers and flicker even when panning', t => {
  const { a, air } = field(t);
  a.registerWreck('w', origin);
  a.registerRuinedBuilding('b', origin, 10, 10);
  for (let i = 0; i < 30; i++) a.update(.05, origin);
  const snapshot = () => structuredClone({
    stats: a.getStats(), wrecks: a.wrecks, ruins: a.ruins, wind: a.wind,
    smoke: a.smoke.slots, embers: a.embers.slots,
    lights: a.lights.map(l => [l.intensity, l.position.toArray()]),
    buffers: air.children.map(m => [m.instanceMatrix.array, m.instanceMatrix.version, m.instanceColor?.array]),
    params: a.smoke.mesh.geometry.attributes.aParams.array
  });
  const frozen = snapshot();
  assert.ok(frozen.stats.embers && frozen.stats.smoke && frozen.stats.lights);
  for (const dt of [0, -1, undefined, NaN]) a.update(dt, { x: 500, z: 320 });
  assert.deepEqual(snapshot(), frozen);
  a.update(.1, origin);
  assert.notEqual(a.lights[0].intensity, frozen.lights[0][0]);
});

test('ruins register once, retain debris, and keep emitting wisps after the sparks burn out', t => {
  const { a } = field(t);
  a.registerRuinedBuilding('farm', origin, 12, 8);
  const initial = a.getStats();
  assert.ok(initial.masonry && initial.timber && initial.scorches);
  a.registerRuinedBuilding('farm', origin, 12, 8);
  assert.deepEqual(a.getStats(), initial);
  a.update(.1, origin);
  assert.ok(a.embers.mesh.count > 0);
  for (let i = 0; i < 240; i++) a.update(.5, origin);
  assert.equal(a.embers.mesh.count, 0);
  assert.ok(a.smoke.mesh.count > 0);
  assert.equal(a.masonry.count, initial.masonry);
  assert.equal(a.timber.count, initial.timber);
});

test('collapse event and ruin snapshot share one foundation in either order', t => {
  const { a } = field(t);
  for (const eventFirst of [true, false]) {
    a.clear();
    const collapse = () => a.recordBuildingCollapse(0, 0, 14, 8);
    const register = () => a.registerRuinedBuilding('house', origin, 14, 8);
    if (eventFirst) collapse();
    else register();
    const initial = a.getStats();
    assert.ok(initial.scorches && initial.timber && initial.masonry);
    if (eventFirst) register();
    else collapse();
    assert.deepEqual(a.getStats(), { ...initial, ruins: 1, smoke: 12 });
    a.update(180, origin);
    assert.equal(a.smoke.mesh.count, 1);
  }
});

test('clear reuses empty pools on rematch, disposal releases every mesh, material, geometry and light', () => {
  const air = new THREE.Group(), ground = new THREE.Group(), scene = new THREE.Scene();
  const a = new BattlefieldAtmosphere(air, ground, scene);
  a.registerWreck('1', origin);
  a.registerRuinedBuilding('1', origin);
  a.recordImpact(10, 20);
  a.update(.1, origin);
  a.clear();
  assert.ok(Object.values(a.getStats()).every(v => v === 0));
  const meshes = [...air.children, ...ground.children];
  assert.ok(meshes.every(m => !m.count));
  assert.ok(scene.children.every(l => !l.intensity));
  a.registerWreck('1', origin);
  a.update(.1, origin);
  assert.equal(a.scorches.count, 1);
  let released = 0;
  for (const m of meshes) for (const obj of [m, m.geometry, m.material]) {
    obj.addEventListener('dispose', () => released++);
  }
  a.dispose();
  assert.equal(released, 15);
  assert.equal(air.children.length + ground.children.length + scene.children.length, 0);
});

test('scorch decals align to sloped terrain normals and hasActiveFire tracks fire lifecycle', () => {
  const air = new THREE.Group(), ground = new THREE.Group(), scene = new THREE.Scene();
  const a = new BattlefieldAtmosphere(air, ground, scene, { getSurfaceY: (x, z) => x * 0.4 - z * 0.2 });
  assert.equal(a.hasActiveFire(), false);
  a.registerWreck('hill_tank', { x: 10, z: 10 }, { isHeavy: true });
  assert.equal(a.hasActiveFire(), true);
  const m = new THREE.Matrix4();
  a.scorches.getMatrixAt(0, m);
  const up = new THREE.Vector3(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(m)).normalize();
  const expected = new THREE.Vector3(-0.4, 1, 0.2).normalize();
  assert.ok(up.dot(expected) > 0.999, `scorch normal should match terrain slope, dot=${up.dot(expected)}`);
  a.update(180, { x: 10, z: 10 });
  a.update(10, { x: 10, z: 10 });
  assert.equal(a.hasActiveFire(), false);
  a.clear();
  assert.equal(a.hasActiveFire(), false);
  a.dispose();
});

test('hasActiveBloom gates UnrealBloomPass strictly on super-threshold flames and bright embers', t => {
  const { a } = field(t);
  assert.equal(a.hasActiveBloom(), false);

  // Ruined buildings emit only low-glow sparks (heat <= 0.54) and never lock bloom on.
  a.registerRuinedBuilding('farm', origin, 10, 10);
  a.update(0.5, origin);
  assert.ok(a.embers.count > 0, 'ruin should spawn dim embers');
  assert.equal(a.hasActiveBloom(), false, 'sub-threshold ruin embers must not request bloom');
  assert.equal(a.hasActiveFire(), false);

  // Heavy wreck requests bloom while hot in FIRE stage, then shuts off cleanly before SMOKE.
  a.clear();
  const heavy = a.registerWreck('heavy_tank', origin, { isHeavy: true });
  assert.equal(a.hasActiveBloom(), true);
  for (let i = 0; i < 10; i++) a.update(1, origin); // t=10s: heat ~0.96 > 0.70
  assert.equal(heavy.stage, WRECK_STAGES.FIRE);
  assert.equal(a.hasActiveBloom(), true);
  // Advance into SMOKE stage (t=40s) with active low-glow embers still spawning
  for (let i = 0; i < 30; i++) a.update(1, origin);
  assert.equal(heavy.stage, WRECK_STAGES.SMOKE);
  assert.ok(a.embers.count > 0, 'SMOKE stage still emits dim sparks');
  assert.ok(heavy.emberHeat * heavy.intensity <= WRECK_BLOOM_HEAT_THRESHOLD);
  assert.equal(a.hasActiveBloom(), false, 'SMOKE stage wreck & dim embers must not lock 15-pass bloom on');
  // Remains false across the rest of the 118s legacy lock window (t=40..130s)
  for (let i = 0; i < 90; i++) {
    a.update(1, origin);
    assert.equal(a.hasActiveBloom(), false, `bloom must remain off at t=${41 + i}s`);
  }

  // Standard wreck also turns off cleanly well before SMOKE stage (intensity=0.9 -> cutoff ~15.1s).
  a.clear();
  const light = a.registerWreck('ifv', origin, { isHeavy: false });
  assert.equal(a.hasActiveBloom(), true);
  for (let i = 0; i < 20; i++) a.update(1, origin);
  assert.equal(light.stage, WRECK_STAGES.FIRE);
  assert.equal(a.hasActiveBloom(), false, 'standard wreck cooled below bloom threshold must release bloom');

  // Hull-hit sparks (heat=2.4) trigger bloom briefly, then release once glow drops below threshold.
  a.clear();
  a.recordHullHit(0, 0, 0, true);
  assert.equal(a.hasActiveBloom(), true, 'fresh hull-hit sparks (heat=2.4) must trigger bloom');
  // Force a deterministic spark life to verify exact threshold handoff before expiry
  a.embers.count = 1;
  const spark = a.embers.slots[0];
  spark.born = a.simTime;
  spark.life = 1.0;
  spark.heat = 2.4;
  a.update(0.5, origin); // glow = 1.2 > 0.78
  assert.equal(a.hasActiveBloom(), true);
  a.update(0.25, origin); // age = 0.75 -> glow = 0.6 <= 0.78 (still alive!)
  assert.equal(a.embers.count, 1);
  assert.ok(spark.heat * (1 - spark.age / spark.life) <= EMBER_BLOOM_GLOW_THRESHOLD);
  assert.equal(a.hasActiveBloom(), false, 'dimming spark below EMBER_BLOOM_GLOW_THRESHOLD must release bloom before expiry');
});

const side = 'orelia';
const friend = (id = 'orelia_2') => ({ id, faction: side, x: 0, z: 0, alive: true, ammo: 100, maxAmmo: 100 });
const enemy = (id = 'severia_1') => ({ ...friend(id), faction: 'severia', x: 80, spottedByOrelia: false });
const battle = (...units) => ({ phase: 'battle', playerFaction: side, units });
const local = () => new RadioChatter({ emitGlobal: false });
const last = radio => radio.getActiveEntries().at(-1);

test('contacts follow player visibility, report each type once and never report embarked infantry', () => {
  const r = local(), tank = { ...enemy(), modelKey: 'tank' }, squad = enemy('severia_2');
  const state = battle(tank, squad);
  r.update(state);
  assert.equal(last(r), undefined);
  tank.spottedByOrelia = squad.spottedByOrelia = true;
  squad.carrierId = tank.id;
  r.update(state);
  assert.equal(last(r).category, RADIO_CATEGORIES.FIRST_CONTACT_ARMOR);
  r.advance(5);
  r.update(state);
  assert.equal(last(r).id, 1);
  squad.carrierId = null;
  r.update(state);
  assert.equal(last(r).category, 'FIRST_CONTACT_INFANTRY');
  r.advance(24);
  tank.spottedByOrelia = false;
  r.update(state);
  tank.spottedByOrelia = true;
  r.update(state);
  assert.equal(last(r), undefined);
  r.reset();
  r.update(battle({ ...friend(), spottedBySeveria: true }), 'severia');
  assert.equal(last(r).category, 'FIRST_CONTACT_INFANTRY');
});

test('friendly transitions use snapshots of mutable units, including all bounding and micro-cover cues', () => {
  for (const [change, category] of [
    [{ bounding: true }, 'BOUNDING_COVER'], [{ tacticalState: 'bounding' }, 'BOUNDING_COVER'],
    [{ boundState: { active: true } }, 'BOUNDING_COVER'],
    [{ soldiers: [{ alive: true, inMicroCover: true }] }, 'BOUNDING_COVER'],
    [{ inMicroCover: true }, 'BOUNDING_COVER'], [{ microCoverActive: true }, 'BOUNDING_COVER'],
    [{ speed: 2, coverQuality: 'high' }, 'BOUNDING_COVER'],
    [{ garrisonBuildingId: 'farm' }, 'ENTER_BUILDING'],
    [{ moraleState: 'Pinned' }, 'PINNED_SMOKE'], [{ moraleState: 'Panicked' }, 'PINNED_SMOKE'],
    [{ ammo: 19 }, 'LOW_AMMO']
  ]) {
    const u = friend(), state = battle(u), r = local();
    r.update(state);
    Object.assign(u, change);
    r.update(state);
    assert.equal(last(r).category, category);
    assert.equal(last(r).callsign, 'ALPHA-2');
    if (category === 'PINNED_SMOKE') {
      assert.equal(last(r).urgency, 'urgent');
      assert.equal(last(r).tone, 'danger');
      assert.match(last(r).text, /smoke/i);
    }
    r.advance(25);
    r.update(state);
    assert.equal(last(r), undefined);
  }
});

test('ammo thresholds distinguish small changes, low ammunition and significant resupply', () => {
  const u = friend(), state = battle(u), r = local();
  r.update(state);
  u.ammo = 20;
  r.update(state);
  assert.equal(last(r), undefined);
  u.ammo = 19;
  r.update(state);
  assert.equal(last(r).category, 'LOW_AMMO');
  r.advance(16);
  u.ammo += 14;
  r.update(state);
  assert.equal(last(r), undefined);
  u.ammo += 15;
  r.update(state);
  assert.equal(last(r).category, 'AMMO_RESUPPLY');
  assert.equal(last(r).tone, 'good');
});

test('vehicle deaths distinguish enemy kills, friendly losses, unseen armor and delivered convoys', () => {
  for (const own of [true, false]) {
    const u = { ...(own ? friend() : enemy()), isVehicle: true, spottedByOrelia: true };
    const state = battle(u), r = local();
    r.update(state);
    r.advance(16);
    if (own) u.alive = false;
    else u.destroyed = true;
    r.update(state);
    assert.equal(last(r).category, own ? 'VEHICLE_LOST_FRIENDLY' : 'VEHICLE_DESTROYED_ENEMY');
    assert.equal(last(r).tone, own ? 'danger' : 'good');
    r.advance(25);
    r.update(state);
    assert.equal(last(r), undefined);
  }
  const truck = { ...friend(), isConvoy: true, isVehicle: true }, hidden = { ...enemy(), isVehicle: true };
  const state = battle(truck, hidden), r = local();
  r.update(state);
  truck.convoyStatus = 'delivered';
  hidden.alive = truck.alive = false;
  r.update(state);
  assert.equal(last(r), undefined);
});

test('smoke requires a nearby spotted opponent, and only a coordinated visible advance signals counterattack', () => {
  const u = enemy(), r = local(), state = battle(friend(), u);
  const pop = { type: 'SMOKE_POP', x: 83, z: 3 };
  r.consumeEvents([pop], state);
  u.spottedByOrelia = true;
  r.consumeEvents([{ ...pop, faction: side }, { ...pop, x: 300 }], state);
  assert.equal(last(r), undefined);
  r.consumeEvents([pop], state);
  assert.equal(last(r).category, 'ENEMY_WITHDRAW_SMOKE');
  r.reset();
  const other = { ...u, id: 'severia_2' };
  state.units.push(other);
  r.update(state);
  r.advance(5);
  u.x -= 5;
  r.update(state);
  assert.equal(last(r).id, 1);
  other.x -= 5;
  u.x -= 5;
  r.update(state);
  assert.equal(last(r).category, 'COUNTERATTACK');
  assert.equal(last(r).urgency, 'urgent');
});

test('all event aliases dispatch only during battle, with urgent calls taking precedence', () => {
  const r = local();
  for (const [category, types] of [
    ['ENEMY_WITHDRAW_SMOKE', ['ENEMY_WITHDRAW', 'AI_WITHDRAW', 'SQUAD_WITHDRAW', 'RETREAT']],
    ['COUNTERATTACK', ['COUNTERATTACK', 'AI_COUNTERATTACK', 'AI_FLANK_SHIFT', 'RESERVE_REPORTED']],
    ['AMMO_RESUPPLY', ['AMMO_RESUPPLY']], ['INCOMING_BARRAGE', ['OFFMAP_INCOMING']]
  ]) {
    for (const type of types) {
      r.reset();
      for (const phase of ['deploy', 'preview', 'ended']) {
        const state = { ...battle({ ...enemy(), spottedByOrelia: true }), phase };
        r.update(state);
        r.consumeEvents([{ type }], state);
        assert.equal(last(r), undefined);
      }
      r.consumeEvents([{ type }], battle());
      assert.equal(last(r).category, category);
    }
  }
  r.reset();
  r.consumeEvents([{ type: 'RETREAT' }, { type: 'OFFMAP_INCOMING' }], battle());
  assert.equal(last(r).category, 'INCOMING_BARRAGE');
  assert.equal(last(r).urgency, 'urgent');
});

test('live simulation tactics respect spotting, faction, and proximity to incoming HE', () => {
  const u = friend(), foe = enemy(), state = battle(u, foe), r = local();
  for (const type of ['AI_SMOKE_WITHDRAW', 'FLANK_SHIFT', 'AI_REGROUP_COUNTERATTACK']) {
    const event = { type, faction: foe.faction, unitId: foe.id, unitIds: [foe.id] };
    r.reset();
    foe.spottedByOrelia = false;
    r.consumeEvents([event], state);
    assert.equal(last(r), undefined);
    foe.spottedByOrelia = true;
    r.consumeEvents([event], state);
    assert.equal(last(r).category, type === 'AI_SMOKE_WITHDRAW' ? 'ENEMY_WITHDRAW_SMOKE' : 'COUNTERATTACK');
  }
  r.reset();
  r.consumeEvents([{ type: 'SQUAD_BOUND_COVER', unitId: foe.id }], state);
  assert.equal(last(r), undefined);
  r.consumeEvents([{ type: 'SQUAD_BOUND_COVER', unitId: u.id }], state);
  assert.equal(last(r).category, 'BOUNDING_COVER');
  r.reset();
  r.consumeEvents([{ type: 'SQUAD_CONTACT', faction: foe.faction, unitId: foe.id, targetKind: 'armor' }], state);
  assert.equal(last(r), undefined);
  r.consumeEvents([{ type: 'SQUAD_CONTACT', faction: side, unitId: u.id, targetKind: 'armor' }], state);
  assert.equal(last(r).category, 'FIRST_CONTACT_ARMOR');
  r.advance(20);
  r.consumeEvents([{ type: 'SQUAD_CONTACT', faction: side, unitId: u.id, targetKind: 'infantry' }], state);
  assert.equal(last(r).category, 'FIRST_CONTACT_INFANTRY');
  r.advance(20);
  r.consumeEvents([{ type: 'SQUAD_ENTER_BUILDING', faction: side, unitId: u.id, buildingId: 'b1' }], state);
  assert.equal(last(r).category, 'ENTER_BUILDING');
  r.advance(25);
  r.consumeEvents([{ type: 'SQUAD_ENTER_BUILDING', faction: side, unitId: 'missing_9', unitName: 'BRAVO-3', buildingId: 'b2' }], state);
  assert.equal(last(r).category, 'ENTER_BUILDING');
  assert.equal(last(r).callsign, 'BRAVO-3');
  r.advance(25);
  r.consumeEvents([{ type: 'SQUAD_ENTER_BUILDING', faction: side, unitId: 'missing_4', buildingId: 'b3' }], state);
  assert.equal(last(r).category, 'ENTER_BUILDING');
  assert.equal(last(r).callsign, 'ALPHA-4');
  r.reset();
  const strike = { type: 'OFFMAP_CALLED', strikeKind: 'he', faction: foe.faction, x: 0, z: 0 };
  r.consumeEvents([{ ...strike, x: 200 }, { ...strike, strikeKind: 'smoke' }, { ...strike, faction: side }], state);
  assert.equal(last(r), undefined);
  r.consumeEvents([strike], state);
  assert.equal(last(r).category, 'INCOMING_BARRAGE');
});

test('normal, urgent, category and unit cooldowns are independent and allow exact boundaries', () => {
  const r = local(), state = battle(friend());
  const send = (type, unitId) => r.consumeEvents([{ type, unitId }], state);
  send('AMMO_RESUPPLY', 'orelia_2');
  r.advance(1.99);
  send('COUNTERATTACK');
  assert.equal(last(r).id, 1);
  r.advance(.01);
  send('COUNTERATTACK');
  assert.equal(last(r).id, 2);
  r.advance(4.49);
  send('RETREAT');
  assert.equal(last(r).id, 2);
  r.advance(.01);
  send('RETREAT');
  assert.equal(last(r).id, 3);
  r.advance(5);
  send('OFFMAP_INCOMING', 'orelia_2');
  assert.equal(last(r).id, 3);
  r.advance(4.5);
  send('OFFMAP_INCOMING', 'orelia_2');
  assert.equal(last(r).id, 4);
  r.advance(5);
  send('AMMO_RESUPPLY', 'orelia_3');
  assert.equal(last(r).id, 4);
  r.advance(1);
  send('AMMO_RESUPPLY', 'orelia_3');
  assert.equal(last(r).id, 5);
  r.reset();
  const vehicles = [friend('a'), friend('b'), friend('c')].map(u => ({ ...u, isVehicle: true }));
  r.update(battle(...vehicles));
  for (const [i, delay] of [0, 13, 1].entries()) {
    r.advance(delay);
    vehicles[i].hp = 0;
    r.update(battle(...vehicles));
    assert.equal(last(r)?.id, [1, undefined, 2][i]);
  }
});

test('radio freezes, expires at 5.8 simulation seconds, resets, and honors global opt-out and unsubscribe', t => {
  const r = new RadioChatter(), seen = [];
  const unsubscribe = subscribeRadioChatter(entry => seen.push(entry));
  t.after(unsubscribe);
  const events = [{ type: 'OFFMAP_INCOMING', x: 7, z: 22 }];
  local().consumeEvents(events, battle());
  assert.equal(seen.length, 0);
  r.consumeEvents(events, battle());
  assert.deepEqual(seen, [{
    id: 1, callsign: 'ACTUAL', text: 'Incoming artillery! Take cover!', category: 'INCOMING_BARRAGE',
    tone: 'danger', urgency: 'urgent', x: 7, z: 22, unitId: null, createdAt: 0
  }]);
  r.advance(5.7);
  const paused = structuredClone(last(r));
  r.advance(0);
  r.advance(-2);
  assert.deepEqual(last(r), paused);
  r.advance(.1);
  assert.equal(last(r), undefined);
  unsubscribe();
  r.update(battle(friend()));
  r.reset();
  assert.equal(r.simTime, 0);
  assert.equal(r.units.size + r.transmitters.size + r.categories.size + r.entries.length, 0);
  r.consumeEvents(events, battle());
  assert.equal(last(r).id, 1);
  assert.equal(seen.length, 1);
});

test('ticker avoids reserved rectangles and only paints the three newest calls', () => {
  const drawn = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, roundRect() {}, fill() {}, fillRect() {},
    measureText: s => ({ width: s.length * 7 }), fillText: (s, x, y) => drawn.push({ s, x, y })
  };
  const entries = Array.from({ length: 4 }, (_, i) => ({ callsign: 'ACTUAL', text: 'call ' + i, age: 3 - i }));
  drawRadioChatterTicker(ctx, entries, 1000, 700, [{ x: 0, y: 0, w: 500, h: 180 }]);
  assert.deepEqual(drawn.filter(d => d.s !== 'ACTUAL').map(d => d.s), ['call 1', 'call 2', 'call 3']);
  assert.ok(drawn.every(d => d.y > 180 && d.x < 670));
  drawRadioChatterTicker(ctx, entries, 1000, 700, [{ x: 0, y: 0, w: 1000, h: 700 }]);
  assert.equal(drawn.length, 6);
});

test('renderer forwards each event once, including a single collapse blast, and registers knocked-out armor', t => {
  const { a } = field(t);
  const radio = local(), explosions = [];
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _atmosphere: a, _radioChatter: radio, _latestState: battle(), playerFaction: side,
    _consumedEvents: new WeakSet(), spawnExplosion: (...args) => explosions.push(args)
  });
  const events = [{ type: 'OFFMAP_INCOMING' }, { type: 'BUILDING_RUBBLED', x: 2, y: 4, z: 8, width: 12, depth: 9 }];
  view.consumeEvents(events);
  assert.equal(last(radio).category, 'INCOMING_BARRAGE');
  radio.advance(30);
  view.consumeEvents(events);
  assert.equal(last(radio), undefined);
  assert.deepEqual(explosions, [[2, 8, 1.65, { y: 4, isBuildingCollapse: true, width: 12, depth: 9 }]]);
  view._convertVehicleToWreck({ id: 'tank', root: { position: origin }, bodyGroup: new THREE.Group(), variant: 'tank' });
  assert.equal(a.wrecks.get('tank').intensity, 1.15);
});

// A tiny glTF-equivalent scene exercises real SkeletonUtils clones, mixer
// bindings and socket transforms without a browser, GPU or external assets.
function soldierScene() {
  const scene = new THREE.Group(), root = new THREE.Group();
  root.name = 'rig_soldier';
  const bones = ['hips', 'spine', 'chest', 'head', 'weapon_mount'].map(name => {
    const bone = new THREE.Bone();
    bone.name = name;
    return bone;
  });
  const [hips, spine, chest, head, mount] = bones;
  hips.add(spine);
  spine.add(chest);
  chest.add(head, mount);
  mount.position.set(.15, .35, .4);
  const geometry = new THREE.BoxGeometry(.4, 1, .25);
  const count = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) weights[4 * i] = 1;
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  root.add(mesh, hips);
  scene.add(root);
  scene.updateMatrixWorld();
  mesh.bind(new THREE.Skeleton(bones));
  const animations = SKELETAL_CLIP_NAMES.map(name => {
    const height = name.startsWith('crouch') ? .6 : name === 'crawl' ? .2 : 1;
    return new THREE.AnimationClip(name, .5, [
      new THREE.NumberKeyframeTrack('hips.position[y]', [0, .5], [height, name === 'death' ? 0 : height + .1])
    ]);
  });
  return { scene, animations };
}

function squadView(t, gltf = soldierScene()) {
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _soldierRigTemplates: new Map([[side, extractSoldierRigTemplate(gltf, side)]]),
    _soldierTemplates: new Map(),
    _unitRecords: new Map(), _buildingRecords: new Map(), _consumedEvents: new WeakSet(),
    unitsGroup: new THREE.Group(), selectedUnitIds: new Set(), playerFaction: side, timeScale: 1
  });
  const u = {
    ...friend(), x: 20, z: 60, modelKey: 'infantry', pose: 'standing', speed: 0, waypoints: [],
    soldiers: ['leader', 'mg', 'rifle', 'engineer'].map((role, i) => ({
      role, alive: true, coverOffsetX: i * 2, coverOffsetZ: 1
    }))
  };
  t.after(() => {
    view._syncUnits(battle());
    disposeRoleKitCache();
  });
  return { view, u };
}

test('late rig loading upgrades a paused officer squad and retains the field drone', async t => {
  const gltf = soldierScene();
  const drone = new THREE.Group();
  drone.name = 'drone';
  gltf.scene.add(drone);
  const { view, u } = squadView(t, gltf);
  view._soldierRigTemplates.clear();
  view._soldierTemplates.clear();
  view.timeScale = 0;
  const load = Promise.resolve(gltf);
  view._loadGltf = url => {
    assert.equal(url, './assets/models/field_orelia.glb');
    return load;
  };
  u.modelKey = 'officer_drone';
  u.pose = 'crouched';
  delete u.soldiers[0].role;
  view._syncUnits(battle(u));
  const rec = view._unitRecords.get(u.id);
  assert.equal(rec.useSkeletalRig, false);
  await load;
  assert.equal(view._soldierTemplates.has(side + '_rig_soldier'), false);
  assert.equal(view._soldierTemplates.get(side + '_drone'), drone);
  assert.equal(rec.droneObj.name, 'drone');
  assert.equal(rec.droneObj.parent, rec.bodyGroup);
  const officer = rec.soldierRigs[0];
  assert.equal(officer.role, 'officer');
  assert.equal(officer.currentClip, 'crouch_idle');
  assert.ok(Math.abs(officer.bones.hips.position.y - .6) < 1e-6);
  assert.equal(officer.mixer.time, 0);
});

test('squad kits and skeletons survive standing, marching, crouching and prone crossfades', t => {
  const { view, u } = squadView(t);
  view._syncUnits(battle(u));
  const rec = view._unitRecords.get(u.id);
  const rigs = rec.soldierRigs.slice();
  assert.equal(rec.useSkeletalRig, true);
  assert.equal(rec.activePose, 'standing');
  assert.deepEqual(rigs.map(r => r.weaponMesh.name), ['weapon_leader', 'weapon_mg', 'weapon_rifle', 'weapon_engineer']);
  assert.equal(new Set(rigs.map(r => r.skeleton)).size, rigs.length);
  const template = view._soldierRigTemplates.get(side).skinnedMesh;
  const material = rigs[0].mesh.material;
  assert.notEqual(material, template.material);
  assert.ok(material.userData.clonedForInstance);
  assert.equal(rec.kitMaterials.size, 1);
  rec.selected = true;
  view.camHeight = 320;
  view._updateUnitReadability(rec);
  assert.ok(material.color.r > 1);
  assert.equal(template.material.color.r, 1);
  for (const [pose, speed, activePose, clip] of [
    ['standing', 1, 'march', 'walk'], ['crouched', 0, 'crouched', 'crouch_idle'], ['prone', 0, 'prone', 'crawl']
  ]) {
    Object.assign(u, { pose, speed });
    view._updateInfantrySoldiers(rec, u);
    rec.root.position.z += speed * .05;
    view._animateFormation(rec, .05);
    assert.equal(rec.activePose, activePose);
    for (const [i, rig] of rigs.entries()) {
      assert.equal(rec.soldierRigs[i], rig);
      assert.equal(rec.soldierSlots[i], rig.root);
      assert.equal(rig.mesh.material, material);
      assert.ok(rig.root.children[0].visible && rig.kitMeshes.every(mesh => mesh.visible));
      assert.equal(rig.currentClip, clip);
      const weight = rig.actions.get(clip).getEffectiveWeight();
      assert.ok(weight > 0 && weight < 1);
    }
  }
});

test('crew rigs persist through travel and redeployment, then change kits on a gunner handoff', t => {
  const { view, u } = squadView(t);
  Object.assign(u, { typeId: 'otf_at_gun', variant: 'at_gun', crewWeapon: 'gun', operatorIndex: 0, weaponYaw: 0 });
  view._syncUnits(battle(u));
  const rec = view._unitRecords.get(u.id);
  const original = rec.soldierRigs.slice();
  assert.deepEqual(original.map(r => r.role), ['gunner', 'loader', 'spotter', 'rifle']);
  for (const speed of [1, 0]) {
    u.speed = speed;
    view._syncUnits(battle(u));
    assert.equal(rec.activePose, speed ? 'march' : 'crouched');
    assert.ok(original.every((rig, i) => rig === rec.soldierRigs[i]));
  }
  u.operatorIndex = 2;
  view._syncUnits(battle(u));
  assert.ok(original.every(rig => rig._disposed));
  assert.deepEqual(rec.soldierRigs.map(r => r.role), ['loader', 'spotter', 'gunner', 'rifle']);
});

test('micro-cover, bounding, suppression and death animate independently with living-only rings and center', t => {
  const { view, u } = squadView(t);
  view._syncUnits(battle(u));
  const rec = view._unitRecords.get(u.id);
  const [guard, runner, pinned, fallen] = u.soldiers;
  Object.assign(guard, { animStance: 'crouch', boundRole: 'overwatch', inMicroCover: true, coverYaw: 1.2 });
  Object.assign(runner, { animStance: 'sprint', boundRole: 'bound', coverOffsetX: 5, coverOffsetZ: 5 });
  pinned.animStance = 'pinned';
  fallen.alive = false;
  const corpse = rec.soldierRigs[3];
  const position = corpse.root.getWorldPosition(new THREE.Vector3());
  view._syncUnits(battle(u));
  view._animateFormation(rec, .1);
  const clips = () => rec.soldierRigs.map(r => r.currentClip);
  assert.deepEqual(clips(), ['crouch_idle', 'sprint', 'pinned_duck', 'death']);
  assert.ok(rec.motion[0].yaw > 0 && rec.motion[0].yaw < guard.coverYaw);
  assert.ok(rec.soldierRigs[0]._aimYaw > 0 && rec.soldierRigs[0]._aimYaw <= .78);
  const { x, z } = rec.motion[1];
  assert.ok(Math.abs(x - 2 - .48 * .6) < 1e-6 && Math.abs(z - 1 - .48 * .8) < 1e-6);
  assert.ok(Math.abs(rec.displayCenter.x - (u.x + (x + 4) / 3)) < 1e-6);
  assert.ok(corpse.root.visible);
  view._updateUnitReadability(rec);
  assert.equal(rec.contactShadow.count, 4);
  assert.equal(rec.selRing.count, 3);
  assert.equal(rec.outerSelRing.count, 3);
  const shadow = new THREE.Matrix4();
  rec.contactShadow.getMatrixAt(3, shadow);
  assert.ok(shadow.elements[10] > corpse.root.scale.x);
  u.firingRevealTicks = 3;
  view._animateFormation(rec, .1);
  assert.equal(clips()[0], 'crouch_aim');
  assert.equal(rec.soldierRigs[1]._recoilTimer, 0);
  guard.coverOffsetX += .15;
  view._syncUnits(battle(u));
  view._animateFormation(rec, .1);
  assert.equal(clips()[0], 'walk');
  rec.root.position.x += 3;
  for (let i = 0; i < 5; i++) view._animateFormation(rec, .1);
  assert.ok(corpse._deadFrozen);
  const time = corpse.mixer.time;
  view._animateFormation(rec, .1);
  assert.equal(corpse.mixer.time, time);
  assert.equal(corpse.bones.hips.position.y, 0);
  assert.deepEqual(corpse.root.getWorldPosition(new THREE.Vector3()), position);
  u.alive = false;
  view._syncUnits(battle(u));
  assert.equal(rec.root.visible, false);
});

test('tactical pause preserves mixer times, blended pose, aim and formation through repeated syncs', t => {
  const { view, u } = squadView(t);
  view._syncUnits(battle(u));
  const rec = view._unitRecords.get(u.id);
  Object.assign(u.soldiers[0], { coverOffsetX: 4, coverYaw: -1, animStance: 'idle' });
  view._syncUnits(battle(u));
  view._animateFormation(rec, .05);
  assert.equal(rec.soldierRigs[0].currentClip, 'sprint');
  const snapshot = () => rec.soldierRigs.map(r => [
    r.mixer.time, r.currentClip, r.actions.get(r.currentClip).time, r.bones.hips.position.y,
    r.bones.chest.quaternion.toArray(), r.root.position.x, r.root.position.z
  ]);
  const frozen = snapshot();
  view.timeScale = 0;
  u.x += .5; // A pause can land between the simulation tick and the rendered anchor.
  for (let i = 0; i < 3; i++) {
    view._syncUnits(battle(u));
    view._animateFormation(rec, 0);
  }
  assert.deepEqual(snapshot(), frozen);
  view.timeScale = 1;
  view._animateFormation(rec, .05);
  assert.notDeepEqual(snapshot(), frozen);
});

test('muzzle flashes use the living shooter’s scaled weapon socket and trigger recoil and tracers', t => {
  const { view, u } = squadView(t);
  u.soldiers[2].alive = false;
  view._syncUnits(battle(u));
  const rec = view._unitRecords.get(u.id);
  view._updateUnitReadability(rec);
  const flashes = [], tracers = [];
  view._spawnMuzzleStarburst = (x, y, z) => flashes.push([x, y, z]);
  view.spawnTracer = (x, z, tx, tz, opts) => tracers.push([x, opts.fromY, z]);
  for (const [soldierIndex, weaponKind, expected] of [[0, 'mg', 0], [undefined, 'mg', 1], [2, 'rifle', 3]]) {
    const rig = rec.soldierRigs[expected];
    rig.bones.weaponMount.rotation.y = .5;
    const tip = rig.muzzleAnchor.getWorldPosition(new THREE.Vector3()).toArray();
    view.consumeEvents([
      { type: 'MUZZLE_FLASH', unitId: u.id, x: u.x + 5, z: u.z + 1, soldierIndex, weaponKind },
      { type: 'TRACER', unitId: u.id, toX: 0, toZ: 10 }
    ]);
    assert.deepEqual(flashes.at(-1), tip);
    assert.deepEqual(tracers.at(-1), tip);
    assert.equal(rec.motion[expected].firePulse, .25);
    view._animateFormation(rec, .05);
    assert.equal(rig.currentClip, 'fire_recoil');
    assert.ok(rig.weaponHolder.position.z < 0);
  }
  assert.equal(rec.motion[2].firePulse, undefined);
});

test('rebuild, unit removal, rematch and teardown release every rig and squad material once', t => {
  const { view, u } = squadView(t);
  Object.assign(view, {
    _smokeRecords: new Map(), _projectileRecords: new Map(), _simCraterRecords: new Map(),
    _blastLights: [], muzzleLight: {}, _plateHits: [], vfxItems: [], _trackRutItems: [], _craterItems: []
  });
  for (const action of ['rebuild', 'remove', 'reset', 'dispose']) {
    view._syncUnits(battle(u));
    const rec = view._unitRecords.get(u.id);
    const rigs = rec.soldierRigs.slice();
    let disposals = 0;
    rigs[0].mesh.material.addEventListener('dispose', () => disposals++);
    if (action === 'rebuild') {
      u.soldiers.pop();
      view._syncUnits(battle(u));
      assert.equal(rec.soldierRigs.length, 3);
    } else if (action === 'remove') view._syncUnits(battle());
    else if (action === 'reset') view._resetMatchVisuals();
    else {
      let kitDisposals = 0;
      rigs[0].weaponMesh.geometry.addEventListener('dispose', () => kitDisposals++);
      view.canvas = new EventTarget();
      const previousWindow = globalThis.window;
      globalThis.window = new EventTarget();
      try {
        view.dispose();
        view.dispose();
      } finally {
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
      }
      assert.equal(kitDisposals, 1);
      assert.equal(view._soldierRigTemplates.size, 0);
    }
    assert.ok(rigs.every(r => r._disposed && !r.actions.size));
    assert.equal(disposals, 1);
    if (action !== 'rebuild') {
      assert.equal(rec.soldierRigs.length, 0);
      assert.equal(view.unitsGroup.children.length, 0);
    }
  }
});

test('surface strikes, hull spall and wall hits reuse pooled effects and leave water free of debris', t => {
  const { a, air, ground } = field(t);
  a.recordStrike(0, 0, 'water', true);
  assert.equal(a.smoke.count, 2);
  assert.equal(a.masonry.count + a.timber.count + a.scorches.count, 0);
  a.recordStrike(3, 1, 'field');
  assert.ok(a.smoke.slots[0].rise > a.smoke.slots[2].rise);
  a.recordWallDamage({x:7,z:10,y:2,width:10,depth:7,stage:2});
  assert.equal(a.masonry.count, 6);
  a.recordHullHit(4, 2, 7, true);
  a.update(.1, origin);
  assert.equal(a.embers.count, 11);
  assert.ok(a.embers.mesh.instanceMatrix.array.every(Number.isFinite));
  a.update(.6, origin);
  assert.equal(a.embers.count, 0);
  a.update(3, origin);
  assert.equal(a.smoke.count, 0);
  assert.deepEqual([air.children.length,ground.children.length],[2,3]);
});

test('spall is only emitted for a visible, surviving vehicle and each impact is consumed once', () => {
  const hits=[];
  const renderer=Object.assign(Object.create(BattleRenderer.prototype), {
    _consumedEvents:new WeakSet(), _unitRecords:new Map([['seen',{root:{visible:true}}],['hidden',{root:{visible:false}}]]),
    _atmosphere:{recordHullHit(...args) { hits.push(args); }}
  });
  const ev={type:'HULL_DAMAGE',unitId:'seen',x:4,y:1,z:7,hp:42,amount:51};
  renderer.consumeEvents([ev,ev,{...ev,unitId:'hidden'},{...ev,hp:0}]);
  assert.deepEqual(hits,[[4,1,7,true]]);
});

test('collapse clears the dense dust promptly and uses shared textured chip clusters', t => {
  const {a}=field(t);
  a.recordBuildingCollapse(0,0,38,24);
  for (const mesh of [a.masonry,a.timber]) {
    assert.equal(mesh.material.name,'Spalled masonry');
    const {position,color}=mesh.geometry.attributes;
    assert.equal(position.count,color.count);
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(mesh.count > 0);
    assert.ok(position.count > 36);
  }
  a.update(.1,origin);
  assert.ok(a.smoke.mesh.count > 0);
  for (let i=0; i<70; i++) a.update(.1,origin);
  assert.equal(a.smoke.mesh.count,0);
});

test('shell dust does not stamp a second crater, timber or scorch on roofs and water', t => {
  const {a}=field(t);
  const renderer=Object.assign(Object.create(BattleRenderer.prototype), {
    _consumedEvents:new WeakSet(), _atmosphere:a, _triggerBlastLight(){},
    _combatVfx:{spawnExplosion(){}}
  });
  renderer.consumeEvents([{type:'EXPLOSION',kind:'mortar_he',x:10,z:0,radius:15}]);
  assert.ok(a.smoke.count>0);
  assert.equal(a.masonry.count+a.timber.count+a.scorches.count,0);
});
