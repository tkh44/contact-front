// Task markers refer to the simulation's victory locations in mapData.js.
// These are suggested opening moves. Any combination of objectives can score.
const operation = 'The Last Span';
const time = '06:20';

const orders = {
  orelia: {
    operation,
    side: 'Republic of Orelia',
    callsign: 'Kestrel',
    time,
    sector: 'Siversk · South bank',
    heading: 'Hold the south bank',
    situation: 'Our patrol heard tank tracks on the north road at first light. A broken axle has stalled our fuel convoy two kilometers south of the river. If Severian armor crosses, the brigade runs dry.',
    intent: 'Keep the road open. A lead in objective points drains enemy tickets and wins at 15 minutes.',
    tasks: [
      { label: 'Grain silo', detail: 'Post the Spear-2 team here to cover the bridge.', vl: 3 },
      { label: 'Western ford', detail: 'Send infantry to block the gap beneath the ruined trestle.', vl: 5 },
      { label: 'Steel span', detail: 'Smoke the north ramp. Move onto the deck and hold.', vl: 0 }
    ],
    intel: 'Severian BMP-9s can cross the ford. Your wheeled carriers and tanks need the bridge.'
  },
  severia: {
    operation,
    side: 'Severian Federation',
    callsign: 'Rook',
    time,
    sector: 'Siversk · North bank',
    heading: 'Force the crossing',
    situation: 'Our scouts spotted Orelian fuel trucks bumper to bumper on the south road. The rail trestle came down overnight. Only the steel span can carry our tanks across the Siversk.',
    intent: 'Cut the supply road. A lead in objective points drains enemy tickets and wins at 15 minutes.',
    tasks: [
      { label: 'Town square flats', detail: 'Garrison the west block to guard your right flank.', vl: 2 },
      { label: 'North bridgehead', detail: 'Secure the junction. Keep infantry within 45 m of armor.', vl: 1 },
      { label: 'Steel span', detail: 'Blind the silo with smoke, then take the deck.', vl: 0 }
    ],
    intel: 'Spear-2 missiles hit tank roofs. Send the amphibious BMP-9 through the western ford to flank them.'
  }
};

export function missionFor(faction) {
  return orders[faction];
}

// Dispatches are narrative consequences of the result. The convoy is off-map.
export function dispatchFor(winner) {
  if (winner === 'orelia') return 'Orelia has kept the south road open. The first fuel trucks are moving again.';
  if (winner === 'severia') return 'Severian patrols have cut the south road. The fuel convoy has turned back and the brigade is running on reserves.';
  return 'The crossing is still disputed. The convoy is waiting under cover until another route opens.';
}
