const towOrder=n=>n>=2?'Leave the second gun at the Citadel.':n===1?
  'Wait for the stone bridge before moving the second gun.':'Move the second gun on first contact.';
function districtReport(list){
  return list.map((r,i)=>r.alive?r.call+' · '+r.count:r.call+' lost · '+['Linnet','Sedge'][i]+' takes the road').join('   /   ');
}
// Review itinerary. A receipt belongs to a completed mission. Replaying from
// an earlier start discards only the selected receipt and the ones after it.
// Save files keep radio callsigns. Orders show what each team actually does.
function morningRole(name){
  return ({Lark:'Rifles',Rook:'Machine gun',Finch:'Scouts',Bison:'Tank',Kestrel:'Command',Ember:'Mortar'})[name]||name;
}
const chapters=[
  ['light','5:35 AM','First Light','Orchard Vale','One team at the wall','Guide a bus past an ambush. Move your rifle squad to the low wall, then cover the convoy as reinforcements arrive.'],
  ['anne','8:10 AM','The Fuel Run','Saint Anne','Five teams and three tankers','Bring a load to either pump. A second load buys a carrier at the river or a generator at the mountain railway.'],
  ['plain','10:20 AM','Open Country','Harvest Plain','12 to 24 teams','Split across the wheat, threaten one flank or take the armor around the racecourse. Hold two assembly areas together.'],
  ['siversk','12:40 PM','Across the River','Siversk','Three formations','Find the telephone exchange in a block of bridal shops. Keep the Flats and your assigned crossing open.'],
  ['shift','2:05 PM','Two Bells','Bell Yard','Six people, one car','Wire the brake house. Send six patients down the mountain. Decide what to leave open for the shift.'],
  ['estate','3:10 PM','The Wheel','Fort Veyra','18 teams on the estate','Let them follow you into the stables. Turn through the gardens. Take the arsenal and come back for the court.'],
  ['gate','5:25 PM','Break the Line','Laurel Gate','20 teams at the pass','Seize the arch and the Citadel. Remember the roof the drivers are counting on.'],
  ['dusk','10:15 PM','The Walking Shift','Bell Yard','Your afternoon shift','The car is at the bottom. Your people are still at the top. Read the beam and take the footpath down.'],
  ['right','5:20 AM','Right of Way','Laurel Gate','The surviving column','Choose who walks to Orchard. Get both ambulances and District Six through the arch, then give it up.'],
  ['last','7:25 AM','Last Post','Orchard Vale','Up to 24 teams','The enemy got home first. Get eyes back on the wall, wave the bus through and bring the last guard inside.']
];
const numberOf=i=>String(i+1).padStart(2,'0');
const tacticalEdition=typeof document!=='undefined' && document.documentElement.dataset.edition==='tactical';
const routeKey=tacticalEdition?'contact-front.two-bells.v1':'contact-front.review.two-bells.1';
// Accessing storage itself can throw in restricted browsers.
const bookStorage=()=>tacticalEdition?localStorage:sessionStorage;
function progressNote(){
  if(!journey.tab)return 'Storage unavailable. Progress lasts until you reload or close this tab.';
  return tacticalEdition?'Saved in this browser. Reloading restarts the current mission.':
    'Refresh returns to the current mission start. Close the tab to end this run.';
}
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
    case 'light':return morningRole(g.guard)+' signaled from '+(g.exit==='P'?'the platform':'the north road')+'. ';
    case 'plain':return (strength||12)+' teams. '+g.slips.filter(Boolean).length+' of 2 district teams away. ';
    case 'estate':return (strength||14)+' teams at the fort. ';
    default:return '';
  }
}
function receipt(g,key,strength){
  if(g.result!=='Victory')throw Error('This mission is still open.');
  const row={key,strength,tick:g.s.tick,loss:g.s.stats.oreliaCasualties};
  if((key==='light'&&!!g.through!==journey.long)||(key==='plain'&&!!g.longPlain!==journey.long))throw Error('Wrong route');
  if(journey.long){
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
// The pass is restored by position, then checked by name at Last Post.
// Routed crews can still have health, so never infer survival from HP alone.
const passNames='Bison Reed Wren Kiln Sable Tern Otter Ash Fox Martin Badger Flint Pipit Swift Elm Ox Dove Heath Pine Saw'.split(' ');
const passTypes='tank rifle rifle support rifle rifle ifv engineer breach support ifv rifle scout rifle engineer tank rifle command scout engineer'.split(' ');
const bookInt=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const bookList=(a,n)=>Array.isArray(a)&&a.length===n;
function serviceEntry(u,call,type){
  const size={rifle:12,scout:3,support:5,engineer:5,breach:5,command:4,tank:0,ifv:0}[type];
  return u?.call===call&&u.type==='otf_'+type&&typeof u.alive==='boolean'&&
    u.maxHp===(size*100||(type==='tank'?300:184))&&Number.isFinite(u.hp)&&u.hp<=u.maxHp&&
    bookInt(u.ammo)&&bookInt(u.rockets)&&bookInt(u.count,size||1)&&bookList(u.members,size)&&
    u.members.every(m=>typeof m?.alive==='boolean'&&Number.isFinite(m.hp)&&m.hp<=100)&&
    (!u.alive||u.hp>0&&u.count>0&&(!size||u.count===u.members.filter(m=>m.alive).length));
}
function validColumn(roll,n){
  return bookList(roll,n)&&roll.every((u,i)=>serviceEntry(u,passNames[i],passTypes[i]));
}
// right.restoreGround restores terrain by index. Reject stale field revisions
// here, before the player completes the walking shift and tries to return.
const gatePosts=[
  'fob_relay','fob_aid','fob_battery','fob_depot',
  'fob_picket',
];
const gateBuildings=[
  'town_motel_nw','town_chalet_n1','town_chalet_n2','town_inn_center',
  'town_shop_w1','town_chalet_w2','town_lodge_mid','town_cabin_e1',
  'town_outfitter_e2','town_river_inn','mynatt_pavilion_w','mynatt_cabin_e',
  'park_gateway_arch','park_gatehouse','bunker_north_gate','bunker_south_bridge',
  'bunker_east_knob','bypass_overlook_post','gorge_tool_shed','ravine_watch_cabin',
  'bunker_lodge_gate','visitor_lodge_hq','hq_ranger_annex','hq_motor_pool',
  'parkway_diner','town_creek_suites','riverfront_boathouse','highline_timber_office',
  'mynatt_mill','highline_fire_warden','orchard_packhouse',
];
function validGround(items,ids){
  return bookList(items,ids.length)&&items.every((b,i)=>b?.id===ids[i]&&
    Number.isFinite(b.x)&&Number.isFinite(b.z)&&Number.isFinite(b.width)&&Number.isFinite(b.depth));
}
function validTransfer(p,gate){
  if(!validColumn(p.roll,20)||!bookList(p.departure,18)||!bookList(p.escorts,2)||
     !bookInt(p.early,2)||!Array.isArray(p.absent))return false;
  const names=[...p.departure,...p.escorts];
  if(new Set(names).size!==20||!passNames.every(n=>names.includes(n))||
     p.lead!==p.departure.at(-1)||p.absent.includes(p.lead)||
     p.absent.length!==p.roll.filter(u=>!u.alive).length)return false;
  return p.escorts.every(n=>p.roll.find(u=>u.call===n).members.length)&&
    p.roll.every((u,i)=>u.alive!==p.absent.includes(u.call)&&
      (!u.alive||i>=18||gate.roll[i].alive&&u.count<=gate.roll[i].count));
}
function validArrival(p,rows){
  const transfer=rows[8].parcel;
  if(p.expected!==24-transfer.absent.length||!bookInt(p.inside,p.expected)||!p.inside)return false;
  if(!Object.hasOwn(p,'roll'))return true; // Before the illustrated ending.
  const {roll}=p;
  try{fareBook(roll,rows[7].parcel)}catch{return false}
  if(roll.teams.length+roll.absent.length!==p.expected||roll.teams.length!==p.inside||roll.lead!==transfer.lead||
     !bookList(roll.before,transfer.absent.length)||!transfer.absent.every(n=>roll.before.includes(n)))return false;
  const district=rows[2].parcel;
  const relief=district.flatMap((u,i)=>u.alive?[]:[{out:u.call,given:['Linnet','Sedge'][i]}]);
  if(!bookList(roll.relief,relief.length)||!relief.every((r,i)=>
    roll.relief[i]?.out===r.out&&roll.relief[i].given===r.given))return false;
  const counts=new Map([['Lark',12],['Rook',5],...transfer.roll.filter(u=>u.alive).map(u=>[u.call,u.count]),
    ...district.map((u,i)=>u.alive?[u.call,u.count]:i?['Sedge',12]:['Linnet',3])]);
  return roll.absent.every(n=>counts.has(n))&&roll.teams.every(t=>counts.has(t.call)&&t.count<=counts.get(t.call));
}
function validBook(rows){
  return Array.isArray(rows)&&rows.length<=chapters.length&&rows.every((r,i)=>{
    if(r?.key!==chapters[i][0]||typeof r.note!=='string'||!Number.isSafeInteger(r.tick)||r.tick<=0)return false;
    if((r.long===undefined?false:r.long)!==journey.long||!bookInt(r.loss)||(!journey.long&&r.order!==undefined))return false;
    if(!(i===2||i===5?[0,14,18,24]:[0]).includes(r.strength))return false;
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
        if(circuit!=null&&(!Array.isArray(circuit)||!circuit.every(stops=>Array.isArray(stops)&&stops.length<=4&&
          stops.every((tick,index)=>Number.isSafeInteger(tick)&&tick>(stops[index-1]||0)&&tick<=r.tick))))return false;
      }
    }
    const p=r.parcel;
    if(!p)return false;
    switch(r.key){
      case 'light':return bookList(p,2)&&p.every(c=>['Silenced','Broken','Screened','Displaced','Pinned'].includes(c));
      case 'anne':return ['foot','lamp','armor'].includes(p.allocation)&&
        bookList(p.receipts,p.allocation==='foot'?1:2)&&p.receipts.every(t=>
          [1,2,3].includes(t?.n)&&['west','east'].includes(t.route)&&bookInt(t.tick,r.tick)&&t.tick>0)&&
        new Set(p.receipts.map(t=>t.n)).size===p.receipts.length;
      case 'plain':return bookList(p,2)&&serviceEntry(p[0],'Finch','scout')&&serviceEntry(p[1],'Wick','rifle');
      case 'siversk':{
        const order=rows[1].parcel.allocation;
        return p.lamp===(order==='lamp')&&p.road===(order==='armor'?'S':'T')&&typeof p.farm==='boolean';
      }
      case 'shift':return p.patients===6&&p.shelter===rows[3].parcel.lamp&&typeof p.latch==='boolean'&&
        bookList(p.teams,3)&&p.teams.every((t,j)=>t?.pair===j&&bookInt(t.ammo,60)&&
          bookList(t.people,2)&&t.people.every((m,k)=>m?.id===2*j+k&&typeof m.injured==='boolean'&&
            Number.isFinite(m.hp)&&m.hp>=0&&m.hp<=100))&&p.teams.some(t=>t.people.some(m=>m.hp>0));
      case 'estate':return bookList(p.tractors,3)&&p.tractors.every((t,j)=>t?.call==='Tug '+(j+1)&&
        ['Hit','Taken','Clear'].includes(t.state)&&t.type==='sga_recon'&&t.maxHp===105&&
        Number.isFinite(t.hp)&&t.hp<=t.maxHp&&(t.state!=='Clear'||t.hp>0&&t.sent>0&&t.end>t.sent))&&
        p.disabled===p.tractors.filter(t=>t.state!=='Clear').length;
      case 'gate':return validColumn(p.roll,18)&&typeof p.lodge==='boolean'&&bookInt(p.shortfall)&&
        validGround(p.posts,gatePosts)&&validGround(p.buildings,gateBuildings)&&
        Array.isArray(p.craters)&&p.craters.every(c=>Number.isFinite(c?.x)&&Number.isFinite(c.z)&&Number.isFinite(c.radius));
      case 'dusk':
        if(!Array.isArray(p)||!p.some(t=>t?.state==='Safe'))return false;
        try{
          const pairs=rows[4].parcel.teams;
          return shiftTickets(p).every(t=>!t.punched||pairs[Math.floor(t.id/2)].people[t.id%2].hp>0);
        }catch{return false}
      case 'right':return validTransfer(p,rows[6].parcel);
      case 'last':return validArrival(p,rows);
    }
  });
}
function readBook(){
  journey.loaded=true;
  let text;
  try{text=bookStorage().getItem(journey.key)}catch{journey.tab=false;return}
  journey.tab=true;
  let saved;
  try{saved=text==null?[]:JSON.parse(text)}catch{}
  journey.broken=!validBook(saved);
  journey.rows=journey.broken?[]:saved;
}
function keepBook(rows){
  if(!validBook(rows))throw Error('Incomplete campaign receipt');
  journey.rows=structuredClone(rows);journey.broken=false;
  try{
    bookStorage().setItem(journey.key,JSON.stringify(rows));
    journey.tab=true;
  }catch{
    journey.tab=false;
    // A quota error must leave the last durable checkpoint intact.
    if(!tacticalEdition)try{sessionStorage.removeItem(journey.key)}catch{}
  }
}
function useRows(rows){
  const parcel=i=>structuredClone(rows[i-1]?.parcel??null);
  riverOrder=fuelSlip=parcel(2);
  districtRoll=parcel(3);exchangeSlip=parcel(4);
  entry=parcel(5);fortSlip=parcel(6);
  gateOrder=fortSlip?{...fortSlip,support:'mortar'}:{support:'mortar',disabled:1};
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
  return (i<8?'Day 1':'Day 2')+' · Starts at '+chapters[i][1];
}
