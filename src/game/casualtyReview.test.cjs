const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {lossWindows,casualtyReview}=require('./casualtyReview.js');

test('seeking out and back restores every loss without changing the rules hash',()=>{
  const source=createReplayRecorder({seed:72,autoStartBattle:true,oreliaLoadout:['otf_tank'],severiaLoadout:['sga_command']});
  for (const u of stepReplayPlayback(source,0).units) {
    source.record(1,[{cmd:'ORDER_UNITS',orderType:'MOVE',faction:u.faction,unitIds:[u.id],x:0,z:0}]);
  }
  const recording=JSON.parse(JSON.stringify(source));
  const end=stepReplayPlayback(recording,3000);
  assert.ok(end.lossHistory.length>1);
  const history=structuredClone(end.lossHistory);
  for (const faction of ['orelia','severia']) {
    assert.equal(history.filter(e=>e.faction===faction).reduce((sum,e)=>sum+e.count,0),
      end.factions[faction].stats.soldiersLost);
  }
  const hash=computeStateHash(end);
  delete end.lossHistory;
  assert.equal(computeStateHash(end),hash);
  const early=stepReplayPlayback(recording,history[0].tick-1,end);
  assert.equal(early.lossHistory,undefined);
  assert.deepEqual(stepReplayPlayback(recording,end.tick,early).lossHistory,history);
});

test('passengers with no exit on a midriver kill appear once at their carrier',()=>{
  const state=createGameState({autoStartBattle:true,oreliaLoadout:['otf_btr','otf_rifle'],severiaLoadout:['sga_at_gun']});
  const [carrier,rider,gun]=state.units;
  const count=rider.aliveCount;
  Object.assign(carrier,{hp:1,x:100,z:0,passengerId:rider.id});
  rider.carrierId=carrier.id;
  state.projectiles.push({kind:'gun',typeId:gun.typeId,armorPiercing:true,attackerId:gun.id,
    faction:gun.faction,startX:100,startY:1,startZ:50,aimX:100,aimZ:0,endY:0,arc:.65,radius:8,ttl:1,durationTicks:1});
  stepGameState(state);
  assert.equal(state.factions.orelia.stats.soldiersLost,count);
  assert.deepEqual(state.lossHistory,[{tick:1,id:rider.id,faction:'orelia',x:100,z:0,count,trapped:true}]);
});

test('incident links preserve control and vehicle indices, enforce perspective and respect unavailable replays',()=>{
  const u={id:'friendly',campaignName:'Rook'};
  const state={tick:45,vls:[],units:[u]};
  const review={choices:[{tick:3}],html:'ground'};
  const params={tickRate:1,time:String,faction:'orelia',canReplay:false};
  assert.equal(casualtyReview(review,state,params),review);
  const hit={tick:15,id:u.id,x:2,z:1,count:1,faction:'orelia'};
  state.lossHistory=[{...hit,tick:5,faction:'severia',id:'secret',count:5},hit,hit,{...hit,tick:45}];
  const {bins,selected}=lossWindows(state,'orelia',1);
  assert.equal(selected,1);
  assert.deepEqual(bins.map(b=>b.orelia),[0,2,1]);
  assert.equal(bins[1].incidents.length,1);
  assert.equal(hit.count,1);
  const report=casualtyReview(review,state,params);
  assert.deepEqual(report.choices.map(c=>c.tick),[3,15,45]);
  assert.match(report.html,/Rook · 2 lost/);
  assert.doesNotMatch(report.html,/secret|data-watch/);
  assert.match(casualtyReview(review,state,{...params,canReplay:true}).html,/data-watch="2"/);
});
