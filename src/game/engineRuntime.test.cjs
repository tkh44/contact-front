'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createRuntime, nextRand } = require('./engine/runtime.js');

function make(overrides={}) {
  return createRuntime({
    hz:10, defaultSeed:1, maxTicks:300,
    initialize:({units=[]},clock) => ({...clock,units,events:[]}),
    commands(s,orders) {
      for (const order of orders) {
        if (order.rows) s.units=order.rows;
        if (order.start) s.phase='battle';
      }
    },
    terminal(s,orders) {
      if (orders[0]?.stop) return s.done=true;
    },
    setup:[{name:'preview',run(s) { s.events.push('setup'); }}],
    systems:[], ...overrides
  });
}

test('an independent ruleset can deploy, bind new rows, start and terminate without game code',()=>{
  const engine=make({systems:[
    {name:'advance',each(s,u,byId) {
      assert.equal(byId.get(u.id),u);
      s.events.push([s.tick,u.id]);
    }}
  ]});
  const s=engine.create({seed:0,units:[{id:'old'}]});
  assert.equal(s.seed,0);
  assert.equal(s.rngState,1);
  assert.equal(engine.step(s),s);
  assert.deepEqual(s.events,['setup']);
  assert.equal(s.tick,0);
  engine.step(s,[{rows:[{id:'B'},{id:'A'}]}, {start:true}]);
  assert.deepEqual(s.events,[[1,'B'],[1,'A']]);
  engine.step(s,[{stop:true}]);
  assert.equal(s.tick,2);
  assert.equal(s.timeSec,.2);
  assert.equal(s.timeRemainingSec,29.8);
  assert.deepEqual(s.events,[]);
  engine.step(s);
  assert.equal(s.tick,2);
});

test('moving systems cannot query old coordinates and the next stationary pass sees the move',()=>{
  const point={x:100,z:0};
  const read=(s,q)=>s.events.push(q.nearby(point,1).map(u=>u.id));
  const engine=make({systems:[
    {name:'first',spatial:true,run:read},
    {name:'move',each(s,u,ids) {
      assert.equal(ids.nearby,undefined);
      u.x=100;
    }},
    {name:'damage',run(s,queries){assert.equal(queries,undefined);}},
    {name:'last',spatial:true,run:read}
  ]});
  const s=engine.create({units:[{id:'observer',x:0,z:0}]});
  engine.step(s,[{start:true}]);
  assert.deepEqual(s.events,[[],['observer']]);
});

test('interleaved worlds, cloned states and reused ids own their indexes and random streams',()=>{
  const engine=make({systems:[
    {name:'read',spatial:true,run(s,q) {
      assert.equal(engine.lookup(s,'a'),s.units[0]);
      s.events.push(q.nearby({x:0,z:0},2).length,nextRand(s));
    }}
  ]});
  const a=engine.create({units:[{id:'a',x:0,z:0}]}), b=structuredClone(a);
  b.units[0].x=40;
  for (const s of [a,b]) engine.step(s,[{start:true}]);
  assert.equal(a.events[0],1);
  assert.equal(b.events[0],0);
  assert.equal(a.events[1],b.events[1]);
  const saved=JSON.parse(JSON.stringify(a));
  engine.step(a);
  engine.step(saved);
  assert.deepEqual(saved,a);
  a.units[0]={id:'a',x:20,z:0};
  assert.equal(engine.lookup(a,'a'),a.units[0]);
  engine.step(a);
  assert.equal(a.events[0],0);
});

test('invalid schedules and recursive entry fail explicitly and do not retain a binding',()=>{
  for (const systems of [[{name:'a',each:true,run(){}}],[{name:'a',spatial:true,each(){}}],
    [{name:'a',run(){}},{name:'a',run(){}}]]) assert.throws(()=>make({systems}),TypeError);
  const runtime=make({systems:[{name:'recursive',run(s){runtime.step(s);}}]});
  const s=runtime.create();
  assert.throws(()=>runtime.step(s,[{start:true}]),/Recursive/);
  s.units=[{id:'new'}];
  assert.equal(runtime.lookup(s,'new'),s.units[0]);
});
