import { GAME_CONCEPT, FACTIONS, SIMULATION_SYSTEMS, ARCHITECTURE_STACK } from './data.js';
import { STUDIO_ASSETS, INFANTRY_POSES, CAMERA_PRESETS, Studio3D } from './studio3d.js';
import { TERRAIN_MATERIALS, renderMaterialCanvas } from './textures.js';
import { initMapPlanner } from './mapPlanner.js';
import { runHeadlessBatch } from './headlessSim.js';

const CONCEPT_SHEETS = [
  {
    id: 'hero-diorama',
    src: './assets/previews/hero-diorama.jpg',
    tag: 'VISUAL TARGET · 68° ORTHO',
    title: 'Siversk Steel Bridge — "3D Rendered-Down" Combat Diorama',
    notes:
      'Primary visual lock: steep orthographic autumn bridge crossing with riveted steel trusses, high-readability amber vs crimson IFF markers, dynamic blast illumination pulsing off apartment masonry, and rising ember-lit smoke plumes.'
  },
  {
    id: 'infantry-turnaround',
    src: './assets/previews/infantry-turnaround.jpg',
    tag: 'CHARACTERS · IFF PALETTE',
    title: 'OTF & SGA Tactical Infantry Turnaround & Pose Sheet',
    notes:
      'Exaggerated silhouette kit readability at 70m camera altitude: autumn woodland multicam with amber-yellow sleeve bands (Orelia OTF) vs deep pine EMR with crimson-red armbands (Severia SGA), covering standing, crouched, prone, sprint, and ATGM postures.'
  },
  {
    id: 'vehicles-orthographic',
    src: './assets/previews/vehicles-orthographic.jpg',
    tag: 'ARMOR · ORTHOGRAPHIC',
    title: 'O-72M "Volk" MBT, BMP-9 "Viper" IFV & BTR-V4 "Korsar" Sheet',
    notes:
      'Top-down and 3/4 orthographic armor silhouettes emphasizing reactive-armor brick layouts, 125mm/30mm turret distinctions, and crisp top-mounted IFF chevrons for instant battlefield recognition.'
  },
  {
    id: 'buildings-sheet',
    src: './assets/previews/buildings-sheet.jpg',
    tag: 'ARCHITECTURE · CUTAWAYS',
    title: 'Khrushchyovka Apartment Block — Intact, Cutaway & Rubble States',
    notes:
      'Signature Close Combat multi-story building pipeline: intact pitched corrugated roof swaps smoothly into hollow interior room/stairwell cutaways on hover or occupancy, and collapses into hard-cover concrete rubble under heavy 120mm fire.'
  },
  {
    id: 'terrain-textures',
    src: './assets/previews/terrain-textures.jpg',
    tag: 'TERRAIN · PBR ATLAS',
    title: 'Roads, Rasputitsa Mud Ruts, Autumn Birch & Riverbank Atlas',
    notes:
      'Matte-roughness painterly ground tiles engineered to keep unit silhouettes popping cleanly: wet highway asphalt, tracked mud ruts, wet cobblestone approaches, golden birch leaf litter, blast craters, and slate embankments.'
  },
  {
    id: 'map01-tactical-overview',
    src: './assets/previews/map01-tactical-overview.jpg',
    tag: 'LEVEL DESIGN · 960m × 640m',
    title: 'Map 01: Siversk Steel Bridge — Full Tactical Blueprint',
    notes:
      'Vertical slice battlefield layout anchoring 6 Victory Locations across the central steel span, north residential Khrushchyovka flats, south grain silo fortress, northeast pine-birch ridge, and western collapsed rail trestle ford.'
  }
];

const BUILDING_STATES = [
  { id: 'intact', label: 'Intact Roof' },
  { id: 'cutaway2', label: '2nd Floor Cutaway' },
  { id: 'cutaway1', label: '1st Floor Cutaway' },
  { id: 'rubbled', label: 'Rubbled Ruins' }
];

const BUDGET_CAP = 1000;

let activeTab = 'overview';
let studioInstance = null;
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

function switchTab(tabId, { updateHash = true } = {}) {
  const valid = tabPanels.some((p) => p.dataset.panel === tabId);
  if (!valid) return;
  activeTab = tabId;

  tabButtons.forEach((btn) => {
    const isCurrent = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-selected', String(isCurrent));
  });

  tabPanels.forEach((panel) => {
    panel.hidden = panel.dataset.panel !== tabId;
  });

  document.body.classList.toggle('is-play-mode', tabId === 'play');
  syncTopbarHeightVar();

  if (updateHash && window.location.hash !== `#${tabId}`) {
    history.replaceState(null, '', `#${tabId}`);
  }

  if (gameController && tabId !== 'play') {
    gameController.setActive(false);
  }

  if (tabId === 'play') {
    window.scrollTo(0, 0);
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
      <div class="game-shell" style="display: grid; place-items: center;">
        <div class="panel-card" style="max-inline-size: 28rem; text-align: center;">
          <span class="badge badge-accent">LOADING BATTLEFIELD</span>
          <h3>Initializing Siversk Steel Bridge...</h3>
          <p class="muted" style="font-size: var(--text-sm);">Loading deterministic simulation core, 3D PBR assets, and tactical HUD.</p>
        </div>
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
});

document.addEventListener('click', (e) => {
  const jumpBtn = e.target.closest('[data-jump-tab]');
  if (jumpBtn) {
    switchTab(jumpBtn.dataset.jumpTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

// ============================================================================
// TAB 1: OVERVIEW & GDD
// ============================================================================
function initOverviewTab() {
  const root = document.getElementById('panel-overview');
  let selectedFactionId = 'orelia';
  const forces = {
    orelia: [0, 0, 2, 3, 4], // Rifle x2 (180), Command (130), BTR (185), Tank (340) = 835 pts
    severia: [0, 0, 1, 3, 4] // Motor-Rifle x2 (170), Breach (125), BMP-9 (210), T-88B (360) = 865 pts
  };

  const moraleState = {
    cover: 45,
    incomingFire: 42,
    casualties: 1,
    officerNearby: true
  };

  root.innerHTML = `
    <section class="hero-card" aria-label="Contact Front: The Last Span Overview Hero">
      <img
        src="./assets/previews/hero-diorama.jpg"
        alt="Contact Front: The Last Span steep orthographic autumn steel bridge combat diorama"
        class="hero-bg"
      />
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="hero-content">
        <p class="eyebrow">PHASE 0 DESIGN BIBLE · MODERN SPIRITUAL SUCCESSOR TO CLOSE COMBAT II</p>
        <h1>${GAME_CONCEPT.title}</h1>
        <p class="hero-lead">${GAME_CONCEPT.tagline}</p>
        <p class="muted">${GAME_CONCEPT.subtitle}</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-jump-tab="play">
            ▶ PLAY SIVERSK BRIDGE (LIVE GAME)
          </button>
          <button type="button" class="btn" data-jump-tab="studio3d">
            Open 3D Models &amp; VFX Studio
          </button>
          <button type="button" class="btn" data-jump-tab="maps">
            Inspect Map 01: Siversk Bridge
          </button>
          <button type="button" class="btn" data-jump-tab="engine">
            Headless Sim Benchmark
          </button>
        </div>
      </div>
    </section>

    <section aria-label="Core Design Pillars">
      <div class="section-header">
        <div>
          <p class="eyebrow">FOUR DESIGN PILLARS</p>
          <h2>The Contact Front Formula</h2>
        </div>
        <span class="muted">Steep orthographic tabletop clarity + modern RTT tempo + headless deterministic core.</span>
      </div>
      <div class="card-grid" style="margin-block-start: var(--space-m);">
        ${GAME_CONCEPT.pillars
          .map(
            (p) => `
          <article class="panel-card">
            <div class="card-meta">
              <span class="badge badge-accent">${p.code}</span>
            </div>
            <h3>${p.title}</h3>
            <p class="muted">${p.summary}</p>
            <ul class="pill-list">
              ${p.specs.map((s) => `<li>${s}</li>`).join('')}
            </ul>
          </article>`
          )
          .join('')}
      </div>
    </section>

    <section id="faction-dossiers-section" aria-label="Faction Dossiers and Requisition Force Builder"></section>

    <section aria-label="Controls and Pacing Comparison">
      <div class="section-header">
        <div>
          <p class="eyebrow">30 YEARS OF RTT EVOLUTION</p>
          <h2>1997 Close Combat II vs Modern Fast-Paced RTT</h2>
        </div>
        <span class="muted">Keep the psychological grit and tactical depth — cut the friction.</span>
      </div>
      <div class="table-wrap" style="margin-block-start: var(--space-m);">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tactical Area</th>
              <th>1997 Close Combat II</th>
              <th>Contact Front (Modern Fast-Paced RTT)</th>
            </tr>
          </thead>
          <tbody>
            ${GAME_CONCEPT.controlsComparison
              .map(
                (row) => `
              <tr>
                <td><strong>${row.area}</strong></td>
                <td class="muted">${row.cc1997}</td>
                <td>${row.modern}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section aria-label="Simulation Systems and Morale Widget">
      <div class="section-header">
        <div>
          <p class="eyebrow">INDIVIDUAL SOLDIER SIMULATION</p>
          <h2>Psychology, Stamina, Ammo &amp; Ballistics</h2>
        </div>
        <span class="muted">Every soldier runs a 4 Hz psychological &amp; physical state machine.</span>
      </div>

      <div class="card-grid-2" style="margin-block-start: var(--space-m);">
        ${SIMULATION_SYSTEMS.map(
          (sys) => `
          <article class="panel-card">
            <div class="card-meta">
              <h3>${sys.name}</h3>
              <span class="badge">${sys.ccHeritage}</span>
            </div>
            <ul class="pill-list">
              ${sys.states.map((st) => `<li>${st}</li>`).join('')}
            </ul>
            <p class="muted">${sys.mechanics}</p>
          </article>`
        ).join('')}
      </div>

      <div id="morale-widget" class="panel-card is-primary" style="margin-block-start: var(--space-m);"></div>
    </section>
  `;

  const factionSection = root.querySelector('#faction-dossiers-section');
  const moraleWidget = root.querySelector('#morale-widget');

  function renderFactionSection() {
    const faction = FACTIONS.find((f) => f.id === selectedFactionId) || FACTIONS[0];
    const badgeClass = faction.id === 'orelia' ? 'badge-orelia' : 'badge-severia';
    const pickedIndices = forces[faction.id];
    const spent = pickedIndices.reduce((sum, idx) => sum + faction.units[idx].cost, 0);
    const remaining = BUDGET_CAP - spent;
    const pctUsed = Math.min(100, Math.round((spent / BUDGET_CAP) * 100));

    // Group picked units by index for compact requisition chips
    const counts = new Map();
    pickedIndices.forEach((idx) => counts.set(idx, (counts.get(idx) || 0) + 1));

    factionSection.innerHTML = `
      <div class="section-header">
        <div>
          <p class="eyebrow">FACTION DOSSIERS &amp; 1,000-PT REQUISITION BUILDER</p>
          <h2>Near-Peer Combined Arms Rosters</h2>
        </div>
        <div class="chip-row" role="group" aria-label="Select faction dossier">
          ${FACTIONS.map(
            (f) => `
            <button
              type="button"
              class="chip ${f.id === selectedFactionId ? 'is-active' : ''}"
              data-select-faction="${f.id}"
            >
              ${f.name} (${f.shortName})
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="panel-card is-primary" style="margin-block-start: var(--space-m);">
        <div class="card-meta">
          <div class="card-meta">
            <span class="badge ${badgeClass}">${faction.shortName}</span>
            <h3>${faction.name}</h3>
            <span class="muted">${faction.fullMilitary}</span>
          </div>
          <span class="badge">${faction.iffColor}</span>
        </div>

        <div class="card-grid">
          <div class="metric-box">
            <span>TACTICAL DOCTRINE</span>
            <p class="muted" style="font-size: var(--text-sm);">${faction.doctrine}</p>
          </div>
          <div class="metric-box">
            <span>MORALE TRAIT</span>
            <p style="font-size: var(--text-sm);">${faction.moraleTrait}</p>
          </div>
          <div class="metric-box">
            <span>CAMOUFLAGE &amp; IFF READABILITY</span>
            <p class="muted" style="font-size: var(--text-sm);">${faction.camo}</p>
          </div>
        </div>
      </div>

      <div class="panel-card" style="margin-block-start: var(--space-m);">
        <div class="card-meta">
          <div>
            <p class="eyebrow">PRE-BATTLE FORCE SELECTION (${faction.shortName})</p>
            <h3>Requisition Budget: <span id="req-spent">${spent}</span> / ${BUDGET_CAP} pts
              <span class="muted" style="font-size: var(--text-sm); font-weight: 500;">(${remaining} pts remaining · ${pickedIndices.length} units)</span>
            </h3>
          </div>
          <div class="chip-row">
            <button type="button" class="chip" data-force-action="preset">Load Balanced Battlegroup</button>
            <button type="button" class="chip" data-force-action="clear">Clear Force</button>
          </div>
        </div>

        <div class="morale-meter-bar" role="progressbar" aria-valuenow="${spent}" aria-valuemin="0" aria-valuemax="${BUDGET_CAP}" aria-label="Requisition budget used">
          <div class="morale-meter-fill" style="inline-size: ${pctUsed}%; background: ${faction.accentVar};"></div>
        </div>

        <div class="chip-row" aria-label="Selected battlegroup units">
          ${
            counts.size === 0
              ? '<span class="muted" style="font-size: var(--text-sm);">No units requisitioned yet — click "+ Add" in the roster below to assemble your platoon.</span>'
              : Array.from(counts.entries())
                  .map(([unitIdx, qty]) => {
                    const u = faction.units[unitIdx];
                    return `
                      <button
                        type="button"
                        class="chip is-active"
                        data-remove-unit="${unitIdx}"
                        title="Click to remove one ${u.name}"
                      >
                        ${qty}× ${u.name} (${u.cost * qty}pt) ×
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
                <th>Armament &amp; Tactical Notes</th>
                <th>Armor / Ammo</th>
                <th>Morale</th>
                <th>Cost</th>
                <th>Force Builder</th>
              </tr>
            </thead>
            <tbody>
              ${faction.units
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
                      <div class="muted" style="font-size: var(--text-xs); margin-block-start: 0.2rem;">${u.notes}</div>
                    </td>
                    <td>
                      <div>${u.armor}</div>
                      <div class="muted" style="font-size: var(--text-xs);">${u.ammo}</div>
                    </td>
                    <td class="num">${u.morale}</td>
                    <td class="num"><strong>${u.cost} pt</strong></td>
                    <td class="num">
                      <button
                        type="button"
                        class="btn ${canAfford ? 'btn-primary' : ''}"
                        data-add-unit="${idx}"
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

    factionSection.querySelectorAll('[data-select-faction]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedFactionId = btn.dataset.selectFaction;
        renderFactionSection();
      });
    });

    factionSection.querySelectorAll('[data-add-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.addUnit);
        const unit = faction.units[idx];
        const currentSpent = forces[faction.id].reduce((s, i) => s + faction.units[i].cost, 0);
        if (unit && currentSpent + unit.cost <= BUDGET_CAP) {
          forces[faction.id].push(idx);
          renderFactionSection();
        }
      });
    });

    factionSection.querySelectorAll('[data-remove-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeUnit);
        const pos = forces[faction.id].lastIndexOf(idx);
        if (pos !== -1) {
          forces[faction.id].splice(pos, 1);
          renderFactionSection();
        }
      });
    });

    factionSection.querySelectorAll('[data-force-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.forceAction === 'clear') {
          forces[faction.id] = [];
        } else {
          forces[faction.id] = faction.id === 'orelia' ? [0, 0, 2, 3, 4] : [0, 0, 1, 3, 4];
        }
        renderFactionSection();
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
    let behavior = 'Full obedience. Executes Move, Assault, and Ambush orders crisply with steady aim.';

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
      behavior = 'Soldiers hug the dirt and refuse to advance out of cover; only Sneak/Fallback or return fire possible.';
    } else if (moraleScore < 72) {
      mentalState = 'Cowering';
      signalColor = 'var(--signal-warn)';
      fireEff = '75% (Reduced)';
      behavior = 'Taking heavy near-misses; reduced fire cadence and slower bound speed until fire lifts.';
    }

    return { moraleScore, suppression, mentalState, signalColor, fireEff, behavior };
  }

  function mountMoraleWidget() {
    moraleWidget.innerHTML = `
      <div class="card-meta">
        <div>
          <p class="eyebrow">INTERACTIVE MORALE &amp; SUPPRESSION LAB</p>
          <h3>Live Soldier Psychology Simulator</h3>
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
            <span>Command Aura</span>
            <strong id="morale-officer-val">Active (+35%)</strong>
          </label>
          <button type="button" id="morale-officer-toggle" class="chip is-active">
            Officer Nearby: YES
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
      offVal.textContent = moraleState.officerNearby ? 'Active (+35%)' : 'None';
      offBtn.classList.toggle('is-active', moraleState.officerNearby);
      offBtn.textContent = `Officer Nearby: ${moraleState.officerNearby ? 'YES' : 'NO'}`;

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

  renderFactionSection();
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
        <p class="eyebrow">INTERACTIVE WEBGL TURNTABLE &amp; CUSTOM GLSL SHADER SANDBOX</p>
        <h2>3D Models, Building Cutaways &amp; Combat VFX</h2>
      </div>
      <span class="muted">Drag to orbit · Scroll to zoom · Shift+Click or Double-Click ground to detonate artillery</span>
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
          <span class="vfx-bar-label">WEBGL SHADER VFX</span>
          <button type="button" class="btn btn-danger" id="btn-artillery-blast">
            Detonate 120mm Artillery
          </button>
          <button type="button" class="btn btn-primary" id="btn-gunfire-burst">
            Fire Autocannon Burst
          </button>
          <button type="button" class="chip" id="btn-auto-rotate">
            Auto-Rotate: OFF
          </button>
        </div>

        <div class="panel-card">
          <div class="card-meta">
            <div>
              <p class="eyebrow">RENDER PIPELINE &amp; CAMERA PRESETS</p>
              <strong style="font-size: var(--text-sm);">Test Full 3D PBR vs "Rendered-Down" CC2 Orthographic</strong>
            </div>
            <div class="chip-row" role="group" aria-label="Render mode toggle">
              <button type="button" class="chip is-active" data-render-mode="studio">Full 3D PBR Studio</button>
              <button type="button" class="chip" data-render-mode="cc2">Rendered-Down CC2 Classic</button>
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
          <p class="eyebrow">ASSET SETS (${STUDIO_ASSETS.length} MODULAR DIORAMAS)</p>
          <div class="asset-picker-grid" id="asset-picker-grid">
            ${STUDIO_ASSETS.map(
              (a) => `
              <button type="button" class="asset-btn ${a.id === studioUiState.asset ? 'is-active' : ''}" data-studio-asset="${a.id}">
                <strong>${a.name}</strong>
                <span>${a.category} · ${a.polyBudget}</span>
              </button>`
            ).join('')}
          </div>
        </div>

        <div class="panel-card" id="studio-context-controls"></div>
      </aside>
    </div>

    <section aria-label="WebGL Shader VFX Specifications">
      <div class="section-header">
        <div>
          <p class="eyebrow">CUSTOM GLSL SHADER SPECS</p>
          <h3>Explosion, Reactive Armor &amp; Ballistic Suppression VFX</h3>
        </div>
      </div>
      <div class="card-grid" style="margin-block-start: var(--space-m);">
        ${GAME_CONCEPT.vfxSpecs
          .map(
            (v) => `
          <article class="panel-card">
            <span class="badge badge-accent">${v.shader}</span>
            <h4>${v.name}</h4>
            <p class="muted" style="font-size: var(--text-sm);">${v.details}</p>
          </article>`
          )
          .join('')}
      </div>
    </section>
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
    if (studioInstance) {
      try {
        studioInstance.dispose?.();
      } catch {
        // ignore disposal errors on broken context
      }
      studioInstance = null;
      window.__studio3d = null;
    }
    // Replace canvas element so browsers clear any previously failed WebGL context state
    const oldCanvas = document.getElementById('studio-canvas');
    if (oldCanvas && oldCanvas.parentElement) {
      const freshCanvas = document.createElement('canvas');
      freshCanvas.id = 'studio-canvas';
      freshCanvas.setAttribute('aria-label', 'Interactive 3D asset and WebGL shader viewport');
      oldCanvas.replaceWith(freshCanvas);
    }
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
      `${err?.message || 'Could not create a WebGL context.'} Ensure WebGL / Hardware Acceleration is enabled in your browser and reload via http://127.0.0.1:4173.`
    );
    return null;
  }
}

function syncStudioControls() {
  const root = document.getElementById('panel-studio3d');
  if (!root) return;

  const assetMeta = STUDIO_ASSETS.find((a) => a.id === studioUiState.asset) || STUDIO_ASSETS[0];

  root.querySelector('#studio-hud-asset').textContent = `${assetMeta.name} · ${assetMeta.polyBudget}`;
  root.querySelector('#studio-hud-mode').textContent =
    studioUiState.renderMode === 'cc2' ? 'RENDERED-DOWN CC2 ORTHO (0.55× PIXEL)' : 'FULL 3D PBR STUDIO';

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
  ctxPanel.innerHTML = `
    <p class="eyebrow">ACTIVE ASSET INSPECTOR</p>
    <h3>${assetMeta.name}</h3>
    <p class="muted" style="font-size: var(--text-sm);">${assetMeta.description}</p>
    <dl class="stat-list">
      <div><dt>Category</dt><dd>${assetMeta.category}</dd></div>
      <div><dt>Poly Budget</dt><dd>${assetMeta.polyBudget}</dd></div>
      <div><dt>World Scale</dt><dd>${assetMeta.scale}</dd></div>
    </dl>

    ${
      assetMeta.hasFaction
        ? `
      <div>
        <p class="eyebrow" style="margin-block-end: 0.4rem;">FACTION CAMO &amp; IFF PALETTE</p>
        <div class="chip-row" role="group" aria-label="Asset faction palette">
          <button type="button" class="chip ${studioUiState.faction === 'orelia' ? 'is-active' : ''}" data-studio-faction="orelia">
            Orelia (OTF Amber)
          </button>
          <button type="button" class="chip ${studioUiState.faction === 'severia' ? 'is-active' : ''}" data-studio-faction="severia">
            Severia (SGA Crimson)
          </button>
        </div>
      </div>`
        : ''
    }

    ${
      assetMeta.hasPoses
        ? `
      <div>
        <p class="eyebrow" style="margin-block-end: 0.4rem;">INFANTRY TACTICAL POSE</p>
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
        <p class="eyebrow" style="margin-block-end: 0.4rem;">BUILDING CUTAWAY &amp; DESTRUCTION STATE</p>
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
        <p class="eyebrow" style="margin-block-end: 0.4rem;">TACTICAL FOREST VISIBILITY</p>
        <div class="chip-row" role="group" aria-label="Forest canopy fade">
          <button type="button" class="chip ${!studioUiState.canopyFade ? 'is-active' : ''}" data-canopy-fade="false">
            Solid Autumn Canopy
          </button>
          <button type="button" class="chip ${studioUiState.canopyFade ? 'is-active' : ''}" data-canopy-fade="true">
            Canopy Fade (Reveal Ambush)
          </button>
        </div>
      </div>`
        : ''
    }
  `;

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
        <p class="eyebrow">ART DIRECTION &amp; PRODUCTION SHEETS (6 HIGH-RES PLATES)</p>
        <h2>Concept Art &amp; Orthographic Reference Gallery</h2>
      </div>
      <span class="muted">Click any plate to inspect fullscreen in the studio lightbox.</span>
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
            <img src="${sheet.src}" alt="${sheet.title}" />
          </button>
          <div class="gallery-body">
            <div class="card-meta">
              <span class="badge badge-accent">${sheet.tag}</span>
              <button type="button" class="chip" data-lightbox-idx="${idx}">Fullscreen</button>
            </div>
            <h3>${sheet.title}</h3>
            <p class="muted" style="font-size: var(--text-sm);">${sheet.notes}</p>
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
  let globalTiled = false;
  const perCardTiled = Object.fromEntries(TERRAIN_MATERIALS.map((m) => [m.id, false]));

  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">PROCEDURAL TERRAIN &amp; MOVEMENT COST LAB</p>
        <h2>Roads, Mud Ruts, Forests &amp; Destructible Surfaces</h2>
      </div>
      <div class="chip-row" role="group" aria-label="Global texture tiling mode">
        <button type="button" class="chip is-active" data-global-tile="false">All 1×1 Detail</button>
        <button type="button" class="chip" data-global-tile="true">All 3×3 Tile Check</button>
      </div>
    </div>

    <div class="card-grid-2" id="texture-cards-grid">
      ${TERRAIN_MATERIALS.map(
        (mat) => `
        <article class="texture-card" data-mat-card="${mat.id}">
          <div class="card-meta">
            <span class="badge badge-accent">${mat.category}</span>
            <div class="chip-row" role="group" aria-label="${mat.name} tiling">
              <button type="button" class="chip is-active" data-card-tile="${mat.id}:false">1×1 Detail</button>
              <button type="button" class="chip" data-card-tile="${mat.id}:true">3×3 Tile Check</button>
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
          <p class="eyebrow">STUDIO PAINTED MATERIAL ATLAS</p>
          <h3>Reference Terrain Sheet (Asphalt · Mud · Cobblestone · Birch · Rubble · River)</h3>
        </div>
        <button type="button" class="btn" id="btn-open-terrain-atlas">Inspect Fullscreen</button>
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
      btn.classList.toggle('is-active', (flag === 'true') === perCardTiled[matId]);
    });
  }

  function drawAllMaterials() {
    TERRAIN_MATERIALS.forEach((m) => drawMaterial(m.id));
    root.querySelectorAll('[data-global-tile]').forEach((btn) => {
      btn.classList.toggle('is-active', (btn.dataset.globalTile === 'true') === globalTiled);
    });
  }

  root.querySelectorAll('[data-global-tile]').forEach((btn) => {
    btn.addEventListener('click', () => {
      globalTiled = btn.dataset.globalTile === 'true';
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
    });
  });

  const terrainSheet = CONCEPT_SHEETS.find((s) => s.id === 'terrain-textures');
  root.querySelector('#btn-open-terrain-atlas').addEventListener('click', () => openLightbox(terrainSheet));
  root.querySelector('#thumb-terrain-atlas').addEventListener('click', () => openLightbox(terrainSheet));

  drawAllMaterials();
}

// ============================================================================
// TAB 5: MAPS (1 OF 3)
// ============================================================================
function initMapsTab() {
  const root = document.getElementById('panel-maps');
  initMapPlanner(root);
}

// ============================================================================
// TAB 6: HEADLESS ENGINE & ROADMAP
// ============================================================================
function initEngineTab() {
  const root = document.getElementById('panel-engine');
  const { headlessArchitecture, pipeline, techComparison, roadmap } = ARCHITECTURE_STACK;

  const simConfig = {
    oreliaUsesSmoke: true,
    severiaHeavyArmor: true,
    baseSeed: 2026
  };

  root.innerHTML = `
    <div class="section-header">
      <div>
        <p class="eyebrow">100% HEADLESS DETERMINISTIC STATE MACHINE</p>
        <h2>Zero-DOM Core, Monte-Carlo Balance &amp; Tech Stack</h2>
      </div>
      <span class="muted">Renderer = read-only WebGL view consuming deterministic SimEvents.</span>
    </div>

    <div class="panel-card is-primary">
      <p class="eyebrow">CORE TRANSITION CONTRACT</p>
      <pre class="code-block">${headlessArchitecture.formula}</pre>
      <div class="card-grid-2">
        ${headlessArchitecture.principles
          .map(
            (pr) => `
          <div class="metric-box">
            <strong style="font-size: var(--text-base);">${pr.title}</strong>
            <p class="muted" style="font-size: var(--text-sm);">${pr.detail}</p>
          </div>`
          )
          .join('')}
      </div>
      <p class="eyebrow" style="margin-block-start: var(--space-xs);">SERIALIZABLE GAMESTATE SNAPSHOT</p>
      <pre class="code-block">${headlessArchitecture.stateTree}</pre>
    </div>

    <section id="headless-runner-card" class="panel-card is-primary" aria-label="Live Headless Monte-Carlo Runner">
      <div class="card-meta">
        <div>
          <p class="eyebrow">LIVE HEADLESS MONTE-CARLO BENCHMARK (SRC/HEADLESSSIM.JS)</p>
          <h3>Siversk Bridge Automated Balance Sweeper</h3>
        </div>
        <span class="badge badge-accent" id="sim-seed-badge">SEED: ${simConfig.baseSeed}</span>
      </div>

      <div class="vfx-bar">
        <span class="vfx-bar-label">DOCTRINE ASSUMPTIONS</span>
        <button type="button" class="chip is-active" id="toggle-orelia-smoke">
          Orelia Uses Smoke: ON
        </button>
        <button type="button" class="chip is-active" id="toggle-severia-armor">
          Severia Heavy Armor: ON
        </button>
        <button type="button" class="btn btn-primary" id="btn-run-1000">
          Run 1,000 Battles
        </button>
        <button type="button" class="btn" id="btn-run-5000">
          Run 5,000 Battles
        </button>
      </div>

      <div id="sim-results-output"></div>
    </section>

    <section aria-label="3D Render-Down Visual Pipeline">
      <div class="section-header">
        <div>
          <p class="eyebrow">VISUAL TARGET ARCHITECTURE</p>
          <h3>4-Step "3D Rendered-Down" Pipeline</h3>
        </div>
      </div>
      <div class="card-grid-2" style="margin-block-start: var(--space-m);">
        ${pipeline
          .map(
            (st) => `
          <article class="panel-card">
            <div class="card-meta">
              <span class="badge badge-accent">STEP ${st.step}</span>
            </div>
            <h4>${st.title}</h4>
            <p class="muted" style="font-size: var(--text-sm);">${st.detail}</p>
          </article>`
          )
          .join('')}
      </div>
    </section>

    <section aria-label="Technology Stack Decisions">
      <div class="section-header">
        <div>
          <p class="eyebrow">TECHNOLOGY DECISIONS</p>
          <h3>Dual-Target Engine &amp; Multiplayer Stack</h3>
        </div>
      </div>
      <div class="card-grid-2" style="margin-block-start: var(--space-m);">
        ${techComparison
          .map(
            (tc) => `
          <article class="panel-card">
            <span class="badge">${tc.label}</span>
            <h4>${tc.choice}</h4>
            <p class="muted" style="font-size: var(--text-sm);">${tc.why}</p>
          </article>`
          )
          .join('')}
      </div>
    </section>

    <section aria-label="Production Roadmap">
      <div class="section-header">
        <div>
          <p class="eyebrow">EXECUTION SCHEDULE</p>
          <h3>4-Phase Production Roadmap</h3>
        </div>
      </div>
      <div class="card-grid" style="margin-block-start: var(--space-m);">
        ${roadmap
          .map(
            (rm) => `
          <article class="panel-card ${rm.status === 'done' || rm.status === 'next' ? 'is-primary' : ''}">
            <div class="card-meta">
              <span class="badge ${rm.status === 'done' || rm.status === 'next' ? 'badge-accent' : ''}">
                ${rm.phase} · ${rm.status.toUpperCase()}
              </span>
              <span class="muted" style="font-size: var(--text-xs);">${rm.duration}</span>
            </div>
            <h4>${rm.name}</h4>
            <ul class="bullet-list">
              ${rm.deliverables.map((d) => `<li>${d}</li>`).join('')}
            </ul>
          </article>`
          )
          .join('')}
      </div>
    </section>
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
          <span>AVG EXPLOSIONS / MATCH</span>
          <strong>${res.avgExplosions}</strong>
        </div>
        <div class="metric-box">
          <span>DETERMINISTIC FNV HASH</span>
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
    smokeBtn.textContent = `Orelia Uses Smoke: ${simConfig.oreliaUsesSmoke ? 'ON' : 'OFF'}`;
    executeBatch(1000);
  });

  armorBtn.addEventListener('click', () => {
    simConfig.severiaHeavyArmor = !simConfig.severiaHeavyArmor;
    armorBtn.classList.toggle('is-active', simConfig.severiaHeavyArmor);
    armorBtn.textContent = `Severia Heavy Armor: ${simConfig.severiaHeavyArmor ? 'ON' : 'OFF'}`;
    executeBatch(1000);
  });

  run1000Btn.addEventListener('click', () => executeBatch(1000));
  run5000Btn.addEventListener('click', () => executeBatch(5000));

  // Initial deterministic run so results are immediately visible
  executeBatch(1000);
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
initOverviewTab();
initStudioTabMarkup();
initGalleryTab();
initTexturesTab();
initMapsTab();
initEngineTab();

const initialHashTab = window.location.hash.replace(/^#/, '');
if (initialHashTab && tabPanels.some((p) => p.dataset.panel === initialHashTab)) {
  switchTab(initialHashTab, { updateHash: false });
}

window.addEventListener('hashchange', () => {
  const hashTab = window.location.hash.replace(/^#/, '');
  if (hashTab && hashTab !== activeTab) {
    switchTab(hashTab, { updateHash: false });
  }
});
