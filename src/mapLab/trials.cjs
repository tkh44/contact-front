'use strict';
// Reproducible scripted exercises, not estimates of human win rates.
// Output one record per battle so that interrupted studies can be inspected.
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const scripts={
  veyra:{
    turn:[[0,'Line','B'],[0,'Armor','B'],[5,'Guns','C'],[55,'Armor','C'],
      [18,'Reserve','C'],[26,'Mobile','C'],[98,'Mobile','D'],[133,'Reserve','D'],
      [142,'Guns','D'],[143,'Armor','D'],[144,'Line','A'],[183,'Mobile','A'],
      [212,'Armor','A'],[228,'Line','A'],[233,'Screen','B'],[280,'Line','A'],[296,'Armor','A'],[320,'Reserve','D']],
    cover:[[0,'Line','B'],[0,'Armor','B'],[0,'Screen',[-150,-85],'SMOKE'],
      [2,'Guns','C'],[3,'Reserve','C'],[5,'Mobile','C'],[50,'Armor','C'],[18,'Screen',[-160,-40],'SMOKE'],
      [98,'Mobile','D'],[116,'Reserve','D'],[121,'Guns','D'],[126,'Armor','D'],
      [179,'Screen',[-150,-121],'SMOKE'],[182,'Line','A'],[214,'Guns','D'],[220,'Mobile','A'],[241,'Armor','A'],
      [243,'Line','A'],[264,'Reserve','D'],[296,'Armor','A'],[310,'Line','A'],[334,'Guns','D']],
    sweep:[[0,'Line','B'],[0,'Armor','B'],[0,'Line',[-137,-109],'SMOKE'],[7,'Reserve','D'],[8,'Mobile','D'],
      [22,'Guns','C'],[43,'Armor','C'],[108,'Armor','D'],[134,'Guns','D'],[150,'Line','A'],
      [185,'Mobile','D'],[208,'Screen',[-125,-158],'SMOKE'],[211,'Line','A'],
      [221,'Armor','A'],[246,'Mobile','A'],[290,'Line','A'],[311,'Reserve','A'],[330,'Guns','D']],
    stand:[[0,'Line','A'],[0,'Armor','A'],[4,'Guns','C'],[9,'Reserve','C'],[11,'Mobile','D'],
      [33,'Screen','B'],[110,'Reserve','D'],[131,'Guns','D'],[144,'Armor','D'],[156,'Line','A'],
      [201,'Mobile','D'],[238,'Armor','D'],[252,'Line','A'],[290,'Guns','D'],[325,'Armor','D']]
  },
  plain:{
    split:[[0,'West','W'],[0,'Center','N'],[0,'East','E'],[7,'Reserve','W'],[30,'Mobile','E'],
      [113,'Center','N'],[135,'East','E'],[176,'West','W'],[200,'Mobile','N'],[230,'Center','N']],
    hook:[[0,'West','W'],[0,'Center','E'],[0,'East','E'],[0,'Mobile','E'],[9,'Reserve','N'],
      [90,'Center','N'],[104,'West','W'],[120,'Mobile','N'],[150,'East','E'],[176,'Center','N'],[240,'Reserve','W']]
  }
};
// Finish the turn by rolling guns and reserves west after D has had time to fall.
// Keep the screen in B and one group at D. Repeat on commands that go to ground.
scripts.veyra.pincer=[...scripts.veyra.turn,[282,'Guns','A'],[310,'Mobile','A'],[340,'Armor','A'],
  [344,'Line','A'],[360,'Guns','A'],[389,'Mobile','A'],[400,'Armor','A'],[412,'Line','A']];
function run(m,size,plan,seed){
  const g=m.battle(seed,size),s=g.s,id=m.mapId;
  const friendly=g.wings.filter(w=>w.friendly);
  const units=s.units.filter(u=>u.faction==='orelia');
  assert.equal(units.length,size||(id==='veyra'?14:12));
  assert.equal(s.units.length-units.length,size||(id==='veyra'?13:12));
  const commands=scripts[id][plan].filter(([,name])=>friendly.some(w=>w.name===name))
    .sort((a,b)=>a[0]-b[0]).map(([t,n,z,type])=>[t*30,friendly.find(w=>w.name===n),z,type]);
  let idx=0,edges=0,blocked=0,westLast=0;
  const retreat=units.filter(u=>u.x<0&&u.z<0);
  const crossed=new Set(), arrivals=new Set();
  const stamp=performance.now();
  for(let i=0;i<30*limit&&!g.result;i++){
    while(commands[idx]?.[0]===i){
      const [,w,site,type]=commands[idx++],dest=Array.isArray(site)?{x:site[0],z:site[1]}:g.sites[site];
      if(g.inPlay(g.wings.indexOf(w)).length)assert(g.command(w.ids,dest.x,dest.z,type));
    }
    g.step();
    if(id==='veyra'){
      for(const u of s.units){
        if(u.alive&&(Math.abs(u.x)>264||Math.abs(u.z)>264||Math.abs(u.x)<106&&Math.abs(u.z)<94))edges++;
      }
      if(plan!=='stand'&&i<142*30)for(const u of retreat){
        if(!u.alive||crossed.has(u.id))continue;
        if(u.z>0){crossed.add(u.id);westLast=s.timeSec}
        if(i===140*30&&u.moraleState==='Stable'&&u.waypoints.length)blocked++;
      }
    }
    if(i%30===0)for(const v of g.markers)if(g.held(v))arrivals.add(v);
  }
  return {id,size,plan,seed,result:g.result||'Unresolved',seconds:+s.timeSec.toFixed(1),
    surviving:g.blue().length,casualties:s.stats.oreliaCasualties,vehicles:s.stats.oreliaArmorLost,
    ms:+(performance.now()-stamp).toFixed(1),pursuit:!!g.pursuit,turned:!!g.turned,
    end:g.markers.filter(g.held).join(''),held:[...arrivals].join(''),crossed:crossed.size,westLast:+westLast.toFixed(1),edges,blocked};
}
const [id,size,plan,count,duration]=process.argv.slice(3),m=load(id),limit=Number(duration||400);
assert(scripts[id]?.[plan]&&Number(count)>0&&limit>0,'Set the field, size, plan and run count');
for(let i=0;i<Number(count);i++){
  const row=run(m,Number(size),plan,2026+i);
  console.log(JSON.stringify(row));
  assert.equal(row.edges,0,JSON.stringify(row));
}
