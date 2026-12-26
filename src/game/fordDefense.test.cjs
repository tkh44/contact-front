'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,seekCoverPoints,SIM_TICK_RATE,
  createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {isOnFord,isWaterAt,getElevationAt}=require('./mapData.js');
const {markObjective,previewOrders}=require('./objectiveOrders.js');
const {controlsObjective,objectiveSites}=require('./objectiveDefense.js');
const {earthworkAt}=require('./earthworks.js');

for (const side of ['orelia','severia']) {
  const sign=side==='orelia'?1:-1;
  const opts={seed:2026,autoStartBattle:true,playerFaction:side,
    oreliaLoadout:['otf_scout'],severiaLoadout:['sga_scout']};
  function exercise() {
    const s=createGameState(opts),flag=s.vls.find(v=>v.id==='vl6');
    const scout=s.units.find(u=>u.faction===side);
    const order={cmd:'ORDER_UNITS',faction:side,unitIds:[scout.id],x:flag.x,z:flag.z,orderType:'MOVE'};
    return {s,flag,scout,order};
  }

  test(side+' Hold Ford and Seek Cover prefer the near-bank trench and capture from dry ground',()=>{
    for (const seek of [false,true]) {
      const {s,flag,scout,order}=exercise();
      const hold=markObjective(s,order);
      const [site]=previewOrders(s,[hold]);
      const point=seekCoverPoints(s,[scout],flag.x,flag.z).get(scout.id);
      assert.equal(hold.objectiveId,flag.id);
      assert.deepEqual([point.x,point.z],[site.x,site.z]);
      assert.ok(point.found && point.cover>=.78 && point.z*sign>50);
      assert.equal(earthworkAt(site.x,site.z).kind,'trench');
      const commands=[seek?{...order,orderType:'SEEK_COVER'}:hold];
      const history=createReplayRecorder(opts);
      history.record(1,commands);
      stepGameState(s,commands);
      assert.ok(!s.events.some(e=>e.type==='ORDER_REJECTED'));
      const last=scout.waypoints.at(-1);
      assert.deepEqual([last.x,last.z],[site.x,site.z]);
      for(let i=0;i<90*SIM_TICK_RATE && flag.owner!==side;i++) {
        stepGameState(s);
        assert.ok(!isOnFord(scout.x,scout.z) && !isWaterAt(scout.x,scout.z));
      }
      assert.equal(flag.owner,side);
      assert.ok(controlsObjective(s,flag,scout) && scout.cover>=.78);
      assert.equal(computeStateHash(stepReplayPlayback(history.finalize(s),s.tick)),computeStateHash(s));
    }
  });

  test(side+' deliberate facing drag still takes scouts into the ford',()=>{
    const {s,flag,scout,order}=exercise();
    const x=flag.x,z=sign*65;
    Object.assign(scout,{x,z,y:getElevationAt(x,z)});
    const directed=markObjective(s,{...order,facingYaw:0});
    assert.equal(directed.objectiveId,undefined);
    stepGameState(s,[directed]);
    for(let i=0;i<80*SIM_TICK_RATE && scout.waypoints.length;i++) stepGameState(s);
    assert.ok(Math.hypot(scout.x-flag.x,scout.z-flag.z)<.4);
    const point=seekCoverPoints(s,[scout],flag.x,flag.z).get(scout.id);
    assert.ok(point?.found && point.z*sign>50);
    stepGameState(s,[{...order,orderType:'SEEK_COVER'}]);
    for(let i=0;i<80*SIM_TICK_RATE && scout.waypoints.length;i++) stepGameState(s);
    assert.ok(Math.hypot(scout.x-point.x,scout.z-point.z)<.4);
    assert.ok(controlsObjective(s,flag,scout) && !isOnFord(scout.x,scout.z));
  });

  test(side+' three teams split between real earthworks on their current bank, only settled infantry count',()=>{
    const {s,flag,scout}=exercise();
    const group=[scout,{...scout,id:'second'},{...scout,id:'third'}];
    s.units.push(...group.slice(1));
    const works=objectiveSites(s,flag);
    assert.equal(works.filter(p=>p.z*sign>0).length,3);
    const positions=seekCoverPoints(s,group,flag.x,flag.z);
    assert.equal(new Set([...positions.values()].map(p=>earthworkAt(p.x,p.z)?.id)).size,3);
    for (const p of positions.values()) {
      assert.ok(p.z*sign>0 && p.found && earthworkAt(p.x,p.z));
      assert.ok(controlsObjective(s,flag,p));
      assert.ok(!controlsObjective(s,flag,{...p,isVehicle:true}));
      assert.ok(!controlsObjective(s,flag,{...p,waypoints:[flag]}));
    }
  });
}

test('pre-bank-defense Siversk saves replay and resume with their original ford orders',()=>{
  // Recorded from 195896e, prior to the introduction of fordVersion.
  const initialOpts={mapId:'siversk',ruleset:3,seed:2026,autoStartBattle:true,
    playerFaction:'orelia',oreliaLoadout:['otf_scout'],severiaLoadout:['sga_scout']};
  for (const [orderType,hash] of [['MOVE','0x1075252B'],['SEEK_COVER','0xDC46642F']]) {
    const order={cmd:'ORDER_UNITS',faction:'orelia',unitIds:['orelia_1'],x:-312,z:0,orderType};
    if (orderType==='MOVE') order.objectiveId='vl6';
    const frames=[[1,[order]]];
    assert.equal(computeStateHash(stepReplayPlayback({initialOpts,frames},1800)),hash);
    const resumed=createReplayRecorder(initialOpts);
    resumed.frames=frames;
    assert.equal(computeStateHash(stepReplayPlayback(resumed.toJSON(),1800)),hash);
  }
});
