// Broken Axle. The relief column follows the two paved routes through the
// parish. Scouts can use the orchard tracks before committing a truck.
const freezeRows = rows => Object.freeze(rows.map(Object.freeze));
const points = pairs => freezeRows(pairs.map(([x,z]) => ({x,z})));
const approach = [[0,240],[10,155],[0,60]];
export const westRoute = points([...approach,[-87,12],[-132,-60],[-212,-92],[-235,-158],[-315,-231]]);
export const eastRoute = points([...approach,[93,-2],[145,-72],[227,-127],[315,-231]]);

export const setupZones = Object.freeze({
  severia:Object.freeze({ minX:-456, maxX:456, minZ:-300, maxZ:-180 }),
  orelia:Object.freeze({ minX:-456, maxX:456, minZ:180, maxZ:300 })
});

export const objectives = freezeRows([
  {id:'vl1',name:'Fork',x:0,z:60,radius:39,points:0,value:0},
  {id:'vl2',name:'West Depot',x:-315,z:-231,radius:36,points:0,value:0},
  {id:'vl3',name:'East Silos',x:315,z:-231,radius:36,points:0,value:0},
  {id:'vl4',name:'Mill Bend',x:-150,z:-65,radius:46,points:0,value:0,road:'west'},
  {id:'vl5',name:'Cottage',x:156,z:-80,radius:44,points:0,value:0,road:'east'}
]);

function road(kind,halfWidth,route) {
  return route.slice(1).map(({x:x2,z:z2},i)=>({
    kind,halfWidth,x1:route[i].x,z1:route[i].z,x2,z2
  }));
}
const lane = (...pairs) => road('cobblestone',5.5,points(pairs));
const track = (...pairs) => road('mud_road',4,points(pairs));
export const roads = freezeRows([
  ...road('asphalt',8,[{x:-9,z:320},...westRoute,{x:-420,z:-257},{x:-480,z:-257}]),
  ...road('asphalt',8,[...eastRoute.slice(2),{x:418,z:-209},{x:480,z:-204}]),
  // The parish square, the old military road between the depots and
  // a shorter lateral link let the escort move ahead of a change of plan.
  ...lane([-87,12],[-28,-12],[49,-19],[93,-2]),
  ...lane([-315,-231],[-240,-263],[-57,-233],[68,-250],[239,-275],[315,-231]),
  // Clear the Wheelwright yard between the roadside barrier and shell hole.
  ...lane([-212,-92],[-197,-98],[-183,-124],[-115,-127],[29,-130],[145,-72]),
  ...track([0,240],[-104,214],[-193,167],[-239,99],[-220,22],[-212,-92]),
  ...track([10,155],[123,130],[217,48],[227,-127]),
  ...track([-239,99],[-157,72],[-87,12]),
  ...track([217,48],[137,53],[93,-2]),
  ...track([29,-130],[68,-250],[55,-320]),
  ...track([-315,-231],[-364,-169],[-379,-49],[-480,9]),
  ...track([315,-231],[385,-139],[398,20],[480,89]),
  ...track([-193,167],[-337,200],[-480,290]),
  ...track([123,130],[235,153],[362,205],[480,218])
]);

// Damage is present on frame one. Positions beside the carriageway remain
// enterable and ruined plots provide the same cover as fresh shell damage.
function house(id,name,x,z,rotY=0,state='intact',style='croft') {
  return {id:'bldg_'+id,name,kind:'house',x,z,width:14,depth:12,height:7.5,rotY,
    stories:2,maxHp:190,cover:.74,garrisonable:true,passable:false,state,style};
}
export const buildings = freezeRows([
  {...house('church','St. Anne’s Church',2,24),kind:'church',width:16,depth:24,height:18,stories:3,cover:.84,maxHp:330},
  house('vestry','Parish House',-25,17,-.1,'intact','post'),
  house('choir','Burned School',-62,-14,-.22,'rubbled'),
  house('smithy','Blacksmith',31,13,-.08,'cutaway2','mill'),
  house('square','The Bell Inn',-29,67,.14,'intact','baker'),
  house('apothecary','Apothecary',30,64,-.2,'intact','dovecote'),
  house('hospice','Ruined Hospice',61,41,-.38,'rubbled'),
  house('cottage','Quince Cottage',-60,48,.27,'cutaway2','garden'),
  house('rectory','Old Rectory',-17,-34,-.1,'intact','lodge'),
  house('barn','Burnt Barn',43,-39,.17,'rubbled'),
  // The western village is staggered along the old road.
  house('toll','West Toll House',-349,-214,.15,'intact','depot'),
  house('cooper','Cooperage',-300,-254,-.2,'cutaway2','cider'),
  house('station','Freight Office',-317,-262,.03,'intact','station'),
  house('chapel','Ruined Chapel',-353,-262,.07,'rubbled'),
  house('shop','Tailor',-365,-223,.14,'intact','baker'),
  {...house('quarters','Depot Quarters',-303,-181,-.15,'intact'),kind:'apartment',
    width:28,depth:16,height:14,stories:4,cover:.85,maxHp:320},
  house('snack','Roadside Café',-245,-122,.16,'cutaway2','shepherd'),
  house('nursery','Orchard Lodge',-192,-65,.22,'intact','orchard'),
  house('wheel','Wheelwright',-174,-102,-.16,'cutaway2','mill'),
  house('mill','Mill Ruins',-154,-37,.35,'rubbled'),
  // Low workshops, isolated grain towers and their dispatch yard.
  {...house('elevator','East Grain Elevator',350,-251),kind:'silo',width:30,depth:24,
    height:18,stories:4,cover:.88,maxHp:420},
  house('weigh','Weigh Station',354,-207,.19,'intact','station'),
  house('gate','Gate Office',284,-229,.07,'intact','depot'),
  house('compressor','Smashed Pumphouse',313,-267,.08,'rubbled'),
  house('stables','East Stables',258,-127,-.12,'intact','dairy'),
  house('forge','Ruined Workshop',202,-137,.09,'rubbled'),
  house('lock','Lock Keeper’s House',129,-98,.13,'intact','lodge'),
  house('gatehouse','Canal Cottage',167,-58,.17,'cutaway2','dovecote'),
  house('pear','Pear Farm',113,107,-.1,'intact','orchard'),
  house('apiary','Apiary',-164,98,-.13,'intact','lodge'),
  house('south','South Farm',-44,248,.07,'intact','dairy'),
  house('granary','Shed Ruins',49,260,-.08,'rubbled')
]);

// The tree belts separate long sight lines without closing the lanes to
// wheeled vehicles. Leave the central shoulders open to see the fork.
export const forests = freezeRows([
  ['Windbreak',-65,122,25],['Walnut Walk',-118,114,20,'orchard'],
  ['Beech Copse',76,96,20],['Pear Rows',141,81,21,'orchard'],
  ['Pear Rows',177,110,16,'orchard'],['Elm Hollow',56,165,14],
  ['Orchard',-198,111,20,'orchard'],['Orchard',-196,59,16,'orchard'],
  ['Mill Wood',-152,24,29],['Mill Wood',-181,7,32],
  ['Oak Belt',-48,-54,21],['Ash Wood',-81,-82,30],
  ['Ash Wood',-15,-94,18],['Birch Ridge',78,-66,25],
  ['Birch Ridge',101,-72,14],['Parish Pines',154,8,25],
  ['Parish Pines',186,-13,21],['Alder Wood',193,-76,15],
  ['Depot Poplars',-280,-141,25],['Depot Poplars',-302,-115,19],
  ['Burnt Wood',-163,-177,31],['Front Wood',88,-151,23],
  ['Larch Copse',212,-178,17],['Wind Farm',-337,79,58],
  ['Spur',-286,27,39],['Spur',-333,-27,26],
  ['Old Fort',-415,88,44],['Wind Farm',329,35,51],
  ['Cedar Stand',275,-31,34],['Boundary Wood',434,-113,36],
  ['Plantation',-434,-175,35],['Big Oaks',-352,251,25],
  ['Beech',312,262,38],['Alder',411,154,27]
].map(([name,x,z,radius,kind],i)=>({id:'forest_axle_'+i,name,x,z,radius,...(kind?{kind}:{})})));

const propStats = {
  sandbags:{cover:.60,radius:2.2}, jersey:{cover:.62,radius:2.2},
  crates:{cover:.45,radius:2.4}, wreck_truck:{cover:.65,radius:3},
  hedgehog:{cover:.32,radius:1.6}
};
export const props = freezeRows([
  ['wreck_truck',-12,121,.3],['jersey',24,126,-.17],['sandbags',25,119,.1],
  ['sandbags',29,119,-.08],['crates',29,125,.35],['crates',-23,242,.16],
  ['wreck_truck',-42,54,-.45],['wreck_truck',52,8,1.7],
  ['jersey',-13,76,1.51],['jersey',15,78,1.63],['hedgehog',-19,79,.4],
  ['sandbags',-10,39,.08],['sandbags',-5,40,.04],['sandbags',14,36,-.24],
  ['crates',-17,30,.1],['crates',22,29,.33],
  ['sandbags',-91,-16,-.28],['sandbags',-87,-17,-.2],['wreck_truck',-121,-18,-.7],
  ['crates',-147,-83,.19],['wreck_truck',-166,-94,.3],['jersey',-202,-105,.61],
  ['sandbags',-233,-180,-.6],['sandbags',-229,-183,-.56],['crates',-228,-175,.24],
  ['wreck_truck',-257,-157,1.23],['wreck_truck',-316,-203,.75],
  ['crates',-313,-213,-.1],['jersey',-295,-228,.63],['sandbags',-336,-249,.13],
  ['sandbags',-332,-249,-.03],['hedgehog',-341,-249,-.27],
  ['sandbags',112,9,.1],['sandbags',115,13,.24],['wreck_truck',127,-20,-.84],
  ['crates',138,-40,-.11],['wreck_truck',197,-86,1.16],['jersey',200,-93,-.18],
  ['sandbags',236,-165,.15],['sandbags',240,-164,.19],['crates',231,-162,-.73],
  ['wreck_truck',303,-188,1.31],['crates',331,-240,.25],['jersey',311,-208,-.92],
  ['sandbags',322,-209,.29],['sandbags',337,-214,.27],['hedgehog',341,-214,.17],
  ['crates',-172,85,.35],['crates',131,112,.22],['wreck_truck',-34,-116,-1.42]
].map(([kind,x,z,rotY],i)=>({id:'prop_axle_'+i,kind,x,z,rotY,...propStats[kind]})));

export function isCourtyard(x,z) {
  return (Math.abs(x)<58 && Math.abs(z-27)<40) ||
    (Math.abs(x+322)<49 && Math.abs(z+230)<42) ||
    (Math.abs(x-325)<45 && Math.abs(z+230)<39) ||
    (Math.abs(x)<54 && Math.abs(z-245)<21);
}

// Low swells break up the light. The wide shoulders are no higher than a
// cottage roof and neither convoy lane needs a climb or a river crossing.
export function elevation(x,z) {
  const ripple = .36*Math.sin(x/61)*Math.cos(z/48) + .24*Math.sin((x+z)/69);
  const west = Math.max(0,1-((x+326)/135)**2-((z-50)/134)**2);
  const east = Math.max(0,1-((x-318)/128)**2-((z-22)/145)**2);
  return 2.6 + ripple + 2.7*west*west + 2.3*east*east;
}
