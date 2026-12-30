'use strict';
// Deliberately compare fixed orders. A player can adapt to the beam or
// draw the patrol to one side. Every night starts with a real gate release.
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const day=load('shift'),dusk=load('dusk');
function route(g,i,path){
  for(const [j,k] of Array.from(path).entries()){
    const v=g.sites[k];
    if(g.inPlay(i).length)assert(g.command(g.wings[i].ids,v.x,v.z,'MOVE',j>0));
  }
}
for(let seed=2026;seed<2026+Number(process.argv[3]||8);seed++){
  const a=day.battle(seed);route(a,1,'L');route(a,2,'P');
  while(a.s.timeSec<180&&!a.result){
    if(a.manual&&a.latch)a.action();
    a.step();
  }
  assert(a.receipt?.latch);
  for(const [plan,orders] of Object.entries({
    dash:[[0,0,'S'],[0,1,'S'],[0,2,'S']],
    drain:[[0,0,'WTS'],[0,1,'WTS'],[0,2,'WTS']],
    wait:[[30,0,'PS'],[30,1,'PS'],[30,2,'PS']],
    decoy:[[0,1,'L'],[29,0,'PS'],[31,2,'PS'],[52,1,'TS']]
  })){
    const g=dusk.battle(seed,0,a.receipt);
    let i=0,first=0;
    while(g.s.timeSec<380&&!g.result){
      if(g.safe&&!first)first=g.s.timeSec;
      while(orders[i]?.[0]*30===g.s.tick){
        const [,w,path]=orders[i++];route(g,w,path);
      }
      g.step();
      for(const u of g.s.units.filter(u=>u.alive))assert(Math.abs(u.x)<222&&Math.abs(u.z)<145);
    }
    console.log(JSON.stringify({plan,seed,first:Math.round(first),end:Math.round(g.s.timeSec),result:g.result||'Pending',
      saved:g.safe,alert:g.history.find(e=>e.text.includes('spotted'))?.time??null,
      lost:g.members().filter(p=>p.state==='Lost').map(p=>p.name)}));
  }
}
