'use strict';
const assert=require('node:assert/strict');
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('last');
const [plan='J',n=1,first=2026,early=1,end=650]=process.argv.slice(3);
for(let seed=+first;seed<+first+Number(n);seed++){
  const g=a.battle(seed,0,{early:+early});
  const h=g.s;
  function task(name,k,mode='MOVE'){
    const u=g.manifest.find(v=>v.call===name),v=g.sites[k];
    g.command([u.id],v.x,v.z,mode);
  }
  const lane=plan[0]==='R'?'R':'J';
  if(plan!=='idle')assert(g.plan(lane));
  if(plan.includes('depot'))task('Bison','D');
  if(plan.includes('split'))g.setRally(1,'J');
  let recalled=false,draw=false,reinforced=false;
  const repairs=[];
  let peak=0,delay=0;
  for(let j=0;j<30*end&&!g.result;j++){
    if(g.manual)assert(g.action());
    if(plan.includes('cover')&&!reinforced&&h.timeSec>=152){
      for(const u of g.inPlay(1))task(u.call,'W');
      reinforced=true;
    }
    if(g.canRescue&&g.rescue())repairs.push(g.history.at(-1).text);
    if(g.busAt&&!draw&&plan.includes('early')){
      for(const i of [1,2])for(const u of g.inPlay(i))if(Math.hypot(u.x,u.z-62)>75)task(u.call,'P');
      draw=true;
    }
    if(g.ada&&!recalled){g.comeHome();recalled=true}
    g.step();
    if(j%30===0){
      peak=Math.max(peak,g.blue().length);
      if(g.cars.some(c=>c.stage==='shelter'))delay++;
    }
    if(process.env.TRACE&&j%900===0)console.log(j/30,g.phase,g.links,g.goal);
  }
  const outside=g.manifest.filter(u=>u.alive&&h.units.includes(u)).map(u=>u.call+':'+Math.round(u.x)+','+Math.round(u.z)+(u.immobilized?' stranded':'')+(u.moraleState==='Stable'?'':' '+u.moraleState)+' '+u.waypoints.length);
  console.log(JSON.stringify({plan,seed,early:+early,result:g.result||'Pending',t:Math.round(h.timeSec),phase:g.phase,reason:g.goal,peak,delay,loss:h.stats.oreliaCasualties,armor:h.stats.oreliaArmorLost,home:g.inside.length,last:g.message,blocked:g.blocked,shots:g.chosen.map(v=>Math.round(v[0]/30)),pass:g.pass.map(v=>Math.round(v[0]/30)),repairs,out:outside}));
}
