import { MAPS } from './data.js';

export function initMapPlanner(rootEl) {
  const map01 = MAPS[0];
  let selectedVl = map01.vls[0];
  const layers = {
    vls: true,
    deploy: true,
    sightlines: true,
    flanks: true,
    contours: false
  };

  function render() {
    rootEl.innerHTML = `
      <div class="map-workspace">
        <div class="map-stage-panel">
          <div class="map-toolbar">
            <div class="map-toolbar-title">
              <span class="badge badge-accent">${map01.code}</span>
              <strong>${map01.name}</strong>
              <span class="muted">${map01.size}</span>
            </div>
            <div class="layer-toggles" role="group" aria-label="Tactical map overlays">
              ${[
                ['vls', 'Victory Locations'],
                ['deploy', 'Deployment Zones'],
                ['sightlines', 'ATGM Killzones'],
                ['flanks', 'Flank Corridors'],
                ['contours', 'Elevation']
              ]
                .map(
                  ([key, label]) => `
                <button type="button" class="chip ${layers[key] ? 'is-active' : ''}" data-layer="${key}">
                  ${label}
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="map-canvas-wrap">
            <img
              src="./assets/previews/map01-tactical-overview.jpg"
              alt="Top-down tactical overview map of Siversk Steel Bridge"
              class="map-bg-img"
            />
            <svg class="map-svg-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              ${
                layers.deploy
                  ? `
                <!-- North Deployment: Severian Guards (Crimson) -->
                <rect x="2" y="2" width="96" height="15" rx="1" fill="oklch(0.56 0.19 25 / 0.22)" stroke="oklch(0.68 0.2 25 / 0.85)" stroke-width="0.35" stroke-dasharray="1.6 1" />
                <text x="5" y="10.5" fill="oklch(0.92 0.08 25)" font-size="2.3" font-weight="700" font-family="monospace">NORTH SETUP — SEVERIAN GUARDS (SGA)</text>

                <!-- South Deployment: Orelian Forces (Amber) -->
                <rect x="2" y="83" width="96" height="15" rx="1" fill="oklch(0.78 0.15 84 / 0.20)" stroke="oklch(0.84 0.16 84 / 0.85)" stroke-width="0.35" stroke-dasharray="1.6 1" />
                <text x="5" y="92.5" fill="oklch(0.95 0.08 84)" font-size="2.3" font-weight="700" font-family="monospace">SOUTH SETUP — ORELIAN FORCES (OTF)</text>
              `
                  : ''
              }

              ${
                layers.contours
                  ? `
                <!-- Northeast wooded hill ridge contours -->
                <ellipse cx="86" cy="20" rx="18" ry="16" fill="none" stroke="oklch(0.86 0.08 110 / 0.45)" stroke-width="0.28" stroke-dasharray="0.9 0.7" />
                <ellipse cx="89" cy="17" rx="11" ry="10" fill="none" stroke="oklch(0.86 0.08 110 / 0.65)" stroke-width="0.3" />
                <text x="81" y="13" fill="oklch(0.92 0.08 110)" font-size="2" font-family="monospace">+18m RIDGE</text>
                <text x="61" y="75" fill="oklch(0.92 0.08 110)" font-size="1.9" font-family="monospace">+16m SILO</text>
              `
                  : ''
              }

              ${
                layers.sightlines
                  ? `
                <!-- Primary ATGM & MG Killzones across bridge -->
                <polygon points="41,23 55,53 45,53" fill="oklch(0.65 0.21 28 / 0.22)" stroke="oklch(0.72 0.2 28 / 0.7)" stroke-width="0.24" />
                <polygon points="65,68 46,51 54,51" fill="oklch(0.82 0.16 84 / 0.22)" stroke="oklch(0.84 0.16 84 / 0.75)" stroke-width="0.24" />
                <line x1="84" y1="24" x2="65" y2="68" stroke="oklch(0.74 0.18 28 / 0.75)" stroke-width="0.3" stroke-dasharray="1.2 0.8" />
              `
                  : ''
              }

              ${
                layers.flanks
                  ? `
                <!-- West Rail Trestle Infantry/BMP Flank -->
                <path d="M 14 84 C 12 68, 12 58, 13 42 C 14 28, 22 24, 34 23" fill="none" stroke="oklch(0.78 0.14 195 / 0.85)" stroke-width="0.55" stroke-dasharray="1.5 1" />
                <!-- Central Armored Spearhead -->
                <path d="M 50 84 L 50 36" fill="none" stroke="oklch(0.86 0.15 84 / 0.8)" stroke-width="0.6" stroke-dasharray="2 1" />
                <!-- East Ridge Armor Overwatch -->
                <path d="M 85 16 C 84 26, 76 30, 56 34" fill="none" stroke="oklch(0.68 0.19 25 / 0.8)" stroke-width="0.5" stroke-dasharray="1.5 1" />
              `
                  : ''
              }
            </svg>

            ${
              layers.vls
                ? `
              <div class="vl-pins-layer">
                ${map01.vls
                  .map(
                    (vl, idx) => `
                  <button
                    type="button"
                    class="vl-pin ${selectedVl.id === vl.id ? 'is-selected' : ''}"
                    style="inset-inline-start: ${vl.x}%; inset-block-start: ${vl.y}%;"
                    data-vl="${vl.id}"
                    aria-label="Inspect Victory Location ${vl.name}"
                  >
                    <span class="vl-pin-num">${idx + 1}</span>
                    <span class="vl-pin-label">${vl.name}</span>
                  </button>`
                  )
                  .join('')}
              </div>`
                : ''
            }
          </div>
        </div>

        <aside class="map-inspector">
          <div class="panel-card">
            <p class="eyebrow">SELECTED VICTORY LOCATION</p>
            <h3>${selectedVl.name}</h3>
            <dl class="stat-list">
              <div><dt>Score Value</dt><dd>${selectedVl.value}</dd></div>
              <div><dt>Elevation</dt><dd>${selectedVl.elevation}</dd></div>
              <div><dt>Cover Profile</dt><dd>${selectedVl.cover}</dd></div>
            </dl>
            <p class="inspector-note">${selectedVl.notes}</p>
          </div>

          <div class="panel-card">
            <p class="eyebrow">ALL 6 OBJECTIVES ON SIVERSK BRIDGE</p>
            <div class="vl-list">
              ${map01.vls
                .map(
                  (vl, idx) => `
                <button type="button" class="vl-row ${selectedVl.id === vl.id ? 'is-selected' : ''}" data-vl="${vl.id}">
                  <span class="vl-row-badge">VL${idx + 1}</span>
                  <span class="vl-row-name">${vl.name}</span>
                  <span class="vl-row-pts">${vl.value.split(' ')[0]}pt</span>
                </button>`
                )
                .join('')}
            </div>
          </div>
        </aside>
      </div>

      <section class="planned-maps-section">
        <div class="section-header">
          <div>
            <p class="eyebrow">THE REAL THREE — MULTIPLAYER MAP POOL</p>
            <h3>Map 01 Vertical Slice + Maps 02 & 03 Planned</h3>
          </div>
          <span class="muted">Start with Siversk Bridge to lock gameplay feel, then expand to 3 distinct theaters.</span>
        </div>
        <div class="card-grid">
          ${MAPS.map(
            (m) => `
            <article class="panel-card map-brief-card ${m.id === 'map01' ? 'is-primary' : ''}">
              <div class="card-meta">
                <span class="badge ${m.id === 'map01' ? 'badge-accent' : ''}">${m.code}</span>
                <span class="muted">${m.size}</span>
              </div>
              <h4>${m.name}</h4>
              <p class="muted">${m.subtitle}</p>
              <p>${m.summary}</p>
              ${
                m.highlights
                  ? `<ul class="bullet-list">${m.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>`
                  : `<ul class="bullet-list">
                      <li>6 Victory Locations centered on the riveted steel crossing</li>
                      <li>Multi-story Khrushchyovka cutaway combat + Grain Silo overwatch</li>
                      <li>Weather: ${m.weather}</li>
                    </ul>`
              }
            </article>`
          ).join('')}
        </div>
      </section>
    `;

    rootEl.querySelectorAll('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.layer;
        layers[key] = !layers[key];
        render();
      });
    });

    rootEl.querySelectorAll('[data-vl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = map01.vls.find((v) => v.id === btn.dataset.vl);
        if (found) {
          selectedVl = found;
          render();
        }
      });
    });
  }

  render();
}
