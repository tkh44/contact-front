const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createGameState, stepGameState, canEngage, SIM_TICK_RATE } = require('./simCore.js');
const { getElevationAt } = require('./mapData.js');
const { planAssaultSupport } = require('./assaultSupport.js');

function place(u, x, z) {
  Object.assign(u, { x, z, y: getElevationAt(x, z), hullYaw: Math.PI });
}

function exercise(side = 'orelia', pair = true) {
  // Keep the match alive when the displaced defenders break on the first
  // team's entry. The second team still needs time to reach the threshold.
  const defenders = tag => [tag + '_rifle', tag + (pair ? '_scout' : '_command')];
  const s = createGameState({
    autoStartBattle: true,
    oreliaLoadout: side === 'orelia' ? ['otf_rifle', 'otf_support'] : defenders('otf'),
    severiaLoadout: side === 'severia' ? ['sga_rifle', 'sga_support'] : defenders('sga')
  });
  const b = s.buildings.find(b => b.id === 'bldg_house_sb_west');
  const [rifle, mg] = s.units.filter(u => u.faction === side);
  const [enemy, nearer] = s.units.filter(u => u.faction !== side);
  place(rifle, b.x - 4, b.z + 60);
  place(mg, b.x + 4, b.z + 60);
  place(enemy, b.x, b.z);
  enemy.garrisonBuildingId = b.id;
  b.garrisonIds.push(enemy.id);
  if (pair) place(nearer,400,-240);
  else place(nearer, mg.x + 24, mg.z);
  for (const u of s.units) u.holdFire = true;
  stepGameState(s); // Establish shared spotting before issuing orders.
  mg.holdFire = false;
  const order = { cmd: 'ORDER_UNITS', faction: side, orderType: 'ASSAULT',
    unitIds: pair ? [rifle.id, mg.id] : [rifle.id], buildingId: b.id, x: b.x, z: b.z };
  // A single group command and independently issued orders share a goal.
  stepGameState(s, side === 'orelia' ? [order] : order.unitIds.map(id => ({ ...order, unitIds: [id] })));
  const plan = () => planAssaultSupport(s, canEngage);
  return { s, b, rifle, mg, enemy, nearer, order, plan };
}

for (const side of ['orelia', 'severia']) {
  test(side + ' bounds to the door with live covering bursts from both teams', () => {
    const { s, b, rifle, mg, enemy } = exercise(side);
    const fired = new Set();
    for (let i = 0; i < 40 * SIM_TICK_RATE && b.garrisonIds.length < 2; i++) {
      stepGameState(s);
      const holders = [rifle, mg].filter(u => u.assaultSupport?.hold);
      assert.ok(holders.length <= 1);
      const [cover] = holders;
      const mover = cover === rifle ? mg : rifle;
      if (cover && cover.speed === 0 && mover.speed > 1 && cover.autoTargetId === enemy.id &&
          s.events.some(e => e.type === 'MUZZLE_FLASH' && e.unitId === cover.id)) {
        assert.ok(cover.ammo < cover.maxAmmo);
        fired.add(cover.id);
      }
    }
    assert.deepEqual(fired, new Set([rifle.id, mg.id]));
    assert.deepEqual(new Set(b.garrisonIds), fired);
    assert.ok(!rifle.assaultSupport && !mg.assaultSupport);
  });

  test(side + ' exchanges cover only after overtaking and acquiring the garrison', () => {
    const { s, b, rifle, mg, enemy, plan } = exercise(side);
    assert.deepEqual(mg.assaultSupport, { buildingId: b.id, hold: true });
    assert.ok(!rifle.assaultSupport);
    const routes = structuredClone([rifle.waypoints, mg.waypoints]);
    place(rifle, b.x, b.z + 47);
    rifle.autoTargetId = null;
    plan();
    assert.ok(mg.assaultSupport.hold);
    assert.deepEqual(rifle.assaultSupport, { buildingId: b.id, hold: false });
    rifle.autoTargetId = enemy.id;
    rifle.aimReadyTick = s.tick + 1;
    plan();
    assert.ok(mg.assaultSupport.hold);
    rifle.aimReadyTick = s.tick;
    rifle.weaponCooldown = 2;
    plan();
    assert.ok(mg.assaultSupport.hold);
    rifle.weaponCooldown = 0;
    plan();
    assert.ok(rifle.assaultSupport.hold && !mg.assaultSupport);
    place(mg, b.x, b.z + 44);
    plan();
    assert.ok(rifle.assaultSupport.hold, 'passing does not immediately swap roles back');
    place(mg, b.x, b.z + 34);
    Object.assign(mg, { autoTargetId: enemy.id, aimReadyTick: s.tick, weaponCooldown: 0 });
    plan();
    assert.ok(mg.assaultSupport.hold && !rifle.assaultSupport);
    assert.deepEqual([rifle.waypoints, mg.waypoints], routes);
    place(rifle, b.x, b.z + b.depth / 2 + 3);
    plan();
    assert.ok(!mg.assaultSupport && !rifle.assaultSupport);
  });

  test(side + ' solo assault gets stationary automatic fire with normal aim and ammunition', () => {
    const { s, b, rifle, mg, enemy, nearer, order } = exercise(side, false);
    assert.deepEqual(mg.assaultSupport, { buildingId: b.id, hold: false });
    assert.ok(canEngage(s, mg, nearer) && mg.autoTargetId === enemy.id);
    const { x, z, ammo, aimReadyTick } = mg;
    assert.ok(aimReadyTick > s.tick && ammo === mg.maxAmmo);
    const start = rifle.z;
    let burst = false;
    for (let i = 0; i < 2 * SIM_TICK_RATE && !burst; i++) {
      stepGameState(s);
      burst = s.events.some(e => e.type === 'MUZZLE_FLASH' && e.unitId === mg.id);
    }
    assert.ok(burst && s.tick >= aimReadyTick && rifle.z < start);
    assert.equal(mg.autoTargetId, enemy.id);
    assert.equal(mg.ammo, ammo - 1);
    assert.deepEqual([mg.x, mg.z, mg.order, mg.waypoints, mg.fireOrder, mg.targetUnitId],
      [x, z, 'IDLE', [], null, null]);
    stepGameState(s, [{ ...order, orderType: 'STOP' }]);
    assert.ok(!mg.assaultSupport);
    assert.equal(mg.autoTargetId, nearer.id);
  });
}

test('a helper cannot be borrowed from another order or made to ignore fire discipline', () => {
  const { s, mg, enemy, plan } = exercise('orelia', false);
  const idle = structuredClone(mg);
  for (const change of [
    { fireOrder: { x: 7, z: 83 } }, { targetUnitId: 'another' }, { holdFire: true },
    { order: 'SNEAK' }, { waypoints: [{ orderType: 'MOVE' }] }, { boardTargetId: 'car' },
    { carrierId: 'car' }, { repairingId: 'tank' }, { handoffTicks: 5 }, { stunnedTicks: 3 },
    { moraleState: 'Pinned' }, { moraleState: 'Cowering' }, { alive: false }, { ammo: 0 },
    { crewWeapon: 'mortar' }, { crewWeapon: 'gun' }, { isVehicle: true }, { abandoned: true },
    { speed: 1 }, { faction: enemy.faction }, { garrisonBuildingId: 'other', windowYaw: 0 }
  ]) {
    Object.assign(mg, idle, change);
    const expected = { ...mg };
    delete expected.assaultSupport;
    plan();
    assert.deepEqual(mg, expected, JSON.stringify(change));
  }
  Object.assign(mg, idle);
  place(mg, enemy.x, enemy.z + 185);
  assert.equal(canEngage(s, mg, enemy), false);
  plan();
  assert.ok(!mg.assaultSupport);
});

test('lost contact, smoke, casualties, pinning and collapse release the covering team', () => {
  const { s, b, rifle, mg, enemy, plan } = exercise();
  for (const [obj, key, value] of [
    [enemy, 'spottedByOrelia', false], [enemy, 'alive', false], [enemy, 'garrisonBuildingId', null],
    [b, 'state', 'rubbled'], [rifle, 'moraleState', 'Pinned'], [rifle, 'alive', false],
    [s, 'smokes', [{ x: b.x, z: b.z + 30, radius: 12, density: 1 }]]
  ]) {
    const old = obj[key];
    obj[key] = value;
    plan();
    assert.ok(!mg.assaultSupport && !rifle.assaultSupport, key);
    obj[key] = old;
    plan();
    assert.ok(mg.assaultSupport.hold);
  }
  mg.holdFire = true;
  plan();
  assert.ok(!mg.assaultSupport && rifle.assaultSupport.hold);
  rifle.ammo = 0;
  plan();
  assert.ok(!mg.assaultSupport && !rifle.assaultSupport);
});

test('only the active building leg counts, including intermediate path points and STOP', () => {
  const { s, rifle, mg, order, plan } = exercise('orelia', false);
  const goal = rifle.waypoints.at(-1);
  const via = { orderType: 'ASSAULT', facingYaw: null, buildingId: null };
  rifle.waypoints = [via, goal];
  plan();
  assert.ok(mg.assaultSupport);
  for (const first of [{ ...via, facingYaw: 0 }, { ...via, vehicleId: 'tank' },
    { ...via, activate: {} }, { ...via, orderType: 'MOVE' }]) {
    rifle.waypoints = [first, goal];
    plan();
    assert.ok(!mg.assaultSupport);
  }
  rifle.waypoints = [goal];
  plan();
  assert.ok(mg.assaultSupport);
  stepGameState(s, [{ ...order, orderType: 'STOP' }]);
  plan();
  assert.ok(!mg.assaultSupport && !rifle.assaultSupport);
});

test('planning survives JSON replay and changes no orders, combat values, events or RNG', () => {
  const { s, plan } = exercise();
  const replay = JSON.parse(JSON.stringify(s));
  const before = structuredClone(s);
  plan();
  assert.deepEqual(s, before);
  planAssaultSupport(replay, canEngage);
  assert.deepEqual(replay, JSON.parse(JSON.stringify(s)));
});
