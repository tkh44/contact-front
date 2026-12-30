// The clean field test from the story book. Only the ground and buildings
// already drawn on the field go into the print. No contacts or orders.
function plainStops(){
  return {
    title:'Harvest Plain',folio:'03    /    10.20',map:'The highway runs north to grain bins. A mud road goes up the west terraces. A white rail marks the eastern racecourse. Wheel tracks lead south.',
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
  if(!game.plain||game.result||frontage)return;
  playing=false;debt=0;press=null;hud();
  const walk=$('#walk'),photo=$('#contactSheet'),detail=$('#walkLens');
  const print=plainStops(),[w,h]=engine.land.frame;
  const view=photo.getContext('2d'),lens=detail.getContext('2d');
  photo.width=base.width;photo.height=base.height;
  view.scale(2,2);view.translate(w,h);
  view.drawImage(base,-w,-h,2*w,2*h);
  for(const b of game.s.buildings)if(!b.fixed)farmRoof(view,b);
  for(const [i,[x,z]] of engine.rail.entries()){
    if(game.breaks.has(i))continue;
    stroke(view,[[x,z],engine.rail[(i+1)%engine.rail.length]],'#f6f1d8',2.4);
    dot(view,x,z,1.45,'#64432b');
  }
  const choices=$('#walkChoices');choices.replaceChildren();
  const showMark=$('#walkMark');
  function showStop(stop){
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
