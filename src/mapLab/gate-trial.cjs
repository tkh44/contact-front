'use strict';
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('gate');
const [plan='pin',n=1,seed=2026,disabled=1,support='mortar',end=700]=process.argv.slice(3);
for(let i=0;i<+n;i++){
 const g=a.battle(+seed+i,0,{disabled:+disabled,support}),s=g.s;
 const go=(i,path,mode='MOVE')=>{
   for(const [n,k]of [...path].entries()){
     const v=g.sites[k];g.command(g.inPlay(i).map(u=>u.id),v.x,v.z,mode,n>0);
   }
 };
 function show(){
   console.log(Math.ceil(s.timeSec),g.tow,Math.round(g.tractor.x),g.counter,...[0,1,2,3,4].map(i=>g.inPlay(i).map(u=>Math.round(u.x/10)+','+Math.round(u.z/10)).join('/')),s.units.filter(u=>u.alive&&u.faction==='severia').map(u=>u.id.split('_')[1]).join(','));
 }
 const at=(x,z,type='BOMB')=>g.command(g.blue().map(u=>u.id),x,z,type);
 while(!g.result&&s.tick<+end*30){
   const t=s.tick/30;
   if(t===0&&['wings','road'].includes(plan)){if(!g.plot(plan))throw Error('Plot failed')}
   else if(t===0&&!plan.startsWith('idle')){
     go(0,'A');
     go(1,plan.startsWith('direct')?'A':'HYC');
     go(2,plan.startsWith('direct')?'SC':'MC');
     go(3,plan.startsWith('sweep')?'HYC':plan.startsWith('south')?'MC':plan.startsWith('relief')?'A':'AGC');
     go(4,'B');
     if(!plan.includes('bare')){
       if(plan.includes('ridge'))at(155,-170);
       else if(plan.includes('gun'))at(169,-10);
       else at(12,-34);
       at(-40,6,'SMOKE')
     }
   }
   if(!['wings','road'].includes(plan)&&!plan.includes('bare')&&!plan.includes('one')){
     if(t===10)plan.includes('gun')?at(82,44):at(169,-10);
     if(t===35)at(12,6,'SMOKE');
     if(t===67)at(118,104,'SMOKE');
     if(t===125)at(350,-8,'SMOKE');
   }
   if(plan.includes('press')&&t>=140&&t%70===0){
     if(!g.held('A'))go(0,'A');
     go(1,'C');go(2,'C');go(3,!g.held('A')?'A':'C');go(4,'A');
   }
   g.step();
   if(+n===1&&s.tick%1800===0)show();
 }
 if(+n===1){show();console.log(g.history)}
 console.log(JSON.stringify({seed:s.seed,plan,disabled:+disabled,support,result:g.result,t:Math.ceil(s.timeSec),lodge:g.lodge.hp,tow:g.tow,contact:g.contact,bridge:g.crossing,arch:g.breach,cas:s.stats.oreliaCasualties,blue:g.blue().length,craters:s.craters.length,red:s.units.filter(u=>u.faction==='severia'&&u.alive).length}));
}
