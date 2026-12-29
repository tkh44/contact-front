'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

// Map data is immutable within each process.
const maps = ['orchard','axle','siversk'];
if (process.argv[2] !== '--stage') {
  for (const map of maps) test('campaign command · '+map, () => {
    execFileSync(process.execPath,[__filename,'--stage'], {
      env:{...process.env, CONTACT_FRONT_MAP:map}, stdio:'inherit'
    });
  });
} else {
  require('./runSimCli.js');
  const {newCampaign,campaignOptions} = require('./campaign.js');
  const {createGameState,stepGameState,computeStateHash,createReplayRecorder,stepReplayPlayback,
    hasClearShot,SIM_TICK_RATE:hz} = require('./simCore.js');
  const {getElevationAt} = require('./mapData.js');
  const {computeAiCommands} = require('./aiCommander.js');
  const c = newCampaign();
  c.chapter = maps.indexOf(process.env.CONTACT_FRONT_MAP);
  if (c.chapter===2) c.fuel=1;
  const opts = {...campaignOptions(c),autoStartBattle:true};
  function stage(sec) {
    const s=createGameState(opts);
    s.tick=sec*hz;
    while ((s.tick+22)%35) s.tick++;
    s.timeSec=s.tick/hz;
    return s;
  }
  function show(u,x,z) {
    Object.assign(u,{x,z,y:getElevationAt(x,z),spottedBySeveria:true});
  }
  function plan(s) {
    const hash=computeStateHash(s);
    const orders=computeAiCommands(s,'severia');
    assert.deepEqual(orders,computeAiCommands(s,'severia'));
    assert.equal(hash,computeStateHash(s));
    return orders;
  }
  const counter=s=>plan(s).find(cmd=>cmd.aiTag==='regroup_counterattack');
  if (c.chapter===0) {
    for (const side of [-1,1]) {
      const s=stage(60);
      const tank=s.units.find(u=>u.typeId==='sga_tank');
      const cover=s=>plan(s).find(a=>a.unitIds?.includes(tank.id));
      const normal=cover(s);
      show(s.units[0],side*55,25);
      show(s.units[1],side*54,34);
      s.units[1].spottedBySeveria=false;
      assert.deepEqual(cover(s),normal);
      s.units[1].spottedBySeveria=true;
      const order=cover(s);
      assert.notDeepEqual(order,normal);
      assert.equal(Math.sign(order.x),side);
      assert.ok(Math.hypot(order.x,order.z) < s.vls[0].radius);
      assert.ok(hasClearShot(s,{...tank,x:order.x,z:order.z,y:getElevationAt(order.x,order.z)},s.units[0]));
      const early=stage(55);
      show(early.units[4],side*55,25);
      assert.equal(cover(early),undefined);
      tank.waypoints.push({x:0,z:-70});
      assert.equal(cover(s),undefined);
    }
  } else if (c.chapter===1) {
    for (const side of [-1,1]) {
      const s=stage(60);
      const truck=s.units.find(u=>u.isConvoy);
      const idle=plan(s);
      show(truck,side*94,3);
      truck.spottedBySeveria=false;
      assert.deepEqual(plan(s),idle);
      truck.spottedBySeveria=true;
      const order=counter(s);
      assert.equal(order.aiObjectiveId,side<0?'vl4':'vl5');
      const patrol=s.units.find(u=>u.id===order.unitIds[0]);
      assert.equal(Math.sign(patrol.x),side);
      assert.equal(order.unitIds.length,1);
      truck.route=side<0?'east':'west';
      assert.deepEqual(counter(s),order);
      show(s.units[0],side*95,1);
      assert.ok(!counter(s)?.aiObjectiveId);
      s.units[0].spottedBySeveria=false;
      patrol.immobilized=true;
      assert.ok(!counter(s)?.aiObjectiveId);
      patrol.immobilized=false;
      const issuedAt=s.tick;
      stepGameState(s,[order]);
      assert.ok(patrol.waypoints.length);
      assert.equal(s.factions.severia.tactics.lastCounterTick,issuedAt);
      const bend=s.vls.find(v=>v.id===order.aiObjectiveId);
      const inside=()=>Math.hypot(patrol.x-bend.x,patrol.z-bend.z)<=bend.radius;
      for (let i=0;i<15*hz && !inside();i++) stepGameState(s);
      assert.ok(inside());
    }
  } else {
    const s=stage(39),trestle=s.vls.find(v=>v.id==='vl6');
    show(s.units[1],trestle.x,trestle.z+44);
    assert.equal(counter(s).objectiveId,'vl6');
    s.campaign=null;
    assert.equal(counter(s),undefined);
  }
  // Record real AI orders from an unmodified initial position, then play
  // only the recorded inputs. No profiles or tactical replanning in playback.
  for (const side of c.chapter===0 ? [-1,1] : [0]) {
    const s=createGameState(opts);
    const recorder=createReplayRecorder(opts);
    const march=s.units.filter(u=>u.faction==='orelia' && u.crewWeapon!=='mortar')
      .map((u,i)=>({cmd:'ORDER_UNITS',unitIds:[u.id],faction:'orelia',orderType:'MOVE',
        x:side*(47+i%2*7),z:14+i*8}));
    for (let i=0;i<(side?100:65)*hz && !s.done;i++) {
      const orders=computeAiCommands(s,'severia');
      if (side && !i) orders.unshift(...march);
      recorder.record(s.tick+1,orders);
      stepGameState(s,orders);
    }
    const replay=JSON.parse(JSON.stringify(recorder.finalize(s)));
    assert.ok(replay.frames.length);
    if (side) {
      const tank=s.units.find(u=>u.typeId==='sga_tank');
      const response=replay.frames.flatMap(f=>f[1]).find(o=>o.unitIds?.includes(tank.id));
      assert.equal(Math.sign(response.x),side);
      assert.ok(Math.hypot(tank.x,tank.z)<s.vls[0].radius);
    }
    assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),replay.finalHash);
  }
}
