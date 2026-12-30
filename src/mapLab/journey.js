const towOrder=n=>n>=2?'Leave the second gun at the Citadel.':n===1?
  'Wait for the stone bridge before moving the second gun.':'Move the second gun on first contact.';
function districtReport(list){
  return list.map((r,i)=>r.alive?r.call+' · '+r.count:r.call+' lost · '+['Linnet','Sedge'][i]+' takes the road').join('   /   ');
}
// Review itinerary. A receipt belongs to a completed mission. Replaying from
// an earlier start discards only the selected receipt and the ones after it.
const chapters=[
  ['light','05.35','First Light','Orchard Vale','One team at the wall','Get Ada a sightline past the hedge. Take command of the rest of the street as they arrive.'],
  ['anne','08.10','The Fuel Run','Saint Anne','Five teams and three tankers','Bring a load to either pump. A second load buys a carrier at the river or a generator at the mountain railway.'],
  ['plain','10.20','Open Country','Harvest Plain','12 to 24 teams','Split across the wheat, threaten one flank or take the armor around the racecourse. Hold two assembly areas together.'],
  ['siversk','12.40','Across the River','Siversk','Three formations','Find the telephone exchange in a block of bridal shops. Keep the Flats and your assigned crossing open.'],
  ['shift','14.05','Two Bells','Bell Yard','Six people, one car','Wire the brake house. Send six patients down the mountain. Decide what to leave open for the shift.'],
  ['estate','15.10','The Wheel','Fort Veyra','18 teams on the estate','Let them follow you into the stables. Turn through the gardens. Take the arsenal and come back for the court.'],
  ['gate','17.25','Break the Line','Laurel Gate','20 teams at the pass','Seize the arch and the Citadel. Remember the roof the drivers are counting on.'],
  ['dusk','22.15','The Walking Shift','Bell Yard','Your afternoon shift','The car is at the bottom. Your people are still at the top. Read the beam and take the footpath down.'],
  ['right','05.20','Right of Way','Laurel Gate','The surviving column','Choose who walks to Orchard. Get both ambulances and District Six through the arch, then give it up.'],
  ['last','07.25','Last Post','Orchard Vale','Up to 24 teams','The enemy got home first. Get eyes back on the wall, wave the bus through and bring the last guard inside.']
];
const numberOf=i=>String(i+1).padStart(2,'0');
const routeKey='contact-front.review.two-bells.1';
// Each route has its own session log and, when storage is unavailable,
// its own temporary log. The short edition keeps its original key.
const routes=[false,true].map(long=>({
  on:false,rows:[],tab:false,broken:false,long,loaded:false,
  key:long?routeKey+'.long':routeKey
}));
let journey=routes[0];
function selectRoute(long){
  journey=routes[long?1:0];
  if(!journey.loaded)readBook();
  return journey;
}
function routeField(key,record){
  const long=journey.long;
  const base=key==='estate'?(long?24:18):key==='plain'&&long?18:0;
  return [key,record?.strength??base,long&&(key==='light'||key==='plain')];
}
function signedOrder(g,key){
  switch(key){
    case 'light':return {exit:g.exit,guard:g.guard};
    case 'plain':return {farm:g.card,sent:g.slips.map(s=>s?.tick??0)};
    case 'estate':return {
      recall:g.recall,pursuit:!!g.pursuit,circuit:g.circuit.map(t=>[...t.times])
    };
  }
}
function variantNote(g,key,strength){
  if(!journey.long)return '';
  switch(key){
    case 'light':return g.guard+' signaled from '+(g.exit==='P'?'the platform':'the north road')+'. ';
    case 'plain':return (strength||12)+' teams. '+g.slips.filter(Boolean).length+' of 2 district teams away. ';
    case 'estate':return (strength||14)+' teams at the fort. ';
    default:return '';
  }
}
function receipt(g,key,strength){
  if(g.result!=='Victory')throw Error('This mission is still open.');
  const row={key,strength,tick:g.s.tick,loss:g.s.stats.oreliaCasualties};
  if(journey.long){
    if((key==='light'&&!g.through)||(key==='plain'&&!g.longPlain))throw Error('Wrong route');
    row.long=true;
    const evidence=signedOrder(g,key);
    if(evidence)row.order=evidence;
  }
  const file=(note,parcel=null)=>({...row,note:variantNote(g,key,strength)+note,parcel:structuredClone(parcel)});
  switch(key){
    case 'light':return file('Three tankers cleared the Junction. Mill window · '+g.cuts[0]+'. Blind bend · '+g.cuts[1]+'.',g.cuts);
    case 'anne':
      if(!g.allocation)throw Error('Sign the fuel order at Saint Anne.');
      return file(g.receipts.length+' loads. '+({lamp:'Light for the receiving room.',armor:'A second carrier for Siversk.',foot:'The valley takes the first load. Cross on foot.'})[g.allocation],
        {receipts:g.receipts,allocation:g.allocation});
    case 'plain':return file(g.won.map(k=>g.sites[k].name).join(' and ')+'. '+districtReport(g.district),g.district);
    case 'siversk':return file(g.sites[g.required].name+' open. '+(g.lamp?'The generator has fuel.':'One lamp below the platform.'),{lamp:g.lamp,road:g.required,farm:g.farm});
    case 'shift':return file('Six patients below. '+(g.latch?'The parcel steps stay open.':'The shift will need the switchback.'),{...g.receipt,shelter:g.shelter});
    case 'estate':return file(g.veyra.disabled+' of 3 tractors stopped. '+towOrder(g.veyra.disabled),g.veyra);
    case 'gate':return file(g.dawn.roll.filter(r=>r.alive).length+' of 18 line teams left. '+(g.dawn.lodge?'The lodge can take the drivers.':'The drivers sleep under the platform.'),g.dawn);
    case 'dusk':return file(g.safe+' of 6 punched tickets.'+(g.safe<6?' Lost · '+g.members().filter(p=>p.state==='Lost').map(p=>p.name).join(', '):' All hands down.'),g.members());
    case 'right':return file(g.transfer.lead+' last out. '+g.transfer.early+' early on the mail road.',g.transfer);
    case 'last':return file(g.message,{inside:g.inside.length,expected:g.manifest.length,roll:arrivalRoll(g)});
    default:throw Error('Unknown review mission');
  }
}
function validBook(rows){
  return Array.isArray(rows)&&rows.length<=chapters.length&&rows.every((r,i)=>{
    if(r?.key!==chapters[i][0]||typeof r.note!=='string'||!Number.isSafeInteger(r.tick)||r.tick<=0)return false;
    if(!!r.long!==journey.long)return false;
    if(r.long){
      if(i===0&&(!['N','P'].includes(r.order?.exit)||!['Lark','Rook','Finch','Bison','Kestrel','Ember'].includes(r.order.guard)))return false;
      if(i===2){
        const {farm,sent}=r.order||{};
        if(!Number.isSafeInteger(farm)||farm<=0||farm>r.tick||!Array.isArray(sent)||sent.length!==2)return false;
        if(!sent.some(Boolean)||!sent.every(t=>t===0||Number.isSafeInteger(t)&&t>=farm&&t<=r.tick))return false;
      }
      if(i===5){
        const {recall,circuit}=r.order||{};
        if(!Number.isSafeInteger(recall)||recall<=0||recall>r.tick)return false;
        if(circuit&&(!Array.isArray(circuit)||!circuit.every(stops=>Array.isArray(stops)&&stops.length<=4&&
          stops.every((tick,index)=>Number.isSafeInteger(tick)&&tick>(stops[index-1]||0)&&tick<=r.tick))))return false;
      }
    }
    const p=r.parcel;
    if(!p)return false;
    switch(r.key){
      case 'light':return Array.isArray(p);
      case 'anne':return ['foot','lamp','armor'].includes(p.allocation)&&Array.isArray(p.receipts);
      case 'plain':return p.length===2&&p[0]?.call==='Finch'&&p[1]?.call==='Wick';
      case 'siversk':return typeof p.lamp==='boolean';
      case 'shift':return p.teams?.length===3&&p.patients===6;
      case 'estate':return p.tractors?.length===3;
      case 'gate':return p.roll?.length===18&&Array.isArray(p.buildings)&&Array.isArray(p.craters);
      case 'dusk':
        try{return !!shiftTickets(p)}catch{return false}
      case 'right':return p.roll?.length===20&&Array.isArray(p.departure);
      case 'last':
        if(!Number.isInteger(p.inside))return false;
        if(!p.roll)return true; // Reports filed before the illustrated ending.
        try{return !!fareBook(p.roll,rows[7].parcel)&&p.roll.teams.length===p.inside}catch{return false}
    }
  });
}
function readBook(){
  journey.loaded=true;
  try{
    const text=sessionStorage.getItem(journey.key);
    if(text){
      let saved;
      try{saved=JSON.parse(text)}catch{journey.broken=true}
      if(validBook(saved))journey.rows=saved;
      else journey.broken=true;
    }
    journey.tab=true;
  }catch{journey.tab=false}
}
function keepBook(rows){
  if(!validBook(rows))throw Error('Incomplete campaign receipt');
  journey.rows=structuredClone(rows);
  try{
    sessionStorage.setItem(journey.key,JSON.stringify(rows));
    journey.tab=true;journey.broken=false;
  }catch{
    journey.tab=false;
    try{sessionStorage.removeItem(journey.key)}catch{}
  }
}
function useRows(rows){
  const parcel=i=>structuredClone(rows[i-1]?.parcel??null);
  riverOrder=fuelSlip=parcel(2);
  districtRoll=parcel(3);exchangeSlip=parcel(4);
  entry=parcel(5);fortSlip=parcel(6);
  gateOrder=fortSlip?{support:'mortar',...fortSlip}:{support:'mortar',disabled:1};
  dawnRecord=parcel(7);returnRoll=parcel(8);
  dispatchOrder=parcel(9)??{early:1};
}
function openLeg(){
  journey.on=true;
  useRows(journey.rows);
  const next=chapters[journey.rows.length];
  if(!next){
    // The last page is the log. Leave a retry of 10 behind it.
    openMap('last');showAtlas(9);return;
  }
  openMap(...routeField(next[0]));
}
function advanceTo(key){
  if(!journey.on){openMap(key);return}
  if(id!==chapters[journey.rows.length]?.[0]||chapters[journey.rows.length+1]?.[0]!==key)throw Error('Mission out of order');
  keepBook([...journey.rows,receipt(game,id,size)]);openLeg();
}
function closeBook(){
  if(!journey.on||id!=='last'||game.result!=='Victory')return;
  keepBook([...journey.rows.slice(0,9),receipt(game,id,size)]);
  $('#dialog').close();showAtlas(9);
}
function dateStamp(i){
  return (i<8?'Day one':'Day two')+' · '+chapters[i][1];
}
