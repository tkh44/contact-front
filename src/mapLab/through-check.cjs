'use strict';
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const a=require(resolve(process.argv[2],'sim.cjs'))('light');
const create=()=>a.battle(2026,0,{through:true});
const at=(g,u,k)=>a.place(g.s,u,g.sites[k].x,g.sites[k].z);
function roads(){
  const g=create(),{s}=a.create();
  assert(!a.battle().sites.P);
  assert.equal(a.battle().sites.N.z,-122);
  let count=0,samples=0;
  for(const [lane,points] of Object.entries(a.fuelLanes)){
    const path=[[0,188],...points];
    const v=g.sites[lane];
    assert.deepEqual(path.at(-2),[v.x,v.z]);
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z;
      const n=Math.ceil(Math.hypot(dx,dz)*2);
      for(let j=0;j<=n;j++){
        assert(a.free(s,x+j*dx/n,z+j*dz/n,'wheeled',4),[lane,i,j].join());
        samples++;
      }
    }
    for(const u of s.units.slice(0,6)){
      for(const k of ['J',lane]){
        const end=g.sites[k],o={cmd:'ORDER_UNITS',faction:'orelia',unitIds:[u.id],x:end.x,z:end.z,orderType:'MOVE'};
        const r=a.projectRoutes(s,[o]).get(u.id);
        assert(r?.length);
        assert(Math.hypot(r.at(-1).x-end.x,r.at(-1).z-end.z)<end.radius);
        count++;
      }
    }
  }
  console.log(samples,'truck clearance samples and',count,'orders from deployment to J and either post');
}
// Hand-position only the boundary cases. The two full runs below use
// normal input from an untouched starting field and replay every order.
function rules(){
  const g=create();
  assert(!g.visibleSite('N')&&!g.visibleSite('P'));
  const l=g.blue()[0];at(g,l,'W');g.step();
  g.inPlay(6)[0].ammo=0;g.step();
  g.inPlay(7)[0].abandoned=true;g.step();
  assert(g.action());assert(!g.action());
  assert(g.visibleSite('N')&&g.visibleSite('P'));
  const [one,two,three]=g.blue(),other=g.inPlay(8)[0];
  for(const u of [one,two,three,other])u.holdFire=true;
  g.s.units=[one,two,three,other];
  at(g,one,'J');at(g,two,'P');at(g,other,'P');
  g.counter=599;g.step();assert(!g.result);assert.equal(g.counter,600);
  g.step();assert(!g.result);assert.equal(g.counter,600);
  at(g,other,'J');g.step();assert.equal(g.counter,0);assert(g.posted('P'));
  at(g,other,'G');at(g,two,'W');g.counter=599;g.step();
  assert.equal(g.counter,600);assert(!g.result);
  at(g,two,'P');at(g,three,'N');g.step();
  assert.equal(g.exit,'N');assert.equal(g.guard,'Finch');assert.equal(g.result,'Victory');
  assert(!g.visibleSite('P'));assert(g.visibleSite('N'));
  const bad=create();
  at(bad,bad.blue()[0],'W');bad.step();bad.inPlay(6)[0].ammo=0;bad.step();
  bad.inPlay(7)[0].abandoned=true;bad.step();bad.action();
  bad.s.units=[bad.blue()[0]];bad.step();
  assert.equal(bad.result,'Withdrawal');
  console.log('Contested guard, contested Junction, twenty second cap, lost guard, both available, single survivor passed');
}
function reserve(){
  const g=create();
  const a1=g.blue()[0];at(g,a1,'W');g.step();
  g.inPlay(6)[0].ammo=0;g.step();g.inPlay(7)[0].abandoned=true;g.step();
  assert(g.action());
  const tank=g.inPlay(3)[0],escort=g.inPlay(4)[0];
  at(g,a1,'J');
  assert(g.rollCall()[0].stay);
  const {x,z}=g.sites.P;
  assert(g.command([tank.id],x,z));
  assert.equal(g.rollCall()[3].lane,'P');
  assert(g.undo());assert(!g.rollCall()[3].lane);
  assert(g.command([tank.id],x,z));tank.immobilized=true;
  assert.equal(g.rollCall()[3].problem,'immobile');
  tank.alive=false;
  assert.equal(g.rollCall()[3].out,'lost');
  assert(g.command([escort.id],x,z));
  assert.equal(g.rollCall()[4].lane,'P');
  assert(g.undo());assert(!g.rollCall()[4].lane);assert(g.command([escort.id],x,z));
  assert.equal(g.rollCall()[3].lane,'P');
  g.s.units=g.blue();
  at(g,escort,'P');g.counter=599;g.step();
  assert.equal(g.result,'Victory');assert.equal(g.guard,'Kestrel');
  console.log('Last duty, undo, disabled armor, lost guard and replacement passed');
}
function driver(){
  const g=create(),l=g.blue()[0];
  assert(!g.driverCall());assert(!a.battle().driverCall);
  at(g,l,'W');g.step();g.inPlay(6)[0].ammo=0;g.step();
  g.inPlay(7)[0].abandoned=true;g.step();
  assert(g.action());
  const tank=g.inPlay(3)[0],escort=g.inPlay(4)[0];
  g.s.units=g.blue();at(g,l,'J');g.counter=599;
  const to=t=>{while(g.s.tick<t)g.step()};
  to(179);assert(!g.driverCall());
  to(180);assert.equal(g.driverCall().key,'empty');
  assert.equal(g.orders.length,0);
  const {x,z}=g.sites.P;
  assert(g.command([escort.id],x,z));to(210);assert(!g.driverCall());
  escort.order='FALLBACK';
  assert.equal(g.rollCall()[4].problem,'falling back');
  assert(g.command([escort.id],x,z));assert(!g.rollCall()[4].problem);
  assert(g.undo());assert.equal(g.rollCall()[4].problem,'falling back');
  escort.order='IDLE';escort.waypoints=[];
  assert.equal(g.rollCall()[4].problem,'needs new orders');
  to(1109);assert(!g.driverCall());
  to(1140);assert.equal(g.driverCall()?.lead.name,'Kestrel');
  escort.alive=false;
  to(1170);assert.equal(g.driverCall().lead.problem,'lost');
  assert(g.command([tank.id],x,z));to(1200);assert(!g.driverCall());
  assert.equal(g.orders.length,2);
  tank.immobilized=true;to(1230);assert.equal(g.driverCall().lead.out,'immobile');
  at(g,l,'W');g.step();assert(!g.driverCall());
  to(2129);assert(!g.bothDark());to(2160);assert(g.bothDark());
  g.s.units=g.blue();at(g,l,'J');to(2190);assert(!g.bothDark());
  console.log('Driver sees empty hill, fallback, fresh orders, undo, idle, loss, second guard, disabled tank and lost Junction');
}
const snapshot=g=>structuredClone([g.s.tick,g.goal,g.phase,g.counter,g.stages,g.cuts,g.firstGuard,g.both,g.through,
  g.queued,g.orders,g.history,g.s.stats,g.s.smokes,g.s.factions.orelia.offmap,
  g.s.units.map(u=>[u.id,u.hp,u.x,u.z,u.ammo,u.order,u.waypoints,u.morale,u.suppression,u.soldiers.map(m=>m.hp)])]);
async function run(k){
  const g=create(),s=g.s;
  let n=2026;
  const delay=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n%451};
  function until(ok){
    while(!g.result&&!ok()&&s.tick<30*450)g.step();
    assert(ok(),JSON.stringify([k,s.tick,g.history.at(-1)]));
  }
  const wait=(event,d=delay())=>until(()=>s.tick>=event+d);
  const go=(i,path,mode='MOVE')=>{
    const ids=g.inPlay(i).map(u=>u.id);
    if(!ids.length)return;
    for(const [j,v] of [...path].entries()){
      const {x,z}=g.sites[v];
      assert(g.command(ids,x,z,mode,!!j));
    }
  };
  go(0,'W');until(()=>g.bus);wait(g.bus);
  go(1,'M','SMOKE');until(()=>g.window);const window=snapshot(g);
  wait(g.window);go(3,'HS');until(()=>g.manual);const bend=snapshot(g);wait(s.tick);assert(g.action());
  const issue=g.wagon+delay();
  let sign;
  while(!g.result&&s.tick<30*450){
    if(s.tick===g.sign)sign=snapshot(g);
    if(s.tick>=issue&&(s.tick-issue)%1350===0)for(let i=0;i<5;i++)go(i,i===(k==='N'?3:4)?k:'J');
    g.step();
  }
  assert.equal(g.result,'Victory');assert.equal(g.exit,k);assert(g.posted(k)&&g.posted('J'));
  assert.equal(g.guard,k==='N'?'Bison':'Kestrel');assert.equal(g.counter,600);
  assert.equal(g.s,s);assert.equal(g.sign-g.wagon,360);assert(sign);
  assert.deepEqual(snapshot(await g.retry('sign')),sign);
  assert.deepEqual(snapshot(await g.retry('window')),window);
  const ready=await g.retry('bend');assert.deepEqual(snapshot(ready),bend);
  assert(ready.manual);assert(ready.action());assert.equal(ready.blue().length,6);
  const last=snapshot(g);g.step();assert.deepEqual(snapshot(g),last);
  console.log(g.guard,k,s.tick,'unbroken, three crossings restored');
}
(async()=>{roads();rules();reserve();driver();await run('N');await run('P')})().catch(e=>{console.error(e.message.slice(0,360),e.stack.split('\n')[1]);process.exitCode=1});
