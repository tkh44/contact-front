'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {newCampaign,campaignOptions,finishCampaign,validCampaignSetup,writeCampaign,readCampaign}=require('./campaign.js');
const {rewindCampaign,swapCampaign}=require('./campaignRewind.js');
const {buildings}=require('./laurelGateData.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,stepReplayPlayback}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');
const {makeCheckpoint,restoreSave,validateCheckpoint}=require('./soloSave.js');
const {validRecording}=require('./replaySession.js');
const {attritionBrief}=require('./campaignAttrition.js');

function victory(c,soldiersLost=0) {
  return finishCampaign(c,{done:true,winner:'orelia',campaign:{chapter:c.chapter},convoy:{delivered:2},
    factions:{severia:{stats:{soldiersLost}}},
    buildings:buildings.map(b=>({id:b.id,hp:b.maxHp})),craters:[{x:120,z:220,radius:1.85}],
    units:c.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))});
}
const assault=()=>victory(victory(victory(newCampaign())));
const enemy=s=>s.units.filter(u=>u.faction==='severia');

test('Gate losses thin the second wave alone, with no false kills or lost vehicles on the new day',()=>{
  const c=assault();
  const full=createGameState(campaignOptions(victory(c)));
  for (const [losses,shortfall] of [[0,0],[5,0],[6,1],[12,2],[18,3],[24,4],[30,5],[57,5]]) {
    const ret=victory(c,losses);
    assert.equal(ret.enemyShortfall??0,shortfall);
    const opts=campaignOptions(ret);
    assert.ok(validCampaignSetup(opts));
    const s=createGameState(opts);
    const stats=s.factions.severia.stats;
    assert.equal(stats.soldiersInitial,full.factions.severia.stats.soldiersInitial-shortfall);
    assert.equal(stats.soldiersInitial,enemy(s).filter(u=>!u.isVehicle).reduce((n,u)=>n+u.aliveCount,0));
    assert.equal(stats.soldiersLost,0);
    assert.equal(s.factions.orelia.stats.killsInfantry,0);
    assert.deepEqual(s.events,[]);
    assert.deepEqual(enemy(s).map(u=>u.id),enemy(full).map(u=>u.id));
    for (const [i,u] of enemy(s).entries()) {
      const original=enemy(full)[i];
      if (![7,8].includes(i)) {
        assert.equal(u.hp,original.hp);
        assert.equal(u.aliveCount,original.aliveCount);
      } else {
        assert.ok(u.aliveCount>=u.maxCount*.65);
        assert.equal(u.hp,u.aliveCount*100);
        assert.equal(u.aliveCount,u.soldiers.filter(soldier=>soldier.alive).length);
      }
    }
  }
  assert.match(attritionBrief(1),/1 soldier short/);
  assert.match(attritionBrief(5),/5 soldiers short/);
});
test('only accepted gate results affect a return or rewind, including timeline swaps and old saves',()=>{
  const c=assault();
  assert.equal(victory(newCampaign(),42).enemyShortfall,undefined);
  assert.equal(finishCampaign(c,{done:true,winner:'severia',campaign:{chapter:3}}),c);
  const ret=victory(c,22);
  const db={data:null,getItem(){return this.data;},setItem(k,d){this.data=d;}};
  writeCampaign(db,ret);
  const rewind=rewindCampaign(readCampaign(db),3);
  assert.equal(rewind.enemyShortfall,undefined);
  const improved=victory(rewind,39);
  assert.equal(campaignOptions(improved).campaign.enemyShortfall,5);
  assert.equal(campaignOptions(swapCampaign(improved)).campaign.enemyShortfall,3);
  const complete=victory(ret);
  assert.equal(complete.enemyShortfall,undefined);
  assert.deepEqual(campaignOptions(complete,4),campaignOptions(ret));
  const old=campaignOptions(victory(c,0));
  assert.ok(!('enemyShortfall' in old.campaign));
  assert.ok(validCampaignSetup(old));
});
for(const legacy of [false,true]) test((legacy?'legacy ':'')+'return checkpoints and JSON replays snapshot the same damaged reserve and shell cover',()=>{
  const opts=campaignOptions(victory(assault(),30));
  if(legacy) opts.autoStartBattle=true;
  const state=createGameState(opts);
  const recorder=createReplayRecorder(opts);
  if(!legacy) {
    assert.equal(state.phase,'deploy');
    const formation=[{cmd:'APPLY_DEPLOY_PRESET',faction:'orelia',presetId:'plan_main'}];
    recorder.record(1,formation);
    stepGameState(state,formation);
  }
  for(let i=0;i<1080 && !state.done;i++){
    const orders=state.phase==='deploy' ? [{cmd:'START_BATTLE',faction:'orelia'}] : computeAiCommands(state,'severia');
    recorder.record(state.tick+1,orders);
    stepGameState(state,orders);
  }
  const checkpoint=JSON.parse(JSON.stringify(makeCheckpoint(state,recorder,{commands:[],starts:[]},[],[],[])));
  assert.ok(validateCheckpoint(checkpoint));
  assert.equal(computeStateHash(restoreSave(checkpoint)),computeStateHash(state));
  const replay=JSON.parse(JSON.stringify(recorder.finalize(state)));
  assert.ok(validRecording(replay));
  assert.equal(computeStateHash(stepReplayPlayback(replay,state.tick)),replay.finalHash);
  replay.initialOpts.campaign.enemyShortfall=500;
  assert.ok(!validRecording(replay));
  checkpoint.history.initialOpts.campaign.enemyShortfall=0;
  assert.equal(validateCheckpoint(checkpoint),null);
});
test('stale or malformed shortfalls cannot weaken any other mission',()=>{
  const c=assault(), ret=victory(c);
  for(const [run,n] of [[c,1],[ret,0],[ret,-1],[ret,6],[ret,1.4],[ret,'3'],[ret,null],[ret,{}]]) {
    const opts=campaignOptions(run);
    opts.campaign.enemyShortfall=n;
    assert.equal(validCampaignSetup(opts),false);
    assert.throws(()=>createGameState(opts),/reserve strength/);
  }
});
