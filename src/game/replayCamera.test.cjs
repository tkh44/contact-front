const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createReplayCamera}=require('./replayCamera.js');
const {SIM_TICK_RATE}=require('./simCore.js');

function scene() {
  const friendly={id:'orelia_1',faction:'orelia',alive:true,x:3,z:9,speed:1};
  const fight={...friendly,id:'orelia_2',x:5,speed:0,autoTargetId:'foe'};
  const foe={id:'foe',faction:'severia',alive:true,x:22,z:10,spottedByOrelia:true};
  const state={units:[friendly,fight,foe],tick:12};
  const frames=[];
  const view={playerFaction:'orelia',followId:null,focusWorldPos(...args){frames.push(args)}};
  return {state,view,frames,friendly,fight,foe,camera:createReplayCamera()};
}

test('Director frames visible fighting from the friendly side without editing playback',()=>{
  const {state,view,frames,camera,fight,friendly}=scene();
  const before=structuredClone(state);
  assert.equal(camera.update(state,view,friendly.id).mode,'free');
  camera.update(state,view,friendly.id,'director');
  assert.equal(view.followId,fight.id);
  assert.deepEqual(frames,[[5,9,74]]);
  assert.deepEqual(state,before);
});

test('unseen targets cannot trigger a shot or disclose a position',()=>{
  const {state,view,camera,friendly,foe}=scene();
  foe.spottedByOrelia=false;
  Object.defineProperty(foe,'x',{get(){throw Error('read hidden position')}});
  camera.update(state,view,foe.id,'director');
  assert.equal(view.followId,friendly.id);
});

test('hold shots for six seconds, reacquire on dismount changes, surrender control to a pan',()=>{
  const {state,view,fight,friendly,camera}=scene();
  const update=request=>camera.update(state,view,friendly.id,request);
  update('director');
  friendly.assaultTicks=1;
  state.tick+=6*SIM_TICK_RATE-1;
  update();
  assert.equal(view.followId,fight.id);
  state.tick++;
  update();
  assert.equal(view.followId,friendly.id);
  friendly.carrierId='truck';
  view.followId=null;
  update();
  assert.equal(view.followId,fight.id);
  view.followId=null;
  assert.equal(update().mode,'free');
  state.tick+=12*SIM_TICK_RATE;
  assert.equal(update().mode,'free');
  assert.equal(view.followId,null);
});

test('seeking preserves unit follow but reframes Director and releasing the camera stops tracking',()=>{
  const {state,view,frames,camera,friendly,fight}=scene();
  camera.update(state,view,friendly.id,'follow');
  assert.equal(view.followId,friendly.id);
  const next=structuredClone(state);
  next.tick=173;
  view.followId=null;
  assert.equal(camera.update(next,view,friendly.id).mode,'follow');
  assert.equal(view.followId,friendly.id);
  camera.update(next,view,friendly.id,'director');
  camera.update(state,view,friendly.id);
  assert.equal(view.followId,fight.id);
  assert.equal(frames.length,2);
  assert.equal(camera.update(state,view,friendly.id,'free').mode,'free');
  assert.equal(view.followId,null);
});
