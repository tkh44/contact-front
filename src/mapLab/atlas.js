// One route, including three returns to ground the player already knows.
const towns=[
  [182,835,[0,9]],[261,482,[1]],[507,726,[2]],[613,326,[3]],
  [1057,435,[4,7]],[1194,731,[5]],[1313,192,[6,8]]
];
let lookingAt=0;
function routeHeader(){
  // The release uses the same floating HUD when practicing a future mission.
  document.body.toggleAttribute('data-run',journey.on||tacticalEdition);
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
  bindDistrict();
  setupFieldControls();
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
  $('#atlasExit').onclick=e=>{if(!checkDeparture())e.preventDefault()};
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
  if(location.hash!==hash)history.replaceState(history.state,'',new URL(hash,location.href).href);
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
function launchChapter(){
  if(journey.rows.length===10){againFrom(0);return}
  if(!journey.on&&!checkDeparture())return;
  $('#atlas').close();
  if(!journey.on)openLeg();
  else if(game.result==='Victory')$('#next').click();
  else if(game.result==='Withdrawal')$('#again').click();
}
function showAtlas(i=Math.min(9,journey.rows.length)){
  playing=false;hud();
  const d=$('#atlas'),list=$('#legList'),pins=$('#towns');
  list.replaceChildren();pins.replaceChildren();
  for(const [j,[key,,name,town]] of chapters.entries()){
    const b=button(list,'',()=>selectLeg(j,true));
    b.dataset.key=key;
    const number=document.createElement('span');
    const title=document.createElement('strong');
    const place=document.createElement('span');
    number.textContent=numberOf(j);
    title.textContent=journey.long&&key==='light'?'First Light · Two Roads':
      journey.long&&key==='plain'?'Open Country · District Ride':name;
    place.textContent=town;
    b.append(number,title,place);
    if(j<journey.rows.length)b.dataset.filed='true';
    if(j===journey.rows.length)b.setAttribute('aria-current','step');
  }
  for(const [x,y,legs] of towns){
    const pin=button(pins,'',()=>{
      const pos=legs.indexOf(lookingAt);
      const next=legs.includes(journey.rows.length)?journey.rows.length:legs[0];
      selectLeg(pos<0?next:legs[(pos+1)%legs.length],true);
    });
    const tag=document.createElement('span');
    tag.textContent=chapters[legs[0]][3];pin.append(tag);
    pin.setAttribute('aria-label',chapters[legs[0]][3]+' · '+legs.map(j=>chapters[j][2]).join(' and '));
    pin.style.setProperty('--east',(x/1536*100)+'%');pin.style.setProperty('--south',(y/1024*100)+'%');
  }
  const n=journey.rows.length;
  $('#usualRoute').setAttribute('aria-pressed',!journey.long);
  $('#longRoute').setAttribute('aria-pressed',journey.long);
  $('#routeSummary').textContent='Standard starts with one section and builds to 18 teams at the fort. Long route adds a hill defense and expands the force to 24. Each route saves separately.';
  $('#completion').textContent=n+' / 10 complete';
  $('#routeSummary').hidden=true;
  $('#routeHelp').setAttribute('aria-expanded','false');
  $('#zoomAll').click();
  $('#followRoute').textContent='Begin a new run';
  $('#followRoute').onclick=launchChapter;
  $('#atlasClose').textContent=journey.on?'Back to field':'Back to practice';
  $('#atlasClose').hidden=journey.on&&!game.result&&!game.s.tick&&!game.orders.length&&!game.confirmed;
  $('#filing').textContent=journey.broken?'Could not read the old log. Start a fresh run.':
    n+' of 10 complete. '+progressNote();
  if(!d.open)d.showModal();
  selectLeg(i);
  $('#itinerary').scrollTop=0;
  d.scrollTop=0;
}
// Briefings read only the selected route's earlier, filed orders. Comparing
// alternatives here never issues orders or changes the player's deployment.
function legDossier(key){
  const {long,rows}=journey;
  switch(key){
    case 'light':return {
      intel:long?'The mill overlooks the lane. Save a second team for the hill signal while the first holds the Junction.':
        'The mill window overlooks the lane. Get your rifle squad to the low wall to signal the bus driver.',
      plans:[
        ['Apple tree','Move the rifles to the wall. When the machine gun arrives, send both teams to the apple tree. Save smoke for the blind bend.'],
        ['Smoke screen','Start at W. Cover the mill window at M with smoke. Use the four quiet seconds to bring the next teams through.']
      ],
      models:[['field','Rifleman','Rifle squad'],['support','Machine gun','Fire support']]
    };
    case 'anne':return {
      intel:'Tanker One is in the ditch. The other trucks can pass it. Each load needs 18 quiet seconds at a friendly pump.',
      plans:[
        ['East run','Send Finch to Cottage and Otter to East Silos. Run Two and Three east. One escort covers both trucks, but the second must queue.'],
        ['Split loads','Send Spanner to repair One. Secure Mill Bend for the west road and Cottage for the east. Two pumps can unload at once.']
      ],
      models:[['fuel_truck','Tanker','Convoy'],['engineer','Engineer','Spanner']]
    };
    case 'plain':return {
      intel:long?'Two reserves cover the plain. Keep a guard for the farm track when the district riders leave.':
        'The first circle you enter draws the reserve. Look for dust behind the elevator before committing your tanks.',
      plans:[
        ['Draw west','Send West and Center to the terraces. Once the reserve turns, screen the retreat with smoke and attack the elevator and racecourse.'],
        ['Far bend','Send armor around the white rail toward the elevator. Keep infantry on the infield. The long turn leaves them without close armor support.']
      ],
      models:[['tank','Battle tank','Center'],['ifv','Tracked IFV','East']]
    };
    case 'siversk':{
      const fuel=rows[1]?.parcel?.allocation;
      const rail=fuel&&fuel!=='armor';
      return {
        intel:(fuel?'Your crossing is the '+(rail?'Rail Trestle':'Steel Span')+'. ':'Check the assigned crossing before moving. ')+
          'Only foot teams can use the shallows by the broken trestle.',
        plans:[
          ['Crossing first',rail?'Put Rail at T. Send Center and East to the Flats by bridge. Leave a guard at the shallows.':
            'Guard the assigned crossing with a foot team. Send East toward the Flats. Watch the approach from Bakery Row.'],
          ['Flats first',rail?'Stage Rail at Birch Lane Farm. Drive the other wings to the Flats, then send Rail to the shallows.':
            'Take armor over the eastern pontoon toward the Flats. Keep a wing free to double back to your crossing.']
        ],
        models:[['ifv','Tracked IFV','East'],rail?['ruined_trestle','Rail trestle','West ford']:['bridge','Steel span','Main road']]
      };
    }
    case 'shift':return {
      intel:'The brake house and line box are too far apart for one pair to cover both at once. Keep an operator at H.',
      plans:[
        ['Direct wire','Leave Brake at H. Send Line to the red box at L. Release the car when the wire is live.'],
        ['Parcel steps','Send Watch to P while Line repairs the wire. Wait for the gate report before releasing the brake. The extra walk costs time.']
      ],
      models:[['field','Rifleman','Brake'],['scout','Scout patrol','Line']]
    };
    case 'estate':return {
      intel:'The keep blocks the center. Guard the Stables at B. Hold the Arsenal at D for 15 clear seconds.',
      plans:[
        ['Avenue','Leave Screen at B. Take Armor through the gardens at C to the Arsenal at D. Keep D guarded when you turn back to A.'],
        ['Fountain walk','At C send Armor outside and Guns up the avenue. '+(long?
          'Mobile can reach D first, so check where your tanks are before calling Line.':
          'Keep Reserve at B until the tanks reach D.')]
      ],
      models:[['tank','Battle tank','Armor'],['atgm','Missile gunner','North road']]
    };
    case 'gate':return {
      intel:'The arch and Citadel need 45 clear seconds together. A single enemy in either circle resets the count.',
      plans:[
        ['Main road','Concentrate Gate and Highline at the arch. Use smoke to cover the bridge. Keep heavy fire clear of the lodge roof.'],
        ['Two flanks','Hold A with Gate. Send Highline over Y bridge and Mynatt up the trail to C. The two wings may arrive apart.']
      ],
      models:[['assault','Breach team','Mynatt'],['park_gateway_arch','Gate arch','Gate A']]
    };
    case 'dusk':{
      const latch=rows[4]?.parcel?.latch;
      return {
        intel:(latch===false?'The parcel gate is shut. ':latch?'The parcel gate is open. ':'Check the parcel gate. ')+
          'The beam gives away a position. Watch where the patrol goes before moving another pair.',
        plans:[
          ['Drain walk','Take the western drain at W, turn at the switchback at T and continue to the lower stop at S. The long route avoids the beam.'],
          latch===false?['Stagger pairs','Move the first pair to W. Let it turn at T before moving the next pair. The extra space keeps a single contact from catching everyone.']:
            ['Parcel steps','With the gate open, wait for the beam to leave P. Send one pair down the steps toward S and check the patrol before following.']
        ],
        models:[['scout','Scout patrol','Line'],['field','Rifleman','Watch']]
      };
    }
    case 'right':return {
      intel:'Face west. Traffic runs right from the lodge through the arch at A to the white stripe at T. Drivers stop if the road is contested.',
      plans:[
        ['Early escort','Send two foot teams down the mail cut before contact. Move Bridge to A and Town to T to cover their departure.'],
        ['Stay late','Keep an escort at the arch for the ambulances. Release it before signaling the bus. A late escort is exposed to fire.']
      ],
      models:[['engineer','Engineer','Repairs'],['park_gateway_arch','Gate arch','Gate A']]
    };
    case 'last':return {
      intel:'Both roads meet at the post yard. Drivers check the signal at the fork. A vehicle already past it keeps its route.',
      plans:[
        ['Junction','Cover the low wall at W and the Junction at J. The short road brings traffic close to the mill. Leave a team watching the lane.'],
        ['Rear road','Keep Gate at W. Send Road to R and cover the gardens from Orchard. Allow more time for the vehicles to reach the yard.']
      ],
      models:[['command','Command detail','Rally'],['engineer','Engineer','Recovery']]
    };
  }
}

function appendDossier(box,key){
  const {intel,plans,models}=legDossier(key);
  function add(parent,tag,cls,text){
    const el=document.createElement(tag);
    el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);
    return el;
  }
  const sheet=add(box,'details','legDossier');
  const summary=add(sheet,'summary','intelToggle');
  add(summary,'span','intelTitle','Intelligence & plans');
  add(summary,'span','intelCount','3D models');
  let chart,planIndex=0;
  const content=add(sheet,'div','intelBody');
  const briefing=add(content,'div','intelBrief');
  add(briefing,'p','intelReport',intel);
  const choices=add(briefing,'div','intelOptions');
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label','Compare plans without issuing orders');
  const copy=add(briefing,'p','intelPlan',plans[0][1]);
  copy.setAttribute('aria-live','polite');
  for(const [i,[name,description]] of plans.entries()){
    const option=add(choices,'button','intelOption',name);
    option.type='button';
    option.setAttribute('aria-pressed',i===0);
    option.onclick=()=>{
      for(const el of choices.children)el.setAttribute('aria-pressed',el===option);
      planIndex=i;chart?.choose(i);
      copy.textContent=description;
      reveal();
    };
  }
  const rack=add(content,'div','intelRack');
  add(rack,'span','intelLabel','Inspect in 3D');
  for(const [id,name,role] of models){
    const link=add(rack,'a','intelModel');
    link.href='/studio3d/?model='+id+'&sheet=blueprint';
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.setAttribute('aria-label',name+' · '+role+' · Inspect in 3D in a new tab');
    add(link,'span','intelRole',role);
    add(link,'strong','intelName',name);
  }
  function reveal(){
    if(!sheet.open||!sheet.isConnected)return;
    if(tacticalEdition&&!chart){
      chart=planCard(key,plans);
      chart.choose(planIndex);
      content.before(chart.card);
    }
    // Reveal the new content inside the scrolling map, keeping the title
    // in view when the entire briefing fits.
    const panel=$('#itinerary');
    const view=panel.getBoundingClientRect(),rect=sheet.getBoundingClientRect();
    if(rect.bottom>view.bottom){
      panel.scrollTop+=Math.min(rect.top-view.top,rect.bottom-view.bottom+8);
    }
  }
  sheet.addEventListener('toggle',reveal);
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
  const cover=document.createElement('div');
  cover.className='chapterCover';
  if(tacticalEdition)cover.style.backgroundImage='url(/two-bells/plates/'+key+'.webp)';
  box.append(cover);
  addLine(cover,(row?'Completed':i===n?'Current mission':'Mission preview')+'  /  '+place,'routeEyebrow');
  const title=document.createElement('h3');title.textContent=numberOf(i)+'   '+name;cover.append(title);
  addLine(box,dateStamp(i),'startTime');
  const revised=journey.long&&({
    light:['One team to six · Two Roads','Get the bus and truck through the ambush. Hold the junction and post a guard on either hill road to guide the tankers.'],
    plain:['18 teams · District Ride','Control two assembly areas. When the bicycle bell rings, clear the farm track for Finch and Wick.'],
    estate:['24 teams · Six formations','Follow the tank route through the gardens. The mobile wing can reach the switchboard first. Who waits to stop the western armor?']
  })[key];
  // Later chapters can be inspected before their setup has happened.
  const preview=i>n&&({
    dusk:'Study the paths down Bell Yard and the sweep of the searchlight. Find a route to the lower stop.',
    last:'Survey the low wall and the two approaches to the post yard. Plan a protected route for district traffic.'
  })[key];
  addLine(box,row?row.note:preview||(revised?revised[1]:copy));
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
    if(!game.result&&(game.s.tick||game.orders.length))button(actions,'Restart mission',()=>{if(checkDeparture()){$('#atlas').close();openLeg()}});
  }
  appendDossier(box,key);
  const foot=$('#atlasFoot'),follow=$('#followRoute');
  foot.classList.toggle('preview',i!==n&&n<10);
  if(n<10){
    const action=!journey.on?'Resume':game.result==='Withdrawal'?'Retry':
      game.s.tick||game.orders.length||game.confirmed?'Resume':'Start';
    follow.textContent=i!==n?'Back to '+chapters[n][2]:active&&game.result==='Victory'?'Read orders':action+' mission';
    follow.onclick=i!==n?()=>selectLeg(n,true):launchChapter;
  }
  if(scroll){
    if($('#mapWindow').dataset.zoomed==='true')$('#zoomAll').click();
    $('#itinerary').scrollTop=0;
    $('#atlas').scrollTop=0;
  }
}
