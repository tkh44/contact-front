import { isOrchard, isAxle, isLaurelGate } from './scenario.js';

function firstLight(faction) {
  const south = faction === 'orelia';
  const near = south ? 'Orchard' : 'Depot';
  const far = south ? 'Depot' : 'Orchard';
  return {
    operation: 'First Light',
    side: orders[faction].side,
    callsign: orders[faction].callsign,
    time: '05:35',
    sector: 'Orchard Vale',
    heading: south ? 'Clear the mill road' : 'Close the valley road',
    situation: south
      ? 'Our fuel trucks are waiting south of the valley. The drivers can see the windmill, but nobody has heard from the checkpoint. Get a patrol to the mill before the convoy sets out for Siversk.'
      : 'Orelian trucks are lining up beyond the orchards. If they reach the bridge, their tanks will have fuel for another day. Take the mill road before the convoy arrives.',
    intent: 'Hold two flags to drain enemy tickets. The side with more points at eight minutes wins.',
    tasks: [
      { vl: south ? 1 : 2, label: near, detail: 'Send scouts up the lane to claim your nearest flag.' },
      { vl: 0, label: 'Junction', detail: 'Hold the Junction from the houses and trenches overlooking the road.' },
      { vl: south ? 2 : 1, label: far + ' · Optional', detail: 'If the center stalls, circle behind the trees.' }
    ],
    intel: 'Six teams. Aim Mortar smoke or Mortar HE from the command bar. Rifles and scouts carry AT rounds. Use X against isolated armor. Start paused.'
  };
}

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
      { label: 'Western ford', detail: 'Cover Birch Lane Farm. Send scouts to the ford.', vl: 5 },
      { label: 'Steel span', detail: 'Smoke the north ramp. Move onto the deck and hold.', vl: 0 }
    ],
    intel: 'Infantry and BMP-9s can ford the river. Armor can cross the steel span or the pontoon below Pine Ridge.'
  },
  severia: {
    operation,
    side: 'Severian Federation',
    callsign: 'Rook',
    time,
    sector: 'Siversk · North bank',
    heading: 'Force the crossing',
    situation: 'Our scouts spotted Orelian fuel trucks bumper to bumper on the south road. The rail trestle came down overnight. Engineers floated a second crossing below Pine Ridge. Take the steel span before the enemy spots it.',
    intent: 'Cut the supply road. A lead in objective points drains enemy tickets and wins at 15 minutes.',
    tasks: [
      { label: 'Town square flats', detail: 'Guard the square. The ford leads to Birch Lane Farm.', vl: 2 },
      { label: 'North bridgehead', detail: 'Secure the junction. Keep infantry within 45 m of armor.', vl: 1 },
      { label: 'Steel span', detail: 'Blind the silo with smoke, then take the deck.', vl: 0 }
    ],
    intel: 'The western ford takes infantry and BMP-9s. The eastern pontoon carries tanks but is exposed to fire from the silo.'
  }
};

export const axleSites = [
  ['The Fork',800,463,'Hold the church or nearby houses for a report on the main ambush. Leave a lookout here for warning of a counterattack.'],
  ['West Depot',262,124,'The west road bends past the mill. Check the freight office above the pump. Rifle teams can hold the yard from the surrounding houses.'],
  ['East Silos',1350,124,'The gate office hides the north road from the yard. Cover its far side with armor or screen the approach with smoke.'],
  ['Mill Bend',490,297,'Secure the trench and orchard lodge. The crossroad behind the mill gives the enemy a short route from the east.'],
  ['Cottage',1116,305,'Take the houses by the bend. Watch the track coming in from the west for enemy vehicles.']
];

const escort = {
  operation:'Broken Axle', side:'Republic of Orelia', callsign:'Kestrel',
  sector:'Saint Anne · Orelia', time:'05:58',
  heading:'Get the fuel through',
  situation:'Siversk needs two loads by 06:06. Enemy patrols can switch roads behind the village. Draw them to one bend and the other gets thinner. An IFV guards the north road.',
  tasks:[
    {vl:0,label:'Take the Fork',detail:'Hold the church for reports. Trucks wait here until you clear a bend.'},
    {vl:1,label:'Mill Bend → West Depot',detail:'Follow the west road. Take the freight office overlooking the pump.'},
    {vl:2,label:'Cottage → East Silos',detail:'Clear the houses, then cover the north side of the gate office.'}
  ],
  intent:'Unload two of three trucks. Each secure depot handles one load every 18 seconds.',
  intel:'Select escorts and right-click a flag to hold it from cover. Send trucks with West or East. Switch roads until they leave the Fork.'
};

export const laurelGateSites = [
  ['Riverfront Bridgehead', 492, 532, 'Use the inn and shops to cover the river road. A footbridge south of the inn leads to the old farm and Mynatt Ravine.'],
  ['Highline Overlook', 858, 180, '+22 m north ridge terrace reached via the concealed reverse-slope Bypass. Grants over-canopy LOS onto Laurel Gate rear and Y-Merge Bridge.'],
  ['Laurel Gate Arch', 820, 458, 'The 140 m US-441 gorge throat: Stone Gateway Arch, CCC Double-Arch Bridge, pillboxes B1-B2, and a dug-in 100mm AT gun. Smoke before breaching.'],
  ['East Shoulder Bastion', 997, 596, 'An air strike cracked B3. The crew still covers the western road. Follow Mynatt Ravine south of the hill and screen the side ports before climbing.'],
  ['Sugarlands Citadel', 1413, 430, 'Elevated +9.5 m flagstone Visitor Lodge HQ plaza overlooking Y-Merge. Hold Laurel Gate + Citadel for 45 seconds to achieve Breakthrough.']
];

const laurelGateMission = {
  orelia: {
    operation: 'Laurel Gate',
    side: 'Republic of Orelia',
    callsign: 'Kestrel',
    time: '06:42',
    sector: 'Smokies · West approach',
    heading: 'Open the mountain road',
    situation: 'Our relief column is trapped west of town. Severia commands the bridge from Sugarlands Lodge. Open the pass before their reserve arrives.',
    intent: 'Hold gate and lodge for 45s, or four flags for 90s.',
    tasks: [
      { vl: 0, label: 'Riverfront Bridgehead', detail: 'Take the riverfront buildings and watch the road.' },
      { vl: 1, label: 'Highline Overlook', detail: 'Take the ridge or flank through Mynatt Ravine.' },
      { vl: 2, label: 'Laurel Gate → Citadel', detail: 'Smoke the guns. Clear the way for armor.' }
    ],
    intel: 'B3 on East Shoulder has 40% integrity after the strike. Flank it through Mynatt Ravine or use the Highline to bypass it. Hold the Gate and Lodge together to win.'
  },
  severia: {
    operation: 'Laurel Gate',
    side: 'Severian Federation',
    callsign: 'Rook',
    time: '06:42',
    sector: 'Smokies · Sugarlands',
    heading: 'Hold the Park Gateway',
    situation: 'Orelian armor has reached town. Your column is still crossing the pass behind Sugarlands Lodge. Delay them at the river, then fall back to the gate.',
    intent: 'Hold for 15 minutes or exhaust Orelia’s tickets.',
    tasks: [
      { vl: 2, label: 'Laurel Gate Arch', detail: 'Cover the bridge from both pillboxes.' },
      { vl: 1, label: 'Highline Overlook', detail: 'Watch the ridge road for armored scouts.' },
      { vl: 4, label: 'Sugarlands Citadel', detail: 'Use smoke to regroup at the lodge.' }
    ],
    intel: 'The strike left B3 at 40% integrity. Cover the south slope from the trenches and watch the new gravel descent below the Highline.'
  }
};

export function missionFor(faction) {
  if (isLaurelGate) return laurelGateMission[faction] || laurelGateMission.orelia;
  if (isAxle) return escort;
  return isOrchard ? firstLight(faction) : orders[faction];
}

// Dispatches describe the consequence of each mission.
export function dispatchFor(winner) {
  if (isLaurelGate) return winner === 'orelia'
    ? 'Laurel Gate has been breached. Orelian spearheads hold Sugarlands Citadel and the highway into the Smoky Mountain interior lies open.'
    : 'The granite gateway held. Burned-out armor clogs the US-441 approach while Severian bunkers still command the CCC stone bridge.';
  if (isAxle) return winner === 'orelia'
    ? 'Fuel is flowing again. The crews at Siversk can start their engines and move up to the bridge.'
    : 'The brigade is down to its reserve tanks. The next convoy will have to wait for darkness.';
  if (isOrchard) {
    if (winner === 'orelia') return 'The checkpoint has answered. Fuel trucks are passing the windmill on their way to the Siversk crossing.';
    if (winner === 'severia') return 'The mill road is closed. Orelian drivers have pulled their trucks under the fruit trees to wait for nightfall.';
    return 'The convoy is still waiting for word from the windmill.';
  }
  if (winner === 'orelia') return 'Orelia has kept the south road open. The first fuel trucks are moving again.';
  if (winner === 'severia') return 'Severian patrols have cut the south road. The fuel convoy has turned back and the brigade is running on reserves.';
  return 'The crossing is still disputed. The convoy is waiting under cover until another route opens.';
}

// Marker centers in the 1600 × 900 orthographic field capture.
export const orchardSites = [
  ['Junction',800,450,'The mill road is worth 20 points. The houses on either side put infantry in cover within the capture circle.'],
  ['Orchard',567,604,'Follow the west lane to the cottage. Hold here with scouts while your rifles move to the Junction.'],
  ['Depot',1033,296,'The dispatch office covers the east lane. Use the diagonal road to reinforce the Junction or circle behind the farm.']
];
