// Orchard Vale, Operation First Light. The two ends of the valley are related
// by a half-turn so either faction can practise the same three approaches.
const freezeRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));

export const setupZones = Object.freeze({
  severia: Object.freeze({ minX: -456, maxX: 456, minZ: -300, maxZ: -180 }),
  orelia: Object.freeze({ minX: -456, maxX: 456, minZ: 180, maxZ: 300 })
});

export const objectives = freezeRows([
  { id: 'vl1', name: 'Junction', x: 0, z: 0, points: 20, value: 20, radius: 33 },
  { id: 'vl2', name: 'Orchard', x: -118, z: 82, points: 15, value: 15, radius: 30 },
  { id: 'vl3', name: 'Depot', x: 118, z: -82, points: 15, value: 15, radius: 30 }
]);

const road = (kind, halfWidth, x1, z1, x2, z2) => ({ kind, halfWidth, x1, z1, x2, z2 });
export const roads = freezeRows([
  road('asphalt', 8, 0, -320, 0, 320),
  road('cobblestone', 6, -480, 0, 480, 0),
  // A direct transfer between flags. The crossroads is the shortest way
  // to reinforce either side but never a mandatory crossing.
  road('cobblestone', 5.5, -118, 82, 118, -82),
  ...[-1, 1].flatMap(side => [
    road('cobblestone', 6, side * 118, -205, side * 118, 205),
    road('cobblestone', 6, -240, side * 205, 240, side * 205)
  ]),
  ...[-1, 1].flatMap(side => [
    // Farm tracks loop behind the orchard and past the loading yard.
    road('mud_road', 4.5, -118 * side, 205 * side, -215 * side, 177 * side),
    road('mud_road', 4.5, -215 * side, 177 * side, -233 * side, 0),
    road('mud_road', 4.5, -233 * side, 0, -202 * side, -108 * side),
    road('mud_road', 4.5, -202 * side, -108 * side, -118 * side, -205 * side),
    road('mud_road', 4.5, -240 * side, 205 * side, -480 * side, 252 * side)
  ])
]);

const house = (id, name, x, z, rotY = 0) => ({
  id: 'bldg_' + id, name, kind: 'house', x, z, rotY,
  width: 14, depth: 12, height: 7.5, stories: 2, cover: 0.74, maxHp: 190,
  garrisonable: true, passable: false
});

const silo = (id, name, x, z) => ({
  id: 'bldg_' + id, name, kind: 'silo', x, z, rotY: 0,
  width: 30, depth: 24, height: 18, stories: 4, cover: 0.88, maxHp: 420,
  garrisonable: true, passable: false
});

// A squad can hold each flag from a house. Leave both sides of the
// diagonal and all three north-south lanes open to vehicle formations.
export const buildings = freezeRows([
  {
    ...house('windmill', 'Vale Windmill', -36, -18),
    kind: 'windmill', width: 10, depth: 10, height: 15, stories: 3
  },
  { ...house('bakery', 'Village Bakery', 36, 18), width: 10, depth: 10 },
  house('mill_house', 'Mill House', -19, -23),
  house('post_office', 'Old Post Office', 19, 23),
  house('orchard', 'Orchard Cottage', -138, 64),
  house('depot', 'Dispatch Office', 138, -64),
  house('cider', 'Cider House', -88, 106, -0.14),
  house('porter', 'Porter’s Lodge', 88, -106, -0.14),
  silo('west_grain', 'West Granary', -159, 155),
  silo('east_grain', 'East Granary', 159, -155),
  house('garden', 'Market Garden', -203, 31, -0.1),
  house('station', 'Weigh Station', 203, -31, -0.1),
  house('dairy', 'Dairy Farm', -153, -91, 0.12),
  house('dovecote', 'Dovecote Farm', 153, 91, 0.12),
  house('crofter', 'West Croft', -324, 18),
  house('shepherd', 'East Croft', 324, -18)
]);

export const forests = freezeRows([
  // Planted fruit rows on the west, a shelter belt on the east.
  { id: 'forest_orchard', name: 'Apple Orchard', kind: 'orchard', x: -171, z: 102, radius: 31 },
  { id: 'forest_orchard_end', name: 'Pear Orchard', kind: 'orchard', x: -175, z: 70, radius: 23 },
  { id: 'forest_depot', name: 'Depot Windbreak', x: 171, z: -102, radius: 31 },
  { id: 'forest_depot_end', name: 'Depot Coppice', x: 175, z: -70, radius: 23 },
  ...[-1, 1].flatMap(side => [
    // Short covered bounds beside the main road, with a gap between
    // stands for wheeled units transferring to the far lane.
    ['hedge', 'Lane Poplars', 39, 102, 18],
    ['birch', 'Birch Hollow', 74, 62, 21],
    ['copse', 'Little Copse', -46, 134, 19],
    ['spinney', 'Hill Spinney', 162, 47, 24],
    ['beech', 'Beech Walk', 237, 104, 21],
    ['ridge', 'Ridge Wood', 287, 104, 49],
    ['spur', 'Ridge Spur', 355, 133, 42],
    ['rear', 'High Pines', -322, 166, 43],
    ['crest', 'Crown Wood', -365, 106, 44],
    ['valley', 'Valley Wood', -418, 77, 39],
    ['fringe', 'Outer Windbreak', 263, 266, 33]
  ].map(([key, name, x, z, radius]) => ({
    id: 'forest_' + key + '_' + side, name, x: x * side, z: z * side, radius
  })))
]);

const propStats = {
  sandbags: { cover: 0.60, radius: 2.2 },
  jersey: { cover: 0.62, radius: 2.2 },
  crates: { cover: 0.45, radius: 2.4 },
  wreck_truck: { cover: 0.65, radius: 3 }
};

export const props = freezeRows([-1, 1].flatMap(side => [
  // Low walls along the approach, then cover inside each capture ring.
  ['sandbags', -14, 65, 0.08],
  ['sandbags', -18, 65, -0.12],
  ['crates', -17, 71, 0.22],
  ['sandbags', -13, 24, 0.14],
  ['sandbags', -17, 24, -0.04],
  ['jersey', 13, 12, 1.51],
  ['sandbags', -105, 91, 0.12],
  ['sandbags', -101, 91, -0.09],
  ['crates', -102, 97, 0.15],
  ['sandbags', -132, 80, 0.04],
  ['sandbags', -136, 80, -0.13],
  ['jersey', -128, 100, 1.55],
  ['crates', -135, 148, -0.21],
  ['jersey', -135, 154, 1.57],
  ['wreck_truck', 142, 15, 0.3],
  ['sandbags', 104, 32, -0.14],
  ['sandbags', 100, 32, 0.06],
  ['crates', 157, 80, 0.08]
].map(([kind, x, z, rotY], i) => ({
  id: 'prop_vale_' + side + '_' + i, kind, x: x * side, z: z * side,
  rotY: rotY + (side < 0 ? Math.PI : 0), ...propStats[kind]
}))));

export function isCourtyard(x, z) {
  return (Math.abs(x) <= 30 && Math.abs(z) <= 33) ||
    (Math.abs(x + 118) <= 30 && Math.abs(z - 82) <= 30) ||
    (Math.abs(x - 118) <= 30 && Math.abs(z + 82) <= 30);
}

function knoll(dx, dz) {
  const weight = Math.max(0, 1 - dx * dx - dz * dz);
  return weight * weight;
}

// A shallow, nearly level valley floor keeps garrison foundations and long
// sight lines readable. Outlying wooded spurs rise above both flanking tracks.
export function elevation(x, z) {
  const floor = 2.2 + 0.42 * Math.cos(z / 49) * Math.cos(x / 73)
    + 0.32 * Math.sin(x / 36) * Math.sin(z / 44);
  return floor
    + 13 * knoll((x - 334) / 177, (z - 138) / 145)
    + 13 * knoll((x + 334) / 177, (z + 138) / 145)
    + 9 * knoll((x + 371) / 157, (z - 123) / 132)
    + 9 * knoll((x - 371) / 157, (z + 123) / 132);
}
