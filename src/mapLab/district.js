import {personnel} from './column.js';

// Optional long version of Open Country. Use only the formations left
// when two posts go clear. The courier and screen get no invulnerability.
export function districtRide(g,{enemy,op,announce,finish}){
  const {s,attached,sites}=g;
  const F={id:'F',name:'Farm track',x:-6,z:236,radius:41};
  const active=u=>u.alive&&!u.crewOut&&u.moraleState!=='Routed';
  const inside=u=>Math.hypot(u.x-F.x,u.z-F.z)<=F.radius;
  const list=()=>attached.filter(u=>!u.away&&active(u));
  const side=()=>s.units.filter(u=>u.faction==='severia'&&active(u)&&inside(u));
  const route=(units,v,append=false)=>units.length&&g.command(units.map(u=>u.id),v.x,v.z,'MOVE',append);
  const slips=[null,null],waiting=[0,0];
  const still=(u,i)=>!slips[i]&&active(u)&&!inside(u)&&!u.waypoints.length&&u.moraleState==='Stable';
  const entered=(u,i)=>slips[i]?'Away':!active(u)?'Lost':u.moraleState==='Panicked'?'Shaken':inside(u)?'Waiting':waiting[i]>=90?'Stopped':u.moraleState!=='Stable'?u.moraleState:'Field';
  const callers=()=>attached.map(entered);
  const choose=want=>g.blue()
    .filter(u=>!attached.includes(u)&&u.moraleState!=='Panicked'&&!u.immobilized&&want(u))
    .sort((a,b)=>Math.hypot(a.x-F.x,a.z-F.z)-Math.hypot(b.x-F.x,b.z-F.z))[0];
  const cover=()=>{
    const armor=choose(u=>u.isVehicle);
    const foot=choose(u=>!u.isVehicle);
    return [armor,foot].filter(Boolean);
  };
  function districtOrder(i,wide=false){
    if(!g.card||g.result||![0,1,2].includes(i))return false;
    const u=attached[i];
    if(i===2)return !!route(cover(),F);
    if(!list().includes(u)||u.moraleState==='Panicked')return false;
    if(!wide)return !!route([u],F);
    const v=i?{x:293,z:225}:{x:-334,z:242};
    return !!route([u],v)&&!!route([u],F,true);
  }
  Object.assign(g,{longPlain:true,callers,cover,slips,districtOrder,blocked:0});
  function counter(held){
    g.card=s.tick;g.phase=1;g.firstClear=[...held];sites.F=F;
    g.counterFrom=g.markers.find(k=>!held.includes(k));
    // Vesk draws the counterattack from the free flank. The original garrison
    // and any uncommitted wing assigned to that side head down the road.
    const free=g.counterFrom;
    const movers=free?[
      ...g.inPlay(enemy+'WNE'.indexOf(free)),
      ...g.columns.filter(c=>c.k===free).flatMap(c=>c.units.filter(active))
    ]:[];
    g.push=movers;
    if(movers.length)g.queued.push(op(movers.map(u=>u.id),F,'MOVE','severia'));
    announce('“Two bicycles at the farm. Send Finch and Wick.”'+
      (movers.length?' A column is moving out from '+sites[free].name+'.':' The road looks quiet.'));
  }
  function returns(held){
    if(!g.card)counter(held);
    const red=side().length;
    g.blocked=red&&!g.any('F')?g.blocked+1:0;
    if(g.blocked===1)announce('The bicycles are under fire. Get a team into F.');
    if(g.blocked>=1350)return finish(false,'The farm track is cut. The district cannot get through.');
    if(!red){
      for(const [i,u] of attached.entries()){
        if(u.away||!active(u)||!inside(u)||u.moraleState==='Panicked')continue;
        slips[i]={tick:s.tick,record:personnel(u)};
        u.away=true;s.units=s.units.filter(v=>v!==u);
        announce(u.call+' through. '+u.aliveCount+' people on the road to Orchard.');
      }
    }
    for(const [i,u] of attached.entries()){
      waiting[i]=still(u,i)?waiting[i]+1:0;
      if(waiting[i]>=90&&waiting[i]<240&&s.tick%150===0){
        g.straggler=s.tick;
        announce(u.call+' is waiting for orders. Send them to F when the way is clear.');
      }
    }
    const sent=slips.filter(Boolean).length;
    if(!list().length&&!sent)return finish(false,'Neither valley team can carry the order. Try again from the first reserve.');
    if(!list().length&&held.length>=2&&!red){
      g.district=attached.map((u,i)=>slips[i]?.record||personnel(u));
      g.won=held;
      g.goal=held.map(k=>sites[k].name).join(' and ')+' clear';
      return finish(true,sent===2?'Both bicycles gone. The farm track is clear.':'One bicycle left under the tree. The order will get through.');
    }
    g.goal=red?'Clear the farm track at F':!list().length?'Reclaim any two assembly areas':
      'Send '+list().map(u=>u.call).join(' and ')+' to F';
  }
  return returns;
}
