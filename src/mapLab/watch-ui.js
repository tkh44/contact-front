// Private practice only. A viewer can step off the film and keep the
// existing simulation, order history and ordinary retries at any point.
let show=null;
function leaveShow(){
  if(!show)return;
  show=null;
  document.body.removeAttribute('data-show');
  $('#show').hidden=true;$('#seeking').hidden=true;
  $('#guide').textContent='Briefing';
  $('#key span:nth-child(3)').lastChild.textContent='Objective';
  $('#reset').textContent='Restart';
  $('#go').disabled=false;
  $('#speed').disabled=false;
  $('#routeBook').disabled=false;
  $('#reset').disabled=false;
  $('#guide').disabled=false;
}
function showWheel(n){
  if(journey.on)return;
  openMap('estate',n===24?24:18);
  skipHoof();
  show={both:true,route:true,scene:-1,caption:'',pending:null};
  $('#show').hidden=false;
  document.body.setAttribute('data-show','');
  $('#watchOther').textContent=size===18?'Watch 24 teams':'Watch 18 teams';
  $('#watchOther').onclick=()=>showWheel(size===18?24:18);
  const lens=$('#bothSidesView');
  lens.setAttribute('aria-pressed','true');lens.textContent='Both sides';
  lens.onclick=()=>{
    show.both=!show.both;lens.setAttribute('aria-pressed',show.both);
    lens.textContent=show.both?'Both sides':'Field view';draw();
  };
  $('#guideLines').setAttribute('aria-pressed','true');
  $('#guideLines').onclick=()=>{
    show.route=!show.route;
    $('#guideLines').setAttribute('aria-pressed',show.route);draw();
  };
  $('#guide').textContent='Guide';
  $('#key span:nth-child(3)').lastChild.textContent='Plan';
  $('#routeName').textContent='The Wheel   /   '+size+' teams';
  $('#take').onclick=takeWheel;
  $('#reset').textContent='Rewind';
  const {marks,end}=cuts[size];
  $$('#jump button').forEach((b,i)=>{
    b.onclick=()=>seekTo(marks[i]);
    if(!b.children.length){
      const label=b.textContent;b.replaceChildren();
      const number=document.createElement('span'),name=document.createElement('b');
      number.textContent=['A → B','B → C','C → D','D → A'][i];
      name.textContent=label;b.append(number,name);
    }
    if(i===3)b.querySelector('span').textContent='B + D → A';
    b.title=time(marks[i]/30)+' · '+b.querySelector('b').textContent;
  });
  const slider=$('#scrub');
  slider.max=end;
  slider.oninput=()=>{
    playing=false;debt=0;$('#go').textContent='Watch';
    $('#runtime').textContent=time(Number(slider.value)/30);
  };
  slider.onchange=()=>seekTo(Number(slider.value));
  $('#leaveSeek').onclick=stopSeeking;
  $('#program').textContent='Gold marks the plan. Green trails show where teams actually moved. Take command at any time to finish the battle in practice.';
  document.title='Fort Veyra · The Wheel · '+size+' teams';
  rate=8;cx=cz=0;zoom=1;
  deskReset();window.scrollTo(0,0);
  hud();draw();
}
function showBrief(){
  const body=openLedger('The four turns');
  addLine(body,'Veyra used to be a Sunday outing. The keep is rubble. Both the courtyard wall and the outer moat are impassable. To get behind the enemy you have to go the long way round.');
  addLine(body,'Press Watch to run the actual battle. The arrows show the intended maneuver. Teams take their own paths around buildings. Tap Route to hide the arrows. Drag the ground to pan when zoomed in.');
  addLine(body,'Tap a chapter or move the time bar to rebuild the battle at that moment. Taking command keeps every position, injury and earlier order. At Return you will have the switchboard and a free choice of who to send back.');
  addLine(body,'At 18 two tanks turn west under smoke while Reserve comes up the arcade. At 24 the tanks get an 80-second head start before Line and Mobile turn. Both films follow the second tank around all four sectors. Compare them with Watch '+(size===18?'24':'18')+' teams. Changing the cast restarts this exercise.');
}
function stopSeeking(){
  if(!show)return;
  show.pending=null;$('#seeking').hidden=true;hud();draw();
}
async function seekTo(tick){
  if(!show||show.pending||!Number.isInteger(tick))return;
  playing=false;debt=0;
  const turn={};
  show.pending=turn;
  $('#seeking').hidden=false;
  $('#seekLabel').textContent='Replaying to '+time(tick/30);
  $('#seekProgress').value=0;
  hud();
  try{
    const next=await seekWheel(engine.battle,size,tick,async(at,end)=>{
      $('#seekProgress').value=100*at/end;
      await new Promise(resolve=>setTimeout(resolve,0));
      return show?.pending===turn;
    });
    if(!next||show?.pending!==turn)return;
    game=next;ghost.clear();effects=[];mark=null;team=null;selection=0;shown='';
    show.scene=-1;show.caption='';
    $('#debrief').hidden=true;
    zoom=1;cx=cz=0;
    stopSeeking();
  }catch{
    if(show?.pending!==turn)return;
    stopSeeking();
    $('#watchNews').textContent='Replay interrupted. The last position is still here.';
  }
}
function takeWheel(){
  if(!show||show.pending)return;
  if(game.result){seekTo(cuts[size].marks[3]);return}
  playing=false;rate=1;debt=0;press=null;
  selection=game.recall&&size===24?5:game.recall?4:game.gardens?1:0;
  leaveShow();routeHeader();shown='';
  ghost=engine.projectRoutes(game.s,game.queued);
  $('#feedback').textContent=game.recall&&!game.backAt?'Your call. Bring troops up to A. Keep B and D guarded.':
    'You have the column. Previous orders are still in effect.';
  deskReset();window.scrollTo(0,0);hud();draw();
}
function watchHud(){
  const {s,column,result}=game,{marks,end}=cuts[size];
  const scene=sceneOf(size,s.tick),next=s.tick>=end;
  const waiting=!!show.pending;
  const ended=!!result||next;
  if(ended)playing=false;
  $('#clock').textContent=time(s.tick/30);
  $('#speed').textContent=rate+'×';
  for(const el of $$('#show button,#scrub,#go,#reset,#guide,#routeBook,#speed'))el.disabled=waiting;
  $('#go').textContent=ended?'Replay':playing?'Pause':'Watch';
  $('#status').textContent=waiting?'Seeking':ended?result||'End':playing?'Live':'Paused';
  $('#take').textContent=ended?'Try the return':'Take command';
  if(!waiting)$('#scrub').value=s.tick;
  $('#runtime').textContent=time(end/30);
  $('#scrub').setAttribute('aria-valuetext',time(s.tick/30)+' of '+time(end/30));
  if(show.scene!==scene){
    show.scene=scene;
    $$('#jump button').forEach((b,i)=>b.setAttribute('aria-pressed',i===scene));
    selection=[0,size===18?1:5,1,size===18?4:5][scene];
  }
  const caption=ended?'end':game.followAt&&s.tick>=game.followAt?'second':s.tick>=game.alarm&&game.alarm&&scene===2?'alarm':String(scene);
  if(caption!==show.caption){
    show.caption=caption;
    const [title,story]={
      '0':['Give up the court','Leave the bronze horse. Line and Armor fall south under the arcade. Vesk needs the road and sends his men after them.'],
      '1':['Turn at the stables',size===18?'Screen keeps the stable yard. Armor turns through the coach doors. Reserve stays behind to let the last rifles in.':'Mobile is already among the lime trees. Armor is still clearing the stables. Six extra teams buy a head start on the long road round.'],
      '2':['Through the gardens','Armor turns north, behind the escort. The switchboard at D controls the road home. The enemy needs the same road for three tractors.'],
      alarm:['The arsenal bell','Three tractors are trying to reach the ramp. Stop two and the second gun stays put at Laurel Gate. Hold the switchboard for fifteen seconds.'],
      '3':['Back to the hoof',size===18?'Two tanks turn west under smoke. Line and Reserve attack from the south. The carrier stays at D.':'Send the tanks through D and across the north road. Let them get a head start. Screen and Reserve stay at the stables.'],
      second:['Up the arcade','Line turns north, Mobile heads for the court. The second tank is still trying to get through the guns on the north road.'],
      end:['The hospital road',game.message+' '+game.veyra?.disabled+' of 3 tractors stopped. The second gun will stay at the Citadel.']
    }[caption];
    $('#nowTitle').textContent=title;$('#nowStory').textContent=story;
  }
  const decision=$('#decision');
  decision.hidden=ended||s.tick!==marks[3]||playing;
  if(!decision.hidden)decision.textContent='No return order yet. Take command to choose your own counterattack.';
  const latest=game.history.at(-1);
  $('#watchNews').textContent=time(latest.time)+'   /   '+latest.text;
  $('#watchTeams').textContent=game.blue().length+' / '+size+' available';
  const circuit=game.circuit[1].times;
  const log=$('#roundTrip');
  if(log.dataset.index!==String(circuit.length)||log.dataset.size!==String(size)){
    log.dataset.index=circuit.length;log.dataset.size=size;
    const name=document.createElement('b');name.textContent='TANK 2';
    log.replaceChildren(name);
    for(const [i,letter] of [...'BCDA'].entries()){
      const t=document.createElement('span');t.textContent=letter+' '+(circuit[i]?time(circuit[i]/30):'—');
      if(circuit[i])t.dataset.in='true';
      log.append(t);
    }
  }
  const tugs=$('#watchTugs');
  if(!tugs.children.length)for(let j=0;j<3;j++)tugs.append(document.createElement('span'));
  for(const [i,a] of column.entries()){
    tugs.children[i].textContent=(i+1)+' · '+motorStatus[a.state];
    tugs.children[i].dataset.state=a.state;
  }
}
// Staff arrows for the viewer. The command camera still draws the real
// order previews when the viewer leaves the demonstration.
function drawManeuver(){
  const n=show.scene,trailWidth=Math.min(5,scale*5);
  if(n<0)return;
  const arrow=(pts,bright)=>{
    const path=pts.map(pair=>point(...pair));
    const edge=bright?'#322411df':'#2920157a',paper=bright?'#ffe394':'#ffecb99c';
    const w=Math.max(2.3,Math.min(5.5,scale*6));
    stroke(ctx,path,edge,w+2.3);
    stroke(ctx,path,paper,w,bright?[]:[7,4]);
    const [x,y]=path.at(-1),[a,b]=path.at(-2);
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(y-b,x-a));
    for(const [col,weight] of [[edge,w+3.2],[paper,w]]){
      stroke(ctx,[[-w*3.6,-w*2.7],[0,0],[-w*3.6,w*2.7]],col,weight);
    }
    ctx.restore();
  };
  const segments=[
    [[-405,-317],[-367,-216],[-370,198],[-416,318]],
    [[-328,409],[-202,412],[195,416],[315,418]],
    [[401,336],[430,236],[430,-218],[403,-311]],
    [[-403,320],[-324,151],[-325,-194],[-399,-315]]
  ];
  for(const [i,pts] of segments.entries()){
    if((!n&&game.s.tick===0&&i<3)||i===n)arrow(pts,n===i);
  }
  if(game.track)for(const u of game.s.units){
    const friendly=u.faction==='orelia';
    if(!u.alive||!friendly&&!show.both)continue;
    const trace=game.track.get(u.id);
    if(!trace?.length||Math.hypot(trace[0][0]-u.x,trace[0][1]-u.z)<8)continue;
    const line=trace.map(([x,z])=>point(x,z)).concat([point(u.x,u.z)]);
    stroke(ctx,line,friendly?'#141815be':'#661c10bd',Math.max(2,trailWidth));
    stroke(ctx,line,friendly?'#b9e1a7eb':'#ff906bd8',Math.max(1,trailWidth*.5));
  }
  if(n===3||!game.s.tick)arrow([[320,-412],[198,-440],[-216,-441],[-320,-417]],n===3);
}

function labelPursuit(claimed){
  if(show.scene<0)return;
  const key=show.scene===0?'Vanguard':'Escort';
  const index=game.wings.findIndex(w=>!w.friendly&&w.name===key);
  if(index<0)return;
  const lead=game.inPlay(index)[0];
  if(!lead)return;
  const [x,y]=point(lead.x,lead.z);
  const shift=[-23,23,-42,42].find(d=>y+d>14&&y+d<height-25&&
    claimed.every(([a,b,w])=>Math.abs(a-x)>w+35||Math.abs(b-y-d)>21));
  if(!shift||x<35||x>width-35)return;
  stroke(ctx,[[x,y],[x,y+shift]],'#762917',1.6);
  label(x,y+shift,key,'#ffe3cb','#742713f2',width<500?10:12);
}
