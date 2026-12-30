'use strict';
const {resolve}=require('node:path'),load=require(resolve(process.argv[2],'sim.cjs'));
const a=load('right');
const [plan='stay',n=1,seed=2026,early=1,source='solo',end=660]=process.argv.slice(3);
let dawn;
if(source!=='solo'){
 const gate=load('gate').battle(2026);gate.plot(source);
 while(!gate.result&&gate.s.tick<18000)gate.step();
 if(!gate.dawn)throw Error('Unfinished approach');dawn=gate.dawn;
}
for(let i=0;i<+n;i++){
 const g=a.battle(+seed+i,0,dawn),s=g.s;
 const escorts=plan.includes('trade')?['Reed','Tern']:['Pine','Saw'];
 if(!g.confirm(escorts,escorts.slice(0,+early)))throw Error('Bad roll');
 function go(w,k,mode='MOVE'){
   const v=g.sites[k];g.command(g.inPlay(w).map(u=>u.id),v.x,v.z,mode);
 }
 const line=()=>g.s.units.filter(u=>u.alive&&u.faction==='orelia');
 if(plan.includes('wall')){go(2,'A');go(3,'T')}
 if(plan.includes('town')){go(3,'T')}
 if(plan.includes('rank')){go(2,'A');go(3,'A')}
 while(!g.result&&s.tick<+end*30){
   if(g.manual)g.action();
   if(g.clearAt){
     if(!g.called){
       if(!plan.includes('walk'))g.load('Heath');
       g.comeHome();
     }
     if(g.canRescue)g.rescue();
   }
   g.step();
   if(+n===1&&s.tick%1200===0)console.log(Math.floor(s.timeSec),g.goal,g.blocked,line().length,g.cars.map(c=>[c.stage,Math.round(c.x)]),g.lorry.stage);
 }
 if(+n===1){console.log(g.history);console.log(line().map(u=>[u.call,Math.round(u.x),Math.round(u.z),u.moraleState,u.order,u.immobilized]))}
 console.log(JSON.stringify({seed:s.seed,plan,early:+early,source,win:g.result,t:Math.round(s.timeSec),ward:g.ward,clear:g.clearAt,lead:g.transfer?.lead,out:g.out.length,sent:g.sent.length,loss:s.stats.oreliaCasualties,removed:g.removed,perfect:g.distinction}));
}
