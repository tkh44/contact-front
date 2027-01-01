// Pure Zero-DOM Map & Terrain Data for IRON CROSSING
// Runs identically in Browser ES Modules, Web Workers, and Node.js CLI.

export { mapId as MAP_ID } from './scenario.js';
import { createFieldPosts } from './laurelFieldworks.js';
import { excavation } from './earthworks.js';
import { isOrchard, isAxle, isLaurelGate } from './scenario.js';
import * as orchard from './orchardData.js';
import * as axle from './axleData.js';
import * as laurelGate from './laurelGateData.js';

const inland = isAxle ? axle : isOrchard ? orchard : null;
const customMap = isLaurelGate ? laurelGate : inland;

export const MAP_BOUNDS = Object.freeze({
  minX: -480,
  maxX: 480,
  minZ: -320,
  maxZ: 320,
  width: 960,
  depth: 640
});

export const SETUP_ZONES = customMap ? customMap.setupZones : Object.freeze({
  severia: Object.freeze({ minX: -456, maxX: 456, minZ: -310, maxZ: -210 }),
  orelia: Object.freeze({ minX: -456, maxX: 456, minZ: 210, maxZ: 310 })
});

export const BRIDGE_BOUNDS = Object.freeze({
  id: 'central_bridge',
  name: 'Central Steel Span Bridge',
  minX: -10,
  maxX: 10,
  minZ: -46,
  maxZ: 46,
  deckY: 4.5,
  centerX: 0,
  northEntryZ: -54,
  southEntryZ: 54
});

// The engineers' ribbon bridge sits low on the eastern bend. Unlike the
// permanent span, its approaches are dirt and it carries no capture flag.
export const PONTOON_BOUNDS = Object.freeze({
  id: 'east_pontoon', name: 'Pine Ridge Pontoon', centerX: 276,
  minX: 269, maxX: 283, minZ: -40, maxZ: 48, deckY: 1.1,
  northEntryZ: -50, southEntryZ: 58
});

export const FORD_BOUNDS = Object.freeze({
  id: 'western_ford',
  name: 'Western Ruined Rail Trestle Ford',
  minX: -322,
  maxX: -302,
  minZ: -44,
  maxZ: 44,
  fordY: 0.2,
  centerX: -312,
  northEntryZ: -52,
  southEntryZ: 52
});

export const CROSSINGS = isLaurelGate ? laurelGate.crossings : inland ? Object.freeze([]) : Object.freeze([BRIDGE_BOUNDS, FORD_BOUNDS, PONTOON_BOUNDS]);
export const RIVER_POLYLINE = isLaurelGate ? laurelGate.riverPolyline : null;
export const RIDGE_TRAILS = isLaurelGate ? laurelGate.ridgeTrails : Object.freeze([]);
export const LANDMARKS = isLaurelGate ? laurelGate.landmarks : null;

// Speed multipliers per terrain type for infantry, wheeled (BTR), tracked (MBT), and amphibious (BMP-9)
export const TERRAIN_SPEED_MULTIPLIERS = Object.freeze({
  bridge: Object.freeze({ infantry: 1.05, wheeled: 1.35, tracked: 1.15, amphibious: 1.15 }),
  trail: Object.freeze({ infantry: 1.0, wheeled: 0.55, tracked: 0.6, amphibious: 0.58 }),
  footbridge: Object.freeze({ infantry: 0.98, wheeled: 0.0, tracked: 0.0, amphibious: 0.0 }),
  asphalt: Object.freeze({ infantry: 1.05, wheeled: 1.35, tracked: 1.15, amphibious: 1.15 }),
  cobblestone: Object.freeze({ infantry: 1.02, wheeled: 1.35, tracked: 1.1, amphibious: 1.1 }),
  urban: Object.freeze({ infantry: 0.96, wheeled: 0.95, tracked: 0.9, amphibious: 0.92 }),
  field: Object.freeze({ infantry: 0.92, wheeled: 0.55, tracked: 0.95, amphibious: 0.95 }),
  mud_road: Object.freeze({ infantry: 0.86, wheeled: 0.55, tracked: 0.9, amphibious: 0.92 }),
  forest: Object.freeze({ infantry: 0.76, wheeled: 0.0, tracked: 0.54, amphibious: 0.58 }),
  ford: Object.freeze({ infantry: 0.72, wheeled: 0.0, tracked: 0.0, amphibious: 0.78 }),
  cliff: Object.freeze({ infantry: 0.55, wheeled: 0.0, tracked: 0.0, amphibious: 0.0 }),
  water: Object.freeze({ infantry: 0.0, wheeled: 0.0, tracked: 0.0, amphibious: 0.0 })
});

export const TERRAIN_COVER = Object.freeze({
  bridge: 0.18,
  footbridge: 0.22,
  trail: 0.18,
  asphalt: 0.04,
  cobblestone: 0.1,
  urban: 0.34,
  field: 0.12,
  mud_road: 0.08,
  forest: 0.54,
  ford: 0.22,
  cliff: 0.38,
  water: 0.0
});

export const INITIAL_VLS = customMap ? customMap.objectives : Object.freeze([
  Object.freeze({
    id: 'vl1',
    name: 'Central Steel Span',
    x: 0,
    z: 0,
    points: 25,
    value: 25,
    radius: 28
  }),
  Object.freeze({
    id: 'vl2',
    name: 'North Bridgehead',
    x: 0,
    z: -78,
    points: 20,
    value: 20,
    radius: 30
  }),
  Object.freeze({
    id: 'vl3',
    name: 'Town Square Flats',
    x: -85,
    z: -145,
    points: 20,
    value: 20,
    radius: 34
  }),
  Object.freeze({
    id: 'vl4',
    name: 'Riverside Grain Silo',
    x: 140,
    z: 115,
    points: 20,
    value: 20,
    radius: 34
  }),
  Object.freeze({
    id: 'vl5',
    name: 'Northeast Pine Ridge',
    x: 310,
    z: -155,
    points: 15,
    value: 15,
    radius: 36
  }),
  Object.freeze({
    id: 'vl6',
    name: 'Ruined Rail Trestle',
    x: -312,
    z: 0,
    points: 20,
    value: 20,
    radius: 34
  }),
  Object.freeze({
    id: 'vl7',
    name: 'Birch Lane Farm',
    x: -143,
    z: 159,
    points: 25,
    value: 25,
    radius: 35
  })
]);

// The railway quarter forms a chain of positions from the ford to the
// main square. Keep the lane between each pair open for infantry and armor.
const townLots = [
  ['points', 'Switchman’s House', -289, -110],
  ['coal', 'Coal Yard Office', -252, -121],
  ['depot', 'Platform Flats', -214, -170, true],
  ['stock', 'Stockyard House', -207, -128],
  ['bakery', 'Bakery Row', -162, -104],
  ['clinic', 'District Clinic', -160, -172, true],
  ['station', 'Old Station Road', -116, -190],
  ['shop', 'Market Stores', -107, -96],
  ['school', 'Schoolhouse', -47, -183],
  ['exchange', 'Exchange House', -23, -122],
  ['green', 'Green Lane', 27, -119],
  ['laundry', 'Riverside Laundry', 82, -103],
  ['brewery', 'Brewery Flats', 75, -173, true],
  ['gardens', 'Garden Street', 107, -127],
  ['gate', 'Ridge Toll Cottage', 129, -104],
  ['rail', 'Southern Rail Cabin', -284, 122],
  ['pump', 'Pumping Station', 246, 73]
];


export const INITIAL_BUILDINGS = customMap ? customMap.buildings : Object.freeze([
  Object.freeze({
    id: 'bldg_apt_sq_west',
    name: 'Town Square West Flats',
    kind: 'apartment',
    x: -116,
    z: -166,
    width: 28,
    depth: 16,
    height: 14,
    stories: 4,
    rotY: 0,
    cover: 0.85,
    maxHp: 320,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_apt_sq_north',
    name: 'Town Square North Flats',
    kind: 'apartment',
    x: -60,
    z: -201,
    width: 28,
    depth: 16,
    height: 14,
    stories: 4,
    rotY: 0,
    cover: 0.85,
    maxHp: 320,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_apt_sq_east',
    name: 'Town Square Overwatch Flats',
    kind: 'apartment',
    x: -50,
    z: -123,
    width: 16,
    depth: 28,
    height: 14,
    stories: 4,
    rotY: Math.PI * 0.5,
    cover: 0.85,
    maxHp: 320,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_apt_river_east',
    name: 'Riverfront Block 4',
    kind: 'apartment',
    x: 56,
    z: -118,
    width: 28,
    depth: 16,
    height: 14,
    stories: 4,
    rotY: 0,
    cover: 0.85,
    maxHp: 320,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_nb_west',
    name: 'North Ramp West Corner House',
    kind: 'house',
    x: -32,
    z: -93,
    width: 14,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: 0,
    cover: 0.74,
    maxHp: 190,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_nb_east',
    name: 'North Ramp East Corner House',
    kind: 'house',
    x: 32,
    z: -94,
    width: 14,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: 0,
    cover: 0.74,
    maxHp: 190,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_street_w1',
    name: 'Lenina Street Townhouse 12',
    kind: 'house',
    x: -164,
    z: -131,
    width: 15,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: 0.12,
    cover: 0.74,
    maxHp: 190,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_street_w2',
    name: 'Rail Spur Brick Cottage',
    kind: 'house',
    x: -216,
    z: -109,
    width: 14,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: -0.14,
    cover: 0.72,
    maxHp: 185,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_hwy_ne',
    name: 'North Highway Dispatch House',
    kind: 'house',
    x: 36,
    z: -168,
    width: 15,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: 0,
    cover: 0.74,
    maxHp: 190,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_silo_main',
    name: 'Riverside Concrete Grain Silo',
    kind: 'silo',
    x: 140,
    z: 115,
    width: 30,
    depth: 24,
    height: 18,
    stories: 4,
    rotY: 0,
    cover: 0.88,
    maxHp: 420,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_silo_mill',
    name: 'Silo Weighbridge Annex',
    kind: 'house',
    x: 184,
    z: 121,
    width: 16,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: -0.18,
    cover: 0.74,
    maxHp: 200,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_sb_west',
    name: 'South Bridgehead Tollhouse',
    kind: 'house',
    x: -34,
    z: 84,
    width: 14,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: 0,
    cover: 0.74,
    maxHp: 190,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_house_sw_farm',
    name: 'Birch Lane Farmhouse',
    kind: 'house',
    x: -146,
    z: 148,
    width: 15,
    depth: 12,
    height: 7.5,
    stories: 2,
    rotY: 0.22,
    cover: 0.72,
    maxHp: 185,
    garrisonable: true,
    passable: false
  }),
  Object.freeze({
    id: 'bldg_trestle_ruins',
    name: 'Collapsed Railway Trestle Piers',
    kind: 'trestle',
    x: -326,
    z: 0,
    width: 9,
    depth: 68,
    height: 8.6,
    stories: 1,
    rotY: 0,
    cover: 0.56,
    maxHp: 500,
    garrisonable: false,
    passable: true
  }),
  ...townLots.map(([key, name, x, z, flats]) => Object.freeze({
    id: 'bldg_' + (flats ? 'apt_' : 'house_') + key, name,
    kind: flats ? 'apartment' : 'house', x, z, width: flats ? 28 : 14,
    depth: flats ? 16 : 12, height: flats ? 14 : 7.5, stories: flats ? 4 : 2,
    rotY: 0, cover: flats ? .85 : .72, maxHp: flats ? 320 : 185,
    garrisonable: true, passable: false
  }))
]);

export const INITIAL_FORESTS = customMap ? customMap.forests : Object.freeze([
  // Northeast Pine & Birch Ridge
  Object.freeze({ id: 'forest_ne_crest', name: 'NE Pine Ridge Crest', x: 320, z: -162, radius: 46 }),
  Object.freeze({ id: 'forest_ne_west', name: 'NE Ridge West Slope', x: 246, z: -133, radius: 32 }),
  Object.freeze({ id: 'forest_ne_east', name: 'NE Ridge East Woods', x: 382, z: -124, radius: 38 }),
  Object.freeze({ id: 'forest_ne_north', name: 'NE Ridge Rear Pines', x: 228, z: -194, radius: 34 }),
  // Southwest Birch Woods (flanking approach to Western Ford)
  Object.freeze({ id: 'forest_sw_main', name: 'SW Birch Grove', x: -248, z: 130, radius: 21 }),
  Object.freeze({ id: 'forest_sw_bank', name: 'West Ford South Birches', x: -356, z: 92, radius: 34 }),
  Object.freeze({ id: 'forest_sw_south', name: 'SW Timber Stand', x: -214, z: 184, radius: 34 }),
  // Northwest Birch Copse
  Object.freeze({ id: 'forest_nw_bank', name: 'West Ford North Birches', x: -356, z: -94, radius: 34 }),
  Object.freeze({ id: 'forest_nw_rear', name: 'NW Rail Woods', x: -268, z: -168, radius: 34 }),
  Object.freeze({ id: 'forest_sw_link', name: 'Freight Embankment', x: -253, z: 73, radius: 17 }),
  Object.freeze({ id: 'forest_nw_link', name: 'Railway Cut', x: -239, z: -59, radius: 14 }),
  Object.freeze({ id: 'forest_river_birches', name: 'Old Landing', x: 85, z: 69, radius: 12 }),
  Object.freeze({ id: 'forest_ridgefoot', name: 'Black Pine Hollow', x: 188, z: -65, radius: 19 }),
  Object.freeze({ id: 'forest_east_landing', name: 'Alder Point', x: 307, z: -58, radius: 21 }),
  Object.freeze({ id: 'forest_millback', name: 'Mill Paddock', x: -174, z: 199, radius: 18 }),
  // Southeast Orchard Windbreak
  Object.freeze({ id: 'forest_se_orchard1', name: 'SE Orchard Windbreak West', x: 239, z: 115, radius: 25 }),
  Object.freeze({ id: 'forest_se_orchard2', name: 'SE Orchard Windbreak East', x: 327, z: 103, radius: 39 }),
  Object.freeze({ id: 'forest_s_silo_copse', name: 'Silo South Copse', x: 80, z: 162, radius: 28 })
]);

export const INITIAL_PROPS = customMap ? customMap.props : Object.freeze([
  ...[-1, 1].flatMap(side => [
    ['sandbags', 263, 56, .18, .60, 2.2],
    ['sandbags', 259, 57, -.28, .60, 2.2],
    ['jersey', 286, 53, 1.20, .62, 2.2],
    ['crates', 289, 64, .02, .45, 2.4],
    ['wreck_truck', 295, 70, .84, .65, 3]
  ].map(([kind, x, z, yaw, cover, radius], i) => Object.freeze({
    id: `pontoon_${side}_${i}`, kind, x, z: z * side + 4,
    rotY: side === 1 ? yaw : Math.PI - yaw, cover, radius
  }))),
  // Field checkpoints. Leave both carriageways and deployment slots clear.
  ...[-1, 1].flatMap(side => [
    ['sandbags', -21, 217, .08, .60, 2.2],
    ['sandbags', -25, 217, -.07, .60, 2.2],
    ['sandbags', 17, 217, -.18, .60, 2.2],
    ['jersey', 11.3, 211, 1.31, .62, 2.2],
    ['jersey', -12.6, 225, .12, .62, 2.2],
    ['jersey', -12.2, 246, -.14, .62, 2.2],
    ['crates', -22, 252, .26, .45, 2.4],
    ['crates', 29, 218, -.14, .45, 2.4],
    ['wreck_truck', -32, 244.5, 1.15, .65, 3],
    ['sandbags', 16, 54, -.23, .60, 2.2],
    ['jersey', -18, 54, .18, .62, 2.2],
    ['wreck_truck', side === 1 ? -14.4 : 15.1, 64, -.72, .65, 3],
    ['sandbags', -12.1, 69, -.14, .60, 2.2]
  ].map(([kind, x, z, yaw, cover, radius], i) => Object.freeze({
    id: `checkpoint_${side === 1 ? 's' : 'n'}_${i}`, kind, x, z: z * side,
    rotY: side === 1 ? yaw : Math.PI - yaw, cover, radius
  }))),

  // Bridge & bridgehead cover props (center roadway kept passable for armor)
  Object.freeze({ id: 'prop_wreck_bridge_n', kind: 'wreck_truck', x: -5.6, z: -14, rotY: 0.18, cover: 0.65, radius: 3.0 }),
  Object.freeze({ id: 'prop_wreck_bridge_s', kind: 'wreck_truck', x: 5.4, z: 18, rotY: -0.22, cover: 0.65, radius: 3.0 }),
  Object.freeze({ id: 'prop_wreck_nb', kind: 'wreck_truck', x: -15.5, z: -64, rotY: 0.62, cover: 0.65, radius: 3.0 }),
  Object.freeze({ id: 'prop_wreck_sb', kind: 'wreck_truck', x: 16.0, z: 68, rotY: -0.48, cover: 0.65, radius: 3.0 }),

  // Concrete Jersey barriers at bridge approaches
  Object.freeze({ id: 'prop_jersey_nb_w', kind: 'jersey', x: -11.5, z: -56, rotY: 0.25, cover: 0.62, radius: 2.2 }),
  Object.freeze({ id: 'prop_jersey_nb_e', kind: 'jersey', x: 11.5, z: -58, rotY: -0.25, cover: 0.62, radius: 2.2 }),
  Object.freeze({ id: 'prop_jersey_sb_w', kind: 'jersey', x: -11.5, z: 58, rotY: -0.2, cover: 0.62, radius: 2.2 }),
  Object.freeze({ id: 'prop_jersey_sb_e', kind: 'jersey', x: 11.5, z: 56, rotY: 0.2, cover: 0.62, radius: 2.2 }),
  Object.freeze({ id: 'prop_jersey_sq_1', kind: 'jersey', x: -72, z: -112, rotY: 0.05, cover: 0.62, radius: 2.2 }),

  // Sandbag firing parapets
  Object.freeze({ id: 'prop_sb_nb_1', kind: 'sandbags', x: -18, z: -68, rotY: 0, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_nb_2', kind: 'sandbags', x: 22, z: -68, rotY: 0, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_south_1', kind: 'sandbags', x: -18, z: 72, rotY: Math.PI, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_south_2', kind: 'sandbags', x: 20, z: 72, rotY: Math.PI, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_ford_s1', kind: 'sandbags', x: -324, z: 50, rotY: Math.PI, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_ford_s2', kind: 'sandbags', x: -298, z: 48, rotY: Math.PI, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_ford_n1', kind: 'sandbags', x: -324, z: -50, rotY: 0, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_ford_n2', kind: 'sandbags', x: -298, z: -48, rotY: 0, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_silo_1', kind: 'sandbags', x: 120, z: 92, rotY: Math.PI, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_silo_2', kind: 'sandbags', x: 156, z: 90, rotY: Math.PI, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_ridge_1', kind: 'sandbags', x: 296, z: -136, rotY: 0.2, cover: 0.6, radius: 2.2 }),
  Object.freeze({ id: 'prop_sb_sq_1', kind: 'sandbags', x: -97, z: -132, rotY: 0, cover: 0.6, radius: 2.2 }),

  // Czech hedgehogs on riverbanks & bridge shoulders
  Object.freeze({ id: 'prop_hh_nb_w', kind: 'hedgehog', x: -14, z: -49, rotY: 0.4, cover: 0.32, radius: 1.6 }),
  Object.freeze({ id: 'prop_hh_nb_e', kind: 'hedgehog', x: 14, z: -49, rotY: 0.1, cover: 0.32, radius: 1.6 }),
  Object.freeze({ id: 'prop_hh_sb_w', kind: 'hedgehog', x: -14, z: 49, rotY: 0.3, cover: 0.32, radius: 1.6 }),
  Object.freeze({ id: 'prop_hh_sb_e', kind: 'hedgehog', x: 14, z: 49, rotY: 0.7, cover: 0.32, radius: 1.6 }),
  Object.freeze({ id: 'prop_hh_ford_s', kind: 'hedgehog', x: -302, z: 46, rotY: 0.5, cover: 0.32, radius: 1.6 }),
  Object.freeze({ id: 'prop_hh_ford_n', kind: 'hedgehog', x: -302, z: -46, rotY: 0.2, cover: 0.32, radius: 1.6 }),

  // Tactical Munitions & Supply Crates (enable automatic battlefield ammo scavenging!)
  Object.freeze({ id: 'prop_crates_nb', kind: 'crates', x: 20, z: -90, rotY: 0.15, cover: 0.45, radius: 2.4 }),
  Object.freeze({ id: 'prop_crates_sq', kind: 'crates', x: -101, z: -137, rotY: -0.2, cover: 0.45, radius: 2.4 }),
  Object.freeze({ id: 'prop_crates_sb', kind: 'crates', x: -20, z: 80, rotY: 0.3, cover: 0.45, radius: 2.4 }),
  Object.freeze({ id: 'prop_crates_silo', kind: 'crates', x: 117, z: 125, rotY: -0.1, cover: 0.45, radius: 2.4 }),
  Object.freeze({ id: 'prop_crates_ford', kind: 'crates', x: -286, z: 56, rotY: 0.4, cover: 0.45, radius: 2.4 }),
  Object.freeze({ id: 'prop_crates_ridge', kind: 'crates', x: 304, z: -170, rotY: 0.0, cover: 0.45, radius: 2.4 })
]);

// Analytic road polylines for fast deterministic terrain queries & renderer/minimap hints
export const ROAD_SEGMENTS = customMap ? customMap.roads : Object.freeze([
  // Main North-South Paved Asphalt Highway (broken across bridge [-46, 46])
  Object.freeze({ kind: 'asphalt', halfWidth: 9.0, x1: 0, z1: -320, x2: 0, z2: -46 }),
  Object.freeze({ kind: 'asphalt', halfWidth: 9.0, x1: 0, z1: 46, x2: 0, z2: 320 }),
  // South bank paved highway branch to Grain Silo & east edge
  Object.freeze({ kind: 'asphalt', halfWidth: 7.0, x1: 0, z1: 145, x2: 140, z2: 136 }),
  Object.freeze({ kind: 'asphalt', halfWidth: 6.5, x1: 140, z1: 136, x2: 440, z2: 165 }),
  // South setup lateral paved road
  Object.freeze({ kind: 'asphalt', halfWidth: 6.5, x1: -320, z1: 235, x2: 220, z2: 235 }),
  // North bank cobblestone town grid
  Object.freeze({ kind: 'cobblestone', halfWidth: 6.8, x1: -235, z1: -78, x2: 130, z2: -78 }),
  Object.freeze({ kind: 'cobblestone', halfWidth: 6.8, x1: -225, z1: -148, x2: 95, z2: -148 }),
  Object.freeze({ kind: 'cobblestone', halfWidth: 6.5, x1: -85, z1: -245, x2: -85, z2: -78 }),
  Object.freeze({ kind: 'cobblestone', halfWidth: 6.5, x1: -185, z1: -148, x2: -185, z2: -78 }),
  // North setup lateral road
  Object.freeze({ kind: 'asphalt', halfWidth: 6.5, x1: -320, z1: -235, x2: 260, z2: -235 }),
  // Service loop through the rail quarter, and a rougher eastern bypass.
  Object.freeze({ kind: 'cobblestone', halfWidth: 6.5, x1: -235, z1: -78, x2: -235, z2: -148 }),
  Object.freeze({ kind: 'cobblestone', halfWidth: 6.5, x1: -235, z1: -148, x2: -225, z2: -148 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: 276, z1: -40, x2: 276, z2: -143 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: 276, z1: 48, x2: 281, z2: 150 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: 281, z1: 150, x2: 220, z2: 235 }),
  // Mud roads / tank trails to Western Ford & Northeast Pine Ridge
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: -312, z1: 255, x2: -312, z2: 44 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: -312, z1: -44, x2: -312, z2: -245 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: -312, z1: -86, x2: -235, z2: -102 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: 94, z1: -235, x2: 310, z2: -155 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: 130, z1: -78, x2: 285, z2: -145 }),
  Object.freeze({ kind: 'mud_road', halfWidth: 6.5, x1: 140, z1: 235, x2: 140, z2: 136 })
]);

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distToSegmentSq(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const wx = px - x1;
  const wz = pz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) return wx * wx + wz * wz;
  let t = (wx * vx + wz * vz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = px - (x1 + t * vx);
  const dz = pz - (z1 + t * vz);
  return dx * dx + dz * dz;
}

export function clampToMap(x, z, margin = 8) {
  return {
    x: Math.max(MAP_BOUNDS.minX + margin, Math.min(MAP_BOUNDS.maxX - margin, x)),
    z: Math.max(MAP_BOUNDS.minZ + margin, Math.min(MAP_BOUNDS.maxZ - margin, z))
  };
}

// Archived return missions deployed behind the bridge. New defenders
// can man the gatehouse, both abutments and the reserve line.
const gateRear = Object.freeze({minX:62, maxX:186, minZ:-112, maxZ:112});
const bridgeFront = Object.freeze({...gateRear,minX:-36});
export function setupZoneFor(faction, chapter) {
  if (isLaurelGate && faction === 'orelia' && chapter?.bridgeDefense) return bridgeFront;
  chapter = chapter?.chapter ?? chapter;
  return isLaurelGate && chapter === 4 && faction === 'orelia' ? gateRear : SETUP_ZONES[faction];
}

export function isInSetupZone(faction, x, z, chapter) {
  const zone = setupZoneFor(faction, chapter);
  if (!zone) return false;
  return x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ;
}

export function clampToSetupZone(faction, x, z, chapter) {
  const zone = setupZoneFor(faction, chapter);
  if (!zone) return clampToMap(x, z);
  return {
    x: Math.max(zone.minX, Math.min(zone.maxX, x)),
    z: Math.max(zone.minZ, Math.min(zone.maxZ, z))
  };
}

// Subtle S-curve centered at Z=0 at both X=0 (Central Bridge) and X=-312 (Western Ford)
export function getRiverZCenter(x) {
  if (isLaurelGate) return laurelGate.riverCenterZ(x);
  if (inland) return -2000;
  // Inner bars pinch the channel, outer bends scour into the bank.
  return Math.sin((x / 312) * Math.PI) * 14 + bankDetail(x) *
    (3.4 * Math.sin(x * .052) + 1.65 * Math.sin(x * .117 + .65));
}

function bankDetail(x) {
  return smoothstep(17, 48, Math.min(Math.abs(x), Math.abs(x + 312), Math.abs(x - 276)));
}

export function getRiverHalfWidth(x) {
  if (isLaurelGate) return laurelGate.riverHalfWidth(x);
  if (inland) return 0;
  return 35 + 2.5 * Math.cos(x * .016) + bankDetail(x) *
    (3.25 * Math.cos(x * .067 + 1.3) + 1.55 * Math.cos(x * .134) - 2.85);
}

export function getRiverSample(x, z) {
  if (isLaurelGate) return laurelGate.sampleRiver(x, z);
  if (inland) return null;
  const zc = getRiverZCenter(x);
  const hw = getRiverHalfWidth(x);
  return {
    dist: Math.abs(z - zc), halfWidth: hw, bedY: -2.2, waterY: 0,
    cx: x, cz: zc, tx: 1, tz: 0, nx: 0, nz: z >= zc ? 1 : -1
  };
}

export function getCrossingAt(x, z, kind = null, padLen = 0, padWid = 0) {
  if (isLaurelGate) return laurelGate.crossingAt(x, z, kind, padLen, padWid);
  if (inland) return null;
  if ((!kind || kind === 'bridge') && isOnBridge(x, z)) return x > 100 ? PONTOON_BOUNDS : BRIDGE_BOUNDS;
  if ((!kind || kind === 'ford') && isOnFord(x, z)) return FORD_BOUNDS;
  return null;
}

export function isOnBridge(x, z) {
  if (isLaurelGate) return Boolean(laurelGate.crossingAt(x, z, 'bridge'));
  if (inland) return false;
  if (x >= PONTOON_BOUNDS.minX && x <= PONTOON_BOUNDS.maxX &&
      z >= PONTOON_BOUNDS.minZ && z <= PONTOON_BOUNDS.maxZ) return true;
  return (
    x >= BRIDGE_BOUNDS.minX &&
    x <= BRIDGE_BOUNDS.maxX &&
    z >= BRIDGE_BOUNDS.minZ &&
    z <= BRIDGE_BOUNDS.maxZ
  );
}

export function isOnFord(x, z) {
  if (isLaurelGate) return Boolean(laurelGate.crossingAt(x, z, 'ford'));
  if (inland) return false;
  return (
    x >= FORD_BOUNDS.minX &&
    x <= FORD_BOUNDS.maxX &&
    z >= FORD_BOUNDS.minZ &&
    z <= FORD_BOUNDS.maxZ
  );
}

export function isOnFootbridge(x, z) {
  return isLaurelGate && Boolean(laurelGate.crossingAt(x, z)?.footOnly);
}

export function isRiverChannelAt(x, z) {
  if (isLaurelGate) return laurelGate.inRiverChannel(x, z);
  if (inland) return false;
  const zc = getRiverZCenter(x);
  const hw = getRiverHalfWidth(x);
  return Math.abs(z - zc) <= hw;
}

export function isWaterAt(x, z) {
  if (isLaurelGate) return laurelGate.inRiverChannel(x, z) && !isOnBridge(x, z) && !isOnFord(x, z);
  if (isOnBridge(x, z) || isOnFord(x, z)) return false;
  return isRiverChannelAt(x, z);
}

export function getSlopeAt(x, z) {
  return isLaurelGate ? laurelGate.slopeAt(x, z) : 0;
}

// Ground/riverbed elevation ignoring elevated bridge steel deck (useful for waterbed mesh)
export function getGroundElevationAt(x, z, soil, offset) {
  return naturalElevation(x,z)+excavation(x,z,soil,offset);
}

function naturalElevation(x,z) {
  if (isLaurelGate) return laurelGate.elevation(x, z);
  if (inland) return inland.elevation(x, z);
  const zc = getRiverZCenter(x);
  const hw = getRiverHalfWidth(x);
  const riverDist = Math.abs(z - zc);

  // Western Ruined Rail Trestle shallow gravel ford sits at +0.2m
  if (isOnFord(x, z) && riverDist <= hw + 6) {
    const bankBlend = smoothstep(hw - 4, hw + 8, riverDist);
    return 0.2 * (1 - bankBlend) + 1.4 * bankBlend;
  }

  // Deep river channel dips below 0m; riverbanks sit at 0m and rise inland
  if (riverDist < hw) {
    const depthFactor = smoothstep(hw, hw - 14, riverDist);
    return -2.2 * depthFactor;
  }

  // Gentle inland rise from 0m at water's edge to ~2.2m rolling steppe plateau
  const bankDistance = riverDist - hw;
  let elev = 2.2 * smoothstep(0, 32, bankDistance);

  // Subtle natural rolling steppe undulation
  elev += 0.45 * Math.sin(x * 0.014) * Math.cos(z * 0.018) * smoothstep(6, 40, bankDistance);

  // Northeast Pine Ridge (X > 190, Z < -80) rises smoothly up to +16m
  if (x > 150 && z < -55) {
    const dx = (x - 320) / 145;
    const dz = (z - -165) / 105;
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.35) {
      const hill = Math.max(0, 1 - r2 / 1.35);
      elev += 13.8 * hill * hill * (3 - 2 * hill);
    }
  }

  // Slight embankment mound around South Grain Silo complex (140, 115)
  {
    const dx = (x - 140) / 85;
    const dz = (z - 115) / 70;
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.0) {
      const mound = 1 - r2;
      elev += 2.2 * mound * mound;
    }
  }

  // Compact the banks up to the two pontoon landing aprons.
  if (Math.abs(x - PONTOON_BOUNDS.centerX) < 14) {
    const landing = Math.abs(z - 4);
    const weight = (1 - smoothstep(7, 14, Math.abs(x - PONTOON_BOUNDS.centerX))) *
      smoothstep(36, 41, landing) * (1 - smoothstep(47, 60, landing));
    elev += weight * (PONTOON_BOUNDS.deckY - elev);
  }

  // Bridge earthwork approach ramps leading smoothly up to 4.5m deck at Z = +-46
  if (Math.abs(x) <= 16 && Math.abs(z) >= 46 && Math.abs(z) <= 76) {
    const lat = 1 - smoothstep(10, 16, Math.abs(x));
    const ramp = 1 - smoothstep(46, 76, Math.abs(z));
    const targetY = 4.5 * ramp + elev * (1 - ramp);
    elev = elev * (1 - lat) + targetY * lat;
  }

  return elev;
}

export function getElevationAt(x, z, state) {
  if (isLaurelGate) {
    const c = laurelGate.crossingAt(x, z);
    if (c && (c.kind === 'bridge' || c.footOnly)) return c.deckY;
    return getGroundElevationAt(x, z);
  }
  if (isOnBridge(x, z)) {
    return getCrossingAt(x, z).deckY;
  }
  if (state?.combatVersion===1) return naturalElevation(x,z)+excavation(x,z,null,0,state);
  return getGroundElevationAt(x, z);
}

export function isInForestAt(x, z, forests = INITIAL_FORESTS) {
  for (let i = 0; i < forests.length; i++) {
    const f = forests[i];
    const dx = x - f.x;
    const dz = z - f.z;
    if (dx * dx + dz * dz <= f.radius * f.radius) return true;
  }
  return false;
}

export function getTerrainTypeAt(x, z) {
  if (isLaurelGate) {
    return laurelGate.terrainTypeAt(x, z);
  }

  if (isOnBridge(x, z)) return 'bridge';

  const inRiver = isRiverChannelAt(x, z);
  if (isOnFord(x, z) && (inRiver || Math.abs(z - getRiverZCenter(x)) <= getRiverHalfWidth(x) + 5)) {
    return 'ford';
  }
  if (inRiver) return 'water';

  // Check road network first (roads cut cleanly through urban blocks & forests)
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const seg = ROAD_SEGMENTS[i];
    if (distToSegmentSq(x, z, seg.x1, seg.z1, seg.x2, seg.z2) <= seg.halfWidth * seg.halfWidth) {
      return seg.kind;
    }
  }

  if (inland) {
    if (inland.isCourtyard(x, z)) return 'urban';
  } else {
    // Paved slabs around North Town Square and South Silo Compound.
    if (x >= -180 && x <= 82 && z >= -198 && z <= -68) return 'urban';
    if (x >= 106 && x <= 202 && z >= 86 && z <= 148) return 'urban';
  }

  // Wooded groves
  if (isInForestAt(x, z, INITIAL_FORESTS)) {
    return 'forest';
  }

  return 'field';
}

export function normalizeMobilityType(unitOrMobility) {
  const key =
    typeof unitOrMobility === 'string'
      ? unitOrMobility
      : unitOrMobility?.mobility || unitOrMobility?.modelKey || 'infantry';
  if (key === 'infantry' || key === 'atgm' || key === 'officer_drone' || key === 'breach') {
    return 'infantry';
  }
  if (key === 'wheeled' || key === 'btr') return 'wheeled';
  if (key === 'amphibious' || key === 'ifv') return 'amphibious';
  if (key === 'tracked' || key === 'tank') return 'tracked';
  return 'infantry';
}

export function getTerrainSpeedMultiplier(terrainType, unitOrMobility = 'infantry') {
  const table = TERRAIN_SPEED_MULTIPLIERS[terrainType] || TERRAIN_SPEED_MULTIPLIERS.field;
  const mob = normalizeMobilityType(unitOrMobility);
  return table[mob] ?? 0;
}

export function getSpeedMultiplierAt(x, z, unitOrMobility = 'infantry') {
  const terr = getTerrainTypeAt(x, z);
  if (isLaurelGate) {
    if (terr === 'cliff' && laurelGate.slopeAt(x, z) > 0.75) return 0;
    // A graded gravel switchback carries vehicles at reduced speed. Keep
    // infantry on its prepared surface instead of cutting over the bluff.
    if (terr === 'mud_road') return normalizeMobilityType(unitOrMobility) === 'infantry' ? 1 : .6;
    // Wheels can cross the level dirt approaches, but not the steep cuts.
    if (terr === 'trail' && normalizeMobilityType(unitOrMobility) === 'wheeled' && laurelGate.slopeAt(x, z) > .13) return 0;
    if (x > 380 && laurelGate.campBlocked(x, z, normalizeMobilityType(unitOrMobility) === 'infantry' ? .42 : 2.5)) return 0;
  }
  return getTerrainSpeedMultiplier(terr, unitOrMobility);
}

export function createInitialMapObjects() {
  return {
    vls: INITIAL_VLS.map((vl) => {
      const capture = vl.initialCapture ?? 0;
      return {
        ...vl,
        owner: vl.initialOwner ?? null,
        capture, // -100 (severia) .. +100 (orelia)
        progress: Math.round(Math.abs(capture)), // 0 .. 100 absolute capture percentage
        contested: false
      };
    }),
    fieldPosts: isLaurelGate ? createFieldPosts() : [],
    buildings: INITIAL_BUILDINGS.map((b) => ({
      ...b,
      hp: b.state === 'rubbled' ? 0 : b.state === 'cutaway2' ? b.maxHp * .4 : b.maxHp,
      state: b.state || 'intact', // 'intact' | 'cutaway2' | 'rubbled'
      garrisonIds: []
    })),
    forests: INITIAL_FORESTS.map((f) => ({ ...f })),
    props: INITIAL_PROPS.map((p) => ({ ...p, ammoRemaining: p.kind === 'crates' ? 300 : 0 }))
  };
}
