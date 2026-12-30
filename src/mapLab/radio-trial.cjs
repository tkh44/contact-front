'use strict';
// Same plan on both runs. Only a player answering the driver's call
// can give a relief order, using a team the field roster would allow.
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const a=require(resolve(process.argv[2],'sim.cjs'))('light');
const [first=2026,count=1,delay=0,plan='wait']=process.argv.slice(3);
for(let seed=+first;seed<+first+(+count);seed++){
  const g=a.battle(seed,0,{through:true});
  const send=(i,path,type='MOVE')=>{
    const ids=g.inPlay(i).map(u=>u.id);if(!ids.length)return;
    for(const [j,k] of [...path].entries()){
      const {x,z}=g.sites[k];
      assert(g.command(ids,x,z,type,!!j));
    }
  };
  let stage=-1,assigned=false;
  const calls=[],seen=new Set();
  while(!g.result&&g.s.tick<30*450){
    if(stage!==g.phase){
      stage=g.phase;
      if(!stage)send(0,'W');
      if(stage===1)send(1,'M','SMOKE');
      if(stage===2)send(3,'HS');
    }
    if(g.manual)g.action();
    if(g.wagon&&g.s.tick>=g.wagon+30*delay&&(g.s.tick-g.wagon-30*delay)%1350===0){
      const guard=g.inPlay(4)[0];
      for(let i=0;i<5;i++){
        if(i===4){
          if(!assigned){send(i,plan==='empty'?'J':'P');assigned=true}
          else if(!guard?.waypoints.length&&plan!=='empty')send(i,'P');
        }else if(!g.posted('J')&&!g.rollCall()[i].lane)send(i,'J');
      }
    }
    g.step();
    if(g.s.tick%30)continue;
    const signal=g.driverCall();
    if(!signal||seen.has(signal.key))continue;
    assert(!g.result&&g.counter===600&&!g.posted('N')&&!g.posted('P'));
    const roll=g.rollCall();
    assert(!roll.some(r=>r.lane&&!r.problem));
    seen.add(signal.key);
    const next=[0,3,2,1,5].map(i=>roll[i]).find(r=>!r.stay&&!r.out&&!r.lane&&!r.problem);
    calls.push([g.s.tick/30,signal.lead?.problem||'empty',next?.name]);
    if(plan!=='wait'&&next)send(next.i,plan==='platform'?'P':'N');
  }
  console.log(JSON.stringify({seed,delay:+delay,plan,ok:g.result==='Victory',clock:Math.floor(g.s.tick/30),
    loss:g.s.stats.oreliaCasualties,calls,guard:g.guard,exit:g.exit}));
}
