'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const day=load('shift'),night=load('dusk');
function order(g,i,path){
  for(const [n,id] of [...path].entries()){
    const v=g.sites[id];assert(g.command(g.wings[i].ids,v.x,v.z,'MOVE',n!==0));
  }
}
function until(g,test,cap){
  while(!g.result&&!test()&&g.s.timeSec<cap)g.step();
  assert(test(),JSON.stringify([g.result,g.s.timeSec,g.history.at(-1)]));
}
function ready(latch){
  const g=day.battle();
  assert(!g.action());
  order(g,1,'L');
  if(latch)order(g,2,'P');
  until(g,()=>g.manual&&(!latch||g.latch),145);
  assert(g.action());
  assert.equal(g.receipt.patients,6);assert.equal(g.receipt.latch,latch);
  assert.equal(g.result,'Victory');
  const t=g.s.tick;assert(!g.action());g.step();assert.equal(t,g.s.tick);
  return g.receipt;
}
function roster(base,mask){
  const entry=structuredClone(base);
  for(const t of entry.teams){
    t.ammo=27+t.pair;
    for(const p of t.people){
      p.hp=mask&(1<<p.id)?p.id%2?42:95:0;
      p.injured=p.hp===42;
    }
  }
  return entry;
}
const depart=[ready(false),ready(true)];
for(const latch of [0,1]){
  const g=night.battle(2026,0,depart[latch]),u=g.inPlay(0)[0];
  order(g,0,'S');
  const path=night.projectRoutes(g.s,g.queued).get(u.id);
  let prev=u,gateX;
  for(const q of path){
    const n=Math.ceil(Math.hypot(prev.x-q.x,prev.z-q.z)*4);
    for(let i=0;i<=n;i++){
      const x=prev.x+(q.x-prev.x)*i/n,z=prev.z+(q.z-prev.z)*i/n;
      if(Math.abs(z-79)<.15)gateX=x;
      assert(night.free(g.s,x,z,u,0),JSON.stringify([latch,x,z]));
    }
    prev=q;
  }
  assert(latch?gateX> -128&&gateX< -102:gateX< -164,String(gateX));
  console.log('Gate',latch?'open':'closed','crossing at',gateX.toFixed(1));
}
assert.throws(()=>night.battle(2026,0,roster(depart[0],0)),/Empty shift/);
const bad=structuredClone(depart[0]);bad.teams[0].people[0].id=5;
assert.throws(()=>night.battle(2026,0,bad),/Invalid ticket/);
{
  const g=night.battle(2026,0,depart[0]);
  const u=g.inPlay(0)[0];u.morale=1;u.moraleState='Routed';
  for(let i=1;i<=2;i++)night.place(g.s,g.inPlay(i)[0],-57,118);
  g.step();
  assert.equal(g.safe,4);assert(!g.result);
  assert(g.members().filter(x=>x.state==='Shaken').length===2);
}
for(let i=0;i<6;i++){
  const g=day.battle();
  for(const [j,u] of g.s.units.slice(0,3).entries()){
    u.soldiers.forEach((a,k)=>{a.alive=2*j+k===i;a.hp=a.alive?100:0});
    u.aliveCount=u.soldiers.filter(p=>p.alive).length;u.hp=u.aliveCount*100;u.alive=!!u.hp;
  }
  const index=i>>1;
  order(g,index,'LH');
  until(g,()=>g.manual,230);g.action();
  assert.equal(g.members().find(x=>x.state!=='Lost').id,i);
  assert.equal(g.receipt.teams.flatMap(r=>r.people).filter(p=>p.hp).length,1);
}
console.log('Six solo dispatches, receipt lock, invalid roll and straggler checks passed');
if(!process.argv.includes('--all'))process.exit(0);
let runs=0;
for(let mask=1;mask<64;mask++)for(const base of depart){
  const entry=roster(base,mask);
  const original=structuredClone(entry);
  const g=night.battle(2026,0,entry);
  const initial=g.members();
  const remaining=initial.filter(p=>p.state!=='Lost');
  for(let i=0;i<3;i++)if(g.inPlay(i).length){
    const u=g.inPlay(i)[0];
    assert.equal(u.ammo,27+i);
    for(const [j,soldier] of u.soldiers.entries()){
      const p=entry.teams[i].people[j];
      assert.equal(soldier.hp,p.hp);assert.equal(soldier.injured,p.injured);
    }
    order(g,i,'WTS');
  }
  until(g,()=>!!g.result,420);
  assert.equal(g.result,'Victory');
  assert.equal(g.safe,remaining.length);
  const missing=g.members().filter(p=>p.state==='Lost');
  const fare=g.epilogue();
  if(g.safe===1)assert.match(fare,/front seat/);
  else if(g.safe===6)assert.match(fare,/owes her from March/);
  else if(!(mask&32))assert.match(fare,/mirror/);
  else {
    assert(fare.includes(missing[0].name));
    assert(fare.endsWith(missing.length+' unpunched '+(missing.length===1?'ticket.':'tickets.')));
  }
  assert.deepEqual(g.members().filter(m=>m.state==='Safe').map(m=>m.id),remaining.map(m=>m.id));
  assert.deepEqual(entry,original);
  const retry=night.battle(2026,0,entry);
  assert.equal(retry.epilogue(),'');
  assert.equal(retry.safe,0);assert.deepEqual(retry.members(),initial);assert.equal(retry.latch,base.latch);
  runs++;
}
console.log(runs,'shift combinations, safe drainage routes, tickets and retry rolls passed');
