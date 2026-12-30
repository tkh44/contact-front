'use strict';
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('plain');
const [choice='split',number=1,seed=2026,size=0,end=440]=process.argv.slice(3);
for(let i=0;i<+number;i++){
 const g=a.battle(+seed+i,+size),s=g.s;
 if(choice==='forward'&&!g.deploy(1,-342,176))throw Error('Position blocked');
 if(!g.plan(choice==='forward'?'draw':choice))throw Error('Bad plan');
 while(!g.result&&s.tick<+end*30){
   g.step();
   if(['draw','forward'].includes(choice)&&s.tick===g.commitAt)g.answer();
 }
 if(+number===1)console.log(g.history);
 console.log(JSON.stringify({choice,size:+size,seed:+seed+i,win:g.result,t:Math.round(s.timeSec),first:g.committed,at:g.commitAt&&Math.floor(g.commitAt/30),second:g.relieved,vacated:!!g.vacated,won:g.won?.join(''),posts:g.breaks.size,pair:g.district?.filter(u=>u.alive).length,loss:s.stats.oreliaCasualties,armor:s.stats.oreliaArmorLost,columns:g.columns.map(c=>[c.k,Math.round((c.arrival||0)/30)])}));
}
