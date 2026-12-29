const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {FramePressure,worldScale} = require('./resolution.js');
const {sceneryHeight} = require('./modelQuality.js');

function battle() {
  return {_latestState:{phase:'battle'},_modelQuality:{tier:0,timer:{},cadence:new FramePressure()},
    timeScale:1,camHeight:210,renderStyle:'perspective'};
}
function run(view,dt,n) {
  for(let i=0;i<n;i++) view._modelQuality.cadence.observe(dt,true);
}
test('CPU pressure reduces distant scenery with a fast GPU, retaining full resolution',()=>{
  const v=battle();
  run(v,25,59);
  assert.equal(sceneryHeight(v),210);
  run(v,25,1);
  assert.equal(sceneryHeight(v),262.5);
  run(v,25,60);
  assert.equal(sceneryHeight(v),336);
  assert.equal(worldScale(v),1);
  run(v,16.66,370);
  assert.equal(sceneryHeight(v),262.5);
  run(v,16.66,370);
  assert.equal(sceneryHeight(v),210);
});
test('a loading frame, pauses, and background gaps are not sustained load',()=>{
  const v=battle();
  for (let i=0;i<20;i++) {
    run(v,130,1);
    run(v,16,44);
    run(v,32,23);
    v._modelQuality.cadence.observe(i%2?2000:16,Boolean(i%2));
  }
  assert.equal(v._modelQuality.cadence.tier,0);
});
test('GPU-limited frames lower the distant drawing buffer with a protected close range',()=>{
  const v=battle();
  v._modelQuality.tier=2;
  assert.equal(worldScale(v),1);
  run(v,25,60);
  assert.equal(worldScale(v),.9);
  run(v,25,60);
  assert.equal(worldScale(v),.8);
  v.camHeight=142;
  assert.equal(worldScale(v),1);
  v._worldScale=.8;
  assert.equal(worldScale(v),.8);
  v.camHeight=130;
  assert.equal(worldScale(v),1);
  v.camHeight=102;
  assert.equal(sceneryHeight(v),102);
  v.camHeight=300;
  for (const x of [{_modelQuality:null},{inMenu:true},{replayMode:true},{exploring:true},
    {_latestState:{phase:'deploy'}},{renderStyle:'cc2'}]) assert.equal(worldScale({...v,...x}),1);
  v._modelQuality.timer=null;
  assert.equal(worldScale(v),1);
});
