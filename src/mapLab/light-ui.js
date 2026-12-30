// Follow the crossing until the player takes the camera. The director
// never stops the battle or changes an existing order.
let following=true,convoyEnd=0,settled=-1;
function morningStart(){
  convoyEnd=0;following=true;settled=-1;
  $('#full').setAttribute('aria-pressed',id==='light');
  for(const name of ['#act','#exercise'])$(name).hidden=!game.light;
  if(!game.light){delete document.body.dataset.lesson;return}
  $('#feedback').textContent='Lark is selected. Tap Low wall, then Start.';
  morningCamera();
}
function morningCamera(){
  if(!following||!game.light)return;
  const {s,phase}=game;
  const shot=[
    [-6,69,4],[-30,26,3.05],[-98,58,2.18],
    [-27,2,1.78],[-27,2,1.78],[-27,2,1.78]
  ];
  const [x,z,q]=shot[phase];
  const dt=(s.tick-game.stages[phase])/30;
  if(!playing||!phase||settled===phase||dt>=3||lowMotion.matches){
    settled=phase;
    cx=x;cz=z;zoom=q;
    return;
  }
  const [a,b,f]=shot[phase-1];
  const t=dt/3,blend=t*t*(3-2*t);
  cx=a+(x-a)*blend;cz=b+(z-b)*blend;zoom=f+(q-f)*blend;
}
function morningHud(){
  if(!game.light)return;
  const {s,phase,manual,condition,safeTicks}=game;
  document.body.dataset.lesson=phase;
  const names=['The red gate','Mill House','White sheets','The survey wagon','The Junction','The relief column'];
  const active=game.blue().length;
  $('#act').textContent=names[phase]+'   /   '+active+' '+(active===1?'team':'teams');
  $('#frame').textContent=following?'Following':'Follow action';
  $('#frame').setAttribute('aria-pressed',following);
  $('#againRoad').hidden=!game.window;
  $('#reviewLight').textContent=game.result==='Victory'?'Dispatch slip':'Field notes';
  if(game.result==='Withdrawal'&&game.window)$('#again').textContent='Retry crossing';
  $('#gauge').hidden=phase!==1&&phase!==2;
  if(phase===1||phase===2){
    $('#sight').textContent=manual?'Clear to signal':condition||'Watching the lane';
    $('#coverTime').value=manual?120:Math.min(120,safeTicks||0);
  }
  if(!phase&&game.queued.length)$('#report').textContent='Press Start. Keep an eye on the red gate.';
  if(!phase&&s.tick&&playing)$('#report').textContent='Get inside the gold circle at W. The bus will move when she sees Lark.';
}
function morningBrief(body){
  for(const text of [
    'Ada is trying to get District Six past the hedge. Lark is already selected. Choose W and press Start.',
    'Once the bus moves, Rook joins. A clear view lets a gun fire down the lane. Four quiet seconds let Finch and Bison get through. Send Rook to the apple tree, cover the move with Lark or drop smoke on M.',
    'Use Finch at D to look under the washing. With Bison selected, choose H, then Add waypoint, then S. That takes the tank past the hives and around the gun. Or use smoke and send the wagon while the gun is still there. A live gun can turn back on you.',
    'The moment you wave the wagon through, two more teams arrive. Ember is a mortar team. Kestrel brings two fresh smoke calls. Hold J for twenty continuous seconds. Your opponent can reset that clock.',
    'You keep the same clock, damage, ammunition and orders across the crossings. Dragging or zooming takes over the camera. Follow action gets it back. Retry a crossing replays your orders up to the point you choose.'
  ])addLine(body,text);
}
function bindMorning(){
  $('#full').onclick=()=>{if(id!=='light')switchMap('light')};
  $('#frame').onclick=()=>{
    following=!following;settled=game.phase;morningCamera();hud();draw();
  };
  $('#againRoad').onclick=()=>{
    const body=openLedger('Retry a crossing');
    addLine(body,'Choose a crossing. Your previous orders up to that point stay in place. Later orders are discarded.');
    for(const [k,t,title] of [['sign',game.sign,'The Junction'],['window',game.window,'White sheets']]){
      if(t)button(body,time(t/30)+' · '+title,()=>retryAt(k)).className='full';
    }
  };
  $('#reviewLight').onclick=()=>{
    const body=openLedger('First Light');
    streetJournal(body);
    morningBrief(body);
  };
}
function orchardDetails(c,rand){
  // A red gate, numbered stop and a milk float in the post office yard.
  rect(c,10,51,10,3,'#362e23');rect(c,9,50,10,3,'#b54229');
  rect(c,8,48,2,7,'#e3c99f');
  rect(c,8,68,10,2,'#c1553c');
  rect(c,22,45,7,12,'#473725');rect(c,21,44,7,12,'#e4d5a1');
  for(let i=0;i<3;i++)for(let j=0;j<4;j++)dot(c,22+i*2,45+2*j,.7,'#67604f');
  for(let i=0;i<4;i++)for(let j=0;j<6;j++){
    const x=-213+i*8,z=81+j*9;
    rect(c,x+2,z+3,5,5,'#473b2d79');
    rect(c,x+1,z,5,6,'#825a34');
    rect(c,x,z,6,4,rand()>.5?'#e8bc63':'#eee5bf');
    rect(c,x+1,z+4,3,1,'#252521');
  }
  stroke(c,[[-136,151],[-134,104],[-110,88]],'#4c4936',4);
  stroke(c,[[-136,151],[-134,104],[-110,88]],'#899c75',2);
  for(const x of [-78,-94,-110]){
    dot(c,x-1,16,7,'#53522c');dot(c,x-3,14,6,'#657636');
    for(let i=0;i<8;i++)dot(c,x-6+rand()*8,10+rand()*8,.8,'#b34c35');
  }
}
function morningOverlay(){
  const {bus,wagon,s,phase}=game;
  const busZ=bus?64-(s.tick-bus)*.45:64;
  const car=(x,z,len,colour,bus=false)=>{
    rect(ctx,x-4,z,10,len,'#40362780');
    rect(ctx,x-5,z-2,10,len,'#292f29');
    rect(ctx,x-4,z-1,8,len-2,colour);
    rect(ctx,x-3,z,6,2,'#233c35');
    if(bus){
      rect(ctx,x-3,z+4,6,len-8,'#efd4a7');
      for(let i=4;i<len-5;i+=3)rect(ctx,x-3,z+i,6,1,'#946c48');
    }else if(len>16){
      rect(ctx,x-3,z+4,6,len-8,'#dac596');
      for(let i=5;i<len-6;i+=6)rect(ctx,x-3,z+i,6,1.2,'#6f654a');
    }
  };
  if(busZ> -335)car(0,busZ,23,'#c05134',true);
  const elapsed=convoyEnd?Math.min(1,(performance.now()-convoyEnd)/2100):game.horns?1:0;
  for(let i=0;i<3;i++)car(0,106+i*29-280*elapsed,21,'#897842');
  const progress=wagon?Math.min(1,(s.tick-wagon)/360):0;
  car(-118,165-progress*83,14,'#e8ba65');
  if(game.sign){
    rect(ctx,-109,81,2,12,'#322e22');rect(ctx,-114,81,15,5,'#ead7aa');
    rect(ctx,-112,83,8,1,'#5c4634');
  }
  if(phase===1||phase===2){
    const v=game.sites[phase===1?'M':'S'];
    const q=game.sites.B;
    if(!game.manual){
      const target=phase===1?[-54,30]:[q.x,q.z];
      const color=game.safeTicks?'#80f797':'#ff965d';
      stroke(ctx,[[v.x,v.z],target],color,3,[5,4]);
      dot(ctx,...target,3,color);
    }
  }
  const offset=lowMotion.matches?0:Math.sin(s.tick/20)*2;
  stroke(ctx,[[-204,-26],[-155,-26]],'#463729',1);
  for(let i=0;i<4;i++){
    const x=-201+i*12,z=-26+(i===1?offset:0);
    rect(ctx,x+2,z+1,9,6,'#55462e7f');
    rect(ctx,x,z,9,i===3?4:6,i===3?'#c38365':'#eee6cb');
  }
}
function lightFinish(){
  if(game.light&&game.result==='Victory'&&!lowMotion.matches&&!convoyEnd&&$('#debrief').hidden){
    convoyEnd=performance.now();playing=false;
  }
}
function partingShot(){
  if(performance.now()-convoyEnd>=2100){
    $('#debrief').hidden=false;
    $('#result').textContent='01  /  FIRST LIGHT';
    $('#message').textContent=game.message;
    $('#losses').textContent=time(game.s.timeSec)+' · '+game.orders.length+' orders · '+game.s.stats.oreliaCasualties+' casualties';
    convoyEnd=0;
  }
  draw();
}

// The last thing on the receipt is deliberately somebody's name. The
// same detail can be followed through the six tickets in the railway trial.
function streetJournal(body){
  const {s,phase}=game;
  const page=document.createElement('section');page.className='streetPaper';
  addLine(page,'ORCHARD VALE   /   DISTRICT SIX','plate');
  if(game.result==='Victory'){
    addLine(page,'The corporal at the wall brings his hand down. Three windscreens flash past the hedge.');
    addLine(page,game.cuts[1]==='Screened'?'The sheets are still up. The survey men take the wagon past them in a bank of smoke.':
      'A man with a case of wooden arrows kneels beside the wagon, sorting them on the grass.');
    addLine(page,'The top arrow reads SIVERSK. Under it lies a much older one. MAIL. ORCHARD VALE.');
    addLine(page,'“Which way were the bicycles going?” Orr asks.');
    addLine(page,'He has to think about that. “Home,” he says.');
    addLine(page,'THREE LOADS DISPATCHED   /   '+time(s.timeSec),'plate');
    addLine(page,'Mill House · '+game.cuts[0]+'  /  Blind bend · '+game.cuts[1]);
  }else{
    addLine(page,'The army took the back bench out to fit a wireless set that never came. Ada puts it back with four bolts from an envelope marked FOREIGN COIN.');
    addLine(page,'The corporal insists there should be a fifth.');
    addLine(page,'Ada spits it into his hand. “Do up the middle one, will you? Ilan likes to sit there.”');
    if(phase>0)addLine(page,'The driver has a clear view of the wall now. The next three vehicles will need the whole street.');
  }
  body.append(page);
}
