// The clean field test from the story book. Only the ground and buildings
// already drawn on the field go into the print. No contacts or orders.
function plainStops(){
  return {
    title:'Harvest Plain',folio:'03    /    10:20 AM',map:'The highway runs north to grain bins. A mud road goes up the west terraces. A white rail marks the eastern racecourse. Wheel tracks lead south.',
    question:'“Can I take them the whole way round?”',
    opening:'The tank commander has found a way up the hill. Pick a place on the map to look closer. Which way would you send the scouts?',
    start:[292,-73,201],detail:'The striped roof of the grandstand and a bicycle under the white rail.',
    plans:plansAtDawn,plot:plotHarvest,
    fresh:()=>!game.s.tick&&!game.orders.length&&!deploying,
    stops:[
      {name:'Terraces',at:[-259,-67],detail:[-272,-56,192],head:'Behind the press',
       look:'Vines curve over a dry ditch. The mud road leads up to a red roof.',
       line:'A scout can watch the west road from the trees. The vine rows give the eye something to follow. Only the groves give you cover.',
       key:'draw',play:'Draw them west',idea:'Bring West and Center up together. When the reserve turns, send the other wings east.'},
      {name:'Elevator',at:[-15,-185],detail:[-2,-202,197],head:'Four silver roofs',
       look:'Four round bins sit beside an elevator where three roads meet.',
       line:'From the roof you can see the bend on either side. Down in the wheat the ground rises twice. A tank can be nearer than it looks.',
       key:'split',play:'Split the line',idea:'Take Center up the asphalt. The first circle you enter decides where the reserve will go.'},
      {name:'Racecourse',at:[259,-58],detail:[301,-70,117],head:'The inside ditch',
       look:'A bicycle with a card under its saddle lies near the red pennants.',
       line:'See the bicycle below the right pennant? Its owner wants it back. The white rail will give way under a tank.',
       key:'ride',play:'Once round',idea:'Peel the tanks off Center and East. Take the home straight, the far bend and the white rail. Turn west for the elevator.'},
      {name:'Farm road',at:[-6,236],detail:[-11,255,183],head:'Two wheel tracks',
       look:'Two thin wheel marks run south beyond the last paved turn.',
       line:'The highway stops. Two wheel marks keep going. From here you can see the elevator between the folds of the wheat.',
       key:'ends',play:'Leave the highway empty',idea:game.longPlain?
         'Take both flanks. Leave a screen at this junction. The first teams coming back will be Finch and Wick.':
         'Take both flanks. In the longer battle, two district sections need this road to get back to Orchard.'}
    ]
  };
}
function walkField(){
  if(!(game.plain||game.estate)||game.result||frontage||show)return;
  playing=false;debt=0;press=null;hud();
  const walk=$('#walk'),photo=$('#contactSheet'),detail=$('#walkLens');
  walk.toggleAttribute('data-fort',!!game.estate);
  const print=game.estate?fortStops():plainStops(),[w,h]=engine.land.frame;
  const view=photo.getContext('2d'),lens=detail.getContext('2d');
  if(tacticalEdition&&!base.complete){
    const waiting=base;
    waiting.addEventListener('load',()=>{if(waiting===base)walkField()},{once:true});
    return;
  }
  photo.width=w*4;photo.height=h*4;
  view.scale(2,2);view.translate(w,h);
  view.drawImage(base,-w,-h,2*w,2*h);
  if(!tacticalEdition){
  const roof=game.estate?estateRoof:farmRoof;
  for(const b of game.s.buildings)if(!b.fixed)roof(view,b);
  if(game.estate)wheelGround(view,true);
  else for(const [i,[x,z]] of engine.rail.entries()){
    if(game.breaks.has(i))continue;
    stroke(view,[[x,z],engine.rail[(i+1)%engine.rail.length]],'#f6f1d8',2.4);
    dot(view,x,z,1.45,'#64432b');
  }
  }
  const choices=$('#walkChoices');choices.replaceChildren();
  const showMark=$('#walkMark');
  function showStop(stop){
    traceArmor($('#walkTrace'),stop?.key);
    const [x,z,span]=stop?.detail||print.start;
    const size=span*detail.height/detail.width;
    lens.drawImage(photo,2*(w+x-span/2),2*(h+z-size/2),span*2,size*2,0,0,detail.width,detail.height);
    detail.setAttribute('aria-label',stop?.look||print.detail);
    $('#walkTitle').textContent=stop?.head||print.question;
    $('#walkLine').textContent=stop?.line||print.opening;
    $('#walkIdea').hidden=!stop;
    $('#walkPlans').textContent=stop?'Plot this plan':'Battle plans';
    $('#walkPlans').onclick=()=>{if(stop)print.plot(stop.key,stop.play);else{walk.close();print.plans()}};
    $('#walkIdea strong').textContent=stop?.play||'';
    $('#walkIdea span').textContent=stop?.idea||'';
    $('#walkIndex').textContent=stop?'0'+(1+print.stops.indexOf(stop))+'   /   '+stop.name.toUpperCase():'UNMARKED FIELD';
    for(const [i,b] of [...choices.children].entries())b.setAttribute('aria-pressed',stop===print.stops[i]);
    showMark.hidden=!stop;$('#walkClear').hidden=!stop;
    if(stop){
      showMark.style.left=(w+x)*50/w+'%';showMark.style.top=(h+z)*50/h+'%';
      showMark.style.width=span*50/w+'%';
    }
  }
  $('#walkName').textContent=print.title;
  $('#walkTime').textContent=print.folio;
  photo.setAttribute('aria-label',print.map);
  for(const stop of print.stops)button(choices,stop.name,()=>showStop(stop));
  photo.onclick=e=>{
    const box=photo.getBoundingClientRect();
    const x=((e.clientX-box.left)/box.width*2-1)*w,z=((e.clientY-box.top)/box.height*2-1)*h;
    const gap=({at})=>Math.hypot(x-at[0],z-at[1]);
    showStop(print.stops.reduce((a,b)=>gap(a)<gap(b)?a:b));
  };
  $('#walkDone').onclick=()=>walk.close();
  $('#walkClear').onclick=()=>showStop(null);
  $('#walkPlans').hidden=!print.fresh();
  showStop(null);
  walk.showModal();walk.scrollTop=0;
}

// Four stops on one continuous estate. Each trace is an actual projected
// tank route on a separate starting field. A preview never issues a live
// command or changes the route record. The return stays in the player's hands.
function fortStops(){
  const company=size>=18;
  return {
    title:'Fort Veyra',folio:'06    /    3:10 PM',map:'The northern court stands west of the rubble. Below it the stables lead east to the lime gardens. Both garden paths run north to the arsenal.',
    question:'“How many are coming after us?”',
    opening:'“I’ll tell you when I see the end.” Pick a quarter of the estate. The keep fell through five floors. The dry ditch and fallen outer walls close every edge.',
    start:[-412,-409,200],detail:'The bronze hoof at the center of the North Court.',
    plans:wheelCouncil,fresh:()=>!game.s.tick&&!game.orders.length,
    plot:key=>{$('#walk').close();wheelPlan(key)},
    stops:[
      {name:'Court',at:[-412,-409],detail:[-412,-409,196],head:'A single hoof',
       look:'A bronze horseshoe on the remains of a stone plinth.',
       line:'The boy at the races asked if the horse was still here. Give up this ground and the first column can chase you into the arcade.',
       key:'stand',play:'Hold the court',idea:'An alternative for a second visit. Line stays at the hoof. Armor goes east through the guns. You still need the switchboard.'},
      {name:'Stables',at:[-427,419],detail:[-345,407,300],head:'The coach doors',
       look:'Two open doors between the stable yard and the garden road.',
       line:'Move south out of the court. Leave Screen here. A full minute with only enemy troops inside the yard shuts the road home.',
       key:'guard',play:'Plot the retreat',idea:'Turn Armor east through both doors. Take the lime avenue north. After the recall, send Line back up the arcade.'},
      {name:'Gardens',at:[405,419],detail:[421,320,412],head:'Past the fountain',
       look:'Two roads turn north. The outside track follows the eastern wall.',
       line:'Past the fountain the road splits. Leave a guard in the stables.',
       key:'fountain',play:'The fountain walk',idea:'Guns take the avenue. Armor goes around by the wall. Keep an eye on the ramp.'},
      {name:'Arsenal',at:[406,-413],detail:[461,-403,390],head:'Three cold engines',
       look:'A service road winds east from the tractor bays to a covered ramp.',
       line:'Hold D for fifteen clear seconds to call the escort back. Leave a guard and close the wheel on the court. Stop two tractors to keep the gun off the road tomorrow.',
       key:company?'wheel':'guard',play:company?'Send Reserve east':'Plot the retreat',
       idea:company?'Send Reserve with the guns. If Vesk spots them, his relief column can turn back before your tanks get here.':
         'Keep Screen at the stables. The guns and the tanks meet here. Wait for the recall before you return to the hoof.'}
    ]
  };
}
function traceArmor(canvas,plan){
  const output=$('#walkRoute');
  output.hidden=true;canvas.hidden=true;
  if(!plan||!game.estate||game.s.tick||game.orders.length)return;
  const m=loadField('estate'),start=m.battle(2026,size);
  if(!start.plan(plan))return;
  const unit=start.inPlay(1).find(u=>u.id===start.circuit[0].id);
  const line=[unit,...m.projectRoutes(start.s,start.queued).get(unit.id)].map(v=>[v.x,v.z]);
  const [w,h]=m.land.frame;
  canvas.width=w*4;canvas.height=h*4;
  const c=canvas.getContext('2d');c.scale(2,2);c.translate(w,h);
  c.lineJoin='round';c.lineCap='round';
  const ink='#712f23',cream='#fff0b3';
  stroke(c,line,ink,14);stroke(c,line,cream,6,[19,17]);
  dot(c,...line[0],17,cream,ink,7);
  let length=0;
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],[u,v]=line[i],distance=Math.hypot(u-x,v-z);
    length+=distance;if(distance<280)continue;
    c.save();c.translate((x+u)*.5,(z+v)*.5);c.rotate(Math.atan2(v-z,u-x));
    const arrow=[[-21,-21],[6,0],[-21,21]];
    stroke(c,arrow,ink,18);stroke(c,arrow,cream,8);c.restore();
  }
  dot(c,...line.at(-1),23,ink,cream,6);dot(c,...line.at(-1),8,cream);
  output.textContent='Tank 1  ·  '+(length/1000).toFixed(2)+' km to D';
  output.hidden=false;canvas.hidden=false;
}
