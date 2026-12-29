// Run with node --test src/game/simCore.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js'); // Install the same ESM loader used by the headless audit.
const {
  createGameState, stepGameState, createReplayRecorder, stepReplayPlayback, computeStateHash, SIM_TICK_RATE
} = require('./simCore.js');
const { isWaterAt, isOnFord, getTerrainTypeAt, getElevationAt, INITIAL_VLS } = require('./mapData.js');

function order(u, x, z, orderType = 'MOVE', extra = {}) {
  return { cmd: 'ORDER_UNITS', faction: u.faction, unitIds: [u.id], x, z, orderType, ...extra };
}

function place(u, x, z) {
  Object.assign(u, { x, z, y: getElevationAt(x, z) });
}

function training(oreliaLoadout, severiaLoadout = ['sga_command']) {
  const state = createGameState({ autoStartBattle: true, oreliaLoadout, severiaLoadout });
  for (const u of state.units) u.holdFire = true;
  return state;
}

test('all 144 legal directed objective pairs are reachable without water, blocked woods or teleporting', () => {
  let trials = 0;
  for (const type of ['otf_rifle', 'otf_tank', 'otf_btr', 'sga_ifv']) {
    const restricted = type === 'otf_tank' || type === 'otf_btr';
    const objectives = INITIAL_VLS.filter(v => !restricted || v.id !== 'vl6');
    for (const from of objectives) {
      for (const to of objectives) {
        if (from === to) continue;
        const st = type === 'sga_ifv' ? training(['otf_command'], [type]) : training([type]);
        const u = st.units.find(v => v.typeId === type);
        place(u, from.x, from.id === 'vl4' ? 136 : from.z); // Begin outside the silo wall.
        const label = [type, from.id, to.id].join(' ');
        stepGameState(st, [order(u, to.x, to.z, 'FAST_MOVE')]);
        while (u.waypoints.length && st.tick < SIM_TICK_RATE * 360 && !st.done) {
          stepGameState(st);
          assert.ok(!isWaterAt(u.x, u.z) && u.speed < 18, label);
          if (restricted) assert.ok(!isOnFord(u.x, u.z), label);
          if (type === 'otf_btr') assert.notEqual(getTerrainTypeAt(u.x, u.z), 'forest', label);
        }
        assert.equal(u.waypoints.length, 0, label);
        assert.ok(Math.hypot(u.x - to.x, u.z - to.z) < to.radius, label);
        trials++;
      }
    }
  }
  assert.equal(trials, 144);
});

test('queue starts from the previous destination, changes movement mode, then STOP cancels all legs', () => {
  const st = training(['otf_tank']);
  const [u] = st.units;
  stepGameState(st, [order(u, 0, -65), order(u, 0, -210, 'FAST_MOVE', { queue: true })]);
  assert.equal(u.waypoints.filter(p => p.facingYaw !== null).length, 2);
  for (let i = 0; i < SIM_TICK_RATE * 60 && u.order !== 'FAST_MOVE'; i++) stepGameState(st);
  assert.equal(u.order, 'FAST_MOVE');
  assert.ok(u.z < -64);
  const { x, z, speed } = u;
  stepGameState(st, [order(u, undefined, undefined, 'STOP')]);
  assert.equal(u.waypoints.length, 0);
  assert.equal(u.orderType, 'HOLD');
  assert.ok(u.speed > 0 && u.speed < speed, 'brakes engage immediately without cancelling momentum');
  for (let i = 0; i < SIM_TICK_RATE * 2; i++) stepGameState(st);
  assert.equal(u.speed, 0);
  const brakingDistance = Math.hypot(u.x - x, u.z - z);
  assert.ok(brakingDistance > 1 && brakingDistance < 8);
});

test('an allied spotter cannot enable fire through an intact building or smoke', () => {
  const st = training(['otf_rifle', 'otf_command'], ['sga_rifle']);
  const [rifle, spotter, foe] = st.units;
  place(rifle, -34, 120);
  place(spotter, -65, 64);
  place(foe, -34, 55);
  rifle.holdFire = false;
  stepGameState(st);
  assert.ok(foe.spottedByOrelia);
  assert.equal(rifle.autoTargetId, null);
  st.buildings.find(b => b.id === 'bldg_house_sb_west').state = 'rubbled';
  stepGameState(st, [{ cmd: 'POP_UNIT_SMOKE', faction: 'orelia', unitIds: [rifle.id], x: -34, z: 90 }]);
  assert.ok(foe.spottedByOrelia);
  assert.equal(rifle.autoTargetId, null);
  st.smokes.length = 0;
  stepGameState(st);
  assert.equal(rifle.autoTargetId, foe.id);
  assert.equal(rifle.ammo, rifle.maxAmmo, 'Clearing smoke does not cause an instant volley');
  for (let i=0;i<2*SIM_TICK_RATE && rifle.ammo===rifle.maxAmmo;i++) stepGameState(st);
  assert.ok(rifle.ammo < rifle.maxAmmo);
});

test('attack-move continues past armor that a squad cannot engage', () => {
  const st = training(['otf_command'], ['sga_tank']);
  const [scout, tank] = st.units;
  place(scout, 0, 140);
  place(tank, 75, 145);
  stepGameState(st, [order(scout, 0, 60, 'ATTACK_MOVE')]);
  for (let i = 0; i < SIM_TICK_RATE * 4; i++) stepGameState(st);
  assert.ok(tank.spottedByOrelia);
  assert.equal(scout.autoTargetId, null);
  assert.ok(scout.z < 130);
});

test('deployment, start, queued commands and STOP round-trip through JSON replay', () => {
  const opts = { autoStartBattle: false, seed: 8539 };
  const st = createGameState(opts);
  const recorder = createReplayRecorder(opts);
  const [u] = st.units;
  function submit(commands) {
    recorder.record(st.tick + 1, commands);
    stepGameState(st, commands);
  }
  submit([{ cmd: 'DEPLOY_PLACE', faction: 'orelia', unitId: u.id, x: 73, z: 258, facingYaw: 2 }]);
  assert.equal(st.tick, 0);
  submit([{ cmd: 'START_BATTLE' }]);
  submit([order(u, 40, 160), order(u, -25, -100, 'FAST_MOVE', { queue: true })]);
  for (let i = 0; i < 120; i++) submit([]);
  submit([order(u, undefined, undefined, 'STOP')]);
  const replay = JSON.parse(JSON.stringify(recorder.finalize(st)));
  const playback = stepReplayPlayback(replay, 0);
  stepReplayPlayback(replay, 1, playback);
  assert.deepEqual([playback.units[0].x, playback.units[0].z], [73, 258]);
  stepReplayPlayback(replay, replay.finalTick, playback);
  assert.equal(computeStateHash(playback), replay.finalHash);
  assert.deepEqual(playback.units, st.units);
});

test('foot squads accelerate into a jog and sprint faster than a normal move', () => {
  function measure(type) {
    const st = training(['otf_rifle']);
    const [u] = st.units;
    place(u, 0, 220);
    stepGameState(st, [order(u, 0, 140, type)]);
    assert.ok(u.speed > 0 && u.speed < 0.3, 'gradual first step');
    for (let i = 1; i < SIM_TICK_RATE; i++) stepGameState(st);
    const firstSecond = 220 - u.z;
    assert.ok(firstSecond > 1 && firstSecond < 4);
    const cruising = u.speed;
    for (let i = 0; i < SIM_TICK_RATE * 2; i++) stepGameState(st);
    assert.ok(Math.abs(cruising - u.speed) < 0.1);
    return cruising;
  }
  const jog = measure('MOVE'), sprint = measure('FAST_MOVE');
  assert.ok(jog > 2.5 && jog < 3.5);
  assert.ok(sprint > 4.5 && sprint < 6);
});

test('tank pivots before advancing, gathers speed, brakes for a U-turn and stops on target', () => {
  const st = training(['otf_tank']);
  const [tank] = st.units;
  place(tank, 0, 150);
  tank.hullYaw = 0;
  stepGameState(st, [order(tank, 0, 70)]);
  for (let i = 1; i < SIM_TICK_RATE; i++) stepGameState(st);
  assert.ok(Math.abs(tank.hullYaw) > 1);
  assert.deepEqual([tank.x, tank.z], [0, 150]);
  for (let i = 0; i < SIM_TICK_RATE * 5; i++) stepGameState(st);
  assert.ok(tank.speed > 7 && tank.speed < 9 && tank.vz < 0);
  const beforeTurn = tank.speed;
  stepGameState(st, [order(tank, 0, 180)]);
  assert.ok(tank.vz < 0 && tank.speed < beforeTurn);
  let decelerated = false;
  for (let i = 0; i < SIM_TICK_RATE * 25 && tank.waypoints.length; i++) {
    stepGameState(st);
    if (tank.z > 179 && tank.speed > 0 && tank.speed < 3) decelerated = true;
  }
  assert.ok(decelerated);
  assert.ok(Math.abs(tank.z - 180) < 0.25);
  assert.equal(tank.speed, 0);
});

test('a queued exit leaves the garrison on the correct side of the wall', () => {
  const st = training(['otf_rifle']);
  const [u] = st.units;
  place(u, -34, 115);
  stepGameState(st, [order(u, -34, 84, 'GARRISON'), order(u, 11, 129, 'MOVE', { queue: true })]);
  let entered = false;
  for (let i = 0; i < SIM_TICK_RATE * 45 && u.waypoints.length; i++) {
    stepGameState(st);
    entered ||= Boolean(u.garrisonBuildingId);
  }
  assert.ok(entered);
  assert.equal(u.garrisonBuildingId, null);
  assert.equal(u.waypoints.length, 0);
  assert.ok(Math.hypot(u.x - 11, u.z - 129) < 0.25);
});

test('all ten starting forces fit the budget and deploy in distinct legal slots', () => {
  const { buildTaskForce, FORCE_BUDGET } = require('./simCore.js');
  const { isInSetupZone } = require('./mapData.js');
  for (const [scheme, count] of [['balanced',10], ['armor',9], ['infantry',13], ['guns',9], ['mobile',9]]) {
    for (const faction of ['orelia','severia']) {
      const loadout = buildTaskForce(faction,scheme);
      const state = createGameState({[faction+'Loadout']: loadout});
      const own = state.units.filter(u => u.faction === faction);
      assert.equal(own.length, count);
      assert.ok(state.factions[faction].spentPoints <= FORCE_BUDGET);
      assert.deepEqual(state.factions[faction].loadout, loadout);
      for (const u of own) {
        assert.ok(isInSetupZone(faction,u.x,u.z));
        for (const v of own) if (v !== u) assert.ok(Math.hypot(u.x-v.x,u.z-v.z) >= 8.5);
      }
    }
  }
});

test('solo and group advances to Span clear parked vehicles on both starting banks', () => {
  const { buildTaskForce } = require('./simCore.js');
  for (const faction of ['orelia', 'severia']) {
    for (const scheme of ['balanced', 'armor']) {
      for (const group of [false, true]) {
        const state = createGameState({ autoStartBattle:true, [faction + 'Loadout']: buildTaskForce(faction, scheme) });
        const own = state.units.filter(u => u.faction === faction);
        const tanks = own.filter(u => u.modelKey === 'tank');
        const selected = group ? own : [tanks[0]];
        const start = selected.map(u => u.z);
        const command = order(tanks[0], 0, 0, 'ATTACK_MOVE', {unitIds:selected.map(u => u.id)});
        const label = [faction, scheme, group ? 'platoon' : 'solo'].join(' ');
        let closest = Infinity;
        for (let i = 0; i < 12 * SIM_TICK_RATE; i++) {
          stepGameState(state, i === 0 ? [command] : []);
          for (const u of selected) if (u.isVehicle) {
            for (const v of own) if (v !== u) closest = Math.min(closest, Math.hypot(u.x-v.x, u.z-v.z));
          }
        }
        assert.ok(closest >= 7, label + ' nearest hull or team ' + closest);
        for (const tank of tanks.filter(t => selected.includes(t))) {
          assert.ok(Math.abs(start[selected.indexOf(tank)]) - Math.abs(tank.z) > 80, label + ' stalled');
        }
      }
    }
  }
});

test('custom forces with repeated specialists deploy without stacking or blocking the setup zone', () => {
  const { FORCE_BUDGET, UNIT_CATALOG } = require('./simCore.js');
  const { isInSetupZone, getSpeedMultiplierAt } = require('./mapData.js');
  for (const faction of ['orelia', 'severia']) {
    for (const def of UNIT_CATALOG[faction].filter(d => d.variant)) {
      const force = Array(Math.floor(FORCE_BUDGET / def.cost)).fill(def.id);
      const state = createGameState({ [faction + 'Loadout']: force, battlefieldVersion:2 });
      const own = state.units.filter(u => u.faction === faction);
      assert.equal(own.length, force.length);
      for (const u of own) {
        assert.ok(isInSetupZone(faction, u.x, u.z) && getSpeedMultiplierAt(u.x, u.z, u) > 0);
        for (const v of own) if (u !== v) assert.ok(Math.hypot(u.x-v.x, u.z-v.z) >= 8.5, def.id);
      }
    }
  }
});

test('engineer crews only repair friendly halted armor, bounded by parts and the field repair ceiling', () => {
  const st = training(['otf_engineer','otf_tank'],['sga_tank']);
  const [crew, tank, enemy] = st.units;
  place(crew,0,210); place(tank,0,220); place(enemy,4,210);
  enemy.hp = tank.hp = 80;
  const seconds = n => { for(let i=0; i<n*SIM_TICK_RATE; i++) stepGameState(st); };
  seconds(1);
  assert.equal(tank.hp,98);
  assert.equal(enemy.hp,80);
  assert.equal(crew.repairParts,72);
  assert.equal(crew.repairingId,tank.id);
  place(tank,0,230); seconds(1);
  assert.equal(tank.hp,98);
  assert.equal(crew.repairingId,null);
  place(tank,0,220); seconds(16);
  assert.equal(tank.hp,170);
  assert.equal(crew.repairParts,0);
  crew.repairParts=90;
  seconds(20);
  assert.equal(tank.hp,Math.floor(tank.maxHp*.85));
  assert.equal(crew.repairParts,90-(tank.hp-170));
});

test('a platoon halting on Span keeps two files per squad clear of the neighbouring lane', () => {
  const { getCoverPreviewSpots } = require('./simCore.js');
  for (const yaw of [0,Math.PI/2,Math.PI]) {
    const all = [];
    for (const x of [-3.3,3.3]) for (const z of [-16,-8,0,8,16]) {
      const spots = getCoverPreviewSpots(null,x,z,yaw,8);
      for (const a of spots) {
        assert.ok(!isWaterAt(a.x,a.z));
        for (const b of all) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1.5);
        all.push(a);
      }
    }
  }
});

test('scouts see concealed units outside rifle sight range and support teams brace to fire faster', () => {
  const st = training(['otf_scout','otf_rifle','otf_support'],['sga_rifle']);
  const [scout,rifle,mg,target] = st.units;
  place(scout,0,280); place(rifle,0,280); place(mg,0,285); place(target,0,80);
  stepGameState(st);
  assert.ok(target.spottedByOrelia);
  place(scout,400,280);
  stepGameState(st);
  assert.ok(!target.spottedByOrelia);
  place(mg,0,155);
  mg.holdFire=false;
  for (let i=0;i<2*SIM_TICK_RATE && mg.ammo===mg.maxAmmo;i++) stepGameState(st);
  assert.ok(mg.weaponCooldown>=.48 && mg.weaponCooldown<.74);
  assert.equal(st.events.find(e=>e.type==='MUZZLE_FLASH').weaponKind,'mg');
});

test('focus fire rejects an unusable weapon without discarding an existing route or breaking silence', () => {
  for (const [type, separation, reason] of [['otf_support', 90, 'NO_WEAPON'], ['otf_atgm', 22, 'MIN_RANGE']]) {
    const st = training([type], ['sga_tank']);
    const [unit, tank] = st.units;
    place(unit, 0, 180);
    place(tank, 0, 180 - separation);
    stepGameState(st, [order(unit, 0, 220)]);
    const route = structuredClone(unit.waypoints);
    stepGameState(st, [order(unit, tank.x, tank.z, 'ATTACK_MOVE', { targetUnitId: tank.id })]);
    const rejection = st.events.find(e => e.type === 'ORDER_REJECTED');
    assert.equal(rejection?.reason, reason, type);
    assert.equal(rejection.targetUnitId, tank.id);
    assert.equal(unit.holdFire, true);
    assert.deepEqual(unit.waypoints, route);
  }
});

test('shift-queued focus waits for its turn, brakes on the bridge, and skips the dead target', () => {
  const st = training(['otf_rifle'], ['sga_tank','sga_command']);
  const [rifle, tank] = st.units;
  place(rifle, 0, 80);
  place(tank, 0, -86);
  stepGameState(st, [
    order(rifle, 0, 55),
    order(rifle, 0, -86, 'ATTACK_MOVE', { targetUnitId: tank.id, queue: true }),
    order(rifle, 24, 115, 'MOVE', { queue: true })
  ]);
  assert.equal(rifle.holdFire, true);
  assert.equal(rifle.targetUnitId, null);
  for (let i = 0; i < 25 * SIM_TICK_RATE && rifle.rockets === rifle.maxRockets; i++) stepGameState(st);
  assert.equal(rifle.targetUnitId, tank.id);
  assert.equal(rifle.ammo, rifle.maxAmmo);
  assert.equal(rifle.rockets,1);
  for (let i = 0; i < SIM_TICK_RATE * 2; i++) stepGameState(st);
  assert.ok(rifle.z >= 26 && rifle.z < 30);
  assert.equal(rifle.speed, 0);
  tank.alive = false;
  stepGameState(st);
  assert.equal(rifle.targetUnitId, null);
  assert.equal(rifle.waypoints[0].orderType, 'MOVE');
  for (let i = 0; i < 60 * SIM_TICK_RATE && rifle.waypoints.length; i++) stepGameState(st);
  assert.ok(Math.hypot(rifle.x - 24, rifle.z - 115) < 0.25);
});

test('explicit building ID wins over the ground ray, the third squad stays back and STOP releases a slot', () => {
  const st = training(['otf_rifle', 'otf_breach', 'otf_engineer']);
  const [a,b,c] = st.units;
  const house = st.buildings.find(b => b.id === 'bldg_house_sb_west');
  const enter = order(a, 0, 160, 'GARRISON', { buildingId: house.id, unitIds: [a.id,b.id,c.id] });
  stepGameState(st,[enter]);
  assert.equal(a.waypoints.at(-1).buildingId, house.id);
  assert.equal(b.waypoints.at(-1).buildingId, house.id);
  assert.equal(c.waypoints.length, 0);
  assert.ok(st.events.some(e => e.unitId === c.id && e.reason === 'GARRISON_FULL'));
  stepGameState(st,[order(b, undefined, undefined,'STOP'), { ...enter, unitIds: [c.id] }]);
  assert.equal(c.waypoints.at(-1).buildingId, house.id);
  for(let i=0;i<150*SIM_TICK_RATE && house.garrisonIds.length<2;i++) stepGameState(st);
  assert.deepEqual(house.garrisonIds.sort(), [a.id,c.id]);
  stepGameState(st,[{ ...enter, unitIds: [b.id] }]);
  assert.equal(b.waypoints.length,0);
  assert.ok(st.events.some(e => e.unitId === b.id && e.reason === 'GARRISON_FULL'));
});

test('fast move preserves fire discipline and stops outside a building instead of entering it', () => {
  const st = training(['otf_rifle'], ['sga_rifle']);
  const [unit, enemy] = st.units;
  place(unit, -34, 130); place(enemy, -34, 84);
  stepGameState(st, [order(unit, -34, 84, 'FAST_MOVE', {targetUnitId:enemy.id})]);
  assert.equal(unit.holdFire, true);
  assert.equal(unit.targetUnitId,null);
  assert.equal(unit.order, 'FAST_MOVE');
  for(let i=0;i<30*SIM_TICK_RATE && unit.waypoints.length;i++) stepGameState(st);
  assert.equal(unit.garrisonBuildingId,null);
  assert.equal(unit.waypoints.length,0);
  assert.ok(Math.hypot(unit.x+34,unit.z-84)>5);
});

test('a mixed order to the ford sends only eligible troops and keeps an existing armor route', () => {
  const st = training(['otf_rifle','otf_tank','otf_btr']);
  const [rifle,tank,carrier] = st.units;
  const ids = [rifle.id,tank.id,carrier.id];
  stepGameState(st, [order(rifle,0,150,'MOVE',{unitIds:ids})]);
  const previous = [structuredClone(tank.waypoints),structuredClone(carrier.waypoints)];
  stepGameState(st, [order(rifle,-312,0,'MOVE',{unitIds:ids})]);
  assert.ok(isOnFord(rifle.waypoints.at(-1).x,rifle.waypoints.at(-1).z));
  assert.deepEqual([tank.waypoints,carrier.waypoints],previous);
  assert.deepEqual(st.events.filter(e=>e.reason === 'NO_ROUTE').map(e=>e.unitId), [tank.id,carrier.id]);
});

test('fallback leaves deployment alone and reverses a tank with its front facing the enemy', () => {
  const st = createGameState({oreliaLoadout:['otf_tank'], severiaLoadout:['sga_command']});
  const [tank] = st.units;
  const initial = [tank.x,tank.z];
  const reverse = order(tank,undefined,undefined,'FALLBACK');
  stepGameState(st,[reverse]);
  assert.deepEqual([tank.x,tank.z],initial);
  place(tank,0,90);
  tank.hullYaw = Math.PI;
  stepGameState(st,[{cmd:'START_BATTLE'},reverse]);
  assert.equal(tank.order,'REVERSE');
  for(let i=0;i<25*SIM_TICK_RATE&&tank.waypoints.length;i++) stepGameState(st);
  assert.ok(Math.abs(tank.z-145)<.25 && Math.abs(tank.hullYaw)>3);
});

test('barrage timing, size and impact dispersion agree with the displayed strike profile', () => {
  const { strikeProfile } = require('./strikeProfile.js');
  for (const faction of ['orelia','severia']) for (const strikeKind of ['he','smoke']) {
    const st = createGameState({autoStartBattle:true});
    const profile = strikeProfile(faction,strikeKind);
    stepGameState(st, [{cmd:'CALL_OFFMAP', faction, strikeKind, x:0,z:0}]);
    const [strike] = st.pendingStrikes;
    assert.equal(strike.nextShellTick, Math.round(profile.delaySec*SIM_TICK_RATE));
    assert.equal(strike.shellsLeft, profile.shellsCount);
    assert.equal(strike.radius, profile.radius);
    assert.equal(strike.caliberMm, profile.caliberMm);
    let blasts = 0;
    for(let i=0; i<SIM_TICK_RATE*12 && st.pendingStrikes.length;i++) {
      stepGameState(st);
      for(const e of st.events.filter(e=>e.kind==='mortar_he' && e.type==='EXPLOSION')) {
        blasts++;
        assert.ok(Math.hypot(e.x,e.z)<=profile.scatter);
      }
    }
    assert.equal(st.pendingStrikes.length,0);
    if(strikeKind==='smoke') {
      assert.equal(st.smokes.length,profile.shellsCount);
      for(const cloud of st.smokes) assert.ok(Math.hypot(cloud.x,cloud.z)<=profile.scatter);
    } else assert.equal(blasts,profile.shellsCount);
  }
});

test('engineers prioritize tracks under smoke, then spend a full kit in 4.37 seconds',()=>{
  const s=training(['otf_engineer','otf_tank','otf_btr']);
  const [crew,tank,btr]=s.units;
  place(crew,0,210);place(tank,0,216);place(btr,5,210);
  tank.hp=10;tank.immobilized=true;btr.hp=70;
  s.smokes.push({x:0,z:215,ttl:900,maxTtl:900,density:1,radius:18,maxRadius:18});
  const events=[];
  for(let tick=1;tick<=131;tick++){
    stepGameState(s);
    if(tick<131)assert.ok(crew.repairParts>0);
    if(s.events.some(e=>e.type==='MOBILITY_RESTORED'))events.push(tick);
    if(tick<53)assert.ok(tank.immobilized);
    if(tick===53)assert.deepEqual([tank.immobilized,tank.hp,btr.hp],[false,46,70]);
  }
  assert.deepEqual(events,[53]);
  assert.equal(crew.repairParts,0);
  assert.equal(tank.hp+btr.hp,170);
});

test('engineers can restore mobility with six parts, but cannot work through walls or under suppression',()=>{
  const s=training(['otf_engineer','otf_tank']);
  const [crew,tank]=s.units;
  place(crew,0,210);place(tank,0,220);
  crew.repairParts=6;tank.hp=20;tank.immobilized=true;
  const run=n=>{for(let i=0;i<n*SIM_TICK_RATE;i++)stepGameState(s)};
  crew.suppression=80;run(1);
  assert.equal(crew.repairParts,6);
  crew.suppression=0;
  s.buildings.push({...s.buildings[0],x:0,z:215,width:5,depth:2,rotY:0,passable:false,state:'intact',id:'test-wall'});
  run(1);
  assert.equal(crew.repairParts,6);
  s.buildings.pop();
  run(2);
  assert.equal(tank.immobilized,false);
  assert.equal(crew.repairParts,0);
  assert.equal(tank.hp,26);
});

test('repairs through smoke require close access, while a clear idle crew works at full range',()=>{
  const s=training(['otf_engineer','otf_tank']);
  const [crew,tank]=s.units;
  place(crew,0,210);place(tank,0,222);
  tank.hp=50;
  s.smokes.push({x:0,z:216,ttl:900,maxTtl:900,density:1,radius:18,maxRadius:18});
  const second=()=>{for(let i=0;i<SIM_TICK_RATE;i++)stepGameState(s)};
  second();
  assert.equal(tank.hp,50);
  place(crew,0,216);
  second();
  assert.equal(tank.hp,68);
  place(crew,0,210);
  s.smokes.length=0;
  second();
  assert.equal(tank.hp,92);
});


function autoRepairLane(range=21) {
  const s=training(['otf_engineer','otf_tank']);
  const [crew,tank]=s.units;
  place(crew,0,210);place(tank,0,210+range);
  crew.holdFire=false;
  tank.hp=50;
  const advance=n=>{for(let i=0;i<n;i++)stepGameState(s);};
  return {s,crew,tank,advance};
}

test('idle engineers close a short gap, automatically repair, and never pursue moving vehicles',()=>{
  const {s,crew,tank,advance}=autoRepairLane();
  advance(10);
  assert.equal(crew.waypoints[0]?.repairApproach,tank.id);
  assert.equal(tank.hp,50);
  const copy=JSON.parse(JSON.stringify(s));
  advance(210);
  assert.ok(tank.hp>50);
  assert.ok(crew.z>216 && crew.z<221);
  stepGameState(copy,[order(copy.units[1],0,260)]);
  assert.equal(copy.units[0].waypoints.length,0);
  assert.equal(copy.units[0].repairParts,90);
});

test('Halt keeps an engineer in place while allowing repairs in reach and a new move overrides the assist',()=>{
  const {s,crew,tank,advance}=autoRepairLane();
  advance(10);
  stepGameState(s,[order(crew,0,210,'STOP')]);
  advance(40);
  assert.equal(crew.waypoints.length,0);
  assert.equal(crew.z,210);
  place(tank,0,221);
  advance(30);
  assert.ok(tank.hp>50);
  place(tank,0,232);
  stepGameState(s,[order(crew,0,211)]);
  advance(53);
  assert.equal(crew.waypoints[0]?.repairApproach,tank.id);
  stepGameState(s,[order(crew,0,190)]);
  assert.equal(crew.waypoints.at(-1).z,190);
  assert.ok(!crew.waypoints[0].repairApproach);
});

test('automatic approaches respect ambush, smoke, hard cover, faction and the 24 m limit',()=>{
  for(const condition of ['ambush','smoke','wall','enemy','far','suppressed']){
    const {s,crew,tank,advance}=autoRepairLane(condition==='far' ? 25 : 21);
    if(condition==='ambush')crew.holdFire=true;
    if(condition==='suppressed')crew.suppression=80;
    if(condition==='enemy')tank.faction='severia';
    if(condition==='smoke')s.smokes.push({x:0,z:220,ttl:900,maxTtl:900,density:1,radius:18,maxRadius:18});
    if(condition==='wall')s.buildings.push({...s.buildings[0],x:0,z:215,width:5,depth:2,rotY:0,passable:false,state:'intact',id:'test-wall'});
    advance(30);
    assert.equal(crew.z,210,condition);
    assert.equal(crew.waypoints.length,0,condition);
    assert.equal(crew.repairParts,90,condition);
  }
});

test('replays retain original stationary repairs at 18 hull/s, new games gain 15% over 20 service intervals',()=>{
  const {initialOpts}=createReplayRecorder();
  assert.equal(initialOpts.repairVersion,2);
  const {repairVersion,...old}=initialOpts;
  const previous=createGameState(old);
  assert.equal(previous.repairVersion,1);
  for(const version of [previous.repairVersion,repairVersion]){
    const {s,crew,tank,advance}=autoRepairLane(10);
    s.repairVersion=version;
    crew.repairParts=150;
    advance(200);
    assert.equal(tank.hp-50,version===1 ? 120 : 138);
    assert.equal(crew.repairParts,version===1 ? 30 : 12);
    place(tank,0,230);
    advance(30);
    assert.equal(!!crew.waypoints[0]?.repairApproach,version===2);
  }
});

test('infantry walk and rush around a parked recon car without braking to a crawl',()=>{
  for (const kind of ['otf_engineer','otf_rifle','otf_scout']) for (const mode of ['MOVE','FAST_MOVE']) {
    const s=training([kind,'otf_recon']);
    const [team,car]=s.units;
    place(team,0,210); place(car,0,214);
    let nearest=Infinity, lateral=0;
    for(let i=0;i<150;i++){
      stepGameState(s,i ? [] : [order(team,0,219,mode,{allowGarrison:false})]);
      nearest=Math.min(nearest,Math.hypot(team.x-car.x,team.z-car.z));
      lateral=Math.max(lateral,Math.abs(team.x));
      if(!team.waypoints.length)break;
    }
    assert.ok(nearest>2.6 && lateral>2.6,kind+' clears the hull by '+nearest);
    assert.ok(s.tick<=(mode==='MOVE'?135:105),kind+' '+mode+' took '+s.tick+' ticks');
    assert.ok(Math.hypot(team.x,team.z-219)<.23);
  }
});

test('an empty kit can recover disabled tracks through friendly traffic without granting free hull or component repairs',()=>{
  for (const hp of [65,300]) {
    const s=training(['otf_engineer','otf_tank','otf_recon']);
    const [crew,tank,car]=s.units;
    place(crew,0,210);place(tank,0,231);place(car,0,214);
    Object.assign(crew,{holdFire:false,repairParts:0});
    Object.assign(tank,{hp,immobilized:true});
    car.hp=30;car.damagedComponent='engine';
    const events=[];
    for(let i=0;i<230;i++){
      stepGameState(s);
      if(s.events.some(e=>e.type==='MOBILITY_RESTORED' && e.unitId===tank.id))events.push(s.tick);
    }
    assert.equal(events.length,1);
    assert.ok(events[0]<=195);
    assert.deepEqual([tank.hp,tank.immobilized,crew.repairParts,car.hp,car.damagedComponent],[hp,false,0,30,'engine']);
    stepGameState(s,[order(tank,0,248)]);
    assert.ok(tank.waypoints.length);
  }
});

test('auto-repair reaches a disabled vehicle before spending the kit on a nearer dented hull',()=>{
  const s=training(['otf_engineer','otf_tank','otf_recon']);
  const [crew,tank,car]=s.units;
  place(crew,0,210);place(tank,0,231);place(car,6,210);
  crew.holdFire=false; crew.repairParts=3;
  tank.hp=70;tank.immobilized=true;car.hp=30;
  for(let i=0;i<210;i++)stepGameState(s);
  assert.deepEqual([tank.hp,tank.immobilized,car.hp,crew.repairParts],[73,false,30,0]);
});

test('old recordings keep their original separation and spare parts rules',()=>{
  const {trafficVersion,...old}=createReplayRecorder().initialOpts;
  assert.equal(trafficVersion,2);
  const s=createGameState({...old,autoStartBattle:true,oreliaLoadout:['otf_engineer','otf_tank','otf_recon'],severiaLoadout:['sga_command']});
  const [crew,tank,car]=s.units;
  place(crew,0,210);place(tank,0,231);place(car,0,214);
  crew.repairParts=0;tank.immobilized=true;
  for(let i=0;i<150;i++)stepGameState(s,i?[]:[order(crew,0,219)]);
  assert.equal(s.trafficVersion,1);
  assert.ok(crew.z<214);
  assert.ok(tank.immobilized);
});

test('a wall on the preferred passing side sends the squad around the open flank',()=>{
  const s=training(['otf_engineer','otf_recon']);
  const [crew,car]=s.units;
  place(crew,0,210); place(car,0,214);
  s.buildings.push({...s.buildings[0],x:5,z:214,width:2,depth:10,rotY:0,passable:false,state:'intact',id:'flank-wall'});
  let left=0;
  for(let tick=0;tick<150;tick++){
    stepGameState(s,tick?[]:[order(crew,0,219,'MOVE',{allowGarrison:false})]);
    left=Math.min(left,crew.x);
    assert.ok(crew.x<2);
    if (!crew.waypoints.length)break;
  }
  assert.ok(left<-2.6);
  assert.ok(Math.hypot(crew.x,crew.z-219)<.23);
});
