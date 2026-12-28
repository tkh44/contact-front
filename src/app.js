import { isAxle, isOrchard, isLaurelGate, mapName } from './game/scenario.js';
import { UNIT_CATALOG, PRESET_LOADOUTS, FORCE_BUDGET as BUDGET_CAP } from './game/simCore.js';
import { GAME_CONCEPT, FACTIONS } from './data.js';
import { STUDIO_ASSETS, INFANTRY_POSES, CAMERA_PRESETS, Studio3D } from './studio3d.js';
import { TERRAIN_MATERIALS, renderMaterialCanvas } from './textures.js';
import { initMapPlanner } from './mapPlanner.js';
import { runHeadlessBatch } from './headlessSim.js';
import { initAudioShowcase } from './audioShowcase.js';

if (isLaurelGate) {
  document.title = 'CONTACT FRONT: LAUREL GATE';
  document.querySelector('.dashboard-footer span').textContent = 'Contact Front · Laurel Gate';
  document.querySelector('.dashboard-footer span:last-child').textContent = 'Sugarlands';
} else if (isAxle) {
  document.title = 'CONTACT FRONT: BROKEN AXLE';
  document.querySelector('.dashboard-footer span').textContent = 'Contact Front · Broken Axle';
  document.querySelector('.dashboard-footer span:last-child').textContent = 'Saint Anne';
} else if (isOrchard) {
  document.title = 'CONTACT FRONT: FIRST LIGHT';
  document.querySelector('.dashboard-footer span').textContent = 'Contact Front · First Light';
  document.querySelector('.dashboard-footer span:last-child').textContent = mapName;
}

const FIELD_VIEWS = isLaurelGate ? [{
  id:'laurelgate', src:'./assets/previews/laurel-gate.webp', tag:'Mission art', title:'Laurel Gate',
  notes:'Use the Highline trails to get above the roadblock. Cover the approach from the ridge, then send two teams with X to clear a defended house. They can take turns covering the advance.'
}] : isAxle ? [{
  id:'axle', src:'./assets/previews/broken-axle.webp', tag:'Mission art', title:'Saint Anne',
  notes:'P plans the opening. Take the Fork, then Mill Bend or Cottage. Right-click the matching depot to secure it. Send two loads in eight minutes. Each pump takes 18 seconds per truck and stops under attack. Switch routes before the Fork.'
}] : isOrchard ? [
  {
    id: 'valley', src: './assets/previews/orchard-vale.jpg',
    tag: 'Map study', title: 'Orchard Vale',
    notes: 'Press 3 to select scouts, then Q and the nearest flag at the top of the screen. Press P and confirm Secure two to send the other four units to the Junction.'
  },
  {
    id: 'mill', src: './assets/previews/mill-road.jpg',
    tag: 'Gameplay', title: 'Mill road',
    notes: 'The windmill marks the Junction. Send infantry into Mill House or the Old Post Office for cover inside the capture circle. Keep your tank close enough to support them.'
  }
] : [
  {
    id: 'bridge', src: './assets/previews/field-bridge.jpg',
    tag: 'Gameplay · 01', title: 'Bridge approach',
    notes: 'The bridge is the fastest crossing. Use smoke to block the view from the far bank and keep armor behind the lead squad.'
  },
  {
    id: 'deployment', src: './assets/previews/field-deployment.jpg',
    tag: 'Gameplay · 02', title: 'Deployment',
    notes: 'Spread out before the first move. Send scouts toward the river and leave enough room for the tank to turn onto the road.'
  }
];

const CONCEPT_SHEETS = [
  ...FIELD_VIEWS,
  {
    id: 'hero-diorama', src: './assets/previews/hero-diorama.jpg',
    tag: 'Concept art', title: 'Fire on the span',
    notes: 'An early view of the steel bridge from the riverfront apartments.'
  },
  {
    id: 'infantry-turnaround', src: './assets/previews/infantry-turnaround.jpg',
    tag: 'Uniforms', title: 'Infantry silhouettes',
    notes: 'Look for amber bands on Orelian troops and red bands on the Severian Guard.'
  },
  {
    id: 'vehicles-orthographic', src: './assets/previews/vehicles-orthographic.jpg',
    tag: 'Armor', title: 'Volk, Viper and Korsar',
    notes: 'Compare the turret and track profiles of the O-72M tank, BMP-9 and wheeled BTR-V4.'
  },
  {
    id: 'buildings-sheet', src: './assets/previews/buildings-sheet.jpg',
    tag: 'Architecture', title: 'Town Square apartments',
    notes: 'The floor cutaway reveals rooms and stairwells. After a collapse, rubble still offers cover.'
  },
  {
    id: 'terrain-textures', src: './assets/previews/terrain-textures.jpg',
    tag: 'Terrain', title: 'Roads and riverbanks',
    notes: 'Asphalt gives way to rutted tracks, birch woods and rock along the river.'
  },
  {
    id: 'map01-tactical-overview', src: './assets/previews/map01-tactical-overview.jpg',
    tag: 'Map study', title: 'Siversk from above',
    notes: 'The road crosses in the center. Infantry can also reach the north bank at the ruined rail trestle to the west.'
  }
];

const BUILDING_STATES = [
  { id: 'intact', label: 'Intact Roof' },
  { id: 'cutaway2', label: '2nd Floor Cutaway' },
  { id: 'cutaway1', label: '1st Floor Cutaway' },
  { id: 'rubbled', label: 'Rubbled Ruins' }
];

function defaultForceIndices(faction) {
  return PRESET_LOADOUTS[faction].map(id => UNIT_CATALOG[faction].findIndex(unit => unit.id === id));
}

let activeTab = 'overview';
let studioInstance = null;
let audioShowcaseHandle = null;
let gameController = null;
let gameLoadingPromise = null;

// --- Lightbox Helpers ---
const lightboxEl = document.getElementById('lightbox');
const lightboxTitleEl = document.getElementById('lightbox-title');
const lightboxTagEl = document.getElementById('lightbox-tag');
const lightboxImgEl = document.getElementById('lightbox-img');
const lightboxCaptionEl = document.getElementById('lightbox-caption');
const lightboxCloseBtn = document.getElementById('lightbox-close');

function openLightbox({ src, title, tag, notes }) {
  lightboxTitleEl.textContent = title;
  lightboxTagEl.textContent = tag || 'CONCEPT SHEET';
  lightboxImgEl.src = src;
  lightboxImgEl.alt = title;
  lightboxCaptionEl.textContent = notes || '';
  if (typeof lightboxEl.showModal === 'function') {
    lightboxEl.showModal();
  } else {
    lightboxEl.setAttribute('open', '');
  }
}

lightboxCloseBtn.addEventListener('click', () => lightboxEl.close());
lightboxEl.addEventListener('click', (e) => {
  if (e.target === lightboxEl) lightboxEl.close();
});

// --- Tab Navigation ---
const tabButtons = Array.from(document.querySelectorAll('.nav-tab[data-tab]'));
const tabPanels = Array.from(document.querySelectorAll('.tab-panel[data-panel]'));
const topbarEl = document.querySelector('.topbar');
// The offline game has no Studio directory or website homepage.
const hostedSite = !!document.querySelector('base[href="/"]');
if (hostedSite) {
  const studio = document.createElement('a');
  studio.className = 'studio-link';
  studio.href = '/studio/';
  studio.textContent = 'Studio ↗';
  const home = document.createElement('a');
  home.href = '/';
  home.setAttribute('aria-label', 'Contact Front home');
  const brand = topbarEl.querySelector('.brand');
  home.append(brand.querySelector('img'));
  brand.append(home);
  brand.after(studio);
}

function syncTopbarHeightVar() {
  if (!topbarEl) return;
  const h = Math.ceil(topbarEl.getBoundingClientRect().height);
  if (h > 0) {
    document.documentElement.style.setProperty('--topbar-h', `${h}px`);
  }
}

if (topbarEl && typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => {
    syncTopbarHeightVar();
    if (activeTab === 'play' && gameController) {
      gameController.resize?.();
    }
  }).observe(topbarEl);
}
syncTopbarHeightVar();

function releaseStudio3D(replaceFailedCanvas = false) {
  if (!studioInstance && !replaceFailedCanvas) return;
  try {
    studioInstance?.setActive?.(false);
    studioInstance?.dispose?.();
  } catch {
    // ignore disposal errors on hidden/broken context
  }
  studioInstance = null;
  window.__studio3d = null;
  const oldCanvas = document.getElementById('studio-canvas');
  if (oldCanvas && oldCanvas.parentElement) {
    const freshCanvas = document.createElement('canvas');
    freshCanvas.id = 'studio-canvas';
    freshCanvas.setAttribute('aria-label', 'Interactive 3D asset and WebGL shader viewport');
    oldCanvas.replaceWith(freshCanvas);
  }
}

function switchTab(tabId, { updateHash = true } = {}) {
  const valid = tabPanels.some((p) => p.dataset.panel === tabId);
  if (!valid) return;
  activeTab = tabId;
  if (tabId !== 'studio3d') {
    releaseStudio3D();
  } else {
    studioInstance?.setActive(true);
  }
  if (tabId !== 'audio') {
    audioShowcaseHandle?.stop?.();
  }
  const init = tabInitializers.get(tabId);
  if (init) {
    init();
    tabInitializers.delete(tabId);
  }

  tabButtons.forEach((btn) => {
    const isCurrent = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-selected', String(isCurrent));
    btn.tabIndex = isCurrent ? 0 : -1;
  });

  tabPanels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== tabId;
  });

  document.body.classList.toggle('is-play-mode', tabId === 'play');
  syncTopbarHeightVar();

  if (updateHash && window.location.protocol !== 'file:' && window.location.hash !== `#${tabId}`) {
    // Fragment-only URLs resolve against <base href="/"> on the hosted site.
    const destination = new URL(window.location.href);
    destination.hash = tabId;
    history.pushState(null, '', destination.href);
  }

  if (gameController && tabId !== 'play') {
    gameController.setActive(false);
    gameController.getRenderer?.()?.releaseIdleResources?.();
  }

  window.scrollTo(0, 0);
  if (tabId === 'play') {
    ensureGameController();
  }

  if (tabId === 'studio3d') {
    const activateStudio = () => {
      if (activeTab !== 'studio3d') return;
      const frame = document.querySelector('#panel-studio3d .viewport-frame');
      if (!frame || frame.clientWidth < 10 || frame.clientHeight < 10) {
        requestAnimationFrame(activateStudio);
        return;
      }
      ensureStudio3D();
      if (studioInstance) {
        studioInstance.resize();
        requestAnimationFrame(() => studioInstance?.resize());
        setTimeout(() => studioInstance?.resize(), 120);
      }
    };
    activateStudio();
  }
}

async function ensureGameController() {
  const root = document.getElementById('panel-play');
  if (!root) return null;
  if (gameController) {
    gameController.setActive(true);
    return gameController;
  }
  if (!gameLoadingPromise) {
    root.innerHTML = `
      <div class="game-shell field-loading" role="status">
        <img src="./src/game/wordmark.svg" width="152" height="61" alt="Contact Front">
        <span>Preparing ${mapName}…</span>
      </div>
    `;
    gameLoadingPromise = import('./game/gameController.js')
      .then((mod) => {
        gameController = mod.initPlayableGame(root);
        window.__ironCrossingGame = gameController;
        if (activeTab === 'play') {
          gameController.setActive(true);
        } else {
          gameController.setActive(false);
        }
        return gameController;
      })
      .catch((err) => {
        console.error('[CONTACT FRONT Play Mode load error]', err);
        gameLoadingPromise = null;
        root.innerHTML = `
          <div class="game-shell" style="display: grid; place-items: center;">
            <div class="viewport-error-card">
              <span class="badge" style="border-color: var(--signal-danger); color: var(--signal-danger);">LOAD ERROR</span>
              <h3>Unable to Initialize Playable Battle</h3>
              <p class="muted" style="font-size: var(--text-sm);">${err?.message || err}</p>
              <button type="button" class="btn btn-primary" id="btn-reload-play">Retry Launch</button>
            </div>
          </div>
        `;
        root.querySelector('#btn-reload-play')?.addEventListener('click', () => ensureGameController());
        return null;
      });
  }
  return gameLoadingPromise;
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  btn.addEventListener('keydown', (e) => {
    const i = tabButtons.indexOf(btn);
    const n = tabButtons.length;
    const next = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    // Manual activation lets keyboard users skip the expensive 3D and simulation tabs.
    tabButtons[next].focus();
  });
});

document.addEventListener('click', (e) => {
  const jumpBtn = e.target.closest('[data-jump-tab]');
  if (jumpBtn) {
    switchTab(jumpBtn.dataset.jumpTab);
    if (activeTab !== 'play') document.getElementById(`tab-${activeTab}`)?.focus();
  }
});

// ============================================================================
// TAB 1: FIELD MANUAL
// ============================================================================
function initOverviewTab() {
  const root = document.getElementById('panel-overview');
  let selectedFactionId = 'orelia';
  const forces = {
    orelia: defaultForceIndices('orelia'),
    severia: defaultForceIndices('severia')
  };

  const moraleState = {
    cover: 45,
    incomingFire: 42,
    casualties: 1,
    officerNearby: true
  };

  root.innerHTML = `
    <section class="field-spread" aria-labelledby="guide-title">
      <div class="field-copy">
        <p class="eyebrow">Field manual &nbsp; / &nbsp; ${isOrchard || isAxle || isLaurelGate ? mapName : 'Siversk'}</p>
        <h1 id="guide-title">${isLaurelGate ? 'Break through<br>the gate' : isAxle ? 'Escort the<br>convoy' : isOrchard ? 'Take the<br>Junction' : 'Your first<br>crossing'}</h1>
        <p id="field-note" aria-live="polite">${FIELD_VIEWS[0].notes}</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" id="field-build">${isAxle ? 'Back to escort' : 'Build a platoon'}</button>
          <button type="button" class="btn" data-jump-tab="maps">Tactical map</button>
        </div>
      </div>
      <figure class="field-plate">
        <button type="button" class="gallery-thumb-btn" id="field-enlarge" aria-label="Enlarge gameplay view">
          <img id="field-image" src="${FIELD_VIEWS[0].src}" alt="${FIELD_VIEWS[0].title}" width="1600" height="900">
        </button>
        <figcaption aria-label="Gameplay views">
          ${FIELD_VIEWS.map((view, i) => `
            <button type="button" data-field-view="${i}" aria-pressed="${!i}">
              <span>0${i + 1}</span> ${view.title}
            </button>`).join('')}
        </figcaption>
      </figure>
    </section>

    <section class="field-keys" aria-label="Command reference">
      ${GAME_CONCEPT.pillars.map(p => `
        <article>
          <h2>${p.code}</h2>
          <p class="muted">${p.summary}</p>
          <dl>${p.specs.map(spec => {
            const [key, action] = spec.split(' · ');
            return `<div><dt><kbd>${key}</kbd></dt><dd>${action}</dd></div>`;
          }).join('')}</dl>
        </article>`).join('')}
    </section>

    <section id="faction-dossiers-section" tabindex="-1" aria-label="Force builder"></section>
    <section id="morale-widget" class="panel-card is-primary" aria-label="Morale exercise"></section>
  `;

  const factionSection = root.querySelector('#faction-dossiers-section');
  const moraleWidget = root.querySelector('#morale-widget');
  const fieldImage = root.querySelector('#field-image');
  const views = root.querySelectorAll('[data-field-view]');
  let activeView = FIELD_VIEWS[0];
  root.querySelector('#field-build').onclick = () => {
    if (isAxle) return switchTab('play');
    factionSection.focus({ preventScroll: true });
    factionSection.scrollIntoView({ block: 'start' });
  };
  root.querySelector('#field-enlarge').onclick = () => openLightbox(activeView);
  views.forEach(button => {
    button.onclick = () => {
      activeView = FIELD_VIEWS[Number(button.dataset.fieldView)];
      fieldImage.src = activeView.src;
      fieldImage.alt = activeView.title;
      root.querySelector('#field-note').textContent = activeView.notes;
      views.forEach(view => view.setAttribute('aria-pressed', String(view === button)));
    };
  });

  function renderFactionSection(focusTarget) {
    const previousScroll = factionSection.querySelector('.table-wrap')?.scrollLeft ?? 0;
    const faction = FACTIONS.find((f) => f.id === selectedFactionId) || FACTIONS[0];
    const badgeClass = faction.id === 'orelia' ? 'badge-orelia' : 'badge-severia';
    const catalog = UNIT_CATALOG[faction.id];
    const pickedIndices = forces[faction.id];
    const spent = pickedIndices.reduce((sum, idx) => sum + catalog[idx].cost, 0);
    const remaining = BUDGET_CAP - spent;
    const pctUsed = Math.min(100, Math.round((spent / BUDGET_CAP) * 100));

    // Group picked units by index for compact requisition chips
    const counts = new Map();
    pickedIndices.forEach((idx) => counts.set(idx, (counts.get(idx) || 0) + 1));

    factionSection.innerHTML = `
      <div class="section-header">
        <div>
          <p class="eyebrow">FORCE BUILDER · ${BUDGET_CAP} POINTS</p>
          <h2>Choose your platoon</h2>
        </div>
        <div class="chip-row" role="group" aria-label="Select faction dossier">
          ${FACTIONS.map(
            (f) => `
            <button
              type="button"
              class="chip ${f.id === selectedFactionId ? 'is-active' : ''}"
              data-select-faction="${f.id}" aria-pressed="${f.id === selectedFactionId}"
            >
              ${f.name} (${f.shortName})
            </button>`
          ).join('')}
        </div>
      </div>

      <p class="faction-brief"><span class="badge ${badgeClass}">${faction.shortName}</span> ${faction.doctrine}</p>

      <div class="panel-card" style="margin-block-start: var(--space-m);">
        <div class="card-meta">
          <div>

            <h3 aria-live="polite">Budget <span id="req-spent">${spent}</span> / ${BUDGET_CAP} pts
              <span class="muted" style="font-size: var(--text-sm); font-weight: 500;">(${remaining} pts remaining · ${pickedIndices.filter(i => catalog[i].category !== 'support').length} field units)</span>
            </h3>
          </div>
          <div class="chip-row">
            <button type="button" class="chip" data-force-action="preset">Balanced force</button>
            <button type="button" class="btn btn-primary" id="use-force" ${pickedIndices.some(i => catalog[i].category !== 'support') ? '' : 'disabled'}>Plan deployment</button>
            <button type="button" class="chip" data-force-action="clear">Clear</button>
          </div>
        </div>

        <div class="morale-meter-bar" role="progressbar" aria-valuenow="${spent}" aria-valuemin="0" aria-valuemax="${BUDGET_CAP}" aria-label="Requisition budget used">
          <div class="morale-meter-fill" style="inline-size: ${pctUsed}%; background: ${faction.accentVar};"></div>
        </div>

        <div class="chip-row" aria-label="Selected battlegroup units">
          ${
            counts.size === 0
              ? '<span class="muted" style="font-size: var(--text-sm);">Add units from the roster below.</span>'
              : Array.from(counts.entries())
                  .map(([unitIdx, qty]) => {
                    const u = catalog[unitIdx];
                    return `
                      <button
                        type="button"
                        class="chip is-active"
                        data-remove-unit="${unitIdx}" aria-label="Remove one ${u.shortName.replaceAll('"', '&quot;')}"
                        title="Remove one from this force"
                      >
                        ${qty} × ${u.shortName} · ${u.cost * qty} pt &nbsp; ×
                      </button>`;
                  })
                  .join('')
          }
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Unit &amp; Role</th>
                <th>Equipment</th>
                <th>Armor / Ammo</th>
                <th>Morale</th>
                <th>Cost</th>
                <th>Roster</th>
              </tr>
            </thead>
            <tbody>
              ${catalog
                .map((u, idx) => {
                  const canAfford = spent + u.cost <= BUDGET_CAP;
                  const qty = counts.get(idx) || 0;
                  return `
                  <tr>
                    <td>
                      <strong>${u.name}</strong><br />
                      <span class="muted" style="font-size: var(--text-xs);">${u.role}</span>
                    </td>
                    <td>
                      <div>${u.weapons}</div>

                    </td>
                    <td>
                      <div>${u.armor ? [u.armor.front, u.armor.side, u.armor.rear].join('/') + ' mm' : u.squadSize ? u.squadSize + ' troops' : 'Off-map'}</div>
                      <div class="muted" style="font-size: var(--text-xs);">${u.maxAmmo ? u.maxAmmo + ' rounds' : u.charges + ' missions'}</div>
                    </td>
                    <td class="num">${u.baseMorale ?? '—'}</td>
                    <td class="num"><strong>${u.cost} pt</strong></td>
                    <td class="num">
                      <button
                        type="button"
                        class="btn ${canAfford ? 'btn-primary' : ''}"
                        data-add-unit="${idx}" aria-label="Add ${u.shortName.replaceAll('"', '&quot;')}"
                        ${canAfford ? '' : 'disabled style="opacity: 0.45; cursor: not-allowed;"'}
                      >
                        + Add${qty > 0 ? ` (${qty})` : ''}
                      </button>
                    </td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    factionSection.querySelector('.table-wrap').scrollLeft = previousScroll;
    if (focusTarget) {
      const target = factionSection.querySelector(focusTarget);
      const fallback = factionSection.querySelector('[data-remove-unit], [data-add-unit]:enabled');
      (target && !target.disabled ? target : fallback)?.focus({ preventScroll: true });
    }
    factionSection.querySelector('#use-force').onclick = async () => {
      const ids = pickedIndices.map(i => catalog[i].id);
      switchTab('play');
      const game = await ensureGameController();
      game?.planForce(faction.id, ids);
    };

    factionSection.querySelectorAll('[data-select-faction]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedFactionId = btn.dataset.selectFaction;
        renderFactionSection(`[data-select-faction="${selectedFactionId}"]`);
      });
    });

    factionSection.querySelectorAll('[data-add-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.addUnit);
        const unit = catalog[idx];
        const currentSpent = forces[faction.id].reduce((s, i) => s + catalog[i].cost, 0);
        if (unit && currentSpent + unit.cost <= BUDGET_CAP) {
          forces[faction.id].push(idx);
          renderFactionSection(`[data-add-unit="${idx}"]`);
        }
      });
    });

    factionSection.querySelectorAll('[data-remove-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeUnit);
        const pos = forces[faction.id].lastIndexOf(idx);
        if (pos !== -1) {
          forces[faction.id].splice(pos, 1);
          renderFactionSection(`[data-remove-unit="${idx}"]`);
        }
      });
    });

    factionSection.querySelectorAll('[data-force-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.forceAction === 'clear') {
          forces[faction.id] = [];
        } else {
          forces[faction.id] = defaultForceIndices(faction.id);
        }
        renderFactionSection(`[data-force-action="${btn.dataset.forceAction}"]`);
      });
    });
  }

  function computeMoraleOutcome() {
    const coverProtection = moraleState.cover / 100; // 0..1
    const rawSuppression = moraleState.incomingFire * (1 - coverProtection * 0.65);
    const officerBonus = moraleState.officerNearby ? 16 : 0;
    const suppression = Math.max(0, Math.min(100, Math.round(rawSuppression - (moraleState.officerNearby ? 8 : 0))));
    const casualtyShock = moraleState.casualties * 11;
    const moraleScore = Math.max(
      0,
      Math.min(100, Math.round(86 - suppression * 0.62 - casualtyShock + officerBonus))
    );

    let mentalState = 'Stable';
    let signalColor = 'var(--signal-good)';
    let fireEff = '100%';
    let behavior = 'The squad is ready to move, assault or set an ambush.';

    if (moraleScore < 18) {
      mentalState = 'Routed';
      signalColor = 'var(--signal-danger)';
      fireEff = '0% (Fleeing)';
      behavior = 'Squad cohesion shattered. Ignores all player commands and sprints toward map exit.';
    } else if (moraleScore < 36) {
      mentalState = 'Panicked';
      signalColor = 'var(--signal-danger)';
      fireEff = '20% (Wild Fire)';
      behavior = 'Refuses advance orders, crawls away from incoming fire, requires officer rally or smoke cover.';
    } else if (moraleScore < 54) {
      mentalState = 'Pinned';
      signalColor = 'var(--signal-warn)';
      fireEff = '45% (Suppressed)';
      behavior = 'The squad stays in cover. Reduce incoming fire before ordering an advance.';
    } else if (moraleScore < 72) {
      mentalState = 'Cowering';
      signalColor = 'var(--signal-warn)';
      fireEff = '75% (Reduced)';
      behavior = 'Near misses slow the squad’s movement and rate of fire.';
    }

    return { moraleScore, suppression, mentalState, signalColor, fireEff, behavior };
  }

  function mountMoraleWidget() {
    moraleWidget.innerHTML = `
      <div class="card-meta">
        <div>
          <p class="eyebrow">Training exercise</p>
          <h3>Morale under fire</h3>
        </div>
        <span id="morale-state-badge" class="badge">STATE: STABLE</span>
      </div>

      <div class="sim-controls-grid">
        <div class="range-field">
          <label for="morale-cover">
            <span>Cover Protection</span>
            <strong id="morale-cover-val">${moraleState.cover}%</strong>
          </label>
          <input id="morale-cover" type="range" min="0" max="90" step="5" value="${moraleState.cover}" />
        </div>

        <div class="range-field">
          <label for="morale-fire">
            <span>Incoming Fire Intensity</span>
            <strong id="morale-fire-val">${moraleState.incomingFire}</strong>
          </label>
          <input id="morale-fire" type="range" min="0" max="100" step="2" value="${moraleState.incomingFire}" />
        </div>

        <div class="range-field">
          <label for="morale-casualties">
            <span>Squad Casualties</span>
            <strong id="morale-casualties-val">${moraleState.casualties} down</strong>
          </label>
          <input id="morale-casualties" type="range" min="0" max="6" step="1" value="${moraleState.casualties}" />
        </div>

        <div class="range-field">
          <label>
            <span>Command support</span>
            <strong id="morale-officer-val">Active</strong>
          </label>
          <button type="button" id="morale-officer-toggle" class="chip is-active">
            Officer nearby YES
          </button>
        </div>
      </div>

      <div id="morale-meter-bar" class="morale-meter-bar" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Squad Morale">
        <div id="morale-meter-fill" class="morale-meter-fill"></div>
      </div>

      <div class="sim-metrics-grid">
        <div class="metric-box">
          <span>MENTAL STATE</span>
          <strong id="morale-metric-state"></strong>
        </div>
        <div class="metric-box">
          <span>MORALE SCORE</span>
          <strong id="morale-metric-score"></strong>
        </div>
        <div class="metric-box">
          <span>SUPPRESSION LOAD</span>
          <strong id="morale-metric-supp"></strong>
        </div>
        <div class="metric-box">
          <span>FIRE EFFECTIVENESS</span>
          <strong id="morale-metric-eff"></strong>
        </div>
      </div>

      <p id="morale-behavior-note" class="muted" style="font-size: var(--text-sm);"></p>
    `;

    const badge = moraleWidget.querySelector('#morale-state-badge');
    const coverVal = moraleWidget.querySelector('#morale-cover-val');
    const fireVal = moraleWidget.querySelector('#morale-fire-val');
    const casVal = moraleWidget.querySelector('#morale-casualties-val');
    const offVal = moraleWidget.querySelector('#morale-officer-val');
    const offBtn = moraleWidget.querySelector('#morale-officer-toggle');
    const meterBar = moraleWidget.querySelector('#morale-meter-bar');
    const meterFill = moraleWidget.querySelector('#morale-meter-fill');
    const mState = moraleWidget.querySelector('#morale-metric-state');
    const mScore = moraleWidget.querySelector('#morale-metric-score');
    const mSupp = moraleWidget.querySelector('#morale-metric-supp');
    const mEff = moraleWidget.querySelector('#morale-metric-eff');
    const note = moraleWidget.querySelector('#morale-behavior-note');

    function updateMoraleReadout() {
      const res = computeMoraleOutcome();
      badge.textContent = `STATE: ${res.mentalState.toUpperCase()}`;
      badge.style.borderColor = res.signalColor;
      badge.style.color = res.signalColor;

      coverVal.textContent = `${moraleState.cover}%`;
      fireVal.textContent = `${moraleState.incomingFire}`;
      casVal.textContent = `${moraleState.casualties} down`;
      offVal.textContent = moraleState.officerNearby ? 'Active' : 'None';
      offBtn.classList.toggle('is-active', moraleState.officerNearby);
      offBtn.setAttribute('aria-pressed', String(moraleState.officerNearby));
      offBtn.textContent = `Officer nearby ${moraleState.officerNearby ? 'YES' : 'NO'}`;

      meterBar.setAttribute('aria-valuenow', String(res.moraleScore));
      meterFill.style.inlineSize = `${res.moraleScore}%`;
      meterFill.style.background = res.signalColor;

      mState.textContent = res.mentalState;
      mState.style.color = res.signalColor;
      mScore.textContent = `${res.moraleScore} / 100`;
      mSupp.textContent = `${res.suppression}%`;
      mEff.textContent = res.fireEff;
      note.textContent = res.behavior;
    }

    moraleWidget.querySelector('#morale-cover').addEventListener('input', (e) => {
      moraleState.cover = Number(e.target.value);
      updateMoraleReadout();
    });
    moraleWidget.querySelector('#morale-fire').addEventListener('input', (e) => {
      moraleState.incomingFire = Number(e.target.value);
      updateMoraleReadout();
    });
    moraleWidget.querySelector('#morale-casualties').addEventListener('input', (e) => {
      moraleState.casualties = Number(e.target.value);
      updateMoraleReadout();
    });
    offBtn.addEventListener('click', () => {
      moraleState.officerNearby = !moraleState.officerNearby;
      updateMoraleReadout();
    });

    updateMoraleReadout();
  }

  if (isAxle) factionSection.hidden = true;
  else renderFactionSection();
  mountMoraleWidget();
}

// ============================================================================
// TAB 2: 3D MODELS & VFX STUDIO
// ============================================================================
const studioUiState = {
  asset: 'infantry',
  faction: 'orelia',
  pose: 'standing',
  buildingState: 'cutaway2',
  canopyFade: false,
  renderMode: 'studio',
  cameraPreset: 'cc2',
  autoRotate: false
};

function initStudioTabMarkup() {
  const root = document.getElementById('panel-studio3d');
  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">Field manual &nbsp; / &nbsp; 02</p>
        <h2>3D models</h2>
      </div>
      <span class="muted">Drag to rotate · Pinch or scroll to zoom · Use Fire artillery to test effects</span>
    </div>

    <div class="studio-layout">
      <div class="studio-viewport-col">
        <div class="viewport-frame">
          <canvas id="studio-canvas" aria-label="Interactive 3D asset and WebGL shader viewport"></canvas>
          <div class="viewport-hud-top">
            <div class="hud-pill" id="studio-hud-asset"></div>
            <div class="hud-pill" id="studio-hud-mode"></div>
          </div>
          <div id="studio-error-banner" class="viewport-error-banner" role="alert" hidden>
            <div class="viewport-error-card">
              <span class="badge" style="border-color: var(--signal-danger); color: var(--signal-danger);">
                WEBGL VIEWPORT DIAGNOSTIC
              </span>
              <h3 id="studio-error-title">3D Viewport Unavailable</h3>
              <p id="studio-error-detail" class="muted" style="font-size: var(--text-sm);"></p>
              <button type="button" class="btn btn-primary" id="btn-retry-studio">
                Retry 3D Initialization
              </button>
            </div>
          </div>
        </div>

        <div class="vfx-bar" role="group" aria-label="WebGL Shader VFX Triggers">
          <span class="vfx-bar-label">Effects</span>
          <button type="button" class="btn btn-danger" id="btn-artillery-blast">
            Fire artillery
          </button>
          <button type="button" class="btn btn-primary" id="btn-gunfire-burst">
            Fire autocannon
          </button>
          <button type="button" class="chip" id="btn-auto-rotate">
            Auto-Rotate: OFF
          </button>
        </div>

        <div class="panel-card">
          <div class="card-meta">
            <div>
              <p class="eyebrow">Camera</p>
            </div>
            <div class="chip-row" role="group" aria-label="Render mode toggle">
              <button type="button" class="chip is-active" data-render-mode="studio">Full detail</button>
              <button type="button" class="chip" data-render-mode="cc2">Classic</button>
            </div>
          </div>

          <div class="chip-row" role="group" aria-label="Camera angle presets" id="camera-preset-chips">
            ${Object.entries(CAMERA_PRESETS)
              .map(
                ([key, cfg]) => `
              <button type="button" class="chip ${key === studioUiState.cameraPreset ? 'is-active' : ''}" data-cam-preset="${key}">
                ${cfg.label}
              </button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <aside class="studio-controls-col">
        <div class="panel-card">
          <p class="eyebrow">Model index · ${STUDIO_ASSETS.length}</p>
          <div class="asset-picker-grid" id="asset-picker-grid">
            ${STUDIO_ASSETS.map(
              (a) => `
              <button type="button" class="asset-btn ${a.id === studioUiState.asset ? 'is-active' : ''}" data-studio-asset="${a.id}">
                <strong>${a.name}</strong>
              </button>`
            ).join('')}
          </div>
        </div>

        <div class="panel-card" id="studio-context-controls"></div>
      </aside>
    </div>

  `;

  // Wire asset picker
  root.querySelectorAll('[data-studio-asset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.asset = btn.dataset.studioAsset;
      applyStudioPatch({ asset: studioUiState.asset });
      syncStudioControls();
    });
  });

  // Wire render mode
  root.querySelectorAll('[data-render-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.renderMode = btn.dataset.renderMode;
      applyStudioPatch({ renderMode: studioUiState.renderMode });
      syncStudioControls();
    });
  });

  // Wire camera presets
  root.querySelectorAll('[data-cam-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.cameraPreset = btn.dataset.camPreset;
      ensureStudio3D();
      if (studioInstance) studioInstance.setCameraPreset(studioUiState.cameraPreset);
      syncStudioControls();
    });
  });

  // Wire Auto-Rotate
  root.querySelector('#btn-auto-rotate').addEventListener('click', () => {
    studioUiState.autoRotate = !studioUiState.autoRotate;
    applyStudioPatch({ autoRotate: studioUiState.autoRotate });
    syncStudioControls();
  });

  // Wire VFX triggers
  root.querySelector('#btn-artillery-blast').addEventListener('click', () => {
    ensureStudio3D();
    studioInstance?.triggerArtilleryBlast();
  });
  root.querySelector('#btn-gunfire-burst').addEventListener('click', () => {
    ensureStudio3D();
    studioInstance?.triggerGunfireBurst();
  });

  // Wire Retry button inside error banner
  root.querySelector('#btn-retry-studio').addEventListener('click', () => {
    releaseStudio3D(true);
    clearStudioError();
    ensureStudio3D();
  });

  syncStudioControls();
}

function showStudioError(title, detail) {
  const banner = document.getElementById('studio-error-banner');
  const titleEl = document.getElementById('studio-error-title');
  const detailEl = document.getElementById('studio-error-detail');
  if (!banner) return;
  if (titleEl) titleEl.textContent = title;
  if (detailEl) detailEl.textContent = detail;
  banner.hidden = false;
}

function clearStudioError() {
  const banner = document.getElementById('studio-error-banner');
  if (banner) banner.hidden = true;
}

function applyStudioPatch(patch) {
  if (!studioInstance && activeTab === 'studio3d') {
    ensureStudio3D();
  }
  if (studioInstance) {
    try {
      studioInstance.setState(patch);
    } catch (err) {
      console.error('[CONTACT FRONT Studio3D setState error]', err);
      showStudioError(
        '3D Model Render Error',
        `Failed updating 3D scene state (${err?.message || err}). Click Retry to reinitialize WebGL.`
      );
    }
  }
}

function ensureStudio3D() {
  if (studioInstance) return studioInstance;
  const panel = document.getElementById('panel-studio3d');
  const canvas = document.getElementById('studio-canvas');
  if (!panel || panel.hidden || !canvas) return null;

  if (!canvas.dataset.glEventsBound) {
    canvas.dataset.glEventsBound = '1';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      showStudioError(
        'WebGL Context Lost',
        'The browser GPU process temporarily dropped the WebGL context. Wait a moment for automatic recovery or click Retry.'
      );
    });
    canvas.addEventListener('webglcontextrestored', () => {
      clearStudioError();
      if (studioInstance) {
        studioInstance.resize();
      } else {
        ensureStudio3D();
      }
    });
  }

  try {
    clearStudioError();
    studioInstance = new Studio3D(canvas);
    studioInstance.setState({ ...studioUiState });
    studioInstance.resize();
    const gl = studioInstance.renderer?.getContext?.();
    if (!gl || gl.isContextLost()) {
      throw new Error('WebGL rendering context is unavailable or lost.');
    }
    window.__studio3d = studioInstance;
    return studioInstance;
  } catch (err) {
    console.error('[CONTACT FRONT Studio3D init error]', err);
    if (studioInstance) {
      try {
        studioInstance.dispose?.();
      } catch {
        // ignore cleanup failure
      }
    }
    studioInstance = null;
    window.__studio3d = null;
    showStudioError(
      'WebGL 3D Initialization Failed',
      `${err?.message || 'Could not create a WebGL context.'} Enable hardware acceleration in your browser and try again.`
    );
    return null;
  }
}

function syncStudioControls() {
  const root = document.getElementById('panel-studio3d');
  if (!root) return;

  const assetMeta = STUDIO_ASSETS.find((a) => a.id === studioUiState.asset) || STUDIO_ASSETS[0];

  root.querySelector('#studio-hud-asset').textContent = `${assetMeta.name}`;
  root.querySelector('#studio-hud-mode').textContent =
    studioUiState.renderMode === 'cc2' ? 'Classic' : 'Full detail';

  root.querySelectorAll('[data-studio-asset]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.studioAsset === studioUiState.asset);
  });
  root.querySelectorAll('[data-render-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.renderMode === studioUiState.renderMode);
  });
  root.querySelectorAll('[data-cam-preset]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.camPreset === studioUiState.cameraPreset);
  });

  const autoBtn = root.querySelector('#btn-auto-rotate');
  autoBtn.classList.toggle('is-active', studioUiState.autoRotate);
  autoBtn.textContent = `Auto-Rotate: ${studioUiState.autoRotate ? 'ON' : 'OFF'}`;

  const ctxPanel = root.querySelector('#studio-context-controls');
  const keepDetails = ctxPanel.querySelector('details')?.open;
  const current = ctxPanel.contains(document.activeElement) ? document.activeElement : null;
  ctxPanel.innerHTML = `
    ${
      assetMeta.hasFaction
        ? `
      <div>
        <p class="eyebrow" style="margin-block-end: 0.4rem;">Faction</p>
        <div class="chip-row" role="group" aria-label="Asset faction palette">
          <button type="button" class="chip ${studioUiState.faction === 'orelia' ? 'is-active' : ''}" data-studio-faction="orelia">
            Orelia
          </button>
          <button type="button" class="chip ${studioUiState.faction === 'severia' ? 'is-active' : ''}" data-studio-faction="severia">
            Severia
          </button>
        </div>
      </div>`
        : ''
    }

    ${
      assetMeta.hasPoses
        ? `
      <div>
        <p class="eyebrow" style="margin-block-end: 0.4rem;">Pose</p>
        <div class="chip-row" role="group" aria-label="Infantry pose">
          ${INFANTRY_POSES.map(
            (p) => `
            <button type="button" class="chip ${studioUiState.pose === p.id ? 'is-active' : ''}" data-studio-pose="${p.id}">
              ${p.label}
            </button>`
          ).join('')}
        </div>
      </div>`
        : ''
    }

    ${
      assetMeta.hasBuildingState
        ? `
      <div>
        <p class="eyebrow" style="margin-block-end: 0.4rem;">Floor view</p>
        <div class="chip-row" role="group" aria-label="Building cutaway state">
          ${BUILDING_STATES.map(
            (b) => `
            <button type="button" class="chip ${studioUiState.buildingState === b.id ? 'is-active' : ''}" data-building-state="${b.id}">
              ${b.label}
            </button>`
          ).join('')}
        </div>
      </div>`
        : ''
    }

    ${
      assetMeta.hasCanopyFade
        ? `
      <div>
        <p class="eyebrow" style="margin-block-end: 0.4rem;">Canopy</p>
        <div class="chip-row" role="group" aria-label="Forest canopy fade">
          <button type="button" class="chip ${!studioUiState.canopyFade ? 'is-active' : ''}" data-canopy-fade="false">
            Full
          </button>
          <button type="button" class="chip ${studioUiState.canopyFade ? 'is-active' : ''}" data-canopy-fade="true">
            Reveal ambush
          </button>
        </div>
      </div>`
        : ''
    }
    <details ${keepDetails ? 'open' : ''}>
      <summary>Model details</summary>
      <p class="muted">${assetMeta.description}</p>
      <dl class="stat-list">
        <div><dt>Category</dt><dd>${assetMeta.category}</dd></div>
        <div><dt>Geometry</dt><dd>${assetMeta.polyBudget}</dd></div>
        <div><dt>Size</dt><dd>${assetMeta.scale}</dd></div>
      </dl>
    </details>
  `;
  if (current) {
    const attribute = Array.from(current.attributes).find(a => a.name.startsWith('data-'));
    if (attribute) ctxPanel.querySelector(`[${attribute.name}="${attribute.value}"]`)?.focus({ preventScroll: true });
  }
  root.querySelectorAll('.asset-btn, .chip').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.classList.contains('is-active')));
  });

  ctxPanel.querySelectorAll('[data-studio-faction]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.faction = btn.dataset.studioFaction;
      applyStudioPatch({ faction: studioUiState.faction });
      syncStudioControls();
    });
  });

  ctxPanel.querySelectorAll('[data-studio-pose]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.pose = btn.dataset.studioPose;
      applyStudioPatch({ pose: studioUiState.pose });
      syncStudioControls();
    });
  });

  ctxPanel.querySelectorAll('[data-building-state]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.buildingState = btn.dataset.buildingState;
      applyStudioPatch({ buildingState: studioUiState.buildingState });
      syncStudioControls();
    });
  });

  ctxPanel.querySelectorAll('[data-canopy-fade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      studioUiState.canopyFade = btn.dataset.canopyFade === 'true';
      applyStudioPatch({ canopyFade: studioUiState.canopyFade });
      syncStudioControls();
    });
  });
}

// ============================================================================
// TAB 3: CONCEPT SHEETS GALLERY
// ============================================================================
function initGalleryTab() {
  const root = document.getElementById('panel-gallery');
  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">Field manual &nbsp; / &nbsp; 03</p>
        <h2>Gallery</h2>
      </div>
      <span class="muted">Gameplay and concept art · Select an image to enlarge</span>
    </div>

    <div class="gallery-grid">
      ${CONCEPT_SHEETS.map(
        (sheet, idx) => `
        <article class="gallery-card">
          <button
            type="button"
            class="gallery-thumb-btn"
            data-lightbox-idx="${idx}"
            aria-label="Open fullscreen preview of ${sheet.title}"
          >
            <img loading="lazy" src="${sheet.src}" alt="${sheet.title}" />
          </button>
          <div class="gallery-body">
            <span class="eyebrow">${sheet.tag}</span>
            <h3>${sheet.title}</h3>
          </div>
        </article>`
      ).join('')}
    </div>
  `;

  root.querySelectorAll('[data-lightbox-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sheet = CONCEPT_SHEETS[Number(btn.dataset.lightboxIdx)];
      if (sheet) openLightbox(sheet);
    });
  });
}

// ============================================================================
// TAB 4: ROADS & FORESTS (PROCEDURAL TEXTURE LAB)
// ============================================================================
function initTexturesTab() {
  const root = document.getElementById('panel-textures');

  const perCardTiled = Object.fromEntries(TERRAIN_MATERIALS.map((m) => [m.id, false]));

  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">Field manual &nbsp; / &nbsp; 04</p>
        <h2>Terrain and movement</h2>
      </div>
      <div class="chip-row" role="group" aria-label="Global texture tiling mode">
        <button type="button" class="chip is-active" data-global-tile="false">Single tiles</button>
        <button type="button" class="chip" data-global-tile="true">Repeat tiles</button>
      </div>
    </div>

    <div class="card-grid-2" id="texture-cards-grid">
      ${TERRAIN_MATERIALS.map(
        (mat) => `
        <article class="texture-card" data-mat-card="${mat.id}">
          <div class="card-meta">
            <span class="badge badge-accent">${mat.category}</span>
            <div class="chip-row" role="group" aria-label="${mat.name} tiling">
              <button type="button" class="chip is-active" data-card-tile="${mat.id}:false">1 × 1</button>
              <button type="button" class="chip" data-card-tile="${mat.id}:true">3 × 3</button>
            </div>
          </div>
          <h3>${mat.name}</h3>
          <div class="texture-preview-row">
            <canvas
              class="texture-canvas"
              width="256"
              height="256"
              data-mat-canvas="${mat.id}"
              aria-label="Procedural texture swatch for ${mat.name}"
            ></canvas>
            <dl class="stat-list" style="flex: 1;">
              <div><dt>Cover</dt><dd>${mat.cover}</dd></div>
              <div><dt>Concealment</dt><dd>${mat.concealment}</dd></div>
              <div><dt>Infantry</dt><dd>${mat.infantrySpeed}</dd></div>
              <div><dt>Wheeled</dt><dd>${mat.wheeledSpeed}</dd></div>
              <div><dt>Tracked</dt><dd>${mat.trackedSpeed}</dd></div>
            </dl>
          </div>
          <p class="muted" style="font-size: var(--text-sm);">${mat.tacticalRole}</p>
        </article>`
      ).join('')}
    </div>

    <article class="panel-card">
      <div class="card-meta">
        <div>
          <p class="eyebrow">Concept art</p>
          <h3>Surface studies</h3>
        </div>
        <button type="button" class="btn" id="btn-open-terrain-atlas">Enlarge</button>
      </div>
      <button
        type="button"
        class="gallery-thumb-btn"
        id="thumb-terrain-atlas"
        aria-label="Inspect terrain texture atlas fullscreen"
      >
        <img src="./assets/previews/terrain-textures.jpg" alt="Contact Front painted autumn terrain texture atlas" />
      </button>
    </article>
  `;

  function drawMaterial(matId) {
    const mat = TERRAIN_MATERIALS.find((m) => m.id === matId);
    const canvas = root.querySelector(`[data-mat-canvas="${matId}"]`);
    if (!mat || !canvas) return;
    renderMaterialCanvas(canvas, mat, Boolean(perCardTiled[matId]));

    const card = root.querySelector(`[data-mat-card="${matId}"]`);
    card.querySelectorAll('[data-card-tile]').forEach((btn) => {
      const [, flag] = btn.dataset.cardTile.split(':');
      const on = (flag === 'true') === perCardTiled[matId];
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function drawAllMaterials() {
    TERRAIN_MATERIALS.forEach((m) => drawMaterial(m.id));
    syncTilingButtons();
  }

  function syncTilingButtons() {
    root.querySelectorAll('[data-global-tile]').forEach((btn) => {
      const on = Object.values(perCardTiled).every(tiled => tiled === (btn.dataset.globalTile === 'true'));
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  root.querySelectorAll('[data-global-tile]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const globalTiled = btn.dataset.globalTile === 'true';
      TERRAIN_MATERIALS.forEach((m) => {
        perCardTiled[m.id] = globalTiled;
      });
      drawAllMaterials();
    });
  });

  root.querySelectorAll('[data-card-tile]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [matId, flag] = btn.dataset.cardTile.split(':');
      perCardTiled[matId] = flag === 'true';
      drawMaterial(matId);
      syncTilingButtons();
    });
  });

  const terrainSheet = CONCEPT_SHEETS.find((s) => s.id === 'terrain-textures');
  root.querySelector('#btn-open-terrain-atlas').addEventListener('click', () => openLightbox(terrainSheet));
  root.querySelector('#thumb-terrain-atlas').addEventListener('click', () => openLightbox(terrainSheet));

  drawAllMaterials();
}

// ============================================================================
// TAB 5: TACTICAL MAP
// ============================================================================
function initMapsTab() {
  const root = document.getElementById('panel-maps');
  initMapPlanner(root);
}

// ============================================================================
// TAB 6: BATTLE SIMULATION
// ============================================================================
function initEngineTab() {
  const root = document.getElementById('panel-engine');


  const simConfig = {
    oreliaUsesSmoke: true,
    severiaHeavyArmor: true,
    baseSeed: 2026
  };

  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">Field manual &nbsp; / &nbsp; 06</p>
        <h2>Battle simulation</h2>
      </div>
      <p class="muted">Compare smoke and armor in a simplified model of the crossing.</p>
    </div>

    <section id="headless-runner-card" class="panel-card is-primary" aria-label="Live Headless Monte-Carlo Runner">
      <div class="card-meta">
        <div>
          <p class="eyebrow">Scenario 01</p>
          <h3>Siversk Steel Bridge</h3>
        </div>
        <span class="badge badge-accent" id="sim-seed-badge">SEED: ${simConfig.baseSeed}</span>
      </div>

      <div class="vfx-bar">
        <span class="vfx-bar-label">Conditions</span>
        <button type="button" class="chip is-active" id="toggle-orelia-smoke">
          Orelian smoke ON
        </button>
        <button type="button" class="chip is-active" id="toggle-severia-armor">
          Severian armor ON
        </button>
        <button type="button" class="btn btn-primary" id="btn-run-1000">
          Run 1,000
        </button>
        <button type="button" class="btn" id="btn-run-5000">
          Run 5,000
        </button>
      </div>

      <div id="sim-results-output" aria-live="polite"></div>
    </section>

    <details class="sim-explanation">
      <summary>How the simulation works</summary>
      <p>Orelia starts with 21 infantry and two armored vehicles. Severia has 24 infantry and either two or three vehicles. Smoke reduces incoming fire during the opening exchange.</p>
      <p>Each trial ends when a side controls the bridge, loses its force or breaks morale. After 120 turns, the force with more control wins. Running the same settings with the same seed repeats the results.</p>
    </details>
  `;

  const outputEl = root.querySelector('#sim-results-output');
  const smokeBtn = root.querySelector('#toggle-orelia-smoke');
  const armorBtn = root.querySelector('#toggle-severia-armor');
  const run1000Btn = root.querySelector('#btn-run-1000');
  const run5000Btn = root.querySelector('#btn-run-5000');

  function executeBatch(count) {
    const res = runHeadlessBatch(count, simConfig.baseSeed, {
      oreliaUsesSmoke: simConfig.oreliaUsesSmoke,
      severiaHeavyArmor: simConfig.severiaHeavyArmor
    });

    smokeBtn.setAttribute('aria-pressed', String(simConfig.oreliaUsesSmoke));
    armorBtn.setAttribute('aria-pressed', String(simConfig.severiaHeavyArmor));
    outputEl.innerHTML = `
      <div class="sim-metrics-grid">
        <div class="metric-box">
          <span>BATTLES EXECUTED</span>
          <strong>${res.count.toLocaleString()}</strong>
        </div>
        <div class="metric-box">
          <span>ELAPSED TIME</span>
          <strong>${res.elapsedMs} ms</strong>
        </div>
        <div class="metric-box">
          <span>THROUGHPUT</span>
          <strong>${res.simsPerSec.toLocaleString()} /s</strong>
        </div>
        <div class="metric-box">
          <span>ORELIA (OTF) WIN %</span>
          <strong style="color: var(--faction-orelia);">${res.oreliaWinPct}%</strong>
        </div>
        <div class="metric-box">
          <span>SEVERIA (SGA) WIN %</span>
          <strong style="color: var(--faction-severia);">${res.severiaWinPct}%</strong>
        </div>
        <div class="metric-box">
          <span>MORALE ROUT RATE</span>
          <strong>${res.routRatePct}%</strong>
        </div>
        <div class="metric-box">
          <span>EXPLOSIONS / BATTLE</span>
          <strong>${res.avgExplosions}</strong>
        </div>
        <div class="metric-box">
          <span>RESULT HASH</span>
          <strong style="color: var(--accent);">${res.lastHash}</strong>
        </div>
      </div>

      <div style="margin-block-start: var(--space-s); display: flex; flex-direction: column; gap: 0.35rem;">
        <div class="card-meta" style="font-family: var(--font-mono); font-size: var(--text-xs);">
          <span style="color: var(--faction-orelia);">OTF Orelia: ${res.oreliaWins.toLocaleString()} wins (${res.oreliaWinPct}%)</span>
          <span class="muted">Avg Length: ${res.avgTicks} ticks</span>
          <span style="color: var(--faction-severia);">SGA Severia: ${res.severiaWins.toLocaleString()} wins (${res.severiaWinPct}%)</span>
        </div>
        <div class="morale-meter-bar" style="display: flex;" aria-label="Faction win rate split">
          <div style="inline-size: ${res.oreliaWinPct}%; block-size: 100%; background: var(--faction-orelia);"></div>
          <div style="inline-size: ${res.severiaWinPct}%; block-size: 100%; background: var(--faction-severia);"></div>
        </div>
      </div>
    `;
  }

  smokeBtn.addEventListener('click', () => {
    simConfig.oreliaUsesSmoke = !simConfig.oreliaUsesSmoke;
    smokeBtn.classList.toggle('is-active', simConfig.oreliaUsesSmoke);
    smokeBtn.textContent = `Orelian smoke ${simConfig.oreliaUsesSmoke ? 'ON' : 'OFF'}`;
    executeBatch(1000);
  });

  armorBtn.addEventListener('click', () => {
    simConfig.severiaHeavyArmor = !simConfig.severiaHeavyArmor;
    armorBtn.classList.toggle('is-active', simConfig.severiaHeavyArmor);
    armorBtn.textContent = `Severian armor ${simConfig.severiaHeavyArmor ? 'ON' : 'OFF'}`;
    executeBatch(1000);
  });

  run1000Btn.addEventListener('click', () => executeBatch(1000));
  run5000Btn.addEventListener('click', () => executeBatch(5000));

  // Initial deterministic run so results are immediately visible
  executeBatch(1000);
}

// ============================================================================
// TAB 7: RADIO & AUDIO SHOWCASE
// ============================================================================
function initAudioTab() {
  const root = document.getElementById('panel-audio');
  if (!root) return;
  audioShowcaseHandle = initAudioShowcase(root);
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
// Studio labs build textures and run benchmarks. Only initialize a lab on demand.
const tabInitializers = new Map([
  ['overview', initOverviewTab], ['studio3d', initStudioTabMarkup],
  ['gallery', initGalleryTab], ['textures', initTexturesTab], ['maps', initMapsTab],
  ['engine', initEngineTab], ['audio', initAudioTab]
]);

function openLocation() {
  const tab = window.location.hash.slice(1) || document.body.dataset.initialTab;
  switchTab(tabPanels.some(p => p.dataset.panel === tab) ? tab : 'play', { updateHash: false });
}
openLocation();
window.addEventListener('hashchange', openLocation);
