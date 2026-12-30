'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const a=load('right'),gate=load('gate'),last=load('last');
const start=entry=>a.battle(2026,0,entry);
const by=(g,name)=>g.roster.find(u=>u.call===name);
const escorts=['Pine','Saw'];
function until(g,done,seconds=360){
  const end=g.s.tick+seconds*30;
  while(!done()&&!g.result&&g.s.tick<end)g.step();
  assert(done(),JSON.stringify([g.s.tick,g.goal,g.history.at(-1)]));
}
function orders(g){
  for(const [i,k] of [[2,'A'],[3,'T']])assert(g.command(g.inPlay(i).map(u=>u.id),g.sites[k].x,g.sites[k].z));
}
function routes(){
  const g=start();g.step();assert.equal(g.s.tick,0);
  assert(!g.command([g.roster[0].id],12,6));
  for(const [pick,now] of [[['Saw','Saw'],[]],[['Heath','Bison'],[]],[escorts,['Heath']],[escorts,['Saw','Saw']],[[],[]]])
    assert(!g.confirm(pick,now));
  assert(!g.action()&&!g.load('Reed')&&!g.comeHome()&&!g.rescue());
  assert(g.confirm(escorts,[]));assert(!g.confirm(escorts,[]));
  // A gateway is passable even though the projection of the roof overlaps the road.
  const s={...g.s,buildings:g.s.buildings.filter(b=>!b.passable)};
  const arch=g.s.buildings.find(b=>b.kind==='gateway');assert(arch.passable);
  assert(a.mailPath.some(([x,z])=>x===arch.x&&z===arch.z));
  let tested=0;
  for(const road of [a.mailPath,a.trunkPath]){
    for(let i=1;i<road.length;i++){
      const [x,z]=road[i-1],[dx,dz]=road[i].map((n,j)=>n-road[i-1][j]);
      const intervals=Math.ceil(Math.hypot(dx,dz));
      for(let j=0;j<=intervals;j++){
        const X=x+dx*j/intervals,Z=z+dz*j/intervals;
        assert(a.free(s,X,Z,g.blue()[0],4),X+','+Z);
        tested++;
      }
    }
  }
  const failed=[];
  for(const u of g.blue())for(const v of Object.values(g.sites)){
    assert(g.command([u.id],v.x,v.z));
    const route=a.projectRoutes(g.s,[g.queued.at(-1)]).get(u.id);
    if(!route?.length||Math.hypot(route.at(-1).x-v.x,route.at(-1).z-v.z)>10)failed.push(u.call+' '+v.id);
    assert(g.undo());
  }
  assert.deepEqual(failed,[]);
  console.log(tested,'road samples, 20 × 8 manual routes and invalid orders passed');
}
function choice(){
  const names=start().foot.map(u=>u.call);
  let count=0;
  for(let i=0;i<names.length;i++)for(const n of names.slice(i+1)){
    const pair=[names[i],n];
    for(const early of [[],pair.slice(0,1),pair.slice(1),pair]){
      const g=start();
      assert(g.confirm(pair,early));
      assert.deepEqual(g.sent.map(u=>u.call),early);
      assert.equal(g.blue().length,20-early.length);
      assert(!g.blue().some(u=>early.includes(u.call)));
      count++;
    }
  }
  assert.equal(count,480);console.log(count,'different team and timing choices passed');
}
function quiet(){
  const g=start();g.confirm(escorts,['Pine']);g.queued.length=0;
  for(const u of g.s.units)if(u.faction==='severia')u.alive=false;
  return g;
}
function incidents(){
  const g=quiet();
  until(g,()=>g.manual,25);assert.equal(g.s.tick,600);assert(g.action());
  for(const u of g.blue())if(Math.hypot(u.x-12,u.z-6)<42)a.place(g.s,u,-180,12);
  until(g,()=>g.cars[0].stage==='shelter',45);
  const {x,z}=g.cars[0];
  for(let i=0;i<300;i++)g.step();
  assert.equal(g.cars[0].stage,'shelter');assert.equal(g.cars[0].x,x);assert.equal(g.cars[0].z,z);
  assert.match(g.goal,/steady team to A/);
  a.place(g.s,by(g,'Reed'),12,6);g.step();
  assert.equal(g.cars[0].stage,'crossing');
  const h=quiet();
  for(const u of h.blue())a.place(h.s,u,-337,11);
  const foe=h.s.units.find(u=>u.faction==='severia');foe.alive=true;a.place(h.s,foe,12,6);
  h.cut=748;h.step();assert.equal(h.cut,749);assert(!h.result);
  h.step();assert.equal(h.result,'Withdrawal');
  const j=quiet();j.clearAt=1;j.phase=5;
  for(const u of j.blue())if(!['Saw','Ash','Bison'].includes(u.call))u.alive=false;
  j.escorts=['Pine','Ash'];by(j,'Ash').alive=false;
  a.place(j.s,by(j,'Saw'),-190,10);assert(j.load('Saw'));j.step();
  assert.equal(j.lorry.stage,'loaded');
  const tank=by(j,'Bison');
  Object.assign(tank,{immobilized:true,crewOut:true});a.place(j.s,tank,-442,10);j.step();
  assert(j.canRescue);assert(j.rescue());assert(j.blue().includes(by(j,'Saw')));
  assert.equal(j.lorry.stage,'waiting');assert(!j.result);
  console.log('Shelter stop and release, 25-second closure and engineer recalled from loaded lorry passed');
}
routes();incidents();choice();
const snapshot=g=>structuredClone([g.s.tick,g.ward,g.clearAt,g.relief,g.cars,g.sent.map(u=>u.call),
  g.s.units.map(u=>[u.id,u.alive,u.hp,u.ammo,u.x,u.z,u.moraleState]),g.s.craters,g.plates,g.queued,g.history]);
async function link(plan,pair,early,retry){
  const before=gate.battle(2026);assert(before.plot(plan));
  until(before,()=>before.dawn);
  const copy=structuredClone(before.dawn),g=start(before.dawn);
  assert.equal(g.lodge.hp,before.lodge.hp);
  assert.equal(g.s.craters.length,before.s.craters.length);
  assert.equal(g.roster.length,2+before.dawn.roll.filter(u=>u.alive).length);
  assert(g.s.buildings.concat(g.s.fieldPosts).every(b=>!b.garrisonIds.length));
  for(const r of copy.roll){
    if(!r.alive){assert(!by(g,r.call));continue}
    const u=by(g,r.call);assert.equal(u.hp,r.hp);
    assert.deepEqual(u.soldiers.map(m=>m.hp),r.members.map(m=>m.hp));
  }
  assert(g.confirm(pair,early));
  const first=g.blue()[0];assert(g.command([first.id],12,6,'SMOKE'));assert(g.undo());
  orders(g);
  const checks={};
  let actions=0;
  until(g,()=>{
    for(const [name,t] of [['ward',g.ward],['clear',g.clearAt]])if(t&&t===g.s.tick)checks[name]=snapshot(g);
    if(g.manual){assert(g.action());actions++}
    if(g.clearAt&&!g.called){
      assert(!g.load('Ox'));assert(g.load('Heath'));assert(!g.load('Reed'));
      assert(g.comeHome());
    }
    if(g.canRescue)assert(g.rescue());
    for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){
      const c=g.cars[i],d=g.cars[j];
      if(c.stage!=='in')assert(Math.hypot(c.x-d.x,c.z-d.z)>=23.999);
    }
    if(g.lorry.stage==='road')assert(!g.s.units.some(u=>u.faction==='orelia'&&u.alive));
    return !!g.result;
  },730);
  assert.equal(g.result,'Victory');assert.equal(g.transfer.lead,'Heath');assert.equal(actions,early.length===2?2:3);
  assert.deepEqual(copy,before.dawn);assert(g.relief<g.ward&&g.ward<g.rolling&&g.rolling<g.clearAt);
  assert.deepEqual(g.plates.map(p=>p.name),['Ward 4','Ward 7','District Six']);
  const t=g.s.tick;g.step();assert.equal(g.s.tick,t);
  if(retry)for(const checkpoint of ['ward','clear']){
    const restored=await g.retry(checkpoint);
    assert.deepEqual(snapshot(restored),checks[checkpoint]);
    assert(!restored.guard&&!restored.called);assert.equal(g.s.tick,t);
  }
  const h=last.battle(2026,0,g.transfer);
  assert(h.fromPass);assert.equal(h.lead,'Heath');
  assert.deepEqual(h.blue().map(u=>u.call),['Lark','Rook',...early,'Heath']);
  assert.equal(h.manifest.length,4+g.sent.length+g.out.length);
  for(const r of g.transfer.roll){
    const u=h.manifest.find(u=>u.call===r.call);
    if(!r.alive){assert(!u);continue}
    assert.deepEqual([u.hp,u.ammo,u.rockets,u.aliveCount],[r.hp,r.ammo,r.rockets,r.count]);
    assert.deepEqual(u.soldiers.map(m=>m.hp),r.members.map(m=>m.hp));
  }
  console.log(plan,g.s.tick,'ticks,',g.out.length,'trunk,',g.sent.length,'escorts,',h.manifest.length,'at Orchard,',g.transfer.absent,'missing');
  return g.transfer;
}
if(process.argv.includes('--all'))(async()=>{
 for(const [plan,pair,early,lane,home] of [['wings',['Reed','Tern'],['Tern'],'R',19],['road',escorts,escorts,'J',20],['wings',escorts,escorts,'J',22]]){
   const transfer=await link(plan,pair,early,true);
   {
     const h=last.battle(2026,0,transfer);assert(h.plan(lane,true));
     while(h.s.tick<650*30&&!h.result){
       if(h.manual)assert(h.action());
       if(h.canRescue)h.rescue();
       if(h.ada&&!h.called)h.comeHome();
       h.step();
     }
     assert.equal(h.result,'Victory');assert.equal(h.inside.length,home);
     console.log(plan,lane,h.result||'Pending',h.goal,h.inside.length,Math.round(h.s.timeSec));
   }
 }
})().catch(err=>{console.error(err);process.exitCode=1});
