// One route, including three returns to ground the player already knows.
const towns=[
  [90,337,[0,9]],[141,195,[1]],[256,299,[2]],[309,128,[3]],
  [471,174,[4,7]],[568,301,[5]],[626,78,[6,8]]
];
let lookingAt=0;
function routeHeader(){
  document.body.toggleAttribute('data-run',journey.on);
  const title=fields[id][1]+(game.through?' · Two Roads':game.longPlain?' · District Ride':'');
  $('#routeName').textContent=journey.on?fields[id][0]+'   /   '+title:'PRACTICE';
  $('#routeBook').textContent=journey.on?'Campaign map':'Two Bells';
  if(journey.on){
    rememberRoute(journey.long);
    document.title=fields[id][0]+' · '+fields[id][1]+' · Two Bells';
    window.scrollTo(0,0);
  }else document.title='Two Bells · Practice';
}
function journeyHud(){
  if(game.result==='Withdrawal')$('#next').textContent='Campaign map';
  else if(game.light)$('#next').textContent='Dispatch slip';
  else if(game.fuel)$('#next').textContent='Quartermaster';
  else if(game.receipt)$('#next').textContent='Read the receipt';
  else if(game.night)$('#next').textContent='Read the tickets';
}
function chapterEnd(){
  if(game.result!=='Victory'){showAtlas();return true}
  if(game.light){
    const body=openLedger('Where were the bicycles going?');
    streetJournal(body);
    button(body,'02 · Follow the tankers',()=>{$('#dialog').close();advanceTo('anne')}).className='full';
    return true;
  }
  if(game.fuel){roadReport();return true}
  if(game.visit){readRoll();return true}
  return false;
}
function openLamp(number){
  const previous=workDay(loadField,number!==1);
  entry={...previous.receipt,rehearsal:{day:previous.tick,gap:number===23?23:20}};
  openMap('dusk');
}
function startBook(){
  const fromHome=tacticalEdition&&!location.hash&&!window.trialMap;
  let long=window.trialMap==='long'||location.hash==='#long';
  if(fromHome){
    try{long=localStorage.getItem(routeKey+'.route')==='long'}catch{}
  }
  selectRoute(long);
  $('#usualRoute').onclick=()=>changeRoute(false);
  $('#longRoute').onclick=()=>changeRoute(true);
  $('#routeBook').onclick=()=>showAtlas();
  $('#atlasClose').onclick=()=>$('#atlas').close();
  $('#readStory').onclick=()=>openFolio();
  if(window.trialMap==='book'||location.hash.split('.')[0]==='#book'){
    const n=Number(window.trialSize||location.hash.split('.')[1]);
    openMap('light');
    openFolio(Number.isInteger(n)&&n>=1&&n<=10?n-1:0);
    return;
  }
  if(window.trialMap==='turn'||location.hash.split('.')[0]==='#turn'){
    const n=Number(window.trialSize||location.hash.split('.')[1]);
    openMap('estate',n===24?24:18);
    skipHoof();walkField();
    return;
  }
  if(window.trialMap==='walk'||location.hash.split('.')[0]==='#walk'){
    const n=Number(window.trialSize||location.hash.split('.')[1]);
    openMap('plain',n===24?24:18,true);
    stopWheat();walkField();
    return;
  }
  if(window.trialMap==='farm'||location.hash.split('.')[0]==='#farm'){
    const n=Number(window.trialSize||location.hash.split('.')[1]);
    openMap('plain',n===24?24:18,true);
    return;
  }
  if(window.trialMap==='lamp'||location.hash.split('.')[0]==='#lamp'){
    const number=Number(window.trialSize||location.hash.split('.')[1]);
    openLamp(number);
    return;
  }
  if(window.trialMap==='road'||location.hash==='#road'){
    openMap('light',0,true);
    return;
  }
  if(window.trialMap==='wheel'||location.hash.split('.')[0]==='#wheel'){
    showWheel(Number(window.trialSize||location.hash.split('.')[1]));
    return;
  }
  if(window.trialMap==='fare'||location.hash==='#fare'){
    openMap('last');
    showFare(fareExample(false),'preview');
    return;
  }
  if(fromHome||long||window.trialMap==='campaign'||location.hash==='#campaign'){
    try{openLeg()}catch{
      journey.broken=true;journey.rows=[];openLeg();
    }
    showAtlas();
  }else openMap(Object.hasOwn(fields,window.trialMap)?window.trialMap:'veyra',Number(window.trialSize));
}
function checkDeparture(){
  if(game.result==='Victory'&&journey.on&&journey.rows.length<10)
    return confirm('Leave this victory without filing it? Continue from the report to keep the result.');
  if(game.result||(!game.orders.length&&!game.s.tick&&!game.confirmed&&!game.past?.length))return true;
  return confirm('Leave this battle? Current orders will be discarded. Completed campaign missions are kept.');
}
function inspectField(i){
  if(!checkDeparture())return;
  $('#atlas').close();
  journey.on=false;
  const key=chapters[i][0];
  // Practice sees only earned receipts from earlier chapters. A standalone
  // night visit has no afternoon shift, so first play the car dispatch.
  useRows(journey.rows.slice(0,i));
  openMap(...routeField(key,journey.rows[i]));window.scrollTo(0,0);
}
function rememberRoute(long){
  if(tacticalEdition){
    try{localStorage.setItem(routeKey+'.route',long?'long':'campaign')}catch{}
  }
  // The private link carries the review key ahead of its route suffix.
  // Update only that suffix so a refresh returns to the chosen edition.
  const first=location.hash.slice(1).split('.')[0];
  const stem=first.length===43?first+'.':'';
  const hash='#'+stem+(long?'long':'campaign');
  if(location.hash!==hash)history.replaceState(history.state,'',hash);
}
function changeRoute(long){
  if(long===journey.long||!checkDeparture())return;
  journey.on=false;
  selectRoute(long);
  edition=journey.rows.length?3:0;leafNumber=0;
  openLeg();
  showAtlas();
}
function againFrom(i){
  const rows=journey.rows;
  if(!confirm('Restart at '+numberOf(i)+' · '+chapters[i][2]+'? This replaces campaign results from here onward.'))return;
  // The destination may fail to load. Never truncate the saved route until
  // the new field has actually opened.
  const active=journey.on;
  journey.rows=rows.slice(0,i);
  try{
    openLeg();
  }catch(error){
    journey.rows=rows;journey.on=active;
    useRows(rows);
    $('#filing').textContent='Could not restart this mission. Your previous results are still available.';
    console.error(error);
    return;
  }
  keepBook(journey.rows);
  $('#atlas').close();
}
function showAtlas(i=Math.min(9,journey.rows.length)){
  playing=false;hud();
  const d=$('#atlas'),list=$('#legList'),pins=$('#towns');
  list.replaceChildren();pins.replaceChildren();
  for(const [j,[key,hour,name,town]] of chapters.entries()){
    const b=button(list,'',()=>selectLeg(j,true));
    b.dataset.key=key;
    const number=document.createElement('span');
    const title=document.createElement('strong');
    const place=document.createElement('span');
    number.textContent=numberOf(j);
    title.textContent=journey.long&&key==='light'?'First Light · Two Roads':
      journey.long&&key==='plain'?'Open Country · District Ride':name;
    place.textContent=hour+'   /   '+town;
    b.append(number,title,place);
    if(j<journey.rows.length)b.dataset.filed='true';
    if(j===journey.rows.length)b.setAttribute('aria-current','step');
  }
  for(const [x,y,legs] of towns){
    const pin=button(pins,legs.map(numberOf).join('·'),()=>{
      const pos=legs.indexOf(lookingAt);
      const next=legs.includes(journey.rows.length)?journey.rows.length:legs[0];
      selectLeg(pos<0?next:legs[(pos+1)%legs.length],true);
    });
    const tag=document.createElement('span');
    tag.textContent=chapters[legs[0]][3];pin.append(tag);
    pin.setAttribute('aria-label',chapters[legs[0]][3]+' · '+legs.map(j=>chapters[j][2]).join(' and '));
    pin.style.setProperty('--east',(x/720*100)+'%');pin.style.setProperty('--south',(y/416*100)+'%');
  }
  const n=journey.rows.length;
  $('#usualRoute').setAttribute('aria-pressed',!journey.long);
  $('#longRoute').setAttribute('aria-pressed',journey.long);
  $('#routeSummary').textContent=journey.long?
    'Guard the hill in 01. Lead 18 teams on the plain and 24 at the fort. Each route keeps its own log.':
    'Start with one section. Command 12 teams on the plain and 18 at the fort. Each route keeps its own log.';
  const follow=$('#followRoute');
  follow.textContent=n===10?'Begin a new run':journey.on?
    (game.result==='Withdrawal'?'Retry ':game.s.tick||game.orders.length||game.confirmed?'Return to ':'Play ')+numberOf(n)+' · '+chapters[n][2]:
    n?'Resume '+numberOf(n)+' · '+chapters[n][2]:'Start at Orchard';
  follow.onclick=()=>{
    if(n===10){againFrom(0);return}
    if(!journey.on&&!checkDeparture())return;
    d.close();
    if(!journey.on)openLeg();
    else if(game.result==='Withdrawal')$('#again').click();
  };
  $('#atlasClose').textContent=journey.on?'Back to field':'Back to practice';
  $('#filing').textContent=journey.broken?'Could not read the old log. Start a fresh run.':
    n+' of 10 complete. '+progressNote();
  if(!d.open)d.showModal();
  selectLeg(i);
  $('#itinerary').scrollTop=0;
}
function selectLeg(i,scroll=false){
  lookingAt=i;
  const [key,,name,place,strength,copy]=chapters[i];
  const row=journey.rows[i],n=journey.rows.length;
  const active=journey.on&&i===n;
  $$('#legList button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
  $$('#towns button').forEach((b,j)=>b.setAttribute('aria-pressed',towns[j][2].includes(i)));
  drawRoute(i,n);
  const box=$('#chosenLeg');box.replaceChildren();
  addLine(box,dateStamp(i)+'   /   '+place,'routeEyebrow');
  const title=document.createElement('h3');title.textContent=numberOf(i)+'   '+name;box.append(title);
  const revised=journey.long&&({
    light:['One team to six · Two Roads','Get Ada past the hedge. After the survey wagon, guard the Junction and signal from either road on the hill.'],
    plain:['18 teams · District Ride','Control two assembly areas. When the bicycle bell rings, clear the farm track for Finch and Wick.'],
    estate:['24 teams · Six formations','Follow the tank route through the gardens. The mobile wing can reach the switchboard first. Who waits to stop the western armor?']
  })[key];
  addLine(box,row?row.note:revised?revised[1]:copy);
  if(n===10&&i===9){
    const safe=journey.rows[7].parcel.filter(r=>r.state==='Safe').length;
    const seconds=journey.rows.reduce((sum,r)=>sum+r.tick,0)/30;
    addLine(box,time(seconds)+' in battle · '+safe+' tickets · '+row.parcel.inside+' teams home','routeFact');
  }else addLine(box,row?'Filed · '+time(row.tick/30)+' in battle':revised?revised[0]:strength,'routeFact');
  const actions=document.createElement('div');actions.className='atlasActions';box.append(actions);
  if(key==='last'&&row?.parcel.roll){
    button(actions,'Read the ending',()=>showFare(fareBook(row.parcel.roll,journey.rows[7].parcel),'archive'));
  }
  if(row)button(actions,'Restart here',()=>againFrom(i));
  if(!active){
    const needDay=key==='dusk'&&!journey.rows[4];
    button(actions,needDay?'Play the day shift first':'Practice '+numberOf(i),()=>inspectField(i));
  }else{
    if(game.result==='Victory')button(actions,'Read orders',()=>{$('#atlas').close();$('#next').click()});
    else if(game.s.tick||game.orders.length)button(actions,'Restart mission',()=>{if(checkDeparture()){$('#atlas').close();openLeg()}});
  }
  if(scroll){
    const panel=$('#itinerary');
    const content=box.getBoundingClientRect(),visible=panel.getBoundingClientRect();
    if(content.top<visible.top||content.bottom>visible.bottom){
      panel.scrollTop+=content.height>=visible.height?content.top-visible.top:
        content.bottom>visible.bottom?content.bottom-visible.bottom+9:-panel.scrollTop;
    }
  }
}
