'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {readFileSync}=require('node:fs');
const open=require(resolve(process.argv[2],'sim.cjs')),night=open('dusk');
const day=Function(readFileSync(resolve(__dirname,'lantern.js'),'utf8')+'\nreturn workDay')();
const [plan='20',n='8',start='2026']=process.argv.slice(3);
for(let seed=Number(start);seed<Number(start)+Number(n);seed++){
  const {receipt,tick}=day(open,plan!=='shut',seed);
  const g=night.battle(seed,0,receipt);
  const go=(i,path)=>{
    for(const [j,k] of [...path].entries()){
      const v=g.sites[k];if(g.inPlay(i).length)assert(g.command(g.wings[i].ids,v.x,v.z,'MOVE',j>0));
    }
  };
  const drain=plan==='drain'||plan==='shut';
  if(drain||plan==='rush')for(let i=0;i<3;i++)go(i,drain?'WTS':'S');
  else go(2,'S');
  let alert=0,first=0,petar=0;
  while(!g.result&&g.s.tick<30*400){
    if(g.s.tick===30*Number(plan)){go(0,'PS');go(1,'PS')}
    g.step();
    if(!alert&&g.alarm)alert=g.s.tick;
    if(!first&&g.safe)first=g.s.tick;
    if(!petar&&g.members()[5].state==='Lost')petar=g.s.tick;
  }
  console.log(JSON.stringify({seed,plan,day:tick,night:g.s.tick,first,alert,petar,safe:g.safe,
    lost:g.members().filter(p=>p.state==='Lost').map(p=>p.id),result:g.result||'Pending'}));
}
