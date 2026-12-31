// The pass and the passenger list are independent records. A visit to
// Bell Yard between the two mountain battles must not erase the ground.
let dawnRecord=null;
function dawnStart(){
  $('#onPass').hidden=!(game.passAssault||game.right);
  $('#ascent').setAttribute('aria-pressed',id==='gate');
  $('#reverse').setAttribute('aria-pressed',id==='right');
  $('#ascent').onclick=()=>{if(!game.passAssault)switchMap('gate')};
  $('#reverse').onclick=()=>{if(!game.right)switchMap('right')};
  $('#exitDesk').hidden=!game.right;
  document.body.toggleAttribute('data-dawn',!!game.right);
  if(!game.right)return;
  stops=new Set();
  $('#chalk').onclick=()=>game.confirmed?finishRoll():escortRoll();
  $('#feedback').textContent='Choose two foot teams before you set the line.';
  $('#plates').replaceChildren();
  for(const car of game.cars){
    const box=document.createElement('div');box.textContent=car.name;
    box.append(document.createElement('small'));$('#plates').append(box);
  }
  $('#reserveOrder').onclick=()=>{
    for(const [i,k] of [[2,'A'],[3,'T']]){
      const v=game.sites[k];game.command(game.inPlay(i).map(u=>u.id),v.x,v.z);
    }
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent='Bridge reinforces A. Town goes to T. Change orders or press Start.';
    hud();draw();
  };
  $('#tailboard').onclick=lastLorry;
  $('#fold').onclick=()=>{if(game.comeHome()){playing=true;debt=0;hud();draw()}};
  $('#tools').onclick=()=>{if(game.rescue()){playing=true;debt=0;hud();draw()}};
  $('#findGuard').onclick=()=>$('#locate').click();
  $('#backAt').onclick=()=>{
    const body=openLedger('Return to the pass');
    addLine(body,'Rebuild the column as it was when the driver called in. Orders after that call will be discarded.');
    for(const [k,t,title] of [['clear',game.clearAt,'Six clear'],['ward',game.ward,'Both ward plates']]){
      if(t)button(body,time(t/30)+' · '+title,()=>retryAt(k)).className='full';
    }
  };
}
function dawnHud(){
  const {s,confirmed,clearAt,lodge,result,guard}=game;
  $('#ground').textContent=(game.fromGate?'From 07':'Practice')+' · '+(lodge.hp>=180?'Warm room':'Platform')+
    ' · '+s.craters.length+' shell holes';
  if(!confirmed)$('#go').textContent='Escorts';
  $('#reserveOrder').hidden=!confirmed||!!s.tick||!!game.orders.length||playing;
  $('#chalk').textContent=game.transfer?'Departure roll':confirmed?'Column roll':'Choose escorts';
  $('#chalk').className=confirmed?'':'pick';
  $('#tailboard').hidden=!clearAt||!!result;
  $('#tailboard').textContent=guard?guard.call+' · L':'Last lorry';
  $('#tailboard').disabled=!!guard;
  $('#fold').hidden=!clearAt||!!result;
  $('#findGuard').hidden=!game.farthest||!!result;
  $('#tools').hidden=!game.canRescue||!!result;
  $('#backAt').hidden=!game.ward;
  if(game.transfer)$('#next').textContent='Departure roll';
  if(result==='Withdrawal'&&game.ward)$('#again').textContent='Retry crossing';
  for(const [i,c] of game.cars.entries()){
    const el=$('#plates').children[i];el.dataset.at=c.stage;
    el.firstElementChild.textContent=({waiting:'Lodge',road:'On road',shelter:'Waiting',crossing:'At arch',cut:'Mail cut',in:'Clear'})[c.stage];
  }
}
function pauseDawn(){
  const tag=game.manual||(game.clearAt&&!stops.has('leave')?'leave':game.canRescue?'track '+game.damaged.map(u=>u.id).join('-'):'');
  if(!tag||stops.has(tag)||game.result)return false;
  stops.add(tag);
  $('#feedback').textContent=tag==='leave'?'Pick the guard for the last lorry or call everyone to X.':
    tag.startsWith('track')?'A crew needs help. Send engineers to free the vehicle.':'Paused for the road signal.';
  return true;
}
function rightBrief(body){
  addLine(body,'5:20 AM   /   THE BICYCLE REPORT\nA rider has used the west toll telephone. He is already ahead of us.','pumpSlip');
  addLine(body,'The board faces west. The lodge is on the left. Traffic moves right through A and turns at the white stripe T. Only district vehicles and the foot escorts can use the mail cut. The trunk road continues toward X.');
  addLine(body,'Choose two escorts and send either or both ahead. Those who stay fight until the ward vehicles clear and can be lost. Then release the late escort before signalling the bus. Drivers wait at the shelter if the road is contested. A 25-second enemy hold at the arch cuts the road.');
  addLine(body,'Plot defense moves Bridge to A and Town to T. Watch the grade from H. The second column moves when the first ambulance crosses T. The district passengers are protected between stops.');
  addLine(body,'Once Six clears, give up the arch. A foot team can take the last lorry at L. Pick the team before the general recall. Everyone else must make the trunk exit. Use Find for a straggler. An individual order cancels that team’s recall.');
}
function escortRoll(){
  const body=openLedger('Which two go to Orchard?');
  addLine(body,'5:20 AM   /   WEST TOLL TELEPHONE\nThe cyclists are ahead of us.','pumpSlip');
  addLine(body,'Early escorts take the mail cut to Orchard. Late escorts fight until both ambulances pass. Everyone else takes the trunk road.');
  if(!game.possible){
    addLine(body,'No guard would remain on the trunk road. Return to 07 or use the practice defense.');
    if(journey.on){
      button(body,'Return to the campaign map',()=>{$('#dialog').close();showAtlas(6)}).className='full';
      return;
    }
    button(body,'Practice defense',()=>{dawnRecord=null;$('#dialog').close();openMap('right')}).className='full';
    return;
  }
  const choices=game.foot.map(u=>[u.call,u.call+' · '+game.section(u)+' · '+u.aliveCount]);
  const rows=['Pine','Saw'].map((name,i)=>{
    const team=choose(body,'Team '+(i+1),choices,name);
    const when=choose(body,'Leaves',[['now','Walk ahead'],['late','Stay late']],i===0?'now':'late');
    return {team,when};
  });
  const report=addLine(body,'','pumpSlip');
  const confirm=button(body,'Accept departures',()=>{
    const picks=rows.map(r=>r.team.value);
    const early=rows.filter(r=>r.when.value==='now').map(r=>r.team.value);
    if(!game.confirm(picks,early))return;
    $('#dialog').close();$('#feedback').textContent='Cover A and T. Plot defense or position the teams yourself.';
    hud();draw();
  });
  confirm.className='full';
  function gaps(){
    const picks=rows.map(r=>r.team.value);
    confirm.disabled=picks[0]===picks[1];
    if(confirm.disabled){report.textContent='Choose two different foot teams.';return}
    const early=rows.filter(r=>r.when.value==='now').map(r=>r.team.value);
    const affected=game.wings.filter(w=>w.friendly&&game.roster.some(u=>picks.includes(u.call)&&game.section(u)===w.name));
    report.textContent=affected.map(w=>{
      const men=game.roster.filter(u=>game.section(u)===w.name);
      return w.name+' · '+men.length+' → '+men.filter(u=>!early.includes(u.call)).length+' now → '+men.filter(u=>!picks.includes(u.call)).length+' for Six';
    }).join('\n')+'\n'+(2+early.length)+' at the post office · '+(game.roster.length-2)+' on the trunk road';
  }
  rows.forEach(r=>{r.team.onchange=r.when.onchange=gaps});gaps();
  if(game.fromGate)addLine(body,'The actual lodge, craters and surviving teams from 07 are on this field. The night shift has reissued ammunition.');
}
function lastLorry(){
  const body=openLedger('The last lorry');
  addLine(body,'“One foot guard. He says he’ll wait.” The lorry leaves L after every other living team reaches X. The last guard out will be first on the road back to Orchard.');
  const foot=game.blue().filter(u=>!u.isVehicle&&!['Panicked','Pinned','Cowering'].includes(u.moraleState));
  foot.sort((a,b)=>Number(b.call==='Heath')-Number(a.call==='Heath'));
  if(!foot.length){addLine(body,'No foot team is ready to board. You can still recall everyone to X.');return}
  const pick=choose(body,'Last guard',foot.map(u=>[u.call,u.call+' · '+game.section(u)]),foot[0].call);
  const warn=addLine(body,'');
  button(body,'Take the tailboard',()=>{
    if(!game.load(pick.value)){warn.textContent='That team is helping a vehicle. Choose another.';return}
    $('#dialog').close();ghost=engine.projectRoutes(game.s,game.queued);hud();draw();
  }).className='full';
}
function finishRoll(){
  const body=openLedger(game.transfer?'Last out, first back':'The departure board');
  if(game.transfer){
    const sheet=game.transfer;
    addLine(body,(game.distinction?'BOTH EARLY   /   GUARD INTACT\n':'')+'LAST OUT   /   '+sheet.lead.toUpperCase()+
      '\n'+game.out.length+' TRUNK   /   '+game.sent.length+' ESCORT','pumpSlip');
    addLine(body,'At Siversk the column backs into a timber yard to turn around. '+sheet.lead+' takes the lead.');
    button(body,'10 · Take this column to Orchard',()=>{
      dispatchOrder=structuredClone(sheet);$('#dialog').close();advanceTo('last');
    }).className='full';
    if(sheet.absent.length)addLine(body,'Missing from the two battles · '+sheet.absent.join(', '));
  }
  addLine(body,'MAIL CUT   /   '+game.escorts.map(n=>n+' · '+(game.missing.includes(n)?'lost':game.early.includes(n)?'early':game.sent.some(u=>u.call===n)?'with Six':'holding')).join('   /   '),'plateTitle');
  for(const p of game.plates)addLine(body,time(p.tick/30)+'   '+p.name+' clear','plateTitle');
  if(game.out.length)addLine(body,'Trunk road, first out to last · '+game.out.map(u=>u.call).join(' → '));
  if(game.fromGate)addLine(body,'From yesterday · '+game.removed+' fewer troops in the second wave. Both armored groups still arrive.');
  if(!game.transfer)rightBrief(body);
}
function dawnRoads(){
  rect(ctx,-480,-320,960,640,'#192f4330');
  for(const [route,ink] of [[engine.mailPath,'#ffe081'],[engine.trunkPath,'#8cdef9']]){
    stroke(ctx,route,'#30362ad6',9);stroke(ctx,route,ink,4,[8,5]);
  }
  rect(ctx,-361,-5,6,32,'#fff5da');
  rect(ctx,63,14,28,11,'#7b5033');rect(ctx,64,15,27,4,'#c18f63');
  for(const [x,z] of [[86,8],[-132,8],[-308,12],[-365,103]]){
    ctx.save();ctx.translate(x,z);if(x===-365)ctx.rotate(-Math.PI/2);
    stroke(ctx,[[8,-7],[0,0],[8,7]],'#fff5cc',3);ctx.restore();
  }
}
function dawnTraffic(){
  const vehicles=game.clearAt?[game.lorry]:game.cars;
  for(const v of vehicles){
    if(v.stage==='in')continue;
    const [x,y]=point(v.x,v.z),size=Math.max(1,scale*.85),bus=v.name==='District Six',truck=v.name==='Tailboard';
    ctx.save();ctx.translate(x,y);ctx.rotate(v.heading+Math.PI);ctx.scale(size,size);
    rect(ctx,-9,-5,18,10,'#142820');rect(ctx,-8,-4,16,8,bus?'#eeb55c':truck?'#98b4ac':'#fff1d5');
    rect(ctx,4,-3,2,6,'#223737');
    if(bus||truck)rect(ctx,-7,-3,9,6,truck?'#495c55':'#92462f');
    else{rect(ctx,-6,-1,6,2,'#b43f32');rect(ctx,-4,-3,2,6,'#b43f32')}
    ctx.restore();
  }
  const left=Math.min(...game.cars.map(c=>c.x));
  if(game.clearAt)label(...point(-275,-60),'Trunk →','#c9f0ff','#10384d',11);
  else if(left>100)label(...point(335,185),'West →','#fff5c9','#42301c',11);
}
