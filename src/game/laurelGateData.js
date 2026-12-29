// Pure Zero-DOM Map & Terrain Data for Map 04: Laurel Gate
// Breakthrough at the Smoky Mountain Gateway (960 x 640 m, West -> East)
// Shared by simCore, terrainSight, mapData, earthworks, microCover, and battleRenderer.

import { postCover, fightingLines, barrage } from './laurelFieldworks.js';

const freezeRows = (rows) => Object.freeze(rows.map((r) => Object.freeze(r)));
const DEG = Math.PI / 180;

export const setupZones = Object.freeze({
  orelia: Object.freeze({ minX: -465, maxX: -245, minZ: -155, maxZ: 245 }),
  severia: Object.freeze({ minX: -35, maxX: 455, minZ: -225, maxZ: 225 })
});

// World-space rectangles, full dimensions including stakes, before unit padding.
// Keep the east-west vehicle lane and both gaps beside the mess open.
export const laurelCampBlockers = Object.freeze([
  { id: 'billets', x: 440, z: 93.7, width: 16, depth: 7 },
  { id: 'kitchen', x: 434.8, z: 102.6, width: 5.4, depth: 6 },
  { id: 'mess', x: 440, z: 102.6, width: 3.6, depth: 4 },
  { id: 'signals', x: 445.2, z: 102.6, width: 5.5, depth: 6.6 },
  { id: 'dispatch', x: 386.6, z: -6, width: 5.5, depth: 5.4 }
].map(Object.freeze));

// Keep the river road usable while reserving the physical fabric, tables and stakes.
export function campBlocked(x, z, clearance) {
  return laurelCampBlockers.some(site =>
    Math.abs(x - site.x) < site.width * .5 + clearance &&
    Math.abs(z - site.z) < site.depth * .5 + clearance);
}

// 5 Victory Locations (120 pts total): VL-1 neutral town lodgment; VL-2..5 pre-owned Severia
export const objectives = freezeRows([
  { id: 'vl1', name: 'Riverfront Bridgehead', x: -185, z: 58, radius: 34, points: 15, value: 15, initialOwner: null, initialCapture: 0 },
  { id: 'vl2', name: 'Highline Overlook', x: 35, z: -192, radius: 32, points: 20, value: 20, initialOwner: 'severia', initialCapture: -100 },
  { id: 'vl3', name: 'Laurel Gate Arch', x: 12, z: 6, radius: 38, points: 30, value: 30, initialOwner: 'severia', initialCapture: -100 },
  { id: 'vl4', name: 'East Shoulder Bastion', x: 118, z: 104, radius: 32, points: 20, value: 20, initialOwner: 'severia', initialCapture: -100 },
  { id: 'vl5', name: 'Sugarlands Citadel', x: 368, z: -14, radius: 40, points: 35, value: 35, initialOwner: 'severia', initialCapture: -100 }
]);

// Continuously downhill West Prong mountain river polyline (NE +5.4 m -> SW +0.4 m)
export const riverPolyline = freezeRows([
  { x:  480, z: -135, bedY: 5.4, halfWidth: 8.5 },
  { x:  375, z: -118, bedY: 4.8, halfWidth: 8.5 },
  { x:  278, z:  -92, bedY: 4.2, halfWidth: 9.0 },
  { x:  185, z:  -88, bedY: 3.6, halfWidth: 9.0 },
  { x:  102, z:  -62, bedY: 3.1, halfWidth: 9.5 },
  { x:   52, z:  -32, bedY: 2.7, halfWidth: 9.5 },
  { x:   44, z:    6, bedY: 2.4, halfWidth: 9.5 },
  { x:   38, z:   48, bedY: 2.1, halfWidth: 9.5 },
  { x:    4, z:   96, bedY: 1.8, halfWidth: 10.0 },
  { x:  -64, z:  126, bedY: 1.5, halfWidth: 9.5 },
  { x: -172, z:  154, bedY: 1.2, halfWidth: 9.5 },
  { x: -275, z:  176, bedY: 0.9, halfWidth: 9.0 },
  { x: -365, z:  196, bedY: 0.7, halfWidth: 9.0 },
  { x: -480, z:  218, bedY: 0.4, halfWidth: 9.0 }
]);

// Oriented crossing definitions. Longitudinal axis is (cos(yaw), sin(yaw)); width is perpendicular.
function makeCrossing(id, name, x, z, length, width, yawDeg, deckY, kind, footOnly = false) {
  const yaw = yawDeg * DEG;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const hl = length * 0.5, hw = width * 0.5;
  const reach = hl + 8;
  const boundX = Math.abs(c) * hl + Math.abs(s) * hw;
  const boundZ = Math.abs(s) * hl + Math.abs(c) * hw;
  return Object.freeze({
    id, name, kind, footOnly, x, z, length, width, yaw, yawDeg, deckY,
    ...(kind === 'ford' ? { fordY: deckY } : {}),
    cos: c, sin: s, halfLength: hl, halfWidth: hw,
    boundX, boundZ,
    entryA: Object.freeze({ x: x - c * reach, z: z - s * reach }),
    entryB: Object.freeze({ x: x + c * reach, z: z + s * reach })
  });
}

export const crossings = Object.freeze([
  makeCrossing('c1_ccc_bridge', 'CCC Double-Arch Stone Bridge', 44, 6, 34, 15, 0, 5.2, 'bridge', false),
  makeCrossing('c2_ymerge_bridge', 'Bypass Y-Merge Bridge', 278, -92, 32, 13, 79, 6.6, 'bridge', false),
  makeCrossing('c3_town_bridge', 'Town River Rd Bridge', -365, 196, 30, 13, 78, 3.5, 'bridge', false),
  makeCrossing('c4_footbridge', 'West Prong Steel Arch Footbridge', -172, 154, 30, 4.5, 77, 3.8, 'ford', true),
  makeCrossing('c5_boulder_ford', 'Gorge Boulder Shoal Ford', -64, 126, 30, 14, 72, 1.5, 'ford', false)
]);

// Road polylines with explicit target elevations [x, z, y] so the heightfield grades smoothly along every lane
export const roadPolylines = Object.freeze({
  us441: freezeRows([
    { x: -480, z: 8, y: 3.0 },
    { x: -335, z: 12, y: 3.2 },
    { x: -190, z: 10, y: 3.4 },
    { x: -28, z: 6, y: 3.9 },
    { x: 27, z: 6, y: 5.2 },
    { x: 61, z: 6, y: 5.2 },
    { x: 155, z: 12, y: 5.0 },
    { x: 292, z: 14, y: 6.0 },
    { x: 365, z: 26, y: 7.7 },
    { x: 480, z: 30, y: 8.8 }
  ]),
  bypass: freezeRows([
    { x: -385, z: -120, y: 4.2 },
    { x: -340, z: -225, y: 11.0 },
    { x: -200, z: -242, y: 18.2 },
    { x: -35, z: -214, y: 22.0 },
    { x: 35, z: -192, y: 22.0 },
    { x: 155, z: -166, y: 14.8 },
    { x: 255, z: -124, y: 8.2 },
    { x: 274, z: -112, y: 7.0 },
    { x: 278, z: -92, y: 6.6 },
    { x: 282, z: -72, y: 6.5 },
    { x: 292, z: 14, y: 6.0 }
  ]),
  // Timber-haul climb between the two spur woods. Unlike the parkway it
  // starts at the forward edge of town and meets the bypass by the timber yard.
  timberGrade: freezeRows([
    { x: -152, z: 9.062, y: 3.5173 },
    { x: -152, z: -49, y: 4.1 },
    { x: -157, z: -84, y: 4.6 },
    { x: -172, z: -103, y: 5.9 },
    { x: -207, z: -123, y: 9.2 },
    { x: -222, z: -140, y: 11.4 },
    { x: -225, z: -166, y: 14.0 },
    { x: -228, z: -191, y: 16.4 },
    { x: -240, z: -213, y: 16.8 },
    { x: -240, z: -237.143, y: 16.143 }
  ]),
  parkwayConnector: freezeRows([
    { x: -375, z: 10, y: 3.1 },
    { x: -385, z: -120, y: 4.2 }
  ]),
  riverfrontLoop: freezeRows([
    { x: -365, z: 12, y: 3.1 },
    { x: -365, z: 125, y: 2.6 },
    { x: -250, z: 102, y: 2.8 },
    { x: -188, z: 70, y: 3.1 },
    { x: -190, z: 10, y: 3.4 }
  ]),
  mynattSpur: freezeRows([
    { x: -365, z: 125, y: 2.6 },
    { x: -368, z: 178, y: 3.5 },
    { x: -365, z: 196, y: 3.5 },
    { x: -361, z: 214, y: 3.6 },
    { x: -310, z: 228, y: 4.6 },
    { x: -215, z: 218, y: 5.4 }
  ]),
  mynattTrail: freezeRows([
    { x: -205, z: 216, y: 5.5 },
    { x: -110, z: 212, y: 6.4 },
    { x: 20, z: 214, y: 7.6 },
    { x: 135, z: 208, y: 8.8 },
    { x: 222, z: 176, y: 8.2 },
    { x: 285, z: 115, y: 7.4 },
    { x: 335, z: 78, y: 7.2 }
  ])
});

function polylineToSegments(kind, halfWidth, pts, roadId) {
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    out.push({
      kind, halfWidth, roadId,
      x1: pts[i - 1].x, z1: pts[i - 1].z, y1: pts[i - 1].y,
      x2: pts[i].x, z2: pts[i].z, y2: pts[i].y
    });
  }
  return out;
}

// Switchbacks follow the rock face instead of flattening the entire ridge.
// The middle cut is a full-width unpaved service grade. The two outer
// paths stay narrow and have steep foot-only sections.
export const ridgeTrails = freezeRows([
  ...polylineToSegments('trail', 3.5, [
    { x: -162, z: -90.33, y: 5.033 },
    { x: -151, z: -110, y: 5.2 },
    { x: -141, z: -127, y: 6.1 },
    { x: -117, z: -140, y: 10.5 },
    { x: -110, z: -148, y: 12.6 },
    { x: -111, z: -155, y: 14.2 },
    { x: -132, z: -173, y: 20.3 },
    { x: -139, z: -194, y: 22.0 },
    { x: -136, z: -231.14, y: 19.674 }
  ], 'loggersTrace'),
  ...polylineToSegments('mud_road', 6.5, [
    { x: -35, z: -45, y: 5.37 },
    { x: -34, z: -86, y: 5.4 },
    { x: -44, z: -118, y: 5.6 },
    { x: -68, z: -134, y: 9.7 },
    { x: -75, z: -143, y: 11.8 },
    { x: -74, z: -150, y: 13.2 },
    { x: -53, z: -172, y: 19.2 },
    { x: -49, z: -190, y: 22.1 },
    { x: -55, z: -217.394, y: 21.539 }
  ], 'gateSteps'),
  ...polylineToSegments('trail', 3.5, [
    { x: 53, z: -65, y: 5.92 },
    { x: 39, z: -95, y: 5.9 },
    { x: 44, z: -118, y: 6.2 },
    { x: 72, z: -133, y: 10.3 },
    { x: 88, z: -144, y: 13.35 },
    { x: 92, z: -155, y: 15.6 },
    { x: 86, z: -173, y: 18.15 },
    { x: 85, z: -181.167, y: 19.0 }
  ], 'riverCut')
]);

// Only continuous, full-width wheeled routes belong here.
export const roads = freezeRows([
  ...polylineToSegments('asphalt', 8.0, roadPolylines.us441, 'us441'),
  ...polylineToSegments('asphalt', 6.5, roadPolylines.bypass, 'bypass'),
  ...polylineToSegments('asphalt', 6.5, roadPolylines.timberGrade, 'timberGrade'),
  ...polylineToSegments('asphalt', 6.5, roadPolylines.parkwayConnector, 'parkwayConnector'),
  ...polylineToSegments('cobblestone', 6.5, roadPolylines.riverfrontLoop, 'riverfrontLoop'),
  ...polylineToSegments('asphalt', 6.5, roadPolylines.mynattSpur, 'mynattSpur')
]);

export const trails = freezeRows([
  ...ridgeTrails,
  ...polylineToSegments('forest', 3.5, roadPolylines.mynattTrail, 'mynattTrail')
]);

// Grade paved lanes before trails so the asphalt controls each junction.
const gradedSegments = [...roads, ...trails];

// 31 / 32 Buildings (Uint32Array safe, zero road/river/trench overlaps, verified atan2(dx, dz) bunker watch arcs)
// Note: battleRenderer sets group.rotation.y = -(b.rotY || 0). For bunkers whose local embrasure faces +Z,
// setting rotY = -watchYaw points the GLB embrasure exactly along world (sin(watchYaw), cos(watchYaw))!
function makeHouse(id, name, x, z, width = 13, depth = 9, rotY = 0, cover = 0.74, maxHp = 220, style = 'lodge') {
  return {
    id, name, kind: 'house', x, z, width, depth, height: 7.5, stories: 2,
    rotY, cover, maxHp, garrisonable: true, passable: false, style
  };
}
function makeApartment(id, name, x, z, width, depth, stories = 3, rotY = 0) {
  return {
    id, name, kind: 'apartment', x, z, width, depth, height: stories * 3.6, stories,
    rotY, cover: 0.85, maxHp: 340, garrisonable: true, passable: false, style: 'motel'
  };
}
function makeBunker(id, name, x, z, watchDeg) {
  const watchYaw = watchDeg * DEG;
  return {
    id, name, kind: 'bunker', x, z, width: 10, depth: 8, height: 3.4, stories: 1,
    rotY: -watchYaw, watchYaw, watchDeg, cover: 0.90, maxHp: 500, garrisonable: true, passable: false
  };
}

export const buildings = freezeRows([
  // 1-12: Tier 1 Mountain Town & Mynatt Park Strip
  makeApartment('town_motel_nw', 'Alpine Parkway Motel', -404, -52, 22, 12, 3, 0),
  makeHouse('town_chalet_n1', 'North Spur Chalet', -340, -96, 14, 10, 0.08, 0.74, 220, 'lodge'),
  makeHouse('town_chalet_n2', 'Timberline Outfitter', -275, -72, 13, 9, -0.06, 0.74, 220, 'station'),
  makeApartment('town_inn_center', 'Smoky Motor Inn', -310, 44, 20, 11, 2, 0),
  makeHouse('town_shop_w1', 'West Trailhead Shop', -410, 58, 14, 10, 0.05, 0.74, 220, 'baker'),
  makeHouse('town_chalet_w2', 'Riverbend Cabin', -342, 92, 13, 9, -0.1, 0.74, 220, 'lodge'),
  makeApartment('town_lodge_mid', 'Parkway Resort Lodge', -250, -34, 18, 11, 3, 0),
  makeHouse('town_cabin_e1', 'Bridgehead Chalet', -215, 54, 13, 9, 0.06, 0.74, 220, 'lodge'),
  makeHouse('town_outfitter_e2', 'Gateway Outfitter', -182, -26, 14, 9, -0.04, 0.74, 220, 'station'),
  makeHouse('town_river_inn', 'West Prong River Inn', -158, 88, 16, 10, 0.14, 0.74, 220, 'lodge'),
  makeHouse('mynatt_pavilion_w', 'Mynatt Cantilever Barn', -285, 204, 13, 9, -0.08, 0.74, 220, 'lodge'),
  makeHouse('mynatt_cabin_e', 'Mynatt Log Cabin', -215, 198, 12, 8, 0.05, 0.74, 220, 'lodge'),
  // 13-14: Park Gateway Arch (Hero #1, passable 16.4 m roadway span; GLB spans X so rotY = PI/2 straddles E-W US-441)
  {
    id: 'park_gateway_arch', name: 'Laurel Gate Stone Arch', kind: 'gateway',
    x: -28, z: 6, width: 24, depth: 8, height: 10.9, stories: 1,
    rotY: Math.PI * 0.5, cover: 0.45, maxHp: 600, garrisonable: false, passable: true
  },
  makeHouse('park_gatehouse', 'Ranger Gatehouse', -28, -15, 9, 7, 0, 0.78, 260, 'station'),
  // 15-17: Center & East Knob Pillbox Bunkers (Hero #3)
  makeBunker('bunker_north_gate', 'Bunker B1 · North Gate', 12, -34, -55),
  makeBunker('bunker_south_bridge', 'Bunker B2 · South Bridge', 82, 44, -105),
  // The opening strike has already fractured B3. The ordinary damage
  // pipeline starts it at 40% integrity and keeps the shelter occupiable.
  { ...makeBunker('bunker_east_knob', 'Bunker B3 · East Knob', 118, 104, -120), state: 'cutaway2' },
  // 18-20: Outposts & Gorge Sheds
  makeHouse('bypass_overlook_post', 'Highline Overlook Post', 38, -214, 10, 8, 0.12, 0.78, 260, 'station'),
  makeHouse('gorge_tool_shed', 'CCC Maintenance Shed', 175, 44, 11, 8, -0.05, 0.74, 220, 'depot'),
  makeHouse('ravine_watch_cabin', 'Ravine Watch Cabin', 212, 154, 11, 8, 0.18, 0.74, 220, 'lodge'),
  // 21-24: Sugarlands Citadel Inner Defense & Visitor Lodge HQ (Hero #4)
  makeBunker('bunker_lodge_gate', 'Bunker B4 · Lodge Gate', 302, 46, -130),
  {
    id: 'visitor_lodge_hq', name: 'Sugarlands Visitor Lodge HQ', kind: 'lodge',
    x: 368, z: -14, width: 24, depth: 14, height: 10.5, stories: 2,
    rotY: 0, cover: 0.84, maxHp: 360, garrisonable: true, passable: false
  },
  makeHouse('hq_ranger_annex', 'Sugarlands Ranger Annex', 410, -48, 15, 10, -0.08, 0.76, 240, 'lodge'),
  makeHouse('hq_motor_pool', 'Park HQ Motor Pool', 412, 76, 16, 10, 0.04, 0.76, 240, 'depot'),
  // Keep the original indices stable for building masks and replay commands.
  // These outlying sites give squads a roof between the major flags.
  makeHouse('parkway_diner', 'Parkway Lunch Counter', -355, -30, 15, 9, .035, .74, 220, 'baker'),
  makeApartment('town_creek_suites', 'Creekside Suites', -308, -22, 17, 10, 2, -.03),
  makeHouse('riverfront_boathouse', 'Riverbend Canoe Rental', -261, 69, 14, 9, -.16, .74, 220, 'station'),
  makeHouse('highline_timber_office', 'Highline Timber Office', -199, -218, 12, 8, -.08, .74, 220, 'depot'),
  makeHouse('mynatt_mill', 'West Prong Gristmill', -137, 163.5, 13, 9, Math.atan2(-28,108), .74, 220, 'depot'),
  makeHouse('highline_fire_warden', 'Fire Warden Station', 255, -166, 12, 8, .26, .74, 220, 'station'),
  makeHouse('orchard_packhouse', 'Apple Packing Barn', 205, 104, 13, 9, .12, .74, 220, 'depot')
]);

// Landmark anchors exported cleanly for lg_visuals / battleRenderer / briefingBoard
export const landmarks = Object.freeze({
  gatewayArch: Object.freeze({ id: 'park_gateway_arch', model: 'park_gateway_arch.glb', x: -28, z: 6, rotY: Math.PI * 0.5, clearWidth: 16.4, clearHeight: 6.76 }),
  stoneBridge: Object.freeze({ id: 'c1_ccc_bridge', model: 'stone_arch_bridge.glb', x: 44, z: 6, rotY: 0, length: 34, width: 15, deckY: 5.2 }),
  visitorLodge: Object.freeze({ id: 'visitor_lodge_hq', model: 'visitor_lodge.glb', x: 368, z: -14, rotY: 0, width: 24, depth: 14, plazaY: 9.5 }),
  bunkers: freezeRows([
    { id: 'bunker_north_gate', label: 'B1', model: 'pillbox_bunker.glb', x: 12, z: -34, watchDeg: -55, rotY: 55 * DEG },
    { id: 'bunker_south_bridge', label: 'B2', model: 'pillbox_bunker.glb', x: 82, z: 44, watchDeg: -105, rotY: 105 * DEG },
    { id: 'bunker_east_knob', label: 'B3', model: 'pillbox_bunker.glb', x: 118, z: 104, watchDeg: -120, rotY: 120 * DEG },
    { id: 'bunker_lodge_gate', label: 'B4', model: 'pillbox_bunker.glb', x: 302, z: 46, watchDeg: -130, rotY: 130 * DEG }
  ])
});

// Appalachian Eastern Hemlock & Autumn Maple groves.
// Strictly clear of all wheeled roads (while carpeting Mynatt Ravine Trail & gorge walls).
export const forests = freezeRows([
  // NW Reverse-Slope Spur woods (conceals Bypass climb; stays south of Bypass road)
  ['NW Spur Hemlocks West', -266, -162, 31, 'hemlock'],
  ['NW Spur Crest Maples', -181, -166, 31, 'maple'],
  ['NW Gorge Rim Woods', -115, -112, 30, 'hemlock'],
  // Outer North Canyon Rim (north of Bypass road)
  ['North Rim Hemlocks West', -430, -268, 38, 'hemlock'],
  ['North Rim Maples NW', -265, -288, 32, 'maple'],
  ['North Rim Crest Pines', -115, -280, 34, 'hemlock'],
  ['North Rim Overlook Back', 55, -276, 36, 'maple'],
  ['North Rim Descent Woods', 205, -246, 38, 'hemlock'],
  ['NE Canyon Wall Woods', 355, -212, 42, 'maple'],
  // Valley Gorge flanking woods (screen Bypass Descent from T5 valley AT gun while keeping Overlook -> Gate/Bridge/Y-Merge clear!)
  ['Gate North Gorge Slope', -72, -62, 26, 'hemlock'],
  ['Gate South River Woods', -105, 62, 24, 'maple'],
  ['Bridgehead North Bend', 142, -52, 26, 'hemlock'],
  ['Gorge Riverbank Hemlocks', 184, -68, 30, 'hemlock'],
  ['Gorge Inner North Woods', 234, -50, 28, 'maple'],
  // East Shoulder Knob south saddle & Mynatt Ravine infantry corridor (0.0x wheeled!)
  ['Mynatt Trailhead Woods', -174, 218, 34, 'hemlock'],
  ['Mynatt Ravine West', -110, 214, 34, 'hemlock'],
  ['Mynatt Ravine Mid-West', -45, 212, 34, 'maple'],
  ['Mynatt Ravine Center', 20, 214, 36, 'hemlock'],
  ['Mynatt Ravine Mid-East', 82, 212, 34, 'maple'],
  ['East Knob South Saddle', 138, 198, 36, 'hemlock'],
  ['Mynatt Ravine Bend', 214, 196, 30, 'maple'],
  ['Ravine Exit Hemlocks', 268, 134, 30, 'hemlock'],
  ['Ravine South Approach', 324, 90, 30, 'maple'],
  // Outer South Rim & SW Town Woods
  ['SW Creek Rim Woods', -435, 275, 36, 'hemlock'],
  ['South Rim West Wall', -290, 286, 34, 'maple'],
  ['South Rim Mid Wall', -75, 288, 38, 'hemlock'],
  ['South Rim East Wall', 175, 284, 40, 'maple'],
  // Sugarlands Citadel flank woods
  ['Citadel NE Hemlocks', 428, -112, 30, 'hemlock'],
  ['Citadel SE Maples', 424, 154, 34, 'maple'],
  ['Timber Spur', -318, -159, 19, 'maple'],
  ['Ridge Switchback', 127, -219, 24, 'hemlock'],
  ['Fire Tower Pines', 284, -187, 19, 'hemlock'],
  ['Packing House Windbreak', 237, 83, 19, 'maple'],
  ['Sugarlands Hollow', 373, 138, 22, 'hemlock'],
  ['West Bank Maples', -244, 126, 13, 'maple']
].map(([name, x, z, radius, foliage], i) => ({
  id: 'forest_lg_' + i, name, x, z, radius, foliage
})));

const propStats = {
  gabion: { cover: 0.72, radius: 2.55 },
  sandbags: { cover: 0.60, radius: 2.2 },
  jersey: { cover: 0.62, radius: 2.2 },
  crates: { cover: 0.45, radius: 2.4 },
  wreck_truck: { cover: 0.65, radius: 3.0 },
  hedgehog: { cover: 0.32, radius: 1.6 }
};

// Tactical Cover Props (strictly off paved road carriageways; >= 12 m clear lanes through chicanes)
export const props = freezeRows([
  // Town staging & VL-1 Riverfront cover (10)
  ['sandbags', -328, -4, 1.55], ['sandbags', -328, 28, 1.55],
  ['sandbags', -222, -4, 1.50], ['sandbags', -222, 24, 1.60],
  ['sandbags', -172, 46, 1.40], ['sandbags', -168, 66, 1.25],
  ['jersey', -204, 24, 0.12], ['jersey', -166, 24, -0.10],
  ['wreck_truck', -118, 24, 0.42], ['wreck_truck', -64, -10, -0.35],
  // Laurel Gate Arch chicane shoulders (12 m clear center lane on US-441) (10)
  ['jersey', -40, -6, 0.14], ['jersey', -40, 18, -0.14],
  ['hedgehog', -48, -6, 0.40], ['hedgehog', -48, 18, 0.70],
  ['sandbags', -16, -6, 1.57], ['sandbags', -16, 18, 1.57],
  ['sandbags', 18, -6, 1.57], ['sandbags', 18, 18, 1.57],
  ['hedgehog', 24, -8, 0.25], ['hedgehog', 24, 20, 0.60],
  // CCC Bridge east bank & gorge kill-box defenses (10)
  ['jersey', 68, -6, -0.15], ['jersey', 68, 18, 0.15],
  ['sandbags', 76, -8, 1.52], ['sandbags', 76, 24, 1.62],
  ['sandbags', 152, -4, 1.57], ['sandbags', 152, 26, 1.57],
  ['hedgehog', 142, -6, 0.30], ['hedgehog', 142, 26, 0.50],
  ['sandbags', 186, -4, 1.50], ['sandbags', 186, 28, 1.60],
  // Highline Bypass Overlook & Y-Merge defenses (8)
  ['sandbags', 22, -176, 0.08], ['sandbags', 48, -174, -0.10],
  ['jersey', 18, -207, 0.25], ['jersey', 124, -158, 0.20],
  ['jersey', 274, -36, 1.42], ['jersey', 304, -36, 1.72],
  ['hedgehog', 268, -42, 0.30], ['sandbags', 310, 2, 1.55],
  // East Knob & Mynatt Trailhead bollards (6)
  ['sandbags', 102, 92, 0.90], ['sandbags', 132, 96, 2.20],
  ['sandbags', 124, 118, 0.10], ['sandbags', 194, 152, 1.20],
  ['hedgehog', -204, 208, 0.20], ['hedgehog', -204, 224, 0.65],
  // Sugarlands Citadel flagstone plaza barricades (4)
  ['sandbags', 342, -16, 1.57], ['sandbags', 346, 2, 1.45],
  ['jersey', 348, 12, 0.10], ['sandbags', 390, 8, 1.55],
  // 6 Resupply Ammo Crates (distributed across Town, Overlook, Gorge, Knob, Citadel)
  ['crates', -340, -14, 0.12],
  ['crates', -199, 48, -0.18],
  ['crates', 26, -182, 0.05],
  ['crates', 148, 28, 0.22],
  ['crates', 134, 114, -0.15],
  ['crates', 356, 4, 0.10],
  // Short holds along the timber road, south landing and orchard turn.
  ['wreck_truck', -166, -218, -.21], ['jersey', -155, -216, .14],
  ['sandbags', 235, -165, .32], ['sandbags', 245, -163, .14],
  ['sandbags', -156, 177, -.24], ['jersey', -134, 181, 1.39],
  ['sandbags', 222, 139, -.41], ['sandbags', 227, 134, -.75],
  ['wreck_truck', 311, 134, .58], ['sandbags', 322, 135, .43],
  ...postCover
].map(([kind, x, z, rotY], i) => ({
  id: 'prop_lg_' + i, kind, x, z, rotY, ...propStats[kind]
})));

// Preserve original IDs. The new fighting lines and shell strings follow the gate defenses.
export const earthworkList = freezeRows([
  // 12 Zig-Zag Trenches (cover 0.78, rz 1.65)
  { kind: 'trench', name: 'T1 North Gate Berm', x: 5, z: -19.5, rx: 13.0, rz: 1.65, yaw: -0.04, cover: 0.78 },
  { kind: 'trench', name: 'T2 South Gate Berm', x: 4, z: 31, rx: 14.0, rz: 1.65, yaw: 0.21, cover: 0.78 },
  { kind: 'trench', name: 'T3 Bridgehead North', x: 107, z: -20, rx: 16.5, rz: 1.65, yaw: 0.12, cover: 0.78 },
  { kind: 'trench', name: 'T4 Bridgehead South', x: 121, z: 34, rx: 16.5, rz: 1.65, yaw: 0.12, cover: 0.78 },
  { kind: 'trench', name: 'T5 100mm AT Gun Pit', x: 169, z: -10, rx: 7.5, rz: 1.65, yaw: 0.10, cover: 0.78 },
  { kind: 'trench', name: 'T6 East Knob West Rim', x: 102, z: 114, rx: 10.5, rz: 1.65, yaw: 1.05, cover: 0.78 },
  { kind: 'trench', name: 'T7 East Knob South Rim', x: 141, z: 127, rx: 15.0, rz: 1.65, yaw: -0.07, cover: 0.78 },
  { kind: 'trench', name: 'T8 Bypass Overlook Lip', x: 30, z: -169, rx: 15.5, rz: 1.65, yaw: 0.06, cover: 0.78 },
  { kind: 'trench', name: 'T9 Bypass Descent Cut', x: 152, z: -184, rx: 14.0, rz: 1.65, yaw: 0.22, cover: 0.78 },
  { kind: 'trench', name: 'T10 Y-Merge Blocking Trench', x: 316, z: -25, rx: 13.0, rz: 1.65, yaw: 0.73, cover: 0.78 },
  { kind: 'trench', name: 'T11 Citadel North Plaza Lip', x: 347, z: -36, rx: 11.0, rz: 1.65, yaw: 0.18, cover: 0.78 },
  { kind: 'trench', name: 'T12 Citadel South Lawn', x: 348, z: 57, rx: 15.5, rz: 1.65, yaw: 0.19, cover: 0.78 },
  // 14 Shell Craters (cover 0.60)
  { kind: 'crater', x: -136, z: -14, rx: 3.8, rz: 3.3, yaw: 0.42, cover: 0.60 },
  { kind: 'crater', x: -124, z: 42, rx: 4.1, rz: 3.5, yaw: -0.31, cover: 0.60 },
  { kind: 'crater', x: -86, z: -18, rx: 3.5, rz: 3.0, yaw: 0.75, cover: 0.60 },
  { kind: 'crater', x: -78, z: 32, rx: 4.2, rz: 3.6, yaw: -0.58, cover: 0.60 },
  { kind: 'crater', x: -42, z: 44, rx: 3.4, rz: 2.9, yaw: 0.22, cover: 0.60 },
  { kind: 'crater', x: -14, z: 54, rx: 3.9, rz: 3.4, yaw: -0.44, cover: 0.60 },
  { kind: 'crater', x: 86, z: -14, rx: 3.6, rz: 3.1, yaw: 0.61, cover: 0.60 },
  { kind: 'crater', x: 148, z: -24, rx: 4.0, rz: 3.4, yaw: -0.25, cover: 0.60 },
  { kind: 'crater', x: 204, z: 36, rx: 3.7, rz: 3.2, yaw: 0.38, cover: 0.60 },
  { kind: 'crater', x: 238, z: -12, rx: 4.2, rz: 3.6, yaw: -0.62, cover: 0.60 },
  { kind: 'crater', x: 256, z: 42, rx: 3.5, rz: 3.0, yaw: 0.19, cover: 0.60 },
  { kind: 'crater', x: 112, z: 152, rx: 3.6, rz: 3.1, yaw: -0.48, cover: 0.60 },
  { kind: 'crater', x: 326, z: 4, rx: 3.8, rz: 3.3, yaw: 0.54, cover: 0.60 },
  { kind: 'crater', x: 382, z: 54, rx: 3.9, rz: 3.4, yaw: -0.17, cover: 0.60 },
  ...fightingLines, ...barrage
]);

// --- Geometry Helpers ---

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Keep the original segment order (including ties at vertices) and the
// projection division. Multiplying by a reciprocal can change replay bits.
const riverSegments = riverPolyline.slice(1).map((b, i) => {
  const a = riverPolyline[i];
  const vx = b.x - a.x, vz = b.z - a.z;
  const lenSq = vx * vx + vz * vz;
  const len = Math.sqrt(lenSq) || 1;
  return { a, vx, vz, lenSq, tx: vx / len, tz: vz / len,
    db: b.bedY - a.bedY, dw: b.halfWidth - a.halfWidth };
});

// Closest point sample along the downhill West Prong polyline
export function sampleRiver(x, z) {
  let bestD2 = Infinity;
  let cx = 0, cz = 0, bedY = 2.0, halfWidth = 9.5, tx = -1, tz = 0;
  for (let i = 0; i < riverSegments.length; i++) {
    const seg = riverSegments[i];
    const { a, vx, vz, lenSq } = seg;
    let t = ((x - a.x) * vx + (z - a.z) * vz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = a.x + vx * t, pz = a.z + vz * t;
    const dx = x - px, dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      cx = px; cz = pz;
      bedY = a.bedY + seg.db * t;
      halfWidth = a.halfWidth + seg.dw * t;
      tx = seg.tx; tz = seg.tz;
    }
  }
  const dist = Math.sqrt(bestD2);
  // Outward normal from river center toward (x, z)
  const nx = dist > 1e-5 ? (x - cx) / dist : -tz;
  const nz = dist > 1e-5 ? (z - cz) / dist : tx;
  return { dist, halfWidth, bedY, waterY: bedY + 0.85, cx, cz, tx, tz, nx, nz };
}

// Monotonic X lookup for legacy Z-based river consumers (combatAudio, riparian, etc.)
export function riverCenterZ(x) {
  if (x >= riverPolyline[0].x) return riverPolyline[0].z;
  const last = riverPolyline[riverPolyline.length - 1];
  if (x <= last.x) return last.z;
  for (let i = 1; i < riverPolyline.length; i++) {
    const a = riverPolyline[i - 1], b = riverPolyline[i];
    if (x <= a.x && x >= b.x) {
      const t = (a.x - x) / (a.x - b.x || 1);
      return a.z + (b.z - a.z) * t;
    }
  }
  return last.z;
}

export function riverHalfWidth(x) {
  if (x >= riverPolyline[0].x) return riverPolyline[0].halfWidth;
  const last = riverPolyline[riverPolyline.length - 1];
  if (x <= last.x) return last.halfWidth;
  for (let i = 1; i < riverPolyline.length; i++) {
    const a = riverPolyline[i - 1], b = riverPolyline[i];
    if (x <= a.x && x >= b.x) {
      const t = (a.x - x) / (a.x - b.x || 1);
      return a.halfWidth + (b.halfWidth - a.halfWidth) * t;
    }
  }
  return last.halfWidth;
}

// Zero-allocation river distance minus halfWidth (negative inside channel, positive on dry bank)
export function riverMargin(x, z) {
  let bestD2 = Infinity;
  let halfWidth = 9.5;
  for (let i = 0; i < riverSegments.length; i++) {
    const seg = riverSegments[i];
    const { a, vx, vz, lenSq } = seg;
    let t = ((x - a.x) * vx + (z - a.z) * vz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = x - (a.x + vx * t);
    const dz = z - (a.z + vz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      halfWidth = a.halfWidth + seg.dw * t;
    }
  }
  return Math.sqrt(bestD2) - halfWidth;
}

export function pointInCrossing(c, x, z, padLen = 0, padWid = 0) {
  const dx = x - c.x, dz = z - c.z;
  // Padding expands both local axes. At rotated corners the expansion
  // in world space can exceed either pad, so use the exact test there.
  if (!padLen && !padWid && (Math.abs(dx) > c.boundX || Math.abs(dz) > c.boundZ)) return false;
  const along = dx * c.cos + dz * c.sin;
  const across = -dx * c.sin + dz * c.cos;
  return Math.abs(along) <= c.halfLength + padLen && Math.abs(across) <= c.halfWidth + padWid;
}

export function crossingAt(x, z, kind = null, padLen = 0, padWid = 0) {
  for (let i = 0; i < crossings.length; i++) {
    const c = crossings[i];
    if (kind && c.kind !== kind) continue;
    if (pointInCrossing(c, x, z, padLen, padWid)) return c;
  }
  return null;
}

// Town plazas and Visitor Lodge flagstone forecourt
export function isCourtyard(x, z) {
  // West Town commercial blocks
  if (x >= -428 && x <= -148 && z >= -112 && z <= 112 && sampleRiver(x, z).dist > 14) return true;
  // Sugarlands Visitor Lodge elevated flagstone plaza
  if (x >= 332 && x <= 426 && z >= -58 && z <= 10) return true;
  // Park Gatehouse stone apron
  if (x >= -42 && x <= -14 && z >= -26 && z <= -4) return true;
  return false;
}

// --- Smooth Analytic Mountain Gorge Heightfield + Road Corridor Grading ---

function rawMountainElevation(x, z) {
  // Base valley floor gently rises west (-480: 3.0m) -> east (+480: 8.8m)
  const eastT = smoothstep(-420, 460, x);
  let h = 3.0 + 5.6 * eastT;

  // Subtle Appalachian valley floor undulation (kept gentle)
  h += 0.25 * Math.sin(x * 0.017) * Math.cos(z * 0.021);

  // 1. North Highline Plateau & Concentrated Granite Escarpment
  // Escarpment scarp drops steeply south of z = -168 down to z = -132, while gently beveling
  // from z = -186 (+22.0m) -> z = -168 (+19.2m) so VL-2 Overlook (+35, -192) has unobstructed plunging LOS!
  const scarpSouth = -132;
  const scarpNorth = -166 + 14 * smoothstep(50, 195, x);
  const northBand = smoothstep(scarpSouth, scarpNorth, z);
  const westRise = smoothstep(-390, -210, x);
  const eastDrop = 1 - smoothstep(42, 235, x);
  const lipBevel = smoothstep(-164, -188, z);
  const highlineHeight = (14.4 + 3.6 * lipBevel) * westRise * eastDrop;
  h += highlineHeight * northBand;

  // 2. NW Reverse-Slope Spur Ridge around (-185, -168) peaking at +24.2 m
  // Physically masks vehicles climbing North Bypass (-340..-120, z=-242..-214) from Park Gate & East Knob
  {
    const dx = (x + 185) / 110;
    const dz = (z + 168) / 28;
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.0) {
      const m = 1 - r2;
      const w = m * m * (3 - 2 * m);
      h = h * (1 - w) + Math.max(h, 24.2) * w;
    }
  }

  // 3. Flat +22.0 m Highline Overlook Terrace at VL-2 (+35, -192), strictly north of z=-184
  {
    const dx = (x - 35) / 56;
    const dz = (z + 196) / 13;
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.0) {
      const w = smoothstep(1.0, 0.25, r2);
      h = h * (1 - w) + 22.0 * w;
    }
  }

  // 4. East Shoulder Bastion Knob at VL-4 (+118, +104), peak +16.5 m
  // Steep NW cliff face (z = +72..+92 -> |grad| > 0.50 'cliff'), gentle wooded south saddle for Mynatt Ravine!
  {
    const rx = x < 118 ? 36 : 74;
    const rz = z < 104 ? 24 : 76;
    const dx = (x - 118) / rx;
    const dz = (z - 104) / rz;
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.0) {
      const m = 1 - r2;
      const w = m * m * (3 - 2 * m);
      h += 12.2 * w;
    }
    const cd = Math.hypot((x - 118) / 18, (z - 104) / 14);
    if (cd < 1.0) {
      const cw = smoothstep(1.0, 0.35, cd);
      h = h * (1 - cw) + 16.5 * cw;
    }
  }

  // 5. Mynatt Ravine South Bench (z ~ +180..+232, gently rising +5.5 -> +8.8 m)
  {
    const sBench = smoothstep(155, 195, z) * (1 - smoothstep(236, 258, z));
    const benchY = 5.4 + 3.4 * smoothstep(-240, 140, x) - 1.4 * smoothstep(160, 320, x);
    h = Math.max(h, h * (1 - sBench * 0.5) + benchY * (sBench * 0.5));
  }

  // 6. Sugarlands Visitor Lodge Citadel Elevated Flagstone Plateau (+368, -14) at +9.5 m
  {
    const dx = Math.max(0, Math.abs(x - 376) - 36);
    const dz = Math.max(0, Math.abs(z + 20) - 22);
    const d = Math.hypot(dx, dz);
    if (d < 22) {
      const w = smoothstep(22, 2, d);
      h = h * (1 - w) + 9.5 * w;
    }
  }

  // 7. Outer North & South Smoky Canyon Rim Walls (sheer granite cliffs |grad| > 0.78)
  if (z < -258) {
    const t = smoothstep(-258, -288, z);
    h = h + Math.max(24.0, 44.0 - h) * t + 3.0 * smoothstep(-288, -320, z);
  }
  if (z > 246) {
    const t = smoothstep(246, 280, z);
    h = h + Math.max(24.0, 38.0 - h) * t + 3.0 * smoothstep(280, 320, z);
  }

  return h;
}

// Smooth weighted road corridor grading so US-441 <= 2.5% and North Bypass <= 6.5% everywhere
function blendGradedRoads(x, z, h) {
  let wSum = 0;
  let ySum = 0;
  let maxW = 0;
  let onPavement = false;
  for (let i = 0; i < gradedSegments.length; i++) {
    const s = gradedSegments[i];
    const vx = s.x2 - s.x1, vz = s.z2 - s.z1;
    const lenSq = vx * vx + vz * vz;
    let t = ((x - s.x1) * vx + (z - s.z1) * vz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = x - (s.x1 + vx * t);
    const dz = z - (s.z1 + vz * t);
    const dist = Math.sqrt(dx * dx + dz * dz);
    // A road cut needs a wider shoulder to blend the crest and toes.
    const skirt = s.roadId === 'timberGrade' ? 24 : s.kind === 'mud_road' ? 16 : s.kind === 'trail' ? 15 :
      s.kind === 'forest' ? 6.0 : s.halfWidth + 5.5;
    if (dist >= skirt) continue;
    // At the junction the paved crown sets the grade, ending the
    // switchback flush with the shoulder instead of dimpling the asphalt.
    if ((s.kind === 'trail' || s.kind === 'mud_road') && onPavement) continue;
    const w = 1 - smoothstep(s.halfWidth + 0.4, skirt, dist);
    if (i < roads.length && w === 1) onPavement = true;
    const segY = s.y1 + (s.y2 - s.y1) * t;
    const weight = (w * w) / (dist * dist + 0.5);
    if (weight > 0) {
      wSum += weight;
      ySum += segY * weight;
      if (w > maxW) maxW = w;
    }
  }
  if (maxW <= 0 || wSum <= 0) return h;
  const roadY = ySum / wSum;
  return h * (1 - maxW) + roadY * maxW;
}

function computeElevation(x, z) {
  let h = rawMountainElevation(x, z);
  h = blendGradedRoads(x, z, h);

  // Carve downhill West Prong riverbed smoothly (leaving bridge deck approaches smoothly graded!)
  const r = sampleRiver(x, z);
  if (r.dist < r.halfWidth + 12) {
    const onBridgeDeck = crossings.some(
      (c) => c.kind === 'bridge' && pointInCrossing(c, x, z, 0, 1.5)
    );
    const onBridgeRamp = !onBridgeDeck && crossings.some(
      (c) => c.kind === 'bridge' && pointInCrossing(c, x, z, 24, 3.0)
    );
    if (!onBridgeRamp) {
      const riverCarve = 1 - smoothstep(r.halfWidth - 2.0, r.halfWidth + (onBridgeDeck ? 2.0 : 11.5), r.dist);
      const bedTarget = r.bedY - 0.65 * (1 - smoothstep(0, r.halfWidth - 2, r.dist));
      h = h * (1 - riverCarve) + bedTarget * riverCarve;
    }
  }

  // Boulder Shoal Ford (C5) raises riverbed slightly to shallow rocky shoal at +1.5 m
  const c5 = crossings[4];
  if (pointInCrossing(c5, x, z, 4, 2) && r.dist <= r.halfWidth + 4) {
    const fordBlend = 1 - smoothstep(r.halfWidth - 2, r.halfWidth + 4, r.dist);
    h = h * (1 - fordBlend) + c5.fordY * fordBlend;
  }

  return h;
}

// Lazy 2 m rasterized elevation, slope, terrain-type & 3-state mobility traversability mask
const GRID_CELL = 2;
const GRID_COLS = 960 / GRID_CELL + 1; // 481
const GRID_ROWS = 640 / GRID_CELL + 1; // 321
const MASK_COLS = 960 / GRID_CELL;     // 480
const MASK_ROWS = 640 / GRID_CELL;     // 320
let elevGrid = null;
let slopeGrid = null;
let terrainGrid = null;
// 2 bits per mobility class (0=infantry, 1=wheeled, 2=tracked, 3=amphibious):
// 0 = guaranteed impassable, 1 = guaranteed passable, 2 = boundary (exact analytic check)
let traversabilityMask = null;

const TERRAIN_NAMES = Object.freeze([
  'field', 'asphalt', 'cobblestone', 'urban', 'forest', 'bridge', 'footbridge', 'ford', 'cliff', 'water', 'trail', 'mud_road'
]);

function distToSegSq(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1, vz = z2 - z1;
  const wx = px - x1, wz = pz - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) return wx * wx + wz * wz;
  let t = (wx * vx + wz * vz) / lenSq;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const dx = px - (x1 + t * vx), dz = pz - (z1 + t * vz);
  return dx * dx + dz * dz;
}

function computeTerrainCode(x, z, slope) {
  const c = crossingAt(x, z);
  if (c?.kind === 'bridge') return 5;
  if (c?.footOnly) return 6;
  const r = sampleRiver(x, z);
  if (c?.kind === 'ford' && r.dist <= r.halfWidth + 5) return 7;
  if (r.dist <= r.halfWidth) return 9;
  for (let i = 0; i < roads.length; i++) {
    const seg = roads[i];
    if (distToSegSq(x, z, seg.x1, seg.z1, seg.x2, seg.z2) <= seg.halfWidth * seg.halfWidth) {
      return seg.kind === 'cobblestone' ? 2 : 1;
    }
  }
  if (slope > 0.45) return 8;
  for (const seg of ridgeTrails) {
    if (distToSegSq(x, z, seg.x1, seg.z1, seg.x2, seg.z2) <= seg.halfWidth ** 2) return seg.kind === 'mud_road' ? 11 : 10;
  }
  if (isCourtyard(x, z)) return 3;
  for (let i = 0; i < forests.length; i++) {
    const f = forests[i];
    const dx = x - f.x, dz = z - f.z;
    if (dx * dx + dz * dz <= f.radius * f.radius) return 4;
  }
  return 0;
}

function ensureGrids() {
  if (elevGrid) return;
  elevGrid = new Float32Array(GRID_COLS * GRID_ROWS);
  for (let row = 0; row < GRID_ROWS; row++) {
    const z = -320 + row * GRID_CELL;
    for (let col = 0; col < GRID_COLS; col++) {
      const x = -480 + col * GRID_CELL;
      elevGrid[row * GRID_COLS + col] = computeElevation(x, z);
    }
  }
  slopeGrid = new Float32Array(GRID_COLS * GRID_ROWS);
  terrainGrid = new Uint8Array(GRID_COLS * GRID_ROWS);
  for (let row = 0; row < GRID_ROWS; row++) {
    const z = -320 + row * GRID_CELL;
    const r0 = Math.max(0, row - 1), r1 = Math.min(GRID_ROWS - 1, row + 1);
    const dz = (r1 - r0) * GRID_CELL;
    for (let col = 0; col < GRID_COLS; col++) {
      const x = -480 + col * GRID_CELL;
      const c0 = Math.max(0, col - 1), c1 = Math.min(GRID_COLS - 1, col + 1);
      const dx = (c1 - c0) * GRID_CELL;
      const dhx = (elevGrid[row * GRID_COLS + c1] - elevGrid[row * GRID_COLS + c0]) / dx;
      const dhz = (elevGrid[r1 * GRID_COLS + col] - elevGrid[r0 * GRID_COLS + col]) / dz;
      const s = Math.hypot(dhx, dhz);
      const idx = row * GRID_COLS + col;
      slopeGrid[idx] = s;
      // Bit 0x80: within 2.5 m of any crossing (exact crossingAt needed).
      // Bit 0x40: guaranteed far from river & crossings (riverMargin > 4.0, dry land).
      // Bit 0x20: guaranteed deep inside river channel & away from crossings (riverMargin < -1.0).
      const code = computeTerrainCode(x, z, s);
      const nearCross = crossingAt(x, z, null, 2.5, 2.5);
      let flags = nearCross ? 0x80 : 0;
      if (!nearCross) {
        const rm = riverMargin(x, z);
        if (rm > 4.0) flags |= 0x40;
        else if (rm < -1.0) flags |= 0x20;
      }
      terrainGrid[idx] = code | flags;
    }
  }
  bakeTraversabilityMask();
}

function bakeTraversabilityMask() {
  traversabilityMask = new Uint8Array(MASK_COLS * MASK_ROWS);
  // Precompute river margin at cell centers only when needed; cell [x0,x0+2) x [z0,z0+2) has center (x0+1, z0+1).
  const BLOCKED_WHEELED = (1 << 4) | (1 << 6) | (1 << 7) | (1 << 8) | (1 << 9);
  const BLOCKED_TRACKED = (1 << 6) | (1 << 7) | (1 << 8) | (1 << 9);
  const BLOCKED_AMPHIB  = (1 << 6) | (1 << 8) | (1 << 9);
  const ALL_BOUNDARY = 2 | (2 << 2) | (2 << 4) | (2 << 6);

  for (let row = 0; row < MASK_ROWS; row++) {
    const z0 = -320 + row * GRID_CELL;
    const cz = z0 + 1;
    const rMin = row > 0 ? row - 1 : 0;
    const rMax = row + 2 < GRID_ROWS ? row + 2 : GRID_ROWS - 1;
    for (let col = 0; col < MASK_COLS; col++) {
      const x0 = -480 + col * GRID_CELL;
      const cx = x0 + 1;
      const outIdx = row * MASK_COLS + col;

      if (crossingAt(cx, cz, null, 3.5, 3.5)) {
        traversabilityMask[outIdx] = ALL_BOUNDARY;
        continue;
      }
      const rm = riverMargin(cx, cz);
      if (rm < -0.1) {
        traversabilityMask[outIdx] = 0; // Guaranteed deep river for all 4 classes
        continue;
      }
      if (rm <= 3.1 || (x0 + 2 > 380 && campBlocked(cx, cz, 4.5))) {
        traversabilityMask[outIdx] = ALL_BOUNDARY;
        continue;
      }

      const cMin = col > 0 ? col - 1 : 0;
      const cMax = col + 2 < GRID_COLS ? col + 2 : GRID_COLS - 1;
      let terrMask = 0;
      let terrMask2x2 = 0;
      let maxSlope = 0;
      let minSlope2x2 = Infinity;
      for (let r = rMin; r <= rMax; r++) {
        const base = r * GRID_COLS;
        const in2r = r >= row && r <= row + 1;
        for (let c = cMin; c <= cMax; c++) {
          const idx = base + c;
          const bit = 1 << (terrainGrid[idx] & 0x1f);
          terrMask |= bit;
          const sl = slopeGrid[idx];
          if (sl > maxSlope) maxSlope = sl;
          if (in2r && c >= col && c <= col + 1) {
            terrMask2x2 |= bit;
            if (sl < minSlope2x2) minSlope2x2 = sl;
          }
        }
      }

      // 0: infantry
      const mInf = ((terrMask & (1 << 9)) === 0 && maxSlope <= 0.72) ? 1
        : (minSlope2x2 > 0.75 ? 0 : 2);
      // 1: wheeled
      const mWhl = ((terrMask & BLOCKED_WHEELED) === 0 && ((terrMask & (1 << 10)) === 0 || maxSlope <= 0.13)) ? 1
        : ((terrMask2x2 & ~BLOCKED_WHEELED) === 0 ? 0 : 2);
      // 2: tracked
      const mTrk = (terrMask & BLOCKED_TRACKED) === 0 ? 1
        : ((terrMask2x2 & ~BLOCKED_TRACKED) === 0 ? 0 : 2);
      // 3: amphibious
      const mAmp = (terrMask & BLOCKED_AMPHIB) === 0 ? 1
        : ((terrMask2x2 & ~BLOCKED_AMPHIB) === 0 ? 0 : 2);

      traversabilityMask[outIdx] = mInf | (mWhl << 2) | (mTrk << 4) | (mAmp << 6);
    }
  }
}

export function getTraversabilityMask() {
  ensureGrids();
  return traversabilityMask;
}

// Fast O(1) 2 m traversability lookup: 0 = impassable, 1 = passable, 2 = boundary (exact check required)
export function traversabilityHint(x, z, mobShift) {
  const col = ((x + 480) * 0.5) | 0;
  const row = ((z + 320) * 0.5) | 0;
  if (x < -480 || z < -320 || col < 0 || col >= MASK_COLS || row < 0 || row >= MASK_ROWS) return 2;
  return (traversabilityMask[row * MASK_COLS + col] >> mobShift) & 3;
}

function sampleGridBilinear(grid, x, z) {
  const fx = Math.max(0, Math.min(GRID_COLS - 1.0001, (x + 480) / GRID_CELL));
  const fz = Math.max(0, Math.min(GRID_ROWS - 1.0001, (z + 320) / GRID_CELL));
  const c0 = fx | 0, r0 = fz | 0;
  const tx = fx - c0, tz = fz - r0;
  const i00 = r0 * GRID_COLS + c0;
  const h0 = grid[i00] + (grid[i00 + 1] - grid[i00]) * tx;
  const h1 = grid[i00 + GRID_COLS] + (grid[i00 + GRID_COLS + 1] - grid[i00 + GRID_COLS]) * tx;
  return h0 + (h1 - h0) * tz;
}

export function elevation(x, z) {
  ensureGrids();
  return sampleGridBilinear(elevGrid, x, z);
}

// Compute terrain elevation slope magnitude |grad(elev)|
export function slopeAt(x, z) {
  ensureGrids();
  return sampleGridBilinear(slopeGrid, x, z);
}

// The nearest grid point is at most half a cell diagonal away. Even if
// another segment wins at (x,z), distance to the polyline can fall by at
// most that much. Only use the dry flag if it covers the full width range.
const widths = riverPolyline.map(p => p.halfWidth);
const safeDryFlag = Math.max(...widths) - Math.min(...widths) + GRID_CELL * Math.SQRT1_2 < 4;

export function inRiverChannel(x, z) {
  if (safeDryFlag && terrainGrid && x >= -480 && x <= 480 && z >= -320 && z <= 320) {
    const col = Math.round((x + 480) / GRID_CELL);
    const row = Math.round((z + 320) / GRID_CELL);
    if (terrainGrid[row * GRID_COLS + col] & 0x40) return false;
  }
  // The deep flag has less than a half-diagonal of clearance. Keep the
  // analytic check near either bank, beyond the grid and before grid setup.
  return riverMargin(x, z) <= 0;
}

// Fast O(1) river zone check: 1 = guaranteed dry (>1.5 m from river, no crossing),
// 0 = guaranteed deep river (no crossing), 2 = near riverbank/crossing (exact check needed).
export function riverZoneHint(x, z) {
  ensureGrids();
  if (x < -480 || x > 480 || z < -320 || z > 320) return 2;
  const col = Math.round((x + 480) * 0.5);
  const row = Math.round((z + 320) * 0.5);
  const raw = terrainGrid[row * GRID_COLS + col];
  if (raw & 0x40) return 1;
  if (raw & 0x20) return 0;
  return 2;
}

// Fast O(1) terrain type lookup (exact analytic crossing check only on cells near crossings)
export function terrainTypeAt(x, z) {
  ensureGrids();
  const col = Math.max(0, Math.min(GRID_COLS - 1, Math.round((x + 480) / GRID_CELL)));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.round((z + 320) / GRID_CELL)));
  const raw = terrainGrid[row * GRID_COLS + col];
  if (raw & 0x80) {
    const c = crossingAt(x, z);
    if (c) {
      if (c.kind === 'bridge') return 'bridge';
      if (c.footOnly) return 'footbridge';
      if (riverMargin(x, z) <= 5) return 'ford';
    }
  }
  return TERRAIN_NAMES[raw & 0x1f];
}
