import { isAxle, isOrchard, isLaurelGate, mapId, mapName } from './scenario.js';
import { multiplayerEnabled } from './features.js';
import { missionFor, orchardSites, axleSites, laurelGateSites } from './mission.js';
import { INITIAL_VLS, RIVER_POLYLINE, ROAD_SEGMENTS, RIDGE_TRAILS, CROSSINGS, INITIAL_FORESTS } from './mapData.js';

// The reconnaissance illustration is a perspective reference. These anchors
// are in the artwork's 1600 x 900 space, not the simulation's metre grid.
const sites = isLaurelGate ? laurelGateSites : isAxle ? axleSites : isOrchard ? orchardSites : [
  ['Steel span',800,466, 'The quickest armored crossing. Smoke breaks sightlines along the highway.'],
  ['North bridgehead',800,281, 'The road junction controls the northern end of the bridge. Cover it from the flats.'],
  ['Town square flats',543,191, 'Garrison the apartments for protection and a clear view of the northern approach.'],
  ['Grain silo',1072,632, 'A high position above the supply road. Station an anti-tank team here to watch the bridge.'],
  ['Pine ridge',1344,241, 'Watch the eastern pontoon from this ridge. Tanks and wheeled carriers can cross here.'],
  ['Western ford',184,447, 'A shallow route under the broken trestle. Infantry and amphibious vehicles can cross.'],
  ['Birch Lane',517,646, 'The farm guards the western supply road. Hold the farmhouse or turn south from the ford to take it.']
];
const lanes = isLaurelGate ? {
  orelia: [
    'M176 508 Q336 534 456 532',
    'M168 418 Q210 172 480 128 Q670 116 822 172',
    'M184 462 L778 458 M864 458 L1258 468 Q1344 458 1378 438',
    'M206 664 Q574 758 876 716 Q960 676 988 634',
    ''
  ],
  severia: [
    '',
    'M1382 408 Q1258 292 1178 246 Q1022 204 896 184',
    'M1370 438 Q1124 468 864 458',
    'M1382 462 Q1222 558 1036 592',
    'M866 485 Q1158 536 1374 448'
  ]
} : isAxle ? {
  orelia:['M798 829Q810 687 798 505','M764 432Q632 358 432 259Q353 218 346 137L304 126','M836 430L1006 355Q1090 276 1196 247Q1288 226 1319 154']
} : isOrchard ? {
  orelia: ['M800 861V498','M567 834V650','M843 834L1146 741L1052 339'],
  severia: ['M800 39V402','M757 66L454 159L548 561','M1033 66V250']
} : {
  orelia:['M816 888 Q786 742 800 516', '', '', 'M913 889 Q941 780 1044 676', '', 'M389 872 Q310 694 235 618 Q177 570 184 494'],
  severia:['M798 309 L800 417', 'M818 5 Q820 112 800 226', 'M609 5 Q545 78 543 143','','','']
};
const paths = {
  book:'M3 4Q7 3 12 6Q17 3 21 4V20Q17 19 12 21Q7 19 3 20ZM12 6V21',
  replay:'M4 11a8 8 0 1 1 2 7M4 5v6h6 M11 9l5 3-5 3Z',
  players:'M9 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 5a3.5 3.5 0 0 1 0 7M18 14q4 1 4 7',
  arrow:'M3 12h17m-7-7 7 7-7 7',
  guide:'M12 2 2 7l10 5 10-5ZM6 10v6q6 5 12 0v-6M22 7v9',
  sliders:'M2 6h6m4 0h10M2 18h11m4 0h5M8 3h4v6H8ZM13 15h4v6h-4Z',
  view:'M2 9V3h6M16 3h6v6M22 15v6h-6M8 21H2v-6M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  intel:'M4 18h16M6 18v-8a6 6 0 0 1 12 0v8M12 1v3M12 8v4m0 2v1M2 21h20',
  clock:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 6v6l4 2',
  load:'M4 12h4l3 4h2l3-4h4M3 13l3-9h12l3 9v7H3Z',
  place:'M12 2v4m0 12v4M2 12h4m12 0h4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8'
};
function icon(key) {
  return `<svg class="brief-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
}

export function factionBadge(side) {
  // Distinct heraldry keeps the two banks recognizable without relying on colour.
  const shape = side === 'orelia'
    ? '<path d="M6 9h5l7 6 7-6h5L18 24ZM8 15l10 12 10-12-3 9-7 6-7-6Z"/><path d="m18 5 3 4-3 3-3-3Z"/>'
    : '<path d="m18 5 3.3 7.7 8.3.8-6.2 5.6 1.9 8.2-7.3-4.5-7.3 4.5 1.9-8.2-6.2-5.6 8.3-.8Z"/>';
  return `<svg class="branch-mark" viewBox="0 0 36 39" fill="currentColor" aria-hidden="true">
    <path d="M2 2h32v17q0 10-16 18Q2 29 2 19Z" stroke="currentColor" stroke-width="1.6" fill="none"/>${shape}</svg>`;
}

function laurelGateTopoSvg() {
  const sx = x => ((x + 480) / 960 * 1600).toFixed(1);
  const sy = z => ((z + 320) / 640 * 900).toFixed(1);
  const riverPath = (RIVER_POLYLINE || []).map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)} ${sy(p.z)}`).join(' ');
  const forestDots = (INITIAL_FORESTS || []).map(f =>
    `<circle cx="${sx(f.x)}" cy="${sy(f.z)}" r="${(f.radius / 960 * 1600).toFixed(1)}" fill="${f.foliage === 'maple' ? '#7a4b26' : '#1f3628'}" fill-opacity="${f.foliage === 'maple' ? '.42' : '.52'}"/>`
  ).join('');
  const roadLines = (ROAD_SEGMENTS || []).map(r =>
    `<line x1="${sx(r.x1)}" y1="${sy(r.z1)}" x2="${sx(r.x2)}" y2="${sy(r.z2)}" stroke="${r.kind === 'cobblestone' ? '#6d6b62' : '#4a4f55'}" stroke-width="${(r.halfWidth * 2.2).toFixed(1)}" stroke-linecap="round"/>`
  ).join('');
  const crossingMarks = (CROSSINGS || []).map(c => {
    const cx = Number(sx(c.x)), cy = Number(sy(c.z));
    const len = c.length / 960 * 1600;
    const wid = Math.max(8, c.width / 640 * 900);
    const deg = (c.yawDeg || 0).toFixed(1);
    const fill = c.kind === 'bridge' ? '#a69d8b' : c.footOnly ? '#7c8b96' : '#7b8a84';
    return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${deg})"><rect x="${(-len / 2).toFixed(1)}" y="${(-wid / 2).toFixed(1)}" width="${len.toFixed(1)}" height="${wid.toFixed(1)}" fill="${fill}" stroke="#1c2226" stroke-width="2"/></g>`;
  }).join('');
  return `<svg class="laurel-topo" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="lg-dawn" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#222d2a"/>
        <stop offset="52%" stop-color="#2e3932"/>
        <stop offset="100%" stop-color="#3c3a2f"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#lg-dawn)"/>
    <path d="M0 0 H1600 V88 Q1120 112 780 96 Q420 104 0 84 Z" fill="#46515a" opacity=".68"/>
    <path d="M0 900 H1600 V804 Q1180 792 780 812 Q360 806 0 794 Z" fill="#46515a" opacity=".62"/>
    <ellipse cx="620" cy="184" rx="440" ry="74" fill="#59646d" opacity=".46"/>
    <ellipse cx="858" cy="176" rx="145" ry="44" fill="#707b84" opacity=".42"/>
    <ellipse cx="997" cy="596" rx="118" ry="76" fill="#5b666e" opacity=".44"/>
    <rect x="1338" y="370" width="150" height="96" rx="14" fill="#6b685d" opacity=".52"/>
    ${forestDots}
    <path d="M460 754 Q780 752 1025 744 Q1170 695 1358 560" fill="none" stroke="#856e4d" stroke-width="5" stroke-dasharray="10 8" opacity=".78"/>
    <path d="${RIDGE_TRAILS.filter(r => r.kind === 'trail').map(r => `M${sx(r.x1)} ${sy(r.z1)} L${sx(r.x2)} ${sy(r.z2)}`).join(' ')}" fill="none" stroke="#c3ac7e" stroke-width="4" stroke-dasharray="10 8"/>
    <path d="${RIDGE_TRAILS.filter(r => r.kind === 'mud_road').map(r => `M${sx(r.x1)} ${sy(r.z1)} L${sx(r.x2)} ${sy(r.z2)}`).join(' ')}" fill="none" stroke="#c3ac7e" stroke-width="12" stroke-linecap="round"/>
    ${roadLines}
    <path d="${riverPath}" fill="none" stroke="#2c4d5b" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${riverPath}" fill="none" stroke="#6d99aa" stroke-width="10" stroke-dasharray="22 18" stroke-linecap="round" opacity=".55"/>
    ${crossingMarks}
  </svg>`;
}

const number = n => isAxle ? ['01','W','E'][n] : String(n+1).padStart(2, '0');
export function boardMarkup(side, saveLabel, locations = null) {
  const reviewing = locations !== null;
  const status = index => {
    if (!reviewing || isAxle) return '';
    const site = locations[index];
    const control = site.owner === side ? 'Held' : site.owner ? 'Enemy' : 'Neutral';
    return `<small class="site-status" data-control="${control}">${site.contested ? 'Contested' : control}</small>`;
  };
  const hosted = typeof document !== 'undefined' && document.querySelector('base[href="/"]');
  const exploreHref = `${hosted ? '/play/' : ''}?map=${mapId}&amp;explore=1`;
  const brief = missionFor(side);
  const held = reviewing ? brief.tasks.filter(t => locations[t.vl].owner === side).length : 0;
  const points = brief.tasks.reduce((sum,t)=>sum + INITIAL_VLS[t.vl].points, 0);
  return `
    <section class="brief-board" data-map="${mapId}" data-faction="${side}" aria-label="Mission briefing">
      <header class="brief-head">
        <img src="./src/game/wordmark.svg" width="112" height="45" alt="Contact Front">
        ${!reviewing && hosted
          ? '<a class="brief-studio" href="/studio/">Studio ↗</a>' : ''}
        ${reviewing ? '<div class="brief-operation">Mission brief</div>' : `<nav class="missions" aria-label="Choose mission">
          <a href="?map=orchard" ${isOrchard ? 'aria-current="page"' : ''}>First Light <small>Intro</small></a>
          <a href="?map=axle" ${isAxle ? 'aria-current="page"' : ''}>Broken Axle <small>Escort</small></a>
          <a href="?map=siversk" ${!isOrchard && !isAxle && !isLaurelGate ? 'aria-current="page"' : ''}>The Last Span <small>Standard</small></a>
          <a href="?map=laurelgate" ${isLaurelGate ? 'aria-current="page"' : ''}>Laurel Gate <small>Breakthrough</small></a>
        </nav>`}
        <nav aria-label="Game modes">
          ${reviewing ? '<button data-return>Back to menu</button>' : `
            <button id="open-campaign">Campaign</button>
            <a class="mobile-explore" href="${exploreHref}">Explore ↗</a>
            ${saveLabel ? `<button id="continue-battle" title="Load local solo save">${icon('load')}Load save <small>${saveLabel}</small></button>` : ''}
            ${multiplayerEnabled && !isAxle && !isOrchard && !isLaurelGate ? `<button data-choice="mp">${icon('players')}Multiplayer</button>` : ''}
            <button data-choice="replay">${icon('replay')}Replays</button>
            <button data-jump-tab="overview">${icon('book')}Field manual</button>`}
        </nav>
      </header>
      <div class="brief-map" aria-label="${mapName} reconnaissance map">
        <div class="brief-photo">
          <div class="recon-print">${isLaurelGate ? laurelGateTopoSvg() : ''}</div>
          <svg class="recon-ink" viewBox="0 0 1600 900" preserveAspectRatio="none" fill="none" aria-hidden="true">
            <defs>
              <pattern id="survey-grid" width="100" height="100" patternUnits="userSpaceOnUse">
                <path d="M0 100V0H100" stroke="#f6f5dd" stroke-opacity=".16"/>
                <path d="M0 6V0H6M94 0h6v6M100 94v6h-6M0 94v6h6" stroke="#ebe8ce" stroke-opacity=".5"/>
              </pattern>
              <marker id="direction" orient="auto" markerWidth="24" markerHeight="24" refX="8" refY="5" viewBox="0 0 10 10" markerUnits="userSpaceOnUse"><path d="M0 0 10 5 0 10 2.5 5Z" fill="currentColor"/></marker>
            </defs>
            <rect width="1600" height="900" fill="url(#survey-grid)"/>
            ${lanes[side].map((path,i)=>path ? `<path d="${path}" data-lane="${i}" stroke="currentColor" stroke-width="4" stroke-dasharray="13 9" marker-end="url(#direction)"/>` : '').join('')}
            ${!isLaurelGate && !isOrchard && !isAxle ? `<g transform="translate(1330 461) rotate(-6)" fill="#f5edce">
              <path d="M0 -53V58" stroke="#141d1c" stroke-width="17"/>
              <path d="M0 -53V58" stroke="#e1cb9b" stroke-width="13" stroke-dasharray="8 2"/>
              <path d="M0 -53Q-4 -100 13 -156M0 58Q-2 141 -129 182" stroke="#ead09c" stroke-width="2" stroke-dasharray="5 5" fill="none"/>
              <text x="17" y="-11" font-family="monospace" font-weight="bold" font-size="14" letter-spacing="1.5" stroke="#141d1c" stroke-width="4" paint-order="stroke">PONTOON</text>
            </g>` : ''}
            <g fill="none" stroke="#f5edce" stroke-width="1.5" opacity=".6">
              <path d="M16 58V16H61M1539 16H1584V58M16 842V884H61M1539 884H1584V842"/>
            </g>
          </svg>
          ${sites.map(([name,x,y],vl)=>{
            const index = brief.tasks.findIndex(t=>t.vl===vl);
            return `<button type="button" style="--x:${x/16}%;--y:${y/9}%" class="map-site ${index>=0?'assigned':''}" data-site="${vl}" aria-label="${isAxle ? name : name + ', ' + INITIAL_VLS[vl].points + ' points'}" aria-pressed="false">
              <i>${index>=0?number(index):''}</i><span>${name} ${isAxle ? '' : '<b>'+INITIAL_VLS[vl].points+'</b>'}</span></button>`;
          }).join('')}
          <div class="north-arrow" aria-hidden="true">N<svg viewBox="0 0 32 44"><path fill="currentColor" d="M16 2 30 42 16 31 2 42Z"/><path d="M16 8v22l10 8Z" fill="#263031"/></svg></div>
          ${isLaurelGate ? '<div class="river-label">West Prong River</div>' : isOrchard || isAxle ? '' : '<div class="river-label">Siversk River</div>'}
        </div>
        <div class="recon-tip" aria-live="polite">${icon('intel')}<div><b>Field intelligence</b><p>${brief.intel}</p></div></div>
        ${reviewing ? '' : `<a class="explore-link" href="${exploreHref}" title="Drag to pan · Scroll to zoom · Right-drag to rotate · Esc to return">Explore map <span aria-hidden="true">↗</span></a>
          <button class="recon-switch" type="button" aria-pressed="false">${icon('view')}<span>${isLaurelGate ? 'Gateway camera' : isAxle ? 'Fork camera' : isOrchard ? 'Mill camera' : 'Bridge camera'}</span></button>`}
      </div>
      <div class="brief-copy">
        <div class="brief-metadata"><span>${brief.sector}</span><span>${icon('clock')}${brief.time} local</span></div>
        <h1>${brief.operation}</h1>
        ${reviewing || isAxle ? '' : `<div class="choose-bank" role="group" aria-label="Choose a side">
          ${['orelia','severia'].map(f=>`<button type="button" data-side="${f}" aria-pressed="${f===side}" title="${missionFor(f).side}">${factionBadge(f)}<span>${f}<small>${f==='orelia'?(isLaurelGate?'West approach':isOrchard?'South road':'South bank'):(isLaurelGate?'Park garrison':isOrchard?'North road':'North bank')}</small></span></button>`).join('')}
        </div>`}
        <div class="brief-story"><h2>${brief.heading}</h2><p>${brief.situation}</p></div>
        <div class="task-heading"><span>${isAxle ? 'Route briefing' : 'Suggested objectives'}</span><span>${isAxle ? '8 min · 2 deliveries' : reviewing ? held + ' / ' + brief.tasks.length + ' held' : points + ' pts'}</span></div>
        <div class="brief-tasks">
          ${brief.tasks.map((t,i)=>`<button data-task="${t.vl}" type="button" aria-pressed="false">
            <span>${number(i)}</span><div><b>${t.label}${status(t.vl)}</b><p>${t.detail}</p></div>${isAxle ? '' : '<em>+'+INITIAL_VLS[t.vl].points+'</em>'}
          </button>`).join('')}
        </div>
        <p class="brief-intent">${brief.intent}</p>
        <div class="launch-orders">
          ${reviewing ? '<button class="launch" id="back-to-field">Return to battle</button>' : isAxle ? `
            <button class="launch" id="quick-battle">Start escort ${icon('arrow')}</button>
            <button type="button" class="place-launch" id="place-battle">${icon('place')}<span>Tactical Deployment</span></button>` : `
            <button class="launch" id="${isOrchard ? 'guided-battle' : 'quick-battle'}">${isOrchard ? 'Guided battle' : 'Deploy platoon'} ${icon('arrow')}</button>
            <button type="button" class="place-launch" id="place-battle">${icon('place')}<span>Tactical Deployment</span></button>
            <button id="custom-battle">${icon('sliders')}Plan deployment</button>
            ${isOrchard ? `<button id="quick-battle">${icon('arrow')}Deploy platoon</button>`
              : `<button id="guided-battle">${icon('guide')}Guided battle</button>`}`}
        </div>
      </div>
    </section>`;
}

export function connectBoard(root, side, onCameraChange) {
  const board = root.querySelector('.brief-board');
  const view = board.querySelector('.recon-switch');
  const brief = missionFor(side);
  const text = board.querySelector('.recon-tip p');
  const heading = board.querySelector('.recon-tip b');
  let active = null;
  // Crossing into the stacked layout hides the toggle. Restore the survey so
  // the map beneath the briefing stays visible and keyboard-accessible.
  const cameraLayout = isLaurelGate && view && typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => {
      if (!board.isConnected) cameraLayout.disconnect();
      else if (window.getComputedStyle(view).display === 'none') switchView(false);
    }) : null;
  function switchView(live) {
    if (!view) return;
    if (live) cameraLayout?.observe(board);
    else cameraLayout?.disconnect();
    onCameraChange?.(live);
    board.classList.toggle('bridge-feed', live);
    view.setAttribute('aria-pressed',String(live));
    view.querySelector('span').textContent = live ? 'Mission map' : isLaurelGate ? 'Gateway camera' : isAxle ? 'Fork camera' : isOrchard ? 'Mill camera' : 'Bridge camera';
    board.querySelector('.brief-photo').inert = live;
  }
  if (view) view.onclick = () => switchView(!board.classList.contains('bridge-feed'));
  // Keep the in-battle briefing on the survey. On narrow displays the board
  // stacks below the mission text, outside the live canvas.
  if (isLaurelGate && view) {
    switchView(window.getComputedStyle(board.querySelector('.brief-map')).position !== 'relative');
  }
  // Trace the selected approach once. Axle's intermediate checkpoints
  // share their depot's road. A click on an unassigned site may have no lane.
  const ink=board.querySelector('.recon-ink');
  function traceRoute(active) {
    ink.querySelector('.route-trace')?.remove();
    const id=isAxle && Number(active)>2 ? String(Number(active)-2) : active;
    const lanes=Array.from(ink.querySelectorAll('[data-lane]'));
    const selected=lanes.find(lane=>lane.dataset.lane===id);
    for (const lane of lanes) lane.classList.toggle('faint',!!selected && lane!==selected);
    if (!selected) return;
    const line=selected.cloneNode(false);
    line.removeAttribute('data-lane');
    line.removeAttribute('marker-end');
    line.setAttribute('class','route-trace');
    line.setAttribute('pathLength','100');
    ink.appendChild(line);
  }
  const defenseTips = isLaurelGate && side==='severia' ? [
    'The shops overlook the river crossing. Use smoke to pull back before the bridgehead is cut off.',
    'The Highline overlooks the gorge. Watch for a second push up the ridge while the road is under fire.',
    'The pillboxes cover the bridge. Watch both ends of the crossing when smoke hides the road.',
    'The damaged bunker still offers shelter. Watch for infantry coming up the ravine.',
    'Regroup at the lodge. Break enemy control of the Gate or the Citadel before they hold both for 45 seconds.'
  ] : null;
  const controls = board.querySelectorAll('[data-task],[data-site]');
  for (const control of controls) control.onclick = () => {
    switchView(false);
    const id = control.dataset.task ?? control.dataset.site;
    active = active === id ? null : id;
    for (const c of controls) c.setAttribute('aria-pressed', String(active === (c.dataset.task ?? c.dataset.site)));
    traceRoute(active);
    heading.textContent = active === null ? 'Field intelligence' : sites[active][0] + (isAxle ? '' : '  /  ' + INITIAL_VLS[active].points + ' pts');
    text.textContent = active === null ? brief.intel : defenseTips?.[active] ?? sites[active][3];
    if (control.hasAttribute('data-task') && window.getComputedStyle(board.querySelector('.brief-map')).position === 'relative') {
      board.querySelector('.brief-map').scrollIntoView({block:'nearest'});
    }
  };
}
