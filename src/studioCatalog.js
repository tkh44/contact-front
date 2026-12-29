// Keep the website tied to the same inventory audited by the game. A card can
// expose several files (paint, stance, floor) or assemble a live model recipe.
import { getModel, MODEL_KITS } from './game/modelLibrary.js';

export const INFANTRY_POSES = [
  { id:'standing', label:'Ready' }, { id:'crouched', label:'Crouch' },
  { id:'prone', label:'Prone' }, { id:'sprint', label:'Sprint' },
  { id:'atgm', label:'Launcher' }
];

const FIELD_POSES = [
  { id:'standing', label:'Ready' }, { id:'crouched', label:'Crouch' },
  { id:'prone', label:'Prone' }, { id:'walk', label:'Walk' }, { id:'sprint', label:'Sprint' }
];
const cards = [];
function add(id, name, category, description, options = {}) {
  cards.push({ id, name, category, description, ...options });
}

for (const [id,name,description] of [
  ['tank','Main battle tank','Inspect the cannon, turret basket and field stores. Compare the hull protection and stowage used by each faction.'],
  ['ifv','Tracked IFV','A low tracked chassis carries an infantry squad under the cover of an autocannon.'],
  ['btr','Eight-wheel carrier','A wheeled troop carrier with a remote turret, missile pods and deck stores.'],
  ['recon','Recon carrier','A sensor mast replaces the missile pods on this reconnaissance variant of the eight-wheel carrier.'],
  ['cavalry','Light cavalry','An open 4×4 carries three passengers behind the cab and a heavy machine gun up top.']
]) add(id,name,'Armor',description,{hasFaction:true,vehicle:id==='recon'?'btr':id});

// Each soldier uses the same skeletal template, role sockets and animation
// controller as the units on the battlefield. Frame a detail or a patrol.
for (const [id,name,description,variant,roles] of [
  ['scout','Scout sniper patrol','A sniper, spotter and security rifleman. Look for the precision rifle, optics and compact patrol kit.','scout',['sniper','spotter','rifle']],
  ['field','Rifleman','The articulated field uniform, weapon and webbing used by line infantry.','rifle',['rifle']],
  ['engineer','Field engineer','The engineer carries tools and supplies for field repairs.','engineer',['engineer']],
  ['support','Machine gun team','The gunner carries the support weapon while the loader carries ammunition.','support',['mg','loader']],
  ['atgm','Missile gunner','A guided launcher set up on its tripod with the operator behind the sight.','atgm',['gunner']],
  ['assault','Assault specialist','The close-range equipment worn by the breach team.','breach',['breach']],
  ['command','Command detail','A leader, radio operator and drone operator with distinct equipment mounted to the field rig.','officer_drone',['officer','rto','drone_op']]
]) {
  const hasPoses = roles.length===1 && variant!=='atgm';
  add(id,name,'Infantry',description,{hasFaction:true,variant,roles,hasPoses,poses:hasPoses ? FIELD_POSES : undefined});
}

for (const [id,name,category,description] of [
  ['apartment','Panel apartment block','Buildings','Inspect two cutaway floors or compare the intact block with the original collapse study. See Collapsed masonry for the debris generated in battle.'],
  ['grain_silo','Riverside grain silo','Buildings','Siversk’s south-bank grain store, with concrete towers and steel walkways above the mill.'],
  ['mynatt_cantilever_barn','Cantilever barn','Buildings','A broad overhanging roof shelters the log cribs and hay stores at Mynatt.'],
  ['mynatt_log_cabin','Mynatt log cabin','Buildings','A shingled cabin with a stone chimney, used at the Highline and in the ravine.'],
  ['visitor_lodge','Sugarlands visitor lodge','Buildings','The Citadel at Laurel Gate. Stonework supports the timber upper floor and dormer windows.'],
  ['pillbox_bunker','Mountain pillbox','Buildings','The intact concrete defense with sandbags and a camouflaged roof. Compare it with East Shoulder Bastion after the strike.'],
  ['rural_house','Brick townhouse','Buildings','The brick, plaster and roof finishes on this house also dress village buildings.'],
  ['park_gateway_arch','Laurel Gate arch','Infrastructure','Stone piers, timber trusses and lanterns mark the highway entrance to the park.'],
  ['stone_arch_bridge','Double stone arch','Infrastructure','The highway crosses West Prong over two arches separated by a granite cutwater.'],
  ['bridge','Steel truss bridge','Infrastructure','The main road crossing at Siversk, shown with its original water surface and bridge deck.'],
  ['ruined_trestle','Ruined rail trestle','Infrastructure','Twisted girders and broken piers mark the western ford on the Siversk.'],
  ['wreck_truck','Roadblock','Fieldcraft','A burned truck surrounded by sandbags, a concrete barrier, ammunition and a steel obstacle.'],
  ['cover_sandbags','Sandbag wall','Fieldcraft','Stacked burlap bags provide a low firing position.'],
  ['cover_jersey','Jersey barrier','Fieldcraft','A chipped concrete road barrier used to channel traffic.'],
  ['cover_hedgehog','Steel hedgehog','Fieldcraft','Crossed steel beams form a vehicle obstacle.'],
  ['crates_ammo','Ammunition pallet','Fieldcraft','Field supplies and crates stacked for transport.'],
  ['forest','Forest ambush','Landscape','A concealment study. Fade the canopy to inspect the missile team under the branches.']
]) add(id,name,category,description,{hasBuildingState:id==='apartment',hasCanopyFade:id==='forest'});

const categories = {Vehicles:'Armor', Buildings:'Buildings', Cover:'Fieldcraft', Crossings:'Infrastructure', Equipment:'Support', Landscape:'Landscape', Infantry:'Support'};
const descriptions = {
  gristmill:'The West Prong mill with its waterwheel, timber gallery and river footings.',
  bastion:'The bombed-out East Shoulder position. A cutaway reveals the surviving walls and damaged firing bays.',
  casemate:'Inside the mountain defense, with firing ports, protective sandbags and threshold damage.',
  church:'The damaged nave of St. Anne on Broken Axle.',
  windmill:'The intact Orchard Vale landmark with its rotor and tower.',
  village_house:'A chalet assembled from the timber, window and roof pieces used across Laurel Gate.',
  motel:'Balconies, walkways and outside stairs connect the rooms of the Laurel Gate motor court.',
  cottage:'A Siversk corner house with a seed-selected roof, windows and porch.',
  room:'A village chalet with its roof removed to expose the firing positions.',
  rubble:'The masonry and broken timber generated when a town chalet collapses.',
  footbridge:'The infantry crossing over West Prong, with tied arches and a weathered plank deck.',
  road_spans:'The town bridge with a concrete slab and raised shoulders.',
  trestle:'An alternate lightweight study of the broken railway crossing.',
  fuel_truck:'The first tanker in the Broken Axle convoy.',
  sensor:'The mast and optics mounted on the reconnaissance carrier.',
  tank_stores:'The field fittings and protection mounted to a Severian tank hull.',
  bustle:'The basket that moves with a Severian tank turret.',
  crew_weapon:'The deployed anti-tank gun, with wheels, split trails and direct-fire sights.',
  field_gun:'A deployed field piece for direct fire against buildings and fixed positions.',
  mortar_light:'The portable 60 mm mortar in its firing position.',
  mortar_medium:'An 82 mm mortar with a heavier tube and baseplate.',
  missile_tripod:'The guided missile team’s launcher in firing position.',
  weapon_stand:'The folded support carried with the launcher.',
  round:'A mortar bomb as carried by the loader.',
  grove:'Compare birch, pine, hemlock, maple and the remains of a shattered tree.',
  camp:'A reserve camp with field equipment and camouflage screens.',
  boats:'Two grounded workboats from the shallows at Siversk.',
  pack_ammo:'The loader’s spare ammunition and webbing.',
  pack_drone:'Field equipment carried by the drone operator.',
  pack_radio:'The command team’s radio and antenna pack.'
};
for (const kit of MODEL_KITS.filter(k => k.preview)) {
  add(kit.id,kit.name,categories[kit.category],descriptions[kit.id] ?? kit.notes,{sample:true});
}

// Earlier static poses are useful for comparisons and the trailer. Separate
// them from the animated field models rather than presenting them as current.
for (const [id,name] of [
  ['infantry','Fireteam poses'],['breach','Breach formation'],['officer_drone','Officer and drone'],
  ['single_soldier','Standing study'],['single_prone','Prone study']
]) add(id,name,'Reference','An earlier posed study. The Infantry collection shows the articulated soldiers used in battle.',{hasFaction:true,hasPoses:id==='infantry'});

export const STUDIO_ASSETS = Object.freeze(cards);
const byId = new Map(cards.map(card => [card.id,card]));
export function studioModel(state) {
  const card = byId.get(state.asset);
  if (!card) throw new Error('Unknown studio model');
  let id = card.roles ? 'field' : card.vehicle || card.id;
  if (card.hasPoses && !card.roles) id += '_' + state.pose;
  if (card.hasBuildingState) id += '_' + state.buildingState;
  if (card.hasFaction) id += '_' + state.faction;
  const source = getModel(id);
  if (!source?.preview) throw new Error('Missing studio model ' + id);
  return {card, source};
}
