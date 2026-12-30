'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const a=load('plain'),last=load('last');
const coords=g=>g.s.units.map(u=>[u.id,u.x,u.z,u.alive,u.hp,u.ammo,u.aliveCount,u.moraleState]);
const state=g=>[coords(g),g.orders,g.history,g.committed,g.commitAt,g.won,g.goal,g.columns.map(c=>[c.name,c.k,c.tick,c.arrival]),[...g.breaks.keys()]];
const run=(g,until)=>{
  while(!g.result&&!until(g)&&g.s.tick<13200)g.step();
  assert.ok(until(g),'No signal or no victory at cutoff');
};
async function check(n,plan){
  const g=a.battle(2026,n);
  const before=coords(g);
  assert.equal(g.deploy(0,NaN,234),false);
  assert.equal(g.deploy(1,0,0),false);
  assert.equal(g.deploy(1,448,224),false);
  assert.equal(g.deploy(2,-342,176),true);
  assert.equal(g.deploy(0,-342,176),false);
  assert.equal(g.restoreWing(),true);
  assert.deepEqual(coords(g),before);
  assert.equal(g.restoreWing(),false);
  assert.equal(g.answer(),false);
  assert.equal(g.plan('skip'),false);
  if(plan==='forward')assert.ok(g.deploy(1,-342,176));
  assert.ok(g.plan(plan==='forward'?'draw':plan));
  assert.equal(g.plan('ends'),false);
  assert.equal(g.deploy(1,-342,176),false);
  assert.equal(g.restoreWing(),false);
  run(g,g=>g.commitAt);
  const saved=structuredClone(state(g));
  const swing=plan==='forward'||plan==='draw';
  if(swing)assert.ok(g.answer());
  if(swing)assert.equal(g.answer(),false);
  run(g,g=>g.result==='Victory');
  assert.equal(g.answer(),false);
  assert.ok(g.won.length>=2&&g.won.every(g.held));
  assert.deepEqual(g.markers,['W','N','E']);
  if(swing)assert.ok(g.vacated&&g.won.join('')==='NE');
  if(plan==='ride')assert.ok(g.breaks.size>10&&g.snag>0);
  assert.equal(g.columns.length,n===24?3:n===18?2:1);
  const fresh=await g.retry('dust');
  assert.deepEqual(state(fresh),saved);
  if(swing)assert.ok(fresh.answer());
  run(fresh,g=>g.result==='Victory');
  assert.deepEqual(state(g),state(fresh));
  assert.deepEqual(g.district,fresh.district);
  const finale=last.battle(2026,0,{district:g.district});
  for(const [i,u] of g.district.entries()){
    const call=u.alive?u.call:['Linnet','Sedge'][i];
    const v=finale.manifest.find(v=>v.call===call);
    assert.ok(v);
    assert.equal(v.typeId,u.type);
    if(u.alive){
      assert.equal(v.aliveCount,u.count);
      assert.deepEqual(v.soldiers.map(m=>({alive:m.alive,hp:m.hp})),u.members);
    }else assert.ok(!finale.manifest.some(v=>v.call===u.call));
  }
  console.log(n||12,plan,g.commitAt,g.won.join(''),g.breaks.size,'exact retry and district muster passed');
}
(async()=>{
  for(const [n,p] of [[0,'draw'],[24,'forward'],[0,'ride'],[14,'ride'],[18,'ride'],[24,'ride']])await check(n,p);
})().catch(e=>{console.error(e);process.exitCode=1});
