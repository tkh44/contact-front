'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {newCampaign,campaignOptions,finishCampaign,validCampaignSetup,writeCampaign,readCampaign}=require('./campaign.js');
const {rewindCampaign,swapCampaign}=require('./campaignRewind.js');
const {recordShellCrater}=require('./shellCraters.js');
const {buildings}=require('./laurelGateData.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,stepReplayPlayback}=require('./simCore.js');

function win(c,craters=[]) {
  return finishCampaign(c,{done:true,winner:'orelia',campaign:{chapter:c.chapter},convoy:{delivered:2},
    buildings:buildings.map((b,i)=>({id:b.id,hp:i?b.maxHp:0})),craters,
    units:c.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))});
}
const assault=()=>win(win(win(newCampaign())));
const hole={x:120,z:220,radius:1.85};
test('the return restores intact shell cover, rubble and deterministic replay after a timeline swap',()=>{
  const c=assault(), battle=createGameState(campaignOptions(c));
  recordShellCrater(battle,hole.x,hole.z,82,'mortar_he');
  assert.equal(battle.craters.length,1);
  const ret=win(c,battle.craters);
  battle.craters[0].x=0;
  assert.deepEqual(ret.craters,[hole]);
  const db={data:null,getItem(){return this.data;},setItem(k,d){this.data=d;}};
  writeCampaign(db,ret);
  const rewound=rewindCampaign(readCampaign(db),3);
  assert.equal(campaignOptions(rewound).campaign.craters,undefined);
  const opts=campaignOptions(swapCampaign(rewound));
  assert.ok(validCampaignSetup(opts));
  const s=createGameState(opts);
  assert.equal(s.buildings[0].state,'rubbled');
  assert.deepEqual(s.craters,[{...hole,id:'overnight_0',cover:.42}]);
  const rec=createReplayRecorder(opts);
  for(let i=0;i<45;i++) stepGameState(s);
  const replay=JSON.parse(JSON.stringify(rec.finalize(s)));
  assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),computeStateHash(s));
  assert.deepEqual(campaignOptions(win(ret),4).campaign.craters,[hole]);
});

test('no craters on the wrong map, old saves load, invalid return snapshots cannot add cover',()=>{
  assert.equal(win(newCampaign(),[hole]).craters,undefined);
  const c=assault();
  const old=campaignOptions(win(c));
  assert.ok(validCampaignSetup(old));
  assert.deepEqual(createGameState(old).craters,[]);
  const bad=campaignOptions(c);
  bad.campaign.craters=[hole];
  assert.equal(validCampaignSetup(bad),false);
  for (const list of [[{...hole,x:999}],[{...hole,radius:50}],Array(97).fill(hole),[null]]) {
    old.campaign.craters=list;
    assert.equal(validCampaignSetup(old),false);
    assert.throws(()=>createGameState(old));
  }
});
