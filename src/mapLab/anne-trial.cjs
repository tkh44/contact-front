'use strict';
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('anne');
const [plan='split',n=1,seed=2026,delay=0,end=420]=process.argv.slice(3);
for(let i=0;i<+n;i++){
 const g=a.battle(+seed+i),s=g.s;
 function go(w,path){
   [...path].forEach((k,j)=>{const v=g.sites[k];g.command(g.inPlay(w).map(u=>u.id),v.x,v.z,'MOVE',!!j)});
 }
 function show(){
   console.log(s.timeSec,s.vls.map(v=>v.id+':'+(v.owner||'-').slice(0,1)+Math.round(v.capture)).join(' '),
     s.units.map(u=>!u.alive?'×':Math.round(u.x)+','+Math.round(u.z)).join(' '),
     g.trucks.map(t=>t.immobilized?'DITCH '+(t.trackService||0):t.convoyStatus+(t.waitFor||'')).join(' '));
 }
 while(!g.result&&s.tick<+end*30){
   if(s.tick===+delay*30){
     if(plan==='split'||plan==='cover'){
       g.recover();go(1,'W');go(2,'C');go(3,'E');go(4,plan==='cover'?'E':'W');g.dispatch(2,'east');
     }else if(plan==='east'){
       go(1,'E');go(2,'C');go(3,'E');go(4,'E');g.dispatch(2,'east');g.dispatch(3,'east');
     }else if(plan.startsWith('west')){
       go(1,'M');go(2,'W');go(3,'W');go(4,'W');
     }
   }
   if(plan==='cover'&&s.tick>=(+delay+90)*30&&g.recovered)g.dispatch(1,'west');
   if(plan==='split'&&g.recovered)g.dispatch(1,'west');
   if(['split','cover'].includes(plan)&&s.convoy.lost)g.dispatch(3,g.held('M')?'west':'east');
   if(plan.startsWith('west')&&s.tick===(+delay+Number(plan.slice(4)))*30){
     g.dispatch(2,'west');g.dispatch(3,'west');
   }
   g.step();
   if(+n===1&&s.tick%600===0)show();
 }
 if(+n===1){show();console.log(g.history)}
 console.log(JSON.stringify({plan,seed:+seed+i,delay:+delay,result:g.result,t:Math.ceil(s.timeSec),cas:s.stats.oreliaCasualties,lost:s.convoy.lost,intact:g.intact,rescue:g.recovered,call:g.call?Math.ceil(g.call/30):0,loads:g.receipts.map(t=>t.n)}));
}
