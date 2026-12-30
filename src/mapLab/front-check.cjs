'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const spec=(groups,x,z,r,ranks=2,angle=0)=>({
  groups,a:[x-r*Math.cos(angle),z-r*Math.sin(angle)],b:[x+r*Math.cos(angle),z+r*Math.sin(angle)],
  ranks,type:'MOVE',append:false,reverse:false
});
const roster=g=>g.wings.flatMap((w,i)=>w.friendly?[i]:[]);
const state=g=>JSON.stringify([g.s.tick,g.orders,g.queued,g.history,g.phase,g.result,g.s.stats,g.s.units.map(u=>[
  u.id,u.alive,u.hp,u.ammo,u.suppression,u.moraleState,u.x,u.z,u.targetFacingYaw,u.order,u.waypoints])]);
function inspect(m,g,p){
  const preview=g.surveyFront(p);
  if(!preview.ok)return 0;
  const ids=new Set(preview.slots.map(q=>q.id));
  assert.equal(ids.size,g.blue().length);
  const reverse=g.surveyFront({...p,reverse:true});
  assert(reverse.ok);assert.deepEqual(reverse.slots,preview.slots);
  assert(Math.abs(reverse.nx+preview.nx)<1e-8&&Math.abs(reverse.nz+preview.nz)<1e-8);
  for(const q of preview.slots){
    const u=g.s.units.find(u=>u.id===q.id);
    for(const other of preview.slots){
      if(q!==other)assert(Math.hypot(q.x-other.x,q.z-other.z)>=13.99);
    }
    const way=preview.routes.get(q.id);
    assert(Math.hypot(way.at(-1).x-q.x,way.at(-1).z-q.z)<=5);
    let prev=u;
    for(const v of way){
      const n=Math.ceil(Math.hypot(v.x-prev.x,v.z-prev.z)*2);
      for(let i=1;i<=n;i++){
        const x=prev.x+(v.x-prev.x)*i/n,z=prev.z+(v.z-prev.z)*i/n;
        assert(m.free(g.s,x,z,u,0),u.id+' blocked '+x+','+z);
      }
      prev=v;
    }
  }
  return ids.size;
}
function matrix(key,size){
  const m=load(key),g=m.battle(2026,size),groups=roster(g),plain=key==='plain';
  const baseline=state(g);
  const points=plain?[[0,90],[-260,-67],[-15,-185],[259,-58],[0,0]]:[[-427,419],[405,419],[406,-413],[-412,-409]];
  let routes=0,refused=0;
  for(const [x,z] of points)for(const ranks of [1,2])for(let i=0;i<4;i++){
    const count=inspect(m,g,spec(groups,x,z,187/ranks,ranks,Math.PI*i/4));
    routes+=count;if(!count)refused++;
  }
  const p=plain?spec(groups,0,65,200,1):spec(groups,405,419,93);
  assert.equal(state(g),baseline);
  for(const wrong of [{groups:[]},{groups:[1,1]},{groups:[groups.length]},{ranks:3},{type:'SMOKE'},
      {b:p.a},{a:[NaN,17]},{a:[-1500,-1500]}]){
    assert(!g.align({...p,...wrong}));
  }
  if(plain)assert(!g.align(spec(groups,0,90,200,1)));
  else{
    assert(!g.align(spec(groups,0,0,425)));
    assert(!g.align(spec(groups,0,625,280)));
  }
  assert.equal(state(g),baseline);
  assert(g.command(g.inPlay(0).map(u=>u.id),p.a[0],p.a[1],'SMOKE'));
  const smoke=state(g);
  assert(g.align(p));
  assert.equal(g.queued.filter(q=>q.frontPart).length,g.blue().length);
  const first=state(g);
  const second=plain?spec(groups,0,35,195,1):spec(groups,406,-413,93);
  assert(g.align({...second,append:true,reverse:true,type:'ATTACK_MOVE'}));
  assert(g.queued.at(-1).queue);
  assert(g.undo());assert.equal(state(g),first);assert(g.undo());assert.equal(state(g),smoke);
  assert(g.undo());assert.equal(state(g),baseline);
  const [shaken,stuck]=g.blue();
  shaken.moraleState='Panicked';stuck.immobilized=true;
  assert.equal(groups.flatMap(g.frontWaiting).length,2);
  assert(g.align(p));
  assert.equal(g.orders[0][1].length,g.blue().length-2);
  assert(!g.queued.some(q=>q.unitIds.includes(shaken.id)||q.unitIds.includes(stuck.id)));
  assert(g.undo());
  shaken.moraleState='Stable';stuck.immobilized=false;
  const preview=g.surveyFront(p);
  assert(g.align(p));g.step();
  for(const q of preview.slots){
    const end=g.s.units.find(u=>u.id===q.id).waypoints.at(-1);
    assert(end&&Math.hypot(end.x-q.x,end.z-q.z)<=5,key+' '+q.id+' first tick');
    assert(Math.cos(end.facingYaw-Math.atan2(preview.nx,preview.nz))>.999);
  }
  assert(!g.undo());
  console.log(key,size||'base',routes,'routes sampled',refused,'layouts declined');
}
async function retry(key){
  const plain=key==='plain';
  const g=load(key).battle(2026,24);
  if(plain){
    assert(g.align(spec([0,1,4],-259,-19,63)));
    assert(g.align(spec([2,3],259,-58,54)));
  }else{
    assert(g.plan('guard'));
    assert(g.align(spec([0],-427,419,46)));
  }
  const keyframe=()=>plain?g.commitAt:g.regrouped;
  while(!g.result&&!keyframe()&&g.s.tick<15000)g.step();
  assert(keyframe());
  const expected=state(g);
  for(let i=0;i<60;i++)g.step();
  const before=state(g);
  const restored=await g.retry(plain?'dust':'yard');
  assert(state(restored)===expected);
  assert(state(g)===before);
  console.log(key,'retry matched at',keyframe());
}
(async()=>{
 for(const k of ['plain','estate']){
   for(const n of [24,18,14,0])matrix(k,n);
   await retry(k);
 }
})().catch(e=>{console.error(e.message.slice(0,300),e.stack?.split('\n').filter(t=>t.includes('front-check')));process.exitCode=1});
