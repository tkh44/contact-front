import {districtRide} from './district.js';
import {personnel} from './column.js';

// Survey positions on the white rail. Clockwise from the grandstand.
export function railPoint(angle,offset=0){
  const x=(89+offset)*Math.cos(angle),z=(138+offset)*Math.sin(angle);
  return [282+x*Math.cos(.31)+z*Math.sin(.31),8+z*Math.cos(.31)-x*Math.sin(.31)];
}
export const rail=Array.from({length:96},(_,i)=>railPoint(i*Math.PI/48));
export const pads=[[-342,176],[-260,238],[-157,176],[-81,257],[-6,184],[91,264],[164,179],[250,256],[360,184]];
export function openCountry(game,{size,enemy,move,any,set,announce,finish,free,place,longPlain,op}){
  const {s,wings,sites}=game;
  const attached=[game.inPlay(0)[2],game.inPlay(2)[2]];
  attached.forEach((u,i)=>{
    u.call=['Finch','Wick'][i];u.name=u.call+' · '+u.shortName;
  });
  const point=(id,name,x,z)=>sites[id]={id,name,x,z,radius:19,waypoint:true};
  point('R','Home straight',372,66);point('K','Far bend',352,-76);
  point('Q','White rail',247,-121);point('G','West copse',-258,114);
  const past=[],breaks=new Map(),columns=[];
  const tanks=s.units.filter(u=>u.isVehicle);
  const setup=()=>!s.tick&&!game.orders.length&&!game.result;
  const wingOf=u=>wings.findIndex(w=>w.ids.includes(u.id));
  const deploy=(i,x,z)=>{
    if(!setup()||!Number.isInteger(i)||i<0||i>=enemy||!Number.isFinite(x)||!Number.isFinite(z))return false;
    const teams=game.inPlay(i);
    const taken=s.units.filter(u=>!teams.includes(u));
    const places=teams.map((u,j)=>[u,x+18*(j%3-1),z+18*Math.floor(j/3)]);
    if(!places.length||places.some(([u,a,b])=>b<149||b>298||Math.abs(a)>441||!free(s,a,b,u,6)||
      taken.some(v=>Math.hypot(v.x-a,v.z-b)<13)))return false;
    past.push(teams.map(u=>[u,u.x,u.z]));
    for(const p of places)place(s,...p);
    return true;
  };
  const restoreWing=()=>{
    if(!setup()||!past.length)return false;
    for(const row of past.pop())place(s,...row);
    return true;
  };
  const act=(i,k,append=false,filter=()=>true)=>{
    const group=game.inPlay(i).filter(filter),v=sites[k];
    return group.length&&game.command(group.map(u=>u.id),v.x,v.z,'MOVE',append);
  };
  const follow=(i,route,filter)=>[...route].forEach((k,j)=>act(i,k,!!j,filter));
  function plan(choice){
    if(!setup()||!['split','ends','ride','draw'].includes(choice))return false;
    const vehicle=u=>u.isVehicle,foot=u=>!u.isVehicle;
    if(choice==='draw'){
      // Infantry alone met fire short of the signal. The probe needs armor.
      act(0,'W');act(1,'W');
    }else if(choice==='split'){
      ['W','N','E','E','W'].slice(0,enemy).forEach((k,i)=>act(i,k));
    }else if(choice==='ends'){
      ['W','W','E','E','W'].slice(0,enemy).forEach((k,i)=>act(i,k));
    }else{
      act(0,'W');act(1,'N',false,foot);act(2,'E',false,foot);
      for(const i of [1,2])follow(i,'RKQN',vehicle);
      if(size>=18)act(3,'E');
      if(size===24)act(4,'W');
    }
    return true;
  }
  function answer(){
    if(game.lastTurn===s.tick&&game.orders.length>=game.turnCount)return false;
    if(game.committed!=='W'||game.result)return false;
    const {x,z}=sites.W;
    game.command(game.inPlay(0).map(u=>u.id),x,z,'SMOKE');
    act(1,'G');act(0,'N');act(1,'N',true);act(2,'E');
    if(size>=18)act(3,'N');
    if(size===24)act(4,'N');
    game.lastTurn=s.tick;game.turnCount=game.orders.length;
    return true;
  }
  Object.assign(game,{plain:true,attached,deploy,restoreWing,past,columns,breaks,plan,answer,tanks,wingOf});
  const returns=longPlain&&districtRide(game,{op,enemy,announce,finish});
  function send(i,k){
    const units=game.inPlay(i);
    const target=sites[k];
    if(!units.length)return;
    const column={units,k,name:wings[i].name,tick:s.tick,origin:units.map(u=>[u.x,u.z])};
    columns.push(column);
    move(i,k,'MOVE');
    announce('Dust by the elevator. '+wings[i].name+' heading for '+target.name+'.');
  }
  function report(){
    for(const group of columns){
      const v=sites[group.k];
      if(!group.arrival&&group.units.some(u=>u.alive&&!u.crewOut&&Math.hypot(u.x-v.x,u.z-v.z)<=v.radius))
        group.arrival=s.tick;
    }
    for(const u of tanks){
      if(!u.alive||u.x<175||u.x>390||u.z< -145||u.z>156)continue;
      for(let i=0;i<rail.length;i++){
        const [x,z]=rail[i];
        if(breaks.has(i)||Math.hypot(u.x-x,u.z-z)>6)continue;
        breaks.set(i,{u,tick:s.tick});
        if(!game.snag&&u.faction==='orelia'){
          game.snag=s.tick;announce('White fence posts coming through the wheat. The armor has clipped the rail.');
        }
      }
    }
  }
  function step(){
    if(!game.blue().length)return finish(false,'The column is broken. Withdraw.');
    report();
    if(game.committed&&!game.vacated&&!any(game.committed))game.vacated=s.tick;
    const held=game.markers.filter(game.held);
    if(returns&&(game.card||held.length>=2))return returns(held);
    if(held.length>=2){
      game.district=attached.map(personnel);
      game.won=held;game.goal=held.map(k=>sites[k].name).join(' and ')+' clear';
      return finish(true,'Two assembly areas open. A dispatch rider has left a race card under his saddle.');
    }
    const first=game.markers.find(any);
    if(!game.committed&&first){
      game.committed=first;game.commitAt=s.tick;send(enemy+3,first);
    }
    if(size>=18&&game.committed&&!game.relieved){
      const second=game.markers.find(k=>k!==game.committed&&any(k));
      if(second){
        game.relieved=second;send(enemy+4,second);
        if(size===24)send(enemy+5,game.markers.find(k=>k!==game.committed&&k!==second));
      }
    }
    game.goal=held.length?sites[held[0]].name+' clear · take one more':'Control any two assembly areas';
  }
  set(0,'Control any two assembly areas','WNE','“How far round the racecourse?” The tank commander is already looking at the other side.');
  return {step,send:()=>false};
}
