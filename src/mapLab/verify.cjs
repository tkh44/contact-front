'use strict';
// Run against the exact bundled engine delivered with the lab.
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const orders={
  orchard:[[0,0,'W'],[21,1,'M'],[22,0,'M'],[86,2,'B'],[86,3,'B'],[124,0,'J'],[125,1,'J'],[126,3,'J'],[132,4,'J']],
  yard:[[0,1,'L'],[0,2,'P'],[85,2,'P'],[95,0,'S'],[95,1,'S'],[95,2,'S']],
  veyra:[[0,0,'B'],[0,1,'B'],[5,3,'C'],[55,1,'C'],[142,3,'D'],[143,1,'D'],[144,0,'A'],
    [212,1,'A'],[228,0,'A'],[233,2,'B'],[280,0,'A'],[296,1,'A']],
  plain:[[0,0,'W'],[0,1,'N'],[0,2,'E']]
};
function checkRoutes(m){
  const {s}=m.create();
  assert(s.buildings.length<=32);
  const list=s.units.filter(u=>['otf_rifle','otf_tank','otf_ifv'].includes(u.typeId));
  let n=0;
  for(const u of new Map(list.map(u=>[u.typeId,u])).values()){
    if(m.mapId==='veyra')for(let d=-320;d<=320;d+=2){
      for(const [x,z] of [[d,276],[d,-276],[276,d],[-276,d],[0,0]])
        assert.equal(m.getSpeedMultiplierAt(x,z,u),0);
    }
    for(const a of s.vls)for(const b of s.vls){
      if(a===b)continue;
      m.place(s,u,a.x,a.z);
      const cmd={cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,orderType:'MOVE',x:b.x,z:b.z};
      const p=m.projectRoutes(s,[cmd]).get(u.id);
      assert(p.length>0);
      assert(Math.hypot(p.at(-1).x-b.x,p.at(-1).z-b.z)<8);
      let prev=a;
      for(const q of p){
        const parts=Math.ceil(Math.hypot(q.x-prev.x,q.z-prev.z));
        for(let j=0;j<parts;j++){
          const x=prev.x+(q.x-prev.x)*j/parts,z=prev.z+(q.z-prev.z)*j/parts;
          assert(m.getSpeedMultiplierAt(x,z,u)>0,m.mapId+' '+a.id+b.id+' '+u.typeId+' '+x+','+z);
        }
        prev=q;
      }
      n++;
    }
  }
  return n;
}
for(const [id,commands] of Object.entries(orders)){
  const m=load(id),routes=checkRoutes(m);
  const g=m.battle(),{s}=g;
  for(let t=0;t<30*400&&!g.result;t++){
    if(g.manual&&(id!=='yard'||g.latch))g.action();
    for(const [start,j,z] of commands){
      if(start*30!==t)continue;
      const dest=g.sites[z];
      if(g.inPlay(j).length)assert(g.command(g.wings[j].ids,dest.x,dest.z));
    }
    g.step();
    if(id==='veyra')for(const u of s.units)if(u.alive){
      assert(Math.max(Math.abs(u.x),Math.abs(u.z))<265,'exited the wall');
      assert(Math.abs(u.x)>106||Math.abs(u.z)>94,'inside keep');
    }
  }
  assert.equal(g.result,'Victory',id);
  if(id==='veyra')assert(g.pursuit&&g.gardens&&g.turned&&['A','B','D'].every(g.held));
  if(id==='orchard')assert(g.phase===3&&g.counter>=600);
  if(id==='yard')assert(g.sent&&g.latch&&g.safe>0&&g.safe<=6);
  if(id==='plain')assert(g.committed&&g.markers.filter(g.held).length>=2);
  console.log(id,routes,'routes, victory at',Math.round(s.timeSec),'s,',g.message);
}
