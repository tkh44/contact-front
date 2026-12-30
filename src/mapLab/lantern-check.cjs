'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {readFileSync}=require('node:fs');
const load=require(resolve(process.argv[2],'sim.cjs')),night=load('dusk');
const {workDay,firstPair,stopAtMark,others,drain}=Function(
  readFileSync(resolve(__dirname,'lantern.js'),'utf8')+
  '\nreturn {workDay,firstPair,stopAtMark,others,drain}'
)();
const day=workDay(load),shut=workDay(load,false);
assert.equal(day.tick,2500);
assert.equal(shut.tick,1342);
const play=({receipt}=day)=>night.battle(2026,0,receipt);
const newDay=JSON.stringify(day);
const g=play();
assert(!firstPair(play(shut),20));
for(const t of [0,-1,37,1.9,NaN])assert(!firstPair(g,t));
assert(!others(g));
assert(firstPair(g,20));assert.equal(g.whistle,600);assert(!drain(g));
assert(g.undo());assert(!g.whistle);assert.equal(g.orders.length,0);
assert(drain(g));for(let k=0;k<9;k++)assert(g.undo());assert(!g.orders.length);
const empty=structuredClone(day);
for(const p of empty.receipt.teams[2].people)p.hp=0;
assert(!firstPair(play(empty),20));
for(let tick=0;tick<1080;tick++){
  const point=g.sites.P;
  assert.equal(g.s.tick,tick);
  assert.equal(g.lit,night.inLight(point,night.wedge(tick)));
  assert.equal(g.lit,night.inLight(point,night.wedge(tick+1080)));
  assert.equal(!g.lit,night.inLight(point,night.wedge(g.change)));
  assert.equal(g.lit,night.inLight(point,night.wedge(g.change-1)));
  g.step();
}
function run(entry,gap,expect,ticks){
  const g=play(entry);
  if(gap)assert(firstPair(g,gap));else assert(drain(g));
  let marks=0,alarm=false,missing=0;
  while(!g.result&&g.s.tick<12000){
    g.step();
    if(stopAtMark(g)){
      assert.equal(g.s.tick,gap*30);
      assert(!stopAtMark(g));assert(others(g));
      assert(!others(g));assert(!firstPair(g,20));
      assert.equal(g.orders.length,5);
      marks++;
    }
    if(!missing&&g.members()[5].state==='Lost')missing=g.s.tick;
    alarm||=g.alarm;
  }
  assert.equal(g.result,'Victory');
  assert.equal(g.safe,expect);assert.equal(g.s.tick,ticks);
  assert.equal(marks,Number(!!gap));assert.equal(!!alarm,!!gap);
  for(const p of g.members())assert.equal(!!g.atStop[p.id],p.state==='Safe');
  if(gap===20){
    assert.equal(missing,3396);assert.deepEqual(g.atStop,[4290,4290,3409,3409,4081,null]);
  }
  console.log('Pause',gap,'on board',g.safe,'arrivals',g.atStop);
}
run(day,20,5,4290);run(day,23,6,4409);
run(day,0,6,6971);run(shut,0,6,6971);
assert.equal(JSON.stringify(day),newDay);
console.log('1080 sweep samples, two live day releases, order cancellation and four platform rolls passed.');
