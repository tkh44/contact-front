'use strict';
const assert=require('node:assert/strict');
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('gate');
const start=(disabled=1,support='mortar')=>a.battle(2026,0,{disabled,support});
function run(g,predicate,seconds=350){
  const deadline=g.s.tick+seconds*30;
  while(!predicate()&&!g.result&&g.s.tick<deadline)g.step();
  assert(predicate(),JSON.stringify([g.s.tick,g.history.at(-1),g.tow]));
}
function routes(){
  assert.throws(()=>start(-1));assert.throws(()=>start(0,'convoy'));
  for(const support of ['mortar','breach']){
    const g=start(1,support);
    assert.equal(g.blue().length,20);
    assert.equal(new Set(g.blue().map(u=>u.call)).size,20);
    assert.equal(g.s.units.filter(u=>u.garrisonBuildingId).length,6);
    for(const u of g.s.units){
      if(u.garrisonBuildingId)assert(g.s.buildings.find(b=>b.id===u.garrisonBuildingId).garrisonIds.includes(u.id));
      else assert(a.free(g.s,u.x,u.z,u,1));
    }
    for(const u of g.blue())for(const v of Object.values(g.sites)){
      assert(g.command([u.id],v.x,v.z));
      const target=g.queued.at(-1);
      const route=a.projectRoutes(g.s,[target]).get(u.id);
      assert(route?.length&&Math.hypot(route.at(-1).x-target.x,route.at(-1).z-target.z)<10,u.call+' to '+v.id);
      assert(Math.hypot(target.x-v.x,target.z-v.z)<v.radius);assert(g.undo());
    }
    assert(g.command([g.blue()[0].id],368,-14,'BOMB'));
    assert.equal(g.queued.at(-1).z,-14);
    assert(!g.command([g.blue()[0].id],12,6,'BOMB'));assert(g.undo());
    assert(g.plot('wings'));assert(!g.plot('wings'));assert(!g.plot('road'));assert(!g.plot('other'));
    assert.equal(g.queued.filter(q=>q.strikeKind).length,2);
    const crane=g.queued.find(q=>q.unitIds?.includes(g.blue().at(-1).id));
    assert.equal(crane.x,support==='mortar'?g.sites.B.x:g.sites.A.x);
    console.log(support,'20 × 8 routes, six garrisons, target offsets and Crane orders passed');
  }
}
function ground(){
  const g=start();
  assert.equal(g.damage().roll.length,18);
  g.lodge.hp=180;const copy=g.damage();
  assert(copy.lodge);g.lodge.hp=179;
  assert(!g.damage().lodge);
  assert.equal(copy.buildings.find(b=>b.id===g.lodge.id).hp,180);
  for(const u of g.s.units)if(u.faction==='severia')u.alive=false;
  const [tank,rifle]=g.blue();
  a.place(g.s,tank,12,6);a.place(g.s,rifle,368,3);
  g.counter=1348;g.step();assert.equal(g.counter,1349);assert(!g.result);
  a.place(g.s,rifle,280,20);g.step();assert.equal(g.counter,0);
  a.place(g.s,rifle,368,3);
  const raider=g.s.units.find(u=>u.typeId==='sga_cavalry');raider.alive=true;
  a.place(g.s,raider,-1,5);g.counter=1349;g.step();
  assert.equal(g.counter,0);assert(!g.result);
  raider.alive=false;g.counter=1349;g.step();
  assert.equal(g.result,'Victory');assert(!g.dawn.lodge);
  const tick=g.s.tick;g.step();assert.equal(g.s.tick,tick);
  const loss=start();for(const u of loss.blue())u.alive=false;
  loss.step();assert.equal(loss.result,'Withdrawal');
  console.log('Half-health, empty circle, enemy inside, tick 1350, roster and elimination passed');
}
function trains(){
  const g=start(0);assert(g.plot('wings'));
  run(g,()=>g.tow==='moving');
  assert.equal(g.hitch,g.contact);assert(!g.s.units.includes(g.gun));
  const x=g.tractor.x;run(g,()=>g.tractor.x<x-60);assert(!g.s.units.includes(g.gun));
  g.tractor.immobilized=true;g.step();assert.equal(g.tow,'lost');assert(!g.s.units.includes(g.gun));
  for(const n of [2,3]){
    const fixed=start(n);assert(!fixed.s.units.includes(fixed.tractor));
    assert(fixed.plot('wings'));run(fixed,()=>fixed.crossing);
    assert.equal(fixed.tow,'static');assert(fixed.s.units.includes(fixed.gun));
  }
  console.log('Tow on contact, actual travel, disabled tractor and two or three disabled at Veyra passed');
}
const snapshot=g=>structuredClone({
  tick:g.s.tick,orders:g.orders,units:g.s.units,craters:g.s.craters,stats:g.s.stats,
  smoke:g.s.smokes,buildings:g.s.buildings,posts:g.s.fieldPosts,vls:g.s.vls,
  pending:g.s.pendingStrikes,queue:g.queued,history:g.history,train:g.tow,gun:g.gun,
  offmap:g.s.factions.orelia.offmap,clock:g.counter,
});
async function battle(route,n){
  const g=start(n);assert(g.plot(route));
  let train;
  if(!n){run(g,()=>g.convoyAt);train=snapshot(g)}
  run(g,()=>g.breach);
  const saved=snapshot(g);
  run(g,()=>g.result);
  assert.equal(g.result,'Victory');
  if(n===1){
    assert.equal(g.crossing,g.hitch);
    assert.equal(g.dawn.lodge,route==='wings');
    assert.equal(g.lodge.hp,route==='wings'?219:0);
  }else{
    assert.equal(g.tow,'in place');
    assert(g.unhitched>g.hitch);
  }
  assert(g.dawn.craters.length>0);assert.equal(g.dawn.buildings.length,g.s.buildings.length);
  assert.equal(g.dawn.craters.length,g.s.craters.length);
  const end=snapshot(g);
  if(!n){
    const reprise=await g.retry('train');
    assert.deepEqual(snapshot(reprise),train);
    assert.equal(reprise.tow,'moving');
    assert(!reprise.s.units.includes(reprise.gun));
    run(reprise,()=>reprise.unhitched);
    assert.equal(reprise.unhitched,g.unhitched);
    console.log('Restored the moving tractor before it deployed. Gun hitched at',train.tick);
  }
  const retry=await g.retry('arch');
  assert.deepEqual(snapshot(retry),saved);
  run(retry,()=>retry.result);
  assert.deepEqual(retry.dawn,g.dawn);assert.deepEqual(end,snapshot(g));
  console.log(route,n,'arch at',g.breach,'gun',saved.train,'lodge',g.lodge.hp,'holes',g.s.craters.length,'exact retry');
}
(async()=>{
  routes();ground();trains();
  if(process.argv.includes('--all')){
    await battle('wings',1);await battle('road',1);await battle('wings',0);
  }
})().catch(e=>{console.error(e.message.slice(0,280),e.stack.split('\n').filter(l=>l.includes('gate-check')).slice(0,2));process.exitCode=1});
