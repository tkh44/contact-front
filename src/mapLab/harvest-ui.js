let deploying=false,plainIntro=0,districtRoll=null;
function plainStart(){
  plainIntro=0;deploying=false;
  document.body.removeAttribute("data-staging");
  document.body.toggleAttribute('data-plain',!!game.plain);
  $('#plainDesk').hidden=!game.plain;
  if(!game.plain)return;
  farmStart();
  $('#staging').onclick=()=>{
    deploying=!deploying;mode='MOVE';team=null;append=false;zoom=1;cx=cz=0;
    $('#feedback').textContent=deploying?'Choose a wing and tap a vacant spot in the green strip.':'Ready to plot orders.';
    hud();draw();
  };
  $('#undoPad').onclick=()=>{if(game.restoreWing()){hud();draw()}};
  $('#playbook').onclick=plansAtDawn;
  $('#swing').onclick=()=>{
    if(game.answer()){
      ghost=engine.projectRoutes(game.s,game.queued);
      $('#feedback').textContent='Center via G to N. East to E. Other wings to N. Review and press Start.';
      hud();draw();
    }
  };
  $('#dustRetry').onclick=()=>{
    const body=openLedger('Engines at the elevator');
    addLine(body,'Restore the battle when the first reserve moved. Later orders will be discarded.');
    button(body,time(game.commitAt/30)+' · Restore first signal',()=>retryAt('dust')).className='full';
  };
  $('#feedback').textContent='Choose an opening or give separate orders to each wing.';
  if(!lowMotion.matches){plainIntro=performance.now();zoom=2.8;cx=-7;cz=172}
}
function openWheat(now){
  const t=Math.min(1,Math.max(0,(now-plainIntro-160)/1290)),k=1-t*t*(3-2*t);
  zoom=1+1.8*k;cx=-7*k;cz=172*k;
  if(t>=1)plainIntro=0;
  draw();
}
function stopWheat(){
  if(plainIntro){plainIntro=0;zoom=1;cx=cz=0;draw()}
}
document.addEventListener('pointerdown',stopWheat,true);
document.addEventListener('keydown',stopWheat,true);
function stageWing(x,z){
  const name=game.wings[selection].name;
  const ok=game.deploy(selection,Math.round(x),Math.round(z));
  $('#feedback').textContent=ok?name+' in place. Select another wing or finish deployment.':'Keep the whole wing in the green strip, clear of other teams.';
  $('#startLine').textContent=ok?name+' in place. Move another wing or choose Done.':'No room for '+name+' there. Try another position.';
  hud();draw();
}
function harvestReady(){
  if(game.card){$('#feedback').textContent='The farm order. Cover the road and release the valley teams.';return}
  $('#feedback').textContent='Reserve in motion. Change orders or Start to continue.';
}
function plainHud(){
  document.body.toggleAttribute("data-staging",deploying);
  const {s,orders,committed,columns,sites}=game;
  const planning=!s.tick&&!orders.length&&!playing;
  $('#staging').hidden=!planning;$('#staging').textContent=deploying?'Done':'Deploy wings';
  $('#playbook').hidden=!planning||deploying;
  $('#undoPad').hidden=!game.past.length||!planning;
  $('#startLine').hidden=!deploying;
  if(!deploying)$('#startLine').textContent='Pick a wing, then tap the green strip to reposition it.';
  $('#swing').hidden=playing||committed!=='W'||!!game.result;
  $('#swing').disabled=game.lastTurn===s.tick&&orders.length>=game.turnCount;
  $('#dustRetry').hidden=!game.commitAt;
  if(game.longPlain)farmHud();
  if(game.result==='Victory')$('#next').textContent='Race card';
  $('#plainWatch').textContent=deploying?'Moving · '+game.wings[selection].name:
    s.tick?columns.length?columns.map(c=>c.name+' → '+c.k+(c.arrival?' in':'')).join('   '):'No reserve movement':
    game.blue().length+' teams · '+game.wings.filter(w=>w.friendly).length+' wings · '+(size===24?'Three reserves':size===18?'Two reserves':'One reserve');
}
function plotHarvest(key,title){
  if(!game.plan(key))return;
  if($('#walk').open)$('#walk').close();
  if($('#dialog').open)$('#dialog').close();
  ghost=engine.projectRoutes(game.s,game.queued);
  $('#feedback').textContent=title+' · Edit the routes or press Start.';hud();draw();
}
function plansAtDawn(){
  const body=openLedger('How far round?');
  addLine(body,'“The whole way.”\nThe race card is still up outside the grandstand.','pumpSlip');
  const options=[
    ['split','Split the line','West takes the terraces. Center drives north. East goes straight for the track.'],
    ['ends','Leave the highway empty','Send your center west. Take both flanks.'],
    ['ride','Once round','Armor from Center and East goes around the far bend to the elevator. Their infantry fan out across the middle and the infield.'],
    ['draw','Draw them west','West and Center advance together. The other wings wait. When the reserve commits, choose Turn east to leave W under smoke and attack N and E.']
  ];
  for(const [key,title,copy] of options){
    button(body,title,()=>plotHarvest(key,title)).className='full';
    addLine(body,copy);
  }
}
function countryBrief(body){
  addLine(body,'10:20 AM   /   HARVEST PLAIN\nHeavy engines behind the elevator. The grandstand is still standing.','pumpSlip');
  addLine(body,'Survey shows the ground without troops. Tap a place to inspect it. Before your first order you can plot its opening and edit the routes while paused.');
  addLine(body,'Only W, N and E count. Put a living team inside any two circles at once and keep enemies out. Ground you leave empty is up for grabs.');
  if(game.longPlain)farmBrief(body);
  addLine(body,'Before you give orders, use Deploy wings to move a formation into the green strip. Place Center near the westernmost stake to get tanks to the terraces sooner. Done returns the map to movement orders.');
  addLine(body,'The reserve moves when you enter the first circle. You can turn back immediately. At eighteen teams a second group covers the next circle. At twenty-four a third goes to the remaining one. Orders appear on the board. Dust follows the actual column.');
  addLine(body,'Draw a front pauses the clock. Pick several wings, then drag a line, tap both ends or choose a site. Right-drag on desktop opens the same tool. A longer line spreads out fire and leaves gaps. An arrow shows where your teams will face when they get there.');
  addLine(body,'At 18 try West and Center in one rank across Terraces. Queue it. Select East, add Mobile in Draw a front and send that rank to the Racecourse. The enemy has to pick a side first.');
  addLine(body,'R, K and Q mark the racecourse. G is the western copse. Finch and Wick are the valley teams attached to West and East. They have a job on the farm road after this battle.');
}
function raceCard(){
  const body=openLedger('The back of the card');
  addLine(body,'A folded race card is wedged under the saddle of a dispatch bicycle. Ada wipes it on her sleeve.');
  raceSlip(body);
  addLine(body,'“Veyra,” the boy says. “My dad takes me there on Sundays.”\n“Who’s running?”\n“Nobody. You go there to look at the horse.”','pumpSlip');
  addLine(body,'He asks whether you think it’s still there.');
  if(game.longPlain)farmReturn(body);
  else addLine(body,'Orr sends two district sections down the farm track to find out where the bicycles came from. You are still looking at the card when the first shots sound across the river.');
  addLine(body,districtReport(game.district),'pumpSlip');
  if(fuelSlip)addLine(body,'Saint Anne orders are going across with you.');
  button(body,'04 · Across the River',()=>{
    if(fuelSlip)riverOrder=fuelSlip;
    $('#dialog').close();advanceTo('siversk');
  }).className='full';
}
