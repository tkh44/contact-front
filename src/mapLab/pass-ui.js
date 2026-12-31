let gateOrder={support:'mortar',disabled:1};
function passStart(){
  $('#passDesk').hidden=!game.passAssault;
  if(!game.passAssault)return;
  $('#lookBack').onclick=dawnPreview;
  $('#beforeGate').onclick=chooseSupport;
  $('#mainRoad').onclick=()=>plotPass('road');
  $('#bothSides').onclick=()=>plotPass('wings');
  $('#againArch').onclick=()=>{
    const body=openLedger('Return to the pass');
    addLine(body,'Restore the damage, units and orders at a crossing. This discards later orders.');
    if(game.convoyAt)button(body,time(game.convoyAt/30)+' · Gun train',()=>retryAt('train')).className='full';
    if(game.breach)button(body,time(game.breach/30)+' · Retry arch',()=>retryAt('arch')).className='full';
  };
}
function plotPass(axis){
  if(game.plot(axis)){
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent='Routes, one strike at G and smoke west of the arch. Edit the orders or press Start.';
    hud();draw();
  }
}
function passHud(){
  const {s,lodge}=game;
  const state=(sel,key)=>{
    const el=$(sel),hold=game.held(key);
    el.textContent=key+' · '+(hold?'Held':game.sites[key].contested?'Fight':'Open');
    el.dataset.ours=hold;
  };
  state('#guardArch','A');state('#guardLodge','C');
  $('#archClock progress').value=game.counter;
  $('#lodgeState').textContent='Lodge · '+Math.floor(lodge.hp)+' / '+lodge.maxHp;
  $('#lodgeState').dataset.ready=lodge.hp>=lodge.maxHp*.5;
  $('#towState').textContent=({waiting:'Gun · waiting',moving:'Gun · on road',static:'Gun · Citadel',lost:'Gun · disabled','in place':'Gun · deployed'})[game.tow];
  $('#againArch').hidden=!game.breach&&!game.convoyAt;
  $('#againArch').textContent=game.convoyAt?'Checkpoints':'Retry arch';
  $('#gatePlans').hidden=!!(s.tick||game.queued.length||playing||game.result);
  $('#beforeGate').textContent=s.tick?'Field report':'Field orders';
  $('#lookBack').textContent=game.dawn?'Orr’s correction':'View from dawn';
  if(game.dawn)$('#next').textContent='Orr’s correction';
  if(game.result==='Withdrawal'&&game.breach)$('#again').textContent='Retry arch';
}
function passBrief(body){
  if(game.tractors)serials(body,game);
  addLine(body,'5:25 PM    /    RANGER STATION\nARCH CLEAR BY FIRST LIGHT\nKEEP THE MASONRY','pumpSlip');
  addLine(body,'Vesk needs the road tonight. Tomorrow you need it in reverse. Use View from dawn to see the westbound run. A is the arch. C is the Citadel. The long roof inside C belongs to the Visitor Lodge. At 180 points or better, the drivers get a warm room. All thirty passengers are sheltered below the platform either way.');
  addLine(body,'Plot main road concentrates the Gate and Highline forces at A. Plot two flanks sends one column over Y bridge and the other down the Mynatt trail. Both plans spend a strike on the road gun and smoke at the arch. Edit them before starting or issue your own orders.');
  addLine(body,'Keep one team inside each flag for 45 seconds together. A renewed contest at either resets the clock. Use smoke to mask the crossing or strike an occupied building at the cost of tomorrow’s cover. Pull back the armor if the gate stalls. Send foot teams around by Highline.');
}
function chooseSupport(){
  const body=openLedger(game.s.tick?'Ranger station':'Orders at the pass');
  if(!game.s.tick){
    const support=choose(body,'Attachment',[['mortar','Medium mortar'],['breach','Breach team']],game.support);
    const tractors=game.tractors?null:choose(body,'Tractors disabled at Veyra',[['0','None'],['1','One'],['2','Two'],['3','Three']],String(game.disabled));
    addLine(body,'Post brings anti-armor weapons either way. With the mortar, Crane stays at the inn. With the breach kit, Crane moves up to the arch. Changing orders resets the starting deployment.');
    if(game.tractors)addLine(body,'Using the actual return from Fort Veyra. Changing attachments keeps that return.');
    else addLine(body,'Practice count. Play the estate to bring back the three serial numbers.');
    button(body,'Set field orders',()=>{
      gateOrder={support:support.value,...(game.tractors?{tractors:game.tractors,disabled:game.disabled}:{disabled:Number(tractors.value)})};
      $('#dialog').close();openMap('gate');
    }).className='full';
  }
  if(!journey.on&&!game.s.tick&&fortSlip){
    button(body,game.tractors?'Try a practice count':'Restore Veyra return',()=>{
      gateOrder={support:game.support,...(game.tractors?{disabled:game.disabled}:fortSlip)};
      $('#dialog').close();openMap('gate');chooseSupport();
    }).className='full';
  }
  addLine(body,'With every tractor running, the gun leaves the lodge on first contact. Disable one and it waits until you reach the stone bridge. Disable two and it stays at the Citadel. It cannot fire on the road. Stop the tractor before it drops the gun.');
  passBrief(body);
}
function passLabels(){
  if(game.tow!=='moving')return;
  const t=game.tractor;
  const [x,y]=point(t.x,t.z);
  if(!t.spottedByOrelia)return;
  const stop=point(-12,6);
  stroke(ctx,[[x,y],stop],'#be4128',2,[5,6]);
  label(x,y+18,t.call||'Gun train','#fff','#8e3c26',11);
}
// Pair two surveyed maps, with the same roof and wall damage. The lower
// plate is oriented in the direction of tomorrow's march.
function dawnPlate(parent,reverse){
  const c=document.createElement('canvas');
  c.className='gatePlate';c.width=960;c.height=440;
  c.setAttribute('role','img');c.setAttribute('aria-label',reverse?
    'Looking west from the Citadel across the arch toward the incoming enemy':'Looking east from town across the arch toward the lodge');
  parent.append(c);
  const p=c.getContext('2d');
  p.translate(480,220);if(reverse)p.rotate(Math.PI);
  p.drawImage(base,-480,-320,960,640);
  for(const b of game.s.buildings){
    if(tacticalEdition&&b.hp>=b.maxHp)continue;
    p.save();p.translate(b.x,b.z);p.rotate(b.rotY||0);
    rect(p,-b.width/2,-b.depth/2,b.width,b.depth,b.hp<=0?'#51412e':b.hp<b.maxHp/2?'#794038':'#9c5c40');
    if(b.hp>0)rect(p,-b.width/2,-b.depth/2,b.width,b.depth*.42,'#f2b980');
    p.restore();
  }
  for(const hole of game.s.craters)dot(p,hole.x,hole.z,hole.radius||3,'#4e3b30');
  if(reverse)rect(p,-480,-220,960,440,'#26355355');
  const dir=reverse?-1:1;
  const route=engine.land.park.roadPolylines.us441.slice(1,-1).map(v=>[v.x,v.z]);
  stroke(p,route,'#172619',10);stroke(p,route,'#f7c25e',5,[10,6]);
  for(const x of [-290,-170,-50,90,210,330]){
    const z=x>260?21:10;
    stroke(p,[[x-10*dir,z-10],[x,z],[x-10*dir,z+10]],'#fff5ce',6);
  }
  if(reverse)p.rotate(Math.PI);
  for(const [x,z,line] of [[-290,8,reverse?'West exit':'Town'],[-15,4,'Arch'],[360,-13,'Lodge']]){
    p.font='bold 26px system-ui';p.textAlign='center';
    const w=p.measureText(line).width+25;
    stroke(p,[[x*dir,z*dir],[x*dir,z*dir-43]],'#142822',3);
    rect(p,x*dir-w/2,z*dir-82,w,40,'#10241fec');
    p.fillStyle='#f4eada';p.fillText(line,x*dir,z*dir-53);
  }
}
function dawnPreview(){
  const body=openLedger(game.dawn?'Orr’s correction':'The return road');
  if(game.dawn){
    addLine(body,'5:25 PM   /   THE ROAD OPEN\n'+(game.dawn.lodge?'AID STATION OPEN':'PLATFORM LOADING')+'\n'+game.dawn.roll.filter(u=>u.alive).length+' OF 18 TRUNK TEAMS PRESENT','pumpSlip');
    addLine(body,game.dawn.lodge?'Ada turns around the flagpole. In the warm room a nurse lays thirty tickets in a row on the table.':
      game.lodge.hp?'The roof has gone. A driver walks beside the bus, guiding Ada backward onto the platform.':'Ada finds Orr sitting on the bent trolley outside. The whole platform is white with plaster.');
    addLine(body,'“Where’s the night shift?”\nThe nurse shows her the receipt.\n“These six are patients. Where’s the shift that sent them?”');
    addLine(body,'Orr reads the log. HILL CLEAR. The green ink is hers.');
    addLine(body,'“Correction from column control. I cleared Bell Yard in error. Find me a line to the top.”');
  }
  addLine(body,'07   /   EAST TO THE LODGE','plateTitle');dawnPlate(body,false);
  addLine(body,'09   /   WEST THROUGH THE ARCH','plateTitle');dawnPlate(body,true);
  const broken=game.s.buildings.filter(b=>b.hp<=0).length;
  addLine(body,'Lodge '+Math.floor(game.lodge.hp)+' of 360 · '+broken+' buildings down · '+game.s.craters.length+' shell holes. Both views show the same ground. At dawn the enemy comes from the west while your ambulances leave the lodge.');
  if(game.dawn){
    const absent=game.dawn.roll.filter(u=>!u.alive).map(u=>u.call);
    if(absent.length)addLine(body,'Absent from the column · '+absent.join(', '));
    addLine(body,'Carry this ground and the surviving teams into the dawn defense. The crew’s passenger list travels separately.');
    if(entry&&!returnRoll)button(body,'08 · Find the shift at Bell Yard',()=>{$('#dialog').close();advanceTo('dusk')}).className='full';
    if(!journey.on)button(body,'09 · Hold this ground at dawn',()=>{$('#dialog').close();openMap('right')}).className='full';
  }
}
