let lampAhead=0,lastPaint=-1;
function clearPreview(){
  lampAhead=0;
  $('#advanceLamp').value='0';
  lastPaint=-1;
}
function lampStart(){
  clearPreview();
  document.body.toggleAttribute('data-rail',!!game.visit);
  $('#lampBox').hidden=!game.night;
  if(!game.night)return;
  const forecast=seconds=>{
    playing=false;debt=0;lampAhead=seconds;lastPaint=-1;
    $('#advanceLamp').value=seconds;
    hud();draw();
  };
  $('#advanceLamp').oninput=e=>forecast(Number(e.target.value));
  $('#atTwenty').onclick=()=>forecast(20);
  $('#atLater').onclick=()=>forecast(23);
  $('#liveLamp').onclick=()=>forecast(0);
  $('#clockHelp').onclick=readLamp;
  const plotted=msg=>{
    playing=false;debt=0;clearPreview();append=false;mode='MOVE';
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent=msg;
    hud();draw();
  };
  $('#leadPair').onclick=()=>{
    const at=lampAhead||entry.rehearsal?.gap||20;
    if(!firstPair(game,at))return;
    selectWing(2);
    plotted('Watch to S. Start when ready. The clock will stop at '+time(at)+'.');
  };
  $('#followPair').onclick=()=>{
    if(others(game))plotted('Brake and Line via P. Review their routes, then Start.');
  };
  $('#byDrain').onclick=()=>{
    if(drain(game))plotted('Take the long shadow. Review the paths, then Start.');
  };
}
function lampHud(){
  if(!game.night)return;
  const t=game.s.tick;
  const planning=!t&&!game.orders.length&&!game.result;
  if(playing)delete game.atWhistle;
  $('#lampBox').hidden=!!game.result;
  if(game.result)return;
  const seen=game.latch,canLead=seen&&game.inPlay(2).length&&[0,1].some(i=>game.inPlay(i).length);
  const sample=entry.rehearsal;
  const v=game.sites.P;
  const ahead=t+lampAhead*30;
  const lit=engine.inLight(v,engine.wedge(ahead));
  if(lastPaint!==t){
    const canvas=$('#sweep'),c=canvas.getContext('2d');
    c.clearRect(0,0,canvas.width,canvas.height);
    // Sample three times per second. The readout above uses exact ticks.
    for(let i=0;i<108;i++){
      const sun=engine.inLight(v,engine.wedge(t+10*i));
      const w=canvas.width/108;
      c.fillStyle=sun?'#ffce72':'#314b5c';
      c.fillRect(i*w,0,w+1,canvas.height);
      if(i%18===0){c.fillStyle='#dfeada';c.fillRect(i*w,0,2,17)}
    }
    lastPaint=t;
  }
  const desc=lit?'Lit':'Dark';
  $('#sweepState').textContent=seen||lampAhead?(lampAhead?'Preview · ':'Now · ')+desc:'Gate shut';
  $('#sweepState').toggleAttribute('data-lit',lit&&(seen||lampAhead));
  $('#advanceLamp').setAttribute('aria-valuetext',lampAhead+' seconds ahead. Steps '+desc.toLowerCase()+(seen?'':'. Gate shut'));
  $('#sweepTime').textContent=lampAhead?'+'+lampAhead+'s   /   '+time(ahead/30):'36s sweep';
  $('#liveLamp').setAttribute('aria-pressed',!lampAhead);
  $('#atTwenty').setAttribute('aria-pressed',lampAhead===20);
  $('#atLater').setAttribute('aria-pressed',lampAhead===23);
  $('#gapButtons').hidden=!planning;
  $('#atTwenty').hidden=$('#atLater').hidden=!canLead;
  $('#leadPair').hidden=!planning||!canLead;
  $('#leadPair').textContent='Watch first · Pause at '+time(lampAhead||sample?.gap||20);
  $('#followPair').hidden=!game.atWhistle;
  if(lampAhead&&seen){
    $('#beam').textContent='P · +'+lampAhead+'s · '+desc;
    $('#beam').className=lit?'warning':'';
  }
  $('#crewCall').textContent=game.atWhistle?'Your mark. Send the other pairs or give your own orders.':
    game.whistle&&playing?'Watch on the road · '+Math.ceil((game.whistle-t)/30)+' seconds to your mark.':
    game.whistle?'Watch has the lead. Press Start to run up to your mark at '+time(game.whistle/30)+'.':
    lampAhead?'Only the lamp has moved. The yellow intervals show light at P. Patrols can still see you nearby.':
    planning&&canLead?(sample?'Day car sent at '+time(sample.day/30)+'. ':'')+'Watch can go straight to S. Follow with Brake and Line through P. Or take the long walk together.':
    planning?'The drain stays in shadow. The walk goes by W, T and S.':
    'Yellow is light at the gate. Slide to look ahead. The field will pause.';
}
function readLamp(){
  const body=openLedger('The sweep');
  addLine(body,'One complete pass takes 36 seconds. The strip shows the next pass at the center of the parcel gate. Yellow means the lamp is shining there. Slide to see where the beam will be. Now returns to the field.');
  addLine(body,'The lamp can bring the patrol to a sighting. The patrol also sees people nearby in the dark. The strip cannot tell you where the patrol will be.');
  if(game.latch)addLine(body,'For a timed start, choose a gap with the slider or use 20 or 23 seconds. Watch first sends the Watch pair directly to S and sets a pause. Start the clock. At the pause, send the others by P or give your own orders.');
  else addLine(body,'The gate is shut. The yellow times still show when the lamp passes the steps. Take the drain to the west.');
  addLine(body,'Drain walk sends everyone to W, T and S. You can change the route or undo each order before starting.');
  if(entry.rehearsal){
    addLine(body,'Practice copy · Bell Yard, 2:05 PM','plate');
    addLine(body,'Line went to the cabinet. '+(game.latch?'Watch wedged P. ':'The crew left the gate closed. ')+'Brake sent the six patients down at '+time(entry.rehearsal.day/30)+'. This run uses the roll that came back from those orders. It does not file a campaign report.');
  }
}

// Structures already in the yard are picked out by the lower platform's
// spill light. Blue-white bulbs at the bus count people who actually made it.
function stationLights(c){
  c.save();
  for(const [x,z] of [[-55,126],[-90,100],[-146,-98],[-117,-35],[-65,-93]]){
    const light=c.createRadialGradient(x,z,1,x,z,26);
    light.addColorStop(0,'#fff6a6a3');light.addColorStop(.6,'#ffc57745');light.addColorStop(1,'#ffd56200');
    dot(c,x,z,26,light);stroke(c,[[x+3,z+7],[x,z]],'#282821',2);
    dot(c,x,z,2,'#ffe8ab');
  }
  stroke(c,[[-81,133],[-20,133]],'#3f2c2b',11);
  stroke(c,[[-81,133],[-20,133]],'#b7966c',8);
  for(let x=-80;x<-22;x+=4)stroke(c,[[x,129],[x,137]],'#625338',.8);
  for(let i=0;i<6;i++)dot(c,-73+7*i,133,2.35,game.atStop[i]?'#f3f9cc':'#423938','#2d2421',1);
  rect(c,-66,113,44,7,'#282821');rect(c,-65,114,43,5,'#726950');
  for(let x=-65;x<-22;x+=5)rect(c,x,114,3,1,'#e4d0a8');
  c.restore();
}
function nightFare(body,people){
  const early=people.filter(p=>p.state==='Safe').sort((a,b)=>game.atStop[a.id]-game.atStop[b.id]);
  const first=early[0],last=early.at(-1);
  const line=t=>addLine(body,t,'platformProse');
  const notice=t=>addLine(body,t,'nightStamp');
  const art=document.createElement('canvas');
  art.width=1440;art.height=480;art.className='nightView';
  art.setAttribute('role','img');art.setAttribute('aria-label','District Six waits at the lower platform. '+early.length+' windows are lit.');
  printFare(art,'platform',people);
  body.append(art);
  notice('DISTRICT SIX   /   '+early.length+' PUNCHED   /   '+(people.length-early.length)+' UNUSED');
  if(people[4].state==='Safe'&&people[5].state==='Lost'){
    line('Jan has both time cards in his hand. Ada waits until he has put one of them away.');
    line('“He was with me,” he says.');
  }else if(people[5].state==='Safe'&&people[4].state==='Lost'){
    line('Petar sets the two chessmen on the ledge above the back seat. Both of them are black.');
  }else if(early.length===6){
    line('Jan is halfway back up the steps before he hears them laughing. He has counted five. He always forgets himself.');
  }else if(early.length===1){
    line('Ada goes up the steps as far as the light reaches. She comes back alone.');
  }else line('The driver asks for the time. Nobody has the heart to tell her the station clock is still four minutes fast.');
  const at=p=>time(game.atStop[p.id]/30)+' · '+early.filter(x=>game.atStop[x.id]===game.atStop[p.id]).map(x=>x.name.split(' ')[1]).join(' and ');
  notice(game.atStop[first.id]===game.atStop[last.id]?at(first):at(first)+' first   /   '+at(last)+' last');
}
