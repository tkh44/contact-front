const get = id => document.getElementById(id);
// Each pin opens the briefing for the landmark in the current field photograph.
const briefings = {
  orchard: {
    landmark: 'Windmill',
    summary: 'Lead six teams into Orchard Vale. Secure the farm and the Junction before the enemy can dig in.',
    objective: 'Hold two of the three flags. New to command? Choose Orelia and start Guided battle.',
    tip: 'Scout the orchard before crossing the road. Leave one team on the first flag and cover the advance to the Junction with mortar smoke.'
  },
  axle: {
    landmark: 'Saint Anne',
    summary: 'Escort three fuel trucks through an ambush at Saint Anne. Get two of them to safety in eight minutes.',
    objective: 'Deliver two of your three fuel trucks. Each yard takes 18 seconds to unload one truck.',
    tip: 'Take the Fork with infantry. Clear Mill Bend for the west route or Cottage for the east. You can reroute a truck until it leaves the Fork.'
  },
  siversk: {
    landmark: 'Steel bridge',
    summary: get('summary').textContent,
    objective: 'Take the river crossings. Holding more objective points drains enemy tickets and wins at timeout.',
    tip: 'The bridge is the shortest way to the center. If the deck is covered, send infantry through the western ford or take armor east across the pontoon.'
  },
  laurelgate: {
    landmark: 'Gate arch',
    summary: 'Take a mountain pass or hold it against a mechanized assault. Every bend in the road hides a firing lane.',
    objective: 'As Orelia, hold the Gate and Citadel together for 45 seconds or any four objectives for 90 seconds.',
    tip: 'Use Highline Overlook to spot the gun covering the arch. Screen its view with smoke, then move infantry through the gap.'
  }
};

const manual = document.querySelector('dialog');
const missions = [...document.querySelectorAll('[data-map]')];
const play = get('play');
const pin = get('pin');
// Resolve deep links before requesting a single full-size scene.
const landscape = new Image();
landscape.fetchPriority = 'high';
landscape.alt = '';
document.querySelector('.scene').append(landscape);

function preview(link) {
  const map = link.dataset.map;
  const { landmark, summary, objective, tip } = briefings[map];
  const name = link.querySelector('strong').textContent;
  for (const mission of missions) {
    if (mission === link) mission.setAttribute('aria-current', 'true');
    else mission.removeAttribute('aria-current');
  }
  document.querySelector('main').dataset.scene = map;
  landscape.src = './' + map + '.webp';
  pin.querySelector('span').textContent = landmark;
  pin.setAttribute('aria-label', 'Read briefing for ' + landmark);
  get('terrain').href = './terrain/?map=' + map;
  play.href = get('launch').href = '/?map=' + map;
  play.querySelector('span').textContent = get('launch').textContent = 'Play ' + name;
  get('mission-name').textContent = name;
  get('landmark').textContent = landmark;
  get('summary').textContent = summary;
  get('objective').textContent = objective;
  get('tip').textContent = tip;
}

// Without script, all four links go directly to their respective games.
function syncScene() {
  const hash = location.hash || '#siversk';
  preview(missions.find(link => link.hash === hash) || missions.find(link => link.dataset.map === 'siversk'));
}
for (const link of missions) link.href = '#' + link.dataset.map;
window.addEventListener('hashchange', syncScene);
syncScene();
for (const button of [pin, get('manual')]) {
  button.hidden = false;
  button.addEventListener('click', () => manual.showModal());
}
