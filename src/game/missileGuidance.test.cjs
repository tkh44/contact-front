'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { stepMissile } = require('./missileGuidance.js');
const { getElevationAt } = require('./mapData.js');

const dt = 1 / 30;
function shot(seed = 1, topAttack = false, vx = 0, vz = 0) {
  const state = { seed, buildings: [], forests: [], smokes: [] };
  const operator = { x: -100, z: 245, y: getElevationAt(-100, 245), alive: true };
  const target = { x: 100, z: 245, y: getElevationAt(100, 245), vx, vz, speed: Math.hypot(vx, vz) };
  const p = {
    id: 'proj_1', x: -98.2, y: operator.y + 1.3, z: 245, speed: 78, vx: 78, vy: 0, vz: 0,
    launchRange: 200, topAttack, ttl: 122
  };
  return { state, p, target, operator };
}

function advance({ state, p, target, operator }) {
  target.x += target.vx * dt;
  target.z += target.vz * dt;
  target.y = getElevationAt(target.x, target.z);
  p.ttl--;
  return stepMissile(state, p, target, operator, dt);
}
function finish(trial) {
  while (trial.p.ttl > 0) {
    const hit = advance(trial);
    if (hit) return hit;
  }
  assert.fail('expired round must be removed');
}
const smoke = trial => trial.state.smokes.push({ x: 85, z: 245, radius: 15, ttl: 100, density: 1 });

test('Steady hulls, driving straight and crossing present distinct tracking problems', () => {
  for (const top of [false, true]) {
    const hits = (vx, vz, interrupt) => {
      let count = 0;
      for (let seed = 1; seed <= 128; seed++) {
        const trial = shot(seed, top, vx, vz);
        for (let i = 0; i < 18; i++) advance(trial);
        interrupt?.(trial);
        if (finish(trial).kind === 'vehicle') count++;
      }
      return count;
    };
    const steady = hits(0, 0), radial = hits(8, 0), crossing = hits(0, 8);
    assert.ok(steady > 110 && steady < 128);
    assert.ok(radial < steady - 10 && crossing < radial - 15 && crossing > 15);
    const screened = hits(0, 0, smoke);
    assert.ok(screened > 10 && screened < steady - 20, 'a screen is not immunity');
    assert.ok(hits(0, 8, smoke) < screened / 2);
    const shaken = hits(0, 0, t => { t.operator.suppression = 42; });
    assert.ok(top ? shaken === steady : shaken < steady - 20);
  }
});

test('Only the active operator must remain in action after launch', () => {
  for (const top of [false, true]) {
    for (const fault of [{ alive: false }, { stunnedTicks: 20 }, { carrierId: 'transport' }, { moraleState: 'Routed' }]) {
      const t = shot(3, top);
      advance(t);
      Object.assign(t.operator, fault);
      advance(t);
      assert.equal(t.p.guidanceLost, !top);
      t.operator = { ...shot().operator };
      advance(t);
      assert.equal(t.p.guidanceLost, !top, 'operator cannot reclaim a severed link');
    }
  }
});

test('A brief interruption permits reacquisition, sustained smoke freezes the last fix', () => {
  const t = shot();
  advance(t);
  t.operator.suppression = 65;
  advance(t);
  assert.ok(t.p.guidanceLost);
  t.operator.suppression = 0;
  advance(t);
  assert.equal(t.p.guidanceLost, false);
  smoke(t);
  advance(t);
  assert.ok(t.p.guidanceLost);
  t.state.smokes[0].density = .24;
  advance(t);
  assert.equal(t.p.guidanceLost, false);
  t.state.smokes[0].density = 1;
  for (let i = 0; i < 18; i++) advance(t);
  const other = JSON.parse(JSON.stringify(t));
  other.target.vz = other.target.speed = 12;
  other.state.smokes.length = 0;
  for (let i = 0; i < 30; i++) {
    advance(t);
    advance(other);
    assert.ok(other.p.guidanceLost);
    assert.deepEqual(other.p, t.p, 'no changes from hidden target motion, even on resume');
  }
});

test('An operator loses sight behind masonry even after the missile has passed it', () => {
  for (const top of [false, true]) {
    const t = shot(2, top);
    for (let i = 0; i < 20; i++) advance(t);
    t.state.buildings.push({ id: 'hut', x: -85, z: 245, width: 5, depth: 5, height: 7 });
    advance(t);
    assert.equal(t.p.guidanceLost, !top);
    t.state.buildings[0].state = 'rubbled';
    advance(t);
    assert.equal(t.p.guidanceLost, false);
  }
});

test('A swept round strikes the near rotated wall, clears a launch opening and respects roof height', () => {
  const t = shot();
  t.state.buildings.push(
    { id: 'launch', x: -99, z: 245, width: 2, depth: 5, height: 8 },
    { id: 'low', x: -67, z: 245, width: 4, depth: 8, height: 2 },
    { id: 'far', x: -39, z: 245, width: .1, depth: 10, height: 20 },
    { id: 'near', x: -40, z: 245, width: .1, depth: 10, height: 20, rotY: Math.PI / 4 }
  );
  t.operator.garrisonBuildingId = 'launch';
  const hit = finish(t);
  assert.equal(hit.kind, 'building');
  assert.equal(hit.buildingId, 'near');
  assert.ok(Math.abs((hit.x + 40 + hit.z - 245) * Math.SQRT1_2 + .05) < 1e-6);
});

test('Bounded turns preserve speed, a miss cannot loop back, and terrain still stops it', () => {
  const t = shot();
  advance(t);
  t.target.z += 90;
  const { p } = t;
  const before = JSON.stringify(t.state);
  let hit;
  while (!hit) {
    const { vx, vy, vz, x, y, z } = p;
    hit = advance(t);
    assert.ok(Math.abs(Math.hypot(p.vx, p.vy, p.vz) - p.speed) < 1e-9);
    if (!hit) assert.ok(Math.abs(Math.hypot(p.x - x, p.y - y, p.z - z) - p.speed * dt) < 1e-9);
    const cosine = (vx * p.vx + vy * p.vy + vz * p.vz) / p.speed ** 2;
    assert.ok(cosine >= Math.cos(dt * 1.05) - 1e-9);
  }
  assert.equal(JSON.stringify(t.state), before);
  const low = shot();
  low.p.y = low.operator.y + .3;
  low.p.vy = -65;
  low.p.vx = Math.sqrt(low.p.speed ** 2 - low.p.vy ** 2);
  const ground = advance(low);
  assert.equal(ground.kind, 'terrain');
  assert.ok(Math.abs(ground.y - getElevationAt(ground.x, ground.z)) < .01);
});

test('The round passes a vanished contact without reversing and expires on the clock', () => {
  const t = shot();
  advance(t);
  t.target.alive = false;
  t.p.ttl = 2;
  assert.equal(advance(t), null);
  assert.equal(t.p.guidanceLost, true);
  assert.equal(advance(t).kind, 'expired');

  const miss = shot(1);
  const hit = finish(miss);
  assert.notEqual(hit.kind, 'vehicle');
  assert.ok(hit.x > miss.target.x && miss.p.vx > 0);
});

test('A diving missile hits a roof even if it entered the footprint above the wall', () => {
  const t = shot(2, true);
  for (let i = 0; i < 65; i++) advance(t);
  const { x, y, z } = t.p;
  assert.ok(t.p.vy < 0);
  const roof = y + t.p.vy * dt * .5;
  t.state.buildings.push({ id: 'depot', x, z, height: roof - getElevationAt(x, z), width: 8, depth: 8 });
  const hit = advance(t);
  assert.equal(hit.kind, 'building');
  assert.equal(hit.buildingId, 'depot');
  assert.ok(Math.abs(hit.y - roof) < 1e-9);
});

test('a manual launch cannot keep sampling a contact after the last observer loses it',()=>{
  const t=shot(2);
  t.operator.faction='severia';
  t.target.spottedBySeveria=true;
  advance(t);
  const fix=t.p.guidance.x;
  t.target.spottedBySeveria=false;
  t.target.x+=8;
  advance(t);
  assert.equal(t.p.guidanceLost,true);
  assert.equal(t.p.guidance.x,fix);
});

test('the top-attack round can descend at every legal short range',()=>{
  for (let d=32;d<=45;d++) {
    const t=shot(2,true);
    t.target.x=t.operator.x+d;
    t.target.y=getElevationAt(t.target.x,t.target.z);
    t.p.launchRange=d;
    assert.equal(finish(t).kind,'vehicle','range '+d);
  }
});

test('the first hull in the way intercepts the shot regardless of its side',()=>{
  for (const faction of ['orelia','severia']) {
    const t=shot(2);
    t.target.x=0;
    t.target.id='target';
    t.target.y=getElevationAt(0,245);
    t.p.launchRange=100;
    t.p.attackerId='gun';
    t.state.units=[t.target,{...t.target,x:-10,y:getElevationAt(-10,245),alive:true,id:'blocker',faction,isVehicle:true}];
    const impact=finish(t);
    assert.equal(impact.kind,'vehicle');
    assert.equal(impact.unitId,'blocker');
  }
});
