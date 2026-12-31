// Tutorial hints observe the same player orders as the battlefield. A click
// uses an existing control, never a separate simulation or scripted outcome.
const roleName=name=>game.light?morningRole(name):name;
let guided=true,lessonTarget=null,lastHint=null;
function setupFieldControls(){
  const wide=matchMedia('(min-width: 1000px)');
  const controls=$('.bar');
  function layout(){
    if(wide.matches&&document.body.hasAttribute('data-run')){
      $('#strength').before(controls);
    }else $('#board').prepend(controls);
  }
  new MutationObserver(layout).observe(document.body,{attributes:true,attributeFilter:['data-run']});
  wide.addEventListener('change',layout);
  layout();
  $('#orderPanel').onclick=()=>{
    const closed=document.body.toggleAttribute('data-map-only');
    $('#orderPanel').setAttribute('aria-expanded',!closed);
  };
  function setGuidance(on){
    guided=on;hud();draw();
  }
  $('#rally').onclick=()=>{
    const ids=junctionTeams();
    if(!ids.length)return;
    mode='MOVE';append=false;
    order(game.sites.J.x,game.sites.J.z,false,ids);
  };
  $('#cueDismiss').onclick=()=>setGuidance(false);
  $('#coachToggle').onclick=()=>setGuidance(!guided);
  $('#cueAction').onclick=()=>{
    if(lastHint&&!lastHint.disabled)lastHint.click();
  };
}
function lessonPause(phase,manual){
  if(!journey.on||!guided||game.result||!game.light)return;
  if((phase!==game.phase&&[1,2].includes(game.phase))||(!manual&&game.manual)){
    playing=false;debt=0;press=null;deskReset();
    $('#feedback').textContent='';
    if(following)morningCamera();
  }
}
// Leave the mortar in the rear and preserve independent orders given
// since the truck was waved through, including both possible guards.
function junctionTeams(){
  return game.wings.slice(0,5).flatMap((_,i)=>game.inPlay(i))
    .filter(u=>!u.immobilized&&!u.crewOut&&!['Routed','Panicked'].includes(u.moraleState)&&
      !game.orders.some(o=>o[0]>=game.wagon&&o[4]!=='SMOKE'&&o[1].includes(u.id)))
    .map(u=>u.id);
}
function nextOrder(){
  const {phase,queued,orders,sites}=game;
  const target=k=>'#targets [data-site="'+k+'"]';
  const wing=i=>'#groups [data-wing="'+i+'"]';
  const start=['Start to carry out orders','#go'];
  const moving=(i,k)=>{
    const last=orders.findLast(o=>game.wings[i].ids.some(id=>o[1].includes(id))&&o[4]!=='SMOKE');
    return last&&['MOVE','ATTACK_MOVE'].includes(last[4])&&
      Math.hypot(last[2]-sites[k].x,last[3]-sites[k].z)<=sites[k].radius;
  };
  const underway=()=>playing?null:start;
  if(phase===0){
    if(moving(0,'W'))return underway();
    return ['Move rifles to the low wall',target('W'),'W'];
  }
  if(phase===1){
    if(orders.some(o=>o[4]==='SMOKE'&&game.s.tick-o[0]<150))return underway();
    if(queued.some(q=>q.strikeKind==='smoke')||game.safeTicks)return underway();
    if(!$('#modes [data-mode="SMOKE"]').disabled){
      return mode==='SMOKE'?['Smoke the mill window',target('M'),'M']:['Select smoke to screen the road','[data-mode="SMOKE"]','M'];
    }
    if(game.s.smokes.length)return underway();
    if(mode!=='MOVE')return ['Select Move','[data-mode="MOVE"]'];
    return moving(selection,'A')?underway():['Move to the apple tree',target('A'),'A'];
  }
  if(phase===2){
    if(game.manual)return ['Wave the truck through','#manual'];
    if(game.safeTicks)return underway();
    if(!game.inPlay(3).some(u=>!u.immobilized)){
      if(orders.some(o=>o[4]==='SMOKE'&&game.s.tick-o[0]<150))return underway();
      if(!$('#modes [data-mode="SMOKE"]').disabled)
        return mode==='SMOKE'?['Smoke the gun at the sheets',target('S'),'S']:['Select smoke','[data-mode="SMOKE"]','S'];
      if(!game.inPlay(2).length||moving(2,'D'))return underway();
      if(selection!==2||mode!=='MOVE'||append)return ['Select scouts to spot the gun',wing(2),'D'];
      return ['Send scouts to the ditch',target('D'),'D'];
    }
    if(moving(3,'S'))return underway();
    if(selection!==3)return ['Select the tank to flank the gun',wing(3)];
    if(mode!=='MOVE')return ['Select Move','[data-mode="MOVE"]'];
    if(!moving(3,'H')&&!game.seenHives)return ['Move the tank to the hives',target('H'),'H'];
    if(!append&&!game.seenHives)return ['Add a waypoint past the hives','#append'];
    return ['Flank the gun at the sheets',target('S'),'S'];
  }
  if(game.through&&!game.posted('N')&&!game.posted('P')&&!game.rollCall().some(r=>r.lane&&!r.problem)){
    if(!game.orders.some(o=>o[0]>=game.wagon&&o[4]!=='SMOKE')&&game.inPlay(3).some(u=>!u.immobilized)){
      if(selection!==3||mode!=='MOVE'||append)return ['Select the tank to guard the north road',wing(3),'N'];
      return ['Send the tank to guard the north road',target('N'),'N'];
    }
    return ['Assign a guard to a hill road','#hillPost'];
  }
  if(!game.held('J')&&!game.counter&&!$('#rally').hidden)
    return [$('#rally').textContent,'#rally','J'];
  return underway();
}
function lessonHud(){
  const on=game.light&&!game.result&&!show;
  const rally=$('#rally');
  const count=on&&game.phase>=3&&!playing?junctionTeams().length:0;
  rally.hidden=!count;
  if(count)rally.textContent='Send '+count+(count===1?' team':' teams')+' to the junction';
  const hint=on&&guided&&!playing?nextOrder():null;
  const control=hint&&$(hint[1]);
  if(lastHint!==control){
    lastHint?.removeAttribute('data-hint');
    control?.setAttribute('data-hint','');
    lastHint=control;
  }
  lessonTarget=control?hint[2]:null;
  $('#fieldCue').hidden=!control;
  if(control&&$('#cueAction').textContent!==hint[0])$('#cueAction').textContent=hint[0];
  const toggle=$('#coachToggle');
  toggle.hidden=!on;
  if(on){
    if(toggle.ariaPressed!==String(guided))toggle.setAttribute('aria-pressed',guided);
    const text=guided?'Turn off guidance':'Turn on guidance';
    if(toggle.textContent!==text)toggle.textContent=text;
  }
}
function drawLessonMarker(){
  if(!lessonTarget)return;
  const site=game.sites[lessonTarget];
  const [x,y]=point(site.x,site.z);
  const radius=Math.max(10,scale*site.radius);
  const near=game.phase===0;
  if(!near){
    // Frame the suggested site without covering its terrain or its label.
    const r=Math.max(12,Math.min(64,radius));
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const a=x+r*sx,b=y+r*sy,len=Math.min(12,r*.5);
      const bracket=[[a-len*sx,b],[a,b],[a,b-len*sy]];
      stroke(ctx,bracket,'#141611ce',5);
      stroke(ctx,bracket,'#ffda75',2.5);
    }
    return;
  }
  ctx.beginPath();ctx.ellipse(x,y,radius,radius*.85,0,0,Math.PI*2);
  ctx.fillStyle='#ffc25820';ctx.fill();
  const unit=picked()[0];
  if(!unit)return;
  const [a,b]=point(unit.x,unit.z),d=Math.hypot(x-a,y-b);
  if(d<radius+48)return;
  ctx.save();ctx.translate(a,b);ctx.rotate(Math.atan2(y-b,x-a));
  const end=d-8;
  const path=[[28,0],[end,0]],tip=[[end-12,-7],[end,0],[end-12,7]];
  for(const line of [path,tip]){
    stroke(ctx,line,'#171811ab',5);
    stroke(ctx,line,'#ffda75',2.4,line===path?[6,6]:[]);
  }
  ctx.restore();
}
