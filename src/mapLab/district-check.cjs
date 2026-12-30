'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const plain=load('plain'),last=load('last');
const start=(size,seed=2026,longPlain=true)=>plain.battle(seed,size,{longPlain});
const position=g=>JSON.stringify([g.s.tick,g.won,g.orders,g.queued,g.history,g.phase,g.callers?.(),g.slips,g.s.stats,
  g.s.units.map(u=>[u.id,u.x,u.z,u.alive,u.moraleState,u.hp,u.ammo,u.waypoints]),
  g.s.buildings.map(b=>[b.id,b.hp]),g.push?.map(u=>u.id),g.district]);
function toCard(size,seed,plan,long=true){
  const g=start(size,seed,long);
  if(long){assert(!g.districtOrder(0));assert(!g.districtOrder(2))}
  assert(g.plan(plan));
  while(!g.result&&!g.card&&g.s.tick<12000)g.step();
  return g;
}
function guard(g,wide,escort=true){
  if(escort)assert(g.districtOrder(2));
  for(const i of [0,1])g.districtOrder(i,wide);
  let count=0;
  while(!g.result&&g.s.tick<21900){
    g.step();
    if(g.straggler===g.s.tick&&!g.result){
      for(const [i,t] of g.callers().entries())if(t==='Stopped'){
        assert(g.districtOrder(i));count++;
      }
    }
  }
  return count;
}
function muster(g){
  const away=g.slips.filter(Boolean);
  for(const {record} of away){
    assert(!g.s.units.some(u=>u.call===record.call));
    assert.deepEqual(g.district.find(r=>r.call===record.call),record);
  }
  const f=last.battle(2026,0,{district:g.district});
  for(const [i,r] of g.district.entries()){
    const replacement=['Linnet','Sedge'][i];
    const unit=f.manifest.find(u=>u.call===(r.alive?r.call:replacement));
    assert(unit);assert(!f.manifest.some(u=>u.call===(r.alive?replacement:r.call)));
    if(!r.alive)continue;
    assert.equal(unit.aliveCount,r.count);
    assert.equal(unit.hp,r.hp);
    assert.deepEqual(unit.soldiers.map(m=>({hp:m.hp,alive:m.alive})),r.members);
    assert.equal(unit.ammo,unit.maxAmmo);
  }
  console.log('Last Post',g.district.map(r=>r.alive?r.call+' '+r.count:'replacement for '+r.call).join(', '));
}
async function probe(size,seed,plan,wide,expect,people){
  const earlier=toCard(size,seed,plan,false),g=toCard(size,seed,plan);
  assert(earlier.result==='Victory'&&!earlier.longPlain&&!earlier.districtOrder);
  assert(g.card&&!g.result);
  assert.deepEqual(g.firstClear,earlier.won);
  assert.equal(g.card,earlier.s.tick);assert.equal(g.s.tick,g.card);
  assert(g.push.every(u=>u.faction==='severia'&&g.s.units.includes(u)));
  assert.equal(new Set(g.push).size,g.push.length);
  const units=a=>a.s.units.map(u=>[u.id,u.x,u.z,u.hp,u.ammo,u.moraleState]);
  assert.deepEqual(units(g),units(earlier));
  const before=position(g);
  assert(g.districtOrder(2));assert(g.undo());assert(!g.districtOrder(-1));
  assert(position(g)===before,'Undo must keep the counterattack');
  const pauses=guard(g,wide);
  console.log(size,seed,plan,wide?'farm lanes':'direct',g.card,g.s.tick,pauses,'stops');
  assert.equal(g.result,'Victory');assert.equal(g.s.tick,expect);
  assert.equal(g.slips.reduce((n,r)=>n+(r?.record.count||0),0),people);
  assert(!g.districtOrder(1));muster(g);
  const retry=await g.retry('card');
  assert(position(retry)===before,'Restored farm order changed the field');
  const end=position(g);guard(retry,wide);
  assert(position(retry)===end,'Same decisions changed the ending');
  if(size===18&&plan==='ends'&&!wide){
    const alone=await g.retry('card');
    guard(alone,false,false);
    assert.equal(alone.result,'Withdrawal');assert.equal(alone.blocked,45*30);
    const resume=await alone.retry('card');assert(position(resume)===before);
    const signal=await alone.retry('dust');
    assert.equal(signal.s.tick,g.commitAt);assert(!signal.card&&signal.longPlain);
    assert(position(g)===end,'Original run mutated by retry');
    console.log('Unescorted road closed after 45s. Both earlier orders restored.');
  }
}
(async()=>{
 await probe(18,2026,'ends',false,9052,14);
 await probe(24,2026,'ends',true,9709,14);
 await probe(18,2027,'ride',false,11714,10);
})().catch(e=>{console.error(e);process.exitCode=1});
