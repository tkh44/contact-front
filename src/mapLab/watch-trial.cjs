'use strict';
const {resolve}=require('node:path');
const [dir,strength='18',number='8',start='2026']=process.argv.slice(2);
const {battle}=require(resolve(dir,'sim.cjs'))('estate');
const n=Number(strength);
for(let seed=+start;seed<+start + +number;seed++){
  const g=battle(seed,n);
  g.plan('guard');
  let available=false,called=false,used=0;
  while(!g.result&&g.s.tick<810*30){
    if(g.recall===g.s.tick){
      used=(n===18?g.readyToTurn():g.northDetachment()).length;
      available=n===18?g.countermarch(true,true):g.longTurn();
      if(!available)g.countermarch(n===18);
    }
    if(g.followAt===g.s.tick)called=g.countermarch(false);
    g.step();
  }
  console.log(JSON.stringify({n,seed,used,available,called,result:g.result||'unfinished',
    time:Math.floor(g.s.tick/30),loss:g.s.stats.oreliaCasualties,armor:g.s.stats.oreliaArmorLost,
    stopped:g.veyra?.disabled,solo:g.circuit.some(t=>t.times.length===4),
    track:g.circuit.map(t=>t.times.map(k=>Math.floor(k/30)))}));
}
