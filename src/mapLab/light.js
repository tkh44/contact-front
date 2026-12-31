import {throughRoad} from './through.js';
// The red gate, mailbox and three crossroads use the same coordinates
// as the return to Orchard. Keep a single game state until the last horn.
export function morningMap(original,post){
  return {...original,frame:[480,320],barriers:[],objectives:[
    post('W','Low wall',-24,57,14),
    post('M','Mill window',-40,-34,17),post('A','Apple tree',-78,27,17),
    post('D','Ditch',-108,92,19),post('H','Hives',-229,87,26),
    post('B','Blind bend',-118,82,21),post('S','Sheets',-180,-40,19),
    post('J','Junction',0,0,33),post('G','Garden',-88,-70,25),
    post('E','East lane',92,35,25),post('N','North road',0,-122,24)
  ]};
}
export const morningForce=[
  ['Lark','rifle',20,76],['Rook','support',-46,96],
  ['Finch','scout',-137,149],['Bison','tank',-209,184],
  ['Kestrel','command',-9,115],['Ember','mortar_light',25,138],
  ['Mill picket','support',-40,-34],['Orchard gun','at_gun',-180,-40],
  ['Riders','rifle scout',-8,-145],['West','rifle',-100,-100],
  ['East','scout',115,-57],['Reserve','recon',19,-180]
];

const fit=u=>u.alive&&!u.crewOut&&!['Routed','Panicked'].includes(u.moraleState);
const distance=(u,v)=>Math.hypot(u.x-v.x,u.z-v.z);
export function opening(game,{through,all,release,move,announce,set,finish,hasClearShot,getElevationAt}){
  const {s,sites}=game;
  const [,,,,,,picket,gun]=all;
  const look=(x,z)=>({x,z,y:getElevationAt(x,z,s)});
  const road=look(-54,30),bend=look(sites.B.x,sites.B.z);
  const underFire=(u,p)=>fit(u)&&u.ammo>0&&!u.abandoned&&
    !['Pinned','Cowering'].includes(u.moraleState)&&distance(u,p)<218&&hasClearShot(s,u,p);
  const at=k=>game.blue().some(u=>fit(u)&&distance(u,sites[k])<=sites[k].radius);
  const drive=through?throughRoad(game,{move,announce,finish,fit,all}):null;
  const reason=(u,p)=>!u.alive||u.abandoned||!u.ammo?'Silenced':!fit(u)?'Broken':
    !hasClearShot(s,u,p)?'Screened':distance(u,p)>=218?'Displaced':'Pinned';
  s.units=[];release(0);
  Object.assign(game,{light:true,stages:[],cuts:[],bus:null,wagon:null});
  s.factions.orelia.offmap.smoke=1;
  const checkpoint=()=>{
    const names=['Rifles','Machine gun','Scouts','Tank','Command','Mortar'].filter((_,i)=>game.inPlay(i).length);
    announce('Roll at crossing · '+names.join(', '));
  };
  const scene=(n,goal,marks,line)=>{
    game.stages.push(s.tick);set(n,goal,marks,line);
  };
  scene(0,'Move Rifles to the low wall','W','The bus driver can’t see past the hedge. Your rifle squad can signal from the wall.');
  const crisis=(u,p)=>{
    if(underFire(u,p)){
      game.safeTicks=0;game.condition='Lane under threat';return false;
    }
    game.condition=reason(u,p);
    game.safeTicks++;
    return !u.alive||u.abandoned||!u.ammo||game.safeTicks>=120;
  };
  function wall(){
    if(!at('W'))return;
    game.bus=s.tick;game.safeTicks=0;
    release(1,6);
    scene(1,'Stop fire from the mill for 4s','MA','Move both teams to the apple tree to pin the gun or drop smoke on the mill window.');
  }
  function window(){
    if(!crisis(picket,road)){
      if(s.tick-game.bus===30*45)announce('Select Smoke and target the mill window. Keep the lane clear for four seconds.');
      return;
    }
    game.cuts.push(game.condition);
    game.window=s.tick;game.safeTicks=0;game.condition='Lane under threat';
    release(2,3,7,8);
    move(8,'J','MOVE');
    checkpoint();
    scene(2,'Clear the blind bend','DBHS','Send Scouts to the ditch to spot the enemy. The tank can flank through the hives.');
  }
  function washing(){
    if(!game.spotted&&gun.alive&&gun.spottedByOrelia){
      game.spotted=s.tick;
      announce('Anti-tank gun behind the sheets. Use smoke there or send the tank past the hives to flank it.');
    }
    if(!game.seenHives&&at('H')){
      game.seenHives=true;
      announce('You’ve reached the hives. Move toward the sheets to attack from the side.');
    }
    if(!game.manual&&crisis(gun,bend)){
      game.cuts.push(game.condition);
      if(through)game.bendAt=s.tick;
      game.manual='Wave the truck through';
      game.goal='Signal the truck to advance';
      announce('The blind bend is clear. Wave the truck through to bring up Command and Mortar.');
    }
    if(s.tick-game.window===30*90&&!game.manual)
      announce('Drop smoke on the sheets or move the tank past the hives toward the sheets.');
  }
  function send(){
    if(game.result||game.phase!==2||!game.manual)return false;
    game.manual='';game.wagon=s.tick;
    release(4,5,9,10);move(9,'G','MOVE');move(10,'E','MOVE');
    s.factions.orelia.offmap.smoke=2;
    if(through)scene(3,'Hold the Junction for 20s and guard one exit','JNP','Command and Mortar are ready. Keep a team at the Junction. Send another to North road or the Platform.');
    else scene(3,'Hold the Junction for 20s','BJGE','Command and Mortar are ready. Move a team into the Junction and keep enemy troops outside the circle.');
    return true;
  }
  function roadSign(){
    if(s.tick-game.wagon<30*12)return;
    game.sign=s.tick;
    release(11);
    move(9,'G','MOVE');move(10,'E','MOVE');
    const held=game.counter;
    checkpoint();
    if(through)scene(4,'Hold the Junction for 20s and guard one exit','JNP','The tankers need two teams in place. Hold the Junction and either North road or the Platform at the same time.');
    else scene(4,'Hold the Junction for 20s','JGE','Keep a team inside the Junction. If you leave or the enemy gets in, the 20-second count restarts.');
    game.counter=held;
  }
  function crossroads(){
    const t=s.tick-game.wagon-360;
    if(drive)return drive(t);
    if(t===30*7){move(9,'J','MOVE');move(10,'J','MOVE')}
    if(t===0)move(11,'J','MOVE');
    if(t===30*6&&game.inPlay(11).length)announce('Enemy vehicle approaching from the north road. Cover the Junction.');
    if(t===30*74){move(8,'J','MOVE');move(9,'J','MOVE');move(10,'J','MOVE')}
    if(t===30*115&&!game.counter)announce('Regroup at the low wall. Drop smoke on the Junction and move in from two sides.');
    if(game.held('J')&&at('J'))game.counter++;
    else{
      if(game.counter>=90)announce('You lost control of the Junction. Clear it and hold for another 20 seconds.');
      game.counter=0;
    }
    if(game.counter>=600){
      game.horns=s.tick;
      scene(5,'The fuel road is open','J','The Junction is secure. The fuel convoy is moving.');
      finish(true,'Three tankers cleared the Junction. Escort them to Saint Anne.');
    }
  }
  game.visibleSite=k=>through&&game.phase>=3?(game.phase===5?game.markers.includes(k):'JNPGEW'.includes(k)):['W','WMA','ADHBSM','JGEWMBN','JGEWMBN','J'][game.phase].includes(k);
  function step(){
    if(!game.blue().length)return finish(false,'No teams left to protect the convoy. Retry the crossing.');
    if(game.phase===0)wall();
    else if(game.phase===1)window();
    else if(game.phase===2)washing();
    else if(game.phase>=3){
      if(game.phase===3)roadSign();
      crossroads();
    }
  }
  return {step,send};
}
