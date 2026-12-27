'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const sim = require('./simCore.js');
const { computeAiCommands } = require('./aiCommander.js');

function battle(seed = 2026) {
  const st = sim.createGameState({ seed, autoStartBattle: true });
  sim.stepGameState(st, []);
  Object.assign(st.breakthrough, { chapter: 3, reserveTriggered: true, reserveTargetLane: 'bypass' });
  for (const unit of st.units) {
    if (unit.faction === 'orelia') unit.spottedBySeveria = false;
    if (unit.isReserve) unit.holdFire = false;
  }
  return st;
}

const reserve = st => st.units.filter(u => u.isReserve);
const orders = st => computeAiCommands(st, 'severia');
const destinations = st => orders(st).filter(c => c.aiTag === 'regroup_counterattack');
function expectLane(st, vl) {
  assert.deepEqual(destinations(st).map(c => c.objectiveId), reserve(st).map(() => vl.id));
}
const screen = (st, vl) => st.smokes.push({
  faction: 'orelia', x: vl.x, z: vl.z, radius: 18, ttl: 15 * sim.SIM_TICK_RATE
});

test('A screened attack draws infantry, with armor covering a second open fight', () => {
  for (const seed of [2026, 2027]) {
    const st = battle(seed);
    const [, highline, arch] = st.vls;
    highline.attacked = arch.attacked = true;
    expectLane(st, highline);
    screen(st, arch);
    const response = destinations(st);
    for (const u of reserve(st)) {
      const cmd = response.find(c => c.unitIds.includes(u.id));
      assert.equal(cmd.objectiveId, u.isVehicle ? highline.id : arch.id);
    }

    // "Attacked" is relative to the owner. Our own uncontested clear
    // should never steal the infantry from the actual fighting.
    highline.owner = 'orelia';
    screen(st, highline);
    st.smokes.shift();
    expectLane(st, arch);
  }
});

test('The reserve ignores unseen troops, unconfirmed smoke, and enemy fire plans', () => {
  const st = battle();
  const [, highline, arch] = st.vls;
  const expected = orders(st);
  assert.ok(expected.some(c => c.orderType === 'SMOKE_FIRE' || c.strikeKind === 'smoke'));
  const enemies = st.units.filter(u => u.faction === 'orelia');
  for (const u of enemies) Object.assign(u, { x: arch.x, z: arch.z });
  screen(st, arch);
  st.pendingStrikes.push({ faction: 'orelia', strikeKind: 'smoke', x: 256, z: -120 });
  assert.deepEqual(orders(st), expected);
  highline.attacked = true;
  for (const u of enemies.slice(0, 3)) u.spottedBySeveria = true;
  assert.ok(destinations(st).some(c => c.objectiveId === arch.id && c.unitIds.includes(reserve(st)[1].id)));
  st.smokes[0].ttl = sim.SIM_TICK_RATE;
  expectLane(st, highline);
});

test('A reserve in position conserves smoke, and a lone vehicle still covers the main assault', () => {
  const st = battle(2027);
  const [, highline, arch] = st.vls;
  for (const u of reserve(st)) Object.assign(u, { x: highline.x, z: highline.z });
  assert.deepEqual(destinations(st), []);
  assert.ok(!orders(st).some(c => c.orderType === 'SMOKE_FIRE' || c.strikeKind === 'smoke'));
  reserve(st)[1].alive = false;
  highline.attacked = arch.attacked = true;
  screen(st, arch);
  assert.deepEqual(destinations(st).map(c => c.objectiveId), [arch.id]);
  assert.ok(!orders(st).some(c => c.orderType === 'SMOKE_FIRE' || c.strikeKind === 'smoke'));
});

test('A fresh flank alarm can reroute an approaching column without interrupting combat', () => {
  const st = battle();
  const [, highline, , shoulder] = st.vls;
  sim.stepGameState(st, orders(st));
  assert.ok(reserve(st).every(u => u.waypoints.length));
  shoulder.attacked = true;
  st.tick = 13;
  assert.deepEqual(destinations(st), [], 'observe the commitment cooldown');
  st.tick += 35 * 20;
  st.timeSec = st.tick / sim.SIM_TICK_RATE;
  highline.attacked = true;
  assert.deepEqual(destinations(st), [], 'hold course when the two alarms are comparable');
  highline.attacked = false;
  const [armor, infantry, recon] = reserve(st);
  infantry.autoTargetId = st.units[0].id;
  recon.x = 190;
  const response = destinations(st);
  assert.deepEqual(response.map(c => c.unitIds), [[armor.id]]);
  assert.equal(response[0].objectiveId, shoulder.id);
});

test('Frontal scouts secure the near bank, then rejoin the unscreened road attack', () => {
  const st = battle();
  const attack = () => computeAiCommands(st, 'orelia', { doctrine: 'frontal_charge' });
  const scout = st.units.find(u => u.typeId === 'otf_scout');
  const start = attack();
  assert.ok(start.every(c => c.orderType === 'ATTACK_MOVE' && !['vl2', 'vl4'].includes(c.objectiveId)));
  assert.ok(start.some(c => c.unitIds.includes(scout.id) && c.objectiveId === 'vl1'));
  st.vls[0].owner = 'orelia';
  assert.ok(attack().some(c => c.unitIds.includes(scout.id) && c.objectiveId === 'vl3'));
});
