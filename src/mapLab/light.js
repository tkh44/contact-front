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
    const names=game.wings.slice(0,6).filter((w,i)=>game.inPlay(i).length).map(w=>w.name);
    announce('Roll at crossing · '+names.join(', '));
  };
  const scene=(n,goal,marks,line)=>{
    game.stages.push(s.tick);set(n,goal,marks,line);
  };
  scene(0,'Move Lark to the low wall','W','Ada cannot see around the hedge. Put Lark where she can see them.');
  const crisis=(u,p)=>{
    if(underFire(u,p)){
      game.safeTicks=0;game.condition='Watching the lane';return false;
    }
    game.condition=reason(u,p);
    game.safeTicks++;
    return !u.alive||u.abandoned||!u.ammo||game.safeTicks>=120;
  };
  function wall(){
    if(!at('W'))return;
    game.bus=s.tick;game.safeTicks=0;
    release(1,6);
    scene(1,'Break the gun’s view of the lane','MA','Rook is on the road. Keep the window quiet for four seconds. Try the apple tree or smoke at M.');
  }
  function window(){
    if(!crisis(picket,road)){
      if(s.tick-game.bus===30*45)announce('No need to rush the house. Send Rook and Lark to A or screen the window at M.');
      return;
    }
    game.cuts.push(game.condition);
    game.window=s.tick;game.safeTicks=0;game.condition='Watching the lane';
    release(2,3,7,8);
    move(8,'J','MOVE');
    checkpoint();
    scene(2,'Clear the blind bend','DBHS','Finch sees wheels behind the sheets. Scout from D or take Bison round the hives. A clear bend lets you signal the wagon.');
  }
  function washing(){
    if(!game.spotted&&gun.alive&&gun.spottedByOrelia){
      game.spotted=s.tick;
      announce('“It’s a gun. Straight down the road.” Swing Bison through H to S or screen the sheets.');
    }
    if(!game.seenHives&&at('H')){
      game.seenHives=true;
      announce('The hives are behind the pear trees. Press on toward the sheets to turn the gun.');
    }
    if(!game.manual&&crisis(gun,bend)){
      game.cuts.push(game.condition);
      if(through)game.bendAt=s.tick;
      game.manual='Wave the wagon through';
      game.goal='The driver can see the bend';
      announce('Up goes the sheet. Signal the survey wagon when you’re ready.');
    }
    if(s.tick-game.window===30*90&&!game.manual)
      announce('Try smoke on the sheets or run Bison past the hives toward S.');
  }
  function send(){
    if(game.result||game.phase!==2||!game.manual)return false;
    game.manual='';game.wagon=s.tick;
    release(4,5,9,10);move(9,'G','MOVE');move(10,'E','MOVE');
    s.factions.orelia.offmap.smoke=2;
    if(through)scene(3,'Hold J for 20s and guard N or P','JNP','Kestrel and Ember are yours. Put a team up the road to signal the tankers. One clear exit is enough.');
    else scene(3,'Take the Junction · 20 clear seconds','BJGE','Kestrel and Ember come up behind the wagon. Two wings on the ridge. The gap between them is yours.');
    return true;
  }
  function roadSign(){
    if(s.tick-game.wagon<30*12)return;
    game.sign=s.tick;
    release(11);
    move(9,'G','MOVE');move(10,'E','MOVE');
    const held=game.counter;
    checkpoint();
    if(through)scene(4,'Hold J for 20s and guard N or P','JNP','Two men unload a box of arrows. One says SIVERSK. Under it lies MAIL.');
    else scene(4,'Hold the Junction for 20 clear seconds','JGE','Two men unload a box of arrows. The top one says SIVERSK. The one underneath it says MAIL.');
    game.counter=held;
  }
  function crossroads(){
    const t=s.tick-game.wagon-360;
    if(drive)return drive(t);
    if(t===30*7){move(9,'J','MOVE');move(10,'J','MOVE')}
    if(t===0)move(11,'J','MOVE');
    if(t===30*6&&game.inPlay(11).length)announce('Engines on the north road. The corporal still has his hand up.');
    if(t===30*74){move(8,'J','MOVE');move(9,'J','MOVE');move(10,'J','MOVE')}
    if(t===30*115&&!game.counter)announce('The wagons are sheltered. Regroup behind the wall, smoke J and move in from two sides.');
    if(game.held('J')&&at('J'))game.counter++;
    else{
      if(game.counter>=90)announce('The road is contested. The tankers stop at the hedge.');
      game.counter=0;
    }
    if(game.counter>=600){
      game.horns=s.tick;
      scene(5,'The fuel road is open','J','The corporal brings his hand down. Three windscreens flash past the hedge.');
      finish(true,'Three tankers clear the Junction. The column is yours.');
    }
  }
  game.visibleSite=k=>through&&game.phase>=3?(game.phase===5?game.markers.includes(k):'JNPGEW'.includes(k)):['W','WMA','ADHBSM','JGEWMBN','JGEWMBN','J'][game.phase].includes(k);
  function step(){
    if(!game.blue().length)return finish(false,'Nobody can give Ada the signal. Retry from the last crossing.');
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
