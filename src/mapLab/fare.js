// The bus, the ambulances and the combat roll are three separate accounts.
// The ticket number comes from the station, never from the order of arrival.
const ticketNames=['Rina Sol','Olek Penn','Tavi Mer','Eda Moss','Jan Rusk','Petar Ilan'];
function shiftTickets(people){
  if(people==null)return null;
  if(!Array.isArray(people)||people.length!==6)throw Error('Six shift entries required');
  return ticketNames.map((name,id)=>{
    const person=people.find(p=>p?.id===id);
    if(person?.name!==name||!['Lost','Safe'].includes(person.state))throw Error('Unresolved shift entry '+id);
    return {id,name,punched:person.state==='Safe'};
  });
}
function arrivalRoll(g){
  if(!g.last||g.result!=='Victory'||g.pass.length!==3||!g.inside.length)throw Error('The gate is still open');
  const teams=g.inside.map(u=>({call:u.call,vehicle:u.isVehicle,count:u.aliveCount,
    wing:g.wings.find(w=>w.ids.includes(u.id))?.name}));
  const absent=g.manifest.filter(u=>!g.inside.includes(u)).map(u=>u.call);
  const before=g.fromPass?[...g.departure,...g.escorts].filter(n=>!g.manifest.some(u=>u.call===n)):[];
  const lanes=g.pass.map(([tick,name,path])=>({tick,name,path}));
  const relief=(g.district||[]).flatMap((r,i)=>r.alive?[]:[{out:r.call,given:['Linnet','Sedge'][i]}]);
  return {teams,absent,before,relief,lanes,lead:g.lead};
}
function fareBook(roll,people){
  const tickets=shiftTickets(people);
  const missing=tickets?.filter(t=>!t.punched);
  const count=tickets?6-missing.length:null;
  if(!Array.isArray(roll.teams)||!Array.isArray(roll.before)||!Array.isArray(roll.absent)||
    !Array.isArray(roll.relief)||!Array.isArray(roll.lanes)||roll.lanes.length!==3||
    !roll.teams.every(t=>typeof t?.call==='string'&&typeof t.vehicle==='boolean'&&
      Number.isSafeInteger(t.count)&&t.count>0&&t.count<=(t.vehicle?1:12)&&
      ['Gate','Orchard','Road'].includes(t.wing)))throw Error('Invalid arrival roll');
  const last=roll.teams.at(-1);
  const ward=roll.lanes.slice(0,2);
  if(!last||!['Ward 4','Ward 7'].every(n=>ward.some(c=>c.name===n))||
    roll.lanes[2]?.name!=='District Six'||!roll.lanes.every(c=>['J','R'].includes(c.path)&&Number.isSafeInteger(c.tick)&&c.tick>0))
    throw Error('Incomplete traffic report');
  const teamNames=[...roll.teams.map(t=>t.call),...roll.absent,...roll.before];
  if(new Set(teamNames).size!==teamNames.length||teamNames.length>24)throw Error('Duplicate roll');
  const seat=count===null?'The inspector leaves the railway page open. No ticket sheet came with this column.':
    count===6?'Orr turns the six tickets over, looking for one more. Ada laughs. “I’m on wages.”':
    'Orr touches the first ticket without a hole. “'+missing[0].name+',” Ada says.'+
    (missing.length>1?' She waits for Orr to finish writing before she gives her the next name.':' Orr writes it in full.');
  return {roll,tickets,missing,count,seat,last:last.call};
}

// Read-only short route to the ending. These two casts are the outcomes
// of journey-check's 2026 runs. fare-check compares every field.
function fareExample(rush=false){
  const people=ticketNames.map((name,id)=>({id,name,state:rush&&[0,1,3].includes(id)?'Lost':'Safe'}));
  const gate=[['Lark',12],['Rook',5],['Pine',3],...rush?[]:[['Saw',5]],['Heath',4],['Martin',5],['Kiln',5],['Fox',5]];
  const orchard=[['Wren',11],[rush?'Finch':'Linnet',3],['Wick',rush?11:6],['Flint',12],['Bison'],['Reed',12],
    ...rush?[['Badger']]:[],['Tern',rush?12:11]];
  const road=rush?[['Sable',11],['Elm',5],['Ox'],['Ash',5],['Dove',11],['Saw',5],['Swift',11]]:
    [['Ash',5],['Sable',12],['Elm',5],['Swift',12],['Dove',11]];
  const teams=[...gate,...orchard,...road].map(([call,n])=>({
    call,count:n??1,vehicle:!n,wing:call==='Saw'||gate.some(t=>t[0]===call)?'Gate':
      orchard.some(t=>t[0]===call)?'Orchard':'Road'
  }));
  const roll={teams,absent:rush?[]:['Badger'],before:rush?['Otter','Pipit']:['Otter','Pipit','Ox'],
    relief:rush?[]:[{out:'Finch',given:'Linnet'}],lead:'Heath',
    lanes:['Ward 4','Ward 7','District Six'].map((name,i)=>({name,path:'J',tick:[8076,8205,10588][i]+(rush?4:0)}))};
  return fareBook(roll,people);
}
