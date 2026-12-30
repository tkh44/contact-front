'use strict';
const assert=require('node:assert/strict');
const [out,sizeArg,plan='wheel',n='1',start='2026',duration='1200']=process.argv.slice(2);
const size=Number(sizeArg||0);
const m=require(require('node:path').resolve(out,'sim.cjs'))('estate');
function run(seed){
  const g=m.battle(seed,size),{s,wings}=g;
  const send=(name,route,how='MOVE')=>{
    const w=wings.find(w=>w.name===name&&w.friendly);
    if(!w||!g.inPlay(wings.indexOf(w)).length)return;
    for(const [j,v] of Array.from(route).entries()){
      const {x,z}=g.sites[v];
      assert(g.command(w.ids,x,z,how,j>0));
    }
  };
  const early=plan==='early';
  const stand=plan==='stand',guard=plan==='guard';
  assert(['wheel','early','stand','guard','rush','wait'].includes(plan));
  send('Line',stand?'A':'B');
  send('Armor',stand?'D':plan==='rush'?'CD':'BCD');
  send('Guns','CD');send('Mobile','CD');send('Reserve',guard?'B':'CD');
  const stamp=performance.now();
  let counter=0,turned=0,firstB=0;
  const timers={};
  for(let tick=0;tick<30*Number(duration)&&!g.result;tick++){
    if(!stand&&!counter&&(early&&s.timeSec>315||plan!=='wait'&&g.turned&&s.timeSec>345||g.recall)){
      counter=s.timeSec;send('Line','A');send('Mobile','A');
    }
    if(g.recall&&!turned&&s.tick>=g.recall+30*50){
      turned=s.timeSec;
      if(g.inPlay(3).some(u=>u.x>0&&u.z<0)||g.inPlay(1).length>=3){
        const vehicles=g.inPlay(1).filter(u=>u.isVehicle);
        const v=g.sites.A;
        if(vehicles.length)g.command(vehicles.slice(0,2).map(u=>u.id),v.x,v.z);
      }
    }
    g.step();
    for(const u of s.units)if(u.alive)assert(Math.max(Math.abs(u.x),Math.abs(u.z))<624&&
      Math.max(Math.abs(u.x),Math.abs(u.z))>200,'breach '+[u.x,u.z]);
    if(!firstB&&g.inPlay(0).some(u=>u.z>340))firstB=s.timeSec;
    if(tick%30===0)for(const site of ['A','B','C','D']){
      if(g.held(site))timers[site]=(timers[site]||0)+1;
    }
  }
  const summary={seed,size,plan,result:g.result||'Unresolved',t:Math.round(s.timeSec),ms:Math.round(performance.now()-stamp),
    held:g.markers.filter(g.held).join(''),timers,loss:s.stats.oreliaCasualties,armor:s.stats.oreliaArmorLost,
    pursuit:Math.round(g.pursuit/30)||0,firstB:Math.round(firstB),seen:g.relieved||'-',garden:Math.round(g.gardens/30)||0,
    turned:Math.round(g.turned/30)||0,recall:Math.round(g.recall/30)||0,counter:Math.round(counter)};
  if(process.env.DETAIL)console.error(g.history.map(e=>[e.time,e.text]),wings.map((w,i)=>[w.name,g.inPlay(i).map(u=>[Math.round(u.x),Math.round(u.z),u.moraleState])]));
  console.log(JSON.stringify(summary));
}
for(let i=0;i<Number(n);i++)run(Number(start)+i);
