import {
  MAP_BOUNDS,
  getRiverZCenter,
  INITIAL_FORESTS
} from './mapData.js';
import {
  SIM_TICK_RATE,
  UNIT_CATALOG,
  PRESET_LOADOUTS,
  createGameState,
  applyLoadoutToFaction,
  stepGameState,
  getCoverPreviewSpots,
  computeStateHash,
  createReplayRecorder,
  stepReplayPlayback
} from './simCore.js';
import { computeAiCommands } from './aiCommander.js';
import { BattleRenderer } from './battleRenderer.js';
import { CombatAudio } from './combatAudio.js';

const BUDGET_CAP = 1200;
const LOCKSTEP_DELAY_TICKS = 2;
const MATCH_DURATION_SEC = 15 * 60;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function formatClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getMoraleTone(moraleState) {
  const s = String(moraleState || 'Stable').toLowerCase();
  if (s === 'stable' || s === 'berserk') return 'var(--signal-good)';
  if (s === 'cowering' || s === 'pinned') return 'var(--signal-warn)';
  return 'var(--signal-danger)';
}

function getVls(state) {
  return state?.vls || state?.victoryLocations || [];
}

function getSupportCharges(state, faction) {
  const om = state?.factions?.[faction]?.offmap || state?.support?.[faction] || state?.offmap?.[faction] || {};
  return {
    he: om.he ?? om.heCharges ?? 0,
    smoke: om.smoke ?? om.smokeCharges ?? 0,
    heCooldown: om.heCooldown ?? 0,
    smokeCooldown: om.smokeCooldown ?? 0
  };
}

function formatCatalogSummary(u) {
  if (!u) return '';
  if (u.category === 'support') {
    const kind = u.supportKind === 'he' ? 'Heavy HE Salvo' : 'Smoke Screen';
    return `+${u.charges || 2}× ${kind} Missions`;
  }
  if (u.isVehicle) {
    const arm = u.armor ? `F${u.armor.front}/S${u.armor.side}/R${u.armor.rear}mm` : 'Armored';
    const era = u.eraBlocks ? ` · ${u.eraBlocks} ERA` : '';
    return `${arm}${era} · ${u.mobility}`;
  }
  const bits = [`${u.squadSize || 1}-man`];
  if (u.atgmAmmo) bits.push(`${u.atgmAmmo} ATGM`);
  if (u.breachCharges) bits.push(`${u.breachCharges} Thermo`);
  if (u.hasReconDrone) bits.push('Recon Drone');
  if (u.isOfficer) bits.push('Officer Aura');
  if (u.smokeCharges) bits.push(`${u.smokeCharges} Smoke`);
  return bits.join(' · ');
}

function getUnitCatalogEntry(faction, typeId) {
  const list = UNIT_CATALOG?.[faction] || [];
  return list.find((u) => u.id === typeId || u.typeId === typeId) || null;
}

export function initPlayableGame(rootEl) {
  let isActive = false;
  let rafId = null;
  let lastFrameMs = 0;
  let accumulator = 0;

  // Game configuration & session state
  let mode = 'ai'; // 'ai' | 'mp' | 'replay'
  let playerFaction = 'orelia';
  let simSpeed = 1;
  let paused = false;
  let renderStyle = 'pbr'; // 'pbr' | 'cc2'
  let cutawayAll = false;
  let targetingMode = null; // null | 'ATTACK_MOVE' | 'ASSAULT' | 'SMOKE' | 'OFFMAP_HE' | 'OFFMAP_SMOKE'
  let briefingOpen = true;
  let aarShown = false;

  const loadouts = {
    orelia: [...(PRESET_LOADOUTS?.orelia || [])],
    severia: [...(PRESET_LOADOUTS?.severia || [])]
  };

  let state = null;
  let selectedUnitIds = new Set();
  let primarySelectedId = null;
  const controlGroups = new Map(); // '1'..'9' -> string[]

  // Replay state
  let replayRecorder = null;
  let lastFinishedReplay = null;
  let activeReplay = null;
  let replayTargetTick = 0;

  // Pending commands for next local tick
  let pendingLocalCmds = [];

  // Radio log & minimap blast flashes
  const radioFeed = [];
  const minimapFlashes = [];

  // Lockstep Multiplayer WebSocket state
  const mp = {
    ws: null,
    status: 'Disconnected',
    roomCode: 'BRIDGE-1',
    isHost: false,
    seed: 2026,
    players: { orelia: false, severia: false },
    ready: { orelia: false, severia: false },
    remoteLoadouts: { orelia: null, severia: null },
    localSentUpToTick: -1,
    localCmdsByTick: new Map(),
    remoteCmdsByTick: new Map(),
    remoteHashesByTick: new Map(),
    waitingForPeer: false
  };

  // --- Build DOM Shell ---
  rootEl.innerHTML = `
    <div class="game-shell" id="game-shell">
      <div class="game-canvas-host" id="game-canvas-host">
        <canvas id="game-battle-canvas" aria-label="Contact Front: The Last Span — Siversk Steel Bridge 3D Battlefield"></canvas>
        <div id="game-error-banner" class="viewport-error-banner" role="alert" hidden>
          <div class="viewport-error-card">
            <span class="badge" style="border-color: var(--signal-danger); color: var(--signal-danger);">BATTLEFIELD RENDER ERROR</span>
            <h3 id="game-error-title">WebGL Battlefield Unavailable</h3>
            <p id="game-error-detail" class="muted" style="font-size: var(--text-sm);"></p>
            <button type="button" class="btn btn-primary" id="btn-retry-game-renderer">Retry Renderer</button>
          </div>
        </div>
      </div>

      <div class="game-hud-layer" id="game-hud-layer">
        <!-- Top HUD Bar -->
        <div class="game-hud-top">
          <div class="hud-cluster hud-interactive">
            <span class="badge badge-accent" id="hud-phase-badge">DEPLOY</span>
            <div class="hud-score-bar" aria-label="Victory points and battle clock">
              <strong style="color: var(--faction-orelia);" id="hud-score-orelia">OTF 0</strong>
              <div class="hud-tug-track" aria-hidden="true">
                <div id="hud-tug-orelia" style="inline-size: 50%; background: var(--faction-orelia);"></div>
                <div id="hud-tug-severia" style="inline-size: 50%; background: var(--faction-severia);"></div>
              </div>
              <strong style="color: var(--faction-severia);" id="hud-score-severia">SGA 0</strong>
              <span class="muted">|</span>
              <strong id="hud-clock">15:00</strong>
            </div>
          </div>

          <div class="hud-cluster hud-interactive" id="hud-vl-bar" aria-label="Victory Locations"></div>

          <div class="hud-cluster hud-interactive" role="group" aria-label="Battle controls">
            <button type="button" class="hud-mini-btn" id="btn-hud-pause" title="Pause / Resume [Space]">⏸</button>
            <button type="button" class="hud-mini-btn is-active" id="btn-hud-speed1" title="1x Simulation Speed">1×</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-speed2" title="2x Simulation Speed">2×</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-style" title="Toggle AAA 3D PBR vs CC2 Classic [V]">AAA 3D PBR</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-mute" title="Toggle Combat Audio [M]">🔊 SFX</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-briefing">Briefing</button>
          </div>
        </div>

        <!-- Deploy Phase Floating Bar -->
        <div class="game-deploy-bar hud-interactive" id="game-deploy-bar" hidden>
          <span class="badge badge-accent">SETUP PHASE</span>
          <span style="font-size: var(--text-xs);" id="deploy-hint-text">
            Click units &amp; right-click inside your Setup Zone to adjust formation.
          </span>
          <button type="button" class="btn btn-primary" id="btn-start-battle-now">▶ START BATTLE</button>
          <button type="button" class="btn" id="btn-open-req-shop">Requisition Shop</button>
        </div>

        <!-- Upper-Left Tactical Radio Feed -->
        <div class="game-radio-feed" id="game-radio-feed" aria-live="polite"></div>

        <!-- Bottom-Left Unit Inspector -->
        <aside class="game-hud-inspector hud-interactive" id="game-hud-inspector" aria-label="Selected Unit Inspector"></aside>

        <!-- Bottom-Center QWER Tactical Command Bar -->
        <div class="game-hud-cmdwrap">
          <div class="targeting-banner" id="hud-targeting-banner" hidden></div>
          <div class="game-hud-cmdbar hud-interactive" id="game-hud-cmdbar" role="group" aria-label="Tactical Commands">
            <button type="button" class="cmd-btn" data-cmd="ATTACK_MOVE" title="Attack-Move [A]">
              <span class="cmd-key">A</span><span>Attack</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="ASSAULT" title="Close-Quarters Assault [D]">
              <span class="cmd-key">D</span><span>Assault</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="HOLD_FIRE" title="Toggle Hold-Fire Ambush [F]">
              <span class="cmd-key">F</span><span>Ambush</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="POP_SMOKE" title="Pop Unit Smoke [S]">
              <span class="cmd-key">S</span><span>Smoke</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="OFFMAP_SMOKE" title="Off-Map Smoke Barrage [W]">
              <span class="cmd-key">W</span><span id="cmd-label-smoke">Smoke (0)</span>
            </button>
            <button type="button" class="cmd-btn is-danger" data-cmd="OFFMAP_HE" title="Off-Map HE Mortar Barrage [E]">
              <span class="cmd-key">E</span><span id="cmd-label-he">Mortar (0)</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="FALLBACK" title="Reverse / Tactical Fallback [R]">
              <span class="cmd-key">R</span><span>Fallback</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="CUTAWAY" title="Toggle Roof Cutaways & Canopy Fade [C]">
              <span class="cmd-key">C</span><span>Cutaway</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="STYLE" title="Toggle CC2 Classic Orthographic Mode [V]">
              <span class="cmd-key">V</span><span>CC2 Cam</span>
            </button>
          </div>
        </div>

        <!-- Bottom-Right Interactive Tactical Minimap -->
        <div class="game-hud-minimap hud-interactive" aria-label="Tactical Minimap">
          <div class="minimap-head">
            <span>SIVERSK BRIDGE · 960×640m</span>
            <span id="minimap-coords">0, 0</span>
          </div>
          <canvas id="game-minimap-canvas" width="260" height="174"></canvas>
        </div>
      </div>

      <!-- Pre-Battle Briefing & 1,200-pt Requisition Overlay -->
      <div class="game-modal-backdrop" id="game-briefing-modal"></div>

      <!-- End-of-Battle After-Action Report (AAR) Overlay -->
      <div class="game-modal-backdrop" id="game-aar-modal" hidden></div>
    </div>
  `;

  // DOM handles
  const canvasEl = rootEl.querySelector('#game-battle-canvas');
  const errorBannerEl = rootEl.querySelector('#game-error-banner');
  const errorTitleEl = rootEl.querySelector('#game-error-title');
  const errorDetailEl = rootEl.querySelector('#game-error-detail');
  const phaseBadgeEl = rootEl.querySelector('#hud-phase-badge');
  const scoreOreliaEl = rootEl.querySelector('#hud-score-orelia');
  const scoreSeveriaEl = rootEl.querySelector('#hud-score-severia');
  const tugOreliaEl = rootEl.querySelector('#hud-tug-orelia');
  const tugSeveriaEl = rootEl.querySelector('#hud-tug-severia');
  const clockEl = rootEl.querySelector('#hud-clock');
  const vlBarEl = rootEl.querySelector('#hud-vl-bar');
  const deployBarEl = rootEl.querySelector('#game-deploy-bar');
  const radioFeedEl = rootEl.querySelector('#game-radio-feed');
  const inspectorEl = rootEl.querySelector('#game-hud-inspector');
  const targetingBannerEl = rootEl.querySelector('#hud-targeting-banner');
  const cmdBarEl = rootEl.querySelector('#game-hud-cmdbar');
  const minimapCanvas = rootEl.querySelector('#game-minimap-canvas');
  const minimapCtx = minimapCanvas.getContext('2d');
  const minimapCoordsEl = rootEl.querySelector('#minimap-coords');
  const briefingModalEl = rootEl.querySelector('#game-briefing-modal');
  const aarModalEl = rootEl.querySelector('#game-aar-modal');

  const btnPause = rootEl.querySelector('#btn-hud-pause');
  const btnSpeed1 = rootEl.querySelector('#btn-hud-speed1');
  const btnSpeed2 = rootEl.querySelector('#btn-hud-speed2');
  const btnStyle = rootEl.querySelector('#btn-hud-style');
  const btnMute = rootEl.querySelector('#btn-hud-mute');
  const btnBriefing = rootEl.querySelector('#btn-hud-briefing');
  const btnStartBattle = rootEl.querySelector('#btn-start-battle-now');
  const btnOpenReq = rootEl.querySelector('#btn-open-req-shop');

  // --- Combat Audio ---
  const audio = new CombatAudio();

  function pushRadio(text, tone = 'info') {
    radioFeed.unshift({ text, tone, expiresAt: performance.now() + 6500 });
    if (radioFeed.length > 4) radioFeed.length = 4;
    renderRadioFeed();
  }

  function renderRadioFeed() {
    const now = performance.now();
    while (radioFeed.length && radioFeed[radioFeed.length - 1].expiresAt <= now) {
      radioFeed.pop();
    }
    radioFeedEl.innerHTML = radioFeed
      .map((item) => `<div class="radio-line tone-${item.tone}">${item.text}</div>`)
      .join('');
  }

  // --- Command Queueing (AI & MP Lockstep) ---
  function enqueueCommand(cmd) {
    if (!state || mode === 'replay') return;
    if (mode === 'mp') {
      const targetTick = (state.tick || 0) + LOCKSTEP_DELAY_TICKS;
      const list = mp.localCmdsByTick.get(targetTick) || [];
      list.push(cmd);
      mp.localCmdsByTick.set(targetTick, list);
    } else {
      pendingLocalCmds.push(cmd);
    }
  }

  function setTargetingMode(nextMode) {
    targetingMode = nextMode;
    if (renderer && typeof renderer.setTargetingMode === 'function') {
      renderer.setTargetingMode(nextMode);
    }
    const labels = {
      ATTACK_MOVE: 'ATTACK-MOVE — Click target ground or enemy [ESC to cancel]',
      ASSAULT: 'ASSAULT — Click enemy strongpoint or building [ESC to cancel]',
      SMOKE: 'UNIT SMOKE — Click smoke direction or press [S] [ESC to cancel]',
      OFFMAP_SMOKE: 'OFF-MAP SMOKE BARRAGE — Click drop zone across bridge [ESC to cancel]',
      OFFMAP_HE: 'OFF-MAP HE MORTAR — Click target coordinates for salvo [ESC to cancel]'
    };
    if (nextMode && labels[nextMode]) {
      targetingBannerEl.textContent = labels[nextMode];
      targetingBannerEl.hidden = false;
    } else {
      targetingBannerEl.hidden = true;
    }
    updateCommandBarState();
  }

  function getSelectedOwnUnits() {
    if (!state) return [];
    return (state.units || []).filter((u) => u.alive !== false && u.faction === playerFaction && selectedUnitIds.has(u.id));
  }

  // --- BattleRenderer Initialization ---
  let renderer = null;

  function initRenderer() {
    if (renderer) {
      try {
        renderer.dispose?.();
      } catch {
        // ignore
      }
      renderer = null;
    }
    errorBannerEl.hidden = true;
    try {
      renderer = new BattleRenderer(canvasEl, {
        getCoverSpots: (x, z, facingYaw, count) => {
          if (!state) return [];
          return getCoverPreviewSpots(state, x, z, facingYaw, count);
        },
        onSelectUnits: (unitIds, opts = {}) => {
          audio.unlock?.();
          const ids = Array.isArray(unitIds) ? unitIds : [];
          if (!opts.additive) {
            selectedUnitIds = new Set();
          }
          for (const id of ids) {
            const u = (state?.units || []).find((unit) => unit.id === id && unit.alive !== false);
            if (!u) continue;
            if (opts.toggle && selectedUnitIds.has(id)) {
              selectedUnitIds.delete(id);
            } else {
              selectedUnitIds.add(id);
            }
          }
          // Prefer friendly units if mixed in box select
          const ownInSel = Array.from(selectedUnitIds).filter((id) => {
            const u = (state?.units || []).find((unit) => unit.id === id);
            return u && u.faction === playerFaction;
          });
          if (ownInSel.length > 0) {
            selectedUnitIds = new Set(ownInSel);
            primarySelectedId = ownInSel[0];
          } else {
            primarySelectedId = Array.from(selectedUnitIds)[0] || null;
          }
          if (selectedUnitIds.size > 0) {
            audio.playRadioClick?.('select');
          }
          syncRendererSelection();
          renderInspector();
          updateCommandBarState();
        },
        onWorldClick: ({ x, z, targetUnitId, shiftKey }) => {
          audio.unlock?.();
          if (!targetingMode || !state) return;
          if (targetingMode === 'OFFMAP_HE' || targetingMode === 'OFFMAP_SMOKE') {
            const strikeKind = targetingMode === 'OFFMAP_HE' ? 'he' : 'smoke';
            enqueueCommand({
              cmd: 'CALL_OFFMAP',
              faction: playerFaction,
              strikeKind,
              x,
              z
            });
            audio.playRadioClick?.('artillery');
            pushRadio(
              strikeKind === 'he'
                ? `Off-map HE mortar barrage called at (${Math.round(x)}, ${Math.round(z)})!`
                : `Off-map smoke screen called at (${Math.round(x)}, ${Math.round(z)})!`,
              strikeKind === 'he' ? 'danger' : 'info'
            );
            setTargetingMode(null);
            return;
          }
          const ownUnits = getSelectedOwnUnits();
          if (!ownUnits.length) {
            setTargetingMode(null);
            return;
          }
          const unitIds = ownUnits.map((u) => u.id);
          if (targetingMode === 'SMOKE') {
            enqueueCommand({ cmd: 'POP_UNIT_SMOKE', faction: playerFaction, unitIds, x, z });
            audio.playRadioClick?.('order');
            pushRadio('Squad deploying tactical smoke!', 'info');
          } else {
            enqueueCommand({
              cmd: 'ORDER_UNITS',
              faction: playerFaction,
              unitIds,
              orderType: targetingMode,
              x,
              z,
              targetUnitId: targetUnitId || null,
              queue: Boolean(shiftKey)
            });
            audio.playRadioClick?.('order');
          }
          setTargetingMode(null);
        },
        onRightClickOrder: ({ x, z, facingYaw, targetUnitId, buildingId, queue }) => {
          audio.unlock?.();
          if (!state || mode === 'replay') return;
          if (targetingMode) {
            setTargetingMode(null);
            return;
          }
          const ownUnits = getSelectedOwnUnits();
          if (!ownUnits.length) return;

          if (state.phase === 'deploy') {
            // Reposition selected units cleanly inside Setup Zone
            const count = ownUnits.length;
            ownUnits.forEach((u, idx) => {
              const offset = (idx - (count - 1) / 2) * 14;
              const targetX = clamp(x + offset, MAP_BOUNDS.minX + 20, MAP_BOUNDS.maxX - 20);
              const targetZ =
                playerFaction === 'orelia'
                  ? clamp(z, 210, 310)
                  : clamp(z, -310, -210);
              enqueueCommand({
                cmd: 'DEPLOY_PLACE',
                faction: playerFaction,
                unitId: u.id,
                x: targetX,
                z: targetZ,
                facingYaw: typeof facingYaw === 'number' ? facingYaw : playerFaction === 'orelia' ? Math.PI : 0
              });
            });
            audio.playRadioClick?.('order');
            return;
          }

          const infIds = ownUnits.filter((u) => !u.isVehicle).map((u) => u.id);
          const vehIds = ownUnits.filter((u) => u.isVehicle).map((u) => u.id);

          if (buildingId && infIds.length > 0) {
            enqueueCommand({
              cmd: 'ORDER_UNITS',
              faction: playerFaction,
              unitIds: infIds,
              orderType: 'GARRISON',
              x,
              z,
              facingYaw: typeof facingYaw === 'number' ? facingYaw : undefined,
              buildingId,
              queue: Boolean(queue)
            });
            if (vehIds.length > 0) {
              enqueueCommand({
                cmd: 'ORDER_UNITS',
                faction: playerFaction,
                unitIds: vehIds,
                orderType: 'MOVE',
                x,
                z,
                facingYaw: typeof facingYaw === 'number' ? facingYaw : undefined,
                queue: Boolean(queue)
              });
            }
          } else {
            enqueueCommand({
              cmd: 'ORDER_UNITS',
              faction: playerFaction,
              unitIds: ownUnits.map((u) => u.id),
              orderType: targetUnitId ? 'ATTACK_MOVE' : 'MOVE',
              x,
              z,
              facingYaw: typeof facingYaw === 'number' ? facingYaw : undefined,
              targetUnitId: targetUnitId || null,
              buildingId: null,
              queue: Boolean(queue)
            });
          }
          audio.playRadioClick?.('order');
        },
        onHoverWorld: ({ x, z }) => {
          if (Number.isFinite(x) && Number.isFinite(z)) {
            minimapCoordsEl.textContent = `${Math.round(x)}, ${Math.round(z)}`;
          }
        }
      });

      renderer.setRenderStyle?.(renderStyle);
      renderer.setCutawayAll?.(cutawayAll);
      renderer.resize?.();
    } catch (err) {
      console.error('[CONTACT FRONT BattleRenderer init error]', err);
      errorTitleEl.textContent = 'Battlefield Renderer Failed to Initialize';
      errorDetailEl.textContent = `${err?.message || err}`;
      errorBannerEl.hidden = false;
    }
  }

  rootEl.querySelector('#btn-retry-game-renderer').addEventListener('click', () => {
    initRenderer();
    if (state) syncRendererFull();
  });

  function syncRendererSelection() {
    if (!renderer) return;
    if (typeof renderer.setSelectedUnits === 'function') {
      renderer.setSelectedUnits(Array.from(selectedUnitIds));
    }
  }

  function syncRendererFull() {
    if (!renderer || !state) return;
    if (typeof renderer.syncState === 'function') {
      renderer.syncState(state, {
        playerFaction,
        selectedUnitIds: Array.from(selectedUnitIds),
        cutawayAll
      });
    } else if (typeof renderer.updateState === 'function') {
      renderer.updateState(state, playerFaction, Array.from(selectedUnitIds));
    }
  }

  // --- Start / Reset Match ---
  function startNewMatch({ autoStartBattle = true, customSeed = null, replayData = null } = {}) {
    aarShown = false;
    aarModalEl.hidden = true;
    paused = false;
    targetingMode = null;
    selectedUnitIds = new Set();
    primarySelectedId = null;
    pendingLocalCmds = [];
    radioFeed.length = 0;
    minimapFlashes.length = 0;
    mp.localCmdsByTick.clear();
    mp.remoteCmdsByTick.clear();
    mp.remoteHashesByTick.clear();
    mp.localSentUpToTick = -1;
    mp.waitingForPeer = false;

    if (replayData) {
      mode = 'replay';
      activeReplay = replayData;
      const opts = replayData.initialOpts || {};
      playerFaction = opts.playerFaction || 'orelia';
      state = createGameState({ ...opts, autoStartBattle: true });
      replayTargetTick = 0;
      pushRadio(`Replay Theater loaded (Seed ${opts.seed ?? 2026}).`, 'good');
    } else {
      activeReplay = null;
      const seed = customSeed ?? (mode === 'mp' ? mp.seed : 2026);
      const oreliaLoadout =
        mode === 'mp' && Array.isArray(mp.remoteLoadouts.orelia) && mp.remoteLoadouts.orelia.length
          ? mp.remoteLoadouts.orelia
          : loadouts.orelia;
      const severiaLoadout =
        mode === 'mp' && Array.isArray(mp.remoteLoadouts.severia) && mp.remoteLoadouts.severia.length
          ? mp.remoteLoadouts.severia
          : loadouts.severia;

      const initOpts = {
        seed,
        playerFaction,
        budget: BUDGET_CAP,
        oreliaLoadout: [...oreliaLoadout],
        severiaLoadout: [...severiaLoadout],
        autoStartBattle
      };
      state = createGameState(initOpts);
      replayRecorder = typeof createReplayRecorder === 'function' ? createReplayRecorder(initOpts) : null;

      pushRadio(
        autoStartBattle
          ? 'Siversk Bridge battle LIVE — seize the span and flank the trestle!'
          : 'Deployment phase active — arrange formations inside your Setup Zone, then click START BATTLE.',
        'good'
      );
    }

    briefingOpen = false;
    briefingModalEl.hidden = true;
    deployBarEl.hidden = state.phase !== 'deploy';

    if (!renderer) initRenderer();
    syncRendererFull();

    // Focus camera on player's side approaching the bridge
    if (renderer && typeof renderer.focusWorldPos === 'function') {
      const focusZ = state.phase === 'deploy' ? (playerFaction === 'orelia' ? 235 : -235) : playerFaction === 'orelia' ? 75 : -75;
      renderer.focusWorldPos(0, focusZ);
    }

    updateAllHud();
  }

  // --- Simulation Fixed-Step Execution ---
  function advanceOneSimTick() {
    if (!state || state.phase === 'ended' || state.done) return;

    let cmds = [];
    if (mode === 'replay' && activeReplay) {
      if (typeof stepReplayPlayback === 'function') {
        const nextTick = (state.tick || 0) + 1;
        const nextState = stepReplayPlayback(activeReplay, nextTick, state);
        if (nextState) {
          state = nextState.state || nextState;
        }
      } else {
        state = stepGameState(state, []);
      }
    } else if (mode === 'mp') {
      const curTick = state.tick || 0;
      const sendTick = curTick + LOCKSTEP_DELAY_TICKS;
      if (mp.ws && mp.ws.readyState === WebSocket.OPEN && mp.localSentUpToTick < sendTick) {
        const outgoing = mp.localCmdsByTick.get(sendTick) || [];
        const hash = curTick % 30 === 0 ? computeStateHash(state) : null;
        mp.ws.send(
          JSON.stringify({
            type: 'TICK_CMDS',
            tick: sendTick,
            faction: playerFaction,
            cmds: outgoing,
            hash
          })
        );
        mp.localSentUpToTick = sendTick;
      }

      if (curTick >= LOCKSTEP_DELAY_TICKS && !mp.remoteCmdsByTick.has(curTick)) {
        mp.waitingForPeer = true;
        return;
      }
      mp.waitingForPeer = false;

      const localCmds = mp.localCmdsByTick.get(curTick) || [];
      const remoteCmds = mp.remoteCmdsByTick.get(curTick) || [];
      mp.localCmdsByTick.delete(curTick);
      mp.remoteCmdsByTick.delete(curTick);
      cmds = [...localCmds, ...remoteCmds];

      if (replayRecorder && cmds.length && typeof replayRecorder.record === 'function') {
        replayRecorder.record(curTick, cmds);
      }
      state = stepGameState(state, cmds);
    } else {
      // 1v1 vs Tactical AI
      const curTick = state.tick || 0;
      const aiFaction = playerFaction === 'orelia' ? 'severia' : 'orelia';
      const aiCmds = state.phase === 'battle' ? computeAiCommands(state, aiFaction) || [] : [];
      cmds = [...pendingLocalCmds, ...aiCmds];
      pendingLocalCmds = [];

      if (replayRecorder && cmds.length && typeof replayRecorder.record === 'function') {
        replayRecorder.record(curTick, cmds);
      }
      state = stepGameState(state, cmds);
    }

    // Consume events in renderer, audio, minimap flashes, and radio feed
    const events = state.events || [];
    if (events.length > 0) {
      renderer?.consumeEvents?.(events);
      audio.consumeEvents?.(events);
      handleGameplayEvents(events);
    }

    // Update deploy bar visibility if phase flipped to battle
    if (state.phase !== 'deploy' && !deployBarEl.hidden) {
      deployBarEl.hidden = true;
    }

    // Check match end
    if ((state.phase === 'ended' || state.done || state.winner) && !aarShown) {
      aarShown = true;
      if (replayRecorder) {
        lastFinishedReplay =
          typeof replayRecorder.finalize === 'function'
            ? replayRecorder.finalize(state)
            : {
                ...replayRecorder,
                finalTick: state.tick,
                finalHash: computeStateHash(state)
              };
      }
      renderAarModal();
    }
  }

  function handleGameplayEvents(events) {
    const now = performance.now();
    for (const ev of events) {
      const t = ev.type || ev.kind;
      if (t === 'EXPLOSION' || t === 'ERA_BLAST' || t === 'BUILDING_RUBBLED') {
        if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
          minimapFlashes.push({
            x: ev.x,
            z: ev.z,
            radius: t === 'BUILDING_RUBBLED' ? 14 : 9,
            createdAt: now,
            duration: 650
          });
        }
      }
      if (t === 'BUILDING_RUBBLED') {
        pushRadio('Heavy HE impact — building collapsed into rubble!', 'danger');
      } else if (t === 'ERA_BLAST') {
        pushRadio('Reactive ERA brick detonated on armored hull!', 'info');
      } else if (t === 'VL_CAPTURED') {
        const who = ev.faction === 'orelia' ? 'Orelia (OTF)' : 'Severia (SGA)';
        pushRadio(`${who} secured ${ev.vlName || ev.name || 'Victory Location'}!`, ev.faction === playerFaction ? 'good' : 'danger');
      } else if (t === 'UNIT_ROUTED') {
        if (ev.faction === playerFaction) {
          pushRadio(`${ev.unitName || 'Squad'} morale shattered — ROUTED!`, 'danger');
        }
      }
    }
  }

  // --- Main RAF Loop ---
  let hudTickCounter = 0;

  function frameLoop(nowMs) {
    if (!isActive) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(frameLoop);

    if (!lastFrameMs) lastFrameMs = nowMs;
    const rawDt = Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    if (state && !paused && !briefingOpen) {
      const effectiveSpeed = mode === 'mp' ? 1 : simSpeed;
      accumulator += rawDt * effectiveSpeed;
      const stepDt = 1 / SIM_TICK_RATE;
      let stepsThisFrame = 0;
      const maxSteps = effectiveSpeed > 1 ? 6 : 3;
      while (accumulator >= stepDt && stepsThisFrame < maxSteps) {
        advanceOneSimTick();
        accumulator -= stepDt;
        stepsThisFrame++;
        if (mp.waitingForPeer) {
          accumulator = 0;
          break;
        }
      }
    }

    // Update 3D battlefield renderer & spatial audio listener
    if (renderer && state) {
      syncRendererFull();
      if (typeof renderer.getCameraFocus === 'function') {
        const cam = renderer.getCameraFocus();
        if (cam) audio.setListener?.(cam.x, cam.z, cam.height || 90);
      }
    }

    // Throttle HUD DOM & minimap redraw to ~15 Hz
    hudTickCounter++;
    if (hudTickCounter % 2 === 0) {
      updateTopHud();
      renderMinimap();
      if (hudTickCounter % 6 === 0) {
        renderInspector();
        renderRadioFeed();
        updateCommandBarState();
      }
    }
  }

  // --- HUD Renderers ---
  function updateAllHud() {
    updateTopHud();
    renderInspector();
    updateCommandBarState();
    renderMinimap();
    renderRadioFeed();
  }

  function updateTopHud() {
    if (!state) return;
    const phaseLabel =
      mode === 'replay'
        ? 'REPLAY'
        : mode === 'mp'
          ? mp.waitingForPeer
            ? 'SYNCING PEER...'
            : `LOCKSTEP ${mp.roomCode}`
          : state.phase === 'deploy'
            ? 'DEPLOY PHASE'
            : state.phase === 'ended' || state.done
              ? 'BATTLE ENDED'
              : paused
                ? 'PAUSED'
                : 'LIVE BATTLE';
    phaseBadgeEl.textContent = phaseLabel;

    const oScore = Math.round(state.factions?.orelia?.score ?? state.scores?.orelia ?? 0);
    const sScore = Math.round(state.factions?.severia?.score ?? state.scores?.severia ?? 0);
    const total = Math.max(1, oScore + sScore);
    const oPct = oScore === 0 && sScore === 0 ? 50 : Math.round((oScore / total) * 100);
    scoreOreliaEl.textContent = `OTF ${oScore}`;
    scoreSeveriaEl.textContent = `SGA ${sScore}`;
    tugOreliaEl.style.inlineSize = `${oPct}%`;
    tugSeveriaEl.style.inlineSize = `${100 - oPct}%`;

    const elapsedSec = (state.tick || 0) / SIM_TICK_RATE;
    const remainingSec = state.timeRemainingSec ?? Math.max(0, MATCH_DURATION_SEC - elapsedSec);
    clockEl.textContent = formatClock(remainingSec);

    const vls = getVls(state);
    vlBarEl.innerHTML = vls
      .map((vl, idx) => {
        const ownerClass = vl.owner === 'orelia' ? 'owner-orelia' : vl.owner === 'severia' ? 'owner-severia' : '';
        return `
          <button
            type="button"
            class="hud-vl-pill ${ownerClass}"
            data-focus-vl="${idx}"
            title="${vl.name} (${vl.owner || 'Contested'}) — Click to focus camera"
          >
            <span class="hud-vl-dot"></span>
            <span>VL${idx + 1}</span>
          </button>`;
      })
      .join('');

    vlBarEl.querySelectorAll('[data-focus-vl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vl = vls[Number(btn.dataset.focusVl)];
        if (vl) renderer?.focusWorldPos?.(vl.x, vl.z);
      });
    });

    btnPause.textContent = paused ? '▶' : '⏸';
    btnPause.classList.toggle('is-active', paused);
    btnSpeed1.classList.toggle('is-active', simSpeed === 1);
    btnSpeed2.classList.toggle('is-active', simSpeed === 2);
    btnStyle.textContent = renderStyle === 'cc2' ? 'CC2 Classic' : 'AAA 3D PBR';
    btnStyle.classList.toggle('is-active', renderStyle === 'cc2');
    btnMute.textContent = audio.isMuted?.() ? '🔇 MUTED' : '🔊 SFX';
    btnMute.classList.toggle('is-active', Boolean(audio.isMuted?.()));
  }

  function renderInspector() {
    if (!state) {
      inspectorEl.innerHTML = `<p class="muted">Awaiting battle deployment...</p>`;
      return;
    }

    const selUnits = (state.units || []).filter((u) => u.alive !== false && selectedUnitIds.has(u.id));
    if (selUnits.length === 0) {
      const ownAlive = (state.units || []).filter((u) => u.alive !== false && u.faction === playerFaction).length;
      inspectorEl.innerHTML = `
        <div class="card-meta">
          <span class="eyebrow">TACTICAL INSPECTOR</span>
          <span class="badge ${playerFaction === 'orelia' ? 'badge-orelia' : 'badge-severia'}">${playerFaction === 'orelia' ? 'OTF' : 'SGA'} · ${ownAlive} ACTIVE</span>
        </div>
        <p class="muted">Left-click or drag-box to select squads/armor. Right-click &amp; drag on the battlefield to preview cover dots &amp; armor facing.</p>
      `;
      return;
    }

    const primary = selUnits.find((u) => u.id === primarySelectedId) || selUnits[0];
    const moraleName = primary.moraleState || 'Stable';
    const moraleColor = getMoraleTone(moraleName);
    const suppression = Math.round(clamp(primary.suppression ?? 0, 0, 100));
    const ammoPct = Math.round(
      clamp(
        primary.maxAmmo ? (primary.ammo / primary.maxAmmo) * 100 : (primary.ammo ?? 100),
        0,
        100
      )
    );
    const stamina = primary.staminaState || (primary.stamina > 60 ? 'Rested' : primary.stamina > 30 ? 'Winded' : 'Fatigued');
    const isVehicle = primary.isVehicle || primary.category === 'vehicle';

    const multiStrip =
      selUnits.length > 1
        ? `<div class="multi-unit-strip">
            ${selUnits
              .slice(0, 8)
              .map(
                (u) => `
              <button type="button" class="multi-unit-pill ${u.id === primary.id ? 'is-primary' : ''}" data-promote-unit="${u.id}">
                ${u.shortName || u.name}
              </button>`
              )
              .join('')}
          </div>`
        : '';

    let bodyDetail = '';
    if (isVehicle) {
      const arm = primary.armor || {};
      const eraTotal = primary.maxEraBlocks ?? primary.eraBlocks ?? 0;
      const eraCur = primary.eraBlocks ?? 0;
      bodyDetail = `
        <div class="card-meta" style="font-family: var(--font-mono);">
          <span>ARMOR F/S/R: <strong>${arm.front ?? '—'}/${arm.side ?? '—'}/${arm.rear ?? '—'}mm</strong></span>
          ${
            eraTotal > 0
              ? `<span>ERA: ${Array.from({ length: eraTotal }, (_, i) => `<span class="era-pip ${i >= eraCur ? 'is-spent' : ''}"></span>`).join(' ')}</span>`
              : ''
          }
        </div>
      `;
    } else {
      const soldiers = primary.soldiers || [];
      const aliveCount = soldiers.filter((s) => s.alive).length;
      const coverLabel = String(primary.coverQuality || 'open').toUpperCase();
      bodyDetail = `
        <div class="card-meta">
          <span class="muted">SQUAD (${aliveCount}/${soldiers.length}) · COVER: ${coverLabel}</span>
          <span class="muted">${stamina}</span>
        </div>
        <div class="soldier-pip-row" aria-label="Individual soldier health">
          ${soldiers
            .map((s) => {
              const cls = !s.alive ? 'is-kia' : s.injured ? 'is-injured' : '';
              const ch = !s.alive ? '×' : s.injured ? '!' : '●';
              return `<span class="soldier-pip ${cls}" title="${s.role || 'Rifleman'}: ${!s.alive ? 'KIA' : s.injured ? 'Injured' : 'Healthy'}">${ch}</span>`;
            })
            .join('')}
        </div>
      `;
    }

    inspectorEl.innerHTML = `
      <div class="card-meta">
        <div>
          <strong style="font-size: var(--text-sm);">${primary.name}</strong>
          <div class="muted" style="font-family: var(--font-mono); font-size: 0.68rem;">
            ${primary.order || 'IDLE'}${primary.holdFire ? ' · AMBUSH (HOLD FIRE)' : ''}${primary.garrisonBuildingId ? ' · GARRISONED' : ''}${primary.inOfficerAura ? ' · OFFICER AURA' : ''}
          </div>
        </div>
        <span class="badge" style="border-color: ${moraleColor}; color: ${moraleColor};">${moraleName.toUpperCase()}</span>
      </div>

      ${bodyDetail}

      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.45rem; font-family: var(--font-mono);">
        <div>
          <div class="card-meta"><span class="muted">SUPPRESS</span><span>${suppression}%</span></div>
          <div class="morale-meter-bar" style="block-size: 0.45rem;">
            <div class="morale-meter-fill" style="inline-size: ${suppression}%; background: ${suppression > 65 ? 'var(--signal-danger)' : 'var(--signal-warn)'};"></div>
          </div>
        </div>
        <div>
          <div class="card-meta"><span class="muted">AMMO</span><span>${ammoPct}%</span></div>
          <div class="morale-meter-bar" style="block-size: 0.45rem;">
            <div class="morale-meter-fill" style="inline-size: ${ammoPct}%; background: ${ammoPct < 25 ? 'var(--signal-danger)' : 'var(--accent)'};"></div>
          </div>
        </div>
      </div>

      ${multiStrip}
    `;

    inspectorEl.querySelectorAll('[data-promote-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        primarySelectedId = btn.dataset.promoteUnit;
        const u = (state?.units || []).find((x) => x.id === primarySelectedId);
        if (u) renderer?.focusWorldPos?.(u.x, u.z);
        renderInspector();
      });
    });
  }

  function updateCommandBarState() {
    if (!state) return;
    const charges = getSupportCharges(state, playerFaction);
    const ownUnits = getSelectedOwnUnits();
    const anyHoldFire = ownUnits.some((u) => u.holdFire);

    const smokeLabel = cmdBarEl.querySelector('#cmd-label-smoke');
    const heLabel = cmdBarEl.querySelector('#cmd-label-he');
    if (smokeLabel) smokeLabel.textContent = `Smoke (${charges.smoke})`;
    if (heLabel) heLabel.textContent = `Mortar (${charges.he})`;

    cmdBarEl.querySelectorAll('.cmd-btn').forEach((btn) => {
      const cmd = btn.dataset.cmd;
      let isActiveBtn = false;
      let disabled = false;

      if (cmd === 'ATTACK_MOVE') {
        isActiveBtn = targetingMode === 'ATTACK_MOVE';
        disabled = ownUnits.length === 0;
      } else if (cmd === 'ASSAULT') {
        isActiveBtn = targetingMode === 'ASSAULT';
        disabled = ownUnits.length === 0;
      } else if (cmd === 'HOLD_FIRE') {
        isActiveBtn = anyHoldFire;
        disabled = ownUnits.length === 0;
      } else if (cmd === 'POP_SMOKE') {
        isActiveBtn = targetingMode === 'SMOKE';
        disabled = ownUnits.length === 0;
      } else if (cmd === 'FALLBACK') {
        disabled = ownUnits.length === 0;
      } else if (cmd === 'OFFMAP_SMOKE') {
        isActiveBtn = targetingMode === 'OFFMAP_SMOKE';
        disabled = charges.smoke <= 0 || state.phase !== 'battle';
      } else if (cmd === 'OFFMAP_HE') {
        isActiveBtn = targetingMode === 'OFFMAP_HE';
        disabled = charges.he <= 0 || state.phase !== 'battle';
      } else if (cmd === 'CUTAWAY') {
        isActiveBtn = cutawayAll;
      } else if (cmd === 'STYLE') {
        isActiveBtn = renderStyle === 'cc2';
      }

      btn.classList.toggle('is-active', isActiveBtn);
      btn.disabled = mode === 'replay' && cmd !== 'CUTAWAY' && cmd !== 'STYLE' ? true : disabled;
    });
  }

  function executeCommandAction(cmd) {
    audio.unlock?.();
    if (cmd === 'CUTAWAY') {
      cutawayAll = !cutawayAll;
      renderer?.setCutawayAll?.(cutawayAll);
      updateCommandBarState();
      return;
    }
    if (cmd === 'STYLE') {
      renderStyle = renderStyle === 'pbr' ? 'cc2' : 'pbr';
      renderer?.setRenderStyle?.(renderStyle);
      updateTopHud();
      updateCommandBarState();
      return;
    }
    if (!state || mode === 'replay') return;

    const ownUnits = getSelectedOwnUnits();
    if (cmd === 'HOLD_FIRE') {
      if (!ownUnits.length) return;
      const nextHold = !ownUnits.some((u) => u.holdFire);
      enqueueCommand({
        cmd: 'SET_HOLD_FIRE',
        faction: playerFaction,
        unitIds: ownUnits.map((u) => u.id),
        holdFire: nextHold
      });
      audio.playRadioClick?.('order');
      pushRadio(nextHold ? 'Units holding fire for ambush.' : 'Units cleared to engage freely.', 'info');
      return;
    }
    if (cmd === 'POP_SMOKE') {
      if (!ownUnits.length) return;
      enqueueCommand({
        cmd: 'POP_UNIT_SMOKE',
        faction: playerFaction,
        unitIds: ownUnits.map((u) => u.id),
        x: ownUnits[0].x,
        z: ownUnits[0].z
      });
      audio.playRadioClick?.('order');
      pushRadio('Popping tactical smoke screen!', 'info');
      return;
    }
    if (cmd === 'FALLBACK') {
      if (!ownUnits.length) return;
      const retreatZ = playerFaction === 'orelia' ? 255 : -255;
      enqueueCommand({
        cmd: 'ORDER_UNITS',
        faction: playerFaction,
        unitIds: ownUnits.map((u) => u.id),
        orderType: ownUnits[0].isVehicle ? 'REVERSE' : 'FALLBACK',
        x: ownUnits[0].x,
        z: retreatZ
      });
      audio.playRadioClick?.('order');
      pushRadio('Issuing tactical fallback / reverse!', 'info');
      return;
    }

    // Targeting modes
    if (cmd === 'ATTACK_MOVE' || cmd === 'ASSAULT' || cmd === 'OFFMAP_SMOKE' || cmd === 'OFFMAP_HE') {
      setTargetingMode(targetingMode === cmd ? null : cmd);
    }
  }

  cmdBarEl.querySelectorAll('.cmd-btn').forEach((btn) => {
    btn.addEventListener('click', () => executeCommandAction(btn.dataset.cmd));
  });

  // --- Interactive Minimap (Canvas 2D) ---
  function worldToMini(wx, wz) {
    const u = (wx - MAP_BOUNDS.minX) / MAP_BOUNDS.width;
    const v = (wz - MAP_BOUNDS.minZ) / MAP_BOUNDS.depth;
    return [u * minimapCanvas.width, v * minimapCanvas.height];
  }

  function miniToWorld(mx, my) {
    const u = clamp(mx / minimapCanvas.width, 0, 1);
    const v = clamp(my / minimapCanvas.height, 0, 1);
    return [MAP_BOUNDS.minX + u * MAP_BOUNDS.width, MAP_BOUNDS.minZ + v * MAP_BOUNDS.depth];
  }

  function renderMinimap() {
    const ctx = minimapCtx;
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;

    // Base steppe terrain
    ctx.fillStyle = '#252920';
    ctx.fillRect(0, 0, w, h);

    // Setup zones tint during deploy
    if (state?.phase === 'deploy') {
      ctx.fillStyle = 'rgba(216, 62, 62, 0.16)';
      ctx.fillRect(0, 0, w, h * (110 / MAP_BOUNDS.depth));
      ctx.fillStyle = 'rgba(242, 191, 48, 0.16)';
      ctx.fillRect(0, h * (530 / MAP_BOUNDS.depth), w, h * (110 / MAP_BOUNDS.depth));
    }

    // Forests
    const forests = state?.forests || INITIAL_FORESTS || [];
    ctx.fillStyle = 'rgba(68, 92, 46, 0.72)';
    for (const f of forests) {
      const [fx, fz] = worldToMini(f.x, f.z);
      const r = Math.max(4, (f.radius / MAP_BOUNDS.width) * w);
      ctx.beginPath();
      ctx.arc(fx, fz, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Siversk River band
    ctx.strokeStyle = '#23445a';
    ctx.lineWidth = (74 / MAP_BOUNDS.depth) * h;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const wx = MAP_BOUNDS.minX + (i / 24) * MAP_BOUNDS.width;
      const wz = typeof getRiverZCenter === 'function' ? getRiverZCenter(wx) : 0;
      const [mx, my] = worldToMini(wx, wz);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.stroke();

    // Central Highway & Steel Bridge
    const [bx, by1] = worldToMini(0, -320);
    const [, by2] = worldToMini(0, 320);
    ctx.strokeStyle = '#5a5d62';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx, by1);
    ctx.lineTo(bx, by2);
    ctx.stroke();

    // Bridge span highlight
    const [, br1] = worldToMini(0, -46);
    const [, br2] = worldToMini(0, 46);
    ctx.strokeStyle = '#b9a370';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(bx, br1);
    ctx.lineTo(bx, br2);
    ctx.stroke();

    // Western Rail Trestle Ford
    const [fx, fy1] = worldToMini(-312, -46);
    const [, fy2] = worldToMini(-312, 46);
    ctx.strokeStyle = '#7c8b8d';
    ctx.lineWidth = 3;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(fx, fy1);
    ctx.lineTo(fx, fy2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!state) return;

    // Buildings
    for (const b of state.buildings || []) {
      const [mx, my] = worldToMini(b.x, b.z);
      ctx.fillStyle = b.state === 'rubbled' ? '#5d4a3c' : '#8a867e';
      ctx.fillRect(mx - 3, my - 2, 6, 4);
    }

    // Smoke clouds
    ctx.fillStyle = 'rgba(215, 220, 225, 0.45)';
    for (const sm of state.smokes || []) {
      const [mx, my] = worldToMini(sm.x, sm.z);
      const r = Math.max(4, ((sm.radius || 22) / MAP_BOUNDS.width) * w);
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6 Victory Locations
    for (const vl of getVls(state)) {
      const [mx, my] = worldToMini(vl.x, vl.z);
      ctx.strokeStyle =
        vl.owner === 'orelia' ? '#f2bf30' : vl.owner === 'severia' ? '#e04242' : '#d2d6dc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Units (respecting Fog-of-War!)
    for (const u of state.units || []) {
      if (u.alive === false) continue;
      const isFriendly = u.faction === playerFaction || mode === 'replay';
      const isSpotted =
        playerFaction === 'orelia' ? u.spottedByOrelia !== false : u.spottedBySeveria !== false;
      if (!isFriendly && !isSpotted) continue;

      const [mx, my] = worldToMini(u.x, u.z);
      ctx.fillStyle = u.faction === 'orelia' ? '#f4c434' : '#e44848';
      if (u.isVehicle || u.category === 'vehicle') {
        ctx.fillRect(mx - 3.2, my - 3.2, 6.4, 6.4);
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (selectedUnitIds.has(u.id)) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Active explosion flashes
    const now = performance.now();
    for (let i = minimapFlashes.length - 1; i >= 0; i--) {
      const fl = minimapFlashes[i];
      const age = (now - fl.createdAt) / fl.duration;
      if (age >= 1) {
        minimapFlashes.splice(i, 1);
        continue;
      }
      const [mx, my] = worldToMini(fl.x, fl.z);
      ctx.strokeStyle = `rgba(255, 160, 50, ${(1 - age).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mx, my, 2 + age * fl.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Camera frustum box
    if (renderer && typeof renderer.getCameraFocus === 'function') {
      const cam = renderer.getCameraFocus();
      if (cam && Number.isFinite(cam.x) && Number.isFinite(cam.z)) {
        const [cx, cy] = worldToMini(cam.x, cam.z);
        const spanW = clamp(((cam.height || 95) * 1.45 / MAP_BOUNDS.width) * w, 18, w * 0.7);
        const spanH = clamp(((cam.height || 95) * 0.92 / MAP_BOUNDS.depth) * h, 14, h * 0.7);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cx - spanW / 2, cy - spanH / 2, spanW, spanH);
      }
    }
  }

  let minimapDragging = false;
  function panFromMinimapEvent(e) {
    const rect = minimapCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * minimapCanvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * minimapCanvas.height;
    const [wx, wz] = miniToWorld(mx, my);
    minimapCoordsEl.textContent = `${Math.round(wx)}, ${Math.round(wz)}`;
    renderer?.focusWorldPos?.(wx, wz);
  }

  minimapCanvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      minimapDragging = true;
      panFromMinimapEvent(e);
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (minimapDragging) panFromMinimapEvent(e);
  });
  window.addEventListener('pointerup', () => {
    minimapDragging = false;
  });
  minimapCanvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!state || mode === 'replay') return;
    const ownUnits = getSelectedOwnUnits();
    if (!ownUnits.length) return;
    const rect = minimapCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * minimapCanvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * minimapCanvas.height;
    const [wx, wz] = miniToWorld(mx, my);
    enqueueCommand({
      cmd: 'ORDER_UNITS',
      faction: playerFaction,
      unitIds: ownUnits.map((u) => u.id),
      orderType: targetingMode === 'ATTACK_MOVE' ? 'ATTACK_MOVE' : 'MOVE',
      x: wx,
      z: wz,
      queue: e.shiftKey
    });
    audio.playRadioClick?.('order');
  });

  // --- Multiplayer WebSocket Client ---
  function disconnectMp() {
    if (mp.ws) {
      try {
        mp.ws.close();
      } catch {
        // ignore
      }
      mp.ws = null;
    }
    mp.status = 'Disconnected';
    mp.players = { orelia: false, severia: false };
    mp.ready = { orelia: false, severia: false };
  }

  function connectMp(action) {
    disconnectMp();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    mp.status = `Connecting to ${wsUrl}...`;
    renderBriefingModal();

    const ws = new WebSocket(wsUrl);
    mp.ws = ws;

    ws.addEventListener('open', () => {
      mp.status = 'Connected';
      if (action === 'create') {
        ws.send(
          JSON.stringify({
            type: 'CREATE_ROOM',
            roomCode: mp.roomCode,
            faction: playerFaction,
            seed: Math.floor(1000 + Math.random() * 90000)
          })
        );
      } else {
        ws.send(JSON.stringify({ type: 'JOIN_ROOM', roomCode: mp.roomCode }));
      }
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (msg.type === 'ERROR') {
        mp.status = `Error: ${msg.message}`;
        renderBriefingModal();
      } else if (msg.type === 'ROOM_JOINED') {
        mp.roomCode = msg.roomCode;
        playerFaction = msg.faction;
        mp.isHost = Boolean(msg.isHost);
        mp.seed = msg.seed || 2026;
        mp.players = msg.players || mp.players;
        mp.ready = msg.ready || mp.ready;
        mp.status = `In Room ${mp.roomCode} as ${playerFaction.toUpperCase()}`;
        renderBriefingModal();
      } else if (msg.type === 'PEER_JOINED' || msg.type === 'LOBBY_STATE' || msg.type === 'PEER_LEFT') {
        mp.players = msg.players || mp.players;
        mp.ready = msg.ready || mp.ready;
        if (msg.loadouts) mp.remoteLoadouts = msg.loadouts;
        mp.status =
          msg.type === 'PEER_LEFT'
            ? `Peer disconnected from ${mp.roomCode}`
            : `Room ${mp.roomCode} — OTF: ${mp.players.orelia ? 'Online' : 'Open'} · SGA: ${mp.players.severia ? 'Online' : 'Open'}`;
        renderBriefingModal();
      } else if (msg.type === 'MATCH_START') {
        mp.seed = msg.seed || mp.seed;
        if (msg.loadouts) mp.remoteLoadouts = msg.loadouts;
        startNewMatch({ autoStartBattle: true, customSeed: mp.seed });
      } else if (msg.type === 'TICK_CMDS') {
        mp.remoteCmdsByTick.set(msg.tick, msg.cmds || []);
        if (msg.hash) mp.remoteHashesByTick.set(msg.tick, msg.hash);
      }
    });

    ws.addEventListener('close', () => {
      mp.status = 'Disconnected';
      if (briefingOpen) renderBriefingModal();
    });
    ws.addEventListener('error', () => {
      mp.status = 'WebSocket connection failed (check server.js /ws)';
      if (briefingOpen) renderBriefingModal();
    });
  }

  // --- Pre-Battle Briefing / 1,200-pt Requisition Modal ---
  function calcLoadoutCost(faction) {
    return (loadouts[faction] || []).reduce((sum, typeId) => {
      const entry = getUnitCatalogEntry(faction, typeId);
      return sum + (entry?.cost || 0);
    }, 0);
  }

  function renderBriefingModal() {
    const catalog = UNIT_CATALOG?.[playerFaction] || [];
    const curLoadout = loadouts[playerFaction] || [];
    const spent = calcLoadoutCost(playerFaction);
    const remaining = BUDGET_CAP - spent;
    const pct = clamp(Math.round((spent / BUDGET_CAP) * 100), 0, 100);
    const counts = new Map();
    curLoadout.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));

    briefingModalEl.innerHTML = `
      <div class="game-modal-card" role="dialog" aria-modal="true" aria-label="Siversk Bridge Pre-Battle Briefing">
        <div class="card-meta">
          <div>
            <p class="eyebrow">CONTACT FRONT: THE LAST SPAN · MAP 01 VERTICAL SLICE</p>
            <h2>Siversk Steel Bridge — Command Briefing &amp; Requisition</h2>
          </div>
          ${
            state
              ? '<button type="button" class="btn" id="btn-close-briefing">Resume Battlefield</button>'
              : ''
          }
        </div>

        <div class="card-meta">
          <div class="chip-row" role="group" aria-label="Game Mode">
            <button type="button" class="chip ${mode === 'ai' ? 'is-active' : ''}" data-set-mode="ai">
              1v1 vs Tactical AI
            </button>
            <button type="button" class="chip ${mode === 'mp' ? 'is-active' : ''}" data-set-mode="mp">
              1v1 Online Multiplayer (WS Lockstep)
            </button>
            <button type="button" class="chip ${mode === 'replay' ? 'is-active' : ''}" data-set-mode="replay">
              Replay Theater
            </button>
          </div>

          <div class="chip-row" role="group" aria-label="Choose Faction">
            <button type="button" class="chip ${playerFaction === 'orelia' ? 'is-active' : ''}" data-set-faction="orelia">
              Republic of Orelia (OTF · South)
            </button>
            <button type="button" class="chip ${playerFaction === 'severia' ? 'is-active' : ''}" data-set-faction="severia">
              Severian Federation (SGA · North)
            </button>
          </div>
        </div>

        ${
          mode === 'mp'
            ? `
          <div class="panel-card" style="padding: 0.75rem;">
            <div class="card-meta">
              <strong style="font-size: var(--text-sm);">Online 1v1 Lockstep Room (/ws)</strong>
              <span class="badge badge-accent">${mp.status}</span>
            </div>
            <div class="chip-row" style="align-items: center;">
              <input
                type="text"
                id="mp-room-input"
                value="${mp.roomCode}"
                aria-label="Multiplayer room code"
                style="background: var(--surface-deep); border: 1px solid var(--border); color: var(--fg); padding: 0.4rem 0.65rem; border-radius: var(--radius-s); font-family: var(--font-mono); inline-size: 11rem;"
              />
              <button type="button" class="btn btn-primary" id="btn-mp-create">Create Room</button>
              <button type="button" class="btn" id="btn-mp-join">Join Room</button>
              <button type="button" class="btn" id="btn-mp-ready" ${mp.ws ? '' : 'disabled'}>Lock Loadout &amp; Ready</button>
              <button type="button" class="btn" id="btn-mp-start" ${mp.ws ? '' : 'disabled'}>Force Start Match</button>
            </div>
            <p class="muted" style="font-size: var(--text-xs);">
              OTF Slot: ${mp.players.orelia ? 'Connected' : 'Open'} ${mp.ready.orelia ? '(READY)' : ''} ·
              SGA Slot: ${mp.players.severia ? 'Connected' : 'Open'} ${mp.ready.severia ? '(READY)' : ''} ·
              Deterministic Seed: ${mp.seed}
            </p>
          </div>`
            : ''
        }

        ${
          mode === 'replay'
            ? `
          <div class="panel-card" style="padding: 0.75rem;">
            <div class="card-meta">
              <strong style="font-size: var(--text-sm);">Deterministic Replay Theater (~15 KB Logs)</strong>
              <span class="badge">${lastFinishedReplay ? 'Last Match Ready' : 'Load Replay JSON'}</span>
            </div>
            <div class="chip-row" style="align-items: center;">
              <input type="file" id="replay-file-input" accept=".json,application/json" style="font-size: var(--text-xs);" />
              <button type="button" class="btn btn-primary" id="btn-play-last-replay" ${lastFinishedReplay ? '' : 'disabled'}>
                Watch Last Recorded Match
              </button>
            </div>
          </div>`
            : ''
        }

        ${
          mode !== 'replay'
            ? `
          <div class="panel-card" style="padding: 0.75rem;">
            <div class="card-meta">
              <div>
                <p class="eyebrow">1,200-PT REQUISITION SHOP (${playerFaction === 'orelia' ? 'ORELIA OTF' : 'SEVERIA SGA'})</p>
                <strong>${spent} / ${BUDGET_CAP} pts</strong>
                <span class="muted" style="font-size: var(--text-xs);">(${remaining} pts remaining · ${curLoadout.length} selections)</span>
              </div>
              <div class="chip-row">
                <button type="button" class="chip is-active" id="btn-req-preset">Balanced Spearhead Preset</button>
                <button type="button" class="chip" id="btn-req-clear">Clear Force</button>
              </div>
            </div>

            <div class="morale-meter-bar" style="block-size: 0.55rem;">
              <div class="morale-meter-fill" style="inline-size: ${pct}%; background: ${playerFaction === 'orelia' ? 'var(--faction-orelia)' : 'var(--faction-severia)'};"></div>
            </div>

            <div class="chip-row">
              ${
                counts.size === 0
                  ? '<span class="muted" style="font-size: var(--text-xs);">Force empty — add units below or click Balanced Spearhead Preset.</span>'
                  : Array.from(counts.entries())
                      .map(([id, qty]) => {
                        const u = getUnitCatalogEntry(playerFaction, id);
                        return `<button type="button" class="chip is-active" data-req-remove="${id}" title="Click to remove one">${qty}× ${u?.name || id} ×</button>`;
                      })
                      .join('')
              }
            </div>

            <div class="req-shop-grid">
              ${catalog
                .map((u) => {
                  const id = u.id || u.typeId;
                  const canAfford = spent + u.cost <= BUDGET_CAP;
                  const qty = counts.get(id) || 0;
                  return `
                    <div class="req-unit-card">
                      <div class="card-meta">
                        <strong style="font-size: var(--text-xs);">${u.name}</strong>
                        <span class="badge">${u.cost} pt</span>
                      </div>
                      <p class="muted" style="font-size: 0.72rem;">${u.role || u.description || u.category || ''}</p>
                      <div class="card-meta">
                        <span class="muted" style="font-family: var(--font-mono); font-size: 0.68rem;">${formatCatalogSummary(u)}</span>
                        <button
                          type="button"
                          class="hud-mini-btn ${canAfford ? 'is-active' : ''}"
                          data-req-add="${id}"
                          ${canAfford ? '' : 'disabled style="opacity: 0.4;"'}
                        >
                          + Add${qty > 0 ? ` (${qty})` : ''}
                        </button>
                      </div>
                    </div>`;
                })
                .join('')}
            </div>
          </div>`
            : ''
        }

        <div class="card-meta" style="margin-block-start: 0.25rem;">
          <span class="muted" style="font-size: var(--text-xs);">
            Controls: Left-drag box-select · Right-drag cover &amp; armor facing · WASD pan · Scroll zoom · Q/W/E/R/A/D/F/S hotkeys
          </span>
          <div class="chip-row">
            ${
              mode === 'ai'
                ? `
              <button type="button" class="btn" id="btn-deploy-arrange" ${curLoadout.length === 0 ? 'disabled' : ''}>
                Deploy &amp; Arrange Units
              </button>
              <button type="button" class="btn btn-primary" id="btn-deploy-launch" ${curLoadout.length === 0 ? 'disabled' : ''}>
                ▶ DEPLOY &amp; LAUNCH BATTLE
              </button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    briefingModalEl.querySelector('#btn-close-briefing')?.addEventListener('click', () => {
      briefingOpen = false;
      briefingModalEl.hidden = true;
    });

    briefingModalEl.querySelectorAll('[data-set-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.setMode;
        renderBriefingModal();
      });
    });

    briefingModalEl.querySelectorAll('[data-set-faction]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playerFaction = btn.dataset.setFaction;
        renderBriefingModal();
      });
    });

    briefingModalEl.querySelector('#btn-req-preset')?.addEventListener('click', () => {
      loadouts[playerFaction] = [...(PRESET_LOADOUTS?.[playerFaction] || [])];
      if (state && state.phase === 'deploy' && typeof applyLoadoutToFaction === 'function') {
        applyLoadoutToFaction(state, playerFaction, loadouts[playerFaction], BUDGET_CAP);
      }
      renderBriefingModal();
    });

    briefingModalEl.querySelector('#btn-req-clear')?.addEventListener('click', () => {
      loadouts[playerFaction] = [];
      renderBriefingModal();
    });

    briefingModalEl.querySelectorAll('[data-req-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.reqAdd;
        const entry = getUnitCatalogEntry(playerFaction, id);
        if (entry && calcLoadoutCost(playerFaction) + entry.cost <= BUDGET_CAP) {
          loadouts[playerFaction].push(id);
          renderBriefingModal();
        }
      });
    });

    briefingModalEl.querySelectorAll('[data-req-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.reqRemove;
        const idx = loadouts[playerFaction].lastIndexOf(id);
        if (idx !== -1) {
          loadouts[playerFaction].splice(idx, 1);
          renderBriefingModal();
        }
      });
    });

    briefingModalEl.querySelector('#btn-deploy-launch')?.addEventListener('click', () => {
      audio.unlock?.();
      audio.playRadioClick?.('order');
      startNewMatch({ autoStartBattle: true });
    });

    briefingModalEl.querySelector('#btn-deploy-arrange')?.addEventListener('click', () => {
      audio.unlock?.();
      audio.playRadioClick?.('order');
      startNewMatch({ autoStartBattle: false });
    });

    // MP room controls
    const roomInput = briefingModalEl.querySelector('#mp-room-input');
    roomInput?.addEventListener('input', () => {
      mp.roomCode = roomInput.value.trim().toUpperCase() || 'BRIDGE-1';
    });
    briefingModalEl.querySelector('#btn-mp-create')?.addEventListener('click', () => connectMp('create'));
    briefingModalEl.querySelector('#btn-mp-join')?.addEventListener('click', () => connectMp('join'));
    briefingModalEl.querySelector('#btn-mp-ready')?.addEventListener('click', () => {
      if (mp.ws && mp.ws.readyState === WebSocket.OPEN) {
        mp.ws.send(JSON.stringify({ type: 'SET_LOADOUT', loadout: loadouts[playerFaction], ready: true }));
      }
    });
    briefingModalEl.querySelector('#btn-mp-start')?.addEventListener('click', () => {
      if (mp.ws && mp.ws.readyState === WebSocket.OPEN) {
        mp.ws.send(JSON.stringify({ type: 'START_MATCH', loadouts }));
      }
    });

    // Replay Theater controls
    briefingModalEl.querySelector('#btn-play-last-replay')?.addEventListener('click', () => {
      if (lastFinishedReplay) startNewMatch({ replayData: lastFinishedReplay });
    });
    briefingModalEl.querySelector('#replay-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          startNewMatch({ replayData: parsed });
        } catch {
          pushRadio('Invalid replay JSON file.', 'danger');
        }
      };
      reader.readAsText(file);
    });
  }

  // --- After-Action Report (AAR) Modal ---
  function renderAarModal() {
    if (!state) return;
    const winner = state.winner || 'draw';
    const winnerTitle =
      winner === 'orelia'
        ? 'REPUBLIC OF ORELIA (OTF) VICTORY'
        : winner === 'severia'
          ? 'SEVERIAN FEDERATION (SGA) VICTORY'
          : 'TACTICAL STALEMATE';
    const finalHash = computeStateHash(state);
    const vls = getVls(state);
    const oVls = vls.filter((v) => v.owner === 'orelia').length;
    const sVls = vls.filter((v) => v.owner === 'severia').length;
    const duration = formatClock((state.tick || 0) / SIM_TICK_RATE);
    const oStats = state.factions?.orelia?.stats || {};
    const sStats = state.factions?.severia?.stats || {};
    const totalExplosions = (oStats.explosionsCaused ?? 0) + (sStats.explosionsCaused ?? 0);

    aarModalEl.innerHTML = `
      <div class="game-modal-card" style="max-inline-size: 46rem;" role="dialog" aria-modal="true" aria-label="After-Action Report">
        <div class="card-meta">
          <span class="badge ${winner === 'orelia' ? 'badge-orelia' : winner === 'severia' ? 'badge-severia' : 'badge-accent'}">
            AFTER-ACTION REPORT · SIVERSK BRIDGE
          </span>
          <span class="badge">HASH: ${finalHash}</span>
        </div>
        <h2>${winnerTitle}</h2>
        <p class="muted">${state.winReason || 'Battle concluded under deterministic 30 Hz state machine.'}</p>

        <div class="sim-metrics-grid">
          <div class="metric-box">
            <span>VICTORY LOCATIONS</span>
            <strong>OTF ${oVls} · SGA ${sVls}</strong>
          </div>
          <div class="metric-box">
            <span>INFANTRY CASUALTIES</span>
            <strong>OTF ${oStats.soldiersLost ?? 0} · SGA ${sStats.soldiersLost ?? 0}</strong>
          </div>
          <div class="metric-box">
            <span>ARMOR DESTROYED</span>
            <strong>OTF ${oStats.vehiclesLost ?? 0} · SGA ${sStats.vehiclesLost ?? 0}</strong>
          </div>
          <div class="metric-box">
            <span>EXPLOSIONS / DURATION</span>
            <strong>${totalExplosions} · ${duration}</strong>
          </div>
        </div>

        <div class="chip-row" style="justify-content: flex-end; margin-block-start: 0.5rem;">
          <button type="button" class="btn" id="btn-aar-inspect">Inspect Battlefield</button>
          <button type="button" class="btn" id="btn-aar-download" ${lastFinishedReplay ? '' : 'disabled'}>
            Download 15 KB Replay (.json)
          </button>
          <button type="button" class="btn" id="btn-aar-watch" ${lastFinishedReplay ? '' : 'disabled'}>
            Watch Instant Replay
          </button>
          <button type="button" class="btn btn-primary" id="btn-aar-again">Play Again</button>
        </div>
      </div>
    `;
    aarModalEl.hidden = false;

    aarModalEl.querySelector('#btn-aar-inspect')?.addEventListener('click', () => {
      aarModalEl.hidden = true;
    });
    aarModalEl.querySelector('#btn-aar-again')?.addEventListener('click', () => {
      aarModalEl.hidden = true;
      briefingOpen = true;
      briefingModalEl.hidden = false;
      renderBriefingModal();
    });
    aarModalEl.querySelector('#btn-aar-watch')?.addEventListener('click', () => {
      if (lastFinishedReplay) startNewMatch({ replayData: lastFinishedReplay });
    });
    aarModalEl.querySelector('#btn-aar-download')?.addEventListener('click', () => {
      if (!lastFinishedReplay) return;
      const blob = new Blob([JSON.stringify(lastFinishedReplay, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `contact-front-siversk-${finalHash.toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // --- Top HUD & Deploy Bar Button Wiring ---
  btnPause.addEventListener('click', () => {
    if (mode === 'mp') return;
    paused = !paused;
    updateTopHud();
  });
  btnSpeed1.addEventListener('click', () => {
    simSpeed = 1;
    updateTopHud();
  });
  btnSpeed2.addEventListener('click', () => {
    if (mode === 'mp') return;
    simSpeed = 2;
    updateTopHud();
  });
  btnStyle.addEventListener('click', () => executeCommandAction('STYLE'));
  btnMute.addEventListener('click', () => {
    audio.toggleMute?.();
    updateTopHud();
  });
  btnBriefing.addEventListener('click', () => {
    briefingOpen = true;
    briefingModalEl.hidden = false;
    renderBriefingModal();
  });
  btnStartBattle.addEventListener('click', () => {
    if (!state) return;
    audio.unlock?.();
    audio.playRadioClick?.('order');
    enqueueCommand({ cmd: 'START_BATTLE', faction: playerFaction });
    deployBarEl.hidden = true;
    pushRadio('All units weapons free — Siversk Bridge assault commenced!', 'good');
  });
  btnOpenReq.addEventListener('click', () => {
    briefingOpen = true;
    briefingModalEl.hidden = false;
    renderBriefingModal();
  });

  // --- Global Keyboard Hotkeys (Active only when Play tab is visible & no input focused) ---
  function onKeyDown(e) {
    if (!isActive || briefingOpen) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const k = e.key.toLowerCase();
    if (k === 'escape') {
      if (targetingMode) {
        setTargetingMode(null);
      } else {
        selectedUnitIds.clear();
        primarySelectedId = null;
        syncRendererSelection();
        renderInspector();
        updateCommandBarState();
      }
      return;
    }
    if (k === ' ') {
      if (mode !== 'mp') {
        e.preventDefault();
        paused = !paused;
        updateTopHud();
      }
      return;
    }
    if (k === 'm') {
      audio.toggleMute?.();
      updateTopHud();
      return;
    }

    // Control groups 1..9
    if (k >= '1' && k <= '9') {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const ids = getSelectedOwnUnits().map((u) => u.id);
        if (ids.length) controlGroups.set(k, ids);
      } else if (controlGroups.has(k)) {
        const ids = (controlGroups.get(k) || []).filter((id) =>
          (state?.units || []).some((u) => u.id === id && u.alive !== false)
        );
        if (ids.length) {
          selectedUnitIds = new Set(ids);
          primarySelectedId = ids[0];
          syncRendererSelection();
          renderInspector();
          updateCommandBarState();
        }
      }
      return;
    }

    // QWER / Tactical hotkeys (avoid clashing with WASD camera pan when holding nothing? Wait: W/A/S/D pan camera ONLY when no modifier? Wait: BattleRenderer uses WASD or Arrow keys — check BattleRenderer!)
    // Actually: let's map hotkeys cleanly: F (Hold-Fire), R (Fallback), C (Cutaway), V (CC2), E (Off-Map HE), Q (Attack-Move alias), and if user taps A/D/S/W? Wait: BattleRenderer uses WASD for camera pan!
    // Let's keep [F], [R], [C], [V], [E], [Q] as instant keys, and [Shift+A/D/S/W] OR click buttons so WASD camera panning never fights tactical hotkeys!
    if (k === 'f') {
      executeCommandAction('HOLD_FIRE');
    } else if (k === 'r') {
      executeCommandAction('FALLBACK');
    } else if (k === 'c') {
      executeCommandAction('CUTAWAY');
    } else if (k === 'v') {
      executeCommandAction('STYLE');
    } else if (k === 'e') {
      executeCommandAction('OFFMAP_HE');
    } else if (k === 'q') {
      executeCommandAction('ATTACK_MOVE');
    } else if (e.shiftKey && k === 'a') {
      executeCommandAction('ATTACK_MOVE');
    } else if (e.shiftKey && k === 'd') {
      executeCommandAction('ASSAULT');
    } else if (e.shiftKey && k === 's') {
      executeCommandAction('POP_SMOKE');
    } else if (e.shiftKey && k === 'w') {
      executeCommandAction('OFFMAP_SMOKE');
    }
  }

  window.addEventListener('keydown', onKeyDown);

  // Initial briefing render + preview state behind modal
  state = createGameState({
    seed: 2026,
    playerFaction,
    budget: BUDGET_CAP,
    oreliaLoadout: [...loadouts.orelia],
    severiaLoadout: [...loadouts.severia],
    autoStartBattle: false
  });
  renderBriefingModal();

  return {
    setActive(active) {
      const next = Boolean(active);
      if (isActive === next) return;
      isActive = next;
      if (isActive) {
        if (!renderer) {
          initRenderer();
          syncRendererFull();
        }
        renderer?.resize?.();
        requestAnimationFrame(() => renderer?.resize?.());
        setTimeout(() => renderer?.resize?.(), 120);
        updateAllHud();
        lastFrameMs = 0;
        accumulator = 0;
        if (!rafId) rafId = requestAnimationFrame(frameLoop);
      } else {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }
    },
    resize() {
      renderer?.resize?.();
    },
    getState() {
      return state;
    },
    getRenderer() {
      return renderer;
    },
    startQuickBattle() {
      startNewMatch({ autoStartBattle: true });
    },
    destroy() {
      isActive = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      disconnectMp();
      renderer?.dispose?.();
      audio?.dispose?.();
    }
  };
}
