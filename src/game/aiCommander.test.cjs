'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

// Map constants are fixed at module load. Run the same integration helpers
// in fresh processes so a scenario can't inherit another map's geometry.
const map = process.argv[2] || 'siversk';
process.env.CONTACT_FRONT_MAP = map;
require('./runSimCli.js');
const {createGameState, stepGameState, computeStateHash, createReplayRecorder,
  stepReplayPlayback, isInsideBuilding, SIM_TICK_RATE: rate} = require('./simCore.js');
const {computeAiCommands} = require('./aiCommander.js');
const {updateSquadMicroCover} = require('./microCover.js');
const {clampToMap, getTerrainTypeAt, isWaterAt, isOnFord, getElevationAt} = require('./mapData.js');
const {openingOrders} = require('./openingOrders.js');

const battle = (opts = {}) => createGameState({seed:2026, autoStartBattle:true, ...opts});
const find = (s, type) => s.units.find(u => u.typeId === type);
const plan = s => computeAiCommands(s, 'severia');
const tagged = (orders, tag) => orders.find(c => c.cmd === 'ORDER_UNITS' && c.aiTag === tag);
const event = (s, type) => {
  const e = s.events.find(e => e.type === type);
  assert.ok(e, 'expected ' + type);
  return e;
};
function at(s, seconds) {
  s.tick = Math.ceil(seconds * rate);
  while ((s.tick + 22) % 35) s.tick++;
  s.timeSec = s.tick / rate;
}
function place(u, x, z) {
  Object.assign(u, {x, z, y:getElevationAt(x,z), speed:0, waypoints:[], order:'IDLE'});
  if (u.faction === 'orelia') u.spottedBySeveria = true;
  return u;
}
function legal(s, u, x, z) {
  assert.ok(Number.isFinite(x) && Number.isFinite(z));
  assert.deepEqual(clampToMap(x,z,6), {x,z});
  assert.ok(!isWaterAt(x,z));
  if (u.isVehicle && u.mobility !== 'amphibious') assert.ok(!isOnFord(x,z));
  if (u.mobility === 'wheeled') assert.notEqual(getTerrainTypeAt(x,z),'forest');
  assert.ok(!s.buildings.some(b => !b.passable && b.state !== 'rubbled' && isInsideBuilding(b,x,z)));
}
function spacing(u) {
  const taken = [];
  for (const a of u.soldiers.filter(a => a.alive)) {
    for (const n of [a.worldX,a.worldZ,a.coverOffsetX,a.coverOffsetZ]) assert.ok(Number.isFinite(n));
    assert.equal(a.offsetX, a.coverOffsetX);
    assert.equal(a.offsetZ, a.coverOffsetZ);
    assert.ok(Math.abs(a.worldX - u.x - a.offsetX) < 1e-8);
    assert.ok(Math.abs(a.worldZ - u.z - a.offsetZ) < 1e-8);
    assert.ok(!isWaterAt(a.worldX,a.worldZ));
    for (const b of taken)
      assert.ok(Math.hypot(a.worldX-b.worldX,a.worldZ-b.worldZ) >= 1.55 - 1e-8);
    taken.push(a);
  }
}
function pair() {
  return battle({oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']});
}

if (map === 'siversk') {
  for (const scenario of ['orchard','axle']) test(scenario + ' tactical integration', () => {
    const env = {...process.env};
    delete env.NODE_TEST_CONTEXT;
    execFileSync(process.execPath, [__filename,scenario], {env,stdio:'inherit'});
  });

  test('halt at a rotated farmhouse uses exterior wall slots facing the contact, then enters windows', () => {
    const s = pair(), [u,e] = s.units;
    const b = s.buildings.find(b => b.id === 'bldg_house_sw_farm');
    const dx = Math.sin(b.rotY), dz = -Math.cos(b.rotY);
    place(u,b.x-10*dx,b.z-10*dz);
    place(e,u.x+80*dx,u.z+80*dz);
    e.spottedByOrelia = true;
    updateSquadMicroCover(s,u);
    spacing(u);
    for (const a of u.soldiers) {
      assert.equal(a.coverKind,'building_wall');
      assert.equal(a.inMicroCover,true);
      assert.equal(a.animStance,'crouch');
      assert.ok(!isInsideBuilding(b,a.worldX,a.worldZ));
      assert.ok((a.worldX-b.x)*dx + (a.worldZ-b.z)*dz < -b.depth/2);
      assert.ok(Math.sin(a.coverYaw)*dx + Math.cos(a.coverYaw)*dz > .999);
    }
    e.holdFire = true;
    const order = {cmd:'ORDER_UNITS',faction:u.faction,unitIds:[u.id],
      orderType:'GARRISON',buildingId:b.id,x:b.x,z:b.z};
    for (let i=0; i<8*rate && !u.garrisonBuildingId; i++) stepGameState(s,i ? [] : [order]);
    assert.equal(event(s,'SQUAD_ENTER_BUILDING').unitId,u.id);
    assert.equal(u.garrisonBuildingId,b.id);
    spacing(u);
    for (const a of u.soldiers) {
      assert.equal(a.boundRole,'garrison');
      assert.equal(a.coverKind,'building_window');
      assert.ok(a.inMicroCover && isInsideBuilding(b,a.worldX,a.worldZ));
    }
  });

  test('stationary soldiers track bearing drift and alternating contacts without swapping slots', () => {
    const s = battle({oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle','sga_scout']});
    const [u,a,b] = s.units;
    const p = s.props.find(p => p.kind === 'sandbags');
    s.props = [p];
    place(u,p.x,p.z);
    const positions = () => u.soldiers.map(a => [a.worldX,a.worldZ]);
    let initial, last, maxJump = 0;
    for (let i=0; i<180; i++) {
      s.tick++;
      const yaw = Math.PI - .12 + i*.003;
      for (const [enemy,angle] of [[a,yaw],[b,yaw+.08]]) {
        place(enemy,u.x+80*Math.sin(angle),u.z+80*Math.cos(angle));
        enemy.spottedByOrelia = true;
      }
      u.autoTargetId = i%2 ? a.id : b.id;
      updateSquadMicroCover(s,u);
      spacing(u);
      const current = positions();
      initial ??= current;
      if (last) current.forEach(([x,z],k) => {
        maxJump = Math.max(maxJump,Math.hypot(x-last[k][0],z-last[k][1]));
      });
      assert.deepEqual(current,initial);
      last = current;
    }
    assert.ok(maxJump <= 3.5);
    const guard = u.soldiers.find(a => a.coverKind === 'sandbag');
    assert.ok(Math.sin(guard.coverYaw) < -.3, 'aim follows the contact across the angle wrap');
  });

  for (const [kind,prop] of [['sandbag','sandbags'],['jersey','jersey'],['wreck','wreck_truck']]) {
    test(kind + ' slots change sides with a new threat', () => {
      const s = pair(), [u,e] = s.units;
      const p = s.props.find(p => p.kind === prop && p.cover >= .4);
      s.props = [p];
      place(u,p.x,p.z);
      for (const sign of [-1,1]) {
        const before = u.soldiers.map(a => [a.worldX,a.worldZ]);
        s.tick += 44;
        place(e,u.x + sign*60,u.z + sign*80);
        e.spottedByOrelia = true;
        if (sign === 1) {
          updateSquadMicroCover(s,u);
          assert.deepEqual(u.soldiers.map(a => [a.worldX,a.worldZ]),before);
        }
        s.tick++;
        updateSquadMicroCover(s,u);
        spacing(u);
        if (sign === 1) u.soldiers.forEach((a,i) => {
          assert.ok(Math.hypot(a.worldX-before[i][0],a.worldZ-before[i][1]) <= 7);
        });
        const slots = u.soldiers.filter(a => a.coverKind === kind);
        assert.equal(slots.length,3);
        for (const a of slots) {
          assert.ok(a.inMicroCover);
          assert.equal(a.animStance,'crouch');
          assert.ok(sign*(.6*(a.worldX-p.x)+.8*(a.worldZ-p.z)) < -p.radius);
          assert.ok(sign*(.6*Math.sin(a.coverYaw)+.8*Math.cos(a.coverYaw)) > .999);
        }
      }
    });
  }

  for (const [x,z,kind] of [[-107,126,'hedgerow'],[0,181,'crater']]) {
    test('halted squad uses ' + kind + ' cover and clears dead soldiers immediately', () => {
      const s = pair(), [u] = s.units;
      place(u,x,z);
      if (kind === 'crater') s.craters.push({x,z,radius:4,cover:.4});
      updateSquadMicroCover(s,u);
      spacing(u);
      const covered = u.soldiers.filter(a => a.coverKind === kind);
      assert.ok(covered.length >= 3 && covered.every(a => a.inMicroCover && a.animStance === 'crouch'));
      const dead = covered[0];
      dead.alive = false;
      updateSquadMicroCover(s,u);
      assert.deepEqual([dead.animStance,dead.inMicroCover,dead.boundRole,dead.coverKind],['dead',false,'idle','none']);
    });
  }

  for (const orderType of ['ASSAULT','ATTACK_MOVE']) {
    test(orderType + ' exchanges bound and overwatch exactly every 90 moving ticks', () => {
      const s = pair(), [u,e] = s.units;
      place(u,0,195);
      place(e,0,96);
      e.spottedByOrelia = true;
      Object.assign(u,{speed:2,order:orderType,waypoints:[{x:0,z:67}]});
      for (let i=0; i<=180; i++) {
        s.tick++;
        updateSquadMicroCover(s,u);
        const phase = Math.floor(i/90)%2;
        assert.equal(u.boundState.phase,phase);
        spacing(u);
        for (const [k,a] of u.soldiers.entries()) {
          assert.equal(a.boundRole,k%2 === phase ? 'bound' : 'overwatch');
          assert.equal(a.animStance,k%2 === phase ? 'sprint' : 'crouch');
        }
      }
      e.spottedByOrelia = false;
      updateSquadMicroCover(s,u);
      assert.ok(!u.boundState.active);
    });
    test(orderType + ' emits throttled contact and bound events during real movement', () => {
      const s = pair(), [u,e] = s.units;
      place(u,0,195);
      place(e,0,96).holdFire = true;
      const events = [];
      for (let i=0; i<150; i++) {
        stepGameState(s,i ? [] : [{cmd:'ORDER_UNITS',orderType,faction:u.faction,unitIds:[u.id],x:0,z:67}]);
        events.push(...s.events.filter(ev => ev.unitId === u.id));
        spacing(u);
      }
      for (const type of ['SQUAD_BOUND_COVER','SQUAD_CONTACT'])
        assert.equal(events.filter(e => e.type === type).length,1);
      assert.equal(events.find(e => e.type === 'SQUAD_CONTACT').targetId,e.id);
    });
  }
}

// Deliberately small forces isolate the command under test from unrelated
// fire missions, capture attempts and automatic targets.
function exercise(...types) {
  const s = battle();
  s.units = s.units.filter(u => types.includes(u.typeId));
  assert.equal(s.units.length,types.length);
  for (const u of s.units) u.spottedBySeveria = false;
  at(s,70);
  return s;
}

test(map + ' planning is pure and blind to hidden movement, targets and convoy routes', () => {
  const s = battle();
  at(s,100);
  for (const u of s.units) if (u.faction === 'orelia') {
    place(u,110,-150).spottedBySeveria = false;
  }
  const before = structuredClone(s);
  const orders = plan(s);
  assert.deepEqual(s,before);
  assert.ok(!orders.some(o => o.aiTag));
  for (const u of s.units) if (u.faction === 'orelia') {
    // Even a read of hidden tactical data fails this test.
    for (const key of ['alive','x','z','route','modelKey','garrisonBuildingId'])
      Object.defineProperty(u,key,{get(){ throw Error('hidden ' + key); }});
  }
  assert.deepEqual(plan(s),orders);
});

test(map + ' battered defenders screen the threat, fall back, recover and counterattack together', () => {
  const vehicle = map === 'axle' ? 'sga_cavalry' : 'sga_tank';
  const s = exercise('sga_rifle',vehicle,'otf_rifle');
  const x = map === 'axle' ? 150 : 0;
  const u = place(find(s,'sga_rifle'),x,-110);
  const car = place(find(s,vehicle),x+20,-202);
  const foe = place(find(s,'otf_rifle'),x,-50);
  foe.holdFire = true;
  u.aliveCount = Math.floor(u.maxCount/2);
  u.soldiers.slice(u.aliveCount).forEach(a => a.alive=false);
  u.suppression = 30;
  const t = s.factions.severia.tactics;
  const cmds = plan(s), fallback = tagged(cmds,'smoke_withdraw');
  const smoke = cmds.find(c => c.cmd === 'POP_UNIT_SMOKE');
  assert.equal(fallback.orderType,'FALLBACK');
  assert.equal(fallback.aiReason,'casualties');
  assert.ok(smoke.z > u.z && smoke.z < foe.z && fallback.z < u.z);
  const range = Math.hypot(fallback.x-u.x,fallback.z-u.z);
  assert.ok(range >= 42 && range <= 65);
  legal(s,u,fallback.x,fallback.z);
  assert.ok(!smoke.aiTag && !fallback.aiMeta && !fallback.aiSmoke);
  stepGameState(s,[smoke,fallback]);
  const e = event(s,'AI_SMOKE_WITHDRAW');
  assert.equal(s.events.filter(e => e.type === 'AI_SMOKE_WITHDRAW').length,1);
  assert.deepEqual([e.smokeUsed,e.reason,e.rallyX,e.rallyZ],[true,'casualties',fallback.x,fallback.z]);
  assert.ok(t.withdrawing[u.id] && s.smokes.length);
  place(foe,-350,240).spottedBySeveria = false;
  for (let i=0; i<25*rate && t.withdrawing[u.id]; i++) {
    assert.ok(!plan(s).some(c => c.unitIds?.includes(u.id)));
    stepGameState(s);
  }
  assert.ok(t.ralliedIds.includes(u.id));
  assert.ok(!t.withdrawing[u.id]);
  at(s,Math.ceil(s.timeSec));
  const goal = s.vls[map === 'axle' ? 4 : 0];
  Object.assign(goal,{owner:'orelia',contested:true});
  t.lastShiftTick = s.tick;
  const orders = plan(s), attack = tagged(orders,'regroup_counterattack');
  assert.ok(attack);
  assert.deepEqual(new Set(attack.unitIds),new Set([car.id,u.id]));
  assert.equal(attack.orderType,'ATTACK_MOVE');
  assert.equal(attack.objectiveId,goal.id);
  stepGameState(s,orders);
  const counter = event(s,'AI_REGROUP_COUNTERATTACK');
  assert.deepEqual(new Set(counter.unitIds),new Set([car.id,u.id]));
  assert.deepEqual([counter.objectiveId,counter.objectiveName,counter.sector],
    [goal.id,goal.name,map === 'axle' ? 'east' : 'center']);
  assert.ok(!t.ralliedIds.includes(u.id));
  assert.equal(t.lastCounterTick,s.tick-1);
  assert.ok(!('fromSector' in counter));
  at(s,s.timeSec+2);
  assert.ok(!tagged(plan(s),'regroup_counterattack'));
});

test(map + ' a damaged vehicle reverses under smoke and cannot spam withdrawals', () => {
  const type = map === 'axle' ? 'sga_recon' : 'sga_tank';
  const s = exercise(type,'otf_rifle');
  const car = place(find(s,type),0,-92);
  car.hp = car.maxHp * .4;
  car.suppression = 10;
  place(find(s,'otf_rifle'),0,-20);
  assert.ok(!tagged(plan(s),'smoke_withdraw'));
  car.hp = car.maxHp * .39;
  car.suppression = 9;
  assert.ok(!tagged(plan(s),'smoke_withdraw'));
  car.suppression = 10;
  const cmds = plan(s), retreat = tagged(cmds,'smoke_withdraw');
  assert.equal(retreat.orderType,'REVERSE');
  assert.equal(retreat.aiReason,'damaged');
  legal(s,car,retreat.x,retreat.z);
  assert.ok(cmds.some(c => c.cmd === 'POP_UNIT_SMOKE'));
  stepGameState(s,cmds);
  assert.equal(event(s,'AI_SMOKE_WITHDRAW').smokeUsed,true);
  assert.equal(car.order,'REVERSE');
  at(s,75);
  assert.ok(!plan(s).some(c => c.unitIds?.includes(car.id)));
  delete s.factions.severia.tactics.withdrawing[car.id];
  car.waypoints = [];
  assert.ok(!tagged(plan(s),'smoke_withdraw'));
});

test(map + ' a nearby officer rallies pinned infantry once, independently of movement', () => {
  const s = exercise('sga_command','sga_rifle','otf_rifle');
  const officer = place(find(s,'sga_command'),0,-160);
  const u = place(find(s,'sga_rifle'),0,-145);
  Object.assign(u,{suppression:62,moraleState:'Pinned'});
  place(find(s,'otf_rifle'),0,-85);
  const orders = plan(s);
  assert.deepEqual(orders.filter(c => c.cmd === 'RALLY'),[{cmd:'RALLY',faction:'severia',unitIds:[officer.id]}]);
  const move = tagged(orders,'smoke_withdraw');
  assert.equal(move.aiReason,'suppression');
  stepGameState(s,orders);
  const {rallyX,rallyZ} = event(s,'AI_SMOKE_WITHDRAW');
  legal(s,u,rallyX,rallyZ);
  assert.ok(event(s,'RALLY').unitIds.includes(u.id));
  assert.ok(u.suppression < 20);
  at(s,75);
  u.suppression = 58;
  assert.ok(!plan(s).some(c => c.cmd === 'RALLY'));
});

if (map === 'siversk') {
  test('a stable half-strength team needs pressure to withdraw and gets a 34-second cooldown', () => {
    const s = exercise('sga_rifle','otf_rifle');
    const u = place(find(s,'sga_rifle'),0,-130);
    place(find(s,'otf_rifle'),0,-50);
    u.aliveCount = Math.ceil(u.maxCount/2);
    u.soldiers.slice(u.aliveCount).forEach(a => a.alive = false);
    Object.assign(u,{moraleState:'Stable',suppression:0,recentAttackerId:null});
    for (const suppression of [0, 29]) {
      u.suppression = suppression;
      assert.ok(!tagged(plan(s),'smoke_withdraw'));
    }
    u.suppression = 30;
    const orders = plan(s), tick = s.tick;
    assert.equal(tagged(orders,'smoke_withdraw').aiReason,'casualties');
    stepGameState(s,orders);
    const t = s.factions.severia.tactics;
    assert.equal(t.withdrawCooldown[u.id],tick + 34*rate);
    assert.equal(event(s,'AI_SMOKE_WITHDRAW').reason,'casualties');
    delete t.withdrawing[u.id];
    u.waypoints = [];
    u.suppression = 35;
    s.tick = tick + 29*35;
    assert.ok(!tagged(plan(s),'smoke_withdraw'));
    s.tick += 35;
    assert.equal(tagged(plan(s),'smoke_withdraw').aiReason,'casualties');
  });

  test('external smoke is reserved once for a squad without organic smoke', () => {
    for (const mortar of [false,true]) {
      const s = battle({oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle',...(mortar ? ['sga_mortar_light'] : [])]});
      at(s,70);
      const u = place(find(s,'sga_rifle'),0,-100);
      place(find(s,'otf_rifle'),0,-52);
      if (mortar) place(find(s,'sga_mortar_light'),0,-235);
      Object.assign(u,{suppression:55,smokeCharges:0});
      Object.assign(s.factions.severia.offmap,{smoke:1,smokeCooldown:0});
      const cmds = plan(s);
      const support = cmds.filter(c => c.orderType === 'SMOKE_FIRE' || c.strikeKind === 'smoke');
      assert.equal(support.length,1);
      assert.equal(support[0].cmd,mortar ? 'ORDER_UNITS' : 'CALL_OFFMAP');
      assert.ok(support[0].z > u.z && support[0].z < -52);
      assert.equal(tagged(cmds,'smoke_withdraw').aiSmoke,1);
      stepGameState(s,cmds);
      assert.equal(event(s,'AI_SMOKE_WITHDRAW').smokeUsed,true);
    }
  });

  test('crossfire, unsupported armor and ongoing screens use only the required orders', () => {
    const s = exercise('sga_rifle','otf_tank','otf_rifle');
    const u = place(find(s,'sga_rifle'),0,-130);
    place(find(s,'otf_tank'),0,-55);
    place(find(s,'otf_rifle'),5,-60);
    u.suppression = 26;
    u.cover = .2;
    assert.ok(!tagged(plan(s),'smoke_withdraw'));
    u.suppression = 36;
    assert.equal(tagged(plan(s),'smoke_withdraw').aiReason,'suppression');
    Object.assign(u,{suppression:0,rockets:0,assaultCharges:0});
    s.smokes.push({x:u.x,z:u.z,ttl:300});
    const orders = plan(s);
    assert.equal(tagged(orders,'smoke_withdraw').aiReason,'armor_threat');
    assert.ok(!orders.some(c => c.cmd === 'POP_UNIT_SMOKE'));
    stepGameState(s,orders);
    assert.equal(event(s,'AI_SMOKE_WITHDRAW').smokeUsed,false);
  });

  test('fallback endpoints stay legal at the river, ford, forest, buildings and map edge', () => {
    for (const type of ['sga_recon','sga_tank','sga_rifle']) {
      const s = exercise(type,'otf_rifle'), u = find(s,type);
      Object.assign(u,{hp:u.maxHp*.3,suppression:55,recentAttackerId:'incoming'});
      for (const [x,z] of [[0,5],[-312,56],[105,49],[310,-92],[-146,203],[470,-310]]) {
        place(u,x,z);
        const c = tagged(plan(s),'smoke_withdraw');
        assert.ok(c);
        legal(s,u,c.x,c.z);
        assert.ok(Math.hypot(c.x-x,c.z-z) >= 42 && Math.hypot(c.x-x,c.z-z) <= 65);
      }
    }
  });

  test('a quiet ford releases troops to the threatened bridgehead with both locks enforced', () => {
    const s = exercise('sga_scout','sga_rifle','otf_tank','otf_rifle');
    const scout = place(find(s,'sga_scout'),-305,-70);
    const rifle = place(find(s,'sga_rifle'),-290,-90);
    s.vls[5].owner = 'severia';
    Object.assign(s.vls[1],{owner:'severia',contested:true});
    place(find(s,'otf_tank'),0,-60);
    place(find(s,'otf_rifle'),0,-70);
    const t = s.factions.severia.tactics;
    t.lastReassessTick = s.tick-1;
    t.lastShiftTick = s.tick-9*rate;
    assert.ok(!tagged(plan(s),'flank_shift'));
    t.lastShiftTick -= rate;
    t.sectorAssignments[rifle.id] = {sector:'west',sinceTick:s.tick-13*rate};
    const orders = plan(s), move = tagged(orders,'flank_shift');
    assert.deepEqual(move.unitIds,[scout.id]);
    assert.equal(move.aiReason,'main_effort');
    legal(s,scout,move.x,move.z);
    stepGameState(s,orders);
    const e = event(s,'FLANK_SHIFT');
    assert.deepEqual([e.fromSector,e.toSector,e.reason],['west','center','main_effort']);
    assert.equal(t.sectorAssignments[scout.id].sinceTick,s.tick-1);
    at(s,73);
    assert.ok(!tagged(plan(s),'flank_shift'));
  });

  test('a costly stalled attack sends a reserve around the open flank and syncs only transitions', () => {
    const s = exercise('sga_rifle','sga_recon','otf_tank','otf_rifle');
    const u = place(find(s,'sga_rifle'),0,-65);
    const car = place(find(s,'sga_recon'),0,-155);
    const enemy = place(find(s,'otf_tank'),0,10);
    place(find(s,'otf_rifle'),0,20);
    u.autoTargetId = enemy.id;
    s.vls[0].owner = 'orelia';
    const t = s.factions.severia.tactics;
    t.recentCasualties.center = 3;
    const orders = plan(s), move = tagged(orders,'flank_shift');
    assert.equal(move.aiReason,'stalled_push');
    assert.deepEqual(move.unitIds,[car.id]);
    legal(s,car,move.x,move.z);
    assert.ok(!orders.some(c => c.cmd === 'AI_TACTIC_SYNC'));
    stepGameState(s,orders);
    assert.equal(t.mainSector,event(s,'FLANK_SHIFT').toSector);
    at(s,72);
    assert.ok(!plan(s).some(c => c.cmd === 'AI_TACTIC_SYNC'));
    car.immobilized = true;
    assert.ok(!tagged(plan(s),'flank_shift'));
  });
}

if (map === 'orchard') {
  test('First Light stays silent, spreads to farm and Junction, then reacts to the Depot attack', () => {
    const s = battle();
    assert.equal(s.mapId,'orchard');
    for (let tick=0; tick<12*rate; tick++) {
      s.tick = tick;
      s.timeSec = tick/rate;
      assert.deepEqual(plan(s),[]);
    }
    at(s,13);
    const early = plan(s);
    assert.ok(early.some(c => c.unitIds?.includes(find(s,'sga_scout').id)));
    assert.ok(!early.some(c => c.unitIds?.includes(find(s,'sga_tank').id)));
    at(s,33);
    assert.ok(plan(s).some(c => c.unitIds?.includes(find(s,'sga_rifle').id) && Math.abs(c.x) < 55));
    const depot = s.vls[2];
    Object.assign(depot,{owner:'severia',attacked:true});
    place(find(s,'otf_tank'),130,-85);
    place(find(s,'otf_rifle'),139,-75);
    assert.ok(!tagged(plan(s),'flank_shift'));
    at(s,43);
    const commands = plan(s), move = tagged(commands,'flank_shift');
    assert.equal(move.aiReason,'flank_breach');
    stepGameState(s,commands);
    assert.equal(event(s,'FLANK_SHIFT').toSector,'east');
  });

  test('Orchard enables withdrawals at 20 seconds before general reassessment', () => {
    const s = exercise('otf_rifle','sga_rifle');
    const u = place(find(s,'sga_rifle'),0,-100);
    place(find(s,'otf_rifle'),0,-20);
    u.suppression = 55;
    at(s,18);
    assert.ok(!tagged(plan(s),'smoke_withdraw'));
    at(s,20);
    assert.ok(tagged(plan(s),'smoke_withdraw'));
  });
}

if (map === 'axle') {
  test('a confirmed east switch redirects the west reserve via the northern road, preserving responseRoute', () => {
    const s = exercise('sga_ifv','sga_breach','otf_ifv','otf_rifle');
    assert.equal(s.mapId,'axle');
    at(s,130);
    const car = place(find(s,'sga_ifv'),-225,-245);
    car.responseRoute = 'west';
    const t = s.factions.severia.tactics;
    const enemy = place(find(s,'otf_ifv'),-180,-80);
    const escort = place(find(s,'otf_rifle'),-145,-85);
    t.mainSector = 'west';
    assert.ok(!tagged(plan(s),'flank_shift'));
    place(enemy,239,-145);
    assert.ok(!tagged(plan(s),'flank_shift'),'both roads remain occupied');
    place(escort,250,-170);
    const before = structuredClone(s);
    const orders = plan(s);
    assert.deepEqual(s,before);
    const move = tagged(orders,'flank_shift');
    assert.equal(move.aiReason,'feint_counter');
    assert.deepEqual(move.unitIds,[car.id]);
    assert.equal(move.objectiveId,'vl3');
    assert.equal(move.queue,true);
    assert.ok(orders.some(c => c.x === 0 && c.z === -245 && c.unitIds.includes(car.id)));
    assert.ok(!orders.some(c => c.unitIds?.includes(find(s,'sga_breach').id)));
    stepGameState(s,orders);
    assert.equal(car.responseRoute,'west');
    assert.equal(event(s,'FLANK_SHIFT').reason,'feint_counter');
    assert.ok(car.waypoints.some(w => w.x === 0 && w.z === -245));
    assert.ok(car.waypoints.at(-1).x > 190);
    at(s,132);
    assert.ok(!tagged(plan(s),'flank_shift'));
  });
}

// Broken Axle's 2026 reserve now heads directly east. Keep the original
// replay fixture and exercise both legs of a live feint on the next seed.
const replayScenarios = map === 'axle'
  ? [{seed:2026,mortarVersion:1},{seed:2027}]
  : [{seed:2026}];
for (const scenario of replayScenarios) {
  test(map + ' seed ' + scenario.seed + ' independent runs and JSON playback agree on the full event stream, hash and tactics',
    () => checkBattlePlayback(scenario));
}

function checkBattlePlayback(scenario) {
  const opts = {...scenario,autoStartBattle:true};
  const ticks = (map === 'axle' ? 235 : 105)*rate;
  function run() {
    const s = createGameState(opts), history = createReplayRecorder(opts), log = [];
    const escort = s.units.filter(u => u.faction === 'orelia' && !u.isConvoy).map(u => u.id);
    const push = v => ({cmd:'ORDER_UNITS',faction:'orelia',unitIds:escort,orderType:'ATTACK_MOVE',
      objectiveId:v.id,x:v.x,z:v.z});
    while (!s.done && s.tick < ticks) {
      const orders = [...computeAiCommands(s,'orelia'), ...plan(s)];
      if (s.convoy) {
        if (!s.tick) orders.push(...openingOrders(s,'orelia','west',[],new Set()),
          {cmd:'CONVOY',faction:'orelia',unitId:s.units.find(u => u.isConvoy).id,action:'west'});
        if (s.tick === 95*rate) orders.push(push(s.vls[4]));
        if (s.tick === 183*rate) orders.push(push(s.vls[2]));
      }
      if (orders.length) history.record(s.tick+1,orders);
      stepGameState(s,orders);
      if (s.events.length) log.push([s.tick,structuredClone(s.events)]);
    }
    return {s,log,replay:history.finalize(s)};
  }
  const a = run(), b = run();
  assert.equal(computeStateHash(a.s),computeStateHash(b.s));
  assert.deepEqual(a.log,b.log);
  assert.deepEqual(a.replay,b.replay);
  const events = a.log.flatMap(([,es]) => es);
  assert.ok(events.some(e => e.type === 'SQUAD_BOUND_COVER'));
  assert.ok(events.some(e => e.type === 'SQUAD_CONTACT'));
  if (map === 'axle') {
    for (const side of ['west','east'])
      assert.ok(events.some(e => e.type === 'FLANK_SHIFT' && e.toSector === side && e.reason === 'feint_counter'));
    assert.ok(events.some(e => e.type === 'AI_SMOKE_WITHDRAW' && e.smokeUsed));
  }
  const data = JSON.parse(JSON.stringify(a.replay));
  let playback, index = 0;
  for (let tick=1; tick<=data.finalTick; tick++) {
    playback = stepReplayPlayback(data,tick,playback);
    if (playback.events.length) assert.deepEqual([tick,playback.events],a.log[index++]);
  }
  assert.equal(index,a.log.length);
  assert.equal(computeStateHash(playback),data.finalHash);
  for (const side of ['orelia','severia'])
    assert.deepEqual(playback.factions[side].tactics,a.s.factions[side].tactics);
  assert.deepEqual(playback.units.map(u => u.soldiers),a.s.units.map(u => u.soldiers));
}

if (map === 'siversk') {
  test('full Siversk replay for seed 2096 stays below 24,000 bytes and plays back exactly', () => {
    const opts = {seed:2096,autoStartBattle:true};
    const s = createGameState(opts), recorder = createReplayRecorder(opts);
    while (!s.done) {
      const cmds = [...computeAiCommands(s,'orelia'), ...plan(s)];
      for (const c of cmds) {
        assert.ok(!('aiMeta' in c));
        if (c.x != null) assert.ok(Number.isInteger(c.x) && Number.isInteger(c.z));
      }
      if (cmds.length) recorder.record(s.tick+1,cmds);
      stepGameState(s,cmds);
    }
    const json = JSON.stringify(recorder.finalize(s));
    assert.ok(Buffer.byteLength(json) < 24000, Buffer.byteLength(json) + ' bytes');
    const replay = stepReplayPlayback(JSON.parse(json),s.tick);
    assert.equal(computeStateHash(replay),computeStateHash(s));
    assert.deepEqual(replay,s);
  });

  test('a spotted breakthrough draws a combined reserve with smoke, even away from a flag', () => {
    const s = exercise('sga_tank','sga_rifle','otf_rifle');
    place(find(s,'otf_rifle'),0,-140);
    const t = s.factions.severia.tactics;
    Object.assign(s.factions.severia.offmap,{smoke:1,smokeCooldown:0});
    at(s,44);
    assert.ok(!tagged(plan(s),'regroup_counterattack'));
    at(s,60);
    t.lastCounterTick = s.tick-25*rate;
    assert.ok(!tagged(plan(s),'regroup_counterattack'));
    t.lastCounterTick -= rate;
    const cmds = plan(s), attack = tagged(cmds,'regroup_counterattack');
    assert.equal(attack.unitIds.length,2);
    assert.ok(cmds.some(c => c.strikeKind === 'smoke' && Math.abs(c.z+140) <= 20));
    stepGameState(s,cmds);
    const e = event(s,'AI_REGROUP_COUNTERATTACK');
    assert.deepEqual([e.objectiveId,e.objectiveName,e.sector],[null,null,'center']);
  });

  test('an established garrison holds under light pressure but can abandon a battered building', () => {
    const s = exercise('sga_rifle','otf_rifle');
    const house = s.buildings.find(b => b.id.startsWith('bldg_house_nb_'));
    const u = place(find(s,'sga_rifle'),house.x,house.z);
    u.garrisonBuildingId = house.id;
    house.garrisonIds = [u.id];
    Object.assign(s.vls[1],{owner:'severia',contested:true});
    place(find(s,'otf_rifle'),0,-54);
    assert.ok(!plan(s).some(c => c.unitIds?.includes(u.id)));
    u.aliveCount = 3;
    u.suppression = 43;
    assert.ok(!tagged(plan(s),'smoke_withdraw'));
    u.suppression = 44;
    assert.equal(tagged(plan(s),'smoke_withdraw').aiReason,'casualties');
    u.suppression = 55;
    const cmds = plan(s);
    assert.equal(tagged(cmds,'smoke_withdraw').orderType,'FALLBACK');
    stepGameState(s,cmds);
    assert.equal(u.garrisonBuildingId,null);
    assert.equal(event(s,'AI_SMOKE_WITHDRAW').unitId,u.id);
  });

  test('a west breach draws the nearest reserve, without diverting nearby engaged troops', () => {
    const s = exercise('sga_recon','sga_rifle','otf_tank');
    const foe = place(find(s,'otf_tank'),-165,-85);
    const car = place(find(s,'sga_recon'),-99,-85);
    const team = place(find(s,'sga_rifle'),0,-180);
    assert.deepEqual(tagged(plan(s),'flank_shift').unitIds,[car.id]);
    car.autoTargetId = foe.id;
    const shift = tagged(plan(s),'flank_shift');
    assert.equal(shift.aiReason,'flank_breach');
    assert.deepEqual(shift.unitIds,[team.id]);
    team.moraleState = 'Pinned';
    assert.ok(!tagged(plan(s),'flank_shift'));
  });

  test('a sector sync requires a change of priority and at least 16 seconds', () => {
    const s = exercise('sga_rifle','otf_tank','otf_rifle');
    const t = s.factions.severia.tactics;
    const u = place(find(s,'sga_rifle'),0,-140);
    u.immobilized = true;
    place(find(s,'otf_tank'),-310,-120);
    place(find(s,'otf_rifle'),-300,-100);
    const sync = () => plan(s).filter(c => c.cmd === 'AI_TACTIC_SYNC');
    t.lastReassessTick = s.tick - 16*rate + 1;
    assert.deepEqual(sync(),[]);
    t.lastReassessTick--;
    const orders = sync();
    assert.deepEqual(orders,[{cmd:'AI_TACTIC_SYNC',faction:'severia',mainSector:'west'}]);
    stepGameState(s,orders);
    at(s,s.timeSec+17);
    assert.deepEqual(sync(),[]);
  });

  test('compact tags recover sector history and the nearest objective without changing event shapes', () => {
    const s = exercise('sga_rifle','otf_rifle');
    const u = place(find(s,'sga_rifle'),0,-160);
    s.factions.severia.tactics.sectorAssignments[u.id] = {sector:'west',sinceTick:0};
    const move = {cmd:'ORDER_UNITS',faction:u.faction,unitIds:[u.id],orderType:'ATTACK_MOVE',x:0,z:-88};
    stepGameState(s,[{...move,aiTag:'flank_shift',aiReason:'main_effort'}]);
    assert.deepEqual(event(s,'FLANK_SHIFT'),{type:'FLANK_SHIFT',faction:u.faction,unitIds:[u.id],
      fromSector:'west',toSector:'center',reason:'main_effort',x:0,z:-88});
    stepGameState(s,[{...move,aiTag:'regroup_counterattack'}]);
    assert.deepEqual(event(s,'AI_REGROUP_COUNTERATTACK'),{type:'AI_REGROUP_COUNTERATTACK',
      faction:u.faction,unitIds:[u.id],objectiveId:s.vls[1].id,objectiveName:s.vls[1].name,sector:'center',x:0,z:-88});
    const pop = {cmd:'POP_UNIT_SMOKE',faction:u.faction,unitIds:[u.id]};
    const {x,z} = u;
    stepGameState(s,[{...move,orderType:'FALLBACK',aiTag:'smoke_withdraw',aiReason:'casualties',z:-215},pop]);
    assert.deepEqual(event(s,'AI_SMOKE_WITHDRAW'),{type:'AI_SMOKE_WITHDRAW',faction:u.faction,
      unitId:u.id,unitName:u.shortName || u.name,reason:'casualties',smokeUsed:true,x,z,rallyX:0,rallyZ:-215});
  });

  test('tagged smoke merges in either order and keeps the specified rally and reason', () => {
    for (const reverse of [false,true]) {
      const s = exercise('sga_rifle','otf_rifle');
      const u = place(find(s,'sga_rifle'),0,-100);
      const tag = {faction:'severia',unitIds:[u.id],aiTag:'smoke_withdraw'};
      const burst = {...tag,cmd:'POP_UNIT_SMOKE',x:0,z:-86};
      const move = {...tag,cmd:'ORDER_UNITS',orderType:'FALLBACK',x:0,z:-155,
        aiMeta:{reason:'casualties',rallyX:0,rallyZ:-155,smokeUsed:false}};
      stepGameState(s,reverse ? [move,burst] : [burst,move]);
      const events = s.events.filter(e => e.type === 'AI_SMOKE_WITHDRAW');
      assert.equal(events.length,1);
      const [e] = events;
      assert.deepEqual([e.smokeUsed,e.rallyX,e.rallyZ,e.reason],[true,0,-155,'casualties']);
    }
  });
}
