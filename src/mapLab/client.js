const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const fields={
  orchard:['01','First Light','One section to six teams','Ada needs a clear sightline past the hedge. Move Lark to the low wall. Rook will join you for the next bound. Reach the window, scout the blind bend and signal the survey wagon through. Hold the Junction for twenty clear seconds.'],
  plain:['03','Open Country','Three wings · Twelve teams','Control two of the three assembly areas at once. A team inside an uncontested circle holds it. The reserve moves to the first site you enter. Send tanks around the racecourse, ride the central highway or approach through the western trees.'],
  yard:['05','Two Bells','Six reservists · Three pairs','Send one pair to the line box. Keep a pair at the brake house. To unlock the shortcut, reach the parcel steps before sending the car. A patrol enters after dispatch. Without the shortcut, reach the west switchback. Get every surviving pair to the lower stop.'],
  veyra:['06','The Wheel','Four formations · Fourteen teams','Keep troops inside the stables, north court and arsenal with no enemy in those circles. Your enemy can take the stables in 25 uncontested seconds. The perimeter and center are blocked. Pull Line down to the stables. Take Armor through the gardens to the arsenal. Leave a guard there while you swing west to retake the court.']
};
const field=$('#field'), ctx=field.getContext('2d');
let id,engine,game,base,playing=false,rate=1,selection,mode,zoom=1,cx=0,cz=0,scale=1,width=0,height=0;
let ghost=new Map(),effects=[],mark=null,press=null,debt=0,shown='',lastTick=0,team=null;
const time=t=>[Math.floor(t/60),Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':');
function openMap(key){
  id=key;engine=loadField(key);base=survey(engine);game=engine.battle();
  playing=false;debt=0;effects=[];ghost.clear();mark=null;rate=1;mode='MOVE';selection=0;team=null;shown='';
  zoom=1;cx=0;cz=0;
  $('#feedback').textContent='Choose an order. Press Start when ready.';
  $('#individual').open=false;
  $('#mission').textContent='MISSION '+fields[id][0]+'   /   '+fields[id][1].toUpperCase();
  $('#title').textContent=engine.mapName;
  for(const b of $$('nav button'))b.setAttribute('aria-pressed',b.dataset.id===id);
  $('#debrief').hidden=true;hud();draw();
}
const picked=()=>game.inPlay(selection).filter(u=>!team||u.id===team);
function selectWing(i,unit=null){
  selection=i;team=unit;mode='MOVE';shown='';
  $('#feedback').textContent=(unit?picked()[0]?.name:game.wings[i].name)+' selected. Pick a destination.';hud();
}
function order(x,z){
  if(game.result)return;
  const ok=game.command(picked().map(u=>u.id),x,z,mode);
  const label=game.wings[selection].name;
  $('#feedback').textContent=ok?label+' · '+({MOVE:'Move',ATTACK_MOVE:'Advance',FIRE:'Fire',SMOKE:'Smoke',STOP:'Halt'})[mode]+(playing?'':' queued. Press Start.'):
    mode==='SMOKE'?'Smoke unavailable.':'Blocked. Choose open ground nearby.';
  if(ok){
    if(!playing)ghost=engine.projectRoutes(game.s,game.queued);
    mark={x,z,t:game.s.tick,mode};if(mode==='SMOKE'||mode==='STOP')mode='MOVE'}
  hud();draw();
}
function toggle(){if(!game.result){playing=!playing;hud()}}
function button(parent,txt,go){
  const b=document.createElement('button');b.textContent=txt;b.onclick=go;parent.append(b);return b;
}
function hud(){
  const {s,wings,markers,history,sites}=game;
  if(!picked().length&&!game.result){
    team=null;
    if(!picked().length)selection=Math.max(0,wings.findIndex((w,i)=>w.friendly&&game.inPlay(i).length));
  }
  $('#go').textContent=playing?'Pause':'Start';$('#go').disabled=!!game.result;
  $('#status').textContent=game.result||(!playing?'Paused':'Live');
  $('#speed').textContent=rate+'×';$('#clock').textContent=time(s.timeSec||0);
  $('#goal').textContent=game.goal+(game.counter?' · '+Math.floor(game.counter/30)+'s':'')+
    (game.cut?' · '+Math.ceil(25-game.cut/30)+'s to road closure':'');
  $('#report').textContent=history.at(-1).text;
  $('#manual').hidden=!game.manual||!!game.result;$('#manual').textContent=game.manual;
  const smoke=s.factions.orelia.offmap;
  for(const b of $$('[data-mode]')){
    const sm=b.dataset.mode==='SMOKE';
    b.setAttribute('aria-pressed',mode===b.dataset.mode);
    if(sm)b.textContent='Smoke '+smoke.smoke;
    b.disabled=!!game.result||(sm&&(!smoke.smoke||smoke.smokeCooldown>0));
  }
  if(game.result&&$('#debrief').hidden){
    playing=false;$('#debrief').hidden=false;$('#result').textContent=game.result.toUpperCase();
    $('#message').textContent=game.message;
    $('#losses').textContent=engine.mapName+' · '+time(s.timeSec)+' · '+game.orders.length+' orders';
  }
  const visible=wings.map((w,i)=>w.friendly?game.inPlay(i):[]);
  const list=Object.values(sites).filter(v=>id!=='orchard'||markers.includes(v.id))
    .filter(v=>v.id!=='T'||markers.includes('T'));
  const signature=JSON.stringify([selection,team,history.length,game.phase,game.result,visible.map(wing=>wing.map(u=>[u.id,u.aliveCount,u.moraleState])),
    list.map(v=>[v.id,game.held(v.id),v.contested])]);
  if(signature===shown)return;
  shown=signature;
  const group=$('#groups');group.replaceChildren();
  visible.forEach((units,i)=>{
    if(!units.length)return;
    const b=button(group,wings[i].name,()=>selectWing(i));
    const n=document.createElement('span');n.textContent=units.length+' / '+wings[i].ids.length;b.append(n);
    b.setAttribute('aria-pressed',i===selection&&!team);
  });
  const dest=$('#targets');dest.replaceChildren();
  for(const v of list){
    const b=button(dest,v.name,()=>order(v.x,v.z));
    const sign=document.createElement('b');sign.textContent=v.id;b.prepend(sign);
    b.className=game.held(v.id)?'ours':v.contested?'red':'';
  }
  const names=$('#teams');names.replaceChildren();
  for(const u of visible[selection]){
    const b=button(names,u.name+' · '+(u.isVehicle?Math.ceil(u.hp/u.maxHp*100)+'%':u.aliveCount+' troops')+
      (u.moraleState==='Stable'?'':' · '+u.moraleState),()=>selectWing(selection,u.id));
    b.setAttribute('aria-pressed',u.id===team);
  }
  const log=$('#log');log.replaceChildren();
  for(const e of history.slice().reverse()){
    const li=document.createElement('li');li.textContent=time(e.time)+'  '+e.text;log.append(li)
  }
}
function label(x,y,text,color='#ffedc0',bg='#10251de8',size=12){
  ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(text).width;
  rect(ctx,x-w/2-5,y-size*.8,w+10,size*1.6,bg);
  ctx.fillStyle=color;ctx.fillText(text,x,y+.3)
}
const point=(x,z)=>[(x-cx)*scale+width/2,(z-cz)*scale+height/2];
const world=(x,y)=>[(x-width/2)/scale+cx,(y-height/2)/scale+cz];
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
  scale=Math.min(width/(2*w),height/(2*h))*zoom;
  const clamp=(v,lim)=>Math.max(-lim,Math.min(lim,v));
  cx=clamp(cx,Math.max(0,w-width/(2*scale)));cz=clamp(cz,Math.max(0,h-height/(2*scale)));
  const [left,top]=point(-w,-h);
  ctx.drawImage(base,left,top,w*scale*2,h*scale*2);
  ctx.save();ctx.beginPath();ctx.rect(left,top,2*w*scale,2*h*scale);ctx.clip();
  ctx.save();ctx.translate(...point(0,0));ctx.scale(scale,scale);
  for(const b of s.buildings){
    if(b.fixed)continue;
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
  if(id==='yard'){
    const off=game.sent?Math.min(200,(s.tick-game.sent)*.22):0;
    rect(ctx,-17,off-41,16,34,'#423d36');rect(ctx,-15,off-39,12,30,'#ecbc59');
    for(let z=-37;z<-10;z+=7)rect(ctx,-14,off+z,10,3,'#425656');
  }
  for(const c of s.craters)dot(ctx,c.x,c.z,c.radius||3,'#4f3d2c98','#b08c5f',1);
  for(const sm of s.smokes)dot(ctx,sm.x,sm.z,sm.radius||18,'#dbded2c4');
  ctx.restore();
  if(id==='veyra')label(...point(0,0),'KEEP  ×','#eddcc2','#392e22ef',width<550?10:13);
  for(const v of Object.values(sites)){
    if(id==='orchard'&&!markers.includes(v.id)||v.id==='T'&&!markers.includes(v.id))continue;
    const [x,y]=point(v.x,v.z),r=v.radius*scale,held=game.held(v.id);
    const color=held?'#8ad9fc':v.contested?'#ff886a':markers.includes(v.id)?'#ffdf7f':'#f8f1d8';
    ctx.setLineDash([5,3]);dot(ctx,x,y,r,held?'#0b77ac30':'#fff3a41f',color,2);ctx.setLineDash([]);
    label(x,y-r-10,v.id+'  '+v.name,color,'#12251eeb',width<500?10:12);
  }
  const chosen=picked(),alive=s.units.filter(u=>u.alive&&(u.faction==='orelia'||u.spottedByOrelia));
  for(const u of alive){
    if(u.faction!=='orelia')continue;
    const route=ghost.get(u.id)||u.waypoints;
    if(!route.length)continue;
    if(!chosen.includes(u)){
      stroke(ctx,[point(u.x,u.z),...route.map(p=>point(p.x,p.z))],'#0b4563aa',1.7,[4,4]);continue;
    }
    stroke(ctx,[point(u.x,u.z),...route.map(p=>point(p.x,p.z))],'#0c263b',2.7);
    stroke(ctx,[point(u.x,u.z),...route.map(p=>point(p.x,p.z))],'#8de1ff',1.65,[5,4]);
    const p=route.at(-1);dot(ctx,...point(p.x,p.z),3,'#8de1ff','#102839')
  }
  for(const u of alive){
    const [x,y]=point(u.x,u.z),friend=u.faction==='orelia',focus=chosen.includes(u),r=Math.min(10,Math.max(4,4*scale));
    const col=friend?'#79d6ff':'#ff8564',ink=friend?'#0b385a':'#64281f';
    if(scale>=1.25&&!u.isVehicle)for(const a of u.soldiers)if(a.alive!==false&&Number.isFinite(a.worldX))dot(ctx,...point(a.worldX,a.worldZ),1.9,col,ink,.9);
    if(focus)dot(ctx,x,y,r+4,'#14282044','#fffbd7',1.8);
    ctx.save();ctx.translate(x,y);
    if(u.isVehicle){
      ctx.rotate(-u.hullYaw);rect(ctx,-r,-1.3*r,2*r,2.6*r,ink);rect(ctx,-r+1,-1.3*r+1,2*r-2,2.6*r-2,col);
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
  if(chosen.length){
    const lead=chosen[0],[x,y]=point(lead.x,lead.z);
    label(x,y+21,team?'Detail':game.wings[selection].name,'#fff','#084166ed',width<500?10:12);
  }
  if(mark&&mark.mode!=='STOP'&&s.tick-mark.t<95)dot(ctx,...point(mark.x,mark.z),10,'#ffffff20','#ffffff',2);
  ctx.restore();
}
function focusScale(f,x=width/2,y=height/2){
  const [wx,wz]=world(x,y),n=Math.max(1,Math.min(4,zoom*f));
  cx=wx-(wx-cx)*zoom/n;cz=wz-(wz-cz)*zoom/n;zoom=n;draw();
}
field.onwheel=e=>{e.preventDefault();focusScale(e.deltaY<0?1.22:1/1.22,e.offsetX,e.offsetY)};
field.oncontextmenu=e=>e.preventDefault();
field.onpointerdown=e=>{
  if(press||game.result)return;
  field.setPointerCapture(e.pointerId);
  press={x:e.offsetX,y:e.offsetY,cx,cz,id:e.pointerId};
};
field.onpointermove=e=>{
  if(!press||press.id!==e.pointerId)return;
  const dx=e.offsetX-press.x,dy=e.offsetY-press.y;
  if(Math.hypot(dx,dy)>5)press.drag=true;
  if(press.drag){cx=press.cx-dx/scale;cz=press.cz-dy/scale;draw()}
};
field.onpointercancel=()=>press=null;
field.onpointerup=e=>{
  if(!press||press.id!==e.pointerId)return;
  const click=!press.drag;press=null;if(!click)return;
  const [x,z]=world(e.offsetX,e.offsetY);order(x,z);
};
$('#closer').onclick=()=>focusScale(1.4);
$('#farther').onclick=()=>focusScale(1/1.4);
$('#fit').onclick=()=>focusScale(.2);
$('#go').onclick=toggle;
$('#speed').onclick=()=>{rate=rate===1?2:rate===2?4:1;hud()};
$('#manual').onclick=()=>{game.action();hud();draw()};
$('#guide').onclick=()=>{
  playing=false;hud();$('#heading').textContent=fields[id][1];
  const body=$('#body');body.replaceChildren();
  for(const text of [fields[id][2],fields[id][3],
    'Choose a formation and tap a named site or open ground. Move keeps going under fire. Advance stops to engage. Fire aims from the current position. Select individual teams to leave a guard behind.',
    'Queue orders while paused. Press Start to execute. Blue teams are yours. Red teams appear when spotted. Tap a destination button for precise orders on a phone.',
    'Prototype using Contact Front combat. These are separate trials without campaign saves. Switching maps or restarting discards this battle.']){
    const p=document.createElement('p');p.textContent=text;body.append(p)
  }
  $('#dialog').showModal();
};
$('#ok').onclick=()=>$('#dialog').close();
function switchMap(next){
  if(!game.result&&(game.s.tick||game.queued.length)){
    playing=false;hud();if(!confirm('Discard this trial and start '+fields[next][1]+'?'))return;
  }
  openMap(next)
}
$('#reset').onclick=()=>switchMap(id);
$('#again').onclick=()=>openMap(id);
$('#next').onclick=()=>openMap(Object.keys(fields)[(Object.keys(fields).indexOf(id)+1)%4]);
for(const b of $$('nav button'))b.onclick=()=>switchMap(b.dataset.id);
for(const b of $$('[data-mode]'))b.onclick=()=>{
  mode=b.dataset.mode;if(mode==='STOP')order(0,0);
  else{$('#feedback').textContent=b.textContent+' · choose a destination.';hud()}
};
window.addEventListener('keydown',e=>{
  if($('#dialog').open||e.repeat||e.target.closest('button,summary,select'))return;
  if(e.code==='Space'){e.preventDefault();toggle()}
  if(/^[1-6]$/.test(e.key))$('#groups').children[+e.key-1]?.click()
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){playing=false;hud()}});
function loop(now){
  const dt=Math.min(100,Math.max(0,now-lastTick));lastTick=now;
  if(playing){
    debt+=dt*rate*engine.SIM_TICK_RATE/1000;
    let ticks=0;
    while(debt>=1&&ticks<14&&!game.result){
      ghost.clear();game.step();debt--;ticks++;
      for(const e of game.s.events)if(e.type==='TRACER'||e.type==='EXPLOSION')effects.push({...e,born:game.s.tick});
    }
    effects=effects.filter(e=>game.s.tick-e.born<=(e.type==='TRACER'?4:10));
    hud();draw();
  }
  requestAnimationFrame(loop)
}
new ResizeObserver(draw).observe(field);
openMap(Object.hasOwn(fields,window.trialMap)?window.trialMap:'veyra');
requestAnimationFrame(loop);
