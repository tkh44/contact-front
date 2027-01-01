const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const fields={
  siversk:['04','Across the River','Three wings · Siversk','Restore the line to Town Square Flats. Both the assigned crossing and the Flats must be yours and clear of the enemy at the same time.'],
  right:['09','Right of Way','A fighting departure','Pick two foot teams to take the mail cut to Orchard. Hold the arch and the white stripe until both ambulances and District Six pass the town bridge. Withdraw the remaining teams west on the trunk road.'],
  gate:['07','Break the Line','Twenty teams · Five commands','Guard the arch and the Citadel at the same time for 45 seconds without enemy troops in either circle. Keep the Visitor Lodge at half strength or better if you can. The return passes through the ground you damage.'],
  anne:['02','The Fuel Run','Five teams · Three tankers','Two loads buy a choice at the river. If only one can get through, the valley gets its fuel and you cross on foot.'],
  light:['01','First Light','One section to six teams','Your convoy is stuck at the red gate. Send the rifle squad across the road to give the driver a clear signal. More units arrive as you open the route.'],
  last:['10','Last Post','Three columns · 24 teams','You are back at the hedge. District Six and two ambulances are coming down the east road. Choose a route and plot a screen. You need eyes at the low wall and a guard on the road when you wave them through. Once Six clears, call every living team back to the post yard.'],
  orchard:['01','First Light','One section to six teams','The bus driver needs a clear view past the hedge. Move the rifles to the low wall to bring up your machine gun. Reach the window, scout the blind bend and signal the survey wagon through. Hold the Junction for twenty clear seconds.'],
  plain:['03','Open Country','Three wings · Twelve teams','Control two of the three assembly areas at once. A team inside an uncontested circle holds it. The reserve moves to the first site you enter. Send tanks around the racecourse, ride the central highway or approach through the western trees.'],
  shift:['05','Two Bells · Day shift','Six reservists · Three pairs','The car carries six patients. You are the six workers staying behind. Send a pair to L. One operator at H can then release the brake. Wedge P open first if you want to use the parcel steps at night. Press Send car to commit the shift. The car cannot come back.'],
  dusk:['08','The Walking Shift','Return to Bell Yard','Ada is at the lower stop. Bring every surviving worker to S. Follow the drain from W to T to avoid the light. If the gate is open you can go straight down via P. Time the crossing or draw the patrol uphill. A lit team gives away a position. The lamp does no damage.'],
  yard:['05','Two Bells','Six reservists · Three pairs','Send one pair to the line box. Keep a pair at the brake house. To unlock the shortcut, reach the parcel steps before sending the car. A patrol enters after dispatch. Without the shortcut, reach the west switchback. Get every surviving pair to the lower stop.'],
  estate:['06','The Wheel · Estate','Four formations · Fourteen teams','Vesk has a gun position on the north road. Lose him under the west arcade or stand and fight. His escort will leave the court if you capture the switchboard. Hold the arsenal for 15 clear seconds to trigger the recall. Then hold A, B and D together. Sixty seconds of enemy control at the stables cuts off your column.'],
  veyra:['06','The Wheel','Four formations · Fourteen teams','Keep troops inside the stables, north court and arsenal with no enemy in those circles. Your enemy can take the stables in 25 uncontested seconds. The perimeter and center are blocked. Pull Line down to the stables. Take Armor through the gardens to the arsenal. Leave a guard there while you swing west to retake the court.']
};
const field=$('#field'), ctx=field.getContext('2d');
let size=0,append=false,practice=false;
let openFrame=true;
let id,engine,game,base,playing=false,rate=1,selection,mode,zoom=1,cx=0,cz=0,scale=1,width=0,height=0;
let truckMarkers=[],siteLabels=[],ghost=new Map(),effects=[],mark=null,press=null,debt=0,shown='',lastTick=0,team=null;
const time=t=>[Math.floor(t/60),Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
function openMap(key,count=key===id?size:0,road=false){
  leaveShow();clearFront();press=null;
  document.body.removeAttribute('data-map-only');
  $('#orderPanel').setAttribute('aria-expanded','true');
  if(key==='dusk'&&!entry)key='shift';
  if(key==='shift')entry=null;
  if(key==='shift'||key==='dusk')returnRoll=null;
  departure=null;
  id=key;engine=loadField(key);base=tacticalEdition?(plateFrames[key]?platePhoto(key):null):survey(engine);
  const fort=key==='estate'||key==='veyra';
  const large=key==='plain'||fort;
  $('#fort').hidden=!fort;
  $('#sector').hidden=key!=='estate';
  $('#compact').setAttribute('aria-pressed',key==='veyra');
  $('#estate').setAttribute('aria-pressed',key==='estate');
  size=large&&engine.sizes.includes(count)?count:0;append=false;
  $('#walkGround').hidden=key!=='plain'&&key!=='estate';
  $('#strength').hidden=!large;
  $('#size').value=String(size);
  $('#size').options[0].textContent=fort?'14 vs 13':'12 vs 12';
  game=engine.battle(2026,size,key==='light'?{through:road}:key==='plain'?{longPlain:road}:id==='siversk'?riverOrder:id==='right'?dawnRecord:id==='gate'?gateOrder:id==='last'?{...dispatchOrder,district:districtRoll}:entry);
  practice=false;playing=false;debt=0;effects=[];ghost.clear();mark=null;rate=1;mode='MOVE';selection=0;team=null;shown='';
  zoom=1;cx=0;cz=0;openFrame=true;
  $('#feedback').textContent='Choose an order. Press Start when ready.';
  $('#individual').open=false;
  $('#mission').textContent='MISSION '+fields[id][0]+'   /   '+fields[id][1].toUpperCase();
  $('#title').textContent=engine.mapName;
  for(const b of $$('nav button'))b.setAttribute('aria-pressed',b.dataset.id===(isStation(id)?'yard':id==='estate'?'veyra':id==='right'?'gate':(id==='last'||id==='light')?'orchard':id));
  $('#key span:last-child').textContent=game.align?'Right-drag a front':'Drag to pan';
  routeHeader();
  if(tacticalEdition){
    const brief=$('#firstBrief');
    brief.replaceChildren();
    if(game.light){
      const title=document.createElement('small');
      title.textContent='Crossing plan';
      const text=document.createElement('p');
      text.textContent='The bus is at the red gate. The mill overlooks its route past the apple tree.';
      brief.append(title,text,planCard('light',legDossier('light').plans).card);
    }
  }
  $('#debrief').hidden=true;valleyStart();morningStart();parishStart();passStart();dawnStart();riverStart();shelterStatus();plainStart();wheelStart();lampStart();hud();deskReset();draw();
}
const picked=()=>game.inPlay(selection).filter(u=>!team||u.id===team);
function selectWing(i,unit=null){
  selection=i;team=unit;mode='MOVE';append=false;shown='';
  $('#feedback').textContent=(unit?picked()[0]?.name:roleName(game.wings[i].name))+' selected. Pick a destination.';hud();draw();
}
function order(x,z,extend=append,groupIds=null){
  if(game.right&&!game.confirmed){escortRoll();return}
  if(game.result)return;
  if(game.plain&&deploying){stageWing(x,z);return}
  if(game.river&&x===game.sites.T.x&&z===game.sites.T.z&&['MOVE','ATTACK_MOVE'].includes(mode)&&picked().some(u=>u.isVehicle)){
    $('#feedback').textContent='The trestle is broken. Select foot teams or use a bridge for the vehicles.';return;
  }
  const units=picked(),moving=['MOVE','ATTACK_MOVE'].includes(mode);
  const ok=game.command(groupIds??units.map(u=>u.id),x,z,mode,extend);
  const label=groupIds?groupIds.length+(groupIds.length===1?' team':' teams'):roleName(game.wings[selection].name);
  $('#feedback').textContent=ok?label+' · '+({MOVE:'Move',ATTACK_MOVE:'Advance',FIRE:'Fire',SMOKE:'Smoke',BOMB:'Air strike',STOP:'Halt'})[mode]+(playing?'':' queued. Press Start.'):
    mode==='BOMB'?'Strike unavailable.':mode==='SMOKE'?'Smoke unavailable.':'Blocked. Choose open ground nearby.';
  if(ok){
    if(extend&&['MOVE','ATTACK_MOVE'].includes(mode)){
      $('#feedback').textContent=label+' · Route extended.'+(playing?'':' Press Start.');
    }
    if(!playing)ghost=engine.projectRoutes(game.s,game.queued);
    mark={x,z,t:game.s.tick,mode};if(mode==='SMOKE'||mode==='STOP'||mode==='BOMB')mode='MOVE'}
  if((game.last||game.right)&&moving&&units.length){
    // During withdrawal the simulator keeps blocked teams on their prior
    // recall or repair. Do not imply that the whole wing is moving.
    const held=units.filter(u=>u.immobilized||u.carrierId||u.moraleState==='Panicked');
    if(held.length===units.length&&!ok){
      $('#feedback').textContent=held.every(u=>u.immobilized)?'Immobilized. Send engineers to repair the vehicle.':
        held.every(u=>u.moraleState==='Panicked')?'Panicked. Wait for the team to rally.':
        'No mobile teams. Check transport, morale and vehicle damage.';
    }else if(ok&&held.length){
      $('#feedback').textContent+=' '+held.length+' staying behind.';
    }
  }
  hud();draw();
}
function toggle(){
  if(show){
    if(show.pending)return;
    if(game.result){showWheel(size);playing=true;hud();return}
    playing=!playing;debt=0;hud();return;
  }
  if(frontage)return;
  if(game.result)return;
  if(game.night&&!playing)clearPreview();
  if(game.right&&!game.confirmed){escortRoll();return}
  if(game.estate)hoofIntro=0;
  if(game.plain){deploying=false;plainIntro=0;zoom=game.s.tick?zoom:1}
  playing=!playing;
  if(game.passAssault&&playing)$('#feedback').textContent='Orders underway. Watch A and C.';
  if(game.fuel&&playing)$('#feedback').textContent='Drivers wait for the bends marked green. Hold stops a truck on the road.';
  if(game.light){
    if(playing)$('#feedback').textContent='';
    else morningCamera();
  }
  hud();if(game.light)draw();
}
function button(parent,txt,go){
  const b=document.createElement('button');b.textContent=txt;b.onclick=go;parent.append(b);return b;
}
const vehicleHealth=u=>Math.ceil(u.hp/u.maxHp*100);
function hud(){
  if(show){watchHud();return}
  const {s,wings,markers,history,sites}=game;
  if(!picked().length&&!game.result){
    team=null;
    if(!picked().length)selection=Math.max(0,wings.findIndex((w,i)=>w.friendly&&game.inPlay(i).length));
  }
  stationHud();lampHud();valleyHud();if(game.fuel)parishHud();if(game.passAssault)passHud();
  $('#go').textContent=game.result?'Ended':playing?'Pause':'Start';$('#go').disabled=!!game.result;
  $('#status').textContent=game.result||(!playing?'Paused':'Live');
  $('#speed').textContent=rate+'×';$('#clock').textContent=time(s.timeSec||0);
  const estate=id==='estate';
  const objective=estate?(game.waitingOnRamp?'Keep the three yards. Watch the last tractor.':game.recall?'Switchboard taken. Hold A, B and D together.':
    game.signal?'Keep D clear · '+Math.ceil(15-game.signal/30)+'s to recall':game.goal):game.goal;
  $('#goal').textContent=objective+(game.counter?' · '+Math.floor(game.counter/30)+'s':'')+
    (game.cut?' · '+Math.ceil((estate?60:25)-game.cut/30)+'s to road closure':'');
  $('#sketch').hidden=!estate||!!s.tick||!!game.queued.length||playing;
  $('#report').textContent=estate&&practice&&!s.tick&&game.opening!=='stand'?
    'Review the green routes. Line falls back to B. Armor turns through C to D. Start when ready. The switchboard will pause the drill.':
    history.at(-1).text;
  if(game.last&&!game.result&&!playing&&game.canRescue&&!game.manual&&!game.ada){
    $('#report').textContent='Track hit. Send engineers to repair it or press Start to keep them in position.';
  }
  $('#manual').hidden=!game.manual||!!game.result;$('#manual').textContent=game.manual;
  if(game.right)dawnHud();
  if(game.river)riverHud();
  if(game.plain)plainHud();
  if(game.estate)wheelHud();
  if(journey.on)journeyHud();
  $('#walkGround').disabled=!!game.result;
  $('#drawFront').hidden=!game.align||!!game.result;
  if(frontage)$('#go').disabled=true;
  const smoke=s.factions.orelia.offmap;
  const queued=game.queued.filter(q=>q.faction==='orelia'&&(!q.frontPart||q.frontPart===1)&&(!(game.last||game.right)||q.userOrder)).length;
  $('#undo').disabled=playing||!!game.result||!queued;
  $('#undo').textContent=queued?'Undo order ('+queued+')':'Undo order';
  $('#append').setAttribute('aria-pressed',append);
  $('#append').disabled=!!game.result||!['MOVE','ATTACK_MOVE'].includes(mode);
  $('#append').textContent=append?'Adding waypoints':'Add waypoint';
  for(const b of $$('[data-mode]')){
    const sm=b.dataset.mode==='SMOKE';
    b.setAttribute('aria-pressed',mode===b.dataset.mode);
    if(sm)b.textContent='Smoke '+smoke.smoke;
    if(b.dataset.mode==='BOMB'){
      b.hidden=!game.passAssault&&!game.estate;
      b.textContent='Strike '+smoke.he;
      b.disabled=!!game.result||!smoke.he||smoke.heCooldown>0||game.queued.some(q=>q.strikeKind==='he');
      continue;
    }
    b.hidden=!!game.visit&&sm;
    b.disabled=!!game.result||(sm&&(!smoke.smoke||smoke.smokeCooldown>0||game.queued.some(q=>q.strikeKind==='smoke')));
  }
  morningHud();lightFinish();deskCall();
  if(game.result&&$('#debrief').hidden&&!departure&&!convoyEnd){
    playing=false;$('#debrief').hidden=false;$('#result').textContent=game.result.toUpperCase();
    $('#message').textContent=game.message;
    $('#losses').textContent=engine.mapName+' · '+time(s.timeSec)+' · '+game.orders.length+' orders'+
      (estate?' · '+s.stats.oreliaCasualties+(s.stats.oreliaCasualties===1?' casualty · ':' casualties · ')+s.stats.oreliaArmorLost+(s.stats.oreliaArmorLost===1?' vehicle lost':' vehicles lost'):'');
    stationResult();
    if(game.fuel&&game.allocation)rememberFuel();
    if(game.river&&game.result==='Victory')exchangeSlip={lamp:game.lamp,road:game.required,farm:game.farm};
    if(game.dawn)dawnRecord=game.dawn;
    if(game.veyra){
      fortSlip=structuredClone(game.veyra);
      gateOrder={support:gateOrder.support,...fortSlip};
    }
    if(game.district&&game.plain)districtRoll=structuredClone(game.district);
    if(game.longPlain&&game.card)farmEnd();
    if(game.last)lastResult();
    if(game.light)$('#feedback').textContent=game.result==='Victory'?'Read the dispatch slip for the next order.':'Choose a crossing to try again.';
  }
  const visible=wings.map((w,i)=>w.friendly?game.inPlay(i):[]);
  const list=Object.values(sites).filter(v=>id!=='orchard'||markers.includes(v.id))
    .filter(showPoint);
  const signature=JSON.stringify([selection,team,history.length,game.phase,game.result,visible.map((wing,i)=>wing.map(u=>[u.id,u.aliveCount,u.moraleState,i===selection&&u.isVehicle?vehicleHealth(u):null])),
    list.map(v=>[v.id,game.held(v.id),v.contested])]);
  if(signature===shown){lessonHud();return}
  shown=signature;
  const group=$('#groups');group.replaceChildren();
  visible.forEach((units,i)=>{
    if(!units.length)return;
    const b=button(group,roleName(wings[i].name),()=>selectWing(i));
    b.dataset.wing=i;
    const n=document.createElement('span');n.textContent=game.visit?units[0].aliveCount+' / 2':units.length+' / '+wings[i].ids.length;b.append(n);
    b.setAttribute('aria-pressed',i===selection&&!team);
  });
  const dest=$('#targets');dest.replaceChildren();
  for(const v of list){
    const b=button(dest,v.name,()=>order(v.x,v.z));
    b.dataset.site=v.id;
    const sign=document.createElement('b');sign.textContent=v.id;b.prepend(sign);
    b.className=game.held(v.id)?'ours':v.contested?'red':'';
  }
  const names=$('#teams');names.replaceChildren();
  for(const u of visible[selection]){
    const b=button(names,u.name+' · '+(u.isVehicle?vehicleHealth(u)+'%':u.aliveCount+' troops')+
      (u.moraleState==='Stable'?'':' · '+u.moraleState),()=>selectWing(selection,u.id));
    b.setAttribute('aria-pressed',u.id===team);
  }
  const log=$('#log');log.replaceChildren();
  for(const e of history.slice().reverse()){
    const li=document.createElement('li');li.textContent=time(e.time)+'  '+e.text;log.append(li)
  }
  lessonHud();
}
function label(x,y,text,color='#ffedc0',bg='#10251de8',size=12){
  ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(text).width;
  rect(ctx,x-w/2-5,y-size*.8,w+10,size*1.6,bg);
  ctx.fillStyle=color;ctx.fillText(text,x,y+.3)
}
// Turn the board with the convoy, keeping lettering upright. The same
// projection applies to hit testing, drag, zoom, previews and combat.
const facing=()=>game.right?-1:1;
const point=(x,z)=>tacticalEdition&&view3D?view3D.point(x,z):[(x-cx)*scale*facing()+width/2,(z-cz)*scale*facing()+height/2];
const world=(x,y)=>tacticalEdition&&view3D?view3D.world(x,y):[(x-width/2)/scale*facing()+cx,(y-height/2)/scale*facing()+cz];
function draw(){
  if(!game)return;
  const {s,sites,markers}=game,[w,h]=engine.land.frame;
  const dpr=Math.min(devicePixelRatio,2);
  width=field.clientWidth;height=field.clientHeight;
  if(!width||!height)return;
  if(field.width!==Math.round(width*dpr)||field.height!==Math.round(height*dpr)){
    field.width=Math.round(width*dpr);field.height=Math.round(height*dpr)
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  const fitScale=Math.min(width/(2*w),height/(2*h));
  // Fill the screen on entry. Keep Fit available to inspect every map edge.
  if(tacticalEdition&&openFrame){
    const fillScale=Math.max(width/(2*w),height/(2*h)) * 1.02;
    scale=Math.max(fitScale*zoom,fillScale);
  }else scale=fitScale*zoom;
  const clamp=(v,lim)=>Math.max(-lim,Math.min(lim,v));
  cx=clamp(cx,Math.max(0,w-width/(2*scale)));cz=clamp(cz,Math.max(0,h-height/(2*scale)));
  if(tacticalEdition){
    showScene();
    drawBattleHud();
    return;
  }
  const [left,top]=point(-w*facing(),-h*facing());
  ctx.save();ctx.beginPath();ctx.rect(left,top,2*w*scale,2*h*scale);ctx.clip();
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale*facing(),scale*facing());
  ctx.drawImage(base,-w,-h,2*w,2*h);
  for(const b of s.buildings){
    if(b.fixed)continue;
    if(game.plain){farmRoof(ctx,b);continue}
    if(game.estate){estateRoof(ctx,b);continue}
    ctx.save();ctx.translate(b.x,b.z);ctx.rotate(b.rotY||0);
    const a=b.width/2,d=b.depth/2;
    rect(ctx,-a+2,-d+4,a*2,2*d,'#3f352785');
    rect(ctx,-a,-d,2*a,2*d,'#433f35');
    if(b.hp>0){
      rect(ctx,-a+1,-d+1,2*a-2,d-1,b.hp>b.maxHp*.5?'#d08a63':'#9e7257');
      rect(ctx,-a+1,0,2*a-2,d-1,'#834f35');
      stroke(ctx,[[-a,0],[a,0]],'#62382c',1.4);
    }ctx.restore()
  }
  if(id==='orchard'){
    const z=game.bus?Math.max(-168,63-(s.tick-game.bus)*.36):63;
    rect(ctx,-5,z-10,10,25,'#302e24');rect(ctx,-4,z-9,8,23,'#ac5540');rect(ctx,-4,z-7,8,15,'#f4dfa2');
    if(game.wagon){
      const y=Math.max(-168,118-(s.tick-game.wagon)*.34);
      rect(ctx,-122,y-7,8,15,'#474e36');rect(ctx,-121,y-2,6,8,'#e1d2a2');
    }
  }
  if(game.visit)nightOverlay();
  if(game.last)trafficOverlay();
  if(game.light)morningOverlay();
  if(game.fuel)parishOverlay();
  if(game.passAssault||game.right)gateDetails(ctx,game);
  if(game.right)dawnRoads();
  if(game.plain)trackDamage(ctx);
  if(game.longPlain&&game.card)farmRoad(ctx);
  if(game.estate)wheelGround(ctx);
  if(id==='yard'||id==='shift'){
    const off=departure?Math.min(210,(performance.now()-departure)*.12):game.sent?Math.min(200,(s.tick-game.sent)*.22):0;
    rect(ctx,-17,off-41,16,34,'#423d36');rect(ctx,-15,off-39,12,30,'#ecbc59');
    for(let z=-37;z<-10;z+=7)rect(ctx,-14,off+z,10,3,'#425656');
  }
  for(const c of s.craters)dot(ctx,c.x,c.z,c.radius||3,'#4f3d2c98','#b08c5f',1);
  for(const sm of s.smokes)dot(ctx,sm.x,sm.z,sm.radius||18,'#dbded2c4');
  ctx.restore();
  if(show?.route)drawManeuver();
  if(id==='veyra'||id==='estate')label(...point(0,0),'KEEP  ×','#eddcc2','#392e22ef',width<550?10:13);
  siteLabels=[];
  for(const v of Object.values(sites)){
    if(game.plain&&v.waypoint&&!deploying&&scale<1.22)continue;
    if(game.river&&'NH'.includes(v.id)&&scale<1.15)continue;
    if(game.plain&&deploying&&v.waypoint)continue;
    if(id==='orchard'&&!markers.includes(v.id)||!showPoint(v))continue;
    const [x,y]=point(v.x,v.z),r=v.radius*scale,held=game.held(v.id);
    const color=game.ada&&v.id!=='P'?'#a2a59c':held?'#8ad9fc':v.contested?'#ff886a':markers.includes(v.id)?'#ffdf7f':'#f8f1d8';
    ctx.setLineDash([5,3]);dot(ctx,x,y,r,held?'#0b77ac30':'#fff3a41f',color,2);ctx.setLineDash([]);
    const title=game.river&&scale<.75?v.id:game.river?v.id+'  '+({S:'Steel Span',F:'Flats',T:'Trestle',N:'Ramp',P:'Pontoon',Y:'Farm',M:'Market',B:'Bakery',H:'Rail houses'})[v.id]:(game.last||game.light||game.fuel||game.passAssault||game.right||game.river||game.plain)&&scale<.68?v.id:v.id+'  '+v.name;
    const font=width<500?10:12;
    ctx.font='bold '+font+'px system-ui';
    const half=ctx.measureText(title).width/2+5;
    let labelX=x>=left&&x<=left+2*w*scale?
      Math.min(left+2*w*scale-half-2,Math.max(left+half+2,x)):x;
    let labelY=(game.river&&'BNY'.includes(v.id)||game.right&&v.id==='X'||game.last&&v.id==='P'||game.light&&v.id==='D')?y+r+9:y-r-10;
    if(game.last||game.light||game.fuel||game.passAssault||game.right||game.river||game.plain){
      for(const other of siteLabels){
        if(Math.abs(other.y-labelY)<19&&Math.abs(other.x-labelX)<other.half+half+5){
          labelX=other.x+(other.half+half+5)*(labelX>=other.x?1:-1);
        }
      }
      if(Math.abs(labelX-x)>10)stroke(ctx,[[x,y],[labelX,labelY]],color,1);
    }
    siteLabels.push({v,x:labelX,y:labelY,half,font,title,color});
  }
  const chosen=frontage?frontage.groups.flatMap(game.frontReady):picked(),alive=s.units.filter(u=>u.alive&&!u.auxiliary&&!u.isConvoy&&(u.faction==='orelia'||u.spottedByOrelia||show?.both));
  const trails=new Set();
  for(const u of alive){
    if(show||u.faction!=='orelia')continue;
    const route=ghost.get(u.id)||u.waypoints;
    if(!route.length)continue;
    const selected=chosen.includes(u);
    const wing=game.wings.find(w=>w.ids.includes(u.id));
    // Show one representative trace per formation at command-map scale.
    const end=route.at(-1);
    const trailKey=game.last||game.plain?wing.name+':'+Math.round(end.x/40)+','+Math.round(end.z/40):wing;
    if(zoom<1.35&&!team&&trails.has(trailKey))continue;
    trails.add(trailKey);
    const path=[point(u.x,u.z),...route.map(p=>point(p.x,p.z))];
    if(!selected){stroke(ctx,path,'#0b4563bd',1.65,[5,4]);continue}
    stroke(ctx,path,'#0c263b',3.5);
    stroke(ctx,path,'#8de1ff',2,[6,3]);
    for(let j=1;j<path.length;j++){
      const [x,y]=path[j-1],[nx,ny]=path[j],angle=Math.atan2(ny-y,nx-x);
      if(Math.hypot(ny-y,nx-x)<20)continue;
      ctx.save();ctx.translate(x+.6*(nx-x),y+.6*(ny-y));ctx.rotate(angle);
      stroke(ctx,[[-6,-4],[0,0],[-6,4]],'#123047',4.5);
      stroke(ctx,[[-6,-4],[0,0],[-6,4]],'#adf1ff',2.25);ctx.restore();
    }
    const p=route.at(-1);dot(ctx,...point(p.x,p.z),3,'#8de1ff','#102839')
  }
  for(const u of alive){
    const [x,y]=point(u.x,u.z),friend=u.faction==='orelia',focus=chosen.includes(u),r=Math.min(10,Math.max(4,4*scale));
    const col=friend?'#79d6ff':'#ff8564',ink=friend?'#0b385a':'#64281f';
    if(scale>=1.25&&!u.isVehicle)for(const a of u.soldiers)if(a.alive!==false&&Number.isFinite(a.worldX))dot(ctx,...point(a.worldX,a.worldZ),1.9,col,ink,.9);
    if(focus)dot(ctx,x,y,r+4,'#14282044','#fffbd7',1.8);
    ctx.save();ctx.translate(x,y);
    if(u.isVehicle){
      ctx.rotate(-u.hullYaw+(game.right?Math.PI:0));rect(ctx,-r,-1.3*r,2*r,2.6*r,ink);rect(ctx,-r+1,-1.3*r+1,2*r-2,2.6*r-2,col);
      stroke(ctx,[[0,-r*.6],[0,r*1.9]],ink,2);
    }else{
      dot(ctx,0,0,r,ink,col,1.7);
      if(r>5)stroke(ctx,[[-r*.5,0],[r*.5,0]],col,1.3);
    }
    ctx.restore();
    if(u.moraleState==='Pinned'||u.moraleState==='Routed')label(x,y+r+6,'!','#fff','#af3317',9)
  }
  for(const e of effects){
    if(e.type==='TRACER')stroke(ctx,[point(e.fromX,e.fromZ),point(e.toX,e.toZ)],e.faction==='orelia'?'#fff8c4':'#ff603f',1.5);
    else dot(ctx,...point(e.x,e.z),Math.max(2,scale*(s.tick-e.born)*1.1),'#ffca5d80','#e27031')
  }
  if(game.last)trafficLabels();
  if(game.right)dawnTraffic();
  if(game.river)riverDust();
  if(game.plain)countryLabels();
  if(game.estate)wheelMarks();
  const badges=game.fuel?driverLabels():[];
  truckMarkers=badges;
  if(game.fuel)pumpBanners();
  if(game.passAssault)passLabels();
  for(const a of siteLabels)label(a.x,a.y,a.title,a.color,'#12251eeb',a.font);
  const claimed=siteLabels.map(({x,y,half})=>[x,y,half]);
  for(const p of badges)claimed.push([p.x,p.y,11]);
  if(game.longPlain&&game.card)farmTeams(claimed);
  if(id==='estate'&&width<560)claimed.push([75,height-30,80],[width-53,height-30,59]);
  function wingLabel(lead,title,selected){
    const [x,y]=point(lead.x,lead.z);
    const dy=(game.last||game.light||game.fuel||game.passAssault||game.right||game.river||game.plain||game.estate?[20,-20,40,-40,60,-60]:[19,-19,34,-34]).find(d=>y+d>8&&y+d<height-9&&
      claimed.every(p=>Math.abs(p[0]-x)>p[2]+23||Math.abs(p[1]-y-d)>16));
    if(dy===undefined&&(!selected||game.last||game.light||game.fuel||game.passAssault||game.right||game.river||game.plain))return;
    const offset=dy??19;
    if((game.fuel||game.estate)&&Math.abs(offset)>25)stroke(ctx,[[x,y],[x,y+offset]],'#173948cd',1.2);
    claimed.push([x,y+offset,23]);
    label(x,y+offset,title,selected?'#fff':'#ccf1ff',selected?'#084166ef':'#10394cd9',width<500?10:12);
  }
  if(!frontage&&chosen.length)wingLabel(chosen[0],team?'Detail':roleName(game.wings[selection].name),true);
  if(size||id==='estate'||game.visit||game.last||game.light||game.fuel||game.passAssault||game.right||game.river||game.plain){
    // Keep unselected formations legible when attention moves to the other front.
    for(const [i,w] of game.wings.entries()){
      if(!w.friendly||!frontage&&i===selection)continue;
      const unit=game.inPlay(i)[0];
      if(unit)wingLabel(unit,roleName(w.name),!!frontage?.groups.includes(i));
    }
  }
  if(show?.both)labelPursuit(claimed);
  if(!playing&&game.align)frontQueue();
  if(frontage)frontMarks();
  if(!frontage&&mark&&mark.mode!=='STOP'&&s.tick-mark.t<95)dot(ctx,...point(mark.x,mark.z),10,'#ffffff20','#ffffff',2);
  ctx.restore();
}
function takeCamera(){
  if(tacticalEdition&&openFrame){
    const [w,h]=engine.land.frame;
    zoom=scale/Math.min(width/(2*w),height/(2*h));
    openFrame=false;
  }
}
function focusScale(f,x=width/2,y=height/2){
  takeCamera();
  following=false;morningHud();
  const [wx,wz]=world(x,y),n=Math.max(1,Math.min(tacticalEdition?28:id==='estate'?6:4,zoom*f));
  cx=wx-(wx-cx)*zoom/n;cz=wz-(wz-cz)*zoom/n;zoom=n;draw();
}
field.onwheel=e=>{intro=0;e.preventDefault();focusScale(e.deltaY<0?1.22:1/1.22,e.offsetX,e.offsetY)};
field.oncontextmenu=e=>e.preventDefault();
$('#walkGround').onclick=walkField;
$('#drawFront').onclick=()=>beginFront();
field.onpointerdown=e=>{
  // Campaign orders can also be issued with the usual RTS right click.
  // Keep the existing right-drag formation tool for larger formations.
  if(e.button===2&&!show&&!game.align&&!game.result&&!press){
    issueFieldOrder(e);
    return;
  }
  const drawLine=e.button===2&&!show&&game.align;
  if(press||game.result||(!drawLine&&e.button!==0))return;
  if(drawLine)beginFront(true);
  field.setPointerCapture(e.pointerId);
  press={x:e.offsetX,y:e.offsetY,cx,cz,id:e.pointerId};
};
field.onpointermove=e=>{
  if(!press||press.id!==e.pointerId)return;
  const dx=e.offsetX-press.x,dy=e.offsetY-press.y;
  if(Math.hypot(dx,dy)>5)press.drag=true;
  if(frontage){
    if(press.drag){
      frontage.a=world(press.x,press.y).map(Math.round);
      markFront(e.offsetX,e.offsetY,true,true);
    }
    return;
  }
  if(press.drag){takeCamera();following=false;morningHud();cx=press.cx-dx/scale*facing();cz=press.cz-dy/scale*facing();draw()}
};
field.onlostpointercapture=field.onpointercancel=e=>{
  if(!press||press.id!==e.pointerId)return;
  if(frontage&&press?.drag){delete frontage.a;delete frontage.b;surveyLine()}
  press=null;
};
field.onpointerup=e=>{
  if(!press||press.id!==e.pointerId)return;
  const click=!press.drag;press=null;
  if(show)return;
  if(frontage){markFront(e.offsetX,e.offsetY,!click);return}
  if(!click)return;
  issueFieldOrder(e);
};
function issueFieldOrder(e){
  if(game.plain&&deploying){
    const area=engine.pads.find(([a,b])=>{const [x,y]=point(a,b);return Math.hypot(x-e.offsetX,y-e.offsetY)<19});
    const [x,z]=area||world(e.offsetX,e.offsetY);
    stageWing(x,z);return;
  }
  const site=siteLabels.find(a=>Math.abs(e.offsetX-a.x)<=a.half+2&&Math.abs(e.offsetY-a.y)<=13);
  if(e.button!==2&&(game.visit||game.last||game.light||game.fuel||game.passAssault||game.right||game.river||game.plain||game.estate)&&!site&&mode==='MOVE'&&!append){
    const distance=u=>{
      const [x,y]=point(u.x,u.z);
      return Math.hypot(x-e.offsetX,y-e.offsetY);
    };
    const u=(tacticalEdition&&hudUnitAt(e.offsetX,e.offsetY))||game.blue().filter(u=>distance(u)<10).sort((a,b)=>distance(a)-distance(b))[0];
    if(game.fuel&&truckMarkers.some(t=>Math.hypot(t.x-e.offsetX,t.y-e.offsetY)<12)){roadReport();return}
    if(u){selectWing(game.wings.findIndex(w=>w.ids.includes(u.id)));return}
  }
  const [wx,wz]=world(e.offsetX,e.offsetY);
  const hint=game.light&&lessonTarget?game.sites[lessonTarget]:null;
  const destination=site?.v||(hint&&Math.hypot(wx-hint.x,wz-hint.z)<=hint.radius?hint:null);
  const [x,z]=destination?[destination.x,destination.z]:[wx,wz];
  order(x,z,append||e.shiftKey);
}
$('#closer').onclick=()=>focusScale(1.4);
$('#farther').onclick=()=>focusScale(1/1.4);
$('#fit').onclick=()=>focusScale(0);
$('#compact').onclick=()=>{if(id!=='veyra')switchMap('veyra',size)};
$('#estate').onclick=()=>{if(id!=='estate')switchMap('estate',size)};
for(const b of $$('[data-sector]'))b.onclick=()=>{
  const v=game.sites[b.dataset.sector];if(!v)return;
  zoom=2.05;cx=v.x;cz=v.z;draw();
};
$('#sketch').onclick=()=>wheelPlan('guard');
$('#go').onclick=toggle;
$('#append').onclick=()=>{append=!append;hud()};
$('#undo').onclick=()=>{
  if(!playing&&game.undo()){
    if(!game.queued.length)practice=false;
    ghost=engine.projectRoutes(game.s,game.queued);mark=null;
    $('#feedback').textContent='Last pending order removed.';hud();draw();
  }
};
$('#size').onchange=()=>{
  const requested=Number($('#size').value);
  if(!switchMap(id,requested,game.longPlain))$('#size').value=String(size);
};
$('#speed').onclick=()=>{rate=rate===1?2:rate===2?4:rate===4&&(id==='estate'||id==='last'||game.fuel||game.passAssault||game.right||game.river||game.plain||game.through||game.night)?8:1;hud()};
$('#roll').onclick=readRoll;
function showPoint(v){
  if(game.river)return true;
  if(game.light)return game.visibleSite(v.id);
  if(game.right&&game.clearAt)return 'XL'.includes(v.id);
  if(game.last)return !game.ada||v.id==='P';
  if(id==='shift')return 'HLP'.includes(v.id);
  if(id==='dusk')return 'WTS'.includes(v.id)||v.id==='P'&&game.latch;
  return v.id!=='T'||game.markers.includes('T');
}
$('#short').onclick=()=>{if(id!=='yard')switchMap('yard')};
$('#linked').onclick=()=>{if(id!=='shift')switchMap('shift')};
$('#dusk').onclick=()=>{if(entry&&id!=='dusk')switchMap('dusk')};
$('#recall').onclick=()=>{
  playing=false;
  if(game.recallGuard()){
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent='Recall plotted. Check the paths, then Start.';
  }else $('#feedback').textContent='Wait for a shaken pair to recover.';
  hud();draw();
};
$('#manual').onclick=()=>{
  if(game.action()&&game.receipt){
    playing=false;
    if(!lowMotion.matches)departure=performance.now();
    $('#report').textContent='Two bells. Six patients aboard.';
  }
  if(game.light&&following)morningCamera();
  if(game.right&&game.confirmed&&!game.result){playing=true;debt=0}
  if(game.last&&!game.manual&&!game.result){playing=true;debt=0}
  hud();draw();
};
$('#guide').onclick=()=>{
  if(show){showBrief();return}
  playing=false;hud();$('#heading').textContent=fields[id][1];
  const body=$('#body');body.replaceChildren();
  if(game.plain)countryBrief(body);
  if(game.estate)wheelBrief(body);
  if(game.light){
    addLine(body,'Select a team. Right-click the map or tap a marked position to give an order. Press Start to carry it out. The gold prompt suggests one action at a time.');
    morningBrief(body);
    addLine(body,'After the first crossing use M to move, A to advance, F to fire, S for smoke and H to halt. Hold Shift to add a waypoint.');
    const story=document.createElement('details'),title=document.createElement('summary');
    title.textContent='From the convoy journal';story.append(title);
    streetJournal(story);body.append(story);
    $('#dialog').showModal();$('#dialog').scrollTop=0;return;
  }
  if(game.fuel)parishBrief(body);
  if(game.passAssault)passBrief(body);
  if(game.right)rightBrief(body);
  if(game.river){shopPrint(body);riverBrief(body);$('#dialog').showModal();$('#dialog').scrollTop=0;return}
  const roster=size?game.wings.filter(w=>w.friendly).length+' formations · '+size+' teams per side':fields[id][2];
  for(const text of [roster,...(game.plain?[]:[fields[id][3]]),
    'Choose a formation and tap a named site or open ground. Move keeps going under fire. Advance stops to engage. Fire aims from the current position. Select individual teams to leave a guard behind.',
    'Select Add waypoint to chain destinations for the current formation. Undo removes the last pending order while paused. Selecting another formation ends waypoint mode.',
    'Queue orders while paused. Press Start to execute. Green marks your teams. Gold marks the selection and objectives. Red teams appear when spotted. Tap a destination button for precise orders on a phone.',
    'Tap an objective name directly on the map to order its center. At overview scale one route represents each formation. Zoom in to see every team’s route.',
    journey.on?'File victories from the report to keep completed chapters. '+progressNote():
    'Open Two Bells to start the campaign. Practice does not change the campaign record. Switching fields restarts this trial.']){
    const p=document.createElement('p');p.textContent=text;body.append(p)
  }
  if(game.visit){
    const p=document.createElement('p');
    p.textContent='Watch, Brake and Line begin with two workers each. The roster shows who is wounded, lost or safe. Advance lets a pair engage. They start holding fire. The turn to night keeps the gate, injuries, ammunition and names in this tab. Retry night restores that same roll. A new day or reloading the page clears it.';
    body.append(p);
  }
  if(id==='estate'){
    for(const text of ['Plot the retreat offers a starting plan. Change any order before starting. The drill pauses when the arsenal calls the escort back. The four camera buttons jump to a sector. Fit returns to the whole estate. Speed goes up to 8× on this field.',
      'Try Armor to B. Turn on Add waypoint, then choose C and D. From rest a tank takes about seven minutes to lap the keep. The engineers on foot take twenty-two. Leave them with the screen if you need a quick turn.',
      'Look for the avenues under the trees. The fountain trail hugs the east wall. Watch D. Once the escort turns back, bring Line north from the stables.']){
      const p=document.createElement('p');p.textContent=text;body.append(p);
    }
  }
  if(game.last)homeBriefing(body);
  if(!tacticalEdition)fieldNotes(body);
  $('#dialog').showModal();
};
$('#ok').onclick=()=>$('#dialog').close();
function switchMap(next,newSize,road=false){
  if((!game.result&&(game.confirmed||game.past?.length||game.s.tick||game.queued.some(q=>q.faction==='orelia')))||(entry&&next==='shift')){
    playing=false;hud();if(!confirm('Discard this trial and start '+fields[next][1]+'?'))return;
  }
  openMap(next,newSize,road);return true;
}
$('#reset').onclick=()=>{if(show)seekTo(0);else if(!departure)switchMap(id,size,game.through||game.longPlain)};
$('#watchWheel').onclick=()=>showWheel(size);
$('#again').onclick=()=>{
  if(game.last&&game.result==='Withdrawal'&&game.busAt)retryAt('bus');
  else if(game.longPlain&&game.result==='Withdrawal'&&game.card)retryAt(game.card===game.s.tick?'dust':'card');
  else if(game.estate&&game.result==='Withdrawal'&&game.regrouped)retryAt('yard');
  else if(game.right&&game.result==='Withdrawal'&&game.ward)retryAt(game.clearAt?'clear':'ward');
  else if(game.passAssault&&game.result==='Withdrawal'&&game.breach)retryAt('arch');
  else if(game.fuel&&game.result==='Withdrawal'&&game.approach)retryAt('approach');
  else if(game.light&&game.result==='Withdrawal'&&game.window)retryAt(game.sign?'sign':'window');
  else openMap(id,size,game.through||game.longPlain);
};
$('#next').onclick=()=>{
  if(journey.on&&chapterEnd())return;
  if(game.night&&game.result==='Victory'){readRoll();return}
  if(game.through&&game.result==='Victory'){
    const body=openLedger('The third windscreen');
    streetJournal(body);
    button(body,'02 · Follow the tankers',()=>{$('#dialog').close();openMap('anne')}).className='full';
    return;
  }
  if(game.veyra){rangerOrder();return}
  if(game.plain&&game.result==='Victory'){raceCard();return}
  if(game.river&&game.result==='Victory'){exchange();return}
  if(game.right&&game.transfer){finishRoll();return}
  if(game.passAssault&&game.result==='Victory'){dawnPreview();return}
  if(game.fuel&&game.result==='Victory'&&(!game.allocation||game.allocation==='foot')){roadReport();return}
  if(game.last&&game.result==='Victory'){readDeparture();return}
  if(game.receipt){openMap('dusk');return}
  const ids=$$('nav button').map(b=>b.dataset.id);
  openMap(ids[(ids.indexOf(isStation(id)?'yard':id==='estate'?'veyra':id==='right'?'gate':(id==='last'||id==='light')?'orchard':id)+1)%ids.length]);
};
for(const b of $$('nav button'))b.onclick=()=>{if(b.getAttribute('aria-pressed')!=='true')switchMap(b.dataset.id)};
for(const b of $$('[data-mode]'))b.onclick=()=>{
  mode=b.dataset.mode;if(!['MOVE','ATTACK_MOVE'].includes(mode))append=false;
  if(mode==='STOP')order(0,0);
  else{$('#feedback').textContent=b.textContent+' · choose a destination.';hud();draw()}
};
window.addEventListener('keydown',e=>{
  if($('dialog[open]')||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('select,input'))return;
  if(show){
    if(e.key==='Escape'&&show.pending)stopSeeking();
    if(e.code==='Space'&&!e.target.closest('button,input')){e.preventDefault();toggle()}
    return;
  }
  if(frontage){
    if(e.key==='Escape')$('#discardFront').click();
    if(/^[1-6]$/.test(e.key))$('#frontGroups').children[+e.key-1]?.click();
    return;
  }
  if(e.code==='Space'&&!e.target.closest('button,summary')){e.preventDefault();toggle()}
  if(game.light&&!game.result){
    const command={KeyM:'MOVE',KeyA:'ATTACK_MOVE',KeyF:'FIRE',KeyS:'SMOKE',KeyH:'STOP'}[e.code];
    if(command&&game.phase>0)$('[data-mode="'+command+'"]').click();
    if(e.key==='Escape'){mode='MOVE';append=false;hud();draw()}
  }
  if(/^[1-6]$/.test(e.key))$('#groups').children[+e.key-1]?.click()
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=false;hud()}});
function loop(now){
  const dt=Math.min(100,Math.max(0,now-lastTick));lastTick=now;
  if(tacticalEdition&&view3D)view3D.timeScale=playing?rate:0;
  if(departure)departureFrame();
  if(intro)pullBack(now);
  if(plainIntro)openWheat(now);
  if(hoofIntro)fallBack(now);
  if(convoyEnd)partingShot();
  if(playing){
    // At high speed a slow frame can request more than the 14-tick budget.
    // Drop excess wall time, never simulation steps or orders. Otherwise
    // switching back to 1× can spend minutes catching up at full speed.
    debt=Math.min(14,debt+dt*rate*engine.SIM_TICK_RATE/1000);
    while(debt>=1&&!game.result){
      const oldPhase=game.phase,oldManual=game.manual;
      ghost.clear();if(show)playWheel(game,size);else game.step();debt--;
      if(game.light)lessonPause(oldPhase,oldManual);
      if(game.light)morningCamera();
      if(game.through)callFromRoad();
      if(stopAtMark(game)){
        playing=false;debt=0;lampHud();deskReset();
        $('#followPair').scrollIntoView({block:'nearest'});
        $('#feedback').textContent='Your mark. Watch is on the road. Choose when the others follow.';
      }
      if(!show&&game.estate&&stopOnBell()){playing=false;debt=0}
      if(game.plain&&game.commitAt===game.s.tick&&!game.result){playing=false;debt=0;harvestReady()}
      if(game.longPlain&&game.card&&!game.result)farmSignal();
      if(game.river&&game.call===game.s.tick&&!game.result){playing=false;debt=0;firstCall()}
      if(game.right&&pauseDawn()){playing=false;debt=0}
      if(game.last&&pauseAtSignal()){playing=false;debt=0}
      if(practice&&game.recall===game.s.tick&&!game.result){
        practice=false;playing=false;debt=0;
        zoom=1;cx=0;cz=0;
        $('#feedback').textContent='Drill paused. Choose who will retake A. Leave guards at B and D.';
      }
      if(tacticalEdition&&view3D&&viewKey===id)view3D.consumeEvents(game.s.events);
      for(const e of game.s.events)if(e.type==='TRACER'||e.type==='EXPLOSION')effects.push({...e,born:game.s.tick});
    }
    effects=effects.filter(e=>game.s.tick-e.born<=(e.type==='TRACER'?4:10));
    hud();draw();
  }
  requestAnimationFrame(loop)
}
new ResizeObserver(draw).observe(field);
bindVale();bindMorning();
deskStart();startBook();
requestAnimationFrame(loop);

// Keep trial evidence in the briefing so a first play is unspoiled.
// The rows are frozen at this build. Re-run trials.cjs after any design edit.
function fieldNotes(body){
  if(game.longPlain||!['plain','veyra','estate'].includes(id))return;
  const estate=id==='estate',fort=estate||id==='veyra';
  const data=estate?
    [['Hold the court',[5,3,2,0]],['Reserve east',[null,null,3,0]],['Leave guard at B',[null,null,2,7]],['Guard then return',[8,8,8,6]]]:fort?
    [['Turn via gardens',[8,8,2,2]],['Stand in court',[7,6,2,4]],['Cover with smoke',[null,5,0,3]],['Early sweep',[null,6,0,2]]]:
    [['Split the line',[8,6,2,8]],['Both flanks',[4,4,4,7]],['Once round',[7,7,8,8]],['Draw them west',[3,0,3,4]],['Forward draw',[1,3,2,4]]];
  const notes=document.createElement('details');
  const make=(tag,parent,text)=>{
    const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
  };
  make('summary',notes,'Designer’s notes · script results');
  make('p',notes,'Objectives completed by '+(estate?'15:00':fort?'6:40':'7:20')+' in eight scripted runs per plan, seeds 2026–33. A battle in progress at the cutoff counts as unfinished. Each script uses the same orders and triggers across seeds. Human difficulty remains untested.');
  const select=make('select',notes,'');
  select.setAttribute('aria-label','Compare forces');
  for(const n of [0,...engine.sizes])make('option',select,n?n+' vs '+n:fort?'14 vs 13':'12 vs 12').value=String(n);
  select.value=String(size);
  const table=make('div',notes,'');table.setAttribute('aria-live','polite');
  select.onchange=()=>{
    table.replaceChildren();
    for(const [label,row] of data){
      const n=row[select.selectedIndex];
      if(n===null)continue;
      const line=make('div',table,'');line.className='stat';
      make('span',line,label);const bar=make('progress',line,'');
      bar.max=8;bar.value=n;bar.setAttribute('aria-label',label);
      make('b',line,n+' / 8');
    }
  };
  select.onchange();
  make('p',notes,estate?'Guard then return sends Reserve to B and, on recall, to A. At the two smaller sizes there is no Reserve. Line returns on its own. At 18, leaving Reserve behind hurt. At 24, watch for extra enemy armor before you pull out. The three tractors are in addition to the fighting strength.':fort?'Try the original strength first. At 24 per side, the court often stays contested even after the arsenal falls. Can you hold a reserve back until the return?':
    'At 18, splitting the line often stalls. Try sending armor around the track. Forward draw moves Center to stake 1 before drawing the reserve west. At 24, both feints won four times. The forward start cost twelve extra troops at the median across all eight runs.');
  body.append(notes);
}
