'use strict';
const {resolve}=require('node:path');
const a=require(resolve(process.argv[2],'sim.cjs'))('plain');
const [plan='ends',size=24,response='cover',times=1,seed=2026]=process.argv.slice(3);
for(let i=0;i<+times;i++){
 const g=a.battle(+seed+i,+size,{longPlain:true}),{s}=g;
 if(!g.plan(plan))throw Error('No plan');
 let first,block=0,marked=0,over=0,threat=0;
 while(!g.result&&s.tick<30*730){
   g.step();
   if(plan==='draw'&&g.commitAt===s.tick)g.answer();
   if(s.tick===g.card&&!g.result){
     first=g.callers();threat=g.push.length;
     if(response!=='alone')g.districtOrder(2);
     if(response==='smoke'){
       const v=g.sites.F;
       g.command(g.blue().map(u=>u.id),v.x,v.z-73,'SMOKE');
     }
     if(response==='chase'&&g.counterFrom){
       const v=g.sites[g.counterFrom];
       g.command(g.inPlay(1).map(u=>u.id),v.x,v.z);
     }
     if(response!=='wait'){g.districtOrder(0,response==='wide');g.districtOrder(1,response==='wide')}
   }
   if(response==='wait'&&s.tick===g.card+1800){g.districtOrder(0);g.districtOrder(1)}
   if(g.card&&response!=='stalled'&&s.tick>g.card+(response==='wait'?1800:0)&&s.tick%150===0)
     for(const [i,label] of g.callers().entries())if(label==='Stopped')g.districtOrder(i);
   if(g.card){
     if(g.blocked>block)block=g.blocked;
     if(g.push.some(u=>u.alive&&Math.hypot(u.x+6,u.z-236)<41)&&!marked)marked=s.tick;
     if(g.markers.filter(g.held).length<2)over++;
   }
 }
 if(+times===1){
   console.log(g.history);
   console.log(g.attached.map(u=>[u.call,u.aliveCount,u.moraleState,Math.round(u.x),Math.round(u.z)]));
 }
 console.log(JSON.stringify({plan,size:+size,response,seed:+seed+i,first,threat,hit:marked,over,block,card:g.card||0,
    clear:g.firstClear?.join(''),won:g.won?.join(''),t:s.tick,result:g.result||'Pending',sent:g.slips.map(r=>r?.tick||0),loss:s.stats.oreliaCasualties,
    count:g.slips.map(r=>r?.record.count||0),armor:s.stats.oreliaArmorLost}));
}
