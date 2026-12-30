'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const {newCampaign,finishCampaign,writeCampaign,campaignOptions,validCampaignSetup} = require('./campaign.js');
const {campaignSites,campaignProgress,campaignObjective} = require('./campaignBattle.js');
const {openMission} = require('./campaignSession.js');
const {makeCheckpoint,restoreSave} = require('./soloSave.js');
const {computeAiCommands} = require('./aiCommander.js');
const {createGameState,stepGameState,computeStateHash,createReplayRecorder} = require('./simCore.js');

function afterConvoy(fuel) {
  let c = newCampaign();
  for(let i=0;i<2;i++) c=finishCampaign(c,{done:true,winner:'orelia',campaign:{chapter:i},
    convoy:{delivered:fuel}, units:c.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',
      alive:true,aliveCount:u.soldiers}))});
  return c;
}
function field(fuel) {
  const opts=campaignOptions(afterConvoy(fuel));
  assert.ok(validCampaignSetup(opts));
  const s=createGameState(opts);
  stepGameState(s,[{cmd:'START_BATTLE',faction:'orelia'}]);
  return s;
}
const flag=(s,id)=>s.vls.find(v=>v.id===id);
const own=v=>Object.assign(v,{owner:'orelia',capture:100});
for (const fuel of [1,2]) {
  const route=fuel===2?'vl1':'vl6';
  test('relief '+fuel+' · one surviving team can move off the crossing and win on the Flats capture tick',()=>{
    const s=field(fuel);
    const u=s.units.find(u=>u.typeId==='otf_rifle');
    s.units=[u];
    assert.deepEqual(campaignSites(2,fuel,s.campaign.relief),[route,'vl3']);
    assert.match(campaignObjective(2,fuel,true),/Town Square Flats/);
    const site=flag(s,route), flats=flag(s,'vl3');
    own(site);
    own(flag(s,fuel===2?'vl2':'vl4'));
    Object.assign(u,{x:flats.x,z:flats.z});
    stepGameState(s);
    assert.equal(site.guarded,false);
    assert.equal(s.done,false);
    assert.equal(campaignProgress(s),'Relieve Flats');
    flats.capture=64.99;
    stepGameState(s);
    assert.equal(s.winner,'orelia');
    assert.equal(s.campaign.holdTicks,0);
    assert.match(s.winReason,/Flats relieved/);
  });
  test('relief '+fuel+' · an enemy on a friendly-colored crossing blocks victory until clear',()=>{
    const s=field(fuel);
    const v=flag(s,route);
    const foe=s.units.find(u=>u.typeId==='sga_rifle');
    Object.assign(foe,{x:v.x,z:v.z});
    s.vls.forEach(own);
    stepGameState(s);
    assert.equal(s.done,false);
    assert.equal(v.owner,'orelia');
    assert.match(campaignProgress(s),/^Clear /);
    s.units=s.units.filter(u=>u.faction==='orelia');
    stepGameState(s);
    assert.equal(s.winner,'orelia');
    assert.ok(!s.vls.some(v=>v.guarded));
  });
}
for (const legacy of [false,true]) test('Siversk checkpoint restores '+(legacy?'guard rules':'relief orders')+' with identical hash',()=>{
  const db=new Map();
  const storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
  const c=writeCampaign(storage,afterConvoy(2));
  const req={chapter:2,map:'siversk',revision:c.revision};
  const session=openMission(storage,req);
  session.activate();
  const opts=structuredClone(session.options);
  if (legacy) delete opts.campaign.relief;
  const s=createGameState(opts), rec=createReplayRecorder(opts);
  const start=[{cmd:'START_BATTLE',faction:'orelia'}];
  rec.record(1,start);
  stepGameState(s,start);
  session.save(makeCheckpoint(s,rec,{commands:[],starts:[]},[],[],[]));
  const second=openMission(storage,{...req,resume:true});
  const restored=restoreSave(second.checkpoint);
  assert.equal(computeStateHash(restored),computeStateHash(s));
  assert.equal(!!restored.campaign.relief,!legacy);
  assert.equal(openMission(storage,req).options.campaign.relief,true);
});

test('only confirmed flanking contact can draw the resting MG off the north ramp',()=>{
  function plan(x,spotted) {
    const s=field(2);
    s.tick=13+35*38;
    s.timeSec=s.tick/30;
    const mg=s.units.find(u=>u.typeId==='sga_support');
    Object.assign(s.units[1],{x,z:-82,spottedBySeveria:spotted});
    return computeAiCommands(s,'severia').find(c=>c.unitIds?.includes(mg.id));
  }
  const unseen=plan(-200,false);
  assert.deepEqual(plan(270,false),unseen);
  assert.ok(unseen.z < -50 && Math.abs(unseen.x)<60);
  const react=plan(-200,true);
  assert.ok(react.x < -50 && react.z < -100);
});
