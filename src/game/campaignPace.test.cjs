'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
let JSDOM;
try { ({JSDOM}=require('jsdom')); }
catch (e) { if (e.code!=='MODULE_NOT_FOUND') throw e; }
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {newCampaign,campaignOptions,finishCampaign,validCampaignSetup,writeCampaign,readCampaign}=require('./campaign.js');
const {rewindCampaign,swapCampaign}=require('./campaignRewind.js');
const {mountCampaignHQ}=require('./campaignHQ.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,stepReplayPlayback,SIM_TICK_RATE:hz}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');
const {makeCheckpoint,restoreSave,validateCheckpoint}=require('./soloSave.js');
const {validRecording}=require('./replaySession.js');

function launch(slow) {
  const c=newCampaign();
  if (slow) c.slowOrders=true;
  return {...campaignOptions(c),autoStartBattle:true};
}

test('the alternative tempo preserves equipment, firing stats and the opening, then spaces planning slots',()=>{
  const standard=launch(false);
  assert.ok(!('slowOrders' in standard.campaign));
  const a=createGameState(standard), b=createGameState(launch(true));
  assert.deepEqual(a.units,b.units);
  assert.deepEqual(a.factions,b.factions);
  let normal=0, slower=0;
  for (let i=0;i<120*hz;i++){
    a.tick=b.tick=i;
    a.timeSec=b.timeSec=i/hz;
    const p=computeAiCommands(a,'severia'), q=computeAiCommands(b,'severia');
    if (i<25*hz) assert.deepEqual(q,p);
    if (i<60*hz) continue;
    if (p.length) normal++;
    if (q.length) {
      slower++;
      assert.equal((i+22)%105,0);
    }
    assert.deepEqual(computeAiCommands(a,'orelia'),computeAiCommands(b,'orelia'));
  }
  assert.ok(normal>=50 && slower>=16 && slower<=18);
});

test('older saves retain standard orders and a rewind restores the actual chapter setting',()=>{
  const db={value:null,getItem(){return this.value;},setItem(k,d){this.value=d;}};
  const original=newCampaign();
  writeCampaign(db,original);
  const old=readCampaign(db);
  assert.deepEqual(campaignOptions(old),campaignOptions(newCampaign()));
  const run={...old,slowOrders:true};
  const next=finishCampaign(run,{done:true,winner:'orelia',campaign:{chapter:0},
    units:run.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))});
  assert.ok(next.slowOrders);
  delete next.slowOrders;
  writeCampaign(db,next);
  const rewind=rewindCampaign(readCampaign(db),0);
  assert.equal(campaignOptions(rewind).campaign.slowOrders,true);
  assert.equal(campaignOptions(swapCampaign(rewind)).campaign.slowOrders,undefined);
  for (const invalid of [0,1,'rapid',{},null]) {
    const opts=campaignOptions(run);
    opts.campaign.slowOrders=invalid;
    assert.equal(validCampaignSetup(opts),false);
    assert.throws(()=>createGameState(opts),/command pace/);
  }
});

test('slower orders survive checkpoints and replay without running the planner in playback',()=>{
  const opts=campaignOptions({...newCampaign(),slowOrders:true}), s=createGameState(opts);
  const rec=createReplayRecorder(opts);
  for (let i=0;i<75*hz;i++) {
    const orders=i===0 ? [{cmd:'START_BATTLE',faction:'orelia'}] : computeAiCommands(s,'severia');
    rec.record(s.tick+1,orders);
    stepGameState(s,orders);
  }
  const save=JSON.parse(JSON.stringify(makeCheckpoint(s,rec,{commands:[],starts:[]},[],[],[])));
  assert.ok(validateCheckpoint(save));
  const loaded=restoreSave(save);
  assert.equal(loaded.campaign.slowOrders,true);
  assert.equal(computeStateHash(loaded),computeStateHash(s));
  const replay=JSON.parse(JSON.stringify(rec.finalize(s)));
  assert.ok(validRecording(replay));
  assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),replay.finalHash);
});

test('HQ changes pace before deployment, keeps keyboard focus and locks a live checkpoint',
  {skip:!JSDOM && 'Optional browser fixture needs jsdom'},t=>{
  const dom=new JSDOM('<main></main>',{url:'https://example.org/'});
  t.after(()=>dom.window.close());
  const root=dom.window.document.querySelector('main');
  const db=dom.window.localStorage;
  const open=checkpoint=>mountCampaignHQ(root,{checkpoint,onClose(){},onLaunch(){}});
  const close=open();
  const select=name=>root.querySelector('[data-pace="'+name+'"]');
  assert.equal(select('standard').getAttribute('aria-pressed'),'true');
  select('slow').click();
  assert.equal(readCampaign(db).slowOrders,true);
  assert.equal(root.ownerDocument.activeElement,select('slow'));
  select('standard').click();
  assert.equal(readCampaign(db).slowOrders,undefined);
  select('slow').click();
  const {revision}=readCampaign(db);
  close();
  open({chapter:0,tick:100,revision});
  assert.equal(root.querySelector('[data-pace]'),null);
  assert.match(root.querySelector('.hq-pace').textContent,/Slower/);
});
