let leafNumber=0,edition=0;
const chooseEdition=()=>edition===3?pocket(journey.rows):examples[edition];
function openFolio(start=leafNumber){
  playing=false;debt=0;
  const book=$('#folio'),ed=$('#editions');
  ed.replaceChildren();
  editions.forEach((title,i)=>{
    if(i===3&&!journey.rows.length)return;
    ed.add(new Option(title,String(i)));
  });
  if(edition===3&&!journey.rows.length)edition=0;
  ed.value=String(edition);
  ed.onchange=()=>{edition=Number(ed.value);turnLeaf(leafNumber)};
  $('#turnTo').onchange=e=>turnLeaf(Number(e.target.value));
  $('#priorLeaf').onclick=()=>turnLeaf(leafNumber-1);
  $('#nextLeaf').onclick=()=>{
    if(leafNumber===chooseEdition().length-1){backToAtlas();return}
    turnLeaf(leafNumber+1);
  };
  $('#storyField').onclick=()=>readAndPlay();
  $('#backToAtlas').onclick=backToAtlas;
  book.oncancel=e=>{e.preventDefault();backToAtlas()};
  book.onkeydown=e=>{
    if(e.target.closest('select')||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();turnLeaf(leafNumber+(e.key==='ArrowRight'?1:-1));
    }
  };
  if(!book.open)book.showModal();
  turnLeaf(start);
}
function backToAtlas(){
  $('#folio').close();showAtlas(leafNumber);
  $('#legList [aria-pressed=true]')?.scrollIntoView({block:'nearest'});
}
function turnLeaf(want){
  const rows=chooseEdition();
  leafNumber=Math.min(rows.length-1,Math.max(0,want));
  const i=leafNumber;
  const [tick,note]=rows[i],[name,plate,desc]=roadScenes[i];
  const [,hour,mission,place]=chapters[i];
  const jumps=$('#leafNav'),select=$('#turnTo');
  const active=document.activeElement;
  const navFocus=jumps.contains(active);
  jumps.replaceChildren();select.replaceChildren();
  for(let j=0;j<rows.length;j++){
    const cell=button(jumps,'',()=>turnLeaf(j));
    const index=document.createElement('span');index.textContent=numberOf(j);
    const title=document.createElement('b');title.textContent=chapters[j][2];
    cell.append(index,title);
    if(j===i)cell.setAttribute('aria-current','page');
    select.add(new Option(numberOf(j)+' · '+chapters[j][2],String(j)));
  }
  if(navFocus)jumps.children[i].focus({preventScroll:true});
  const mark=jumps.children[i];
  if(jumps.clientHeight&&mark.offsetTop<jumps.scrollTop)jumps.scrollTop=mark.offsetTop;
  if(mark.offsetTop+mark.offsetHeight>jumps.scrollTop+jumps.clientHeight)
    jumps.scrollTop=mark.offsetTop+mark.offsetHeight-jumps.clientHeight;
  select.value=String(i);
  $('#chapterStamp').textContent=place;
  const day=document.createElement('span');day.textContent=hour;
  $('#chapterStamp').append(day);
  $('#storyTitle').textContent=name;
  const canvas=$('#storyArt');
  canvas.setAttribute('aria-label',desc);
  printFare(canvas,plate,i===7?roadSeats(rows[7][2]):rows[i]);
  const text=$('#reading');text.replaceChildren();
  const copies=sceneText(i,rows);
  if(edition===3){
    const row=journey.rows[i];
    if(i===5&&row.order?.pursuit===false)copies[1]='Vesk’s guns cover the gallery road. You hold the north court and send another force to take the board.';
    copies.push(...longScene(row));
  }
  for(const copy of copies)addLine(text,copy);
  $('#fieldStamp').textContent=(edition===3?'Your report':'Run '+('ABC'[edition]))+'   /   '+mission+'   /   '+time(tick/30);
  $('#ordersReceived').textContent=note;
  $('#storyField').textContent='Practice '+numberOf(i);
  $('#storyField').setAttribute('aria-label','Practice '+numberOf(i)+' · '+mission);
  $('#sourceRun').textContent=([
    'Smoke at the mill. Fuel to the generator. The parcel gate wedged open. Watch first at night, Brake and Line twenty seconds later.',
    'Draw the reserve west. Rescue the tanker. Light the receiving room. Leave the parcel gate shut and take the long drain walk at night.',
    'Take the second carrier. Wedge the parcel gate and send all three pairs straight to the stop at night.',
    'These are the completed missions in your tab. Only the chapters you have filed appear in this reading.'
  ])[edition]+(edition!==3?' The examples are complete scripted runs. Several orders differ.':'')+
    ' Dialogue is dramatized. Practice opens a fresh battle and leaves your log intact.';
  const exercises=$('#extraFields');exercises.replaceChildren();
  for(const [exercise,label] of ({
    light:[['road','Two roads · Longer opening']],
    plain:[['farm','District ride · 18'],['company','District ride · 24']],
    estate:[['film','Watch and take over · 18'],['fullFilm','Watch · 24']],
    dusk:[['lamp','Rehearse the crossing · 20s'],['later','23s']],
    last:[['fare','Compare the ticket rolls']]
  })[chapters[i][0]]||[]){
    button(exercises,label,()=>readAndPlay(exercise)).dataset.exercise=exercise;
  }
  $('#playReport details').open=false;
  $('#folioCounter').textContent=numberOf(i)+' / '+String(rows.length).padStart(2,'0');
  $('#priorLeaf').disabled=!i;
  $('#nextLeaf').textContent=i===rows.length-1?'Route map':'Next · '+numberOf(i+1);
  $('#leafScroll').scrollTop=0;
}
function readAndPlay(exercise){
  if(!checkDeparture())return;
  const i=leafNumber,key=chapters[i][0];
  $('#folio').close();if($('#atlas').open)$('#atlas').close();
  journey.on=false;
  if(exercise){
    useRows([]);
    switch(exercise){
      case 'road':openMap('light',0,true);break;
      case 'farm':case 'company':openMap('plain',exercise==='farm'?18:24,true);break;
      case 'film':case 'fullFilm':showWheel(exercise==='film'?18:24);break;
      case 'lamp':case 'later':openLamp(exercise==='lamp'?20:23);break;
      case 'fare':openMap('last');showFare(fareExample(false),'preview');break;
    }
    window.scrollTo(0,0);
    return;
  }
  if(edition===3)useRows(journey.rows.slice(0,i));
  else{
    useRows([]);
    const rows=chooseEdition();
    if(key==='siversk')riverOrder={allocation:rows[1][2]};
    if(key==='gate')gateOrder={support:'mortar',disabled:rows[5][2]};
    if(key==='dusk')entry={...workDay(loadField,rows[4][2]).receipt,shelter:rows[3][2]};
    if(key==='last')returnRoll=roadSeats(rows[7][2]);
  }
  if(edition===3)openMap(...routeField(key,journey.rows[i]));
  else openMap(key,key==='estate'?18:0);
  window.scrollTo(0,0);
}
