'use strict';
// Paired starts. No further orders apart from the return at the signal.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const [out,n,opening,mode='line',start='2026',count='1']=process.argv.slice(2);
const a=require(resolve(out,'sim.cjs'))('estate');
for(let seed=+start;seed<+start+(+count);seed++){
  const g=a.battle(seed,+n),{s}=g;
  assert(g.plan(opening));
  let wide=0,along=0,close=false,answer=false;
  const tankIDs=new Set(g.circuit.map(v=>v.id));
  while(!g.result&&s.tick<30*960){
    if(g.recall&&s.tick===g.recall){
      if(mode==='lap')close=+n===24?g.longTurn():g.countermarch(+n===18,true);
      if(!close)answer=g.countermarch(+n===18);
    }
    if(g.followAt&&s.tick===g.followAt)answer=g.countermarch(false);
    g.step();
    if(s.tick%30===0)for(const u of g.inPlay(1)){
      if(!tankIDs.has(u.id)||Math.abs(u.z)>200)continue;
      if(u.x>475)wide++;
      if(u.x>260&&u.x<475)along++;
    }
  }
  const sec=t=>t?Math.round(t/30):null;
  console.log(JSON.stringify({seed,n:+n,opening,mode,close,answer,wide,along,
    regroup:sec(g.regrouped),alarm:sec(g.alarm),bell:sec(g.recall),time:sec(s.tick),
    result:g.result||'Unfinished',disabled:g.column.filter(x=>['Taken','Hit'].includes(x.state)).length,
    loss:s.stats.oreliaCasualties,armor:s.stats.oreliaArmorLost,lap:g.circuit.filter(v=>v.times.length===4).length}));
}
