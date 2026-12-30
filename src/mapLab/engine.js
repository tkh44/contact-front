export {fuelLanes} from './through.js';
import {fronts} from './front.js';
import {recovery,engines} from './recovery.js';
import {openCountry} from './harvest.js';
export {rail,railPoint,pads} from './harvest.js';
import {crossingForce,crossingRoster,river} from './river.js';
export {EARTHWORKS} from '../game/earthworks.js';
export {ROAD_SEGMENTS,INITIAL_PROPS,INITIAL_FORESTS,getRiverZCenter,getRiverHalfWidth,getTerrainTypeAt} from '../game/mapData.js';
import {rearGuard,rightOfWay,restoreGround} from './right.js';
export {mailPath,trunkPath} from './mail-road.js';
import {march,pass} from './pass.js';
import {escort,fuelRun} from './anne.js';
import {morningForce,opening} from './light.js';
export {convoy} from './traffic.js';
import {record} from './return-log.js';
import {forces,lines,lastPost} from './last.js';
export {lines};
export {wedge,inLight} from './night.js';
import {railwayVisit} from './night.js';
import {deployment,wheel} from './estate.js';
import {roster,sizes} from './columns.js';
export {sizes};
import {createGameState,stepGameState,projectRoutes,hasClearShot,rallyInfo,isInsideBuilding,SIM_TICK_RATE} from '../game/simCore.js';
import {getSpeedMultiplierAt,getElevationAt} from '../game/mapData.js';
import {soloRules} from '../game/soloRules.js';
import * as land from './terrain.js';
import {mapId,mapName} from './scenario.js';
export {land,mapId,mapName,projectRoutes,hasClearShot,stepGameState,getSpeedMultiplierAt,SIM_TICK_RATE};
export const plans={
  siversk:crossingForce,right:rearGuard,gate:march,anne:escort,last:forces,light:morningForce,
  veyra:[
    ['Line','rifle rifle rifle support command',-161,-119],
    ['Armor','tank tank ifv engineer',-189,-56],
    ['Screen','scout rifle atgm',-177,139],
    ['Guns','mortar_light field_gun',-122,171],
    ['Vanguard','rifle support rifle ifv scout rifle',-34,-187],
    ['Escort','recon rifle rifle support',85,-163],
    ['Arsenal','rifle support rifle',162,-128]
  ],
  plain:[
    ['West','rifle support scout rifle',-245,213],
    ['Center','tank tank rifle engineer',-34,231],
    ['East','tank ifv rifle scout',260,210],
    ['Terrace','rifle support scout',-257,-74],
    ['Silo','rifle rifle atgm',-19,-195],
    ['Track','ifv rifle scout',261,-76],
    ['Reserve','tank rifle support',78,-240]
  ],
  yard:[
    ['Brake','rifle',46,-106],['Line','scout',34,-89],['Watch','rifle',65,-70],
    ['Patrol','rifle scout',154,-60]
  ],
  orchard:[
    ['Lark','rifle',20,76],['Rook','support',-44,91],['Finch','scout',-149,131],
    ['Bison','tank',-118,132],['Kestrel','command',-6,125],['Ember','mortar_light',41,124],
    ['Picket','rifle',-52,-34],['Lookout','support',-164,36],['Relief','rifle rifle scout',91,-119]
  ]
};
const blueCount={siversk:3,right:5,gate:5,anne:5,light:6,last:3,veyra:4,plain:3,yard:3,orchard:6};
export function free(s,x,z,mobility='infantry',pad=4){
  return Math.abs(x)<=land.frame[0]-6&&Math.abs(z)<=land.frame[1]-6&&
    !land.barriers.some(b=>land.inside(b,x,z,pad))&&getSpeedMultiplierAt(x,z,mobility)>0&&
    !s.buildings.some(b=>b.hp>0&&isInsideBuilding(b,x,z,pad));
}
export function place(s,u,x,z){
  Object.assign(u,{x,z,y:getElevationAt(x,z,s)});
  for(const a of u.soldiers){a.worldX=x+a.offsetX;a.worldZ=z+a.offsetZ;}
}
export function create(seed=2026,size=0,entry=null){
  const key=['shift','dusk'].includes(mapId)?'yard':mapId==='estate'?'veyra':mapId;
  const {rows,split}=roster(key,plans[key],blueCount[key],size);
  if(mapId==='siversk')crossingRoster(rows,entry?.allocation??'armor');
  if(mapId==='gate'&&entry?.support==='breach'){
    rows[4]=['Attached','atgm breach',-369,51];
  }
  if(mapId==='estate'){
    rows.forEach(([name,types],i)=>{
      if(name==='Escort')types='recon support';
      rows[i]=[name,types,...deployment[name]];
    });
    rows.push(['Gallery','atgm',30,-483],['Arch','atgm',-87,-374],
      ...engines.map(([name,x,z])=>[name,'recon',x,z]));
  }
  if(mapId==='shift')rows[3]=['Patrol','rifle',154,-60];
  if(mapId==='dusk')rows[3]=['Patrol','rifle',-64,21];
  const load=(lo,hi,p)=>rows.slice(lo,hi).flatMap(row=>row[1].split(' ').map(t=>p+t));
  const s=createGameState({...soloRules(mapId),budget:9000,autoStartBattle:true,seed,
    oreliaLoadout:[...load(0,split,'otf_'),'otf_mortar_smoke'],severiaLoadout:load(split,rows.length,'sga_')});
  s.maxTicks=SIM_TICK_RATE*3600;
  if(mapId==='right')restoreGround(s,entry);
  if(mapId==='gate')s.vls.forEach((v,i)=>v.id='BHASC'[i]);
  if(mapId==='anne'){
    // Axle allocates its own fixed roster, with three working drivers.
    const force=rows.map(([,type],i)=>s.units.find(u=>u.typeId===(i<split?'otf_':'sga_')+type));
    s.units=force.concat(s.units.filter(u=>u.isConvoy));
    s.vls.forEach((v,i)=>v.id='FWEMC'[i]);
  }
  let k=0;
  const wings=rows.map(([name,types,x,z],i)=>{
    const ids=[], roster=types.split(' ');
    for(let j=0;j<roster.length;j++){
      const u=s.units[k++];
      if(!u||u.typeId.slice(4)!==roster[j])throw Error('Roster mismatch '+name+' '+u?.typeId);
      if(mapId==='gate'&&i>=split&&x===undefined){
        ids.push(u.id);continue;
      }
      let dx=x+(roster.length>1?(j%3-1)*16:0),dz=z+Math.floor(j/3)*15;
      let ok=false;
      for(let offset=0;offset<=55&&!ok;offset+=5)for(let a=0;a<8;a++){
        const px=dx+offset*Math.cos(a*Math.PI/4),pz=dz+offset*Math.sin(a*Math.PI/4);
        if(free(s,px,pz,u,6)&&s.units.slice(0,k-1).every(b=>Math.hypot(px-b.x,pz-b.z)>=10)){
          place(s,u,px,pz);ok=true;break;
        }
      }
      if(!ok)throw Error('Blocked deployment '+name);
      ids.push(u.id);
    }
    return {name,ids,friendly:i<split};
  });
  return {s,wings};
}

const friendly=u=>u.faction==='orelia';
const near=(u,v)=>Math.hypot(u.x-v.x,u.z-v.z)<=v.radius;
const op=(ids,point,orderType='MOVE',faction='orelia')=>({
  cmd:'ORDER_UNITS',unitIds:ids,orderType,faction,x:point.x,z:point.z
});
const crew=(u,n)=>{
  u.soldiers=u.soldiers.slice(0,n);
  u.maxCount=u.aliveCount=n;
  u.maxHp=u.hp=n*100;
  u.maxAmmo=u.ammo=Math.min(n*30,u.ammo);
  if(u.medicIndex>=n)delete u.medicIndex;
};
export function advance(s,queued){
  stepGameState(s,queued.splice(0));
  if(s.done){
    s.done=false;s.phase='battle';s.winner=null;s.winReason=null;
    s.factions.severia.routed=false;
  }
}
export function battle(seed=2026,size=0,entry=null){
  const {s,wings}=create(seed,size,entry);
  const sites=Object.fromEntries(s.vls.map(v=>[v.id,v]));
  const all=s.units.slice(), queued=[],history=[],orders=[];
  const available=u=>u.alive&&!u.crewOut&&u.moraleState!=='Routed';
  const inPlay=w=>s.units.filter(u=>wings[w].ids.includes(u.id)&&available(u));
  const blue=()=>s.units.filter(u=>!u.isConvoy&&friendly(u)&&available(u));
  const count=(v,side=true)=>s.units.filter(u=>!u.auxiliary&&available(u)&&friendly(u)===side&&near(u,sites[v])).length;
  const held=v=>mapId==='anne'?sites[v].owner==='orelia'&&!sites[v].attacked:count(v)>0&&!count(v,false);
  const any=v=>count(v)>0;
  const enemy=wings.filter(w=>w.friendly).length;
  const move=(i,v,how='ATTACK_MOVE')=>{
    const group=inPlay(i);
    if(group.length)queued.push(op(group.map(u=>u.id),sites[v],how,group[0].faction));
  };
  const announce=text=>history.push({time:Math.floor(s.timeSec||0),text});
  const release=(...ids)=>{
    for(const i of ids){
      for(const u of all)if(wings[i].ids.includes(u.id)&&!s.units.includes(u))s.units.push(u);
    }
  };
  const game={s,wings,sites,blue,held,any,history,orders,phase:0,goal:'',result:'',counter:0,
    markers:[],manual:'',message:'', queued, step,command,action,inPlay,undo};
  const set=(phase,goal,markers,msg)=>{
    Object.assign(game,{phase,goal,markers:[...markers],counter:0});
    announce(msg);
  };
  function finish(won,text){
    game.result=won?'Victory':'Withdrawal';game.message=text;announce(text);
  }
  let visit;
  function undo(){
    // Enemy responses may already be pending on the next simulation tick.
    const last=queued.findLastIndex(c=>c.faction==='orelia'&&(!(game.last||game.right)||c.userOrder));
    if(last<0||!orders.length||orders.at(-1)[0]!==s.tick)return false;
    const span=queued[last].frontPart||1;
    queued.splice(last-span+1,span);
    const popped=orders.pop();
    if(game.night&&!orders.length)delete game.whistle;
    if(game.followOrder===popped){delete game.followAt;delete game.followOrder}
    return true;
  }
  function command(ids,x,z,type='MOVE',append=false){
    if(game.right&&!game.confirmed)return false;
    if(!Array.isArray(ids)||!Number.isFinite(x)||!Number.isFinite(z)||
       !['MOVE','ATTACK_MOVE','STOP','FIRE','SMOKE','BOMB'].includes(type))return false;
    if(type==='BOMB'&&!game.passAssault&&!game.estate)return false;
    const moving=type==='MOVE'||type==='ATTACK_MOVE';
    const support=type==='SMOKE'||type==='BOMB';
    // On the two withdrawals, user orders override recall and repair
    // before simCore rejects blocked units. Leave those units on recall.
    // Other missions (e.g. Two Roads) track even unsuccessful attempts.
    const override=(game.last||game.right)&&!support;
    const selected=blue().filter(u=>ids.includes(u.id)&&(!override||
      (!u.carrierId&&u.moraleState!=='Panicked'&&(!moving||!u.immobilized))));
    if(!selected.length||game.result||Math.abs(x)>land.frame[0]||Math.abs(z)>land.frame[1])return false;
    if((game.passAssault||game.estate)&&type==='BOMB'){
      const off=s.factions.orelia.offmap;
      if(!off.he||off.heCooldown>0||queued.some(q=>q.strikeKind==='he'))return false;
      queued.push({cmd:'CALL_OFFMAP',strikeKind:'he',faction:'orelia',x,z});
    }else if(type==='SMOKE'){
      if(!s.factions.orelia.offmap.smoke||s.factions.orelia.offmap.smokeCooldown>0||queued.some(q=>q.strikeKind==='smoke'))return false;
      queued.push({cmd:'CALL_OFFMAP',strikeKind:'smoke',faction:'orelia',x,z});
    }else{
      if(game.passAssault&&type!=='FIRE'&&x===sites.C.x&&z===sites.C.z)z=3;
      if(game.passAssault&&type!=='FIRE'&&x===sites.S.x&&z===sites.S.z)z=121;
      if(type!=='STOP'&&!(game.passAssault&&type==='FIRE')&&!free(s,x,z,'infantry',0))return false;
      const cmd=op(selected.map(u=>u.id),{x,z},type);
      if(append&&['MOVE','ATTACK_MOVE'].includes(type))cmd.queue=true;
      queued.push(cmd);
    }
    if(game.last||game.right)queued.at(-1).userOrder=true;
    orders.push([s.tick,override?selected.map(u=>u.id):ids.slice(),Math.round(x),Math.round(z),type,append]);
    return true;
  }
  // These posts require simultaneous occupation. Use an upper bound on
  // available guards, including morale recovery and engineer repairs. The
  // district couriers must leave the field before a long Plain victory.
  const posts=mapId==='plain'?'WNE':mapId==='gate'?'AC':
    mapId==='estate'||mapId==='veyra'?'ABD':'';
  const needed=mapId==='plain'?2:posts.length;
  function canHoldPosts(){
    let mobile=0,repairable=0,engineer=false;
    let fixed;
    for(const u of s.units){
      if(!friendly(u)||!u.alive||u.isConvoy||(game.longPlain&&game.attached.includes(u)))continue;
      if(u.variant==='engineer')engineer=true;
      if(u.immobilized){
        repairable++;
        if(!u.crewOut)for(const k of posts)if(near(u,sites[k]))(fixed??=new Set()).add(k);
      }else if(!u.crewOut&&++mobile>=needed)return true;
    }
    return mobile+(engineer?repairable:(fixed?.size??0))>=needed;
  }
  // The exercise owns the objective test. Leave movement, fire, spotting,
  // morale, ammunition, damage and casualty resolution to the game.
  function step(){
    if(game.result)return;
    if(game.right&&!game.confirmed)return;
    if(game.last||game.right)game.overrides();
    advance(s,queued);
    if(needed&&!canHoldPosts())return finish(false,needed===3?
      'Too few teams to hold the court, stables and arsenal together.':
      'Too few teams to hold two positions together.');
    if(visit)return visit.step();
    if(!blue().length){if(game.safe)return finish(true,game.safe+' workers reached the bus.');return finish(false,'No friendly team can carry out the order.');}
    if(mapId==='veyra')fortress();
    if(mapId==='estate')wheel(game,{size,enemy,move,count,announce,finish});
    if(mapId==='yard')railway();
    if(mapId==='orchard')firstLight();
  }
  function action(){
    if(visit)return visit.send();
    if(!game.manual||game.result)return;
    game.manual='';
    if(mapId==='yard'){
      game.sent=s.tick;release(3);
      set(2,'Bring every pair to the lower stop','S','Six aboard. The car descends. The railway crew walk down.');
      move(3,'P','MOVE');
    }else if(mapId==='orchard'){
      game.wagon=s.tick;release(4,5,8);move(8,'J');
      set(3,'Hold the Junction for 20 seconds','J','The wagon is through. Kestrel and Ember join you. Watch the mill.');
    }
  }
  function fortress(){
    if(s.tick===2)move(enemy,'A','MOVE');
    if(s.tick===30*16){
      move(enemy+1,'A','MOVE');announce('Tracks in the colonnade. The arsenal reserve is going west.');
    }
    if(!game.pursuit&&!any('A')&&count('A',false)&&s.timeSec>12){
      game.pursuit=true;move(enemy,'B','MOVE');move(enemy+1,'A');
      announce('They followed us. Hold the stables and send armor through the gardens.');
    }
    if(!game.gardens&&any('C')){
      game.gardens=true;announce('Coach gate in sight. The arsenal is due north.');
    }
    if(size>=18&&!game.relieved&&s.timeSec>=25){
      const seen=blue().some(u=>u.spottedBySeveria&&u.x>75&&u.z>0);
      if(seen||any('D')){
        game.relieved=true;
        move(enemy+3,'D','MOVE');
        announce('The reserve is coming through the arsenal. Keep a team in the court.');
      }
    }
    if(size===24&&s.tick===30*60){
      move(enemy+4,game.pursuit?'B':'A','MOVE');
      announce('Vesk has committed the last of his armor on the west side.');
    }
    if(!game.turned&&any('D')){
      game.turned=true;move(enemy+2,'D');announce('Vesk is turning his guns. Bring the line back through the west arcade.');
    }
    game.cut=count('B',false)&&!any('B')?(game.cut||0)+1:0;
    if(game.cut===30)announce('Stables exposed. Re-enter B before the road closes.');
    if(game.cut>=30*25)return finish(false,'Vesk held the stables for 25 seconds.');
    if(['A','B','D'].every(held))finish(true,game.pursuit?'The pursuit is cut off. The north gate opens.':'The court held. Your wing has the arsenal.');
  }
  function railway(){
    if(!game.latch&&!game.sent&&any('P')){
      game.latch=true;announce('Eda has wedged the parcel gate. The landing will stay open.');
    }
    if(!game.phase&&any('L'))set(1,'Send the car from the brake house','H','Two bells. Return one pair to the brake house.');
    if(game.phase===1)game.manual=any('H')?'Send car · Six aboard':'';
    if(game.sent){
      if(!game.latch&&!game.detour&&any('T')){
        game.detour=true;announce('The switchback is open. Call the guard down.');
      }
      if(!game.latch&&!game.detour){
        game.goal='Open the west switchback first';game.markers=['T'];
        return;
      }
      game.goal='Bring every pair to the lower stop';game.markers=['S'];
      for(const u of blue())if(!u.safe&&near(u,sites.S)){
        u.safe=true;game.safe+=u.aliveCount;
        s.units=s.units.filter(x=>x!==u);
        announce(game.safe+' of six railway workers at the bus.');
      }
      if(visit)return visit.step();
    if(!blue().length)finish(true,game.safe+' punched tickets. District Six departs.');
    }
  }
  function firstLight(){
    if(game.phase===0&&any('W')){
      game.bus=s.tick;release(1,6);
      set(1,'Cross to the mill window','M','Rook is here. Let one team cover the other. Reach the window.');
    }else if(game.phase===1&&any('M')){
      release(2,3,7);
      set(2,'Scout the blind bend','B','Finch and Bison report. Get eyes on the bend, then wave the wagon through.');
    }else if(game.phase===2){
      game.manual=any('B')?'Wave the wagon through':'';
    }else if(game.phase===3){
      game.counter=held('J')?game.counter+1:0;
      if(game.counter>=600)finish(true,'Three tankers clear the Junction. The convoy is yours.');
    }
  }
  if(mapId==='siversk'){
    visit=river(game,{entry,op,set,announce,finish});
    record(game,seed,entry,battle);
  }else if(mapId==='right'){
    visit=rightOfWay(game,{entry,all,move,op,place,release,announce,set,finish,free,rallyInfo,crew});
    record(game,seed,entry,battle);
  }else if(mapId==='gate'){
    visit=pass(game,{entry:entry||{},all,move,op,place,announce,set,finish,free});
    record(game,seed,entry,battle);
  }else if(mapId==='anne'){
    visit=fuelRun(game,{op,place,announce,set,finish});
    record(game,seed,null,battle);
  }else if(mapId==='light'){
    visit=opening(game,{through:entry?.through===true,all,release,move,announce,set,finish,hasClearShot,getElevationAt});
    record(game,seed,entry,battle);
  }else if(mapId==='last'){
    visit=lastPost(game,{entry:entry||{},all,set,announce,finish,move,op,place,free,rallyInfo});
    record(game,seed,entry,battle);
  }else if(mapId==='shift'||mapId==='dusk'){
    for(const u of all)crew(u,2);
    visit=railwayVisit(game,{dusk:mapId==='dusk',entry,set,announce,finish,op});
  }else if(mapId==='orchard'){
    s.units=[];release(0);
    set(0,'Move Lark to the low wall','W','Ada cannot see around the hedge. Select Lark and tap the wall.');
  }else if(mapId==='yard'){
    for(const u of all)crew(u,2);
    s.units=s.units.filter(friendly);
    game.safe=0;sites.T={id:'T',name:'Switchback',x:-186,z:84,radius:21};
    set(0,'Restore the line at the red box','L','One bell. Send a pair to L. Open P before dispatch for a shorter return.');
  }else if(mapId==='plain'){
    fronts(game,{free,projectRoutes,op});
    const longPlain=!!entry?.longPlain;
    visit=openCountry(game,{size,enemy,move,any,set,announce,finish,free,place,longPlain,op});
    record(game,seed,{longPlain},(seed,_,saved)=>battle(seed,size,saved));
  }else if(mapId==='estate'){
    fronts(game,{free,projectRoutes,op});
    recovery(game,{all,op,announce});
    record(game,seed,null,seed=>battle(seed,size));
    set(0,'Keep B. Take D for 15s. Return to A.','ABD','Only a bronze hoof is left of the horse. Pull back to the stables or defend the court.');
  }else{
    set(0,'Control North Court, Stables and Arsenal','ABD','Fall back to B. Draw the column south, then strike D through the gardens.');
  }
  return game;
}
