import { mapId, mapName, isAxle } from './game/scenario.js';
import { axleSites, orchardSites, laurelGateSites } from './game/mission.js';
import { eastRoute, westRoute } from './game/axleData.js';
import { INITIAL_VLS, MAP_BOUNDS, SETUP_ZONES, getElevationAt } from './game/mapData.js';
import { MAPS } from './data.js';

const fields = {
  orchard: 'Orchard Vale',
  axle: 'Saint Anne',
  siversk: 'Siversk',
  laurelgate: 'Laurel Gate'
};

// The four relief plates cover the whole simulation grid, north up. Use live
// objective coordinates, never the perspective anchors in the briefing art.
const { minX, minZ, width, depth } = MAP_BOUNDS;
const sites = { orchard: orchardSites, axle: axleSites, laurelgate: laurelGateSites }[mapId];
const convoyRoles = ['Fork', 'Unload', 'Unload', 'West road', 'East road'];
const value = (flag, i) => isAxle ? convoyRoles[i] : flag.points + ' pts';
const deployment = Object.entries(SETUP_ZONES).map(([side, zone]) => {
  const color = side === 'orelia' ? '#ffce52' : '#fc7364';
  return `<rect x="${zone.minX}" y="${zone.minZ}" width="${zone.maxX-zone.minX}" height="${zone.maxZ-zone.minZ}"
    fill="${color}" fill-opacity=".25" stroke="${color}" stroke-width="3" stroke-dasharray="10 5"/>`;
}).join('');

const routes = {
  axle: [westRoute, eastRoute].map(path => path.map(p => p.x + ',' + p.z).join(' ')),
  orchard: ['-118,273 -118,82 0,0 118,-82 118,-273', '0,273 0,-273'],
  siversk: ['-280,250 -312,120 -312,-65 -85,-145','0,250 0,-78','310,-165 310,0 140,115'],
  laurelgate: ['-375,58 -185,58 12,6 118,104 368,-14', '-375,58 -250,-160 35,-192 368,-14']
};

function plateLayers() {
  return `
    <g data-overlay="deploy" hidden>${deployment}</g>
    <g data-overlay="routes" fill="none" stroke="#fff2b7" stroke-width="5" stroke-dasharray="11 6" hidden>
      ${routes[mapId].map(path => `<polyline points="${path}"/>`).join('')}
    </g>
    ${mapId === 'siversk' ? `
      <g data-overlay="sightlines" hidden stroke-width="2">
        <polygon points="-85,-145 -40,18 36,18" fill="#ac302a55" stroke="#af4633"/>
        <polygon points="140,115 -40,-12 36,-12" fill="#ffe98455" stroke="#ffd758"/>
      </g>` : ''}
  `;
}

export function initMapPlanner(rootEl, hostedSite) {
  // A new document loads the requested terrain. Keep query strings relative
  // for the standalone game, whose tabs live on the same HTML document.
  const url = (tab, id, extra = '') => hostedSite
    ? `/${tab}/?map=${id}${extra}`
    : `?map=${id}${extra}#${tab}`;
  const overlays = [
    ['vls', 'Objectives'], ['deploy', 'Deployment'],
    ['routes', isAxle ? 'Convoy routes' : 'Suggested approaches'], ['heights', 'Elevation']
  ];
  if (mapId === 'siversk') overlays.push(['sightlines', 'Bridge sightlines']);
  rootEl.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">Field manual</p>
        <h2>Tactical map</h2>
      </div>
      <nav class="map-fields" aria-label="Battlefields">
        ${Object.entries(fields).map(([id, place]) =>
          `<a href="${url('maps', id)}" ${id === mapId ? 'aria-current="page"' : ''}>${place}</a>`
        ).join('')}
      </nav>
    </div>
    <div class="map-workspace">
      <div class="map-stage-panel">
        <div class="map-canvas-wrap">
          <img src="./assets/previews/${mapId}-map.webp" width="1440" height="960"
            alt="Topographic map of ${mapName} showing roads, woodland, buildings and water">
          <svg viewBox="${minX} ${minZ} ${width} ${depth}" aria-hidden="true">${plateLayers()}</svg>
          <div data-overlay="vls">
            ${INITIAL_VLS.map(({ id, name, x, z }, i) => `
              <button type="button" class="vl-pin" data-vl="${id}" aria-label="Inspect ${name}"
                style="inset-inline-start:${100*(x-minX)/width}%; inset-block-start:${100*(z-minZ)/depth}%">
                ${i+1}<span class="${x > 280 ? 'west-label' : ''}" hidden>${Math.round(getElevationAt(x,z))} m</span>
              </button>`).join('')}
          </div>
        </div>
        <div class="map-caption">
          <span>North up &nbsp; / &nbsp; 80 m grid</span>
          <details>
            <summary>Map layers</summary>
            <div class="layer-toggles">
              ${overlays.map(([key, title]) => `<button type="button" class="chip" data-layer="${key}" aria-pressed="${key === 'vls'}">${title}</button>`).join('')}
            </div>
            <p class="muted">Gold marks Orelia’s deployment and red marks Severia’s. Routes show the general direction of travel.</p>
          </details>
        </div>
      </div>
      <aside class="map-inspector" aria-label="Objectives">
        <div class="map-intel" aria-live="polite"></div>
        <div class="vl-list">
          ${INITIAL_VLS.map((flag, i) => `
            <button type="button" class="vl-row" data-vl="${flag.id}">
              <span class="vl-row-badge">${i+1}</span>
              <span class="vl-row-name">${flag.name}</span>
              <span class="vl-row-pts">${value(flag,i)}</span>
            </button>`).join('')}
        </div>
        <div class="hero-actions">
          <a class="btn btn-primary" href="${url('play',mapId)}">Mission briefing</a>
          <a class="btn" data-explore>Explore in 3D</a>
        </div>
      </aside>
    </div>`;

  const controls = rootEl.querySelectorAll('[data-vl]');
  function select(index) {
    const flag = INITIAL_VLS[index];
    const note = sites ? sites[index][3] : MAPS[0].vls[index].notes;
    controls.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.vl === flag.id)));
    rootEl.querySelector('.map-intel').innerHTML = `
      <p class="eyebrow">${mapName} &nbsp; / &nbsp; ${index+1} of ${INITIAL_VLS.length}</p>
      <h3>${flag.name}</h3>
      <p class="muted">${note}</p>`;
    const explore = rootEl.querySelector('[data-explore]');
    explore.href = url('play',mapId,`&explore=1&x=${flag.x}&z=${flag.z}&height=145`);
    explore.setAttribute('aria-label', `Explore ${flag.name} in 3D`);
  }

  controls.forEach(button => button.addEventListener('click', () => {
    select(INITIAL_VLS.findIndex(flag => flag.id === button.dataset.vl));
  }));
  rootEl.querySelectorAll('[data-layer]').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.layer;
    const show = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(show));
    if (key === 'heights') {
      rootEl.querySelectorAll('.vl-pin span').forEach(label => label.hidden = !show);
      const pins = rootEl.querySelector('[data-layer="vls"]');
      if (show && pins.getAttribute('aria-pressed') !== 'true') pins.click();
    } else {
      rootEl.querySelector(`[data-overlay="${key}"]`).toggleAttribute('hidden', !show);
    }
  }));
  select(0);
}
