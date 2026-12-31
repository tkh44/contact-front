// 06 / The keeper’s directions. Every plotted line remains an ordinary order.
let fortSlip=null,hoofIntro=0,signalStops=false;
const motorStatus={Parked:'Waiting',Moving:'Running',Clear:'Escaped',Hit:'Disabled',Taken:'Captured'};
function wheelStart(){
  signalStops=false;hoofIntro=0;
  document.body.toggleAttribute('data-wheel',!!game.estate);
  $('#wheelDesk').hidden=!game.estate;
  if(!game.estate)return;
  $('#council').onclick=wheelCouncil;
  $('#backToYard').onclick=wheelRetry;
  $('#intercept').onclick=wiretap;
  $('#completeWheel').onclick=()=>{
    if(size!==24){sendBack(size===18,true);return}
    if(!game.longTurn())return;
    ghost=engine.projectRoutes(game.s,game.queued);
    $('#feedback').textContent='Tanks via D. Start when ready. In 80 seconds you can call Line and Mobile.';
    hud();draw();
  };
  $('#retake').onclick=()=>sendBack(false);
  $('#relieve').onclick=()=>sendBack(true);
  if(!lowMotion.matches){hoofIntro=performance.now();zoom=4;cx=-412;cz=-409}
}
function fallBack(now){
  const t=Math.min(1,Math.max(0,(now-hoofIntro-350)/1400)),k=1-t*t*(3-2*t);
  zoom=1+3*k;cx=-412*k;cz=-409*k;
  if(t>=1)hoofIntro=0;
  draw();
}
function skipHoof(){
  if(hoofIntro){hoofIntro=0;zoom=1;cx=cz=0;draw()}
}
document.addEventListener('pointerdown',skipHoof,true);
document.addEventListener('keydown',skipHoof,true);
function wheelPlan(choice){
  if(!game.estate||!game.plan(choice))return;
  practice=true;ghost=engine.projectRoutes(game.s,game.queued);
  selectWing(1);zoom=1;cx=0;cz=0;
  $('#feedback').textContent='Opening plotted. Edit orders or press Start. Try 4× or 8×.';
  hud();draw();
}
function wheelCouncil(){
  const body=openLedger('Through the coach doors');
  addLine(body,'“Actual, they’re coming down after us.”\n“How many?”\n“I’ll tell you when I see the end.”','pumpSlip');
  const extended=size>=18;
  const stop=choose(body,'Pause for reports',[[0,'Switchboard only'],[1,'Stables, engines and switchboard']],signalStops?1:0);
  const option=(choice,name,text)=>{
    button(body,name,()=>{
      signalStops=stop.value==='1';$('#dialog').close();wheelPlan(choice);
    }).className='full';
    addLine(body,text);
  };
  option('guard','Plot the retreat','Line falls back to B. Armor goes B → C → D. Screen keeps the stables.'+
    (extended?' Hold Reserve there until the recall.':' Bring Line back up the arcade on the recall.'));
  option('fountain','Take the fountain walk','Keep the stable guard. Armor turns up the outer path at C. Guns follow the avenue. The two columns can arrive at different times.');
  if(extended)option('wheel','Send Reserve east','Put the extra vehicles through the gardens. Vesk might see them before your armor can catch up.');
  option('stand','Hold the court','Line stays at the hoof. Send Armor directly to D past both anti-armor positions. Guns approach through C.');
  addLine(body,'You can change any part of an opening. The four camera buttons move your view without giving orders.');
}
function stopOnBell(){
  if(game.followAt===game.s.tick&&!game.backAt&&!game.result){
    $('#feedback').textContent='Call Line and Mobile now or change your orders.';
    return true;
  }
  if(!signalStops||game.result||game.recall===game.s.tick)return false;
  if(game.s.tick!==game.alarm&&game.s.tick!==game.regrouped)return false;
  const yard=game.regrouped===game.s.tick;
  $('#feedback').textContent=yard?'Paused at the stables. Check the guard before pressing Start.':
    'Engines running. Check Three tractors before pressing Start.';
  return true;
}
function wheelRetry(){
  const body=openLedger('Return to the estate');
  addLine(body,'Restore the exact column and ground at a report. Orders given after that moment will be lost.');
  const reports=[['yard',game.regrouped,'First regroup'],['bell',game.alarm,'Arsenal alarm'],['recall',game.recall,'Switchboard']];
  for(const [key,t,name] of reports.sort((a,b)=>a[1]-b[1])){
    if(t&&(!game.result||t<game.s.tick))button(body,time(t/30)+' · '+name,()=>retryAt(key)).className='full';
  }
}
function sendBack(withReserve,flank=false){
  if(!game.countermarch(withReserve,flank))return;
  ghost=engine.projectRoutes(game.s,game.queued);
  $('#feedback').textContent=flank?
    'Tanks west to A. Keep a guard at D. '+(game.screenedGallery?'Smoke plotted over the gallery.':'No smoke available.'):'Return plotted. Screen stays at B. Armor keeps D. Review and press Start.';
  hud();draw();
}
function wheelHud(){
  const {s,column,regrouped,alarm,recall,nextTruck,result}=game;
  $('#backToYard').hidden=![regrouped,alarm,recall].some(t=>t&&(!result||t<s.tick));
  $('#watchWheel').hidden=journey.on||!size||size<18||!!(s.tick||playing||game.orders.length);
  $('#council').hidden=!!(s.tick||playing||game.orders.length);
  $('#returnRoad').hidden=!recall||!!result||playing;
  $('#relieve').hidden=size<18||!game.inPlay(4).length;
  $('#retake').textContent=size===24?'Line + Mobile to A':'Line to A';
  $('#relieve').textContent='Include Reserve';
  if(recall&&!playing&&!result)$('#report').textContent='The escort is turning back. Hold D and B. Pick a force for A or give your own orders.';
  $('#retake').disabled=$('#relieve').disabled=game.backAt===s.tick&&game.orders.length>=game.backOrders;
  const loop=$('#completeWheel');
  loop.hidden=!recall||!!result||playing||(size===24?
    !!game.followAt||!!game.backAt||!game.northDetachment().length:!game.readyToTurn().length);
  if(game.followAt&&!game.backAt&&!result){
    $('#report').textContent=game.followAt>s.tick?'Tanks ordered via D. Next call in '+Math.ceil((game.followAt-s.tick)/30)+' seconds.':'The tanks have a head start. Send Line and Mobile to A or change the plan.';
  }
  loop.disabled=$('#retake').disabled;
  loop.textContent=size===24?'Close the wheel · tanks first':'Close the wheel · tanks west from D';
  const stopped=column.filter(a=>['Hit','Taken'].includes(a.state)).length;
  $$('#park span').forEach((item,i)=>{
    const a=column[i];item.textContent=(i+1)+' · '+motorStatus[a.state];item.dataset.state=a.state;
  });
  $('#dispatchClock').textContent=nextTruck?'Next departure in '+Math.ceil((nextTruck-s.tick)/30)+'s':
    game.openRoad===false?['Enemy gun moves on contact.','Enemy gun waits for the bridge.','Enemy gun stays at the Citadel.'][Math.min(stopped,2)]:alarm?'Watch the ramp at D.':'Stop two to keep the gun off the road.';
  if(game.veyra)$('#next').textContent='Read orders';
  if(result==='Withdrawal'&&regrouped)$('#again').textContent='Retry stables';
}
function wheelBrief(body){
  addLine(body,'3:10 PM   /   VEYRA\nTwo carriers left of the horse. One right. Another one coming under the arch.','pumpSlip');
  addLine(body,'Open Survey beside Fit to see the ground without troops. Pick a quarter to preview the first tank’s path. Stables gives the direct route. Gardens sends it round by the fountain.');
  addLine(body,'The bronze hoof in A is all the shelling left. The outer wall has collapsed into the ditch. Nobody can cross it or the ruin at the center. Give the enemy the court if you want them to chase you south.');
  addLine(body,'When the escort returns, draw a front across the North Court. At 18 send Reserve with Line up the arcade. At 24 try calling Mobile from the arsenal instead. Leave troops at both B and D. You can reverse the arrows to keep guns facing the pursuit as you fall back.');
  if(size===24)addLine(body,'Close the wheel keeps the original tanks moving via D, then west toward the court. An 80-second head start gives them room. At the next pause send Line and Mobile to A. If you want them to go sooner, you can send them at any time.');
  else addLine(body,'Close the wheel becomes available when at least one of the original tanks is inside D and ready. It sends tanks west from the arsenal and Line north from the stables. Reserve goes too at 18. Check the guard at D. If there is smoke left it covers the gallery.');
  addLine(body,'Three unarmed tractors are parked at D in addition to the combat teams. Stop any two to keep a gun off the carriage road in 07. Open Three tractors to see the stolen dispatch slip. You have two air strikes to spend anywhere inside the walls.');
}
function serials(body,slip){
  const lines=slip.tractors.map(r=>r.call+'   '+motorStatus[r.state].padEnd(10)+' '+time(r.end/30));
  addLine(body,'VEYRA   /   RECOVERY SECTION\n'+lines.join('\n')+'\n\n'+towOrder(slip.disabled),'pumpSlip');
}
function wiretap(){
  const body=openLedger('The recovery section');
  if(game.veyra){serials(body,game.veyra);return}
  addLine(body,'A carbon copy from the workshop. The three numbers are where they parked. The ramp goes under the eastern wall.','pumpSlip');
  rampPrint(body);
  addLine(body,'The first tractor moves when your troops approach the arsenal or an explosion alerts the east watch. The other drivers follow at 45-second intervals. Taking the switchboard stops any that are still parked. Those on the road keep moving.');
  const off=game.s.factions.orelia.offmap;
  const ready=!game.result&&off.he&&off.heCooldown<=0&&!game.queued.some(q=>q.strikeKind==='he');
  addLine(body,'Air strikes · '+off.he+(off.heCooldown>0?'   /   Ready in '+Math.ceil(off.heCooldown)+'s':'')+
    '\nA strike takes several seconds. Aim ahead of a moving tractor. An early raid can send the others out before the tanks arrive.');
  const target=(text,x,z)=>{
    const b=button(body,text,()=>{
      $('#dialog').close();zoom=2.05;cx=406;cz=-413;mode='BOMB';order(x,z,false);
    });
    b.className='full';b.disabled=!ready;
  };
  for(const a of game.column){
    if(!a.end&&!a.sent)target('Strike bay '+(a.i+1),a.x,a.z);
    else addLine(body,a.call+' · '+motorStatus[a.state],'plate');
  }
  if(game.openRoad!==false)target('Strike the ramp',...game.ramp.at(-1));
  addLine(body,'One tractor down delays the second gun until the stone bridge. Two leave it at the Citadel. Keep the aircraft for the guns on the high road if you prefer.');
}
function rangerOrder(){
  const body=openLedger('The horse');
  addLine(body,game.pursuit?'On the way back into the court, a voice you last heard under the arcade asks where the hell the horse is.':
    'The relief gets to the court. A driver leans out of his hatch and asks where the hell the horse is.');
  addLine(body,'“You’re standing on him.”','pumpSlip');
  hoofPrint(body);
  addLine(body,'Someone has taken a rubbing of the hoof for the boy at the stand. On the other side of the paper are the orders for the gun train.');
  for(const [i,tank] of game.circuit.entries()){
    if(tank.times.length===4)addLine(body,'Tank '+(i+1)+' · full circuit from the court\n'+tank.times.map((t,k)=>'BCDA'[k]+' '+time(t/30)).join('  '),'plate');
  }
  serials(body,game.veyra);
  button(body,'07 · Break the Line',()=>{
    gateOrder={support:gateOrder.support,...structuredClone(game.veyra)};
    $('#dialog').close();advanceTo('gate');
  }).className='full';
}
