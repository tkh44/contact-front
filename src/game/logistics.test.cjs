'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
require('./runSimCli.js');
const {UNIT_CATALOG,createGameState,stepGameState,computeStateHash,createReplayRecorder,stepReplayPlayback,SIM_TICK_RATE:hz}=require('./simCore.js');
const {forcePlanner}=require('./forcePlanner.js');
const {getElevationAt}=require('./mapData.js');
const {STOCK}=require('./logistics.js');
const opts={seed:2026,battlefieldVersion:2,autoStartBattle:true,
  oreliaLoadout:['otf_supply','otf_rifle','otf_tank'],severiaLoadout:['sga_rifle','sga_supply']};

function lane() {
  const state=createGameState(opts);
  state.props=[];
  state.units.forEach((u,i)=>{
    const x=0,z=[190,182,202,125,115][i];
    Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true});
    if(u.variant!=='supply') u.ammo=0;
  });
  return state;
}
function run(state,ticks) {
  const out=[];
  for(let i=0;i<ticks&&!state.done;i++) {
    stepGameState(state);
    out.push(...state.events.filter(e=>e.type==='SUPPLY_DROP'));
  }
  return out;
}
test('both armies can buy ammunition trucks, but trucks cannot deploy alone or on older tapes',()=>{
  for(const faction of ['orelia','severia']) {
    const catalog=UNIT_CATALOG[faction];
    const truck=catalog.find(u=>u.variant==='supply');
    const options={faction,catalog,loadout:[truck.id],section:'vehicles',spent:truck.cost,solo:true,summary:u=>u.role};
    const html=forcePlanner(options);
    assert.ok(html.includes('data-req-add="'+truck.id+'"'));
    assert.match(html,/16 m to transfer ammo/);
    assert.match(html,/id="btn-deploy-arrange" disabled/);
    assert.doesNotMatch(forcePlanner({...options,loadout:[],solo:false}),/_supply/);
  }
  assert.ok(!createGameState({...opts,battlefieldVersion:1}).units.some(u=>u.stock));
});
test('both trucks debit exact prices and alternate halted recipients, synchronizing pouches',()=>{
  const state=lane(),[truck,rifles,tank,enemy,other]=state.units;
  assert.equal(run(state,hz-1).length,0);
  const deliveries=run(state,2*hz+1);
  assert.deepEqual(deliveries.map(e=>e.amount),[24,24,2,24,24,24]);
  assert.equal(rifles.ammo,48);
  assert.ok(rifles.soldiers.every(s=>s.bursts===4));
  assert.equal(tank.ammo,2);
  assert.equal(truck.stock,STOCK-48-12);
  assert.equal(other.stock,STOCK-72);
  assert.equal(enemy.ammo,72);
  truck.stock=3;
  run(state,2*hz);
  assert.equal(truck.stock,0);
  assert.equal(tank.ammo,2);
  assert.equal(rifles.ammo,51);
});
test('destroyed, moving or suppressed trucks cannot supply and enemies cannot draw',()=>{
  for (const condition of [{alive:false},{suppression:99},{stunnedTicks:90},{waypoints:[{x:0,z:230,orderType:'MOVE'}]}]) {
    const state=lane(),[truck,rifles,tank,enemy,other]=state.units;
    Object.assign(truck,condition);
    other.z=195;
    run(state,hz);
    assert.equal(truck.stock,STOCK);
    assert.equal(other.stock,STOCK);
    assert.equal(rifles.ammo+tank.ammo+enemy.ammo,0);
  }
});
test('an ammunition truck cannot hold the field after the last combat unit dies',()=>{
  const s=lane();
  s.units[1].alive=s.units[2].alive=false;
  stepGameState(s);
  assert.equal(s.winner,'severia');
});
test('replay restores truck state and burst distribution exactly',()=>{
  const s=createGameState(opts),rec=createReplayRecorder(opts);
  run(s,3*hz+7);
  const replay=rec.finalize(s);
  assert.equal(replay.initialOpts.battlefieldVersion,2);
  const restored=stepReplayPlayback(replay,s.tick);
  assert.equal(computeStateHash(restored),computeStateHash(s));
  restored.units[0].stock--;
  assert.notEqual(computeStateHash(restored),computeStateHash(s));
});
test('optional truck creates a finite halting vehicle on each editable map',()=>{
  for (const map of ['orchard','siversk','laurelgate']) {
    execFileSync(process.execPath,['-e',`
      require('./runSimCli.js');
      const {createGameState,stepGameState}=require('./simCore.js');
      const s=createGameState(${JSON.stringify(opts)});
      stepGameState(s);
      if(s.units.filter(u=>u.stock && !u.isConvoy && Number.isFinite(u.x+u.y+u.z+u.turretYaw)).length!==2) throw Error('truck deployment');
    `],{cwd:__dirname,env:{...process.env,CONTACT_FRONT_MAP:map}});
  }
});
