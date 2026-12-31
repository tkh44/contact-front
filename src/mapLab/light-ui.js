// Follow the crossing until the player takes the camera. The director
// never changes orders. The optional radio check can pause at J.
let answered=new Set(),radio=true;
let following=true,convoyEnd=0,settled=-1;
function morningStart(){
  answered.clear();radio=true;
  convoyEnd=0;following=true;settled=-1;
  $('#full').setAttribute('aria-pressed',id==='light'&&!game.through);
  $('#road').setAttribute('aria-pressed',!!game.through);
  $('#hillSignals').hidden=true;
  for(const name of ['#act','#exercise'])$(name).hidden=!game.light;
  if(!game.light){delete document.body.dataset.lesson;return}
  if(game.through)$('#mission').textContent='01  /  FIRST LIGHT    ·    TWO ROADS';
  if(!game.phase)$('#feedback').textContent='Right-click the wall or tap its marker.';
  morningCamera();
}
function morningCamera(){
  if(!following||!game.light)return;
  const {s,phase}=game;
  const shot=[
    tacticalEdition?[-4,65,Math.min(7.6,Math.max(4,field.clientWidth*640/111/Math.max(1,field.clientHeight)))]:[-6,69,4],[-30,26,3.05],[-98,58,2.18],
    [-27,2,1.78],[-27,2,1.78],[-27,2,1.78]
  ];
  if(game.through)shot.fill([-16,-36,Math.min(1.9,(height-50)/424/Math.min(width/960,height/640))],3);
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
  if(game.through&&phase>=3)signalHud();
  const names=['The red gate','Mill House','White sheets','The survey wagon','The Junction','The relief column'];
  const active=game.blue().length;
  $('#act').textContent=names[phase]+(game.through&&phase>=3&&width<510?'':'   /   '+active+' '+(active===1?'team':'teams'));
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
  if(!phase&&game.queued.length)$('#report').textContent='The squad will signal the bus when it reaches the wall.';
  if(!phase&&s.tick&&playing)$('#report').textContent='The bus moves when the rifles reach the gold circle.';
}
function morningBrief(body){
  for(const text of [
    'Your rifles are selected. Order them to the low wall and press Start to signal the bus driver.',
    'A machine gun team joins after the bus moves. Screen the mill window with smoke, or move both teams to the apple tree. Keep the road safe for four seconds to bring in scouts and a tank.',
    'Send scouts to the ditch to spot the gun. Select the tank, choose Hives, then Add waypoint and Sheets. This takes the tank around the gun. Signal the truck when the bend is clear. A live gun can turn back on you.',
    'Once the truck passes, you get a mortar and a command team with two smoke calls. Hold the junction for twenty continuous seconds. Your opponent can reset that clock.',
    ...(game.through?[
      'The last task takes two signals. Keep a team at J and put a second at the top of the hill. N is straight up the asphalt. P is the long turn past the depot.',
      'Once J is clear, the first driver calls if nobody is heading up the hill. Keep waiting runs the battle. Picking a team queues a move while paused. You can turn off radio pauses in Assign guard.',
      'The drivers go once J has been clear for twenty seconds and either signal post has a friendly guard and no enemy. Take them in either order. If both posts are manned, the drivers take the short road. The trucks are safe behind the hedge until you finish.'
    ]:[]),
    'You keep the same clock, damage, ammunition and orders across the crossings. Dragging or zooming takes over the camera. Follow action gets it back. Retry a crossing replays your orders up to the point you choose.'
  ])addLine(body,text);
}
function bindMorning(){
  $('#hillPost').onclick=()=>pickGuard();
  $('#full').onclick=()=>{if(id!=='light'||game.through)switchMap('light')};
  $('#road').onclick=()=>{if(!game.through)switchMap('light',0,true)};
  $('#frame').onclick=()=>{
    following=!following;settled=game.phase;morningCamera();hud();draw();
  };
  $('#againRoad').onclick=()=>{
    const body=openLedger('Retry a crossing');
    addLine(body,'Choose a crossing. Your previous orders up to that point stay in place. Later orders are discarded.');
    for(const [k,t,title] of [['sign',game.sign,'The Junction'],['bend',game.bendAt,'Before the wagon'],['window',game.window,'White sheets']]){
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
  // Ada’s stop. The low retaining wall has a gap where the postman
  // takes his bicycle through. The far signal stands on the grain scales.
  for(const z of [45,49,53,57,61,65,69]){
    rect(c,-31,z,4,4,'#4539328e');rect(c,-33,z-2,3.6,3.7,'#453934');
    rect(c,-33,z-2,3.1,3.1,'#efe4c3');
  }
  for(let i=0;i<6;i++){
    const x=-31+i*3.5;
    rect(c,x,42,3.6,3,'#463421');rect(c,x,41,3,2,'#dccdac');
  }
  for(let i=0;i<13;i++){
    const z=45+rand()*3;
    dot(c,11+i*3,z+2,3.5,'#4c432c');dot(c,10+i*3,z,3.2,'#515d31');
    dot(c,9+i*3,z-1,1.9,'#909344');
  }
  rect(c,9,71,4,12,'#8d6d43');rect(c,9,73,4,5,'#e8c36c');
  rect(c,9,73,4,1,'#642b22');
  for(let i=0;i<6;i++)rect(c,56+i*3,48+rand()*4,2,1,'#ece1c1');
  for(const x of [-13,13]){
    rect(c,x-2,-215,5,7,'#4d452e');rect(c,x-3,-217,5,6,'#a89c7a');
    rect(c,x-3,-217,5,2,'#eee0bf');
  }
  rect(c,138,-193,47,13,'#524635');rect(c,136,-196,46,13,'#8a623f');
  for(let i=0;i<11;i++)rect(c,137+i*4,-196,3.2,12,rand()<.5?'#d0a570':'#c7925e');
  for(let i=0;i<6;i++){
    const x=140+i*6;
    dot(c,x+1,-188,3,'#7d5535');dot(c,x,-189,2.7,'#eddaaf');
    dot(c,x+1,-190,1,'#bc9055');
  }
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
    if(len>16)for(const side of [-1,1]){
      for(const d of [1,len-7])rect(ctx,x+side*4.8-.9,z+d,1.8,3.7,'#1f2523');
      rect(ctx,x+side*5-1,z,2,1.3,'#d5d8c6');
    }
    if(bus){
      rect(ctx,x-3,z+4,6,len-8,'#efd4a7');
      for(let i=4;i<len-5;i+=3)rect(ctx,x-3,z+i,6,1,'#946c48');
      ctx.fillStyle='#fff5ce';ctx.font='bold 5px system-ui';ctx.textAlign='center';
      ctx.fillText('6',x,z+len-2.5);
    }else if(len>16){
      rect(ctx,x-3,z+4,6,len-8,'#dac596');
      for(let i=5;i<len-6;i+=6)rect(ctx,x-3,z+i,6,1.2,'#6f654a');
      dot(ctx,x,z+8,1.4,'#907e58');
      rect(ctx,x-5.9,z,1.8,1.5,'#85d9ec');
    }
  };
  if(busZ> -335)car(0,busZ,23,'#c05134',true);
  const elapsed=convoyEnd?Math.min(1,(performance.now()-convoyEnd)/(game.through?3200:2100)):game.horns?1:0;
  if(game.through&&phase>=3)signalRoads(car,elapsed);
  else for(let i=0;i<3;i++)car(0,106+i*29-280*elapsed,21,'#897842');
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
  if(performance.now()-convoyEnd>=(game.through?3200:2100)){
    $('#debrief').hidden=false;
    $('#result').textContent='01  /  FIRST LIGHT';
    $('#message').textContent=game.message;
    $('#losses').textContent=time(game.s.timeSec)+' · '+game.orders.length+' orders · '+game.s.stats.oreliaCasualties+(game.s.stats.oreliaCasualties===1?' casualty':' casualties');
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
    if(game.through){
      addLine(page,game.exit==='N'?'The lead driver can see '+morningRole(game.guard)+' at the top of the straight. “I could do this road with my eyes shut.”':'At the grain platform '+morningRole(game.guard)+' hang a coat on the rail. The lead driver makes the turn. “We used to pick up empties here on Saturdays.”');
      addLine(page,'“How do I know it’s you next time?” Orr asks.');
      addLine(page,'“Left mirror. There’s a piece of blue glass in the corner. I’ll flash it at you.”');
      addLine(page,'At the top of the hill, once, he does.');
    }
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

function signalHud(){
  const {counter,result}=game;
  const clear=counter>=600;
  const road=game.posted('N')?'North road':game.posted('P')?'Platform':'';
  $('#hillSignals').hidden=false;
  $('#junctionTime').textContent='J · '+(clear?'Clear':Math.floor(counter/30)+' / 20 sec');
  $('#hillPost').textContent=road?'Guard · '+road:'Assign guard';
  $('#hillPost').disabled=!!result;
  $('#junctionTime').toggleAttribute('data-ready',clear);
  $('#hillPost').toggleAttribute('data-ready',!!road);
  if(result==='Victory')$('#next').textContent='Dispatch slip';
  if(result)return;
  $('#goal').textContent=clear?'Hold the junction. Guard a hill road.':road?'Keep the guard in place. Hold the junction for 20s.':'Hold the junction for 20s and guard one hill road';
  if(road)return;
  const assignments=game.rollCall().filter(r=>r.lane).sort((a,b)=>b.when-a.when);
  const lead=assignments.find(r=>!r.problem)||assignments[0];
  if(lead?.problem){
    $('#report').textContent=morningRole(lead.name)+' to '+lead.lane+' · '+lead.problem+(game.both&&!game.posted('J')?'. Get back to J. The drivers need both signals.':'. Send another team or try the other road.');
    $('#hillPost').textContent='Change guard';
  }else if(lead&&clear){
    $('#report').textContent=morningRole(lead.name)+' heading to '+lead.lane+' · '+lead.detail+' m from the post. Keep the Junction clear.';
  }else if(clear)$('#report').textContent='Leave someone at the Junction. Send another team up the north road or around to the platform.';
}
function callFromRoad(){
  if(!radio||game.result||game.s.tick%30||$('#dialog').open)return;
  if(game.bothDark()&&!answered.has('dark')){
    answered.add('dark');debt=0;press=null;
    const body=openLedger('The junction went dark');
    addLine(body,'“I saw the first flag come down. Can you put somebody back on that corner?”','radioLine');
    addLine(body,'Paused  ·  '+time(game.s.timeSec)+'  /  Both signals out','radioStatus');
    addLine(body,'Hold J for twenty seconds again. A guard on either hill road can signal while you retake it.');
    button(body,'Find the Junction',()=>{
      $('#dialog').close();following=false;zoom=2.4;cx=game.sites.J.x;cz=game.sites.J.z;
      deskReset();hud();draw();
    }).className='full';
    button(body,'Keep waiting',()=>{$('#dialog').close();toggle()}).className='full';
    retryBend(body);
    return;
  }
  const call=game.driverCall();
  if(!call||answered.has(call.key))return;
  answered.add(call.key);debt=0;press=null;
  pickGuard(call);
}
function pickGuard(call){
  const body=openLedger(call?'The first tanker':'Guard the hill');
  if(call){
    const r=call.lead;
    addLine(body,r?'“I’ve got your man at the junction. Who am I looking for up the hill?”':
      '“That’s three engines running down here. Which way are we going?”','radioLine');
    addLine(body,'Paused  ·  '+time(game.s.timeSec)+'  /  '+(r?morningRole(r.name)+' to '+r.lane+' · '+r.problem:'No guard assigned'),'radioStatus');
    button(body,'Keep waiting',()=>{$('#dialog').close();toggle()}).className='full';
  }
  addLine(body,'Leave someone at J. N goes straight up the asphalt. P is the long road past the grain store. Choose a team and an exit to queue a move.');
  for(const r of game.rollCall()){
    const row=document.createElement('div');row.className='guardRow';body.append(row);
    const note=r.out||(r.stay?'Last at J':r.at?'At '+r.lane:r.lane?'To '+r.lane:r.held?'At J':'Ready');
    const label=document.createElement('div');
    label.textContent=morningRole(r.name);
    const sub=document.createElement('small');
    sub.textContent=!r.problem||r.out?note:note==='Ready'?r.problem:note+' · '+r.problem;
    label.append(sub);row.append(label);
    if(r.out||r.stay)continue;
    for(const k of ['N','P']){
      const b=button(row,k==='N'?'N · North':'P · Platform',()=>{
        const v=game.sites[k];
        $('#dialog').close();selectWing(r.i);order(v.x,v.z);
      });
      b.setAttribute('aria-label',morningRole(r.name)+' to '+game.sites[k].name);
    }
  }
  const toggleCalls=button(body,'',()=>{radio=!radio;refresh()});
  const refresh=()=>{
    toggleCalls.setAttribute('aria-pressed',radio);
    toggleCalls.textContent='Pause for radio calls · '+(radio?'On':'Off');
  };
  toggleCalls.className='full';refresh();
  addLine(body,'Replacements get their own orders. The first guard keeps its orders. A pinned team may need a fresh move once it recovers.');
  retryBend(body);
}
function retryBend(body){
  if(game.bendAt&&game.s.tick-game.wagon>1800){
    button(body,'Retry before the wagon · '+time(game.bendAt/30),()=>retryAt('bend')).className='full';
    addLine(body,'This discards all orders after the bend cleared. Signal the wagon again and send your guard early.');
  }
}
function signalRoads(car,elapsed){
  const {exit}=game;
  for(const [k,path] of Object.entries(engine.fuelLanes)){
    if(exit&&exit!==k)continue;
    const color=game.posted(k)?'#84e1fc':'#ffdf89';
    stroke(ctx,path,'#392b19a8',6);
    stroke(ctx,path,color,2.5,exit?[]:[9,6]);
    const [x,z]=path.at(-2);
    stroke(ctx,[[x+14,z-6],[x+14,z-27]],'#221e15',2);
    rect(ctx,x+15,z-27,13,9,color);
  }
  if(!exit){
    for(let i=0;i<3;i++)car(0,106+i*29,21,'#897842');
    return;
  }
  const path=engine.fuelLanes[exit],length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  const total=path.slice(1).reduce((n,b,i)=>n+length(path[i],b),0);
  for(let i=0;i<3;i++){
    let distance=elapsed*(total+198)-106-i*29;
    if(distance<0){car(0,-distance,21,'#897842');continue}
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],gap=length(a,b);
      if(distance<gap){
        const yaw=Math.atan2(b[1]-a[1],b[0]-a[0]);
        ctx.save();ctx.translate(a[0]+distance*Math.cos(yaw),a[1]+distance*Math.sin(yaw));
        ctx.rotate(yaw+Math.PI/2);
        car(0,0,21,'#897842');
        ctx.restore();break;
      }
      distance-=gap;
    }
  }
}
