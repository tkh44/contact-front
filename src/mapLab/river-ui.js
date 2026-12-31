let riverOrder=null,fuelSlip=null;
const manifestName={armor:'Second carrier',lamp:'Scouts and generator',foot:'One load'};
function rememberFuel(){
  if(!game.fuel||game.result!=='Victory'||!game.allocation)return;
  fuelSlip=structuredClone({allocation:game.allocation,receipts:game.receipts});
  riverOrder=fuelSlip;
}
function riverStart(){
  document.body.toggleAttribute('data-river',!!game.river);
  $('#switchboard').hidden=!game.river;
  if(!game.river)return;
  $('#allocation').onclick=riverOrders;
  for(const [id,plan] of [['#rush','crossing'],['#square','flats']]){
    $(id).onclick=()=>{
      if(!game.plot(plan))return;
      ghost=engine.projectRoutes(game.s,game.queued);
      $('#feedback').textContent=plan==='crossing'?'Guard the crossing. The other wings take the Flats. Edit orders or press Start.':
        game.carrier?'Rail through the trestle. Center and East swing round the pontoon.':'Rail waits at the farm. Center and East cross the Steel Span.';
      hud();draw();
    };
  }
  $('#spanWire').onclick=()=>{const v=game.sites[game.required];order(v.x,v.z)};
  $('#flatWire').onclick=()=>{const v=game.sites.F;order(v.x,v.z)};
  $('#interrupt').onclick=()=>{
    const body=openLedger('First call');
    addLine(body,'Go back to the first report from the square or the crossing. All later orders will be discarded.');
    button(body,time(game.call/30)+' · Retry first call',()=>retryAt('market')).className='full';
  };
  $('#decide').onclick=()=>{
    const k=game.held(game.required)?'F':game.required;
    if(!game.held(k)){
      const wing=k==='F'?2:game.carrier?1:0;
      if(!game.inPlay(wing).length)return;
      selectWing(wing);const v=game.sites[k];order(v.x,v.z,false);
      if(!playing)$('#feedback').textContent=game.wings[wing].name+' to '+v.name+'. Review orders and press Start.';
    }
  };
}
function riverHud(){
  const {s,required,first,sites,call,turn,result}=game;
  const planning=!s.tick&&!game.orders.length&&!playing;
  $('#allocation').textContent=game.receipts?'Orders from 02':'Field orders';
  $('#interrupt').hidden=!call;
  $('#approaches').hidden=!planning;
  const need=game.held(required)?'F':required;
  const wing=need==='F'?2:game.carrier?1:0;
  $('#decide').hidden=!first||!!result||!game.inPlay(wing).length||playing;
  $('#decide').textContent=game.wings[wing].name+' → '+need;
  for(const [el,k] of [['#spanWire',required],['#flatWire','F']]){
    const v=sites[k],b=$(el),open=game.held(k);
    const text=open?'Connected':v.contested?'Contested':v.enemyPresent&&v.owner==='orelia'?'Cut':v.capture>0?'Taking · '+Math.min(100,Math.round(v.capture/65*100))+'%':'Open circuit';
    if(b.dataset.text!==text||b.dataset.site!==k){
      b.replaceChildren(k+'  '+(k==='F'?'Town Square':v.name));
      const tag=document.createElement('small');tag.textContent=text;b.append(tag);
      b.dataset.text=text;b.dataset.site=k;
    }
    b.disabled=!!result;b.dataset.wire=open?'lit':v.contested?'cut':'off';
  }
  $('#splice').className=game.held(required)&&game.held('F')?'lit':'';
  $('#marketReport').textContent=result==='Victory'?'Sava has the line · Bell Yard on the wire':!call?manifestName[game.allocation]+' · Three teams at the market':
    !game.reserveCount?'Market reserve out of action':(turn?'Dust at the bakery':'Reserve ordered out')+' · '+sites[first].name;
  if(result==='Victory')$('#next').textContent='Listen to Exchange';
}
function firstCall(){
  const wing=game.first==='F'?(game.carrier?1:0):2;
  if(game.inPlay(wing).length)selectWing(wing);
  $('#feedback').textContent=game.first==='F'?'Send a wing back to the crossing or intercept at B. Press Start to resume.':'The reserve has orders. Keep a guard or intercept at B. Press Start to resume.';
}
function riverBrief(body){
  const {required,sites,allocation}=game;
  addLine(body,'12:40 PM   /   '+manifestName[allocation].toUpperCase()+'\n'+sites[required].name+' → Town Square Flats','pumpSlip');
  addLine(body,'The order is for two places. You may take either first. The moment both places are yours and clear, Sava can reconnect the wire. Your flag stays up when you leave. One enemy on the site can cut the line. Watch for troops in trenches and houses overlooking it.');
  addLine(body,'S is the Steel Span. T marks the shallow strip beside the broken trestle. Tanks and carriers take a bridge. P is the eastern pontoon. It can get armor behind the north ramp. Only your assigned crossing counts.');
  addLine(body,'The market has three reserve teams. When the first call comes in, the game pauses. Watch for dust at Bakery Row. Intercept there, screen the first site or keep the enemy busy long enough to take the other one. Tap either wire to order the selected unit there.');
  addLine(body,'Crossing first leaves a wing behind to guard the line. Flats first '+(game.carrier?'sends your western wing through the rail houses and wheels the other two across the pontoon. Bring Center back to S from behind.':'puts Rail at Birch Lane Farm. Send it to T when the Flats call in.')+' The farm is optional.');
}
function riverOrders(){
  const body=openLedger('The white stripe');
  shopPrint(body);
  if(game.receipts)addLine(body,'SIGNED AT SAINT ANNE\n'+game.receipts.map(r=>'Truck '+r.n+'  /  '+r.route+'  /  '+time(r.tick/30)).join('\n'),'pumpSlip');
  if(journey.on||game.s.tick||game.orders.length||game.result){riverBrief(body);return}
  addLine(body,'Pick a practice crossing. Your signed order stays in this tab.');
  const change=option=>{$('#dialog').close();riverOrder=option;openMap('siversk')};
  if(fuelSlip&&!game.receipts)button(body,'Use Saint Anne order',()=>change(fuelSlip)).className='full';
  for(const [allocation,name] of Object.entries(manifestName)){
    const b=button(body,(allocation==='armor'?'Steel Span':'Rail Trestle')+' · '+name,()=>change({allocation}));
    b.className='full';b.disabled=game.allocation===allocation;
  }
  riverBrief(body);
}
function exchange(){
  ringOnce();
  const body=openLedger('Leave it up');
  const block=game.s.buildings.find(b=>b.id==='bldg_apt_sq_west');
  const name=game.sites[game.required].name;
  addLine(body,'SIVERSK   /   EXCHANGE\n'+name+' and Town Square Flats clear\n'+(game.farm?'Birch Lane stockpile secured':'Birch Lane bypassed'),'pumpSlip');
  addLine(body,block?.hp>0?'In the window a headless bride leans forward into the street. There is a soldier behind her with a screwdriver in his teeth.':'The shop has come down. Corporal Sava is on the hand line in the cellar.');
  addLine(body,game.first==='F'?'“Shall I take the board down?”\nThe '+name+' comes through.\n“Leave it up,” Orr says.':'“We can see your side of the river. Can you see the shop?”\nSava twists the wires together.');
  addLine(body,'“Fourteen hundred hours,” says a woman. “You may have noticed.”\n“Exchange here. What have you got up there?”');
  addLine(body,'“One car at the top. Six from the ward still to come down. Drive motor’s done. If we let this one go by hand it stays down.”');
  addLine(body,'There is a bell, quite close to her mouth.\n“Can you hear that?”','pumpSlip');
  addLine(body,game.carrier?'Ada puts District Six in the service column for the Steel Span.':'The old trestle will take boots. Ada waits for vehicle clearance at the pontoon.');
  addLine(body,game.lamp?'The spare load has reached the generator. Four windows light up below the hand lamp.':'The receiving shelter has a hand lamp. The rest of the oil went to the road.');
  button(body,'05 · Answer Bell Yard',()=>{$('#dialog').close();journey.on?advanceTo('shift'):switchMap('shift')}).className='full';
}
// A service order can light the receiving shelter. The winding gear
// remains broken. The night patrol and its beam have separate power.
let exchangeSlip=null;
function shelterStatus(){
  if(!game.visit)return;
  if(!game.night)game.shelter=exchangeSlip?.lamp;
  else game.shelter=entry?.shelter;
}
function shelterLights(c){
  if(game.shelter===undefined)return;
  c.save();
  rect(c,-37,99,30,16,'#322e28');rect(c,-39,96,34,6,'#754537');
  for(let j=0;j<4;j++){
    const x=-34+j*7;
    rect(c,x,103,5,8,game.shelter?'#ffe4a0':'#262f30');
  }
  const x=game.shelter?-22:-40,r=game.shelter?28:10;
  const light=c.createRadialGradient(x,107,0,x,107,r);
  light.addColorStop(0,'#ffc96ec9');light.addColorStop(1,'#e69d3100');
  dot(c,x,107,r,light);dot(c,-40,107,1.6,'#ffeeae');
  c.restore();
}

// A single switchboard bell when the player lifts the receiver. A silent
// browser still gets the full exchange in print.
function ringOnce(){
  if(!window.AudioContext||game.bell||game.result!=='Victory'||!game.river)return;
  game.bell=true;
  try{
    const audio=new AudioContext(),t=audio.currentTime;
    for(const [f,peak,d] of [[926,.064,1.16],[1379,.025,.82],[2449,.014,.55],[3893,.006,.18]]){
      const tone=audio.createOscillator(),level=audio.createGain();
      tone.frequency.value=f;level.gain.setValueAtTime(.0001,t);
      level.gain.exponentialRampToValueAtTime(peak,t+.004);
      level.gain.exponentialRampToValueAtTime(.0001,t+d);
      tone.connect(level);level.connect(audio.destination);tone.start(t);tone.stop(t+d+.01);
    }
    setTimeout(()=>audio.close().catch(()=>{}),1600);
  }catch{}
}
