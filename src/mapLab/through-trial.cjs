'use strict';
const {resolve}=require('node:path');
const a=require(resolve(process.argv[2],'sim.cjs'))('light');
const [plan='north',n=1,first=2026,end=450,delay=0]=process.argv.slice(3);
for(let seed=+first;seed<+first+Number(n);seed++){
  const g=a.battle(seed,0,{through:!plan.includes('base')});
  const k=plan.includes('north')?'N':'P';
  let relief=0,stage=-1,signal=0,state=seed;
  const waits=[0,...Array.from({length:4},()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return delay==='vary'?state%451:Math.round(+delay*30);
  })];
  function go(i,path,mode='MOVE'){
    const ids=g.inPlay(i).map(u=>u.id);
    if(!ids.length)return false;
    for(const [j,k] of [...path].entries()){
      const v=g.sites[k];if(!g.command(ids,v.x,v.z,mode,!!j))return false;
    }
    return true;
  }
  function thrust(){
    if(plan.includes('idle'))return;
    if(plan.includes('base')||plan.includes('mass')){
      for(let i=0;i<5;i++)go(i,'J');
      return;
    }
    for(let i=0;i<5;i++){
      const point=plan.includes('leader')?4:plan.includes('scout')?2:3;
      const far=i===point||(plan.includes('double')&&i===2);
      go(i,far?k:'J');
    }
  }
  while(!g.result&&g.s.tick<30*Number(end)){
    const part=g.phase===3?4:g.phase;
    const age=g.s.tick-(part===4?g.wagon:g.stages[part]);
    if(part!==stage&&(part===0||age>=waits[part])){
      stage=part;
      if(part===0)go(0,'W');
      if(part===1){
        if(plan.includes('apple')){go(0,'A');go(1,'A')}
        else go(1,'M','SMOKE');
      }
      if(part===2){
        if(plan.includes('apple'))go(2,'D');
        go(3,'HS');
      }
      if(part===4)thrust();
    }
    if(g.manual&&!signal)signal=g.s.tick;
    if(g.manual&&g.s.tick-signal>=waits[3])g.action();
    if(part===4&&plan.includes('cover')&&age===60+waits[4])go(4,'J','SMOKE');
    if(part===4&&age>=waits[4]+1350&&(age-waits[4])%1350===0){
      if(plan.includes('relief')&&g.through){
        const roll=g.rollCall();
        const wave=roll.find(r=>r.lane&&!r.problem);
        if(!wave){
          const next=[4,3,0,2,1,5].map(i=>roll[i]).find(r=>!r.stay&&!r.problem&&!r.lane);
          if(next&&go(next.i,plan.includes('switch')?(k==='N'?'P':'N'):k))relief++;
        }
        if(!g.posted('J')){
          for(const r of g.rollCall())if(!r.out&&!r.lane&&!r.held)go(r.i,'J');
        }
      }else if(plan.includes('adapt')&&g.through&&g.blue().length>=2){
        const guard=g.posted(k);
        const left=[3,2,4,1,0,5].filter(i=>g.inPlay(i).length);
        const ordered=left.find(i=>Math.hypot(g.inPlay(i)[0].x-g.sites[k].x,g.inPlay(i)[0].z-g.sites[k].z)<=g.sites[k].radius)??left[0];
        for(const i of left){
          if(i===ordered){if(!guard)go(i,k)}
          else if(i!==5||left.length===2)go(i,'J');
        }
      }else thrust();
    }
    g.step();
  }
  const sec=t=>Math.round(t/30);
  console.log(JSON.stringify({seed,plan,result:g.result||'Pending',phase:g.phase,sec:sec(g.s.tick),wagon:sec(g.wagon),first:sec(g.firstGuard),mass:sec(g.both),relief,guard:g.guard,exit:g.exit,loss:g.s.stats.oreliaCasualties,armor:g.s.stats.oreliaArmorLost}));
}
