import {westRoute,eastRoute} from '../game/axleData.js';
export const escort=[
  ['Spanner','engineer',-67,45], ['Lark','rifle',-100,20], ['Finch','scout',85,13],
  ['Otter','ifv',71,69],['Kestrel','command',-3,62],
  ['Patrol','rifle',-43,-224],['Toll','scout',-363,-202],['Vestry','engineer',-287,-262],
  ['Woodpile','support',234,-143],['Carrier','ifv',445,-170]
];
const usable=v=>v.owner==='orelia'&&!v.attacked;
export function fuelRun(game,{op,place,announce,set,finish}){
  const {s,sites,queued,orders}=game;
  const trucks=s.units.filter(u=>u.isConvoy),[lead,b,c]=trucks;
  const crew=s.units[0],patrol=s.units[5],carrier=s.units[9];
  carrier.holdFire=true;
  place(s,lead,-146,-55);
  Object.assign(lead,{immobilized:true,route:'west',committed:true,nextStop:5,convoyStatus:'held'});
  place(s,b,0,69);place(s,c,5,91);
  for(const t of [b,c])t.nextStop=2;
  Object.assign(sites.F,{capture:100,owner:'orelia',progress:100});
  s.factions.orelia.offmap.smoke=2;
  Object.assign(game,{fuel:true,trucks,crew,roads:{west:westRoute,east:eastRoute},dispatch,viable,choose,recover,receipts:[],
    bearing:{x:patrol.x,z:patrol.z,tick:0},recovered:false});
  set(0,'Deliver two loads · 0/2','FWEMC','“Can I finish telling you where I am?” One is in the ditch at M. Two and Three are at the Fork.');
  queued.push(op([patrol.id],sites.E,'MOVE','severia'));
  function recover(){
    if(queued.some(q=>q.unitIds?.includes(crew.id)&&q.x===lead.x&&q.z===lead.z))return false;
    return lead.alive&&lead.immobilized&&game.inPlay(0).length>0&&game.command([crew.id],lead.x,lead.z);
  }
  function dispatch(n,action){
    if(!Number.isInteger(n))return false;
    const t=trucks[n-1];
    if(game.result||!t?.alive||t.arrivalTick||t.immobilized||queued.some(q=>q.unitId===t.id))return false;
    const rolling=['moving','staged'].includes(t.convoyStatus);
    if(action==='hold'){
      if(!rolling)return false;
    }else if(!['west','east'].includes(action)||(t.committed&&t.route!==action)||(rolling&&t.route===action))return false;
    queued.push({cmd:'CONVOY',unitId:t.id,faction:'orelia',action});
    orders.push([s.tick,[t.id],t.x,t.z,action]);
    return true;
  }
  function viable(t){
    if(!t.alive)return false;
    if(t.immobilized&&!game.inPlay(0).length)return false;
    const guard=game.blue().some(u=>!u.immobilized);
    if(guard)return true;
    // Unescorted trucks may still coast along routes captured earlier.
    if(t.committed)return usable(t.route==='west'?sites.W:sites.E);
    return usable(sites.F)&&((usable(sites.M)&&usable(sites.W))||(usable(sites.C)&&usable(sites.E)));
  }
  function choose(code){
    if(game.result!=='Victory'||game.allocation||!['armor','lamp'].includes(code))return false;
    game.allocation=code;
    announce(code==='armor'?'A carrier for Siversk. The station keeps its oil lamps.':'The generator goes uphill. Scouts take the old trestle.');
    return true;
  }
  function step(){
    if(!game.intercepted&&!game.call&&patrol.alive&&patrol.moraleState==='Stable'&&patrol.x>=221&&carrier.alive){
      game.call=s.tick;carrier.holdFire=false;
      queued.push(op([carrier.id],sites.E,'MOVE','severia'));
      announce('Two flares up over the silos. The patrol has called in a carrier.');
    }
    if(patrol.spottedByOrelia&&patrol.alive)game.bearing={x:patrol.x,z:patrol.z,tick:s.tick};
    if(!game.intercepted&&!game.call&&game.bearing.tick&&
        (!patrol.alive||patrol.moraleState==='Routed'&&patrol.spottedByOrelia)){
      game.intercepted=s.tick;announce('The patrol broke before it could signal. Keep the pumps clear.');
    }
    if(!game.warned&&lead.alive&&lead.immobilized&&lead.trackService&&
        crew.alive&&crew.order==='FALLBACK'){
      game.warned=true;
      announce('Spanner fell back. When the team steadies, order recovery again. The jack is still under the wheel.');
    }
    if(s.tick===180)announce('A patrol is moving east along the north road. Cover C to open the short run. Take M for the long road.');
    if(!game.recovered&&!lead.immobilized&&lead.alive){
      game.recovered=true;announce('The horn stops. “Some of the road is still here.” Send One to West Depot.');
    }
    if(!game.approach&&trucks.some(t=>t.alive&&t.committed&&t.convoyStatus==='moving'))game.approach=s.tick;
    for(const t of trucks){
      if(t.alive||t.accounted)continue;
      t.accounted=true;
      if(t.convoyStatus==='delivered'){
        game.receipts.push({n:t.truckNumber,route:t.route,tick:s.tick});
        announce((t.route==='west'?'West Depot':'East Silos')+' signed for tanker '+t.truckNumber+'.');
      }else announce('Tanker '+t.truckNumber+' is lost.'+
        (lead.alive&&lead.immobilized&&game.inPlay(0).length?' Spanner can still save One.':''));

    }
    const n=game.receipts.length;
    game.goal='Deliver two loads · '+n+'/2';
    if(n>=2){
      game.intact=trucks.every(t=>t.alive||t.convoyStatus==='delivered');
      finish(true,'Two receipts. Decide where the second load goes.');
    }else if(!trucks.some(viable)){
      for(const t of trucks)if(t.alive)t.stranded=t.immobilized?'No engineers left':'No open road and no escort';
      if(n)game.allocation='foot';
      finish(n===1,n?'One load buys tonight. Cross the river on foot.':'No fuel can reach either pump.');
    }
  }
  return {step,send:()=>false};
}
