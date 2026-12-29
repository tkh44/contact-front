'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,stepReplayPlayback,seekCoverPoints}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');
const {isInsideBuilding}=require('./buildingFootprint.js');
const {computeMicroCoverSpots}=require('./microCover.js');
const {tacticalPreview}=require('./tacticalPreview.js');
const {rememberWreck,wreckAt}=require('./wreckCover.js');

test('rotated wrecks fit crews on the sheltered edge and never reveal a hidden loss',()=>{
  const s=createGameState({autoStartBattle:true});
  const hull={id:'h',modelKey:'tank',x:0,z:180,hullYaw:Math.PI/2};
  rememberWreck(s,hull,'orelia');
  rememberWreck(s,hull,'orelia');
  const w=wreckAt(s,0,180);
  assert.equal(s.wrecks.orelia.length,1);
  assert.equal(wreckAt(s,0,180,'severia'),null);
  assert.equal(wreckAt(s,0,190),null);
  const spots=computeMicroCoverSpots(s,0,177,0,6);
  assert.ok(spots.some(p=>p.coverKind==='wreck' && p.z<180));
  assert.ok(spots.every(p=>!isInsideBuilding(w,p.x,p.z)));
  const group=s.units.filter(u=>u.faction==='orelia'&&!u.isVehicle).slice(0,1);
  const p=seekCoverPoints(s,group,0,180).get(group[0].id);
  assert.equal(p.cover,.56);
  assert.ok(!isInsideBuilding(w,p.x,p.z,1));
  const ctx=new Proxy({}, {get:()=>()=>{}});
  const labels=[];
  for(const mode of [null,'SEEK_COVER']) tacticalPreview(ctx,s,group,mode,hull,[],(x,z)=>({x,y:z}),(_,label)=>labels.push(label));
  assert.equal(labels.length,2);
  for (const label of labels) assert.match(label,/wreck.*high cover/i);
  assert.doesNotMatch(labels[0],/K to seek/);
  const hover=()=>tacticalPreview(ctx,s,group,null,hull,[],(x,z)=>({x,y:z}),(_,label)=>labels.push(label),true);
  hover();
  assert.match(labels.at(-1),/K to seek/);
  w.cover=.48;
  Object.assign(group[0],{x:p.x,z:p.z,coverQuality:'high'});
  hover();
  assert.equal(labels.at(-1),'Wreck · Medium base · Squad high');
});

test('a tape from before wreck cover keeps its original rules',()=>{
  const {wreckVersion,...old}=createReplayRecorder().initialOpts;
  assert.equal(wreckVersion,2);
  const s=createGameState(old);
  assert.equal(s.wreckVersion,1);
  rememberWreck(s,{id:'target',x:0,z:180},'orelia');
  assert.equal(s.wrecks,undefined);
});

test('a Siversk firefight leaves usable wreck cover and the tape restores identical stations',()=>{
  const opts={autoStartBattle:true,movementVersion:2,seed:2026};
  const s=createGameState(opts), rec=createReplayRecorder(opts);
  let squad, wreck;
  while (!s.done && s.tick<3600) {
    const commands=[...computeAiCommands(s,'orelia'),...computeAiCommands(s,'severia')];
    if (!squad) for (const w of s.wrecks?.orelia || []) {
      const dist=u=>Math.hypot(u.x-w.x,u.z-w.z);
      const u=s.units.filter(u=>u.alive && u.faction==='orelia' && !u.carrierId &&
        !u.isVehicle && !u.crewWeapon && !u.garrisonBuildingId).sort((a,b)=>dist(a)-dist(b))[0];
      if (!u || dist(u)>70 || seekCoverPoints(s,[u],w.x,w.z).get(u.id)?.cover!==w.cover) continue;
      squad=u;
      wreck=w;
      commands.push({cmd:'ORDER_UNITS',faction:u.faction,orderType:'SEEK_COVER',unitIds:[u.id],x:w.x,z:w.z});
      break;
    }
    if(commands.length) rec.record(s.tick+1,commands);
    stepGameState(s,commands);
    if(squad?.soldiers.some(v=>v.coverKind==='wreck') && squad.cover>=wreck.cover) break;
  }
  assert.ok(squad?.alive && squad.cover>=wreck.cover);
  assert.ok(!s.units.find(u=>u.id===wreck.id).alive);
  const placed=u=>u.soldiers.filter(v=>v.alive&&v.coverKind==='wreck').map(v=>[v.worldX,v.worldZ]);
  assert.ok(placed(squad).length);
  const replay=stepReplayPlayback(JSON.parse(JSON.stringify(rec.finalize(s))),s.tick);
  assert.equal(computeStateHash(replay),computeStateHash(s));
  assert.deepEqual(replay.wrecks,s.wrecks);
  assert.deepEqual(placed(replay.units.find(u=>u.id===squad.id)),placed(squad));
});

test('campaign save and player takeover keep the original wreck generation',()=>{
  const {campaignOptions,newCampaign}=require('./campaign.js');
  const {forkCheckpoint,validRecording}=require('./replaySession.js');
  const {restoreSave,validateCheckpoint}=require('./soloSave.js');
  for(const v of [1,2]) {
    const opts=campaignOptions({...newCampaign(),chapter:2,fuel:1});
    if(v===1) opts.wreckVersion=1;
    const s=createGameState(opts), recorder=createReplayRecorder(opts);
    const start=[{cmd:'START_BATTLE',faction:'orelia'}];
    recorder.record(1,start);
    stepGameState(s,start);
    for(let i=0;i<6;i++) stepGameState(s);
    const source=JSON.parse(JSON.stringify(recorder.finalize(s)));
    if(v===1) delete source.initialOpts.wreckVersion;
    assert.ok(validRecording(source));
    const at=stepReplayPlayback(source,5);
    const cp=forkCheckpoint(source,at,[at.units[0].id]);
    const live=restoreSave(validateCheckpoint(cp));
    assert.equal(live.wreckVersion,v);
    const branch=createReplayRecorder(cp.history.initialOpts);
    branch.frames=cp.history.frames;
    assert.equal(branch.initialOpts.wreckVersion,v);
    const order=[{cmd:'ORDER_UNITS',faction:'orelia',unitIds:[live.units[0].id],orderType:'MOVE',x:0,z:180}];
    branch.record(6,order);
    stepGameState(live,order);
    assert.equal(computeStateHash(stepReplayPlayback(branch.finalize(live),6)),computeStateHash(live));
  }
});
