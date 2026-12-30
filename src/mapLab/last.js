import {service} from './column.js';
import {convoy,roadName} from './traffic.js';
export {lines} from './traffic.js';
// Last Post uses the same street positions as First Light. The arrival
// strip and gardens were outside its camera.
export function valley(original,post){
  return {...original,frame:[480,320],barriers:[],objectives:[
    post('P','Post yard',0,62,38),post('W','Low wall',-24,57,17),
    post('J','Junction',0,0,30),post('R','Rear road',118,205,39),
    post('A','Mail stop',323,0,40),post('D','Depot',118,-82,32),
    post('O','Orchard',-118,82,32),post('M','Mill',-47,-12,23),
    post('F','Farm track',-233,0,26)
  ]};
}
export const forces=[
  ['Gate','rifle support scout engineer tank rifle rifle support',22,77],
  ['Orchard','scout rifle rifle rifle ifv engineer breach support',-235,127],
  ['Road','ifv rifle scout rifle engineer tank rifle command',348,50],
  ['Cyclists','scout rifle',-84,-73],
  ['Road gun','atgm rifle',157,-77],
  ['Advance','support rifle scout',50,-164],
  ['Riders','scout rifle rifle',-177,145],
  ['Reserve','ifv rifle support rifle tank',-70,-188],
  ['Pursuit','ifv rifle scout support',401,-128],
  ['Bypass','recon rifle rifle support scout',-249,246]
];

const originals=['Lark','Rook','Pine','Saw','Bison','Reed','Wren','Kiln',
  'Finch','Wick','Sable','Tern','Otter','Ash','Fox','Martin',
  'Badger','Flint','Pipit','Swift','Elm','Ox','Dove','Heath'];
const home=u=>Math.hypot(u.x,u.z-62);
const distance=(u,v)=>Math.hypot(u.x-v.x,u.z-v.z);
const active=u=>u.alive&&!u.crewOut&&!['Routed','Panicked'].includes(u.moraleState);
const travel=u=>active(u)&&!['Pinned','Cowering'].includes(u.moraleState);
const blue=u=>u.faction==='orelia';
const kinds={command:'command',tank:'tank',rifle:'rifles',scout:'scouts',ifv:'carrier',support:'gun',breach:'assault',engineer:'engineers'};

// A rehearsal of the end of mission 09. Read the main column backwards.
// The two foot escorts take the mail road and never enter that queue.
export function lastPost(game,{entry={},all,set,announce,finish,move,op,place,free,rallyInfo}){
  const {s,sites,wings,queued}=game;
  const names=originals.slice();
  if(entry.district){
    if(entry.district.length!==2||entry.district.some((u,i)=>u.call!==originals[i+8]))throw Error('Unknown district assignment');
    game.district=entry.district;
    for(const [i,r] of entry.district.entries())if(!r.alive)names[i+8]=['Linnet','Sedge'][i];
  }
  const company=all.filter(blue);
  company.forEach((u,i)=>{
    u.call=names[i];u.name=names[i]+' · '+kinds[u.typeId.slice(4)];
    const assignment=entry.district?.[i-8];
    if(assignment?.alive)service(u,assignment,{resupply:true});
  });
  const early=entry.early??1;
  const absent=new Set(entry.absent??[]);
  if(![0,1,2].includes(early)||[...absent].some(n=>!names.includes(n)))throw Error('Invalid departure');
  const present=u=>!absent.has(u.call);
  const locals=company.slice(0,2).filter(present);
  const passTeams=[...company.slice(2,8),...company.slice(10)];
  const escorts=entry.escorts?entry.escorts.map(n=>passTeams.find(u=>u.call===n)):company.slice(2,4);
  if(escorts.length!==2||new Set(escorts).size!==2||escorts.some(u=>!u||u.isVehicle))throw Error('Invalid foot escort');
  if(entry.roll){
    if(entry.roll.length!==20)throw Error('Missing names from the pass');
    for(const u of passTeams){
      const r=entry.roll.find(r=>r.call===u.call);
      service(u,r);
      if(u.alive===absent.has(u.call))throw Error('Departure count does not match '+u.call);
    }
    game.fromPass=true;game.escorts=escorts.map(u=>u.call);
  }
  const walkers=escorts.slice(0,early).filter(present);
  const late=escorts.slice(early).filter(present);
  const farm=company.slice(8,10).filter(present);
  const byName=new Map(passTeams.filter(u=>!escorts.includes(u)).map(u=>[u.call,u]));
  const departure=entry.departure||Array.from(byName.keys()).reverse();
  if(departure.length!==18||new Set(departure).size!==18||departure.some(n=>!byName.has(n)))throw Error('Invalid trunk order');
  const trunk=departure.slice().reverse().map(n=>byName.get(n));
  const first=trunk.find(present);
  if(!first)throw Error('No returning guard');
  // Empty places on the manifest stay empty, even if the first guard fell.
  const slots=[...company.slice(0,2),...escorts,...trunk.slice(0,4),...company.slice(8,10),...trunk.slice(4)];
  for(let i=0;i<3;i++)wings[i].ids=slots.slice(i*8,i*8+8).map(u=>u.id);
  const order=trunk.filter(present);
  const manifest=company.filter(present);
  const {cars,roll,tick}=convoy(announce);
  const inbound=manifest.slice(),inside=[];
  const join=(u,x,z)=>{
    // Spread arrivals along the actual edge of the road to avoid dropping
    // one on a stationary player unit.
    const clear=(a,b)=>free(s,a,b,u,3)&&s.units.every(v=>!v.alive||distance(v,{x:a,z:b})>=9);
    let found=false;
    for(let r=0;r<84&&!found;r+=12)for(let a=0;a<8;a++){
      const px=x+Math.cos(a*Math.PI/4)*r,pz=z+Math.sin(a*Math.PI/4)*r;
      if(!clear(px,pz))continue;
      place(s,u,px,pz);found=true;break;
    }
    if(!found)throw Error('No arrival space');
    s.units.push(u);inbound.splice(inbound.indexOf(u),1);
    game.arrivals.push([s.tick,u.call]);
  };
  s.units=all.filter(u=>!blue(u)&&wings.slice(3,6).some(w=>w.ids.includes(u.id)));
  Object.assign(game,{last:true,cars,early,manifest,inbound,inside,arrivals:[],lane:'J',cut:0,
    lead:first.call,departure,chosen:[],links:[],pass:[],rally:['A','A','A']});
  const rally=(units,i,target)=>{
    for(const u of units){
      if(!s.units.includes(u)||!active(u))continue;
      const p=sites[target||game.rally[i]];
      const slot=wings[i].ids.indexOf(u.id);
      const bearing=slot*Math.PI/4;
      const spread=Math.min(18,p.radius*.62);
      const x=p.x+spread*Math.cos(bearing),z=p.z+spread*Math.sin(bearing);
      queued.push(op([u.id],free(s,x,z,u,1)?{x,z}:p,'MOVE'));
    }
  };
  for(const [i,u] of [...locals,...walkers].entries())join(u,-23+15*i,74+10*(i%2));
  game.setRally=(i,k)=>{
    if(game.result||!Number.isInteger(i)||i<0||i>2||!Object.hasOwn(sites,k))return false;
    game.rally[i]=k;return true;
  };
  game.plan=(k,close=false)=>{
    if(s.tick||game.result||game.orders.length||!['J','R'].includes(k))return false;
    game.rally=['W','O',k];
    game.route(k);
    for(const [i,u] of [...locals,...walkers,first].entries()){
      // On the rear route the first walker screens the gardens.
      // On the direct route all starting teams reinforce the low wall.
      const post=close?(k==='R'&&u===walkers[0]?'O':'W'):u===first?'J':i===1?'M':'W';
      const v=sites[post];
      game.command([u.id],v.x,v.z);
    }
    return true;
  };
  const take=u=>{
    const index=slots.indexOf(u),wing=Math.floor(index/8);
    join(u,427+index%3*13,(index%5-2)*14);
    if(u!==first)rally([u],wing);
  };
  take(first);
  set(0,'Screen the wall and one road','WJ',first.call+' was last out. First back. The rest will follow. Keep eyes at W.');
  const release=(i,v)=>{
    const force=all.filter(u=>wings[i].ids.includes(u.id));
    for(const u of force)if(!s.units.includes(u))s.units.push(u);
    move(i,v,'MOVE');
  };
  let next=1,busAt=0,ridersAt=0,reserveAt=0,scouts=false;
  const memory=new Set();
  const there=(u,k)=>distance(u,sites[k])<=sites[k].radius;
  const friendly=()=>s.units.filter(u=>blue(u)&&u.alive);
  const standing=k=>s.units.some(u=>blue(u)&&travel(u)&&there(u,k));
  const enemy=k=>s.units.some(u=>!blue(u)&&active(u)&&there(u,k));
  const clear=k=>standing(k)&&!enemy(k);
  function signals(){
    // A stranded hull can hold its own post but cannot cover a second
    // one. Keep the lone mobile guard's signal until enemies contest it.
    const solo=friendly().filter(active).filter(u=>!u.immobilized).length===1;
    for(const key of ['J','R','W']){
      if(enemy(key))memory.delete(key);
      else if(standing(key))memory.add(key);
    }
    game.links=['J','R','W'].filter(k=>!enemy(k)&&(standing(k)||solo&&memory.has(k)));
    const needed=[game.lane,'W'].filter(k=>!game.links.includes(k));
    game.blocked=needed;
    game.manual=(!needed.length&&[1,3].includes(game.phase))?
      (game.phase===1?'Send both ambulances':'Wave Six through'):'';
    if(game.phase>=4)return;
    game.markers=[game.lane,'W'];
    const pocket=cars.some(c=>c.stage==='shelter');
    if(game.phase===0)game.goal='Column arriving · cover W and '+game.lane;
    else if(game.phase===2&&!pocket)game.goal='Keep the way clear for Ward 4 and Ward 7';
    else if(needed.length)game.goal=(pocket?'Waiting at the fork · ':'Cover ')+needed.join(' and ');
    else if(game.phase===1)game.goal='Road clear · release the ambulances';
    else if(game.phase===3)game.goal='Ada is waiting for your signal';
    else game.goal='District Six on the road';
  }
  function route(k){
    if(!['J','R'].includes(k)||game.phase>=4||game.result)return false;
    game.lane=k;signals();return true;
  }
  function send(){
    if(game.result)return false;
    signals();
    if(!game.manual)return false;
    const medical=game.phase===1;
    if(!medical&&game.phase!==3)return false;
    roll(medical?2:1);
    game.chosen.push([s.tick,game.lane]);game.manual='';
    if(medical){
      set(2,'Get both ambulances in',game.lane+'W','The ambulances pull out. Watch the fork.');
    }else{
      set(3.5,'Keep the lane open for Six',game.lane+'W','District Six is rolling. Call the outside guards in before you leave the wall.');
    }
    return true;
  }
  function arrival(c,i){
    game.pass.push([s.tick,c.name,c.lane]);
    if(i<2&&game.pass.length===1){
      ridersAt=s.tick+30*8;
      announce(c.name+' is in. Bicycles on the garden track, coming round the back.');
    }else if(i<2){
      busAt=s.tick+30*16;
      announce(c.name+' through the gate. District Six due at the mail stop in sixteen seconds.');
    }else{
      game.cut=0;game.ada=s.tick;
      set(4,'Bring them in','P','Ada lowers her hand. Leave the mill. Every living guard to P.');
    }
  }
  function schedule(){
    const t=s.tick;
    if(t===1){move(3,'M','MOVE');move(5,'J')}
    if(t===30*28){
      scouts=true;
      farm.forEach((u,i)=>join(u,-250+i*14,137));
      rally(farm,1,'O');
      if(farm.length)announce(farm.map(u=>u.call).join(' and ')+' on the west farm track. Found your bicycles, Major.');
    }
    // Stagger the main column. Starting orders belong to each incoming
    // team individually. Changing rally points affects future arrivals.
    if(next<order.length&&t>=(12+5*(next-1))*30){
      const u=order[next++];take(u);
      if(next===5||next===11||next===order.length)announce(u.call+' on the trunk. '+(order.length-next)+' still coming.');
    }
    if(!game.phase&&scouts&&next===order.length&&t>=30*100){
      game.linkup=t;
      set(1,'Choose the road','JW','Both ambulances are at the mail stop. Keep W and your chosen road clear.');
      reserveAt=t+30*35;
      if(clear('M'))announce('Mill report. Reserve on the north lane, headed for the Junction.');
    }
    if(t===reserveAt){
      release(7,'J');
      if(!clear('M'))announce('Reserve through the mill lane. Watch the crossroads.');
    }
    if(reserveAt&&t===reserveAt+30*22)move(7,'P','MOVE');
    if(t===ridersAt){
      release(6,'O');release(9,'P');
      announce('Engines beyond the orchard. A second group is trying the gardens.');
    }
    if(ridersAt&&t===ridersAt+30*25)move(6,'P','MOVE');
    if(t===busAt){
      late.forEach((u,i)=>join(u,326+i*18,17));
      rally(late,0,'P');
      game.busAt=t;
      set(3,'Send District Six','W'+game.lane,'Ada at the mail stop. '+(late.length?late.map(u=>u.call).join(' and ')+' with her.':'Both roads in view.'));
    }
    if(busAt&&t===busAt+30*6)release(8,'A');
    if(busAt&&t===busAt+30*58)move(8,game.lane,'MOVE');
  }
  function collect(){
    const out=[];
    for(const u of friendly()){
      if(rescue.has(u)||!travel(u)||!there(u,'P')){out.push(u);continue}
      inside.push(u);
      s.units.splice(s.units.indexOf(u),1);
    }
    out.sort((a,b)=>home(b)-home(a));
    game.farthest=out[0];
    if(!out.length){
      const last=inside.at(-1);
      if(!last)return finish(false,'Nobody got through the gate.');
      game.goal='All living teams through · '+inside.length+' home';
      return finish(true,last.call+' closes the red gate. '+inside.length+' of '+manifest.length+' teams home.');
    }
    game.goal='Bring them in · '+out.length+' outside · '+out[0].call+' farthest';
    if(out.every(u=>u.immobilized||u.moraleState==='Routed')&&!rescuable()){
      return finish(false,out.some(u=>u.immobilized)?'No engineer left to recover the crews. Retry from the bus.':out.length===1?out[0].call+' broke outside the gate. Try pulling Orchard back before Six moves.':'The last guards broke. Return to the bus.');
    }
  }
  const stuck=()=>friendly().filter(u=>u.immobilized&&(!there(u,'P')||u.crewOut));
  const mechanics=()=>[...friendly(),...inside].filter(u=>u.variant==='engineer'&&active(u));
  const rescuable=()=>stuck().length&&mechanics().length;
  const rescue=new Map();
  // Engineers already in the yard can go back for a crew. They must travel
  // both ways and make a regular track repair under the engine rules.
  game.rescue=()=>{
    if(!rescuable()||game.result)return false;
    const hull=stuck().find(v=>![...rescue.values()].includes(v));
    if(!hull)return false;
    const crew=mechanics().filter(u=>!rescue.has(u)).sort((a,b)=>distance(a,hull)-distance(b,hull))[0];
    if(!crew)return false;
    if(inside.includes(crew)){
      inside.splice(inside.indexOf(crew),1);
      s.units.push(crew);
    }
    rescue.set(crew,hull);
    queued.push(op([crew.id],hull));
    announce(crew.call+' goes back for '+hull.call+'. Screen the repair.');
    return true;
  };
  function recover(){
    for(const [crew,hull] of rescue){
      if(!active(crew)||!hull.alive||!hull.immobilized||
        (s.tick%150===0&&!crew.waypoints.length&&distance(crew,hull)>20)){
        rescue.delete(crew);
        if(hull.alive&&!hull.immobilized){
          announce(hull.call+' mobile. Both teams returning to P.');
          queued.push(op([hull.id],sites.P));
        }
        if(active(crew))queued.push(op([crew.id],sites.P));
      }
    }
    game.damaged=stuck().map(u=>u.call);
    game.canRescue=!!rescuable()&&game.damaged.length>rescue.size&&mechanics().some(u=>!rescue.has(u));
  }
  let recallTick=0;
  const summoned=new Set();
  game.overrides=()=>{
    for(const cmd of queued){
      if(!cmd.userOrder||!cmd.unitIds)continue;
      for(const id of cmd.unitIds)summoned.delete(id);
    }
  };
  function recall(){
    if(!recallTick||s.tick%90)return;
    for(const u of friendly()){
      if(!summoned.has(u.id)||rescue.has(u)||u.immobilized)continue;
      if(u.isOfficer&&!rallyInfo(s,u).reason)queued.push({cmd:'RALLY',faction:'orelia',unitIds:[u.id]});
      // A team can lose its orders after breaking contact. Keep the recall
      // pending while it is panicked and send it again after regrouping.
      if(travel(u)&&!there(u,'P')&&!u.waypoints.length)queued.push(op([u.id],sites.P));
    }
  }
  function step(){
    schedule();recover();recall();
    if(game.phase===4)return collect();
    const force=friendly();
    if(!force.some(u=>u.moraleState!=='Routed'&&!u.crewOut))return finish(false,'No guard can reach the wall.');
    game.cut=enemy('P')&&!standing('P')?game.cut+1:0;
    if(game.cut>=750)return finish(false,'The receiving yard was cut off for 25 seconds.');
    signals();
    tick(game.lane,!game.blocked.length,arrival);
    if(game.phase===4)collect();
  }
  game.route=route;
  game.comeHome=()=>{
    if(game.result)return false;
    if(!game.ada)return false;
    recallTick=s.tick;
    for(const u of friendly()){
      summoned.add(u.id);
      if(active(u)&&!rescue.has(u)&&!u.immobilized&&!there(u,'P'))queued.push(op([u.id],sites.P));
    }
    game.called=true;
    announce('Recall sent. Teams who lose contact will try again when they rally.');
    return true;
  };
  signals();
  return {step,send};
}
