import { mapId } from './scenario.js';

// Keys are replay input. Never repurpose a key for a different formation.
const ids=['plan_main','plan_west','plan_east'];
export function isDeploymentPlan(id) { return ids.includes(id); }

// Each route has an infantry start, a drivable approach and an officer
// position. X/Z are metres in the authored map, independent of camera yaw.
function lane(name,objectiveId,lead,road,hq) { return {name,objectiveId,lead,road,hq}; }
const routes = {
  siversk: {
    orelia:[
      lane('Steel Span','vl1',[-18,218],[0,230],[-29,249]),
      lane('Rail Trestle','vl6',[-298,217],[-312,230],[-280,239]),
      lane('Pine Ridge Pontoon','vl5',[254,218],[226,226],[227,251])],
    severia:[
      lane('North Bridgehead','vl2',[17,-218],[0,-230],[26,-250]),
      lane('Rail Trestle','vl6',[-292,-217],[-312,-230],[-280,-246]),
      lane('Pine Ridge','vl5',[184,-218],[156,-212],[164,-244])]
  },
  orchard: {
    orelia:[
      lane('Junction','vl1',[-16,189],[0,203],[-26,221]),
      lane('Orchard','vl2',[-135,190],[-118,203],[-147,220]),
      lane('Depot road','vl3',[134,191],[118,203],[144,222])],
    severia:[
      lane('Junction','vl1',[17,-189],[0,-203],[28,-219]),
      lane('Orchard road','vl2',[-135,-191],[-118,-203],[-147,-220]),
      lane('Depot','vl3',[136,-189],[118,-203],[143,-221])]
  },
  axle: {
    orelia:[
      lane('Fork','vl1',[-16,187],[12,201],[-22,218]),
      lane('Mill Bend','vl4',[-82,188],[-82,219],[-64,214]),
      lane('Cottage','vl5',[64,187],[14,189],[50,217])],
    severia:[
      lane('Fork road','vl1',[33,-189],[51,-198],[20,-214]),
      lane('West Depot','vl2',[-252,-190],[-284,-202],[-272,-220]),
      lane('East Silos','vl3',[263,-189],[289,-201],[259,-222])]
  },
  laurelgate: {
    orelia:[
      lane('Riverfront','vl1',[-259,36],[-295,11],[-296,25]),
      lane('Highline','vl2',[-343,-139],[-384,-117],[-365,-102]),
      lane('Mynatt Ravine','vl4',[-259,197],[-287,226],[-292,239])],
    severia:[
      lane('Laurel Gate','vl3',[5,-15],[51,6],[38,-14]),
      lane('Highline','vl2',[17,-177],[54,-188],[49,-163]),
      lane('East Knob','vl4',[87,83],[113,10],[120,76])],
    return:[
      lane('Laurel Gate','vl3',[68,-12],[99,8],[95,-17]),
      lane('North shoulder','vl3',[69,-62],[107,8],[104,-56]),
      lane('South Bridge','vl3',[69,50],[105,9],[103,57])]
  }
};

function plan(key,openingId,label,description) {
  return Object.freeze({id:ids[key],openingId,label,description});
}
const plans={
  siversk:[
    plan(0,'span','Steel Span','Rifles lead on the highway. Scouts watch the trestle and armor follows the rifles.'),
    plan(1,'ford','Rail Trestle','Foot teams mass at the ford. Heavy armor stays on the bridge road.'),
    plan(2,'pontoon','Pine Ridge','Scouts screen the eastern road. Armor and rifles approach the pontoon.')],
  orchard:[
    plan(0,'secure','Junction','Scouts cover the home farm. Rifles take the center road ahead of armor.'),
    plan(1,'flank','Orchard','Rifles and armor stage west. Guns cover the Junction.'),
    plan(2,'flank','Depot','Rifles and armor stage east. Guns cover the Junction.')],
  axle:[
    plan(0,'fork','Fork','Infantry screen the center. The escort forms ahead of the fuel trucks.'),
    plan(1,'west','Mill Bend','Scouts and armor take the mill road. Rifles cover the Fork.'),
    plan(2,'east','Cottage','Scouts watch the east fields. Armor stages by the turn toward the silos.')],
  laurelgate:[
    plan(0,'gorge_breach','Riverfront','Breach teams lead at the bridgehead. Armor follows US-441.'),
    plan(1,'highline_hook','Highline','Recon and armor stage on the bypass. Rifles cover the river road.'),
    plan(2,'double_envelopment','Mynatt Ravine','Infantry lead on the ravine trail. A second group watches the river.')],
  guard:[
    plan(0,'dig_in','Gate guard','Rifles face west at the arch. Armor waits on the lodge road.'),
    plan(1,'screen','Highline watch','Scouts cover the overlook. Rifles and guns hold the gate approach.'),
    plan(2,'reserve','East Knob','Infantry cover the south flank. Armor stays on the lodge road.')],
  return:[
    plan(0,'dig_in','Gate guard','Form east of the arch. Rifles face the gate with armor behind them.'),
    plan(1,'screen','North screen','Scouts watch the north shoulder. Guns cover the road to the gate.'),
    plan(2,'reserve','South Bridge','Infantry cover the southern bunker. Armor waits along US-441.')]
};

export function deploymentPlans(faction,chapter) {
  if(mapId!=='laurelgate') return plans[mapId];
  if(chapter===4 && faction==='orelia') return plans.return;
  return faction==='severia' ? plans.guard : plans.laurelgate;
}

const roles={
  scout:['Scout','Spot contacts before the column moves.'],
  recon:['Road scout','Check the road ahead of slower vehicles.'],
  rifle:['Lead infantry','Secure cover ahead of the vehicles.'],
  assault:['Breach','Clear defended entrances with rifle support.'],
  armor:['Armor','Support the lead teams from the road.'],
  carrier:['Transport','Carry infantry forward behind the screen.'],
  engineer:['Engineers','Stay near armor for repairs and smoke.'],
  officer:['Command','Help nearby teams recover within 55 m.'],
  mortar:['Mortar','Support the front from behind the line.'],
  gun:['Field gun','Cover the approach with direct fire.'],
  at:['Anti-armor','Watch for vehicles crossing the lane.'],
  mg:['Overwatch','Suppress contacts ahead of the lead teams.']
};
function roleOf(u) {
  return u.isOfficer ? 'officer' : u.crewWeapon==='mortar' ? 'mortar' : u.crewWeapon==='gun' ? 'gun'
    : u.modelKey==='atgm' ? 'at' : u.variant==='support' ? 'mg' : u.variant==='scout' ? 'scout'
    : u.variant==='engineer' ? 'engineer' : u.variant==='recon'||u.variant==='cavalry' ? 'recon'
    : u.modelKey==='breach' ? 'assault' : u.modelKey==='tank' ? 'armor' : u.isVehicle ? 'carrier' : 'rifle';
}

function laneFor(role,plan,side,ordinal) {
  if(ordinal%3===1) return plan ? 0 : side==='orelia' ? 2 : 1;
  if(ordinal%3===2) return plan===1 ? 2 : 1;
  if(mapId==='siversk' && plan===1 && ['armor','engineer','carrier','recon'].includes(role)) return 0;
  if(mapId==='axle' && plan && ['rifle','mg','at','gun'].includes(role)) return 0;
  if(mapId==='laurelgate' && plan===1 && ['rifle','mg','at','gun'].includes(role)) return 0;
  if(plan && ['at','mg','gun'].includes(role)) return 0;
  if(!plan && role==='scout') return mapId==='orchard' && side==='severia' ? 2 : 1;
  return plan;
}

export function deploymentAssignment(unit,presetId='plan_main',chapter,state) {
  const roleKey=roleOf(unit);
  const [role,reason]=roles[roleKey];
  let ordinal=0;
  for(const other of state?.units||[]) {
    if(other.id===unit.id) break;
    if(other.alive && other.faction===unit.faction && !other.isConvoy && !other.carrierId &&
       roleOf(other)===roleKey) ordinal++;
  }
  const group=laneFor(roleKey,Math.max(0,ids.indexOf(presetId)),unit.faction,ordinal);
  const side=mapId==='laurelgate' && chapter===4 && unit.faction==='orelia' ? 'return' : unit.faction;
  const route=routes[mapId][side][group];
  if(unit.isConvoy) return {lane:'Fork',role:'Fuel truck',reason:'Wait for a safe delivery route.',objectiveId:'vl1'};
  if(unit.carrierId) {
    const carrier=state?.units.find(u=>u.id===unit.carrierId && u.isVehicle && !u.carrierId);
    const assignment=carrier && deploymentAssignment(carrier,presetId,chapter,state);
    return {role,lane:assignment?.lane ?? 'Aboard',objectiveId:assignment?.objectiveId ?? route.objectiveId,
      reason:'Ride with the carrier until ordered out.'};
  }
  return {role,reason,lane:route.name,objectiveId:route.objectiveId,roleKey,route};
}
