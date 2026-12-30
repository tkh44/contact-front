import {vehicles,transport} from './mail-road.js';
import {calls} from './pass.js';
import {service,personnel} from './column.js';
export const rearGuard=[
  ['Arch','tank rifle rifle support',0,7],['Stripe','rifle rifle ifv engineer',-337,11],
  ['Bridge','breach support ifv rifle',94,10],['Town','scout rifle engineer tank rifle command',-187,14],
  ['District','scout engineer',-45,11],
  ['Probe','scout rifle ifv support',-59,-125],
  ['Knob','rifle support rifle recon',204,143],
  ['West','tank rifle rifle rifle scout',-366,-215],
  ['Bend','ifv rifle support rifle',-285,219],
  ['Road','recon rifle support',252,-142]
];
const near=(u,v)=>Math.hypot(u.x-v.x,u.z-v.z)<=v.radius;
const combat=u=>u.alive&&!u.crewOut&&!['Routed','Panicked'].includes(u.moraleState);
const steady=u=>combat(u)&&!['Pinned','Cowering'].includes(u.moraleState);
const blue=u=>u.faction==='orelia';
export function restoreGround(s,entry){
  if(entry){
    if(!Array.isArray(entry.roll)||entry.roll.length!==18||entry.buildings?.length!==s.buildings.length||
       entry.posts?.length!==s.fieldPosts.length||!Array.isArray(entry.craters))throw Error('Incomplete record at dawn');
    for(const [key,previous] of [['buildings',entry.buildings],['fieldPosts',entry.posts]]){
      for(const [i,b] of s[key].entries()){
        if(b.id!==previous[i].id)throw Error('Different battlefield');
        Object.assign(b,structuredClone(previous[i]),{garrisonIds:[]});
      }
    }
    s.craters=structuredClone(entry.craters);
  }
  const point=(id,name,x,z,radius)=>({id,name,x,z,radius,points:0,value:0,owner:null,capture:0,progress:0});
  s.vls=[point('A','Arch',12,6,42),point('T','White stripe',-354,12,46),point('L','Lorry',-190,10,31),
    point('X','Trunk exit',-440,10,37),point('H','Highline',35,-192,36),
    point('B','Stone bridge',76,7,32),point('R','Mail cut',-365,125,28),
    point('C','Lodge',365,26,38)];
}
export function rightOfWay(game,{entry,all,op,release,announce,set,finish,move,crew,rallyInfo}){
  const {s,wings,sites,queued}=game;
  const column=all.filter(blue),names=calls.slice(0,18).concat('Pine','Saw');
  const {cars,roll,run}=vehicles(),{lorry,drive}=transport();
  const crewOf=i=>all.filter(u=>wings[i].ids.includes(u.id));
  const lodge=s.buildings.find(b=>b.id==='visitor_lodge_hq');
  const shortfall=entry?.shortfall??0;
  for(const [i,u] of column.entries()){
    u.call=names[i];u.name=u.call+' · '+u.shortName;
    if(entry&&i<18)service(u,entry.roll[i],{resupply:true});
  }
  // The pursuers have fresh vehicles. Personnel losses thin their two
  // reinforcing groups, without erasing an entire direction of attack.
  const foot=[...crewOf(7),...crewOf(8)].filter(u=>!u.isVehicle);
  const removed=Math.min(2*shortfall,foot.reduce((n,u)=>n+u.aliveCount-2,0));
  for(let j=0;j<removed;j++){
    const u=foot.reduce((a,b)=>a.aliveCount>=b.aliveCount?a:b);
    crew(u,u.aliveCount-1);
  }
  for(const u of all.filter(u=>!blue(u))){u.holdFire=false;u.isReserve=false}
  s.units=column.filter(u=>u.alive);
  const roster=s.units.slice(),out=[],sent=[],pending=new Set();
  const section=u=>wings.find(w=>w.ids.includes(u.id)).name;
  const helpers=new Map();
  const byName=name=>column.find(u=>u.call===name);
  const outside=()=>s.units.filter(u=>blue(u)&&u.alive);
  const inArea=(v,b)=>s.units.some(u=>blue(u)===b&&(b?steady(u):combat(u))&&near(u,sites[v]));
  const memory=new Set();
  const at=k=>inArea(k,true)&&!inArea(k,false);
  const originalHeld=game.held;
  game.held=k=>k==='A'||k==='T'?at(k):originalHeld(k);
  const leave=u=>{s.units.splice(s.units.indexOf(u),1);pending.delete(u)};
  const allMain=()=>outside().filter(u=>!game.escorts.includes(u.call));
  Object.assign(s.factions.orelia.offmap,{smoke:4});
  Object.assign(game,{right:true,fromGate:!!entry,lodge,shortfall,removed,cars,lorry,roster,section,out,sent,
    confirm,load,comeHome,overrides,rescue,escorts:[],early:[],plates:[],cut:0,confirmed:false,missing:[],
    foot:roster.filter(u=>!u.isVehicle),possible:roster.length>2});
  set(0,'Choose two escorts for Orchard','AT','The cyclist used a telephone on the west road. He is already ahead of us. Pick two foot sections.');
  function confirm(escorts,early){
    if(game.confirmed||game.result||!game.possible||!Array.isArray(escorts)||!Array.isArray(early)||
      escorts.length!==2||new Set(escorts).size!==2||escorts.some(n=>!game.foot.includes(byName(n)))||
      new Set(early).size!==early.length||early.some(n=>!escorts.includes(n)))return false;
    game.escorts=escorts.slice();game.early=early.slice();game.confirmed=true;
    for(const n of early){const u=byName(n);leave(u);sent.push(u)}
    release(5,6);move(5,'A','MOVE');move(6,'B','MOVE');
    set(1,'Hold A and T for the ambulances','AT',(early.length?early.join(' and ')+' away. ':'Both escorts stay on the line. ')+
      'Engines on the ridge. The turn is at the white stripe.');
    return true;
  }
  function signals(){
    // A stranded hull can hold its own post but cannot cover a second
    // one. Keep the lone mobile guard's signal until enemies contest it.
    const solo=outside().filter(combat).filter(u=>!u.immobilized).length===1;
    for(const k of ['A','T']){
      if(inArea(k,false))memory.delete(k);
      else if(at(k))memory.add(k);
    }
    game.blocked=['A','T'].filter(k=>!(at(k)||solo&&memory.has(k)));
    const clear=game.blocked.length===0;
    const late=outside().filter(u=>game.escorts.includes(u.call));
    game.manual='';
    if(game.phase===1&&s.tick>=600&&clear)game.manual='Send both ambulances';
    if(game.phase===3&&clear&&late.every(steady))game.manual=late.length?'Release late escort':'Send District Six';
    if(game.phase===1&&s.tick<600)game.goal='Hold A and T · loading '+Math.ceil((600-s.tick)/30)+'s';
    else if(!clear){
      const k=game.blocked[0];
      game.goal=(inArea(k,false)?'Clear the enemy from ':'Send a steady team to ')+k+
        (cars.some(c=>c.stage==='shelter')?' · waiting at shelter':'');
    }
    else if(game.phase===3&&late.some(u=>!steady(u)))game.goal='Rally the escort · '+late.filter(u=>!steady(u)).map(u=>u.call).join(', ');
    else game.goal=game.manual||(['','Cover A and T','Protect both ambulances','Wait for the escort','District Six on the road'][game.phase]);
    return clear;
  }
  function send(){
    if(!game.confirmed||game.result||![1,3].includes(game.phase))return false;
    signals();if(!game.manual)return false;
    const label=game.manual;game.manual='';
    if(game.phase===1){
      roll(false);game.departed=s.tick;
      set(2,'Protect both ambulances','AT','Ward 4 calls on the district line. Ward 7 answers with two clicks.');
    }else if(label==='Release late escort'){
      const late=outside().filter(u=>game.escorts.includes(u.call));
      for(const u of late){leave(u);sent.push(u)}
      announce(late.map(u=>u.call).join(' and ')+' down the cut. Check the gap before waving Six through.');
    }else{
      roll(true);game.rolling=s.tick;
      set(4,'Protect Six','AT','A hand goes up in the front window. The bus starts to move.');
    }
    return true;
  }
  function stripe(c){
    if(game.relief)return;
    game.relief=s.tick;
    release(7,8);move(7,'T','MOVE');move(8,'R','MOVE');
    announce(c.name+' passes the stripe. '+(at('H')?'Highline sees armor coming down the switchbacks.':'Something heavy on the western grade.'));
  }
  function parked(c,i){
    game.plates.push({tick:s.tick,name:c.name});
    announce(c.name+' clear of the town bridge.');
    if(i<2&&game.plates.length===2){
      game.ward=s.tick;
      set(3,'Wave Six through','AT','The two ward plates are on the board. Ada asks about the cut.');
    }
    if(i===2){
      game.cut=0;game.clearAt=s.tick;
      set(5,'Withdraw to X','XL','“District Six clear.” Leave the arch. A lorry waits at L for one foot guard. All others west through X.');
    }
  }
  function schedule(){
    if(s.tick===1050)move(6,'A','MOVE');
    if(s.tick===1800)move(5,'A','MOVE');
    if(game.relief&&s.tick===game.relief+660)move(8,'T','MOVE');
    if(game.rolling&&s.tick===game.rolling+210){release(9);move(9,'A','MOVE');announce('More men behind the lodge. The last road is west.')}
  }
  function load(n){
    const u=byName(n);
    if(!game.clearAt||!allMain().includes(u)||!steady(u)||u.isVehicle||
        game.guard||game.result||helpers.has(u))return false;
    game.guard=u;
    queued.push(op([u.id],sites.L));
    announce(n+' has the tailboard. The driver will wait at L until the column is out.');
    return true;
  }
  function comeHome(){
    if(!game.clearAt||game.result)return false;
    for(const u of allMain()){
      if(u===game.guard||helpers.has(u))continue;
      pending.add(u);
      if(steady(u)&&!u.immobilized)queued.push(op([u.id],sites.X));
    }
    game.called=true;announce('Recall out. Follow the trunk road through X.');
    return true;
  }
  function overrides(){
    for(const q of queued)if(q.userOrder&&q.unitIds){
      for(const u of allMain())if(q.unitIds.includes(u.id)){
        pending.delete(u);helpers.delete(u);
        if(u===game.guard)game.guard=null;
      }
    }
  }
  function repairs(){
    for(const [u,v] of helpers){
      if(!u.alive||!v.alive||!v.immobilized||!combat(u)){
        helpers.delete(u);
        if(game.called)pending.add(u);
      }else if(s.tick%150===0&&steady(u)&&!u.waypoints.length&&Math.hypot(u.x-v.x,u.z-v.z)>16)queued.push(op([u.id],v));
    }
    game.damaged=allMain().filter(u=>u.immobilized&&(u.crewOut||!near(u,sites.X)));
    const aboard=lorry.stage==='loaded'?[game.guard]:[];
    game.mechanics=[...allMain(),...out,...aboard].filter(u=>u.variant==='engineer'&&combat(u)&&!helpers.has(u));
    game.canRescue=game.mechanics.length>0&&game.damaged.some(u=>![...helpers.values()].includes(u));
  }
  function rescue(){
    if(!game.clearAt||game.result)return false;
    repairs();if(!game.canRescue)return false;
    const target=game.damaged.find(u=>![...helpers.values()].includes(u));
    const u=game.mechanics.sort((a,b)=>Math.hypot(a.x-target.x,a.z-target.z)-Math.hypot(b.x-target.x,b.z-target.z))[0];
    if(out.includes(u)){out.splice(out.indexOf(u),1);s.units.push(u)}
    if(u===game.guard&&lorry.stage==='loaded'){
      lorry.stage='waiting';s.units.push(u);
    }
    helpers.set(u,target);queued.push(op([u.id],target));
    announce(u.call+' returns to repair '+target.call+'.');
    return true;
  }
  function march(){
    repairs();
    if(game.guard&&!game.guard.alive&&lorry.stage==='waiting')game.guard=null;
    for(const u of allMain()){
      if(helpers.has(u)||!steady(u))continue;
      const board=u===game.guard,k=board?'L':'X';
      if(near(u,sites[k])){
        leave(u);
        if(board){lorry.stage='loaded';announce(u.call+' aboard at L. The driver waits for the last team.')}
        else out.push(u);
      }else if((board||pending.has(u))&&!u.immobilized&&!u.waypoints.length&&s.tick%90===0)queued.push(op([u.id],sites[k]));
    }
    const line=allMain();
    if(!line.length&&lorry.stage==='loaded'){lorry.stage='road';announce('Last away. '+game.guard.call+' on the tailboard.')}
    drive();
    if(lorry.stage==='road'){game.farthest=null;game.goal=game.guard.call+' on the last lorry';return}
    if(lorry.stage==='in')out.push(game.guard);
    if(!line.length){
      if(!out.length)return finish(false,'No guard reached the trunk road.');
      const lead=out.at(-1).call;
      const absent=column.filter(u=>!out.includes(u)&&!sent.includes(u)).map(u=>u.call);
      const departure=absent.filter(n=>!game.escorts.includes(n)).concat(out.map(u=>u.call));
      game.transfer={departure,absent,escorts:[...game.early,...game.escorts.filter(n=>!game.early.includes(n))],
        early:game.early.length,roll:column.map(personnel),lead};
      game.distinction=game.early.length===2&&sent.length+out.length===roster.length;
      game.goal=lead+' leads the relief';
      return finish(true,lead+' out last. '+out.length+' teams take the trunk road to Orchard.');
    }
    game.farthest=line.sort((a,b)=>b.x-a.x)[0];
    game.goal='Trunk exit X · '+line.length+' outside · '+game.farthest.call+' farthest';
    if(line.every(u=>u.moraleState==='Routed'||u.immobilized)&&!game.canRescue&&!helpers.size)
      finish(false,'No mobile guard can bring the column in. Retry from Six.');
  }
  function step(){
    schedule();
    if(s.tick%90===0&&(game.called||game.phase===3)){
      for(const u of outside())if(u.isOfficer&&combat(u)&&!rallyInfo(s,u).reason)
        queued.push({cmd:'RALLY',faction:'orelia',unitIds:[u.id]});
    }
    if(game.clearAt)return march();
    for(const name of game.escorts){
      if(!byName(name).alive&&!game.missing.includes(name)){
        game.missing.push(name);announce(name+' has fallen. The bus will leave without that escort.');
      }
    }
    if(!allMain().some(u=>!u.crewOut&&u.moraleState!=='Routed'))return finish(false,'The main column broke before Six got through.');
    game.cut=inArea('A',false)&&!inArea('A',true)?game.cut+1:0;
    if(game.cut>=750)return finish(false,'The enemy held the arch for 25 seconds.');
    run(signals(),stripe,parked);
  }
  return {step,send};
}
