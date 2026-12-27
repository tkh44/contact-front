// Data only. Searching this library never imports Three, starts a match or loads a GLB.
const files = [], kits = [];
const renderer = 'src/game/battleRenderer.js';
const studio = 'src/studio3d.js';
const environment = 'environment';
const rigid = 'Static mesh. Preserve local metre scale and authored pivots.';
function glb(id, name, category, notes, materials, options = {}) {
  const { usage = 'runtime', faction = null, rig = rigid, skin = environment } = options;
  files.push(Object.freeze({
    kind:'glb', id, name, category, notes, materials, usage, faction, rig, skin,
    url:'./assets/models/'+id+'.glb', source:usage === 'runtime' ? renderer : usage === 'studio' ? studio : null,
    factory:null, preview:true
  }));
}

for (const faction of ['orelia','severia']) {
  const suffix = faction === 'orelia' ? ' · Orelia' : ' · Severia';
  const unit = { faction, skin:null };
  const paint = 'Shared faction atlas. Keep identification marks and clone materials before weathering.';
  for (const [id,label,wheels,gun,length] of [
    ['tank','Main battle tank','Running_Gear','Cannon_125mm',8.8],
    ['ifv','Tracked fighting vehicle','Running_Gear','Autocannon_30mm',6.9],
    ['btr','Eight-wheel carrier','Wheels_8x8','Autocannon_30mm',7.3],
    ['cavalry','Reconnaissance 4×4','Wheels_4x4','Heavy_MG',5.15]
  ]) {
    glb(id+'_'+faction,label+suffix,'Vehicles',
      'Battle chassis. Scale uniformly toward '+length+' m along +Z before fitting stores.',paint,
      {...unit,rig:'Keep Turret, '+wheels+' and '+gun+' pivots.'+
        (id==='cavalry' ? ' Passenger_0 through Passenger_2 follow occupied seats.' : '')});
  }
  glb('field_'+faction,'Field soldier rig'+suffix,'Infantry',
    'Live squad template with equipment sockets, pose fallbacks, crew and drone.',paint,
    {...unit,rig:'Extract rig_soldier using extractSoldierRigTemplate. Preserve bones, skin weights and nine clips.'});
  for (const [id,label] of [
    ['infantry_standing','Standing patrol'],['infantry_crouched','Crouched fireteam'],
    ['infantry_prone','Prone fireteam'],['infantry_sprint','Sprinting fireteam'],
    ['infantry_atgm','Missile team'],['breach','Breach team'],['officer_drone','Command and drone']
  ]) glb(id+'_'+faction,label+suffix,'Infantry','Studio formation. Live teams use field_'+faction+'.',
    'Preserve body, optics, weapons and tactical-ring contrast.',
    {...unit,usage:'studio',rig:'Posed display group. Keep relative offsets between members.'});
  for (const [id,label] of [['single_prone','Prone rifleman'],['single_soldier','Standing rifleman']]) {
    glb(id+'_'+faction,label+suffix,'Infantry','Standalone reference retained for individual pose studies.',
      'Preserve sculpted body and weapon finishes.',{...unit,usage:'archive',rig:'Static Rifleman node.'});
  }
}
for (const [state,label,usage] of [
  ['intact','Three floors','runtime'],['cutaway2','Second floor cutaway','runtime'],
  ['cutaway1','First floor cutaway','studio'],['rubbled','Collapsed','studio']
]) glb('apartment_'+state,'Panel block · '+label,'Buildings',
  state==='rubbled' ? 'Studio collapse study. Battles generate masonryDebris on demand.' :
    'Precast apartment variant. Match footprint and story count with dressFlats.',
  'Separate precast, glazing, steel and interior finishes.',{usage,rig:'Retain floor groups, Utilities and the roof group where present.'});
for (const [id,name,use,material] of [
  ['rural_house','Brick townhouse','Studio house and the runtime material source for dressHouse.','cast, brick, wood, glass, roof and plaster. Preserve rural_house_ mesh prefixes.'],
  ['grain_silo','Grain silo','Siversk reinforced silo exterior.','Separate apron, zinc, cast concrete, glass, brick and jute.'],
  ['mynatt_cantilever_barn','Cantilever barn','Mynatt pavilion and packing barn.','Tin roof, hay, dark timber and fieldstone.'],
  ['mynatt_log_cabin','Log cabin','Highline timber office, fire warden station and Mynatt cabin.','Preserve amber_glass emission and cedar shingles.'],
  ['park_gateway_arch','Park gateway','Laurel Gate highway entrance. Keep the road opening clear.','Preserve the park sign and amber glass.'],
  ['visitor_lodge','Visitor lodge','Sugarlands headquarters exterior.','Keep warm windows, signs, granite and timber separate.'],
  ['pillbox_bunker','Mountain pillbox','Intact mountain bunker. Local +Z faces the firing slit.','Concrete, moss, granite, timber, iron and jute.']
]) glb(id,name,'Buildings',use,material);
for(const [id,name,notes] of [
  ['bridge','Steel truss bridge','Siversk span. Hide the embedded river surface in battle.'],
  ['stone_arch_bridge','Double stone arch','West Prong highway bridge. Align the walking plane to crossing C1.'],
  ['ruined_trestle','Ruined rail trestle','Siversk western ford. Keep the submerged ends and open crossing.']
]) glb(id,name,'Crossings',notes,'Keep weathered structural surfaces distinct from asphalt and water.',
  {rig:id==='ruined_trestle' ? rigid : 'Preserve the bridge-deck node for height alignment.'});
glb('forest','Birch and pine grove','Landscape','Studio concealment demo. Runtime stands use instanced trees.',
  'Preserve foliage alpha and two-sided leaves.',{usage:'studio',rig:'Keep Canopy_ groups independently fadeable.'});
for(const [id,name,materials] of [
  ['cover_sandbags','Sandbag wall','Jute, wood, mud and steel.'],
  ['cover_jersey','Jersey barrier','Keep the two road faces, spall and oxide.'],
  ['cover_hedgehog','Steel hedgehog','Separate steel, oxide and zinc.'],
  ['crates_ammo','Ammunition pallet','Single field atlas. Weather the whole prop together.'],
  ['wreck_truck','Wrecked truck','Single field atlas. Preserve the charred cab and ground debris.']
]) glb(id,name,'Cover','Battle cover and studio checkpoint assembly. Dress variants with dressProp.',materials);

// A template is a recipe, not a baked file. Scene-wide builders still have
// searchable entries even when their dependencies prevent isolated rendering.
function kit(id,name,category,module,factory,notes,preview=false,skin=null,rig=rigid) {
  kits.push(Object.freeze({id,name,category,kind:'kit',usage:'template',url:null,faction:null,
    source:'src/game/'+module+'.js',factory,notes,preview,skin,rig,
    materials:skin ? 'Named rural material slots with vertex tint and metre-scaled UVs.' :
      'Keep the factory materials, vertex colors and shared texture ownership.'
  }));
}
const building='Buildings', crossing='Crossings', land='Landscape', arms='Equipment', vehicle='Vehicles';
kit('gristmill','West Prong gristmill',building,'laurelGristmill','buildGristmill','House, footings, timber gallery and undershot wheel.',true,environment,'Wheel is already parented to drive. Spin its local Z axis.');
kit('bastion','East Shoulder Bastion',building,'eastBastion','eastBastion','B3 at 40% integrity. Add to the open casemate and lift the surviving roof for inspection.',true);
kit('casemate','Open casemate',building,'bunkerInterior','bunkerInterior','Live bunker floor, gunports, sandbags and threshold damage.',true);
kit('church','St. Anne church',building,'axleModels','churchExterior','Broken Axle nave with strike damage.',true);
kit('windmill','Vale windmill',building,'windmill','buildWindmill','Intact tower, open room and collapse states.',true,null,'Keep the rotor under the intact root and animate its local pivot.');
kit('village_house','Village chalet',building,'village','villageHouse','Story and roof variants for cottages, shops, depots and lodges.',true,environment);
kit('motel','Alpine motor court',building,'village','motelHouse','Motel galleries, balconies and exterior stairwells from motorCourt.js.',true,environment);
kit('cottage','Siversk cottage',building,'architecture','siverskCottage','Plot-seeded dormers, chimneys and porches.',true,environment);
kit('room','Garrison interior',building,'buildingInterior','interior','Cutaway room with clear firing positions.',true);
kit('rubble','Collapsed masonry',building,'buildingInterior','masonryDebris','Collapsed wall and rubble batches using ruinKits and rubbleSurface.',true);
kit('house_parts','Rural construction kit',building,'village','houseKit','Build walls, roofs and rails by material. Finish before applying dressHouse.',false,environment);
kit('panel_detail','Precast detailing',building,'architecture','dressPanelBlock','Apply after fitting an apartment to its plot.');
kit('fracture','Structural damage',building,'architectureDamage','fractureExterior','Use a renderer record and restoreExterior for rewind.');
kit('footbridge','West Prong footbridge',crossing,'laurelBridges','buildFootbridge','C4 infantry crossing with tied arches and a worn plank deck.',true,null,'Local X follows the span. Keep bridge-deck at deckY.');
kit('road_spans','Mountain road span',crossing,'laurelBridges','buildRoadSpan','C2 and C3 share a slab with different shoulders. Sample shows C3.',true);
kit('trestle','Trestle fallback',crossing,'siverskCrossings','buildTrestleFallback','Procedural rail wreck used before the detailed span loads.',true);
kit('river_crossings','Siversk crossings',crossing,'siverskCrossings','buildSiverskCrossings','Build the secondary crossings in map coordinates.');
kit('fuel_truck','Convoy tanker',vehicle,'axleModels','fuelTruck','Numbered Broken Axle fuel convoy.',true,null,'Use truck as the root. Keep wheels for the vehicle rig.');
kit('sensor','Recon sensor mast',vehicle,'vehicleKits','sensorParts','Bake optics and mast with equipmentMesh.',true);
kit('tank_stores','Tank field stores',vehicle,'vehicleKits','chassisParts','Hull fittings in vehicle-local coordinates.',true);
kit('bustle','Turret bustle',vehicle,'vehicleKits','bustleParts','Parent to the rotating turret.',true);
kit('vehicle_rig','Vehicle motion',vehicle,'vehicleMotion','rigVehicle','Attach to a normalized chassis for gun recoil, muzzle and wheel pivots.');
kit('soldier_rig','Soldier and role kits','Infantry','soldierRig','createSoldierRig','Extract a field template, choose a faction and socket a role kit.',false,null,'Update with updateSoldierRig and release with disposeSoldierRig.');
kit('specialists','Specialist equipment','Infantry','worldModels','fitSpecialistKit','Shared packs and role accessories on a live model.');
for(const [id,name] of [['crew_weapon','Anti-tank gun'],['field_gun','Field gun'],['mortar_light','Light mortar'],['mortar_medium','Medium mortar']])
  kit(id,name,arms,'crewWeaponModels','makeCrewWeapon','Crew-served weapon in its deployed pose.',true,null,'Use rig.root. Preserve tube, wheels, trails and muzzle.');
kit('missile_tripod','Anti-tank launcher',arms,'specialistModels','missileTripod','Freestanding guided missile tripod.',true);
kit('weapon_stand','Folded launcher stand',arms,'specialistModels','foldingStand','Carried stand in socket coordinates.',true);
kit('round','Mortar round',arms,'specialistModels','mortarRound','Loader accessory for light and medium mortars.',true);
kit('grove','Woodland species',land,'worldModels','createWoodlandKit','Birch, pine, hemlock, maple and a shattered snag.',true);
kit('camp','Reserve camp','Cover','laurelCamp','buildLaurelCamp','Tent lines, command station and camouflage screens.',true);
kit('checkpoint','Highway checkpoint','Cover','laurelCheckpoint','buildLaurelCheckpoint','Sign atlas, barbed wire and barricades. Requires browser canvas and map-wide placement.');
kit('field_posts','Field posts','Cover','laurelFieldPostModels','dressFieldPosts','Pass the town drawing helpers and seeded random stream.');
kit('earthworks','Trenches and fighting bays','Cover','earthworkModels','dressEarthworks','Refine the terrain before placing timber, bags and blasted earth.');
kit('cover_variants','Cover variations','Cover','propVariants','dressProp','Fit cover details to the original prop and cache shared parts.');
for(const [id,name,module,factory,notes] of [
  ['woodland','Woodland stands','worldModels','buildWoodland','Use createWoodlandKit and keep separate canopy meshes for fading.'],
  ['hedges','Hedgerows','worldModels','buildHedgerows','Use simulated hedge sites and clear road margins.'],
  ['apple_rows','Apple orchards','laurelOrchard','buildAppleRows','Requires a woodland kit and ground heights.'],
  ['understory','Laurel understory','laurelUnderstory','buildLaurelUnderstory','Plant in the spaces left by paths and stands.'],
  ['river','West Prong water','westProng','buildWestProng','Requires the graded terrain geometry, river samples and shader uniforms.'],
  ['boats','Grounded workboats','riverCraft','addRiverCraft','Place both boats in the Siversk shallows.'],
  ['riverbank','Riverbank dressing','riparian','addRiparianDetails','Requires the Siversk map and road mask.'],
  ['farm_props','Farm machinery','farmProps','addFarmProps','Tractors and field props follow parcel and road data.'],
  ['fields','Crop parcels','farmland','fieldMap','Bake parcel masks for the harvest shader.'],
  ['farmyards','Workshops and farmyards','yardArt','workshop','Use the yard builder callbacks, plot dimensions and seeded random stream.'],
  ['paddocks','Breakable fences','fenceModels','buildPaddocks','Match fenceRuns and update broken bays from the simulation.'],
  ['settlement','Siversk settlement','settlement','addSettlement','Roadside lots, structures and woodland screens.'],
  ['town','Mountain town','laurelTown','buildLaurelTown','Shop signs, waterfront walls, stairways and field posts.'],
  ['parking','Motor court grounds','laurelMotorCourt','buildLaurelMotorCourt','Dress motel parking areas on the graded terrain.'],
  ['axle','Broken Axle landscape','axleLandscape','addAxleLandscape','Roads, battlefield debris and convoy scenery in map coordinates.']
]) kit(id,name,land,module,factory,notes,id==='boats');

for (const [role,name] of [['ammo','Ammunition'],['drone','Drone operator'],['radio','Radio operator']])
  kit('pack_'+role,name+' pack','Infantry','specialistModels','assistantPack',
    'Back socket accessory. Pass the faction palette and role '+role+'.',true);

export const GLB_MODELS = Object.freeze(files);
export const MODEL_KITS = Object.freeze(kits);
export const MODEL_LIBRARY = Object.freeze([...files,...kits]);
const byId = new Map(MODEL_LIBRARY.map(entry => [entry.id,entry]));
export function getModel(id) { return byId.get(id) ?? null; }
export function findModels({category,usage,kind,faction,query=''}={}) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return MODEL_LIBRARY.filter(m => {
    if ((category && m.category!==category) || (usage && m.usage!==usage) ||
        (kind && m.kind!==kind) || (faction && m.faction!==faction)) return false;
    if (!words[0]) return true;
    const text = Object.values(m).join(' ').toLowerCase();
    return words.every(word=>text.includes(word));
  });
}
