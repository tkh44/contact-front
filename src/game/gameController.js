import { fieldObjective } from './objectiveOrders.js';
import { towChoice } from './vehicleTow.js';
import { sessionGuard } from './sessionGuard.js';
import { MEDICS } from './combatMedic.js';
import { AID_SECONDS } from './casualtyAid.js';
import { ROUT_RALLY_RANGE } from './rally.js';
import { missionDefs, missionBrief } from './campaign.js';
import { optionalOrder, optionalResult, optionalSite, optionalStatus } from './campaignGoals.js';
import { crossingSites, crossingStatus } from './campaignHud.js';
import { canDispatch, campaignDeployment, campaignObjective, campaignProgress, campaignSites, reliefSecured } from './campaignBattle.js';
import { serviceDebrief } from './serviceRecord.js';
import { mountCampaignHQ } from './campaignHQ.js';
import { fieldSave, openMission, transferMission, takeTransfer } from './campaignSession.js';
import { escortChoice } from './armorEscort.js';
import { fireteamAction } from './fireteams.js';
import { RESPONSE_REDUCTION, commandBenefits, commandStatus, RECOVERY_BONUS, RALLY_RELIEF, RALLY_MORALE } from './commandSupport.js';
import { wreckAt } from './wreckCover.js';
import { trenchAtPointer } from './trenchOrders.js';
import { earthworkAt, EARTHWORKS, earthworkPoint, traverse } from './earthworks.js';
import { groundOrder, crossingNotice, movementPreview } from './movementPreview.js';
import { createPanelRectCache } from './layoutCache.js';
import { controlsObjective } from './objectiveDefense.js';
import { bindConvoyPanel, convoyLocation } from './convoyPanel.js';
import { mapId, mapName, isOrchard, isAxle, isLaurelGate } from './scenario.js';
import { findBattlefield } from './battlefieldCatalog.mjs';
import { soloRules } from './soloRules.js';
import { GATE_CITADEL_HOLD_SEC, FOUR_VL_HOLD_SEC } from './laurelGateMission.js';
import { ticketForecast, flagStatus } from './battleHistory.js';
import { crewPanel } from './crewPanel.js';
import { assaultSeconds, canAssaultVehicle, hasContact, vehicleCondition } from './armor.js';
import { garrisonSites, garrisonSite, isPostId, canEnter, buildingIntel, GARRISON_CAPACITY } from './garrison.js';
import { rallyOfficer } from './tacticalPreview.js';
import { casualtyReview, bindCasualtyReview } from './casualtyReview.js';
import { reviewPanel, withVehicleLosses } from './reviewPanel.js';
import { roomCodeForInput, roomSocketUrl } from './roomRoute.js';
import { multiplayerEnabled } from './features.js';
import { buildingCondition, buildingDamageStage, buildingProtection } from './buildingDamage.js';
import { boardingPreview, boardingQueue, loadingStatus } from './transportView.js';
import { dragAxis, markRun } from './strafeAim.js';
import { airPlan } from './airSupport.js';
import { mountSupportCommands } from './supportCommands.js';
import { mortarSupport } from './fireSupport.js';
import { deploymentPlans, deploymentAssignment } from './deploymentPlans.js';
import { STOCK } from './logistics.js';
import { burstBreakdown } from './individualAmmo.js';
import { forcePlanner, PLANNER_BUDGET } from './forcePlanner.js';
import { boardMarkup, connectBoard, factionBadge } from './briefingBoard.js';
import { mountReconReveal } from './reconReveal.js';
import { missionFor, dispatchFor } from './mission.js';
import { replaySession, forkCheckpoint, SKIP, saveAttempt } from './replaySession.js';
import { mountReplayLibrary, downloadReplay } from './replayLibrary.js';
import { mountReplayTimeline } from './replayTimeline.js';
import { makeCheckpoint, readSave, restoreSave, writeSave } from './soloSave.js';
import { openingOrders, openings, gateDefensePlans } from './openingOrders.js';
import { drawOrderTerrain, relaySeconds } from './fieldMap.js';
import { drawOperations, mapFireTarget } from './operationsMap.js';
import { showOrderEditor, relocate } from './orderEditor.js';
import { CommandPlan, idleUnits, objectiveLabel, objectiveNames, orderProblems, situation } from './commandPlan.js';
import {
  MAP_BOUNDS,
  setupZoneFor,
  CROSSINGS,
  RIVER_POLYLINE,
  ROAD_SEGMENTS,
  RIDGE_TRAILS,
  INITIAL_FORESTS,
  INITIAL_BUILDINGS,
  getElevationAt,
  getSlopeAt,
  isInSetupZone, isOnFord, isWaterAt, isOnFootbridge
} from './mapData.js';
import {
  sampleDeployLosArc, previewDeploySpot, sniperAimRequiredTicks, inspectTransport, passengerTeams, repairEstimate, getUnitDefinition,
  SIM_TICK_RATE, MAX_BATTLE_TICKS, AREA_FIRE_SECONDS, RELAY_LINK_RANGE, RELAY_FIRE_SECONDS, fireSolution, RALLY_COOLDOWN_SECONDS, rallyInfo, seekCoverPoints,
  UNIT_CATALOG, isInsideBuilding, lowAmmo, carriesFrag, contactAssaultPlan, contactAssaultBlocked,
  FORCE_BUDGET as BUDGET_CAP,
  buildTaskForce,
  PRESET_LOADOUTS,
  createGameState,
  stepGameState,
  getCoverPreviewSpots,
  computeStateHash,
  createReplayRecorder,
  stepReplayPlayback
} from './simCore.js';
import { openStressDemo } from './stressDemo.js';
import { createLiveSimulation } from './liveSimulation.js';
import { computeAiCommands } from './aiCommander.js';
import { viewConditions } from './atmosphereControls.js';
import { openExplorer } from './mapExplorer.js';
import { createScene } from './sceneClient.js';
import { CombatAudio } from './combatAudio.js';
import { missileThreat, missileSmokeHint } from './missileAlerts.js';
import { componentInfo } from './vehicleDamage.js';
import { scoutSniper, scoutAction, scoutDetail } from './scoutView.js';
import { createHudPreferences } from './hudPreferences.js';
import { updateStrength } from './rosterStrength.js';
import { unitLabel } from './unitPlates.js';
import { equipCommands, unitInsignia } from './insignia.js';

const DAMAGE_LABELS = ['Intact','Light damage','Damaged','Critical','Collapsed'];
const HIT_SOURCES = {jet:'Airstrike',strafe:'Strafing run',charge:'Demolition charge',rocket:'AT rocket',atgm:'Guided missile',
  gun_ap:'AT gun AP',gun_he:'Gun HE',tank_ap:'Tank AP',autocannon:'Autocannon'};

const LOCKSTEP_DELAY_TICKS = 2;
const MATCH_DURATION_SEC = MAX_BATTLE_TICKS / SIM_TICK_RATE;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function formatCallsign(u) {
  return u.id.split('_').pop().padStart(2, '0') + ' ' + unitLabel(u);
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

const spotterHelp = `With a clear view, spots for rifles and MGs within ${RELAY_LINK_RANGE} m firing through smoke.`;
const canRequestSpotter = u => u.crewWeapon==='mg' || getUnitDefinition(u.typeId)?.fireteams;

function formatCatalogSummary(u) {
  if (!u) return '';
  if (u.category === 'support') {
    const kind = u.supportKind === 'he' ? 'Heavy HE Salvo' : 'Smoke Screen';
    return `+${u.charges || 2}× ${kind} Missions`;
  }
  if (u.isVehicle) {
    const arm = u.armor ? `F${u.armor.front}/S${u.armor.side}/R${u.armor.rear}mm` : 'Armored';
    const era = u.eraBlocks ? ` · ${u.eraBlocks} ERA` : '';
    return `${arm}${era} · ${u.mobility}${u.seats ? " · "+u.seats+" seats" : ""}${u.variant==='recon' ? " · "+spotterHelp : ""}`;
  }
  const bits = [`${u.squadSize || 1}-man`];
  if (u.rockets) bits.push(`${u.rockets} AT`);
  if (u.atgmAmmo) bits.push(`${u.atgmAmmo} ATGM`);
  if (u.breachCharges) bits.push(`${u.breachCharges} Thermo`);
  if (u.hasReconDrone) bits.push('Drone spots concealed enemies automatically');
  if (u.isOfficer) bits.push(commandBenefits(u.commandRadius), spotterHelp, `Y · Rally infantry every ${RALLY_COOLDOWN_SECONDS} s`);
  if (carriesFrag(u)) bits.push('1 Frag');
  if (u.smokeCharges) bits.push(`${u.smokeCharges} Smoke`);
  return bits.join(' · ');
}

function getUnitCatalogEntry(faction, typeId) {
  const list = UNIT_CATALOG?.[faction] || [];
  return list.find((u) => u.id === typeId || u.typeId === typeId) || null;
}

// Use the document's resolved scenario, including a remembered map with no URL parameter.
export function roomRequest(action, roomCode, faction) {
  if (!multiplayerEnabled) return null;
  return action === 'create'
    ? { type: 'CREATE_ROOM', roomCode, mapId, faction, seed: Math.floor(1000 + Math.random() * 90000) }
    : { type: 'JOIN_ROOM', roomCode, mapId };
}

export function initPlayableGame(rootEl) {
  const params = new URLSearchParams(window.location.search);
  const sky=viewConditions(params);
  if (params.get('stress')==='1') return openStressDemo(rootEl);
  if (params.get('explore')==='1') return openExplorer(rootEl,params);
  if (isLaurelGate && typeof document !== 'undefined') {
    document.title = 'CONTACT FRONT: LAUREL GATE';
    const footSpans = document.querySelectorAll('.dashboard-footer span');
    if (footSpans[0]) footSpans[0].textContent = 'Contact Front · Laurel Gate';
    if (footSpans[1]) footSpans[1].textContent = 'Smoky Mountain Gateway';
  }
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
  let airAxis = 0, strafeDrag = null;
  let targetingMode = null, mapSupportAim = null;
  const isMortarCall = mode => mode==='MORTAR_HE' || mode==='MORTAR_SMOKE';
  let briefingOpen = true;
  let activeDeployPreset = null, lastFormation = null;

  let deployGesture = null, deployNoticeTimer;
  let pressedHouse = null;
  let transportHover = null;
  let aarShown = false;

  const loadouts = {
    orelia: [...(PRESET_LOADOUTS?.orelia || [])],
    severia: [...(PRESET_LOADOUTS?.severia || [])]
  };

  let state = null;
  let live = null;
  let inFlight = false;
  let bootOrder = null;
  let runLocally = false;
  let selectedUnitIds = new Set();
  let primarySelectedId = null;
  const controlGroups = new Map(); // '1'..'9' -> string[]

  // Replay state
  let replayRecorder = null;
  let lastFinishedReplay = null;
  let activeReplay = null;
  let returnReport = null;
  let viewer = null;
  let pendingSeek = null;
  let seekError = '';
  let practice = null;
  let bookmark = null;
  let verification = null;
  const changes = new WeakMap();

  // Pending commands for next local tick
  const plan = new CommandPlan();
  const committed = new Set();
  let proposal = null;
  const pendingLocalCmds = plan.commands;
  let guide = false;
  let guideStarted = false;
  let firstEngagement = null;
  let guideSmoke = 0;
  const pinAlerts = new Map();
  let lastIncident = null;
  let lastIncidentTick = -Infinity;
  let visibleContacts = new Set();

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
    localHashesByTick: new Map(),
    remoteHashesByTick: new Map(),
    waitingForPeer: false
  };

  // --- Build DOM Shell ---
  rootEl.innerHTML = `
    <div class="game-shell" id="game-shell">
      <div id="chart-status" hidden>Map view · Enable WebGL 2 for 3D</div>
      <div class="game-canvas-host" id="game-canvas-host">
        <canvas id="game-battle-canvas" tabindex="-1" aria-label="Contact Front — ${mapName} 3D Battlefield"></canvas>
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

            <div class="hud-score-bar" aria-label="${isAxle?'Convoy progress':'Victory points'} and battle clock">
              <strong style="color: var(--faction-orelia);" id="hud-score-orelia">OTF 0</strong>
              <div class="hud-tug-track" aria-hidden="true">
                <div id="hud-tug-orelia" style="inline-size: 50%; background: var(--faction-orelia);"></div>
                <div id="hud-tug-severia" style="inline-size: 50%; background: var(--faction-severia);"></div>
              </div>
              <strong style="color: var(--faction-severia);" id="hud-score-severia">SGA 0</strong>
              <span class="muted">|</span>
              <strong id="hud-clock">${formatClock(MATCH_DURATION_SEC)}</strong>
            </div>
            <button type="button" id="dispatch-evacuation" hidden>Send last truck</button>
            <span id="territory" aria-label="${isAxle ? 'Convoy objective' : isLaurelGate ? 'Breakthrough phase and objective hold times' : 'Your objective points and ticket trend'}"></span>
          </div>

          <div class="hud-cluster hud-interactive" id="hud-vl-bar" aria-label="${isAxle?'Convoy locations':'Victory Locations'}"></div>

          <div class="hud-cluster hud-interactive" role="group" aria-label="Battle controls">
            <button type="button" class="hud-mini-btn" id="btn-hud-pause" title="Pause / Resume [Space]">⏸</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-slow" title="Half speed">½×</button>
            <button type="button" class="hud-mini-btn is-active" id="btn-hud-speed1" title="1x Simulation Speed">1×</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-speed2" title="2x Simulation Speed">2×</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-style" title="Toggle Perspective / overhead [V]">Perspective</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-mute" title="Toggle Combat Audio [M]">Sound on</button>
            <button type="button" class="hud-mini-btn" id="btn-hud-briefing">Menu</button>
          </div>
        </div>

        <section class="game-deploy-bar hud-interactive" id="game-deploy-bar" aria-label="Tactical Deployment" hidden>
          <div class="deploy-heading">
            <button type="button" id="deploy-back"></button>
            <strong class="badge">Tactical Deployment</strong>
          </div>
          <div class="deploy-objective" role="group" aria-label="Mission objective">
            <strong id="deploy-goal"></strong>
            <span id="deploy-condition"></span>
          </div>
          <div class="deploy-actions">
            <button type="button" class="btn" id="btn-open-req-shop">Choose force</button>
            <details id="deploy-formations">
              <summary>Formations</summary>
              <div id="deploy-presets" role="group" aria-label="Starting positions">
                <span id="deploy-description"></span>
                ${deploymentPlans('orelia').map(()=>'<button type="button" class="deploy-preset-chip" aria-describedby="deploy-description"></button>').join('')}
              </div>
            </details>
            <button type="button" class="btn btn-primary" id="btn-start-battle-now">Start battle ▶</button>
          </div>
        </section>
        <div id="deploy-detail">
          <div><strong id="deploy-assignment"></strong><span id="deploy-status-pill" class="deploy-status-pill" aria-live="polite"></span></div>
          <span id="deploy-notice" role="alert" hidden></span>
          <span id="deploy-hint-text">Drag or right-click to place · Right-drag to face · Click a house to garrison · Right-click a carrier to board</span>
        </div>
        <div class="transport-hover-tip" id="transport-hover-tip" hidden role="status" aria-live="polite"></div>

        <aside class="hud-interactive field-coach" id="field-coach" hidden>
          <div><strong id="coach-step"></strong><button id="coach-close">End guide</button></div>
          <p id="coach-copy"></p>
          <button id="coach-mortar" hidden>Screen the road with mortar smoke</button>
        </aside>
        <!-- Tactical Radio Feed -->
        <div class="game-radio-feed" id="game-radio-feed" aria-live="polite"></div>

        ${isAxle ? '<section id="convoy-panel" class="hud-interactive" aria-label="Dispatch fuel trucks"></section>' : ''}
        <nav id="platoon" data-map="${mapId}" class="hud-interactive" aria-label="Platoon roster"></nav>
        <!-- Bottom-Left Unit Inspector -->
        <aside class="game-hud-inspector hud-interactive" id="game-hud-inspector" aria-label="Selected Unit Inspector"></aside>

        <!-- Bottom-Center QWER Tactical Command Bar -->
        <div class="game-hud-cmdwrap">
          <section id="replay-timeline" class="replay-timeline hud-interactive" aria-label="Replay controls" hidden></section>
          <button type="button" class="hud-interactive" id="edit-orders" aria-haspopup="dialog" title="Edit planned orders · Backspace removes the last order · Space resumes" hidden></button>
          <div class="field-hint" id="field-hint"></div>
          <div class="targeting-banner" id="hud-targeting-banner" hidden></div>
          <div class="game-hud-cmdbar hud-interactive" id="game-hud-cmdbar" role="group" aria-label="Tactical Commands">
            <button type="button" class="cmd-btn" data-cmd="ATTACK_MOVE" title="Advance [Q] · A stationary rifle or MG team within 65 m can cover your advance if it can engage the shooter. Two rifle squads advancing together can take turns covering each other on contact.">
              <span class="cmd-key">Q</span><span>Advance</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="FAST_MOVE" title="Rush [J] · Sprint to ground, trading stamina for speed">
              <span class="cmd-key">J</span><span>Rush</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="FIRE" title="Fire from here [F] · Click an enemy to focus or terrain to suppress for ${AREA_FIRE_SECONDS} seconds">
              <span class="cmd-key">F</span><span>Fire</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="ASSAULT" title="Assault [X] · Click infantry to close to grenade range with covering fire, a building to clear it, or exposed armor to plant a charge.">
              <span class="cmd-key">X</span><span>Assault</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="HOLD_FIRE" title="Toggle Hold-Fire Ambush [Shift+F]">
              <span class="cmd-key">⇧F</span><span>Ambush</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="POP_SMOKE" title="Pop Unit Smoke [G]">
              <span class="cmd-key">G</span><span>Smoke</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="FALLBACK" title="Reverse / Tactical Fallback [R]">
              <span class="cmd-key">R</span><span>Fallback</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="FOLLOW" title="Track selected unit [T]">
              <span class="cmd-key">T</span><span>Follow</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="ALERT" title="Go to last radio alert [L]">
              <span class="cmd-key">L</span><span>Alert</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="CUTAWAY" title="Toggle Roof Cutaways & Canopy Fade [C]">
              <span class="cmd-key">C</span><span>Cutaway</span>
            </button>
            <button type="button" class="cmd-btn" data-cmd="STOP" title="Halt and clear queued orders [H]">
              <span class="cmd-key">H</span><span>Halt</span>
            </button>
          </div>
        </div>

        <section class="hud-interactive" id="orders-desk" aria-label="Opening orders" hidden>
          <div class="order-options">
            ${openings.map(o => `<button type="button" data-opening="${o.id}">${o.name}</button>`).join('')}
          </div>
          <div id="order-summary" aria-live="polite"></div>
          <button type="button" id="orders-apply"></button>
        </section>
        <!-- Bottom-Right Interactive Tactical Minimap -->
        <div class="game-hud-minimap hud-interactive" aria-label="Tactical Minimap">
          <div class="minimap-head">
            <button type="button" id="map-toggle" aria-expanded="false" aria-controls="game-minimap-canvas">Expand [O]</button>
            <button type="button" id="opening-toggle" title="Pause and plan orders for unassigned units [P]" aria-controls="orders-desk" aria-expanded="false" hidden>Plans [P]</button>
            <span>N ↑</span>
            <span id="minimap-coords">0, 0</span>
          </div>
          <canvas id="game-minimap-canvas" width="260" height="174" aria-label="Battlefield map"></canvas>
          <div class="map-help" hidden>Right-click a flag to hold it from cover · Shift queues · O closes map</div>
        </div>
      </div>

      <!-- Pre-Battle Briefing & Requisition Overlay -->
      <div class="game-modal-backdrop" id="game-briefing-modal"></div>

      <!-- End-of-Battle After-Action Report (AAR) Overlay -->
      <div class="game-modal-backdrop" id="game-aar-modal" hidden></div>
    </div>
  `;

  // DOM handles
  const AbortCtor = rootEl?.ownerDocument?.defaultView?.AbortController || (typeof window !== 'undefined' ? window.AbortController : null);
  const uiAbort = typeof AbortCtor === 'function' ? new AbortCtor() : null;
  const uiSignal = uiAbort ? { signal: uiAbort.signal } : undefined;
  const canvasHostEl = rootEl.querySelector('#game-canvas-host');
  const canvasEl = rootEl.querySelector('#game-battle-canvas');
  let reconReveal = null;
  const errorBannerEl = rootEl.querySelector('#game-error-banner');
  const errorTitleEl = rootEl.querySelector('#game-error-title');
  const errorDetailEl = rootEl.querySelector('#game-error-detail');
  const phaseBadgeEl = rootEl.querySelector('#hud-phase-badge');
  const dispatch = rootEl.querySelector('#dispatch-evacuation');
  dispatch.onclick = () => {
    if (mode !== 'replay' && canDispatch(state)) enqueueCommand({cmd:'DISPATCH_EVACUATION',faction:playerFaction});
  };
  const scoreOreliaEl = rootEl.querySelector('#hud-score-orelia');
  const scoreSeveriaEl = rootEl.querySelector('#hud-score-severia');
  const tugOreliaEl = rootEl.querySelector('#hud-tug-orelia');
  const tugSeveriaEl = rootEl.querySelector('#hud-tug-severia');
  const clockEl = rootEl.querySelector('#hud-clock');
  const vlBarEl = rootEl.querySelector('#hud-vl-bar');
  const deployBarEl = rootEl.querySelector('#game-deploy-bar');
  const deployStatus = rootEl.querySelector('#deploy-status-pill');
  const presetButtons = deployBarEl.querySelectorAll('.deploy-preset-chip');
  const formations = deployBarEl.querySelector('#deploy-formations');
  const transportTip = rootEl.querySelector('#transport-hover-tip');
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
  const timelineEl = rootEl.querySelector('#replay-timeline');
  const timeline = mountReplayTimeline(timelineEl, {
    seek: seekReplay, toggle: toggleReplay, fork: playFromHere, cancel: cancelSeek, clock: formatClock
  });
  const updateSupportCommands = mountSupportCommands(cmdBarEl);
  equipCommands(cmdBarEl);
  cmdBarEl.querySelector('.fire-support').insertAdjacentHTML('beforebegin', `
    <button type="button" class="cmd-btn cmd-transport" data-cmd="TRANSPORT" hidden>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 16V8h13l4 4v4h-2m-12 0h8M6 16a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 16a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 4v6m-3-3 3 3 3-3"/></svg>
      <span class="cmd-key">N</span><span id="cmd-label-transport">Board</span>
    </button>`);
  const btnSlow = rootEl.querySelector('#btn-hud-slow');
  const btnSpeed1 = rootEl.querySelector('#btn-hud-speed1');
  const btnSpeed2 = rootEl.querySelector('#btn-hud-speed2');
  const btnStyle = rootEl.querySelector('#btn-hud-style');
  const btnMute = rootEl.querySelector('#btn-hud-mute');
  const btnBriefing = rootEl.querySelector('#btn-hud-briefing');
  const btnStartBattle = rootEl.querySelector('#btn-start-battle-now');
  const btnOpenReq = rootEl.querySelector('#btn-open-req-shop');

  // --- Combat Audio ---
  const audio = new CombatAudio();
  // Storage may be disabled in a file:// playtest or a private window.
  try {
    const stored = window.localStorage.getItem('ic-volume');
    if (stored !== null && Number.isFinite(Number(stored))) audio.setVolume(Number(stored));
  } catch { /* The session volume still works. */ }

  let hasMatch = false;
  let loadoutOpen = false;
  let forceDraft = null;
  let savedSession = null;
  const hud = rootEl.querySelector('#game-hud-layer');
  const roster = rootEl.querySelector('#platoon');
  const displaySettings = createHudPreferences(hud);
  const actions = {
    n:'TRANSPORT', u: 'SNEAK', k: 'SEEK_COVER', y: 'RALLY', i: 'IDLE_UNIT', j: 'FAST_MOVE', q: 'ATTACK_MOVE', x: 'ASSAULT', f: 'FIRE', g: 'POP_SMOKE',
    b: 'OFFMAP_SMOKE', e: 'OFFMAP_HE', r: 'FALLBACK', h: 'STOP', t: 'FOLLOW', l: 'ALERT', c: 'CUTAWAY', v: 'STYLE'
  };

  const drivers = isAxle ? bindConvoyPanel(rootEl.querySelector('#convoy-panel'), cmd => {
    if ((mode !== 'ai' && mode !== 'mp') || playerFaction !== 'orelia' ||
        state.phase !== 'battle' || state.done || briefingOpen) return;
    audio.playRadioClick('order');
    enqueueCommand(cmd);
  }, id => {
    const truck = state.units.find(u => u.id===id);
    if (!truck || !renderer) return;
    const follow = truck.alive && renderer.followId !== id;
    renderer.focusWorldPos(truck.x,truck.z,follow ? 96 : null);
    if (follow) renderer.followId = id;
  }) : null;

  // The opening scene uses the playable map and live models. It has no simulation clock.
  function savedBattle() {
    try { return readSave(window.localStorage); } catch { return null; }
  }
  let operation = null;
  let campaignError = '';
  let closeHQ = null;
  let loadingMission = false;

  const guard = sessionGuard(window,
    () => hasMatch && (savedSession?.mode ?? mode) === 'ai' && state.phase === 'battle' && !state.done,
    () => {
      if (!isActive || !hasMatch || briefingOpen || state.done || mode !== 'ai') return;
      if (state.phase === 'deploy') return operation ? leaveCampaign() : returnToBoard();
      rootEl.querySelector('.order-editor[open]')?.close();
      openPlanner('ai', true);
    });

  function addressHQ(open) {
    if (window.location.protocol === 'file:' || (!open && !window.location.search.includes('campaign'))) return;
    const url = new URL(window.location.href);
    if (open) url.searchParams.set('campaign','hq');
    else url.searchParams.delete('campaign');
    window.history.replaceState(window.history.state, '', url);
  }

  function showHQ(error = '') {
    rootEl.dataset.gameScreen = 'hq';
    closeHQ?.();
    addressHQ(true);
    briefingModalEl.replaceChildren();
    briefingModalEl.classList.add('field-menu');
    briefingModalEl.scrollTop = 0;
    const host = document.createElement('div');
    host.id = 'campaign-host';
    briefingModalEl.append(host);
    let field;
    try { field = fieldSave(window.localStorage); } catch { /* handled by headquarters */ }
    const onClose = () => {
      if (loadingMission) return;
      closeHQ?.();
      closeHQ = null;
      addressHQ(false);
      showTitle();
      briefingModalEl.querySelector('#open-campaign').focus();
    };
    closeHQ = mountCampaignHQ(host, {
      onClose,
      checkpoint:field?.checkpoint ? field : null,
      onLaunch:(run,chapter,resume = false) => {
        if (loadingMission) return;
        audio.unlock();
        const request = {chapter,resume,revision:run.revision,map:missionDefs[chapter].mapId};
        if (request.map === mapId) return launchMission(request);
        try {
          window.location.assign(transferMission(window.sessionStorage, request.map, run.revision, chapter, resume));
        } catch { showHQ('Allow storage in this browser to travel between maps.'); }
      }
    });
    if (error) {
      const alert = document.createElement('button');
      alert.className = 'campaign-notice';
      alert.setAttribute('role','alert');
      alert.textContent = error + '  ×';
      alert.onclick = () => alert.remove();
      host.prepend(alert);
    }
  }

  async function launchMission(request) {
    if (loadingMission || destroyed) return;
    loadingMission = true;
    let session, recovered;
    try {
      session = openMission(window.localStorage, request);
      const checkpoint = session.checkpoint;
      if (checkpoint) {
        const status = document.createElement('div');
        status.className = 'campaign-notice';
        status.role = 'status';
        status.textContent = 'Reconstructing the field…';
        briefingModalEl.append(status);
        const record = checkpoint.history;
        const worker = replaySession({...record,finalTick:checkpoint.tick});
        verification = worker;
        try {
          recovered = await new Promise((resolve,reject) =>
            worker.seek(checkpoint.tick, null, resolve, reject, tick => {
              status.textContent = 'Restoring field · ' + formatClock(tick/SIM_TICK_RATE);
            }));
          if (recovered.tick !== checkpoint.tick || recovered.phase !== 'battle' ||
              recovered.done || computeStateHash(recovered) !== checkpoint.hash) throw new Error();
        } finally {
          worker.cancel();
          verification = null;
          status.remove();
        }
      }
      if (destroyed) return;
      session.activate();
    } catch {
      if (!destroyed) showHQ('Could not open this mission. Check your local save and any other open game tabs.');
      return;
    } finally { loadingMission = false; }
    closeHQ?.();
    closeHQ = null;
    briefingModalEl.replaceChildren();
    mode = 'ai';
    playerFaction = 'orelia';
    startNewMatch({operationSession:session,autoStartBattle:session.options.autoStartBattle,
      checkpoint:session.checkpoint || null,recovered});
  }

  function saveField() {
    if (!operation || mode !== 'ai' || state.phase !== 'battle' || state.done) return;
    operation.save(makeCheckpoint(state,replayRecorder,plan,selectedUnitIds,controlGroups,committed));
  }

  function autoSave() {
    try { saveField(); }
    catch {
      if (!campaignError) pushRadio('Campaign save failed · Check browser storage or another tab.', 'danger');
      campaignError = 'Checkpoint failed. Use Save & exit to retry.';
    }
  }

  function leaveCampaign(discard = false) {
    if (discard) operation?.discard();
    operation = null;
    returnToBoard();
    showHQ();
  }

  function showTitle() {
    // The single-player convoy always starts with the escort side.
    if (isAxle) playerFaction = 'orelia';
    rootEl.dataset.gameScreen = 'briefing';
    const checkpoint = savedBattle();
    briefingOpen = true;
    resetFieldPreviews();
    hud.hidden = true;
    renderer?.setMenu(true);
    reconReveal?.setBriefingOpen(true);
    briefingModalEl.hidden = false;
    briefingModalEl.classList.add('field-menu');
    const saveLabel = checkpoint ? (checkpoint.history.initialOpts.playerFaction === 'orelia' ? 'OTF' : 'SGA') +
      ' · ' + formatClock(checkpoint.tick / SIM_TICK_RATE) : '';
    briefingModalEl.innerHTML = boardMarkup(playerFaction, saveLabel);
    briefingModalEl.scrollTop = 0;
    sky.mount(briefingModalEl.querySelector('.brief-metadata'),()=>renderer,
      briefingModalEl.querySelectorAll('.explore-link,.mobile-explore'));
    connectBoard(briefingModalEl, playerFaction, live => renderer?.setMenu(true, live));
    briefingModalEl.querySelectorAll('[data-side]').forEach(btn => btn.onclick = () => {
      if (playerFaction === btn.dataset.side) return;
      playerFaction = btn.dataset.side;
      showTitle();
      briefingModalEl.querySelector('[data-side="' + playerFaction + '"]').focus({preventScroll:true});
    });
    briefingModalEl.querySelector('#open-campaign').onclick = () => showHQ();
    const placeBtn = briefingModalEl.querySelector('#place-battle');
    if (placeBtn) placeBtn.onclick = () => {
      audio.unlock();
      mode = 'ai';
      loadouts[playerFaction] = [...PRESET_LOADOUTS[playerFaction]];
      startNewMatch({ guided: !!briefingModalEl.querySelector('#guided-battle')?.checked });
    };
    briefingModalEl.querySelector('#continue-battle')?.addEventListener('click', async e => {
      const button = e.currentTarget;
      button.disabled = true;
      button.textContent = 'Restoring battle…';
      audio.unlock();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!button.isConnected) return;
      let recovered;
      try {
        recovered = restoreSave(checkpoint);
      } catch {
        button.textContent = 'Save incompatible with this build';
        return;
      }
      mode = 'ai';
      playerFaction = checkpoint.history.initialOpts.playerFaction;
      loadouts[playerFaction] = [...checkpoint.history.initialOpts[playerFaction + 'Loadout']];
      startNewMatch({ checkpoint, recovered });
    });
    briefingModalEl.querySelectorAll('[data-choice]').forEach(btn => btn.onclick = () => openPlanner(btn.dataset.choice));
  }

  function openPlanner(choice, pauseMenu = false) {
    if (!multiplayerEnabled && choice === 'mp') return;
    if (mode === 'mp' && mp.ws && hasMatch && !state.done && !briefingOpen) return;
    setTargetingMode(null);
    setMapOpen(false);
    audio.updateMovement([], playerFaction, null, false);
    rootEl.dataset.gameScreen = 'field';
    cancelUnconfirmedTick();
    if (hasMatch && !savedSession) savedSession = { playerFaction, mode };
    if (hasMatch && mp.ws) disconnectMp();
    mode = choice;
    briefingOpen = true;
    resetFieldPreviews();
    loadoutOpen = true;
    briefingModalEl.classList.remove('field-menu');
    briefingModalEl.hidden = false;
    renderer?.setMenu(true);
    hud.hidden = true;
    if (pauseMenu) renderPauseMenu();
    else renderBriefingModal();
  }

  function closePlanner() {
    forceDraft = null;
    verification?.cancel();
    verification = null;
    if (mp.ws) disconnectMp();
    loadoutOpen = false;
    briefingModalEl.classList.remove('field-menu');
    if (!savedSession) {
      if (state.phase === 'preview') return showTitle();
      stagePreview();
      syncRendererFull();
      framePreview();
      return;
    }
    ({ playerFaction, mode } = savedSession);
    if (mode === 'ai') guard.arm();
    savedSession = null;
    briefingOpen = false;
    briefingModalEl.hidden = true;
    hud.hidden = false;
    renderer?.setMenu(false);
    refreshIdleDeployPreview();
    updateAllHud();
  }

  const coach = rootEl.querySelector('#field-coach');
  const endGuide = () => {
    guide = false;
    if (renderer) renderer.screenSuggestion = null;
    coach.hidden = true;
    if (simSpeed === .5) simSpeed = 1;
    updateTopHud();
  };
  coach.querySelector('#coach-close').onclick = endGuide;
  const coachMortar = coach.querySelector('#coach-mortar');
  function readyMortar() {
    return mortarSupport(state,playerFaction,supportOrders(),'MORTAR_SMOKE').crew;
  }
  coachMortar.onclick = () => {
    if (!readyMortar()) return;
    if (!paused) btnPause.click();
    executeCommandAction('MORTAR_SMOKE');
    renderGuide();
  };
  // Offer a decision while both units are still in view. Never take over
  // during targeting, map work, a regular match, or replay playback.
  function coachFirstEngagement() {
    if (!isOrchard || !guide || firstEngagement || !renderer || state.done ||
        mapOpen || targetingMode || briefingOpen || state.phase !== 'battle') return;
    for (const unit of state.units) {
      if (!unit.alive || unit.faction !== playerFaction || !unit.autoTargetId || unit.fireOrder) continue;
      const enemy = state.units.find(u => u.id === unit.autoTargetId && u.alive &&
        (playerFaction === 'orelia' ? u.spottedByOrelia : u.spottedBySeveria));
      if (!enemy) continue;
      const other = state.units.find(u => u.alive && u.faction !== playerFaction &&
        u.id !== enemy.id && !fireSolution(state,unit,u).reason);
      const choice = other ? 'Press F and click the enemy ' + unitLabel(other) + ' to switch targets.'
        : 'Press F and click the enemy to stop and focus fire.';
      firstEngagement = { tick:state.tick, hint:unitLabel(unit) + ' is aiming at enemy ' +
        unitLabel(enemy) + '. ' + choice + ' Space resumes.' };
      guideStarted = true;
      paused = true;
      selectPlatoon([unit.id]);
      renderer.followId = unit.id;
      updateTopHud();
      break;
    }
  }

  function renderGuide() {
    coach.hidden = !guide || state.done || state.phase !== 'battle';
    if (coach.hidden) return;
    coachMortar.hidden = true;
    if (isOrchard) {
      const home = state.vls[playerFaction === 'orelia' ? 1 : 2];
      const junction = state.vls[0];
      const friendly = state.units.filter(u => u.faction === playerFaction && u.alive);
      const tasked = goal => goal.owner === playerFaction || friendly.some(u => {
        const planned = pendingLocalCmds.findLast(c => c.cmd === 'ORDER_UNITS' && c.unitIds.includes(u.id));
        const target = planned || u.waypoints.at(-1) || u;
        return Math.hypot(target.x - goal.x, target.z - goal.z) <= goal.radius;
      });
      if (!paused && tasked(home) && tasked(junction)) guideStarted = true;
      const encounter = firstEngagement && paused && firstEngagement.tick === state.tick;
      const step = firstEngagement ? (encounter ? 4 : 5)
        : guideStarted ? 3 : !tasked(home) ? 0 : !tasked(junction) ? 1 : 2;
      const [title, hint] = [
        ['Claim the ' + home.name, (selectedUnitIds.size === 1 && getSelectedOwnUnits()[0]?.variant === 'scout' ? 'Scouts selected. ' : 'Select scouts with 3. ') + 'Press Q, then click ' + home.name + ' at the top to advance and engage.'],
        ['Cover the Junction', availableReserves(openings[0].id).length
          ? 'Press P. Choose Secure two and confirm to advance. The mortar stays back.'
          : 'Select rifles with 2. Press Q, then click Junction at the top.'],
        ['Start the clock', 'Press Space to move at half speed. Press it again anytime to pause and change orders.'],
        ['Watch the Junction', 'Press T to follow your scouts. Houses overlooking a flag can hold it. The game pauses at first contact.'],
        ['First contact', encounter && pendingLocalCmds.length
          ? 'Space runs your orders. Watch the firing arrows to see who is engaging whom.'
          : firstEngagement?.hint],
        ['Hold two flags', 'Watch the point totals. A lead drains enemy tickets. Keep one squad firing while another moves. Finish returns to normal speed.']
      ][step];
      coach.querySelector('#coach-step').textContent = (step+1) + ' / 6   ' + title;
      const screen = pendingLocalCmds.some(c=>c.orderType === 'SMOKE_FIRE');
      const aimingSmoke = targetingMode === 'SMOKE_FIRE' || targetingMode === 'MORTAR_SMOKE';
      const armorThreat = firstEngagement && !friendly.some(u=>u.modelKey==='tank') &&
        state.units.some(u=>u.isVehicle && hasContact(playerFaction,u));
      const incoming = state.units.find(u=>u.assaultTicks && u.faction!==playerFaction &&
        friendly.some(t=>t.id===u.waypoints[0]?.vehicleId));
      const charging = friendly.find(u=>u.assaultTicks);
      coachMortar.hidden = !firstEngagement || screen || !readyMortar() || Boolean(targetingMode) || armorThreat || !!incoming || !!charging;
      coach.querySelector('#coach-copy').textContent = incoming
        ? 'Our armor is under close assault. Move away now or bring infantry alongside.'
        : charging ? 'Planting a charge. H cancels. If the tank loses its tracks, its gun can still recover.'
        : targetingMode === 'ASSAULT'
        ? 'Click enemy infantry, a building or isolated armor. Pin defenders first. H cancels.'
        : aimingSmoke
        ? 'Aim at the blue marker up the road. Smoke blocks both sides, so leave the flag clear. Esc cancels.'
        : screen ? 'Smoke planned. Press Space to fire. Wait for the cloud before crossing.'
        : armorThreat ? 'Tank lost. Use 6 then F on stopped armor. Rifles and scouts carry AT rounds. X orders a close assault on an isolated tank.' : hint;
      coach.querySelector('#coach-close').textContent = step === 5 ? 'Finish' : 'End guide';
      return;
    }
    const smoke = pendingLocalCmds.some(c => c.strikeKind === 'smoke') ||
      state.factions[playerFaction].offmap.smoke < guideSmoke;
    const moving = state.units.some(u => {
      if (u.faction !== playerFaction) return false;
      const order = plan.project(u).order;
      return order ? order !== 'STOP' : u.waypoints.length > 0;
    });
    if (smoke && moving && !paused) guideStarted = true;
    const step = guideStarted ? 3 : !smoke ? 0 : !moving ? 1 : 2;
    const reserves = availableReserves(openings[0].id).length > 0;
    const [heading, hint] = [
      ['Screen the crossing', 'Choose Screen (B) on the command bar, then click Span. Smoke blocks both sides.'],
      ['Move under cover', 'Select the tank with 6. Press Q, then left-click Span to advance and engage.'],
      ['Start the clock', 'Press Space to run your orders at half speed. T follows your selected unit.'],
      reserves ? ['Bring up support', 'Press P to choose orders for your reserves. Your tank keeps its route. Confirm the plan, then press Space to resume.']
        : ['Watch the crossing', 'Press T to follow the selected unit. Click a radio alert to see the fight. Finish returns to normal speed.']
    ][step];
    coach.querySelector('#coach-step').textContent = (step+1) + ' / 4   ' + heading;
    coach.querySelector('#coach-copy').textContent = hint;
    coach.querySelector('#coach-close').textContent = step === 3 ? 'Finish' : 'End guide';
  }

  // Fit the whole formation between the roster, field notes and minimap.
  let gateOverview = null;
  function frameDeployment(own) {
    if (!renderer || !own.length) return;
    if (isAxle) own = own.concat(state.units.filter(u=>u.isConvoy && u.alive));
    const xs = own.map(u => u.x), zs = own.map(u => u.z);
    const width = Math.max(...xs) - Math.min(...xs);
    const depth = Math.max(...zs) - Math.min(...zs);
    const aspect = canvasEl.clientWidth / canvasEl.clientHeight || 16/9;
    const height = clamp(Math.max((depth + 36) / .355, (width + 46) / (.30 * aspect)), 190, 1250);
    const sign = !isLaurelGate && playerFaction === 'severia' ? -1 : 1;
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerZ = (Math.min(...zs) + Math.max(...zs)) / 2;
    // Shift a narrow column toward the roster to expose the route ahead.
    const ahead = isLaurelGate && playerFaction === 'orelia' && state.campaign?.chapter !== 4
      ? clamp(.12 * aspect * height - width / 2, 0, .072 * aspect * height) : 0;
    renderer.framePosition(centerX + ahead, centerZ - sign * height * .022, height, sign === 1 ? 0 : Math.PI);
    if (isLaurelGate) gateOverview = renderer.getCameraFocus();
  }

  function frameGateLead(lead, animate = false) {
    if (!renderer || !lead) return;
    const aspect = canvasEl.clientWidth / canvasEl.clientHeight || 16/9;
    const height = clamp(194 / aspect, 128, 164);
    const x = lead.x + (playerFaction === 'orelia' && state.campaign?.chapter !== 4 ? 1 : -1) * Math.min(22, height * aspect * .09);
    const z = lead.z + height * .05;
    if (animate) renderer.focusWorldPos(x, z, height);
    else renderer.framePosition(x, z, height, 0);
  }

  function frameSelection() {
    const own = getSelectedOwnUnits();
    if (!renderer || !own.length) return;
    if (own.length === 1) {
      renderer.focusWorldPos(own[0].x, own[0].z, Math.min(105, renderer.camHeight));
      return;
    }
    // Fit the group's extent along the current screen axes. Do not yank
    // the camera to a detached flank when selecting a single soldier.
    const c = Math.cos(renderer.camYaw), s = Math.sin(renderer.camYaw);
    const right = own.map(u => u.x*c - u.z*s);
    const down = own.map(u => u.x*s + u.z*c);
    const x = (Math.min(...right) + Math.max(...right)) / 2;
    const z = (Math.min(...down) + Math.max(...down)) / 2;
    const aspect = renderer._viewW / renderer._viewH;
    const height = Math.max(70, (Math.max(...right) - Math.min(...right) + 24) / (.46*aspect),
      (Math.max(...down) - Math.min(...down) + 20) / .47);
    renderer.focusWorldPos(x*c + z*s, z*c - x*s, height);
  }

  function selectPlatoon(ids, additive = false) {
    renderer?.callbacks.onSelectUnits(ids, { additive, toggle: additive });
  }

  // Keep the buttons mounted while the simulation runs so a tick cannot eat a click.
  function buildRoster(bindGroups=true) {
    if (renderer) renderer.rosterHoverId = null;
    roster.replaceChildren();
    roster.style.setProperty('--team-color',playerFaction === 'orelia' ? '#ffce4a' : '#ff7769');
    const own = state.units.filter(u => !u.isConvoy && u.faction === playerFaction);
    own.forEach((u, i) => {
      const button = document.createElement('button');
      button.className = 'squad';
      button.dataset.unit = u.id;
      button.innerHTML = `<b>${u.id.split('_').pop().padStart(2, '0')}</b>${unitInsignia(u)}<span class="unit-role"></span><span class="unit-count"></span>
        <span data-callsign></span><small></small><span class="unit-at"></span><span class="unit-strength" aria-hidden="true"></span>`;
      button.onpointerenter = () => { if (renderer) renderer.rosterHoverId = u.id; };
      button.onpointerleave = () => { if (renderer) renderer.rosterHoverId = null; };
      button.onclick = e => {
        selectPlatoon([u.id], e.shiftKey);
        if (!e.shiftKey) frameSelection();
      };
      roster.append(button);
      if (bindGroups && i < 10) controlGroups.set(String((i + 1) % 10), [u.id]);
    });
    updateRoster();
  }

  function orderName(order) {
    return ({RIDE:'Ride & deploy', SNEAK:'Sneak', SMOKE_FIRE:'Mortar smoke', SEEK_COVER:'Seek cover', FIRE:'Fire', ATTACK_MOVE:'Advance', FAST_MOVE:'Rush', IDLE:'Ready', STOP:'Halt'})[order] || order.replaceAll('_',' ');
  }

  function assistedStatus(u,compact=false) {
    return u.fireOrder.relay + (compact ? ' ' : ' · Suppress ') + relaySeconds(u.fireOrder,state.tick) + 's';
  }

  const lastDelivery = new WeakMap();
  function weaponStatus(unit) {
    if (unit.assaultTicks) return 'Charge ' + Math.ceil(assaultSeconds(unit)-unit.assaultTicks/SIM_TICK_RATE) + 's';
    if (unit.waypoints[0]?.vehicleId) return 'Closing';
    if (unit.waypoints[0]?.contactId) return unit.waypoints[0].settleTick ? 'Close fire' : 'Closing';
    if (unit.stunnedTicks) return 'Stunned ' + Math.ceil(unit.stunnedTicks/SIM_TICK_RATE) + 's';
    if (unit.variant==='supply') return unit.faction!==playerFaction ? 'Unarmed' : !unit.stock ? 'Empty' : unit.supplyingId ? 'Supplying' :
      unit.suppression>=65 ? 'Supply paused' : unit.speed>=.1 || unit.waypoints.length ? 'Halt to supply' : unit.stock+' stores';
    if (unit.crewOut) return 'Crew out';
    if (unit.towingId) return 'Towing';
    if (unit.immobilized) return 'Tracks out';
    if (!unit.ammo && unit.rockets) return 'AT only';
    if (unit.breach) return 'Clearing ' + Math.floor(unit.breach.progress*100) + '%';
    if (unit.abandoned) return 'Gun lost';
    if (unit.reserveTicks) return 'Reserve ' + Math.ceil(unit.reserveTicks/SIM_TICK_RATE) + 's';
    if (unit.drawingSupplies) return 'Resupplying';
    if (!unit.ammo && unit.roofAmmo) return unit.coaxAmmo ? 'MGs only' : 'Roof MG only';
    if (!unit.ammo && unit.coaxAmmo) return 'Coax MG only';
    if (!unit.ammo && unit.crewSmoke) return 'Smoke only';
    if (unit.ammo && lowAmmo(unit)) return 'Low ammo';
    if (unit.coveredAdvance) return 'Moving under cover';
    if (unit.coveringTargetId && unit.coveringTargetId===unit.autoTargetId &&
        unit.coveringBurstId===unit.coveringTargetId) return 'Covering fire';
    if (unit.crewWeapon && unit.crewActivity && !unit.waypoints.length) return unit.crewActivity;
    if (unit.ammo <= 0 && !unit.atgmAmmo && !unit.breachCharges) return 'Out of ammo';
    if (unit.modelKey === 'tank' && unit.weaponCooldown > 0) return 'Reload ' + Math.ceil(unit.weaponCooldown) + 's';
    if (unit.pickupTeamId) return 'Loading';
    if (unit.autoDeploy) return unit.waypoints.length ? 'Riding' : 'Unloading';
    if (unit.isVehicle && vehicleCondition(unit)!=='operational') return vehicleCondition(unit)==='critical' ? 'Critical · slow reload' : 'Damaged · slow reload';
    if (unit.autoTargetId && unit.autoTargetId===unit.recentAttackerId && !unit.fireOrder && !unit.targetUnitId) return 'Return fire';
    if (unit.autoTargetId && !unit.fireOrder && state.tick < unit.aimReadyTick) return 'Aiming';
    return '';
  }

  function aidStatus(u) {
    const aid=u.aid || (u.medicTargetId && state.units.find(t=>t.id===u.medicTargetId)?.aid);
    if (!aid) return '';
    const label=aid.medic==='rescue' ? 'Rescue' : aid.medic ? 'Medic' : 'Aid';
    return label+' · '+Math.ceil(((aid.totalTicks ?? AID_SECONDS*SIM_TICK_RATE)-aid.ticks)/SIM_TICK_RATE)+'s';
  }

  function updateRoster() {
    for (const btn of roster.children) {
      const u = state.units.find(v => v.id === btn.dataset.unit);
      if (!u) continue;
      btn.disabled = !u.alive;
      btn.setAttribute('aria-pressed', String(selectedUnitIds.has(u.id) && u.alive));
      btn.classList.toggle('critical', (!u.ammo && !u.atgmAmmo && !u.rockets && !u.breachCharges && !u.coaxAmmo && !u.roofAmmo && !u.crewSmoke && !u.stock) || u.suppression > 55 || u.moraleState === 'Routed');
      const future = plan.project(u);
      const carrier = u.carrierId && state.units.find(v => v.id === u.carrierId);
      const riders = u.seats && inspectTransport(state,null,u);
      const target = u.boardTargetId && state.units.find(v => v.id === u.boardTargetId);
      btn.dataset.aboard = String(!!carrier && u.alive);
      btn.dataset.carrying = String(!!riders?.occupied && u.alive);
      btn.dataset.boarding = String(!!target && u.alive);
      const threat = missileThreat(state.projectiles,u,playerFaction);
      const sniperStatus = scoutSniper(state, u, playerFaction) && scoutAction(u, sniperAimRequiredTicks(u));
      const status = u.surrendered ? 'Surrendered' : !u.alive ? 'Lost' : threat && !threat.lost ? 'Missile '+threat.bearing+' '+threat.time
        : carrier ? 'Aboard ' + formatCallsign(carrier)
        : riders?.reserved ? `${riders.occupied}/${u.seats} · +${riders.reserved}`
        : riders?.occupied ? `${riders.occupied}/${u.seats} · ${riders.passengerIds.length>1 ? riders.passengerIds.length+' teams' : riders.passengerLabel}`
        : target ? loadingStatus(u,target)
        : paused && future.order ? 'Plan · ' + orderName(future.order)
        : u.stunnedTicks || u.immobilized || u.waypoints[0]?.vehicleId ? weaponStatus(u)
        : u.isolatedTicks ? 'Overrun' : u.aid || u.medicTargetId ? aidStatus(u)
        : u.repairingId ? 'Repairing' : u.moraleState !== 'Stable' ? u.moraleState
        : u.escortId ? 'Escort '+u.escortId.split('_').pop().padStart(2,'0')
        : u.fireOrder?.relay ? assistedStatus(u,true)
        : future.hold ? 'Ambush' : sniperStatus ? sniperStatus
        : (u.breach || u.abandoned || (u.crewWeapon && !u.waypoints.length && u.crewActivity))
          ? weaponStatus(u) : u.fireOrder ? u.fireOrder.targetUnitId ? 'Focus fire'
          : 'Area fire ' + Math.ceil((u.fireOrder.untilTick - state.tick) / SIM_TICK_RATE) + 's'
        : u.pairHold ? 'Covering' : u.coveredAdvance ? 'Bounding'
        : weaponStatus(u) || (u.firingRevealTicks > 0 ? 'Engaging'
        : u.garrisonBuildingId ? 'In cover' : orderName(u.order));
      btn.dataset.firing = String(u.alive && u.firingRevealTicks > 0 && !future.hold);
      const role = unitLabel(u.campaignName && u.faction === 'severia' ? {...u, campaignName:null} : u);
      updateStrength(btn, u, role, u.seats > 0 && status === 'Ready' ? `0/${u.seats} seats` : status);
    }
  }

  function focusIncident(pos) {
    if (!pos || !renderer) return;
    setMapOpen(false);
    renderer.followId = null;
    renderer.focusWorldPos(pos.x, pos.z, Math.min(renderer.camHeight, 115));
  }

  function checkContacts() {
    if (state.phase !== 'battle' || state.done || briefingOpen || (viewer && paused)) return;
    const enemies = state.units.filter(u => u.alive && u.faction !== playerFaction &&
      (playerFaction === 'orelia' ? u.spottedByOrelia : u.spottedBySeveria));
    const sighting = enemies.find(u => !visibleContacts.has(u.id));
    if (sighting && state.tick - lastIncidentTick >= 8 * SIM_TICK_RATE) {
      pushRadio(`Contact · ${sighting.shortName}`, 'danger', sighting);
    }
    visibleContacts = new Set(enemies.map(u => u.id));
  }

  function pushRadio(text, tone = 'info', position = null, selectId = null, stillRelevant = null) {
    // Keep the reported location fixed even if the contact moves back into fog.
    const located = Number.isFinite(position?.x) && Number.isFinite(position?.z);
    if (state?.phase === 'deploy' && tone === 'danger' && typeof text === 'string') {
      const notice = rootEl.querySelector('#deploy-notice');
      notice.textContent = text;
      notice.hidden = false;
      clearTimeout(deployNoticeTimer);
      deployNoticeTimer = setTimeout(() => notice.hidden = true, 3000);
    }
    const line = document.createElement(located ? 'button' : 'div');
    line.className = 'radio-line tone-' + tone;
    const refresh = typeof text === 'function' ? text : null;
    if (!refresh) line.textContent = text;
    if (located) {
      const pos = {x:position.x, z:position.z};
      lastIncident = pos;
      lastIncidentTick = state.tick;
      line.type = 'button';
      line.title = selectId ? 'Select the responding squad at the incident' : 'Go to reported position';
      line.onclick = () => {
        focusIncident(pos);
        if (selectId && state.units.some(u=>u.id===selectId && u.alive && u.faction===playerFaction)) {
          selectPlatoon([selectId]);
        }
      };
    }
    if (state?.phase === 'deploy' && !stillRelevant) stillRelevant = () => state.phase === 'deploy';
    radioFeed.unshift({ line, refresh, expiresAt: performance.now() + 6500, stillRelevant });
    radioFeedEl.prepend(line);
    renderRadioFeed();
  }

  function renderRadioFeed() {
    const now = performance.now();
    // Only retire the transient hint. Preserve incidents and replay events.
    for (let i = radioFeed.length - 1; i >= 0; i--) {
      const {line, stillRelevant, refresh} = radioFeed[i];
      const text = refresh?.();
      if ((stillRelevant && !stillRelevant()) || (refresh && !text)) {
        line.remove();
        radioFeed.splice(i, 1);
      } else if (refresh && line.textContent !== text) line.textContent = text;
    }
    while (radioFeed.length && (radioFeed.length > 4 || radioFeed.at(-1).expiresAt <= now)) {
      radioFeed.pop().line.remove();
    }
  }

  // --- Command Queueing (AI & MP Lockstep) ---
  function enqueueCommand(cmd, continuation = false, acknowledge = true) {
    if (!state || state.done || mode === 'replay') return;
    if (proposal) setMapOpen(false);
    const point=cmd;
    cmd=groundOrder(state,cmd);
    let redirected;
    if (cmd.trenchId) {
      const group=state.units.filter(u=>u.alive && u.faction===playerFaction && cmd.unitIds.includes(u.id));
      if (group.length) redirected=movementPreview(state,group,'MOVE',point,pendingLocalCmds,!!cmd.queue,cmd.facingYaw)?.destination;
    }
    if (state.phase==='battle' && cmd.cmd==='ORDER_UNITS' && !cmd.buildingId && !cmd.targetUnitId &&
        ['MOVE','FAST_MOVE','ATTACK_MOVE','SNEAK'].includes(cmd.orderType) &&
        (isWaterAt(point.x,point.z) || isOnFord(point.x,point.z) || isOnFootbridge(point.x,point.z))) {
      const group=state.units.filter(u=>u.alive && u.faction===playerFaction && cmd.unitIds.includes(u.id));
      const notice=crossingNotice(group,point,cmd);
      if (notice) {
        const preview=movementPreview(state,group,cmd.orderType,point,pendingLocalCmds,!!cmd.queue,cmd.facingYaw);
        redirected=preview?.destination;
        pushRadio(notice, redirected ? 'info' : 'danger');
        if (!redirected && group.length===1) return;
      }
    }
    if (acknowledge && Number.isFinite(cmd.x) && Number.isFinite(cmd.z)) {
      const action = cmd.flight==='strafe' ? 'Strafe' : cmd.flight==='jet' ? 'Airstrike' :
        cmd.orderType || cmd.strikeKind || (cmd.cmd === 'DEPLOY_PLACE' ? 'Deploy' : 'Smoke');
      const flag=cmd.objectiveId && state.vls.find(v=>v.id===cmd.objectiveId);
      const label = cmd.trenchId ? 'OCCUPY TRENCH' : flag ? 'HOLD ' + objectiveLabel(state.vls.indexOf(flag),state.campaign).toUpperCase() : action === 'SMOKE_FIRE' ? 'MORTAR SMOKE' : action === 'FIRE' ? cmd.targetUnitId ? 'FOCUS FIRE' : 'AREA FIRE'
        : action.replaceAll('_', ' ').toUpperCase();
      const group = action === 'SEEK_COVER' ? getSelectedOwnUnits().filter(canEnter) : null;
      const destination = group ? seekCoverPoints(state,group,cmd.x,cmd.z).values().next().value || cmd : redirected || cmd;
      renderer?.acknowledgeOrder(destination.x, destination.z, paused || cmd.queue ? 'QUEUED  /  ' + label : label);
    }
    if (mode === 'mp') {
      const targetTick = Math.max(state.tick + LOCKSTEP_DELAY_TICKS, mp.localSentUpToTick + 1);
      const list = mp.localCmdsByTick.get(targetTick) || [];
      list.push(cmd);
      mp.localCmdsByTick.set(targetTick, list);
    } else {
      plan.add(cmd, continuation);
      if (paused && renderer) {
        renderer.plannedOrders = pendingLocalCmds;
        updateTopHud();
        updateRoster();
        updateCommandBarState();
      }
    }
  }

  function supportOrders() {
    return mode==='mp' ? Array.from(mp.localCmdsByTick.values()).flat() : pendingLocalCmds;
  }

  function requestMortar(x,z,fromMap) {
    if (mode==='replay' || state.done || state.phase!=='battle') return;
    const smoke=targetingMode==='MORTAR_SMOKE';
    const {crew,reason}=mortarSupport(state,playerFaction,supportOrders(),targetingMode,{x,z});
    if (!crew) {
      pushRadio(reason,'info');
      updateCommandBarState();
      return;
    }
    // Keep the preview and committed source in sync when a tube goes
    // offline between cursor hover and click. Never spend a barrage here.
    const shown=fromMap ? mapSupportAim : renderer?.supportAim;
    if (shown?.mode===targetingMode && shown.crewId!==crew.id &&
        Math.hypot(shown.x-x,shown.z-z)<2) {
      pushRadio('Crew changed · Check the new aim and click again.');
      return;
    }
    const label=formatCallsign(crew)+' · '+(smoke?'Smoke ×1':'HE ×'+Math.min(2,crew.ammo));
    enqueueCommand({cmd:'ORDER_UNITS',faction:playerFaction,unitIds:[crew.id],
      orderType:smoke?'SMOKE_FIRE':'FIRE',x,z,queue:false},false,false);
    // The paused plan already has a labeled impact ring.
    if (!paused) renderer?.acknowledgeOrder(x,z,label);
    pushRadio((paused?'Planned · ':'')+label,'info');
    audio.playRadioClick?.('artillery');
    setTargetingMode(null);
  }

  let editingLeg=null;
  const editOrders=rootEl.querySelector('#edit-orders');
  function refreshPlan() {
    if (renderer) renderer._orderMark=null;
    renderInspector();
    updateTopHud();
    updateRoster();
    updateCommandBarState();
  }
  editOrders.onclick=()=>{
    if (editOrders.hidden || !paused || mode!=='ai' || !plan.starts.length) return;
    showOrderEditor(rootEl.querySelector('.game-shell'),plan,state,{
      name:formatCallsign,orderName,
      remove(i) { plan.remove(i); refreshPlan(); },
      move(edit) {
        selectPlatoon(edit.original.unitIds);
        editingLeg=edit;
        setTargetingMode('EDIT_WAYPOINT');
        renderer?.acknowledgeOrder(edit.original.x,edit.original.z,'MOVE #'+(edit.index+1));
        canvasEl.focus({preventScroll:true});
      }
    });
  };

  function setTargetingMode(nextMode) {
    if (editingLeg && nextMode!=='EDIT_WAYPOINT') {
      editingLeg=null;
      if (renderer) renderer._orderMark=null;
    }
    mapSupportAim=null;
    if (renderer) renderer.supportAim=null;
    clearStrafeDrag();
    if (nextMode!=='OFFMAP_STRAFE') airAxis=0;
    if (renderer) renderer.airAxis=airAxis;
    targetingMode = nextMode;
    clearTransportHover();
    for (const button of inspectorEl.querySelectorAll('[data-tool][aria-pressed]')) {
      const action = button.dataset.tool;
      button.setAttribute('aria-pressed',String((action === 'POP_SMOKE' ? 'SMOKE_FIRE' : action) === nextMode));
    }
    if (renderer && typeof renderer.setTargetingMode === 'function') {
      renderer.screenSuggestion = guide && isOrchard && (nextMode === 'SMOKE_FIRE' || nextMode === 'MORTAR_SMOKE')
        ? {x:0,z:playerFaction === 'orelia' ? -65 : 65} : null;
      renderer.setTargetingMode(nextMode);
    }
    const selection = getSelectedOwnUnits();
    const mortarOnly = selection.every(u=>u.crewWeapon === 'mortar');
    const gunOnly = selection.every(u=>u.crewWeapon === 'gun');
    const labels = {
      EDIT_WAYPOINT: 'Move order '+((editingLeg?.index ?? 0)+1)+' · Click new ground · Esc cancels',
      MORTAR_HE: 'Mortar HE · Click ground · Esc cancels',
      MORTAR_SMOKE: 'Mortar smoke · Click ground · Esc cancels',
      SMOKE_FIRE: 'Mortar smoke · Click to screen both ways · O for range map · Esc cancels',
      SNEAK: 'Sneak · Crawl quietly and hold fire until arrival · Click ground · Esc cancels',
      SEEK_COVER: 'Seek cover · Click near trees, rubble or defenses · Infantry only · Esc cancels',
      FIRE: mortarOnly ? 'Mortar HE · Two rounds · O for range map · Keep clear of the ring'
        : gunOnly ? 'Direct fire · Click a visible unit to track it or ground for two HE rounds · Esc cancels'
        : selection.some(canRequestSpotter)
          ? `F · Enemy to focus · Ground for ${AREA_FIRE_SECONDS}s · Spotter within ${RELAY_LINK_RANGE} m for ${RELAY_FIRE_SECONDS}s of suppression through smoke`
          : `Fire from here · Click an enemy to focus or ground to suppress for ${AREA_FIRE_SECONDS}s · Esc cancels`,
      FAST_MOVE: 'Rush · Click ground to sprint past contact · Uses stamina · Esc cancels',
      RIDE: 'Ride & deploy · Click a destination · Infantry dismount on contact or arrival · Esc cancels',
      ATTACK_MOVE: selection.some(u=>u.passengerId) ? 'Advance · Click ground to dismount on contact or arrival · Esc cancels'
        : 'Advance · Two rifle squads can take turns covering on contact · Click ground or enemy',
      ASSAULT: 'Assault · Infantry to close with cover fire · Building to clear · Vehicle to plant charge · Esc cancels',
      SMOKE: 'UNIT SMOKE — Click smoke direction or press [G] [ESC to cancel]',
      OFFMAP_SMOKE: 'Screen · Aim off-map smoke · Esc cancels',
      OFFMAP_STRAFE: (state?.battlefieldVersion>=4?'Two passes':'Strafe')+' · Drag toward exit or R to rotate and click · Esc cancels',
      OFFMAP_HE: state?.battlefieldVersion>=3 ? 'Airstrike · Click to spend 1 air call · Esc cancels' : 'Barrage · Aim off-map HE · Esc cancels'
    };
    if (nextMode && labels[nextMode]) {
      targetingBannerEl.textContent = labels[nextMode];
      targetingBannerEl.hidden = false;
    } else {
      targetingBannerEl.hidden = true;
    }
    mapOrderHelp();
    updateCommandBarState();
  }

  function getSelectedOwnUnits() {
    if (!state) return [];
    return (state.units || []).filter((u) => u.alive !== false && !u.isConvoy && u.faction === playerFaction && selectedUnitIds.has(u.id));
  }

  function findFriendlyTransportAt({ friendlyUnitId, x, z }, excludeIds = selectedUnitIds) {
    let nearest = null;
    let best = 7.5;
    for (const u of state.units) {
      if (!u.alive || u.faction !== playerFaction || !u.seats || excludeIds.has(u.id)) continue;
      if (u.id === friendlyUnitId) return u;
      const distance = Math.hypot(u.x - x, u.z - z);
      if (distance <= best) {
        nearest = u;
        best = distance;
      }
    }
    // A direct carrier hit still boards. Proximity snapping must not
    // override the free trench bay highlighted beneath the pointer.
    if (nearest && state.phase==='battle' && trenchAtPointer(state,{x,z})) return null;
    return nearest;
  }

  function clearTransportHover() {
    transportHover = null;
    transportTip.hidden = true;
    renderer?.setTransportHover?.(null, null);
  }

  function updateTransportHover(event) {
    const { left, friendlyUnitId, hoverUnitId, screenX, screenY, clientX, clientY } = event;
    const id = friendlyUnitId || hoverUnitId;
    if (!id || left || briefingOpen || mapOpen || targetingMode || mode === 'replay' || !state || state.done) {
      if (!transportTip.hidden) clearTransportHover();
      return;
    }
    const vehicle = state.units.find(u => u.id === id && u.alive && u.seats > 0 &&
      u.faction === playerFaction && !selectedUnitIds.has(u.id));
    const infantry = vehicle && getSelectedOwnUnits().filter(canEnter);
    if (!infantry?.length) return clearTransportHover();
    transportHover = event;
    const info = boardingPreview(state,infantry,vehicle,pendingLocalCmds);
    renderer?.setTransportHover?.(vehicle.id, {
      eligible: info.canBoard, needsApproach: info.needsApproach, reason: info.reason,
      label: info.reasonText, fromUnitIds: infantry.map(u => u.id), seats: info.seats, occupied: info.occupied
    });
    const action = state.phase === 'deploy' ? 'Pre-board' : 'Board';
    const distance = info.needsApproach ? ` · ${Math.round(info.distance)} m` : '';
    const text = info.canBoard
      ? `Right-click · ${action} ${formatCallsign(vehicle)} · ${info.occupied + info.reserved} → ${info.after}/${info.seats}${info.reserved ? " · "+info.reserved+" reserved" : ""}${distance}`
      : `${formatCallsign(vehicle)} · ${info.reasonText}`;
    if (transportTip.textContent !== text) transportTip.textContent = text;
    transportTip.dataset.tone = info.canBoard ? 'good' : 'danger';
    transportTip.hidden = false;
    const bounds = hud.getBoundingClientRect();
    const px = screenX ?? ((clientX ?? bounds.left) - bounds.left);
    const py = screenY ?? ((clientY ?? bounds.top) - bounds.top);
    const maxX = Math.max(8, bounds.width - transportTip.offsetWidth - 8);
    const maxY = Math.max(8, bounds.height - transportTip.offsetHeight - 8);
    const tipX = px + 26 + transportTip.offsetWidth > bounds.width - 8
      ? px - transportTip.offsetWidth - 22 : px + 26;
    const tipY = py - transportTip.offsetHeight - 24 >= 8 ? py - transportTip.offsetHeight - 24 : py + 26;
    transportTip.style.setProperty('--tip-x', clamp(tipX, 8, maxX) + 'px');
    transportTip.style.setProperty('--tip-y', clamp(tipY, 8, maxY) + 'px');
  }

  function tryBoardTransport(infantryUnits, vehicle) {
    const info = boardingPreview(state,infantryUnits,vehicle,pendingLocalCmds);
    const name = formatCallsign(vehicle);
    if (!info.canBoard) {
      pushRadio(`${name} · ${info.reasonText}`, 'danger');
      audio.playRadioClick('alert');
      return false;
    }
    if (info.teams.some(team=>transportQueued({ vehicle, team, cmd:'BOARD' }))) {
      pushRadio('Transport order already planned.');
      return false;
    }
    enqueueCommand({cmd:'BOARD', faction:playerFaction, vehicleId:vehicle.id,
      unitIds:[vehicle.id,...info.teams.map(team=>team.id)]});
    const action = state.phase === 'deploy' ? 'Pre-board' : info.needsApproach ? 'Approach and board' : 'Board';
    const distance = info.needsApproach ? ` · ${Math.round(info.distance)} m` : '';
    renderer?.acknowledgeOrder?.(vehicle.x, vehicle.z, action.toUpperCase());
    audio.playRadioClick('order');
    pushRadio(`${info.teams.map(formatCallsign).join(" + ")} · ${action} ${name}${distance}`, 'good');
    clearTransportHover();
    return true;
  }

  function computeDeployPreviewPayload(unit, x, z, yaw, buildingId, friendlyUnitId) {
    // An idle squad can be beside a carrier without targeting it.
    const vehicle = deployGesture && canEnter(unit) && findFriendlyTransportAt({ friendlyUnitId, x, z });
    if (vehicle) {
      const info = boardingPreview(state,[unit],vehicle,pendingLocalCmds);
      return { unitId: unit.id, x: vehicle.x, z: vehicle.z, yaw, boardVehicleId: vehicle.id,
        valid: info.canBoard, reason: info.reason, reasonText: info.canBoard
          ? `Pre-board ${formatCallsign(vehicle)} · ${info.occupied+info.reserved} → ${info.after}/${info.seats}` : info.reasonText };
    }
    const spot = previewDeploySpot(state, unit, x, z, yaw, { buildingId });
    const def = getUnitDefinition(unit.typeId);
    yaw = spot.facingYaw ?? yaw ?? unit.windowYaw ?? unit.hullYaw;
    const precision = scoutSniper(state, unit, playerFaction) && def?.sniperRange;
    const range = precision || def?.mainRange || def?.atgmRange || def?.rifleRange || spot.losRange || 200;
    const allSides = spot.buildingId && state.garrisonVersion >= 2;
    const halfAngleRad = allSides ? Math.PI : Math.PI * .35;
    const losArc = sampleDeployLosArc(state, spot.x, spot.z, yaw, range, halfAngleRad, allSides ? 80 : 36,
      { garrisonBuildingId: spot.buildingId });
    return { ...spot, unitId: unit.id, yaw, range, halfAngleRad, losArc };
  }

  function updateDeployBarStatus(livePreview = null) {
    const p = livePreview;
    let text = 'Select a unit to inspect cover & LOS';
    let tone = '';
    if (p) {
      const u = state.units.find(unit => unit.id === p.unitId);
      const tags = [u?.holdFire && 'AMBUSH', u?.deployProne && 'PRONE', p.buildingId && (isPostId(p.buildingId)?'FOB':'INDOORS'),
        (u?.carrierId || u?.passengerId) && 'ABOARD'].filter(Boolean);
      if (p.boardVehicleId || !p.valid) {
        text = p.reasonText || 'Choose another position.';
      } else {
        const rays = p.losArc.rays;
        const clear = rays[Math.floor(rays.length / 2)]?.clearDist ?? p.range;
        const cover = String(p.coverQuality || p.coverKind || 'open').toUpperCase();
        text = `${cover} COVER · ${u && scoutSniper(state, u, playerFaction) ? 'SNIPER ' : ''}LOS ${Math.round(clear)}/${Math.round(p.range)} m`;
      }
      text = [text, ...tags].join(' · ');
      tone = p.valid ? 'good' : 'danger';
    }
    if (deployStatus.textContent !== text) deployStatus.textContent = text;
    deployStatus.title = text;
    deployStatus.dataset.tone = tone;
  }

  function canPreviewDeploy() {
    return state?.phase === 'deploy' && !deployBarEl.hidden && !briefingOpen && !mapOpen && mode !== 'replay' && isActive;
  }

  function refreshIdleDeployPreview() {
    if (deployGesture) return;
    const unit = canPreviewDeploy() && selectedUnitIds.size === 1 && getSelectedOwnUnits()[0];
    if (canPreviewDeploy()) {
      let assignment = 'Select a unit for its role';
      if (unit) {
        const {lane,role,reason} = deploymentAssignment(unit,lastFormation,state.campaign?.chapter,state);
        assignment = (activeDeployPreset ? lane + ' · ' : '') + role + ' — ' + reason;
      } else if (selectedUnitIds.size > 1) assignment = selectedUnitIds.size + ' units selected';
      rootEl.querySelector('#deploy-assignment').textContent = assignment;
    }
    const preview = unit ? computeDeployPreviewPayload(unit, unit.x, unit.z,
      unit.windowYaw ?? unit.hullYaw, unit.garrisonBuildingId, null) : null;
    renderer?.setDeployPreview?.(preview);
    updateDeployBarStatus(preview);
  }

  function resetFieldPreviews() {
    deployGesture = null;
    pressedHouse = null;
    clearTransportHover();
    refreshIdleDeployPreview();
  }

  function executeDeployPlacement(ownUnits, { x, z, facingYaw, buildingId, friendlyUnitId }) {
    const infantry = ownUnits.filter(canEnter);
    const vehicle = infantry.length && findFriendlyTransportAt({ friendlyUnitId, x, z });
    if (vehicle) return tryBoardTransport(infantry, vehicle);
    if (!isInSetupZone(playerFaction, x, z, state.campaign)) {
      pushRadio('Choose a position inside your deployment zone.', 'danger');
      return;
    }

    const house = infantry.length && (buildingId
      ? garrisonSites(state).find(b => b.id === buildingId && b.garrisonable && b.state !== 'rubbled')
      : buildingAt(x, z));
    const place = (u, x, z, buildingId = null) => enqueueCommand({
      cmd: 'DEPLOY_PLACE', faction: playerFaction, unitId: u.id, x, z, facingYaw, buildingId
    });
    if (house) for (const u of infantry) place(u, x, z, house.id);
    const ground = house ? ownUnits.filter(u => !canEnter(u)) : ownUnits;
    if (ground.length === 1 && !house) {
      place(ground[0], x, z);
    } else if (ground.length) {
      const zone = setupZoneFor(playerFaction,state.campaign);
      const cols = ground.length <= 4 ? ground.length : Math.ceil(Math.sqrt(ground.length));
      const rows = Math.ceil(ground.length / cols);
      const halfWidth = (cols - 1) * 7;
      const halfDepth = (rows - 1) * 6.5;
      const cx = clamp(x, zone.minX + halfWidth, zone.maxX - halfWidth);
      let cz = clamp(z, zone.minZ + halfDepth, zone.maxZ - halfDepth);
      if (house) {
        const offset = Math.hypot(house.width, house.depth) / 2 + 5 + halfDepth;
        const side = house.z < (zone.minZ + zone.maxZ) / 2 ? 1 : -1;
        cz = clamp(house.z + side * offset, zone.minZ + halfDepth, zone.maxZ - halfDepth);
      }
      ground.forEach((u, i) => {
        const row = Math.floor(i / cols);
        const rowSize = Math.min(cols, ground.length - row * cols);
        place(u, cx + (i % cols - (rowSize - 1) / 2) * 14, cz + row * 13 - halfDepth);
      });
    }
    setActiveDeployPreset(null);
    audio.playRadioClick('order');
  }

  function handleDeployDrag(event) {
    if (!canPreviewDeploy()) return;
    const { phase, button, unitId, x, z, facingYaw, buildingId, friendlyUnitId } = event;
    const right = button === 'right' || button === 2 || (button == null && deployGesture?.right);
    // Fast drags can reach the drop threshold for the first time on release.
    if (!right && !deployGesture && unitId && (phase === 'start' || phase === 'move' || phase === 'drop')) {
      const own = state.units.find(u => u.id === unitId && u.alive && u.faction === playerFaction && !u.isConvoy);
      if (!own) return;
      if (!selectedUnitIds.has(unitId) || selectedUnitIds.size !== 1) selectPlatoon([unitId]);
      deployGesture = { unitId, right: false };
    }
    if (phase === 'cancel' || phase === 'drop' || phase === 'end') {
      // Right-button release always sends onRightClickOrder. A left drag may
      // send both drop and end, so consume its gesture exactly once.
      const gesture = deployGesture;
      deployGesture = null;
      if (gesture && !right && !gesture.right && phase !== 'cancel' && event.dragged !== false) {
        const units = getSelectedOwnUnits().filter(u => u.id === gesture.unitId);
        if (units.length) executeDeployPlacement(units, event);
      }
      refreshIdleDeployPreview();
      return;
    }
    const id = right ? primarySelectedId : unitId || deployGesture?.unitId;
    const unit = getSelectedOwnUnits().find(u => u.id === id);
    if (!unit || !Number.isFinite(x) || !Number.isFinite(z)) return;
    deployGesture = { right, unitId: unit.id };
    const preview = computeDeployPreviewPayload(unit, x, z, facingYaw, buildingId, friendlyUnitId);
    renderer?.setDeployPreview?.(preview);
    updateDeployBarStatus(preview);
  }

  // --- BattleRenderer Initialization ---
  let renderer = null;

  // A plain left click on terrain is reported as an empty selection. Remember
  // the house at press time so a click can garrison without changing box-select.
  canvasEl.addEventListener('pointerdown', e => {
    // Right-click does not move keyboard focus in Chrome. Once the player
    // acts on the map, Space should resume instead of reactivating support.
    if (cmdBarEl.contains(document.activeElement)) canvasEl.focus({preventScroll:true});
    pressedHouse = null;
    if (e.button !== 0 || e.shiftKey || e.altKey || !canPreviewDeploy() || !getSelectedOwnUnits().some(canEnter)) return;
    const point = renderer?.screenToWorld(e.clientX, e.clientY);
    if (point) pressedHouse = buildingAt(point.x, point.z);
  }, uiSignal);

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
      renderer = createScene(canvasEl, {
        onRadio: (entry,ctx) => audio.playRadioChatter?.(entry.tone,entry,ctx),
        onContact: report => pushRadio(report.callsign+' · '+report.text,'danger',report,report.unitId),
        getCoverSpots: (x, z, facingYaw, count) => {
          if (!state) return [];
          return getCoverPreviewSpots(state, x, z, facingYaw, count);
        },
        onEmptyOrder: () => pushRadio('Select a unit first. Press Z for the platoon.'),
        onSelectUnits: (unitIds, opts = {}) => {
          audio.unlock?.();
          if (pressedHouse && canPreviewDeploy() && opts.box === false && !unitIds.length) {
            const { id, x, z } = pressedHouse;
            pressedHouse = null;
            executeDeployPlacement(getSelectedOwnUnits(), { x, z, buildingId: id });
            return;
          }
          if (targetingMode) setTargetingMode(null);
          const ids = [...new Set((Array.isArray(unitIds) ? unitIds : []).map(id=>
            state?.units.find(u=>u.id===id && u.faction===playerFaction)?.carrierId || id))];
          if (!opts.additive) {
            selectedUnitIds = new Set();
          }
          for (const id of ids) {
            const u = (state?.units || []).find((unit) => unit.id === id && unit.alive !== false);
            if (!u) continue;
            if (u.isConvoy) {
              if (ids.length===1) {
                drivers?.expand();
                pushRadio(u.shortName+' · Choose a road or hold in Fuel convoy.', 'info', u);
              }
              continue;
            }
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
          updateRoster();
          renderInspector();
          updateCommandBarState();
        },
        onDeployDrag: handleDeployDrag,
        onDeployAim: event => handleDeployDrag({ ...event, button: 'right', phase: event.active ? 'move' : 'end' }),
        onStrafePress: startStrafe,
        onWorldClick: ({ x, z, targetUnitId, buildingId, shiftKey, fromMap }) => {
          audio.unlock?.();
          if (canPreviewDeploy() && buildingId) {
            pressedHouse = null;
            const own = getSelectedOwnUnits();
            if (own.some(canEnter)) executeDeployPlacement(own, { x, z, buildingId });
            return;
          }
          if (!targetingMode || !state) return;
          if (targetingMode==='EDIT_WAYPOINT') {
            if (!paused || !editingLeg) return setTargetingMode(null);
            const problem=relocate(plan,state,editingLeg,x,z);
            if (problem) return pushRadio(problem,'danger');
            setTargetingMode(null);
            refreshPlan();
            return pushRadio('Waypoint moved. Later orders kept.');
          }
          if (isMortarCall(targetingMode)) return requestMortar(x,z,fromMap);
          if (targetingMode?.startsWith('OFFMAP_')) {
            updateCommandBarState();
            if (cmdBarEl.querySelector(`[data-cmd="${targetingMode}"]`).disabled) {
              pushRadio('Support unavailable · Check remaining calls.');
              return setTargetingMode(null);
            }
            const strikeKind = targetingMode === 'OFFMAP_SMOKE' ? 'smoke' : 'he';
            const flight = strikeKind==='he' && state.battlefieldVersion>=3 ?
              targetingMode==='OFFMAP_STRAFE' ? 'strafe' : 'jet' : null;
            enqueueCommand({
              cmd: 'CALL_OFFMAP',
              faction: playerFaction,
              strikeKind,
              ...(flight ? {flight,axis:airAxis} : {}),
              x,
              z
            });
            audio.playRadioClick?.('artillery');
            pushRadio(
              (flight==='strafe'?'Strafe':flight?'Airstrike':strikeKind==='he'?'Barrage':'Smoke screen') + (paused?' planned':' called') +
                ` at (${Math.round(x)}, ${Math.round(z)})`,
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
          const contact = targetingMode === 'ASSAULT' && targetUnitId &&
            state.units.find(u=>u.id===targetUnitId && hasContact(playerFaction,u));
          if (targetingMode === 'ASSAULT' && targetUnitId && !contact)
            return pushRadio(orderProblems.NO_CONTACT,'danger');
          if (contact && !contact.isVehicle && !contact.garrisonBuildingId && !(fromMap && buildingId)) {
            const plan = contactAssaultPlan(state,playerFaction,ownUnits,contact,shiftKey);
            if (!plan) return pushRadio(contactAssaultBlocked(state,playerFaction,ownUnits,contact,shiftKey)
              ? 'Smoke blocks the approach. Move around it or wait for it to clear.'
              : 'Select ready infantry with ammunition.','danger');
            const aim = {cmd:'ORDER_UNITS',faction:playerFaction,x:contact.x,z:contact.z,targetUnitId:contact.id};
            enqueueCommand({...aim,unitIds:[plan.lead.id],orderType:'ASSAULT',closeContact:true,queue:Boolean(shiftKey)});
            if (plan.cover.length) enqueueCommand({...aim,unitIds:plan.cover.map(u=>u.id),orderType:'FIRE'},true,false);
            pushRadio(formatCallsign(plan.lead)+' closing'+(plan.cover.length ? ' · Covering fire from '+plan.cover.map(formatCallsign).join(', ') : ' · No covering team'));
            audio.playRadioClick?.('order');
            setTargetingMode(null);
            return;
          }
          if (contact?.garrisonBuildingId) buildingId=contact.garrisonBuildingId;
          const vehicle = contact?.isVehicle && contact;
          const storm = !vehicle && targetingMode === 'ASSAULT' && buildingId;
          const assigned = ownUnits.filter(u=>vehicle ? canAssaultVehicle(u) : targetingMode === 'SMOKE_FIRE' ? u.crewWeapon === 'mortar' :
            targetingMode === 'SEEK_COVER' || targetingMode === 'SNEAK' || storm ? canEnter(u) : true);
          const unitIds = assigned.map(u=>u.id);
          if (!unitIds.length && vehicle) return pushRadio(orderProblems.NO_CHARGE,'danger');
          if (!unitIds.length) return pushRadio('Choose a foot squad to enter a building.');
          let assisted = false;
          if (targetingMode === 'SMOKE_FIRE' || targetingMode === 'FIRE') {
            const point = targetingMode === 'FIRE' && targetUnitId ? state.units.find(u=>u.id===targetUnitId) : {x,z};
            if (!point) return;
            const checks = assigned.map(u=>fireSolution(state,u,point,targetingMode));
            // The assisted ring already confirms the order. A focus-fire stamp
            // would promise a tracking shot the observer cannot provide.
            assisted = checks.some(c=>c.relay);
            if (assigned.every(u=>u.crewWeapon === 'mortar' || u.crewWeapon === 'gun') && checks.every(c=>c.reason)) {
              pushRadio(orderProblems[checks[0].reason] || 'No clear shot. Choose another position.','danger');
              return;
            }
          }
          if (targetingMode === 'SEEK_COVER') {
            const sites = seekCoverPoints(state,assigned,x,z);
            if (!sites.size) {
              pushRadio(isWaterAt(x,z) || isOnFord(x,z) ? 'No cover in the water · Choose a bank.' : 'No accessible position here. Choose nearby dry ground.', 'danger');
              return;
            }
            if (![...sites.values()].some(p=>p.found)) pushRadio('Open ground. No cover within reach.', 'info');
            else if (mapId==='siversk' && state.fordVersion!==1 && isOnFord(x,z)) pushRadio('Ford · Taking cover on the bank.', 'good');
          }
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
              x: vehicle ? vehicle.x : x,
              z: vehicle ? vehicle.z : z,
              targetUnitId: storm || targetingMode === 'RIDE' || targetingMode === 'SMOKE_FIRE' ? null : targetUnitId || null,
              ...(storm ? {buildingId} : {}),
              queue: targetingMode !== 'RIDE' && targetingMode !== 'FIRE' && targetingMode !== 'SMOKE_FIRE' && Boolean(shiftKey)
            },false,!assisted);
            audio.playRadioClick?.('order');
          }
          setTargetingMode(null);
        },
        onRightClickOrder: ({ x, z, facingYaw, targetUnitId, friendlyUnitId, buildingId, queue }) => {
          audio.unlock?.();
          if (!state || state.done || briefingOpen || mode === 'replay') return;
          if (targetingMode) {
            setTargetingMode(null);
            return;
          }
          const ownUnits = getSelectedOwnUnits();
          if (!ownUnits.length) return;

          if (state.phase === 'deploy') {
            deployGesture = null;
            executeDeployPlacement(ownUnits, { x, z, facingYaw, buildingId, friendlyUnitId });
            refreshIdleDeployPreview();
            return;
          }

          const infantry = ownUnits.filter(canEnter);
          const infIds = infantry.map(u => u.id);
          const vehIds = ownUnits.filter(u => u.isVehicle).map(u => u.id);
          const carrier = !targetUnitId && infIds.length && findFriendlyTransportAt({ friendlyUnitId, x, z });
          if (carrier) {
            if (tryBoardTransport(infantry, carrier) && vehIds.length) {
              enqueueCommand({ cmd: 'ORDER_UNITS', faction: playerFaction, unitIds: vehIds,
                orderType: 'MOVE', x: carrier.x, z: carrier.z, facingYaw, queue: Boolean(queue) }, true);
            }
            return;
          }

          if (!targetUnitId && buildingId && infIds.length > 0) {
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
              }, true);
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
        onHoverWorld: event => {
          updateTransportHover(event);
          const { x, z } = event;
          if (Number.isFinite(x) && Number.isFinite(z)) {
            minimapCoordsEl.textContent = `${Math.round(x)}, ${Math.round(z)}`;
          }
        }
      },{conditions:sky.settings});

      rootEl.querySelector('#chart-status').hidden = renderer.isWebGL;
      reconReveal?.dispose?.();
      reconReveal = renderer.getAssetLoader?.()
        ? mountReconReveal(canvasHostEl, renderer.getAssetLoader(), {
            enabled: Boolean(renderer.isWebGL),
            briefingOpen
          })
        : null;
      displaySettings.apply(renderer);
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
    resetFieldPreviews();
  }, uiSignal);

  function syncRendererSelection() {
    if (!renderer) return;
    resetFieldPreviews();
    if (!selectedUnitIds.has(renderer.followId)) renderer.followId = null;
    if (typeof renderer.setSelectedUnits === 'function') {
      renderer.setSelectedUnits(Array.from(selectedUnitIds));
      updateRoster();
    }
  }

  function syncRendererFull(extraOpts = null) {
    if (!renderer || !state) return;
    if (typeof renderer.syncState === 'function') {
      renderer.syncState(state, {
        replayMode:mode==='replay', playerFaction,
        selectedUnitIds: Array.from(selectedUnitIds),
        cutawayAll,
        ...(extraOpts || {})
      });
    } else if (typeof renderer.updateState === 'function') {
      renderer.updateState(state, playerFaction, Array.from(selectedUnitIds));
    }
  }

  // A seek never mutates the displayed state. A newer request cancels its predecessor.
  function cancelSeek() {
    if (pendingSeek === null) return false;
    viewer?.cancel();
    pendingSeek = null;
    updateTopHud();
    return true;
  }

  function seekReplay(request, resume = false) {
    if (!viewer || !Number.isSafeInteger(request)) return;
    paused = true;
    accumulator = 0;
    seekError = '';
    pendingSeek = clamp(request, 0, activeReplay.finalTick);
    audio.updateMovement([], playerFaction, null, false);
    updateTopHud();
    viewer.seek(pendingSeek, state, next => {
      pendingSeek = null;
      state = next;
      paused = !resume || state.done;
      aarShown = Boolean(state.done);
      lastFrameMs = 0;
      lastIncident = null;
      pinAlerts.clear();
      visibleContacts.clear();
      lastIncidentTick = -Infinity;
      radioFeed.length = minimapFlashes.length = 0;
      radioFeedEl.replaceChildren();
      audio.resetWrecks?.();
      resetFieldPreviews();
      selectedUnitIds = new Set(state.units.filter(u => u.alive && u.faction === playerFaction && selectedUnitIds.has(u.id)).map(u => u.id));
      primarySelectedId = [...selectedUnitIds][0] || null;
      buildRoster();
      syncRendererFull({ isSeek: true });
      updateAllHud();
    }, () => {
      pendingSeek = null;
      seekError = 'Seek failed';
      updateTopHud();
    });
  }

  function toggleReplay() {
    if (!viewer || pendingSeek !== null) return;
    if (state.done) return seekReplay(0, true);
    paused = !paused;
    updateTopHud();
  }

  function playFromHere() {
    if (!viewer || mode !== 'replay' || pendingSeek !== null || state.done || state.phase !== 'battle' ||
        state.tick >= activeReplay.finalTick || seekError) return;
    const checkpoint = forkCheckpoint(activeReplay, state, selectedUnitIds);
    const attempt = {id: crypto.getRandomValues(new Uint32Array(4)).join('-'), source:activeReplay, tick:state.tick, hash:checkpoint.hash,
      camera:renderer?.getCameraFocus(), speed:simSpeed, created:Date.now(), parentId:practice?.id};
    const recovered = structuredClone(state);
    bookmark = {state, returnReport, practice, selection:selectedUnitIds, primary:primarySelectedId};
    disconnectMp();
    mode = 'ai';
    startNewMatch({checkpoint, recovered, attempt});
  }

  function returnToOriginal() {
    const {source, tick, speed, camera} = practice;
    const previous = bookmark;
    startNewMatch({replayData:source, recovered:previous?.state, attempt:previous?.practice, reviewAt:tick});
    returnReport = previous?.returnReport ?? null;
    simSpeed = [.5, 1, 2].includes(speed) ? speed : 1;
    if (camera) renderer?.framePosition(camera.x, camera.z, camera.height, camera.yaw);
    if (previous?.selection) {
      selectedUnitIds = previous.selection;
      primarySelectedId = previous.primary;
      updateRoster();
      syncRendererFull();
    }
    updateTopHud();
  }

  // --- Start / Reset Match ---
  function startNewMatch({ autoStartBattle = false, formation = null, customSeed = null, replayData = null, highlight = null, guided = false, checkpoint = null, recovered = null, attempt = null, reviewAt = null, session = null, operationSession = null } = {}) {
    stopLive();
    runLocally = false;
    setMapOpen(false);
    returnReport = highlight ? {state, mode, activeReplay, practice, operation, campaignError} : null;
    operation = operationSession;
    campaignError = '';
    btnOpenReq.hidden = isAxle || !!operation;
    viewer?.cancel();
    verification?.cancel();
    verification = null;
    viewer = replayData ? session || replaySession(replayData) : null;
    pendingSeek = null;
    seekError = '';
    if (!attempt || (attempt !== practice && !checkpoint)) bookmark = null;
    practice = attempt;
    proposal = null;
    audio.updateMovement([], playerFaction, null, false);
    audio.resetWrecks?.();
    guide = guided;
    guideStarted = false;
    firstEngagement = null;
    pinAlerts.clear();
    lastIncident = null;
    visibleContacts.clear();
    lastIncidentTick = -Infinity;
    rootEl.dataset.gameScreen = 'field';
    hasMatch = true;
    forceDraft = null;
    loadoutOpen = false;
    savedSession = null;
    hud.hidden = false;
    briefingModalEl.classList.remove('field-menu');
    simSpeed = 1;
    controlGroups.clear();
    lastFrameMs = accumulator = 0;
    aarShown = false;
    aarModalEl.hidden = true;
    paused = reviewAt !== null || Boolean(checkpoint) || (isAxle && mode !== 'mp' && autoStartBattle && !replayData);
    drivers?.expand();
    if (operation && autoStartBattle) paused = true;
    if (guided) simSpeed = .5;
    targetingMode = null;
    selectedUnitIds = new Set();
    primarySelectedId = null;
    plan.drain();
    committed.clear();
    radioFeed.length = 0;
    radioFeedEl.replaceChildren();
    minimapFlashes.length = 0;
    mp.localCmdsByTick.clear();
    mp.remoteCmdsByTick.clear();
    mp.localHashesByTick.clear();
    mp.remoteHashesByTick.clear();
    mp.localSentUpToTick = -1;
    mp.waitingForPeer = false;

    if (replayData) {
      mode = 'replay';
      activeReplay = replayData;
      const opts = replayData.initialOpts || {};
      playerFaction = opts.playerFaction || 'orelia';
      replayRecorder = null;
      state = recovered || stepReplayPlayback(activeReplay, 0);
      timeline.bind(activeReplay, changes.get(activeReplay), getVls(state));
      pushRadio(highlight ? 'Replay · ' + highlight.flag.name + ' at ' + formatClock(highlight.tick/SIM_TICK_RATE)
        : 'Replay started.', 'good');
    } else {
      activeReplay = null;
      const seed = customSeed ?? (mode === 'mp' ? mp.seed : Math.floor(Math.random() * 0x100000000));
      // Edits in the force builder belong to the player, never to the opposing AI.
      function matchLoadout(faction) {
        const remote = mp.remoteLoadouts[faction];
        if (mode === 'mp') {
          const preset = PRESET_LOADOUTS[faction];
          // Both peers resolve the authored reserve from the same seed.
          if (isAxle || !Array.isArray(remote) || !remote.length ||
              (remote.length === preset.length && remote.every((id,i)=>id === preset[i]))) return preset;
          return remote;
        }
        if (mode === 'ai' && faction !== playerFaction) return PRESET_LOADOUTS[faction];
        return loadouts[faction];
      }

      // All new matches share current map and movement rules. A saved battle keeps all of its recorded rules.
      const initOpts = checkpoint?.history.initialOpts || (operation ?
        {...operation.options,battlefieldVersion:soloRules(mapId).battlefieldVersion,coordinationVersion:1,recoveryVersion:1} : {
        ...soloRules(mapId),
        seed,
        playerFaction,
        budget: BUDGET_CAP,
        oreliaLoadout: [...matchLoadout('orelia')],
        // Keep the preset identity until the scenario picks its reserve.
        severiaLoadout: matchLoadout('severia'),
        autoStartBattle
      });
      state = recovered || createGameState(initOpts);
      guideSmoke = state.factions[playerFaction].offmap.smoke;
      replayRecorder = typeof createReplayRecorder === 'function' ? createReplayRecorder(initOpts) : null;

      if (!checkpoint && mode === 'ai' && state.phase === 'deploy') {
        // Record the same command as a manual formation change. Combat stays at tick zero.
        formation ??= state.campaign?.relief && state.campaign.fuel === 1
          ? 'plan_west' : deploymentPlans(playerFaction,state.campaign?.chapter)[0].id;
        const setup = [{cmd:'APPLY_DEPLOY_PRESET',faction:playerFaction,presetId:formation}];
        replayRecorder?.record(1,setup);
        state = stepGameState(state,setup);
      }
      if (checkpoint) {
        replayRecorder.frames = checkpoint.history.frames;
        plan.starts.push(...checkpoint.plan.starts);
        plan.commands.push(...checkpoint.plan.commands);
        for (const id of checkpoint.committed) committed.add(id);
        pushRadio(practice ? 'Practice · Original preserved. Give orders and press Space.' : 'Saved battle restored. Press Space to resume.', 'good');
      } else if (operation) {
        pushRadio(campaignObjective(operation.chapter,state.campaign.fuel,state.campaign.relief) + (paused ? ' · Space to begin' : ''),'good');
      } else pushRadio(
        autoStartBattle
          ? isAxle ? 'Take the Fork, clear one bend, then secure its pump. Right-click a flag to hold it.' : mode === 'ai' ? `${missionFor(playerFaction).callsign} · ${missionFor(playerFaction).heading}. Press P for opening plans.` : 'Right-click an objective to send the selected unit.'
          : 'Tactical Deployment · Arrange your units in the setup zone, then click Start battle.',
        'good'
      );
    }

    if (isLaurelGate) {
      const plans = openingChoices();
      desk.querySelectorAll('[data-opening]').forEach((button,index) => {
        button.dataset.opening = plans[index].id;
        button.textContent = plans[index].name;
      });
    }
    briefingOpen = false;
    briefingModalEl.hidden = true;
    if (mode === 'ai') guard.arm();
    else guard.release();
    deployBarEl.hidden = mode === 'replay' || state.phase !== 'deploy';
    lastFormation = null;
    rootEl.querySelector('#deploy-notice').hidden = true;
    if (!deployBarEl.hidden) {
      deployBarEl.querySelector('#deploy-back').textContent = operation ? '‹ Headquarters' : '‹ Briefing';
      formations.open = false;
      const objective = deploymentOrders();
      deployBarEl.querySelector('#deploy-goal').textContent = objective.heading;
      deployBarEl.querySelector('#deploy-condition').textContent = objective.intent;
      setActiveDeployPreset(formation);
    } else activeDeployPreset = null;

    if (!renderer) initRenderer();
    renderer?.setMenu(false);
    renderer?.notifyBattleStart?.();
    reconReveal?.setBriefingOpen(false);
    if (renderer) renderer.timeScale = paused ? 0 : simSpeed;
    setTargetingMode(null);
    const own = state.units.filter(u => !u.isConvoy && u.faction === playerFaction);
    gateOverview = null;
    const lead = (isAxle && state.phase === 'deploy' && own.find(u => canEnter(u) && isInSetupZone(playerFaction, u.x, u.z))) ||
      ((isOrchard || isAxle || (state.campaign?.relief && state.campaign.fuel === 1)) && own.find(u => u.variant === 'scout')) || own.find(u => u.modelKey === 'tank') || own[0];
    if (lead) {
      selectedUnitIds.add(lead.id);
      primarySelectedId = lead.id;
      const south = playerFaction === 'orelia';
      // Frame the vanguard from behind, leaving the road ahead in view.
      // Remote support and flankers remain accessible through the roster.
      const core = own.filter(u => Math.abs(u.x - lead.x) < 55 && Math.abs(u.z - lead.z) < 50);
      const cx = (Math.min(...core.map(u => u.x)) + Math.max(...core.map(u => u.x))) / 2;
      const cz = (Math.min(...core.map(u => u.z)) + Math.max(...core.map(u => u.z))) / 2;
      const aspect = canvasEl.clientWidth / canvasEl.clientHeight || 16 / 9;
      const height = clamp(138 / aspect, 88, 135);
      if (state.phase === 'deploy') {
        frameDeployment(own.filter(u => u.alive && !u.carrierId));
      } else if (isLaurelGate) {
        frameGateLead(lead);
      } else if (isAxle && !checkpoint) {
        renderer?.framePosition(-30, south ? 166 : -166, 515, south ? -.13 : Math.PI-.13);
      } else if (isOrchard && lead.variant === 'scout' && autoStartBattle && !checkpoint) {
        // Put the first flag above the patrol and the rest of the platoon on
        // the right, clear of the roster and order bar on desktop.
        const sign = south ? 1 : -1;
        renderer?.framePosition(-42 * sign, 151 * sign, clamp(420 / aspect, 264, 365), (south ? 0 : Math.PI) - .16);
      }
      else renderer?.framePosition(cx, cz, height, (south ? 0 : Math.PI) + Math.PI / 9);
    }
    if (state.campaign?.chapter === 4 && !checkpoint && state.phase === 'battle') {
      renderer?.framePosition(state.vls[2].x, state.vls[2].z, 215, 0);
      if (operation) pushRadio('P · Preview defenses around the Gate before you resume.', 'good');
    }
    if (highlight) {
      selectedUnitIds.clear();
      primarySelectedId = null;
      renderer?.framePosition(highlight.flag.x, highlight.flag.z, 175, isLaurelGate || playerFaction === 'orelia' ? 0 : Math.PI);
    }
    buildRoster();
    if (checkpoint) {
      const survivors = own.filter(u => u.alive);
      const ids = checkpoint.selected.filter(id => survivors.some(u => u.id === id));
      selectedUnitIds = new Set(ids.length ? ids : survivors.slice(0,1).map(u=>u.id));
      primarySelectedId = [...selectedUnitIds][0] || null;
      for (const [digit, units] of checkpoint.groups) controlGroups.set(digit, units);
      updateRoster();
      if (practice?.camera) {
        const {x,z,height,yaw} = practice.camera;
        renderer?.framePosition(x,z,height,yaw);
      } else frameSelection();
    }
    // Playing from a viewed tick clones the simulation, not the battlefield.
    // Pass the exact previous object so an unrelated checkpoint never inherits it.
    syncRendererFull(checkpoint && recovered && bookmark ? {takeoverFrom:bookmark.state} : null);
    resetFieldPreviews();
    if (renderer) renderer.plannedOrders = paused ? pendingLocalCmds : null;
    updateAllHud();
    if (highlight) seekReplay(Math.max(0,highlight.tick - 10 * SIM_TICK_RATE), true);
    else if (reviewAt !== null && !recovered) seekReplay(reviewAt);
  }

  // --- Simulation Fixed-Step Execution ---
  // A battle has one writer. A worker owns the next tick, while the UI and
  // checkpoint code see the last acknowledged state and all unconsumed orders.
  // Deployment, resignation, replay playback and lockstep remain synchronous.
  function stopLive() {
    live?.dispose();
    live = null;
    bootOrder = null;
    inFlight = false;
  }

  function cancelUnconfirmedTick() {
    if (!inFlight) return;
    // The plan still contains this tick's orders. Pausing must freeze the
    // displayed tick immediately, even when a reply is already on its way.
    stopLive();
    accumulator = 0;
  }

  function recordSoloTick(tick, local, ai, battle) {
    if (battle) for (const c of local) {
      if (['ORDER_UNITS','BOARD','DISEMBARK'].includes(c.cmd)) {
        for (const id of c.unitIds) committed.add(id);
      }
    }
    if (renderer) renderer.plannedOrders = null;
    const cmds = local.concat(ai);
    if (cmds.length) replayRecorder?.record?.(tick, cmds);
    return cmds;
  }

  function prepareLive() {
    if (live || runLocally || mode !== 'ai' || state.phase !== 'battle' || state.done) return;
    const enemy = playerFaction === 'orelia' ? 'severia' : 'orelia';
    live = createLiveSimulation(state, enemy);
    if (!live) runLocally = true;
  }

  function requestLiveTick() {
    if (inFlight || runLocally || mode !== 'ai' || state.phase !== 'battle' ||
        state.done || paused || briefingOpen || !isActive) return;
    const dt = 1 / SIM_TICK_RATE;
    if (accumulator < dt) return;
    prepareLive();
    if (!live || live.failed) {
      stopLive();
      runLocally = true;
      return;
    }
    const owner = live;
    const local = pendingLocalCmds.slice();
    accumulator -= dt;
    inFlight = true;
    if (local.length && !owner.ready) bootOrder = {deadline:performance.now() + 125, count:local.length};
    owner.step(local, (next, ai) => {
      if (owner !== live) return;
      inFlight = false;
      bootOrder = null;
      state = next;
      plan.drain(local.length);
      const cmds = recordSoloTick(state.tick, local, ai, true);
      coachFirstEngagement();
      finishTick(false, cmds);
      // Keep 2x and low-refresh displays responsive without ever racing
      // two sets of orders or skipping intermediate events and checkpoints.
      if (paused || state.done) accumulator = 0;
      else requestLiveTick();
      // Reflect an acknowledged order even between throttled inspector refreshes.
      if (local.length) updateRoster();
      syncRendererFull();
    }, () => {
      if (owner !== live) return;
      stopLive();
      runLocally = true;
      // Retry from the last accepted frame. No commands have been removed.
      accumulator += dt;
    });
  }

  function advanceOneSimTick(resign = false, orderCount) {
    if (!state || state.phase === 'ended' || state.done) return;

    const wasDeploying = state.phase === 'deploy';
    let cmds = [];
    if (mode === 'replay' && activeReplay) {
      if (typeof stepReplayPlayback === 'function') {
        const nextTick = (state.tick || 0) + 1;
        const nextState = stepReplayPlayback(activeReplay, nextTick, state);
        if (nextState) {
          state = nextState.state || nextState;
          viewer.remember(state);
        }
      } else {
        state = stepGameState(state, []);
      }
    } else if (mode === 'mp') {
      const curTick = state.tick || 0;
      const sendTick = curTick + LOCKSTEP_DELAY_TICKS;
      if (mp.ws && mp.ws.readyState === WebSocket.OPEN && mp.localSentUpToTick < sendTick) {
        const outgoing = mp.localCmdsByTick.get(sendTick) || [];
        const hash = curTick % SIM_TICK_RATE === 0 ? computeStateHash(state) : null;
        if (hash) mp.localHashesByTick.set(sendTick, hash);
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
      cmds = playerFaction === 'orelia' ? [...localCmds, ...remoteCmds] : [...remoteCmds, ...localCmds];
      cmds = cmds.filter(c=>c.cmd!=='RESIGN');
      // Hashes travel with future commands. Compare the two snapshots
      // captured at the sending tick, never against the state two ticks later.
      const localHash = mp.localHashesByTick.get(curTick);
      const remoteHash = mp.remoteHashesByTick.get(curTick);
      mp.localHashesByTick.delete(curTick);
      mp.remoteHashesByTick.delete(curTick);
      if (localHash && remoteHash && localHash !== remoteHash) {
        abandonRoom('Match out of sync at tick ' + (curTick - LOCKSTEP_DELAY_TICKS) + '. Rejoin to restart.');
        return;
      }

      if (replayRecorder && cmds.length && typeof replayRecorder.record === 'function') {
        replayRecorder.record(curTick + 1, cmds);
      }
      state = stepGameState(state, cmds);
    } else {
      // Solo battle
      const aiFaction = playerFaction === 'orelia' ? 'severia' : 'orelia';
      const aiCmds = !resign && state.phase === 'battle' ? computeAiCommands(state, aiFaction) || [] : [];
      const local = resign ? [{cmd:'RESIGN',faction:playerFaction}] : plan.drain(orderCount);
      cmds = recordSoloTick(state.tick + 1, local, aiCmds, !wasDeploying);
      state = stepGameState(state, cmds);
      coachFirstEngagement();
    }

    finishTick(wasDeploying, cmds);
  }

  function finishTick(wasDeploying, cmds) {
    if (state.done) stopLive();
    // Consume events in renderer, audio, minimap flashes, and radio feed
    const events = state.events || [];
    if (events.length > 0) {
      operation?.observeLosses(state);
      renderer?.consumeEvents?.(events);
      if (!document.hidden) audio.consumeEvents?.(events, state.buildings);
      handleGameplayEvents(events);
    }

    if (wasDeploying) {
      const order=cmds.find(c=>c.cmd==='DEPLOY_SPLIT' || c.cmd==='DEPLOY_REJOIN');
      if (order || mode==='replay' && state.phase==='battle') {
        buildRoster(false);
        if (order && mode==='ai') {
          const team=state.units.find(t=>t.id===order.leadId);
          if (order.cmd==='DEPLOY_SPLIT') {
            if (team?.pairedId) {
              selectPlatoon([team.pairedId]);
              roster.lastElementChild?.scrollIntoView?.({block:'nearest'});
              pushRadio('Two teams of six · Bravo selected · Rejoin before battle.', 'good');
            } else pushRadio('Move the squad into open space to split.', 'info');
          } else if (team && !team.pairedId) {
            for (const [key,ids] of controlGroups) {
              const remaining=ids.filter(id=>state.units.some(t=>t.id===id));
              if (remaining.length) controlGroups.set(key,remaining);
              else controlGroups.delete(key);
            }
            selectPlatoon([team.id]);
            pushRadio('Rifles reunited at Alpha’s position.', 'good');
          }
        }
      }
    }
    if (wasDeploying && state.phase === 'battle' && mode !== 'replay') {
      if (guide) paused = true;
      else if (isAxle) pushRadio(playerFaction==='severia' ? 'Stop two fuel trucks before they unload.' : 'Escort ready · Choose a truck and a delivery road.', 'good');
      pushRadio(state.campaign?.bridgeDefense ? 'Hold the east exit. Give the signal when the last truck is loaded.'
        : state.campaign?.chapter === 2
        ? campaignObjective(2,state.campaign.fuel,state.campaign.relief)
        : mapName + ' · Battle started.', 'good');
    }
    if (wasDeploying && state.phase === 'battle' && gateOverview && mode !== 'replay') {
      // Leave a manually panned, zoomed or rotated deployment view alone.
      const view = renderer.getCameraFocus();
      if (['x', 'z', 'height', 'yaw'].every(k => Math.abs(view[k] - gateOverview[k]) < .01)) {
        frameGateLead(state.units.find(u => u.id === primarySelectedId) || getSelectedOwnUnits()[0], true);
      }
      gateOverview = null;
    }

    if (wasDeploying && cmds.length && mode !== 'replay') {
      refreshIdleDeployPreview();
      updateRoster();
      renderInspector();
      updateCommandBarState();
    }

    // Update deploy bar visibility if phase flipped to battle
    if ((mode === 'replay' || state.phase !== 'deploy') && !deployBarEl.hidden) {
      deployBarEl.hidden = true;
      resetFieldPreviews();
    }

    if (operation && !state.done && state.phase === 'battle' &&
        (wasDeploying || state.tick % (30 * SIM_TICK_RATE) === 0)) autoSave();

    // Check match end
    if ((state.phase === 'ended' || state.done || state.winner) && !aarShown) {
      if (returnReport && computeStateHash(state) === computeStateHash(returnReport.state)) {
        restoreReport();
        return;
      }
      returnReport = null;
      aarShown = true;
      if (replayRecorder) {
        const finished =
          typeof replayRecorder.finalize === 'function'
            ? replayRecorder.finalize(state)
            : {
                ...replayRecorder,
                finalTick: state.tick,
                finalHash: computeStateHash(state)
              };
        changes.set(finished, state.controlHistory || []);
        if (practice) {
          practice.result = finished;
          try { saveAttempt(window.localStorage, practice); }
          catch { practice.unsaved = true; }
        } else lastFinishedReplay = finished;
      }
      if (operation) {
        campaignError = '';
        try { operation.settle(state); }
        catch { campaignError = 'Could not save this result. Check browser storage and other open game tabs.'; }
      }
      renderAarModal();
    }
  }

  function handleGameplayEvents(events) {
    const now = performance.now();
    const redirects=events.filter(e=>e.type==='GARRISON_REDIRECT' && e.faction===playerFaction);
    if (redirects.length) {
      const houses=redirects.filter(e=>e.assignedBuildingId).length;
      const cover=redirects.length-houses;
      const spread=[houses && houses+' to nearby buildings',cover && cover+' to perimeter cover'].filter(Boolean);
      pushRadio('Building full · '+spread.join(' · '),'info',redirects[0]);
    }
    for (const ev of events) {
      const t = ev.type || ev.kind;
      if (t==='EVAC_AT_RISK') {
        pushRadio('Retake the east exit or lose in '+ev.seconds+'s.', 'danger',ev);
        audio.playRadioClick('alert');
      } else if (t==='EVAC_READY') {
        pushRadio('Last truck loaded. Send it from the top left when the road is clear.', 'good',ev);
        audio.playRadioClick('alert');
      } else if (t==='EVAC_DEPARTED') {
        pushRadio('Last truck rolling. Keep the east exit clear for '+ev.seconds+'s.', 'good',ev);
      } else if (t==='CAMPAIGN_HOLD') {
        pushRadio(ev.title+' secure. Hold for 10 more seconds to win.', 'good');
      } else if (t==='CROSS_ROAD') {
        pushRadio('Reinforcements crossing from the '+(ev.route==='west'?'east':'west')+' to '+(ev.route==='west'?'Mill Bend':'Cottage')+'.', 'danger', ev);
        audio.playRadioClick('alert');
      } else if (t==='CONVOY_STAGED') {
        pushRadio('Drivers waiting · Secure '+ev.gate+' to move on.', 'info', ev);
      } else if (t==='FORK_REPORT') {
        pushRadio('Fork lookout · Main ambush on the '+ev.route+' road.', 'info', ev);
      } else if (t==='RESERVE_REPORTED') {
        pushRadio('Enemy IFV moving '+ev.route+' on the north road. Cover the yard.', 'danger', ev);
        audio.playRadioClick('alert');
      } else if (t==='CONVOY_BLOCKED' || t==='CONVOY_UNLOAD') {
        const yard=ev.route==='west' ? 'West Depot' : 'East Silos';
        const blocked=t==='CONVOY_BLOCKED';
        pushRadio(blocked ? 'Pump stopped · Secure '+yard+' with an escort.' :
          yard+' · Unloading. Protect the pump.', blocked?'danger':'info', ev);
      }
      if (t === 'CONVOY_DELIVERED' || t === 'CONVOY_FORK') {
        const name = state.units.find(u => u.id===ev.unitId)?.shortName;
        const road = ev.route==='west' ? 'West Depot' : 'East Silos';
        const delivered = t === 'CONVOY_DELIVERED';
        pushRadio(name + (delivered ? ' delivered to ' : ' past the fork · ') + road, delivered?'good':'info', ev);
        if (delivered) audio.playRadioClick('order');
      }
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
      if (t === 'DEPLOY_PRESET_APPLIED' && ev.faction === playerFaction) {
        setActiveDeployPreset(ev.presetId);
        if (state.phase === 'deploy') {
          frameDeployment(state.units.filter(u => u.alive && !u.carrierId && !u.isConvoy && u.faction === playerFaction));
        }
        clearTransportHover();
      } else if (t === 'BOARD_APPROACH' && ev.faction === playerFaction) {
        const team = state.units.find(u => u.id === (ev.teamId || ev.unitId));
        const vehicle = state.units.find(u => u.id === ev.vehicleId);
        if (team && vehicle) pushRadio(`${formatCallsign(team)} moving to board ${formatCallsign(vehicle)}.`, 'info', ev, team.id,
          () => team.alive && team.boardTargetId === vehicle.id);
      } else if ((t==='BOARDED' || t==='DISEMBARKED') && ev.faction===playerFaction) {
        clearTransportHover();
        const boarded=t==='BOARDED';
        const before=boarded?ev.teamId:ev.vehicleId;
        if (renderer?.followId===before) renderer.followId=ev.unitId;
        if (selectedUnitIds.has(before) && mode!=='replay') {
          selectedUnitIds.delete(before);
          selectedUnitIds.add(ev.unitId);
          // An all-out order emits one event per squad. Keep the entire
          // dismount selected for the next move, even if they shared an APC.
          if (!boarded) for (const other of events) {
            if (other.type==='DISEMBARKED' && other.vehicleId===before &&
                state.units.some(u=>u.id===other.unitId && u.alive && !u.carrierId))
              selectedUnitIds.add(other.unitId);
          }
          primarySelectedId=ev.unitId;
          syncRendererSelection();
        }
        const team=state.units.find(u=>u.id===(boarded?ev.teamId:ev.unitId));
        const label=unitLabel(team);
        const aboard=()=>team?.alive && team.carrierId===ev.unitId;
        const riding=boarded && state.units.find(u=>u.id===ev.unitId)?.autoDeploy;
        if (boarded && state.phase === 'deploy') {
          pushRadio(label + ' aboard · N to unload', 'good', ev, ev.unitId, () => state.phase==='deploy' && aboard());
          continue;
        }
        pushRadio(label+(riding?' aboard · Dismount on contact or arrival':boarded?' aboard · Q to advance and dismount':ev.emergency?' bailed out · Suppressed':' dismounted'),
          ev.emergency?'danger':'info',ev,ev.unitId,boarded ? aboard : () => !team?.carrierId);
      } else if (t==='ESCORT_SMOKE' && ev.faction===playerFaction) {
        const car=state.units.find(u=>u.id===ev.vehicleId);
        if (car) pushRadio(formatCallsign(car)+' · Engineers deployed smoke','good',ev,ev.vehicleId);
      } else if ((t==='MISSILE_WARNING' || t==='GUIDANCE_LOST') && ev.faction===playerFaction) {
        const target = state.units.find(u=>u.id===ev.unitId && u.faction===playerFaction && u.isVehicle && u.alive);
        if (!target) continue;
        const callsign = formatCallsign(target);
        if (t==='GUIDANCE_LOST') {
          // Loss of guidance need not mean a miss. Withdraw the report on reacquisition.
          pushRadio(callsign+' · Missile lost track','info',target,target.id,
            ()=>target.alive && !state.projectiles.some(p=>p.id===ev.projectileId && !p.guidanceLost));
        } else {
          pushRadio(()=>{
            const threat = missileThreat(state.projectiles,target,playerFaction);
            if (!threat || threat.lost || threat.id!==ev.projectileId) return '';
            const hint = missileSmokeHint(target,supportOrders(),selectedUnitIds.has(target.id),mode==='replay');
            return [callsign,'Missile '+threat.bearing+' '+threat.time,hint].filter(Boolean).join(' · ');
          },'danger',target,target.id);
        }
      } else if (t === 'HULL_DAMAGE') {
        const target = state.units.find(u=>u.id===ev.unitId);
        const ours = ev.faction===playerFaction;
        if (target?.alive && (ours || hasContact(playerFaction,target))) {
          const source = HIT_SOURCES[ev.source];
          const hit = source ? source + (ev.arc && ev.arc!=='direct' ? ' · '+ev.arc : '') : ev.arc==='direct' ? 'Direct HE hit' : 'HE splash';
          const part = ours && componentInfo({damagedComponent:ev.component});
          const damage = (ev.immobilized ? ' · Tracks out' : ev.condition==='critical' ? ' · Critical' : '') +
            (part ? ' · '+part.label : '');
          pushRadio(unitLabel(target)+' · '+hit+' · −'+ev.amount+' hull'+damage,ours?'danger':'good',ev,ours?ev.unitId:null);
        }
      } else if (t === 'BUILDING_DAMAGED' || t === 'BUILDING_RUBBLED') {
        const b = garrisonSite(state,ev.buildingId);
        if (b) {
          // Do not report hidden occupants or their movements. Only call
          // attention to a structure the player occupies or is attacking.
          const defender = state.units.find(u=>u.alive && u.faction===playerFaction && u.garrisonBuildingId===b.id);
          const engaged = state.units.some(u=>u.alive && u.faction===playerFaction &&
            (u.breach?.buildingId===b.id || (u.fireOrder && isInsideBuilding(b,u.fireOrder.x,u.fireOrder.z))));
          if (defender || engaged || ev.impactFaction === playerFaction) {
            const stage = ev.stage ?? buildingDamageStage(b);
            const advice = defender && stage===3 ? ' · Move out' : '';
            const integrity = ev.impactFaction && stage<4 ? ' · '+Math.max(1,Math.round(100*ev.condition))+'%' : '';
            pushRadio(b.name+' · '+DAMAGE_LABELS[stage]+integrity+advice,defender?'danger':'info',ev,defender?.id);
          }
        }
      } else if (t === 'GRENADE_THROW') {
        const ours = ev.faction === playerFaction;
        const team = state.units.find(u => u.id === (ours ? ev.unitId : ev.targetUnitId));
        const call = ours ? (ev.buildingId ? 'Grenade through the window' : 'Grenade out') : 'Incoming grenade!';
        if (team) pushRadio(unitLabel(team)+' · '+call,ours?'info':'danger',ev,team.id);
      } else if (t === 'CLOSE_ASSAULT') {
        const ours = ev.faction===playerFaction;
        pushRadio(ours ? 'Planting charge · H to cancel' : 'Close assault on our armor!',ours?'info':'danger',ev,ours?ev.unitId:ev.targetUnitId);
      } else if (t==='COMPONENT_RESTORED' && ev.faction===playerFaction) {
        const part = componentInfo({damagedComponent:ev.component});
        const target = state.units.find(u=>u.id===ev.unitId && u.faction===playerFaction);
        if (target && part) {
          const restored = ev.component==='crew' ? 'Crew recovered' : ev.component==='tracks' ? 'Tracks repaired' : part.label+' repaired';
          pushRadio(unitLabel(target)+' · '+restored,'good',target,target.id);
        }
      } else if (t==='CREW_BAILED' && ev.faction===playerFaction) {
        pushRadio('Crew bailed out · Send engineers within 14 m','danger',ev,ev.unitId);
      } else if (t==='CREW_RETURNED' && ev.faction===playerFaction) {
        pushRadio('Engineers recovered hull · Crew back aboard','good',ev,ev.unitId);
      } else if (t==='TOW_START' && ev.faction===playerFaction) {
        pushRadio('Cable attached · Move lead vehicle away at 3 m/s','info',ev,ev.unitId);
      } else if (t==='TOW_END' && ev.faction===playerFaction) {
        pushRadio(ev.reason==='blocked' ? 'Tow blocked · Clear the cable path' : 'Tow released','info',ev,ev.unitId);
      } else if (t === 'MOBILITY_RESTORED' && ev.faction===playerFaction) {
        pushRadio('Tracks repaired · Ready to move','good',ev,ev.unitId);
      } else if (t === 'ROCKET_MISS' && ev.faction===playerFaction) {
        pushRadio('AT rocket missed','info',ev,ev.unitId);
      } else if (t === 'SUPPLY_DROP' && ev.faction===playerFaction) {
        const dest=state.units.find(v=>v.id===ev.unitId);
        const cargo={rockets:'rockets',crewSmoke:'smoke',atgmAmmo:'missiles',coaxAmmo:'coax',roofAmmo:'roof MG',guardAmmo:'guard'};
        if (dest && (!ev.remaining || state.tick-(lastDelivery.get(dest) ?? -Infinity)>=15*SIM_TICK_RATE)) {
          lastDelivery.set(dest,state.tick);
          pushRadio(unitLabel(dest)+' · +'+ev.amount+' '+(cargo[ev.field] || 'ammo')+' · Truck '+(ev.remaining || 'empty'),'info');
        }
      } else if (t === 'RESERVE_OPENED' && ev.faction === playerFaction) {
        const u = state.units.find(v=>v.id===ev.unitId);
        pushRadio(unitLabel(u) + ' · Reserve opened +' + ev.amount + ' · O shows ammo crates', 'info', ev, u.id);
      } else if ((t === 'BUILDING_BREACH' || t === 'BUILDING_CLEARED') && ev.faction === playerFaction) {
        const site = garrisonSite(state,ev.buildingId);
        const outcome = t === 'BUILDING_CLEARED' ? (ev.defendersDrivenOut ? 'Defenders driven out' : 'Secured') : ev.defending ? 'Under assault' : 'Clearing entrance';
        pushRadio(outcome + ' · ' + (site?.name || 'Building'),t === 'BUILDING_CLEARED' ? 'good' : 'danger',ev,ev.unitId);
      } else if (t === 'GUN_DAMAGED' || t === 'GUN_ABANDONED') {
        const gun = state.units.find(u=>u.id===ev.unitId);
        const ours = ev.faction===playerFaction;
        if (gun && (ours || hasContact(playerFaction,gun))) {
          const damaged = t==='GUN_DAMAGED';
          const effect = damaged ? (ours ? ' · '+ev.integrity+'% intact' : ' damaged')
            : gun.gunIntegrity===0 ? ' knocked out' : ' abandoned';
          // Only replace a report with a new observed result. A hidden hit
          // must not clear the last known condition and give away a strike.
          const current = damaged ? () => !(ours || hasContact(playerFaction,gun)) ||
            (!gun.abandoned && gun.gunIntegrity===ev.integrity) : null;
          pushRadio((ours ? '' : 'Enemy ')+gun.shortName+effect,ours?'danger':'good',ev,ours?ev.unitId:null,current);
        }
      } else if (t === 'CREW_HANDOFF' && ev.faction === playerFaction) {
        const crew = state.units.find(u=>u.id===ev.unitId);
        if (crew && !crew.abandoned) pushRadio(crew.shortName+' · New gunner taking over','danger',ev,ev.unitId,()=>!crew.abandoned);
      } else if (t === 'CREW_FIRE' && ev.weapon === 'mortar') {
        const impact = {x:ev.targetX,z:ev.targetZ};
        if (ev.faction === playerFaction) {
          const tube = state.units.find(u=>u.id===ev.unitId);
          if (ev.smoke || !tube?.fireOrder) pushRadio((ev.smoke ? 'Smoke away' : 'Salvo away') +
            ' · ' + Math.ceil(ev.impactDelaySec) + 's to impact','info',impact,ev.unitId);
        } else if (!ev.smoke) {
          const near = state.units.find(u=>u.alive && u.faction===playerFaction && Math.hypot(u.x-impact.x,u.z-impact.z)<27);
          if (near) pushRadio('Incoming mortar · ' + unitLabel(near) + ' at risk','danger',near,near.id);
        }
      } else if (t === 'RALLY' && ev.faction === playerFaction) {
        const names = ev.unitIds.map(id=>state.units.find(u=>u.id===id)).filter(Boolean).map(unitLabel);
        pushRadio('Rallied · ' + names.join(', '), 'good', ev);
      } else if (t === 'ORDER_REJECTED' && ev.faction === playerFaction) {
        const unit = state.units.find(u => u.id === ev.unitId);
        const reason = ev.reasonCode || ev.reason;
        const message = ev.reasonText || {
          OUTSIDE_SETUP_ZONE: 'Choose a position inside your deployment zone.',
          BLOCKED_TERRAIN: 'Terrain blocked. Choose clear ground.',
          TOO_LARGE: 'Squad too large for this transport.',
          OCCUPIED: 'Too few passenger seats available.',
          INELIGIBLE_UNIT: 'This unit cannot board.',
          NO_TEAM: 'Select a foot squad to board.'
        }[reason] || orderProblems[reason] || 'Unable to carry out order.';
        pushRadio(`${unit?.shortName || 'Unit'} · ${message}`, 'danger', unit);
      } else if (t === 'MORALE_CHANGE' && ev.faction === playerFaction && ev.moraleState === 'Pinned') {
        const unit = state.units.find(u => u.id === ev.unitId);
        if (state.tick - (pinAlerts.get(ev.unitId) ?? -Infinity) < 15 * SIM_TICK_RATE) continue;
        pinAlerts.set(ev.unitId,state.tick);
        const source = state.units.find(u => u.alive && u.autoTargetId === ev.unitId &&
          (playerFaction === 'orelia' ? u.spottedByOrelia : u.spottedBySeveria));
        const threat = source ? ' by ' + source.shortName : '';
        const officer = state.units.find(u=>u.isOfficer && u.faction === playerFaction &&
          !rallyInfo(state,u).reason && rallyInfo(state,u).targets.includes(unit));
        const response = officer ? 'Select Command and press Y to rally.' :
          unit && plan.project(unit).smoke ? 'G for smoke.' : 'R to fall back.';
        pushRadio(`${unit?.shortName || 'Squad'} pinned${threat}. ${response}`, 'danger', unit, officer?.id || unit?.id);
      } else if (t === 'UNIT_DESTROYED') {
        const lost = state.units.find(u => u.id === ev.unitId);
        if (!lost) continue;
        if (ev.faction === playerFaction) {
          pushRadio(`${lost.shortName} lost.`, 'danger', lost);
          selectedUnitIds.delete(lost.id);
          if (primarySelectedId === lost.id) primarySelectedId = [...selectedUnitIds][0] || null;
          syncRendererSelection();
        } else if (playerFaction === 'orelia' ? lost.spottedByOrelia : lost.spottedBySeveria) {
          pushRadio(`Enemy ${lost.shortName} destroyed.`, 'good', lost);
        }
      } else if (t === 'ERA_BLAST' && !ev.lightRocket) {
        pushRadio('Reactive ERA brick detonated on armored hull!', 'info');
      } else if (t === 'FLAG_THREAT' && ev.faction === playerFaction) {
        const route = crossingSites(state.campaign);
        if (route && !route.includes(ev.vlId)) continue;
        pushRadio(ev.name + ' under attack. Click to locate.', 'danger', ev);
        audio.playRadioClick('alert');
      } else if (t === 'VL_CAPTURED') {
        const route = crossingSites(state.campaign);
        if (route && !route.includes(ev.vlId)) continue;
        if (isAxle && ev.faction==='severia' && !ev.prevOwner && state.tick<10*SIM_TICK_RATE) continue;
        if (route && state.campaign.relief && ev.faction === 'orelia' && !state.done &&
            route.slice(0,2).includes(ev.vlId)) {
          const captured = state.vls.find(v=>v.id===ev.vlId);
          const order = ev.vlId === route[0] ? 'Crossing open. Push into Town Square Flats.'
            : 'Flats secure. Open the '+(state.campaign.fuel===1 ? 'Rail Trestle.' : 'Steel Span.');
          pushRadio(reliefSecured(captured) ? order : 'Clear '+captured.name+'.', 'good', ev);
          continue;
        }
        const who = ev.faction === 'orelia' ? 'Orelia (OTF)' : 'Severia (SGA)';
        pushRadio(`${who} secured ${ev.vlName || ev.name || 'Victory Location'}!`, ev.faction === playerFaction ? 'good' : 'danger', ev);
      } else if (t === 'RESERVE_COMMITTED') {
        pushRadio(
          playerFaction === 'orelia'
            ? 'Severian Mobile Reserve mobilized at the Motor Pool!'
            : 'Mobile Reserve ready at the Motor Pool.',
          playerFaction === 'orelia' ? 'danger' : 'good',
          ev
        );
      } else if (t === 'WOUND_DRESSED' && ev.faction===playerFaction) {
        const u=state.units.find(u=>u.id===ev.unitId);
        pushRadio(unitLabel(u)+(ev.medic ? ' · '+MEDICS[ev.medic].label : '')+(ev.injured ? ' · Stabilized, still wounded' : ' · Treated, back on duty'),'good',ev,u.id);
      } else if (t === 'UNIT_SURRENDERED') {
        const u=state.units.find(u=>u.id===ev.unitId);
        if (ev.faction===playerFaction) pushRadio(unitLabel(u)+' surrendered · '+ev.count+' captured','danger',ev);
        else if (playerFaction==='orelia' ? u.spottedByOrelia : u.spottedBySeveria)
          pushRadio('Enemy surrendered · '+ev.count+' captured','info',ev);
      } else if (t === 'UNIT_ROUTED') {
        if (ev.faction === playerFaction) {
          pushRadio((ev.unitName || 'Squad')+' routed'+(state.battlefieldVersion>=2 && !state.units.find(u=>u.id===ev.unitId)?.isVehicle
            ? ' · Rally with Y from Command within '+ROUT_RALLY_RANGE+' m' : ''), 'danger', ev);
        }
      }
    }
  }

  // --- Main RAF Loop ---
  let nextMovementAudio = 0;
  let nextHud = 0;
  let nextInspector = 0;
  const hudPanels = hud.querySelectorAll('#convoy-panel, .hud-cluster, .field-coach, #platoon, .game-hud-inspector, .game-hud-minimap, .game-hud-cmdwrap, .game-deploy-bar, #deploy-detail');
  const hudRects = createPanelRectCache([hud, minimapCanvas, ...hudPanels]);
  function reserveHudSpace() {
    if (!renderer || hud.hidden) return;
    const origin = hudRects.getRect(hud);
    if (!origin?.width) return;
    renderer.hudObstacles = [];
    for (const panel of hudPanels) {
      const rect = hudRects.getRect(panel);
      if (mapOpen && panel === mapPanel) continue;
      if (rect?.width && rect.height) renderer.hudObstacles.push({
        x: rect.left - origin.left, y: rect.top - origin.top, w: rect.width, h: rect.height
      });
    }
  }

  function frameLoop(nowMs) {
    if (!isActive) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(frameLoop);

    if (briefingOpen) {
      lastFrameMs = nowMs;
      return;
    }
    if (!lastFrameMs) lastFrameMs = nowMs;
    const rawDt = Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    let advanced = false;
    if (state && !paused && !state.done) {
      // A pause can require a new worker while its script is still downloading.
      // Commit the already-budgeted tick from the last acknowledged state. Drop
      // the speculative owner first so late replies cannot repeat a plan.
      if (bootOrder && nowMs >= bootOrder.deadline && inFlight && !live.ready && mode === 'ai' &&
          state.phase === 'battle' && pendingLocalCmds.length) {
        const {count} = bootOrder;
        stopLive();
        advanceOneSimTick(false, count);
        updateRoster();
        syncRendererFull();
        prepareLive();
        return;
      }
      if (state.phase==='battle' && nowMs>=nextMovementAudio && !document.hidden && !mp.waitingForPeer) {
        // Activate the voice bus before dispatching the first events on resume.
        audio.updateMovement(state.units,playerFaction,null,true,state.pendingStrikes,state.tick);
        nextMovementAudio=nowMs+65;
      }
      const effectiveSpeed = mode === 'mp' ? 1 : simSpeed;
      const stepDt = 1 / SIM_TICK_RATE;
      const maxSteps = 3;
      const maxCarry = stepDt * maxSteps;
      accumulator = mode === 'mp'
        ? accumulator + rawDt * effectiveSpeed
        : Math.min(accumulator + rawDt * effectiveSpeed, maxCarry);
      let stepsThisFrame = 0;
      const useSimBudget = mode !== 'mp' && effectiveSpeed > 1;
      const simStartMs = useSimBudget ? performance.now() : 0;
      const simBudgetMs = 6.5;
      while (accumulator >= stepDt && stepsThisFrame < maxSteps) {
        if (mode === 'ai' && state.phase === 'battle' && !runLocally) {
          requestLiveTick();
          if (!runLocally) break;
        }
        if (useSimBudget && stepsThisFrame > 0 && performance.now() - simStartMs >= simBudgetMs) {
          break;
        }
        advanceOneSimTick();
        advanced = true;
        accumulator -= stepDt;
        stepsThisFrame++;
        if (paused || mp.waitingForPeer || state.done) {
          accumulator = 0;
          break;
        }
      }
    }

    // Update 3D battlefield renderer & spatial audio listener
    if (renderer && state) {
      renderer.timeScale = paused || mp.waitingForPeer ? 0 : simSpeed;
      if (advanced) syncRendererFull();
      if (typeof renderer.getCameraFocus === 'function') {
        const cam = renderer.getCameraFocus();
        if (cam) audio.setListener(cam.x, cam.z, cam.height, cam.yaw);
        if (nowMs >= nextMovementAudio) {
          audio.updateMovement(state.units, playerFaction, cam, !document.hidden && !paused && !mp.waitingForPeer && state.phase === 'battle',state.pendingStrikes,state.tick);
          nextMovementAudio = nowMs + 65;
        }
      }
    }

    // Throttle HUD DOM & minimap redraw to ~15 Hz
    if (nowMs >= nextHud) {
      if (nowMs >= nextInspector) reserveHudSpace();
      nextHud = nowMs + 60;
      updateTopHud();
      renderMinimap();
      if (nowMs >= nextInspector) {
        nextInspector = nowMs + 140;
        // A pointer click must reach the same inspector button it started on.
        if (!inspectorEl.querySelector('button:is(:active, :focus-visible)')) renderInspector();
        checkContacts();
        if (transportHover) updateTransportHover(transportHover);
        updateRoster();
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
    if (!paused && proposal) setMapOpen(false);
    openingToggle.hidden = !availableReserves(openings[0].id).length;
    timelineEl.hidden = !viewer;
    cmdBarEl.hidden = Boolean(viewer);
    if (viewer) timeline.render(state, paused, pendingSeek, seekError, renderer, primarySelectedId);
    const phaseLabel = practice && mode === 'ai' ? (paused ? 'PRACTICE · PAUSED' : 'PRACTICE') :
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

    const oTickets = Math.ceil(state.factions.orelia.tickets);
    const sTickets = Math.ceil(state.factions.severia.tickets);
    const total = Math.max(1, oTickets + sTickets);
    const oPct = Math.round((oTickets / total) * 100);
    if (!isAxle) {
      scoreOreliaEl.textContent = `OTF ${oTickets}`;
      scoreSeveriaEl.textContent = `SGA ${sTickets}`;
    }
    tugOreliaEl.style.inlineSize = `${oPct}%`;
    tugSeveriaEl.style.inlineSize = `${100 - oPct}%`;

    const elapsedSec = (state.tick || 0) / SIM_TICK_RATE;
    const remainingSec = state.timeRemainingSec ?? Math.max(0, MATCH_DURATION_SEC - elapsedSec);
    clockEl.textContent = formatClock(state.campaign ? elapsedSec : remainingSec);
    hud.classList.toggle('campaign-field',!!state.campaign);

    const vls = getVls(state);
    // Keep flag buttons mounted during a capture so a pointer release is never lost.
    const route = crossingSites(state.campaign);
    const vlKey = (route || vls.map(v => v.id)).join('|');
    if (vlBarEl.dataset.key !== vlKey) {
      vlBarEl.dataset.key = vlKey;
      const flags = route ? route.map(id=>vls.find(v=>v.id===id)) : vls;
      vlBarEl.style.setProperty('--flags',flags.length);
      vlBarEl.setAttribute('aria-label',route ? 'Campaign objectives and optional order' : isAxle ? 'Convoy locations' : 'Victory Locations');
      vlBarEl.innerHTML = flags
        .map(vl => {
          const idx = vls.indexOf(vl);
          const ownerClass = vl.owner === 'orelia' ? 'owner-orelia' : vl.owner === 'severia' ? 'owner-severia' : '';
          return `
            <button
              type="button"
              class="hud-vl-pill ${ownerClass}"
              data-focus-vl="${idx}"
              title="${vl.name} (${vl.contested ? 'Contested' : vl.owner || 'Neutral'}) · Click to view · Right-click to secure from nearby cover"
            >
              <span class="hud-vl-dot"></span>
              <span>${objectiveLabel(idx,state.campaign)}</span><b></b>
            </button>`;
        })
        .join('');

      vlBarEl.querySelectorAll('[data-focus-vl]').forEach((btn) => {
        btn.addEventListener('click', e => {
          const vl = getVls(state)[Number(btn.dataset.focusVl)];
          if (!vl) return;
          if (targetingMode) renderer?.callbacks.onWorldClick({ x:vl.x, z:vl.z, shiftKey:e.shiftKey });
          else renderer?.focusWorldPos?.(vl.x, vl.z);
        }, uiSignal);
        btn.addEventListener('contextmenu', e => {
          e.preventDefault();
          const vl = getVls(state)[Number(btn.dataset.focusVl)];
          if (state.phase !== 'battle' || !vl || mode === 'replay') return;
          renderer?.callbacks.onRightClickOrder({ x:vl.x, z:vl.z, queue:e.shiftKey });
        }, uiSignal);
      });
    }
    const focusSites = state.campaign && !isAxle && campaignSites(state.campaign.chapter,state.campaign.fuel,state.campaign.relief);
    const bonus = state.campaign && optionalSite(state.campaign.chapter);
    const task = state.campaign && optionalStatus(state);
    const taskInfo = task && 'Optional · '+optionalOrder(state.campaign.chapter)+' · '+task.label;
    for (const btn of vlBarEl.children) {
      const vl = vls[Number(btn.dataset.focusVl)];
      const status = flagStatus(vl,playerFaction);
      const required = !!focusSites && focusSites.includes(vl.id);
      btn.classList.toggle('mission-site', required);
      const label = route ? crossingStatus(state.campaign,vl)
        : isAxle ? (vl.reserveWarning || vl.flankWarning ? convoyLocation(vl) : status || convoyLocation(vl))
        : bonus === vl.id ? (vl.contested ? 'Fight' : task.met ? 'Bonus ✓' : 'Bonus')
        : focusSites ? (vl.contested ? 'Fight' : required ?
          vl.guarded && vl.owner === 'orelia' ? 'Held' : vl.owner === 'orelia' ? 'Guard' : 'Take' : '—')
        : status || String(vl.points);
      const detail = btn.querySelector('b');
      if (detail.textContent !== label) detail.textContent = label;
      btn.classList.toggle('owner-orelia',vl.owner === 'orelia');
      btn.classList.toggle('owner-severia',vl.owner === 'severia');
      btn.classList.toggle('under-attack',Boolean(vl.attacked && vl.owner === playerFaction));
      btn.classList.toggle('contested',Boolean(vl.contested));
      btn.title = vl.name + ' · ' + (bonus === vl.id ? taskInfo+' · ' : required ? 'Mission objective · ' : state.campaign || isAxle ? '' : vl.points + ' pts · ') + (vl.owner || 'Neutral') +
        (status ? ' · ' + status : '') + ' · Click to view · Right-click to secure from nearby cover';
      const pct = Math.min(100, Math.round(Math.abs(vl.capture)/.65));
      btn.style.setProperty('--control',pct+'%');
      btn.style.setProperty('--controlling',vl.capture >= 0 ? 'var(--faction-orelia)' : 'var(--faction-severia)');
    }
    const territory = rootEl.querySelector('#territory');
    const ready = mode !== 'replay' && canDispatch(state);
    const queued = ready && pendingLocalCmds.some(c=>c.cmd==='DISPATCH_EVACUATION');
    dispatch.hidden = !ready || queued;
    territory.hidden = !dispatch.hidden;
    territory.classList.toggle('road-cut',!!state.campaign?.lostTicks);
    if (isAxle && state.convoy) {
      const {delivered,lost} = state.convoy;
      scoreOreliaEl.textContent = delivered + '/2 SAFE';
      scoreSeveriaEl.textContent = lost + ' LOST';
      const defending = mode==='mp' && playerFaction==='severia';
      rootEl.querySelector('#convoy-panel').hidden = defending;
      territory.textContent = defending ? 'Stop the fuel convoy' : state.units.some(t=>t.convoyStatus==='blocked') ? 'Secure the yard' : 'Unload 2 trucks';
      scoreOreliaEl.title = 'Deliver two trucks to either depot';
      scoreSeveriaEl.title = 'Two losses end the mission';
      if (!defending) drivers.render(state,supportOrders(),mode==='replay'||state.done,paused);
    } else {
      const trend = situation(state,playerFaction);
      if (isLaurelGate && state.breakthrough) {
        const bt = state.breakthrough;
        const gate = Math.ceil(GATE_CITADEL_HOLD_SEC - bt.gateAndCitadelHoldTicks / SIM_TICK_RATE);
        const flags = Math.ceil(FOUR_VL_HOLD_SEC - bt.fourVlHoldTicks / SIM_TICK_RATE);
        const clocks = [];
        if (bt.gateAndCitadelHoldTicks) clocks.push('Gate + lodge ' + Math.max(0, gate) + 's');
        if (bt.fourVlHoldTicks) clocks.push('4 flags ' + Math.max(0, flags) + 's');
        const phase = ['Riverfront', 'Park Gate', 'Counterattack'][bt.chapter - 1];
        territory.textContent = state.done ? 'Final' : clocks.length ? clocks.join(' · ')
          : phase + ' · OTF ' + state.factions.orelia.vlsHeld + '/5';
        territory.title = 'Orelia must hold the gate and lodge for ' + GATE_CITADEL_HOLD_SEC +
          ' seconds or four flags for ' + FOUR_VL_HOLD_SEC + ' seconds. Losing control resets that timer.';
      } else {
        const forecast = ticketForecast(state);
        const losing = forecast?.side === 'orelia' ? 'OTF' : 'SGA';
        if (state.siverskScoring === 2 && forecast) {
          const {relief, rate, seconds} = forecast;
          const eta = seconds <= remainingSec ? '~' + formatClock(seconds) : '−' + rate.toFixed(1) + '/s';
          const flow = relief ? 'slow ' : seconds <= remainingSec ? 'out ' : '';
          territory.textContent = trend.territory.replace(' pts','') + ' · ' + losing + ' ' + flow + eta;
          territory.title = 'Your points first. ' + losing + ' loses ' + rate.toFixed(2) + ' tickets/s. ' +
            (relief ? 'A surviving force advantage slows this drain by ' + relief + '%. ' : '') +
            (seconds <= remainingSec ? 'At this rate tickets run out in ' + formatClock(seconds) + '. ' : 'The clock expires first. ') +
            'Tie objective points to stop the drain. A lead at 15 minutes wins.';
        } else {
          territory.textContent = trend.territory + ' · ' + (forecast && forecast.seconds <= remainingSec
            ? losing + ' out ~' + formatClock(forecast.seconds)
            : state.done ? 'Final' : trend.flow);
          territory.title = forecast ? (forecast.side === 'orelia' ? 'Orelia' : 'Severia') +
            ' runs out of tickets in about ' + formatClock(forecast.seconds) + ' if control stays the same.' : 'Objective points';
        }
      }
      territory.dataset.trend = Math.sign(trend.margin);
      scoreOreliaEl.title = `Orelia · ${oTickets} tickets · ${state.factions.orelia.score} objective points`;
      scoreSeveriaEl.title = `Severia · ${sTickets} tickets · ${state.factions.severia.score} objective points`;
    }
    if (state.campaign) {
      const {chapter,fuel} = state.campaign;
      scoreOreliaEl.textContent = 'CH ' + String(chapter+1).padStart(2,'0');
      scoreSeveriaEl.textContent = 'OTF';
      scoreOreliaEl.title = missionDefs[chapter].title;
      scoreSeveriaEl.title = isAxle ? 'Two deliveries restore the carrier. One allows a fallback.' : 'Orelia';
      territory.textContent = queued ? 'Truck queued · resume to send' : campaignProgress(state);
      territory.title = campaignObjective(chapter,fuel,state.campaign.relief,!!state.campaign.bridgeDefense)+'\n'+taskInfo;
      delete territory.dataset.trend;
    }
    territory.setAttribute('aria-label',state.campaign ? territory.title : 'Battle progress');
    clockEl.parentElement.setAttribute('aria-label',state.campaign ? 'Campaign chapter and elapsed time' : 'Battle score and clock');
    const hints = rootEl.querySelector('#field-hint');
    const waiting = state.convoy && state.units.find(t=>t.convoyStatus==='staged');
    hints.textContent = state.done ? 'Battle ended · Open report to review or play again'
      : practice && mode === 'ai' && paused ? 'Practice · ' + playerFaction.toUpperCase() + ' · Original preserved · Space resumes'
      : mode === 'replay' && paused ? 'Replay paused · Space resumes playback'
      : isAxle && paused && !state.tick && !plan.starts.length ? 'P  Plan escort  ·  Space  Start  ·  Take the Fork first'
      : paused ? `Paused  /  ${plan.starts.length} planned  ·  Backspace undo  ·  Space resume`
      : state.phase === 'deploy' ? 'Right-click to place units in the marked zone'
      : returnReport ? 'Replay  ·  Space pauses  ·  Esc returns to report'
      : mode === 'replay' ? 'Replay  /  Space pauses playback'
      : isAxle && state.units.some(t=>t.convoyStatus==='blocked') ? 'Pump stopped  ·  Select escorts and right-click the depot to secure it'
      : waiting ? 'Drivers waiting  ·  Select escorts and right-click '+waiting.waitFor+'  ·  Trucks resume automatically'
      : !selectedUnitIds.size ? 'Select a squad or drag a box  ·  Z selects the platoon'
      : 'Right-click move  ·  F fire  ·  K seek cover  ·  I idle unit  ·  WASD pan';
    if (editingLeg && (!paused || !plan.commands.includes(editingLeg.original))) setTargetingMode(null);
    editOrders.hidden=!(paused && mode==='ai' && !state.done && state.phase==='battle' && plan.starts.length && !targetingMode && !proposal);
    if (!editOrders.hidden) {
      const label='Paused · '+plan.starts.length+' planned · Edit orders ↗';
      if (editOrders.textContent!==label) editOrders.textContent=label;
    }
    hints.hidden = !editOrders.hidden || Boolean(viewer) || Boolean(targetingMode) || (state.phase === 'deploy' && !deployBarEl.hidden);
    renderGuide();
    btnPause.disabled = mode === 'mp' || pendingSeek !== null || (state.phase !== 'battle' && !viewer);
    btnBriefing.textContent = state.done || returnReport ? 'Report' : 'Menu';
    btnSlow.classList.toggle('is-active', simSpeed === 0.5);
    btnSlow.disabled = btnSpeed2.disabled = mode === 'mp';
    btnBriefing.disabled = mode === 'mp' && !state.done && mp.ws?.readyState === WebSocket.OPEN;
    if (renderer?.followId && !paused && !state.done) hints.textContent = 'Following ' + state.units.find(u => u.id === renderer.followId)?.shortName + '  ·  T or pan to release';
    btnPause.textContent = paused ? '▶' : '⏸';
    btnPause.classList.toggle('is-active', paused);
    btnSpeed1.classList.toggle('is-active', simSpeed === 1);
    btnSpeed2.classList.toggle('is-active', simSpeed === 2);
    btnStyle.textContent = renderStyle === 'cc2' ? 'Overhead' : 'Perspective';
    btnStyle.classList.toggle('is-active', renderStyle === 'cc2');
    btnMute.textContent = audio.isMuted?.() ? 'Muted' : 'Sound ' + Math.round(audio.masterVolume * 100) + '%';
    btnMute.classList.toggle('is-active', Boolean(audio.isMuted?.()));
  }

  function selectedOfficer(units) {
    return rallyOfficer(state, units, pendingLocalCmds);
  }

  function transportChoice(units) {
    if (!units.length || mode === 'replay' || !['deploy', 'battle'].includes(state.phase)) return null;
    const vehicles = units.filter(u => u.seats > 0 && u.faction === playerFaction);
    const infantry = units.filter(u => canEnter(u) && u.faction === playerFaction);
    if (!vehicles.length && !infantry.length) return null;
    const loaded = vehicles.find(v => v.passengerId);
    if (loaded && !infantry.length) {
      const [rider] = passengerTeams(state,loaded);
      const { occupied, seats, passengerIds } = inspectTransport(state, null, loaded);
      return { cmd: 'DISEMBARK', vehicle: loaded, team: rider, label: passengerIds.length>1 ? 'Unload all' : 'Unload ' + unitLabel(rider),
        shortLabel: `Unload ${occupied}/${seats}`, loaded: true, seats, occupied };
    }
    const own = state.units.filter(u => u.alive && !u.isConvoy && u.faction === playerFaction);
    const activeVehicle = infantry.find(t=>t.boardTargetId && !pendingLocalCmds.some(c=>c.orderType==='STOP' &&
      (c.unitIds.includes(t.id) || c.unitIds.includes(t.boardTargetId))))?.boardTargetId;
    const carriers = vehicles.length ? vehicles : own.filter(u => u.seats > 0 && (!activeVehicle || u.id===activeVehicle));
    // A selection is one request. Never silently choose just the first team
    // that fits. With only a carrier selected, offer its nearest free squad.
    const groups = infantry.length ? [infantry] : own.filter(u=>canEnter(u) && !u.boardTargetId && !u.carrierId)
      .map(u=>[u]);
    let best = null, denial = null;
    for (const vehicle of carriers) {
      for (const group of groups) {
        const info = boardingPreview(state,group,vehicle,pendingLocalCmds);
        if (!info.canBoard) {
          if (!denial || info.reason==='PLANNED' || (denial.info.reason!=='PLANNED' && info.freeSeats>denial.info.freeSeats))
            denial={vehicle,info};
          continue;
        }
        if (!best || (info.immediate && !best.info.immediate) ||
            (info.immediate === best.info.immediate && info.distance < best.info.distance)) best={vehicle,info};
      }
    }
    if (best) {
      const {vehicle,info} = best;
      const teams = info.teams;
      const team = teams[0];
      const label = vehicles.length ? teams.length > 1 ? teams.length+' teams' : formatCallsign(team) : formatCallsign(vehicle);
      return {cmd:'BOARD', vehicle, team, teams, problem:null, shortLabel:'Board '+(vehicles.length ?
        teams.length > 1 ? teams.length+' teams' : unitLabel(team) : unitLabel(vehicle)),
        label:(state.phase==='deploy' ? 'Pre-board ' : 'Board ')+label,
        needsApproach:info.needsApproach,distance:info.distance,seats:info.seats,occupied:info.occupied,reserved:info.reserved};
    }
    if (!vehicles.length && !denial) return null;
    const vehicle = denial?.vehicle || vehicles[0];
    const info = denial?.info || inspectTransport(state,null,vehicle);
    const {seats,occupied} = info;
    const reasonText = info.reasonText || 'Select infantry to board';
    const label = info.reason==='PLANNED' ? 'Boarding' : info.freeSeats+' free';
    return {cmd:'NONE',vehicle,team:null,label,shortLabel:label,problem:info.reason || 'NO_SEATS',reasonText,seats,occupied};
  }

  function transportQueued({ vehicle, team, teams, cmd }) {
    const group = teams || (team ? [team] : []);
    return pendingLocalCmds.some(c => (c.vehicleId === vehicle.id && !(cmd==='BOARD' && c.cmd==='BOARD')) ||
      (c.cmd==='BOARD' && group.some(t=>c.teamId===t.id || c.unitIds?.includes(t.id))) ||
      (c.orderType === 'RIDE' && (c.unitIds.includes(vehicle.id) || group.some(t=>c.unitIds.includes(t.id)))));
  }

  function transportTitle(choice) {
    if (choice.problem) return choice.reasonText;
    const approach = choice.needsApproach ? ` · Approach ${Math.round(choice.distance)} m` : '';
    return `${choice.label} [N] · ${choice.occupied}/${choice.seats} seats${approach}`;
  }

  function squadTools(units) {
    if (mode === 'replay' || !['deploy', 'battle'].includes(state.phase) || units[0]?.faction !== playerFaction) return '';
    const deploying = state.phase === 'deploy';
    const infantry = units.filter(canEnter);
    const officer = !deploying && selectedOfficer(units.filter(u=>!u.carrierId));
    let rally = '';
    if (officer) {
      const info = rallyInfo(state,officer);
      const queued = pendingLocalCmds.some(c=>c.cmd==='RALLY');
      const label = queued ? 'Planned' : info.cooldown ? info.cooldown + 's' :
        info.reason === 'BROKEN' ? 'Broken' : info.targets.length ? String(info.targets.length) : info.radius + ' m';
      const status = queued ? 'Rally on resume' : info.reason ? orderProblems[info.reason] :
        'Rally within ' + info.radius + ' m · ' + info.targets.map(unitLabel).join(', ');
      const tip = `${status} · Up to −${RALLY_RELIEF} suppression and +${RALLY_MORALE} morale for shaken infantry${state.battlefieldVersion>=2?' · Routed within '+ROUT_RALLY_RANGE+' m':''} · Shared ${RALLY_COOLDOWN_SECONDS} s cooldown`;
      rally = `<button data-tool="RALLY" title="${tip}" ${queued || info.reason ? 'disabled':''}><kbd>Y</kbd> Rally ${label}</button>`;
    }
    const choice = transportChoice(units);
    const queued = choice && transportQueued(choice);
    const ride = !deploying && choice && !choice.problem && !choice.needsApproach && !queued &&
      !choice.vehicle.immobilized && !choice.vehicle.autoDeploy &&
      !boardingQueue(state,choice.vehicle,pendingLocalCmds).reserved
      ? `<button data-tool="RIDE" aria-pressed="${targetingMode === 'RIDE'}" title="Carry ${choice.teams?.length>1 ? choice.teams.length+' teams' : unitLabel(choice.team)} and dismount on contact or arrival">Ride &amp; deploy</button>` : '';
    const transport = units.some(t=>t.boardTargetId) ? '' : choice?.problem && choice.problem!=='PLANNED' && (units.length>1 || infantry.length)
      ? `<span class="seat-shortfall">${choice.reasonText}</span>` : choice ? `<button data-tool="TRANSPORT" title="${transportTitle(choice)}" ${queued || choice.problem ? 'disabled' : ''}><kbd>N</kbd> ${queued ? 'Planned' : choice.label}</button>${ride}` : '';
    const pair=!deploying && escortChoice(state,units);
    let escort='';
    if (pair) {
      const {crew,vehicle,linked}=pair;
      const pending=pendingLocalCmds.find(c=>c.cmd==='ESCORT' && c.unitIds?.includes(crew.id));
      const label=linked ? 'Release '+formatCallsign(units[0]===vehicle ? crew : vehicle)
        : units.length===1 && units[0]===vehicle ? 'Call '+formatCallsign(crew) : 'Escort '+formatCallsign(vehicle);
      const tip=linked ? 'End escort. Engineers remain on foot and repair nearby armor.'
        : 'Engineers follow and repair this vehicle. They can screen a disabled hull from a visible attacker and reserve their last smoke for missiles. Rush or reverse for full speed.';
      escort=`<button data-escort="${crew.id}" data-hull="${linked ? '' : vehicle.id}" title="${tip}" ${pending || (!linked && crew.moraleState!=='Stable') ? 'disabled' : ''}>${pending ? (pending.vehicleId ? 'Escort planned' : 'Release planned') : label}</button>`;
    }
    const tow=towChoice(state,units);
    if (tow) {
      const waiting=pendingLocalCmds.some(c=>c.cmd==='TOW' && c.unitIds?.includes(tow.lead.id));
      const label=tow.release ? 'Release tow' : 'Tow with '+formatCallsign(tow.lead);
      escort+='<button data-tow="'+tow.lead.id+'" data-load="'+(tow.release ? '' : tow.hull.id)+'" title="Move the lead vehicle away at up to 3 m/s. Release the cable before field repairs." '+(waiting?'disabled':'')+'>'+(waiting?'Tow planned':label)+'</button>';
    }
    if (!infantry.length) return transport || escort ? `<div class="squad-tools">${escort}${transport}</div>` : '';
    const action=mode==='ai' && units.length===1 && deploying && fireteamAction(state,units[0]);
    const organize=action ? `<button data-tool="${action.cmd}" ${action.reason ? 'disabled' : ''}
      title="${action.reason || (action.mate ? 'Reform at Alpha’s position before battle' : 'Two independent teams of six. One machine gun and one rocket each. Rejoin before battle.')}">${action.mate ? 'Rejoin rifles' : 'Split 6 + 6'}</button>` : '';
    if (deploying) return `<div class="squad-tools">${organize}
      <button data-tool="SNEAK" aria-pressed="${infantry.every(u => u.deployProne)}" title="Toggle prone posture in place"><kbd>U</kbd> Prone</button>${transport}</div>`;
    return `<div class="squad-tools">
      ${escort}<button data-tool="SEEK_COVER" aria-pressed="${targetingMode === 'SEEK_COVER'}" title="Infantry take the best cover within 18 m of your click"><kbd>K</kbd> Seek cover</button>
      <button data-tool="SNEAK" title="Crawl and withhold fire until arrival" aria-pressed="${targetingMode === 'SNEAK'}"><kbd>U</kbd> Sneak</button>${rally}${transport}</div>`;
  }

  inspectorEl.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.tow && mode!=='replay') {
      const tow=towChoice(state,getSelectedOwnUnits());
      if (!tow || tow.lead.id!==button.dataset.tow || (tow.release ? '' : tow.hull.id)!==button.dataset.load) return;
      enqueueCommand({cmd:'TOW',faction:playerFaction,unitIds:[tow.lead.id],vehicleId:tow.release ? null : tow.hull.id});
      if (!tow.release) selectPlatoon([tow.lead.id]);
      renderInspector();
    } else if (button.dataset.escort && mode!=='replay') {
      const pair=escortChoice(state,getSelectedOwnUnits());
      if (!pair || pair.crew.id!==button.dataset.escort ||
          (pair.linked ? '' : pair.vehicle.id)!==button.dataset.hull) return;
      enqueueCommand({cmd:'ESCORT',faction:playerFaction,unitIds:[pair.crew.id],vehicleId:pair.linked ? null : pair.vehicle.id});
      pushRadio(formatCallsign(pair.crew)+(pair.linked ? ' · End escort' : ' · Escort '+formatCallsign(pair.vehicle))+(paused ? ' on resume' : ''));
      renderInspector();
    } else if (button.dataset.tool) executeCommandAction(button.dataset.tool);
    else if (button.dataset.unload && mode!=='replay') {
      const team=state.units.find(t=>t.id===button.dataset.unload && t.faction===playerFaction);
      const vehicle=team?.carrierId && state.units.find(v=>v.id===team.carrierId);
      if (!vehicle || transportQueued({vehicle,team})) return;
      enqueueCommand({cmd:'DISEMBARK',faction:playerFaction,vehicleId:vehicle.id,teamId:team.id,unitIds:[vehicle.id,team.id]});
      audio.playRadioClick('order');
    } else if (button.dataset.filter) {
      const group = button.dataset.filter;
      selectPlatoon(getSelectedOwnUnits().filter(u=>group === (u.isVehicle ? 'armor' : canEnter(u) ? 'infantry' : 'guns')).map(u=>u.id));
    } else if (button.dataset.promoteUnit) {
      const id = button.dataset.promoteUnit;
      selectPlatoon([id]);
      frameSelection();
    }
  }, uiSignal);

  function transportStrip(vehicle) {
    if (vehicle.faction !== playerFaction || !(vehicle.seats > 0)) return '';
    const {occupied,seats,passengerLabel}=inspectTransport(state,null,vehicle);
    const {incoming,reserved}=boardingQueue(state,vehicle,pendingLocalCmds);
    const teams=passengerTeams(state,vehicle);
    const individual=teams.length>1 && mode!=='replay';
    const status=individual ? teams.map(t=>`<button type="button" data-unload="${t.id}" title="Unload ${formatCallsign(t)} only"
      ${transportQueued({vehicle,team:t})?'disabled':''}>↓ ${formatCallsign(t)} (${t.aliveCount})</button>`).join('') :
      occupied ? 'Aboard · '+passengerLabel : reserved ? '' : 'Empty · Right-click with infantry to board';
    const boarding = incoming.length===1 ? loadingStatus(incoming[0],vehicle) : incoming.length+' teams';
    return `<div class="transport-strip ${occupied ? 'is-loaded' : ''}">
      <div class="transport-head"><span>SEATS</span><div class="seat-pips" aria-hidden="true">${Array.from({ length: seats }, (_, i) =>
        `<span class="seat-pip ${i < occupied ? 'is-filled' : i < occupied+reserved ? 'is-reserved' : ''}"></span>`).join('')}</div><strong>${occupied}/${seats}</strong></div>
      ${reserved ? `<div class="incoming-seats">${reserved} reserved · ${boarding}</div>` : ''}
      ${status ? `<div class="${individual ? 'squad-tools' : occupied ? 'transport-status' : 'transport-status is-empty'}">${status}</div>` : ''}
    </div>`;
  }

  function engineerStatus(crew) {
    if (crew.faction!==playerFaction) return 'Field engineers';
    if (!crew.repairParts && !(state.trafficVersion>=2)) return 'Out of spare parts';
    const target=crew.repairingId && state.units.find(t=>t.id===crew.repairingId && t.alive);
    const parts=crew.repairParts ? crew.repairParts+' parts' : 'Tracks only';
    if (!target) {
      const car=crew.escortId && state.units.find(v=>v.id===crew.escortId && v.alive);
      if (car) return 'Escort '+formatCallsign(car)+' · '+Math.round(Math.hypot(car.x-crew.x,car.z-crew.z))+' m · '+(crew.holdFire ? 'Smoke held' : 'Auto smoke '+crew.smokeCharges)+' · '+parts;
      const assist=crew.waypoints[0]?.repairApproach;
      const vehicle=assist && state.units.find(t=>t.id===assist && t.alive);
      const inPlace=crew.repairInPlace || crew.holdFire || crew.deployProne || !(state.repairVersion>=2);
      const status=crew.suppression>25 ? 'Repair paused · under fire'
        : vehicle ? 'Moving to repair '+unitLabel(vehicle)
        : crew.garrisonBuildingId ? 'Leave building to repair'
        : inPlace ? 'Auto-repair in place · 14 m · 6 m in smoke'
        : 'Auto-repair · 24 m response · 6 m in smoke';
      return status+' · '+parts;
    }
    const {tracks,component,seconds,limited,short,covering}=repairEstimate(crew,target,state.repairVersion,state.trafficVersion);
    if (covering) return 'Repairing under fire · Move within 6 m for full speed';
    const action=tracks ? 'Tracks' : component ? componentInfo(target).label+' · Service in' : limited ? 'Parts run out in' : 'Hull to 85% in';
    return unitLabel(target)+' · '+(short ? 'Need more parts' : action+' '+seconds+'s')+' · '+parts;
  }

  function renderInspector() {
    if (!state) {
      inspectorEl.innerHTML = `<p class="muted">Awaiting battle deployment...</p>`;
      return;
    }

    const selUnits = (state.units || []).filter(u => u.alive && selectedUnitIds.has(u.id) &&
      (u.faction === playerFaction || (playerFaction === 'orelia' ? u.spottedByOrelia : u.spottedBySeveria)));
    if (selUnits.length === 0) {
      const ownAlive = (state.units || []).filter((u) => u.alive !== false && !u.isConvoy && u.faction === playerFaction).length;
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
    if (primary.faction === playerFaction && selUnits.length === 1 && !canEnter(primary) && !primary.isVehicle) {
      inspectorEl.innerHTML = crewPanel(state,primary,plan.project(primary).order,targetingMode,
        mode === 'replay' || state.phase !== 'battle');
      return;
    }
    const building = garrisonSite(state,primary.breach?.buildingId || primary.garrisonBuildingId);
    const inHouse = building && primary.faction === playerFaction;
    const position = !primary.isVehicle && !inHouse && earthworkAt(primary.x,primary.z,state);
    const flagIndex = primary.faction===playerFaction && !primary.carrierId && primary.moraleState!=='Routed'
      ? state.vls.findIndex(v=>fieldObjective(state,v) && controlsObjective(state,v,primary)) : -1;
    const moraleName = primary.moraleState || 'Stable';
    const moraleColor = getMoraleTone(moraleName);
    const suppression = Math.round(clamp(primary.suppression ?? 0, 0, 100));
    const ammoPct = Math.round(
      clamp(
        primary.variant==='supply' ? (primary.faction===playerFaction ? primary.stock/STOCK*100 : 0) : primary.maxAmmo ? (primary.ammo / primary.maxAmmo) * 100 : (primary.ammo ?? 100),
        0,
        100
      )
    );
    const stamina = primary.staminaState || (primary.stamina > 60 ? 'Rested' : primary.stamina > 30 ? 'Winded' : 'Fatigued');
    const isVehicle = primary.isVehicle || primary.category === 'vehicle';

    let distance = 0;
    let previous = primary;
    for (const point of primary.waypoints) {
      distance += Math.hypot(point.x - previous.x, point.z - previous.z);
      previous = point;
    }
    const boarding = primary.faction === playerFaction && primary.boardTargetId &&
      state.units.find(u => u.id === primary.boardTargetId && u.faction === playerFaction);
    const movement = boarding ? `<div class="move-status"><span>${loadingStatus(primary,boarding)}</span><span>H · Cancel</span></div>`
      : primary.assaultTicks ? '<div class="move-status">Planting charge · H to cancel</div>' : distance > 1 || primary.speed > .1
      ? `<div class="move-status"><span>${(primary.speed * 3.6).toFixed(1)} km/h</span><span>${Math.round(distance)} m to go</span></div>` : '';

    const tools = squadTools(selUnits);
    const partner=primary.faction===playerFaction && primary.pairedId &&
      state.units.find(t=>t.id===primary.pairedId);
    const linked=state.coordinationVersion && primary.faction===playerFaction && !primary.isOfficer &&
      primary.inOfficerAura && !primary.carrierId;
    if (selUnits.length > 1 && primary.faction === playerFaction) {
      const armor = selUnits.filter(u=>u.isVehicle).length;
      const infantry = selUnits.filter(canEnter).length;
      const pinned = selUnits.filter(u=>['Pinned','Routed','Panicked'].includes(u.moraleState)).length;
      const moving = selUnits.filter(u=>u.waypoints.length).length;
      const low = selUnits.filter(lowAmmo).length;
      const guns = selUnits.length - infantry - armor;
      const filters = [guns,infantry,armor].filter(Boolean).length > 1;
      inspectorEl.innerHTML = `
        <div class="card-meta"><strong class="eyebrow">${selUnits.length} selected</strong>
          <span class="muted">${moving} moving</span></div>
        <div class="group-counts">${pinned ? '<strong>'+pinned+' pinned or broken</strong>' : 'None pinned'} · ${low} low ammo</div>
        ${filters ? `<div class="squad-tools">
          ${infantry ? `<button data-filter="infantry">Infantry · ${infantry}</button>` : ''}
          ${armor ? `<button data-filter="armor">Armor · ${armor}</button>` : ''}
          ${guns ? `<button data-filter="guns">Guns · ${guns}</button>` : ''}</div>` : ''}
        ${transportStrip(primary)}
        ${tools}
        <div class="group-callsigns">${selUnits.map(u=>`<button data-promote-unit="${u.id}" title="Select ${u.shortName}">${u.id.split('_').pop().padStart(2,'0')} ${unitLabel(u)}</button>`).join('')}</div>`;
      return;
    }

    const scout = scoutSniper(state, primary, playerFaction);
    const sniperStatus = scout && scoutAction(primary, sniperAimRequiredTicks(primary));
    const structure = inHouse && building.kind!=='fob' && !primary.breach ? buildingDamageStage(building) : null;
    let bodyDetail = '';
    if (isVehicle) {
      const part = primary.faction===playerFaction && componentInfo(primary);
      const repairCrew = primary.faction===playerFaction && state.units.find(t=>t.alive && t.faction===playerFaction && t.repairingId===primary.id);
      const escort=primary.faction===playerFaction && state.units.find(t=>t.alive && t.escortId===primary.id);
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
        ${escort && !repairCrew ? `<div class="crew-hint">${formatCallsign(escort)} · ${Math.round(Math.hypot(escort.x-primary.x,escort.z-primary.z))} m · ${escort.holdFire ? 'Smoke held' : 'Auto smoke '+escort.smokeCharges}</div>` : ''}
        ${part ? `<div class="crew-hint">${part.label} · ${part.effect}</div>` : ''}
        ${repairCrew ? `<div class="crew-hint">${engineerStatus(repairCrew)}</div>`
          : primary.immobilized && primary.faction===playerFaction ? `<div class="crew-hint">${primary.crewOut?'Crew out':'Tracks out'} · Bring engineers within 14 m${state.recoveryVersion?' or halt a '+(primary.modelKey==='tank'?'tank':'tank or IFV')+' 6–16 m away to tow':''}</div>` : ''}
      `;
    } else {
      // Even and odd indices are the two alternating rifle elements.
      const members = primary.soldiers || [];
      const medic = members[primary.medicIndex];
      const spec = MEDICS[medic?.medic];
      const treating = primary.medicTargetId && state.units.find(t=>t.id===primary.medicTargetId);
      const medicStatus = !spec ? '' : !medic.alive ? 'KIA' : medic.injured ? 'Wounded'
        : treating ? (treating===primary ? 'Treating' : formatCallsign(treating))+' · '+Math.ceil((treating.aid.totalTicks-treating.aid.ticks)/SIM_TICK_RATE)+'s'
        : 'Halt near wounded · '+spec.range+' m · '+spec.seconds+' s';
      const soldiers = members.length===12 ? members.filter(s=>!(s.index&1)).concat(members.filter(s=>s.index&1)) : members;
      const aliveCount = soldiers.filter((s) => s.alive).length;
      const wreck = !primary.carrierId && wreckAt(state,primary.x,primary.z,primary.faction);
      const grade = String(primary.coverQuality || 'open').toUpperCase();
      const coverLabel = isPostId(primary.garrisonBuildingId) ? 'FOB' : primary.garrisonBuildingId ? 'INDOORS' : position ? position.kind.toUpperCase() : wreck ? 'WRECK · '+grade : grade;
      bodyDetail = `
        <div class="card-meta">
          <span class="muted">SQUAD (${aliveCount}/${soldiers.length}) · COVER: ${coverLabel}</span>
          <span class="muted">${stamina}</span>
        </div>
        <div class="soldier-pip-row" aria-label="Individual soldier health">
          ${soldiers
            .map((s) => {
              const cls = !s.alive ? 'is-kia' : s.embarking ? 'is-boarding' : s.injured ? 'is-injured' : '';
              const ch = !s.alive ? '×' : primary.aid?.patient===s.index ? '+' : s.embarking ? '✓' : s.injured ? '!' : s.medic ? '✚' : s.role==='mg' ? 'M' : s.role==='at' ? 'A' : s.role==='leader' ? 'L' : '●';
              const role = scout && ({sniper:'Sniper', spotter:'Spotter', rifle:'Rifle'}[s.role]);
              const condition = !s.alive ? 'KIA' : s.embarking ? 'Boarding' : primary.aid?.patient===s.index ? 'Receiving first aid' :
                (s.medic && treating || primary.aid?.helper===s.index && !primary.aid.helperUnitId) ? 'Giving first aid' : s.dressed ? s.injured ? 'Dressed, still wounded' : 'Treated' :
                s.injured ? state.battlefieldVersion>=3 ? 'Wounded · Stop out of contact near a medic or fit squadmate' : state.battlefieldVersion>=2 ? 'Wounded · Halt out of contact for 8 s with a fit squadmate nearby' : 'Injured' : 'Healthy';
              return `<span class="soldier-pip ${cls}" title="${MEDICS[s.medic]?.label || role || s.role || 'Rifleman'}: ${condition}">${ch}</span>${role ? `<small>${role}</small>` : ''}`;
            })
            .join('')}
        </div>
        ${spec && primary.faction===playerFaction ? `<div class="crew-hint" title="Automatic first aid out of contact · Allow extra time to reach the casualty · Worst wounds first"><b style="color:var(--signal-good)">✚ ${spec.label}</b> · ${medicStatus}</div>` : ''}
      `;
    }

    inspectorEl.innerHTML = `
      <div class="card-meta">
        ${unitInsignia(primary)}
        <div>
          <strong style="font-size: var(--text-sm);">${primary.isOfficer ? 'Command team' : primary.name}</strong>
          <div class="muted" style="font-family: var(--font-mono); font-size: 0.68rem;">
            ${boarding ? 'BOARDING ' + formatCallsign(boarding) : primary.fireOrder?.relay && primary.faction===playerFaction ? assistedStatus(primary).toUpperCase() : (sniperStatus || weaponStatus(primary)).toUpperCase() || (primary.fireOrder ? primary.fireOrder.targetUnitId ? 'FOCUS FIRE' : 'SUPPRESSING'
              : primary.firingRevealTicks > 0 && !primary.holdFire ? 'ENGAGING' : orderName(primary.order).toUpperCase())}${primary.holdFire ? ' · AMBUSH (HOLD FIRE)' : ''}${primary.garrisonBuildingId ? ' · GARRISONED' : ''}${flagIndex>=0 ? ' · HOLDING '+objectiveLabel(flagIndex,state.campaign).toUpperCase() : primary.faction===playerFaction && !primary.isOfficer && primary.inOfficerAura ? ' · +'+RECOVERY_BONUS+'% RECOVERY' : ''}
          </div>
        </div>
        <span class="badge" style="border-color: ${moraleColor}; color: ${moraleColor};">${moraleName.toUpperCase()}</span>
      </div>

      ${transportStrip(primary)}
      ${linked ? `<div class="crew-hint" title="Automatic target recognition time reduced while in HQ range">HQ · −${RESPONSE_REDUCTION}% acquisition time</div>` : ''}
      ${partner ? `<div class="crew-hint">Partner · ${formatCallsign(partner)}${partner.alive ? '' : ' · Lost'}</div>` : ''}
      ${inHouse && state.phase !== 'deploy' && !primary.isOfficer ? '' : tools}
      ${primary.isOfficer && primary.faction===playerFaction ? `<div class="specialty" title="${commandBenefits(primary.commandRadius)}">${commandStatus(state,primary)}</div>
        ${primary.carrierId ? '' : `<div class="crew-hint">+${RECOVERY_BONUS}% recovery · Guides fire through smoke${state.coordinationVersion ? ' · Allies −'+RESPONSE_REDUCTION+'% acquisition time' : ''}</div>`}` : ''}
      ${inHouse ? `<div class="specialty">${building.name} · ${building.kind==='fob' ? 'FOB' : building.stories===1 ? '1 floor' : building.stories+' floors'} · ${buildingIntel(state,building,playerFaction).inside}/${GARRISON_CAPACITY} teams</div>
      ${structure===null ? '' : `<div class="cover-state" data-stage="${structure}"><strong>${DAMAGE_LABELS[structure]} · ${Math.max(1,Math.round(buildingCondition(building)*100))}%</strong><span>Cover ${Math.round(100*buildingProtection(building))}%</span></div>`}
      <div class="crew-hint">${structure===3 ? 'At risk of collapse · Move outside to leave' : state.phase === 'deploy' ? 'Right-drag to set priority · Place outside to leave' : primary.breach ? 'Clearing entrance · H to stop' : state.garrisonVersion >= 2 ? 'Watch all sides · Right-drag to set priority' : 'Right-drag to face · F to shift fire'}</div>`
        : primary.variant && !primary.isOfficer ? `<div class="specialty">${scout ? scoutDetail(state, primary) : primary.variant === 'engineer'
        ? engineerStatus(primary)
        : primary.variant === 'recon' ? `${primary.sightRange} m sight · Guides fire through smoke within ${RELAY_LINK_RANGE} m`
        : primary.variant === 'support' ? (primary.speed < .25 ? 'Braced · sustained fire' : 'Stop to brace the machine guns') : primary.role}</div>` : ''}
      ${movement}
      <div class="supply-strip">
        ${primary.isVehicle ? `<span>Hull <b>${Math.round(primary.hp * 100 / primary.maxHp)}%</b></span>` : ''}
        ${primary.maxRockets && primary.faction===playerFaction ? `<span>AT <b>${primary.rockets}/${primary.maxRockets}</b></span>` : ''}
        ${canEnter(primary) && primary.faction===playerFaction ? `<span title="X · Assault a vehicle">Charge <b>${primary.assaultCharges}</b></span>` : ''}
        ${primary.maxAtgmAmmo ? `<span>Missiles <b>${primary.atgmAmmo}/${primary.maxAtgmAmmo}</b></span>` : ''}
        ${carriesFrag(primary) && primary.faction===playerFaction ? `<span title="Automatic at close range against a spotted position when safe">Frag <b>${primary.grenades}</b></span>` : ''}
        ${primary.variant==='supply' ? `<span>Stores <b>${primary.faction===playerFaction ? primary.stock+'/'+STOCK : '—'}</b></span>` : `
        <span>Smoke <b>${primary.smokeCharges}</b></span>
        <span title="${primary.burstStore && primary.faction===playerFaction ? burstBreakdown(primary) : ''}">${primary.modelKey === 'tank' ? 'Shells' : 'Ammo'} <b>${primary.ammo}/${primary.maxAmmo}</b></span>`}
        ${primary.burstsShared && primary.faction===playerFaction ? `<span>Shared <b>${primary.burstsShared}</b></span>` : ''}
        ${primary.modelKey === 'tank' ? `<span>Coax <b>${primary.coaxAmmo}</b></span>` : ''}
        ${primary.roofAmmo != null && primary.faction === playerFaction ? `<span title="Commander’s machine gun · Automatically tracks exposed infantry independently of the cannon">Roof MG <b>${primary.roofAmmo}</b></span>` : ''}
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
          <div class="card-meta"><span class="muted">${primary.faction === playerFaction && lowAmmo(primary) ? 'O · CRATES' : primary.variant==='supply' ? 'STORES' : 'AMMO'}</span><span>${ammoPct}%</span></div>
          <div class="morale-meter-bar" style="block-size: 0.45rem;">
            <div class="morale-meter-fill" style="inline-size: ${ammoPct}%; background: ${ammoPct < 25 ? 'var(--signal-danger)' : 'var(--accent)'};"></div>
          </div>
        </div>
      </div>

    `;
  }

  function updateCommandBarState() {
    if (!state) return;
    const charges = getSupportCharges(state, playerFaction);
    const orders=supportOrders();
    if (renderer) renderer.supportOrders=orders;
    for (const order of orders) {
      if (order.cmd !== 'CALL_OFFMAP') continue;
      charges[order.strikeKind]--;
      charges[order.strikeKind + 'Cooldown'] = Infinity;
    }
    const ownUnits = getSelectedOwnUnits();
    const mortarOnly = ownUnits.length && ownUnits.every(u=>u.crewWeapon==='mortar');
    const gunOnly = ownUnits.length && ownUnits.every(u=>u.crewWeapon==='gun');
    const anyHoldFire = ownUnits.some(u => plan.project(u).hold);

    function callStatus(kind) {
      const delay=charges[kind+'Cooldown'], count=charges[kind];
      const label=delay===Infinity ? paused ? 'Planned' : 'Requested'
        : count<=0 ? 'No calls' : delay>0 ? 'Wait '+Math.ceil(delay)+' s'
        : count+(count===1?' call':' calls');
      return {label,ready:count>0 && !delay};
    }
    cmdBarEl.querySelectorAll('.cmd-btn').forEach((btn) => {
      const cmd = btn.dataset.cmd;
      // Support readiness is independent of the selected squads.
      if (isMortarCall(cmd) || cmd.startsWith('OFFMAP_')) return;
      let isActiveBtn = false;
      let disabled = false;

      if (cmd === 'FIRE' || cmd === 'ATTACK_MOVE' || cmd === 'FAST_MOVE') {
        isActiveBtn = targetingMode === cmd;
        disabled = ownUnits.length === 0;
        if (cmd === 'FIRE') {
          btn.lastElementChild.textContent = mortarOnly ? 'Fire HE' : 'Fire';
          btn.title = mortarOnly ? 'Aim a two-round HE salvo [F]' :
            gunOnly ? 'Direct fire [F] · Click terrain for a two-round salvo' :
            'Fire from here [F] · Click an enemy to focus or terrain to suppress for ' + AREA_FIRE_SECONDS + ' seconds' +
            (ownUnits.some(canRequestSpotter) ? `. Through smoke, click spotted infantry with a command team or recon car within ${RELAY_LINK_RANGE} m. Suppression only.` : '');
          disabled = !ownUnits.some(u => !u.abandoned && (u.ammo > 0 || u.coaxAmmo || u.atgmAmmo || u.rockets || u.breachCharges));
        }
      } else if (cmd === 'TRANSPORT') {
        const choice = transportChoice(ownUnits);
        btn.hidden = !choice;
        disabled = !choice || !!choice.problem || transportQueued(choice);
        btn.classList.toggle('is-loaded', !!choice?.loaded);
        btn.classList.toggle('is-boardable', choice?.cmd === 'BOARD');
        btn.querySelector('#cmd-label-transport').textContent = choice?.shortLabel || 'Board';
        btn.title = choice ? transportTitle(choice) : '';
      } else if (cmd === 'ASSAULT') {
        isActiveBtn = targetingMode === 'ASSAULT';
        disabled = ownUnits.length === 0;
      } else if (cmd === 'HOLD_FIRE') {
        isActiveBtn = anyHoldFire;
        disabled = ownUnits.length === 0;
      } else if (cmd === 'POP_SMOKE') {
        isActiveBtn = targetingMode === 'SMOKE_FIRE';
        disabled = mortarOnly ? !ownUnits.some(u=>u.crewSmoke>0 && !u.abandoned) : !ownUnits.some(u => plan.project(u).smoke);
        btn.title = mortarOnly ? 'Aim one smoke round per mortar [G]' : 'Pop unit smoke [G]';
        btn.lastElementChild.textContent = mortarOnly ? 'Lay smoke' : 'Smoke';
      } else if (cmd === 'FALLBACK' || cmd === 'STOP') {
        disabled = ownUnits.length === 0;
      } else if (cmd === 'ALERT') {
        disabled = !lastIncident;
      } else if (cmd === 'FOLLOW') {
        disabled = !ownUnits.length;
        isActiveBtn = Boolean(renderer?.followId);
      } else if (cmd === 'CUTAWAY') {
        isActiveBtn = cutawayAll;
      } else if (cmd === 'STYLE') {
        isActiveBtn = renderStyle === 'cc2';
      }

      btn.classList.toggle('is-active', isActiveBtn);
      const viewControl = ['CUTAWAY', 'FOLLOW', 'ALERT'].includes(cmd);
      const deployOrder = state.phase === 'deploy' && ['HOLD_FIRE', 'TRANSPORT'].includes(cmd);
      btn.disabled = disabled || (!viewControl && (mode === 'replay' || (state.phase !== 'battle' && !deployOrder)));
    });
    const disabled=state.phase!=='battle' || state.done || mode==='replay';
    updateSupportCommands({air:state.battlefieldVersion>=3,he:callStatus('he'),smoke:callStatus('smoke'),
      mortarHE:mortarSupport(state,playerFaction,orders,'MORTAR_HE'),
      mortarSmoke:mortarSupport(state,playerFaction,orders,'MORTAR_SMOKE'),
      active:targetingMode,disabled});
  }

  function executeCommandAction(cmd) {
    audio.unlock?.();
    if (cmd === 'ALERT') return focusIncident(lastIncident);
    if (cmd === 'FOLLOW') {
      const unit = getSelectedOwnUnits().find(u => u.id === primarySelectedId);
      if (!renderer) return;
      if (renderer.followId && state.units.some(u=>u.id===renderer.followId && u.isConvoy)) {
        renderer.followId = null;
      } else if (unit) renderer.followId = renderer.followId === unit.id ? null : unit.id;
      updateCommandBarState();
      return;
    }
    if (cmd === 'CUTAWAY') {
      cutawayAll = !cutawayAll;
      renderer?.setCutawayAll?.(cutawayAll);
      pushRadio(cutawayAll ? 'Roofs hidden · Numbers show floors' : 'Auto roofs · Hover or occupy to see inside');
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

    updateCommandBarState();
    if (cmdBarEl.querySelector(`[data-cmd="${cmd}"]`)?.disabled && cmd!=='TRANSPORT') return;
    const ownUnits = getSelectedOwnUnits();
    if (cmd==='DEPLOY_SPLIT' || cmd==='DEPLOY_REJOIN') {
      if (mode!=='ai' || ownUnits.length!==1) return;
      const u=ownUnits[0], action=fireteamAction(state,u);
      if (!action || action.cmd!==cmd || action.reason || pendingLocalCmds.some(c=>c.cmd===cmd)) return;
      enqueueCommand({cmd,faction:playerFaction,unitId:u.id,leadId:u.file==='B' ? u.pairedId : u.id});
      return;
    }
    if (cmd==='RIDE') {
      if (targetingMode==='RIDE') return setTargetingMode(null);
      const pair=transportChoice(ownUnits);
      if (!pair || pair.problem) return pushRadio(pair?.reasonText || orderProblems.BOARD_RANGE,'info');
      selectPlatoon(pair.loaded ? [pair.vehicle.id] : [pair.vehicle.id,...pair.teams.map(t=>t.id)]);
      setTargetingMode('RIDE');
      return;
    }
    if (cmd === 'TRANSPORT') {
      const option = transportChoice(ownUnits);
      if (!option) return pushRadio('Select a carrier or infantry to board.');
      if (option.problem) return pushRadio(option.reasonText,'info');
      if (transportQueued(option)) return pushRadio('Transport order already planned.');
      if (targetingMode) setTargetingMode(null);
      const { vehicle } = option;
      if (option.cmd === 'BOARD') tryBoardTransport(option.teams, vehicle);
      else {
        enqueueCommand({ cmd:'DISEMBARK', faction:playerFaction,vehicleId:vehicle.id,
          unitIds:[vehicle.id,...passengerTeams(state,vehicle).map(t=>t.id)] });
        audio.playRadioClick('order');
      }
      updateCommandBarState();
      renderInspector();
      return;
    }
    if (cmd === 'SNEAK' && state.phase === 'deploy') {
      const infantry = ownUnits.filter(canEnter);
      if (!infantry.length) return pushRadio('Select a foot squad for this order.');
      enqueueCommand({ cmd: 'ORDER_UNITS', faction: playerFaction, unitIds: infantry.map(u => u.id), orderType: 'SNEAK' });
      audio.playRadioClick('order');
      pushRadio(infantry.some(u => !u.deployProne) ? 'Infantry going prone.' : 'Infantry standing up.');
      return;
    }
    if (cmd === 'IDLE_UNIT' && state.phase === 'battle') {
      const idle = idleUnits(state,playerFaction,pendingLocalCmds);
      if (!idle.length) return pushRadio('No idle units away from objectives.');
      const index = idle.findIndex(u=>u.id===primarySelectedId);
      selectPlatoon([idle[(index+1)%idle.length].id]);
      frameSelection();
      return;
    }
    if ((cmd === 'SEEK_COVER' || cmd === 'SNEAK') && state.phase === 'battle') {
      if (!ownUnits.some(canEnter)) return pushRadio('Select a foot squad for this order.');
      setTargetingMode(targetingMode === cmd ? null : cmd);
      renderInspector();
      return;
    }
    if (cmd === 'RALLY' && state.phase === 'battle') {
      const officer = selectedOfficer(ownUnits);
      if (!officer) return pushRadio('Select a command squad to rally nearby infantry.');
      const info = rallyInfo(state,officer);
      if (pendingLocalCmds.some(c=>c.cmd==='RALLY')) return pushRadio('Rally already planned.');
      if (info.reason) return pushRadio(orderProblems[info.reason], 'info', officer);
      setTargetingMode(null);
      enqueueCommand({cmd:'RALLY',faction:playerFaction,unitIds:[officer.id]});
      audio.playRadioClick('order');
      renderInspector();
      return;
    }
    if (cmd === 'POP_SMOKE' && ownUnits.length && ownUnits.every(u=>u.crewWeapon==='mortar')) {
      setTargetingMode(targetingMode === 'SMOKE_FIRE' ? null : 'SMOKE_FIRE');
      renderInspector();
      return;
    }
    if (targetingMode && ['STOP','FALLBACK','HOLD_FIRE','POP_SMOKE'].includes(cmd)) setTargetingMode(null);
    if (cmd === 'STOP') {
      enqueueCommand({ cmd: 'ORDER_UNITS', faction: playerFaction, unitIds: ownUnits.map(u => u.id), orderType: 'STOP' });
      audio.playRadioClick('order');
      const loading = ownUnits.some(u=>u.boardTargetId || (u.seats && state.units.some(t=>t.boardTargetId===u.id)));
      pushRadio(loading ? 'Boarding cancelled · Units halted' : 'Halt. Route cleared.');
      return;
    }
    if (cmd === 'HOLD_FIRE') {
      if (!ownUnits.length) return;
      const nextHold = !ownUnits.some(u => plan.project(u).hold);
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
        unitIds: ownUnits.filter(u => plan.project(u).smoke).map(u => u.id)
      });
      audio.playRadioClick?.('order');
      pushRadio('Popping tactical smoke screen!', 'info');
      return;
    }
    if (cmd === 'FALLBACK') {
      if (!ownUnits.length) return;
      enqueueCommand({
        cmd: 'ORDER_UNITS',
        faction: playerFaction,
        unitIds: ownUnits.map((u) => u.id),
        orderType: 'FALLBACK'
      });
      audio.playRadioClick?.('order');
      pushRadio('Issuing tactical fallback / reverse!', 'info');
      return;
    }

    // Targeting modes
    if (isMortarCall(cmd) || cmd === 'FIRE' || cmd === 'FAST_MOVE' || cmd === 'ATTACK_MOVE' || cmd === 'ASSAULT' || cmd.startsWith('OFFMAP_')) {
      setTargetingMode(targetingMode === cmd ? null : cmd);
    }
  }

  cmdBarEl.querySelectorAll('.cmd-btn').forEach((btn) => {
    btn.addEventListener('click', () => executeCommandAction(btn.dataset.cmd), uiSignal);
  });

  // The map is a second order surface. Space retains explicit control over time.
  const mapPanel = minimapCanvas.parentElement;
  const mapToggle = mapPanel.querySelector('#map-toggle');
  let mapOpen = false, mapPointer = null, mapContacts = [];
  const desk = rootEl.querySelector('#orders-desk');
  const openingToggle = rootEl.querySelector('#opening-toggle');
  const applyOrders = desk.querySelector('#orders-apply');
  const mapHelp = mapPanel.querySelector('.map-help');
  function openingChoices() {
    const defending = isLaurelGate && (state.campaign?.chapter === 4 || playerFaction === 'severia');
    return defending ? gateDefensePlans : openings;
  }
  function availableReserves(kind) {
    if (mode !== 'ai' || state.phase !== 'battle' || state.tick > 90 * SIM_TICK_RATE) return [];
    if (!openingChoices().some(p => p.id === kind)) kind = openingChoices()[0].id;
    return openingOrders(state, playerFaction, kind, pendingLocalCmds, committed);
  }
  function closeProposal() {
    proposal = null;
    desk.hidden = true;
    openingToggle.setAttribute('aria-expanded','false');
    mapPanel.classList.remove('planning');
    mapHelp.textContent = 'Right-click a flag to hold it from cover · Shift queues · O closes map';
  }
  function previewOpening(kind) {
    const orders = availableReserves(kind);
    if (!orders.length) {
      closeProposal();
      pushRadio(state.tick > 90 * SIM_TICK_RATE ? 'Opening plans are available for the first 90 seconds.' : 'No unassigned units in reserve.');
      return;
    }
    cancelUnconfirmedTick();
    paused = true;
    setTargetingMode(null);
    setMapOpen(true);
    proposal = orders;
    desk.hidden = false;
    openingToggle.setAttribute('aria-expanded','true');
    mapPanel.classList.add('planning');
    mapHelp.textContent = 'Preview · Blue paths show proposed orders. Esc cancels. The battle stays paused.';
    for (const btn of desk.querySelectorAll('[data-opening]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.opening === kind));
    }
    desk.querySelector('#order-summary').textContent = openingChoices().find(o=>o.id === kind).detail;
    const count = new Set(orders.flatMap(c => c.unitIds)).size;
    applyOrders.textContent = 'Order ' + count + (count === 1 ? ' unit' : ' units');
    updateTopHud();
    renderMinimap();
  }
  function toggleOpening() {
    if (proposal) setMapOpen(false);
    else if (mode === 'ai' && state.phase === 'battle') {
      const options = openingChoices();
      const match = deploymentPlans(playerFaction,state.campaign?.chapter).find(p=>p.id===activeDeployPreset);
      const opening = options.find(o=>o.id===match?.openingId) || options[0];
      previewOpening(state.campaign?.chapter === 2 && state.campaign.fuel === 1 ? 'ford' : opening.id);
    }
  }
  openingToggle.onclick = toggleOpening;
  for (const btn of desk.querySelectorAll('[data-opening]')) btn.onclick = () => previewOpening(btn.dataset.opening);
  applyOrders.onclick = () => {
    if (!proposal) return;
    const orders = proposal;
    setMapOpen(false);
    orders.forEach((cmd, i) => enqueueCommand(cmd, i > 0));
    if (guide && guideStarted && !isOrchard) endGuide();
    pushRadio('Opening orders confirmed.', 'good');
    audio.playRadioClick?.('order');
    updateAllHud();
  };
  function mapOrderHelp() {
    if (!mapOpen || proposal) return;
    if (viewer) {
      mapHelp.textContent = 'Replay · Click a unit to inspect · O closes map';
      return;
    }
    if (isMortarCall(targetingMode)) {
      mapHelp.textContent=(targetingMode==='MORTAR_HE'?'Mortar HE':'Mortar smoke')+' · Click ground to call one crew · Esc cancels';
      return;
    }
    if (targetingMode?.startsWith('OFFMAP_')) {
      mapHelp.textContent = targetingBannerEl.textContent;
      return;
    }
    const indirect = (targetingMode==='SMOKE_FIRE'||targetingMode==='FIRE') &&
      getSelectedOwnUnits().some(u=>u.crewWeapon==='mortar');
    const supply = !targetingMode && getSelectedOwnUnits().some(u => lowAmmo(u) || u.reserveUsed || (u.crewWeapon==='mortar' && !u.crewSmoke));
    mapHelp.textContent = supply ? 'Right-click a green crate to reload within 16 m · O closes map' : indirect
      ? 'Aim between the range arcs · ' + (targetingMode==='SMOKE_FIRE' ? 'One smoke round' : 'Dashed ring includes scatter') + ' · O closes map'
      : targetingMode ? 'Click to order · Esc cancels · O closes map'
      : 'Click a unit to select · Right-click to move · Shift queues · O closes map';
  }
  function setMapOpen(open) {
    if (!open && proposal) closeProposal();
    if (mapOpen === open) return;
    clearStrafeDrag();
    mapOpen = open;
    mapSupportAim = null;
    mapPointer = null;
    updateCommandBarState();
    minimapDragging = false;
    mapContacts = [];
    mapPanel.classList.toggle('expanded', open);
    mapToggle.textContent = open ? 'Close [O]' : 'Expand [O]';
    mapToggle.setAttribute('aria-expanded', String(open));
    mapPanel.querySelector('.map-help').hidden = !open;
    mapOrderHelp();
    minimapCanvas.width = open ? 960 : 260;
    minimapCanvas.height = open ? 640 : 174;
    hudRects.invalidate();
    renderer?.cancelGesture();
    resetFieldPreviews();
    renderMinimap();
  }
  mapToggle.onclick = () => setMapOpen(!mapOpen);
  minimapCanvas.addEventListener('pointermove', e => {
    if (!mapOpen) return;
    const [x,z] = readMapPoint(e);
    mapPointer = {x,z,shiftKey:e.shiftKey};
    minimapCoordsEl.textContent = Math.round(x)+', '+Math.round(z);
  }, uiSignal);
  minimapCanvas.addEventListener('pointerleave', () => { mapPointer = null; }, uiSignal);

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

  const lgMinimapCache = new WeakMap();
  function drawLaurelGateMinimapTerrain(ctx, st, faction) {
    const { width, height } = ctx.canvas;
    const key = [width, height, st.phase, faction, st.campaign?.chapter, ...(st.buildings || []).map(b => b.state?.[0] || 'i')].join('|');
    const cached = lgMinimapCache.get(ctx);
    if (cached?.key === key) {
      if (cached.canvas) ctx.drawImage(cached.canvas, 0, 0, width, height);
      else ctx.putImageData(cached.image, 0, 0);
      return;
    }
    const { minX, minZ, width: mw, depth: mh } = MAP_BOUNDS;
    const off = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : null;
    const dst = off?.getContext('2d') || ctx;
    const sx = x => ((x - minX) / mw) * width;
    const sy = z => ((z - minZ) / mh) * height;
    const pxM = width / mw;

    dst.save();
    // Base Appalachian dawn valley floor
    dst.fillStyle = '#252f29';
    dst.fillRect(0, 0, width, height);

    // Elevation relief & Ocoee Granite cliff escarpments (sampled at 8 m grid)
    const step = 8;
    const cellW = Math.ceil(step * pxM) + 0.6;
    const cellH = Math.ceil(step * (height / mh)) + 0.6;
    for (let wz = minZ; wz < minZ + mh; wz += step) {
      for (let wx = minX; wx < minX + mw; wx += step) {
        const slope = getSlopeAt(wx + 4, wz + 4);
        const elev = getElevationAt(wx + 4, wz + 4);
        if (slope > 0.45) {
          dst.fillStyle = slope > 0.72 ? '#59656f' : '#4a555e';
          dst.fillRect(sx(wx), sy(wz), cellW, cellH);
        } else if (elev > 14) {
          dst.fillStyle = '#334039';
          dst.fillRect(sx(wx), sy(wz), cellW, cellH);
        } else if (elev > 8.5) {
          dst.fillStyle = '#2c3730';
          dst.fillRect(sx(wx), sy(wz), cellW, cellH);
        }
      }
    }

    // Appalachian hemlock & autumn maple groves
    for (const f of st.forests || INITIAL_FORESTS) {
      dst.fillStyle = f.foliage === 'maple' ? 'rgba(138, 86, 44, 0.46)' : 'rgba(30, 58, 40, 0.56)';
      dst.beginPath();
      dst.arc(sx(f.x), sy(f.z), Math.max(2, f.radius * pxM), 0, Math.PI * 2);
      dst.fill();
    }

    // Downhill West Prong River polyline
    const poly = RIVER_POLYLINE || [];
    if (poly.length >= 2) {
      dst.lineCap = 'round';
      dst.lineJoin = 'round';
      dst.strokeStyle = '#274a5a';
      dst.lineWidth = Math.max(3.5, 19 * pxM);
      dst.beginPath();
      poly.forEach((p, idx) => idx ? dst.lineTo(sx(p.x), sy(p.z)) : dst.moveTo(sx(p.x), sy(p.z)));
      dst.stroke();
      dst.strokeStyle = '#6da0b2';
      dst.lineWidth = Math.max(1, 3.2 * pxM);
      dst.setLineDash([Math.max(4, 14 * pxM), Math.max(3, 10 * pxM)]);
      dst.stroke();
      dst.setLineDash([]);
    }

    // Carry the actual graded switchbacks through to the command map.
    dst.strokeStyle = '#c3ac7e';
    for (const r of RIDGE_TRAILS) {
      const service = r.kind === 'mud_road';
      dst.lineWidth = Math.max(service ? 2 : 1.2, (service ? r.halfWidth * 2 : 3) * pxM);
      dst.setLineDash(service ? [] : [Math.max(2, 7 * pxM), Math.max(2, 6 * pxM)]);
      dst.beginPath();
      dst.moveTo(sx(r.x1), sy(r.z1));
      dst.lineTo(sx(r.x2), sy(r.z2));
      dst.stroke();
    }
    dst.setLineDash([]);

    // Wheeled roads + US-441/Bypass centerlines
    dst.lineCap = 'round';
    for (const r of ROAD_SEGMENTS) {
      dst.strokeStyle = r.kind === 'cobblestone' ? '#6b6a60' : '#4a5056';
      dst.lineWidth = Math.max(1.8, r.halfWidth * 2 * pxM);
      dst.beginPath();
      dst.moveTo(sx(r.x1), sy(r.z1));
      dst.lineTo(sx(r.x2), sy(r.z2));
      dst.stroke();
      if (r.kind === 'asphalt') {
        dst.strokeStyle = 'rgba(210, 174, 88, 0.55)';
        dst.lineWidth = Math.max(0.7, 1.3 * pxM);
        dst.beginPath();
        dst.moveTo(sx(r.x1), sy(r.z1));
        dst.lineTo(sx(r.x2), sy(r.z2));
        dst.stroke();
      }
    }

    // All 5 Crossings (stone bridges C1-C3, steel footbridge C4, boulder ford C5)
    for (const c of CROSSINGS) {
      dst.save();
      dst.translate(sx(c.x), sy(c.z));
      dst.rotate(c.yaw || 0);
      const cw = Math.max(4, c.length * pxM);
      const ch = Math.max(2.2, c.width * (height / mh));
      dst.fillStyle = c.kind === 'bridge' ? '#9e9684' : c.footOnly ? '#798c99' : '#718983';
      dst.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
      dst.strokeStyle = c.kind === 'bridge' ? '#dfd5bc' : '#b7c7cc';
      dst.lineWidth = Math.max(0.8, 1.4 * pxM);
      dst.strokeRect(-cw * 0.5, -ch * 0.5, cw, ch);
      dst.restore();
    }

    // Zig-zag trenches
    for (const w of EARTHWORKS) {
      if (w.kind !== 'trench') continue;
      dst.save();

      dst.strokeStyle = '#c8a76e';
      dst.lineWidth = Math.max(1.2, 2.6 * pxM);
      dst.beginPath();
      const steps=Math.ceil(w.rx*2);
      for (let i=0;i<=steps;i++) {
        const offset=w.rx*(2*i/steps-1);
        const p=earthworkPoint(w,offset,traverse(w,offset));
        if (i) dst.lineTo(sx(p.x),sy(p.z));
        else dst.moveTo(sx(p.x),sy(p.z));
      }
      dst.stroke();
      dst.restore();
    }

    // Buildings (distinguishing pillbox bunkers, gateway arch, visitor lodge & town chalets)
    for (const b of st.buildings || INITIAL_BUILDINGS) {
      dst.save();
      dst.translate(sx(b.x), sy(b.z));
      dst.rotate(b.rotY || 0);
      const bw = Math.max(2.4, b.width * pxM);
      const bh = Math.max(2.0, b.depth * (height / mh));
      if (b.state === 'rubbled') {
        dst.fillStyle = '#534942';
      } else if (b.kind === 'bunker') {
        dst.fillStyle = '#c8bca6';
      } else if (b.kind === 'lodge') {
        dst.fillStyle = '#d99848';
      } else if (b.kind === 'gateway') {
        dst.fillStyle = '#c4a872';
      } else {
        dst.fillStyle = b.kind === 'apartment' ? '#9c927d' : '#7f6250';
      }
      dst.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
      if (b.kind === 'bunker' && b.state !== 'rubbled') {
        dst.strokeStyle = '#1b1d1f';
        dst.lineWidth = Math.max(0.9, 1.2 * pxM);
        dst.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
      }
      dst.restore();
    }

    // Setup zone overlay during deploy phase (West Orelia / East Severia)
    if (st.phase === 'deploy') {
      const zone = setupZoneFor(faction,st.campaign);
      if (zone) {
        const tint = faction === 'orelia' ? '#ffd568' : '#ff7966';
        const zx = sx(zone.minX), zy = sy(zone.minZ);
        const zw = sx(zone.maxX) - zx, zh = sy(zone.maxZ) - zy;
        const frontX = faction === 'orelia' && st.campaign?.chapter !== 4 ? zx + zw : zx;
        dst.fillStyle = tint + '24';
        dst.fillRect(zx, zy, zw, zh);
        dst.setLineDash([6, 4]);
        dst.lineWidth = 1.6;
        dst.strokeStyle = tint + 'cc';
        dst.strokeRect(zx + 0.5, zy + 0.5, zw - 1, zh - 1);
        dst.setLineDash([]);
        dst.lineWidth = 3;
        dst.strokeStyle = tint;
        dst.beginPath();
        dst.moveTo(frontX, zy);
        dst.lineTo(frontX, zy + zh);
        dst.stroke();
      }
    }
    dst.restore();

    if (off) {
      ctx.drawImage(off, 0, 0, width, height);
      lgMinimapCache.set(ctx, { key, canvas: off });
    } else {
      lgMinimapCache.set(ctx, { key, image: ctx.getImageData(0, 0, width, height) });
    }
  }

  function renderMinimap() {
    const ctx = minimapCtx;
    const w = minimapCanvas.width;

    if (!state) return;
    if (isLaurelGate) drawLaurelGateMinimapTerrain(ctx, state, playerFaction);
    else drawOrderTerrain(ctx, state, playerFaction);

    // Smoke clouds
    ctx.fillStyle = 'rgba(215, 220, 225, 0.45)';
    for (const sm of state.smokes || []) {
      const [mx, my] = worldToMini(sm.x, sm.z);
      const r = Math.max(4, ((sm.radius || 22) / MAP_BOUNDS.width) * w);
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Victory locations
    const route = crossingSites(state.campaign);
    for (const vl of getVls(state)) {
      if (route && !route.includes(vl.id)) continue;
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
      if (u.alive === false || u.carrierId) continue;
      const isFriendly = u.faction === playerFaction;
      const isSpotted =
        playerFaction === 'orelia' ? u.spottedByOrelia !== false : u.spottedBySeveria !== false;
      if (!isFriendly && !isSpotted) continue;

      const [mx, my] = worldToMini(u.x, u.z);
      ctx.fillStyle = u.faction === 'orelia' ? '#f4c434' : '#e44848';
      if (u.isConvoy) {
        ctx.fillStyle = '#94f4d1';
        ctx.beginPath();
        ctx.moveTo(mx,my-5); ctx.lineTo(mx+5,my); ctx.lineTo(mx,my+5); ctx.lineTo(mx-5,my);
        ctx.closePath(); ctx.fill();
      } else if (u.isVehicle || u.category === 'vehicle') {
        ctx.fillRect(mx - 3.2, my - 3.2, 6.4, 6.4);
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (mapOpen && u.faction !== playerFaction) {
        ctx.beginPath();
        ctx.moveTo(mx, my-9);
        ctx.lineTo(mx+9, my);
        ctx.lineTo(mx, my+9);
        ctx.lineTo(mx-9, my);
        ctx.closePath();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const locating = renderer?.rosterHoverId === u.id;
      if (locating || selectedUnitIds.has(u.id)) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mx, my, locating ? 10 : 5.2, 0, Math.PI * 2);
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

    const footprint = renderer?.viewFootprint();
    if (footprint?.length===4) {
      ctx.beginPath();
      for (const point of footprint) ctx.lineTo(...worldToMini(point.x, point.z));
      ctx.closePath();
      ctx.strokeStyle = mapOpen ? '#fff8e6a0' : '#fff8e6';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(...worldToMini(footprint[0].x, footprint[0].z));
      ctx.lineTo(...worldToMini(footprint[1].x, footprint[1].z));
      ctx.stroke();
    }

    const displayWidth = mapOpen ? hudRects.getRect(minimapCanvas)?.width || w : w;
    if (mapOpen) mapContacts = drawOperations(ctx,state,{
      side:playerFaction, selected:selectedUnitIds, pending:pendingLocalCmds, proposal,
      supportOrders:supportOrders(),onSupportAim:aim=>{mapSupportAim=aim;},
      suggestion:renderer?.screenSuggestion, pointer:strafeDrag?.fromMap ? strafeDrag.anchor : mapPointer, airAxis, targeting:targetingMode, width:w, displayWidth, tickRate:SIM_TICK_RATE
    },worldToMini);
    else if (strafeDrag?.fromMap) {
      const {x,z}=strafeDrag.anchor;
      const plan=airPlan(playerFaction,x,z,true,airAxis);
      markRun(ctx,plan,(wx,wz)=>{const [x,y]=worldToMini(wx,wz);return {x,y};});
    }
    drawPassengerBadges(ctx, displayWidth);
  }

  function drawPassengerBadges(ctx, displayWidth) {
    const taken = mapOpen ? [...mapContacts] : [];
    ctx.save();
    const scale = mapOpen ? clamp(960 / displayWidth, 1, 1.65) : 1;
    const size = mapOpen ? Math.round(12 * scale) : 9;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    for (const u of state.units) {
      if (!u.alive || u.faction !== playerFaction || !u.passengerId || !u.seats) continue;
      const { occupied } = inspectTransport(state, null, u);
      const label = `${occupied}/${u.seats}`;
      const [mx, my] = worldToMini(u.x, u.z);
      const marker = mapContacts.find(c => c.unitId === u.id) || { x: mx, y: my, hw: 4, hh: 4 };
      if (!mapOpen) taken.push(marker);
      const hw = Math.ceil(ctx.measureText(label).width / 2) + (mapOpen ? 5 : 3);
      const hh = Math.ceil(size / 2) + (mapOpen ? 3 : 1);
      const dx = marker.hw + hw + 2;
      const dy = marker.hh + hh + 2;
      let x, y;
      for (const [ox, oy] of [[dx, 0], [-dx, 0], [0, -dy], [0, dy], [dx, -dy], [-dx, dy]]) {
        x = clamp(marker.x + ox, hw + 1, ctx.canvas.width - hw - 1);
        y = clamp(marker.y + oy, hh + 1, ctx.canvas.height - hh - 1);
        if (!taken.some(c => Math.abs(c.x - x) < hw + c.hw && Math.abs(c.y - y) < hh + c.hh)) break;
      }
      taken.push({ x, y, hw, hh });
      ctx.beginPath();
      ctx.roundRect(x - hw, y - hh, hw * 2, hh * 2, hh);
      ctx.fillStyle = '#10392e';
      ctx.fill();
      ctx.strokeStyle = '#70efbc';
      ctx.stroke();
      ctx.fillStyle = '#f6fff9';
      ctx.fillText(label, x, y);
    }
    ctx.restore();
  }

  let minimapDragging = false;
  function readMapPoint(e) {
    const rect = minimapCanvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * minimapCanvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * minimapCanvas.height;
    if (isMortarCall(targetingMode) || targetingMode==='OFFMAP_STRAFE') return miniToWorld(mx,my);
    const unit = mapOpen && mapContacts.find(c => c.unitId && Math.abs(mx-c.x) <= c.hw && Math.abs(my-c.y) <= c.hh);
    const cache = !unit && mapOpen && mapContacts.find(c=>c.crate && Math.abs(mx-c.x)<=c.hw && Math.abs(my-c.y)<=c.hh);
    if (cache) return [cache.crate.x,cache.crate.z];
    const label = !unit && mapOpen && mapContacts.find(c => c.vl && Math.abs(mx-c.x) <= c.hw && Math.abs(my-c.y) <= c.hh);
    return label ? [label.vl.x, label.vl.z] : miniToWorld(mx,my);
  }
  function buildingAt(x,z) {
    return garrisonSites(state).find(b=>b.garrisonable && b.state !== 'rubbled' && isInsideBuilding(b,x,z));
  }
  function panFromMinimapEvent(e) {
    const [wx, wz] = readMapPoint(e);
    if (targetingMode) {
      minimapDragging = false;
      const aimed = targetingMode === 'FIRE' || targetingMode === 'ATTACK_MOVE' || targetingMode === 'ASSAULT';
      const target = aimed && (mapOpen || targetingMode === 'FIRE') && mapFireTarget(state, playerFaction, wx, wz);
      const house = targetingMode==='ASSAULT' && mapOpen && buildingAt(wx,wz);
      renderer?.callbacks.onWorldClick({fromMap:true,x:house ? wx : target?.x ?? wx, z:house ? wz : target?.z ?? wz,
        targetUnitId:target?.id, buildingId:house?.id, shiftKey:e.shiftKey});
      return;
    }
    minimapCoordsEl.textContent = `${Math.round(wx)}, ${Math.round(wz)}`;
    renderer?.focusWorldPos?.(wx, wz);
  }

  // Both surfaces pin a point on press. No call is spent until release.
  function startStrafe(e,hit) {
    if (e.isPrimary===false || strafeDrag) return;
    const fromMap=e.currentTarget===minimapCanvas;
    const {x,z}=airPlan(playerFaction,hit.x,hit.z,true,airAxis);
    strafeDrag={fromMap,anchor:{x,z},origin:hit,startX:e.clientX,startY:e.clientY,
      pointerId:e.pointerId,surface:e.currentTarget,initial:airAxis};
    if (!fromMap) renderer.strafeAnchor=strafeDrag.anchor;
    if (Number.isInteger(e.pointerId)) e.currentTarget.setPointerCapture?.(e.pointerId);
    renderer._redraw=true;
  }
  function clearStrafeDrag() {
    if (!strafeDrag) return;
    const {surface,pointerId,initial}=strafeDrag;
    strafeDrag=null;
    if (surface.hasPointerCapture?.(pointerId)) surface.releasePointerCapture(pointerId);
    airAxis=initial;
    if (renderer) {
      renderer.strafeAnchor=null;
      renderer.airAxis=airAxis;
      renderer._redraw=true;
    }
  }
  function aimStrafe(e) {
    const drag=strafeDrag;
    if (!drag || e.pointerId!==drag.pointerId) return;
    if (Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<7) airAxis=drag.initial;
    else {
      const [x,z]=drag.fromMap ? readMapPoint(e) : [];
      const target=drag.fromMap ? {x,z} : renderer.screenToWorld(e.clientX,e.clientY);
      airAxis=dragAxis(playerFaction,drag.origin,target);
      if (state.battlefieldVersion<4) airAxis=Math.round(airAxis)%8;
    }
    renderer.airAxis=airAxis;
    renderer._redraw=true;
  }
  window.addEventListener('pointermove',aimStrafe,uiSignal);
  function releaseStrafe(e) {
    if (!strafeDrag || e.pointerId!==strafeDrag.pointerId) return;
    const {surface,anchor,fromMap}=strafeDrag;
    const rect=surface.getBoundingClientRect();
    if (e.button!==0 || (document.elementFromPoint && document.elementFromPoint(e.clientX,e.clientY)!==surface) ||
        e.clientX<rect.left || e.clientY<rect.top ||
        e.clientX>=rect.right || e.clientY>=rect.bottom || renderer.inMenu ||
        renderer.suspended || !state || state.done || briefingOpen || mode==='replay') {
      clearStrafeDrag();
      return;
    }
    aimStrafe(e);
    renderer.callbacks.onWorldClick({...anchor,fromMap});
    clearStrafeDrag();
  }
  window.addEventListener('pointerup',releaseStrafe,uiSignal);
  window.addEventListener('pointercancel',clearStrafeDrag,uiSignal);
  window.addEventListener('blur',clearStrafeDrag,uiSignal);
  minimapCanvas.addEventListener('pointerdown', (e) => {
    if (proposal) return;
    if (e.button === 0) {
      if (targetingMode==='OFFMAP_STRAFE') {
        const [x,z]=readMapPoint(e);
        return startStrafe(e,{x,z});
      }
      if (mapOpen && !targetingMode) {
        const [x,y] = worldToMini(...readMapPoint(e));
        const hit = mapContacts.find(c => c.unitId && Math.abs(x-c.x)<=c.hw && Math.abs(y-c.y)<=c.hh);
        if (hit) {
          selectPlatoon([hit.unitId], e.shiftKey);
          renderMinimap();
          return;
        }
      }
      minimapDragging = true;
      panFromMinimapEvent(e);
    }
  }, uiSignal);
  function dragMap(e) {
    if (minimapDragging) panFromMinimapEvent(e);
  }
  window.addEventListener('pointermove', dragMap, uiSignal);
  const releaseMap = () => { minimapDragging = false; };
  window.addEventListener('pointerup', releaseMap, uiSignal);
  window.addEventListener('pointercancel', releaseMap, uiSignal);
  window.addEventListener('blur', releaseMap, uiSignal);
  minimapCanvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (proposal || !state || mode === 'replay') return;
    const [wx, wz] = readMapPoint(e);
    if (!getSelectedOwnUnits().length && !targetingMode) return pushRadio('Select a unit first. Press Z for the platoon.');
    const [mx, my] = worldToMini(wx, wz);
    const hit = mapOpen && mapContacts.find(c => c.unitId && Math.abs(mx - c.x) <= c.hw && Math.abs(my - c.y) <= c.hh);
    const carrier = findFriendlyTransportAt({ friendlyUnitId: hit?.unitId, x: wx, z: wz });
    const target = !(hit && carrier) && mapOpen && mapFireTarget(state, playerFaction, wx, wz);
    renderer?.callbacks.onRightClickOrder({ x: wx, z: wz, targetUnitId: target?.id, friendlyUnitId: carrier?.id,
      buildingId: (mapOpen || state.phase === 'deploy') && buildingAt(wx, wz)?.id, queue: e.shiftKey });
  }, uiSignal);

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
    mp.remoteLoadouts = {orelia: null, severia: null};
    mp.status = 'Disconnected';
    mp.players = { orelia: false, severia: false };
    mp.ready = { orelia: false, severia: false };
  }

  function abandonRoom(message) {
    disconnectMp();
    if (mode !== 'mp') return;
    if (!briefingOpen && !state.done) {
      hasMatch = false;
      savedSession = null;
      openPlanner('mp');
    }
    mp.status = message;
    if (briefingOpen) renderBriefingModal();
  }

  function connectMp(action) {
    // Keep the socket client out of the static release, even if a mode is forced.
    if (typeof __SOLO_BUILD__ !== 'undefined' && __SOLO_BUILD__) return;
    if (!multiplayerEnabled) return;
    disconnectMp();
    // Pin both the URL and the first message to the same room, even if
    // the player edits the input while the socket is opening.
    const roomCode = mp.roomCode;
    const wsUrl = roomSocketUrl(window.location, roomCode);
    mp.status = `Connecting to ${wsUrl}...`;
    renderBriefingModal();

    const ws = new WebSocket(wsUrl);
    mp.ws = ws;

    ws.addEventListener('open', () => {
      if (ws !== mp.ws) return;
      mp.status = 'Connected';
      ws.send(JSON.stringify(roomRequest(action, roomCode, playerFaction)));
    });

    ws.addEventListener('message', (ev) => {
      if (ws !== mp.ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (msg.type === 'ERROR') {
        return abandonRoom(`Error: ${msg.message}`);
      }
      if (msg.type === 'ROOM_JOINED' || msg.type === 'MATCH_START') {
        // Legacy relays only supported Siversk.
        const battlefield = findBattlefield(msg.mapId === undefined ? 'siversk' : msg.mapId);
        if (!battlefield) return abandonRoom('Unknown room map. Check the server version.');
        if (battlefield.id !== mapId) return abandonRoom(`Select ${battlefield.name} and join again.`);
      }
      if (msg.type === 'ROOM_JOINED') {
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
        if (msg.type === 'PEER_LEFT' && !briefingOpen) {
          abandonRoom('Your opponent left. Create or join a new room.');
        } else if (briefingOpen) renderBriefingModal();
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
      if (ws !== mp.ws) return;
      abandonRoom('Connection lost. Rejoin a room or return to the menu.');
    });
    ws.addEventListener('error', () => {
      if (ws !== mp.ws) return;
      mp.status = 'WebSocket connection failed (check server.js /ws)';
      if (briefingOpen) renderBriefingModal();
    });
  }

  // --- Pre-Battle Briefing / Requisition Modal ---
  function calcLoadoutCost(faction, ids = loadouts[faction] || []) {
    return ids.reduce((sum, typeId) => {
      const entry = getUnitCatalogEntry(faction, typeId);
      return sum + (entry?.cost || 0);
    }, 0);
  }

  function bindSessionActions() {
    const volume = briefingModalEl.querySelector('#mix-volume');
    volume.oninput = () => {
      audio.setVolume(volume.valueAsNumber / 100);
      volume.nextElementSibling.textContent = volume.value + '%';
      try { window.localStorage.setItem('ic-volume', String(audio.masterVolume)); } catch { /* optional */ }
    };
    volume.onchange = () => audio.playRadioClick('order');
    briefingModalEl.querySelector('#btn-close-briefing').onclick = closePlanner;
    briefingModalEl.querySelector('#save-battle')?.addEventListener('click', e => {
      try {
        if (practice) {
          const checkpoint = makeCheckpoint(state, replayRecorder, plan, selectedUnitIds, controlGroups, committed);
          saveAttempt(window.localStorage, practice, checkpoint);
          returnToOriginal();
          return;
        }
        if (operation) {
          saveField();
          leaveCampaign();
          return;
        }
        writeSave(window.localStorage, state, replayRecorder, plan, selectedUnitIds, controlGroups, committed);
      } catch {
        e.currentTarget.textContent = 'Save failed · check browser storage';
        return;
      }
      returnToBoard();
    });
    const ask = briefingModalEl.querySelector('#leave-battle');
    if (ask) {
      const check = briefingModalEl.querySelector('#leave-check');
      ask.onclick = () => {
        check.hidden = false;
        ask.hidden = true;
        check.querySelector('#cancel-leave').focus();
      };
      check.querySelector('#cancel-leave').onclick = closePlanner;
    }
    briefingModalEl.querySelector('#btn-main-menu')?.addEventListener('click', () => {
      if (operation) {
        try { leaveCampaign(true); }
        catch { briefingModalEl.querySelector('.muted').textContent = 'Could not clear the checkpoint. Check browser storage or another open tab.'; }
      } else returnToBoard();
    });
  }

  function returnToBoard() {
    stopLive();
    guard.release();
    operation = null;
    addressHQ(false);
    viewer?.cancel();
    verification?.cancel();
    verification = viewer = activeReplay = returnReport = practice = bookmark = null;
    pendingSeek = null;
    if (mp.ws) disconnectMp();
    if (savedSession) playerFaction = savedSession.playerFaction;
    savedSession = null;
    hasMatch = loadoutOpen = false;
    selectedUnitIds.clear();
    primarySelectedId = null;
    aarModalEl.hidden = true;
    stagePreview();
    syncRendererFull();
    framePreview();
  }

  function renderPauseMenu() {
    const side = playerFaction === 'orelia' ? 'Orelia' : 'Severia';
    const own = state.factions[playerFaction];
    const elapsed = formatClock(state.tick / SIM_TICK_RATE);
    const saved = savedBattle();
    const practicing = practice && mode === 'ai';
    const canResign = mode==='ai' && state.phase==='battle' && !state.done && replayRecorder;
    const live = mode === 'ai' && !practicing && state.phase === 'battle' && !state.done;
    const destination = operation ? 'HQ' : 'briefing';
    briefingModalEl.innerHTML = `
      <section class="game-modal-card pause-card" role="dialog" aria-modal="true" aria-labelledby="pause-heading">
        <div class="operation-name">${practicing ? 'Practice · Original preserved' : mode === 'replay' ? 'Replay paused' : 'Battle paused'} · ${elapsed}</div>
        <h2 id="pause-heading">${missionFor(playerFaction).operation}</h2>
        <p class="muted">${side} · ${isAxle ? state.convoy.delivered+' of 2 delivered · '+state.convoy.lost+' lost' : (own.vlsHeld ?? 0)+' of '+state.vls.length+' objectives · '+Math.ceil(own.tickets)+' tickets'}</p>
        <button class="btn btn-primary" id="btn-close-briefing">${paused ? 'Back to paused field' : 'Resume'} <kbd>Esc</kbd></button>
        <button class="btn" id="review-mission">Mission brief · ${missionFor(playerFaction).heading}</button>
        ${live && saved && !operation ? `<p class="muted">Save replaces ${mapName} at ${formatClock(saved.tick / SIM_TICK_RATE)} in this browser.</p>` : ''}
        <div class="pause-choices">
          ${practicing ? `<button class="btn" id="save-battle">Save &amp; return to original</button>
          <button class="btn" id="discard-attempt">Discard changes &amp; return</button>` :
          mode === 'ai' ? `<button class="btn" type="button" id="save-battle" title="One save in this browser">Save &amp; return to briefing</button>` : ''}
          <button class="btn" id="btn-change-battle" ${practicing || (live && isAxle) ? 'hidden' : ''}>New battle</button>
          ${live ? '<button class="btn" id="leave-battle">Leave without saving</button>' :
            `<button class="btn" id="btn-main-menu" ${practicing ? 'hidden' : ''}>Return to briefing</button>`}
        </div>
        ${live ? `<section id="leave-check" hidden aria-label="Confirm leaving">
          <strong>Leave without saving?</strong>
          <p>${operation ? 'This clears the current checkpoint. Completed chapters stay saved.' : 'This ends the current battle without a report. Existing saves stay intact.'}</p>
          <div class="pause-choices"><button class="btn" id="cancel-leave">Keep playing</button>
            <button class="btn" id="btn-main-menu">Leave for ${destination}</button></div>
        </section>` : ''}
        ${canResign ? `<button type="button" class="btn" id="resign-battle">Resign &amp; view report</button>
          <section id="resign-check" hidden aria-label="Confirm resignation">
            <strong>End this ${practicing?'attempt':'battle'} as a defeat?</strong>
            <p>${operation?'This clears the current checkpoint. Completed chapters stay saved. ':practicing?'Your original replay stays intact. ':''}You can download the replay from the report.</p>
            <div class="pause-choices"><button class="btn" id="cancel-resign">Keep playing</button>
            <button class="btn" id="confirm-resign">Resign now</button></div>
          </section>` : ''}
        <label class="mix-slider">Volume
          <input type="range" id="mix-volume" min="0" max="100" value="${Math.round(audio.masterVolume * 100)}">
          <output for="mix-volume">${Math.round(audio.masterVolume * 100)}%</output>
        </label>
        <section class="hud-preferences" aria-label="Battle display"></section>
        <details><summary>Keyboard shortcuts</summary><dl class="pause-keys">
          <dt>F</dt><dd>Fire at enemy or area</dd><dt>Shift+F</dt><dd>Hold fire</dd>
          <dt>Space</dt><dd>Pause or run</dd><dt>O</dt><dd>Command map</dd>
          <dt>1–0</dt><dd>Select unit</dd><dt>T</dt><dd>Follow unit</dd>
          <dt>K</dt><dd>Seek cover</dd><dt>Y</dt><dd>Rally infantry within 55 m of Command · Up to −${RALLY_RELIEF} suppression, +${RALLY_MORALE} morale · ${RALLY_COOLDOWN_SECONDS} s cooldown</dd>
          <dt>I</dt><dd>Next idle unit</dd><dt>G</dt><dd>Screen with smoke</dd>
          <dt>L</dt><dd>Last alert</dd><dt>V</dt><dd>Switch view</dd>
          ${mode === 'ai' ? '<dt>P</dt><dd>Opening plans</dd><dt>Backspace</dt><dd>Undo while paused</dd>' : ''}
        </dl></details>
      </section>`;
    if (state.campaign) {
      const {chapter} = state.campaign;
      const find = selector => briefingModalEl.querySelector(selector);
      find('#pause-heading').textContent = missionDefs[chapter].title;
      find('.muted').textContent = campaignProgress(state);
      find('#review-mission').textContent = 'Campaign orders';
      if (operation) {
        find('#btn-change-battle').hidden = true;
        find('#btn-main-menu').textContent = state.phase === 'deploy' ? 'Headquarters' : 'Abandon & return to HQ';
        find('#save-battle').hidden = state.phase !== 'battle';
        find('#save-battle').textContent = 'Save & return to HQ';
        if (campaignError) find('.muted').textContent = campaignError;
      }
    }
    displaySettings.mount(briefingModalEl.querySelector('.hud-preferences'),renderer);
    sky.mount(briefingModalEl.querySelector('.hud-preferences'),()=>renderer);
    bindSessionActions();
    if (canResign) {
      const find=selector=>briefingModalEl.querySelector(selector);
      const resign=find('#resign-battle'), check=find('#resign-check');
      resign.onclick=()=>{
        resign.hidden=true;
        check.hidden=false;
        find('#cancel-resign').focus();
      };
      find('#cancel-resign').onclick=closePlanner;
      find('#confirm-resign').onclick=()=>{
        if (mode!=='ai' || !briefingOpen || state.done || state.phase!=='battle') return;
        plan.drain();
        if (guide) endGuide();
        closePlanner();
        advanceOneSimTick(true);
        syncRendererFull();
        updateAllHud();
      };
    }
    briefingModalEl.querySelector('#discard-attempt')?.addEventListener('click', returnToOriginal);
    briefingModalEl.querySelector('#review-mission').onclick = () => {
      if (state.campaign) {
        const {chapter,fuel} = state.campaign;
        const brief = briefingModalEl.querySelector('.muted');
        brief.textContent = missionBrief(chapter,fuel,state.campaign.relief) + ' ' + campaignObjective(chapter,fuel,state.campaign.relief,!!state.campaign.bridgeDefense)
          + ' Optional · '+optionalOrder(chapter)+' · '+optionalStatus(state).label;
        return;
      }
      briefingModalEl.classList.add('field-menu');
      briefingModalEl.innerHTML = boardMarkup(playerFaction, '', getVls(state));
      connectBoard(briefingModalEl, playerFaction);
      briefingModalEl.querySelector('#back-to-field').focus({preventScroll: true});
      briefingModalEl.querySelector('[data-return]').onclick = () => {
        briefingModalEl.classList.remove('field-menu');
        renderPauseMenu();
      };
      briefingModalEl.querySelector('#back-to-field').onclick = closePlanner;
    };
    briefingModalEl.querySelector('#btn-change-battle').onclick = () => {
      mode = 'ai';
      if (isAxle) returnToBoard();
      else renderBriefingModal();
    };
    briefingModalEl.querySelector('#btn-close-briefing').focus({preventScroll:true});
  }

  function renderBriefingModal(section) {
    verification?.cancel();
    verification = null;
    const focus = document.activeElement;
    const field = ['data-req-add', 'data-req-remove', 'data-force', 'data-set-mode', 'data-set-faction'].find(attr => focus?.hasAttribute(attr));
    const previous = briefingModalEl.querySelector('.force-planner');
    const keep = !section && previous;
    section ??= previous?.querySelector('[data-unit-group][aria-pressed="true"]')?.dataset.unitGroup || 'infantry';
    const positions = ['.game-modal-card','.force-list','.force-group-list','.force-workspace'].map(selector =>
      [selector, keep && briefingModalEl.querySelector(selector)?.scrollTop || 0]);
    const catalog = UNIT_CATALOG?.[playerFaction] || [];
    const solo = mode==='ai';
    const curLoadout = solo ? (forceDraft ??= [...loadouts[playerFaction]]) : loadouts[playerFaction];
    const replaceLoadout = ids => {
      if (solo) forceDraft = ids;
      else loadouts[playerFaction] = ids;
    };
    const canDeploy = isAxle || curLoadout.some(id => !id.endsWith('_supply') && getUnitCatalogEntry(playerFaction, id)?.category !== 'support');
    const spent = calcLoadoutCost(playerFaction, curLoadout);
    const changed = solo && (curLoadout.length !== loadouts[playerFaction].length ||
      curLoadout.some((id,i)=>id !== loadouts[playerFaction][i]));
    briefingModalEl.innerHTML = solo ? `
      <div class="game-modal-card force-planner force-choice" role="dialog" aria-modal="true" aria-label="Choose force">
        ${forcePlanner({ faction:playerFaction, catalog, loadout:curLoadout, spent, section,
          summary:formatCatalogSummary, solo, changed, mapName, badge:factionBadge(playerFaction) })}
      </div>` : `
      <div class="game-modal-card force-planner" role="dialog" aria-modal="true" aria-label="${mode === 'replay' ? 'Replays' : 'Multiplayer'}">
        <header class="force-head">
          <div>
            <p class="eyebrow">${mapName} · ${missionFor(playerFaction).operation}</p>
            <h2>${mode === 'replay' ? 'Replays' : 'Multiplayer'}</h2>
          </div>
          <div class="force-side" role="group" aria-label="Choose faction" ${mode==='replay'?'hidden':''}>
            ${['orelia','severia'].map(f=>`<button type="button" class="chip ${playerFaction===f?'is-active':''}" data-set-faction="${f}">
              ${factionBadge(f)}<span>${f==='orelia'?'Orelia':'Severia'}<small>${f==='orelia'?'South':'North'} ${isOrchard?'road':'bank'}</small></span></button>`).join('')}
          </div>
          <div class="chip-row">
            <label class="mix-slider" title="Volume">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.7">
                <path d="M3 9H7L13 4V20L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19"/>
              </svg>
              <input type="range" aria-label="Volume" id="mix-volume" min="0" max="100" value="${Math.round(audio.masterVolume * 100)}">
              <output for="mix-volume">${Math.round(audio.masterVolume * 100)}%</output>
            </label>
            ${mode!=='ai' && !isAxle ? '<button type="button" class="btn" data-set-mode="ai">Solo battle</button>':''}
            ${multiplayerEnabled && mode!=='mp' ? '<button type="button" class="btn" data-set-mode="mp">Multiplayer</button>':''}
            ${mode!=='replay' ? '<button type="button" class="btn" data-set-mode="replay">Replays</button>':''}
            <button class="btn" data-jump-tab="overview">Field manual</button>
            ${savedSession?.mode === 'ai' && state.phase === 'battle' ? `<button type="button" class="btn" id="save-battle" title="One local save in this browser">${savedBattle() ? 'Replace save' : 'Save'} &amp; exit</button>` : ''}
            ${hasMatch ? '<button class="btn" id="btn-main-menu">End session</button>' : ''}
            <button class="btn" id="btn-close-briefing">${hasMatch ? 'Resume' : 'Back'}</button>
          </div>
        </header>

        ${
          multiplayerEnabled && mode === 'mp'
            ? `
          <div class="panel-card" style="padding: 0.75rem;">
            <div class="card-meta">
              <strong style="font-size: var(--text-sm);">Online room</strong>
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
              <button type="button" class="btn" id="btn-mp-ready" ${mp.ws && canDeploy ? '' : 'disabled'}>Lock Loadout &amp; Ready</button>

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
              <strong style="font-size: var(--text-sm);">Replay theater</strong>
              <span class="badge">${lastFinishedReplay ? 'Last Match Ready' : 'Load Replay JSON'}</span>
            </div>
            <div class="chip-row" style="align-items: center;">
              <input type="file" id="replay-file-input" accept=".json,application/json" style="font-size: var(--text-xs);" />
              <button type="button" class="btn btn-primary" id="btn-play-last-replay" ${lastFinishedReplay ? '' : 'disabled'}>
                Watch Last Recorded Match
              </button>
            </div>
            <p id="replay-message" role="status">Drag the timeline to review a moment. Play from here starts a separate solo practice battle.</p>
            <div id="practice-history"></div>
          </div>`
            : ''
        }

        ${mode==='replay' ? '' : isAxle ? '<p>Fixed forces · Orelia must deliver two fuel trucks. Severia must stop them.</p>' : forcePlanner({
          faction:playerFaction, catalog, loadout:curLoadout, spent, section,
          summary:formatCatalogSummary, solo:false
        })}
      </div>
    `;

    for (const [selector,top] of positions) {
      const panel=briefingModalEl.querySelector(selector);
      if (panel) panel.scrollTop=top;
    }
    for (const button of briefingModalEl.querySelectorAll('[data-set-faction]')) {
      button.setAttribute('aria-pressed', String(button.classList.contains('is-active')));
    }
    if (field) {
      const target = briefingModalEl.querySelector(`[${field}="${focus.getAttribute(field)}"]`);
      const next = target?.disabled ? target.parentElement.querySelector('button:enabled') : target;
      (next || briefingModalEl.querySelector('#btn-close-briefing'))?.focus({ preventScroll: true });
    }
    if (solo) {
      const cancel = briefingModalEl.querySelector('#btn-close-briefing');
      cancel.onclick = closePlanner;
      if (!previous) briefingModalEl.querySelector('[data-unit-group][aria-pressed="true"]')?.focus({preventScroll:true});
    } else bindSessionActions();

    briefingModalEl.querySelectorAll('[data-set-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!multiplayerEnabled && btn.dataset.setMode === 'mp') return;
        if (mp.ws && btn.dataset.setMode !== 'mp') disconnectMp();
        mode = btn.dataset.setMode;
        renderBriefingModal();
      });
    });

    briefingModalEl.querySelectorAll('[data-set-faction]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (mp.ws) disconnectMp();
        playerFaction = btn.dataset.setFaction;
        renderBriefingModal();
      });
    });

    for (const button of briefingModalEl.querySelectorAll('[data-force]')) {
      button.onclick = () => {
        const scheme=button.dataset.force;
        replaceLoadout(buildTaskForce(playerFaction, scheme));
        renderBriefingModal(({armor:'vehicles', mobile:'vehicles', guns:'guns'})[scheme] || 'infantry');
      };
    }

    for (const button of briefingModalEl.querySelectorAll('[data-unit-group], [data-show-unit]')) {
      button.onclick = () => {
        const {unitGroup,showUnit,section}=button.dataset;
        const category=unitGroup || section;
        for (const tab of briefingModalEl.querySelectorAll('[data-unit-group]')) {
          tab.setAttribute('aria-pressed',String(tab.dataset.unitGroup===category));
        }
        for (const group of briefingModalEl.querySelectorAll('[data-catalog]')) group.hidden=group.dataset.catalog!==category;
        briefingModalEl.querySelector('.force-list').scrollTop=0;
        if (showUnit) {
          const row=briefingModalEl.querySelector(`[data-unit="${showUnit}"]`);
          row.querySelector('button:enabled')?.focus({preventScroll:true});
          row.scrollIntoView?.({block:'nearest'});
        }
      };
    }

    briefingModalEl.querySelector('#btn-req-clear')?.addEventListener('click', () => {
      replaceLoadout([]);
      renderBriefingModal('infantry');
      briefingModalEl.querySelector('[data-req-add]:enabled')?.focus({preventScroll:true});
    });

    briefingModalEl.querySelectorAll('[data-req-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.reqAdd;
        const entry = getUnitCatalogEntry(playerFaction, id);
        if (entry && spent + entry.cost <= PLANNER_BUDGET) {
          curLoadout.push(id);
          renderBriefingModal();
        }
      });
    });

    briefingModalEl.querySelectorAll('[data-req-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.reqRemove;
        const idx = curLoadout.lastIndexOf(id);
        if (idx !== -1) {
          curLoadout.splice(idx, 1);
          renderBriefingModal();
        }
      });
    });

    briefingModalEl.querySelector('#btn-deploy-arrange')?.addEventListener('click', () => {
      if (!solo || !canDeploy || spent > PLANNER_BUDGET) return;
      if (savedSession?.mode === 'ai' && state.phase === 'battle' &&
          !window.confirm('Start a new battle and lose unsaved progress?')) return;
      if (!changed && savedSession?.mode==='ai' && savedSession.playerFaction===playerFaction &&
          state.phase==='deploy') return closePlanner();
      audio.unlock?.();
      audio.playRadioClick?.('order');
      loadouts[playerFaction] = [...curLoadout];
      const editing = savedSession?.mode === 'ai' && state.phase === 'deploy' && savedSession.playerFaction === playerFaction;
      startNewMatch(editing ? {formation:lastFormation,customSeed:state.seed,guided:guide} : {});
    });

    // MP room controls
    const roomInput = briefingModalEl.querySelector('#mp-room-input');
    roomInput?.addEventListener('input', () => {
      mp.roomCode = roomCodeForInput(roomInput.value);
    });
    briefingModalEl.querySelector('#btn-mp-create')?.addEventListener('click', () => connectMp('create'));
    briefingModalEl.querySelector('#btn-mp-join')?.addEventListener('click', () => connectMp('join'));
    briefingModalEl.querySelector('#btn-mp-ready')?.addEventListener('click', () => {
      if (mp.ws && mp.ws.readyState === WebSocket.OPEN) {
        mp.ws.send(JSON.stringify({ type: 'SET_LOADOUT', loadout: (isAxle ? PRESET_LOADOUTS : loadouts)[playerFaction], ready: true }));
      }
    });
    if (mode === 'replay') {
      verification = mountReplayLibrary(briefingModalEl, {
        lastFinishedReplay, clock:formatClock,
        watch(replayData, attempt, reviewAt, session, history, parent) {
          if (history) changes.set(replayData, history);
          startNewMatch({replayData, session, attempt, reviewAt});
          if (parent) {
            changes.set(attempt.source, parent.history);
            bookmark = parent;
          }
        },
        resume(attempt, checkpoint, recovered, parent) {
          playerFaction = attempt.source.initialOpts.playerFaction;
          mode = 'ai';
          changes.set(attempt.source, parent.history);
          bookmark = parent;
          startNewMatch({checkpoint, recovered, attempt});
        }
      });
    }
  }

  // --- After-Action Report (AAR) Modal ---
  function restoreReport() {
    viewer?.cancel();
    pendingSeek = null;
    ({state, mode, activeReplay, practice, operation, campaignError} = returnReport);
    viewer = activeReplay ? replaySession(activeReplay) : null;
    returnReport = null;
    aarShown = true;
    paused = false;
    selectedUnitIds.clear();
    primarySelectedId = null;
    lastIncident = null;
    radioFeed.length = minimapFlashes.length = 0;
    radioFeedEl.replaceChildren();
    audio.updateMovement([],playerFaction,null,false);
    syncRendererFull();
    updateAllHud();
    renderAarModal();
  }

  function campaignResult() {
    if (!operation) return '';
    const {result,accepted,chapter,later,original} = operation;
    const record = result?.history[chapter];
    const retry = original && record && !accepted;
    const next = result?.chapter;
    const summary = r => (r.delivered ? r.delivered+' delivered · ' : '') + r.losses+(r.losses===1?' soldier':' soldiers')+' lost · '+r.vehiclesLost+(r.vehiclesLost === 1 ? ' vehicle lost' : ' vehicles lost') + (r.earned ? ' · +'+r.earned+' RP' : '')
      + (optionalResult(r) ? ' · '+optionalResult(r) : '');
    const onward = !record ? 'Your starting force is available for another attempt.'
      : next === 5 ? 'The relief column is home. All five chapters cleared.'
      : next === 2 ? result.fuel === 2 ? 'Route secured. A carrier joins you at the crossing.'
        : 'One load delivered. Evacuate on foot by the trestle.'
      : next === 4 ? 'Return to the pass. Buildings you damaged stay damaged.'
      : 'Next orders · ' + missionDefs[next].title;
    return `<section class="campaign-outcome" aria-label="Campaign progress">
      <strong>${onward}</strong>
      ${record ? `<p>${retry ? 'New · ' : ''}${summary(record)}</p>` : ''}
      ${retry ? `<p>Previous · ${summary(original)}</p>
        <p>Replacing this result removes ${later ? later+' later chapter'+(later === 1 ? '' : 's')+' and ' : ''}subsequent purchases.</p>` : ''}
      ${record ? serviceDebrief(result) : ''}
      ${campaignError ? `<p role="alert">${campaignError}</p>` : ''}
      <div>
        <button type="button" class="btn btn-primary" id="campaign-onward">${retry ? 'Keep original' : next === 5 ? 'View campaign' : 'Headquarters'}</button>
        ${record && !accepted ? `<button type="button" class="btn" id="campaign-accept">${retry ? 'Replace result' : 'Retry saving'}</button>` : ''}
      </div>
    </section>`;
  }

  function renderAarModal() {
    if (!state) return;
    const winner = state.winner || 'draw';
    setTargetingMode(null);
    setMapOpen(false);
    const reportReplay = mode === 'replay' ? activeReplay : practice?.result || lastFinishedReplay;
    const winnerTitle = winner === 'draw' ? 'Stalemate' :
      (winner === playerFaction ? 'Victory' : 'Defeat') + ' · ' + (winner === 'orelia' ? 'Orelia wins' : 'Severia wins');
    const loser = winner === 'orelia' ? 'Severia' : 'Orelia';
    const spent = Math.min(state.factions.orelia.tickets, state.factions.severia.tickets) <= 0;
    const finalHash = computeStateHash(state);
    const mismatch = mode === 'replay' && reportReplay?.finalHash && reportReplay.finalHash !== finalHash;
    const reason = {
      resigned: loser+' resigned. The battle ended at '+formatClock(state.tick/SIM_TICK_RATE)+'.',
      convoy_delivered: 'Two fuel trucks finished unloading in time.',
      convoy_lost: 'Two fuel trucks were destroyed.',
      convoy_stranded: 'No escorts remain to open a route for the remaining loads.',
      convoy_timeout: 'The second load was still outstanding at 06:06.',
      enemy_eliminated: loser + ' lost its last unit.',
      enemy_routed: loser + ' could no longer hold the line. Its force broke.',
      vl_dominance: spent ? loser + ' ran out of tickets after falling behind on objective points.' : 'One side held every objective after the opening minute.',
      time_limit: 'Time expired. Objective points decide the outcome, then tickets and control of the ' + objectiveNames[0] + '.'
    }[state.winReason] || 'Operation complete.';
    const vls = getVls(state);
    const oVls = vls.filter((v) => v.owner === 'orelia').length;
    const sVls = vls.filter((v) => v.owner === 'severia').length;
    const duration = formatClock((state.tick || 0) / SIM_TICK_RATE);
    const oStats = state.factions?.orelia?.stats || {};
    const sStats = state.factions?.severia?.stats || {};
    const pendingResult = operation?.result && !operation.accepted;
    const canReplay = reportReplay && !mismatch && !pendingResult;
    const route = crossingSites(state.campaign);
    const history = route ? {choices:[],html:`<section class="swing-review" aria-label="Campaign objectives">
      ${route.slice(0,2).map(id=>{
        const vl = vls.find(v=>v.id===id);
        const held = state.campaign.relief ? reliefSecured(vl) : vl.owner==='orelia' && vl.guarded && !vl.contested;
        return `<div class="review-heading"><strong>${vl.name}</strong><span>${held ? 'Secured' : 'Unsecured'}</span></div>`;
      }).join('')}
    </section>`} : isAxle ? {choices:[],html:`<section class="convoy-report" aria-label="Delivery log">
      ${state.units.filter(u=>u.isConvoy).map(u=>`<div><b>${u.shortName}</b><span>${u.route==='west'?'West Depot':u.route==='east'?'East Silos':'At farm'}</span><strong data-status="${u.convoyStatus}">${u.convoyStatus}</strong></div>`).join('')}
    </section>`} : reviewPanel(state, SIM_TICK_RATE, formatClock, canReplay);
    const vehicles = withVehicleLosses(history, state, {
      faction:playerFaction, callsign:formatCallsign, time:tick=>formatClock(tick/SIM_TICK_RATE),
      canReplay, sources:HIT_SOURCES
    });

    const review = casualtyReview(vehicles, state, {
      faction:playerFaction, callsign:formatCallsign, tickRate:SIM_TICK_RATE,
      time:tick=>formatClock(tick/SIM_TICK_RATE), canReplay
    });

    aarModalEl.innerHTML = `
      <div class="game-modal-card review-card" role="dialog" aria-modal="true" aria-label="After-Action Report">
        <div class="card-meta">
          <span class="badge ${winner === 'orelia' ? 'badge-orelia' : winner === 'severia' ? 'badge-severia' : 'badge-accent'}">
            ${practice ? 'PRACTICE' : 'AFTER-ACTION REPORT'} · ${state.campaign ? 'OPERATION RELIEF' : missionFor(playerFaction).operation.toUpperCase()}
          </span>
          <span class="badge">${duration}</span>
        </div>
        <h2>${winnerTitle}</h2>
        ${state.units.some(u=>u.faction===playerFaction && u.surrendered)
          ? '<p>Troops captured · '+state.units.reduce((n,u)=>n+(u.faction===playerFaction ? u.surrendered||0 : 0),0)+'</p>' : ''}
        <p class="dispatch">${state.campaign ? missionDefs[state.campaign.chapter].title : state.winReason==='resigned' ? missionFor(playerFaction).heading : dispatchFor(winner)}</p>
        <p class="muted" id="end-reason"></p>
        ${state.winReason==='resigned' && reportReplay ? '<button type="button" class="btn btn-primary" id="btn-aar-download">Download replay</button>' : ''}
        ${campaignResult()}
        ${practice?.unsaved ? '<p role="alert">Storage full. Download this attempt before leaving.</p>' : ''}
        ${mismatch ? '<p role="alert">This playback differs from the recording. Use the original game build to reproduce the result.</p>' : ''}

        ${review.html}
        <table class="report-table" aria-label="Battle results by faction">
          <thead><tr><th scope="col">After action</th><th scope="col">Orelia</th><th scope="col">Severia</th></tr></thead>
          <tbody>
            ${[
              ...(isAxle || state.campaign ? [] : [['Objective points', state.factions.orelia.score, state.factions.severia.score],
              ['Positions held', oVls, sVls],
              ['Tickets left', Math.ceil(state.factions.orelia.tickets), Math.ceil(state.factions.severia.tickets)]]),
              ['Infantry casualties', oStats.soldiersLost, sStats.soldiersLost],
              ['Vehicles lost', oStats.vehiclesLost, sStats.vehiclesLost]
            ].map(([name, left, right]) => `<tr><th scope="row">${name}</th><td>${left ?? 0}</td><td>${right ?? 0}</td></tr>`).join('')}
          </tbody>
        </table>
        <div class="report-actions">
          <button type="button" class="btn" id="btn-aar-inspect">Inspect field</button>
          <button type="button" class="btn" id="btn-aar-watch" ${canReplay ? '' : 'disabled'}>Watch replay</button>
          ${canReplay ? '<button type="button" class="btn" id="btn-aar-rewind">Back 5 s</button>' : ''}
          ${practice ? '<button type="button" class="btn" id="btn-aar-original">Return to original</button>' : ''}
          ${state.winReason==='resigned' && reportReplay ? '' : `<button type="button" class="btn" id="btn-aar-download" ${reportReplay ? '' : 'disabled'}>Download replay</button>`}
          <button type="button" class="btn" id="btn-aar-again" ${operation ? 'hidden' : ''}>Mission briefing</button>
          ${mode === 'ai' && reportReplay && !state.campaign ? '<button type="button" class="btn btn-primary" id="btn-aar-rematch">Rematch</button>' : ''}
        </div>
      </div>
    `;
    aarModalEl.hidden = false;
    aarModalEl.querySelector('#end-reason').textContent = state.campaign && state.winReason!=='resigned' ? state.winReason : reason;
    aarModalEl.querySelector('#campaign-onward')?.addEventListener('click', () => {
      if (pendingResult && !operation.replaying &&
          !window.confirm('Leave without saving this victory?')) return;
      leaveCampaign(true);
    });
    aarModalEl.querySelector('#campaign-accept')?.addEventListener('click', () => {
      if (operation.replaying && !window.confirm('Replace this result and discard later progress?')) return;
      try { operation.accept(); }
      catch {
        campaignError = 'Could not save this result. Check browser storage and other open game tabs.';
        renderAarModal();
        return;
      }
      leaveCampaign();
    });
    const firstAction=state.winReason==='resigned' && reportReplay ? '#btn-aar-download'
      : operation ? '#campaign-onward' : '#btn-aar-inspect';
    aarModalEl.querySelector(firstAction).focus({ preventScroll: true });

    bindCasualtyReview(aarModalEl);
    for (const button of aarModalEl.querySelectorAll('[data-inspect]')) {
      button.onclick = () => {
        aarModalEl.hidden = true;
        focusIncident(review.choices[button.dataset.inspect].flag);
      };
    }
    for (const button of aarModalEl.querySelectorAll('[data-watch]')) {
      button.onclick = () => startNewMatch({replayData:reportReplay, attempt:practice, highlight:review.choices[button.dataset.watch]});
    }

    aarModalEl.querySelector('#btn-aar-rematch')?.addEventListener('click', () => {
      const opts = reportReplay.initialOpts;
      loadouts[playerFaction] = [...opts[playerFaction + 'Loadout']];
      startNewMatch();
    });
    aarModalEl.querySelector('#btn-aar-inspect')?.addEventListener('click', () => {
      aarModalEl.hidden = true;
    });
    aarModalEl.querySelector('#btn-aar-again').addEventListener('click', returnToBoard);
    aarModalEl.querySelector('#btn-aar-watch')?.addEventListener('click', () => {
      if (reportReplay) startNewMatch({ replayData: reportReplay, attempt:practice });
    });
    aarModalEl.querySelector('#btn-aar-original')?.addEventListener('click', returnToOriginal);
    aarModalEl.querySelector('#btn-aar-rewind')?.addEventListener('click', () => {
      startNewMatch({replayData:reportReplay, attempt:practice, reviewAt:Math.max(0, reportReplay.finalTick - SKIP)});
    });
    aarModalEl.querySelector('#btn-aar-download')?.addEventListener('click', () => {
      if (reportReplay) downloadReplay(reportReplay);
    });
  }

  // --- Top HUD & Deploy Bar Button Wiring ---
  btnPause.addEventListener('click', () => {
    if (viewer) return toggleReplay();
    if (mode === 'mp' || state.phase !== 'battle') return;
    cancelUnconfirmedTick();
    // If pause discarded a speculative step, boot its replacement while the
    // player plans. It waits for an explicit step before advancing the clock.
    if (!paused) prepareLive();
    paused = !paused;
    updateTopHud();
  }, uiSignal);
  btnSlow.addEventListener('click', () => {
    simSpeed = 0.5;
    updateTopHud();
  }, uiSignal);
  btnSpeed1.addEventListener('click', () => {
    simSpeed = 1;
    updateTopHud();
  }, uiSignal);
  btnSpeed2.addEventListener('click', () => {
    if (mode === 'mp') return;
    simSpeed = 2;
    updateTopHud();
  }, uiSignal);
  btnStyle.addEventListener('click', () => executeCommandAction('STYLE'), uiSignal);
  btnMute.addEventListener('click', () => {
    audio.toggleMute?.();
    updateTopHud();
  }, uiSignal);
  btnBriefing.addEventListener('click', () => {
    cancelSeek();
    if (returnReport) restoreReport();
    else if (state.done) renderAarModal();
    else openPlanner(mode, Boolean(operation || viewer) || state.phase === 'battle');
  }, uiSignal);
  deployBarEl.querySelector('#deploy-back').onclick = () => operation ? leaveCampaign() : returnToBoard();
  function deploymentOrders() {
    if (state.campaign) return campaignDeployment(state.campaign);
    if (isAxle && playerFaction === 'severia') return {
      heading:'Stop the fuel convoy',
      intent:'Destroy two trucks before they unload at West Depot or East Silos.'
    };
    if (isLaurelGate) {
      const attack = playerFaction === 'orelia';
      const win = `Hold Laurel Gate and the Citadel for ${GATE_CITADEL_HOLD_SEC}s or four flags for ${FOUR_VL_HOLD_SEC}s.`;
      return {
        heading:attack ? 'Break through to Sugarlands Citadel' : 'Defend Laurel Gate and Sugarlands Citadel',
        intent:attack ? win : `Stop Orelia holding both for ${GATE_CITADEL_HOLD_SEC}s or four flags for ${FOUR_VL_HOLD_SEC}s. Keep the Citadel until time runs out.`
      };
    }
    return missionFor(playerFaction);
  }
  function setActiveDeployPreset(presetId) {
    activeDeployPreset = presetId;
    if (presetId) lastFormation = presetId;
    const choices = deploymentPlans(playerFaction,state.campaign?.chapter);
    presetButtons.forEach((button,i) => {
      const p = choices[i];
      button.dataset.deployPreset = p.id;
      button.textContent = p.label;
      button.dataset.description = p.description;
      button.setAttribute('aria-pressed',String(p.id === presetId));
    });
    const current = choices.find(p=>p.id === presetId);
    deployBarEl.querySelector('#deploy-description').textContent = current
      ? 'Choosing a formation moves your whole force.' : 'Choosing a formation replaces your custom positions.';
  }
  function dismissFormations(e) {
    if (formations.open && !formations.contains(e.target)) formations.open = false;
  }
  document.addEventListener('pointerdown', dismissFormations);
  formations.addEventListener('focusout', e => {
    if (e.relatedTarget && !formations.contains(e.relatedTarget)) formations.open = false;
  }, uiSignal);
  for (const button of presetButtons) {
    button.addEventListener('click', () => {
      if (state?.phase !== 'deploy' || mode === 'replay' || briefingOpen) return;
      formations.open = false;
      formations.querySelector('summary').focus({preventScroll:true});
      const presetId = button.dataset.deployPreset;
      setActiveDeployPreset(presetId);
      enqueueCommand({ cmd: 'APPLY_DEPLOY_PRESET', faction: playerFaction, presetId });
      audio.playRadioClick('order');
      pushRadio(`${button.textContent} formation selected.`, 'good');
    }, uiSignal);
  }
  btnStartBattle.addEventListener('click', () => {
    if (!state || mode === 'replay' || state.phase !== 'deploy') return;
    audio.unlock?.();
    audio.playRadioClick?.('order');
    enqueueCommand({ cmd: 'START_BATTLE', faction: playerFaction });
    if (mode === 'ai') {
      advanceOneSimTick();
      accumulator = 0;
      updateAllHud();
    }
  }, uiSignal);
  btnOpenReq.addEventListener('click', () => {
    openPlanner(mode);
  }, uiSignal);

  // --- Global Keyboard Hotkeys (Active only when Play tab is visible & no input focused) ---
  function onKeyDown(e) {
    if (!isActive || e.repeat || !aarModalEl.hidden || rootEl.querySelector('.order-editor[open]')) return;
    if (briefingOpen) {
      if (loadingMission || closeHQ || briefingModalEl.querySelector('#campaign-host')) return;
      if (e.key === 'Escape' && briefingModalEl.querySelector('[data-return]')) {
        briefingModalEl.querySelector('[data-return]').click();
      } else if (e.key === 'Escape' && loadoutOpen) closePlanner();
      else if (e.key === 'Escape' && briefingModalEl.querySelector('.bridge-feed')) {
        briefingModalEl.querySelector('.recon-switch').click();
      }
      if (e.key === 'Enter' && !loadoutOpen && !e.target?.closest?.('button,a')) briefingModalEl.querySelector('.launch')?.click();
      return;
    }
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!deployBarEl.hidden && formations.open && e.key === 'Escape') {
      formations.open = false;
      formations.querySelector('summary').focus({preventScroll:true});
      return;
    }
    if (e.target?.closest?.('#deploy-formations') && (e.key === 'Enter' || e.key === ' ')) return;

    const k = e.key.toLowerCase();
    if (k === 'p' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleOpening();
      return;
    }
    if (proposal && !['escape','o',' ','m'].includes(k)) return;
    if (k === 'o' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      setMapOpen(!mapOpen);
      return;
    }
    if (k === 'escape') {
      if (cancelSeek()) return;
      if (mapOpen && !targetingMode) {
        setMapOpen(false);
        return;
      }
      if (renderer?.cancelGesture()) return;
      if (returnReport) return restoreReport();
      if (targetingMode) {
        setTargetingMode(null);
        if (cmdBarEl.contains(document.activeElement)) canvasEl.focus({preventScroll:true});
      } else if (!selectedUnitIds.size && mode !== 'mp' && state.phase === 'battle') {
        openPlanner(mode, true);
      } else {
        selectPlatoon([]);
      }
      return;
    }
    if (k === ' ') {
      if (viewer) {
        if (e.target?.closest?.('#replay-timeline button')) return;
        e.preventDefault();
        return toggleReplay();
      }
      if (mode !== 'mp' && state.phase === 'battle') {
        e.preventDefault();
        btnPause.click();
      }
      return;
    }
    if (k === 'l' && e.shiftKey && renderer && !e.ctrlKey && !e.metaKey && !e.altKey) {
      renderer.quietLabels = !renderer.quietLabels;
      pushRadio(renderer.quietLabels ? 'Fewer friendly labels · Shift+L to restore' : 'All unit labels visible');
      return;
    }
    if (k === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      audio.toggleMute?.();
      updateTopHud();
      return;
    }

    if (k === 'z' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      selectPlatoon(state.units.filter(u => !u.isConvoy && u.alive && u.faction === playerFaction).map(u => u.id));
      return;
    }
    if (k === 'backspace' && paused && pendingLocalCmds.length) {
      e.preventDefault();
      plan.undo();
      refreshPlan();
      pushRadio('Last planned order removed.');
      return;
    }
    if (k === 'home') {
      e.preventDefault();
      frameSelection();
      return;
    }
    // Shift+digit produces punctuation on many keyboards. Match the
    // physical key as well so adding a group never drops current selection.
    const groupKey = /^(Digit|Numpad)[0-9]$/.test(e.code) ? e.code.slice(-1) : k;
    if (/^[0-9]$/.test(groupKey)) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.altKey) {
        const ids = getSelectedOwnUnits().map(u => u.id);
        if (ids.length) {
          controlGroups.set(groupKey, ids);
          pushRadio(`Group ${groupKey} assigned to ${ids.length} ${ids.length === 1 ? 'unit' : 'units'}.`);
        } else pushRadio('Select friendly units to assign a group.');
      } else {
        const ids = (controlGroups.get(groupKey) || []).filter(id =>
          state.units.some(u => u.id === id && u.alive && u.faction === playerFaction));
        if (ids.length) {
          renderer?.callbacks.onSelectUnits(ids, { additive: e.shiftKey, toggle: false });
          if (!e.shiftKey) frameSelection();
        } else pushRadio(`Group ${groupKey} is empty. Select units and press Alt + ${groupKey}.`);
      }
      return;
    }

    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (k === 'n' && e.shiftKey) return; // North-up belongs to the camera, never to passengers.
    if (k==='r' && targetingMode==='OFFMAP_STRAFE') {
      if (!e.repeat && !strafeDrag) {
        airAxis=(airAxis+1)%8;
        renderer.airAxis=airAxis;
        renderer._redraw=true;
      }
      e.preventDefault();
      return;
    }
    const shifted = e.shiftKey && { j: 'OFFMAP_STRAFE', b: 'MORTAR_SMOKE', e: 'MORTAR_HE', f: 'HOLD_FIRE', a: 'ATTACK_MOVE', d: 'ASSAULT', s: 'POP_SMOKE', w: 'OFFMAP_SMOKE' }[k];
    if (shifted || actions[k]) executeCommandAction(shifted || actions[k]);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      cancelUnconfirmedTick();
      autoSave();
      audio.updateMovement([], playerFaction, null, false);
      if (mode !== 'mp' && state?.phase === 'battle' && !briefingOpen && !paused) {
        paused = true;
        updateTopHud();
        pushRadio('Paused while the tab was hidden. Press Space to resume.');
      }
    }
    lastFrameMs = 0;
  }
  window.addEventListener('pagehide', autoSave, uiSignal);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('keydown', onKeyDown);

  function framePreview() {
    if (isLaurelGate) renderer?.framePosition(-17, 4, 24, -1.17);
    else if (isAxle) renderer?.framePosition(0,64,110,-.22);
    else if (isOrchard) renderer?.framePosition(-46, -6, 74, -.30);
    else renderer?.framePosition(-12, 49, 63, Math.PI / 3.7);
  }

  function stagePreview() {
    state = createGameState({
      seed: 2026,
      playerFaction,
      budget: BUDGET_CAP,
      oreliaLoadout: [...PRESET_LOADOUTS.orelia],
      severiaLoadout: [...PRESET_LOADOUTS.severia],
      autoStartBattle: false
    });
    // Stage a south-bank patrol without changing the match's spawn positions.
    state.phase = 'preview';
    if (isAxle) {
      state.units = state.units.filter(u=>u.faction==='orelia');
      showTitle();
      return;
    }
    if (isLaurelGate) {
      const patrol = { tank: [-37, 5], ifv: [-58, 10], btr: [-76, 6], breach: [-38, 11], infantry: [-41, 0] };
      const kept = new Set();
      state.units = state.units.filter(u => {
        if (u.faction !== 'orelia' || u.variant || !patrol[u.modelKey] || kept.has(u.modelKey)) return false;
        kept.add(u.modelKey);
        return true;
      });
      for (const u of state.units) {
        const [x, z] = patrol[u.modelKey];
        for (const [i, soldier] of u.soldiers.entries()) {
          soldier.worldX = x + Math.floor(i / 2) * 1.8;
          soldier.worldZ = z + (i % 2 - 0.5) * 1.65;
        }
        Object.assign(u, { x, z, y: getElevationAt(x, z), hullYaw: Math.PI * 0.5, turretYaw: Math.PI * 0.5 });
      }
      showTitle();
      return;
    }
    const patrol = isOrchard ? {tank: [-12, 0], infantry: [-23, -4]} : {tank: [1, 62], infantry: [-4, 49], btr: [-2, 27], breach: [4, 37]};
    state.units = state.units.filter(u => u.faction === 'orelia' && !u.variant && patrol[u.modelKey]);
    for (const u of state.units) {
      const [x,z] = patrol[u.modelKey];
      for (const [i, soldier] of u.soldiers.entries()) {
        soldier.worldX = x + (i % 2 - .5) * 1.65;
        soldier.worldZ = z + Math.floor(i / 2) * 1.9;
      }
      Object.assign(u, { x, z, y: getElevationAt(x, z) });
    }
    showTitle();
  }
  stagePreview();
  if (new URLSearchParams(window.location.search).has('campaign')) {
    showHQ();
    let request;
    try { request = takeTransfer(window.sessionStorage,mapId); } catch { /* Stay at HQ. */ }
    if (request) queueMicrotask(() => { if (!destroyed) launchMission(request); });
  }

  let destroyed = false;
  let resizeRafId = null;
  let resizeTimerId = null;

  return {
    setActive(active) {
      if (destroyed) return;
      const next = Boolean(active);
      if (isActive === next) return;
      isActive = next;
      if (!isActive) cancelUnconfirmedTick();
      if (isActive) {
        if (!renderer) {
          initRenderer();
          syncRendererFull();
          framePreview();
          renderer?.setMenu(true, !!briefingModalEl.querySelector('.bridge-feed'));
        }
        if (renderer) renderer.suspended = false;
        refreshIdleDeployPreview();
        renderer?.resize?.();
        if (resizeRafId) cancelAnimationFrame(resizeRafId);
        resizeRafId = requestAnimationFrame(() => {
          resizeRafId = null;
          if (!destroyed) renderer?.resize?.();
        });
        if (resizeTimerId !== null) clearTimeout(resizeTimerId);
        resizeTimerId = setTimeout(() => {
          resizeTimerId = null;
          if (!destroyed) renderer?.resize?.();
        }, 120);
        updateAllHud();
        lastFrameMs = 0;
        accumulator = 0;
        if (!rafId) rafId = requestAnimationFrame(frameLoop);
      } else {
        if (resizeRafId) {
          cancelAnimationFrame(resizeRafId);
          resizeRafId = null;
        }
        if (resizeTimerId !== null) {
          clearTimeout(resizeTimerId);
          resizeTimerId = null;
        }
        if (renderer) {
          minimapDragging = false;
          setTargetingMode(null);
          audio.updateMovement([], playerFaction, null, false);
          resetFieldPreviews();
          renderer.suspended = true;
          renderer._onBlur();
        }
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
    planForce(faction, ids) {
      if (operation || closeHQ) return;
      if (isAxle) return;
      if (mode === 'mp' && mp.ws && hasMatch && !briefingOpen && !state.done) return;
      if (mp.ws) disconnectMp();
      if (hasMatch && !savedSession) savedSession = {playerFaction, mode};
      playerFaction = faction;
      forceDraft = [...ids];
      openPlanner('ai');
    },
    startQuickBattle() {
      if (operation || closeHQ) return;
      mode = 'ai';
      startNewMatch();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLive();
      guard.release();
      clearTimeout(deployNoticeTimer);
      closeHQ?.();
      viewer?.cancel();
      viewer = null;
      verification?.cancel();
      verification = null;
      isActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (resizeRafId) {
        cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
      if (resizeTimerId !== null) {
        clearTimeout(resizeTimerId);
        resizeTimerId = null;
      }
      document.removeEventListener('pointerdown', dismissFormations);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pagehide', autoSave);
      clearStrafeDrag();
      window.removeEventListener('pointermove',aimStrafe);
      window.removeEventListener('pointerup',releaseStrafe);
      window.removeEventListener('pointercancel',clearStrafeDrag);
      window.removeEventListener('blur',clearStrafeDrag);
      window.removeEventListener('pointermove', dragMap);
      window.removeEventListener('pointerup', releaseMap);
      window.removeEventListener('pointercancel', releaseMap);
      window.removeEventListener('blur', releaseMap);
      uiAbort?.abort();
      hudRects.dispose();
      disconnectMp();
      reconReveal?.dispose?.();
      reconReveal = null;
      renderer?.dispose?.();
      renderer = null;
      audio?.dispose?.();
      selectedUnitIds.clear();
      controlGroups.clear();
      pinAlerts.clear();
      visibleContacts.clear();
      plan.drain();
      committed.clear();
      radioFeed.length = 0;
      minimapFlashes.length = 0;
      state = null;
      activeReplay = null;
      lastFinishedReplay = null;
      bookmark = null;
      returnReport = null;
      for (const el of rootEl.querySelectorAll('*')) {
        if (el.onclick) el.onclick = null;
        if (el.oninput) el.oninput = null;
        if (el.onchange) el.onchange = null;
        if (el.onkeydown) el.onkeydown = null;
      }
      briefingModalEl.replaceChildren();
      aarModalEl.replaceChildren();
      inspectorEl.replaceChildren();
      roster.replaceChildren();
      vlBarEl.replaceChildren();
      timelineEl.replaceChildren();
      cmdBarEl.replaceChildren();
      radioFeedEl.replaceChildren();
      hud.replaceChildren();
      canvasHostEl.replaceChildren();
      rootEl.replaceChildren();
    }
  };
}
