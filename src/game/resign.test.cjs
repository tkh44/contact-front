const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,createReplayRecorder,stepReplayPlayback}=require('./simCore.js');
const {campaignOptions,newCampaign}=require('./campaign.js');
const {validRecording,forkCheckpoint}=require('./replaySession.js');

for (const opts of [{playerFaction:'orelia'},{playerFaction:'severia'},campaignOptions(newCampaign())]) {
  const side=opts.playerFaction;
  test((opts.campaign?'campaign':side)+' can export, rewind and replay a resignation before any shots',()=>{
    const options={...opts,battlefieldVersion:4,autoStartBattle:false};
    const s=createGameState(options), tape=createReplayRecorder(options);
    const start=[{cmd:'START_BATTLE',faction:side}];
    tape.record(1,start);
    stepGameState(s,start);
    const before=computeStateHash(s);
    const stop=[{cmd:'RESIGN',faction:side}];
    tape.record(2,stop);
    stepGameState(s,stop);
    assert.equal(s.tick,2);
    assert.equal(s.winReason,'resigned');
    assert.equal(s.phase,'ended');
    assert.equal(s.winner,side==='orelia'?'severia':'orelia');
    assert.equal(s.events.length,0);
    const source=JSON.parse(JSON.stringify(tape.finalize(s)));
    assert.ok(validRecording(source));
    const end=stepReplayPlayback(source,2);
    assert.ok(end.done);
    assert.equal(computeStateHash(end),source.finalHash);
    const old=stepReplayPlayback(source,1,end);
    assert.equal(computeStateHash(old),before);
    assert.equal(forkCheckpoint(source,old,[]).history.frames.length,1);
  });
}

test('deployment and the other side cannot resign the player',()=>{
  const s=createGameState({playerFaction:'orelia'});
  stepGameState(s,[{cmd:'RESIGN',faction:'orelia'}]);
  assert.equal(s.phase,'deploy');
  stepGameState(s,[{cmd:'START_BATTLE',faction:'orelia'}]);
  stepGameState(s,[{cmd:'RESIGN',faction:'severia'}]);
  assert.equal(s.phase,'battle');
});
