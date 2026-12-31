// Optional second half of First Light. Signal posts are mission targets,
// outside the ordinary victory-point table. The trucks follow these same
// centerlines in the closing shot and in the road clearance check.
export const fuelLanes={
  N:[[0,0],[0,-205],[0,-293]],
  P:[[0,0],[118,-82],[118,-205],[204,-205]]
};
export function throughRoad(g,{move,announce,finish,fit,all}){
  const {s,sites}=g;
  for(const [k,path] of Object.entries(fuelLanes)){
    const [x,z]=path.at(-2);
    sites[k]={id:k,name:k==='N'?'North road':'Platform',x,z,radius:34};
  }
  const guard=k=>g.blue().find(u=>fit(u)&&Math.hypot(u.x-sites[k].x,u.z-sites[k].z)<=sites[k].radius);
  g.through=true;
  g.posted=k=>g.held(k)&&!!guard(k);
  const route=()=>g.posted('N')?'N':g.posted('P')?'P':'';
  // No engineers in this roster. A stranded Bison counts only where it
  // stopped. A broken section can still rally and take the other post.
  function canSignal(){
    let mobile=0,junction=false,exit=false;
    for(const u of s.units){
      if(!u.alive||u.crewOut||u.faction!=='orelia')continue;
      if(!u.immobilized){
        if(++mobile===2)return true;
      }else{
        const inside=k=>Math.hypot(u.x-sites[k].x,u.z-sites[k].z)<=sites[k].radius;
        if(inside('J'))junction=true;
        if(inside('N')||inside('P'))exit=true;
      }
    }
    return mobile+Number(junction)+Number(exit)>=2;
  }
  function approach(){
    const lane=route();
    if(!g.firstGuard&&lane){
      g.firstGuard=s.tick;
      announce('Exit secured at '+sites[lane].name+'. Keep the Junction clear.');
    }
    if(g.posted('J')){
      g.counter=Math.min(600,g.counter+1);
      if(g.counter===600&&!lane&&!g.both){
        g.both=s.tick;
        announce('Junction secure. Leave one team here. Send another to North road or the Platform to release the tankers.');
      }
    }else{
      if(g.counter>=90)announce('You lost control of the Junction. Clear it and hold for another 20 seconds.');
      g.counter=0;
    }
    if(g.counter===600&&lane){
      g.exit=lane;g.horns=s.tick;
      const u=guard(lane);
      g.guard=g.wings.find(w=>w.ids.includes(u.id)).name;
      g.goal='The fuel road is open';g.phase=5;g.markers=['J',lane];g.stages.push(s.tick);
      finish(true,'Three tankers cleared the Junction via '+(lane==='N'?'the north road.':'the grain platform.'));
    }else if(!canSignal()){
      finish(false,'You need separate teams at the Junction and the exit. Retry the crossing.');
    }
  }
  function attack(t){
    // The armored car first checks the north fork, then comes down the hill.
    // The reserve runs on a fixed clock, with no knowledge of player orders.
    if(t===0)move(11,'N','MOVE');
    if(t===30*7){move(9,'J','MOVE');move(10,'J','MOVE')}
    if(t===30*6&&g.inPlay(11).length)announce('Enemy armored car on the north road. The Platform is an alternate exit.');
    if(t===30*42){move(11,'J','MOVE');move(8,'J','MOVE')}
    if(t===30*74){move(9,'J','MOVE');move(10,'J','MOVE')}
    if(t===30*110&&!g.counter)announce('Drop smoke on the Junction and attack from two sides. Save one team for North road or the Platform.');
  }
  const update=signalDuty(g,all);
  return t=>{attack(t);approach();update()};
}

// The driver sees friendly orders and only the public contest state of
// each circle. He cannot see through fog or issue orders for the player.
function signalDuty(g,all){
  const last=new Map();
  const {s,sites}=g;
  const inside=(u,k)=>Math.hypot(u.x-sites[k].x,u.z-sites[k].z)<=sites[k].radius;
  const inLane=(x,z)=>['N','P'].find(k=>inside({x,z},k));
  const standing=(u)=>u?.alive&&!u.crewOut&&!['Routed','Panicked'].includes(u.moraleState);
  const destination=u=>{
    const order=g.orders.findLast(o=>o[0]>=g.wagon&&o[1].includes(u.id)&&o[4]!=='SMOKE');
    const lane=order&&['MOVE','ATTACK_MOVE'].includes(order[4])?inLane(order[2],order[3]):'';
    return {order,lane};
  };
  const report=(u,i)=>{
    const {order,lane}=destination(u);
    const held=inside(u,'J')&&standing(u);
    const out=!u.alive?'lost':u.crewOut?'crew out':!standing(u)?u.moraleState.toLowerCase():u.immobilized?'immobile':'';
    const same=lane&&last.get(u.id)?.lane===lane?last.get(u.id):null;
    const issued=order?.[0];
    const fresh=issued===s.tick;
    const slow=!fresh&&same&&s.tick-same.tick>=450;
    const retreat=lane&&!fresh&&(['FALLBACK','REVERSE'].includes(u.order)||
      ['FALLBACK','REVERSE'].includes(u.waypoints.at(-1)?.orderType));
    const dropped=lane&&!fresh&&!u.waypoints.length&&u.order==='IDLE';
    const arrived=lane&&inside(u,lane)&&standing(u);
    const problem=arrived?(g.posted(lane)?'':'post contested'):out||(
      retreat?'falling back':dropped?'needs new orders':
      ['Pinned','Cowering'].includes(u.moraleState)?u.moraleState.toLowerCase():slow?'stopped for 15s':'');
    return {name:g.wings[i].name,i,lane,at:arrived,problem,out,held,when:order?.[0]??-1,
      detail:lane?Math.ceil(Math.hypot(u.x-sites[lane].x,u.z-sites[lane].z)):0};
  };
  g.rollCall=()=>{
    const rows=g.wings.slice(0,6).map((w,i)=>report(all[i],i));
    const keep=rows.filter(r=>r.held);
    for(const r of rows)r.stay=keep.length===1&&r.held;
    return rows;
  };
  // A read-only cue for the player. Only sample when the crossing
  // is open. A second guard making progress cancels the call.
  let blocked=null,darkSince=null;
  g.bothDark=()=>!g.result&&darkSince!=null&&s.tick-darkSince>=900;
  g.driverCall=()=>!g.result&&g.counter===600&&blocked?.ready?blocked:null;
  function checkPost(){
    if(g.both&&!g.result&&!g.posted('J')&&!g.posted('N')&&!g.posted('P')){
      darkSince??=s.tick;
    }else darkSince=null;
    if(g.counter<600||g.result){blocked=null;return}
    const list=g.rollCall().filter(r=>r.lane).sort((a,b)=>b.when-a.when);
    if(list.some(r=>!r.problem)){blocked=null;return}
    const lead=list[0];
    const key=list.map(r=>r.i+'-'+r.when).join(',')||'empty';
    const tick=key===blocked?.key?blocked.tick:s.tick;
    const hard=lead&&['crew out','immobile','lost'].includes(lead.out);
    const ready=!!hard||s.tick-tick>=(lead?30:5)*30;
    blocked={key,tick,ready,lead};
  }
  return ()=>{
    // Reissuing the same destination cannot hide a stranded guard.
    if(s.tick%30)return;
    checkPost();
    for(const u of g.blue()){
      const {lane}=destination(u);
      const prior=last.get(u.id);
      if(!lane)last.delete(u.id);
      else if(!prior||lane!==prior.lane||Math.hypot(u.x-prior.x,u.z-prior.z)>3){
        last.set(u.id,{x:u.x,z:u.z,lane,tick:s.tick});
      }
    }
  };
}
