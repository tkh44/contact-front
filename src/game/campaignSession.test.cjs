'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'orchard';
require('./runSimCli.js');
const { newCampaign, readCampaign, writeCampaign, campaignKey } = require('./campaign.js');
const { fieldSave, openMission } = require('./campaignSession.js');
const { makeCheckpoint, restoreSave, saveKey } = require('./soloSave.js');
const { validRecording } = require('./replaySession.js');
const { stepGameState, createGameState, createReplayRecorder, computeStateHash,
  MAX_BATTLE_TICKS, stepReplayPlayback } = require('./simCore.js');
const { computeAiCommands } = require('./aiCommander.js');

function setup() {
  const data=new Map([[saveKey,'original skirmish']]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  writeCampaign(storage,newCampaign());
  function launch(resume=false) {
    const session=openMission(storage,{map:'orchard',chapter:0,revision:readCampaign(storage).revision,resume});
    session.activate();
    return session;
  }
  return {storage,launch};
}

function start(session) {
  const state=createGameState(session.options);
  const recorder=createReplayRecorder(session.options);
  const commands=[{cmd:'START_BATTLE',faction:'orelia'}];
  recorder.record(1,commands);
  stepGameState(state,commands);
  return {state,recorder};
}

test('campaign checkpoint resumes the precise field and protects both save slots from stale tabs',()=>{
  const {storage,launch}=setup();
  const first=launch();
  const {state,recorder}=start(first);
  const checkpoint=makeCheckpoint(state,recorder,{commands:[],starts:[]},[],[],[]);
  first.save(checkpoint);
  const second=launch(true);
  assert.equal(computeStateHash(restoreSave(second.checkpoint)),computeStateHash(state));
  assert.throws(()=>first.save(checkpoint),/Another session/);
  first.discard();
  assert.equal(fieldSave(storage).tick,state.tick);
  second.settle({...state,done:true,winner:'severia'});
  assert.equal(fieldSave(storage),null);
  assert.equal(readCampaign(storage).chapter,0);
  assert.equal(storage.getItem(saveKey),'original skirmish');
});

test('ordered advance earns one result, verified replay and reversible retry',()=>{
  const {storage,launch}=setup();
  const session=launch();
  const {state,recorder}=start(session);
  const movers=state.units.filter(u=>u.faction==='orelia'&&!u.typeId.includes('mortar'));
  while (!state.done && state.tick<3600) {
    const commands=state.tick===1 || state.tick%900===0 ? movers.filter(u=>u.alive).map((u,i)=>({
      cmd:'ORDER_UNITS',unitIds:[u.id],faction:'orelia',orderType:'ATTACK_MOVE',
      x:(i-2)*4,z:(i%2?1:-1)*4
    })) : [];
    commands.push(...computeAiCommands(state,'severia'));
    recorder.record(state.tick+1,commands);
    stepGameState(state,commands);
  }
  assert.equal(state.winner,'orelia');
  const replay=recorder.finalize(state);
  assert.ok(validRecording(replay));
  assert.equal(computeStateHash(stepReplayPlayback(replay,state.tick)),replay.finalHash);
  assert.ok(validRecording({...replay,finalTick:MAX_BATTLE_TICKS+1}));
  const malformed=structuredClone(replay);
  malformed.initialOpts.campaign.roster[0].name='<b>untrusted</b>';
  assert.equal(validRecording(malformed),false);
  session.settle(state);
  const accepted=readCampaign(storage);
  assert.equal(accepted.chapter,1);
  assert.ok(accepted.points>0);
  const proposal=launch();
  proposal.settle(state);
  assert.equal(proposal.accepted,false);
  assert.deepEqual(readCampaign(storage),accepted);
  proposal.discard();
  const retry=launch();
  retry.settle(state);
  assert.deepEqual(readCampaign(storage),accepted);
  retry.accept();
  retry.accept();
  assert.equal(readCampaign(storage).points,accepted.points);
  assert.notEqual(readCampaign(storage).revision,accepted.revision);
});

test('failed writes can be retried and a stale outcome cannot replace a newer operation',()=>{
  const {storage,launch}=setup();
  const session=launch();
  const {state}=start(session);
  const win={...state,done:true,winner:'orelia'};
  const set=storage.setItem;
  storage.setItem=()=>{throw new Error('no space')};
  assert.throws(()=>session.settle(win),/no space/);
  assert.equal(readCampaign(storage).chapter,0);
  storage.setItem=set;
  session.accept();
  const retry=launch();
  retry.settle(win);
  writeCampaign(storage,readCampaign(storage));
  const later=storage.getItem(campaignKey);
  assert.throws(()=>retry.accept(),/Another session/);
  assert.equal(storage.getItem(campaignKey),later);
});
