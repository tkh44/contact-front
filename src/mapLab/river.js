import {controlsObjective} from '../game/objectiveDefense.js';
import {reliefSecured} from '../game/campaignBattle.js';

// Keep all seven original flags in their original order. Lab sites are an
// overlay. ONLY the two assigned sites participate in the relief condition.
export const crossingForce=[
  ['Rail','scout rifle rifle engineer',-310,121],
  ['Center','tank rifle support command',0,152],
  ['East','ifv rifle rifle ifv',252,130],
  ['Deck','rifle support',0,-62],
  ['Ford','rifle scout',-310,-58],
  ['Exchange','rifle support rifle',-84,-144],
  ['Market','ifv rifle rifle',-184,-198]
];
export function crossingRoster(rows,allocation){
  if(!['armor','lamp','foot'].includes(allocation))throw Error('Missing orders from the pumps');
  if(allocation!=='armor')rows[2]=['East',allocation==='lamp'?'ifv rifle rifle scout':'ifv rifle rifle',252,130];
}
export function river(game,{entry,op,set,announce,finish}){
  const {s,sites,wings,queued}=game;
  const allocation=entry?.allocation??'armor';
  if(entry?.receipts&&(!Array.isArray(entry.receipts)||entry.receipts.length!==(allocation==='foot'?1:2)))
    throw Error('Fuel receipt and orders disagree');
  const required=allocation==='armor'?'S':'T';
  const flags={S:'vl1',N:'vl2',F:'vl3',T:'vl6',Y:'vl7'};
  const overlay=(k,name,x,z,radius=22)=>sites[k]={id:k,name,x,z,radius};
  for(const k of Object.keys(sites))delete sites[k];
  for(const [k,id] of Object.entries(flags)){
    const v=s.vls.find(v=>v.id===id);
    overlay(k,({S:'Steel Span',N:'North ramp',F:'Town Square Flats',T:'Rail Trestle',Y:'Birch Lane Farm'})[k],v.x,v.z,v.radius);
  }
  overlay('P','Pontoon',276,4,15);
  overlay('B','Bakery turn',-150,-126,25);
  overlay('M','Fruit market',-184,-198,26);
  overlay('H','Rail houses',-268,-139,25);
  const force=i=>s.units.filter(u=>wings[i].ids.includes(u.id));
  const market=force(6);
  const alert=()=>market.filter(u=>u.alive&&!u.crewOut&&u.moraleState!=='Routed');
  const crossing=sites[required];
  game.held=k=>!!flags[k]&&reliefSecured(sites[k]);
  for(const u of s.units){
    u.isReserve=false;u.holdFire=false;
  }
  function readLine(){
    const enemy=s.units.filter(u=>u.alive&&u.faction==='severia'&&!u.crewOut&&!u.carrierId&&u.moraleState!=='Routed'&&u.variant!=='supply');
    for(const [k,id] of Object.entries(flags)){
      const v=s.vls.find(v=>v.id===id);
      Object.assign(sites[k],{owner:v.owner,capture:v.capture,contested:v.contested,enemyPresent:enemy.some(u=>controlsObjective(s,v,u))});
    }
  }
  Object.assign(game,{river:true,required,allocation,market,readLine,plot,receipts:entry?.receipts,carrier:allocation==='armor',lamp:allocation==='lamp'});
  readLine();
  set(0,'Take '+crossing.name+' and the Flats',required+'F','“Which bridal shop?” There are three in the square. “The expensive one,” says Sava.');
  const to=(units,k,queue=false)=>{
    const v=sites[k];return game.command(units.map(u=>u.id),v.x,v.z,'MOVE',queue);
  };
  function plot(plan){
    if(!['crossing','flats'].includes(plan)||game.result||s.tick||game.orders.length)return false;
    const rail=force(0),center=force(1),east=force(2);
    const west=required==='T';
    const trail=(units,route)=>[...route].every((k,i)=>to(units,k,i>0));
    if(plan==='flats'){
      if(west){to(center,'F');to(east,'F');to(rail,'Y')}
      else{to(rail,'F');trail(center,'PF');trail(east,'PF')}
    }else{
      to(rail,west?'T':'F');to(center,west?'F':'S');to(east,'F');
    }
    return true;
  }
  function reserve(k){
    game.first=k;game.call=s.tick;game.phase=1;
    game.reserveCount=alert().length;
    const ids=alert().map(u=>u.id);
    if(ids.length){
      queued.push(op(ids,sites.B,'MOVE','severia'));
      queued.push({...op(ids,sites[k],'MOVE','severia'),queue:true});
    }
    announce(k==='F'?'Sava at the Flats. “Shall I take the board down?” We still need '+crossing.name+'.':
      '“We can see your side of the river. Can you see the shop?” Find Exchange in the Flats.');
  }
  function step(){
    readLine();
    if(!game.blue().length)return finish(false,'The column can no longer cross. Withdraw.');
    const span=game.held(required),flats=game.held('F');
    if(span&&flats){
      game.farm=game.held('Y');
      game.goal='Exchange connected';
      return finish(true,'“Leave it up.” Sava joins the wires. A bell sounds on the mountain.');
    }
    if(!game.first&&(span||flats))reserve(span?required:'F');
    if(game.first&&!game.turn&&alert().some(u=>Math.hypot(u.x-sites.B.x,u.z-sites.B.z)<sites.B.radius)){
      game.turn=s.tick;
      announce('Dust at Bakery Row. The reserve is heading for '+sites[game.first].name+'.');
    }
    const missing=[required,'F'].filter(k=>!game.held(k));
    game.markers=missing;
    game.goal=missing.map(k=>{
      const v=sites[k];
      return (v.contested||v.owner==='orelia'?'Clear ':game.first===k?'Retake ':'Take ')+v.name;
    }).join(' · ');
  }
  return {step,send:()=>false};
}
