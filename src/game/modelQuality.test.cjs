const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {ModelQuality,sceneryHeight} = require('./modelQuality.js');

const fallback = () => new ModelQuality({ getExtension: () => null });
function frames(q,n,ms) {
  for (let i=0;i<n;i++) q.begin(q.next,ms,true);
}

test('sustained slow frames step down twice, steady headroom restores both tiers', () => {
  const q=fallback();
  frames(q,19,45);
  assert.equal(q.tier,0);
  frames(q,1,45);
  assert.equal(q.tier,1);
  frames(q,20,45);
  assert.equal(q.tier,2);
  frames(q,50,29);
  frames(q,49,16);
  assert.equal(q.tier,2);
  frames(q,1,16);
  assert.equal(q.tier,1);
  frames(q,50,16);
  assert.equal(q.tier,0);
  frames(q,20,44);
  frames(q,50,16);
  assert.equal(q.tier,1,'failed promotion increases cooldown');
  frames(q,50,16);
  assert.equal(q.tier,0);
});

test('hitches, tab gaps, one slow window and pauses never accumulate false pressure',()=>{
  const q=fallback();
  for(let i=0;i<10;i++){
    frames(q,4,180);
    frames(q,6,16);
    frames(q,10,53);
  }
  q.begin(q.next,51,false);
  frames(q,10,51);
  q.begin(q.next,3000,true);
  frames(q,10,51);
  assert.equal(q.tier,0);
});

test('timer results only read when ready, disjoint drops the window and disposal releases queries',()=>{
  let ready=false, disjoint=false, created=0, ended=0, deleted=0, reads=0;
  const gl={
    QUERY_RESULT_AVAILABLE:1, QUERY_RESULT:2,
    getExtension:()=>({TIME_ELAPSED_EXT:3}),
    getParameter:()=>disjoint,
    createQuery:()=> ++created,
    getQuery:()=>null,
    beginQuery:(target)=>assert.equal(target,3),
    endQuery:()=>ended++,
    getQueryParameter:(query,key)=>{
      if(key===1) return ready;
      reads++;
      return 45e6;
    },
    deleteQuery:()=>deleted++
  };
  const q=new ModelQuality(gl);
  function draw() { if (q.begin(q.next,16,true)) q.end(); }
  draw(); draw();
  assert.equal(created,1);
  assert.equal(reads,0);
  ready=true;
  draw();
  assert.deepEqual(q.samples,[45]);
  disjoint=true;
  draw();
  assert.deepEqual(q.samples,[]);
  assert.equal(deleted,2);
  disjoint=false;
  for (let i=0;i<21;i++) draw();
  assert.equal(q.tier,1);
  q.dispose();
  assert.equal(created,ended);
  assert.equal(created,deleted);
});

test('only distant scenery in live battle inherits LOD bias, never pause, menus or replay',()=>{
  const view={_modelQuality:{tier:2},camHeight:124,_latestState:{phase:'battle'},timeScale:1};
  assert.ok(sceneryHeight(view)>155);
  for (const change of [{inMenu:true},{exploring:true},{replayMode:true},{timeScale:0},
    {_latestState:{phase:'deploy'}},{_latestState:{phase:'battle',done:true}},{_modelQuality:null}]) {
    assert.equal(sceneryHeight({...view,...change}),124);
  }
  assert.equal(view.camHeight,124);
  assert.equal(sceneryHeight({...view,camHeight:106}),106);
});
