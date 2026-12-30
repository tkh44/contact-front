'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const a=load('light');
const order=(g,i,path,mode='MOVE')=>{
  for(const [j,k] of [...path].entries()){
    const v=g.sites[k];assert(g.command(g.wings[i].ids,v.x,v.z,mode,!!j));
  }
};
const tick=(g,check,seconds=120)=>{
  const stop=g.s.tick+30*seconds;
  while(!g.result&&!check()&&g.s.tick<stop)g.step();
  assert(check(),JSON.stringify([g.phase,g.s.timeSec,g.result,g.history.at(-1)]));
};
const place=(g,u,k)=>a.place(g.s,u,g.sites[k].x,g.sites[k].z);
const read=g=>JSON.stringify([g.phase,g.s.tick,g.history,g.queued,g.cuts,g.stages,g.orders,g.s.smokes,g.s.craters,g.s.stats,
  g.s.factions.orelia.offmap,g.s.buildings.map(b=>b.hp),
  g.s.units.map(u=>[u.id,u.x,u.z,u.hp,u.morale,u.suppression,u.ammo,u.order,u.waypoints,u.soldiers.map(m=>m.hp)])]);

function checkRoads(){
  const {s}=a.create();
  const [lark,rook,finch,tank,,,picket,gun]=s.units;
  const v=Object.fromEntries(s.vls.map(v=>[v.id,{...v,y:a.land.elevation(v.x,v.z)}]));
  for(const u of s.units)assert(a.free(s,u.x,u.z,u,3),u.typeId);
  for(const k of Object.keys(v))assert(a.free(s,v[k].x,v[k].z,'infantry',0),k);
  assert(a.hasClearShot(s,picket,v.A));assert(!a.hasClearShot(s,picket,v.W));
  assert(!a.hasClearShot(s,picket,rook));assert(a.hasClearShot(s,picket,{x:-54,z:30,y:a.land.elevation(-54,30)}));
  assert(a.hasClearShot(s,gun,v.B));assert(a.hasClearShot(s,gun,v.D));
  assert(!a.hasClearShot(s,gun,tank));assert(!a.hasClearShot(s,gun,v.W));
  for(const [x,start,end] of [[-118,82,165],[0,-260,189]]){
    for(let z=start;z<=end;z+=.5)for(const d of [-3,0,3])assert(a.free(s,x+d,z,'wheeled',1),[x+d,z].join());
  }
  let paths=0;
  for(const [u,goals] of [[lark,'WMAJ'],[rook,'AMJ'],[finch,'DHBJ'],[tank,'HGSJ']]){
    for(const k of goals){
      const pending=[{cmd:'ORDER_UNITS',faction:'orelia',unitIds:[u.id],x:v[k].x,z:v[k].z,orderType:'MOVE'}];
      const route=a.projectRoutes(s,pending).get(u.id);
      assert(route?.length,u.typeId+' to '+k);
      const end=route.at(-1);
      assert(Math.hypot(end.x-v[k].x,end.z-v[k].z)<v[k].radius);
      paths++;
    }
  }
  console.log(paths,'deployment routes, wagon roads and both gun sightlines passed');
}
async function run(){
  const g=a.battle();
  const ref=g.s;
  assert.equal(g.blue().length,1);assert.equal(g.s.units.length,1);assert(!g.action());
  assert(!g.command(g.wings[3].ids,0,0));
  order(g,0,'J');assert(g.undo());order(g,0,'W');
  tick(g,()=>g.phase===1);
  assert.equal(g.blue().length,2);assert(!g.action());
  order(g,1,'A');order(g,0,'A');
  tick(g,()=>g.phase===2);
  const one=read(g);
  assert.equal(g.blue().length,4);
  const original=g.blue();
  const total=()=>original.reduce((n,u)=>n+u.ammo,0);
  const ammo=total();
  order(g,2,'D');order(g,3,'HS');
  tick(g,()=>g.manual);
  assert(g.action());assert(!g.action());
  assert.equal(g.blue().length,6);
  for(let i=0;i<5;i++)order(g,i,'J');
  tick(g,()=>g.s.tick===g.wagon+60);
  order(g,4,'J','SMOKE');
  tick(g,()=>g.phase===4);
  const two=read(g);
  assert.equal(g.sign-g.wagon,360);
  assert.equal(g.blue().length,6);
  assert(g.spotted);assert.equal(g.s,ref);
  assert(original.every(u=>g.s.units.includes(u)));assert(total()<=ammo);

  while(!g.result&&g.s.tick<300*30){
    if((g.s.tick-g.wagon)%1350===0)for(let i=0;i<5;i++)if(g.inPlay(i).length)order(g,i,'J');
    g.step();
  }
  assert.equal(g.result,'Victory');
  assert(g.horns-g.wagon>=600);
  const last=read(g);
  g.step();assert(read(g)===last);
  assert(!(g.action()));assert(!g.command(g.wings[0].ids,0,0));
  const before=await g.retry('window');
  const after=await g.retry('sign');
  assert(one===read(before),'first checkpoint mismatch');assert(two===read(after),'second checkpoint mismatch');
  assert(last===read(g));assert.equal(before.phase,2);assert.equal(after.phase,4);
  console.log('One clock, 1/2/4/6, actual unit references, signal once, two exact retries and victory freeze',g.stages);
}
function fixtures(){
  // Isolate the rule being tested. Direct positioning is never used in
  // the browser or in the balance scripts.
  const g=a.battle();
  place(g,g.blue()[0],'W');g.step();
  const bad=g.inPlay(6)[0];
  g.safeTicks=119;g.step();assert.equal(g.phase,1);assert.equal(g.safeTicks,0);
  bad.ammo=0;g.step();assert.equal(g.phase,2);assert.equal(g.cuts[0],'Silenced');
  g.inPlay(7)[0].abandoned=true;g.step();
  assert(g.manual);assert(g.action());assert(!g.action());
  tick(g,()=>g.phase===4);
  const one=g.blue()[0],rider=g.inPlay(8)[0];
  g.s.units=[one,rider];
  place(g,one,'J');place(g,rider,'J');
  one.holdFire=rider.holdFire=true;
  g.counter=599;g.step();assert.equal(g.counter,0);
  g.s.units=[one];one.suppression=0;one.morale=100;one.moraleState='Stable';
  g.counter=598;g.step();assert.equal(g.counter,599);assert(!g.result);
  g.step();assert.equal(g.result,'Victory');
  const lost=a.battle();lost.s.units[0].alive=false;lost.step();assert.equal(lost.result,'Withdrawal');
  console.log('Clearance interrupted, disabled crew, no double send, interrupted final hold, victory boundary and defeat passed');
}
checkRoads();fixtures();run().catch(e=>{console.error(e.message.slice(0,320),e.stack.split('\n')[1]);process.exitCode=1});
