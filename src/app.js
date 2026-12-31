import { FIELD_PHOTOS } from './fieldPhotos.js';
import { initFieldGallery, createPhotoViewer } from './fieldGallery.js';
import { mapId, isAxle, isOrchard, isLaurelGate, mapName } from './game/scenario.js';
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

const FIELD_VIEWS = FIELD_PHOTOS.filter(photo => photo.mapId === mapId);
const battleTitle = document.title;

const CONCEPT_SHEETS = [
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
const openLightbox = createPhotoViewer(document.getElementById('lightbox'));

// --- Tab Navigation ---
const tabButtons = Array.from(document.querySelectorAll('.nav-tab[data-tab]'));
const tabPanels = Array.from(document.querySelectorAll('.tab-panel[data-panel]'));
const hostedSite = !!document.querySelector('base[href="/"]');
const topbarEl = document.querySelector('.signal') || document.querySelector('.topbar');
function syncMissionLinks(mission) {
  if (!hostedSite) return;
  for (const link of topbarEl.querySelectorAll('a')) {
    if (link.pathname === '/guide/' && link.closest('.signal-row')) link.hash = mission;
    if (link.pathname === '/gallery/' && ['overview','maps'].includes(document.body.dataset.initialTab)) link.search = '?field=' + mission;
    if (['/maps/', '/overview/', '/guide/terrain/'].includes(link.pathname) ||
        (link.pathname === '/play/' && !new URL(link.href).searchParams.has('campaign'))) {
      link.search = '?map=' + mission;
    }
  }
}
syncMissionLinks(mapId);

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
  if (hostedSite && document.body.dataset.initialTab === 'overview') {
    const destination = tabId === 'play' ? '/guide/' : '/overview/';
    for (const link of topbarEl.querySelectorAll('.signal-row [role="navigation"] a')) {
      if (link.pathname === destination) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  const tabName = tabButtons.find(btn => btn.dataset.tab === tabId)?.textContent.trim();
  document.title = tabId === 'play' || !tabName ? battleTitle : tabName + ' · Contact Front';
  if (tabId !== 'studio3d') {
    document.querySelector('.studio-dialog[open]')?.close();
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
    if (hostedSite) {
      destination.pathname = '/' + tabId + '/';
      destination.search = '?map=' + mapId;
      destination.hash = '';
    } else destination.hash = tabId;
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
    if (hostedSite && tabPanels.some(p => p.dataset.panel === jumpBtn.dataset.jumpTab)) {
      location.assign('/' + jumpBtn.dataset.jumpTab + '/?map=' + mapId);
      return;
    }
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
        ${mapId === 'siversk' ? '<p>In solo skirmishes, falling behind on objective points costs tickets. <strong>Slow</strong> means the trailing side has preserved more combat strength and is losing tickets up to 60% slower. Use that time to take a crossing. A points lead at 15 minutes wins.</p>' : ''}
        <p id="field-note" aria-live="polite">${FIELD_VIEWS[0].notes}</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" id="field-build">${isAxle ? 'Back to escort' : 'Build a platoon'}</button>
          ${hostedSite ? `<a class="btn" href="/maps/?map=${mapId}">Tactical map</a>` :
            '<button type="button" class="btn" data-jump-tab="maps">Tactical map</button>'}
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

    <section class="field-keys" aria-label="First orders">
      <article><h2>Scout ahead</h2><p>Click a squad to select it. Send scouts ahead to check the next road before you move your armor.</p></article>
      <article><h2>Move under cover</h2><p>Right-click to move. Use houses and trees for cover, then lay smoke before crossing open ground.</p></article>
      <article><h2>Pause and plan</h2><p>Press Space to pause a solo battle and give orders. Open Menu to save your progress or leave the field.</p></article>
    </section>

    <details class="field-reference">
      <summary>Keyboard and mouse reference</summary>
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
    </details>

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
  root.querySelector('#field-enlarge').onclick = () => openLightbox(activeView, FIELD_VIEWS);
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
            <button type="button" class="btn btn-primary" id="use-force" ${pickedIndices.some(i => catalog[i].category !== 'support') ? '' : 'disabled'}>Choose force</button>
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
  asset: 'tank', faction: 'orelia', pose: 'standing', buildingState: 'intact',
  canopyFade: false, renderMode: 'studio', cameraPreset: 'iso', autoRotate: false
};

function studioSelection() {
  return STUDIO_ASSETS.find(a => a.id === studioUiState.asset);
}

// Use validated catalog values only. Shared links are independent of any active battle URL.
function studioVariants(asset) {
  const variants = [];
  if (asset.hasFaction) variants.push(['faction', 'Faction', [['orelia', 'Orelia'], ['severia', 'Severia']]]);
  if (asset.hasPoses) variants.push(['pose', 'Pose', (asset.poses ?? INFANTRY_POSES).map(p => [p.id, p.label])]);
  if (asset.hasBuildingState) variants.push(['buildingState', 'Structure', BUILDING_STATES.map(b => [b.id, b.label])]);
  if (asset.hasCanopyFade) variants.push(['canopyFade', 'Canopy', [[false, 'Full'], [true, 'Reveal ambush']]]);
  return variants;
}

function studioLink() {
  const url = new URL(hostedSite ? '/studio3d/' : location.pathname, location.href);
  if (!hostedSite) url.hash = 'studio3d';
  url.searchParams.set('model', studioUiState.asset);
  if (studioUiState.renderMode === 'blueprint') url.searchParams.set('sheet','blueprint');
  for (const [key] of studioVariants(studioSelection())) url.searchParams.set(key, studioUiState[key]);
  return url.href;
}

function initStudioTabMarkup() {
  const root = document.getElementById('panel-studio3d');
  const params = new URLSearchParams(window.location.search);
  if (params.get('sheet') === 'blueprint') {
    root.classList.add('inspection-sheet');
    studioUiState.renderMode = 'blueprint';
  }
  const requested = STUDIO_ASSETS.find(a => a.id === params.get('model'));
  if (requested) {
    studioUiState.asset = requested.id;
    for (const [key, , options] of studioVariants(requested)) {
      const match = options.find(([value]) => String(value) === params.get(key));
      if (match) studioUiState[key] = match[0];
    }
  }

  const icon = path => `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
  const expand = icon('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
  const categories = [...new Set(STUDIO_ASSETS.map(a => a.category))];
  const presets = ['iso', 'front', 'side', 'rear', 'top', 'cc2'];
  root.innerHTML = `
    <div class="studio-layout">
      <div class="studio-stage">
        <header class="studio-heading">
          <div aria-live="polite">
            <p class="studio-label" id="studio-category"></p>
            <h2 id="studio-hud-asset"></h2>
          </div>
          <div class="studio-nav">
            ${hostedSite ? '<a href="/aircraft/">Aircraft</a>' : ''}
            <button type="button" id="studio-copy" aria-label="Copy model link" title="Copy model link" ${location.protocol === 'file:' ? 'hidden' : ''}>
              ${icon('M10 14l4-4M10 8l3-3a4.25 4.25 0 016 6l-3 3M14 16l-3 3a4.25 4.25 0 01-6-6l3-3')}<span>Copy link</span>
            </button>
            <button type="button" id="studio-browse">Browse</button>
            <button type="button" data-step="-1" aria-label="Previous model" title="Previous model">${icon('M15 5l-7 7 7 7')}</button>
            <button type="button" data-step="1" aria-label="Next model" title="Next model">${icon('M9 5l7 7-7 7')}</button>
          </div>
        </header>
        <div class="studio-frame-slot">
          <div class="viewport-frame">
            <div class="studio-surface"><canvas id="studio-canvas" aria-label="3D model"></canvas></div>
            <div class="viewport-hud-top">
              <select id="studio-angle" aria-label="Camera angle">
                <option value="" disabled hidden>Custom</option>
                ${presets.map(key => `<option value="${key}">${key === 'iso' ? 'Angled' : CAMERA_PRESETS[key].label}</option>`).join('')}
              </select>
              <button type="button" id="btn-auto-rotate" title="Rotate automatically" aria-label="Rotate automatically">
                ${icon('M16 5l4 4-4 4M20 9H9a5 5 0 000 10h7')}<span>Spin</span>
              </button>
              <button type="button" id="studio-reset" title="Reset view" aria-label="Reset view">
                ${icon('M4 5v6h6M4 11a8 8 0 111 6')}
              </button>
              <button type="button" id="studio-expand" aria-label="Expand view" title="Expand view">${expand}</button>
            </div>
            <div class="viewport-hud-bottom">
              <span id="studio-status" role="status"></span>
              <span class="studio-tip">Drag to orbit · Scroll or pinch to zoom</span>
            </div>
            <div id="studio-error-banner" class="viewport-error-banner" role="alert" hidden>
              <div class="viewport-error-card">
                <h3 id="studio-error-title"></h3>
                <p id="studio-error-detail"></p>
                <button type="button" id="btn-retry-studio">Try again</button>
              </div>
            </div>
          </div>
        </div>
        <dialog class="studio-dialog" aria-label="Expanded model view"></dialog>
        <div class="studio-options">
          <div id="studio-context-controls"></div>
          <div class="studio-effects" role="group" aria-label="Preview impacts">
            <button type="button" id="btn-gunfire-burst">Gunfire</button>
            <button type="button" id="btn-artillery-blast">Artillery</button>
          </div>
        </div>
        <p id="studio-description"></p>
      </div>
      <aside class="studio-library" aria-label="Model library">
        <div class="studio-filter">
          <div class="studio-index">
            <h3>Model library</h3>
            <span id="studio-count" role="status"></span>
          </div>
          <label>
            ${icon('M10 3a7 7 0 110 14 7 7 0 010-14M15 15l6 6')}
            <input type="search" id="studio-search" aria-label="Search models" placeholder="Search models" autocomplete="off">
          </label>
          <select id="studio-filter" aria-label="Model category">
            <option value="">All categories</option>
            ${categories.map(category => `<option>${category}</option>`).join('')}
          </select>
        </div>
        <div class="asset-picker-grid" id="asset-picker-grid">
          ${STUDIO_ASSETS.map(a => `
            <button type="button" class="asset-btn" data-studio-asset="${a.id}">
              <img src="./assets/model-previews/${a.id}.webp" alt="" width="90" height="60" loading="lazy">
              <span><small>${a.category}</small>${a.name}</span>
            </button>`).join('')}
          <div id="studio-empty" hidden>
            <p>No matching models</p>
            <button type="button">Clear filters</button>
          </div>
        </div>
      </aside>
    </div>`;

  const get = selector => root.querySelector(selector);
  const search = get('#studio-search');
  const filter = get('#studio-filter');
  const list = get('#asset-picker-grid');
  const choices = [...list.querySelectorAll('[data-studio-asset]')];
  const matched = () => choices.filter(button => !button.hidden);

  function filterModels() {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    choices.forEach((button, i) => {
      const { name, category, id, description } = STUDIO_ASSETS[i];
      const text = [name, category, id, description].join(' ').toLowerCase();
      button.hidden = !!(filter.value && category !== filter.value) || !terms.every(term => text.includes(term));
    });
    list.scrollTop = 0;
    const results = matched();
    const count = results.length;
    get('#studio-count').textContent = count === choices.length ? `${count} models` : `${count} of ${choices.length}`;
    get('#studio-empty').hidden = !!count;
    for (const button of root.querySelectorAll('[data-step]')) {
      button.disabled = !count || (count === 1 && results[0].dataset.studioAsset === studioUiState.asset);
    }
  }

  function showSelection() {
    const item = list.querySelector('.is-active');
    if (!item || item.hidden) return;
    const { top, bottom } = item.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (top < bounds.top) list.scrollTop += top - bounds.top;
    else if (bottom > bounds.bottom) list.scrollTop += bottom - bounds.bottom;
  }

  function select(button) {
    if (!button) return;
    if (button.dataset.studioAsset !== studioUiState.asset || studioInstance?.status?.status === 'error') {
      applyStudioPatch({ asset: button.dataset.studioAsset });
      const results = matched();
      root.querySelectorAll('[data-step]').forEach(b => { b.disabled = results.length < 2; });
    }
    showSelection();
    if (matchMedia('(width < 56rem)').matches) {
      get('#studio-angle').focus({ preventScroll: true });
      get('.studio-stage').scrollIntoView({ block: 'start' });
    }
  }

  search.addEventListener('input', filterModels);
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter') select(matched()[0]);
  });
  filter.addEventListener('change', filterModels);
  get('#studio-empty button').onclick = () => {
    search.value = filter.value = '';
    filterModels();
    search.focus();
  };
  list.addEventListener('click', event => select(event.target.closest('[data-studio-asset]')));
  get('#studio-browse').onclick = () => {
    get('.studio-library').scrollIntoView({ block: 'start' });
    filter.focus({ preventScroll: true });
  };
  root.querySelectorAll('[data-step]').forEach(btn => {
    btn.onclick = () => {
      const results = matched();
      const index = results.findIndex(b => b.dataset.studioAsset === studioUiState.asset);
      const step = Number(btn.dataset.step);
      const from = index === -1 && step === -1 ? 0 : index;
      select(results[(from + step + results.length) % results.length]);
    };
  });
  let feedbackTimer;
  get('#studio-copy').onclick = async () => {
    const link = studioLink();
    try {
      await navigator.clipboard.writeText(link);
      const button = get('#studio-copy');
      clearTimeout(feedbackTimer);
      button.classList.add('copied');
      button.querySelector('span').textContent = 'Copied';
      feedbackTimer = setTimeout(() => {
        button.classList.remove('copied');
        button.querySelector('span').textContent = 'Copy link';
      }, 1800);
    } catch {
      window.prompt('Copy this model link', link);
    }
  };

  get('#studio-angle').onchange = event => applyStudioPatch({ cameraPreset: event.target.value, autoRotate: false });
  get('#studio-reset').onclick = () => applyStudioPatch({ cameraPreset: 'iso', autoRotate: false });
  get('#btn-auto-rotate').onclick = () => applyStudioPatch({ autoRotate: !studioUiState.autoRotate });
  get('#btn-artillery-blast').onclick = () => studioInstance?.triggerArtilleryBlast();
  get('#btn-gunfire-burst').onclick = () => studioInstance?.triggerGunfireBurst();
  get('#btn-retry-studio').onclick = () => {
    releaseStudio3D(true);
    ensureStudio3D();
  };
  get('#studio-context-controls').onchange = event => {
    const { name, value } = event.target;
    applyStudioPatch({ [name]: name === 'canopyFade' ? value === 'true' : value });
  };

  const frame = get('.viewport-frame');
  const dialog = get('.studio-dialog');
  const toggle = get('#studio-expand');
  toggle.onclick = () => {
    if (dialog.open) return dialog.close();
    dialog.append(frame);
    toggle.innerHTML = icon('M6 6l12 12M6 18L18 6');
    toggle.title = 'Exit expanded view';
    toggle.setAttribute('aria-label', toggle.title);
    dialog.showModal();
    toggle.focus();
  };
  dialog.onclose = () => {
    get('.studio-frame-slot').append(frame);
    toggle.innerHTML = expand;
    toggle.title = 'Expand view';
    toggle.setAttribute('aria-label', toggle.title);
    if (activeTab === 'studio3d') toggle.focus({ preventScroll: true });
  };
  syncStudioControls();
  filterModels();
  // Reframe the selection when the library changes height or moves below the stage.
  new ResizeObserver(() => {
    if (list.clientHeight) showSelection();
  }).observe(list);
  requestAnimationFrame(showSelection);
}

function studioStatus({ detail }, canvas) {
  if (canvas !== document.getElementById('studio-canvas')) return;
  const { status, message, triangles, dimensions } = detail;
  const output = document.getElementById('studio-status');
  output.textContent = '';
  if (status === 'error') {
    showStudioError('Model unavailable', message || 'Try loading the model again.');
    return;
  }
  clearStudioError();
  if (status === 'loading') output.textContent = 'Loading model…';
  else if (status === 'ready') {
    const stats = [];
    if (triangles != null) stats.push(`${triangles.toLocaleString('en-US')} triangles`);
    if (dimensions) stats.push(dimensions.map(n => n.toFixed(n < 1 ? 2 : 1)).join(' × ') + ' m');
    output.textContent = stats.join('   /   ');
    output.title = 'Geometry and bounds (width × height × depth)';
  }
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
  if (patch.asset) {
    const card = STUDIO_ASSETS.find(asset => asset.id === patch.asset);
    if (card.hasPoses && !(card.poses ?? INFANTRY_POSES).some(pose => pose.id === studioUiState.pose)) {
      patch = { ...patch, pose: (card.poses ?? INFANTRY_POSES)[0].id };
    }
  }
  Object.assign(studioUiState, patch);
  syncStudioControls();
  if ('autoRotate' in patch && !patch.cameraPreset) document.getElementById('studio-angle').value = '';
  if (!studioInstance && activeTab === 'studio3d') return ensureStudio3D();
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
    canvas.setAttribute('aria-label', studioSelection().name);
    canvas.addEventListener('studio-status', event => studioStatus(event, canvas));
    // A dragged camera can return to the last preset by choosing it again.
    canvas.addEventListener('pointermove', event => {
      if (event.buttons) panel.querySelector('#studio-angle').value = '';
    });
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
  const asset = studioSelection();
  root.querySelector('#studio-hud-asset').textContent = asset.name;
  const inspection = root.classList.contains('inspection-sheet');
  root.querySelector('#studio-category').textContent = inspection
    ? 'CF / ' + String(STUDIO_ASSETS.indexOf(asset)+1).padStart(3,'0') + ' · ' + asset.category
    : asset.category;
  root.querySelector('#studio-description').textContent = asset.description;
  root.querySelector('#studio-angle').value = studioUiState.cameraPreset;
  root.querySelector('#btn-auto-rotate').setAttribute('aria-pressed', String(studioUiState.autoRotate));
  root.querySelector('#studio-canvas').setAttribute('aria-label', asset.name);
  root.querySelectorAll('[data-studio-asset]').forEach(button => {
    const active = button.dataset.studioAsset === asset.id;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });

  const context = root.querySelector('#studio-context-controls');
  if (context.dataset.model !== asset.id) {
    context.dataset.model = asset.id;
    const modes = [['studio', 'Perspective'], ['cc2', 'Classic']];
    if (inspection) modes.unshift(['blueprint','Blueprint']);
    const controls = [...studioVariants(asset), ['renderMode', 'View', modes]];
    context.innerHTML = controls.map(([key, label, options]) => `
      <label><span class="studio-label">${label}</span><select name="${key}">
        ${options.map(([value, caption]) => `<option value="${value}">${caption}</option>`).join('')}
      </select></label>`).join('');
  }
  for (const select of context.querySelectorAll('select')) select.value = studioUiState[select.name];
}

// ============================================================================
// TAB 3: FIELD PHOTOGRAPHY AND CONCEPT ART
// ============================================================================
function initGalleryTab() {
  initFieldGallery(document.getElementById('panel-gallery'), CONCEPT_SHEETS, openLightbox, hostedSite, selection => syncMissionLinks(selection || mapId));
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
  initMapPlanner(root, hostedSite);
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
  const hash = location.hash.slice(1);
  const tab = hostedSite ? location.pathname.split('/')[1] : hash || document.body.dataset.initialTab;
  if (hostedSite && hash !== tab && tabPanels.some(p => p.dataset.panel === hash)) {
    location.replace('/' + hash + '/' + location.search);
    return;
  }
  switchTab(tabPanels.some(p => p.dataset.panel === tab) ? tab : 'play', { updateHash: false });
}
openLocation();
window.addEventListener('hashchange', openLocation);
if (hostedSite) window.addEventListener('popstate', () => {
  if (location.pathname !== '/' + activeTab + '/') openLocation();
});
