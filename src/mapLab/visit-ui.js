// Both shifts are offered alongside the earlier compressed trial. Dusk takes
// the exact dispatch receipt, which stays in this page for retries only.
let entry=null,departure=null,returnRoll=null;
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)');
const isStation=k=>['yard','shift','dusk'].includes(k);
function stationHud(){
  $('#station').hidden=!isStation(id);
  $('#short').setAttribute('aria-pressed',id==='yard');
  $('#linked').setAttribute('aria-pressed',id==='shift');
  $('#dusk').hidden=!entry;
  $('#dusk').setAttribute('aria-pressed',id==='dusk');
  $('#roll').hidden=!game.visit;
  $('#roll').textContent=game.night&&game.result==='Victory'?'Read the tickets':game.receipt?'Read the receipt':'Shift roll';
  $('#shiftList').hidden=!game.visit;
  $('#beam').hidden=!game.night;
  $('#recall').hidden=!game.night||!game.safe||!!game.result;
  $('#again').textContent=game.night?'Retry night':'Play again';
  $('#next').textContent=game.receipt?'Return at dusk':game.night&&game.result==='Victory'?'Read tickets':'Next field';
  $('#trip').hidden=!game.visit||!!game.result;
  if(!game.visit)return;
  $('#trip').textContent=game.night?'At the bus · '+game.safe+' / 6':
    game.line?'Two bells · Clear to send':'One bell · Waiting';
  if(game.night){
    const remaining=Math.max(0,Math.ceil((game.change-game.s.tick)/30));
    const state=game.lit?'Lit':'Dark';
    const text=game.latch?'P · '+state+' '+remaining+'s':'P shut · W → T → S';
    $('#beam').textContent=text+(game.alarm?' · Spotted':'');
    $('#beam').className=game.alarm||game.lit&&game.latch?'warning':'';
  }
  const roll=$('#shiftList');
  for(const person of game.members()){
    let b=roll.children[person.id];
    if(!b){
      b=button(roll,'',()=>selectWing(person.pair));
      b.append(document.createElement('b'),document.createElement('span'));
    }
    if(b.dataset.state!==person.state){
      b.dataset.state=person.state;
      b.firstChild.textContent=person.name.split(' ')[1];
      b.lastChild.textContent=person.state;
      b.setAttribute('aria-label',person.name+' · '+person.state);
    }
    b.disabled=!!game.result||!game.inPlay(person.pair).length;
    b.setAttribute('aria-pressed',person.pair===selection);
  }
}
function stationResult(){
  if(!game.visit)return;
  if(game.receipt){
    entry=game.shelter===undefined?game.receipt:{...game.receipt,shelter:game.shelter};
    $('#result').textContent='05  /  UPPER WARD EMPTY';
    $('#losses').textContent='Orr writes “Hill clear.” The shift is still up there. '+(game.latch?'Gate open.':'Gate shut.');
  }else if(game.night){
    if(game.result==='Victory')returnRoll=game.members();
    const absent=game.members().filter(p=>p.state==='Lost').map(p=>p.name);
    $('#losses').textContent=game.safe+' of 6 at the bus. '+(absent.length?'Missing · '+absent.join(', '):'');
    if(game.result!=='Victory')$('#losses').textContent='Retry from the afternoon roll. No new names are added.';
  }
}
function nightOverlay(){
  if(!game.visit)return;
  const b=lampAhead&&game.night?engine.wedge(game.s.tick+30*lampAhead):game.beam;
  if(b){
    rect(ctx,-240,-160,480,320,'#08172ca3');
    const warm=(x,z,r)=>{
      const glow=ctx.createRadialGradient(x,z,0,x,z,r);
      glow.addColorStop(0,'#f6ae50bd');glow.addColorStop(1,'#f69c4b00');
      dot(ctx,x,z,r,glow);
    };
    for(const [x,z] of [[-52,120],[-125,-28],[67,-98]])warm(x,z,17);
    if(lampAhead||!lowMotion.matches){
      // An elevated lamp above the siding. Its first stretch is masked
      // by the platform roof. The bright, clipped area is the detection zone.
      const hitX=b.x-63*Math.tan(b.angle);
      stroke(ctx,[[b.x,b.z],[hitX,-70]],'#ffffcf3b',5);
      warm(b.x,b.z,14);
      ctx.save();
      ctx.beginPath();ctx.rect(-166,-70,140,170);ctx.clip();
      const path=[-1,0,1].map(i=>[b.x-330*Math.sin(b.angle+i*b.spread),b.z+330*Math.cos(b.angle+i*b.spread)]);
      ctx.beginPath();ctx.moveTo(b.x,b.z);ctx.lineTo(...path[0]);ctx.lineTo(...path[2]);
      ctx.closePath();ctx.fillStyle='#fdef9b73';ctx.fill();
      const moveLeft=(game.s.tick+30*lampAhead)%1080>=540;
      stroke(ctx,[[b.x,b.z],path[0]],'#f8ebb6',1.5,moveLeft?[6,5]:[]);
      stroke(ctx,[[b.x,b.z],path[2]],'#f8ebb6',1.5,moveLeft?[]:[6,5]);
      ctx.restore();
    }else{
      // With reduced motion keep the ground still and mark the danger at P.
      // Print the current footprint even with motion turned down.
      // The ground stays still while the visible pattern updates each second.
      const at=engine.wedge(Math.floor(game.s.tick/30)*30);
      for(let x=-164;x<-26;x+=7)for(let z=-69;z<100;z+=7)
        if(engine.inLight({x,z},at))rect(ctx,x-2,z-2,4,4,'#ffda85a6');
      dot(ctx,-115,55,20,game.lit?'#ffb7429e':'#15385077',game.lit?'#ffc869':'#a9c4cd',2);
    }
    stationLights(ctx);
    const route=game.latch?[[-115,56],[-115,95],[-56,118]]:[[-193,-98],[-189,102],[-56,118]];
    stroke(ctx,route,'#b8f6d0ac',2,[4,5]);
    rect(ctx,-51,123,25,10,'#eedab3');rect(ctx,-51,128,25,5,'#bd5b3a');
    for(let x=-49;x<=-33;x+=5)rect(ctx,x,124,4,3,'#33494c');
  }
  shelterLights(ctx);
  for(const x of [[-164,-128],[-102,-20],...game.latch?[]:[[-128,-102]]]){
    const a=[[x[0],79],[x[1],79]];
    stroke(ctx,a,'#302f2d',10);stroke(ctx,a,'#b59b77',6,[6,2]);
  }
  const gate=[[-128,79],game.latch?[-128,99]:[-102,79]];
  stroke(ctx,gate,'#271d1c',6);stroke(ctx,gate,game.latch?'#bce2b1':'#f67b59',3);
}
function departureFrame(){
  if(!departure)return;
  if(performance.now()-departure>=1800){
    departure=null;hud();
  }
  draw();
}

// The laundry line, empty brake siding, tank, winding drum and step treads
// make the same station recognizable after the lights go out.
function siding(c,rand,tree){
  const rail=(x,z,end)=>{
    stroke(c,[[x,z],[x,end]],'#61594c',12);
    stroke(c,[[x,z],[x,end]],'#362f28',10,[1.5,2.7]);
    for(const dx of [-3,3])stroke(c,[[x+dx,z],[x+dx,end]],'#bfbcae',1.2);
  };
  for(let z=-83;z<146;z+=13)for(let x=-25;x<157;x+=17){
    if(Math.abs(x+9)<14||x>73&&z>95)continue;
    rect(c,x,z,16.4,12.6,rand()>.35?'#746f5988':'#57483762');
  }
  // Disused freight sidings to the east, with two empty timber flats.
  for(const x of [46,70])rail(x,-46,156);
  for(const [x,z] of [[46,2],[46,29],[70,-23],[70,4],[70,31]]){
    rect(c,x-4,z-10,12,26,'#402e2799');
    rect(c,x-6,z-12,12,24,'#453b32');rect(c,x-5,z-11,10,22,'#a47851');
    for(let n=0;n<7;n++)rect(c,x-5,z-10+n*3.2,10,.6,'#594939');
    rect(c,x-2,z+12,4,3,'#352d29');
  }
  for(const x of [-26,10]){
    rect(c,x-5,-52,10,196,'#c6ae80');
    for(let i=-52;i<142;i+=4)rect(c,x-5,i,10,.7,'#715743');
    for(let i=-50;i<142;i+=15)rect(c,x+2,i,2,9,'#f6d686');
  }
  // Winding drum, cable, roof and the overhead sentry lamp.
  rect(c,-22,-83,25,24,'#3f4139');rect(c,-24,-86,25,24,'#64594a');
  dot(c,-11,-73,9,'#b37e4e','#362b22',2);
  for(const r of [3,5,7])dot(c,-11,-73,r,'#9d5a3730','#cfaa80',.8);
  stroke(c,[[-10,-70],[-9,-44]],'#433934',2);
  dot(c,-33,-133,8,'#42342a','#ddc68a',1.7);
  dot(c,-34,-133,4,'#fff8c1');
  // Tin roof on the water tower. A clothesline behind the laundry.
  dot(c,125,8,17,'#30291666');dot(c,119,1,16,'#a48163','#554436',1.6);
  for(const r of [6,11,14])dot(c,119,1,r,'#69543d2b','#d6b994',.7);
  for(const z of [-10,0,10]){
    stroke(c,[[-74,z],[-42,z]],'#594b42',.7);
    for(let x=-72;x<-47;x+=8){
      rect(c,x+1,z+1,6,5,'#726642');rect(c,x,z,6,5,rand()>.4?'#e4d9bd':'#c8ccb1');
    }
  }
  for(let j=0;j<14;j++)rect(c,-121,84+j*1.45,13,.9,'#e0ceab');
  for(let j=0;j<5;j++)for(let i=0;i<4;i++)tree(104+12*i,74+12*j,4+rand()*2.7);
  for(const z of [-142,-128]){
    for(let x=-185;x<-74;x+=9)rect(c,x,z,7,4,'#695a43');
    stroke(c,[[-188,z-1],[-75,z-1]],'#bfad7c',1.2);
  }
  stroke(c,[[-199,-98],[-196,98],[-60,124]],'#32422b',2);
  stroke(c,[[-198,-98],[-195,98],[-60,124]],'#dee5bb',.8,[3,3]);
}

function readRoll(){
  if(!game.visit)return;
  playing=false;hud();
  const body=$('#body');body.replaceChildren();
  const list=game.members();
  const finished=game.night&&game.result==='Victory';
  $('#heading').textContent=finished?'Ada’s fare box':game.sent?'Six received':'The night shift';
  if(game.shelter!==undefined)addLine(body,game.shelter?'MOUNTAIN SERVICE   /   Generator running. The receiving room has light. The car can still go down only once.':'MOUNTAIN SERVICE   /   One hand lamp in the receiving room. The winding gear is out.','pumpSlip');
  if(finished)nightFare(body,list);
  const notes=['Rina keeps the square key on a bootlace.','Olek writes departure times on his cuff.',
    'Tavi can hear a loose pulley from the laundry.','Eda asked for a handrail here two years ago.',
    'Jan has been playing both sides of a game of chess.','Petar takes the middle seat so he can see out the front.'];
  for(const person of list){
    const row=document.createElement('div'),state=document.createElement('span');
    row.className='passenger '+person.state;
    row.textContent=person.name;
    state.textContent=person.state==='Safe'?'Punched':person.state;
    row.append(state);body.append(row);
    if(!game.sent&&!game.night){
      const desc=document.createElement('p');desc.className='life';desc.textContent=notes[person.id];body.append(desc);
    }
  }
  let line='';
  if(finished)line=game.epilogue();
  else if(game.sent){
    line='The nurse counts six patients. Sava relays the receipt. At the post office Orr writes HILL CLEAR in green ink. There is no space on the form for the names of the people who sent the car.';
  }else if(game.night)line='The car is at the bottom. Ada is waiting for you at the lower stop. Nobody gets a hole in their ticket until they get there.';
  if(line){const p=document.createElement('p');p.textContent=line;body.append(p)}
  if(journey.on&&game.receipt){
    addLine(body,'Orr sets the receiver down. A district bicycle has arrived at the old fort. The rider has drawn a horse in the top corner of his map.');
    button(body,'06 · To Fort Veyra',()=>{$('#dialog').close();advanceTo('estate')}).className='full';
  }
  if(finished){
    if(dawnRecord)button(body,'09 · Back to the pass',()=>{$('#dialog').close();advanceTo('right')}).className='full';
    if(!journey.on&&entry.rehearsal){
      button(body,'Try the same night again',()=>{$('#dialog').close();openMap('dusk')}).className='full';
    }
    if(!journey.on)button(body,'Take these tickets to 10 · Last Post',()=>{
      $('#dialog').close();openMap('last');
    }).className='full';
  }
  $('#dialog').showModal();$('#dialog').scrollTop=0;
}
