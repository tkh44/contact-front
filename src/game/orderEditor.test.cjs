const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {CommandPlan}=require('./commandPlan.js');
const {groundLeg,relocate}=require('./orderEditor.js');
const {createGameState,createReplayRecorder,stepGameState,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {plannedRoutes}=require('./tacticalPreview.js');
const {makeCheckpoint,validateCheckpoint}=require('./soloSave.js');

const options={seed:2026,playerFaction:'orelia',autoStartBattle:true,oreliaLoadout:['otf_tank','otf_rifle']};
const move=(x,z,queue=false)=>({cmd:'ORDER_UNITS',faction:'orelia',unitIds:['orelia_1'],orderType:'MOVE',x,z,queue});
test('remove a middle click and its covering fire together, preserving the array and later undo',()=>{
  const plan=new CommandPlan(), live=plan.commands;
  const first=move(0,180), last=move(20,165,true);
  plan.add(first);
  plan.add({...move(5,135),orderType:'ASSAULT'});
  plan.add({...move(5,135),orderType:'FIRE',unitIds:['orelia_2']},true);
  plan.add(last);
  assert.equal(groundLeg(plan,1),null);
  assert.equal(groundLeg(plan,2),last);
  plan.remove(1);
  assert.deepEqual(plan.starts,[0,1]);
  assert.deepEqual(live,[first,last]);
  plan.undo();
  assert.deepEqual(live,[first]);
  plan.remove(-1);
  assert.deepEqual(plan.drain(),[first]);
});

test('move a middle waypoint without changing the live simulation, later legs, save format or replay hash',()=>{
  const s=createGameState(options), before=computeStateHash(s), recorder=createReplayRecorder(options);
  const plan=new CommandPlan(), first=move(0,190), last=move(0,120,true);
  const original={...move(0,160,true),facingYaw:1.5};
  plan.add(first);plan.add(original);plan.add(last);
  const routes=plannedRoutes(s,plan.commands);
  assert.equal(relocate(plan,s,{index:1,original},-25,160),'');
  assert.deepEqual(plan.commands,[first,{...original,x:-25},last]);
  assert.notDeepEqual(plannedRoutes(s,plan.commands),routes);
  assert.equal(before,computeStateHash(s));
  const save=JSON.parse(JSON.stringify(makeCheckpoint(s,recorder,plan,[],[],[])));
  assert.ok(validateCheckpoint(save));
  assert.deepEqual(save.plan.commands,plan.commands);
  const commands=plan.drain();
  stepGameState(s,commands);
  recorder.record(1,commands);
  assert.equal(computeStateHash(s),computeStateHash(stepReplayPlayback(recorder.toJSON(),1)));
});

test('moving a leg drops the old objective and rejects unreachable ground, stale edits and targeted orders',()=>{
  const s=createGameState(options),plan=new CommandPlan();
  const original={...move(0,0),objectiveId:'vl1',footOnly:true};
  plan.add(original);
  const edit={index:0,original};
  original.facingYaw=1.2;
  assert.match(relocate(plan,s,edit,-312,0),/route/i);
  assert.equal(plan.commands[0],original);
  assert.equal(relocate(plan,s,edit,20,160),'');
  assert.equal(plan.commands[0].objectiveId,undefined);
  assert.equal(plan.commands[0].footOnly,undefined);
  assert.ok(relocate(plan,s,edit,100,100));
  plan.add({...move(0,0),targetUnitId:'severia_1'});
  assert.equal(groundLeg(plan,1),null);
});
