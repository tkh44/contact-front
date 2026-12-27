const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState, stepGameState, computeStateHash, createReplayRecorder, stepReplayPlayback,
  SIM_TICK_RATE, rallyInfo, RALLY_COOLDOWN_SECONDS, seekCoverPoint, seekCoverPoints, hasClearShot} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');

function exercise(oreliaLoadout, severiaLoadout = ['sga_rifle']) {
  const state = createGameState({autoStartBattle:true, oreliaLoadout, severiaLoadout});
  for (const u of state.units) u.holdFire = true;
  return state;
}

function place(u,x,z) {
  Object.assign(u, {x,z,y:getElevationAt(x,z)});
}

function command(u,cmd) {
  return {cmd, faction:u.faction, unitIds:[u.id]};
}

function order(u,x,z,orderType='MOVE') {
  return {...command(u,'ORDER_UNITS'), x,z,orderType};
}

test('Rally lifts a pin within the actual command radius without healing, reviving or stopping orders', () => {
  const state = exercise(['otf_command','otf_rifle','otf_scout','otf_tank','otf_support','otf_engineer']);
  const [leader, inside, outside, tank, dead, routed, enemy] = state.units;
  for (const unit of state.units) {
    place(unit,0,110);
    Object.assign(unit, {moraleState:'Pinned',suppression:72,morale:39});
  }
  place(inside,leader.commandRadius,110);
  place(outside,leader.commandRadius+.01,110);
  dead.alive = false;
  routed.moraleState = 'Routed';
  routed.morale = 10;
  inside.soldiers[0].hp = 13;
  inside.soldiers[0].injured = true;
  const hp = inside.hp;
  const info = rallyInfo(state,leader);
  assert.deepEqual(info.targets.map(u=>u.id),[leader.id,inside.id]);
  assert.equal(info.reason,null);
  assert.equal(info.radius,55);
  const action = command(leader,'RALLY');
  stepGameState(state,[action,order(inside,70,115),action]);
  assert.equal(state.events.filter(e=>e.type==='RALLY').length,1);
  assert.ok(state.events.some(e=>e.reason==='RALLY_COOLDOWN'));
  assert.equal(rallyInfo(state,leader).cooldown,RALLY_COOLDOWN_SECONDS);
  assert.ok(inside.morale>42 && inside.suppression<30);
  assert.ok(inside.waypoints.length);
  assert.equal(inside.moraleState,'Stable');
  assert.equal(inside.soldiers[0].hp,13);
  assert.equal(inside.hp,hp);
  assert.equal(dead.alive,false);
  for (const unaffected of [outside,tank,routed,enemy]) assert.ok(unaffected.suppression>70);
  state.tick=RALLY_COOLDOWN_SECONDS*SIM_TICK_RATE;
  inside.suppression=40;
  assert.equal(rallyInfo(state,leader).reason,null);
});

test('Rally validates leaders, faction and need before spending the shared cooldown', () => {
  const state = exercise(['otf_command','otf_command','otf_rifle']);
  const [lead, other, rifles] = state.units;
  assert.equal(rallyInfo(state,rifles).reason,'NO_OFFICER');
  stepGameState(state,[command(lead,'RALLY')]);
  assert.ok(state.events.some(ev => ev.reason==='NO_RALLY_TARGETS'));
  rifles.suppression=77;
  lead.moraleState='Panicked';
  assert.equal(rallyInfo(state,lead).reason,'BROKEN');
  stepGameState(state,[command(lead,'RALLY'),{...command(other,'RALLY'),faction:'severia'},command(rifles,'RALLY')]);
  assert.ok(rifles.suppression>75);
  assert.equal(rallyInfo(state,other).cooldown,0);
  stepGameState(state,[command(other,'RALLY')]);
  assert.equal(rallyInfo(state,lead).reason,'RALLY_COOLDOWN');
});

test('cover preview spreads a group in roster order and ignores armor even when selected first', () => {
  const state = exercise(['otf_tank','otf_rifle','otf_command','otf_scout']);
  const [tank, rifles, leader, scouts]=state.units;
  const group=[tank,scouts,rifles,leader];
  const aim=[-403,92];
  place(rifles,-405,102);
  place(leader,-418,103);
  place(scouts,-418,85);
  const sites=seekCoverPoints(state,group,...aim);
  assert.equal(sites.size,3);
  assert.equal(seekCoverPoint(state,tank,...aim,group),null);
  assert.deepEqual(share(scouts),sites.get(scouts.id));
  function share(unit) { return seekCoverPoint(state,unit,...aim,group.slice().reverse()); }
  for (const p of sites.values()) {
    assert.equal(p.coverQuality,'high');
    assert.ok(p.found && Math.hypot(p.x-aim[0],p.z-aim[1])<=18);
    for (const q of sites.values()) if (q!==p) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=6);
  }
  const advance=order(tank,0,115);
  stepGameState(state,[advance,{...order(rifles,...aim,'SEEK_COVER'),unitIds:group.map(u=>u.id)}]);
  const armorGoal=tank.waypoints.at(-1);
  assert.deepEqual([armorGoal.x,armorGoal.z],[0,115]);
  for (const u of [rifles,leader,scouts]) {
    const p=sites.get(u.id), goal=u.waypoints.at(-1);
    assert.deepEqual([goal.x,goal.z],[p.x,p.z]);
  }
  for (let i=0;i<SIM_TICK_RATE*24;i++) stepGameState(state);
  for (const u of [rifles,leader,scouts]) {
    const p=sites.get(u.id);
    assert.ok(Math.hypot(u.x-p.x,u.z-p.z)<.25);
    assert.equal(u.coverQuality,p.coverQuality);
  }
});

test('open terrain is reported honestly, dynamic cover is usable, unsafe destinations preserve existing orders', () => {
  const state=exercise(['otf_rifle']);
  const [squad]=state.units;
  const open=seekCoverPoint(state,squad,0,120);
  assert.deepEqual([open.x,open.z,open.found,open.coverQuality],[0,120,false,'open']);
  state.craters.push({x:12,z:120,radius:2,cover:.45});
  const crater=seekCoverPoint(state,squad,0,120);
  assert.ok(crater.found && crater.cover===.45 && crater.x>0);
  stepGameState(state,[order(squad,0,120),{...order(squad,0,120,'SEEK_COVER'),queue:true}]);
  const goals=squad.waypoints.filter(w=>w.facingYaw!==null);
  assert.deepEqual(goals.map(w=>[w.x,w.z]),[[0,120],[crater.x,crater.z]]);
  assert.equal(seekCoverPoint(state,squad,100,0),null);
  stepGameState(state,[order(squad,100,0,'SEEK_COVER')]);
  assert.ok(state.events.some(ev=>ev.reason==='NO_ROUTE'));
  assert.equal(squad.waypoints.at(-1).x,crater.x);
});

test('automatic smoke screens a spotted shooter on the flank, explicit placement wins, and fog cannot steer smoke', () => {
  for (const mode of ['auto','manual','hidden']) {
    const state=exercise(['otf_rifle']);
    const [u,foe]=state.units;
    place(u,0,190);
    place(foe,0,115);
    u.hullYaw=u.targetFacingYaw=Math.PI/2;
    foe.holdFire=false;
    stepGameState(state);
    assert.equal(foe.autoTargetId,u.id);
    if (mode==='hidden') foe.spottedByOrelia=false;
    const smoke=command(u,'POP_UNIT_SMOKE');
    if (mode==='manual') Object.assign(smoke,{x:-12,z:190});
    stepGameState(state,[smoke]);
    const {x,z}=state.smokes[0];
    const expected=mode==='auto' ? [0,172] : mode==='manual' ? [-12,190] : [18,190];
    assert.deepEqual([x,z],expected);
    if (mode==='auto') assert.equal(hasClearShot(state,foe,u),false);
  }
});

for (const faction of ['orelia','severia']) {
  test(faction+' machine guns lose suppressive effect under fire on both aimed and area bursts', () => {
    function returnFire(suppression,area) {
      const state=exercise(['otf_support'],['sga_support']);
      const gun=state.units.find(u=>u.faction===faction);
      const target=state.units.find(u=>u!==gun);
      place(gun,0,190);
      place(target,0,115);
      stepGameState(state);
      gun.suppression=suppression;
      const fire=order(gun,0,115,'FIRE');
      if (!area) fire.targetUnitId=target.id;
      stepGameState(state,[fire]);
      assert.ok(target.suppression>0);
      return target.suppression;
    }
    for (const area of [true,false]) {
      const fresh=returnFire(0,area), cowering=returnFire(40,area), pinned=returnFire(70,area);
      assert.ok(cowering<fresh && pinned<cowering && pinned<fresh/2);
    }
  });
}

test('a real pin, Rally, smoke and a cover move round-trip together through a JSON replay', () => {
  const opts={autoStartBattle:true,oreliaLoadout:['otf_command','otf_rifle'],severiaLoadout:['sga_support']};
  const s=createGameState(opts);
  const recorder=createReplayRecorder(opts);
  function submit(cmds) {
    recorder.record(s.tick+1,cmds);
    stepGameState(s,cmds);
  }
  const [leader,rifle,gun]=s.units;
  submit([order(leader,-8,120),order(rifle,0,118),order(gun,0,60),
    {cmd:'SET_HOLD_FIRE',faction:'orelia',unitIds:[leader.id,rifle.id],holdFire:true}]);
  while (s.tick<SIM_TICK_RATE*100 && rifle.moraleState!=='Pinned') stepGameState(s);
  assert.equal(rifle.moraleState,'Pinned');
  submit([command(leader,'RALLY'),command(rifle,'POP_UNIT_SMOKE'),order(rifle,0,190,'SEEK_COVER')]);
  assert.ok(s.events.some(ev=>ev.type==='RALLY'));
  for (let i=0;i<3*SIM_TICK_RATE;i++) stepGameState(s);
  assert.ok(rifle.z>120);
  const replay=JSON.parse(JSON.stringify(recorder.finalize(s)));
  const playback=stepReplayPlayback(replay,replay.finalTick);
  assert.equal(computeStateHash(playback),replay.finalHash);
  assert.deepEqual(playback.units,s.units);
  assert.equal(playback.factions.orelia.rallyReadyTick,s.factions.orelia.rallyReadyTick);
});

test('command readout follows the 55 m boundary and explains the actual recovery multiplier', () => {
  const {commandStatus, commandBenefits} = require('./commandSupport.js');
  const state = exercise(['otf_command','otf_rifle','otf_rifle']);
  const [leader,near,far,enemy] = state.units;
  place(leader,0,215);
  place(near,55,215);
  place(far,55.01,215);
  place(enemy,0,-220);
  for (const u of [near,far]) Object.assign(u,{morale:45,suppression:20,cover:0});
  const convoy = {...near, id:'fuel', isConvoy:true};
  const aboard = {...near, id:'rider', carrierId:'carrier'};
  assert.match(commandStatus({...state, units:[...state.units,convoy,aboard]},leader),/^1 ally in 55 m/);
  assert.match(commandBenefits(leader.commandRadius),/morale.*suppression 35% faster/);
  // The simulation updates the command link at a tick boundary.
  stepGameState(state,[]);
  assert.ok(near.inOfficerAura && !far.inOfficerAura);
  for (const u of [near,far]) Object.assign(u,{morale:45,suppression:20,cover:0});
  stepGameState(state,[]);
  assert.ok(Math.abs((near.morale-45)/(far.morale-45)-1.35)<1e-6);
  assert.ok(Math.abs((20-near.suppression)/(20-far.suppression)-1.35)<1e-6);
  leader.carrierId='transport';
  assert.match(commandStatus(state,leader),/^Dismount/);
});
