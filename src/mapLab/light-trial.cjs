'use strict';
const assert=require('node:assert/strict');
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('light');
const [plan='gate',n=1,first=2026,end=450,delay=0]=process.argv.slice(3);
for(let seed=+first;seed<+first+Number(n);seed++){
  const g=a.battle(seed);
  let stage=-1,smoked=false,signal=0;
  // Independent of simulation randomness. Vary reading time separately at
  // the window, the sheets, the wagon and the first unrestricted order.
  let state=seed;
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
  const issue=()=>{
    if(g.phase===0)assert(go(0,'W'));
    if(g.phase===1){
      if(plan.includes('wait'))return;
      if(plan.includes('mist'))go(1,'M','SMOKE');
      else if(plan.includes('dash'))go(1,'M');
      else{
        go(1,'A');
        if(!plan.includes('single'))go(0,'A');
      }
    }
    if(g.phase===2){
      if(plan.includes('scout')){go(2,'D');go(3,'HS')}
      else if(plan.includes('ditch')){go(2,'D');go(3,'H')}
      else if(plan.includes('blind'))go(3,'B');
      else if(plan.includes('sheet'))go(2,'S','SMOKE');
      else go(3,'HS');
    }
    if(g.phase>=3){
      if(plan.includes('idle'))return;
      if(plan.includes('turn')){
        go(3,'SGJ');go(2,'A');go(0,'J');go(1,'J');go(4,'J');
      }else if(plan.includes('hook')){
        go(3,'G');go(2,'M');go(0,'W');go(1,'A');go(4,'W');go(5,'J','FIRE');
      }else if(plan.includes('wing')){
        go(0,'M');go(1,'W');go(3,'EJ');go(2,'G');go(4,'J');
      }else{
        for(let i=0;i<5;i++)go(i,'J');
      }
    }
  };
  while(!g.result&&g.s.tick<30*Number(end)){
    const part=g.phase===3?4:g.phase;
    const age=g.s.tick-(part===4?g.wagon:g.stages[part]);
    if(part!==stage&&(part===0||age>=waits[part])){stage=part;issue()}
    if(g.phase===2&&plan.includes('ditch')&&!smoked&&g.spotted)smoked=go(2,'S','SMOKE');
    if(g.manual&&!signal)signal=g.s.tick;
    if(g.manual&&g.s.tick-signal>=waits[3])g.action();
    if(part===4&&plan.includes('cover')&&age===60+waits[4])go(4,'J','SMOKE');
    if(part===4&&plan.includes('hook')&&age%900===0&&age>0){
      go(3,'J');go(0,'J');go(4,'J');go(2,'J');
    }
    if(part===4&&plan.includes('push')&&age>=waits[4]+1350&&(age-waits[4])%1350===0)
      for(let i=0;i<5;i++)go(i,'J');
    g.step();
  }
  const sec=t=>Math.round(t/30);
  console.log(JSON.stringify({seed,plan,waits,result:g.result||'Pending',phase:g.phase,sec:sec(g.s.tick),stages:g.stages.map(sec),cuts:g.cuts,spot:sec(g.spotted),loss:g.s.stats.oreliaCasualties,armor:g.s.stats.oreliaArmorLost}));
}
