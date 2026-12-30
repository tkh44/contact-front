let dispatchOrder={early:1},intro=0,stops=new Set(),restoring=false;
function valleyStart(){
  intro=0;
  $('#vale').hidden=!['orchard','light','last'].includes(id);
  $('#learn').setAttribute('aria-pressed',id==='orchard');
  $('#homeward').setAttribute('aria-pressed',id==='last');
  for(const name of ['#passage','#tally','#rallies'])$(name).hidden=!game.last;
  if(!game.last)return;
  stops=new Set();
  if(!lowMotion.matches){
    intro=performance.now();
    zoom=2.03;
  }
  $('#vehicles').replaceChildren();
  $('#inbound').replaceChildren();
  $('#rallies').open=false;
  for(const c of game.cars){
    const el=document.createElement('div');
    el.textContent=c.name;
    el.append(document.createElement('span'));
    $('#vehicles').append(el);
  }
  for(let i=0;i<3;i++){
    const wrap=document.createElement('label');
    wrap.textContent=game.wings[i].name;
    const select=document.createElement('select');
    for(const v of Object.values(game.sites))select.add(new Option(v.id+' · '+v.name,v.id));
    select.onchange=()=>{game.setRally(i,select.value);hud()};
    wrap.append(select);
    $('#inbound').append(wrap);
  }
}
function pullBack(now){
  const t=Math.min(1,Math.max(0,(now-intro-360)/1270));
  zoom=1+1.03*(1-t*t*(3-2*t));
  if(t>=1)intro=0;
  draw();
}
function pauseAtSignal(){
  const stranded=game.canRescue?game.damaged.find(n=>!stops.has('repair '+n)):null;
  const signal=game.ada&&!stops.has('recall')?'recall':game.manual|| (stranded?'repair '+stranded:'');
  if(!signal||stops.has(signal)||game.result)return false;
  stops.add(signal);
  $('#feedback').textContent=signal.startsWith('repair ')?'Track hit. Send engineers or press Start to leave the crew waiting.':'Paused for your signal.';
  return true;
}
function valleyHud(){
  if(!game.last)return;
  const {early,s,ada,arrivals,manifest,inbound,inside,cars,links,phase,lane,damaged}=game;
  const planning=!s.tick&&!game.orders.length&&!playing;
  const ended=!!game.result;
  if(game.result==='Victory')$('#next').textContent='Read the ending';
  $('#manifest').textContent=ended?'Read the roll':planning?'Departure roll · '+early+' early':'Column roll';
  $('#retry').hidden=!game.linkup;
  $('#fallIn').hidden=playing||ended||!game.manual||game.phase!==3||!game.inPlay(1).length;
  const ready=game.queued.some(q=>q.userOrder&&q.x===game.sites.W.x&&q.z===game.sites.W.z&&
    q.unitIds?.some(u=>game.wings[1].ids.includes(u)));
  $('#hedge').disabled=ready;
  $('#hedge').textContent=ready?'Orchard ordered to W':'Orchard to W';
  if(game.result==='Withdrawal'&&game.busAt)$('#again').textContent='Retry from bus';
  $('#plot').hidden=!planning;
  $('#closePlan').hidden=!planning||!game.fromPass;
  $('#roads').hidden=!!ada||ended;
  $('#signals').hidden=!!ada||ended;
  $('#vehicles').hidden=!s.tick;
  $('#rallies').hidden=!inbound.length||ended;
  $('#direct').setAttribute('aria-pressed',lane==='J');
  $('#rear').setAttribute('aria-pressed',lane==='R');
  $('#signals').textContent=planning?'Plot starting orders or give your own.':
    ['W',lane].map(k=>k+' '+(links.includes(k)?'clear':'needs cover')).join(' · ');
  $('#tally').textContent=ada?'Inside · '+inside.length+' / '+manifest.length:
    'On field · '+game.blue().length+'   Due · '+(manifest.length-arrivals.length);
  $('#locate').hidden=!game.farthest||ended;
  if(game.farthest)$('#locate').textContent='Find '+game.farthest.call;
  $('#come').hidden=!ada||ended;
  $('#come').textContent=game.called?'Recall again':'Bring them in';
  $('#repair').hidden=!damaged?.length||ended;
  $('#repair').disabled=!game.canRescue;
  if(damaged?.length)$('#repair').textContent=(game.canRescue?'Send engineers · ':'Stranded · ')+damaged.join(', ');
  const stage={waiting:'Due',approach:'To fork',shelter:'At fork',rolling:'Rolling',in:'Inside'};
  for(const [i,c] of cars.entries()){
    const v=$('#vehicles').children[i];
    v.className=c.stage==='in'?'arrived':c.stage==='shelter'?'wait':'';
    v.lastChild.textContent=c.stage==='waiting'&&(i===2?game.busAt:game.linkup)?'Ready':
      c.stage==='rolling'?'Via '+c.lane:stage[c.stage];
  }
  for(const [i,el] of $$('#inbound select').entries()){
    if(el.value!==game.rally[i])el.value=game.rally[i];
    el.disabled=!inbound.some(u=>game.wings[i].ids.includes(u.id)&&game.departure.includes(u.call));
  }
}
function lastResult(){
  $('#losses').textContent=game.inside.length+' home · '+game.s.stats.oreliaCasualties+
    ' casualties · '+game.s.stats.oreliaArmorLost+(game.s.stats.oreliaArmorLost===1?' vehicle lost':' vehicles lost');
  if(game.result==='Victory')$('#result').textContent=game.inside.length===game.manifest.length?'DISTINCTION · ALL TEAMS HOME':'10  /  LAST POST';
}
function homeBriefing(body){
  for(const line of [
    game.fromPass?'Plot the screen sends Rook to the mill and the lead team to the Junction. Hold the wall keeps them with the locals instead. On the rear route the first early escort covers the orchard. Change individual orders before starting. Incoming Gate, Orchard and Road go to W, O and the chosen lane.':'Try Junction and Plot the screen. These are starting orders. Incoming Gate, Orchard and Road teams go to W, O and your chosen road. Change their destinations in Orders for arriving teams. Without a plan they muster at A.',
    game.fromPass?'Your departure roll comes from Right of Way. Missing teams leave gaps and surviving teams retain their wounds. The last guard is first back.':'Your last guard from the pass is first back. In Departure roll change the walkers or lead team before issuing orders. Early escorts start at the wall. Late escorts march from the east with the bus.',
    'The mill gives advance warning. Use the orchard and the farm track to get behind the riders. Depot overlooks the road gun. The rear road adds 286 metres but avoids the Junction. Keep troops at W even if you take the long way.',
    'The game pauses for a disabled vehicle, both dispatches and the final recall. Give the signal to resume. Drivers wait under the roof at the fork if the next road closes. Clear it or cover the other lane and switch. Once a driver leaves the fork they finish that leg.',
    'When the bus calls, you can start bringing Orchard back while Road stays out to cover the lane. Call them too early and the riders get the garden track. Wait too long and your last guard can break.',
    'After Six is through, press Bring them in. Use Find to follow the farthest team. Send engineers to any damaged tracks. Smoke can cover a crew at work. The recall stands after a panic unless you give the team a different order.',
    'In eight scripted rear-road trials, two finished with Orchard left out among the trees. Seven finished when the player sent Orchard to the wall at 02:32. Try a different time. A script can miss a chance you see.',
    'If the enemy controls the empty yard for 25 seconds before Six clears, you lose the road. Checkpoints replay your previous orders in this tab. Reloading or switching maps clears them.'
  ]){const p=document.createElement('p');p.textContent=line;body.append(p)}
}
function openLedger(title){
  playing=false;hud();
  $('#heading').textContent=title;
  const body=$('#body');body.replaceChildren();
  if(!$('#dialog').open)$('#dialog').showModal();
  $('#dialog').scrollTop=0;
  return body;
}
function addLine(where,text,cls=''){
  const p=document.createElement('p');p.className=cls;p.textContent=text;where.append(p);return p;
}
function choose(where,label,values,selected){
  const wrap=document.createElement('label');wrap.className='ticketRow';wrap.textContent=label;
  const select=document.createElement('select');
  for(const [value,title] of values)select.add(new Option(title,value));
  select.value=String(selected);wrap.append(select);where.append(wrap);return select;
}
function readDeparture(){
  const writable=!game.fromPass&&!game.s.tick&&!game.orders.length;
  const end=!!game.result;
  const body=openLedger(writable?'Last out, first back':end?'The sorting room':'Column roll');
  if(game.fromPass&&!end){
    addLine(body,'FROM THE PASS   /   '+game.lead.toUpperCase()+' FIRST','pumpSlip');
    const names=game.manifest.map(u=>u.call);
    addLine(body,game.escorts.map((n,i)=>n+' · '+(!names.includes(n)?'lost':i<game.early?'walked ahead':'with the bus')).join('   /   '));
    const absent=game.departure.filter(n=>!names.includes(n));
    if(absent.length)addLine(body,'Missing at the pass · '+absent.join(', '));
    if(!journey.on&&!game.s.tick&&!game.orders.length)button(body,'Use separate practice roll',()=>{
      dispatchOrder={early:1};$('#dialog').close();openMap('last');
    }).className='full';
  }
  if(writable){
    addLine(body,'The column backed into a timber yard to turn round. Choose the guard that came out last at the pass. It will be first on this road.');
    const guard=choose(body,'Last guard',game.departure.slice().reverse().map(n=>[n,game.manifest.find(u=>u.call===n).name]),game.lead);
    const escorts=choose(body,'Mail cut',[[0,'Both with Six'],[1,'Pine now, Saw later'],[2,'Both early']],game.early);
    const hint=addLine(body,'','plate');
    const preview=()=>{
      const n=Number(escorts.value);
      hint.textContent=(2+n)+' at the yard · '+guard.value+' leads · '+(2-n)+' with the bus';
    };
    escorts.onchange=guard.onchange=preview;preview();
    button(body,'Accept departures',()=>{
      const order=game.departure.filter(n=>n!==guard.value).concat(guard.value);
      dispatchOrder={departure:order,early:Number(escorts.value)};
      $('#dialog').close();openMap('last');
    }).className='full';
  }
  if(end){
    addLine(body,game.result==='Victory'?'Ada can see her tea on the counter. This time they wait until she puts her hand down.':'Orr lays the departure roll beside the telephone. The gate is still open.');
    addLine(body,game.message,'plate');
    if(game.result==='Victory'){
      addLine(body,'The inspector offers an elbow to each passenger as they step down. Three times the photographer asks the driver to stand in front of the bus. In the end he takes a picture of the back of her head.');
      if(returnRoll){
        const missing=returnRoll.filter(p=>p.state==='Lost');
        addLine(body,'BELL YARD · '+(6-missing.length)+' OF 6 ON DISTRICT SIX','plate');
        addLine(body,missing.length?'Orr counts the empty seats. Ada gives her the names, one at a time. '+missing.map(p=>p.name).join('. ')+'. Orr writes them in full.':'Ada empties six punched tickets into Orr’s palm. When she looks up, Petar is already asking where the next bus goes.');
      }
      const lost=game.manifest.filter(u=>!u.alive);
      if(lost.length)addLine(body,'Missing from the roll · '+lost.map(u=>u.call).join(', '));
      addLine(body,'By the time Vesk gets his guns through the arch, the road has been empty for an hour. Ada goes inside. The tea is cold.');
    }
  }
  if(journey.on&&game.result==='Victory'){
    button(body,'Close the roll · Campaign report',closeBook).className='full';
  }
  if(game.district)addLine(body,'From Harvest Plain · '+districtReport(game.district),'plate');
  if(!end&&returnRoll)addLine(body,'From Bell Yard · '+returnRoll.filter(p=>p.state==='Safe').length+' tickets punched','plate');
  if(!end)addLine(body,'Returning by trunk road · first to last','plate');
  if(!end)addLine(body,game.departure.filter(n=>game.manifest.some(u=>u.call===n)).reverse().join(' → '));
  for(let i=0;i<3;i++){
    const w=game.wings[i];
    addLine(body,w.name.toUpperCase(),'plate');
    for(const unit of w.ids){
      const u=game.manifest.find(v=>v.id===unit);
      if(!u)continue;
      const state=game.inside.includes(u)?'Home':game.inbound.includes(u)?'Due':!u.alive?'Lost':
        u.immobilized?'Stranded':u.moraleState==='Stable'?'Here':u.moraleState;
      const row=document.createElement('div');row.className='ticketRow';
      const tag=document.createElement('span');tag.textContent=state;
      row.textContent=u.name;row.append(tag);body.append(row);
    }
  }
}
async function retryAt(key){
  if(restoring)return;
  restoring=true;
  const dialog=$('#dialog'),body=openLedger('Returning to the column');
  const progress=addLine(body,'Replaying your orders…');
  const current=game;
  try{
    const fresh=await current.retry(key,async f=>{
      if(!dialog.open||current!==game)throw Error('Cancelled');
      progress.textContent='Replaying your orders · '+Math.floor(f*100)+'%';
      await new Promise(requestAnimationFrame);
    });
    if(!dialog.open||game!==current)return;
    game=fresh;
    selection=0;team=null;mode='MOVE';append=false;mark=null;ghost.clear();effects=[];
    debt=0;shown='';stops=new Set(key==='clear'?['leave']:key==='bus'?['Send both ambulances']:[]);
    $('#debrief').hidden=true;
    $('#feedback').textContent='Checkpoint restored. Orders paused.';
    zoom=1;cx=0;cz=0;
    if(game.plain)harvestReady();
    if(game.estate){practice=!!game.opening&&!game.recall;hoofIntro=0}
    if(game.light){morningStart();selection=key==='window'?2:0}
    dialog.close();hud();draw();
  }catch(e){
    progress.textContent='Could not restore. Your previous battle is still open.';
  }finally{restoring=false}
}
function bindVale(){
  $('#learn').onclick=()=>{if(id!=='orchard')switchMap('orchard')};
  $('#homeward').onclick=()=>{if(id!=='last')switchMap('last')};
  $('#manifest').onclick=readDeparture;
  $('#hedge').onclick=()=>{
    if(!game.last||game.phase!==3||!game.manual)return;
    selectWing(1);order(game.sites.W.x,game.sites.W.z,false);
    $('#feedback').textContent='Pullback plotted. Wave Six through or edit the order first.';
  };
  $('#retry').onclick=()=>{
    const body=openLedger('Retry from the road');
    addLine(body,'Choose a point to replay up to. Later orders will be discarded. Closing this window cancels the replay.');
    for(const [k,t,title] of [['bus',game.busAt,'District Six'],['link',game.linkup,'Column linkup']]){
      if(t)button(body,time(t/30)+' · '+title,()=>retryAt(k)).className='full';
    }
  };
  for(const [el,k] of [['#direct','J'],['#rear','R']])$(el).onclick=()=>{
    if(!game.route(k))return;
    $('#feedback').textContent=game.orders.length?'Traffic changed. Your screen keeps its current orders.':'Cover W and '+k+'.';
    hud();draw();
  };
  for(const [button,close] of [['#plot',false],['#closePlan',true]])$(button).onclick=()=>{
    if(!game.plan(game.lane,close))return;
    intro=0;zoom=1;cx=0;cz=0;
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent=close?'Hold W. '+(game.lane==='R'&&game.early?'First escort to O. ':'')+'Road will cover '+game.lane+'. Edit orders or press Start.':'Gate to W, Orchard to O, Road to '+game.lane+'. Edit orders or press Start.';
    hud();draw();
  };
  $('#repair').onclick=()=>{if(game.rescue()){game.canRescue=false;playing=true;debt=0;hud();draw()}};
  $('#come').onclick=()=>{if(game.comeHome()){playing=true;debt=0;hud();draw()}};
  $('#locate').onclick=()=>{
    const u=game.farthest;
    if(!u)return;
    playing=false;zoom=2.6;cx=u.x;cz=u.z;
    const wing=game.wings.findIndex(w=>w.ids.includes(u.id));
    if(game.inPlay(wing).includes(u))selectWing(wing,u.id);
    $('#feedback').textContent=u.name+' · '+(u.immobilized?'Stranded':u.moraleState);hud();draw();
  };
  document.addEventListener('pointerdown',()=>{intro=0},true);
}
function trafficOverlay(){
  if(game.ada)return;
  const {lines}=engine;
  for(const k of ['J','R','approach']){
    const focus=k==='approach'||k===game.lane;
    stroke(ctx,lines[k],focus?'#243732ce':'#211f1677',focus?9:6);
    stroke(ctx,lines[k],focus?'#f8ca67':'#dbd9b8ab',focus?3.8:2.6,focus?[10,4]:[4,6]);
  }
  rect(ctx,96,-22,44,13,'#312f22aa');rect(ctx,94,-25,44,13,'#917755');
  for(let x=96;x<=135;x+=5)rect(ctx,x,-25,1,13,'#c4ab7d');
  for(const [x,z] of [[174,206],[192,206],[210,206],[-214,10],[-212,36]]){
    rect(ctx,x,z,9,6,'#8a6a37');rect(ctx,x+1,z-1,7,5,'#e3b45a');
  }
}
function trafficLabels(){
  if(game.ada){
    const v=game.farthest;
    if(v&&!game.result){
      const [x,y]=point(v.x,v.z);
      dot(ctx,x,y,13,'#fbe4a122','#ffec84',2);
      label(x,y-23,v.call,'#fff2b3','#624829',11);
    }
    return;
  }
  for(const [i,c] of game.cars.entries()){
    if(c.stage==='in'||(i===2&&!game.busAt))continue;
    const [x,y]=point(c.x,c.z);
    const bus=i===2;
    ctx.save();ctx.translate(x,y);ctx.rotate(c.heading);
    const r=Math.min(1.3,Math.max(.58,scale));
    ctx.scale(r,r);
    rect(ctx,-11,-6,22,12,'#17231a');
    rect(ctx,-9,-5,18,10,bus?'#ce5637':'#fff1cb');
    if(bus)for(let n=-7;n<4;n+=3)rect(ctx,n,-4,2,8,'#5a3427');
    else{
      rect(ctx,-4,-1,7,2,'#b33223');rect(ctx,-1.5,-3.5,2,7,'#b33223');
    }
    rect(ctx,5,-4,3,8,'#283c38');
    ctx.restore();
    if(c.stage==='shelter')label(x,y+16,'Waiting','#ffe994','#6e2b12',11);
  }
}
