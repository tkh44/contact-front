'use strict';
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('siversk');
const [allocation='armor',plan='crossing',n=1,start=2026,end=525]=process.argv.slice(3);
for(let i=0;i<+n;i++){
  const seed=+start+i,g=a.battle(seed,0,{allocation}),s=g.s;
  const after=[];
  if(!g.plot(plan))throw Error('No plan');
  while(!g.result&&s.tick<+end*30){
    g.step();
    if(g.call===s.tick&&g.first==='F'){
      const v=g.sites[g.required];
      g.command(g.inPlay(g.required==='T'?0:1).map(u=>u.id),v.x,v.z);
    }
    if(s.tick%1800===0&&+n===1)console.log(Math.round(s.timeSec),g.goal,g.market.map(u=>[Math.round(u.x),Math.round(u.z),u.alive,u.waypoints.length]));
    if(g.first&&!g.held(g.first)&&!after.length)after.push(s.tick);
  }
  if(+n===1)console.log(g.history,s.units.filter(u=>u.alive).map(u=>[u.typeId,Math.round(u.x),Math.round(u.z),u.moraleState,u.waypoints.length]));
  console.log(JSON.stringify({seed,allocation,plan,win:g.result,t:Math.floor(s.timeSec),first:g.first,at:g.call&&Math.floor(g.call/30),turn:g.turn&&Math.floor(g.turn/30),broke:!!after.length,loss:s.stats.oreliaCasualties,armor:s.stats.oreliaArmorLost,goal:g.goal}));
}
