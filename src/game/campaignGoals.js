// Optional tasks are judged once, on a winning tick. Nothing here changes
// capture progress, victory timing or the recorded orders.
const tasks = [
  {title:'Orchard cache', order:'Hold the Orchard when the Junction is secured.', site:'vl2'},
  {title:'Three crews home', order:'Finish the fuel run without losing a tanker.'},
  {title:'Farm stockpile', order:'Hold Birch Lane Farm when the crossing is secured.', site:'vl7'},
  {title:'Aid station', order:'Keep the Visitor Lodge at half strength or better.'},
  {title:'Guardians of the pass', order:'Hold Highline Overlook at evacuation.', site:'vl2'}
];

export function optionalSite(chapter) {
  return tasks[chapter].site;
}

export function optionalOrder(chapter) {
  const reward = chapter === 4 ? 'Company citation' : 'Free ammo resupply';
  return tasks[chapter].order+' · '+reward;
}

const secured = {met:true, label:'Secured'};
const missing = label=>({met:false,label});

export function optionalStatus(state) {
  const {chapter} = state.campaign;
  const {site} = tasks[chapter];
  if (site) {
    const flag = state.vls?.find(v=>v.id===site);
    if (flag?.contested) return missing('Contested');
    if (flag?.owner !== 'orelia') return missing('Not held');
    return flag.guarded ? secured : missing('Unguarded');
  }
  if (chapter === 1) return state.convoy?.lost === 0 ? secured : missing('Tanker lost');
  const lodge = state.buildings?.find(b=>b.id==='visitor_lodge_hq');
  return lodge && lodge.maxHp>0 && lodge.hp>=lodge.maxHp/2 ? secured : missing('Lodge damaged');
}

export function optionalResult(record) {
  // Earlier campaigns have no evidence for these awards.
  if (typeof record?.optional !== 'boolean') return '';
  const {chapter} = record.start;
  const reward = chapter === 4 ? 'Company citation earned' : 'Ammo replenished';
  return tasks[chapter].title+' · '+(record.optional ? reward : 'Missed');
}
