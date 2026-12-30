'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const field=load('estate'),pass=load('gate');
const position=g=>[g.s.tick,g.orders,g.history,g.regrouped,g.alarm,g.recall,g.opening,
  g.s.units.map(u=>[u.id,u.x,u.z,u.hp,u.ammo,u.alive,u.moraleState,u.aliveCount]),
  g.s.buildings.map(b=>[b.id,b.hp]),g.s.factions.orelia.offmap,
  g.column.map(a=>[a.call,a.state,a.sent,a.end,a.u.x,a.u.z,a.u.hp])];
const run=(g,until,seconds=900)=>{
  while(!g.result&&g.s.tick<seconds*30&&!until(g))g.step();
  assert.ok(until(g),JSON.stringify([g.s.tick,g.result,g.history.at(-1)]));
};
function starts(){
  for(const size of [0,14,18,24]){
    const g=field.battle(2026,size);
    assert.equal(g.s.units.filter(u=>u.auxiliary).length,3);
    assert.throws(()=>g.roll());
    assert(!g.plan('skip'));assert(!g.countermarch(true));
    assert.equal(g.s.factions.orelia.offmap.he,2);
    assert(g.command(g.wings[0].ids,486,-423,'BOMB'));
    assert(!g.command(g.wings[2].ids,486,-423,'BOMB'));
    assert(g.undo());assert(g.plan('guard'));assert(!g.plan('wheel'));
    assert.equal(g.orders.length,size===24?9:size===18?7:6);
    assert.equal(g.column.some(a=>g.held('D')||a.u.ammo),false);
    assert.deepEqual(g.column.map(a=>[a.u.x,a.u.z]),[[486,-423],[247,-530],[122,-532]]);
  }
  const g=field.battle();
  const [a,b,c]=g.column;
  g.alarm=1;a.u.immobilized=true;
  run(g,t=>t.s.tick===1350);
  assert.equal(a.state,'Hit');assert(!a.sent);assert(!b.sent);
  g.step();assert.equal(b.sent,1351);
  const x=b.u.x;
  run(g,()=>b.u.x>x+35);
  assert.equal(c.state,'Parked');
  g.recall=g.s.tick;g.step();assert.equal(c.state,'Taken');
  assert.equal(b.state,'Moving');
  run(g,()=>b.end);
  assert.equal(b.state,'Clear');assert.ok(!g.s.units.includes(b.u));
  assert.ok(Math.hypot(b.u.x-580,b.u.z+246)<=12);
  assert.equal(g.roll().disabled,2);
  console.log('Four strengths, placement, support, interrupted dispatch, parked capture and ramp verified');
}
function downstream(r){
  const gate=pass.battle(2026,0,r);
  assert.deepEqual(gate.tractors,r.tractors);
  assert.throws(()=>pass.battle(2026,0,{...r,disabled:(r.disabled+1)%4}));
  assert.throws(()=>pass.battle(2026,0,{...r,tractors:r.tractors.slice().reverse()}));
  assert.equal(gate.disabled,r.disabled);
  assert(gate.plot('wings'));
  if(r.disabled>=2){
    run(gate,t=>t.crossing);
    assert.equal(gate.tow,'static');assert.equal(gate.hitch,undefined);
    assert(!gate.s.units.includes(gate.tractor));assert(gate.s.units.includes(gate.gun));
  }else{
    const first=r.tractors.find(t=>t.state==='Clear');
    assert.equal(gate.tractor.call,first.call);assert.equal(gate.tractor.hp,first.hp);
    run(gate,t=>t.hitch);assert.equal(gate.hitch,r.disabled?gate.crossing:gate.contact);
    assert.equal(gate.tow,'moving');assert.ok(!gate.s.units.includes(gate.gun));
  }
  run(gate,g=>g.result,600);
  assert.equal(gate.result,'Victory');
  assert.equal(gate.dawn.lodge,gate.lodge.hp>=gate.lodge.maxHp*.5);
  console.log('Laurel Gate',gate.s.tick,gate.tow,gate.lodge.hp,'lodge health');
  return gate.tow==='static'?'Citadel':gate.hitch===gate.contact?'first contact':'bridge';
}
async function cross(n,seed,choice,raid,disabled,checkpoint){
  const g=field.battle(seed,n);
  assert(g.plan(choice));
  if(raid)assert(g.command(g.wings[0].ids,486,-423,'BOMB'));
  const goal={bell:'alarm',yard:'regrouped',recall:'recall'}[checkpoint];
  run(g,t=>t[goal]);
  const expected=structuredClone(position(g));
  const finish=t=>{
    run(t,g=>g.recall);
    if(!t.result){
      assert(t.countermarch(choice==='guard'));assert(!t.countermarch(choice==='guard'));
      run(t,g=>g.result);
    }
    assert.equal(t.result,'Victory');
    assert.equal(t.veyra.disabled,disabled);
  };
  finish(g);
  const repeat=await g.retry(checkpoint);
  assert.deepEqual(position(repeat),expected);
  finish(repeat);
  assert.deepEqual(position(repeat),position(g));
  assert.deepEqual(repeat.veyra,g.veyra);
  console.log(n||14,choice,seed,checkpoint,g.veyra.tractors.map(t=>t.state).join('/'),downstream(g.veyra),g.s.tick);
}
(async()=>{
  starts();
  await cross(0,2026,'guard',true,1,'bell');
  await cross(18,2026,'guard',false,2,'yard');
  await cross(24,2026,'guard',false,2,'recall');
  await cross(18,2027,'wheel',false,0,'bell');
})().catch(e=>{console.error(e);process.exitCode=1});
