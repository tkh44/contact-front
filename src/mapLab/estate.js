// North is -z. One clock and one set of units throughout the four sectors.
export const deployment={
  Line:[-415,-358],Armor:[-476,-263],Screen:[-443,427],Guns:[-320,492],
  Reserve:[-130,484],Mobile:[-44,353],Vanguard:[-113,-411],Escort:[164,-417],
  Arsenal:[500,-472],Relief:[303,-528],Guard:[-12,-515]
};
export function estateMap({block,ruin,post,grove,house,path,inside}){
  const walls=[];
  for(const i of [-1,1]){
    walls.push(block(i*720,-720,i*720,720,96),block(-720,i*720,720,i*720,96));
  }
  // Continuous 400 m keep. Each 80 m section fits inside the 45 m
  // broad phase with room for tracked clearance. Seal the cellar too.
  const masonry=[];
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
    if(Math.max(Math.abs(a),Math.abs(b))===2)masonry.push(ruin(80*a,80*b,80,80,38));
  }
  walls.push(block(-40,0,40,0,159));
  for(const i of [-1,1])for(const j of [-1,1]){
    walls.push(block(i*140,j*140,i*140,j*140,59));
    masonry.push(ruin(i*596,j*596,76,76));
    walls.push(block(i*608,j*608,i*608,j*608,46));
  }
  return {
    frame:[720,720],barriers:walls,
    objectives:[post('A','North Court',-412,-409,91),post('B','Stables',-427,419,93),
      post('C','Gardens',405,419,87),post('D','Arsenal',406,-413,88)],
    roads:[
      path(-412,-409,-427,419,21),path(-427,419,405,419,19),
      path(405,419,406,-413,20),path(406,-413,-412,-409,19),
      path(-538,-410,-538,419,9,'trail'),path(-538,-410,-420,-410,8,'trail'),
      path(-538,419,-425,419,8,'trail'),path(405,419,518,319,9,'trail'),
      path(518,319,518,-266,8,'trail'),path(518,-266,406,-413,8,'trail'),
      path(-423,420,-256,300,10),path(-256,300,248,300,12),path(248,300,405,419,10),
      path(-409,-410,-273,-531,8),path(-273,-531,276,-531,9),path(276,-531,406,-413,8)
    ],
    buildings:[...masonry,
      house('North arcade',-478,-157,28,75,15),house('South arcade',-476,87,28,72,16),
      house('Hall of Coins',-326,-515,67,32,14),house('Palace chapel',-242,-354,32,61,22),
      house('Tack room',-514,293,42,47),house('Old stables',-361,513,75,31),
      house('Coach doors',-263,359,24,60,11),house('Orangery',289,491,72,24,11),
      house('Bell tower',315,65,25,25,31),house('Magazine',500,-318,31,64,15),
      house('Switchboard',349,-509,24,28),house('Gun workshop',216,-352,68,23)
    ],
    forests:[grove(-576,-193,36),grove(-578,-65,41),grove(-578,82,45),grove(-568,157,44),
      grove(-350,203,47),grove(-248,510,65),grove(19,500,54),grove(145,266,40),
      grove(554,24,68),grove(528,142,59),grove(543,246,60),grove(548,-122,67),
      grove(313,192,53),grove(273,14,32),grove(455,513,58),grove(-87,-567,37)],
    isCourtyard:(x,z)=>z<-248||x<-305&&x>-510,
    elevation:(x,z)=>walls.some(b=>inside(b,x,z))?34:3+Math.max(0,-z-160)*.019
  };
}

// Responses move formations which already exist. The switchboard draws
// the escort out of the court. It never disables or despawns its defenders.
export function wheel(game,{size,enemy,move,count,announce,finish}){
  const {s,blue,any,held}=game;
  const send=(i,v)=>move(enemy+i,v,'MOVE');
  if(s.tick===2)send(0,'A');
  if(s.tick===30*20){
    send(1,'A');
    announce('Tracks under the colonnade. Their escort is leaving the arsenal for the court.');
  }
  if(!game.pursuit&&!game.turned&&!any('A')&&count('A',false)){
    game.pursuit=s.tick;send(0,'B');
    announce('Vesk took the bait. His first column is coming down the west arcade.');
  }
  if(game.pursuit&&!game.regrouped&&held('B')&&
    [...game.inPlay(0),...game.inPlay(1)].some(u=>u.x<-200&&u.z>280)){
    game.regrouped=s.tick;
    announce('The stable yard is filling up. Leave a screen here. There is room for armor through the coach doors.');
  }
  if(!game.gardens&&any('C')){
    game.gardens=s.tick;
    announce('Lime trees on both sides. The avenue goes straight north. The fountain walk runs along the east wall.');
  }
  if(!game.relieved&&size>=18&&s.tick%15===0){
    const detected=blue().some(u=>u.spottedBySeveria&&u.x>200&&u.z>0);
    if(detected||any('D')||game.pursuit&&s.tick-game.pursuit>=30*120){
      game.relieved=(detected||any('D'))?'D':'A';send(3,game.relieved);
      announce(game.relieved==='D'?'They saw the right wing. Fresh troops are heading for the arsenal.':
        'The relief column has gone west to the bronze horse. The arsenal is thin.');
    }
  }
  if(size===24&&s.tick===30*100){
    send(4,game.pursuit?'B':'A');
    announce('Vesk committed his last tanks on the west side.');
  }
  if(!game.turned&&any('D')){
    game.turned=s.tick;send(2,'D');
    announce('Contact at the arsenal. Keep a team inside the yard until the switchboard goes quiet.');
  }
  if(!game.recall){
    game.signal=held('D')?(game.signal||0)+1:0;
    if(game.signal>=30*15){
      game.recall=s.tick;send(1,'D');
      if(game.relieved==='A')send(3,'D');
      announce('The switchboard is ours. Their escort is doubling back. Push up from the stables while the court is open.');
    }
  }
  game.watch();
  game.cut=count('B',false)&&!any('B')?(game.cut||0)+1:0;
  if(game.cut===1)announce('The stable yard is empty. Get a team back inside B.');
  if(game.cut>=30*60)return finish(false,'The stable exits are blocked. The column has to leave the estate.');
  if(game.recall&&held('A')&&held('B')&&held('D')){
    if(game.openRoad){game.waitingOnRamp=true;return}
    game.veyra=game.roll();
    finish(true,game.pursuit?'Back at the bronze hoof. The hospital road is open.':'The court never fell. The hospital road is open.');
  }else game.waitingOnRamp=false;
}
