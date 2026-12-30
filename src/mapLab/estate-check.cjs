'use strict';
const assert=require('node:assert/strict');
const m=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('estate');
const g=m.battle(2026,24),s=g.s;
assert.equal(s.buildings.length,32);
const mobility=['infantry','tracked','wheeled','amphibious'];
for(const mode of mobility){
  for(let d=-720;d<=720;d++)for(const i of [-1,1]){
    assert.equal(m.getSpeedMultiplierAt(d,624*i,mode),0);
    assert.equal(m.getSpeedMultiplierAt(624*i,d,mode),0);
    assert(!m.free(s,d,644*i,mode,0));
    assert(!m.free(s,644*i,d,mode,0));
  }
  for(let x=-199;x<=199;x+=3)for(let z=-199;z<=199;z+=3)assert(!m.free(s,x,z,mode,0));
}
const hulls=[...new Map(s.units.filter(u=>['otf_rifle','otf_tank','otf_ifv'].includes(u.typeId)).map(u=>[u.typeId,u])).values()];
assert.equal(hulls.length,3);
let routes=0;
const points=s.vls.concat([[-538,-300],[-538,300],[518,245],[518,-270],[10,300],[-202,-530],
  [-540,537],[533,-539],[540,539],[-542,-537]].map(([x,z])=>({x,z})));
for(const u of hulls)for(const a of points)for(const b of points){
  if(a===b||!m.free(s,a.x,a.z,u,6)||!m.free(s,b.x,b.z,u,6))continue;
  m.place(s,u,a.x,a.z);
  const cmd={cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,orderType:'MOVE',x:b.x,z:b.z};
  const path=m.projectRoutes(s,[cmd]).get(u.id);
  const name=JSON.stringify([u.typeId,a.x,a.z,b.x,b.z]);
  assert(path?.length,name);
  assert(Math.hypot(path.at(-1).x-b.x,path.at(-1).z-b.z)<8,name);
  let prev=a;
  for(const q of path){
    const n=Math.ceil(Math.hypot(q.x-prev.x,q.z-prev.z)*2);
    for(let i=0;i<=n;i++){
      const x=prev.x+(q.x-prev.x)*i/n,z=prev.z+(q.z-prev.z)*i/n;
      assert(Math.abs(x)<624&&Math.abs(z)<624&&(Math.abs(x)>200||Math.abs(z)>200),name+' wall at '+x+','+z);
      assert(m.getSpeedMultiplierAt(x,z,u)>0,name+' obstacle at '+x+','+z);
    }
    prev=q;
  }
  routes++;
}
console.log(routes,'directed routes and wall checks passed');
const drill=m.battle(2026,24),all=drill.s.units;
for(const u of all)u.holdFire=true;
const moving=[...drill.inPlay(0),...drill.inPlay(1)];
for(const [i,route] of [[0,'B'],[1,'BCDA']]){
  for(const [j,v] of Array.from(route).entries()){
    const site=drill.sites[v];
    assert(drill.command(drill.wings[i].ids,site.x,site.z,'MOVE',j>0));
  }
}
const times=new Map(moving.map(u=>[u.id,[]]));
for(let t=0;t<54000;t++){
  m.advance(drill.s,drill.queued);
  for(const u of moving){
    const ts=times.get(u.id),v=drill.sites['BCDA'[ts.length]];
    if(v&&Math.hypot(u.x-v.x,u.z-v.z)<v.radius)ts.push(Math.round(t/30));
    assert(u.alive&&Math.max(Math.abs(u.x),Math.abs(u.z))<624&&Math.max(Math.abs(u.x),Math.abs(u.z))>200);
  }
  if(moving.every((u,i)=>times.get(u.id).length===(i<5?1:4)))break;
}
for(const u of moving)console.log(u.typeId,times.get(u.id).join(' → '),Math.round(u.x),Math.round(u.z));
assert(moving.every((u,i)=>times.get(u.id).length===(i<5?1:4)));
for(const size of [0,14,18,24]){
  const trial=m.battle(2026,size);
  assert.equal(trial.blue().length,size||14);
  assert.equal(trial.s.units.filter(u=>!u.auxiliary).length-trial.blue().length,size||13);
  assert.equal(new Set(trial.s.units.map(u=>u.id)).size,trial.s.units.length);
  for(const unit of trial.s.units)assert(m.free(trial.s,unit.x,unit.z,unit,4));
  for(const [x,z] of [[0,0],[623,623],[649,0],[0,-650],[-650,-126],[120,671]]){
    assert(!trial.command(trial.wings[0].ids,x,z));
  }
}
// Test the two independent clocks without fire or enemy dispatch.
function isolated(v,side){
  const test=m.battle(2026);
  const {s}=test;
  const at=test.sites[v];
  const visitor=s.units.find(u=>u.faction===side);
  for(const u of s.units)u.holdFire=true;
  if(v==='B')for(const u of test.inPlay(2))m.place(s,u,-362,202);
  m.place(s,visitor,at.x,at.z);
  const run=n=>{
    for(let i=0;i<n;i++){
      test.queued.length=0;test.step();
    }
  };
  return {test,s,visitor,run,at};
}
{
  const {test,s,visitor,run,at}=isolated('D','orelia');
  run(449);assert(!test.recall);
  m.place(s,visitor,330,-185);run(1);assert.equal(test.signal,0);
  m.place(s,visitor,at.x,at.z);
  run(450);assert(test.recall);
}
{
  const {test,s,visitor,run,at}=isolated('B','severia');
  run(1799);assert(!test.result);
  m.place(s,visitor,-430,174);run(1);assert.equal(test.cut,0);
  m.place(s,visitor,at.x,at.z);
  run(1800);assert.equal(test.result,'Withdrawal');
}
console.log('Rosters, illegal orders, interrupted switchboard and road closure checks passed');
