'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

// Each document owns its map for the lifetime of the module graph.
if (process.argv[2] !== '--mission') {
  const test = require('node:test');
  test('deployment shows the active route and distinguishes the two bridge defense rules', () => {
    require('./runSimCli.js');
    const {campaignDeployment} = require('./campaignBattle.js');
    const goal = (chapter,opts={}) => campaignDeployment({chapter,...opts});
    assert.match(goal(0).intent,/20s/);
    assert.match(goal(1).intent,/2 trucks/);
    assert.match(goal(2,{fuel:2}).heading,/North Bridgehead/);
    assert.match(goal(2,{fuel:1}).heading,/Grain Silo/);
    assert.match(goal(2,{fuel:2,relief:true}).heading,/Steel Span and Town Square Flats/);
    assert.match(goal(2,{fuel:1,relief:true}).heading,/Rail Trestle and Town Square Flats/);
    assert.match(goal(3).intent,/45s/);
    assert.match(goal(4).intent,/25s/);
    const defense = goal(4,{bridgeDefense:true});
    assert.match(defense.heading,/east exit/);
    assert.match(defense.intent,/90s.*last truck.*15s.*30s/);
  });
  for (const [mapId, scope] of [
    ['orchard','physical guards, interruption, elimination and no ticket or clock end'],
    ['axle','custom convoy roster, full delivery, final truck and stranded fallback'],
    ['siversk','different guarded crossings for the two fuel outcomes'],
    ['laurelgate','defend both landmarks, preserve damage and face the western counterattack']
  ]) test('campaign · '+mapId+' · '+scope, () => {
    execFileSync(process.execPath, [__filename, '--mission'], {
      env:{...process.env, CONTACT_FRONT_MAP:mapId}, stdio:'pipe'
    });
  });
} else {
  require('./runSimCli.js');
  const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,
    computeStateHash,SIM_TICK_RATE:hz} = require('./simCore.js');
  const {computeAiCommands} = require('./aiCommander.js');
  const {campaignObjective,campaignProgress,campaignSites} = require('./campaignBattle.js');
  const {getElevationAt} = require('./mapData.js');
  const {mapId} = require('./scenario.js');
  const options = (chapter,fuel=0) => ({
    autoStartBattle:true,budget:5000,seed:2031,oreliaLoadout:['otf_rifle','otf_rifle','otf_tank'],
    campaign:{chapter,fuel,roster:[
      {name:'Finch',typeId:'otf_rifle',veteran:2,soldiers:4,hp:400,ammo:5,rockets:0},
      {name:'Rook',typeId:'otf_rifle',soldiers:11,hp:1100},
      {name:'Ox',typeId:'otf_tank',hp:98,ammo:7}
    ]}
  });
  const place = (unit,{x,z})=>Object.assign(unit,{x,z,y:getElevationAt(x,z)});
  const flags = (s,...ids) => ids.map(id=>s.vls.find(v=>v.id===id));
  const occupy = (s,...ids) => flags(s,...ids).forEach((flag,i)=>{
    Object.assign(flag,{owner:'orelia',capture:100});
    place(s.units[i],flag);
  });
  const advance = (s,ticks=1) => {
    for(let n=0; n<ticks && !s.done; n++) stepGameState(s);
  };
  function stage(chapter,fuel) {
    const opts=options(chapter,fuel), s=createGameState(opts);
    assert.equal(s.units[0].campaignName,'Finch');
    assert.equal(s.units[0].veteran,2);
    assert.equal(s.units[0].soldiers.filter(s=>s.alive).length,4);
    assert.equal(s.units[0].rockets,0);
    assert.equal(s.units[0].ammo,5);
    assert.equal(s.units[2].hp,98);
    assert.equal(s.factions.orelia.stats.soldiersInitial,15);
    assert.equal(s.factions.orelia.stats.soldiersLost,0);
    assert.ok(Math.hypot(s.units[0].x-s.units[1].x,s.units[0].z-s.units[1].z)>8);
    const recorder=createReplayRecorder(opts);
    advance(s,12);
    const replay=JSON.parse(JSON.stringify(recorder.finalize(s)));
    assert.deepEqual(replay.initialOpts.campaign,opts.campaign);
    assert.equal(computeStateHash(stepReplayPlayback(replay,12)),replay.finalHash);
    // Objective tests isolate control from combat and set the old deadline
    // behind us. An empty map must still require a physical occupation.
    s.units=s.units.filter(u=>u.faction==='orelia');
    s.maxTicks=1;
    s.factions.severia.tickets=0;
    advance(s);
    assert.equal(s.done,false);
    assert.ok(campaignObjective(chapter,fuel));
    assert.ok(campaignSites(chapter,fuel).length);
    assert.ok(flags(s,...campaignSites(chapter,fuel)).every(Boolean));
    return s;
  }
  function expectHold(s,seconds) {
    advance(s,seconds*hz-1);
    assert.equal(s.done,false);
    assert.equal(s.campaign.holdTicks,seconds*hz-1);
    assert.match(campaignProgress(s),new RegExp('/'+seconds+'s'));
    advance(s);
    assert.equal(s.winner,'orelia');
  }
  if (mapId==='orchard') {
    const s=stage(0);
    occupy(s,'vl1');
    advance(s,200);
    assert.equal(s.campaign.holdTicks,200);
    place(s.units[0],{x:130,z:200});
    advance(s);
    assert.equal(s.campaign.holdTicks,0);
    assert.match(campaignProgress(s),/Guard Junction/);
    occupy(s,'vl1');
    expectHold(s,20);
    const lost=createGameState(options(0));
    lost.units=lost.units.filter(u=>u.faction!=='orelia');
    advance(lost);
    assert.equal(lost.winner,'severia');
    assert.throws(()=>createGameState(options(3)),/battlefield/);
  }
  if (mapId==='axle') {
    const trucks = s=>s.units.filter(u=>u.isConvoy);
    function unload(s,n,west) {
      const u=trucks(s)[n];
      const yard=s.vls[west?1:2];
      Object.assign(yard,{owner:'orelia',capture:100});
      place(u,yard);
      Object.assign(u,{arrivalTick:s.tick,route:west?'west':'east',unloadTicks:0});
    }
    const full=stage(1);
    assert.equal(trucks(full).length,3);
    Object.assign(trucks(full)[2],{alive:false,convoyStatus:'lost'});
    full.convoy.lost=1;
    unload(full,0,true);unload(full,1,false);
    advance(full,18*hz-1);
    assert.equal(full.done,false);
    advance(full);
    assert.equal(full.convoy.delivered,2);
    assert.equal(full.winner,'orelia');
    const fallback=stage(1);
    for(const t of trucks(fallback).slice(1)) Object.assign(t,{alive:false,convoyStatus:'lost'});
    fallback.convoy.lost=2;
    advance(fallback);
    assert.equal(fallback.done,false);
    assert.match(campaignProgress(fallback),/0\/1/);
    unload(fallback,0,true);
    advance(fallback,18*hz);
    assert.equal(fallback.winner,'orelia');
    assert.equal(fallback.convoy.delivered,1);
    const stranded=createGameState(options(1));
    for(const t of trucks(stranded)) t.immobilized=true;
    advance(stranded);
    assert.equal(stranded.winner,'severia');
    const legacy=createGameState({autoStartBattle:true});
    legacy.convoy.lost=2;
    advance(legacy);
    assert.equal(legacy.winner,'severia');
  }
  if (mapId==='siversk') {
    for(const fuel of [1,2]) {
      const s=stage(2,fuel);
      const funded=['vl1','vl2'], lean=['vl6','vl4'];
      assert.deepEqual(campaignSites(2,fuel),fuel===2?funded:lean);
      occupy(s,...(fuel===2?lean:funded));
      advance(s);
      assert.equal(s.campaign.holdTicks,0);
      occupy(s,...(fuel===2?funded:lean));
      expectHold(s,25);
    }
  }
  if (mapId==='laurelgate') {
    const s=stage(3,2);
    // The original reported a win with three empty flags and Gate held
    // by the enemy. Even four flags without Gate must fail here.
    for (const v of s.vls.filter(v=>v.id!=='vl3')) Object.assign(v,{owner:'orelia',capture:100});
    place(s.units[0],s.vls[4]);
    advance(s);
    assert.equal(s.campaign.holdTicks,0);
    assert.match(campaignProgress(s),/Take Laurel Gate/);
    occupy(s,'vl3','vl5');
    expectHold(s,45);
    const opts=options(4,2);
    opts.campaign.buildings=[{id:'bunker_north_gate',hp:0},{id:'visitor_lodge_hq',hp:32}];
    const ret=createGameState(opts);
    assert.equal(ret.buildings.find(b=>b.id==='bunker_north_gate').state,'rubbled');
    assert.equal(ret.buildings.find(b=>b.id==='visitor_lodge_hq').state,'cutaway2');
    assert.equal(ret.vls[2].owner,'orelia');
    const {openingOrders}=require('./openingOrders.js');
    const {resolveObjectiveOrder}=require('./objectiveOrders.js');
    const orders=kind=>openingOrders(ret,'orelia',kind,[],new Set());
    const dig=orders('dig_in');
    assert.equal(dig.length,1);
    assert.equal(dig[0].objectiveId,'vl3');
    assert.equal(dig[0].unitIds.length,3);
    assert.ok(!orders('screen')[0].unitIds.includes(ret.units[2].id));
    const positions=resolveObjectiveOrder(ret,dig[0]);
    assert.equal(positions.length,3);
    assert.ok(positions.every(c=>c.buildingId!=='bunker_north_gate'));
    assert.ok(positions.find(c=>c.unitIds[0]===ret.units[2].id).facingYaw<0);
    assert.ok(ret.units.filter(u=>u.faction==='severia').every(u=>u.x<0 && !u.garrisonBuildingId));
    for(const u of ret.units.filter(u=>u.faction==='orelia')) {
      place(u,{x:380,z:70});
      u.holdFire=true;
    }
    for(let n=0;n<hz*120&&!ret.done;n++) stepGameState(ret,computeAiCommands(ret,'severia'));
    assert.equal(ret.winner,'severia');
    assert.equal(ret.campaign.lostTicks,25*hz);
    const guarded=createGameState(opts);
    guarded.units=guarded.units.filter(u=>u.faction==='orelia' || u.typeId==='sga_scout');
    const scout=guarded.units.at(-1);
    for(const u of guarded.units) u.holdFire=true;
    place(scout,{x:-360,z:10});
    occupy(guarded,'vl3');
    advance(guarded);
    assert.equal(guarded.campaign.holdTicks,0);
    place(scout,{x:-72,z:0});
    advance(guarded);
    assert.equal(guarded.campaign.holdTicks,1);
    place(scout,guarded.vls[2]);
    advance(guarded);
    assert.equal(guarded.campaign.holdTicks,0);
    place(scout,{x:-72,z:0});
    expectHold(guarded,90);
    const cleared=stage(4,1);
    occupy(cleared,'vl3');
    expectHold(cleared,10);
  }
}
