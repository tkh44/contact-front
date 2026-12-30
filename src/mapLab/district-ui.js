// The farm signal is an order to the original two teams. All normal orders
// (including ones to their wings) can supersede it until they actually leave.
function farmStart(){
  $('#rideDesk').hidden=!game.longPlain;
  if(!game.longPlain)return;
  $('#routeName').textContent='03   /   THE DISTRICT RIDE';
  $('#mission').textContent='HARVEST PLAIN   /   LONG BATTLE';
  $('#farmFirst').textContent='Take two positions, then cover the farm road. The clock stops when the reserve moves and when the district calls.';
  $('#battleRide').onclick=()=>{
    if(!game.plan('ends'))return;
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent='West and east. The highway stays empty. Start when ready.';
    hud();draw();
  };
  const orderFarm=(ids,wide=false)=>{
    playing=false;debt=0;
    let sent=0;
    for(const i of ids)if(game.districtOrder(i,wide))sent++;
    mode='MOVE';append=false;
    if(sent){
      ghost=engine.projectRoutes(game.s,game.queued);
      $('#feedback').textContent='Review the routes. Start the clock to move.';
    }else $('#feedback').textContent='The team cannot take orders yet.';
    hud();draw();
  };
  $('#coverF').onclick=()=>orderFarm([2]);
  $('#finchF').onclick=()=>orderFarm([0]);
  $('#wickF').onclick=()=>orderFarm([1]);
  $('#wideF').onclick=()=>orderFarm([0,1],true);
  $('#bothF').onclick=()=>orderFarm([0,1]);
  $('#retryF').onclick=()=>retryAt('card');
}
function farmHud(){
  const {s,orders,card,blocked,result,markers,sites}=game;
  const planning=!s.tick&&!orders.length&&!playing&&!deploying;
  $('#farmSetup').hidden=!planning;
  if(!card||result)$('#farmName').textContent=card?'Orr · Farm track':'District ride   /   Long battle';
  $('#farmControl').hidden=!card||!!result;
  $('#retryF').hidden=!card||card===s.tick&&!!result;
  if(!card){
    if(!planning)$('#farmName').textContent='District ride   /   Take two positions';
    return;
  }
  $('#swing').hidden=true;
  if(result)return;
  const held=markers.filter(game.held);
  const clear=held.map(k=>sites[k].name).join(' + ');
  $('#farmName').textContent=blocked?'F closes in '+Math.ceil(45-blocked/30)+'s':
    held.length===3?'All three positions clear':(held.length?clear:'No posts')+'   /   '+held.length+' of 2';
  const onRoad=game.callers();
  const controls=['#finchF','#wickF'];
  let able=0;
  const note=[];
  for(const [i,t] of onRoad.entries()){
    const button=$(controls[i]),u=game.attached[i];
    const next=game.queued.findLast(q=>q.unitIds?.includes(u.id));
    const toF=next&&next.x===sites.F.x&&next.z===sites.F.z;
    button.disabled=['Away','Lost','Shaken','Waiting'].includes(t);
    button.textContent=u.call+' · '+(toF?'Queued':t);
    button.toggleAttribute('data-wait',t==='Stopped'&&!toF);
    if(!button.disabled)able++;
    if(t==='Stopped'&&!toF)note.push(u.call+' stopped. Tap the name to send again.');
    if(t==='Shaken')note.push(u.call+' is shaken. Wait for the next call.');
  }
  const cover=game.cover();
  const onCover=cover.length&&cover.every(u=>{
    const q=game.queued.findLast(q=>q.unitIds?.includes(u.id));
    return q?.x===sites.F.x&&q.z===sites.F.z;
  });
  $('#coverF').disabled=!cover.length||!!onCover;
  $('#coverF').textContent=onCover?'Cover set':'Cover F';
  if(onCover){
    const roster=cover.map(u=>game.wings[game.wingOf(u)].name+' '+(u.isVehicle?'vehicle':'foot team'));
    $('#report').textContent=roster.join(' and ')+' to F. Start when ready.';
  }
  $('#bothF').disabled=$('#wideF').disabled=!able;
  const only=$('#finchF').disabled?'Wick':'Finch';
  $('#bothF').textContent=able===2?'Both to F':able?only+' to F':'Send to F';
  $('#farmHelp').textContent=note.join(' ')||(able?
    'Cover F sends the nearest vehicle and foot team. Send the district teams straight down or by the long farm lanes.':
    'Keep F clear. Any two positions will do.');
}
function farmSignal(){
  const {s,card,straggler}=game;
  if(s.tick!==card&&s.tick!==straggler)return;
  playing=false;debt=0;zoom=1;cx=cz=0;deskReset();harvestReady();
  if(s.tick===straggler)$('#feedback').textContent='A team has stopped. Tap its name to resume the march.';
}
function farmEnd(){
  if(game.result==='Withdrawal'){
    $('#again').textContent=game.card===game.s.tick?'Retry first signal':'Retry farm order';
    return;
  }
  $('#losses').textContent=game.slips.map((r,i)=>game.attached[i].call+' · '+(r?time(r.tick/30):'Missing')).join('   /   ');
}
function farmBrief(body){
  addLine(body,'THE DISTRICT RIDE    /    Long battle','plate');
  addLine(body,'When you first take two positions, Orr calls from the south. The district sections still belong to West and East. Order Finch and Wick to the farm junction at F. Keep the junction clear until the last survivor is away. Have two positions at that moment, or retake them afterward.');
  addLine(body,'The garrison and reserve from the free position get the order to cut you off. The road closes after 45 continuous seconds with only enemy troops at F. Either team can carry the message if the other is lost. If both are lost you must retry.');
  addLine(body,'Cover F draws one vehicle and one foot team, wherever they are closest. You may prefer to use your own screen. The left and right lanes swing out to the farm boundary first. A new wing order can pull your messengers back into the fight. Tap a name to send that team directly to F.');
  addLine(body,'The clock stops if a team is waiting for orders after it recovers. The farm retry returns to the exact moment the order came in. Retry signal takes you further back, when the first reserve moved.');
}
function farmReturn(body){
  const district=game.district;
  addLine(body,'FARM JUNCTION   /   '+time(game.card/30)+'   /   '+game.firstClear.join(' + ')+' clear','plate');
  const order=game.slips.map((r,i)=>r&&{...r,i}).filter(Boolean).sort((a,b)=>a.tick-b.tick);
  const first=district[order[0].i].call;
  addLine(body,'“Tell the lad we’ve got his bicycle,” '+first+' calls from the farm. “Tell him he needs to get the brakes seen to.”');
  addLine(body,'“I know,” says the boy. “How do you think I got in the ditch?”');
  if(order.length===2)addLine(body,'The second bicycle has a good brake and no bell. They agree to put that one in front.');
  else addLine(body,'There is no call from '+district[1-order[0].i].call+'. They leave the other bicycle against the tree, front wheel pointing home.');
  for(const r of order)addLine(body,time(r.tick/30)+'   /   '+r.record.call+'   /   '+r.record.count+' to Orchard','nightStamp');
  if(!journey.on)button(body,'10 · See who made it home',()=>{$('#dialog').close();openMap('last');readDeparture()}).className='full';
}
function farmRoad(c){
  const {sites,slips}=game;
  const {x,z}=sites.F;
  // Whitewashed sign, an old apple tree, two riders, two different exits
  // onto the same road. The southern strip is ink on the existing survey.
  stroke(c,[[x,z+15],[x-7,z+43],[x+4,321]],'#685431',15);
  stroke(c,[[x,z+15],[x-7,z+43],[x+4,321]],'#d3af6f',11);
  for(const dir of [-1,1]){
    const a=x+dir*18;
    rect(c,a-4,z+18,10,21,'#36332598');rect(c,a-3,z+14,6,17,'#ffdb8d');
    rect(c,a-3,z+14,6,5,'#a34125');rect(c,a-3,z+24,6,5,'#a34125');
  }
  for(const j of [0,1])if(!slips[j]){
    const a=x+26+j*12;
    dot(c,a,z+27,3,'#ad7141','#251e15',1.7);dot(c,a,z+39,3,'#ad7141','#251e15',1.7);
    stroke(c,[[a,z+27],[a-3,z+31],[a,z+39]],'#251e15',2);
    stroke(c,[[a-4,z+28],[a+4,z+28]],'#251e15',2);
  }
  dot(c,x+55,z+42,19,'#46392e80');
  for(const [dx,dz] of [[48,37],[63,26],[46,21]]){
    dot(c,x+dx,z+dz,12,'#48623d');dot(c,x+dx-3,z+dz-5,8,'#879448');
  }
  if(game.blocked){
    c.beginPath();c.arc(x,z,sites.F.radius+6,-Math.PI/2,game.blocked/1350*2*Math.PI-Math.PI/2);
    c.lineWidth=6;c.strokeStyle='#ff6547';c.stroke();
  }
}
function farmTeams(claimed){
  for(const [i,u] of game.attached.entries()){
    if(['Lost','Away'].includes(game.callers()[i]))continue;
    const [x,y]=point(u.x,u.z);
    dot(ctx,x,y,11,'#00000000','#ffdf91',2);
    const dx=i===0?-1:1;
    const pos=[[0,20],[0,-20],[dx*37,0],[0,40],[dx*35,20],[-dx*35,-20],[0,-40]]
      .map(([a,b])=>[x+a,y+b])
      .find(([a,b])=>a>20&&a<width-20&&b>10&&b<height-10&&
        claimed.every(([cx,cy,w])=>Math.abs(a-cx)>w+20||Math.abs(b-cy)>17));
    if(!pos)continue;
    claimed.push([...pos,21]);
    if(Math.hypot(pos[0]-x,pos[1]-y)>22)stroke(ctx,[[x,y],pos],'#302316',1.8);
    label(...pos,u.call,'#182927','#ffdf91',11);
  }
}
