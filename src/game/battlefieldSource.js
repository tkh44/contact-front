// Battlefield road-surface source adapter. Separates simulation roads from
// purely visual wear tracks and provides per-map authored trail data without
// mutating MapData or renderer inputs.

import { battlefieldLighting } from './battlefieldLighting.js';
import { towpath } from './siverskTown.js';
import { wornTracks } from './laurelTown.js';

const EMPTY_TRACKS = Object.freeze([]);

const trail = (x1, z1, x2, z2, halfWidth) =>
  Object.freeze({ kind: 'trail', x1, z1, x2, z2, halfWidth });

// Paving gives way to compacted soil at the farm entrances and settlement
// gaps. These ruts are visual surface wear only and never alter simulation roads.
const SIVERSK_TRACKS = Object.freeze([
  // The lateral highways meet the ford tracks in worn turning aprons.
  ...[-1, 1].flatMap((side) => [
    trail(-316, 235 * side, -298, 235 * side, 6.6),
    trail(-310, 232 * side, -302, 235 * side, 4.5),
    trail(-312, 224 * side, -310, 232 * side, 4.3)
  ]),
  trail(214, 235, 220, 234, 6.4),
  // North spur follows the grassy gap under the field boundary.
  trail(253, -235, 272, -235, 6.6),
  trail(272, -235, 289, -237, 4.4),
  trail(289, -237, 300, -242, 3.6),
  trail(300, -242, 305, -250, 3.1),
  trail(305, -250, 306, -258, 2.4),
  // Walk from the pump house steps to the eastern ford road.
  trail(246, 80, 246, 84, 1.95),
  trail(246, 84, 252, 85, 2.4),
  trail(252, 85, 264, 82, 2.1),
  trail(264, 82, 278, 82, 2.8),
  trail(438, 165, 454, 166, 6.4),
  trail(453, 166, 465, 169, 4.6),
  trail(465, 169, 482, 170, 3.7),
  trail(453, 165, 456, 153, 3.3),
  trail(456, 153, 452, 148, 2.7),
  // Riverside towpath, worn through the grass between the upper bank
  // and the market. Approaches widen into gravel near the abutments.
  ...towpath.map(([x1, z1, x2, z2, halfWidth]) => trail(x1, z1, x2, z2, halfWidth)),
  // Worn entrances in the gaps left by settlement paving.
  trail(-143, 158, -143, 199, 2.6),
  trail(-143, 199, -153, 235, 2.6),
  trail(-152, 163, -137, 163, 7.3),
  trail(-137, 164, -120, 164, 2.4),
  trail(-152, 163, -158, 161, 2.3),
  trail(165, 137, 165, 113, 3.4),
  ...[-136, -66, 48, 96].map((x) => trail(x, -165, x, -131, 3.45)),
  ...[-144, -65, 63, 108].map((x) => trail(x, -78, x, -97, 3.45))
]);

// The other two ends already join mud roads. The hedge openings here are
// offset, so follow each gate instead of mirroring a rut.
const ORCHARD_TRACKS = Object.freeze([
  trail(231, 205, 246, 205, 6.5),
  trail(246, 205, 254, 202, 4.9),
  trail(254, 202, 258, 196, 3.9),
  trail(258, 196, 262, 187, 3.3),
  trail(262, 187, 266, 177, 2.65),
  trail(266, 177, 267, 170, 2.2),
  trail(-231, -205, -247, -205, 6.5),
  trail(-247, -205, -264, -204, 4.9),
  trail(-264, -204, -277, -200, 3.9),
  trail(-277, -200, -283, -194, 3.4),
  trail(-283, -194, -284, -187, 2.8),
  trail(-284, -187, -283, -180, 2.25)
]);

// These profiles describe landscapes, not game modes or chapter keys.
const landscapes = {
  siversk: { water:'river', tracks:() => SIVERSK_TRACKS },
  orchard: { water:'inland', tracks:() => ORCHARD_TRACKS },
  axle: { water:'inland', tracks:() => EMPTY_TRACKS },
  laurelgate: { water:'gorge', tracks:data => [...data.RIDGE_TRAILS, ...wornTracks] }
};

export function battlefieldSource(mapId, data) {
  if (mapId !== data.MAP_ID) throw new Error('Wrong battlefield source for '+mapId);
  // Explicit null means a custom campaign landscape with inland lighting
  // and its own roads. Never stamp the Orchard entrance tracks on it.
  const { landscapeId = mapId } = data;
  const key = landscapeId === null ? 'orchard' : landscapeId;
  if (!Object.hasOwn(landscapes, key)) throw new Error('Unknown landscape '+key);
  const profile = landscapes[key];
  return {
    id:mapId,
    bounds:data.MAP_BOUNDS,
    roads:data.ROAD_SEGMENTS,
    buildings:data.INITIAL_BUILDINGS,
    tracks:landscapeId === null ? EMPTY_TRACKS : profile.tracks(data),
    water:profile.water,
    lighting:battlefieldLighting(key),
    tacticalLight:key === 'laurelgate' ? {sun:2.48,hemisphere:0.52} : {sun:2.42,hemisphere:0.44}
  };
}
