// The review carries one signed-off shift between two independent battles.
// No campaign IDs, web storage, timers or simulation state enter the receipt.
const names=['Rina Sol','Olek Penn','Tavi Mer','Eda Moss','Jan Rusk','Petar Ilan'];
const short=i=>names[i].split(' ')[1];
const rate=30;
const live=u=>u.alive&&!u.safe&&u.aliveCount>0;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const stopped=u=>['Routed','Panicked'].includes(u.moraleState);
export function station(yard,{ruin,post,path}){
  // The long path goes around the western end of the wall. The gate is a
  // destructible-mask tile so the open route also changes movement previews.
  const wall=(name,x,width)=>({...ruin(x,79,width,9,4),name});
  return {...yard,
    objectives:[post('H','Brake house',43,-103,23),post('L','Line box',-123,-29,17),
      post('P','Parcel gate',-115,55,16),post('T','Switchback',-189,102,15),
      post('S','Lower stop',-56,118,22),post('W','Drain walk',-193,-98,14)],
    roads:[...yard.roads,path(-122,-96,-192,-96,6,'trail'),path(-192,-96,-192,98,6,'trail'),
      path(-188,100,-51,119,5,'trail')],
    buildings:[...yard.buildings,wall('West retaining wall',-146,36),
      wall('Parcel gate',-115,26),wall('East retaining wall',-81,42),wall('Ramp',-40,40)]
  };
}
export function wedge(tick){
  // One cycle in 36 seconds. The lamp tracks across the parcel landing.
  const angle=.51+.41*Math.cos(tick*Math.PI/(rate*18));
  return {x:-33,z:-133,angle,spread:.106};
}
export function inLight(p,beam){
  if(p.x< -166||p.x> -26||p.z< -70||p.z>100)return false;
  return Math.abs(Math.atan2(beam.x-p.x,p.z-beam.z)-beam.angle)<beam.spread;
}
function clearGate(s){
  const gate=s.buildings.find(b=>b.name==='Parcel gate');
  Object.assign(gate,{state:'rubbled',hp:0,passable:true});
}
function saveShift(pairs,latch){
  return {
    latch,patients:6,
    teams:pairs.map((u,i)=>({pair:i,ammo:u.ammo,
      people:u.soldiers.map((a,j)=>({id:i*2+j,hp:u.alive&&a.alive?a.hp:0,injured:a.injured}))}))
  };
}
function restore(pairs,entry){
  if(entry?.patients!==6||typeof entry.latch!=='boolean'||entry.teams?.length!==3)throw Error('Shift missing');
  pairs.forEach((u,i)=>{
    const t=entry.teams[i];
    if(t.pair!==i||!Number.isInteger(t.ammo)||t.ammo<0||t.ammo>u.maxAmmo||t.people.length!==2)
      throw Error('Invalid pair');
    u.ammo=t.ammo;
    u.soldiers.forEach((a,j)=>{
      const p=t.people[j];
      if(p.id!==i*2+j||!Number.isFinite(p.hp)||p.hp<0||p.hp>100||typeof p.injured!=='boolean')
        throw Error('Invalid ticket');
      Object.assign(a,{alive:p.hp>0,hp:p.hp,injured:p.injured});
    });
    u.aliveCount=u.soldiers.filter(a=>a.alive).length;
    u.hp=t.people.reduce((v,p)=>v+p.hp,0);
    u.alive=u.aliveCount>0;
  });
  if(!pairs.some(live))throw Error('Empty shift');
}
export function railwayVisit(game,{dusk,entry,set,announce,finish,op}){
  const {s,sites}=game,pairs=s.units.slice(0,3),patrol=s.units.slice(3);
  const ready=(u,v)=>live(u)&&!stopped(u)&&dist(u,sites[v])<=sites[v].radius;
  const present=v=>pairs.find(u=>ready(u,v));
  const voice=u=>short(pairs.indexOf(u)*2+u.soldiers.findIndex(p=>p.alive));
  const destination=(u,site)=>game.queued.push(op([u.id],site,'MOVE',u.faction));
  const post=(target)=>patrol.filter(live).forEach(u=>destination(u,target));
  const members=()=>pairs.flatMap((u,i)=>u.soldiers.map((a,j)=>({
    id:i*2+j,name:names[i*2+j],pair:i,
    state:!u.alive||!a.alive?'Lost':u.safe?'Safe':stopped(u)?'Shaken':a.injured?'Wounded':'On duty'
  })));
  game.epilogue=()=>{
    if(!dusk||game.result!=='Victory')return '';
    const list=members(),lost=list.filter(p=>p.state==='Lost');
    if(!lost.length)return 'Petar takes the middle seat. Ada asks him for the fare he owes her from March.';
    if(game.safe===1)return 'Ada moves her bag off the front seat. “Here. You can see the road.”';
    if(list[5].state==='Lost')return 'The old inspector turns Ada’s mirror a little to the left. “Now you can see the last row.”';
    return 'Ada has to put the punch down to spell '+lost[0].name+' for the clerk. The tray holds '+lost.length+' unpunched '+(lost.length===1?'ticket.':'tickets.');
  };
  Object.assign(game,{members,latch:false,safe:0,night:dusk,visit:true,patrol});
  s.factions.orelia.offmap.smoke=0;
  for(const u of [...pairs,...patrol])u.holdFire=true;
  if(dusk){
    restore(pairs,entry);
    game.latch=entry.latch;game.atStop=Array(6).fill(null);
    if(game.latch)clearGate(s);
    // Several hours pass. The survivors regroup at the brake house and
    // recover their composure. Carry individual injuries and remaining ammo.
    s.units=s.units.filter(live);
    lamp();
    set(2,'Bring every survivor to S',game.latch?'PS':'WTS',
      game.latch?'Ada is waiting. The parcel gate is still wedged open.':'Ada is waiting. The gate is shut. Go west to W, then T and S.');
  }else{
    set(0,'Restore the line at L','L','One bell. Platform blocked. A pair can open P before you send the car.');
  }
  let lastScan=-1,seenAt=-Infinity,search=null;
  function send(){
    if(dusk||game.result||!game.manual||!present('H')||!game.line)return false;
    game.receipt=saveShift(pairs,game.latch);game.sent=s.tick;
    game.manual='';game.queued.length=0;game.goal='Two bells · Six received';
    finish(true,'Six patients received. The car cannot come back.');
    return true;
  }
  function day(){
    if(s.tick===1)post({x:138,z:-54});
    if(!game.march&&s.timeSec>=55){
      game.march=true;post({x:-77,z:-61});
      announce('Boots by the apple shed. A patrol is crossing the yard.');
    }
    if(!game.latch&&present('P')){
      game.latch=true;clearGate(s);
      announce(voice(present('P'))+' wedged the gate. The steps will be open tonight.');
    }
    if(!game.line&&present('L')){
      game.line=s.tick;
      set(1,'Send the car from H','H','Two bells. Platform clear. Keep one operator at H or return to the brake.');
    }
    game.manual=game.line&&present('H')?'Send car · Six aboard':'';
    for(const guard of patrol.filter(live)){
      guard.holdFire=!game.march||!pairs.some(u=>live(u)&&dist(u,guard)<52);
    }
  }
  function lamp(){
    game.beam=wedge(s.tick);
    const lit=inLight(sites.P,game.beam);
    if(lit!==game.lit){
      game.lit=lit;let dt=1;
      while(dt<rate*36&&inLight(sites.P,wedge(s.tick+dt))===lit)dt++;
      game.change=s.tick+dt;
    }
  }
  function night(){
    lamp();
    for(const u of pairs)if(ready(u,'S')){
      const who=u.soldiers.flatMap((p,j)=>p.alive?[short(pairs.indexOf(u)*2+j)]:[]);
      for(let j=0;j<u.soldiers.length;j++){
        if(u.soldiers[j].alive)game.atStop[pairs.indexOf(u)*2+j]=s.tick;
      }
      game.safe+=who.length;u.safe=true;
      s.units=s.units.filter(t=>t!==u);
      const left=pairs.find(live);
      announce(who.join(' and ')+' at the bus.'+(left?' Still uphill. '+voice(left)+'.':''));
    }
    if(!pairs.some(live)){
      game.goal=game.safe?'The shift is accounted for':'The stop is empty';
      return finish(game.safe>0,game.safe===6?'Six punched tickets. Ilan claims the middle seat.':
        game.safe===1?'One ticket. Ada moves her bag off the front seat.':
        game.safe?game.safe+' punched tickets. Ada keeps the rest.':'Nobody reached the stop.');
    }
    if(!patrol.some(live)){game.alarm=false;return}
    // A sentry watches the siding, not the whole map. A lit pair can draw
    // the sentry out. Forget the mark when it has been dark for 26 seconds.
    const exposed=pairs.find(u=>live(u)&&inLight(u,game.beam));
    const near=pairs.find(u=>live(u)&&patrol.some(v=>live(v)&&dist(u,v)<23));
    const sighted=near||exposed;
    if(sighted&&s.tick%15===0){
      if(s.tick-seenAt>rate*26)announce(voice(sighted)+' spotted. The patrol is moving to the last sighting.');
      seenAt=s.tick;
      if(!search||dist(sighted,search)>12){
        search={x:sighted.x,z:sighted.z};post(search);
      }
    }
    game.alarm=s.tick-seenAt<=rate*26;
    if(!game.alarm){
      const scan=Math.floor(s.tick/(rate*35));
      if(search||lastScan!==scan){
        post(scan%2?{x:-139,z:-23}:{x:-64,z:21});
        search=null;lastScan=scan;
      }
    }
    for(const u of patrol.filter(live))u.holdFire=!game.alarm||!pairs.some(t=>live(t)&&dist(t,u)<37);
  }
  function recall(){
    if(!dusk||game.result)return false;
    const n=game.orders.length;
    for(const u of pairs.filter(live)){
      if(stopped(u))continue;
      const route=game.latch||u.z>85?['S']:u.x> -162&&u.z< -65?['W','T','S']:['T','S'];
      route.forEach((k,i)=>game.command([u.id],sites[k].x,sites[k].z,'MOVE',i>0));
    }
    return game.orders.length>n;
  }
  function step(){
    if(!dusk&&!pairs.some(live))return finish(false,'No operator can release the car.');
    if(dusk)night();else day();
  }
  game.recallGuard=recall;
  return {step,send};
}
