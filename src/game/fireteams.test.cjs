const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {soloRules}=require('./soloRules.js');
const {getElevationAt}=require('./mapData.js');
const {rifleBurst}=require('./rifleSection.js');
const {makeCheckpoint,restoreSave}=require('./soloSave.js');
const opts={...soloRules('siversk'),seed:2026,autoStartBattle:false,
  oreliaLoadout:['otf_rifle','otf_command'],severiaLoadout:['sga_rifle']};
const order=(unit,cmd='DEPLOY_SPLIT')=>({cmd,unitId:unit.id,faction:unit.faction});

for (const faction of ['orelia','severia']) test(faction+' detaches the existing files and reunites at Alpha',()=>{
  const state=createGameState({...opts,playerFaction:faction});
  const a=state.units.find(t=>t.faction===faction);
  const original=structuredClone(a);
  stepGameState(state,[order(a)]);
  const b=state.units.find(t=>t.id===a.pairedId);
  assert.equal(b.pairedId,a.id);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=10);
  for (const t of [a,b]) {
    assert.equal(t.maxCount,6);
    assert.equal(t.soldiers.filter(s=>s.role==='mg').length,1);
    assert.equal(t.ammo,t.soldiers.reduce((n,s)=>n+s.bursts,0));
    const shot=rifleBurst(t,t.soldiers);
    assert.deepEqual([shot.interval,shot.damage,shot.pressure],[1,1,1]);
    assert.ok(t.soldiers.every((s,i)=>s.index===i));
  }
  for(const field of ['hp','ammo','rockets','assaultCharges','grenades','smokeCharges','cost'])
    assert.equal(a[field]+b[field],original[field]);
  assert.equal([a,b].filter(t=>t.soldiers[t.medicIndex]?.medic).length,1);
  b.carrierId='test';
  stepGameState(state,[order(a,'DEPLOY_REJOIN')]);
  assert.equal(a.maxCount,6);
  b.carrierId=null;
  stepGameState(state,[order(b,'DEPLOY_REJOIN')]);
  assert.ok(!state.units.includes(b));
  assert.equal(a.maxCount,12);
  assert.equal(a.name,original.name);
  assert.equal(a.medicIndex,original.medicIndex);
  assert.deepEqual(a.soldiers.map(s=>s.id),original.soldiers.map(s=>s.id));
});

test('independent Bravo orders survive replay and checkpoint reconstruction, with no battle roster edits',()=>{
  const state=createGameState(opts),rec=createReplayRecorder(opts),a=state.units[0];
  function advance(...orders) {
    rec.record(state.tick+1,orders);
    stepGameState(state,orders);
  }
  advance(order(a));
  const b=state.units.find(t=>t.id===a.pairedId);
  advance({cmd:'START_BATTLE',faction:'orelia'});
  advance(order(a,'DEPLOY_REJOIN'),{cmd:'ORDER_UNITS',orderType:'MOVE',unitIds:[b.id],faction:'orelia',x:b.x,z:b.z-25});
  for(let i=0;i<45;i++) advance();
  assert.ok(b.speed>0 && a.speed===0);
  assert.equal(b.maxCount,6);
  const replay=JSON.parse(JSON.stringify(rec.finalize(state)));
  assert.equal(computeStateHash(stepReplayPlayback(replay,state.tick)),replay.finalHash);
  const checkpoint=makeCheckpoint(state,rec,{starts:[],commands:[]},[b.id],[],[]);
  assert.equal(restoreSave(JSON.parse(JSON.stringify(checkpoint))).units.at(-1).id,b.id);
});

test('HQ shortens automatic contact recognition in range only, older tapes retain their timing',()=>{
  function firstShot(version,hqZ) {
    const s=createGameState({...opts,autoStartBattle:true,coordinationVersion:version});
    for(const u of s.units) {
      const z=u.isOfficer?hqZ:u.faction==='orelia'?168:115;
      Object.assign(u,{x:0,z,y:getElevationAt(0,z),holdFire:u.faction==='severia'||u.isOfficer});
    }
    for(let i=0;i<60;i++){
      stepGameState(s);
      if(s.events.some(e=>e.type==='MUZZLE_FLASH' && e.unitId==='orelia_1'))return s.tick;
    }
    assert.fail('No contact');
  }
  const baseline=firstShot(undefined,180);
  assert.equal(firstShot(1,265),baseline);
  assert.ok(firstShot(1,180)<baseline);
});

test('guardrails reject campaign edits, foreign ownership, and splitting the same file twice',()=>{
  const s=createGameState(opts),a=s.units[0];
  stepGameState(s,[{...order(a),faction:'severia'}]);
  assert.equal(a.maxCount,12);
  s.campaign={chapter:2};
  stepGameState(s,[order(a)]);
  assert.equal(a.maxCount,12);
  delete s.campaign;
  stepGameState(s,[order(a),order(a)]);
  assert.equal(s.units.filter(t=>t.file).length,2);
});
