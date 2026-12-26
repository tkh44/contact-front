'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {EARTHWORKS,earthworkAt,earthworkSpots,excavation}=require('./earthworks.js');
const {createGameState,seekCoverPoints,getCoverPreviewSpots,computeStateHash,stepGameState,createReplayRecorder,stepReplayPlayback}=require('./simCore.js');
const {updateFences}=require('./paddocks.js');
const {drawSmokedDeck}=require('./tacticalPreview.js');

test('both banks have usable ditch cover between an open field and a trench',()=>{
  const state=createGameState({autoStartBattle:true});
  const ditches=EARTHWORKS.filter(w=>w.kind==='ditch');
  assert.equal(ditches.length,4);
  for (const side of [-1,1]) {
    const bank=ditches.filter(w=>w.z*side>0);
    assert.equal(bank.length,2);
    const team=state.units.find(u=>u.typeId===(side>0?'otf_rifle':'sga_rifle'));
    for (const ditch of bank) {
      const point=seekCoverPoints(state,[team],ditch.x,ditch.z).get(team.id);
      // K may prefer stronger cover in a nearby wood. A direct order
      // to the surveyed floor must always seat the section in the cut.
      assert.ok(point.cover>=ditch.cover);
      const placed=getCoverPreviewSpots(state,ditch.x,ditch.z,0,12);
      assert.ok(placed.every(p=>p.coverKind==='ditch' && p.coverQuality==='medium'));
      if (point.cover===ditch.cover) assert.equal(earthworkAt(point.x,point.z),ditch);
      assert.ok(excavation(ditch.x,ditch.z)>-.68);
      const slots=earthworkSpots(ditch,12);
      assert.equal(slots.length,12);
      for (const p of slots) assert.equal(earthworkAt(p.x,p.z),ditch);
    }
  }
});

test('smoke traces only the obscured part of a bridge, regardless of overlapping clouds',()=>{
  const lines=[];
  const ctx={save(){},restore(){},beginPath(){},stroke(){},setLineDash(){},
    moveTo(x,y){lines.push([x,y])},lineTo(x,y){lines.push([x,y])}};
  const project=(x,z)=>({x,y:z});
  drawSmokedDeck(ctx,[{x:65,z:0,radius:24}],project);
  assert.equal(lines.length,0);
  const cloud={x:0,z:0,radius:10};
  drawSmokedDeck(ctx,[cloud,cloud],project);
  assert.deepEqual(lines,[[-9.2,-13],[-9.2,13],[9.2,-13],[9.2,13]]);
  lines.length=0;
  drawSmokedDeck(ctx,[{x:276,z:44,radius:15}],project);
  assert.deepEqual(lines.map(p=>p[1]),[26,48,26,48]);
});

test('rail breaks respect contact visibility, only moving vehicles and explosive impacts break bays',()=>{
  const tank={x:-122,z:210,alive:true,isVehicle:true,spottedBySeveria:true,speed:0};
  const state={tick:3,events:[],units:[tank]};
  updateFences(state);
  assert.equal(state.brokenRails,undefined);
  tank.speed=3;
  updateFences(state);
  assert.equal(Object.keys(state.brokenRails.orelia).length,0);
  assert.ok(Object.keys(state.brokenRails.severia).length>=1);
  state.events=[{type:'EXPLOSION',x:-122,z:210,radius:10}];
  state.tick=4;
  updateFences(state);
  assert.equal(Object.keys(state.brokenRails.orelia).length,7);
  assert.ok(Object.values(state.brokenRails.severia).includes(3));
  assert.ok(Object.values(state.brokenRails.orelia).every(t=>t===4));
});

test('a vehicle order through timber is repeatable on replay and rewind',()=>{
  const opts={seed:2026,autoStartBattle:true};
  const s=createGameState(opts),recorder=createReplayRecorder(opts);
  const tank=s.units.find(u=>u.typeId==='otf_tank');
  const commands=[{cmd:'ORDER_UNITS',faction:'orelia',unitIds:[tank.id],orderType:'MOVE',x:-145,z:201}];
  recorder.record(1,commands);
  stepGameState(s,commands);
  while (s.tick<1500 && !s.done) stepGameState(s);
  assert.ok(Object.keys(s.brokenRails?.orelia||{}).length);
  const history=recorder.finalize(s);
  const end=stepReplayPlayback(history,s.tick);
  assert.deepEqual(end.brokenRails,s.brokenRails);
  assert.equal(stepReplayPlayback(history,0,end).brokenRails,undefined);
});

test('legacy Seek Cover does not discover a future drainage cut on playback or resume',()=>{
  const opts={mapId:'siversk',ruleset:3,fordVersion:2,seed:2026,autoStartBattle:true,
    playerFaction:'orelia',oreliaLoadout:['otf_scout'],severiaLoadout:['sga_scout']};
  const commands=[{cmd:'ORDER_UNITS',orderType:'SEEK_COVER',unitIds:['orelia_1'],faction:'orelia',x:-290,z:144}];
  const recorded={initialOpts:opts,frames:[[1,commands]]};
  const previous=stepReplayPlayback(recorded,1800);
  assert.equal(computeStateHash(previous),'0x04C12FD4');
  const resumed=createReplayRecorder(opts);
  resumed.record(1,commands);
  const current=createGameState({autoStartBattle:true});
  assert.equal(earthworkAt(-299,144,current)?.kind,'ditch');
  assert.equal(earthworkAt(-299,144,previous),null);
  assert.equal(computeStateHash(stepReplayPlayback(resumed.toJSON(),1800)),'0x04C12FD4');
});
