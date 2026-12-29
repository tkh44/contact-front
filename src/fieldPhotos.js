// Captured in the WebGL2 battle renderer, with the HUD hidden. The sequence
// for each map is shared by the gallery and field manual.
function photo(mapId, view, title, notes) {
  const id = mapId + '-' + view;
  return { id, mapId, title, notes, tag: 'In game',
    src: './docs/images/field/' + id + '.webp',
    thumb: './docs/images/field/thumb/' + id + '.webp' };
}

export const FIELD_PHOTOS = [
  photo('orchard', 'wide', 'Windmill at the Junction',
    'The red cap marks the Junction from across the fields. Mill House stands beside it, with a view down the road.'),
  photo('orchard', 'action', 'Rifles at the post office',
    'A twelve-person squad passes a shell crater on the way to the Old Post Office. From its windows the squad can guard the Junction.'),
  photo('orchard', 'detail', 'Volk on the village road',
    'An Orelian O-72M covers the crossroads. The hull faces up the road while the turret watches the far side of the village.'),

  photo('axle', 'wide', 'The Fork at Saint Anne',
    'The road splits at the church. The western branch runs through Mill Bend and the eastern branch passes the Cottage on the way to the silos.'),
  photo('axle', 'action', 'Three tankers on the move',
    'The convoy closes on the Fork. Drivers wait short of the junction if the escort loses control of it.'),
  photo('axle', 'detail', 'Kestrel on the verge',
    'A light cavalry truck pulls off the road beside the convoy. Its three seats can carry a scout patrol ahead to check the next bend.'),

  photo('siversk', 'wide', 'Armor on the steel span',
    'A wheeled carrier leads a tank onto the bridge. The houses beyond the north ramp overlook the last stretch of open road.'),
  photo('siversk', 'action', 'Through the smoke',
    'Riflemen follow the steelwork along the edge of the bridge as smoke drifts across the deck.'),
  photo('siversk', 'detail', 'Eyes above the hedgerow',
    'A command team follows the highway with its drone overhead. Keep nearby infantry within 55 m to recover morale faster.'),

  photo('laurelgate', 'wide', 'West Prong Gristmill',
    'The red mill marks a footbridge through the autumn woods. Infantry can cross here while armor takes the road or the boulder ford.'),
  photo('laurelgate', 'action', 'Gun pit above the road',
    'A Severian anti-tank gun fires from its emplacement east of the stone bridge. The road offers a long sightline toward the gate.'),
  photo('laurelgate', 'detail', 'The park entrance',
    'A tank approaches the timber arch between the ranger station and the barricades. The stone bridge lies just beyond the checkpoint.')
];
