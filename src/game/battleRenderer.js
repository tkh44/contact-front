import { bindTerrainChannels, terrainChannels } from './terrainPack.js';
import { crossingSites, crossingStatus } from './campaignHud.js';
import { hudPath } from './hudClip.js';
import { trenchAtPointer, trenchPositions, trenchSpots, trenchTeam } from './trenchOrders.js';
import { shelterCorner } from './infantryShelter.js';
import { serviceYards, townPaving, towpath } from './siverskTown.js';
import { friendlyBlastRisk } from './blastRisk.js';
import { concreteSpill, isConcreteRuin } from './rubbleSurface.js';
import { mapSurround } from './mapSurround.js';
import { buildSiverskCrossings, buildTrestleFallback } from './siverskCrossings.js';
import { buildLaurelCamp } from './laurelCamp.js';
import { roadVerge } from './roadVerge.js';
import { riverShore } from './riverShore.js';
import { buildRoadSpan, buildFootbridge } from './laurelBridges.js';
import { buildAppleRows } from './laurelOrchard.js';
import { buildLaurelCheckpoint } from './laurelCheckpoint.js';
import { buildLaurelTown, wornTracks } from './laurelTown.js';
import { buildLaurelUnderstory, clearLaurelTree } from './laurelUnderstory.js';
import { buildLaurelMotorCourt } from './laurelMotorCourt.js';
import { movementPreview, assaultRoutePreview } from './movementPreview.js';
import { flagAt, previewOrders } from './objectiveOrders.js';
import { scenerySkin } from './modelSkins.js';
import { villageHouse, motelHouse, dressHouse, dressFlats } from './village.js';
import { siverskCottage, dressPanelBlock, dressGranary } from './architecture.js';
import { fractureExterior, restoreExterior, fallenMasonry } from './architectureDamage.js';
import { buildingDamageStage } from './buildingDamage.js';
import { garrisonSite, isPostId } from './garrison.js';
import { dressProp, updatePropDetail } from './propVariants.js';
import { drawMissileWarnings } from './missileAlerts.js';
import { drawGarrison } from './garrisonView.js';
import { interior, masonryDebris } from './buildingInterior.js';
import { bunkerInterior, syncBunkerDamage, BUNKER_FLOOR } from './bunkerInterior.js';
import { eastBastion } from './eastBastion.js';
import { drawSmokedDeck, tacticalPreview, plannedRoutes, drawSetupZoneOverlay, drawDeployPreview, drawTransportHoverOverlay } from './tacticalPreview.js';
import { loadModel, textureSource } from '../assetSource.js';
// CONTACT FRONT: THE LAST SPAN — Three.js WebGL2 Battlefield Renderer, Custom GLSL Shaders & Tactical RTT Controls
// Owns 960m × 640m Siversk Steel Bridge 3D terrain, animated river water, async 1K PBR .glb pool,
// dynamic roof cutaways & forest canopy fade, individual soldier/turret rendering, projected HUD plates,
// and volumetric FBM HDR bloom combat VFX.

import * as THREE from 'three';
import { createTerrainCache } from './terrainCache.js';
import { installLightingLab } from './lightingLab.js';
import { buildWestProng, bedSampler } from './westProng.js';
import { craterGround, fitRing, installRingHeights, ringHeightShader } from './craterGround.js';
import { impactBowl } from './impactBowl.js';
import { Environment } from './atmosphere.js';
import { aidStation, arrivalRate, settleCover } from './unitLife.js';
import { BattlefieldAtmosphere, FBM_GLSL } from './battlefieldAtmosphere.js';
import { CombatVfxBank } from './combatVfx.js';
import { RadioChatter, drawRadioChatterTicker } from './radioChatter.js';
import { fireProblem, fireDelay } from './fireFeedback.js';
import { markRun } from './strafeAim.js';
import { airPlan, drawRun, showStrike, passLabel } from './airSupport.js';
import { syncAircraft, disposeAircraft } from './aircraft.js';
import { strikeProfile } from './strikeProfile.js';
import { drawUnitPlates, placePlate } from './unitPlates.js';
import { vehicleAssaultPreview, combatContacts, drawEngagements, drawFieldMap, drawFireLanes, mortarPreview, visibleEnemy } from './fieldMap.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as MapData from './mapData.js';
import { worldVisibility } from './worldVisibility.js';
import { StaticShadowCache } from './shadowCache.js';
import { AssetPriorityLoader, classifyAssetTier, createPriorityGltfFetcher } from './assetPriority.js';
import { convoyLocation } from './convoyPanel.js';
import { mapId, isOrchard, isAxle, isLaurelGate } from './scenario.js';
import { fuelTruck, churchExterior } from './axleModels.js';
import { parkLorry } from './motorPool.js';
import { addAxleLandscape, drawConvoyRoad, blastMask } from './axleLandscape.js';
import { earthworkGrid, dressEarthworks } from './earthworkModels.js';
import { buildGristmill } from './laurelGristmill.js';
import { buildWindmill } from './windmill.js';
import { addRiparianDetails } from './riparian.js';
import { bakeHousePlots } from './housePlots.js';
import { clearPlantingSite } from './hedges.js';
import { fieldMap, harvestShader, clearTreeMargins } from './farmland.js';
import { addFarmProps } from './farmProps.js';
import { addSettlement } from './settlement.js';
import { boardingLift, rampSlot } from './rampMotion.js';
import { crewRole } from './crewWeapons.js';
import { makeCrewWeapon, placeCrewWeapon, crewStation, muzzleWorld } from './crewWeaponModels.js';
import { contactAssaultPreview } from './operationsMap.js';
import { burnAge } from './fieldFires.js';
import { occupiedSeats, isInsideBuilding, getUnitDefinition, shotBlockPoint, fireSolution, RELAY_FIRE_SECONDS, SIM_TICK_RATE } from './simCore.js';
import { placeTrees, buildWoodland, buildHedgerows, buildWorldDressing, createWoodlandKit, prepareMarch, prepareCrawl, setStride, watchSector, tacticalModelScale, fitSpecialistKit, fitVehicleStores } from './worldModels.js';
import { createFrameUbo } from './frameUbo.js';
import { VillageBatches } from './villageBatches.js';
import { BaseBatches } from './baseBatches.js';
import { UnitLod } from './unitLod.js';
import { EquipmentBatches, UnitLayer } from './liveQuality.js';
import { trackRigMatrices } from './rigMatrices.js';
import { worldScale } from './resolution.js';
import { ModelQuality, liveScenery, sceneryHeight } from './modelQuality.js';
import { parkWalls, parkRails } from './scenerySites.js';
import { syncWarDamage } from './warDamage.js';
import { TreeImpostorSystem } from './treeImpostors.js';
import { seatVehicle } from './vehicleSuspension.js';
import { syncWear, ventEngine } from './vehicleWear.js';
import { rigVehicle, moveVehicle, fireGun, trainRoof, vehicleDust } from './vehicleMotion.js';
import {
  extractSoldierRigTemplate, createSoldierRig, updateSoldierRig, getMuzzleWorldPosition,
  disposeSoldierRig, disposeRoleKitCache, updateSquadFrustum, isSquadInFrustum, SQUAD_FRUSTUM_RADIUS
} from './soldierRig.js';
import {
  batchStaticProps, freezeStaticMatrices, prepareCanopyMeshes, setCanopyFade, precompileSceneAsync
} from './renderBatching.js';
import { attachModelDecoders } from './modelDecoders.js';

// Campaign chapters may revisit a known landscape or supply their own landmarks.
const { landscapeId = mapId, landscapeScreens, houseStyle } = MapData;
const hasRiver = !isOrchard && !isAxle;
const hasSiverskRiver = hasRiver && !isLaurelGate;
const DEFAULT_BOUNDS = { minX: -480, maxX: 480, minZ: -320, maxZ: 320, width: 960, depth: 640 };

function getMapBounds() {
  return MapData.MAP_BOUNDS || DEFAULT_BOUNDS;
}

function getRiverCenterZ(x) {
  return typeof MapData.getRiverZCenter === 'function'
    ? MapData.getRiverZCenter(x)
    : Math.sin((x / 312) * Math.PI) * 14.0;
}

function getRiverHalfW(x) {
  return typeof MapData.getRiverHalfWidth === 'function'
    ? MapData.getRiverHalfWidth(x)
    : 35.0 + 2.5 * Math.cos(x * 0.016);
}

function getGroundY(x, z) {
  if (typeof MapData.getGroundElevationAt === 'function') {
    return MapData.getGroundElevationAt(x, z);
  }
  if (typeof MapData.getElevationAt === 'function') {
    const onBridge = Math.abs(x) <= 10 && Math.abs(z) <= 46;
    return onBridge ? -2.0 : MapData.getElevationAt(x, z);
  }
  return 0;
}

function getSurfaceY(x, z) {
  if (typeof MapData.getElevationAt === 'function') {
    return MapData.getElevationAt(x, z);
  }
  if (Math.abs(x) <= 10 && Math.abs(z) <= 46) return 4.5;
  return getGroundY(x, z);
}

function getTerrainKind(x, z) {
  if (typeof MapData.getTerrainTypeAt === 'function') {
    return MapData.getTerrainTypeAt(x, z);
  }
  if (Math.abs(x) <= 10 && Math.abs(z) <= 46) return 'bridge';
  if (Math.abs(z - getRiverCenterZ(x)) <= getRiverHalfW(x)) return 'water';
  return 'field';
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// earthworkGrid emits triangles in map-row order. Trim invisible runs
// from either end of the existing index buffer, keeping a single draw and
// the original triangle order, including the fans at subdivision seams.
function trimTerrainDraw(mesh) {
  const geo = mesh.geometry;
  const indices = geo.index.array;
  const positions = geo.attributes.position.array;
  const boxes = [], offsets = [];
  const point = new THREE.Vector3();
  let box, originX;
  for (let i = 0; i < indices.length; i += 3) {
    // Keep each run local even when the next row wraps back across the map.
    const x = positions[indices[i] * 3];
    if (!box || Math.abs(x - originX) > 64) {
      box = new THREE.Box3();
      boxes.push(box);
      offsets.push(i);
      originX = x;
    }
    for (let j = i; j < i + 3; j++) box.expandByPoint(point.fromArray(positions, indices[j] * 3));
  }
  offsets.push(indices.length);
  for (const bounds of boxes) bounds.expandByScalar(.01);
  const clip = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    // Use the final view, including shake and the offset briefing camera.
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    let first = 0, end = boxes.length;
    while (first < end && !frustum.intersectsBox(boxes[first])) first++;
    while (end > first && !frustum.intersectsBox(boxes[end - 1])) end--;
    geo.setDrawRange(offsets[first], offsets[end] - offsets[first]);
  };
  mesh.onAfterRender = () => geo.setDrawRange(0, Infinity);
}

// Three caches instance bounds. Refresh them only on matrix edits so the
// rings and contact shadows follow scattered, crawling and fallen soldiers.
function updateBaseInstances(mesh, count) {
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function soldierPinned(u, motion) {
  return u.moraleState === 'Pinned' || u.moraleState === 'Panicked' || motion.animStance === 'pinned';
}

// A station owns its own watch cycle. Keep boots on the simulation's slot
// and let the head and shoulders search a small part of its assigned arc.
// A muzzle event belongs to one member, not the squad's reveal timer.
function stationStance(u, m) {
  if (m.firePulse > 0) return 'crouch_aim';
  if (m.afterBurst > 0) return m.afterBurst > .72 ? 'crouch_aim' : 'crouch_idle';
  const t = (m.watchTime + 9*m.watchPhase) % 9;
  const pressure = u.suppression || 0;
  if (pressure > 14 && t < Math.min(2.8,pressure*.055)) return 'duck';
  if (m.station === 0 && pressure < 20 && t < 7.7) return 'idle';
  if (m.station === 1 || (m.station === 2 && t > 5.5)) return 'crouch_aim';
  if (m.station === 3 && pressure < 12 && t > 4.3) return 'idle';
  return 'crouch_idle';
}

function soldierStance(rec, motion, speed) {
  // A pinned man may still be closing the last metres to his station.
  // The duck clip has planted feet. Crawl until the actual display motion
  // settles rather than sliding that frozen pose across the ground.
  if (motion.animStance === 'pinned' && !rec.piece && !rec.inBuilding &&
      speed > .35 && !rec.unitData.boardFile) return 'crawl';
  if (motion.station != null && !soldierPinned(rec.unitData,motion)) {
    if (speed > .35) return 'walk';
    return stationStance(rec.unitData,motion);
  }
  if (motion.serving && speed < .35 && !soldierPinned(rec.unitData,motion)) return 'crew';
  const stance = motion.animStance;
  if (stance) {
    if ((stance === 'idle' || stance === 'crouch') && speed > .35) return speed >= 2.75 ? 'sprint' : 'walk';
    return stance;
  }
  // The legacy prone pose also represents suppression, which has its own clip.
  if (soldierPinned(rec.unitData, motion)) return 'pinned';
  if (motion.serving || rec.activePose === 'crouched') return 'crouch';
  if (rec.activePose === 'march') return rec.unitData.pose === 'sprint' ? 'sprint' : 'walk';
  return rec.activePose === 'prone' ? 'crawl' : 'idle';
}

function syncSoldierPose(rig, rec, m, alive, initial, paused) {
  const stance = soldierStance(rec, m, 0);
  const pinned = soldierPinned(rec.unitData, m);
  const changed = m.poseStance !== stance || m.pinned !== pinned || m.alive !== alive;
  m.poseStance = stance;
  m.pinned = pinned;
  m.alive = alive;
  // A live stance change must finish blending even if the camera pans away.
  if (changed && !initial && !paused) {
    m.poseUntil = rig.mixer.time + rig._lodAccumDt + rig.crossfadeSeconds;
  }
  // Repeated paused syncs must preserve the current stride, aim and recoil.
  if (!initial && !(paused && changed)) return;
  const previous = rig.currentClip;
  updateSoldierRig(rig, { stance, speed: 0, firing: false, pinned, alive, aimYaw: 0, dt: 0, resample: true, inBuilding:rec.inBuilding });
  // A zero-delta mixer cannot advance a fade. Sample the requested first frame.
  if (alive && (previous !== rig.currentClip || (initial && m.station != null))) {
    rig.mixer.stopAllAction();
    const action = rig.actions.get(rig.currentClip);
    if (m.station != null) action.time = m.watchPhase * action.getClip().duration;
    action.play();
    rig.mixer.update(0);
  }
}

function placeFallenSoldier(slot, m, root) {
  // Counter the moving parent so the casualty stays where it fell.
  slot.position.set(m.wx - root.x, m.wy - root.y, m.wz - root.z);
}

function launcherMuzzle(shooter) {
  if (!shooter?.root.visible) return null;
  const gunner = shooter.soldierRigs?.find(r=>r.launcher?.visible && r.root.visible);
  return gunner?.launchTip.getWorldPosition(new THREE.Vector3());
}

function firingSoldierIndex(rec, event, x, z) {
  const soldiers = rec.unitData.soldiers;
  // A burst can alternate among more openings than there are fireteams.
  // Recoil belongs to a soldier on that wall, even after roster losses.
  const atPort = rec.inBuilding && rec.unitData.windowPorts?.length && event.type==='MUZZLE_FLASH';
  let best = -1, nearest = Infinity, foundMG = false;
  for (let i = 0; i < rec.soldierRigs.length; i++) {
    const soldier = soldiers?.[i];
    const rig = rec.soldierRigs[i];
    if (soldier?.alive === false || !rig.root.visible) continue;
    if (i === event.soldierIndex && (!atPort || event.sniper)) return i;
    if (rig.launcher?.visible || rig.visualRole === 'crew') continue;
    const mg = !atPort && event.weaponKind === 'mg' && rig.role === 'mg';
    if (foundMG && !mg) continue;
    const wx = soldier?.worldX ?? rec.root.position.x + rig.root.position.x;
    const wz = soldier?.worldZ ?? rec.root.position.z + rig.root.position.z;
    const distance = Math.hypot(wx - x, wz - z);
    if (mg === foundMG && distance >= nearest) continue;
    best = i;
    nearest = distance;
    foundMG = mg;
  }
  return best;
}

function factionPalette(faction) {
  if (faction === 'severia') {
    return {
      primaryHex: 0xe04242,
      css: '#e85252',
      cssBg: 'rgba(64, 18, 20, 0.86)',
      hull: 0x344634,
      era: 0x263527,
      uniform: 0x2e4230,
      gear: 0x202d22,
      tracerR: 2.55,
      tracerG: 0.92,
      tracerB: 0.58
    };
  }
  return {
    primaryHex: 0xf2bf30,
    css: '#f4c538',
    cssBg: 'rgba(54, 44, 14, 0.86)',
    hull: 0x555b3e,
    era: 0x454a32,
    uniform: 0x5c5b3e,
    gear: 0x46442f,
    tracerR: 2.65,
    tracerG: 2.05,
    tracerB: 0.92
  };
}

// Lightweight Canvas2D 3D fallback if WebGL is completely unavailable in headless browser environments
class SoftwareBattleRenderer {
  constructor(canvas) {
    this.domElement = canvas;
    this.ctx = canvas.getContext('2d');
    this.pixelRatio = 1;
    this.width = 960;
    this.height = 600;
    this.shadowMap = { enabled: false, type: THREE.PCFShadowMap };
    this.capabilities = { maxTextureSize: 2048, getMaxAnisotropy: () => 1 };
    this._vp = new THREE.Matrix4();
    this._p = new THREE.Vector4();
    this._owner = null;
  }

  setOwner(owner) {
    this._owner = owner;
  }

  getContext() {
    return {
      isSoftwareFallback: true,
      isContextLost: () => !this.ctx,
      getError: () => 0
    };
  }

  setPixelRatio(pr) {
    this.pixelRatio = clamp(pr || 1, 0.5, 2);
  }

  setSize(w, h, updateStyle = false) {
    this.width = Math.max(1, Math.round(w));
    this.height = Math.max(1, Math.round(h));
    const bw = Math.max(1, Math.round(this.width * this.pixelRatio));
    const bh = Math.max(1, Math.round(this.height * this.pixelRatio));
    if (this.domElement.width !== bw) this.domElement.width = bw;
    if (this.domElement.height !== bh) this.domElement.height = bh;
    if (updateStyle) {
      this.domElement.style.width = `${this.width}px`;
      this.domElement.style.height = `${this.height}px`;
    }
  }

  _proj(x, y, z, out) {
    const p = this._p.set(x, y, z, 1).applyMatrix4(this._vp);
    if (p.w <= 0.01) return false;
    const inv = 1 / p.w;
    out[0] = (p.x * inv * 0.5 + 0.5) * this.width;
    out[1] = (0.5 - p.y * inv * 0.5) * this.height;
    out[2] = p.w;
    return true;
  }

  render(scene, camera) {
    const ctx = this.ctx;
    if (!ctx) return;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this._vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    const W = this.width;
    const H = this.height;
    ctx.save();
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    drawFieldMap(ctx, this._owner, this._proj.bind(this), W, H);
    ctx.restore();
  }

  dispose() {
    this._owner = null;
  }
}

export class BattleRenderer {
  constructor(canvas, callbacks = {}, {explore=false, spectator=false, hud=null, conditions=null} = {}) {
    this.spectator = spectator;
    this.exploring = explore;
    this.canvas = canvas;
    this.callbacks = callbacks || {};
    this._coverSpotProvider = typeof callbacks.getCoverSpots === 'function' ? callbacks.getCoverSpots : null;

    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    // Core view state
    this.renderStyle = 'pbr'; // 'pbr' | 'cc2'
    this.cutawayAll = false;
    this.playerFaction = 'orelia';
    this.targetingMode = null;
    this.selectedUnitIds = new Set();
    this._latestState = null;
    this._staticWorldBuilt = false;

    // Progressive WebGL2 context acquisition (copied & hardened from Studio3D for dual-GPU AMD Linux/Wayland)
    const { renderer, isWebGL, fallbackReason } = this._createRenderer(canvas);
    this.renderer = renderer;
    this.isWebGL = isWebGL;
    this.usingFallbackRenderer = !isWebGL;
    this.webglFallbackReason = fallbackReason;

    if (this.isWebGL) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if (typeof this.renderer.setOwner === 'function') {
      this.renderer.setOwner(this);
    }

    // Scene & atmospheric autumn mist
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(isLaurelGate ? 0x222c36 : 0x181e24);
    this.scene.fog = new THREE.FogExp2(isLaurelGate ? 0x7b8fa1 : 0xb7b4a6, isLaurelGate ? 0.00084 : hasSiverskRiver ? 0.00033 : 0.00041);

    // RoomEnvironment PBR IBL
    this._pmrem = null;
    this._envRT = null;
    if (this.isWebGL) {
      this._buildEnvironmentIBL();
    }

    // Steep Close Combat Diorama Cameras:
    // 'pbr' -> 32° FOV perspective with a steeper pitch at high altitude
    // 'cc2' -> orthographic camera with a quantized buffer
    this.perspCamera = new THREE.PerspectiveCamera(32, 16 / 9, 1.5, 1100);
    this.orthoCamera = new THREE.OrthographicCamera(-80, 80, 45, -45, 1.5, 1100);
    this.activeCamera = this.perspCamera;

    // Camera rig parameters
    this.camTarget = new THREE.Vector3(0, 2.0, 80);
    this._desiredCamTarget = new THREE.Vector3(0, 2.0, 80);
    this.camHeight = 96;
    this._desiredCamHeight = 96;
    this.camPitch = THREE.MathUtils.degToRad(48);
    this.camYaw = Math.PI / 5;
    this._desiredYaw = this.camYaw;
    this._plateHits = [];
    this._pickBox = new THREE.Box3();
    this.inMenu = false;
    this.suspended = false;

    // Post-processing (EffectComposer + UnrealBloomPass + OutputPass), allocated lazily on active fire/bloom
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.outputPass = null;
    this._composerRT = null;
    this._bloomIdleSec = 0;
    this._bufW = 0;
    this._bufH = 0;

    // Async GLTFLoader, camera-first tiered priority queue & smart normalized model pool
    this.gltfLoader = new GLTFLoader();
    this._gltfPromises = new Map();
    this._sharedTextureCache = new Map();
    this._assetPriority = new AssetPriorityLoader({ mapId: landscapeId ?? mapId, paceTier2: this.isWebGL });
    this._priorityFetchGltf = createPriorityGltfFetcher(this.gltfLoader, loadModel);
    this._modelSettles = [];
    this._soldierTemplates = new Map(); // key: `${faction}_${pose}` -> THREE.Object3D[]
    this._soldierRigTemplates = new Map();
    this._modelDecoders = attachModelDecoders(this.gltfLoader, this.renderer);

    // Scene layer groups
    this.worldGroup = new THREE.Group();
    this.destructibleGroup = new THREE.Group();
    this.buildingsGroup = new THREE.Group();
    this.forestsGroup = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.vlsGroup = new THREE.Group();
    this.unitsGroup = new THREE.Group();
    // These container transforms stay at identity. Otherwise Three forces a
    // world matrix multiply through even the frozen terrain on every frame.
    for (const fixed of [this.scene, this.worldGroup, this.forestsGroup, this.propsGroup]) {
      fixed.matrixAutoUpdate = false;
    }
    if (this.isWebGL && !this.exploring) {
      this._equipment = new EquipmentBatches(this.unitsGroup);
      if (this.renderer.extensions.has('WEBGL_multi_draw')) this._village=new VillageBatches(this.buildingsGroup);
      this._bases = new BaseBatches(this.unitsGroup);
      this._unitLod = new UnitLod(this.unitsGroup);
      this.scene.onBeforeRender = (_,scene,camera) => {
        this._unitLod.update(this,camera);
        this._equipment.update(camera);
        this._bases.update(this);
        this._village?.update(this);
      };
      this.scene.onAfterRender = () => {
        this._village?.restore();
        this._bases.restore();
        this._equipment.restore();
      };
    }
    this.previewGroup = new THREE.Group();
    this.smokeScreenGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    if (this.isWebGL) this._wheelDust = vehicleDust(this.vfxGroup);
    this._atmosphere = new BattlefieldAtmosphere(this.vfxGroup, this.destructibleGroup, this.scene, {
      getSurfaceY, isWebGL: this.isWebGL
    });
    this._radioChatter = new RadioChatter({emitGlobal:true,onContact:callbacks.onContact});
    this.scene.add(
      this.worldGroup,
      this.destructibleGroup,
      this.buildingsGroup,
      this.forestsGroup,
      this.propsGroup,
      this.vlsGroup,
      this.unitsGroup,
      this.previewGroup,
      this.smokeScreenGroup,
      this.vfxGroup
    );

    // Pooled dynamic entity maps
    this._buildingRecords = new Map(); // buildingId -> record
    this._forestRecords = new Map(); // forestId -> { group, apron, canopyMeshes, x, z, radius, faded }
    this._propRecords = new Map(); // propId -> THREE.Group
    this._vlRecords = new Map(); // vlId -> { group, ringMat, fillMat, beaconMat, gemMesh, vl }
    this._unitRecords = new Map(); // unitId -> record
    this._smokeRecords = new Map(); // smokeId -> { group, puffs[], x, z, radius }
    this._projectileRecords = new Map(); // projId -> { mesh, contrailTimer }
    this._simCraterRecords = new Map(); // craterId -> THREE.Group
    this._trackRutItems = []; // legacy compat; live ruts stored in _trackRutPool InstancedMesh
    this._trackRutPool = null;
    this._trackRutCursor = 0;
    this._trackRutCount = 0;
    this._craterClodPool = null;
    this._craterClodHandles = [];
    this._poolDummy = new THREE.Object3D();

    // VFX & pooled dynamic blast PointLights (4 lights so simultaneous bridge/town blasts light up facades & girders!)
    this.vfxItems = [];
    this.shakeIntensity = 0;
    this._consumedEvents = new WeakSet();
    this._blastLights = [];
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xff8a30, 0, 44, 2.0);
      pl.position.set(0, -50, 0);
      this.scene.add(pl);
      this._blastLights.push({
        light: pl,
        active: false,
        age: 0,
        duration: 2.1,
        peak: 110,
        basePos: new THREE.Vector3()
      });
    }
    this._combatVfx = new CombatVfxBank(this.vfxGroup, this.smokeScreenGroup, this.scene, {
      getSurfaceY,
      getTerrainKind,
      isWaterSafe,
      getMapBounds,
      isWebGL: this.isWebGL
    });
    this.muzzleLight = this._combatVfx.muzzleLights[0].light;

    // Fog-of-War LOS 128×96 RGBA DataTexture (RGBAFormat works in both WebGL2 & WebGL1 with 0 GL errors!)
    this._fowW = 128;
    this._fowH = 96;
    this._fowData = new Uint8Array(this._fowW * this._fowH * 4);
    for (let i = 0; i < this._fowData.length; i += 4) {
      this._fowData[i] = 215;
      this._fowData[i + 1] = 215;
      this._fowData[i + 2] = 215;
      this._fowData[i + 3] = 255;
    }
    this._fowTexture = new THREE.DataTexture(this._fowData, this._fowW, this._fowH, THREE.RGBAFormat);
    this._fowTexture.minFilter = THREE.LinearFilter;
    this._fowTexture.magFilter = THREE.LinearFilter;
    this._fowTexture.wrapS = THREE.ClampToEdgeWrapping;
    this._fowTexture.wrapT = THREE.ClampToEdgeWrapping;
    this._fowTexture.needsUpdate = true;
    this._fowAccum = 0;

    // Input, raycasting & tactical preview state
    this._keys = new Set();
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._leftDrag = null; // { startX, startY, curX, curY, active, shiftKey }
    this._panDrag = null; // { lastX, lastY }
    this._rightDrag = null; // { anchorX, anchorY, anchorZ, curX, curZ, facingYaw, targetUnitId, buildingId, coverSpots, dragged, shiftKey }
    this._hoverWorld = { x: 0, y: 0, z: 0, hoverUnitId: null, friendlyUnitId: null, buildingId: null };
    this._deployPreview = null;
    this._transportHover = null;

    // Scratch vectors (zero per-frame GC churn)
    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._tmpC = new THREE.Vector3();
    this._tmpProj = new THREE.Vector3();
    this._shakeOffset = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();

    // Build lighting, PBR terrain textures, shaders, terrain, river, bridge, tactical preview meshes, and 2D HUD overlay canvas
    this._setupLighting();
    this._frameUbo = createFrameUbo(this.renderer);
    this._treeImpostors = null;
    this._treeImpostorSourceCount = 0;
    this._initTerrainPbrTextures();
    this._initVfxShaders();
    this._buildTerrainAndRiver();
    if (typeof __LIGHTING_LAB__ !== 'undefined' && __LIGHTING_LAB__ && this.isWebGL && spectator) {
      this._lightingLab = installLightingLab(this);
    }
    if (this.isWebGL) this.environment=new Environment(this,landscapeId ?? mapId,conditions);
    if (isLaurelGate) this._buildLaurelGateCrossings();
    else if (hasRiver) this._buildCentralBridge();
    this._buildTacticalPreviewGizmos();
    if (hud) {
      this.hudCanvas = hud;
      this.hudCtx = hud.getContext('2d');
    } else this._mountHudOverlayCanvas();
    this._bindInputEvents();

    // Build initial static landmarks from MapData right away so map looks rich on frame 1
    this._ensureStaticMapEntities({
      vls: MapData.INITIAL_VLS || [],
      buildings: MapData.INITIAL_BUILDINGS || [],
      forests: MapData.INITIAL_FORESTS || [],
      props: MapData.INITIAL_PROPS || []
    });

    if (this.isWebGL) {
      const cullDressing = worldVisibility(this.worldGroup);
      const beforeRender = this.scene.onBeforeRender;
      this.scene.onBeforeRender = (renderer, scene, camera, target) => {
        beforeRender.call(scene, renderer, scene, camera, target);
        cullDressing(camera);
        this._cullProps?.(camera);
      };
    }

    // Pre-warm core unit & apartment cutaway GLBs in background
    if (this.exploring) {
      this.vlsGroup.visible = this.previewGroup.visible = false;
      this.hudCanvas.style.visibility = 'hidden';
      this._fowData.fill(255);
    } else this._prewarmCoreModels();
    if (spectator) {
      this.vlsGroup.visible = false;
      this.hudCanvas.style.visibility = 'hidden';
      this._fowData.fill(255);
      this._fowTexture.needsUpdate = true;
      if (this.isWebGL) this.renderer.info.autoReset = false;
    }

    if (this.isWebGL) {
      const adaptive = !this.exploring && new URLSearchParams(window.location.search).get('quality') !== 'full';
      if (adaptive) this._modelQuality = new ModelQuality(renderer.getContext());
      this._onContextLost = (e) => {
        this._modelQuality = null;
        e.preventDefault();
        this._contextLost = true;
        // Detach stale render-target/PMREM dispose hooks while context is lost (spec no-ops)
        // so they cannot issue cross-context GL deletes after restore.
        this._disposePostProcessing();
        this._disposeEnvironmentIBL();
        this._treeImpostors?.onContextLost();
        this._frameUbo?.onContextLost();
        if (this.sun?.shadow?.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      };
      this._onContextRestored = () => {
        this._contextLost = false;
        if (adaptive) this._modelQuality = new ModelQuality(renderer.getContext());
        this._buildEnvironmentIBL();
        this._frameUbo?.onContextRestored();
        if (this._treeImpostors) {
          this._treeImpostors.onContextRestored(this.renderer, this._getImpostorLighting(), this.camHeight);
          this._shadowCache?.invalidate?.();
        }
        if (this._fowTexture) this._fowTexture.needsUpdate = true;
        this._bufferSize = null;
        this.resize();
        this._redraw = true;
      };
      this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    }

    this._updateCameraTransform();
    this.resize();

    this._ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    if (this._ro && this.canvas.parentElement) {
      this._ro.observe(this.canvas.parentElement);
    }
    this._onWindowResize = () => this.resize();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._onWindowResize);
    }

    if (this.isWebGL) {
      // Warm up once. Even compileAsync traverses the scene synchronously,
      // so late prop replacements should use normal lazy initialization.
      precompileSceneAsync(this.renderer, this.scene, this.activeCamera);
    }

    this._lastTime = performance.now();
    this._elapsed = 0;
    this._raf = requestAnimationFrame(() => this._loop());
  }

  // Progressive WebGL context acquisition identical to battle-tested Studio3D._createRenderer
  _createRenderer(canvas) {
    const attempts = [
      () => new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }),
      () => new THREE.WebGLRenderer({ canvas, antialias: true }),
      () => new THREE.WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: false }),
      () => {
        const ctxAttrs = { alpha: false, depth: true, antialias: false, failIfMajorPerformanceCaveat: false };
        const ctx =
          canvas.getContext('webgl2', ctxAttrs) ||
          canvas.getContext('webgl', ctxAttrs) ||
          canvas.getContext('experimental-webgl', ctxAttrs);
        if (!ctx) throw new Error('WebGL context unavailable');
        return new THREE.WebGLRenderer({ canvas, context: ctx, antialias: false });
      }
    ];

    let lastErr = null;
    for (const make of attempts) {
      try {
        const renderer = make();
        if (renderer) return { renderer, isWebGL: true, fallbackReason: null };
      } catch (err) {
        lastErr = err;
      }
    }

    return {
      renderer: new SoftwareBattleRenderer(canvas),
      isWebGL: false,
      fallbackReason: lastErr ? String(lastErr.message || lastErr) : 'WebGL context unavailable'
    };
  }

  _buildEnvironmentIBL() {
    if (!this.isWebGL || !this.renderer || this._contextLost) return;
    this._disposeEnvironmentIBL();
    try {
      this._pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this._envRT = this._pmrem.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      this.scene.environment = this._envRT.texture;
      this.scene.environmentIntensity = 0.30;
      // Clear any one-time ANGLE/SwiftShader PMREM probe flag
      this.renderer.getContext?.()?.getError?.();
    } catch {
      this._pmrem = null;
      this._envRT = null;
      this.scene.environment = null;
    }
  }

  _disposeEnvironmentIBL() {
    if (this.scene && this.scene.environment === this._envRT?.texture) {
      this.scene.environment = null;
    }
    if (this._envRT) {
      this._envRT.dispose();
      this._envRT = null;
    }
    if (this._pmrem) {
      this._pmrem.dispose();
      this._pmrem = null;
    }
  }

  _ensurePostProcessing() {
    if (this.composer || !this.isWebGL || this._contextLost) return;
    this._initPostProcessing();
  }

  _disposePostProcessing() {
    if (this.bloomPass) {
      this.bloomPass.dispose?.();
      this.bloomPass = null;
    }
    if (this.outputPass) {
      this.outputPass.dispose?.();
      this.outputPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this._composerRT) {
      this._composerRT.dispose();
      this._composerRT = null;
    }
    this.renderPass = null;
    this._groundCache?.release();
    this._bloomIdleSec = 0;
  }

  releaseIdleResources() {
    this._shadowCache?.releaseIdleResources();
    this._disposePostProcessing();
    if (this.sun?.shadow?.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    if (this.sun?.shadow?.mapPass) {
      this.sun.shadow.mapPass.dispose();
      this.sun.shadow.mapPass = null;
    }
  }

  _initPostProcessing() {
    try {
      const w = Math.max(320, this._bufW || this.canvas.parentElement?.clientWidth || 960);
      const h = Math.max(240, this._bufH || this.canvas.parentElement?.clientHeight || 600);
      this._composerRT = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      });
      this.composer = new EffectComposer(this.renderer, this._composerRT);
      this.composer.setPixelRatio(1);
      this.composer.setSize(w, h);
      this.renderPass = new RenderPass(this.scene, this.activeCamera);
      // High threshold (1.85) + NaN/Inf sanitization & clamped high-pass ceiling prevents sunlit terrain/smoke strobing or full-field bloom whiteouts
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.20, 1.85);
      if (this.bloomPass.materialHighPassFilter?.fragmentShader) {
        this.bloomPass.materialHighPassFilter.fragmentShader =
          this.bloomPass.materialHighPassFilter.fragmentShader.replace(
            'vec4 texel = texture2D( tDiffuse, vUv );',
            'vec4 texel = texture2D( tDiffuse, vUv );\n\t\t\ttexel.rgb = vec3(\n\t\t\t\t( texel.r >= 0.0 && texel.r <= 65504.0 ) ? min( texel.r, 3.2 ) : 0.0,\n\t\t\t\t( texel.g >= 0.0 && texel.g <= 65504.0 ) ? min( texel.g, 3.2 ) : 0.0,\n\t\t\t\t( texel.b >= 0.0 && texel.b <= 65504.0 ) ? min( texel.b, 3.2 ) : 0.0\n\t\t\t);'
          );
        this.bloomPass.materialHighPassFilter.needsUpdate = true;
      }
      this.outputPass = new OutputPass();
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.outputPass);
    } catch {
      this._disposePostProcessing();
    }
  }

  _setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(
      isLaurelGate ? 0xabbfd1 : 0xc4d8ec,
      isLaurelGate ? 0x7d6951 : 0x3b3529,
      isLaurelGate ? 0.66 : 0.56
    );
    this.scene.add(this.hemiLight);

    // Laurel Gate: ESE 112 deg, 19 deg elevation low-warm Appalachian autumn dawn sun.
    // First light on Orchard catches the south-facing sails and the orchard rows.
    this._sunDir = (isLaurelGate
      ? new THREE.Vector3(0.877, 0.326, 0.354)
      : isAxle
        ? new THREE.Vector3(.71,.81,-.4)
        : isOrchard
          ? new THREE.Vector3(.72, .68, .54)
          : new THREE.Vector3(.79, .73, -.52)
    ).normalize();
    this.sun = new THREE.DirectionalLight(
      isLaurelGate ? 0xf0cca0 : isAxle ? 0xffe4c1 : isOrchard ? 0xffe5be : 0xffefd5,
      isLaurelGate ? 2.7 : 2.6
    );
    this.sun.position.copy(this._sunDir).multiplyScalar(240);
    this.sun.castShadow = true;

    const maxTex = this.renderer?.capabilities?.maxTextureSize || 2048;
    // Cap directional shadow map at 2048^2 (32 MB vs 128 MB at 4096^2); frustum is tightly texel-snapped to camera
    this._shadowMapSize = Math.min(maxTex, 2048);
    this.sun.shadow.mapSize.set(this._shadowMapSize, this._shadowMapSize);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 1100;
    this.sun.shadow.bias = -0.00012;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 1.8;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.rimLight = new THREE.DirectionalLight(isLaurelGate ? 0xbacde2 : 0x7a9ec4, isLaurelGate ? 0.58 : 0.52);
    this.rimLight.position.set(isLaurelGate ? -160 : -140, isLaurelGate ? 110 : 95, isLaurelGate ? -140 : -120);
    this.scene.add(this.rimLight);

    this._shadowCache = this.isWebGL
      ? new StaticShadowCache({
          renderer: this.renderer,
          sun: this.sun,
          staticGroups: [this.worldGroup, this.buildingsGroup, this.forestsGroup, this.propsGroup],
          dynamicGroups: [this.unitsGroup],
          getDynamicSubtrees: () => [this._millRotor, this._waterWheel],
          getCameraState: () => ({
            target: this.camTarget,
            frameTime: this.timeScale > 0 && !this.inMenu ? this._lastTime : undefined,
            height: this.camHeight,
            sunDir: this._sunDir,
            mapSize: this._shadowMapSize
          }),
          getStaticSources: () => ({
            worldGroup: this.worldGroup,
            bridgeGroup: this.bridgeGroup,
            buildingsGroup: this.buildingsGroup,
            forestsGroup: this.forestsGroup,
            propsGroup: this.propsGroup,
            buildingRecords: this._buildingRecords,
            forestRecords: this._forestRecords,
            woodlandScreens: this._woodlandScreens
          })
        })
      : null;
  }

  // Updates directional shadow frustum to tightly track camera target & zoom height (texel-snapped for zero shimmer!)
  _updateShadowFrustum() {
    if (!this.sun) return;
    if (this._shadowCache?.updateFrustum(this.camTarget, this.camHeight, this._sunDir, this._shadowMapSize)) return;
    const span = clamp(this.camHeight * 1.10, 17, 495);
    const texelWorld = (span * 2) / this._shadowMapSize;
    const snapX = Math.round(this.camTarget.x / texelWorld) * texelWorld;
    const snapZ = Math.round(this.camTarget.z / texelWorld) * texelWorld;

    this.sun.target.position.set(snapX, this.camTarget.y, snapZ);
    this.sun.target.updateMatrixWorld();
    this.sun.position.set(
      snapX + this._sunDir.x * 540,
      this.camTarget.y + this._sunDir.y * 540,
      snapZ + this._sunDir.z * 540
    );

    const sc = this.sun.shadow.camera;
    if (Math.abs(sc.right - span) > 1.5) {
      sc.left = -span;
      sc.right = span;
      sc.top = span;
      sc.bottom = -span;
      sc.updateProjectionMatrix();
    }
  }

  invalidateShadowCache(reason = 'manual') {
    this._shadowCache?.invalidate(reason);
  }

  // ============================================================================
  // SEAMLESS 1K PBR TERRAIN TEXTURE POOL + PROCEDURAL SEED + ASYNC HOT-UPGRADE
  // ============================================================================

  _initTerrainPbrTextures() {
    const hwAniso = this.isWebGL ? (this.renderer.capabilities.getMaxAnisotropy?.() ?? 1) : 1;
    const maxAniso = Math.max(1, Math.min(8, hwAniso));

    const makeCanvas = (size = 256) => {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      return c;
    };

    const configRepeatTex = (tex, isSrgb = false) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    // Organic radial FBM-feathered alpha mask so craters, rubble aprons & forest floors have zero hard circle edges
    const createFeatherAlphaTex = () => {
      const c = makeCanvas(256);
      if (!c) return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(256, 256);
      const d = img.data;
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const nx = (x / 255) * 2 - 1;
          const ny = (y / 255) * 2 - 1;
          const r = Math.hypot(nx, ny);
          const ang = Math.atan2(ny, nx);
          const lobe =
            0.09 * Math.sin(ang * 5 + 1.1) +
            0.06 * Math.cos(ang * 9 - 0.7) +
            0.04 * Math.sin(ang * 15 + 2.3);
          const alpha = clamp(1 - (r + lobe - 0.56) / 0.4, 0, 1);
          const smooth = alpha * alpha * (3 - 2 * alpha);
          const v = Math.round(smooth * 255);
          const idx = (y * 256 + x) * 4;
          d[idx] = v;
          d[idx + 1] = v;
          d[idx + 2] = v;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.needsUpdate = true;
      return t;
    };

    // Small provisional maps keep the first frame inexpensive (albedo + normal + roughness + packed normRough)
    const createSeedSet = (kind) => {
      const sz = 96;
      const albC = makeCanvas(sz);
      const nrmC = makeCanvas(sz);
      const rghC = makeCanvas(sz);
      const nrC = makeCanvas(sz);

      if (!albC) {
        const one = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
        const flatNr = new THREE.DataTexture(new Uint8Array([128, 128, 210, 255]), 1, 1, THREE.RGBAFormat);
        return { albedo: one, normal: flatNr, roughness: one, normRough: flatNr };
      }

      const aCtx = albC.getContext('2d');
      const nCtx = nrmC.getContext('2d');
      const rCtx = rghC.getContext('2d');
      const nrCtx = nrC.getContext('2d');

      const aImg = aCtx.createImageData(sz, sz);
      const nImg = nCtx.createImageData(sz, sz);
      const rImg = rCtx.createImageData(sz, sz);
      const nrImg = nrCtx.createImageData(sz, sz);
      const hMap = new Float32Array(sz * sz);
      const roughArr = new Float32Array(sz * sz);

      // Periodic deterministic hash for seamless procedural seed relief
      const hashP = (ix, iy, s) => {
        const wx = ((ix % s) + s) % s;
        const wy = ((iy % s) + s) % s;
        const n = Math.sin(wx * 127.1 + wy * 311.7) * 43758.5453;
        return n - Math.floor(n);
      };
      const pNoise = (u, v, freq) => {
        const x = u * freq;
        const y = v * freq;
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const a = hashP(ix, iy, freq);
        const b = hashP(ix + 1, iy, freq);
        const c = hashP(ix, iy + 1, freq);
        const d = hashP(ix + 1, iy + 1, freq);
        return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
      };

      for (let py = 0; py < sz; py++) {
        const v = py / sz;
        for (let px = 0; px < sz; px++) {
          const u = px / sz;
          const idx = py * sz + px;
          const i4 = idx * 4;
          const n1 = pNoise(u, v, 6);
          const n2 = pNoise(u, v, 18);
          const n3 = pNoise(u, v, 54);

          let r = 80;
          let g = 80;
          let b = 76;
          let h = n2 * 0.5 + n3 * 0.5;
          let rough = 0.86;

          if (kind === 'asphalt') {
            const puddle = clamp((n1 * 0.65 + n2 * 0.35 - 0.58) * 4.2, 0, 1);
            const base = 42 + n3 * 22 + n2 * 10;
            r = base * (1 - puddle * 0.35);
            g = (base + 2) * (1 - puddle * 0.33);
            b = (base + 6) * (1 - puddle * 0.28);
            h = n3 * 0.45 * (1 - puddle * 0.85);
            rough = 0.84 - puddle * 0.64;
          } else if (kind === 'cobblestone') {
            const gx = (u * 12) % 1;
            const gy = (v * 16 + (Math.floor(u * 12) % 2) * 0.5) % 1;
            const crown = Math.min(gx, 1 - gx, gy, 1 - gy);
            const stone = clamp((crown - 0.08) * 6.5, 0, 1);
            const sv = hashP(Math.floor(u * 12), Math.floor(v * 16), 32);
            r = 34 + stone * (46 + sv * 26) + n3 * 10;
            g = 33 + stone * (44 + sv * 22) + n3 * 10;
            b = 32 + stone * (42 + sv * 18) + n3 * 10;
            h = stone * 0.82 + n3 * 0.18;
            rough = stone > 0.3 ? 0.56 + n2 * 0.22 : 0.32;
          } else if (kind === 'mudroad') {
            const rutL = Math.exp(-(((u - 0.28) * 9.5) ** 2));
            const rutR = Math.exp(-(((u - 0.72) * 9.5) ** 2));
            const rut = clamp(rutL + rutR, 0, 1);
            const cleat = (Math.sin(v * Math.PI * 36) * 0.5 + 0.5) * rut;
            const waterInRut = clamp(rut * (0.55 + n1 * 0.6) - 0.35, 0, 1);
            r = 68 - rut * 22 + n2 * 18 + cleat * 8;
            g = 54 - rut * 18 + n2 * 15 + cleat * 6;
            b = 40 - rut * 12 + n2 * 11 + cleat * 4;
            h = 0.65 - rut * 0.52 + cleat * 0.24 + n3 * 0.18;
            rough = 0.88 - waterInRut * 0.68;
          } else if (kind === 'forest') {
            const leaf = clamp((n3 - 0.62) * 3.8, 0, 1);
            const moss = clamp((n1 - 0.48) * 2.4, 0, 1);
            r = 58 + moss * -14 + leaf * 115 + n2 * 20;
            g = 52 + moss * 22 + leaf * 76 + n2 * 18;
            b = 32 + moss * -6 + leaf * 14 + n2 * 10;
            h = n2 * 0.55 + n3 * 0.45 + leaf * 0.2;
            rough = 0.86 + n3 * 0.1;
          } else if (kind === 'rubble') {
            const dx = u - 0.5;
            const dy = v - 0.5;
            const rad = Math.hypot(dx, dy) * 2;
            const bowl = clamp(1 - rad / 0.65, 0, 1);
            const berm = Math.exp(-(((rad - 0.62) * 5.2) ** 2));
            const brick = clamp((n3 - 0.72) * 4.5, 0, 1) * (1 - bowl * 0.7);
            r = (66 + berm * 34 - bowl * 42 + brick * 68 + n2 * 22);
            g = (60 + berm * 28 - bowl * 38 + brick * 22 + n2 * 20);
            b = (54 + berm * 22 - bowl * 34 + brick * 14 + n2 * 18);
            h = 0.45 - bowl * 0.42 + berm * 0.48 + n3 * 0.28;
            rough = 0.92 - bowl * 0.18;
          } else {
            // river normal ripples
            r = 28;
            g = 44;
            b = 52;
            h = n2 * 0.6 + n3 * 0.4;
            rough = 0.15;
          }

          hMap[idx] = h;
          roughArr[idx] = clamp(rough, 0.08, 0.98);
          aImg.data[i4] = clamp(Math.round(r), 0, 255);
          aImg.data[i4 + 1] = clamp(Math.round(g), 0, 255);
          aImg.data[i4 + 2] = clamp(Math.round(b), 0, 255);
          aImg.data[i4 + 3] = 255;

          const rv = Math.round(roughArr[idx] * 255);
          rImg.data[i4] = rv;
          rImg.data[i4 + 1] = rv;
          rImg.data[i4 + 2] = rv;
          rImg.data[i4 + 3] = 255;
        }
      }

      // Compute seamless wrapped tangent-space normal + packed normRough (R=nx, G=ny, B=rough)
      const strength = kind === 'cobblestone' || kind === 'rubble' ? 3.4 : 2.6;
      for (let py = 0; py < sz; py++) {
        const ym = ((py - 1 + sz) % sz) * sz;
        const yp = ((py + 1) % sz) * sz;
        const y0 = py * sz;
        for (let px = 0; px < sz; px++) {
          const xm = (px - 1 + sz) % sz;
          const xp = (px + 1) % sz;
          const dhx = (hMap[y0 + xp] - hMap[y0 + xm]) * strength;
          const dhy = (hMap[yp + px] - hMap[ym + px]) * strength;
          const invL = 1 / Math.hypot(dhx, dhy, 1);
          const nxByte = clamp(Math.round((-dhx * invL * 0.5 + 0.5) * 255), 0, 255);
          const nyByte = clamp(Math.round((-dhy * invL * 0.5 + 0.5) * 255), 0, 255);
          const nzByte = clamp(Math.round((invL * 0.5 + 0.5) * 255), 0, 255);
          const rByte = Math.round(roughArr[y0 + px] * 255);
          const i4 = (y0 + px) * 4;

          nImg.data[i4] = nxByte;
          nImg.data[i4 + 1] = nyByte;
          nImg.data[i4 + 2] = nzByte;
          nImg.data[i4 + 3] = 255;

          nrImg.data[i4] = nxByte;
          nrImg.data[i4 + 1] = nyByte;
          nrImg.data[i4 + 2] = rByte;
          nrImg.data[i4 + 3] = 255;
        }
      }

      aCtx.putImageData(aImg, 0, 0);
      nCtx.putImageData(nImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
      nrCtx.putImageData(nrImg, 0, 0);

      return {
        albC,
        nrmC,
        rghC,
        nrC,
        albedo: configRepeatTex(new THREE.CanvasTexture(albC), true),
        normal: configRepeatTex(new THREE.CanvasTexture(nrmC), false),
        roughness: configRepeatTex(new THREE.CanvasTexture(rghC), false),
        normRough: configRepeatTex(new THREE.CanvasTexture(nrC), false)
      };
    };

    const featherAlpha = createFeatherAlphaTex();
    this._terrainPbr = {
      featherAlpha,
      asphalt: createSeedSet('asphalt'),
      cobblestone: createSeedSet('cobblestone'),
      mudroad: createSeedSet('mudroad'),
      forest: createSeedSet('forest'),
      rubble: createSeedSet('rubble'),
      river: !hasRiver ? null : createSeedSet('river')
    };

    // Shared normal-mapped PBR materials for 3D craters, rubble aprons, forest floors & tank track ruts
    this._rubbleCraterMat = new THREE.MeshStandardMaterial({
      map: this._terrainPbr.rubble.albedo,
      normalMap: this._terrainPbr.rubble.normal,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: this._terrainPbr.rubble.roughness,
      roughness: 0.94,
      metalness: 0.05,
      alphaMap: featherAlpha,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    });

    this._concreteSpillMat = concreteSpill(this._rubbleCraterMat);
    this._impactBowlMat = this._rubbleCraterMat.clone();
    this._impactBowlMat.name = 'Fractured soil';
    this._impactBowlMat.vertexColors = true;
    this._impactBowlMat.depthWrite = true;
    this._impactBowlMat.alphaTest = .08;
    this._impactBowlMat.alphaMap = null;
    this._impactBowlMat.metalness = 0;
    this._impactBowlMat.normalScale.setScalar(.92);
    // Keep the fine mineral relief, but strip the red brick hue from the
    // shared atlas before applying the local soil or pavement tint.
    this._impactBowlMat.onBeforeCompile = shader => {
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float grit=dot(diffuseColor.rgb, vec3(.299,.587,.114));
        diffuseColor.rgb=vec3(grit/(1.+grit*2.4));
      `);
    };
    this._trackRutMat = new THREE.MeshStandardMaterial({
      map: this._terrainPbr.mudroad.albedo,
      normalMap: this._terrainPbr.mudroad.normal,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: this._terrainPbr.mudroad.roughness,
      roughness: 0.78,
      metalness: 0.04,
      alphaMap: featherAlpha,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    // Async hot-upgrade from baked 1024×1024 ./assets/textures/terrain/{id}_{albedo,normal,roughness}.jpg
    // Start right after Tier 0 hero GLBs settle so terrain JPEGs never head-of-line block
    // preview landmarks on HTTP/1.1 connection pools.
    if (typeof Image !== 'undefined') {
      const upgradeTerrains = () => {
        if (this._disposed) return;
        for (const id of ['asphalt', 'mudroad', 'cobblestone', 'forest', 'rubble', 'river']) {
          if (!hasRiver && id === 'river') continue;
          this._upgradeTerrainPbrFromDisk(id);
        }
      };
      if (this._assetPriority) {
        this._assetPriority.whenTier0Ready().then(upgradeTerrains);
      } else {
        upgradeTerrains();
      }
    }
  }

  _upgradeTerrainPbrFromDisk(id) {
    const slot = this._terrainPbr?.[id];
    if (!slot || !slot.albC) return;

    const hwAniso = this.isWebGL ? (this.renderer.capabilities.getMaxAnisotropy?.() ?? 1) : 1;
    const maxAniso = Math.max(1, Math.min(8, hwAniso));
    const configTex = (tex, isSrgb = false) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = maxAniso;
      if (isSrgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const loadImg = (url) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        if ('fetchPriority' in img) img.fetchPriority = 'high';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = textureSource(url);
      });

    // The river only samples its normal. Keep two full-resolution
    // channel sets for other surfaces, even where mesh and ground overlap.
    const water = id === 'river';
    Promise.all([
      water ? null : loadImg(`./assets/textures/terrain/${id}_albedo.jpg`),
      loadImg(`./assets/textures/terrain/${id}_normal.jpg`),
      water ? null : loadImg(`./assets/textures/terrain/${id}_roughness.jpg`)
    ])
      .then(([albImg, nrmImg, rghImg]) => {
        if (this._disposed) return;
        const S = Math.min(1024, nrmImg.naturalWidth || 1024);
        const nextAlb = water ? null : configTex(new THREE.Texture(albImg), true);
        let nextNR = null;
        if (!water) {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = S;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(nrmImg, 0, 0, S, S);
          const packed = ctx.getImageData(0, 0, S, S);
          ctx.drawImage(rghImg, 0, 0, S, S);
          const roughness = ctx.getImageData(0, 0, S, S).data;
          nextNR = configTex(terrainChannels(packed.data,roughness,S));
        }
        const mesh = id === 'mudroad' || id === 'rubble';
        const nextNrm = water ? configTex(new THREE.Texture(nrmImg)) : mesh ? nextNR : null;
        const nextRgh = mesh ? nextNR : null;

        const oldAlb = slot.albedo;
        const oldNrm = slot.normal;
        const oldRgh = slot.roughness;
        const oldNR = slot.normRough;

        slot.albC = slot.nrmC = slot.rghC = slot.nrC = null;
        slot.albedo = nextAlb;
        slot.normal = nextNrm;
        slot.roughness = nextRgh;
        slot.normRough = nextNR;

        // Bind fresh 1K PBR textures into terrain uniforms, water shader & destructible PBR materials
        if (this._terrainUniforms) {
          if (id === 'asphalt') {
            this._terrainUniforms.uAsphaltMap.value = nextAlb;
            this._terrainUniforms.uAsphaltNR.value = nextNR;
          } else if (id === 'cobblestone') {
            this._terrainUniforms.uCobbleMap.value = nextAlb;
            this._terrainUniforms.uCobbleNR.value = nextNR;
          } else if (id === 'mudroad') {
            this._terrainUniforms.uMudMap.value = nextAlb;
            this._terrainUniforms.uMudNR.value = nextNR;
          } else if (id === 'forest') {
            this._terrainUniforms.uForestMap.value = nextAlb;
            this._terrainUniforms.uForestNR.value = nextNR;
          }
        }
        if (id === 'river' && this._waterUniforms?.uRiverNormal) {
          this._waterUniforms.uRiverNormal.value = nextNrm;
        }
        if (id === 'rubble' && this._rubbleCraterMat) {
          for (const mat of [this._rubbleCraterMat,this._concreteSpillMat,this._impactBowlMat]) {
            mat.map = nextAlb;
            bindTerrainChannels(mat,nextNR);
          }
        }
        if (id === 'mudroad' && this._trackRutMat) {
          this._trackRutMat.map = nextAlb;
          bindTerrainChannels(this._trackRutMat,nextNR);
        }

        oldAlb?.dispose();
        oldNrm?.dispose();
        oldRgh?.dispose();
        oldNR?.dispose();
      })
      .catch(() => {
        // Keep high-craft procedural PBR seed textures seamlessly if baked JPEGs aren't on disk yet
      });
  }

  // ============================================================================
  // CUSTOM GLSL 960m × 640m TERRAIN SHADER + ANIMATED SIVERSK RIVER WATER SHADER
  // ============================================================================

  // Bake normalized distances to each road network once. Filtering at the fragment
  // position keeps street edges aligned with the simulation even on a 4 m mesh.
  _buildRoadMask(bounds) {
    const { width, depth, minX, minZ } = bounds;
    const data = new Uint8Array(width * depth * 4).fill(255);
    const channels = { asphalt: 0, cobblestone: 1, mud_road: 2, trail: 2 };
    const segments = [...MapData.ROAD_SEGMENTS];
    if (isLaurelGate) segments.push(...MapData.RIDGE_TRAILS, ...wornTracks);
    // Paving gives way to compacted soil at the farm entrances. These
    // ruts are surface wear only, with no speed bonus beyond the hardtop.
    if (hasSiverskRiver || landscapeId === 'orchard') {
      const track = (x1,z1,x2,z2,halfWidth) => segments.push({kind:'trail',x1,z1,x2,z2,halfWidth});
      if (hasSiverskRiver) {
        // The lateral highways meet the ford tracks in worn turning aprons.
        for (const side of [-1,1]) {
          track(-316,235*side,-298,235*side,6.6);
          track(-310,232*side,-302,235*side,4.5);
          track(-312,224*side,-310,232*side,4.3);
        }
        track(214,235,220,234,6.4);
        // North spur follows the grassy gap under the field boundary.
        track(253,-235,272,-235,6.6);
        track(272,-235,289,-237,4.4);
        track(289,-237,300,-242,3.6);
        track(300,-242,305,-250,3.1);
        track(305,-250,306,-258,2.4);
        // Walk from the pump house steps to the eastern ford road.
        track(246,80,246,84,1.95);
        track(246,84,252,85,2.4);
        track(252,85,264,82,2.1);
        track(264,82,278,82,2.8);
        track(438,165,454,166,6.4);
        track(453,166,465,169,4.6);
        track(465,169,482,170,3.7);
        track(453,165,456,153,3.3);
        track(456,153,452,148,2.7);
      } else {
        // The other two ends already join mud roads. The hedge openings
        // here are offset, so follow each gate instead of mirroring a rut.
        track(231,205,246,205,6.5);
        track(246,205,254,202,4.9);
        track(254,202,258,196,3.9);
        track(258,196,262,187,3.3);
        track(262,187,266,177,2.65);
        track(266,177,267,170,2.2);
        track(-231,-205,-247,-205,6.5);
        track(-247,-205,-264,-204,4.9);
        track(-264,-204,-277,-200,3.9);
        track(-277,-200,-283,-194,3.4);
        track(-283,-194,-284,-187,2.8);
        track(-284,-187,-283,-180,2.25);
      }
    }
    if (hasSiverskRiver) {
      // Worn entrances in the gaps left by settlement paving. These are
      // visual tracks only and never change the simulation's road network.
      const lane = (x1,z1,x2,z2,halfWidth) => segments.push({kind:'trail',x1,z1,x2,z2,halfWidth});
      // Riverside towpath, worn through the grass between the upper bank
      // and the market. Approaches widen into gravel near the abutments.
      for (const segment of towpath) lane(...segment);
      lane(-143,158,-143,199,2.6);
      lane(-143,199,-153,235,2.6);
      lane(-152,163,-137,163,7.3);
      lane(-137,164,-120,164,2.4);
      lane(-152,163,-158,161,2.3);
      lane(165,137,165,113,3.4);
      for (const x of [-136,-66,48,96]) lane(x,-165,x,-131,3.45);
      for (const x of [-144,-65,63,108]) lane(x,-78,x,-97,3.45);
    }
    for (const { kind, x1, z1, x2, z2, halfWidth } of segments) {
      // The movement graph also uses road-shaped barriers for impassable masonry.
      if (!Object.hasOwn(channels, kind)) continue;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const invLenSq = 1 / Math.max(0.001, dx * dx + dz * dz);
      const extent = Math.ceil(2 * halfWidth);
      const left = Math.max(minX, Math.floor(Math.min(x1, x2)) - extent);
      const right = Math.min(minX + width, Math.ceil(Math.max(x1, x2)) + extent);
      const top = Math.max(minZ, Math.floor(Math.min(z1, z2)) - extent);
      const bottom = Math.min(minZ + depth, Math.ceil(Math.max(z1, z2)) + extent);
      for (let z = top; z < bottom; z++) {
        for (let x = left; x < right; x++) {
          const px = x + 0.5 - x1;
          const pz = z + 0.5 - z1;
          const t = clamp((px * dx + pz * dz) * invLenSq, 0, 1);
          const distance = Math.sqrt((px - dx * t) ** 2 + (pz - dz * t) ** 2);
          const i = ((z - minZ) * width + x - minX) * 4 + channels[kind];
          // Smooth union of the distance bands gives trucks a rounded turning
          // apron at intersections while keeping centerlines crisp at polyline joints.
          const d = distance / halfWidth;
          const old = data[i] / 127.5;
          // Unpainted texels are a sentinel, not a second road. Blending with
          // them makes a visible seam along the outer edge of every shoulder.
          if (d >= 2 || data[i] === 255) {
            if (d < 2) data[i] = Math.round(d * 127.5);
            continue;
          }
          const minD = Math.min(d, old);
          const smoothWeight = clamp((minD - 0.55) / 0.30, 0, 1);
          const blend = Math.max(0, 0.78 - Math.abs(d - old)) * smoothWeight;
          const rounded = minD - blend * blend / (4 * 0.78);
          data[i] = Math.max(0, Math.round(rounded * 127.5));
        }
      }
    }
    bakeHousePlots(data, bounds, MapData.INITIAL_BUILDINGS, MapData.ROAD_SEGMENTS);
    const mask = new THREE.DataTexture(data, width, depth, THREE.RGBAFormat);
    mask.minFilter = mask.magFilter = THREE.LinearFilter;
    mask.needsUpdate = true;
    this._fowTexture.addEventListener('dispose', () => mask.dispose());
    return mask;
  }

  // Clustered stones and dry grass tie the waterline and roads to the ground.
  // Spatial batches allow frustum culling at street level without per-frame work.
  _scatterVerges() {
    let seed = 0x296a71b;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const stone = new THREE.IcosahedronGeometry(1, 0);
    const blades = [];
    const colors = [];
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const r = 0.04 + random() * 0.29;
      const h = 0.52 + random() * 0.61;
      blades.push(x * r - z * 0.12, -0.09, z * r + x * 0.12,
                  x * r + z * 0.12, -0.09, z * r - x * 0.12,
                  x * (r + 0.35) + 0.1, h, z * (r + 0.35));
      colors.push(0.23, 0.21, 0.18, 0.32, 0.30, 0.24, 1.0, 0.97, 0.78);
    }
    // Dry stems and the split panicles of late-season grass. They share
    // the verge instances with the green blade fan and need no extra draw.
    for (let i=0; i<3; i++) {
      const x=Math.cos(i*2.39)*.23,z=Math.sin(i*2.39)*.28,h=1.04+i*.12;
      blades.push(x-.04,-.07,z,x+.04,-.07,z,x+.16,h,z+.07,
        x+.09,h*.76,z+.06,x+.21,h*.82,z+.03,x+.22,h+.16,z+.11);
      colors.push(.34,.27,.17,.38,.31,.24,.79,.72,.52,1.25,1.07,.82,1.6,1.34,.78,1.97,1.73,1.23);
    }
    const grass = new THREE.BufferGeometry();
    grass.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
    grass.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    grass.computeVertexNormals();
    const stalks = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const gravel = new THREE.MeshLambertMaterial();
    const batches = new Map();
    const add = (rock, x, z, size) => {
      const key = [Math.floor(x / 144), Math.floor(z / 144), rock].join('/');
      if (!batches.has(key)) batches.set(key, { rock, items: [] });
      batches.get(key).items.push({ x, z, size });
    };
    const { minX, maxX, minZ, maxZ } = getMapBounds();
    for (const side of [-1, 1]) {
      if (hasSiverskRiver) for (let at = minX + 3; at < maxX - 3; at += 0.6 + random() * 3.4) {
        if (Math.abs(at) < 15 || Math.abs(at + 312) < 12) continue;
        const rock = random() < 0.64;
        const reach = rock ? random() * 5 - 0.5 : 3.4 + random() * 8;
        for (let i = 0; i < 6; i++) {
          const x = at + (random() - 0.5) * 4.2;
          const z = getRiverCenterZ(x) + side * (getRiverHalfW(x) + reach + random() * 1.6);
          add(rock, x, z, rock ? 0.12 + random() ** 3 * 0.59 : 0.32 + random() * 0.71);
        }
      }
      for (const { x1, x2, z1, z2, halfWidth } of MapData.ROAD_SEGMENTS) {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const dx = (x2 - x1) / len;
        const dz = (z2 - z1) / len;
        for (let t = 0; t < len; t += 2 + random() * 7) {
          const margin = side * (halfWidth + 0.9 + random() ** 2 * 5.0);
          for (let i = 0; i < 4; i++) {
            const d = t + random() * 2.3;
            const x = x1 + dx * d - dz * margin + random() - 0.5;
            const z = z1 + dz * d + dx * margin + random() - 0.5;
            if (x <= minX || x >= maxX || z <= minZ || z >= maxZ) continue;
            if (getTerrainKind(x, z) !== 'field') continue;
            add(false, x, z, 0.22 + random() * 0.52);
          }
        }
      }
    }
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (const { rock, items } of batches.values()) {
      const mesh = new THREE.InstancedMesh(rock ? stone : grass, rock ? gravel : stalks, items.length);
      mesh.name = rock ? 'river-gravel' : 'verge-grass';
      mesh.receiveShadow = true;
      mesh.castShadow = rock;
      const palette = rock ? [0x736a5f, 0x9e9384, 0x5c554e, 0x8a857f] : [0xbba561, 0x96884e, 0x8a8947, 0xa9874c];
      items.forEach(({x, z, size}, i) => {
        dummy.position.set(x, getGroundY(x, z), z);
        dummy.rotation.set(0, random() * Math.PI * 2, rock ? random() * 0.36 : 0);
        dummy.scale.set(size, rock ? size * (0.36 + random() * 0.48) : size, size * (0.55 + random() * 0.54));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        tint.setHex(palette[Math.floor(random() * palette.length)]);
        if(!rock) {
          // Cool low pockets, ripening hay and rust-red dock in dry strips.
          const patch=Math.sin(x*.14-z*.21)+.64*Math.sin(z*.71+x*.17);
          if(patch<-.39)tint.setHex(isLaurelGate?0x869058:0x758243);
          if(patch>.82)tint.setHex(isLaurelGate?0xbd6c38:0xb67848);
        }
        mesh.setColorAt(i,tint);
      });
      this.worldGroup.add(mesh);
    }
  }

  _buildTerrainAndRiver() {
    const bounds = getMapBounds();
    // Keep the fine cells stitched into the earthwork grid. These grades are
    // visual only: units and screenToWorld still use the authored heightfield.
    const spans = [], pads = [];
    if (isLaurelGate) {
      spans.push(...MapData.CROSSINGS.filter(c => c.kind === 'bridge' || c.footOnly));
      const gate = MapData.LANDMARKS.gatewayArch;
      const gateY = getGroundY(gate.x, gate.z);
      // Include the wing walls, sandbag cheeks and split-rail feet on each side.
      for (const side of [-1, 1]) {
        pads.push({ x: gate.x, z: gate.z + side * 10.3, y: gateY + 0.035,
          cos: 1, sin: 0, rx: 4.2, rz: 2.65 });
      }
      for (const p of MapData.INITIAL_PROPS) {
        if (p.kind !== 'sandbags' && p.kind !== 'crates') continue;
        pads.push({ x: p.x, z: p.z, y: getSurfaceY(p.x, p.z) + 0.02,
          cos: Math.cos(p.rotY), sin: Math.sin(p.rotY), rx: 2.25, rz: 1.25 });
      }
    }
    const refineCell = (x, z) => spans.some(c => {
      const dx = x - c.x, dz = z - c.z;
      return Math.abs(dx * c.cos + dz * c.sin) < c.halfLength + 7 &&
        Math.abs(dz * c.cos - dx * c.sin) < c.halfWidth + 9;
    }) || pads.some(p => Math.abs(x - p.x) < p.rx + 4 && Math.abs(z - p.z) < p.rx + 4);
    const geo = earthworkGrid(bounds, isLaurelGate ? refineCell : undefined);
    // Align the central deck without moving the pontoon's +48 m landing.
    // Apply exactly the same warp to terrain and water, including fine rows.
    const riverRow = (x,z) => z - Math.sign(z) * Math.max(0,2-.5*Math.abs(Math.abs(z)-48)) *
      (1 - smoothstepLocal(16,32,Math.abs(x)));
    const pos = geo.attributes.position;
    const soil = new Float32Array(pos.count * 2);
    const underpass = isLaurelGate ? new Float32Array(pos.count) : null;
    const biomes = new Float32Array(pos.count * 4);
    const burned = isAxle ? blastMask(bounds) : null;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      // Keep the deck-end sample at 46 m on Siversk. Interpolate the additional
      // earthwork rows on either side so no triangle folds back on itself.
      const z = pos.getZ(i);
      const wz = hasSiverskRiver ? riverRow(wx,z) : z;
      let wy = MapData.getGroundElevationAt(wx,wz,soil,i*2);
      const rs = isLaurelGate ? MapData.getRiverSample(wx, wz) : null;
      if (isLaurelGate) {
        for (const c of spans) {
          const dx = wx - c.x, dz = wz - c.z;
          const along = Math.abs(dx * c.cos + dz * c.sin);
          const outside = Math.abs(dz * c.cos - dx * c.sin) - c.halfWidth;
          const inset = c.halfLength - along;
          if (inset < -5 || outside > 7) continue;

          // Follow the river through the ramp exclusion strip, straightening
          // just beneath each span so the two C1 vaults have equal clearance.
          const flank = smoothstepLocal(1, 6, outside);
          const d = along + (rs.dist - along) * flank;
          const bed = rs.bedY - 0.65 * (1 - smoothstepLocal(0, rs.halfWidth - 2, d));
          const shoal = smoothstepLocal(rs.halfWidth - 2, rs.halfWidth + 2, d);
          const gravel = bed + shoal * (1.04 + 0.28 * flank);
          // Rise behind the masonry, finishing just below the deck to avoid
          // coplanar road paint. Feather back to the graded road past each end.
          const bankRise = 1 - smoothstepLocal(0.75, 3.65 + flank * 2, inset);
          const lip = c.deckY - 0.025;
          const grade = gravel + (lip - gravel) * bankRise;
          const weight = (1 - smoothstepLocal(4.5, 7, outside)) * smoothstepLocal(-5, -0.5, inset);
          // Leave the banks at their original height where the landscape
          // starts placing stones, two metres beyond the parapets.
          const bank = smoothstepLocal(0, 2, outside) * smoothstepLocal(8, 9.6, along) *
            smoothstepLocal(rs.halfWidth - 1.1, rs.halfWidth + 1, rs.dist);
          wy += (grade - wy) * weight * (1 - bank);
          underpass[i] = weight * smoothstepLocal(0.8, 2.7, inset);
        }
        for (const p of pads) {
          const dx = wx - p.x, dz = wz - p.z;
          if (Math.abs(dx) > p.rx + 3 || Math.abs(dz) > p.rx + 3) continue;
          const u = Math.abs(dx * p.cos - dz * p.sin) - p.rx;
          const v = Math.abs(dx * p.sin + dz * p.cos) - p.rz;
          const edge = Math.hypot(Math.max(0, u), Math.max(0, v));
          wy += (p.y - wy) * (1 - smoothstepLocal(0, 2.4, edge)) * (1 - soil[i * 2]);
        }
      }
      pos.setXYZ(i, wx, wy, wz);
      const distance = rs ? (rs.dist - rs.halfWidth) : (Math.abs(wz - getRiverCenterZ(wx)) - getRiverHalfW(wx));
      biomes[i * 4] = MapData.isInForestAt(wx, wz) ? 1 : 0;
      biomes[i * 4 + 1] = burned ? burned(wx,wz) : !hasRiver ? 0 : isLaurelGate ? clamp((7 - distance) / 9, 0, 1) : clamp((10 - distance) / 12, 0, 1);
      biomes[i * 4 + 2] = isLaurelGate ? clamp((wy - 8.0) / 22.0, 0, 0.85) : clamp((wy - 5.2) / 15, 0, 0.65);
      biomes[i * 4 + 3] = getTerrainKind(wx, wz) === 'urban' ? 1 : 0;
    }
    geo.setAttribute('aSoil', new THREE.BufferAttribute(soil, 2));
    if (underpass) geo.setAttribute('aUnderpass', new THREE.BufferAttribute(underpass, 1));
    geo.setAttribute('aBiomeB', new THREE.BufferAttribute(biomes, 4));
    geo.computeVertexNormals();

    // PBR MeshStandardMaterial augmented with custom GLSL multi-biome splatting + FoW LOS darkening
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.45
    });

    // The same stationary lenses of pale sand grade into silt above and
    // below the waterline. Only the water lighting moves with the current.
    const sediment = hasSiverskRiver ? `
      vec2 sedimentAt(vec2 p) {
        float lobe = vnoise(p * vec2(.033,.084));
        float seam = vnoise(p * vec2(.14,.42) + vec2(lobe * 2.1, lobe * 3.7));
        return vec2(lobe,seam);
      }
    ` : '';
    // Keep Orchard's crop strips off paved estates and the cable yard.
    const cultivated = landscapeId || mapId === 'plain';
    const parcels = !cultivated
      ? new THREE.DataTexture(new Uint8Array(4), 1, 1)
      : fieldMap(THREE, bounds);
    if (!cultivated) parcels.needsUpdate = true;
    this._fowTexture.addEventListener('dispose', () => parcels.dispose());
    this._craterGround = craterGround(bounds,getSurfaceY,(x,z)=>
      MapData.isOnBridge(x,z) || MapData.isOnFootbridge(x,z) || MapData.isOnFord(x,z) || MapData.isWaterAt(x,z));
    const cuts = this._craterGround.texture;
    this._fowTexture.addEventListener('dispose', () => cuts.dispose());
    this._terrainUniforms = {
      uCraterCut: { value: cuts },
      uFieldMap: { value: parcels },
      uRoadMask: { value: this._buildRoadMask(bounds) },
      uFowMap: { value: this._fowTexture },
      uAsphaltMap: { value: this._terrainPbr.asphalt.albedo },
      uAsphaltNR: { value: this._terrainPbr.asphalt.normRough },
      uCobbleMap: { value: this._terrainPbr.cobblestone.albedo },
      uCobbleNR: { value: this._terrainPbr.cobblestone.normRough },
      uMudMap: { value: this._terrainPbr.mudroad.albedo },
      uMudNR: { value: this._terrainPbr.mudroad.normRough },
      uForestMap: { value: this._terrainPbr.forest.albedo },
      uForestNR: { value: this._terrainPbr.forest.normRough },
      uMapMin: { value: new THREE.Vector2(bounds.minX, bounds.minZ) },
      uMapSize: { value: new THREE.Vector2(bounds.width, bounds.depth) },
      uDeployPhase: { value: 0.0 },
      uSetupRect: { value: new THREE.Vector4() },
      uPlayerIsOrelia: { value: 1.0 }
    };

    terrainMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this._terrainUniforms);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aBiomeB;
          attribute vec2 aSoil;
          ${isLaurelGate ? 'attribute float aUnderpass; varying vec2 vGroundDetail;' : ''}
          varying vec2 vSoil;
          varying vec4 vBiomeB;
          varying vec3 vWorldPos;
          varying vec3 vViewAxisX;
          varying float vNormalY;
          `
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBiomeB = aBiomeB;
          vSoil = aSoil;
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vViewAxisX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
          vNormalY = normalize(mat3(modelMatrix) * normal).y;
          ${isLaurelGate ? 'vGroundDetail = vec2(aUnderpass, normal.x * normal.x / max(0.001, dot(normal.xz, normal.xz)));' : ''}
          `
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uRoadMask;
          uniform sampler2D uCraterCut;
          uniform sampler2D uFieldMap;
          uniform sampler2D uFowMap;
          uniform sampler2D uAsphaltMap;
          uniform sampler2D uAsphaltNR;
          uniform sampler2D uCobbleMap;
          uniform sampler2D uCobbleNR;
          uniform sampler2D uMudMap;
          uniform sampler2D uMudNR;
          uniform sampler2D uForestMap;
          uniform sampler2D uForestNR;
          uniform vec2 uMapMin;
          uniform vec2 uMapSize;
          uniform float uDeployPhase;
          uniform vec4 uSetupRect;
          uniform float uPlayerIsOrelia;
          ${isLaurelGate ? 'varying vec2 vGroundDetail;' : ''}
          varying vec2 vSoil;
          varying vec4 vBiomeB;
          varying vec3 vWorldPos;
          varying vec3 vViewAxisX;
          varying float vNormalY;
          ${FBM_GLSL}
          ${sediment}
          `
        )
        .replace(
          '#include <map_fragment>',
          `
          vec2 wp = vWorldPos.xz;
          #ifndef WRITE_GROUND
            if(texture2D(uCraterCut, (wp - uMapMin) / uMapSize).r > .5) discard;
          #endif
          vec3 lum = vec3(0.299, 0.587, 0.114);
          #ifdef READ_GROUND
            vec4 baseSample = texelFetch(groundBase, ivec2(gl_FragCoord.xy), 0);
            vec4 detailSample = texelFetch(groundDetail, ivec2(gl_FragCoord.xy), 0);
            vec3 blended = baseSample.rgb;
            float pbrRoughness = baseSample.a;
            vec2 pbrNormalXZ = detailSample.xy;
            float pavement = detailSample.z;
          #else
          vec4 network = texture2D(uRoadMask, (wp - uMapMin) / uMapSize);
          vec3 roadDist = network.rgb * 2.0;
          float macroN = fbm(wp * 0.027);
          float midN = fbm(wp * 0.18);
          float microN = vnoise(wp * 1.65);
          float wear = (midN - 0.5) + 0.55 * (microN - 0.5);

          // The road photographs contain painted lines and parallel tyre tracks.
          // Mirror the unpainted portions, then lay out markings in world metres.
          vec2 warp = vec2(midN - 0.5, macroN - 0.5);
          vec2 uvRoad = mat2(0.94, 0.34, -0.34, 0.94) * wp * 0.068 + warp * 0.11;
          uvRoad.x = 0.16 + 0.58 * abs(fract(uvRoad.x) - 0.5);
          vec2 uvMud = mat2(0.68, -0.73, 0.73, 0.68) * wp * 0.086 + warp * 0.24;
          uvMud.x = 0.38 + 0.45 * abs(fract(uvMud.x) - 0.5);
          // Drift and rotate a second set of worn pavers across broader
          // patches. Keep the same coordinates for normals and albedo.
          vec2 uvCobble = wp * vec2(0.197, 0.208) + warp * .066;
          vec2 uvRepair = vec2(-wp.y,wp.x) * vec2(.185,.203) - warp.yx*.045 + .371;
          float repaired = smoothstep(.39,.60,macroN+.15*wear);
          vec2 uvNatA = wp * 0.13 + warp * 0.35;
          mat2 rotM = mat2(0.82, -0.57, 0.57, 0.82);
          vec2 uvNatB = (rotM * wp) * 0.063 - warp * 0.24;

          vec2 uvPatch = rotM * wp * vec2(0.046, 0.089) - warp.yx * 0.25;
          uvPatch.x = 0.55 + 0.58 * abs(fract(uvPatch.x) - 0.5);
          float resurfaced = smoothstep(0.22, 0.76, midN + (macroN - 0.5) * 0.61);
          vec3 texAsphalt = mix(texture2D(uAsphaltMap, uvRoad).rgb, texture2D(uAsphaltMap, uvPatch).rgb, resurfaced);
          vec3 nrAsphalt = mix(texture2D(uAsphaltNR, uvRoad).xyz, texture2D(uAsphaltNR, uvPatch).xyz, resurfaced);
          vec3 texCobble = mix(texture2D(uCobbleMap,uvCobble).rgb,texture2D(uCobbleMap,uvRepair).rgb,repaired);
          vec3 nrRepair = texture2D(uCobbleNR,uvRepair).xyz;
          nrRepair.xy = vec2(nrRepair.y,1.-nrRepair.x);
          vec3 nrCobble = mix(texture2D(uCobbleNR,uvCobble).xyz,nrRepair,repaired);
          vec3 texMud = texture2D(uMudMap, uvMud).rgb;
          vec3 nrMud = texture2D(uMudNR, uvMud).xyz;
          float mosaic = smoothstep(0.28, 0.72, midN);
          vec3 texForest = mix(texture2D(uForestMap, uvNatA).rgb, texture2D(uForestMap, uvNatB).rgb, mosaic);
          vec3 nrForest = mix(texture2D(uForestNR, uvNatA).xyz, texture2D(uForestNR, uvNatB).xyz, mosaic);
          float litter = dot(texForest, lum);
          float grain = clamp(0.64 + 3.6 * litter + 0.24 * microN, 0.63, 1.52);

          // Mottled olive and straw pasture, with broad swathes of bare earth.
          float dry = smoothstep(0.30, 0.72, macroN + wear * 0.27);
          vec3 meadow = mix(vec3(0.071, 0.078, 0.029), vec3(0.173, 0.127, 0.062), dry);
          ${hasSiverskRiver ? `
            // Cooler grass in swales, with ochre seed and bare clay on rises.
            float pasture = smoothstep(.27,.67,macroN + .27*wear + .095*vBiomeB.z);
            meadow = mix(vec3(.049,.071,.028),vec3(.177,.129,.062),pasture);
            meadow *= .8 + .39*midN + .13*(microN-.5);
            // Dark turf in sheltered hollows behind the strand. The higher
            // approaches and eroded patches stay dry and straw coloured.
            float lowland = 1.-smoothstep(.54,2.24,vWorldPos.y+.63*wear);
            meadow = mix(meadow,vec3(.042,.061,.021)*(.71+.52*microN),
              lowland*smoothstep(.21,.64,midN+.31*macroN)*.82);
          ` : ''}
          ${isOrchard ? 'meadow = mix(vec3(.063,.113,.031),vec3(.194,.195,.062),dry);' : ''}
          ${isLaurelGate ? `
            // Matted straw follows shallow swales through olive grass.
            float swale = vnoise(rotM * wp * vec2(.054,.125) + warp * 1.7);
            float tuft = vnoise(rotM * wp * vec2(.52,1.36) + warp * 2.1);
            dry = smoothstep(.26,.73,macroN + .31 * wear + .36 * (swale - .5));
            meadow = mix(vec3(.043,.074,.034),vec3(.163,.119,.054),dry);
            meadow = mix(meadow,vec3(.213,.155,.075),.44 * smoothstep(.57,.89,tuft + .48 * wear));
            meadow *= .83 + .33 * swale;
          ` : ''}
          vec3 colField = meadow * grain;
          colField = mix(colField, texMud * 1.15, smoothstep(0.5, 0.84, midN + 0.15 * microN) * 0.47);
          ${harvestShader}
          // Alternate swaths of lodged grain and intact standing crop.
          // Grow season and missed strips vary by parcel rather than tile.
          float breakage = vnoise(vec2(crossRow*.128,run*.061)+plot.a*33.+warp*.71);
          float flattened = smoothstep(.55,.82,breakage+.19*wear);
          float missed = smoothstep(.57,.82,swath+.16*wear);
          vec3 straw = vec3(.347,.248,.108)*(.74+.43*microN);
          float cereal = tilled*(1.-fallow)*(1.-plowed);
          colField = mix(colField,straw,flattened*cereal*.66);
          colField = mix(colField,colField*vec3(.57,.81,.51),missed*tilled*.66);
          colField *= 1.0 + (breakage-.5)*tilled*.22;
          vec3 colForest = mix(texForest, meadow * grain, 0.26) * ${isLaurelGate ? 'vec3(0.76, 0.72, 0.58)' : 'vec3(0.95, 0.76, 0.65)'};
          vec3 colRidge = ${isLaurelGate ? 'mix(texMud * vec3(0.68, 0.72, 0.76), colForest, 0.56)' : 'mix(texCobble * vec3(0.8, 0.76, 0.63), colForest, 0.49)'};
          float isFordBand = ${isLaurelGate ? '0.0' : '1.0 - smoothstep(9.0, 16.0, abs(wp.x + 312.0))'};
          vec3 colBank = mix(texMud, vec3(litter * 1.35), 0.35 + 0.28 * isFordBand);
          colBank *= ${isLaurelGate ? 'vec3(0.86, 0.88, 0.90) * (0.76 + 0.34 * microN)' : 'vec3(1.18, 1.04, 0.88) * (0.68 + 0.71 * smoothstep(0.03, 0.76, vWorldPos.y))'};

          // Vary pavement panels, crumbling edges and overgrown gaps around town.
          vec2 panel = wp / 3.6;
          vec2 slab = abs(fract(panel) - 0.5);
          float joint = smoothstep(0.479, 0.50, max(slab.x, slab.y));
          float street = min(roadDist.x, roadDist.y);
          float yard = smoothstep(1.22, 1.90, street) * smoothstep(0.24, 0.9, network.a);
          vec3 colUrban = mix(texAsphalt * 1.8, texCobble * vec3(1.15, 1.04, 0.9), 0.37);
          colUrban *= 0.84 + 0.32 * hash21(floor(panel)) - joint * 0.28;
          colUrban = mix(colUrban, colField * 0.83, yard * smoothstep(0.30, 0.55, macroN + 0.34 * wear));

          float bank = smoothstep(0.0, 0.46, vBiomeB.y + (wear * 0.28) * step(0.001, vBiomeB.y));
          ${hasSiverskRiver ? `
            if (vBiomeB.y > 0.) {
              vec2 deposit = sedimentAt(wp);
              float sand = smoothstep(.39,.78,deposit.x + .34*(deposit.y-.5) + .21*wear);
              float dampBank = 1.-smoothstep(.05,.48,vWorldPos.y + .13*(deposit.y-.5));
              vec3 silt = mix(texMud*.78,vec3(.076,.057,.036)*grain,.56);
              vec3 shingle = mix(vec3(.198,.151,.099)*grain,texCobble*1.22,.28);
              colBank = mix(silt,shingle,sand) * (1. - .38*dampBank + .24*wear);
              colBank = mix(colBank,meadow*grain*.72,
                (1.-sand)*smoothstep(.13,.54,vWorldPos.y)*smoothstep(.2,.69,midN));
              // Scoured wheel paths continue down each ramp into the ford.
              float track = abs(abs(wp.x+312.+.83*wear)-1.88);
              float scour = (1.-smoothstep(.19,.82,track))*smoothstep(18.,35.,abs(wp.y));
              colBank *= 1.-.43*scour;
              bank = smoothstep(.01,.57,vBiomeB.y + min(vBiomeB.y*5.,1.) *
                (.33*wear + .34*(deposit.x-.5)));
            }
            // Keep the market forecourt open. Let grass encroach on the
            // edges of the other paved yards and break up the slab grid.
            if (vBiomeB.w > 0.) {
              float square = 1.-smoothstep(.78,1.05,length((wp-vec2(-126.,-112.))/vec2(54.,26.)));
              square *= 1.-smoothstep(-118.,-111.,wp.x)*smoothstep(-108.,-99.,wp.y);
              colUrban = mix(colUrban,texCobble*vec3(1.27,1.17,1.02),square*.65);
              float margin = smoothstep(1.08,1.39,street+.15*wear) *
                smoothstep(.04,.35,network.a+.13*wear) * (1.-square);
              vec3 yardGrass = mix(vec3(.049,.079,.027),vec3(.155,.130,.061),pasture)*grain;
              float strawEdge = smoothstep(.37,.69,midN+.24*wear+.19*macroN);
              // Grass colonises cracks first in the cool shade behind the flats.
              float lush = smoothstep(.27,.72,macroN-.23*wear);
              yardGrass = mix(yardGrass,vec3(.023,.047,.015)*grain,.36+.48*lush);
              colUrban = mix(colUrban,yardGrass,margin*(.72+.28*strawEdge));
            }
          ` : ''}
          ${isAxle ? 'bank = 0.;' : ''}
          float urban = smoothstep(0.16, 0.80, vBiomeB.w + wear * 0.31);
          ${hasSiverskRiver ? 'urban *= min(1.,vBiomeB.w*5.);' : ''}
          vec3 base = mix(colField, colForest, smoothstep(0.0, 1.0, vBiomeB.x));
          base = mix(base, colRidge, vBiomeB.z);
          base = mix(base, colUrban, urban);
          base = mix(base, colBank, bank);
          ${isLaurelGate ? `
            // Project bedding onto both vertical planes. Warped, discontinuous
            // joints break the beds across the face and fray the turf at its rim.
            // Let tongues of turf and scree reach into the rim at different elevations.
            float outcrop = vnoise(rotM*wp*vec2(.032,.075)+warp*.87);
            float weather = .43*(outcrop-.5)+.25*(macroN-.5)+.13*wear;
            float slope = 1.-vNormalY;
            float cliffMask = smoothstep(.075,.26,slope + weather*smoothstep(.012,.14,slope)) * (1.-vGroundDetail.x);
            vec2 rockNormal = vec2(0.);
            if (cliffMask > 0.) {
              float height = vWorldPos.y + dot(wp,vec2(.085,-.047)) + 7.8*macroN + 2.4*midN;
              vec2 strike = wp*.14 + vec2(.072,-.041)*height + warp*.83 + vec2(outcrop,-outcrop)*2.1;
              float beds = mix(fbm(vec2(strike.x,height * .49)),fbm(vec2(strike.y,height * .49)),vGroundDetail.y);
              float fracture = vnoise(strike * 1.82 + vec2(beds,-beds) * .48);
              float fissure = 1. - smoothstep(.012,.095,abs(fracture - .49));
              float seam = 1. - smoothstep(.015,.085,abs(beds - .42));
              float split = max(fissure * smoothstep(.28,.56,beds),seam * smoothstep(.32,.72,fracture));
              vec3 stone = mix(vec3(.057,.067,.076),vec3(.194,.188,.169),smoothstep(.19,.78,beds + .21 * wear));
              float moss = smoothstep(.54,.84,.6*swale+.4*microN+.49*(.55-outcrop));
              stone = mix(stone,meadow*.83,moss*.81);
              stone *= (.54+.33*grain+.38*outcrop+.29*(fracture-.5)+.27*wear) *
                (1.-.36*split*smoothstep(.18,.67,midN+.22*tuft));
              base = mix(base,stone,cliffMask);
              rockNormal = (nrMud.xy - .5) * .68 + vec2(fracture - .5,beds - .5) * .58;
            }
          ` : ''}

          // Intersections inherit the road priority used by mapData. Shoulders
          // remain broken dirt outside town, and become kerbstones in the north.
          float road = 1.0 - smoothstep(0.93, 1.02, roadDist.x + wear * 0.07);
          float cobble = 1.0 - smoothstep(0.94, 1.02, roadDist.y + wear * 0.06);
          float trail = 1.0 - smoothstep(0.64, 1.27, roadDist.z + wear * 0.43);
          float verge = 1.0 - smoothstep(1.01, 1.56, street + wear * 0.42);
          ${isLaurelGate ? `
            float chipsMask = smoothstep(.42,.78,.55 * tuft + .45 * microN + .23 * wear);
            vec3 shoulder = mix(texMud * 1.07,vec3(.165,.137,.098) * grain,.64 * chipsMask);
            shoulder = mix(shoulder,meadow * grain,smoothstep(1.03,1.58,street + .32 * wear) * swale);
            base = mix(base,shoulder,verge * (1. - urban * .87));
          ` : hasSiverskRiver ? `
            // A ragged strip of exposed aggregate, then a compacted drainage
            // rut just beyond the tarmac. Keep the wheel lanes uninterrupted.
            float gritEdge = wear*.18 + (grain-1.)*.09;
            float damaged = smoothstep(.39,.76,midN + .26*microN - .12*macroN);
            float lip = street + gritEdge * (.56 + damaged);
            float gutter = 1.-smoothstep(.016,.114,abs(lip-1.105));
            float chips = smoothstep(.76,1.13,lip) * damaged;
            vec3 shoulder = mix(texMud*.93,vec3(.157,.123,.081)*grain,.32+.53*damaged);
            shoulder *= 1. - .47*gutter + .23*wear;
            base = mix(base,shoulder,verge*(1.-urban*.68));
            road = 1.-smoothstep(.931,1.022,roadDist.x+gritEdge*.77+.075*chips);
            cobble = 1.-smoothstep(.934,1.035,roadDist.y+gritEdge*.61+.053*chips);
          ` : 'base = mix(base, texMud * 1.3, verge * (1.0 - urban * 0.87));'}
          float kerb = 1.0 - smoothstep(0.015, 0.046, abs(street - 1.025));
          ${hasSiverskRiver ? 'kerb *= (.38+.42*midN)*(1.-chips)*smoothstep(.87,1.3,roadDist.z);' : ''}
          base = mix(base, vec3(0.31, 0.28, 0.23) * (1.0 + wear), kerb * urban);

          float rut = 1.0 - smoothstep(0.038, 0.16, abs(roadDist.z - 0.29 + (midN - 0.5) * 0.08));
          vec3 colMud = texMud * (1.21 + 0.32 * wear - rut * 0.54);
          float roadWear = 1.0 - smoothstep(0.03, 0.18, abs(abs(street - 0.44) - 0.17 + (midN - 0.5) * 0.05));
          vec3 colCobble = mix(texCobble, vec3(0.115,0.106,0.089), .36);
          colCobble *= 0.97 + wear * 0.58 + (macroN - 0.5) * 0.46 - 0.22 * smoothstep(0.81, 0.96, roadDist.y);
          colCobble *= 1.0 - 0.16 * roadWear;
          vec3 colAsphalt = mix(texAsphalt, vec3(0.059, 0.057, 0.055), 0.24);
          colAsphalt *= 1.25 + 0.87 * wear + 0.48 * macroN - 0.20 * roadWear;
          float side = 1.0 - smoothstep(0.005, 0.022, abs(roadDist.x - 0.84));
          float center = ${isLaurelGate ? '(1.0 - smoothstep(0.016, 0.044, roadDist.x)) * (1.0 - 0.42 * (1.0 - smoothstep(0.004, 0.014, roadDist.x)))' : '(1.0 - smoothstep(0.07, 0.15, abs(wp.x))) * step(0.52, fract(wp.y / 8.0))'};
          ${isAxle ? 'center = 0.;' : ''}
          float paint = smoothstep(0.28, 0.73, midN + 0.32 * microN);
          float junction = smoothstep(1.01, 1.35, min(roadDist.y, roadDist.z));
          ${hasSiverskRiver ? `
            // Frayed tar patches and hairline splits follow the existing
            // surface noise. Fade narrow marks as their footprint shrinks.
            float pavementDetail = 1.-smoothstep(.13,.55,length(fwidth(wp)));
            float seam = abs(midN-.45 + (microN-.5)*.14 + (nrAsphalt.z-.5)*.08);
            float crack = (1.-smoothstep(.003,.019,seam))*pavementDetail*
              smoothstep(.29,.61,macroN+.22*wear);
            float tarPatch = smoothstep(.57,.64,midN+.14*wear+.12*(nrAsphalt.z-.5));
            float pothole = smoothstep(.68,.77,midN+.13*microN-.15*macroN);
            colAsphalt *= 1.-.22*tarPatch-.45*crack-.37*pothole-.13*roadWear;
            colAsphalt = mix(colAsphalt,shoulder,.74*chips);
            colCobble = mix(colCobble,shoulder,.67*chips);
            colCobble *= 1.-.15*tarPatch-.2*pothole;
            ${townPaving}
            ${serviceYards}
            // The ford access lane parallels the railway. Vary the wheel
            // paths and fill in its shoulders so it reads as a dirt road.
            float fordLane = (1.-smoothstep(7.,12.,abs(wp.x+312.))) *
              smoothstep(32.,47.,abs(wp.y));
            float fordWheel = abs(abs(wp.x+312.+.94*wear+.43*sin(wp.y*.153))-1.88);
            float churn = (1.-smoothstep(.15,.94,fordWheel))*(.15+.55*damaged);
            rut = mix(rut,churn,fordLane);
            vec3 earth = mix(texMud*1.32,vec3(.176,.127,.078)*grain,.44+.24*wear);
            colMud = mix(colMud,earth*(1.-.32*churn+.28*wear),fordLane);
            colMud = mix(colMud,meadow*grain*.77,
              (1.-smoothstep(.05,.27,roadDist.z))*smoothstep(.33,.71,macroN+.42*wear)*.76);
            // Compacted, dusty aprons carry the gate tracks into paved lots.
            colMud = mix(colMud,vec3(.13,.092,.053)*grain*(1.-.43*rut),
              (.19+.37*urban)*(.8+.35*midN));
            colMud *= 1.-.29*rut*damaged-.21*smoothstep(.78,1.1,roadDist.z);
            paint *= (1.-.63*tarPatch-.29*pothole)*(1.-.73*chips)*(.63+.34*microN);
          ` : ''}
          ${landscapeId === 'orchard' || hasSiverskRiver ? `
            // Broken paving gives way to wheel ruts before the rounded cap.
            // Only erode the ends, leaving through streets intact.
            ${isOrchard ? `
              float endDist = max(240.-abs(wp.x),abs(abs(wp.y)-205.)-10.);
              // Narrow tractor wear disappears into the grass headland.
              trail *= 1.-smoothstep(1.,8.,gateDepth+wear*3.)*(1.-smoothstep(8.,12.,gateYard));
            ` : `
              float eastEnd = wp.y < 0. ? 260. : 220.;
              float lateral = max(min((wp.x+308.)*.63,eastEnd-wp.x),abs(abs(wp.y)-235.)-10.);
              // Wheels swing onto the ford road across the loose aggregate.
              float turn = length(vec2(wp.x+301.,abs(wp.y)-224.));
              float turnWheel = abs(abs(turn-11.)-1.74);
              float sweep = smoothstep(-316.,-312.,wp.x)*(1.-smoothstep(-302.,-296.,wp.x))*
                smoothstep(222.,226.,abs(wp.y))*(1.-smoothstep(238.,242.,abs(wp.y)));
              colMud *= 1.-.54*sweep*(1.-smoothstep(.14,.89,turnWheel+.23*wear));
              float endDist = min(lateral,max(440.-wp.x,abs(wp.y-165.)-10.));
            `}
            float hardtop = smoothstep(-2.8,5.8,endDist+wear*3.6+(midN-.5)*3.7);
            ${isOrchard ? 'cobble *= hardtop;' : 'road *= hardtop;'}
            paint *= hardtop;
          ` : ''}
          ${isLaurelGate ? `
            // Fade out both lane stripes before reaching the Mynatt turning head.
            float spur = smoothstep(-229.,-214.,wp.x+4.*wear)*(1.-smoothstep(10.,14.,abs(wp.y-218.)));
            paint *= 1.-smoothstep(.0,.45,spur);
            road *= 1.-spur;
          ` : ''}
          vec3 pigment = mix(vec3(0.48, 0.45, 0.38), vec3(0.61, 0.42, 0.10), center);
          colAsphalt = mix(colAsphalt, pigment, max(side, center) * paint * junction * 0.74);
          // Rain scours the dripline. Foot traffic exposes lighter aggregate
          // between the stoop and the lane. Let turf close over the outer
          // edges in ragged patches and keep road paint and riverbanks clear.
          float plotWear = 0.;
          if (network.a < .99) {
            float apron = network.a + wear*.123 + (microN-.5)*.061;
            float stones = smoothstep(.33,.79,microN+.19*wear);
            float broken = smoothstep(.17,.58,apron);
            float turf = smoothstep(.28,.58,apron+.22*(macroN-.5)+.18*wear);
            vec3 screenings = mix(texMud * vec3(.86,.82,.76),texCobble*1.12,urban*.49+.19);
            vec3 fines = mix(vec3(.161,.124,.088),vec3(.224,.193,.146),stones) * grain;
            vec3 packed = mix(screenings,fines,.62+.16*stones);
            vec3 weeds = mix(meadow*grain*.83,texForest*.79,.39);
            float clear = (1.-bank)*(1.-smoothstep(.04,.18,1.-vNormalY));
            plotWear = (1.-smoothstep(.24,.56,apron)) * clear;
            float margin = (1.-smoothstep(.25,.68,apron)) * clear;
            base = mix(base,mix(packed,weeds,turf),margin*(.86-.38*broken));
          }
          vec3 blended = mix(mix(mix(base, colMud, trail), colCobble, cobble), colAsphalt, road);
          ${isLaurelGate ? 'blended = mix(blended, colBank * (.76 + .31 * chipsMask), vGroundDetail.x);' : ''}
          blended *= mix(0.39, 1.0, smoothstep(0.0, 0.215, network.a));
          ${isAxle ? `
            float blast = vBiomeB.y;
            float ash = smoothstep(.15,.88,blast+blast*(.91*wear+.41*(macroN-.5)));
            blended = mix(blended, (texMud*.34 + vec3(.019,.014,.013))*(.92+.74*wear),ash*.96);
          ` : ''}
          // Passing cloud cover at landscape scale, fixed in world coordinates.
          float shade = vnoise(wp*.0079 + vec2(7.8, 23.));
          blended *= mix(vec3(.73,.79,.84), vec3(1.10,1.055,.99), smoothstep(.17,.82,shade));

          vec3 nrBase = mix(nrForest, nrAsphalt, urban);
          nrBase = mix(nrBase, nrMud, max(max(bank, trail), plotWear));
          vec3 nr = mix(mix(nrBase, nrCobble, cobble), nrAsphalt, road);
          vec2 pbrNormalXZ = (nr.xy * 2.0 - 1.0) * mix(0.59, .75, cobble);
          float wet = ${isLaurelGate ? 'max(bank * 0.82, rut * trail)' : 'max(bank * (1.0 - smoothstep(0.04, 0.5, vWorldPos.y)), rut * trail)'};
          wet = max(wet, max(road, cobble) * smoothstep(0.64, 0.81, midN + 0.05 * microN) * 0.9);
          float pbrRoughness = mix(0.42 + 0.51 * nr.z, 0.32, wet * 0.78);
          ${hasSiverskRiver ? `
            float loose = verge*(1.-max(road,cobble));
            pbrNormalXZ = mix(pbrNormalXZ,(nrMud.xy-.5)*1.37,loose);
            pbrRoughness = mix(pbrRoughness,.78-.28*gutter,loose);
            pbrRoughness = mix(pbrRoughness,.48,road*pothole);
          ` : ''}
          ${isLaurelGate ? `
            // Keep the dawn reflection broad on dry aggregate and turf.
            float pavement = max(road,cobble);
            pbrRoughness = max(pbrRoughness, mix(.81,.69,wet) + .055 * microN);
            pbrNormalXZ *= 1. - .39 * pavement;
            pbrNormalXZ = mix(pbrNormalXZ,(nrMud.xy - .5) * 1.22,verge * (1. - pavement) * (1. - urban));
            pbrNormalXZ = mix(pbrNormalXZ, rockNormal, cliffMask * (1.0 - road));
            pbrNormalXZ = mix(pbrNormalXZ,(nrMud.xy - .5) * .95,vGroundDetail.x);
          ` : ''}

          ${roadVerge}
          // Dark, compacted hollows, broken clay on the shoulders and
          // streaked surface spoil. Reuse the mud and bark normal samples.
          if (vSoil.x > .0) {
            float rim = smoothstep(.1, .95, vSoil.y);
            float chips = smoothstep(.53,.82,microN+.36*wear);
            float soil = smoothstep(.02,.86,vSoil.x+wear*.42);
            float grit = dot(mix(texMud,texForest,.18+.13*microN),lum);
            vec3 stain = mix(vec3(.22,.175,.14),vec3(1.12,.82,.60),rim);
            vec3 spoil = min(.32,grit)*stain*(.76+.42*microN+.44*chips);
            blended = mix(blended,spoil,soil);
            pbrNormalXZ = mix(pbrNormalXZ,(nrMud.xy+nrForest.xy-1.)*.88,soil);
            pbrRoughness = mix(pbrRoughness,.52+.36*rim,soil);
          }

          #endif

          #ifdef WRITE_GROUND
            outBase = vec4(blended, pbrRoughness);
            outDetail = vec4(pbrNormalXZ, max(road, cobble), 1.);
          #else
          // Signed distances to the four setup boundaries, in world metres.
          if (uDeployPhase > 0.5) {
            bool south = uPlayerIsOrelia > 0.5;
            vec2 lo = wp - uSetupRect.xy;
            vec2 hi = uSetupRect.zw - wp;
            float edge = min(min(lo.x,hi.x),min(lo.y,hi.y));
            if (edge >= 0.0) {
              float front = ${isLaurelGate ? 'south && uDeployPhase < 1.5 ? hi.x : lo.x' : 'south ? lo.y : hi.y'};
              vec3 tint = south ? vec3(.96,.78,.28) : vec3(.92,.36,.32);
              float glow = 1.0 - smoothstep(0.0,6.5,edge);
              blended = mix(blended,tint,.07 + .20*glow);
              blended = mix(blended,tint,.64*(1.0-smoothstep(1.25,1.55,edge)));
              float core = 1.0 - smoothstep(1.15,1.45,front);
              float pinstripe = (1.0 - smoothstep(0.0,0.32,abs(front - 2.35))) * 0.42;
              float tick = (1.0 - smoothstep(0.18,0.34,abs(mod(${isLaurelGate ? 'lo.y' : 'lo.x'},12.0)-6.0))) *
                           smoothstep(0.95,1.15,front) * (1.0 - smoothstep(2.15,2.40,front));
              blended = mix(blended,vec3(1.0,.78,.18),.92*core);
              blended = mix(blended,vec3(1.0,.90,.62),max(pinstripe,.62*tick));
            } else {
              blended = mix(blended,dot(blended,lum)*vec3(.56,.68,.82),.14);
            }
          }

          // Fog-of-War LOS darkening outside friendly sightlines
          vec2 fowUv = clamp((wp - uMapMin) / uMapSize, 0.002, 0.998);
          float losVis = texture2D(uFowMap, fowUv).r;
          float luma = dot(blended, vec3(0.299, 0.587, 0.114));
          vec3 foggedCol = mix(vec3(luma) * vec3(0.56, 0.61, 0.68), blended, 0.58);
          blended = mix(foggedCol, blended, smoothstep(0.32, 0.88, losVis));

          diffuseColor.rgb *= blended;
          #endif
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(pbrRoughness, 0.16, 0.96);
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 viewAxisX = normalize(vViewAxisX);
          vec3 pbrT = normalize(viewAxisX - normal * dot(normal, viewAxisX));
          vec3 pbrB = normalize(cross(normal, pbrT));
          float pbrNz = sqrt(max(0.08, 1.0 - min(0.92, dot(pbrNormalXZ, pbrNormalXZ))));
          normal = normalize(pbrT * pbrNormalXZ.x + pbrB * pbrNormalXZ.y + normal * pbrNz);
          `
        );
      if (isLaurelGate) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          reflectedLight.directSpecular *= mix(.46, .28, pavement);`
        );
      }
    };

    this.terrainMesh = new THREE.Mesh(geo, terrainMat);
    trimTerrainDraw(this.terrainMesh);
    if (this.isWebGL) this._groundCache = createTerrainCache(this.terrainMesh, this._terrainUniforms);
    this._impactGround = bedSampler(geo,bounds);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.name = 'battlefield-terrain';
    this.worldGroup.add(this.terrainMesh);
    if (hasSiverskRiver) this.worldGroup.add(mapSurround(geo,bounds));

    if (!hasRiver) {
      if (this.isWebGL) this._scatterVerges();
      return;
    }

    if (isLaurelGate) {
      this._buildLaurelGateRiver(bounds);
      if (this.isWebGL) this._scatterVerges();
      return;
    }

    // Match terrain grid and diagonals exactly, including the bridge-end rows.
    // Otherwise interpolated depth and terrain intersections disagree at the bank.
    const waterGeo = new THREE.PlaneGeometry(bounds.width, 144, 240, 36);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    const wDepthAttr = new Float32Array(wPos.count);
    const waterSurfaceY = 0.06;

    for (let i = 0; i < wPos.count; i++) {
      const wx = wPos.getX(i);
      const z = wPos.getZ(i);
      const wz = riverRow(wx,z);
      wPos.setZ(i, wz);
      const bedY = getGroundY(wx, wz);
      // Keep a thin translucent film visible above the raised gravel ford.
      const ford = Math.abs(wx + 312) <= 10 && Math.abs(wz) <= 44;
      wPos.setY(i, ford ? Math.max(waterSurfaceY, bedY + 0.025) : waterSurfaceY);
      wDepthAttr[i] = waterSurfaceY - bedY;
    }
    waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(wDepthAttr, 1));

    this._waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: this._sunDir.clone() },
      uSkyTint: { value:new THREE.Color(0xffffff) },
      uRiverNormal: { value: this._terrainPbr.river.normal },
      uBlastPos: { value: new THREE.Vector3(0, -100, 0) },
      uBlastIntensity: { value: 0 },
      uFowMap: { value: this._fowTexture },
      uMapMin: { value: new THREE.Vector2(bounds.minX, bounds.minZ) },
      uMapSize: { value: new THREE.Vector2(bounds.width, bounds.depth) }
    };

    const pontoon = MapData.PONTOON_BOUNDS;
    const waterMat = new THREE.ShaderMaterial({
      uniforms: this._waterUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float aWaterDepth;
        varying float vDepth;
        varying vec3 vWorldPos;
        void main() {
          vDepth = aWaterDepth;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir, uSkyTint;
        uniform sampler2D uRiverNormal;
        uniform vec3 uBlastPos;
        uniform float uBlastIntensity;
        uniform sampler2D uFowMap;
        uniform vec2 uMapMin;
        uniform vec2 uMapSize;
        varying float vDepth;
        varying vec3 vWorldPos;
        ${FBM_GLSL}
        ${sediment}

        void main() {
          // Discard inland dry vertices cleanly; shallow ford (-0.14m) still shows rushing riffles
          float fordX = vWorldPos.x + 312.;
          float isFord = 1. - smoothstep(13.,23.,abs(fordX));
          float minD = mix(-0.02, -0.22, isFord);
          if (vDepth < minD) discard;

          vec2 wp = vWorldPos.xz;
          // Broad swells and short wavelets travel at different speeds. Keep the
          // sunlit patches broken up by calmer, darker ribbons of current.
          vec2 flow = wp * vec2(.065, .15) + vec2(-uTime * .118, uTime * .022);
          float h1 = fbm(flow);
          float h2 = vnoise(flow * 2.73 + vec2(.087 * uTime, h1 * 1.9));
          float ripple = h1 * .59 + h2 * .41;
          float gust = smoothstep(.39, .76, vnoise(flow * .44 + vec2(.021 * uTime, h1 * .32)));
          vec2 ripA = wp * vec2(.041, .126) + vec2(-uTime * .026, uTime * .008);
          vec2 ripB = wp * vec2(.096, .27) + vec2(-uTime * .052, -uTime * .014);
          // Only the wet half of the quay texture is open water.
          ripA.x = .43 + abs(fract(ripA.x) - .5);
          ripB.x = .43 + abs(fract(ripB.x) - .5);
          vec2 rnA = texture2D(uRiverNormal, ripA).xy * 2.0 - 1.0;
          vec2 rnB = texture2D(uRiverNormal, ripB).xy * 2.0 - 1.0;
          vec2 bakedN = (rnA + rnB) * (.095 + .15 * gust);
          vec3 N = normalize(vec3((h1 - .5) * .17 + bakedN.x, 1.0, (h2 - .5) * .22 + bakedN.y));
          vec3 V = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) :
                    normalize(cameraPosition - vWorldPos);
          float fresnel = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.2);

          // Static sand and silt lobes at the banks. Use the physical bed for
          // wet/dry boundaries and vary only the optics of submerged material.
          vec2 deposit = sedimentAt(wp);
          float bar = deposit.x, gravel = deposit.y;
          float sand = smoothstep(.39,.78,bar+.34*(gravel-.5));
          float bedDepth = vDepth + .26 - sand*.97 + (gravel-.5)*.28;
          // The playable ford is level. Grade its optical depth separately
          // so the raised mesh edges don't read as a rectangular causeway.
          float crossing = isFord * (1.-smoothstep(24.,37.,abs(wp.y) + (bar-.5)*5.));
          float channel = abs(fordX + (bar-.5)*7. + (gravel-.5)*2.8);
          float shoal = 1.-smoothstep(1.4,11.+sand*6.,channel);
          float fordDepth = mix(1.88,.07+.39*gravel + .14*(bar-.5),shoal);
          bedDepth = mix(bedDepth,fordDepth,crossing);
          float depthT = smoothstep(.06,1.38,bedDepth);
          vec3 shallowCol = mix(vec3(.064,.054,.039),vec3(.149,.114,.074),sand)*(.67+.58*gravel);
          shallowCol = mix(shallowCol,vec3(.051,.066,.053),crossing*.55);
          vec3 deepCol = mix(vec3(.021,.034,.033),vec3(.039,.054,.047),
            smoothstep(.2,.8,bar+.19*(ripple-.5)));
          vec3 col = mix(shallowCol, deepCol, depthT);

          vec2 current = wp * vec2(.75, 3.0) + vec2(-uTime * .64, uTime * .11);
          float crest = vnoise(current + vec2(h1 * 1.7, h2 * 2.8));
          vec2 chopUv = mat2(.92, -.39, .39, .92) * wp * vec2(1.7, 5.1);
          float chop = vnoise(chopUv + vec2(-uTime, crest * 1.36 + uTime * .34));
          vec2 cloudUv = (wp - V.xz * 18.0) * .026 + N.xz * .52;
          float cloud = vnoise(cloudUv + vec2(uTime * .016, 0.0));
          float sky = .009 + .47 * fresnel + .028 * cloud * depthT;
          sky += max(0.0, N.z - .01) * (.16 + .25 * gust);
          sky += smoothstep(.41, .98, crest * .69 + chop * .42) * (.025 + .082 * gust) * depthT;
          col = mix(col, vec3(.23, .275, .32), clamp(sky + .039 * (ripple - .5), 0.0, .7));

          // Suppress tiny highlights below the pixel footprint of the waves.
          float detail = 1.0 - smoothstep(.21, .8, length(fwidth(wp)));
          float flecks = smoothstep(.79, .97, chop) * smoothstep(.63, .89, crest);
          vec3 H = normalize(uSunDir + V);
          float spec = pow(max(0.0, dot(N, H)), 87.0);
          col += vec3(.96, .90, .75) * ((.047 + .11 * detail) * spec + flecks * gust * detail * .21);

          // Short wave trains refract around the bars. Suppress individual
          // crests at command zoom and leave the deep midstream lanes quiet.
          float phase = vDepth*17. + wp.x*.56 + gravel*7. + h1*6. + crest*1.8 + uTime*2.3;
          float wave = sin(phase);
          float waveMask = (1.-smoothstep(.48,1.64,vDepth)) * smoothstep(.04,.55,vDepth) *
            (1.-smoothstep(1.25,3.8,fwidth(phase))) * smoothstep(.41,.78,h2+.12*bar) * (1.-isFord);
          col *= 1. + wave * waveMask * .11;
          col += vec3(.023,.027,.025)*smoothstep(.67,.99,wave)*waveMask*(.36+.64*crest);

          // Dynamic explosion blast light shimmering off river surface!
          if (uBlastIntensity > 0.5) {
            vec3 toBlast = uBlastPos - vWorldPos;
            float bDist = length(toBlast) + 1.0;
            vec3 bDir = toBlast / bDist;
            float bSpec = pow(max(0.0, dot(N, normalize(bDir + V))), 18.0);
            float bAtt = clamp(uBlastIntensity / (bDist * bDist * 0.22 + 6.0), 0.0, 1.8);
            col += vec3(1.45, 0.65, 0.18) * bAtt * (0.35 + bSpec * 1.4);
          }

          ${riverShore}

          // The low pontoon casts a soft contact strip. Use the same bounds
          // as the approach ramps and let wavelets break the reflected edge.
          const vec2 pontoonCenter = vec2(${pontoon.centerX.toFixed(2)},${((pontoon.minZ+pontoon.maxZ)*.5).toFixed(2)});
          const vec2 pontoonHalf = vec2(${((pontoon.maxX-pontoon.minX)*.5).toFixed(2)},${((pontoon.maxZ-pontoon.minZ)*.5).toFixed(2)});
          if (abs(wp.x - pontoonCenter.x) < pontoonHalf.x + 6.) {
            vec2 local = wp - pontoonCenter + bakedN*.65;
            vec2 ray = uSunDir.xz / max(uSunDir.y,.12);
            vec2 shadowEdge = abs(local + ray*${pontoon.deckY.toFixed(2)}) - pontoonHalf;
            float deckShade = 1.-smoothstep(-.15,.62,max(shadowEdge.x,shadowEdge.y));
            vec2 reflected = abs(local + V.xz*1.6 + (crest-.5)*1.3) - pontoonHalf;
            float contact = 1.-smoothstep(-.15,2.45,max(reflected.x,reflected.y));
            col *= 1.-.44*deckShade-.31*contact;
          }

          // Project the silhouette of the elevated deck and western truss on
          // the water plane. The GLB has six 11.33 m bays and 7 m high posts.
          if (abs(wp.x) < 34.0) {
            vec2 ray = uSunDir.xz / max(uSunDir.y, .12);
            vec2 p = wp + bakedN * .65;
            vec2 deck = abs(p + ray * 4.5);
            float shadow = (1.0 - smoothstep(9.03, 9.76, deck.x)) *
                           (1.0 - smoothstep(44.0, 47.0, deck.y));
            float post = ((-p.x - 9.15) / max(ray.x, .01) - 4.5) / 7.0;
            float bay = abs(p.y + ray.y * (4.5 + post * 7.0)) / (68.0 / 6.0);
            float top = abs(post - 1.0) * 7.0 + max(0.0, bay - 2.0) * 11.33;
            float upright = abs(fract(bay + .5) - .5) * 11.33;
            float diagonal = abs(fract(bay - post + .5) - .5) * 6.0;
            float brace = min(upright, diagonal + .15) + max(0.0, bay - 2.0) * 11.33;
            brace += max(0.0, abs(post - .5) - .5) * 7.0;
            float endBeam = abs(bay + post - 3.0) * 6.0 + max(0.0, 2.0 - bay) * 11.33;
            float truss = 1.0 - smoothstep(.10, .68, min(min(top, brace), endBeam));
            float reflection = abs(wp.x + V.x * 8.0 + (crest - .5) * 3.6 + (chop - .5) * 1.9);
            float occlusion = 1.0 - smoothstep(7.0, 14.0, reflection);
            col *= (1.0 - .56 * max(shadow, .87 * truss)) * (1.0 - .34 * occlusion);
          }
          vec2 fowUv = clamp((wp - uMapMin) / uMapSize, .002, .998);
          float losVis = texture2D(uFowMap, fowUv).r;
          col *= mix(.62, 1.0, smoothstep(.30, .88, losVis));
          float edgeAlpha = smoothstep(.0, .21, vDepth + (crest - .5) * .042);
          float opacity = edgeAlpha * mix(.58, .99, smoothstep(.04, .69, bedDepth));
          float fordAlpha = mix(.98,.42+.28*gravel,shoal) * smoothstep(-.22,-.13,vDepth);
          opacity = mix(opacity,fordAlpha,crossing);
          gl_FragColor = vec4(col*uSkyTint, max(opacity,shallows*.26));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.renderOrder = 1;
    this.waterMesh.name = 'siversk-river-water';
    this.worldGroup.add(this.waterMesh);
    if (this.isWebGL) {
      this._scatterVerges();
      addRiparianDetails(THREE, this.worldGroup, MapData, this._terrainUniforms.uRoadMask.value);
    }
  }

  // Downhill West Prong mountain river ribbon following MapData.RIVER_POLYLINE
  // with elevation-hugging water surface, rapids foam, and zero z-fighting.
  _buildLaurelGateRiver(bounds) {
    this._waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: this._sunDir.clone() },
      uSkyTint: { value:new THREE.Color(0xffffff) },
      uRiverNormal: { value: this._terrainPbr.river.normal },
      uBlastPos: { value: new THREE.Vector3(0, -100, 0) },
      uBlastIntensity: { value: 0 },
      uFowMap: { value: this._fowTexture },
      uMapMin: { value: new THREE.Vector2(bounds.minX, bounds.minZ) },
      uMapSize: { value: new THREE.Vector2(bounds.width, bounds.depth) }
    };

    this.waterMesh = buildWestProng(MapData, bounds, this.worldGroup, this._waterUniforms, this.terrainMesh.geometry, this._impactGround);
  }

  // Mount Laurel Gate hero stone arch bridge GLB + remaining 4 mountain crossings (C2-C5)
  _buildLaurelGateCrossings() {
    this.bridgeGroup = new THREE.Group();
    this.bridgeGroup.name = 'laurel-gate-crossings';
    this.worldGroup.add(this.bridgeGroup);
    this._ensureSoldierTemplates('orelia');

    const crossings = MapData.CROSSINGS || [];
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7a746b, roughness: 0.90, metalness: 0.04 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x575652, roughness: 0.92, metalness: 0.05 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.86, metalness: 0.06 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x624d38, roughness: 0.88, metalness: 0.04 });

    for (const c of crossings) {
      const grp = new THREE.Group();
      grp.name = 'crossing-' + c.id;
      grp.position.set(c.x, 0, c.z);
      // Local +X maps to (cos(c.yaw), 0, sin(c.yaw)) matching laurelGateData.js
      grp.rotation.y = -c.yaw;
      this.bridgeGroup.add(grp);

      if (c.id === 'c1_ccc_bridge') {
        // Immediate procedural double-arch granite fallback while stone_arch_bridge.glb loads
        const fb = new THREE.Group();
        const deck = new THREE.Mesh(new THREE.BoxGeometry(c.length, 0.72, c.width - 1.2), deckMat);
        deck.position.set(0, c.deckY - 0.36, 0);
        deck.receiveShadow = deck.castShadow = true;
        deck.name = 'bridge-deck';
        fb.add(deck);
        for (const sz of [-(c.width * 0.5 - 0.5), c.width * 0.5 - 0.5]) {
          const para = new THREE.Mesh(new THREE.BoxGeometry(c.length, 1.05, 0.85), stoneMat);
          para.position.set(0, c.deckY + 0.52, sz);
          para.castShadow = para.receiveShadow = true;
          fb.add(para);
        }
        for (const px of [-14.5, 0, 14.5]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(px === 0 ? 3.2 : 4.2, c.deckY + 0.4, c.width + 0.4), darkStoneMat);
          pier.position.set(px, (c.deckY - 0.4) * 0.5, 0);
          pier.castShadow = pier.receiveShadow = true;
          fb.add(pier);
        }
        grp.add(this._privateModel(fb));

        this._loadGltf('./assets/models/stone_arch_bridge.glb')
          .then((gltf) => {
            if (this._disposed) return;
            this._clearGroup(grp);
            const clone = SkeletonUtils.clone(gltf.scene);
            this._preparePbrTree(clone);
            clone.updateMatrixWorld(true);
            const deckNode = clone.getObjectByName('bridge-deck');
            let deckMaxY = 5.2;
            if (deckNode) {
              const dBox = new THREE.Box3().setFromObject(deckNode);
              if (Number.isFinite(dBox.max.y)) deckMaxY = dBox.max.y;
            }
            clone.position.y = c.deckY - deckMaxY;
            this._finishScenery(clone);
            grp.add(clone);
            freezeStaticMatrices(grp);
            this._shadowCache?.invalidate?.();
            this._redraw = true;
          })
          .catch(() => {});
      } else if (c.kind === 'bridge') {
        buildRoadSpan(grp, c);
      } else if (c.footOnly) {
        buildFootbridge(grp, c);
      } else {
        // C5 Gorge Boulder Shoal Ford (stepping river boulders + gravel shoal + bank guide posts)
        const rockGeo = new THREE.IcosahedronGeometry(1, 2);
        const fPos = rockGeo.attributes.position;
        for (let vi = 0; vi < fPos.count; vi++) {
          const vx = fPos.getX(vi), vy = fPos.getY(vi), vz = fPos.getZ(vi);
          const crag = 1.0 + 0.14 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.7 - vx * 1.3) + 0.08 * Math.sin(vy * 5.5 - vz * 4.1);
          fPos.setXYZ(vi, vx * crag, vy * crag * 0.9, vz * crag);
        }
        rockGeo.computeVertexNormals();
        const fordBoulders = [
          [-9.5, -5.8, 1.35], [-4.2, -6.2, 1.15], [3.5, -6.0, 1.4], [9.2, -5.6, 1.2],
          [-8.8, 5.9, 1.25], [-2.5, 6.4, 1.45], [4.8, 6.1, 1.15], [9.8, 5.7, 1.3],
          [-6.0, -2.4, 0.62], [-1.2, 1.8, 0.58], [3.4, -1.9, 0.65], [6.4, 2.2, 0.55],
          [-3.2, -3.5, 0.52], [1.8, 3.4, 0.60]
        ];
        for (const [bx, bz, sc] of fordBoulders) {
          const rock = new THREE.Mesh(rockGeo, sc > 0.9 ? darkStoneMat : stoneMat);
          rock.position.set(bx, (c.fordY ?? 1.5) - 0.12 + sc * 0.18, bz);
          rock.scale.set(sc * 1.25, sc * 0.55, sc * 0.95);
          rock.rotation.set(bx * 0.3, bz * 0.7, bx * 0.15);
          rock.castShadow = rock.receiveShadow = true;
          grp.add(rock);
        }
        for (const px of [-c.halfLength + 2.5, c.halfLength - 2.5]) {
          for (const pz of [-c.halfWidth + 0.6, c.halfWidth - 0.6]) {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.65, 7), timberMat);
            post.position.set(px, (c.fordY ?? 1.5) + 0.82, pz);
            post.castShadow = true;
            grp.add(post);
          }
        }
      }
    }
  }

  // Builds the 92m Central Steel Span Bridge at X=0, Z in [-46, +46], Deck Y=4.5m
  // Join the three approach/deck sections beneath one continuous riveted Pratt truss.
  _buildCentralBridge() {
    this.bridgeGroup = new THREE.Group();
    this.bridgeGroup.name = 'central-steel-bridge';
    buildSiverskCrossings(this.worldGroup);
    this.worldGroup.add(this.bridgeGroup);

    // Build crisp procedural fallback span immediately so frame 1 is complete
    const fallback = this._buildProceduralBridgeSpan();
    this.bridgeGroup.add(fallback);

    // Start the opening patrol in the same request wave as the bridge.
    this._ensureSoldierTemplates('orelia');
    this._loadGltf('./assets/models/bridge.glb')
      .then((gltf) => {
        if (this._disposed) return;
        this._clearGroup(this.bridgeGroup);

        // The drivable surface is 2 m in the asset. The crater lip reaches 2.08 m.
        // Span joints meet exactly at the piers, with a continuous 4.5 m roadway.
        for (let i = -1; i <= 1; i++) {
          const clone = gltf.scene.clone();
          this._preparePbrTree(clone, { isBridge: true });
          // Keep the asphalt, expansion joints and walkways at their own scale.
          // Only the paired steelwork spans the full 68 m between river piers.
          for (const part of clone.children) {
            if (!/^(Pratt|Portal)/.test(part.name)) continue;
            part.visible = i === 0;
            part.scale.z = (68 / 10.8) / (92 / 45);
          }
          clone.scale.set(3, 4.5 / 2, 92 / 45);
          clone.position.set(0, 0, i * 92 / 3);
          if (i === 1) clone.rotation.y = Math.PI;
          this.bridgeGroup.add(clone);
        }

        this._finishScenery(this.bridgeGroup);
        // Worn road paint continues across the span. Keep both lanes passable.
        const paint = new THREE.MeshStandardMaterial({ color: 0xa7a395, roughness: .98 });
        const stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(), paint, 17);
        const marking = new THREE.Object3D();
        for (let i = 0; i < 17; i++) {
          const edge = i >= 15;
          marking.scale.set(edge ? .115 : .16, .013, edge ? 91.9 : 2.65);
          marking.position.set(edge ? (i === 15 ? -7.1 : 7.1) : 0, 4.513, edge ? 0 : (i - 7) * 6);
          marking.updateMatrix();
          stripes.setMatrixAt(i, marking.matrix);
        }
        stripes.receiveShadow = true;
        this.bridgeGroup.add(stripes);

        // Reinforced concrete river piers beneath the two mid-river span joints
        const pierMat = new THREE.MeshStandardMaterial({ color: 0x5c5e5a, roughness: 0.88, metalness: 0.06 });
        for (const pz of [-45, -34, 34, 45]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(18.6, 6.4, 3.2), pierMat);
          pier.position.set(0, 1.0, pz);
          pier.castShadow = true;
          pier.receiveShadow = true;
          const cap = new THREE.Mesh(new THREE.BoxGeometry(20, .64, 4.2), pierMat);
          cap.position.set(0, 3.74, pz);
          cap.castShadow = cap.receiveShadow = true;
          this.bridgeGroup.add(pier, cap);
        }
        freezeStaticMatrices(this.bridgeGroup);
        this._shadowCache?.invalidate?.();
      })
      .catch(() => {
        // Keep clean procedural bridge fallback
      });
  }

  _buildProceduralBridgeSpan() {
    const g = new THREE.Group();
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.82, metalness: 0.08 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x454d54, roughness: 0.52, metalness: 0.65 });
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x62635e, roughness: 0.9, metalness: 0.05 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.7, 92), deckMat);
    deck.position.set(0, 4.15, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    deck.name = 'bridge-deck';
    g.add(deck);

    for (const sx of [-8.8, 8.8]) {
      const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 86), steelMat);
      topChord.position.set(sx, 10.2, 0);
      topChord.castShadow = true;
      g.add(topChord);
      for (let z = -42; z <= 42; z += 12) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.55), steelMat);
        post.position.set(sx, 7.2, z);
        post.castShadow = true;
        g.add(post);
      }
    }
    for (const pz of [-45, -15, 15, 45]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(19.2, 6.6, 3.0), pierMat);
      pier.position.set(0, 1.0, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      g.add(pier);
    }
    return this._privateModel(g);
  }

  // ============================================================================
  // SMART ASYNC .GLB LOADER, MATERIAL TUNING & SOLDIER TEMPLATE EXTRACTION
  // ============================================================================

  _dedupeGltfSharedTextures(gltf) {
    const parser = gltf?.parser;
    const json = parser?.json;
    const assocMap = parser?.associations;
    if (!json?.images || !json?.textures || !assocMap || !gltf.scene) return;
    const slots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
    const duplicates = new Set();
    gltf.scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const slot of slots) {
          const tex = mat[slot];
          if (!tex || !tex.isTexture) continue;
          const assoc = assocMap.get(tex);
          if (assoc == null || assoc.textures == null) continue;
          const texDef = json.textures[assoc.textures];
          const imgDef = texDef != null ? json.images[texDef.source] : null;
          if (!imgDef?.uri) continue;
          const key = `${imgDef.uri}|${tex.colorSpace}|${tex.flipY}|${tex.wrapS}|${tex.wrapT}|${tex.minFilter}|${tex.magFilter}`;
          const cached = this._sharedTextureCache.get(key);
          if (cached && cached !== tex) {
            mat[slot] = cached;
            duplicates.add(tex);
          } else if (!cached) {
            this._sharedTextureCache.set(key, tex);
          }
        }
      }
    });
    for (const dup of duplicates) dup.dispose();
  }

  getAssetLoader() {
    return this._assetPriority || null;
  }

  notifyBattleStart() {
    this._assetPriority?.notifyBattleStart?.();
  }

  _registerModelSettle(target, url) {
    if (!target || !this.isWebGL || this._disposed) return;
    if (classifyAssetTier(url, landscapeId ?? mapId) === 0) return;
    if (!this._assetPriority?.getProgress?.().ready) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    const baseScale = target.scale.clone();
    target.scale.set(baseScale.x * 0.96, baseScale.y * 0.9, baseScale.z * 0.96);
    target.updateMatrix();
    this._modelSettles ??= [];
    this._modelSettles.push({
      target,
      baseScale,
      startMs: performance.now(),
      durationMs: 180
    });
    this._redraw = true;
  }

  _updateModelSettles(now) {
    const list = this._modelSettles;
    if (!list || list.length === 0) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (!s.target || !s.target.parent) {
        list.splice(i, 1);
        continue;
      }
      const t = clamp((now - s.startMs) / s.durationMs, 0, 1);
      const ease = 1 - (1 - t) * (1 - t) * (1 - t);
      const sx = s.baseScale.x * (0.96 + 0.04 * ease);
      const sy = s.baseScale.y * (0.9 + 0.1 * ease);
      const sz = s.baseScale.z * (0.96 + 0.04 * ease);
      if (t >= 1) {
        s.target.scale.copy(s.baseScale);
        s.target.updateMatrix();
        s.target.updateMatrixWorld(true);
        list.splice(i, 1);
      } else {
        s.target.scale.set(sx, sy, sz);
        s.target.updateMatrix();
      }
    }
    this._redraw = true;
  }

  _loadGltf(url) {
    if (!this._gltfPromises.has(url)) {
      const rawLoad = this._assetPriority && this._priorityFetchGltf
        ? this._assetPriority.load(url, (u, ctx) => this._priorityFetchGltf(u, ctx))
        : loadModel(this.gltfLoader, url);
      const p = rawLoad
        .then((gltf) => {
          if (!this._disposed) this._dedupeGltfSharedTextures(gltf);
          return gltf;
        })
        .catch((err) => {
          this._gltfPromises.delete(url);
          throw err;
        });
      this._gltfPromises.set(url, p);
    }
    return this._gltfPromises.get(url);
  }

  _prewarmCoreModels() {
    // Vehicle types are requested by their actual loadout, including wheeled BTRs.
    for (const faction of ['orelia', 'severia']) this._ensureSoldierTemplates(faction);
  }

  _finishScenery(model) {
    this._scenerySkin ??= scenerySkin(landscapeId ?? mapId, new URLSearchParams(globalThis.location?.search).get('skin'));
    this._scenerySkin(model);
  }

  _preparePbrTree(root, opts = {}) {
    const hwAniso = this.isWebGL ? (this.renderer.capabilities.getMaxAnisotropy?.() ?? 1) : 1;
    const maxAniso = Math.max(1, Math.min(8, hwAniso));
    let turretObj = null;

    root.traverse((obj) => {
      const name = obj.name || '';
      const low = name.toLowerCase();

      if (!turretObj && (name === 'Turret' || name === 'animated-turret' || low === 'turret')) {
        turretObj = obj;
      }

      if (opts.isBridge) {
        // Hide embedded river water strip inside bridge.glb so our full-valley GLSL river flows underneath
        if (low.includes('siversk') || low.includes('current') || low.includes('water')) {
          obj.visible = false;
          return;
        }
        // These belong to the standalone diorama. The playable map supplies its own cover and piers.
        if (low.includes('abutment') || low.includes('roadblock')) {
          obj.visible = false;
          return;
        }
      }

      if (!obj.isMesh) return;
      obj.castShadow = obj.receiveShadow = true;

      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        const nextMats = list.map((m) => {
          if (!m) return m;
          const target = opts.cloneMaterials ? m.clone() : m;
          if (opts.cloneMaterials) target.userData.clonedForInstance = true;
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => {
            if (target[k]) target[k].anisotropy = maxAniso;
          });
          if ('envMapIntensity' in target) {
            target.envMapIntensity = (target.metalness || 0) > 0.3 ? 0.88 : 0.52;
          }
          const isAmberGlow = opts.preserveAmberGlow && (
            low.includes('amber') ||
            (target.name || '').toLowerCase().includes('amber') ||
            (target.emissive && target.emissive.r > 0.5)
          );
          if (isAmberGlow) {
            target.emissive?.setHex(0xe89a3c);
            target.emissiveIntensity = opts.amberIntensity ?? 0.92;
          } else if (typeof target.emissiveIntensity === 'number' && target.emissiveIntensity > 0.32) {
            target.emissiveIntensity = 0.32;
          }
          return target;
        });
        obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
      }

    });

    return { turretObj };
  }

  _ensureSoldierTemplates(faction) {
    const key = faction + '_standing';
    if (this._soldierTemplates.has(key) || this._soldierRigTemplates?.has(faction)) return;
    this._soldierTemplates.set(key, null);
    this._loadGltf(`./assets/models/field_${faction}.glb`).then(gltf => {
      if (this._disposed) return;
      const { scene } = gltf;
      this._preparePbrTree(scene);
      const rigTemplate = extractSoldierRigTemplate(gltf, faction);
      if (rigTemplate) this._soldierRigTemplates.set(faction, rigTemplate);
      for (const mesh of scene.children) {
        if (mesh === rigTemplate?.root || mesh.name === 'rig_soldier' || mesh.isSkinnedMesh) continue;
        if (mesh.name.startsWith('standing')) prepareMarch(mesh);
        if (mesh.name.startsWith('prone')) prepareCrawl(mesh);
        this._soldierTemplates.set(faction + '_' + mesh.name, mesh);
      }
      this._upgradeInfantryVisuals(faction);
    }).catch(() => {
      this._soldierTemplates.delete(key);
    });
  }

  _upgradeInfantryVisuals(faction) {
    for (const rec of this._unitRecords.values()) {
      if (!rec.isVehicle && rec.faction === faction) {
        rec.needsRebuild = true;
        // The title tableau has no simulation ticks to trigger a future rebuild.
        const u = rec.unitData;
        if (rec.root.visible && u) {
          this._updateInfantrySoldiers(rec, u, this._buildingRecords.get(u.garrisonBuildingId));
        }
      }
    }
  }

  // ============================================================================
  // STATIC & SEMI-DYNAMIC WORLD ENTITIES (BUILDINGS, FORESTS, PROPS, VLS)
  // ============================================================================

  _ensureStaticMapEntities(state) {
    if (!state) return;

    if (this.isWebGL && !this._woodlandKit) {
      this._woodlandKit = createWoodlandKit();
      if (!landscapeId) {
        // The authored map provides its own roads, forest stands, props and
        // landmarks. Keep the terrain and cover shared with the simulation.
        this._woodlandScreens = landscapeScreens(mapId, THREE, this.worldGroup,
          this._woodlandKit, placeTrees, clearPlantingSite, MapData);
        if (mapId === 'plain') clearTreeMargins(this._terrainUniforms.uFieldMap.value,
          getMapBounds(), this._woodlandScreens);
        dressEarthworks(this.worldGroup);
      } else if (isLaurelGate) {
        this._woodlandScreens = this._buildLaurelGateLandscape();
        buildLaurelTown(this.worldGroup, getSurfaceY);
        this._woodlandScreens.push(...buildAppleRows(this.worldGroup, this._woodlandKit, getSurfaceY));
        buildLaurelUnderstory(this.worldGroup, getGroundY);
        buildLaurelMotorCourt(this.worldGroup, getSurfaceY);
        buildLaurelCamp(this.worldGroup, getSurfaceY);
        buildLaurelCheckpoint(this.worldGroup, getSurfaceY);
        dressEarthworks(this.worldGroup);
      } else {
        this._woodlandScreens = buildWorldDressing(this._woodlandKit, this.worldGroup);
        if (hasRiver) {
          this._woodlandScreens.push(...addSettlement(THREE, this.worldGroup, MapData, this._woodlandKit, this._woodlandScreens));
        }
        // Decorative copses are placed after roads, buildings and hedges.
        const field = this._terrainUniforms?.uFieldMap?.value;
        if (field) clearTreeMargins(field, getMapBounds(), this._woodlandScreens);
        if (isAxle) this._parish = addAxleLandscape(this.worldGroup);
        addFarmProps(THREE, this.worldGroup, MapData);
        dressEarthworks(this.worldGroup);
        buildHedgerows(this._woodlandKit, this.worldGroup);
      }
      for (const screen of this._woodlandScreens || []) {
        prepareCanopyMeshes(screen.canopyMeshes);
      }
      if (landscapeId) this.worldGroup.add(parkLorry(landscapeId, getSurfaceY));
      // Dressing is built once. Replay seeks and simulation ticks reuse it.
      freezeStaticMatrices(this.worldGroup, { exclude: [this.waterMesh, this.bridgeGroup] });
    }

    // 1. Buildings (with automatic roof cutaway & rubble hot-swapping!)
    const buildings = state.buildings || MapData.INITIAL_BUILDINGS || [];
    for (const b of buildings) {
      // Fixed collision tiles are rendered by their parent landmark.
      if (!landscapeId && b.fixed) continue;
      if (!this._buildingRecords.has(b.id)) {
        this._createBuildingRecord(b);
      }
    }

    // 2. Forests (with Canopy_* automatic fade!)
    const forests = state.forests || MapData.INITIAL_FORESTS || [];
    for (const f of forests) {
      if (!this._forestRecords.has(f.id)) {
        this._createForestRecord(f);
      }
    }

    // 3. Tactical Cover & Supply Props
    const props = state.props || MapData.INITIAL_PROPS || [];
    for (const p of props) {
      if (!this._propRecords.has(p.id)) {
        this._createPropRecord(p);
      }
    }

    // 4. Victory Locations (capture rings + beacons)
    const vls = this.exploring ? [] : state.vls || MapData.INITIAL_VLS || [];
    for (let idx = 0; idx < vls.length; idx++) {
      const vl = vls[idx];
      if (!this._vlRecords.has(vl.id)) {
        this._createVlRecord(vl, idx);
      }
    }

    if (!this._propBatchHandle && this._propRecords.size > 0) {
      this._schedulePropBatching();
    }

    this._syncTreeImpostors();
  }

  _getImpostorLighting() {
    return {
      hemiSky: this.hemiLight?.color?.getHex?.() ?? (isLaurelGate ? 0xabbfd1 : 0xc4d8ec),
      hemiGround: this.hemiLight?.groundColor?.getHex?.() ?? (isLaurelGate ? 0x7d6951 : 0x3b3529),
      hemiIntensity: this.hemiLight?.intensity ?? (isLaurelGate ? 0.66 : 0.56),
      sunDir: this._sunDir,
      sunColor: this.sun?.color?.getHex?.() ?? (isLaurelGate ? 0xf0cca0 : 0xffefd5),
      sunIntensity: this.sun?.intensity ?? (isLaurelGate ? 2.7 : 2.6),
      rimColor: this.rimLight?.color?.getHex?.() ?? (isLaurelGate ? 0xbacde2 : 0x7a9ec4),
      rimIntensity: this.rimLight?.intensity ?? (isLaurelGate ? 0.58 : 0.52),
      rimPosition: this.rimLight?.position
    };
  }

  _syncTreeImpostors() {
    if (
      !this.isWebGL ||
      !this.renderer ||
      typeof this.renderer.render !== 'function' ||
      !this._woodlandKit ||
      this._contextLost ||
      this._disposed
    ) {
      return;
    }
    const sourceCount = (this._forestRecords?.size || 0) + (this._woodlandScreens?.length || 0);
    if (sourceCount === 0 || (this._treeImpostors && this._treeImpostorSourceCount === sourceCount)) {
      return;
    }
    if (!this._treeImpostors) {
      this._treeImpostors = new TreeImpostorSystem({
        kit: this._woodlandKit,
        forestsGroup: this.forestsGroup,
        frameUbo: this._frameUbo
      });
    }
    if (!this._treeImpostors.atlasBaked) {
      this._treeImpostors.bakeAtlas(this.renderer, this._getImpostorLighting());
    }
    if (this.environment && this.environment.settings.season!=='original') this.environment.recolor();
    this._treeImpostors.collectTrees(this._forestRecords, this._woodlandScreens || []);
    this._treeImpostorSourceCount = sourceCount;
    if (this._treeImpostors.updateForCameraHeight(sceneryHeight(this))) {
      this._shadowCache?.invalidate?.();
    }
  }

  _createBuildingRecord(b) {
    if (!landscapeId && houseStyle[b.name]) b = {...b, style:houseStyle[b.name]};
    const group = new THREE.Group();
    const y = getGroundY(b.x, b.z);
    group.position.set(b.x, y, b.z);
    group.rotation.y = -(b.rotY || 0);
    this.buildingsGroup.add(group);

    // Match the local axes used by the collision and firing-window tests.
    const localW = b.width || 24;
    const localD = b.depth || 16;
    const localH = b.height || 14;
    if (!landscapeId) {
      // Cable-yard plots sit on a 10.5% grade. Extend the footing down to
      // the low corner without raising the entrance or the garrison plane.
      let footing = 0;
      for (const dx of [-localW/2, localW/2]) for (const dz of [-localD/2, localD/2]) {
        footing = Math.max(footing, y - getGroundY(b.x+dx,b.z+dz));
      }
      if (footing > .55) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(localW,footing+.15,localD),
          new THREE.MeshStandardMaterial({color:0x736b5f,roughness:.95}));
        base.position.y = -footing/2;
        base.castShadow = base.receiveShadow = true;
        group.add(base);
      }
    }

    // Terrain-conforming rubble ground scree apron (activated when building collapses to rubbled state!)
    const rubbleApron = this._createTerrainConformingPatch(
      b.x,
      b.z,
      localW * 1.35,
      localD * 1.35,
      isConcreteRuin(b) ? this._concreteSpillMat : this._rubbleCraterMat,
      0.16,
      group.rotation.y,
      0.06
    );
    rubbleApron.visible = (b.state || 'intact') === 'rubbled';
    this.destructibleGroup.add(rubbleApron);

    const rec = {
      id: b.id,
      kind: b.kind,
      x: b.x,
      y,
      z: b.z,
      localW,
      localD,
      localH,
      concrete: isConcreteRuin(b),
      motel: b.kind === 'apartment' && b.style === 'motel',
      rotY: b.rotY || 0,
      group,
      rubbleApron,
      variants: { intact: null, cutaway2: null, rubbled: null },
      activeVariant: 'intact',
      damageStage: 0
    };

    // Allocate the detailed ruin on the first collapse. Keep it across replay
    // seeks so toggling damage never rebuilds the rubble or fetches a GLB.
    const ruin = new THREE.Group();
    ruin.name = 'Collapse · ' + b.id;
    if (rec.motel) {
      rec.variants = { intact:motelHouse(b), cutaway2:interior(b), rubbled:ruin };
    } else if (b.kind === 'church') {
      rec.variants = { intact:churchExterior(), cutaway2:interior(b), rubbled:ruin };
    } else if (isLaurelGate && b.id === 'mynatt_mill') {
      const { house, footing, drive, wheel } = buildGristmill(b, y);
      rec.variants = { intact:house, cutaway2:interior(b), rubbled:ruin };
      group.add(footing, drive);
      rec.millDrive = drive;
      rec.millFooting = footing;
      this._waterWheel = wheel;
    } else if (b.kind === 'windmill') {
      const { rotor, ...variants } = buildWindmill();
      this._millRotor = rotor;
      rec.variants = variants;
    } else if (b.kind === 'bunker') {
      rec.variants = {
        intact: this._buildProceduralBuilding('bunker', localW, localH, localD, 'intact'),
        cutaway2: bunkerInterior(b),
        rubbled: ruin
      };
      if (b.id === 'bunker_east_knob') {
        rec.bastion = eastBastion(b, getGroundY);
        rec.roof = rec.bastion.getObjectByName('Shattered roof');
        rec.bastion.visible = false;
        rec.variants.cutaway2.add(rec.bastion);
      }
    } else if (b.kind === 'lodge') {
      rec.variants = {
        intact: this._buildProceduralBuilding('lodge', localW, localH, localD, 'intact'),
        cutaway2: interior(b),
        rubbled: ruin
      };
    } else if (b.kind === 'trestle') {
      const span = new THREE.Group();
      buildTrestleFallback(span);
      rec.variants = { intact:this._privateModel(span), cutaway2:new THREE.Group(), rubbled:ruin };
    } else if (b.kind === 'gateway') {
      const archFb = this._buildProceduralBuilding('gateway', localW, localH, localD, 'intact');
      rec.variants = {
        intact: archFb,
        cutaway2: archFb.clone(),
        rubbled: ruin
      };
    } else {
      for (const variant of Object.keys(rec.variants)) {
        rec.variants[variant] = b.kind==='house' && variant==='intact' ?
          (isOrchard || isAxle || isLaurelGate ? villageHouse(b) : siverskCottage(b))
          : variant==='cutaway2' && (b.kind==='house'||b.kind==='silo') ?
          interior(b) : variant==='rubbled' ? ruin : this._buildProceduralBuilding(b.kind, localW, localH, localD, variant);
      }
    }
    if (rec.variants.rubbled === ruin) {
      rec.ensureRuin = salvage => {
        ruin.add(masonryDebris(b, true, salvage ? rec.variants.intact : null));
        rec.ensureRuin = null;
      };
    }
    rec.variants.cutaway2.visible = false;
    rec.variants.rubbled.visible = false;
    group.add(rec.variants.intact, rec.variants.cutaway2, rec.variants.rubbled);
    this._buildingRecords.set(b.id, rec);

    // A late GLB must inherit the live stage, even after a replay seek.
    const replaceVariant = (key, model) => {
      if (key === 'intact') restoreExterior(rec);
      this._finishScenery(model);
      group.remove(rec.variants[key]);
      this._disposeTree(rec.variants[key]);
      model.visible = rec.activeVariant === key;
      rec.variants[key] = model;
      group.add(model);
      if (key === 'intact' && model.visible) fractureExterior(rec,b,rec.damageStage);
      this._redraw = true;
    };

    // Keep the standard house cutaway and rubble states for the rural buildings.
    const homestead = isLaurelGate && (
      ['mynatt_pavilion_w', 'orchard_packhouse'].includes(b.id) ? 'mynatt_cantilever_barn' :
      ['mynatt_cabin_e', 'highline_timber_office', 'highline_fire_warden'].includes(b.id) ? 'mynatt_log_cabin' : null
    );
    const landmark = homestead ||
      (b.kind === 'gateway' ? 'park_gateway_arch' :
       b.kind === 'bunker' ? 'pillbox_bunker' :
       b.kind === 'lodge' ? 'visitor_lodge' : null);
    if (landmark) {
      const url = `./assets/models/${landmark}.glb`;
      this._loadGltf(url)
        .then((gltf) => {
          if (this._disposed) return;
          const clone = SkeletonUtils.clone(gltf.scene);
          const preserveAmberGlow = b.kind === 'lodge' || b.kind === 'gateway' || homestead === 'mynatt_log_cabin';
          this._preparePbrTree(clone, {
            preserveAmberGlow,
            amberIntensity: b.kind === 'lodge' ? 0.92 : 0.78,
            cloneMaterials: preserveAmberGlow
          });
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.005) {
            clone.position.y -= box.min.y;
          }
          // Seat the stone piers just below the lowest corner of these gently sloping plots.
          if (homestead) clone.position.y -= 0.065;
          const wrap = new THREE.Group();
          wrap.add(clone);
          // Subtle buried stone plinth skirt keeps sloped-ridge bunker/lodge bases grounded on steep terrain
          if (b.kind === 'bunker' || b.kind === 'lodge') {
            const skirtMat = new THREE.MeshStandardMaterial({ color: 0x5c5852, roughness: 0.94, metalness: 0.04 });
            const skirt = new THREE.Mesh(new THREE.BoxGeometry(localW * 0.98, 1.3, localD * 0.98), skirtMat);
            skirt.position.y = -0.62;
            skirt.receiveShadow = true;
            wrap.add(skirt);
          }
          replaceVariant('intact',wrap);
          this._registerModelSettle(wrap, url);
        })
        .catch(() => {});
    } else if (b.kind === 'apartment' && !rec.motel) {
      // Reference intact dimensions: 12.02m × 10.73m × 8.19m (intact and cutaway)
      const sx = localW / 12.02;
      const sy = localH / 10.73;
      const sz = localD / 8.19;
      const requested = new Set();
      rec.loadVariant = (stateKey) => {
        if (requested.has(stateKey)) return;
        requested.add(stateKey);
        this._loadGltf(`./assets/models/apartment_${stateKey}.glb`)
          .then((gltf) => {
            if (this._disposed) return;
            const clone = SkeletonUtils.clone(gltf.scene);
            this._preparePbrTree(clone);
            clone.scale.set(sx, sy, sz);
            dressFlats(clone,b,stateKey);
            if (stateKey === 'intact') dressPanelBlock(clone,b);
            replaceVariant(stateKey,clone);
            this._registerModelSettle(clone, `./assets/models/apartment_${stateKey}.glb`);
          })
          .catch(() => requested.delete(stateKey));
      };
      rec.loadVariant('intact');
    } else if (rec.motel || b.kind === 'silo' || b.kind === 'house' || b.kind === 'trestle') {
      const url =
        b.kind === 'silo'
          ? './assets/models/grain_silo.glb'
          : b.kind === 'trestle'
            ? './assets/models/ruined_trestle.glb'
            : './assets/models/rural_house.glb';
      this._loadGltf(url)
        .then((gltf) => {
          if (this._disposed) return;
          if (rec.motel || b.kind === 'house') {
            dressHouse(rec.variants.intact,gltf.scene);
            if (rec.millDrive) {
              dressHouse(rec.millFooting, gltf.scene);
              dressHouse(rec.millDrive, gltf.scene);
              dressHouse(this._waterWheel, gltf.scene);
              this._finishScenery(rec.millFooting);
              this._finishScenery(rec.millDrive);
            }
            this._preparePbrTree(rec.variants.intact);
            this._finishScenery(rec.variants.intact);
            if (this._village) this._village.dirty=true;
            this._redraw = true;
            return;
          }
          const clone = SkeletonUtils.clone(gltf.scene);
          this._preparePbrTree(clone);
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          const bw = Math.max(1, box.max.x - box.min.x);
          const bh = Math.max(1, box.max.y - box.min.y);
          const bd = Math.max(1, box.max.z - box.min.z);
          // The railhead sits at +1.90 m, above a riverbed at -2.20.
          // Keep the simulation's full cover volume independent of the art.
          const modelH = b.kind === 'trestle' ? 4.1 : localH;
          clone.position.set(
            -((box.min.x + box.max.x) * 0.5) * (localW / bw),
            -box.min.y * (modelH / bh),
            -((box.min.z + box.max.z) * 0.5) * (localD / bd)
          );
          clone.scale.set(localW / bw, modelH / bh, localD / bd);
          if (b.kind === 'silo') dressGranary(clone,b);

          const wrap = new THREE.Group();
          wrap.add(clone);

          // The cutaway is independently modeled. Hiding the roof alone
          // leaves a solid attic, and a grain silo has no removable roof.
          replaceVariant('intact',wrap);
          this._registerModelSettle(wrap, url);
        })
        .catch(() => {});
    }
  }

  _buildProceduralBuilding(kind, w, h, d, variant) {
    const g = new THREE.Group();
    if (kind === 'gateway') {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x777066, roughness: 0.92, metalness: 0.04 });
      const timberMat = new THREE.MeshStandardMaterial({ color: 0x463322, roughness: 0.86, metalness: 0.05 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2f, roughness: 0.88 });
      const signMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1d, roughness: 0.78 });
      for (const sx of [-9.8, 9.8]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7.6, 3.6), stoneMat);
        pier.position.set(sx, 3.8, 0);
        pier.castShadow = pier.receiveShadow = true;
        g.add(pier);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(23.5, 1.35, 1.5), timberMat);
      beam.position.set(0, 7.65, 0);
      beam.castShadow = beam.receiveShadow = true;
      g.add(beam);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(24.2, 1.4, 3.2), roofMat);
      hood.position.set(0, 9.1, 0);
      hood.castShadow = true;
      g.add(hood);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.1, 0.25), signMat);
      sign.position.set(0, 7.7, 0.82);
      g.add(sign);
      return this._privateModel(g);
    }

    if (kind === 'bunker') {
      const concMat = new THREE.MeshStandardMaterial({ color: 0x6f6e68, roughness: 0.92, metalness: 0.05 });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x49543a, roughness: 0.95 });
      const slitMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.98 });
      const bagMat = new THREE.MeshStandardMaterial({ color: 0x8a7d63, roughness: 0.95 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.76, d * 0.88), concMat);
      body.position.set(0, h * 0.38, -0.2);
      body.castShadow = body.receiveShadow = true;
      g.add(body);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.55, d * 0.98), concMat);
      brow.position.set(0, h * 0.82, 0.25);
      brow.castShadow = brow.receiveShadow = true;
      g.add(brow);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.45, d * 0.82), mossMat);
      roof.position.set(0, h * 0.96, 0);
      roof.receiveShadow = true;
      g.add(roof);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 0.58, 0.45), slitMat);
      slit.position.set(0, h * 0.54, d * 0.44);
      g.add(slit);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.85, 0.95), bagMat);
      apron.position.set(0, 0.42, d * 0.46);
      apron.castShadow = apron.receiveShadow = true;
      g.add(apron);
      return this._privateModel(g);
    }

    if (kind === 'lodge') {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7b7469, roughness: 0.90 });
      const logMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.86 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b342d, roughness: 0.84 });
      const amberMat = new THREE.MeshStandardMaterial({
        color: 0xe89a3c, emissive: 0xe89a3c, emissiveIntensity: 0.92, roughness: 0.35
      });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), stoneMat);
      lower.position.y = 1.8;
      lower.castShadow = lower.receiveShadow = true;
      g.add(lower);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 3.2, d * 0.94), logMat);
      upper.position.y = 5.2;
      upper.castShadow = upper.receiveShadow = true;
      g.add(upper);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.68, 3.8, 4), roofMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(1.08, 1, d / w);
      roof.position.y = 8.7;
      roof.castShadow = true;
      g.add(roof);
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(2.6, 11.2, 2.4), stoneMat);
      chimney.position.set(w * 0.34, 5.6, -d * 0.25);
      chimney.castShadow = true;
      g.add(chimney);
      for (let i = -3; i <= 3; i++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.14), amberMat);
        win.position.set(i * 2.9, 2.1, d * 0.5 + 0.04);
        g.add(win);
      }
      return this._privateModel(g);
    }

    if (kind === 'silo') {
      const concMat = new THREE.MeshStandardMaterial({ color: 0x8a877e, roughness: 0.88, metalness: 0.06 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b5258, roughness: 0.62, metalness: 0.38 });
      const effH = variant === 'cutaway2' ? h * 0.65 : h;
      for (let i = 0; i < 4; i++) {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, effH, 18), concMat);
        cyl.position.set(-7.5 + i * 5.0, effH * 0.5, -2.5);
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        g.add(cyl);
      }
      const annex = new THREE.Mesh(new THREE.BoxGeometry(w * 0.75, effH * 0.45, d * 0.44), roofMat);
      annex.position.set(0, effH * 0.225, d * 0.26);
      annex.castShadow = true;
      annex.receiveShadow = true;
      g.add(annex);
      return this._privateModel(g);
    }

    const wallCol = kind === 'house' ? 0x7d5646 : 0x8a867c;
    const wallMat = new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.88, metalness: 0.05 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4045, roughness: 0.78, metalness: 0.18 });
    const effH = variant === 'cutaway2' ? h * 0.48 : h * 0.82;

    if (variant === 'cutaway2') {
      // Hollow room interior walls + floor slab for tactical cutaway clarity
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), roofMat);
      floor.position.y = effH * 0.5;
      floor.receiveShadow = true;
      g.add(floor);
      const t = 0.55;
      const nWall = new THREE.Mesh(new THREE.BoxGeometry(w, effH, t), wallMat);
      nWall.position.set(0, effH * 0.5, -d * 0.5 + t * 0.5);
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(w, effH, t), wallMat);
      sWall.position.set(0, effH * 0.5, d * 0.5 - t * 0.5);
      const wWall = new THREE.Mesh(new THREE.BoxGeometry(t, effH, d), wallMat);
      wWall.position.set(-w * 0.5 + t * 0.5, effH * 0.5, 0);
      const eWall = new THREE.Mesh(new THREE.BoxGeometry(t, effH, d), wallMat);
      eWall.position.set(w * 0.5 - t * 0.5, effH * 0.5, 0);
      const midWall = new THREE.Mesh(new THREE.BoxGeometry(t, effH, d * 0.85), wallMat);
      midWall.position.set(0, effH * 0.5, 0);
      [nWall, sWall, wWall, eWall, midWall].forEach((m) => {
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      });
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, effH, d), wallMat);
      body.position.y = effH * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, h * 0.16, d + 0.6), roofMat);
      roof.position.y = effH + h * 0.08;
      roof.castShadow = true;
      roof.receiveShadow = true;
      g.add(roof);
    }
    return this._privateModel(g);
  }

  // Builds a terrain-conforming normal-mapped ground decal patch (used for blast craters and rubbled buildings)
  _createTerrainConformingPatch(cx, cz, spanW, spanD, material, uvScale = 0.14, rotY = 0, liftY = 0.045) {
    const segs = 10;
    const geo = new THREE.PlaneGeometry(spanW, spanD, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);

    // Keep alphaMap on uv (0..1) and tile detail via world-proportional repeat if non-alpha,
    // or keep crisp 1:1 feathered UV while vertex heights conform strictly to terrain slopes!
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = cx + lx * cosR + lz * sinR;
      const wz = cz - lx * sinR + lz * cosR;
      const wy = getGroundY(wx, wz) + liftY;
      pos.setXYZ(i, wx, wy, wz);
      // Keep 0..1 UVs for radial feathered alphaMap!
      uv.setXY(i, lx / spanW + 0.5, lz / spanD + 0.5);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  _ensureCraterClodPool() {
    if (this._craterClodPool) return this._craterClodPool;
    if (!this._craterClodMat) {
      this._craterClodMat = new THREE.MeshStandardMaterial({
        color: 0x4c443b,
        roughness: 0.94,
        metalness: 0.04
      });
    }
    const maxClods = 160 * 6;
    const pool = new THREE.InstancedMesh(this._vfxGeos.debris, this._craterClodMat, maxClods);
    pool.castShadow = true;
    pool.receiveShadow = true;
    pool.frustumCulled = false;
    pool.count = 0;
    pool.visible = false;
    this.destructibleGroup.add(pool);
    this._craterClodPool = pool;
    this._craterClodHandles ??= [];
    return pool;
  }

  _releaseCraterClods(handle) {
    if (!handle || handle.blockIdx < 0 || !this._craterClodPool || !this._craterClodHandles) return;
    const idx = handle.blockIdx;
    const lastIdx = this._craterClodHandles.length - 1;
    if (idx < 0 || idx > lastIdx || this._craterClodHandles[idx] !== handle) {
      handle.blockIdx = -1;
      return;
    }
    const pool = this._craterClodPool;
    if (idx !== lastIdx) {
      const moved = this._craterClodHandles[lastIdx];
      pool.instanceMatrix.array.copyWithin(idx * 96, lastIdx * 96, lastIdx * 96 + 96);
      this._craterClodHandles[idx] = moved;
      moved.blockIdx = idx;
    }
    this._craterClodHandles.pop();
    handle.blockIdx = -1;
    pool.count = this._craterClodHandles.length * 6;
    pool.visible = pool.count > 0;
    pool.instanceMatrix.needsUpdate = true;
  }

  // Builds a 3D sculpted normal-mapped artillery shell crater with depressed scorched bowl, raised earthen berm & shattered chunks
  _create3DCraterMesh(cx, cz, radius = 3.6) {
    const group = new THREE.Group();
    const terrain=getTerrainKind(cx,cz);
    const hard=terrain==='asphalt' || terrain==='urban' || terrain==='cobblestone';
    let excavated=Boolean(this._craterGround);
    for(let i=0;i<9 && excavated;i++) {
      const a=i*Math.PI/4, d=i===8 ? 0 : radius*.75;
      const x=cx+Math.cos(a)*d, z=cz+Math.sin(a)*d;
      if(MapData.isWaterAt(x,z) || MapData.isOnBridge(x,z) || MapData.isOnFootbridge(x,z) || MapData.isOnFord(x,z)) excavated=false;
    }
    group.userData.excavated=excavated;
    const {geo,clods}=impactBowl(cx,cz,radius,hard,(x,z)=>{
      const y=this._impactGround?.(x,z);
      return Number.isFinite(y) ? y : getGroundY(x,z);
    },excavated);
    const bowlMesh = new THREE.Mesh(geo, this._impactBowlMat);
    bowlMesh.receiveShadow = true;
    group.add(bowlMesh);

    // 6 scattered 3D concrete / dark earth debris clods around the crater berm lip (pooled InstancedMesh)
    const clodCount = 6;
    const pool = this._ensureCraterClodPool();
    const blockIdx = this._craterClodHandles.length;
    if (blockIdx < 160) {
      const dummy = (this._poolDummy ??= new THREE.Object3D());
      const base = blockIdx * clodCount;
      for (let i = 0; i < clodCount; i++) {
        const ang = (i / clodCount) * Math.PI * 2 + ((cx * 0.37 + cz * 0.19) % 3.14);
        const [wx,wy,wz]=clods[i];
        const sc = (0.54 + (i % 3) * 0.31) * (radius / 3.5);
        dummy.position.set(wx,wy-.03*sc,wz);
        dummy.scale.set(sc * 1.2, sc * 0.65, sc);
        dummy.rotation.set(i * 0.9, ang, i * 0.5);
        dummy.updateMatrix();
        pool.setMatrixAt(base + i, dummy.matrix);
      }
      const handle = { blockIdx };
      this._craterClodHandles.push(handle);
      pool.count = this._craterClodHandles.length * clodCount;
      pool.visible = true;
      pool.instanceMatrix.needsUpdate = true;
      group.userData.clodHandle = handle;
      geo.addEventListener('dispose', () => this._releaseCraterClods(handle));
    }

    group.userData.radius = radius;
    group.userData.bowlGeo = geo;
    group.userData.cx = cx;
    group.userData.cz = cz;
    return group;
  }

  // Appalachian woodland builder for Laurel Gate: deep eastern hemlocks vs desaturated autumn maples
  _buildLaurelGateForest(group, f, canopy) {
    const kit = this._woodlandKit;
    if (!kit) return;
    let seed = (Math.imul(Math.round(f.x * 13 + 3849), 1664525) + Math.round(f.z * 311 + 1013904223)) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const isMaple = f.foliage === 'maple';
    const hemlockTints = [0xc9d8bd, 0xc1caba, 0xefe4ba, 0xb6c9ac, 0xeee2bb];
    const mapleTints = [0xe8bd79, 0xe69762, 0xc87c59, 0xe6b77c, 0xe4db84, 0xc7936f, 0xbac27a, 0xdeb490];
    const understoryTints = [0xc0c385, 0xdbad7e, 0xd7b874, 0xe7c37a];
    const pineChance = isMaple ? 0.22 : 0.72;
    const trees = [];
    const maxAttempts = Math.round(f.radius ** 2 * (f.fringe ? .068 : .185));
    const buildings = MapData.INITIAL_BUILDINGS || [];
    const props = MapData.INITIAL_PROPS || [];

    for (let i = 0; i < maxAttempts; i++) {
      const a = rand() * Math.PI * 2;
      const r = (f.radius || 34) * Math.sqrt(rand());
      const x = f.x + Math.cos(a) * r;
      const z = f.z + Math.sin(a) * r;
      if (Math.abs(x) > 475 || Math.abs(z) > 315) continue;
      const terr = getTerrainKind(x, z);
      if ((terr !== 'forest' && terr !== 'field') || !clearLaurelTree(x, z)) continue;
      // Keep the log cabin's porch visible across the spur.
      if (x > -224 && x < -196 && z > 198 && z < 223) continue;
      if (buildings.some((b) => Math.abs(x - b.x) < b.width * 0.5 + 3.2 && Math.abs(z - b.z) < b.depth * 0.5 + 3.2)) continue;
      if (props.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.radius + 2.5) ** 2)) continue;
      if (trees.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 14.5)) continue;

      // Feather outer trees and vary age in patches. The crown already has
      // baked needle/leaf colours, so the instance tint is only a light stain.
      const patch = Math.sin(x * .18 + z * .11) * Math.cos(z * .16 - x * .1);
      const isPine = rand() < pineChance + patch * .21;
      const edge = THREE.MathUtils.smoothstep(r / f.radius, .67, 1);
      if (edge > .4 && rand() < edge * .46) continue;
      const h = ((isPine ? .81 : .72) + rand() * .61 + patch * .18) *
        (1 - edge * .36) * (f.fringe ? .76 : 1);
      const palette = isPine ? hemlockTints : isMaple ? mapleTints : understoryTints;
      const tint = new THREE.Color(palette[Math.floor(rand() * palette.length)]);
      trees.push({
        species: isPine ? 'pine' : 'birch',
        x, z,
        w: h * (isPine ? 1.38 : 1.24) * (0.9 + 0.3 * rand()),
        h: h * (isPine ? 1.18 : 1.04),
        angle: rand() * Math.PI * 2,
        tint
      });
    }

    placeTrees(kit, group, trees, canopy, f);
    return trees;
  }

  // Appalachian mountain gorge dressing: river boulders, stone retaining walls, split-rail fences, cliff outcrops
  _buildLaurelGateLandscape() {
    let seed = 0x51a7b39;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const boulders = [];
    const wallBlocks = [];
    const fenceRails = [];

    // 1. River-worn granite boulders lining both banks of the downhill West Prong polyline
    const poly = MapData.RIVER_POLYLINE || [];
    for (let i = 1; i < poly.length; i++) {
      const a = poly[i - 1], b = poly[i];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(4, Math.floor(segLen / 5.5));
      const tx = (b.x - a.x) / (segLen || 1);
      const tz = (b.z - a.z) / (segLen || 1);
      const nx = -tz, nz = tx;
      for (let s = 0; s < steps; s++) {
        const t = (s + rand() * 0.85) / steps;
        const cx = a.x + (b.x - a.x) * t;
        const cz = a.z + (b.z - a.z) * t;
        const hw = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
        for (const side of [-1, 1]) {
          const offset = hw + 0.4 + rand() * 3.8;
          const x = cx + nx * side * offset + (rand() - 0.5) * 2.2;
          const z = cz + nz * side * offset + (rand() - 0.5) * 2.2;
          if (Math.abs(x) > 475 || Math.abs(z) > 315) continue;
          if (MapData.getCrossingAt(x, z, null, 3, 2)) continue;
          const terr = getTerrainKind(x, z);
          if (terr === 'asphalt' || terr === 'cobblestone' || terr === 'bridge') continue;
          const sc = 0.42 + rand() ** 2 * 1.55;
          boulders.push({ x, y: getGroundY(x, z) + sc * 0.14, z, sx: sc * (0.9 + rand() * 0.5), sy: sc * (0.45 + rand() * 0.35), sz: sc * (0.85 + rand() * 0.45), yaw: rand() * Math.PI * 2, tone: 0 });
        }
      }
    }

    // 2. Ocoee granite scree boulders along Highline Cliff toe & East Knob NW escarpment
    for (let i = 0; i < 65; i++) {
      const x = -110 + rand() * 265;
      const z = -146 + rand() * 18;
      const terr = getTerrainKind(x, z);
      if (terr === 'asphalt' || terr === 'water' || terr === 'bridge' || terr === 'trail' || terr === 'mud_road') continue;
      const sc = 0.75 + rand() ** 1.7 * 1.85;
      boulders.push({ x, y: getGroundY(x, z) + sc * 0.2, z, sx: sc * 1.25, sy: sc * 0.65, sz: sc * 0.95, yaw: rand() * Math.PI * 2, tone: 1 });
    }
    for (let i = 0; i < 28; i++) {
      const x = 84 + rand() * 52;
      const z = 72 + rand() * 20;
      if (getTerrainKind(x, z) === 'asphalt') continue;
      const sc = 0.65 + rand() * 1.4;
      boulders.push({ x, y: getGroundY(x, z) + sc * 0.18, z, sx: sc * 1.2, sy: sc * 0.6, sz: sc, yaw: rand() * Math.PI * 2, tone: 1 });
    }

    // Shared procedural weathered stone & granite textures for Laurel Gate landscape props
    const makeStoneTex = (kind) => {
      if (typeof document === 'undefined') return { map: null, bumpMap: null };
      const S = 256;
      const c = document.createElement('canvas');
      const b = document.createElement('canvas');
      c.width = c.height = b.width = b.height = S;
      const ctx = c.getContext('2d');
      const bctx = b.getContext('2d');
      if (!ctx || !bctx) return { map: null, bumpMap: null };
      let ts = kind === 'flagstone' ? 0x9123a : kind === 'wall' ? 0x44f12 : 0x77b01;
      const tr = () => ((ts = (Math.imul(ts, 1664525) + 1013904223) >>> 0) / 4294967296);

      if (kind === 'rock') {
        ctx.fillStyle = '#686e72';
        ctx.fillRect(0, 0, S, S);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, S, S);
        for (let i = 0; i < 420; i++) {
          const rx = tr() * S, ry = tr() * S, rw = 6 + tr() * 28, rh = 4 + tr() * 18;
          const v = Math.floor(72 + tr() * 68);
          ctx.fillStyle = `rgba(${v - 4},${v},${v + 5},${0.16 + tr() * 0.24})`;
          ctx.fillRect(rx, ry, rw, rh);
          const bv = Math.floor(60 + tr() * 140);
          bctx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
          bctx.fillRect(rx, ry, rw, rh);
        }
        // Subtle mossy lichen flecks
        for (let i = 0; i < 45; i++) {
          ctx.fillStyle = `rgba(74,88,58,${0.12 + tr() * 0.16})`;
          ctx.beginPath();
          ctx.arc(tr() * S, tr() * S, 4 + tr() * 11, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Coursed flagstone pavers (plaza) or stacked fieldstone ashlar (retaining walls)
        ctx.fillStyle = '#403c36';
        ctx.fillRect(0, 0, S, S);
        bctx.fillStyle = '#242424';
        bctx.fillRect(0, 0, S, S);
        const rows = kind === 'flagstone' ? 6 : 8;
        const rowH = S / rows;
        const pal = kind === 'flagstone'
          ? [[124, 118, 108], [110, 107, 100], [134, 125, 112], [100, 104, 106], [118, 112, 102]]
          : [[118, 112, 104], [102, 99, 94], [132, 122, 108], [92, 96, 100], [110, 104, 96]];
        const gap = kind === 'flagstone' ? 3 : 2.5;
        for (let r = 0; r < rows; r++) {
          const cols = kind === 'flagstone' ? (r % 2 ? 4 : 5) : (r % 2 ? 5 : 6);
          let x = (r % 2) * -(S / cols) * 0.45;
          while (x < S) {
            const w = (S / cols) * (0.78 + tr() * 0.44);
            const [pr, pg, pb] = pal[Math.floor(tr() * pal.length)];
            const jitter = (tr() - 0.5) * 18;
            ctx.fillStyle = `rgb(${Math.round(pr + jitter)},${Math.round(pg + jitter)},${Math.round(pb + jitter)})`;
            ctx.fillRect(x + gap, r * rowH + gap, Math.max(6, w - gap * 2), rowH - gap * 2);
            const bv = Math.round(165 + tr() * 65);
            bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
            bctx.fillRect(x + gap, r * rowH + gap, Math.max(6, w - gap * 2), rowH - gap * 2);
            // Stone surface grain
            for (let g = 0; g < 6; g++) {
              const s = tr() < 0.5 ? 20 : -20;
              ctx.fillStyle = `rgba(${s > 0 ? 220 : 30},${s > 0 ? 215 : 28},${s > 0 ? 205 : 25},0.12)`;
              ctx.fillRect(x + gap + tr() * Math.max(4, w - gap * 2), r * rowH + gap + tr() * (rowH - gap * 2), 6, 4);
            }
            x += w;
          }
        }
      }
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 4;
      const bumpMap = new THREE.CanvasTexture(b);
      bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.anisotropy = 4;
      return { map, bumpMap };
    };

    if (boulders.length) {
      // Organically displaced high-detail rock geometry replacing flat dodecahedrons
      const rockGeo = new THREE.IcosahedronGeometry(1, 2);
      const rPos = rockGeo.attributes.position;
      for (let vi = 0; vi < rPos.count; vi++) {
        const vx = rPos.getX(vi), vy = rPos.getY(vi), vz = rPos.getZ(vi);
        const crag = 1.0 +
          0.16 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.7 - vx * 1.3) +
          0.09 * Math.sin(vy * 5.7 - vz * 4.3) +
          0.06 * Math.cos(vx * 6.5 + vz * 5.1);
        rPos.setXYZ(vi, vx * crag, vy * crag * 0.92, vz * crag);
      }
      rockGeo.computeVertexNormals();
      const rockTex = makeStoneTex('rock');
      const rockMat = new THREE.MeshStandardMaterial({
        map: rockTex.map,
        bumpMap: rockTex.bumpMap,
        bumpScale: 0.14,
        roughness: 0.92,
        metalness: 0.04
      });
      const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, boulders.length);
      rockMesh.name = 'laurel-gate-boulders';
      rockMesh.castShadow = rockMesh.receiveShadow = true;
      const riverPal = [0xb4bbc0, 0xe7d5b8, 0xc3c0b9, 0xddd2bf];
      const cliffPal = [0xd4d3cc, 0xbfc0ba, 0xffefde, 0xe0d4be];
      boulders.forEach((b, idx) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(rand() * 0.25, b.yaw, rand() * 0.25);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(idx, dummy.matrix);
        const pal = b.tone ? cliffPal : riverPal;
        rockMesh.setColorAt(idx, color.setHex(pal[Math.floor(rand() * pal.length)]));
      });
      this.worldGroup.add(rockMesh);
    }

    // 3. Creekside & Sugarlands elevated plaza stacked-stone retaining walls
    const addWallRun = (x1, z1, x2, z2, height = 1.15, thick = 0.78) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const count = Math.max(1, Math.round(len / 4.2));
      const yaw = -Math.atan2(z2 - z1, x2 - x1);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        const y = getGroundY(x, z);
        wallBlocks.push({ x, y: y + height * 0.35, z, len: len / count + 0.06, h: height, thick, yaw });
      }
    };
    // Sugarlands Visitor Lodge +9.5m flagstone plaza south & west stone terrace curb
    // Leave both drives and the west trench approach open. Short returns
    // and individual coping stones reveal the terrace from above.
    for (const row of parkWalls) addWallRun(...row);
    for (const wall of wallBlocks.splice(0)) {
      const count = Math.ceil(wall.len/1.33);
      for (let i=0;i<count;i++) {
        const offset = ((i+.5)/count-.5)*wall.len;
        wallBlocks.push({...wall,x:wall.x+Math.cos(wall.yaw)*offset,
          z:wall.z-Math.sin(wall.yaw)*offset,len:wall.len/count+.008});
        wallBlocks.push({...wall,x:wall.x+Math.cos(wall.yaw)*offset,
          z:wall.z-Math.sin(wall.yaw)*offset,y:wall.y+wall.h*.5+.068,
          len:wall.len/count-.086,h:.16,thick:wall.thick+.14,cap:true});
      }
    }
    if (wallBlocks.length) {
      const wallGeo = new THREE.BoxGeometry(1, 1, 1);
      const wallTex = makeStoneTex('wall');
      if (wallTex.map) { wallTex.map.repeat.set(1.5, 0.8); wallTex.bumpMap.repeat.set(1.5, 0.8); }
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex.map,
        bumpMap: wallTex.bumpMap,
        bumpScale: 0.12,
        color: 0xc8c2b8,
        roughness: 0.90,
        metalness: 0.04
      });
      const wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, wallBlocks.length);
      wallMesh.userData.damageable = true;
      wallMesh.name = 'laurel-gate-retaining-walls';
      wallMesh.castShadow = wallMesh.receiveShadow = true;
      wallBlocks.forEach((w, idx) => {
        dummy.position.set(w.x, w.y, w.z);
        dummy.rotation.set(0, w.yaw, 0);
        dummy.scale.set(w.len, w.h, w.thick);
        dummy.updateMatrix();
        wallMesh.setMatrixAt(idx, dummy.matrix);
        color.setHex([0xd2ccc2, 0xc4beb4, 0xdad4ca][idx % 3]);
        wallMesh.setColorAt(idx,w.cap ? color.multiplyScalar(2.9) : color);
      });
      this.worldGroup.add(wallMesh);
    }

    // 4. Rustic split-rail park fencing along Park Gateway approach & Bypass Overlook
    const addFenceRun = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const bays = Math.max(1, Math.round(len / 3.4));
      const yaw = -Math.atan2(z2 - z1, x2 - x1);
      for (let i = 0; i < bays; i++) {
        const t = (i + 0.5) / bays;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        const y = getGroundY(x, z);
        fenceRails.push({ x, y: y + 0.52, z, sx: len / bays, sy: 0.11, sz: 0.12, yaw });
        fenceRails.push({ x, y: y + 0.92, z, sx: len / bays, sy: 0.11, sz: 0.12, yaw });
        const px = x1 + (x2 - x1) * (i / bays);
        const pz = z1 + (z2 - z1) * (i / bays);
        fenceRails.push({ x: px, y: getGroundY(px, pz) + 0.55, z: pz, sx: 0.18, sy: 1.15, sz: 0.18, yaw });
      }
    };
    for (const run of parkRails) addFenceRun(...run);

    if (fenceRails.length) {
      const railGeo = new THREE.BoxGeometry(1, 1, 1);
      const railMat = new THREE.MeshStandardMaterial({ color: 0x624d3b, roughness: 0.92 });
      const railMesh = new THREE.InstancedMesh(railGeo, railMat, fenceRails.length);
      railMesh.userData.damageable = true;
      railMesh.name = 'laurel-gate-split-rail-fences';
      railMesh.castShadow = railMesh.receiveShadow = true;
      fenceRails.forEach((r, idx) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.yaw, 0);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        railMesh.setMatrixAt(idx, dummy.matrix);
      });
      this.worldGroup.add(railMesh);
    }

    // 5. Elevated textured flagstone entry forecourt & stone curb at Sugarlands Visitor Lodge (+9.5m)
    const plaza = MapData.LANDMARKS?.visitorLodge;
    if (plaza) {
      const plazaGroup = new THREE.Group();
      plazaGroup.name = 'sugarlands-flagstone-plaza';
      const py = getGroundY(plaza.x, plaza.z);
      const pw = 30.0, pd = 20.5;
      const flagTex = makeStoneTex('flagstone');
      if (flagTex.map) { flagTex.map.repeat.set(6, 4.2); flagTex.bumpMap.repeat.set(6, 4.2); }
      const slabMat = new THREE.MeshStandardMaterial({
        map: flagTex.map,
        bumpMap: flagTex.bumpMap,
        bumpScale: 0.11,
        color: 0xc2b9aa,
        roughness: 0.88,
        metalness: 0.04
      });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.34, pd), slabMat);
      slab.position.set(plaza.x, py - 0.14, plaza.z + 2.2);
      slab.receiveShadow = true;
      plazaGroup.add(slab);

      const curbMat = new THREE.MeshStandardMaterial({
        map: flagTex.map,
        bumpMap: flagTex.bumpMap,
        bumpScale: 0.10,
        color: 0x9b9488,
        roughness: 0.91,
        metalness: 0.04
      });
      for (const [cx, cz, cw, cd] of [
        [plaza.x, plaza.z + 2.2 + pd * 0.5, pw + 0.7, 0.55],
        [plaza.x, plaza.z + 2.2 - pd * 0.5, pw + 0.7, 0.55],
        [plaza.x - pw * 0.5, plaza.z + 2.2, 0.55, pd],
        [plaza.x + pw * 0.5, plaza.z + 2.2, 0.55, pd]
      ]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.44, cd), curbMat);
        curb.position.set(cx, py - 0.05, cz);
        curb.castShadow = curb.receiveShadow = true;
        plazaGroup.add(curb);
      }
      this.worldGroup.add(plazaGroup);
    }

    // Short ornamental stands link the footbridge, ranger office and lodge.
    // They fade near troops just like other dressing outside simulated woods.
    const screens = [];
    for (const [x,z,radius,foliage] of [
      [-206,131,11,'maple'], [-153,135,9,'hemlock'], [-189,173,9,'maple'],
      [-340,141,10,'maple'], [-320,182,8,'hemlock'], [-236,186,6,'maple'],
      [-233,34,8,'maple'], [-335,67,10,'hemlock'], [-295,-28,11,'maple'],
      [-264,-54,10,'hemlock'], [-128,87,11,'maple'], [-53,-25,11,'maple'],
      [-16,-33,10,'hemlock'], [7,-54,12,'maple'], [70,-29,10,'maple'],
      [90,65,9,'hemlock'], [313,-60,13,'hemlock'], [390,-34,10,'maple'],
      [335,-59,12,'maple'], [375,-54,13,'hemlock'], [411,113,11,'maple']
    ]) {
      const canopyMeshes = [];
      const trees = this._buildLaurelGateForest(this.worldGroup, {x,z,radius,foliage,fringe:true}, canopyMeshes);
      screens.push({trees,canopyMeshes,faded:false});
    }
    return screens;
  }

  _createForestRecord(f) {
    const group = new THREE.Group();
    this.forestsGroup.add(group);

    const rec = {
      id: f.id,
      x: f.x,
      z: f.z,
      radius: f.radius || 36,
      group,
      canopyMeshes: [],
      faded: false
    };

    if (this._woodlandKit) {
      if (isLaurelGate) this._buildLaurelGateForest(group, f, rec.canopyMeshes);
      else buildWoodland(this._woodlandKit, group, f, rec.canopyMeshes);
    }
    prepareCanopyMeshes(rec.canopyMeshes);
    freezeStaticMatrices(group, { freezeRoot: true });
    this._forestRecords.set(f.id, rec);
  }

  _setForestCanopyFade(rec, fade, force = false) {
    if (!force && rec.faded === fade) return;
    rec.faded = fade;
    setCanopyFade(rec.canopyMeshes, fade);
    this._treeImpostors?.setSourceFaded(rec, fade);
  }

  _schedulePropBatching() {
    if (this._propBatchPending || this._disposed) return;
    this._propBatchPending = true;
    Promise.resolve().then(() => {
      this._propBatchPending = false;
      if (this._disposed) return;
      this._rebuildPropBatches();
    });
  }

  _rebuildPropBatches() {
    const overview = this._propBatchHandle?.supplyStackOverview;
    if (this._propBatchHandle) {
      this._propBatchHandle.dispose();
      this._propBatchHandle = null;
      this._cullProps = null;
    }
    if (!this._propRecords.size) return;
    this._propBatchHandle = batchStaticProps(this.propsGroup, {
      sourceRoots: this._propRecords.values(),
      initialOverview: overview,
      camHeight: sceneryHeight(this)
    });
    freezeStaticMatrices(this.propsGroup);
    this._cullProps = worldVisibility(this._propBatchHandle.container);
    this._shadowCache?.invalidate?.();
    this._redraw = true;
  }

  _createPropRecord(p) {
    // The field-post baskets are already baked into the shared town batch.
    if (isLaurelGate && p.kind === 'gabion') return;
    const group = new THREE.Group();
    const y = getSurfaceY(p.x, p.z);
    group.position.set(p.x, y, p.z);
    group.rotation.y = p.rotY || 0;
    group.userData.propKind = p.kind;
    this.propsGroup.add(group);
    this._propRecords.set(p.id, group);

    // Immediate procedural prop
    group.add(this._buildProceduralProp(p.kind));

    const urlMap = {
      sandbags: './assets/models/cover_sandbags.glb',
      jersey: './assets/models/cover_jersey.glb',
      hedgehog: './assets/models/cover_hedgehog.glb',
      wreck_truck: './assets/models/wreck_truck.glb',
      crates: './assets/models/crates_ammo.glb'
    };
    const url = urlMap[p.kind];
    if (url) {
      this._loadGltf(url)
        .then((gltf) => {
          if (this._disposed) return;
          this._clearGroup(group);
          const clone = SkeletonUtils.clone(gltf.scene);
          this._preparePbrTree(clone);
          clone.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(clone);
          if (Number.isFinite(box.min.y) && Math.abs(box.min.y) > 0.02) {
            clone.position.y -= box.min.y;
          }
          group.add(clone);
          dressProp(group,clone,p,this._propVariants ??= new Map());
          if (p.kind==='crates') {
            (this._supplyStacks ??= []).push(group);
            updatePropDetail(group,this.camHeight);
          }
          this._schedulePropBatching();
        })
        .catch(() => {});
    }
  }

  _buildProceduralProp(kind) {
    const g = new THREE.Group();
    if (kind === 'jersey') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x808280, roughness: 0.9 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.65), mat);
      m.position.y = 0.475;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    } else if (kind === 'hedgehog') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x453b34, roughness: 0.6, metalness: 0.65 });
      for (const rot of [
        [0.6, 0, 0.5],
        [-0.6, 0.5, -0.4],
        [0.2, -0.6, 0.7]
      ]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.85, 0.18), mat);
        beam.position.y = 0.68;
        beam.rotation.set(rot[0], rot[1], rot[2]);
        beam.castShadow = true;
        g.add(beam);
      }
    } else if (kind === 'wreck_truck') {
      const rust = new THREE.MeshStandardMaterial({ color: 0x382e28, roughness: 0.88, metalness: 0.35 });
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 5.6), rust);
      bed.position.y = 0.85;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.65, 1.8), rust);
      cab.position.set(0, 1.25, 1.85);
      bed.castShadow = true;
      cab.castShadow = true;
      g.add(bed, cab);
    } else if (kind === 'crates') {
      const olive = new THREE.MeshStandardMaterial({ color: 0x485038, roughness: 0.82 });
      for (let i = 0; i < 3; i++) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.8), olive);
        box.position.set((i - 1) * 0.85, 0.35 + (i === 1 ? 0.35 : 0), (i % 2) * 0.3);
        box.castShadow = true;
        g.add(box);
      }
    } else {
      const burlap = new THREE.MeshStandardMaterial({ color: 0x8d7e62, roughness: 0.94 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.86, 0.85), burlap);
      wall.position.y = 0.43;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
    }
    return this._privateModel(g);
  }

  _createVlRecord(vl, index) {
    const group = new THREE.Group();
    const y = getSurfaceY(vl.x, vl.z);
    group.position.set(vl.x, y + 0.12, vl.z);
    this.vlsGroup.add(group);

    const rad = vl.radius || 28;
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xaab6c4,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(rad - 0.75, rad, 56), ringMat);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xaab6c4,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(rad - 0.75, 48), fillMat);
    fill.rotation.x = -Math.PI / 2;
    group.add(fill);

    // Vertical tactical beacon beam + floating objective diamond
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xd0dae6,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 1.35, 16, 12, 1, true), beaconMat);
    beacon.position.y = 8.0;
    group.add(beacon);

    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xd8e0ea,
      emissive: 0xd8e0ea,
      emissiveIntensity: 0.28,
      roughness: 0.3,
      metalness: 0.5
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), gemMat);
    gem.position.y = 6.2;
    group.add(gem);

    this._vlRecords.set(vl.id, {
      id: vl.id,
      index,
      name: vl.name,
      points: vl.points || vl.value || 20,
      x: vl.x,
      y,
      z: vl.z,
      group,
      ringMat,
      fillMat,
      beaconMat,
      gemMat,
      gem,
      owner: null,
      contested: false,
      capture: 0
    });
  }

  // ============================================================================
  // UNITS, INDEPENDENT HULL/TURRET ROTATION, INDIVIDUAL SOLDIERS & DRONES
  // ============================================================================

  _syncSetupZone(state) {
    if (this._terrainUniforms) {
      const deploying = state.phase === 'deploy';
      this._terrainUniforms.uDeployPhase.value = deploying ? (state.campaign?.chapter === 4 ? 2 : 1) : 0;
      if (deploying) {
        const zone = MapData.setupZoneFor(this.playerFaction, state.campaign?.chapter);
        if (zone) this._terrainUniforms.uSetupRect.value.set(zone.minX,zone.minZ,zone.maxX,zone.maxZ);
      }
      this._terrainUniforms.uPlayerIsOrelia.value = this.playerFaction === 'orelia' ? 1.0 : 0.0;
    }
  }

  // Restore standing trees before a seasonal recolor, then rebuild the
  // damage from the same tick against the new colors and billboard atlas.
  resetWarDamage(state) {
    syncWarDamage(this,state || {tick:0},true);
  }

  syncState(state, opts = {}) {
    if (!state || this._disposed) return;
    if (this.timeScale === 0) this._redraw = true;
    const prevState = this._latestState;
    // A practice fork starts paused on this exact replay frame. Keep the
    // displayed stride, cover transition and fire intact until time moves.
    const takeover = this.replayMode && opts.replayMode === false && prevState &&
      opts.takeoverFrom === prevState && state.tick === prevState.tick &&
      this._canResyncInPlace(prevState, state);
    const newMatch = state !== prevState && !takeover;
    const canInPlaceSeek = Boolean(
      newMatch &&
      prevState &&
      opts.isSeek &&
      this._canResyncInPlace(prevState, state)
    );
    if (newMatch && prevState) {
      if (canInPlaceSeek) this._resyncReplayInPlace(state);
      else this._resetMatchVisuals();
    }
    this._latestState = state;

    if (opts.replayMode !== undefined) this.replayMode = opts.replayMode;
    if (opts.playerFaction) this.playerFaction = opts.playerFaction;
    else if (state.playerFaction) this.playerFaction = state.playerFaction;
    this._radioChatter?.update(state, this.playerFaction);

    if (opts.selectedUnitIds) {
      this.selectedUnitIds = new Set(opts.selectedUnitIds);
    }
    if (typeof opts.cutawayAll === 'boolean' && opts.cutawayAll !== this.cutawayAll) {
      this.cutawayAll = opts.cutawayAll;
    }

    this._syncSetupZone(state);

    this._ensureStaticMapEntities(state);
    this._syncBuildingsAndForests(state);
    this._woodlandKit?.syncPaddocks?.(state.brokenRails?.[this.playerFaction],state.tick);
    if (this.isWebGL) syncWarDamage(this,state,newMatch);
    this._syncCraters(state);
    this._syncVls(state);
    this._syncUnits(state);
    if (canInPlaceSeek) this._reregisterActiveWrecks();
    this._syncTacticalSmokes(state);
    this._syncLiveProjectiles(state);
    if (newMatch) {
      // Guided play can stay paused on tick zero for minutes. It must already
      // show this force's coverage, even when changing sides on rematch.
      this._fowAccum = 0;
      this._updateFogOfWarTexture(true);
      this._redraw = true;
    }
  }

  _canResyncInPlace(prevState, nextState) {
    if (!prevState || !nextState) return false;
    if ((prevState.mapId || 'siversk') !== (nextState.mapId || 'siversk')) return false;
    const prevUnits = (prevState.units || []).filter((u) => u && u.category !== 'support');
    const nextUnits = (nextState.units || []).filter((u) => u && u.category !== 'support');
    if (prevUnits.length !== nextUnits.length) return false;
    for (let i = 0; i < nextUnits.length; i++) {
      const a = prevUnits[i];
      const b = nextUnits[i];
      if (
        a.id !== b.id ||
        a.faction !== b.faction ||
        a.typeId !== b.typeId ||
        a.modelKey !== b.modelKey ||
        a.variant !== b.variant ||
        Boolean(a.isVehicle) !== Boolean(b.isVehicle) ||
        Boolean(a.isConvoy) !== Boolean(b.isConvoy) ||
        a.truckNumber !== b.truckNumber ||
        a.crewWeapon !== b.crewWeapon ||
        (a.soldiers?.length || 0) !== (b.soldiers?.length || 0)
      ) {
        return false;
      }
      if (b.variant === 'scout' && Array.isArray(b.soldiers)) {
        for (let s = 0; s < b.soldiers.length; s++) {
          if (a.soldiers?.[s]?.role !== b.soldiers[s]?.role) return false;
        }
      }
      const rec = this._unitRecords?.get(b.id);
      if (rec) {
        const nextIsVehicle = Boolean(
          b.isVehicle || b.category === 'vehicle' || b.modelKey === 'tank' || b.modelKey === 'ifv' || b.modelKey === 'btr'
        );
        if (
          rec.faction !== b.faction ||
          rec.modelKey !== (b.modelKey || (nextIsVehicle ? 'tank' : 'infantry')) ||
          rec.variant !== b.variant ||
          rec.isVehicle !== nextIsVehicle
        ) {
          return false;
        }
      }
    }
    return true;
  }

  _resyncReplayInPlace(nextState) {
    this._wheelDust?.clear();
    this._atmosphere?.clear();
    this._radioChatter?.reset();
    this._consumedEvents = new WeakSet();
    this._syncTacticalSmokes({ smokes: [] });
    this._syncLiveProjectiles({ projectiles: [] });
    this._orderMark = null;
    this.rosterHoverId = this.followId = this._followRig = null;
    if (this.muzzleLight) this.muzzleLight.intensity = 0;
    this._combatVfx?.clear();
    for (const slot of this._blastLights || []) {
      slot.active = false;
      slot.light.intensity = 0;
    }
    this.plannedOrders = [];
    if (this._plateHits) this._plateHits.length = 0;
    while (this.vfxItems?.length) this._disposeVfxItem(this.vfxItems.pop());
    if (this._trackRutItems?.length) {
      for (const rut of this._trackRutItems) this.destructibleGroup?.remove(rut);
      this._trackRutItems.length = 0;
    }
    if (this._trackRutPool) {
      this._trackRutPool.count = 0;
      this._trackRutPool.visible = false;
      this._trackRutPool.instanceMatrix.needsUpdate = true;
    }
    this._trackRutCursor = 0;
    this._trackRutCount = 0;
    this.shakeIntensity = 0;

    const nextUnitsById = new Map();
    for (const u of nextState?.units || []) {
      if (u) nextUnitsById.set(u.id, u);
    }

    for (const [uid, rec] of this._unitRecords || []) {
      rec.initializedPos = false;
      rec.motion = null;
      rec.aboard = null;
      rec.reloadPeak = 0;
      rec.anchorVelocity?.set(0, 0, 0);
      if (rec._readCache) {
        rec._readCache.hasApp = false;
        rec._readCache.hasSlope = false;
        rec._readCache.hasMatrix = false;
      }
      if (rec.rig) {
        rec.rig.x = null;
        rec.rig.dustDistance = 0;
        rec.rig.recoil = 0;
        if (rec.rig.gun) rec.rig.gun.position.z = rec.rig.rest;
      }
      if (rec.piece) {
        rec.piece.lastX = null;
      }
      if (rec.isVehicle && rec.markedWreck) {
        const nu = nextUnitsById.get(uid);
        const nextDead = !nu || nu.alive === false || nu.destroyed || (typeof nu.hp === 'number' && nu.hp <= 0);
        if (!nextDead) this._restoreVehicleFromWreck(rec);
      }
      if (rec.soldierRigs?.length) {
        for (const rig of rec.soldierRigs) {
          if (rig._poseAdjusted) {
            if (rig._hipLift && rig.bones?.hips) {
              rig.bones.hips.position.y -= rig._hipLift;
              rig._hipLift = 0;
            }
            if (rig._poseRest) {
              for (const [bone, rest] of rig._poseRest) {
                if (rest.active) bone.quaternion.copy(rest.rotation);
                rest.active = false;
              }
            }
            rig._poseAdjusted = false;
          }
          rig._patientWeight = 0;
          rig._aidWeight = 0;
          rig._recoilTimer = 0;
          rig._recoilCooldown = 0;
          rig.throwTime = 0;
          rig._lodAccumDt = 0;
          rig._lodAccumTravel = 0;
          rig._lodSkipCount = 0;
          rig.blendUntil = 0;
          rig._deadFrozen = false;
          rig.poseDirty = true;
          rig.mixer?.stopAllAction?.();
          rig.currentClip = null;
        }
      }
    }
  }

  _reregisterActiveWrecks() {
    for (const rec of this._unitRecords?.values() || []) {
      if (rec.isVehicle && rec.isDead && rec.markedWreck && rec.root?.visible) {
        this._atmosphere?.registerWreck(rec.unitData?.id || rec.id, rec.root.position, {
          isHeavy: rec.variant === 'tank' || rec.modelKey === 'tank',
          radius: rec.variant === 'tank' ? 3.2 : 2.4,
          age: burnAge(this._latestState?.tick,rec.unitData?.destroyedTick,SIM_TICK_RATE)
        });
      }
    }
  }

  _resetMatchVisuals() {
    // IDs restart at 1 per faction, even when the next loadout has different models.
    this._syncUnits({ units: [] });
    this._wheelDust?.clear();
    this._atmosphere?.clear();
    this._radioChatter?.reset();
    this._consumedEvents = new WeakSet();
    this._syncTacticalSmokes({ smokes: [] });
    this._syncLiveProjectiles({ projectiles: [] });
    this._syncCraters({ craters: [] });
    this._orderMark = null;
    this.rosterHoverId = this.followId = this._followRig = null;
    if (this.muzzleLight) this.muzzleLight.intensity = 0;
    this._combatVfx?.clear();
    for (const slot of this._blastLights) {
      slot.active = false;
      slot.light.intensity = 0;
    }
    this.plannedOrders = [];
    this._plateHits.length = 0;
    while (this.vfxItems.length) this._disposeVfxItem(this.vfxItems.pop());
    if (this._trackRutItems?.length) {
      for (const rut of this._trackRutItems) this.destructibleGroup.remove(rut);
      this._trackRutItems.length = 0;
    }
    if (this._trackRutPool) {
      this._trackRutPool.count = 0;
      this._trackRutPool.visible = false;
      this._trackRutPool.instanceMatrix.needsUpdate = true;
    }
    this._trackRutCursor = 0;
    this._trackRutCount = 0;
    if (this._craterClodHandles?.length) {
      for (const h of this._craterClodHandles) h.blockIdx = -1;
      this._craterClodHandles.length = 0;
    }
    if (this._craterClodPool) {
      this._craterClodPool.count = 0;
      this._craterClodPool.visible = false;
      this._craterClodPool.instanceMatrix.needsUpdate = true;
    }
    this.shakeIntensity = 0;
  }

  _surfaceY(x,z) {
    return this._simCraterRecords?.size && this._craterGround ? this._craterGround.sample(x,z) : getSurfaceY(x,z);
  }

  _syncCraters(state) {
    const craters = state.craters || [];
    const pending = new Map();
    for (let i=0; i<craters.length; i++) {
      const cr=craters[i];
      if (cr) pending.set(cr.id || `sim_crater_${i}`, cr);
    }

    let changed=false;
    // Retire old clod blocks before a long seek replaces the entire set.
    // A branch can also reuse an entity number at a different position.
    for (const [id,group] of this._simCraterRecords) {
      const cr=pending.get(id);
      const {cx,cz,radius,bowlGeo}=group.userData;
      if (cr && cx===cr.x && cz===cr.z && radius===(cr.radius || 3.4)) {
        pending.delete(id);
        continue;
      }
      this.destructibleGroup.remove(group);
      bowlGeo.dispose();
      this._simCraterRecords.delete(id);
      changed=true;
    }
    for (const [id,cr] of pending) {
      const group=this._create3DCraterMesh(cr.x, cr.z, cr.radius || 3.4);
      this.destructibleGroup.add(group);
      this._simCraterRecords.set(id,group);
      changed=true;
    }
    if(changed && this._craterGround) {
      this._craterGround.rebuild(this._simCraterRecords);
      for(const rec of this._unitRecords.values()) if(rec._readCache) {
        rec._readCache.hasSlope=false;
        rec._readCache.hasMatrix=false;
      }
    }
  }

  // Flexible alias for updateState(state, playerFaction, selectedIds)
  updateState(state, playerFaction = null, selectedUnitIds = null) {
    this.syncState(state, {
      playerFaction: playerFaction || undefined,
      selectedUnitIds: selectedUnitIds || undefined
    });
  }

  _syncBuildingsAndForests(state) {
    if (state.battlefieldVersion>=3 || this._hadFlight) {
      syncAircraft(this,state);
      this._hadFlight=state.pendingStrikes?.some(s=>s.flight);
    }
    const units = state.units || [];

    // Dynamic Building Roof Cutaways & Destruction
    const buildings = state.buildings || [];
    for (const b of buildings) {
      const rec = this._buildingRecords.get(b.id);
      if (!rec) continue;

      const stage = b.rubbled ? 4 : buildingDamageStage(b);
      let desired = 'intact';
      if (stage === 4) {
        desired = 'rubbled';
        this._atmosphere?.registerRuinedBuilding(b.id, rec, rec.localW, rec.localD,
          burnAge(state.tick,b.collapsedTick,SIM_TICK_RATE));
      } else if (b.kind === 'gateway' || b.kind === 'trestle') {
        desired = 'intact';
      } else if (this.cutawayAll || this._hoverWorld.buildingId === b.id || this._deployPreview?.buildingId === b.id ||
          units.some(u => u.alive !== false && !u.carrierId && (u.faction === this.playerFaction
            ? u.garrisonBuildingId === b.id || u.breach?.buildingId === b.id || u.buildingId === b.id || b.garrisonIds?.includes(u.id)
            : u.garrisonBuildingId === b.id && visibleEnemy(this.playerFaction,u)))) {
        desired = 'cutaway2';
      }

      // Below 30% integrity the roof has failed. Show the open floor by
      // default, including in an empty building. Inspection still peels
      // away the remaining facade so teams and windows stay legible.
      const expose=state.battlefieldVersion>=2 && stage===3 && desired==='intact' &&
        ['house','apartment','lodge','silo'].includes(b.kind);
      // The shell shares the open floor, gunports and damage bays. Lift only
      // the surviving roof during inspection and keep the debris in place.
      if (rec.bastion) {
        rec.bastion.visible = stage === 2 || stage === 3;
        rec.roof.visible = desired === 'intact' && stage === 2;
        if (rec.bastion.visible) desired = 'cutaway2';
      }
      const stageChanged = stage !== rec.damageStage;
      // Skip hidden exterior work during a sustained barrage on a garrison.
      // Closing inspection applies only the final stage to the original mesh.
      if (desired === 'intact' && stage && stage !== rec.exteriorStage) fractureExterior(rec,b,stage);
      else if ((!stage || stage === 4) && rec.fractures) restoreExterior(rec);
      if (stageChanged) {
        rec.damageStage = stage;
        if (rec.damage) {
          rec.group.remove(rec.damage);
          this._disposeTree(rec.damage);
          rec.damage = null;
        }
        if (b.kind === 'bunker') {
          if (stage < 4) syncBunkerDamage(rec.variants.cutaway2,b);
        } else if (stage > 0 && stage < 4) {
          rec.damage = fallenMasonry(b,stage);
          rec.group.add(rec.damage);
        }
        this._redraw = true;
      }
      if (rec.damage && (stageChanged || rec.activeVariant !== desired)) {
        const {roomCount,apronCount} = rec.damage.userData;
        if (desired === 'cutaway2') rec.damage.geometry.setDrawRange(0,apronCount);
        else rec.damage.geometry.setDrawRange(roomCount,Infinity);
      }
      if (rec.activeVariant !== desired) {
        if (desired === 'rubbled') rec.ensureRuin?.(state.battlefieldVersion>=2);
        else rec.loadVariant?.(desired);
        rec.activeVariant = desired;
        if (rec.millDrive) rec.millDrive.visible = desired !== 'rubbled';
        for (const k of ['intact', 'cutaway2', 'rubbled']) {
          if (rec.variants[k]) rec.variants[k].visible = k === desired;
        }
        if (rec.rubbleApron) {
          rec.rubbleApron.visible = desired === 'rubbled';
        }
      }
      if (rec.variants.cutaway2) rec.variants.cutaway2.visible = desired==='cutaway2' || expose;
    }

    // Never reveal an unspotted enemy by fading the canopy above it. A
    // spotted contact should be as legible under leaves as in a field.
    const exposed = units.filter(u => u.alive !== false && (u.faction === this.playerFaction ||
      (this.playerFaction === 'orelia' ? u.spottedByOrelia : u.spottedBySeveria)));
    for (const rec of this._forestRecords.values()) {
      let shouldFade = this.cutawayAll;
      if (!shouldFade) {
        const rSq = (rec.radius + 5) * (rec.radius + 5);
        for (const u of exposed) {
          const dx = u.x - rec.x;
          const dz = u.z - rec.z;
          if (dx * dx + dz * dz <= rSq) {
            shouldFade = true;
            break;
          }
        }
      }
      this._setForestCanopyFade(rec, shouldFade);
    }

    // Scenery outside the simulated groves can also obscure a squad.
    for (const screen of this._woodlandScreens || []) {
      const fade = this.cutawayAll || (state.phase !== 'preview' && exposed.some(u =>
        screen.trees.some(t => (u.x - t.x) ** 2 + (u.z - t.z) ** 2 < 64)
      ));
      this._setForestCanopyFade(screen, fade);
    }
  }

  _syncVls(state) {
    const route = crossingSites(state.campaign);
    const vls = state.vls || [];
    for (const vl of vls) {
      const rec = this._vlRecords.get(vl.id);
      if (!rec) continue;
      rec.group.visible = !route || route.includes(vl.id);
      rec.owner = vl.owner || null;
      rec.contested = Boolean(vl.contested);
      rec.capture = vl.capture ?? 0;

      const hex =
        vl.owner === 'orelia'
          ? 0xf2bf30
          : vl.owner === 'severia'
            ? 0xe04242
            : vl.contested
              ? 0xff9442
              : 0xaab6c4;

      rec.ringMat.color.setHex(hex);
      rec.fillMat.color.setHex(hex);
      rec.beaconMat.color.setHex(hex);
      rec.gemMat.color.setHex(hex);
      rec.gemMat.emissive.setHex(hex);
    }
  }

  _isUnitVisibleToPlayer(u, state) {
    if (!u || u.carrierId || u.convoyStatus==='delivered') return false;
    if (this.spectator || u.faction === this.playerFaction) return true;
    if (state?.phase === 'ended' || state?.done) return true;
    // Knocked-out vehicle wrecks remain visible once destroyed on the battlefield
    const isDead = u.alive === false || u.destroyed || (typeof u.hp === 'number' && u.hp <= 0);
    if (isDead && (u.isVehicle || u.category === 'vehicle')) {
      return this.playerFaction === 'orelia' ? u.spottedByOrelia !== false : u.spottedBySeveria !== false;
    }
    // Doorway contact keeps the two participants visible in smoke without
    // changing the shared spotting test used for aiming and selection.
    if (!isDead && u.entranceContact) return true;
    if (this.playerFaction === 'orelia' && u.spottedByOrelia === false) return false;
    if (this.playerFaction === 'severia' && u.spottedBySeveria === false) return false;
    return true;
  }

  _syncUnits(state) {
    const units = state.units || [];
    const seenIds = new Set();

    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.category === 'support') continue;
      seenIds.add(u.id);

      let rec = this._unitRecords.get(u.id);
      if (!rec) {
        rec = this._createUnitRecord(u);
        this._unitRecords.set(u.id, rec);
      }

      const isDead = u.alive === false || u.destroyed || (typeof u.hp === 'number' && u.hp <= 0);
      const visible = this._isUnitVisibleToPlayer(u, state);

      // Dead infantry squads hide cleanly; knocked-out vehicles stay as smoking charred wrecks!
      if (isDead && !rec.isVehicle && !(rec.piece && u.abandoned)) {
        rec.root.visible = false;
        continue;
      }

      rec.root.visible = visible;
      // Only remember the local player's carrier. Never infer where an
      // unseen enemy came from when a new contact appears after a dismount.
      const lastCarrier = rec.aboard;
      rec.aboard = u.faction === this.playerFaction ? u.carrierId : null;
      if (!visible) {
        // A later sighting is independent of the last known position.
        rec.initializedPos = false;
        if (rec.rig) {
          rec.rig.x = null;
          rec.rig.dustDistance = 0;
          rec.rig.recoil = 0;
          if (rec.rig.gun) rec.rig.gun.position.z = rec.rig.rest;
        }
        if (rec.piece) rec.piece.lastX = null;
        rec.motion = null;
        continue;
      }

      rec.unitData = u;
      rec.isDead = isDead;
      const selected = this.selectedUnitIds.has(u.id);
      rec.selected = selected;

      const surfaceY = this._surfaceY(u.x, u.z);
      const garrisonId = u.garrisonBuildingId || u.buildingId || null;
      const garrisonBldg = garrisonId ? this._buildingRecords.get(garrisonId) : null;
      const baseElev = garrisonBldg && garrisonBldg.activeVariant !== 'rubbled'
        ? garrisonBldg.y + (garrisonBldg.kind === 'apartment' && !garrisonBldg.motel ? garrisonBldg.localH * 2.78 / 10.73 : garrisonBldg.kind==='windmill' ? .2 : garrisonBldg.kind==='bunker' ? BUNKER_FLOOR : .64)
        : surfaceY;

      // Smooth visual position & yaw target
      rec.targetPos.set(u.x, baseElev, u.z);
      // A tactical pause can land on the very tick a target is acquired.
      // Resolve interpolation before freezing the models and their hit regions.
      if (!rec.initializedPos || state.phase === 'deploy' || this.timeScale === 0) {
        if (!rec.initializedPos || rec.root.position.distanceToSquared(rec.targetPos) > .001) {
          if (rec.useSkeletalRig && rec.motion && rec.initializedPos && state.phase === 'battle') {
            // Resolve the squad anchor without restarting strides or recoil on pause.
            const delta = this._anchorDelta ??= new THREE.Vector3();
            delta.subVectors(rec.targetPos, rec.root.position);
            rec.displayCenter.add(delta);
            for (const m of rec.motion) {
              if (!m?.alive) continue;
              m.wx += delta.x;
              m.wz += delta.z;
            }
          } else rec.motion = null;
        }
        rec.root.position.copy(rec.targetPos);
        rec.anchorVelocity?.set(0,0,0);
        rec.visualHullYaw = u.hullYaw ?? u.facingYaw ?? 0;
        rec.visualTurretYaw = u.turretYaw ?? rec.visualHullYaw;
        rec.initializedPos = true;
      }

      rec.targetHullYaw = u.hullYaw ?? u.facingYaw ?? rec.targetHullYaw;
      rec.targetTurretYaw = u.turretYaw ?? rec.targetHullYaw;

      rec.preview = state.phase === 'preview';
      if (!rec.motion) rec.displayCenter.copy(rec.root.position);
      if (rec.isVehicle) {
        if (rec.riders) {
          const count=occupiedSeats(state,u);
          rec.riders.forEach((mesh,i)=>{ mesh.visible=i<count; });
        }
        // A bailed crew shelters against the flank until engineers restore
        // mobility. During recovery by cable the tractor carries them.
        if (u.crewOut && !isDead && !units.some(v=>v.towingId===u.id)) {
          if (!rec.escapees) {
            rec.escapees=new THREE.Group();
            for (let i=0;i<2;i++) {
              const figure=this._buildIndividualSoldierMesh(u.faction,'crouched',i,'rifle',null,'rifle');
              figure.rotation.y=-1.8+i*.95;
              rec.escapees.add(figure);
            }
            rec.root.add(rec.escapees);
          }
          rec.escapees.visible=true;
          const c=Math.cos(u.hullYaw),s=Math.sin(u.hullYaw);
          const size=tacticalModelScale(this.camHeight ?? 100,true);
          rec.escapees.children.forEach((mesh,i)=>{
            const x=(-2.7*c+(i*1.6-1.6)*s)*size,z=(2.7*s+(i*1.6-1.6)*c)*size;
            mesh.position.set(x,this._surfaceY(u.x+x,u.z+z)-surfaceY,z);
            mesh.scale.setScalar(size);
            mesh.rotation.y=u.hullYaw-1.8+i*.95;
          });
        } else if (rec.escapees) rec.escapees.visible=false;
        syncWear(rec.rig,isDead ? null : u);
        if (isDead && !rec.markedWreck) {
          this._convertVehicleToWreck(rec);
        }
      } else {
        this._updateInfantrySoldiers(rec, u, garrisonBldg);
        if (lastCarrier && state.phase==='battle' && this.timeScale>0 && !garrisonId) {
          const carrier = units.find(t=>t.id===lastCarrier);
          if (carrier) this._fanOutAtRamp(rec,carrier);
        }
      }


    }

    // Remove records for units no longer in state (e.g. loadout changed in deploy phase)
    for (const [uid, rec] of this._unitRecords.entries()) {
      if (!seenIds.has(uid)) {
        this._disposeUnitRigs(rec);
        this.unitsGroup.remove(rec.root);
        for (const mesh of [rec.selRing, rec.outerSelRing, rec.contactShadow]) {
          mesh.dispose();
          mesh.geometry.dispose();
          mesh.material.dispose();
        }
        this._disposeTree(rec.root);
        this._unitRecords.delete(uid);
      }
    }
    if (this._equipmentDirty) {
      this._equipment?.rebuild(this._unitRecords.values());
      this._equipmentDirty = false;
    }
  }

  _createUnitRecord(u) {
    const isVehicle = Boolean(
      u.isVehicle ||
        u.category === 'vehicle' ||
        u.modelKey === 'tank' ||
        u.modelKey === 'ifv' ||
        u.modelKey === 'btr'
    );
    const pal = factionPalette(u.faction);
    const root = new UnitLayer();
    this.unitsGroup.add(root);

    // Draw the bases under the actual soldiers, including separated squad
    // members in cover. An instanced pair costs two draws for the whole squad.
    const capacity = isVehicle ? 1 : Math.max(8, u.soldiers?.length || 0);
    const makeBase = (inner, outer, color, order) => {
      const geo = new THREE.RingGeometry(inner, outer, isVehicle ? 64 : 24);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
        color, transparent: true, depthWrite: false, toneMapped: false
      }), capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.renderOrder = order;
      mesh.visible = false;
      root.add(mesh);
      return mesh;
    };
    const selRing = makeBase(isVehicle ? .937 : .755, 1, pal.primaryHex, 4);
    const outerSelRing = makeBase(isVehicle ? .90 : .58, isVehicle ? 1.034 : 1.145, 0x131814, 3);
    const selRingMat = selRing.material;
    // Prone members share the standing squad's two instanced draws. On the
    // elongated bases, taper the ends away from boots and rifle barrels.
    if (!isVehicle) installRingHeights(selRing,outerSelRing,capacity);
    if (!isVehicle) for (const ring of [selRing, outerSelRing]) {
      ring.material.onBeforeCompile = shader => {
        shader.vertexShader = ringHeightShader + 'varying float flank;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          flank = 1.0;
          if (length(instanceMatrix[2].xyz) > 1.4 * length(instanceMatrix[0].xyz)) {
            vec2 axis = normalize(position.xz);
            flank = abs(axis.x);
            transformed.xz = mix(position.xz, 0.89 * axis, 0.42);
          }
          transformed.y += ringHeight(length(transformed.xz));
        `);
        shader.fragmentShader = 'varying float flank;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
          'diffuseColor.a *= smoothstep(0.46, 0.77, flank);\n#include <opaque_fragment>');
      };
    }
    // Ground the silhouettes even when the distant shadow cascade has
    // less than one texel per boot. The mesh stays aligned with the slope.
    const contactShadow = makeBase(0, 1, 0x151914, 2);
    contactShadow.material.opacity = isVehicle ? .64 : .52;
    contactShadow.material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 footprint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfootprint = position.xz;');
      shader.fragmentShader = 'varying vec2 footprint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        'diffuseColor.a *= 1.0-smoothstep(.13,1.0,dot(footprint,footprint));\n#include <opaque_fragment>');
    };

    const bodyGroup = new UnitLayer();
    root.add(bodyGroup);

    const rec = {
      id: u.id,
      faction: u.faction,
      modelKey: u.modelKey || (isVehicle ? 'tank' : 'infantry'),
      isVehicle,
      root,
      bodyGroup,
      selRing,
      selRingMat,
      outerSelRing,
      contactShadow,
      marker: new THREE.Object3D(),
      variant: u.variant,
      accent: new THREE.Color(u.isConvoy ? 0x94f4d1 : pal.primaryHex),
      kitMaterials: new Set(),
      turretObj: null,
      droneObj: null,
      soldierSlots: [],
      soldierRigs: [],
      useSkeletalRig: false,
      activePose: 'standing',
      needsRebuild: true,
      initializedPos: false,
      targetPos: new THREE.Vector3(),
      displayCenter: isVehicle ? root.position : new THREE.Vector3(),
      visualHullYaw: 0,
      targetHullYaw: 0,
      visualTurretYaw: 0,
      targetTurretYaw: 0,
      selected: false,
      isDead: false,
      markedWreck: false,
      unitData: u
    };

    if (isVehicle) {
      this._populateVehicleVisual(rec);
    } else {
      this._ensureSoldierTemplates(u.faction);
      if (u.crewWeapon === 'gun' || u.crewWeapon === 'mortar') {
        const def = getUnitDefinition(u.typeId);
        const setup = def.setupSeconds * SIM_TICK_RATE;
        rec.reloadTime = def.reloadSeconds * SIM_TICK_RATE;
        rec.piece = makeCrewWeapon(u,setup);
        root.add(rec.piece.root);
      }
    }

    return rec;
  }

  _updateUnitReadability(rec, dt = 0) {
    const preview = Boolean(rec.preview || this.inMenu);
    const selected = Boolean(!preview && rec.selected);
    const hovered = Boolean(!preview && (this._hoverWorld?.hoverUnitId === rec.id || this.rosterHoverId === rec.id));
    const visible = Boolean(!preview && !rec.isDead);
    const vehicle = Boolean(rec.isVehicle);
    const inBuilding = Boolean(rec.inBuilding);
    const markedWreck = Boolean(rec.markedWreck);
    const useSkeletalRig = Boolean(rec.useSkeletalRig);
    const height = this.camHeight ?? 100;
    // A large squad can share one floor with another team. Preserve the
    // one-metre station spacing as overview scaling increases outdoors.
    const scale = preview ? (vehicle ? 1.1 : 1.25) : inBuilding
      ? Math.min(1.32,tacticalModelScale(height,false)) : tacticalModelScale(height, vehicle);
    if (rec.piece) {
      // Zoom remains live while paused. Scale both ends of each crewman's
      // transition with the carriage so hands stay on the weapon.
      if (!rec.unitData.abandoned && rec.crewScale && rec.crewScale!==scale) {
        const ratio=scale/rec.crewScale;
        rec.motion.forEach((m,i)=>{
          if (useSkeletalRig && rec.unitData.soldiers[i]?.alive === false) return;
          m.x*=ratio; m.z*=ratio; m.tx*=ratio; m.tz*=ratio;
          m.wx=rec.root.position.x+m.x; m.wz=rec.root.position.z+m.z;
          rec.soldierSlots[i].position.set(m.x,this._surfaceY(m.wx,m.wz)-rec.root.position.y,m.z);
        });
      }
      rec.crewScale=scale;
      placeCrewWeapon(rec.piece,rec,scale,this._craterGround?.sample ?? getSurfaceY,dt);
    }
    if (!vehicle && rec.droneObj) {
      // Keep the airframe distinct above the helmets as the rotors approach
      // pixel size. The parent squad still owns fog and carrier visibility.
      const airframe = preview ? 1 : 1 + .42 * THREE.MathUtils.smoothstep(height, 32, 195);
      rec.droneObj.scale.setScalar(scale * airframe);
      rec.droneObj.position.y = (2.85 + Math.sin((this._elapsed || 0) * 2.6) * .22) * scale;
    }

    const cache = (rec._readCache ??= {
      hasApp: false,
      hasSlope: false,
      hasMatrix: false,
      slotBuf: null
    });
    const slots = rec.soldierSlots;
    const slotsLen = slots.length;
    const kitSize = rec.kitMaterials?.size || 0;
    const active = selected || hovered;

    const appDirty =
      !cache.hasApp ||
      cache.preview !== preview ||
      cache.selected !== selected ||
      cache.hovered !== hovered ||
      cache.visible !== visible ||
      cache.inBuilding !== inBuilding ||
      cache.markedWreck !== markedWreck ||
      cache.useSkeletalRig !== useSkeletalRig ||
      Math.abs(height - cache.appHeight) > 1e-4 ||
      Math.abs(scale - cache.appScale) > 1e-4 ||
      cache.kitSize !== kitSize ||
      cache.appSlotsRef !== slots ||
      cache.appSlotsLen !== slotsLen ||
      cache.variant !== rec.variant;

    if (appDirty) {
      if (vehicle) rec.bodyGroup.scale.setScalar(scale);
      rec.selRing.visible = rec.outerSelRing.visible = visible;
      rec.contactShadow.visible = !inBuilding;
      if (!vehicle && !useSkeletalRig) {
        // Small specialist additions only contribute subpixel detail at overview.
        for (const slot of slots) {
          if (slot.isMesh && slot.children[0]) slot.children[0].visible = height < (rec.variant ? 250 : 145);
        }
      }
      const detail = 1-THREE.MathUtils.smoothstep(height,9,40);
      rec.selRingMat.opacity = (selected ? 1 : hovered ? .97 : .58 + .21 * THREE.MathUtils.smoothstep(height, 95, 275)) * (1-.5*detail);
      rec.selRingMat.color.copy(rec.accent);
      if (hovered && !selected) rec.selRingMat.color.lerp(this._baseWhite ??= new THREE.Color(0xffffff), .6);
      rec.outerSelRing.material.opacity = (active ? .9 : .54)*(1-.65*detail);
      if (!markedWreck) {
        for (const mat of rec.kitMaterials) {
          mat.emissive.copy(rec.accent);
          mat.emissiveIntensity = (selected ? .058 : hovered ? .037 : .002)*(1-.94*detail);
          mat.color.setScalar(active ? 1.42-.25*detail : 1.12);
        }
      }
      cache.hasApp = true;
      cache.preview = preview;
      cache.selected = selected;
      cache.hovered = hovered;
      cache.visible = visible;
      cache.inBuilding = inBuilding;
      cache.markedWreck = markedWreck;
      cache.useSkeletalRig = useSkeletalRig;
      cache.appHeight = height;
      cache.appScale = scale;
      cache.kitSize = kitSize;
      cache.appSlotsRef = slots;
      cache.appSlotsLen = slotsLen;
      cache.variant = rec.variant;
    }

    const marker = rec.marker;
    if (vehicle) {
      const { x, z } = rec.root.position;
      const yaw = rec.visualHullYaw;
      const matDirty =
        !cache.hasMatrix || !cache.hasSlope || cache.rig !== rec.rig ||
        Math.abs(rec.root.position.y-cache.matY)>1e-4 ||
        Math.abs(x - cache.matX) > 1e-4 ||
        Math.abs(z - cache.matZ) > 1e-4 ||
        Math.abs(yaw - cache.matYaw) > 1e-4 ||
        Math.abs(scale - cache.matScale) > 1e-4 ||
        cache.matVisible !== visible ||
        cache.matVariant !== rec.variant ||
        cache.matModelKey !== rec.modelKey;
      if (!matDirty) return;

      seatVehicle(this, rec, cache, scale);
      cache.hasSlope = true;
      cache.rig = rec.rig;
      cache.matY = rec.root.position.y;
      marker.position.set(0, .125 + cache.lift, 0);
      marker.rotation.set(cache.pitch, yaw, cache.roll, 'YXZ');
      rec.bodyGroup.rotation.copy(marker.rotation);
      const size = rec.variant==='cavalry' ? .68 : 1;
      marker.scale.set(2.47*scale*size,1,4.49*scale*size);
      marker.updateMatrix();
      rec.contactShadow.setMatrixAt(0, marker.matrix);
      let ringCount = 0;
      if (visible) {
        const radius = rec.variant==='fuel_truck' ? 4.35 : rec.variant==='cavalry' ? 2.86 : rec.modelKey === 'tank' ? 4.0 : 3.80;
        marker.scale.setScalar(scale * radius);
        marker.updateMatrix();
        rec.outerSelRing.setMatrixAt(0, marker.matrix);
        marker.matrix.elements[13] += .009;
        rec.selRing.setMatrixAt(0, marker.matrix);
        ringCount = 1;
      }
      updateBaseInstances(rec.contactShadow, 1);
      updateBaseInstances(rec.selRing, ringCount);
      updateBaseInstances(rec.outerSelRing, ringCount);

      cache.hasMatrix = true;
      cache.matX = x;
      cache.matZ = z;
      cache.matYaw = yaw;
      cache.matScale = scale;
      cache.matVisible = visible;
      cache.matVariant = rec.variant;
      cache.matModelKey = rec.modelKey;
      return;
    }

    const ground = !inBuilding && this._simCraterRecords?.size ? this._craterGround : null;
    const root = rec.root.position;
    let matDirty =
      !cache.hasMatrix ||
      cache.matGround !== ground ||
      (ground && (cache.matX !== root.x || cache.matZ !== root.z || cache.matY !== root.y)) ||
      cache.matSlotsRef !== slots ||
      cache.matSlotsLen !== slotsLen ||
      Math.abs(scale - cache.matScale) > 1e-4 ||
      cache.matVisible !== visible ||
      cache.matActive !== active ||
      Math.abs(height - cache.matHeight) > 1e-4;

    const soldiers = rec.unitData.soldiers;
    const rigs = rec.soldierRigs;
    const activeProne = rec.activePose === 'prone';
    let slotBuf = cache.slotBuf;
    if (!matDirty) {
      for (let i = 0; i < slotsLen; i++) {
        const soldier = slots[i];
        const rig = rigs?.[i];
        const fallen = Boolean(rig && soldiers?.[i]?.alive === false);
        const crawling = rig ? rig.currentClip === 'crawl' : activeProne;
        const prone = fallen || activeProne || crawling || rig?.currentClip === 'death';
        const flags = (soldier.visible ? 1 : 0) | (fallen ? 2 : 0) | (prone ? 4 : 0) | (crawling ? 8 : 0);
        const off = i * 5;
        if (
          slotBuf[off + 4] !== flags ||
          (soldier.visible && (
            Math.abs(soldier.position.x - slotBuf[off]) > 1e-4 ||
            Math.abs(soldier.position.y - slotBuf[off + 1]) > 1e-4 ||
            Math.abs(soldier.position.z - slotBuf[off + 2]) > 1e-4 ||
            Math.abs(soldier.rotation.y - slotBuf[off + 3]) > 1e-4
          ))
        ) {
          matDirty = true;
          break;
        }
      }
    }
    if (!matDirty) return;

    const needed = slotsLen * 5;
    if (!slotBuf || slotBuf.length < needed) {
      slotBuf = cache.slotBuf = new Float64Array(needed);
    }
    const radius = (active ? .475 : .366) + .069 * THREE.MathUtils.smoothstep(height, 125, 290);
    const heights = rec.selRing.geometry.attributes.soil0?.data;
    if (cache.fitRings) heights.array.fill(0);
    let fitted = false;
    let shadowCount = 0, ringCount = 0;
    for (let i = 0; i < slotsLen; i++) {
      const soldier = slots[i];
      const rig = rigs?.[i];
      const fallen = Boolean(rig && soldiers?.[i]?.alive === false);
      const crawling = rig ? rig.currentClip === 'crawl' : activeProne;
      const prone = fallen || activeProne || crawling || rig?.currentClip === 'death';
      const flags = (soldier.visible ? 1 : 0) | (fallen ? 2 : 0) | (prone ? 4 : 0) | (crawling ? 8 : 0);
      const off = i * 5;
      slotBuf[off] = soldier.position.x;
      slotBuf[off + 1] = soldier.position.y;
      slotBuf[off + 2] = soldier.position.z;
      slotBuf[off + 3] = soldier.rotation.y;
      slotBuf[off + 4] = flags;
      if (!soldier.visible) continue;
      soldier.scale.setScalar(scale);
      marker.position.copy(soldier.position);
      marker.position.y += .085;
      marker.rotation.set(0, soldier.rotation.y, 0);
      marker.scale.set(.60*scale, 1, (prone ? 1.29 : .66)*scale);
      marker.updateMatrix();
      rec.contactShadow.setMatrixAt(shadowCount++, marker.matrix);
      if (!visible || fallen) continue;
      if (crawling) {
        // A prone rifleman's feet extend farther behind the hips than the
        // head extends forward. Keep both outlines on the same local axis.
        marker.translateZ(-.13 * scale);
        marker.scale.set((radius + .075) * scale, 1, (active ? .93 : .81) * scale);
      } else marker.scale.setScalar(scale * radius);
      marker.updateMatrix();
      if (ground && heights && fitRing(ground, heights, ringCount, root, marker.matrix)) fitted = true;
      rec.outerSelRing.setMatrixAt(ringCount, marker.matrix);
      marker.matrix.elements[13] += .009;
      rec.selRing.setMatrixAt(ringCount++, marker.matrix);
    }
    if (cache.fitRings || fitted) heights.needsUpdate = true;
    cache.fitRings = fitted;
    cache.matGround = ground;
    cache.matX = root.x;
    cache.matY = root.y;
    cache.matZ = root.z;
    updateBaseInstances(rec.contactShadow, shadowCount);
    updateBaseInstances(rec.selRing, ringCount);
    updateBaseInstances(rec.outerSelRing, ringCount);

    cache.hasMatrix = true;
    cache.matSlotsRef = slots;
    cache.matSlotsLen = slotsLen;
    cache.matScale = scale;
    cache.matVisible = visible;
    cache.matActive = active;
    cache.matHeight = height;
  }

  _populateVehicleVisual(rec) {
    if (rec.unitData.isConvoy || rec.variant==='supply') {
      const {truck,wheels} = fuelTruck(rec.unitData.truckNumber,rec.variant==='supply' ? rec.faction : null);
      rec.rig = rigVehicle(truck,'fuel_truck');
      rec.rig.wheels = wheels;
      truck.traverse(obj=>{ if (obj.isMesh) rec.kitMaterials.add(obj.material); });
      rec.bodyGroup.add(truck);
      return;
    }
    const fallback = this._buildProceduralVehicle(rec.faction, rec.modelKey);
    rec.bodyGroup.add(fallback);
    rec.turretObj = fallback.getObjectByName('Turret') || null;

    const key = rec.modelKey === 'cavalry' ? 'cavalry' : rec.modelKey === 'btr' ? 'btr' : rec.modelKey === 'ifv' ? 'ifv' : 'tank';
    const url = `./assets/models/${key}_${rec.faction}.glb`;

    this._loadGltf(url)
      .then((gltf) => {
        // A late response may belong to a vehicle from an earlier match,
        // including one whose id has already been reused.
        if (this._disposed || this._unitRecords.get(rec.id) !== rec) return;
        this._clearGroup(rec.bodyGroup);
        const clone = gltf.scene.clone();
        const { turretObj } = this._preparePbrTree(clone, { cloneMaterials: true });
        clone.traverse(obj => { if (obj.isMesh) rec.kitMaterials.add(obj.material); });

        // Uniform metric normalization so "Turret" rotation never shears!
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const rawLen = Math.max(1, box.max.z - box.min.z);
        const targetLen = key === 'cavalry' ? 5.15 : key === 'tank' ? 8.8 : key === 'btr' ? 7.3 : 6.9;
        const uniformScale = clamp(targetLen / rawLen, 0.72, 1.35);
        clone.scale.setScalar(uniformScale);
        if (Number.isFinite(box.min.y)) {
          clone.position.y = -box.min.y * uniformScale;
        }

        rec.rig = rigVehicle(clone,key);
        if (rec.root.visible && !rec.markedWreck) syncWear(rec.rig,rec.unitData);
        if (key==='cavalry') {
          rec.riders=[0,1,2].map(i=>clone.getObjectByName('Passenger_'+i)).filter(Boolean);
          const riders=this._latestState ? occupiedSeats(this._latestState,rec.unitData) : 0;
          rec.riders.forEach((mesh,i)=>{mesh.visible=i<riders;});
        }
        this._vehicleStores ??= new Map();
        fitVehicleStores(this._vehicleStores, clone, key, rec.faction, rec.variant === 'recon');
        if (rec.variant === 'recon') {
          this._specialistKits ??= new Map();
          fitSpecialistKit(this._specialistKits, clone, rec.variant, null, rec.faction);
        }
        rec.bodyGroup.add(clone);
        rec.turretObj = turretObj;
        this._registerModelSettle(clone, url);
        if (rec.markedWreck) {
          this._applyWreckChar(rec.bodyGroup);
        }
      })
      .catch(() => {});
  }

  _buildProceduralVehicle(faction, modelKey) {
    const pal = factionPalette(faction);
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: pal.hull, roughness: 0.74, metalness: 0.28 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.88, metalness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4044, roughness: 0.5, metalness: 0.65 });
    const iffMat = new THREE.MeshStandardMaterial({
      color: pal.primaryHex,
      emissive: pal.primaryHex,
      emissiveIntensity: 0.2,
      roughness: 0.45
    });

    const isBtr = modelKey === 'btr';
    const isIfv = modelKey === 'ifv';
    const hullW = isBtr ? 2.9 : isIfv ? 3.05 : 3.4;
    const hullL = isBtr ? 7.0 : isIfv ? 6.6 : 6.8;

    const hull = new THREE.Mesh(new THREE.BoxGeometry(hullW, 1.05, hullL), hullMat);
    hull.position.y = 0.92;
    hull.castShadow = true;
    hull.receiveShadow = true;
    g.add(hull);

    const iffStripe = new THREE.Mesh(new THREE.BoxGeometry(hullW + 0.08, 0.25, 0.7), iffMat);
    iffStripe.position.set(0, 1.02, -hullL * 0.32);
    g.add(iffStripe);

    if (isBtr) {
      for (const sx of [-1.42, 1.42]) {
        for (let w = 0; w < 4; w++) {
          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.38, 12), trackMat);
          tire.rotation.z = Math.PI / 2;
          tire.position.set(sx, 0.48, -2.3 + w * 1.52);
          tire.castShadow = true;
          g.add(tire);
        }
      }
    } else {
      for (const sx of [-hullW * 0.48, hullW * 0.48]) {
        const track = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.82, hullL * 0.96), trackMat);
        track.position.set(sx, 0.44, 0);
        track.castShadow = true;
        g.add(track);
      }
    }

    const turret = new THREE.Group();
    turret.name = 'Turret';
    turret.position.set(0, 1.48, 0.2);
    const dome = new THREE.Mesh(
      new THREE.CylinderGeometry(isBtr ? 0.65 : 1.05, isBtr ? 0.85 : 1.32, 0.62, 8),
      hullMat
    );
    dome.position.y = 0.28;
    dome.castShadow = true;
    turret.add(dome);

    const barrelLen = isBtr || isIfv ? 2.6 : 4.6;
    const barrelRad = isBtr || isIfv ? 0.055 : 0.095;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(barrelRad, barrelRad * 1.2, barrelLen, 10), steelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.32, barrelLen * 0.5 + 0.65);
    barrel.castShadow = true;
    turret.add(barrel);

    g.add(turret);
    return this._privateModel(g);
  }

  _convertVehicleToWreck(rec) {
    rec.markedWreck = true;
    this._atmosphere?.registerWreck(rec.unitData?.id || rec.id, rec.root.position, {
      isHeavy: rec.variant === 'tank' || rec.modelKey === 'tank',
      radius: rec.variant === 'tank' ? 3.2 : 2.4,
      age: burnAge(this._latestState?.tick,rec.unitData?.destroyedTick,SIM_TICK_RATE)
    });
    this._applyWreckChar(rec.bodyGroup);
    if (rec.turretObj) {
      rec.turretObj.rotation.z = 0.12;
      rec.turretObj.rotation.x = -0.08;
    }
  }

  _applyWreckChar(root) {
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      const charred = list.map((m) => {
        if (!m) return m;
        const c = m.userData?.clonedForInstance ? m : m.clone();
        c.userData.clonedForInstance = true;
        if (!c.userData._preWreck) {
          c.userData._preWreck = {
            color: c.color?.getHex?.() ?? null,
            roughness: 'roughness' in c ? c.roughness : null,
            metalness: 'metalness' in c ? c.metalness : null,
            emissiveIntensity: 'emissiveIntensity' in c ? c.emissiveIntensity : null
          };
        }
        if (c.color) c.color.setHex(0x282522);
        if ('roughness' in c) c.roughness = 0.94;
        if ('metalness' in c) c.metalness = 0.22;
        if ('emissiveIntensity' in c) c.emissiveIntensity = 0;
        return c;
      });
      obj.material = Array.isArray(obj.material) ? charred : charred[0];
    });
  }

  _restoreVehicleFromWreck(rec) {
    rec.markedWreck = false;
    rec.bodyGroup?.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        const pw = m?.userData?._preWreck;
        if (!pw) continue;
        if (m.color && pw.color !== null) m.color.setHex(pw.color);
        if ('roughness' in m && pw.roughness !== null) m.roughness = pw.roughness;
        if ('metalness' in m && pw.metalness !== null) m.metalness = pw.metalness;
        if ('emissiveIntensity' in m && pw.emissiveIntensity !== null) m.emissiveIntensity = pw.emissiveIntensity;
      }
    });
    if (rec.turretObj) {
      rec.turretObj.rotation.z = 0;
      rec.turretObj.rotation.x = 0;
    }
    if (rec._readCache) rec._readCache.hasApp = false;
  }

  _resolveInfantryPose(u) {
    if (u.pose === 'prone' || u.moraleState === 'Pinned' || u.moraleState === 'Panicked') return 'prone';
    if (!u.garrisonBuildingId && (u.speed > .06 ||
        (u.waypoints?.length && !u.autoTargetId && u.pose !== 'crouched'))) return 'march';
    if (u.crewWeapon && !u.abandoned) return 'crouched';
    if (u.pose === 'crouched' || u.pose === 'atgm' || u.coverQuality === 'high') return 'crouched';
    return 'standing';
  }

  _buildIndividualSoldierMesh(faction, pose, roleIndex, modelKey, variant, role) {
    let key = pose;
    if (pose === 'march') key = 'standing';
    else if (pose !== 'prone') {
      if (modelKey === 'atgm' && roleIndex === 0) key = 'atgm';
      if (modelKey === 'breach') key = roleIndex === 0 ? 'breach' : 'assault';
      if (modelKey === 'officer_drone' && roleIndex < 2) key = roleIndex === 0 ? 'officer' : 'operator';
    }
    const cut = variant==='scout' || ['leader','spotter','rto'].includes(role) ? '_recon'
      : modelKey==='breach' || ['mg','at','engineer','loader','gunner'].includes(role) ? '_heavy' : '';
    const base = faction + '_' + key;
    const template = this._soldierTemplates.get(base + cut) || this._soldierTemplates.get(base);
    if (!template) return this._buildProceduralSoldier(faction, pose === 'crew' ? 'crouched' : pose, key === 'atgm');
    const mesh = template.clone();
    // Equipment anchors are named by posture, independent of the uniform cut.
    mesh.name = key;
    return mesh;
  }

  _buildProceduralSoldier(faction, pose, isAtgm = false) {
    const pal = factionPalette(faction);
    const g = new THREE.Group();
    const uniMat = new THREE.MeshStandardMaterial({ color: pal.uniform, roughness: 0.9 });
    const gearMat = new THREE.MeshStandardMaterial({ color: pal.gear, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc59a7a, roughness: 0.78 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.52, metalness: 0.55 });
    const iffMat = new THREE.MeshStandardMaterial({
      color: pal.primaryHex,
      emissive: pal.primaryHex,
      emissiveIntensity: 0.22,
      roughness: 0.45
    });

    const body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.28), uniMat);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.46, 0.33), gearMat);
    torso.add(vest);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
    head.position.y = 0.46;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), gearMat);
    helmet.position.y = 0.03;
    head.add(helmet);
    torso.add(head);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.22), iffMat);
    band.position.y = 0.12;
    torso.add(band);

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.74, 0.22), uniMat);
    legs.position.y = 0.37;
    torso.position.y = 1.04;

    const gun = new THREE.Mesh(
      isAtgm ? new THREE.CylinderGeometry(0.09, 0.09, 1.35, 8) : new THREE.BoxGeometry(0.08, 0.13, 0.85),
      gunMat
    );
    if (isAtgm) gun.rotation.x = Math.PI / 2;
    gun.position.set(0.16, 1.06, 0.38);

    body.add(legs, torso, gun);
    if (pose === 'prone') {
      body.rotation.x = Math.PI * 0.46;
      body.position.set(0, 0.2, -0.45);
    } else if (pose === 'crouched' || isAtgm) {
      body.scale.y = 0.76;
    }
    body.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    g.add(body);
    return this._privateModel(g);
  }

  _fieldDrone(faction) {
    const template = this._soldierTemplates.get(faction + '_drone');
    if (!template) return this._buildProceduralDrone(faction);
    const drone = template.clone();
    if (!drone.geometry?.attributes.color) return drone;

    // Pale spars and a recognition band above the camera housing retain
    // the dark rotor silhouette. Keep the original textures and one draw.
    drone.geometry = template.geometry.clone();
    drone.material = template.material.clone();
    const { position, color } = drone.geometry.attributes;
    const trim = new THREE.Color(factionPalette(faction).primaryHex);
    const ivory = new THREE.Color(0xf7efd2);
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
      if (y < -.012 || y > .078) continue;
      const paint = x > .13 && x < .34 ? ivory : x < .115 && z > -.08 && z < .10 ? trim : null;
      if (paint) color.setXYZ(i, paint.r, paint.g, paint.b);
    }
    return this._privateModel(drone);
  }

  _buildProceduralDrone(faction) {
    const pal = factionPalette(faction);
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.45, metalness: 0.6 });
    const ledMat = new THREE.MeshBasicMaterial({ color: pal.primaryHex });
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.44), frameMat);
    g.add(core);
    for (const [ax, az] of [
      [-0.36, -0.36],
      [0.36, -0.36],
      [-0.36, 0.36],
      [0.36, 0.36]
    ]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.05), frameMat);
      arm.position.set(ax * 0.5, 0.02, az * 0.5);
      arm.rotation.y = Math.atan2(ax, az);
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), frameMat);
      rotor.position.set(ax, 0.05, az);
      g.add(arm, rotor);
    }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), ledMat);
    led.position.set(0, -0.06, 0.2);
    g.add(led);
    return this._privateModel(g);
  }

  _disposeUnitRigs(rec) {
    this._equipmentDirty = true;
    if (!rec.soldierRigs) return;
    for (const rig of rec.soldierRigs) {
      disposeSoldierRig(rig);
      rig.skeleton.dispose();
    }
    rec.soldierRigs.length = 0;
  }

  _updateInfantrySoldiers(rec, u, garrisonBldg) {
    const soldiers = Array.isArray(u.soldiers) && u.soldiers.length > 0 ? u.soldiers : null;
    const desiredCount = soldiers ? soldiers.length : u.modelKey === 'atgm' ? 3 : u.modelKey === 'officer_drone' ? 4 : 6;
    const pose = this._resolveInfantryPose(u);
    // Keep feet moving while the squad fans out after a stop. Morale and
    // garrison transitions take precedence over the formation animation.
    const rigTemplate = this._soldierRigTemplates?.get(rec.faction);
    const wasSkeletal = rec.useSkeletalRig;
    rec.useSkeletalRig = Boolean(rigTemplate);
    const reforming = !rigTemplate && rec.activePose === 'march' && rec.motion?.some(p => p.gait > .04);
    const desiredPose = reforming && !garrisonBldg && pose !== 'prone' ? 'march' : pose;

    const scale = rec.preview || this.inMenu ? 1.25 : tacticalModelScale(this.camHeight ?? 100,false);
    const serving = rec.piece && !u.abandoned && desiredPose === 'crouched';
    const crew = rec.piece && !u.abandoned ? u.soldiers.map((_,i)=>crewStation(u,i,rec.crewScale ?? scale)) : null;
    if (crew) rec.crewScale ??= scale;
    let roles = rec.piece && soldiers ? soldiers.map((_,i)=>crewRole(u,i)) : null;
    // The team retains the launcher after losing its original operator.
    if (soldiers && rec.modelKey === 'atgm') {
      const operator = soldiers.findIndex(s => s.alive !== false);
      roles = soldiers.map((s,i) => i === operator ? 'gunner' : s.role === 'gunner' ? 'rifle' : s.role);
    }
    // A replay can reuse this unit ID across old leader and new sniper patrols.
    const patrolLead = rec.variant === 'scout' ? soldiers?.[0]?.role : null;
    const crewRoleKey = roles?.join('/') ?? patrolLead ?? '';
    const crewKey = roles ? (serving?'work':'travel') + crewRoleKey : crewRoleKey;
    const rebuild = rec.needsRebuild || rec.soldierSlots.length !== desiredCount ||
      (rigTemplate ? !wasSkeletal || rec.crewRoleKey !== crewRoleKey
        : wasSkeletal || rec.activePose !== desiredPose || rec.crewKey !== crewKey);
    rec.activePose = desiredPose;
    if (rebuild) {
      rec.crewRoleKey = crewRoleKey;
      rec.crewKey = crewKey;
      rec.needsRebuild = false;
      this._disposeUnitRigs(rec);
      // Dispose the squad's shared material once, across all of its slots.
      this._disposeTree(rec.bodyGroup);
      rec.bodyGroup.clear();
      rec.kitMaterials.clear();
      rec.soldierSlots = [];
      rec.soldierRigs ??= [];
      rec.droneObj = null;

      let kitMaterial;
      for (let s = 0; s < desiredCount; s++) {
        let role = roles?.[s] ?? soldiers?.[s]?.role;
        let slot, mesh;
        if (rigTemplate) {
          role ??= s === 0 && rec.modelKey === 'atgm' ? 'atgm'
            : s === 0 && rec.modelKey === 'breach' ? 'breach'
            : s === 0 && rec.modelKey === 'officer_drone' ? 'officer' : 'rifle';
          const rig = createSoldierRig(rigTemplate, rec.faction, role, rec.variant || rec.modelKey);
          trackRigMatrices(rig);
          rec.soldierRigs.push(rig);
          slot = rig.root;
          mesh = rig.mesh;
        } else {
          slot = this._buildIndividualSoldierMesh(rec.faction, serving && crew[s].serving ? 'crew' : desiredPose, s, rec.modelKey, rec.variant, role);
          mesh = slot;
          if (mesh.isMesh) {
            this._specialistKits ??= new Map();
            fitSpecialistKit(this._specialistKits, mesh, rec.variant, role, rec.faction);
          }
        }
        if (mesh.isMesh) {
          if (!kitMaterial) {
            kitMaterial = mesh.material.clone();
            kitMaterial.userData.clonedForInstance = true;
            rec.kitMaterials.add(kitMaterial);
          }
          mesh.material = kitMaterial;
        }
        rec.bodyGroup.add(slot);
        rec.soldierSlots.push(slot);
      }

      if (rec.modelKey === 'officer_drone') {
        const drone = this._fieldDrone(rec.faction);
        drone.position.set(0, 2.8, 0);
        rec.bodyGroup.add(drone);
        rec.droneObj = drone;
      }
    }

    // Target offsets are simulation data. Retain each man's displayed position
    // across pose changes so entering a bridge or taking cover cannot teleport him.
    const squadYaw = u.hullYaw ?? u.turretYaw ?? u.facingYaw ?? 0;
    rec.inBuilding = Boolean(garrisonBldg && garrisonBldg.activeVariant !== 'rubbled');
    rec.motion ??= [];
    if (rec.motion.length > desiredCount) rec.motion.length = desiredCount;
    const loading=u.boardFile && u.boardTicks && u.faction===this.playerFaction &&
      this._unitRecords.get(u.boardTargetId)?.unitData;
    const scanning = desiredPose === 'standing' && u.moraleState === 'Stable' && !u.fireOrder &&
      !u.autoTargetId && !u.targetUnitId && !u.firingRevealTicks && !u.waypoints?.length;
    rec.scanning = scanning;
    const aid=!rec.preview && (u.aid || u.medicTargetId) && aidStation(u,this._unitRecords);
    for (let s = 0; s < rec.soldierSlots.length; s++) {
      const slot = rec.soldierSlots[s];
      const data = soldiers?.[s];
      const alive = !rec.isDead && data?.alive !== false;
      slot.visible = !rec.isDead && !(alive && data?.embarking) && (rec.useSkeletalRig || alive);
      if (!slot.visible) continue;
      let x, z;
      // The simulation distributes both squads between the actual windows.
      if (!alive && Number.isFinite(data?.worldX) && Number.isFinite(data?.worldZ)) {
        x = data.worldX - rec.root.position.x;
        z = data.worldZ - rec.root.position.z;
      } else if (crew?.[s]) {
        ({x,z}=crew[s]);
      } else if (!rec.preview && Number.isFinite(data?.coverOffsetX) && Number.isFinite(data?.coverOffsetZ)) {
        x = data.coverOffsetX;
        z = data.coverOffsetZ;
      } else if (Number.isFinite(data?.worldX) && Number.isFinite(data?.worldZ)) {
        x = data.worldX - u.x;
        z = data.worldZ - u.z;
      } else {
        const angle = s / desiredCount * Math.PI * 2 + squadYaw;
        x = Math.sin(angle) * (s ? 2.1 : .4);
        z = Math.cos(angle) * (s ? 2.1 : .4);
      }
      const m = rec.motion[s] ??= {
        x, z, yaw: squadYaw, phase: s * 3.17, gait: 0,
        seed: (Number(u.id.split('_').at(-1)) || 0) * 1.19,
        wx: rec.root.position.x + x, wz: rec.root.position.z + z
      };
      m.helping=aid?.helper===s;
      if (m.helping) {
        x=aid.x;
        z=aid.z;
      }
      m.tx = x;
      m.tz = z;
      m.stepUp=loading ? boardingLift(loading,data) : 0;
      if (!alive || loading || rec.inBuilding || this.timeScale===0) {
        m.exitDelay=0;
        m.stepDown=0;
      }
      m.serving = Boolean(serving && crew[s].serving);
      if (rec.inBuilding && u.garrisonBuildingId && !isPostId(u.garrisonBuildingId) && alive) {
        if (m.station == null) {
          // Gunners brace and watch. Sentries scan over the sill while
          // other members duck, change magazines or watch the flanks.
          m.station = data.role==='mg' ? 1 : data.role==='leader' ? 0 : (s + Math.floor(m.seed)) % 5;
          m.watchPhase = (m.seed*.123 + s*.618034) % 1;
          m.watchTime = 0;
          m.bursts = 0;
        }
      } else if (m.station != null) {
        m.station = null;
        m.afterBurst = 0;
      }
      m.inMicroCover = Boolean(data?.inMicroCover);
      m.coverKind = data?.coverKind || 'none';
      m.boundRole = data?.boundRole || 'idle';
      m.animStance = data?.animStance || null;
      m.hasCoverYaw = Number.isFinite(data?.coverYaw);
      m.facing = m.helping ? aid.yaw : crew?.[s]?.yaw ?? (m.hasCoverYaw ? data.coverYaw : null) ?? data?.yaw ?? squadYaw;
      if (alive && crew?.[s] && (!m.seen || this.timeScale === 0)) m.yaw = m.facing;
      const rig = rec.soldierRigs[s];
      if (rig) syncSoldierPose(rig, rec, m, alive, rebuild || !m.seen, this.timeScale === 0 || rec.preview || this.inMenu);
      if (!m.seen) {
        m.seen=true;
        if (rig && m.hasCoverYaw) m.yaw = m.facing;
        if (!rig) m.yaw += watchSector(slot,m,s,this._elapsed || 0,scanning);
      }
      if (alive || m.wy == null) m.wy = rec.inBuilding ? rec.root.position.y : this._surfaceY(m.wx, m.wz);
      if (alive) slot.position.set(m.x, m.wy - rec.root.position.y, m.z);
      else placeFallenSoldier(slot, m, rec.root.position);
      slot.rotation.y = m.yaw;
    }
  }

  _fanOutAtRamp(rec, carrier) {
    const root=rec.root.position;
    let live=0;
    rec.motion.forEach((m,i)=>{
      if (!m || rec.unitData.soldiers[i]?.alive===false) return;
      const slot=rampSlot(carrier,root,live++);
      if (!slot) return;
      m.x=slot.x;
      m.z=slot.z;
      m.wx=root.x+m.x;
      m.wz=root.z+m.z;
      m.yaw=slot.yaw;
      m.leaving=true;
      m.exitDelay=slot.delay;
      m.stepDown=slot.lift;
      rec.soldierSlots[i].visible=!m.exitDelay;
    });
  }

  _advanceInfantryAnchor(rec, dt) {
    // Critically damp the 30 Hz position steps. Unlike position-only lerp,
    // this retains velocity through the frames between simulation ticks.
    const pos = rec.root.position;
    const v = rec.anchorVelocity ??= new THREE.Vector3();
    const rate = SIM_TICK_RATE;
    const decay = Math.exp(-rate*dt);
    const offset = (this._formationOffset ??= new THREE.Vector3()).subVectors(pos,rec.targetPos);
    const c = (this._formationRate ??= new THREE.Vector3()).copy(v).addScaledVector(offset,rate);
    pos.copy(rec.targetPos).addScaledVector(offset.addScaledVector(c,dt),decay);
    v.addScaledVector(c,-rate*dt).multiplyScalar(decay);
  }

  _animateFormation(rec, dt) {
    if (!rec.motion) return;
    // Squad-level frustum culling: test padded bounding sphere once per frame (zero alloc).
    // Runs on dt === 0 too so panning while paused reveals squads entering view cleanly.
    let inFrustum = true;
    if (this.activeCamera && !rec.preview && !this.inMenu) {
      const frameStamp = this._lastTime;
      if (frameStamp == null || this._squadFrustumStamp !== frameStamp || this._squadFrustumCam !== this.activeCamera) {
        updateSquadFrustum(this.activeCamera);
        this._squadFrustumStamp = frameStamp;
        this._squadFrustumCam = this.activeCamera;
      }
      const center = rec.displayCenter || rec.root.position;
      const cullRadius = (this.camHeight ?? 100) > 180 ? 22 : SQUAD_FRUSTUM_RADIUS;
      inFrustum = isSquadInFrustum(center, cullRadius);
    }
    // The marker tracks survivors. Fallen members share their render group
    // but can be far behind, still in view even when the squad is culled.
    let showBodies = inFrustum;
    if (!inFrustum && rec.useSkeletalRig) {
      for (let i = 0; i < rec.motion.length; i++) {
        const m = rec.motion[i];
        if (m?.alive !== false || !rec.soldierSlots[i].visible) continue;
        const point = this._fallenCenter ??= new THREE.Vector3();
        if (isSquadInFrustum(point.set(m.wx, m.wy, m.wz))) {
          showBodies = true;
          break;
        }
      }
    }
    if (rec.bodyGroup) rec.bodyGroup.visible = showBodies;
    rec._frustumCulled = !showBodies;
    if (!dt) return;
    const root = rec.root.position;
    const u = rec.unitData;
    const marching = rec.activePose === 'march';
    const crawling = rec.activePose === 'prone' && u.order === 'SNEAK' && u.speed > .05;
    const sprint = u.pose === 'sprint';
    const rigs = rec.useSkeletalRig && rec.soldierRigs?.length ? rec.soldierRigs : null;
    if (rigs && rec._lodStagger == null) {
      rec._lodStagger = (this._nextSquadLodStagger = (this._nextSquadLodStagger || 0) + 1);
    }
    const camHeight = this.camHeight ?? null;
    // Never turn a rifle toward the live coordinates of an unseen contact.
    // Area fire uses the ordered point. Window sentries keep their own arcs.
    const targetId = u.autoTargetId || u.targetUnitId || u.fireOrder?.targetUnitId;
    const target = targetId ? this._unitRecords.get(targetId) : null;
    const point = target?.root.visible && !target.isDead ? target.unitData
      : !targetId && u.fireOrder;
    const bearing = rigs && !rec.inBuilding && !rec.piece && Number.isFinite(point?.x) && Number.isFinite(point.z)
      ? Math.atan2(point.x - u.x, point.z - u.z) : null;
    const rigParams = rigs ? (this._rigUpdateParams ??= {}) : null;
    const deadParams = rigs ? (this._deadRigParams ??= { alive: false, dt: 0, camHeight: null, lodStagger: null }) : null;
    // Use the simulation's remaining cycle so slow motion and pause agree.
    // Remember its observed peak in case a casualty extended the cycle.
    let reloadProgress = 0;
    if (rec.piece) {
      if (!u.reloadTicks) rec.reloadPeak = 0;
      else if (!u.setupTicks && !u.handoffTicks && (u.ammo || u.crewSmoke)) {
        rec.reloadPeak = Math.max(rec.reloadPeak || rec.reloadTime, u.reloadTicks);
        reloadProgress = 1 - u.reloadTicks/rec.reloadPeak;
      }
    }
    let sumX = 0, sumZ = 0, count = 0;
    for (let i = 0; i < rec.soldierSlots.length; i++) {
      const slot = rec.soldierSlots[i];
      const m = rec.motion[i];
      const rig = rigs?.[i];
      if (rig && (rec.isDead || rec.unitData.soldiers?.[i]?.alive === false)) {
        if (m) placeFallenSoldier(slot, m, root);
        if (rig._deadFrozen) continue;
        deadParams.dt = dt;
        deadParams.camHeight = camHeight;
        deadParams.lodStagger = rec._lodStagger;
        updateSoldierRig(rig, deadParams);
        continue;
      }
      if (m?.exitDelay>0) {
        // Keep waiting pairs at the actual ramp even when an immediate move
        // order starts pulling the squad anchor away.
        m.exitDelay=Math.max(0,m.exitDelay-dt);
        slot.visible=!m.exitDelay;
        if (!slot.visible) continue;
        m.x=m.wx-root.x;
        m.z=m.wz-root.z;
      }
      if (!m || !slot.visible) continue;
      let dx = m.tx - m.x, dz = m.tz - m.z;
      const corner = !rec.piece && !rec.inBuilding && !u.boardFile && !m.leaving &&
        (Math.abs(dx)>.01 || Math.abs(dz)>.01) &&
        shelterCorner(this._latestState,u.faction,m.wx,m.wz,root.x+m.tx,root.z+m.tz);
      if (corner) {
        // Walk a world-space leg even while the squad anchor advances.
        m.x=m.wx-root.x;
        m.z=m.wz-root.z;
        dx=corner.x-m.wx;
        dz=corner.z-m.wz;
      }
      const distance = Math.hypot(dx, dz);
      const boundingMove = m.boundRole === 'bound' || m.animStance === 'sprint';
      const settlingLow = m.animStance === 'pinned' && !rec.piece && !rec.inBuilding && u.speed < .25;
      const moveRate = m.leaving ? 6.5 : boundingMove ? 4.8 : settlingLow ? 2.1 : (u.speed > .35 ? 2.8 : 4.1);
      // Boarding offsets already advance at running speed in the sim.
      // A second speed limit can leave the displayed soldier metres behind
      // when the simulation checks him in at the hull.
      const arriving=(m.helping || m.inMicroCover) && !rec.piece && !rec.inBuilding &&
        !m.leaving && !corner && u.speed<.25;
      const rate=arriving ? arrivalRate(distance,moveRate) : moveRate;
      const fraction = u.boardFile ? 1 : Math.min(1, rate * dt / Math.max(distance, .0001));
      if (fraction===1) m.leaving=false;
      m.x += dx * fraction;
      m.z += dz * fraction;
      const wx = root.x + m.x, wz = root.z + m.z;
      const vx = wx - m.wx, vz = wz - m.wz;
      m.wx = wx;
      m.wz = wz;
      sumX += m.x;
      sumZ += m.z;
      count++;
      if (m.aimHold > 0) m.aimHold = Math.max(0, m.aimHold - dt);
      // Keep slot tracking and one-shot transitions live, but let settled
      // offscreen soldiers sleep even when a casualty remains on camera.
      if (!inFrustum && !(rig && (rig.mixer.time < m.poseUntil || rig.mixer.time < rig.blendUntil))) {
        slot.position.set(m.x, (m.wy ?? root.y) - root.y, m.z);
        if (m.firePulse > 0) m.firePulse = Math.max(0, m.firePulse - dt);
        continue;
      }
      const travel = Math.hypot(vx, vz);
      const soldierCrawling = m.animStance === 'crawl' || crawling;
      const soldierMarching = m.animStance === 'walk' || m.animStance === 'sprint' || marching || boundingMove;
      // Filter the clip decision only. Feed the mixer exact displacement,
      // including the soldier's movement relative to the squad anchor.
      const instantaneous = travel / Math.max(dt, 1e-4);
      const previousSpeed = m.gaitSpeed ?? instantaneous;
      const speed = rig ? previousSpeed + (instantaneous - previousSpeed) * (1 - Math.exp(-14*dt)) : instantaneous;
      m.gaitSpeed = speed;
      const inStep = rig ? speed > .35 : (soldierMarching || soldierCrawling) && travel > .15 * dt;
      // Small corrections belong to the shoulders. Pivot the feet only
      // when the new sector is beyond a comfortable upper-body turn.
      const shot = m.aimHold > 0 && Number.isFinite(m.shotYaw) ? m.shotYaw : bearing;
      const braced = rig && shot != null && !rec.inBuilding && !rec.piece && !soldierPinned(u, m);
      let yaw = inStep && travel > .001 ? Math.atan2(vx, vz) : m.facing;
      if (braced && !inStep) {
        const offset = lerpAngle(m.yaw, shot, 1) - m.yaw;
        // Tripods turn with the slot, without a shoulder joint.
        yaw = rig.launcher ? shot : m.yaw + offset - clamp(offset, -.52, .52);
      }
      const scanning = !m.helping && rec.scanning && (!rig || !m.hasCoverYaw) && m.gait < .01;
      const watch = rig ? 0 : watchSector(slot,m,i,this._elapsed || 0,scanning);
      const desired = yaw + watch;
      const turn = lerpAngle(m.yaw, desired, 1 - Math.exp(-18 * dt)) - m.yaw;
      m.yaw += clamp(turn, -9 * dt, 9 * dt);
      m.gait += ((inStep ? 1 : 0) - m.gait) * (1 - Math.exp(-22 * dt));
      slot.rotation.y = m.yaw;
      if (m.stepDown) m.stepDown=Math.max(0,m.stepDown-2.8*dt);
      m.wy = rec.inBuilding ? root.y : this._surfaceY(wx, wz)+(m.stepUp||m.stepDown||0);
      slot.position.set(m.x, m.wy - root.y, m.z);
      if (rig) {
        const atStation = m.station != null && !inStep;
        if (m.station != null) {
          m.watchTime += dt;
          m.afterBurst = Math.max(0,(m.afterBurst || 0)-dt);
        }
        m.firePulse = Math.max(0, (m.firePulse || 0) - dt);
        const stance = (m.stepUp>.22 || m.stepDown>.22) ? 'duck' : soldierStance(rec, m, speed);
        const pinned = soldierPinned(rec.unitData, m);
        // A reveal timer can last five seconds. Only the marked shooter
        // recoils. Other members keep their weapons trained on the target.
        const firing = m.firePulse > 0;
        const covering = !rec.piece && u.firingRevealTicks > 0 && speed < .25 && stance === 'crouch';
        // The rig smooths this relative target across spine, chest and head.
        let aimYaw = scanning && !inStep
          ? .38 * Math.sin((this._elapsed || 0) * .62 + m.seed + i * 2.4)
          : clamp(lerpAngle(m.yaw, m.facing, 1) - m.yaw, -.78, .78);
        if (braced) aimYaw = lerpAngle(m.yaw, shot, 1) - m.yaw;
        let weaponCheck = 0, lean = 0;
        if (atStation && !pinned) {
          const phase = m.watchTime*(.84+.39*m.watchPhase) + m.watchPhase*2*Math.PI;
          if (m.afterBurst > .72 && Number.isFinite(m.shotYaw)) {
            aimYaw = clamp(lerpAngle(m.yaw,m.shotYaw,1)-m.yaw,-.45,.45);
          } else {
            aimYaw += (stance==='idle' ? .23 : .103)*Math.sin(phase);
            lean = (i%2 ? -.06 : .06) + .048*Math.sin(phase*.68);
          }
          // After repeated bursts, briefly lower the muzzle and bring the
          // support hand to the magazine. An incoming shot interrupts it.
          if (m.checkWeapon && m.afterBurst>0 && m.afterBurst<.72)
            weaponCheck = Math.sin(Math.PI*m.afterBurst/.72);
        }
        const aiding=m.helping && !inStep && !pinned && !firing && !braced;
        rigParams.aiding=aiding;
        rigParams.receivingAid=u.aid?.patient===i && !rec.inBuilding && !rec.piece && !inStep;
        rigParams.coverLean=camHeight<115 && !rec.inBuilding && !rec.piece && (m.inMicroCover || m.coverLean)
          ? settleCover(m,dt,m.inMicroCover && !pinned && !aiding && u.speed<.25,speed) : 0;
        rigParams.stance = aiding ? 'crouch_idle' : covering ? 'crouch_aim' : stance;
        rigParams.speed = speed;
        rigParams.firing = firing;
        rigParams.braced = braced;
        rigParams.pinned = pinned;
        rigParams.alive = true;
        rigParams.aimYaw = aimYaw;
        rigParams.dt = dt;
        rigParams.travel = travel;
        rigParams.stepOffset = (i*.381966+m.seed)%1;
        rigParams.reloadProgress = reloadProgress;
        rigParams.pieceKick = u.weaponRecoil;
        rigParams.inBuilding = rec.inBuilding;
        rigParams.watchPhase = atStation ? m.watchPhase : null;
        rigParams.lean = lean;
        rigParams.weaponCheck = weaponCheck;
        rigParams.camHeight = camHeight;
        rigParams.lodStagger = rec._lodStagger;
        updateSoldierRig(rig, rigParams);
        continue;
      }
      // Advance with visible travel, including the interpolated frames between
      // ticks and each soldier's own movement as the line narrows into files.
      const soldierSprint = m.animStance === 'sprint' || sprint || boundingMove;
      m.phase = (m.phase + travel * (soldierCrawling ? 8.6 : soldierSprint ? 4.9 : 6.05)) % 8;
      if (!scanning) {
        setStride(slot, m.phase, m.gait);
        if (slot.isMesh && slot.children[0] && !marching) {
          const cycle = m.phase * Math.PI / 4;
          const reach = crawling ? m.gait : 0;
          slot.children[0].position.set(.036*Math.sin(cycle)*reach,.023*Math.sin(cycle)**2*reach,0);
          slot.children[0].rotation.x=0;
        }
      }
      if (slot.isMesh && slot.children.length && marching) {
        // Match the torso displacement baked into the eight walking poses.
        slot.children[0].position.set(0, m.gait * (-.055 + .04 * Math.abs(Math.sin(m.phase * Math.PI / 4))), m.gait * .055);
      }
    }
    // The simulation anchor can be metres away once soldiers find cover.
    // Keep the squad marker on its surviving members.
    if (count) {
      const x = sumX / count, z = sumZ / count;
      const y = !inFrustum || rec.inBuilding ? root.y : this._surfaceY(root.x + x, root.z + z);
      rec.displayCenter.set(root.x + x, y, root.z + z);
    } else if (!inFrustum) rec.displayCenter.copy(root);
  }

  // ============================================================================
  // PERSISTENT TACTICAL SMOKE SCREENS (state.smokes) & GUIDED ATGM PROJECTILES
  // ============================================================================

  _syncTacticalSmokes(state) {
    if (this._combatVfx) {
      this._combatVfx.syncTacticalSmokes(state);
      return;
    }
    const smokes = state.smokes || [];
    const activeIds = new Set();

    for (let i = 0; i < smokes.length; i++) {
      const sm = smokes[i];
      const id = sm.id || `smoke_${i}_${Math.round(sm.x)}_${Math.round(sm.z)}`;
      activeIds.add(id);

      let rec = this._smokeRecords.get(id);
      if (!rec) {
        const group = new THREE.Group();
        const baseY = getSurfaceY(sm.x, sm.z);
        group.position.set(sm.x, baseY, sm.z);
        this.smokeScreenGroup.add(group);

        const rad = sm.radius || 18;
        const puffs = [];
        const puffCount = 14;
        for (let p = 0; p < puffCount; p++) {
          const ang = p * 2.39996;
          const dist = p === 0 ? 0 : Math.sqrt(p / puffCount) * rad * 0.78;
          const size = rad * (0.72 + (p % 3) * 0.18);
          const mat = new THREE.ShaderMaterial({
            vertexShader: this.billboardVert,
            fragmentShader: this.tacticalSmokeFrag,
            uniforms: {
              uTime: { value: p * 1.1 },
              uSeed: { value: p * 9.7 + (sm.x % 17) },
              uSize: { value: size },
              uRot: { value: p * 0.8 },
              uOpacity: { value: 0.78 }
            },
            transparent: true,
            depthWrite: false
          });
          const mesh = new THREE.Mesh(this._vfxGeos.plane, mat);
          mesh.position.set(Math.cos(ang) * dist, size * 0.34 + (p % 4) * 0.85, Math.sin(ang) * dist);
          mesh.scale.setScalar(size);
          mesh.renderOrder = 5;
          group.add(mesh);
          puffs.push({ mesh, mat, baseSize: size, phase: p * 0.9 });
        }
        rec = { id, group, puffs, radius: rad };
        this._smokeRecords.set(id, rec);
      }

      // Smooth fade when smoke cloud is forming & expiring (supports both seconds and 30Hz tick ttl/maxTtl!)
      const isTicks = typeof sm.maxTtl === 'number' && sm.maxTtl > 45;
      const remSec = (sm.remaining ?? sm.ttl ?? 10) / (isTicks ? 30 : 1);
      const durSec = (sm.duration ?? sm.maxTtl ?? 20) / (isTicks ? 30 : 1);
      const lifeAlpha = clamp(Math.min(1, remSec / 3.0) * Math.min(1, (durSec - remSec + 0.5) / 1.2), 0.12, 0.86);
      for (const pf of rec.puffs) {
        pf.mat.uniforms.uOpacity.value = lifeAlpha;
      }
    }

    for (const [id, rec] of this._smokeRecords.entries()) {
      if (!activeIds.has(id)) {
        this.smokeScreenGroup.remove(rec.group);
        for (const pf of rec.puffs) pf.mat.dispose();
        this._smokeRecords.delete(id);
      }
    }
  }

  _syncLiveProjectiles(state) {
    const projs = state.projectiles || [];
    const activeIds = new Set();

    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      const kind = String(pr.kind || pr.type || '').toLowerCase();
      const grenade = kind === 'grenade';
      const shell = kind === 'mortar' || kind === 'gun' || grenade;
      if (!shell && !kind.includes('atgm') && !kind.includes('missile')) continue;
      const source = this._unitRecords.get(pr.attackerId);
      // A full arc or trail would trace the shot back to a hidden weapon.
      // A crew warning is rendered separately, anchored only to the victim.
      if (!source?.root.visible || (pr.faction && pr.faction!==this.playerFaction &&
          this.playerFaction && !visibleEnemy(this.playerFaction,source.unitData))) continue;
      const id = pr.id || `proj_${i}`;
      activeIds.add(id);

      let rec = this._projectileRecords.get(id);
      if (!rec) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          this._vfxGeos.missile,
          new THREE.MeshStandardMaterial({ color: 0x3b4334, roughness: 0.5, metalness: 0.4 })
        );
        body.rotation.x = Math.PI / 2;
        const flareMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(3.1, 1.4, 0.35),
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false
        });
        const flare = new THREE.Mesh(this._vfxGeos.ember, flareMat);
        flare.position.z = -1.15;
        flare.scale.set(1.65,1.65,6.2);
        g.add(body, flare);
        this.vfxGroup.add(g);
        rec = { group: g, bodyMat: body.material, flareMat, lastPos: new THREE.Vector3(pr.x, pr.y || 2, pr.z) };
        if (shell) {
          const direct = kind === 'gun';
          body.scale.set(1.16,direct ? 1.42 : .67,1.16);
          flare.scale.set(direct ? 1.38 : .94,direct ? 1.38 : .94,direct ? 15 : 3.2);
          flare.position.z = direct ? -1.51 : -.42;
          if (grenade) {
            body.scale.set(1.5,.24,1.5);
            flare.position.z = -.12;
            flare.scale.set(.85,.85,1.3);
          }
          if (pr.smoke) flareMat.color.setRGB(1.35,1.93,2.37);
          let tip = source.piece ? muzzleWorld(source.piece) : null;
          if (grenade && source.useSkeletalRig) {
            const index = firingSoldierIndex(source,pr,pr.aimX,pr.aimZ);
            tip = source.soldierRigs[index]?.bones.handR?.getWorldPosition(new THREE.Vector3());
          }
          rec.origin = tip ? tip.sub(new THREE.Vector3(pr.startX,pr.startY,pr.startZ)) : new THREE.Vector3();
        } else if (source?.root.visible && source.modelKey === 'atgm') {
          // Do not restart a missile already in flight when entering a replay.
          const tip = launcherMuzzle(source);
          if (tip && rec.lastPos.distanceToSquared(tip) < 81) {
            rec.origin = tip.clone().sub(rec.lastPos);
            rec.launchTtl = pr.ttl;
            rec.lastPos.copy(tip);
          }
        }
        this._projectileRecords.set(id, rec);
      }

      const py = pr.y ?? getSurfaceY(pr.x, pr.z) + 1.8;
      rec.group.position.set(pr.x, py, pr.z);
      if (Number.isFinite(pr.vx) && Number.isFinite(pr.vz)) {
        rec.group.lookAt(pr.x + pr.vx, py + (pr.vy || 0), pr.z + pr.vz);
      } else if (Number.isFinite(pr.targetX) && Number.isFinite(pr.targetZ)) {
        rec.group.lookAt(pr.targetX, py, pr.targetZ);
      }

      if (shell) {
        // Blend the authored muzzle to the simulated arc over its first
        // fraction of flight. The simulated endpoint remains exact.
        const progress = 1 - pr.ttl/pr.durationTicks;
        rec.group.position.addScaledVector(rec.origin,Math.max(0,1-progress*5));
        continue;
      }
      if (rec.origin) rec.group.position.addScaledVector(rec.origin,Math.max(0,1-(rec.launchTtl-pr.ttl)/5));
      // Sample exhaust by distance, not frame rate. Never bridge a replay
      // seek or a long visibility gap with an invented strip of smoke.
      const travel = rec.lastPos.distanceTo(rec.group.position);
      if (travel >= 1.35) {
        const count = travel > 18 ? 1 : Math.min(5, Math.floor(travel/1.35));
        const point = rec.exhaust ??= new THREE.Vector3();
        for (let j=1; j<=count; j++) {
          point.lerpVectors(rec.lastPos,rec.group.position,j/count);
          this._spawnContrailPuff(point,1.7);
        }
        rec.lastPos.copy(rec.group.position);
      }
    }

    for (const [id, rec] of this._projectileRecords.entries()) {
      if (!activeIds.has(id)) {
        this.vfxGroup.remove(rec.group);
        rec.bodyMat.dispose();
        rec.flareMat.dispose();
        this._projectileRecords.delete(id);
      }
    }
  }

  // ============================================================================
  // RIGHT-CLICK-DRAG COVER SNAP DOTS + 60° ARMOR/FIRE-ARC CONE + TARGETING RING
  // ============================================================================

  _buildTacticalPreviewGizmos() {
    // 1. Translucent 60° Directional Fire-Arc / Frontal-Armor Cone
    const coneRadius = 22;
    const coneArc = THREE.MathUtils.degToRad(60);
    const coneGeo = new THREE.CircleGeometry(coneRadius, 28, Math.PI * 0.5 - coneArc * 0.5, coneArc);
    // The fan starts at +Y. Yaw zero faces +Z, matching the outline and the sim.
    coneGeo.rotateX(Math.PI / 2);
    this._fireConeMat = new THREE.MeshBasicMaterial({
      color: 0x3ef08a,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this._fireConeMesh = new THREE.Mesh(coneGeo, this._fireConeMat);
    this._fireConeMesh.visible = false;
    this._fireConeMesh.renderOrder = 3;
    this.previewGroup.add(this._fireConeMesh);

    // Crisp arc border lines for frontal armor cone
    const borderPts = [new THREE.Vector3(0, 0, 0)];
    for (let s = 0; s <= 20; s++) {
      const a = -coneArc * 0.5 + (s / 20) * coneArc;
      borderPts.push(new THREE.Vector3(Math.sin(a) * coneRadius, 0, Math.cos(a) * coneRadius));
    }
    borderPts.push(new THREE.Vector3(0, 0, 0));
    this._fireConeBorder = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      new THREE.LineBasicMaterial({ color: 0x62ffaa, transparent: true, opacity: 0.82 })
    );
    this._fireConeBorder.visible = false;
    this.previewGroup.add(this._fireConeBorder);

    // 2. Pool of 12 Glowing 3D Tactical Cover Snap Dots (Green = High Cover, Amber = Medium, Red-Amber = Open)
    this._coverDotPool = [];
    const dotGeo = new THREE.CircleGeometry(0.75, 20);
    dotGeo.rotateX(-Math.PI / 2);
    const haloGeo = new THREE.RingGeometry(0.85, 1.18, 20);
    haloGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x32f082,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const disc = new THREE.Mesh(dotGeo, mat);
      const halo = new THREE.Mesh(haloGeo, mat);
      g.add(disc, halo);
      g.visible = false;
      g.renderOrder = 4;
      this.previewGroup.add(g);
      this._coverDotPool.push({ group: g, mat });
    }

    // 3. Targeting Cursor Blast / Smoke / Assault Radius Reticle
    this._targetRingGroup = new THREE.Group();
    this._targetRingGroup.visible = false;
    this._targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6438,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const trOuter = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 48), this._targetRingMat);
    trOuter.rotation.x = -Math.PI / 2;
    const trInner = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), this._targetRingMat);
    trInner.rotation.x = -Math.PI / 2;
    this._targetRingFillMat = new THREE.MeshBasicMaterial({
      color: 0xff6438,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const trFill = new THREE.Mesh(new THREE.CircleGeometry(0.94, 48), this._targetRingFillMat);
    trFill.rotation.x = -Math.PI / 2;
    this._targetRingGroup.add(trOuter, trInner, trFill);
    this.previewGroup.add(this._targetRingGroup);
  }

  _computeCoverSpots(x, z, facingYaw, count = 6) {
    if (this._coverSpotProvider) {
      const provided = this._coverSpotProvider(x, z, facingYaw, count);
      if (Array.isArray(provided) && provided.length > 0) return provided;
    }

    // Built-in fallback cover spot generator snapping toward sandbags, barriers, buildings & forests
    const spots = [];
    const perpX = Math.cos(facingYaw);
    const perpZ = -Math.sin(facingYaw);
    const props = this._latestState?.props || MapData.INITIAL_PROPS || [];
    const forests = this._latestState?.forests || MapData.INITIAL_FORESTS || [];

    for (let i = 0; i < count; i++) {
      const lat = (i - (count - 1) * 0.5) * 2.4;
      let sx = x + perpX * lat;
      let sz = z + perpZ * lat;
      let coverQuality = 'open';

      for (const p of props) {
        const d = Math.hypot(sx - p.x, sz - p.z);
        if (d < 5.5) {
          sx = p.x - Math.sin(facingYaw) * 1.6 + perpX * clamp(lat, -1.6, 1.6);
          sz = p.z - Math.cos(facingYaw) * 1.6 + perpZ * clamp(lat, -1.6, 1.6);
          coverQuality = 'high';
          break;
        }
      }
      if (coverQuality === 'open') {
        for (const f of forests) {
          if (Math.hypot(sx - f.x, sz - f.z) <= f.radius) {
            coverQuality = 'medium';
            break;
          }
        }
      }
      spots.push({ x: sx, z: sz, coverQuality });
    }
    return spots;
  }

  _updateRightDragGizmos() {
    const rd = this._rightDrag;
    // During setup the terrain-clipped HUD fan replaces the flat battle cone.
    if (!rd || rd.blocked || this._latestState?.phase === 'deploy') {
      this._fireConeMesh.visible = false;
      this._fireConeBorder.visible = false;
      for (const d of this._coverDotPool) d.group.visible = false;
      return;
    }

    const x=rd.destination?.x ?? rd.anchorX, z=rd.destination?.z ?? rd.anchorZ;
    const y = this._surfaceY(x,z) + 0.22;
    this._fireConeMat.color.setHex(rd.warning ? 0xf5b82e : 0x3ef08a);
    this._fireConeBorder.material.color.setHex(rd.warning ? 0xffcd71 : 0x62ffaa);
    this._fireConeMesh.position.set(x,y,z);
    this._fireConeMesh.rotation.y = rd.facingYaw;
    this._fireConeMesh.visible = true;

    this._fireConeBorder.position.set(x,y+.03,z);
    this._fireConeBorder.rotation.y = rd.facingYaw;
    this._fireConeBorder.visible = true;

    const spots = rd.coverSpots || [];
    for (let i = 0; i < this._coverDotPool.length; i++) {
      const dot = this._coverDotPool[i];
      if (i < spots.length) {
        const sp = spots[i];
        const sy = this._surfaceY(sp.x, sp.z) + 0.18;
        dot.group.position.set(sp.x, sy, sp.z);
        const q = sp.coverQuality || sp.quality || 'open';
        dot.mat.color.setHex(q === 'high' ? 0x2ef084 : q === 'medium' ? 0xf5b82e : 0xe06d44);
        dot.group.visible = true;
      } else {
        dot.group.visible = false;
      }
    }
  }

  _updateTargetingGizmo() {
    const mode = this.targetingMode;
    // Strike and fire footprints are projected on the terrain in both renderers.
    if (!mode || !this._pointer || this._panDrag || mode === 'FIRE' || mode === 'SMOKE_FIRE' || mode === 'SEEK_COVER' || mode.startsWith('MORTAR_') || mode.startsWith('OFFMAP_')) {
      this._targetRingGroup.visible = false;
      return;
    }
    const rad = mode === 'SMOKE' ? 18 : mode === 'ASSAULT' ? 6 : 4;
    const col = mode === 'SMOKE' ? 0xd8e4f0 : mode === 'FAST_MOVE' ? 0x8aeaca : 0xffa834;
    const target = this._unitRecords.get(this._hoverWorld.hoverUnitId);
    const snap = (mode === 'ATTACK_MOVE' || mode === 'ASSAULT') &&
      target?.root.visible && !target.isDead && visibleEnemy(this.playerFaction,target.unitData);
    let point = snap ? target.unitData : this._hoverWorld;
    if (!snap && ['FAST_MOVE','SNEAK','ATTACK_MOVE','ASSAULT'].includes(mode)) {
      const own = [...this.selectedUnitIds].map(id=>this._unitRecords.get(id))
        .filter(rec=>rec?.root.visible && !rec.isDead && rec.faction===this.playerFaction)
        .map(rec=>rec.unitData);
      const move=movementPreview(this._latestState,own,mode,point,this.plannedOrders,this._shiftHeld);
      if (!move?.destination) {
        this._targetRingGroup.visible=false;
        return;
      }
      point=move.destination;
    }
    const { x, z } = point;
    this._targetRingMat.color.setHex(col);
    this._targetRingFillMat.color.setHex(col);
    this._targetRingGroup.position.set(x, this._surfaceY(x,z) + 0.22, z);
    this._targetRingGroup.scale.set(rad, 1, rad);
    this._targetRingGroup.visible = true;
  }

  // ============================================================================
  // AAA VOLUMETRIC FBM HDR BLOOM COMBAT VFX SHADERS & consumeEvents()
  // ============================================================================

  _initVfxShaders() {
    this._vfxGeos = {
      plane: new THREE.PlaneGeometry(1, 1),
      ember: new THREE.OctahedronGeometry(0.14, 0),
      spark: new THREE.BoxGeometry(0.08, 0.08, 0.75),
      debris: new THREE.DodecahedronGeometry(0.24, 0),
      tracer: new THREE.BoxGeometry(0.11, 0.11, 3.2),
      cannonTracer: new THREE.BoxGeometry(0.22, 0.22, 6.4),
      missile: new THREE.CylinderGeometry(0.11, 0.14, 1.35, 8),
      crater: new THREE.CircleGeometry(1.0, 24)
    };

    // View-space camera-facing billboard vertex shader (works identically in Perspective & CC2 Orthographic!)
    this.billboardVert = `
      varying vec2 vUv;
      uniform float uSize;
      uniform float uRot;
      void main() {
        vUv = uv;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float c = cos(uRot);
        float s = sin(uRot);
        vec2 rotPos = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
        mvCenter.xy += rotPos * uSize;
        gl_Position = projectionMatrix * mvCenter;
      }
    `;

    // Volumetric FBM Ray-Lit Fireball Plume Shader (HDR > 3.0 core triggers UnrealBloomPass; ZERO hard edges)
    this.firePlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uTime;
      uniform float uSeed;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 flow = vec2(uSeed * 1.7, -uTime * 1.35 + uSeed * 0.9);
        float n1 = fbm(p * 2.35 + flow);
        float n2 = fbm(p * 4.70 - flow * 1.3 + vec2(n1 * 1.4, -n1 * 1.2));
        float turb = n1 * 0.62 + n2 * 0.38;

        float warpedR = r + (0.48 - turb) * 0.38;
        float density = 1.0 - smoothstep(0.30, 0.98, warpedR);
        if (density <= 0.004) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.65, p.y + (n2 - 0.5) * 0.65, z));
        float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);

        float coreFalloff = 1.0 - smoothstep(0.04, 0.92, r);
        float heat = clamp((1.25 - uAge * 1.38) * (0.50 + coreFalloff * 0.58) + (turb - 0.38) * 0.80, 0.0, 1.30);

        vec3 sootDark = vec3(0.036, 0.034, 0.036) * (0.55 + sunLit * 0.72);
        vec3 deepCrimson = vec3(0.82, 0.12, 0.02);
        vec3 blazingOrange = vec3(1.95, 0.58, 0.07);
        vec3 hotGold = vec3(2.65, 1.45, 0.30);
        vec3 whiteCore = vec3(3.35, 2.65, 1.55);

        vec3 col = mix(sootDark, deepCrimson, smoothstep(0.16, 0.38, heat));
        col = mix(col, blazingOrange, smoothstep(0.36, 0.64, heat));
        col = mix(col, hotGold, smoothstep(0.64, 0.90, heat));
        col = mix(col, whiteCore, smoothstep(0.90, 1.18, heat));

        float fadeIn = smoothstep(0.0, 0.05, uAge);
        float fadeOut = 1.0 - smoothstep(0.24, 1.0, uAge);
        gl_FragColor = vec4(col, clamp(density * fadeIn * fadeOut * 0.95, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    // Volumetric FBM Dark Soot Smoke Column Shader with HDR orange base ember scattering
    this.smokePlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uTime;
      uniform float uSeed;
      uniform float uEmber;
      uniform float uDensity;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 drift = vec2(uSeed * 2.1 + uTime * 0.14, -uTime * 0.52 + uSeed);
        float n1 = fbm(p * 2.15 + drift);
        float n2 = fbm(p * 4.30 - drift * 0.85 + vec2(n1 * 1.15, n1 * 0.75));
        float cloud = n1 * 0.65 + n2 * 0.35;

        float edgeMask = 1.0 - smoothstep(0.24, 0.96, r + (0.50 - cloud) * 0.42);
        if (edgeMask <= 0.004) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.85, p.y + (n2 - 0.5) * 0.85, z));
        float sunLit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);

        float coolMix = smoothstep(0.12, 0.85, uAge);
        vec3 darkSoot = vec3(0.042, 0.042, 0.048);
        vec3 midAsh = vec3(0.18, 0.175, 0.175);
        vec3 litPlume = vec3(0.32, 0.31, 0.30);
        vec3 smokeCol = mix(darkSoot, mix(midAsh, litPlume, coolMix * 0.55), sunLit * 0.76 + (cloud - 0.35) * 0.35);

        float underLit = clamp(-p.y * 0.55 + 0.45, 0.0, 1.0);
        float thinScat = pow(max(0.0001, 1.0 - edgeMask * 0.52), 1.45) * (0.45 + cloud * 0.65);
        float emberFactor = clamp(uEmber * underLit * thinScat * 1.2, 0.0, 1.1);
        vec3 emberGlow = mix(vec3(1.05, 0.20, 0.02), vec3(2.10, 0.65, 0.09), clamp(emberFactor, 0.0, 1.0));
        vec3 finalCol = smokeCol + emberGlow * emberFactor;

        float fadeIn = smoothstep(0.0, 0.10, uAge);
        float fadeOut = 1.0 - smoothstep(0.52, 1.0, uAge);
        gl_FragColor = vec4(finalCol, clamp(edgeMask * fadeIn * fadeOut * uDensity, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    // Volumetric White-Grey Tactical Smoke Screen Cloud Shader (obscuring bridge sightlines)
    this.tacticalSmokeFrag = `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uSeed;
      uniform float uOpacity;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        vec2 flow = vec2(uTime * 0.11 + uSeed, -uTime * 0.18 + uSeed * 0.6);
        float n1 = fbm(p * 2.2 + flow);
        float n2 = fbm(p * 4.4 - flow * 0.7 + vec2(n1));
        float cloud = n1 * 0.65 + n2 * 0.35;

        float mask = 1.0 - smoothstep(0.22, 0.96, r + (0.50 - cloud) * 0.44);
        if (mask <= 0.005) discard;

        float z = sqrt(max(0.001, 1.0 - min(0.99, r * r)));
        vec3 N = normalize(vec3(p.x + (n1 - 0.5) * 0.7, p.y + (n2 - 0.5) * 0.7, z));
        float lit = clamp(dot(N, normalize(vec3(0.46, 0.75, 0.47))) * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(vec3(0.08, 0.095, 0.11), vec3(0.50, 0.51, 0.48), lit * 0.78 + cloud * 0.22);
        gl_FragColor = vec4(col, clamp(mask * uOpacity, 0.0, 0.92));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    // Volumetric Dust / Concrete Rubble Plume Shader
    this.dustPlumeFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      uniform vec3 uColor;
      uniform float uOpacity;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float n = fbm(p * 2.5 + vec2(uSeed * 1.9, uAge * 0.7));
        float mask = 1.0 - smoothstep(0.18, 0.95, r + (0.48 - n) * 0.44);
        if (mask <= 0.004) discard;
        float lit = clamp((p.y * 0.35 + 0.65) * (0.75 + n * 0.45), 0.35, 1.2);
        float fadeIn = smoothstep(0.0, 0.07, uAge);
        float fadeOut = 1.0 - smoothstep(0.24, 1.0, uAge);
        gl_FragColor = vec4(uColor * lit, clamp(mask * fadeIn * fadeOut * uOpacity, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    // Blinding HDR Flash & Muzzle Starburst Shader (RGB > 3.4 triggers crisp UnrealBloomPass halo)
    this.starburstFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x + 0.0001);
        float spikes = pow(max(0.0001, abs(cos(ang * 3.0 + uSeed))), 3.5) * 0.55
                     + pow(max(0.0001, abs(sin(ang * 5.0 - uSeed * 1.4))), 5.0) * 0.45;
        float core = 1.0 - smoothstep(0.0, 0.48, r);
        float rays = (1.0 - smoothstep(0.14, 0.96, r)) * spikes;
        float intensity = (core * 1.2 + rays * 0.88) * (1.0 - uAge);
        vec3 col = mix(vec3(2.25, 1.05, 0.22), vec3(3.60, 2.95, 1.85), clamp(core, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    // Ground Shockwave & Debris Dust Wave Ring Shaders
    this.shockVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    this.shockFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        float ang = atan(p.y, p.x + 0.0001);
        float ripple = (fbm(vec2(cos(ang) * 3.0 + uSeed, sin(ang) * 3.0)) - 0.5) * 0.07;
        float r = d + ripple;
        float outerFade = 1.0 - smoothstep(0.86, 1.0, r);
        float innerRing = smoothstep(0.66, 0.86, r) * outerFade;
        float hotEdge = smoothstep(0.80, 0.90, r) * outerFade;
        float lifeFade = 1.0 - smoothstep(0.05, 1.0, uAge);
        vec3 col = mix(vec3(1.35, 0.88, 0.44), vec3(0.76, 0.68, 0.58), uAge);
        col = mix(col, vec3(2.15, 1.65, 1.05), hotEdge * (1.0 - uAge));
        gl_FragColor = vec4(col, innerRing * lifeFade * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
    this.dustRingFrag = `
      varying vec2 vUv;
      uniform float uAge;
      uniform float uSeed;
      ${FBM_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        float ang = atan(p.y, p.x + 0.0001);
        float radialNoise = fbm(vec2(cos(ang) * 4.5 + uSeed, sin(ang) * 4.5 - uAge * 1.4));
        float streaks = sin(ang * 22.0 + uSeed + radialNoise * 3.0) * 0.5 + 0.5;
        float turb = radialNoise * 0.65 + streaks * 0.35;
        float outerBound = 0.97 - turb * 0.11;
        float innerBound = 0.30 + uAge * 0.28 - turb * 0.09;
        float band = smoothstep(innerBound, innerBound + 0.24, d) * (1.0 - smoothstep(outerBound - 0.18, outerBound, d));
        float fadeIn = smoothstep(0.0, 0.08, uAge);
        float fadeOut = 1.0 - smoothstep(0.28, 1.0, uAge);
        vec3 col = mix(vec3(0.22, 0.19, 0.17), vec3(0.58, 0.50, 0.40), smoothstep(0.42, 0.88, d) * 0.72 + turb * 0.28);
        col += vec3(2.05, 0.80, 0.18) * (1.0 - smoothstep(0.0, 0.30, uAge)) * (1.0 - smoothstep(0.32, 0.70, d)) * 0.52;
        gl_FragColor = vec4(col, clamp(band * (0.48 + turb * 0.52) * fadeIn * fadeOut * 0.84, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
  }

  _enforceVfxBudget(maxItems = 860) {
    while (this.vfxItems.length > maxItems) {
      const old = this.vfxItems.shift();
      this._disposeVfxItem(old);
    }
  }

  _disposeVfxItem(item) {
    if (!item) return;
    if (item.mesh) {
      this.vfxGroup.remove(item.mesh);
      if (!item.sharedGeo) item.mesh.geometry?.dispose();
    }
    if (item.mat && !item.sharedMat) item.mat.dispose();
  }

  _triggerBlastLight(worldPos, peakIntensity = 210, duration = 2.15) {
    // Pick inactive or faintest pooled blast light
    let chosen = this._blastLights[0];
    for (const slot of this._blastLights) {
      if (!slot.active) {
        chosen = slot;
        break;
      }
      if (slot.light.intensity < chosen.light.intensity) chosen = slot;
    }
    const cappedPeak = clamp(peakIntensity * 0.55, 18, 135);
    chosen.active = true;
    chosen.age = 0;
    chosen.duration = duration;
    chosen.peak = cappedPeak;
    chosen.basePos.copy(worldPos);
    chosen.light.position.set(worldPos.x, worldPos.y + 3.0, worldPos.z);
    chosen.light.intensity = cappedPeak;
    chosen.light.color.setHex(0xffb464);

    // Distance-attenuated concussive camera shake
    const camDist = Math.hypot(worldPos.x - this.camTarget.x, worldPos.z - this.camTarget.z);
    const atten = clamp(1 - camDist / 340, 0.12, 1.0);
    this.shakeIntensity = Math.min(1.65, Math.max(this.shakeIntensity, (peakIntensity / 190) * 0.78 * atten));
  }

  // Spawns full AAA detonation: blinding HDR flash, pulsing wall-bounce PointLight, volumetric FBM fireball,
  // ground shockwave & dust ring, tall ember-lit soot column, 64+ gravity-ricocheting HDR sparks. Craters come from the simulation.
  spawnExplosion(x, z, scale = 1.0, opts = {}) {
    const baseY = Number.isFinite(opts.y) ? opts.y : getSurfaceY(x, z);
    const sc = clamp(scale, 0.55, 2.2);
    this._atmosphere?.recordImpact(x, z, sc, {
      y: baseY, isEra: Boolean(opts.isEra), isBuildingCollapse: Boolean(opts.isBuildingCollapse),
      width: opts.width, depth: opts.depth, concrete:opts.concrete, shell:opts.shell
    });
    const pos = new THREE.Vector3(x, baseY + 0.5 * sc, z);
    const seed = Math.random() * 100.0;

    this._triggerBlastLight(new THREE.Vector3(x, baseY, z), 215 * sc, 2.1 * Math.sqrt(sc));

    if (this._combatVfx) {
      this._combatVfx.spawnExplosion(x, z, sc, { ...opts, y: baseY });
      return;
    }

    this._enforceVfxBudget(720);

    // 1. Blinding HDR Starburst Flash (RGB > 3.4 blooms dramatically!)
    const flashMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.starburstFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: seed },
        uSize: { value: 4.8 * sc },
        uRot: { value: Math.random() * Math.PI * 2 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flash = new THREE.Mesh(this._vfxGeos.plane, flashMat);
    flash.position.set(x, baseY + 1.4 * sc, z);
    flash.renderOrder = 8;
    this.vfxGroup.add(flash);
    this.vfxItems.push({ kind: 'flash', mesh: flash, mat: flashMat, sharedGeo: true, sc, age: 0, maxAge: 0.17 });

    // 2. Multi-Lobe Volumetric FBM Fireball Plumes (zero polygon edges)
    const lobes = opts.isEra ? 3 : 5;
    for (let l = 0; l < lobes; l++) {
      const fireMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.firePlumeFrag,
        uniforms: {
          uTime: { value: l * 0.85 },
          uAge: { value: 0 },
          uSeed: { value: seed + l * 13.7 },
          uSize: { value: 3.6 * sc },
          uRot: { value: Math.random() * Math.PI * 2 }
        },
        transparent: true,
        depthWrite: false
      });
      const fb = new THREE.Mesh(this._vfxGeos.plane, fireMat);
      const offR = l === 0 ? 0 : (0.7 + Math.random() * 1.4) * sc;
      const offA = l * 2.39996 + seed;
      fb.position.set(x + Math.cos(offA) * offR, pos.y + l * 0.45 * sc, z + Math.sin(offA) * offR);
      fb.renderOrder = 7;
      this.vfxGroup.add(fb);
      this.vfxItems.push({
        kind: 'fireball',
        mesh: fb,
        mat: fireMat,
        sharedGeo: true,
        baseScale: (l === 0 ? 4.2 : 2.9 + Math.random() * 1.1) * sc,
        growScale: (l === 0 ? 8.2 : 6.2 + Math.random() * 1.8) * sc,
        riseSpeed: (3.6 + l * 0.65) * sc,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.7),
        age: -l * 0.024,
        maxAge: (opts.isEra ? 0.72 : 1.22) + Math.random() * 0.3
      });
    }

    // 3. Expanding GLSL Ground Shockwave Ring + Debris Dust Wave Ring
    const shockMat = new THREE.ShaderMaterial({
      vertexShader: this.shockVert,
      fragmentShader: this.shockFrag,
      uniforms: { uAge: { value: 0 }, uSeed: { value: seed } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const shock = new THREE.Mesh(this._vfxGeos.plane, shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.set(x, baseY + 0.25, z);
    this.vfxGroup.add(shock);
    this.vfxItems.push({ kind: 'shock', mesh: shock, mat: shockMat, sharedGeo: true, sc, age: 0, maxAge: 0.52 });

    const dustRingMat = new THREE.ShaderMaterial({
      vertexShader: this.shockVert,
      fragmentShader: this.dustRingFrag,
      uniforms: { uAge: { value: 0 }, uSeed: { value: seed + 7.1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const dustRing = new THREE.Mesh(this._vfxGeos.plane, dustRingMat);
    dustRing.rotation.x = -Math.PI / 2;
    dustRing.position.set(x, baseY + 0.18, z);
    this.vfxGroup.add(dustRing);
    this.vfxItems.push({ kind: 'dustRing', mesh: dustRing, mat: dustRingMat, sharedGeo: true, sc, age: 0, maxAge: 1.25 });

    // 4. Tall Billowing Dark Soot Smoke Column + Glowing Swirling Base Embers
    const smokeCount = opts.isEra ? 10 : 26;
    for (let i = 0; i < smokeCount; i++) {
      const frac = i / Math.max(1, smokeCount - 1);
      const smokeMat = new THREE.ShaderMaterial({
        vertexShader: this.billboardVert,
        fragmentShader: this.smokePlumeFrag,
        uniforms: {
          uTime: { value: i * 0.55 },
          uAge: { value: 0 },
          uSeed: { value: seed + i * 7.13 },
          uSize: { value: 4.5 * sc },
          uRot: { value: Math.random() * Math.PI * 2 },
          uEmber: { value: i < 11 ? 1.05 : 0.42 },
          uDensity: { value: 0.78 + Math.random() * 0.15 }
        },
        transparent: true,
        depthWrite: false
      });
      const puff = new THREE.Mesh(this._vfxGeos.plane, smokeMat);
      const ang = i * 2.39996 + seed;
      const rad = (0.4 + Math.random() * 1.3) * sc;
      puff.position.set(x + Math.cos(ang) * rad, baseY + (0.8 + Math.random() * 1.2) * sc, z + Math.sin(ang) * rad);
      puff.renderOrder = 6;
      this.vfxGroup.add(puff);
      this.vfxItems.push({
        kind: 'smoke',
        mesh: puff,
        mat: smokeMat,
        sharedGeo: true,
        baseY,
        sc,
        initialEmber: i < 12 ? 1.1 - frac * 0.35 : 0.32,
        baseScale: (4.2 + Math.random() * 1.8) * sc,
        growScale: (8.8 + frac * 5.2) * sc,
        rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.25 + Math.random() * 0.4),
        vel: new THREE.Vector3(
          Math.cos(ang) * 0.7 * sc,
          (6.8 + (1 - frac * 0.32) * 4.5 + Math.random() * 1.8) * sc,
          Math.sin(ang) * 0.7 * sc
        ),
        age: -i * 0.045,
        maxAge: (opts.isEra ? 2.2 : 4.4) + Math.random() * 1.6
      });
    }

    const emberCount = opts.isEra ? 14 : 26;
    for (let i = 0; i < emberCount; i++) {
      const emberMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? new THREE.Color(2.6, 1.45, 0.38) : new THREE.Color(2.1, 0.62, 0.1),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ember = new THREE.Mesh(this._vfxGeos.ember, emberMat);
      const theta = Math.random() * Math.PI * 2;
      const radius = (0.6 + Math.random() * 2.1) * sc;
      ember.position.set(x + Math.cos(theta) * radius, baseY + 0.7 * sc, z + Math.sin(theta) * radius);
      ember.scale.setScalar((0.8 + Math.random() * 1.1) * sc);
      this.vfxGroup.add(ember);
      this.vfxItems.push({
        kind: 'ember',
        mesh: ember,
        mat: emberMat,
        sharedGeo: true,
        centerX: x,
        centerZ: z,
        baseY,
        theta,
        omega: (Math.random() > 0.5 ? 1 : -1) * (2.4 + Math.random() * 3.2),
        radius,
        riseSpeed: (3.6 + Math.random() * 4.4) * sc,
        flickerPhase: Math.random() * Math.PI * 2,
        age: -Math.random() * 0.35,
        maxAge: 2.0 + Math.random() * 1.4
      });
    }

    // 5. 64+ Gravity-Bouncing Incandescent HDR Sparks (bounce cleanly off terrain & bridge deck!)
    const sparkCount = opts.isEra ? 46 : 66;
    for (let i = 0; i < sparkCount; i++) {
      const sparkMat = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.35 ? new THREE.Color(2.5, 1.35, 0.32) : new THREE.Color(3.2, 2.55, 1.15),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const spark = new THREE.Mesh(this._vfxGeos.spark, sparkMat);
      spark.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const spd = (8.5 + Math.random() * 22.0) * sc;
      const vy = (8.0 + Math.random() * 18.5) * sc;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, vy, Math.sin(ang) * spd);
      spark.lookAt(this._tmpA.copy(pos).add(vel));
      this.vfxGroup.add(spark);
      this.vfxItems.push({
        kind: 'spark',
        mesh: spark,
        mat: sparkMat,
        sharedGeo: true,
        baseY,
        vel,
        age: 0,
        maxAge: 0.9 + Math.random() * 1.0
      });
    }

    // Extra structural masonry dust cloud when a building collapses into rubble!
    if (opts.isBuildingCollapse) {
      for (let d = 0; d < 24; d++) {
        const ang = (d / 24) * Math.PI * 2;
        const spd = 6 + Math.random() * 9;
        const dustMat = new THREE.ShaderMaterial({
          vertexShader: this.billboardVert,
          fragmentShader: this.dustPlumeFrag,
          uniforms: {
            uAge: { value: 0 },
            uSeed: { value: seed + d * 4.1 },
            uSize: { value: 7.5 },
            uRot: { value: Math.random() * Math.PI * 2 },
            uColor: { value: new THREE.Color(d % 2 === 0 ? 0x7c7264 : 0x5c554c) },
            uOpacity: { value: 0.82 }
          },
          transparent: true,
          depthWrite: false
        });
        const puff = new THREE.Mesh(this._vfxGeos.plane, dustMat);
        puff.position.set(x + Math.cos(ang) * 3.5, baseY + 1.5 + (d % 4) * 1.8, z + Math.sin(ang) * 3.5);
        puff.renderOrder = 6;
        this.vfxGroup.add(puff);
        this.vfxItems.push({
          kind: 'groundDust',
          mesh: puff,
          mat: dustMat,
          sharedGeo: true,
          vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.5, Math.sin(ang) * spd),
          baseScale: 6.5 + Math.random() * 3.5,
          rotSpeed: (Math.random() > 0.5 ? 1 : -1) * 0.45,
          age: 0,
          maxAge: 3.4 + Math.random() * 1.4
        });
      }
    }
  }

  _spawnMuzzleStarburst(x, y, z, size = 1.2, lightIntensity = 30, opts = {}) {
    if (this._combatVfx) {
      this._combatVfx.spawnMuzzleFlash(x, y, z, size, lightIntensity, opts);
      return;
    }
    this.muzzleLight.position.set(x, y, z);
    this.muzzleLight.intensity = Math.max(this.muzzleLight.intensity, lightIntensity);

    const mfMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.starburstFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: Math.random() * 60 },
        uSize: { value: size },
        uRot: { value: Math.random() * Math.PI * 2 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mf = new THREE.Mesh(this._vfxGeos.plane, mfMat);
    mf.position.set(x, y, z);
    mf.renderOrder = 8;
    this.vfxGroup.add(mf);
    this.vfxItems.push({
      kind: 'muzzleFlash',
      mesh: mf,
      mat: mfMat,
      sharedGeo: true,
      baseSize: size,
      age: 0,
      maxAge: size > 3 ? 0.11 : 0.065
    });
  }

  _resolveImpactSurface(toX, toZ, opts = {}) {
    if (opts.impactSurface) return opts.impactSurface;
    const st = this._latestState;
    if (opts.hit && st?.units?.length) {
      for (let i = 0; i < st.units.length; i++) {
        const u = st.units[i];
        if (!u || !u.isVehicle || u.alive === false) continue;
        if ((u.x - toX) ** 2 + (u.z - toZ) ** 2 <= 22.0 && this._isUnitVisibleToPlayer(u, st)) return 'armor';
      }
    }
    const posts = st?.fieldPosts;
    if (posts?.length) {
      for (let i = 0; i < posts.length; i++) {
        if (isInsideBuilding(posts[i], toX, toZ, 1.2)) return 'building';
      }
    }
    const buildings = st?.buildings || MapData.INITIAL_BUILDINGS;
    if (buildings?.length) {
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (b && !b.rubbled && isInsideBuilding(b, toX, toZ, 1.2)) return 'building';
      }
    }
    if (isWaterSafe(toX, toZ)) return 'water';
    const terr = getTerrainKind(toX, toZ);
    if (terr === 'water' || terr === 'ford') return 'water';
    if (terr === 'asphalt' || terr === 'cobblestone' || terr === 'urban' || terr === 'bridge') return 'building';
    return 'soil';
  }

  // Spawns glowing additive HDR ballistic tracer streak + muzzle flash + impact sparks/dust
  spawnTracer(fromX, fromZ, toX, toZ, opts = {}) {
    const startY = Number.isFinite(opts.fromY) ? opts.fromY : getSurfaceY(fromX, fromZ) + 1.35;
    const endY = Number.isFinite(opts.toY) ? opts.toY : getSurfaceY(toX, toZ) + 0.95;

    const isCannon = Boolean(opts.isCannon);
    const isAuto = Boolean(opts.isAuto);

    if (this._combatVfx) {
      if (!opts.skipMuzzleFlash) {
        this._spawnMuzzleStarburst(
          fromX,
          startY,
          fromZ,
          isCannon ? 3.8 : isAuto ? 2.1 : 1.15,
          isCannon ? 95 : isAuto ? 48 : 26,
          {
            yaw: opts.yaw,
            dirX: toX - fromX,
            dirY: endY - startY,
            dirZ: toZ - fromZ,
            caliberMm: opts.caliberMm,
            weaponKind: opts.weaponKind,
            faction: opts.faction
          }
        );
      }
      const impactSurface = this._resolveImpactSurface(toX, toZ, opts);
      this._combatVfx.spawnTracer(fromX, startY, fromZ, toX, endY, toZ, {
        ...opts,
        impactSurface
      });
      return;
    }

    this._enforceVfxBudget(860);
    const start = new THREE.Vector3(fromX, startY, fromZ);
    const end = new THREE.Vector3(toX, endY, toZ);
    const dir = new THREE.Vector3().subVectors(end, start);
    const dist = dir.length();
    if (dist < 0.5) return;
    dir.divideScalar(dist);

    const pal = factionPalette(opts.faction || 'orelia');

    if (!opts.skipMuzzleFlash) {
      this._spawnMuzzleStarburst(
        start.x,
        start.y,
        start.z,
        isCannon ? 3.8 : isAuto ? 2.1 : 1.15,
        isCannon ? 95 : isAuto ? 48 : 26
      );
    }

    // Glowing HDR ballistic tracer bolt
    const tracerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.tracerR, pal.tracerG, pal.tracerB),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const geo = isCannon ? this._vfxGeos.cannonTracer : this._vfxGeos.tracer;
    const bolt = new THREE.Mesh(geo, tracerMat);
    bolt.position.copy(start);
    bolt.lookAt(end);
    this.vfxGroup.add(bolt);

    const speed = isCannon ? 340 : isAuto ? 260 : 215;
    this.vfxItems.push({
      kind: 'tracer',
      mesh: bolt,
      mat: tracerMat,
      sharedGeo: true,
      start,
      end,
      dir,
      flightDist: dist,
      speed,
      heavy: isAuto || isCannon,
      age: 0,
      maxAge: Math.min(1.6, dist / speed + 0.08)
    });
  }

  // Spawns guided ATGM flight with backblast puff & curling smoke contrail ribbon
  spawnAtgmFlight(fromX, fromZ, toX, toZ) {
    if (this._combatVfx) {
      this._combatVfx.spawnAtgmFlight(fromX, fromZ, toX, toZ);
      return;
    }
    this._enforceVfxBudget(860);
    const sy = getSurfaceY(fromX, fromZ) + 1.45;
    const ey = getSurfaceY(toX, toZ) + 1.35;
    const start = new THREE.Vector3(fromX, sy, fromZ);
    const end = new THREE.Vector3(toX, ey, toZ);
    const dir = new THREE.Vector3().subVectors(end, start);
    const dist = Math.max(1, dir.length());
    dir.divideScalar(dist);

    // Launcher backblast dust puff
    this._spawnContrailPuff(start.clone().addScaledVector(dir, -1.5), 3.6);

    const flareMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.3, 1.55, 0.4),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const missile = new THREE.Mesh(this._vfxGeos.cannonTracer, flareMat);
    missile.scale.set(0.7, 0.7, 0.45);
    missile.position.copy(start);
    missile.lookAt(end);
    this.vfxGroup.add(missile);

    const speed = 95;
    this.vfxItems.push({
      kind: 'atgm',
      mesh: missile,
      mat: flareMat,
      sharedGeo: true,
      start,
      dir,
      flightDist: dist,
      speed,
      lastTrailDist: 0,
      age: 0,
      maxAge: Math.min(3.5, dist / speed + 0.05)
    });
  }

  _spawnContrailPuff(pos, size = 2.2) {
    if (this._combatVfx) {
      this._combatVfx.spawnContrailPuff(pos, size);
      return;
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.dustPlumeFrag,
      uniforms: {
        uAge: { value: 0 },
        uSeed: { value: Math.random() * 90 },
        uSize: { value: size },
        uRot: { value: Math.random() * Math.PI * 2 },
        uColor: { value: new THREE.Color(0xc8cdd2) },
        uOpacity: { value: 0.58 }
      },
      transparent: true,
      depthWrite: false
    });
    const puff = new THREE.Mesh(this._vfxGeos.plane, mat);
    puff.position.copy(pos);
    puff.renderOrder = 5;
    this.vfxGroup.add(puff);
    this.vfxItems.push({
      kind: 'impactDust',
      mesh: puff,
      mat,
      sharedGeo: true,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.7, (Math.random() - 0.5) * 0.8),
      baseScale: size,
      rotSpeed: (Math.random() - 0.5) * 0.9,
      age: 0,
      maxAge: 1.45
    });
  }

  spawnRicochet(x, z, yOffset = 1.4, opts = {}) {
    if (this._combatVfx) {
      this._combatVfx.spawnRicochet(x, z, yOffset, opts);
      return;
    }
    this._enforceVfxBudget(860);
    const baseY = getSurfaceY(x, z);
    const pos = new THREE.Vector3(x, Number.isFinite(opts.y) ? opts.y : baseY + yOffset, z);

    // Metallic flash + 26 upward-deflecting HDR sparks + spinning ricochet tracer bolt
    for (let i = 0; i < 26; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? new THREE.Color(3.2, 2.6, 1.3) : new THREE.Color(2.6, 1.5, 0.35),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Mesh(this._vfxGeos.spark, mat);
      sp.position.copy(pos);
      const ang = Number.isFinite(opts.yaw) ? opts.yaw + (Math.random() - .5) * 1.45 : Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * 16;
      const vel = new THREE.Vector3(Math.sin(ang) * spd, 6 + Math.random() * 14, Math.cos(ang) * spd);
      sp.lookAt(this._tmpA.copy(pos).add(vel));
      this.vfxGroup.add(sp);
      this.vfxItems.push({ kind: 'spark', mesh: sp, mat, sharedGeo: true, baseY, vel, age: 0, maxAge: 0.55 + Math.random() * 0.45 });
    }
    this._spawnContrailPuff(pos, 1.8);
  }

  consumeEvents(events) {
    if (this._disposed || !Array.isArray(events) || events.length === 0) return;

    let muzzles, freshEvents;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || typeof ev !== 'object') continue;
      if (this._consumedEvents.has(ev)) continue;
      this._consumedEvents.add(ev);
      const type = String(ev.type || ev.kind || '').toUpperCase();
      if (ev.unitId && ev.faction && ev.faction!==this.playerFaction &&
          (type==='ATGM_LAUNCH' || type==='MUZZLE_FLASH' || type==='TRACER' || type==='GUNFIRE')) {
        const shooter = this._unitRecords.get(ev.unitId);
        // Event batches can arrive before the next visibility sync.
        if (!shooter?.root.visible || !visibleEnemy(this.playerFaction,shooter.unitData)) continue;
      }
      (freshEvents ??= []).push(ev);
      const x = ev.x ?? ev.toX ?? ev.targetX ?? ev.fromX ?? 0;
      const z = ev.z ?? ev.toZ ?? ev.targetZ ?? ev.fromZ ?? 0;

      switch (type) {
        case 'EXPLOSION': {
          if (ev.kind==='strafe') {
            this.spawnExplosion(x,z,.31,{y:ev.y,shell:true});
            break;
          }
          const rad = ev.radius || ev.scale || 9;
          // Only simulated ground strikes leave a crater. An event may be
          // delivered before the state, or be a hit on a roof or bridge.
          const shell = ['mortar_he','tank_he','tank_ap','gun_he','gun_ap','thermobaric'].includes(ev.kind);
          this.spawnExplosion(x, z, clamp(rad / 9.5, 0.65, 1.85), { y: ev.y, shell });
          break;
        }
        case 'ERA_BLAST':
          this.spawnExplosion(x, z, 0.72, { y: (ev.y ?? getSurfaceY(x, z)) + 1.2, isEra: true });
          break;
        case 'HULL_DAMAGE':
          if (this._unitRecords.get(ev.unitId)?.root.visible && ev.hp > 0) {
            this._atmosphere?.recordHullHit(x, ev.y ?? getSurfaceY(x, z), z, ev.amount >= 40);
          }
          break;
        case 'BUILDING_DAMAGED':
          this._atmosphere?.recordWallDamage(ev, this._buildingRecords?.get(ev.buildingId)?.concrete);
          break;
        case 'BUILDING_RUBBLED':
          this.spawnExplosion(x, z, 1.65, { y: ev.y, isBuildingCollapse: true, width: ev.width, depth: ev.depth,
            ...(this._buildingRecords?.get(ev.buildingId)?.concrete ? {concrete:true} : {}) });
          break;
        case 'RICOCHET':
          this.spawnRicochet(x, z, 1.4, { y:ev.y, yaw:ev.normalYaw ?? ev.yaw, faction:ev.faction,
            caliberMm:ev.caliberMm ?? (ev.source==='autocannon' ? 30 : undefined) });
          break;
        case 'GRENADE_THROW': {
          const shooter = this._unitRecords.get(ev.unitId);
          if (!shooter?.root.visible || !shooter.useSkeletalRig) break;
          const i = firingSoldierIndex(shooter, ev, ev.x, ev.z);
          if (i >= 0) shooter.soldierRigs[i].throwTime = .54;
          break;
        }
        case 'ATGM_LAUNCH': {
          const tip = launcherMuzzle(this._unitRecords.get(ev.unitId));
          const lx = tip?.x ?? ev.fromX ?? x;
          const lz = tip?.z ?? ev.fromZ ?? z;
          const ly = tip?.y ?? ev.fromY ?? getSurfaceY(lx, lz) + 1.45;
          this._spawnMuzzleStarburst(lx, ly, lz, 2.8, 65, { yaw: ev.yaw, caliberMm: 93, weaponKind: 'atgm', faction: ev.faction });
          this._spawnContrailPuff(new THREE.Vector3(lx, ly, lz), 3.6);
          if (!ev.projectileId && Number.isFinite(ev.fromX) && Number.isFinite(ev.toX)) {
            this.spawnAtgmFlight(ev.fromX, ev.fromZ, ev.toX, ev.toZ);
          }
          break;
        }
        case 'SMOKE_POP':
          this._spawnContrailPuff(new THREE.Vector3(x, getSurfaceY(x, z) + 1.6, z), 6.5);
          break;
        case 'CREW_FIRE': {
          const shooter=this._unitRecords.get(ev.unitId);
          if (!shooter?.root.visible || !shooter.piece) break;
          const mortar=ev.weapon === 'mortar';
          const tip=muzzleWorld(shooter.piece);
          this._spawnMuzzleStarburst(tip.x,tip.y,tip.z,mortar ? 1.82 : 3.7,mortar ? 46 : 103,{ yaw: ev.yaw, caliberMm: ev.caliberMm ?? (mortar ? 82 : 100), weaponKind: mortar ? 'mortar' : 'cannon', faction: ev.faction });
          this._spawnContrailPuff(tip,mortar ? 2.5 : 4.8);
          if (!mortar) {
            const base=shooter.root.position;
            this._spawnContrailPuff(new THREE.Vector3(base.x,base.y+.3,base.z),3.2);
          }
          break;
        }
        case 'MUZZLE_FLASH': {
          const shooter = this._unitRecords.get(ev.unitId);
          let muzzle = null;
          if (shooter?.root.visible && shooter.rig) {
            if (ev.roof) muzzle=trainRoof(shooter.rig,ev.yaw,shooter.visualTurretYaw,true);
            else if (ev.weaponKind !== 'mg' || shooter.variant==='cavalry') muzzle=fireGun(shooter.rig);
          }
          if (shooter?.root.visible && !shooter.isVehicle && shooter.useSkeletalRig && shooter.soldierRigs?.length) {
            const idx = firingSoldierIndex(shooter, ev, x, z);
            if (idx >= 0) {
              const m=shooter.motion?.[idx];
              if (m) {
                m.firePulse = .25;
                m.shotYaw = ev.yaw;
                m.aimHold = .68;
                if (m.station != null) {
                  m.afterBurst = 1.11;
                  m.checkWeapon = ++m.bursts % (ev.weaponKind==='mg' ? 2 : 3) === 0;
                }
              }
              muzzle = getMuzzleWorldPosition(shooter.soldierRigs[idx], new THREE.Vector3());
            }
          } else if (shooter?.piece && ev.soldierIndex!=null) {
            const slot=shooter.soldierSlots[ev.soldierIndex];
            if (slot?.visible) muzzle=slot.localToWorld(new THREE.Vector3(-.06,.96,.78));
          }
          // The event identifies the firing member by his simulated position.
          // Anchor the burst to that gun after local pose, terrain and zoom scaling.
          if (shooter?.root.visible && !shooter.isVehicle && !shooter.useSkeletalRig && (ev.weaponKind === 'mg' || ev.sniper)) {
            let nearest = Infinity;
            for (const [index, slot] of shooter.soldierSlots.entries()) {
              const s = shooter.unitData.soldiers[index];
              if (s?.role !== (ev.sniper ? 'sniper' : 'mg') || !slot.visible) continue;
              const d = Math.hypot(s.worldX - ev.x, s.worldZ - ev.z);
              if (d >= nearest) continue;
              const kit = slot.children.find(obj => obj.userData.muzzleTip);
              if (!kit) continue;
              nearest = d;
              muzzle = kit.localToWorld(new THREE.Vector3(...kit.userData.muzzleTip));
            }
          }
          // The indoor rig can still be crossing the room as its squad
          // changes sides. Show the flash and tracer at the checked opening,
          // on the cutaway's visible floor, never through the opposite wall.
          if (shooter?.inBuilding && shooter.unitData.windowPorts?.length &&
              Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            muzzle = new THREE.Vector3(ev.x, shooter.root.position.y + 1.12, ev.z);
          }
          if (muzzle) (muzzles ??= new Map()).set(ev.roof ? ev.unitId + '/roof' : ev.unitId,muzzle);
          const mx = muzzle?.x ?? ev.x ?? ev.fromX ?? 0;
          const mz = muzzle?.z ?? ev.z ?? ev.fromZ ?? 0;
          const my = muzzle?.y ?? ev.y ?? ev.fromY ?? getSurfaceY(mx, mz) + 1.35;
          const w = String(ev.weapon || ev.weaponKind || '').toLowerCase();
          const isAuto = w.includes('30mm') || w.includes('auto');
          const isCannon = !isAuto && (w.includes('125') || w.includes('cannon') || w.includes('thermo'));
          this._spawnMuzzleStarburst(
            mx,
            my,
            mz,
            isCannon ? 3.8 : isAuto ? 2.1 : ev.sniper ? .52 : 1.15,
            isCannon ? 95 : isAuto ? 48 : 26,
            { yaw: ev.yaw, caliberMm: ev.caliberMm, weaponKind: ev.weaponKind || ev.weapon, faction: ev.faction, coax: ev.coax }
          );
          break;
        }
        case 'TRACER':
        case 'GUNFIRE': {
          const muzzle = muzzles?.get(ev.roof ? ev.unitId + '/roof' : ev.unitId);
          const fx = muzzle?.x ?? ev.fromX ?? ev.x ?? 0;
          const fz = muzzle?.z ?? ev.fromZ ?? ev.z ?? 0;
          const tx = ev.toX ?? ev.targetX ?? fx + Math.sin(ev.yaw || 0) * 35;
          const tz = ev.toZ ?? ev.targetZ ?? fz + Math.cos(ev.yaw || 0) * 35;
          const w = String(ev.weapon || ev.weaponKind || ev.caliber || '').toLowerCase();
          this.spawnTracer(fx, fz, tx, tz, {
            fromY: muzzle?.y ?? ev.fromY,
            toY: ev.toY,
            faction: ev.faction,
            caliberMm: ev.caliberMm,
            weaponKind: ev.weaponKind || ev.weapon,
            hit: ev.hit,
            yaw: ev.yaw,
            coax: ev.coax,
            skipMuzzleFlash: type === 'TRACER',
            isAuto: w.includes('30mm') || w.includes('auto') || w.includes('btr') || w.includes('ifv'),
            isCannon: !(w.includes('30mm') || w.includes('auto')) && (w.includes('125') || w.includes('cannon') || w.includes('tank'))
          });
          break;
        }
        default:
          break;
      }
    }
    if (freshEvents) this._radioChatter?.consumeEvents(freshEvents, this._latestState, this.playerFaction);
  }

  // ============================================================================
  // FOG-OF-WAR LOS TEXTURE UPDATE (~10 Hz)
  // ============================================================================

  _updateFogOfWarTexture(immediate = false) {
    if (this.spectator || this.exploring) return;
    const state = this._latestState;
    if (!state || !Array.isArray(state.units)) return;

    const bounds = getMapBounds();
    const W = this._fowW;
    const H = this._fowH;
    const data = this._fowData;

    // Collect friendly observers
    const observers = [];
    for (const u of state.units) {
      if (!u || u.crewOut || u.alive === false || u.faction !== this.playerFaction || u.category === 'support') continue;
      const range = (u.sightRange || 190) + (u.garrisonBuildingId && !isPostId(u.garrisonBuildingId) ? 35 : 0);
      observers.push({ x: u.x, z: u.z, rSq: range * range, innerSq: (range * 0.72) ** 2 });
    }

    if (observers.length === 0) {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 210;
        data[i + 1] = 210;
        data[i + 2] = 210;
        data[i + 3] = 255;
      }
      this._fowTexture.needsUpdate = true;
      return;
    }

    for (let gy = 0; gy < H; gy++) {
      const wz = bounds.minZ + ((gy + 0.5) / H) * bounds.depth;
      const rowOff = gy * W;
      for (let gx = 0; gx < W; gx++) {
        const wx = bounds.minX + ((gx + 0.5) / W) * bounds.width;
        let vis = 85;
        for (let o = 0; o < observers.length; o++) {
          const obs = observers[o];
          const dx = wx - obs.x;
          const dz = wz - obs.z;
          const dSq = dx * dx + dz * dz;
          if (dSq <= obs.innerSq) {
            vis = 255;
            break;
          } else if (dSq <= obs.rSq) {
            const t = 1 - (dSq - obs.innerSq) / (obs.rSq - obs.innerSq);
            const cand = Math.round(85 + t * 170);
            if (cand > vis) vis = cand;
          }
        }
        // Smooth temporal blend so FoW glides gently as recon drones & tanks advance
        const idx4 = (rowOff + gx) * 4;
        const nextVal = immediate ? vis : (data[idx4] * 3 + vis * 5) >> 3;
        data[idx4] = nextVal;
        data[idx4 + 1] = nextVal;
        data[idx4 + 2] = nextVal;
        data[idx4 + 3] = 255;
      }
    }
    this._fowTexture.needsUpdate = true;
  }

  // ============================================================================
  // PROJECTED 2D HUD OVERLAY CANVAS (UNIT IFF PLATES, VL TAGS & SELECTION BOX)
  // ============================================================================

  _mountHudOverlayCanvas() {
    if (typeof document === 'undefined') return;
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.className = 'battle-hud-overlay-canvas';
    Object.assign(this.hudCanvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '2',
      display: 'block'
    });
    this.hudCtx = this.hudCanvas.getContext('2d');

    const attach = () => {
      if (this._disposed || !this.canvas.parentElement) return;
      const parent = this.canvas.parentElement;
      const pos = typeof getComputedStyle === 'function' ? getComputedStyle(parent).position : 'relative';
      if (pos === 'static') parent.style.position = 'relative';
      if (this.hudCanvas.parentElement !== parent) {
        parent.appendChild(this.hudCanvas);
      }
    };
    attach();
    if (!this.hudCanvas.parentElement && typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(attach);
    }
  }

  worldToScreen(wx, wy, wz, forPath=false) {
    if (forPath) {
      const v = (this._hudVertex ??= new THREE.Vector4()).set(wx,wy,wz,1)
        .applyMatrix4(this.activeCamera.matrixWorldInverse)
        .applyMatrix4(this.activeCamera.projectionMatrix);
      const width=this._viewW||960, height=this._viewH||600;
      const invW=1/v.w, z=v.z*invW;
      return { x:(1+v.x*invW)*width/2,y:(1-v.y*invW)*height/2,z,
        visible:v.w>0 && z>=-1 && z<=1,clip:v.toArray(),width,height };
    }
    this._tmpProj.set(wx, wy, wz).project(this.activeCamera);
    const visible = this._tmpProj.z >= -1 && this._tmpProj.z <= 1;
    return {
      x: (this._tmpProj.x * 0.5 + 0.5) * (this._viewW || 960),
      y: (0.5 - this._tmpProj.y * 0.5) * (this._viewH || 600),
      z: this._tmpProj.z,
      visible
    };
  }

  _drawStrike(ctx, strike, tag, status) {
    const plan=strike.flight==='strafe' ? airPlan(this.playerFaction,strike.x,strike.z,true,strike.axis) : null;
    const { x, z } = plan || MapData.clampToMap(strike.x, strike.z,8);
    const profile = strikeProfile(this.playerFaction, strike.strikeKind);
    const center = this.worldToScreen(x, this._surfaceY(x,z), z);
    const smoke = strike.strikeKind === 'smoke';
    const reach = profile.radius + profile.scatter;
    const color = smoke ? '#d9f2ff' : '#ff9677';
    const state = this._latestState;
    if (plan) {
      const project=(x,z)=>this.worldToScreen(x,this._surfaceY(x,z),z);
      const risk=drawRun(ctx,state,this.playerFaction,plan,project);
      if (status==='preview') markRun(ctx,plan,project,risk);
      const eta=status==='incoming' ? Math.max(0,(strike.impactTick-state.tick)/SIM_TICK_RATE) : profile.delaySec;
      const statusText=status==='planned'?'QUEUED':eta>0?eta.toFixed(1)+'s':'GUNS';
      if (center.visible) tag(center,passLabel(state,strike).toUpperCase()+'  ·  '+statusText+(risk?'  ·  FRIENDLIES':''),color,risk,42);
      return;
    }
    const risk = !smoke && friendlyBlastRisk(state,this.playerFaction,x,z,reach);
    // The dashed perimeter includes scatter. A solid line shows a single
    // shell's effect if it lands on the aim point. Follow bank/deck heights.
    let top = center.y;
    const ring = (radius, dashed) => {
      const steps = this.camHeight > 180 ? 36 : 72;
      const points = [];
      for (let i=0; i<steps; i++) {
        const a = i * Math.PI * 2 / steps;
        const wx = x + radius*Math.cos(a), wz = z + radius*Math.sin(a);
        const p = this.worldToScreen(wx,this._surfaceY(wx,wz),wz,true);
        if (p.visible && dashed && p.y < top) top = p.y;
        points.push(p);
      }
      hudPath(ctx,points,true);
      if (points.every(p=>p.visible)) {
        ctx.fillStyle = color + (dashed ? '14' : '29');
        ctx.fill();
      }
      ctx.setLineDash(dashed ? [7,5] : []);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#1015139c';
      ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ring(reach,true);
    ring(profile.radius,false);
    if (!center.visible) return;
    ctx.beginPath();
    ctx.arc(center.x,center.y,5,0,Math.PI*2);
    ctx.strokeStyle = '#111916';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    const eta = status === 'incoming' ? Math.max(0,(strike.nextShellTick-state.tick)/SIM_TICK_RATE) : profile.delaySec;
    const count = strike.shellsLeft ?? profile.shellsCount;
    const label = (status === 'planned' ? 'QUEUED  ' : '') + count + '× ' +
      (smoke ? 'SMOKE' : state?.battlefieldVersion>=3?'BLAST':'HE') + '  ·  ' + eta.toFixed(1) + 's  ·  ' +
      reach + ' m ' + (smoke ? 'MAX' : 'DANGER') + (risk ? '  ·  FRIENDLIES' : '');
    const gap = center.y-top < 128 ? center.y-top+6 : 20;
    tag(center,label,color,risk,gap);
  }

  _drawMortarEnvelope(ctx, crew) {
    const def = getUnitDefinition(crew.typeId);
    const bounds = MapData.MAP_BOUNDS;
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7,5]);
    for (const radius of [def.minRange,def.mainRange]) {
      if (!radius) continue;
      ctx.strokeStyle = radius === def.minRange ? '#ff9e77dc' : '#91f8d1d0';
      const points = [];
      const flush = () => {
        if (points.length>1) {
          hudPath(ctx,points);
          ctx.stroke();
        }
        points.length = 0;
      };
      const steps = radius < 100 ? 64 : 144;
      for (let i=0; i<=steps; i++) {
        const a = i*2*Math.PI/steps;
        const x = crew.x + radius*Math.cos(a), z = crew.z + radius*Math.sin(a);
        if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) flush();
        else points.push(this.worldToScreen(x,this._surfaceY(x,z)+.35,z,true));
      }
      flush();
    }
    ctx.restore();
  }

  _drawRoutes(ctx, tags, planned=previewOrders(this._latestState,this.plannedOrders)) {
    const state = this._latestState;
    if (state?.phase !== 'battle') return;
    const selected = [...this.selectedUnitIds].map(id => this._unitRecords.get(id))
      .filter(rec => rec?.root.visible && !rec.isDead && rec.faction === this.playerFaction);
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textBaseline = 'middle';
    const tag = (p, label, color, risk = false, gap = 17) => {
      if (p.x >= 0 && p.x <= this._viewW && p.y >= 0 && p.y <= this._viewH) {
        tags.push({p,label,color,risk,gap});
      }
    };
    const drawPath = (rec, path, color, dashed, label) => {
      const start = rec.root.position;
      const points = [this.worldToScreen(start.x, start.y + .6, start.z,true)];
      let end;
      for (const wp of path) {
        end = this.worldToScreen(wp.x, this._surfaceY(wp.x,wp.z) + .4,wp.z,true);
        points.push(end);
      }
      hudPath(ctx,points);
      ctx.setLineDash(dashed ? [6,5] : []);
      ctx.strokeStyle = 'rgba(10,14,18,.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      if (end.visible) ctx.arc(end.x, end.y, 4, 0, Math.PI * 2);
      ctx.stroke();
      if (end.visible && label) tag(end, label, color);
    };
    drawSmokedDeck(ctx,state.smokes,(x,z,y)=>this.worldToScreen(x,y+.14,z));
    for (const u of state.units) if (u.towingId && u.faction===this.playerFaction) {
      const load=state.units.find(v=>v.id===u.towingId);
      if (!load) continue;
      const a=this.worldToScreen(u.x,u.y+.9,u.z),b=this.worldToScreen(load.x,load.y+.9,load.z);
      if (!a.visible && !b.visible) continue;
      ctx.save();
      ctx.strokeStyle='#f7c468';
      ctx.lineWidth=2;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(a.x,a.y);
      ctx.lineTo(b.x,b.y);
      ctx.stroke();
      ctx.restore();
    }
    const paths = plannedRoutes(state, this.plannedOrders);
    for (const rec of selected) {
      const u = rec.unitData;
      const carrier = u.boardTargetId && !u.isVehicle && !u.carrierId &&
        state.units.find(v => v.id === u.boardTargetId && v.isVehicle && v.alive !== false && v.faction === this.playerFaction);
      // Follow the actual approach around obstacles, ending at the live hull.
      if (carrier) drawPath(rec, [...u.waypoints.slice(0,-1),carrier], '#48f5a2', true, 'BOARDING');
      const route = paths?.get(u.id) ?? u.waypoints;
      const pending = planned.some(cmd => cmd.cmd === 'ORDER_UNITS' && cmd.unitIds?.includes(u.id));
      if (!route.length || (carrier && !pending)) continue;
      const attack = ['ASSAULT', 'ATTACK_MOVE'].includes(route[0].orderType);
      drawPath(rec, route, pending ? '#ffe7a1' : attack ? '#ff9568' : '#b6edca', true,
        pending && rec === selected[0] ? 'PLANNED' : '');
    }
    // Test the real firing lane before committing a team. A spotter can see over
    // cover while the selected weapon still has no clear shot.
    const hover = this._hoverWorld;
    const target = this._unitRecords.get(hover.hoverUnitId);
    const enemy = target?.root.visible && !target.isDead && visibleEnemy(this.playerFaction, target.unitData);
    const aiming = this.targetingMode === 'ATTACK_MOVE' || this.targetingMode === 'ASSAULT';
    const preview = this._pointer && !this._rightDrag && !this._panDrag && !this._leftDrag;
    const support = mortarPreview(state,this.playerFaction,this.supportOrders || this.plannedOrders || [],
      this.targetingMode,preview && hover);
    this.supportAim = support?.aim || null;
    if (support?.rangeCrew && preview) this._drawMortarEnvelope(ctx,support.rangeCrew);
    const fireAim = preview && this.targetingMode === 'SMOKE_FIRE'
      ? {x:hover.x,z:hover.z,smoke:true}
      : preview && this.targetingMode === 'FIRE'
      ? enemy ? target.unitData : {x:hover.x, z:hover.z} : null;
    const own = selected.map(rec => rec.unitData);
    if (!this.targetingMode && !this._rightDrag) {
      drawEngagements(ctx,state,own,u => {
        const rec = this._unitRecords.get(u.id);
        const center = rec?.displayCenter || rec?.root.position || u;
        const p = this.worldToScreen(center.x,center.y+1,center.z);
        if (!p.visible && u.faction !== this.playerFaction) {
          // Projection reverses behind the near plane. Keep the bearing in
          // camera space so the indicator still points at the correct flank.
          const v = this._tmpProj.set(center.x,center.y+1,center.z).applyMatrix4(this.activeCamera.matrixWorldInverse);
          const k = Math.hypot(this._viewW,this._viewH)/Math.max(.01,Math.hypot(v.x,v.y));
          p.x = this._viewW*.5 + v.x*k;
          p.y = this._viewH*.5 - v.y*k;
          p.visible = true;
        }
        p.obscured = this.hudObstacles?.some(r => p.x >= r.x && p.x <= r.x+r.w && p.y >= r.y && p.y <= r.y+r.h);
        return p;
      },tag,this._viewW,this._viewH);
    }
    let trenchHint=null;
    if (state.phase==='battle' && preview && !this.replayMode && !this.targetingMode && !enemy && !hover.buildingId &&
        !hover.left && !target?.unitData?.seats && own.length && own.every(trenchTeam)) {
      const cut=trenchAtPointer(state,hover);
      if (cut && !flagAt(state,hover.x,hover.z)) {
        const positions=trenchPositions(state,cut,hover,own,paths);
        const color=positions.size===own.length ? '#93efc3' : '#ffbb75';
        ctx.fillStyle=color;
        for (const unit of own) {
          const center=positions.get(unit.id);
          if (!center) continue;
          for (const spot of trenchSpots(cut,center,unit.soldiers.length)) {
            const p=this.worldToScreen(spot.x,this._surfaceY(spot.x,spot.z)+.5,spot.z);
            if (p.visible) {
              ctx.beginPath();
              ctx.arc(p.x,p.y,2.4,0,2*Math.PI);
              ctx.fill();
            }
          }
        }
        trenchHint=positions.size ? 'Right-click · Occupy trench'+
          (own.length>1 ? ' · '+positions.size+'/'+own.length+' teams' : '') : 'Trench full';
      }
    }
    tacticalPreview(ctx,state,own,this.targetingMode,preview && (trenchHint ? {...hover,trenchHint} : hover),planned,
      (x,z) => this.worldToScreen(x,this._surfaceY(x,z)+.45,z,true),tag,!this.replayMode);
    // Orders borrowed from the support bar remain visible during planning
    // even though the player kept their maneuver group selected.
    const shooters = !this.targetingMode && planned.length ? own.concat(state.units.filter(u =>
      u.faction === this.playerFaction && u.alive && u.crewWeapon === 'mortar' && !this.selectedUnitIds.has(u.id) &&
      planned.some(c => (c.orderType === 'FIRE' || c.orderType === 'SMOKE_FIRE') && c.unitIds?.includes(u.id)))) : own;
    drawFireLanes(ctx,state,shooters,planned,fireAim,
      (x,z,y) => this.worldToScreen(x,(y ?? this._surfaceY(x,z))+.5,z,true),tag,this.playerFaction,this.screenSuggestion,support);
    const sneak = this.targetingMode === 'SNEAK';
    const fast = this.targetingMode === 'FAST_MOVE' || sneak;
    if (selected.length && preview && !(this.targetingMode==='ASSAULT' && (enemy ? target.unitData.garrisonBuildingId : hover.buildingId)) &&
        (aiming || fast || (enemy && !this.targetingMode))) {
      const unit = selected[0].unitData;
      const point = !fast && enemy ? target.unitData : hover;
      const distance = Math.hypot(unit.x-point.x,unit.z-point.z);
      const meters = Math.round(distance) + ' m';
      if (this.targetingMode==='ASSAULT' && enemy && point.isVehicle) {
        const {label,risk}=vehicleAssaultPreview(state,this.playerFaction,own,point);
        const route=assaultRoutePreview(state,own,point,this.plannedOrders,this._shiftHeld,false);
        if (route?.path.length) {
          const rec=this._unitRecords.get(route.unit.id) || selected[0];
          drawPath(rec,route.path,risk?'#ff977c':'#a1edbc',true,label+' · '+Math.round(route.distance)+' m');
        } else {
          const end=this.worldToScreen(point.x,this._surfaceY(point.x,point.z)+.4,point.z);
          if (end.visible) tag(end,risk ? label : 'NO ROUTE','#ff977c',true);
        }
      } else if (this.targetingMode==='ASSAULT' && enemy) {
        const preview = contactAssaultPreview(state,this.playerFaction,own,point,this._shiftHeld);
        const lead = preview.lead && this._unitRecords.get(preview.lead.id);
        const route = preview.lead && assaultRoutePreview(state,[preview.lead],point,this.plannedOrders,this._shiftHeld,true);
        if (route?.path.length) {
          drawPath(lead || selected[0],route.path,preview.color,true,preview.label);
        } else {
          const end=this.worldToScreen(point.x,this._surfaceY(point.x,point.z)+.4,point.z);
          if (end.visible) tag(end,preview.label,preview.color,true);
        }
      } else if (fast || ((this.targetingMode==='ATTACK_MOVE' || this.targetingMode==='ASSAULT') && !enemy)) {
        // Ground orders measure the route. Enemy targets still measure line of fire.
        const move=movementPreview(state,own,this.targetingMode,hover,this.plannedOrders,this._shiftHeld);
        if (move) {
          const color=move.warning ? '#ffbe70' : '#8af1d0';
          if (move.path.length) drawPath(this._unitRecords.get(move.unit.id),move.path,color,true,move.label);
          else tag(this.worldToScreen(hover.x,this._surfaceY(hover.x,hover.z)+.4,hover.z),move.label,'#ff977c',true);
        }
      } else {
        // Mortars arc over walls. Rockets and guided missiles have their
        // own constraints. Use the same solution as an explicit fire order.
        const solution=fireSolution(state,unit,point,this.targetingMode ? 'TRACK' : 'FIRE');
        const {range}=solution;
        const hit=solution.reason==='BLOCKED' && shotBlockPoint(state,unit,solution.target);
        const problem=fireProblem(state,unit,point,solution,hit);
        const usable=!problem;
        const reason=problem || fireDelay(unit) || 'IN RANGE';
        const detail = range ? meters + ' / ' + range + ' m' : meters;
        // Hovering a contact offers the actual F action. Once ordered, the
        // fixed suppression ring already labels this lane on both maps.
        const relay = usable && solution.relay;
        if (relay) {
          if (!unit.fireOrder?.relay && !planned.some(c=>c.orderType==='FIRE' && c.targetUnitId===point.id))
            drawPath(selected[0],[point],'#a1edbc',false,'F · '+relay.toUpperCase()+' · SUPPRESS ONLY · '+RELAY_FIRE_SECONDS+' s');
        } else drawPath(selected[0],[point],usable ? '#a1edbc' : '#ff977c',false,detail + '  ·  ' + reason);
      }
    }
    if ((preview || this.strafeAnchor) && this.targetingMode?.startsWith('OFFMAP_')) {
      const strikeKind = this.targetingMode === 'OFFMAP_SMOKE' ? 'smoke' : 'he';
      const {x,z}=this.strafeAnchor || hover;
      this._drawStrike(ctx,{x,z,strikeKind,flight:this.targetingMode==='OFFMAP_STRAFE'?'strafe':null,axis:this.airAxis},tag,'preview');
    }
    for (const cmd of planned) {
      if (cmd.cmd === 'CALL_OFFMAP' && cmd.faction === this.playerFaction) this._drawStrike(ctx,cmd,tag,'planned');
    }
    for (const strike of state.pendingStrikes) {
      if (strike.faction === this.playerFaction && showStrike(state,strike)) this._drawStrike(ctx,strike,tag,'incoming');
    }
    ctx.restore();
  }

  _renderHudOverlay() {
    if (this.spectator) return;
    const ctx = this.hudCtx;
    if (!ctx || !this.hudCanvas) return;
    const W = this._viewW || 960;
    const H = this._viewH || 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    this.activeCamera.updateMatrixWorld();

    const tags = [];
    const state = this._latestState;
    const planned=state ? previewOrders(state,this.plannedOrders) : [];
    const blocked = [...(this.hudObstacles || [])];
    const deploy = state?.phase === 'deploy';
    if (deploy || (state?.phase === 'battle' && this._transportHover)) {
      // Tactical UI must keep pulsing while the simulation clock is stopped.
      const elapsed = performance.now()*.001;
      const project = (x,z) => {
        const y = this._surfaceY(x,z)+.35;
        const p = this.worldToScreen(x,y,z,true);
        if (!p.visible && this.activeCamera.isPerspectiveCamera) {
          // Points behind the eye project backwards through the field. Keep
          // these offscreen on the near side of a long fan or approach line.
          const v = this._tmpProj.set(x,y,z).applyMatrix4(this.activeCamera.matrixWorldInverse);
          if (v.z > -this.activeCamera.near) {
            v.z = -this.activeCamera.near;
            v.applyMatrix4(this.activeCamera.projectionMatrix);
            p.x = (1+v.x)*W/2;
            p.y = (1-v.y)*H/2;
          }
        }
        return p;
      };
      const tag = (p,label,color,risk,gap) => {
        if (p.visible && p.x>=0 && p.x<=W && p.y>=0 && p.y<=H) tags.push({p,label,color,risk,gap});
      };
      if (deploy) {
        drawSetupZoneOverlay(ctx,state,this.playerFaction,project,W,H,blocked);
        drawDeployPreview(ctx,state,this,this._deployPreview,project,tag,elapsed);
        // The passive cover readout belongs to the selected team. Once the
        // player starts placing or aiming, keep the preview at the cursor.
        if (tags.length && !this._rightDrag && !this._leftDrag?.deployUnitId &&
            !this._deployPreview?.buildingId && !this._deployPreview?.boardVehicleId) {
          tags[0].selection=this._deployPreview?.unitId;
        }
      }
      drawTransportHoverOverlay(ctx,state,this,project,tag,elapsed);
    }
    // A deploy watch fan already shows the full weapon reach from this room.
    if (state && !(deploy && (this._deployPreview?.buildingId || this._rightDrag?.buildingId))) drawGarrison(ctx,state,{
      side:this.playerFaction, selected:this.selectedUnitIds,
      drag:this._rightDrag, hoverId:this._hoverWorld.buildingId, targeting:this.targetingMode,
      pending:planned, showFloors:this.cutawayAll || this.targetingMode==='ASSAULT'
    },(x,z,h)=>this.worldToScreen(x,this._surfaceY(x,z)+h,z,true),
      (p,label,color,risk,gap)=>tags.push({p,label,color,risk,gap}));
    if (isAxle && state) drawConvoyRoad(ctx,this,state);
    this._drawRoutes(ctx,tags,planned);
    drawMissileWarnings(this,ctx,state,tags,W,H);
    if (state?.battlefieldVersion>=3) for (const u of state.units) {
      if (u.medicIndex==null || !u.alive || u.faction!==this.playerFaction || u.carrierId ||
          (!u.medicTargetId && (!this.selectedUnitIds.has(u.id) || this.camHeight>115))) continue;
      const medic=u.soldiers[u.medicIndex];
      const m=this._unitRecords.get(u.id)?.motion?.[u.medicIndex];
      if (!m || !medic.alive || medic.injured || medic.embarking) continue;
      const p=this.worldToScreen(m.wx,m.wy+2.5,m.wz);
      if (!p.visible) continue;
      ctx.save();
      ctx.translate(Math.round(p.x),Math.round(p.y)-6);
      ctx.fillStyle='#0c2526';
      ctx.beginPath();
      ctx.arc(0,0,8,0,Math.PI*2);
      ctx.fill();
      ctx.fillStyle=medic.medic==='rescue' ? '#ffe597' : '#a1edbc';
      ctx.fillRect(-5,-1.5,10,3);
      ctx.fillRect(-1.5,-5,3,10);
      if (u.medicTargetId) {
        const aid=state.units.find(t=>t.id===u.medicTargetId)?.aid;
        if (aid) {
          ctx.beginPath();
          ctx.arc(0,0,8,-Math.PI/2,Math.PI*(2*aid.ticks/aid.totalTicks-.5));
          ctx.strokeStyle=ctx.fillStyle;
          ctx.lineWidth=2;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Keep objective names attached to the flag and out of panel bounds.
    const screen = {w:W,h:H};
    const roomy = H>=900 && W>=1440;
    ctx.font = roomy ? '700 12px ui-monospace, monospace' : '700 11px ui-monospace, monospace';
    for (const vl of this._vlRecords.values()) {
      if (!vl.group.visible) continue;
      const scr = this.worldToScreen(vl.x, vl.y + 8.6, vl.z);
      if (!scr.visible || scr.x < 0 || scr.x > W || scr.y < 0 || scr.y > H) continue;

      const label = state?.campaign?.chapter === 2
        ? (vl.name+'  ·  '+crossingStatus(state.campaign,state.vls[vl.index])).toUpperCase()
        : isAxle ? (vl.name+'  ·  '+convoyLocation(state.vls[vl.index])).toUpperCase()
        : vl.name.toUpperCase()+(state?.campaign ? '' : '  +'+vl.points)+(vl.contested ? '  /  CONTESTED' : '');
      const bw = Math.ceil(ctx.measureText(label).width) + 16;
      const bh = roomy ? 22 : 19;
      const box = placePlate(scr,bw,bh+3,4,screen,blocked,[]);
      if (!box || Math.hypot(box.x+bw/2-scr.x,box.y+bh/2-scr.y)>130) continue;
      const {x:bx,y:by}=box;
      blocked.push(box);
      ctx.beginPath();
      ctx.moveTo(scr.x,scr.y);
      ctx.lineTo(clamp(scr.x,bx,bx+bw),clamp(scr.y,by,by+bh));
      ctx.strokeStyle = '#f6e7bfbb';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(14, 18, 22, 0.9)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = isAxle && vl.contested ? '#ff9442' :
        vl.owner === 'orelia'
          ? '#f2bf30'
          : vl.owner === 'severia'
            ? '#e04242'
            : vl.contested
              ? '#ff9442'
              : 'rgba(175, 190, 208, 0.65)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#e8eef5';
      ctx.fillText(label, bx + 8, by + bh/2 + 4);
      ctx.fillStyle = factionPalette(vl.capture > 0 ? 'orelia' : 'severia').css;
      ctx.fillRect(bx, by + bh, bw * Math.abs(vl.capture) / 100, 3);
    }

    const centers = drawUnitPlates(this, ctx, blocked, W, H);

    // Keep existing cards stationary under the cursor while aiming.
    ctx.font = roomy ? 'bold 13px monospace' : 'bold 12px monospace';
    const tagHeight = roomy ? 26 : 23;
    tags.sort((a,b)=>Number(!!b.risk)-Number(!!a.risk));
    for (const {p,label,color,risk,gap=17,selection} of tags) {
      const width = Math.min(W-6,Math.ceil(ctx.measureText(label).width) + 18);
      const plate = selection && this._plateHits.find(hit=>hit.rec.id===selection);
      const box = plate
        ? placePlate({x:plate.x+width/2,y:plate.y+plate.h/2},width,tagHeight,plate.h/2+4,screen,blocked,centers)
        : placePlate(p,width,tagHeight,gap,screen,blocked,centers);
      if (!box) continue;
      blocked.push(box);
      ctx.fillStyle = risk ? '#741d13' : '#101618ed';
      ctx.fillRect(box.x,box.y,width,box.h);
      ctx.fillStyle = color;
      ctx.fillRect(box.x,box.y,3,box.h);
      ctx.fillStyle = risk ? '#fff7e3' : color;
      ctx.fillText(label,box.x+10,box.y+box.h/2+4.5,width-17);
    }

    if (state?.phase === 'battle') {
      drawRadioChatterTicker(ctx, this._radioChatter?.getActiveEntries() || [], W, H, blocked);
    }

    // A short-lived destination mark also confirms orders queued during tactical pause.
    const mark = this._orderMark;
    if (mark && performance.now() < mark.until) {
      const p = this.worldToScreen(mark.x, this._surfaceY(mark.x, mark.z) + 0.5, mark.z);
      if (p.visible) {
        const age = 1 - (mark.until - performance.now()) / 1150;
        const color = /ASSAULT|ATTACK|FIRE|FOCUS|HE$/.test(mark.label) ? '#ff946e' : '#bfefc9';
        ctx.save();
        ctx.globalAlpha = Math.min(1,(1 - age) * 4);
        ctx.translate(p.x, p.y);
        for (let i=0; i<4; i++) {
          ctx.rotate(Math.PI / 2);
          const d = 7 + 12 * (1-age)**4;
          ctx.beginPath();
          ctx.moveTo(d+7,-4);
          ctx.lineTo(d,0);
          ctx.lineTo(d+7,4);
          ctx.strokeStyle = '#151a17';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + (mark.until - performance.now()) * 0.001, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = roomy ? 'bold 13px monospace' : 'bold 12px monospace';
        const width = Math.ceil(ctx.measureText(mark.label).width) + 14;
        const box = placePlate(p,width,tagHeight,18,screen,blocked,centers);
        if (box) {
          blocked.push(box);
          ctx.fillStyle = '#131817';
          ctx.fillRect(box.x,box.y,width,box.h);
          ctx.fillStyle = '#ffe8ab';
          ctx.fillText(mark.label,box.x+7,box.y+box.h/2+4);
        }
      }
    }

    // 3. Right-Click-Drag Tactical Facing & Cover Readout Tag
    if (this._rightDrag && state?.phase !== 'deploy') {
      const rd = this._rightDrag;
      const x=rd.destination?.x ?? rd.anchorX, z=rd.destination?.z ?? rd.anchorZ;
      const scr = this.worldToScreen(x,this._surfaceY(x,z)+1.5,z);
      if (rd.warning && rd.destination) {
        const origin=this.worldToScreen(rd.anchorX,Math.max(0,this._surfaceY(rd.anchorX,rd.anchorZ))+.35,rd.anchorZ);
        const destPt=this.worldToScreen(x,this._surfaceY(x,z)+.35,z);
        ctx.save();
        if (origin.visible && destPt.visible) {
          ctx.beginPath(); ctx.moveTo(origin.x,origin.y); ctx.lineTo(destPt.x,destPt.y);
          ctx.strokeStyle='#ffbf64'; ctx.lineWidth=2; ctx.setLineDash([5,4]); ctx.stroke();
          ctx.setLineDash([]);
        }
        if (origin.visible) {
          ctx.strokeStyle='#ff8f73'; ctx.lineWidth=2;
          ctx.beginPath();
          ctx.moveTo(origin.x-5,origin.y-5); ctx.lineTo(origin.x+5,origin.y+5);
          ctx.moveTo(origin.x+5,origin.y-5); ctx.lineTo(origin.x-5,origin.y+5);
          ctx.stroke();
        }
        if (destPt.visible) {
          ctx.strokeStyle='rgba(12,18,16,0.85)'; ctx.lineWidth=4.5;
          ctx.beginPath(); ctx.arc(destPt.x,destPt.y,8.5,0,Math.PI*2); ctx.stroke();
          ctx.strokeStyle='#ffd178'; ctx.lineWidth=2;
          ctx.beginPath(); ctx.arc(destPt.x,destPt.y,8.5,0,Math.PI*2); ctx.stroke();
          ctx.fillStyle='#ffbf64';
          ctx.beginPath(); ctx.arc(destPt.x,destPt.y,2.8,0,Math.PI*2); ctx.fill();
        }
        ctx.restore();
      }
      if (scr.visible) {
        const highCount = (rd.coverSpots || []).filter((s) => (s.coverQuality || s.quality) === 'high').length;
        const medCount = (rd.coverSpots || []).filter((s) => (s.coverQuality || s.quality) === 'medium').length;
        const deg = Math.round(((THREE.MathUtils.radToDeg(rd.facingYaw) % 360) + 360) % 360);
        const baseWarn = rd.dragLabel || rd.warning?.toUpperCase();
        const facing = baseWarn
          ? (rd.dragged && !rd.blocked ? `${baseWarn} · HDG ${deg}°` : baseWarn)
          : rd.buildingId
            ? (isPostId(rd.buildingId) ? 'WATCH PERIMETER · ' : 'WATCH WINDOWS · ') + deg + '°'
            : highCount > 0
              ? `COVER: HIGH (${highCount}) · HDG ${deg}°`
              : medCount > 0
                ? `COVER: MEDIUM (${medCount}) · HDG ${deg}°`
                : `OPEN GROUND · HDG ${deg}°`;
        const txt = rd.travel && !baseWarn ? facing+' · '+rd.travel : facing;
        ctx.font = roomy ? '700 13px ui-monospace, monospace' : '700 12px ui-monospace, monospace';
        const tw = Math.ceil(ctx.measureText(txt).width) + 16;
        const box = placePlate(scr,tw,tagHeight,12,screen,blocked,centers);
        if (box) {
          ctx.fillStyle = 'rgba(12, 18, 16, 0.92)';
          ctx.fillRect(box.x,box.y,tw,box.h);
          ctx.strokeStyle = rd.warning ? '#ffbf64' : highCount > 0 || rd.buildingId ? '#32f084' : medCount > 0 ? '#f5b82e' : '#e07a48';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(box.x,box.y,tw,box.h);
          ctx.fillStyle = '#eef6f0';
          ctx.fillText(txt,box.x+8,box.y+box.h/2+4);
        }
      }
    }

    // 4. Left-Click & Drag Tactical Box-Selection Marquee
    if (this._leftDrag?.active && !this._leftDrag.deployUnitId) {
      const ld = this._leftDrag;
      const x = Math.min(ld.startX, ld.curX);
      const y = Math.min(ld.startY, ld.curY);
      const w = Math.abs(ld.curX - ld.startX);
      const h = Math.abs(ld.curY - ld.startY);
      ctx.fillStyle = 'rgba(242, 191, 48, 0.14)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(246, 204, 72, 0.92)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
    }

    ctx.restore();
  }

  // ============================================================================
  // MODERN RTT CAMERA CONTROLS, BOX-SELECTION & RIGHT-CLICK-DRAG ORDERS
  // ============================================================================

  _emitDeployAim(rd, active) {
    if (!rd.deploy) return;
    this.callbacks.onDeployAim?.({
      active, x: rd.anchorX, z: rd.anchorZ, facingYaw: rd.facingYaw,
      dragged: rd.dragged, buildingId: rd.buildingId, friendlyUnitId: rd.friendlyUnitId
    });
  }

  _emitDeployDrag(ld, phase, e) {
    const hit = this.screenToWorld(e.clientX, e.clientY);
    const target = this._pickUnitAtScreen(ld.curX, ld.curY, false, ld.deployUnitId);
    const friendly = target?.faction === this.playerFaction ? target : null;
    const building = this._pickBuildingAtWorld(hit.x, hit.z);
    this.callbacks.onDeployDrag?.({
      phase, unitId: ld.deployUnitId, x: hit.x, z: hit.z,
      buildingId: building?.id || null, friendlyUnitId: friendly?.id || null
    });
  }

  cancelGesture() {
    const drag = this._panDrag || this._leftDrag || this._rightDrag;
    if (!drag) return false;
    this._redraw = true;
    this._leftDrag = this._rightDrag = this._panDrag = null;
    if (drag.deployUnitId) this.callbacks.onDeployDrag?.({ phase:'cancel', unitId:drag.deployUnitId });
    if (drag.deploy) this._emitDeployAim(drag, false);
    if (this.canvas.hasPointerCapture?.(drag.pointerId)) this.canvas.releasePointerCapture(drag.pointerId);
    this._updateRightDragGizmos();
    return true;
  }

  _bindInputEvents() {
    this._onContextMenu = (e) => {
      e.preventDefault();
      // A chorded right button during left capture has no second pointerdown.
      if (this.strafeAnchor) this.callbacks.onRightClickOrder?.({cancelTargeting:true});
    };

    this._onPointerDown = (e) => {
      if (this.inMenu || this.suspended) return;
      if (e.isPrimary === false) return;
      if (this.cancelGesture()) return;
      this.canvas.focus?.({ preventScroll: true });
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      // Middle-mouse OR Alt+Left-Drag camera pan
      if (this.exploring || e.button === 1 || (e.button === 0 && e.altKey)) {
        e.preventDefault();
        this.followId = null;
        this._desiredCamTarget.copy(this.camTarget);
        this._panDrag = { rotate:this.exploring && e.button===2, pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
        this.canvas.setPointerCapture?.(e.pointerId);
        return;
      }

      // Left-button: targeting click OR single/box unit selection
      if (e.button === 0) {
        if (this.targetingMode) {
          const hit = this.screenToWorld(e.clientX, e.clientY);
          const attack = this.targetingMode === 'FIRE' || this.targetingMode === 'ASSAULT' || this.targetingMode === 'ATTACK_MOVE';
          const pickedUnit = attack ? this._pickUnitAtScreen(lx, ly, true) : null;
          if (this.targetingMode==='OFFMAP_STRAFE') return this.callbacks.onStrafePress(e,hit);
          if (this.targetingMode.startsWith('OFFMAP_')) Object.assign(hit,MapData.clampToMap(hit.x,hit.z));
          const pickedBldg = this.targetingMode === 'ASSAULT' && pickedUnit?.unitData.garrisonBuildingId ?
            garrisonSite(this._latestState,pickedUnit.unitData.garrisonBuildingId) :
            this.targetingMode !== 'FIRE' && this._pickBuildingAtWorld(hit.x,hit.z);
          this.callbacks.onWorldClick?.({
            x: pickedUnit?.unitData.x ?? hit.x,
            y: hit.y,
            z: pickedUnit?.unitData.z ?? hit.z,
            targetingMode: this.targetingMode,
            targetUnitId: pickedUnit?.id || null,
            buildingId: pickedBldg?.id || null,
            targetBuildingId: pickedBldg?.id || null,
            shiftKey: e.shiftKey
          });
          return;
        }

        // Lock a click to what was under the cursor at press time. Fast
        // vehicles can travel past their own plate before pointerup.
        const picked = this._pickUnitAtScreen(lx, ly);
        this._leftDrag = {
          picked,
          deployUnitId: this._latestState?.phase === 'deploy' && !e.shiftKey &&
            picked && picked.faction === this.playerFaction && !picked.unitData?.isConvoy ? picked.id : null,
          pointerId: e.pointerId,
          startX: lx,
          startY: ly,
          curX: lx,
          curY: ly,
          active: false,
          shiftKey: e.shiftKey
        };
        this.canvas.setPointerCapture?.(e.pointerId);
        return;
      }

      // Right-button: cancel targeting mode OR begin Right-Click-Drag Cover & Armor Facing Preview!
      if (e.button === 2) {
        e.preventDefault();
        if (this.targetingMode) {
          this.callbacks.onRightClickOrder?.({
            x: this._hoverWorld.x,
            z: this._hoverWorld.z,
            cancelTargeting: true
          });
          return;
        }

        if (![...this.selectedUnitIds].some(id => this._unitRecords.get(id)?.faction === this.playerFaction)) {
          this.callbacks.onEmptyOrder?.();
          return;
        }
        const hit = this.screenToWorld(e.clientX, e.clientY);
        const enemyUnit = this._pickUnitAtScreen(lx, ly, true);
        const pickedAny = !enemyUnit && this._pickUnitAtScreen(lx, ly, false);
        const friendlyUnit = pickedAny && pickedAny.faction === this.playerFaction ? pickedAny : null;
        const carrier = friendlyUnit?.unitData?.seats > 0 ? friendlyUnit.unitData : null;
        const bldg = !enemyUnit && !carrier && this._pickBuildingAtWorld(hit.x, hit.z);
        const anchor = enemyUnit?.unitData || carrier || bldg;
        if (anchor) {
          // Aim at the unit or structure behind a projected label or roof.
          hit.x = anchor.x;
          hit.z = anchor.z;
          hit.y = this._surfaceY(hit.x, hit.z);
        }
        const defaultYaw = this._computeDefaultOrderYaw(hit.x, hit.z);
        const selCount = Math.max(1, this._getSelectedSoldierOrUnitCount());

        this._rightDrag = {
          pointerId: e.pointerId,
          startX: lx,
          startY: ly,
          anchorX: hit.x,
          anchorY: hit.y,
          anchorZ: hit.z,
          curX: hit.x,
          curZ: hit.z,
          facingYaw: defaultYaw,
          targetUnitId: enemyUnit?.id || null,
          friendlyUnitId: friendlyUnit?.id || null,
          deploy: this._latestState?.phase === 'deploy',
          buildingId: bldg?.id || null,
          coverSpots: this._computeCoverSpots(hit.x, hit.z, defaultYaw, selCount),
          dragged: false,
          shiftKey: e.shiftKey
        };
        const rd=this._rightDrag;
        if (this._latestState?.phase==='battle' && !anchor) {
          const group=this._latestState.units.filter(u=>this.selectedUnitIds.has(u.id) && u.faction===this.playerFaction && u.alive);
          // Drag is precise even at the centre of a flag. Keep the original
          // mouse anchor for yaw and place the facing cone at the legal stop.
          const move=movementPreview(this._latestState,group,'MOVE',hit,this.plannedOrders,e.shiftKey,defaultYaw);
          if (move && !move.warning && move.destination) rd.travel=move.detail;
          if (move?.warning || (move && !move.destination)) {
            rd.destination=move.destination;
            rd.warning=move.warning || move.label;
            rd.dragLabel=move.dragLabel;
            rd.snapKind=move.snapKind;
            rd.blocked=!move.destination;
            rd.coverSpots=[];
          }
        }
        this._updateRightDragGizmos();
        this._emitDeployAim(this._rightDrag, true);
        this.canvas.setPointerCapture?.(e.pointerId);
      }
    };

    this._onPointerMove = (e, releasing = false) => {
      if (this.inMenu || this.suspended) return;
      const drag = this._panDrag || this._leftDrag || this._rightDrag;
      if (drag ? drag.pointerId !== e.pointerId : e.target !== this.canvas) return;
      this._redraw = true;
      if (!this.exploring) this._pointer = { x: e.clientX, y: e.clientY };
      this._shiftHeld=!!e.shiftKey;
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      if (this._panDrag) {
        const dx = e.clientX - this._panDrag.lastX;
        const dy = e.clientY - this._panDrag.lastY;
        this._panDrag.lastX = e.clientX;
        this._panDrag.lastY = e.clientY;
        if (this._panDrag.rotate) {
          this._desiredYaw -= dx * .007;
          return;
        }
        const before = this.screenToWorld(e.clientX - dx, e.clientY - dy);
        const after = this.screenToWorld(e.clientX, e.clientY);
        this.focusWorldPos(this._desiredCamTarget.x + before.x - after.x,
          this._desiredCamTarget.z + before.z - after.z);
        return;
      }

      if (this.exploring) return;
      if (this._leftDrag) {
        const ld = this._leftDrag;
        ld.curX = lx;
        ld.curY = ly;
        if ((lx - ld.startX) ** 2 + (ly - ld.startY) ** 2 >= 49) ld.active = true;
        if (!releasing && ld.active && ld.deployUnitId) this._emitDeployDrag(ld, 'move', e);
        return;
      }

      if (this._rightDrag) {
        const hit = this.screenToWorld(e.clientX, e.clientY);
        this._rightDrag.curX = hit.x;
        this._rightDrag.curZ = hit.z;
        const vx = hit.x - this._rightDrag.anchorX;
        const vz = hit.z - this._rightDrag.anchorZ;
        // Screen-space threshold works at both aerial and ground-level zoom.
        if (Math.hypot(lx - this._rightDrag.startX, ly - this._rightDrag.startY) > 6 && vx*vx + vz*vz > .01) {
          this._rightDrag.dragged = true;
          this._rightDrag.facingYaw = Math.atan2(vx, vz);
          const selCount = Math.max(1, this._getSelectedSoldierOrUnitCount());
          this._rightDrag.coverSpots = this._rightDrag.warning ? [] : this._computeCoverSpots(
            this._rightDrag.anchorX,
            this._rightDrag.anchorZ,
            this._rightDrag.facingYaw,
            selCount
          );
        }
        this._updateRightDragGizmos();
        if (!releasing) this._emitDeployAim(this._rightDrag, true);
        return;
      }

      this._updateHover(e.clientX, e.clientY, lx, ly);
    };

    this._updateHover = (x, y, lx, ly) => {
      const hit = this.screenToWorld(x, y);
      const attack = this.targetingMode === 'FIRE' || this.targetingMode === 'ASSAULT' || this.targetingMode === 'ATTACK_MOVE';
      const hoverUnit = !this.targetingMode || attack ? this._pickUnitAtScreen(lx,ly,attack) : null;
      const hoverBldg = this._pickBuildingAtWorld(hit.x, hit.z);
      this.canvas.style.cursor = this.targetingMode ? 'crosshair' : hoverUnit ? 'pointer' : 'default';
      const changedBuilding = this._hoverWorld.buildingId !== (hoverBldg?.id || null);
      const changedUnit = this._hoverWorld.hoverUnitId !== (hoverUnit?.id || null);
      this._hoverWorld = {
        x: hit.x,
        y: hit.y,
        z: hit.z,
        terrainType: getTerrainKind(hit.x, hit.z),
        elevation: hit.y,
        hoverUnitId: hoverUnit?.id || null,
        friendlyUnitId: hoverUnit && hoverUnit.faction === this.playerFaction ? hoverUnit.id : null,
        screenX: lx, screenY: ly, localX: lx, localY: ly, clientX: x, clientY: y, left: false,
        buildingId: hoverBldg?.id || null
      };
      this._updateTargetingGizmo();
      if (changedBuilding && this._latestState) this._syncBuildingsAndForests(this._latestState);
      // Avoid rewriting the coordinate HUD every rendered frame on a stationary aim.
      const cellX = Math.round(hit.x), cellZ = Math.round(hit.z);
      if (changedUnit || changedBuilding || this._hoverCellX !== cellX || this._hoverCellZ !== cellZ) {
        this._hoverCellX = cellX;
        this._hoverCellZ = cellZ;
        this.callbacks.onHoverWorld?.(this._hoverWorld);
      }
    };

    this._onPointerUp = (e) => {
      const drag = this._panDrag || this._leftDrag || this._rightDrag;
      if (!drag || drag.pointerId !== e.pointerId) return;
      this._redraw = true;
      if (this.inMenu || this.suspended) { this.cancelGesture(); return; }
      if (this._leftDrag || this._rightDrag) this._onPointerMove(e, true);
      if (this.canvas.hasPointerCapture?.(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      if (this._panDrag && (this.exploring || e.button === 1 || e.button === 0)) {
        this._panDrag = null;
        return;
      }

      if (this._leftDrag && e.button === 0) {
        const ld = this._leftDrag;
        this._leftDrag = null;

        if (ld.active && ld.deployUnitId) {
          this._emitDeployDrag(ld, 'drop', e);
        } else if (ld.active) {
          // Box-select units inside screen marquee
          const minX = Math.min(ld.startX, ld.curX);
          const maxX = Math.max(ld.startX, ld.curX);
          const minY = Math.min(ld.startY, ld.curY);
          const maxY = Math.max(ld.startY, ld.curY);
          const ownHits = [];
          for (const rec of this._unitRecords.values()) {
            if (!rec.root.visible || rec.isDead || !rec.unitData || rec.faction !== this.playerFaction) continue;
            const inside = this._unitTouches(rec, (x,y) =>
              x >= minX-3 && x <= maxX+3 && y >= minY-3 && y <= maxY+3);
            if (inside || this._plateHits.some(h => h.rec === rec &&
                h.x + h.w/2 >= minX && h.x + h.w/2 <= maxX &&
                h.y + h.h/2 >= minY && h.y + h.h/2 <= maxY)) ownHits.push(rec.id);
          }
          this.callbacks.onSelectUnits?.(ownHits, {
            additive: e.shiftKey || ld.shiftKey,
            toggle: false,
            box: true
          });
        } else {
          const picked = ld.picked;
          if (picked && (!picked.root.visible || picked.isDead || this._unitRecords.get(picked.id) !== picked)) return;
          if (picked) {
            this.callbacks.onSelectUnits?.([picked.id], {
              additive: e.shiftKey || ld.shiftKey,
              toggle: e.shiftKey || ld.shiftKey,
              box: false
            });
          } else if (!e.shiftKey && !ld.shiftKey) {
            this.callbacks.onSelectUnits?.([], { additive: false, toggle: false, box: false });
          }
        }
        return;
      }

      if (this._rightDrag && e.button === 2) {
        const rd = this._rightDrag;
        this._rightDrag = null;
        this._updateRightDragGizmos();
        this._emitDeployAim(rd, false);

        this.callbacks.onRightClickOrder?.({
          x: rd.anchorX,
          y: rd.anchorY,
          z: rd.anchorZ,
          facingYaw: rd.dragged ? rd.facingYaw : undefined,
          targetUnitId: rd.targetUnitId,
          friendlyUnitId: rd.friendlyUnitId,
          buildingId: rd.buildingId,
          targetBuildingId: rd.buildingId,
          coverSpots: rd.coverSpots,
          queue: Boolean(e.shiftKey || rd.shiftKey),
          wasDragged: rd.dragged
        });
      }
    };

    // Double-Click selects all visible friendly units of the same type on screen!
    this._onDblClick = (e) => {
      if (this.exploring || this.inMenu || this.suspended || this.targetingMode) return;
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const picked = this._pickUnitAtScreen(lx, ly, false);
      if (!picked || !picked.unitData) return;

      const targetType = picked.unitData.typeId || picked.modelKey;
      const targetFac = picked.faction;
      const W = this._viewW || 960;
      const H = this._viewH || 600;
      const sameTypeIds = [];

      for (const rec of this._unitRecords.values()) {
        if (!rec.root.visible || rec.isDead || rec.faction !== targetFac || !rec.unitData) continue;
        const t = rec.unitData.typeId || rec.modelKey;
        if (t !== targetType) continue;
        const center = rec.displayCenter || rec.root.position;
        const scr = this.worldToScreen(center.x, center.y + 1.0, center.z);
        if (scr.visible && scr.x >= 0 && scr.x <= W && scr.y >= 0 && scr.y <= H) {
          sameTypeIds.push(rec.id);
        }
      }
      if (sameTypeIds.length > 0) {
        this.callbacks.onSelectUnits?.(sameTypeIds, {
          additive: e.shiftKey,
          toggle: false,
          doubleClick: true
        });
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      if (this.inMenu || this.suspended) return;
      const following = this.followId;
      const amount = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this._viewH : 1);
      const height = clamp(this._desiredCamHeight * Math.exp(clamp(amount * 0.0017, -0.36, 0.36)), 9,
        following ? 815 : Math.max(this._cameraCeiling(), this._desiredCamHeight));
      if (following && this._followRig?.id === following) {
        this._desiredCamHeight = this._followRig.manual = height;
        this._redraw = true;
        return;
      }
      const point = this.screenToWorld(e.clientX, e.clientY);
      // Multiple wheel events may arrive before the camera advances. Use
      // the rendered scale for each delta, never the already queued scale.
      const k = (this._desiredCamHeight - height) / this.camHeight;
      this.focusWorldPos(this._desiredCamTarget.x + (point.x - this.camTarget.x) * k,
        this._desiredCamTarget.z + (point.z - this.camTarget.z) * k, height);
      this.followId = following;
    };

    this._onKeyDown = (e) => {
      if (e.key==='Shift') this._shiftHeld=true;
      if (e.defaultPrevented || this.inMenu || this.suspended) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      // Plain WASD (without Shift/Ctrl/Alt so tactical Shift+WASD hotkeys never pan!) + Arrow keys
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === '[' || k === ']' || (k === 'n' && e.shiftKey)) {
        if (!e.repeat && this.renderStyle !== 'cc2') {
          this._desiredYaw = k === 'n' ? 0 : this._desiredYaw + (k === ']' ? 1 : -1) * Math.PI / 8;
        }
        return;
      }
      if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
        e.preventDefault();
        this._keys.add(k);
      } else if (!e.repeat && !e.shiftKey && (k === 'w' || k === 'a' || k === 's' || k === 'd')) {
        this._keys.add(k);
      }
    };

    this._onKeyUp = (e) => {
      if (e.key==='Shift') this._shiftHeld=false;
      const k = e.key.toLowerCase();
      this._keys.delete(k);
    };

    this._onBlur = () => {
      this._shiftHeld=false;
      this._keys.clear();
      this.cancelGesture();
      this._onPointerLeave();
    };
    this._onPointerLeave = () => {
      this.supportAim = null;
      this._pointer = null;
      this.canvas.style.cursor = this.targetingMode ? 'crosshair' : 'default';
      const { hoverUnitId, friendlyUnitId, buildingId } = this._hoverWorld;
      if (hoverUnitId || friendlyUnitId || buildingId || this._hoverCellX != null) {
        this._hoverWorld = { ...this._hoverWorld, hoverUnitId:null, friendlyUnitId:null, buildingId:null, left:true };
        if (buildingId && this._latestState) this._syncBuildingsAndForests(this._latestState);
        this.callbacks.onHoverWorld?.(this._hoverWorld);
      }
      this._hoverCellX = this._hoverCellZ = null;
      this._targetRingGroup.visible = false;
      this._redraw = true;
    };

    this.canvas.addEventListener('contextmenu', this._onContextMenu);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('dblclick', this._onDblClick);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('pointercancel', this._onBlur);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return this._ndcToWorld(((clientX - rect.left) / w) * 2 - 1, 1 - ((clientY - rect.top) / h) * 2);
  }

  _ndcToWorld(ndcX, ndcY) {
    this._ndc.set(ndcX, ndcY);
    this._raycaster.setFromCamera(this._ndc, this.activeCamera);

    const bounds = getMapBounds();
    const ray = this._raycaster.ray;
    const hit = new THREE.Vector3();

    // Terrain raymarch + 6-step binary bisection against this._surfaceY(x, z):
    // pixel-accurate on Laurel Gate +22m/+38m escarpments as well as flat maps & bridge decks.
    if (ray.direction.y < -1e-4) {
      // The hillside station spans +53 to -15 m, and the estate keep rises to +34.
      const highRelief = isLaurelGate || !landscapeId;
      const maxH = !landscapeId ? 56 : isLaurelGate ? 54 : 22;
      const minH = landscapeId ? -4 : -17;
      const tTop = (maxH - ray.origin.y) / ray.direction.y;
      const tBot = (minH - ray.origin.y) / ray.direction.y;
      const tStart = Math.max(0.5, Math.min(tTop, tBot));
      const tEnd = Math.max(tStart + 1.0, Math.max(tTop, tBot));
      const steps = highRelief ? 40 : 16;
      const dt = (tEnd - tStart) / steps;
      let prevT = tStart;
      let prevDiff = (ray.origin.y + ray.direction.y * prevT) - this._surfaceY(
        clamp(ray.origin.x + ray.direction.x * prevT, bounds.minX, bounds.maxX),
        clamp(ray.origin.z + ray.direction.z * prevT, bounds.minZ, bounds.maxZ)
      );
      let found = false;
      let lo = prevT;
      let hi = tEnd;
      if (prevDiff <= 0) {
        lo = hi = prevT;
        found = true;
      } else {
        for (let i = 1; i <= steps; i++) {
          const t = tStart + dt * i;
          const rx = ray.origin.x + ray.direction.x * t;
          const ry = ray.origin.y + ray.direction.y * t;
          const rz = ray.origin.z + ray.direction.z * t;
          const surfY = this._surfaceY(clamp(rx, bounds.minX, bounds.maxX), clamp(rz, bounds.minZ, bounds.maxZ));
          const diff = ry - surfY;
          if (diff <= 0) {
            lo = prevT;
            hi = t;
            found = true;
            break;
          }
          prevT = t;
          prevDiff = diff;
        }
      }
      if (found) {
        for (let b = 0; b < 6; b++) {
          const mid = (lo + hi) * 0.5;
          const rx = ray.origin.x + ray.direction.x * mid;
          const ry = ray.origin.y + ray.direction.y * mid;
          const rz = ray.origin.z + ray.direction.z * mid;
          const surfY = this._surfaceY(clamp(rx, bounds.minX, bounds.maxX), clamp(rz, bounds.minZ, bounds.maxZ));
          if (ry - surfY <= 0) hi = mid;
          else lo = mid;
        }
        const tHit = (lo + hi) * 0.5;
        hit.copy(ray.origin).addScaledVector(ray.direction, tHit);
      } else {
        this._groundPlane.constant = -this.camTarget.y;
        if (!ray.intersectPlane(this._groundPlane, hit)) {
          return { x: this.camTarget.x, y: this.camTarget.y, z: this.camTarget.z };
        }
      }
    } else {
      this._groundPlane.constant = -this.camTarget.y;
      if (!ray.intersectPlane(this._groundPlane, hit)) {
        return { x: this.camTarget.x, y: this.camTarget.y, z: this.camTarget.z };
      }
    }

    const cx = clamp(hit.x, bounds.minX + 4, bounds.maxX - 4);
    const cz = clamp(hit.z, bounds.minZ + 4, bounds.maxZ - 4);
    return { x: cx, y: this._surfaceY(cx, cz), z: cz };
  }

  // Test actual visible squad members and the length of the hull, not
  // just the invisible simulation pivot a few metres behind cover.
  _unitTouches(rec, test) {
    const root = rec.root.position;
    const point = (x,y,z) => {
      const screen = this.worldToScreen(x,y,z);
      return screen.visible && test(screen.x, screen.y);
    };
    const center = rec.displayCenter || root;
    if (point(center.x,center.y+1,center.z)) return true;
    if (rec.piece && !rec.unitData.abandoned && point(root.x,root.y+1,root.z)) return true;
    if (rec.isVehicle) {
      const x = Math.sin(rec.visualHullYaw)*2.5, z = Math.cos(rec.visualHullYaw)*2.5;
      return point(root.x+x,root.y+1,root.z+z) || point(root.x-x,root.y+1,root.z-z);
    }
    return rec.soldierSlots.some(slot => {
      const p = slot.position;
      return slot.visible && point(root.x+p.x,root.y+p.y+.9,root.z+p.z);
    });
  }

  _pickUnitAtScreen(localX, localY, enemiesOnly = false, ignoreId = null) {
    // A contact without a sightline is not an inspectable enemy squad.
    const canPick = rec => (!enemiesOnly && (!rec.unitData?.entranceContact || rec.faction===this.playerFaction)) ||
      visibleEnemy(this.playerFaction,rec.unitData);
    let best = null;
    for (const plate of this._plateHits) {
      const {rec, x, y, w, h} = plate;
      if (rec.id === ignoreId) continue;
      if (rec.root.visible && !rec.isDead && canPick(rec) &&
          localX >= x && localX <= x + w && localY >= y && localY <= y + h) return rec;
    }
    let bestDistSq = 24 * 24;

    for (const rec of this._unitRecords.values()) {
      if (rec.id === ignoreId || !rec.root.visible || rec.isDead || !rec.unitData) continue;
      if (!canPick(rec)) continue;
      const bias = !enemiesOnly && rec.faction === this.playerFaction ? .85 : 1;
      this._unitTouches(rec, (x,y) => {
        const score = ((x-localX)**2 + (y-localY)**2) * bias;
        if (score < bestDistSq) { bestDistSq = score; best = rec; }
        return false;
      });
    }
    return best;
  }

  _pickBuildingAtWorld(wx, wz) {
    const post=this._latestState?.fieldPosts?.find(p=>isInsideBuilding(p,wx,wz,.3));
    if (post) return post;
    const buildings = this._latestState?.buildings || MapData.INITIAL_BUILDINGS || [];
    // screenToWorld has already established the pointer ray. Test the actual
    // envelope as well as the footprint, especially at low camera angles.
    for (const b of buildings) {
      if (b.garrisonable === false || b.state === 'rubbled' || b.rubbled) continue;
      const c = Math.abs(Math.cos(b.rotY || 0)), s = Math.abs(Math.sin(b.rotY || 0));
      const hw = (b.width * c + b.depth * s) * .5 + .75;
      const hd = (b.depth * c + b.width * s) * .5 + .75;
      const y = getSurfaceY(b.x, b.z);
      this._pickBox.min.set(b.x - hw, y, b.z - hd);
      this._pickBox.max.set(b.x + hw, y + b.height, b.z + hd);
      if (this._raycaster.ray.intersectsBox(this._pickBox) ||
          (Math.abs(wx - b.x) <= hw && Math.abs(wz - b.z) <= hd)) {
        return b;
      }
    }
    return null;
  }

  _computeDefaultOrderYaw(destX, destZ) {
    let sumX = 0;
    let sumZ = 0;
    let count = 0;
    for (const id of this.selectedUnitIds) {
      const rec = this._unitRecords.get(id);
      if (rec && !rec.isDead) {
        sumX += rec.root.position.x;
        sumZ += rec.root.position.z;
        count++;
      }
    }
    if (count === 0) return this.playerFaction === 'orelia' ? Math.PI : 0;
    const dx = destX - sumX / count;
    const dz = destZ - sumZ / count;
    if (dx * dx + dz * dz < 1.0) return this.playerFaction === 'orelia' ? Math.PI : 0;
    return Math.atan2(dx, dz);
  }

  _getSelectedSoldierOrUnitCount() {
    let total = 0;
    for (const id of this.selectedUnitIds) {
      const rec = this._unitRecords.get(id);
      if (!rec || rec.isDead) continue;
      if (rec.isVehicle) total += 1;
      else {
        const alive = (rec.unitData?.soldiers || []).filter((s) => s.alive !== false).length;
        total += Math.min(6, Math.max(2, alive || 4));
      }
      if (total >= 10) return 10;
    }
    return clamp(total || 4, 1, 10);
  }

  // ============================================================================
  // PUBLIC CAMERA, STYLE & LIFECYCLE API
  // ============================================================================

  setConditions(options) { this.environment?.set(options); }

  setRenderStyle(style) {
    const next = style === 'cc2' ? 'cc2' : 'pbr';
    if (this.renderStyle === next && this.activeCamera) {
      return this.renderStyle;
    }
    this.renderStyle = next;
    const isCC2 = next === 'cc2';
    this.activeCamera = isCC2 ? this.orthoCamera : this.perspCamera;

    if (this.isWebGL) {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMappingExposure = isCC2 ? 1.06 : 1.0;
    }
    if (this.sun?.shadow) {
      this.sun.shadow.radius = isCC2 ? 1.0 : 1.8;
    }
    this.sun.intensity = isLaurelGate ? (isCC2 ? 2.48 : 2.7) : (isCC2 ? 2.42 : 2.6);
    this.hemiLight.intensity = isLaurelGate ? (isCC2 ? 0.52 : 0.66) : (isCC2 ? 0.44 : 0.56);
    if (this.bloomPass) {
      this.bloomPass.strength = isCC2 ? 0.16 : 0.22;
    }
    this.scene.background.setHex(isCC2 ? 0x1b211d : isLaurelGate ? 0x222c36 : 0x181e24);
    if (this.scene.fog) this.scene.fog.color.setHex(isCC2 ? 0x1b211d : isLaurelGate ? 0x7b8fa1 : 0xb7b4a6);

    this.environment?.styleChanged();
    this._updateCameraTransform();
    this.resize();
    return this.renderStyle;
  }

  getRenderStyle() {
    return this.renderStyle;
  }

  setDeployPreview(preview) {
    const previous = this._deployPreview?.buildingId ?? null;
    this._deployPreview = preview ? { ...preview } : null;
    this._redraw = true;
    if (previous !== (this._deployPreview?.buildingId ?? null) && this._latestState) {
      this._syncBuildingsAndForests(this._latestState);
    }
  }

  setTransportHover(vehicleId, status) {
    this._redraw = true;
    if (!vehicleId) {
      this._transportHover = null;
      return;
    }
    const info = typeof status === 'string' ? {
      eligible: ['eligible', 'approach', 'embark'].includes(status),
      needsApproach: status === 'approach',
      reason: status === 'full' ? 'FULL' : null
    } : status;
    this._transportHover = { ...info, vehicleId, eligible: !!info?.eligible, needsApproach: !!info?.needsApproach };
  }

  setCutawayAll(flag) {
    this._redraw = true;
    this.cutawayAll = Boolean(flag);
    if (this._latestState) {
      this._syncBuildingsAndForests(this._latestState);
    }
    return this.cutawayAll;
  }

  getCutawayAll() {
    return this.cutawayAll;
  }

  acknowledgeOrder(x, z, label) {
    this._redraw = true;
    this._orderMark = { x, z, label, until: performance.now() + 1150 };
  }

  setMenu(open, liveCamera = false) {
    this.inMenu = open;
    this.liveCamera = liveCamera;
    this._redraw = true;
    this._onBlur();
    this.vlsGroup.visible = !open;
    this.hudCanvas.hidden = open;
    this.hudCanvas.style.visibility = open ? 'hidden' : 'visible';
    if (!open) this._orderMark = null;
  }

  setTargetingMode(mode) {
    this._redraw = true;
    this.cancelGesture();
    this.supportAim = null;
    this.targetingMode = mode || null;
    this._updateTargetingGizmo();
    if (this.canvas) {
      this.canvas.style.cursor = this.targetingMode ? 'crosshair' : 'default';
    }
  }

  setSelectedUnits(unitIds) {
    this._redraw = true;
    this.selectedUnitIds = new Set(Array.isArray(unitIds) ? unitIds : unitIds || []);
    for (const rec of this._unitRecords.values()) {
      const sel = this.selectedUnitIds.has(rec.id);
      rec.selected = sel;

    }
  }

  setPlayerFaction(faction) {
    if (faction === 'orelia' || faction === 'severia') {
      this.playerFaction = faction;
    }
  }

  setCoverSpotProvider(fn) {
    this._coverSpotProvider = typeof fn === 'function' ? fn : null;
  }

  _cameraCeiling() {
    if (this.exploring) return 1250;
    return this._latestState?.phase === 'deploy' ? 1250 : Math.max(550, this._desiredCamHeight);
  }

  focusWorldPos(x, z, height = null) {
    this.followId = null;
    const bounds = getMapBounds();
    const inset = hasSiverskRiver || this.exploring ? 0 : 20;
    const cx = clamp(Number(x) || 0, bounds.minX + inset, bounds.maxX - inset);
    const cz = clamp(Number(z) || 0, bounds.minZ + inset, bounds.maxZ - inset);
    this._desiredCamTarget.set(cx, getSurfaceY(cx, cz), cz);
    if (Number.isFinite(height)) {
      this._desiredCamHeight = clamp(height, 9, this._cameraCeiling());
    }
  }

  framePosition(x, z, height, yaw) {
    this._redraw = true;
    this.focusWorldPos(x, z, height);
    // The controller frames the initial formation before the first state sync.
    if (height > 550) this._desiredCamHeight = Math.min(height, 1250);
    this.camTarget.copy(this._desiredCamTarget);
    this.camHeight = this._desiredCamHeight;
    this._desiredYaw = yaw;
    this.camYaw = this.renderStyle === 'cc2' ? 0 : yaw;
    this._updateCameraTransform();
    this.activeCamera.updateMatrixWorld();
  }

  viewFootprint() {
    // Minimap polling follows HUD writes. The four viewport corners have
    // fixed normalized coordinates, so projecting them needs no DOM layout.
    return [this._ndcToWorld(-1, 1), this._ndcToWorld(1, 1),
      this._ndcToWorld(1, -1), this._ndcToWorld(-1, -1)];
  }

  getCameraFocus() {
    return {
      x: this.camTarget.x,
      y: this.camTarget.y,
      z: this.camTarget.z,
      height: this.camHeight,
      yaw: this.camYaw,
      renderStyle: this.renderStyle
    };
  }

  _nudgeCameraTarget(dx, dz) {
    this.followId = null;
    const bounds = getMapBounds();
    const c = Math.cos(this.camYaw), s = Math.sin(this.camYaw);
    const inset = hasSiverskRiver || this.exploring ? 0 : 18;
    const nx = clamp(this._desiredCamTarget.x + dx * c + dz * s, bounds.minX + inset, bounds.maxX - inset);
    const nz = clamp(this._desiredCamTarget.z + dz * c - dx * s, bounds.minZ + inset, bounds.maxZ - inset);
    this._desiredCamTarget.set(nx, getSurfaceY(nx, nz), nz);
  }

  _cameraPitch(height) {
    return this.renderStyle === 'cc2' ? THREE.MathUtils.degToRad(72)
      : this.camPitch - THREE.MathUtils.degToRad(11) * (1-THREE.MathUtils.smoothstep(height,9,25))
        + THREE.MathUtils.degToRad(21) * clamp((height - 70) / 240, 0, 1);
  }

  _frameFollow(follow, dt) {
    const unit = follow.unitData;
    let rig = this._followRig;
    if (rig?.id !== unit.id) {
      rig = this._followRig = {id:unit.id, base:this._desiredCamHeight, age:0};
    }
    const contacts = combatContacts(this._latestState,unit);
    const best = contacts[0]?.foe;
    if (best?.id !== rig.candidate) {
      rig.candidate = best?.id;
      rig.age = 0;
    }
    rig.age += dt;
    // Brief changes of aim should not drag the camera between opposite flanks.
    // After contact loss, hold the last composition, never track an unseen unit.
    if (!rig.target || rig.age >= (best ? .33 : .72)) rig.target = rig.candidate;
    const opponent = contacts.find(link => link.foe.id === rig.target)?.foe;
    if (!opponent && rig.target) return;
    this._desiredCamTarget.copy(follow.targetPos);
    this._desiredCamHeight = rig.manual ?? rig.base;
    if (!opponent) return;

    // Fit the two endpoints inside the playable part of the screen. The
    // near and far limits differ in perspective, especially at low altitude.
    const yaw = this.renderStyle === 'cc2' ? 0 : this.camYaw;
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const dx = opponent.x-unit.x, dz = opponent.z-unit.z;
    const along = Math.abs(dx*sx+dz*cz);
    const across = Math.abs(dx*cz-dz*sx);
    const aspect = this._viewW / this._viewH;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov*.5));
    const margin = 13 + Math.abs((opponent.y || 0) - (unit.y || 0));
    let height = Math.max(60,rig.base), offset = 0;
    for (let i=0; i<4; i++) {
      const angle = this._cameraPitch(height);
      const sin = Math.sin(angle), cos = this.renderStyle === 'cc2' ? 0 : Math.cos(angle);
      const far = .70*tan/(sin*(sin-.70*tan*cos));
      const near = .51*tan/(sin*(sin+.51*tan*cos));
      const depth = 1/sin-near*cos;
      height = clamp(Math.max(rig.base,(along+margin)/(near+far),
        (across+margin)/(2*.74*tan*aspect*depth)),22,815);
      offset = (far-near)*height*.5;
    }
    this._desiredCamHeight = rig.manual ?? height;
    // A deliberate wheel zoom takes precedence until Follow is re-enabled.
    // Bias toward the followed unit if the chosen scale cannot fit both.
    const fit = Math.min(1, this._desiredCamHeight / height);
    this._desiredCamTarget.x += (dx*.5 + sx*offset)*fit*fit;
    this._desiredCamTarget.z += (dz*.5 + cz*offset)*fit*fit;
    this._desiredCamTarget.y += ((opponent.y ?? unit.y) - unit.y)*.5*fit*fit;
  }

  // Intersect HUD-safe screen rays with the focus plane. The near edge
  // leaves room for the order tray and minimap. In overhead mode the
  // rays are parallel. Split the available span between the rotated map
  // axes so even a corner stays reachable when both limits engage.
  _fitSiverskCamera(pitch) {
    const bounds = getMapBounds();
    const tan = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * .5));
    const sin = Math.sin(pitch), cos = this.renderStyle === 'cc2' ? 0 : Math.cos(pitch);
    const distance = this.camHeight / sin;
    const w = this._viewW, h = this._viewH;
    // Use the HUD's cached panel bounds, never force layout on camera motion.
    let left = .85, top = .76;
    for (const panel of this.hudObstacles || []) {
      if (panel.x < .1*w && panel.h > .32*h)
        left = Math.min(left, Math.max(.35, 1-2*(panel.x+panel.w+16)/w));
      if (panel.y < .14*h && panel.w > .38*w)
        top = Math.min(top, Math.max(.28, 1-2*(panel.y+panel.h+16)/h));
    }
    const near = .43 * tan * distance / (sin + .43 * tan * cos);
    const far = top * tan * distance / (sin - top * tan * cos);
    const across = tan * this.perspCamera.aspect * (distance - near * cos);
    const margin = Math.max(far,near,across);
    if (Math.max(Math.abs(this.camTarget.x),Math.abs(this._desiredCamTarget.x))+margin < bounds.maxX &&
        Math.max(Math.abs(this.camTarget.z),Math.abs(this._desiredCamTarget.z))+margin < bounds.maxZ) return;
    const c = Math.cos(this.camYaw), s = Math.sin(this.camYaw);
    const limit = (right, back) => Math.min(across * (right<0 ? left : .85) / Math.abs(right),
      (back > 0 ? near : far) / Math.abs(back));
    const west = limit(-c,-s), east = limit(c,s), north = limit(s,-c), south = limit(-s,c);
    // Rotated views can reach two limits at once. Fit the four resulting
    // offsets into the usable rectangle, including the asymmetric depth.
    let scale = 1;
    for (const x of [-west,east]) for (const z of [-north,south]) {
      const back = x*s + z*c, right = x*c-z*s;
      scale = Math.max(scale, Math.abs(right)/(across*(right<0 ? left : .85)), back/near, -back/far);
    }
    const minX = bounds.minX + Math.min(bounds.width / 2, west/scale);
    const maxX = bounds.maxX - Math.min(bounds.width / 2, east/scale);
    const minZ = bounds.minZ + Math.min(bounds.depth / 2, north/scale);
    const maxZ = bounds.maxZ - Math.min(bounds.depth / 2, south/scale);
    for (const target of [this.camTarget, this._desiredCamTarget]) {
      const x = clamp(target.x, minX, maxX), z = clamp(target.z, minZ, maxZ);
      if (x !== target.x || z !== target.z) target.set(x, getSurfaceY(x,z), z);
    }
  }

  _updateCameraTransform() {
    // Shift only the briefing camera. The gate stays centered in the area
    // beside the orders, and normal aiming keeps a symmetric frustum.
    const gateway = isLaurelGate && this.liveCamera && this.inMenu && this._latestState?.phase === 'preview';
    const pitch = gateway ? THREE.MathUtils.degToRad(23) : this._cameraPitch(this.camHeight);
    if (gateway) {
      const w = this._viewW || 1920, h = this._viewH || 1080;
      const offset = -Math.min(w * .23, clamp(w * .35, 448, 640) / 2);
      if (this.perspCamera.view?.offsetX !== offset || !this.perspCamera.view.enabled ||
          this.perspCamera.view.fullWidth !== w || this.perspCamera.view.fullHeight !== h) {
        this.perspCamera.setViewOffset(w, h, offset, 0, w, h);
      }
    } else if (isLaurelGate && this.perspCamera.view?.enabled) {
      this.perspCamera.clearViewOffset();
    }
    // At full formation scale, widen the lens instead of lifting the camera
    // through the fog and far plane. Keep picking and both views in sync.
    const altitude = Math.min(this.camHeight, 550);
    const zoom = altitude / this.camHeight;
    if (this.perspCamera.zoom !== zoom) {
      this.perspCamera.zoom = zoom;
      this.perspCamera.updateProjectionMatrix();
    }
    if (hasSiverskRiver && !this.followId && !this.exploring) this._fitSiverskCamera(pitch);
    const horizBack = altitude / Math.tan(pitch);

    const camX = this.camTarget.x + Math.sin(this.camYaw) * horizBack;
    const camY = this.camTarget.y + altitude;
    const camZ = this.camTarget.z + Math.cos(this.camYaw) * horizBack;

    this.perspCamera.position.set(camX, camY, camZ);
    this.perspCamera.lookAt(this.camTarget);

    this.orthoCamera.position.set(camX, camY, camZ);
    this.orthoCamera.lookAt(this.camTarget);

    // Match orthographic frustum size 1:1 to perspective framing at camTarget distance
    const dist = Math.hypot(altitude, horizBack) / zoom;
    const frustumH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5));
    const aspect = (this._viewW || 960) / Math.max(1, this._viewH || 600);
    this.orthoCamera.top = frustumH * 0.5;
    this.orthoCamera.bottom = -frustumH * 0.5;
    this.orthoCamera.left = -frustumH * 0.5 * aspect;
    this.orthoCamera.right = frustumH * 0.5 * aspect;
    this.orthoCamera.updateProjectionMatrix();

    const detailHeight = sceneryHeight(this);
    if (this._propBatchHandle?.updateForCameraHeight(detailHeight)) {
      this._shadowCache?.invalidate?.();
    }
    if (this._treeImpostors?.updateForCameraHeight(detailHeight)) {
      this._shadowCache?.invalidate?.();
    }
    this._frameUbo?.update({
      elapsed: this._elapsed ?? 0,
      sunDir: this._sunDir,
      camHeight: this.camHeight,
      camPos: this.activeCamera?.position,
      zoom: this.activeCamera?.zoom ?? 1
    });

    this._updateShadowFrustum();
  }

  resize() {
    if (this._disposed || this.suspended) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;

    if (this.hudCanvas && this.hudCanvas.parentElement !== parent) {
      parent.appendChild(this.hudCanvas);
    }

    const rect = parent.getBoundingClientRect?.() || { width: 0, height: 0 };
    const rawW = Math.round(rect.width || parent.clientWidth || 0);
    const rawH = Math.round(rect.height || parent.clientHeight || 0);
    if ((rawW === 0 || rawH === 0) && !this._resizeRetry) {
      this._resizeRetry = true;
      requestAnimationFrame(() => {
        this._resizeRetry = false;
        if (!this._disposed) this.resize();
      });
      return;
    }

    const w = Math.max(320, rawW);
    const h = Math.max(240, rawH);
    this._viewW = w;
    this._viewH = h;

    const isCC2 = this.renderStyle === 'cc2';
    // The overhead view uses a smaller quantized buffer. Cap PBR at 3.6 MP.
    this._worldScale = worldScale(this);
    const pr = isCC2 ? 0.8 : this._worldScale * Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3600000 / (w * h)));
    const bufferSize = [w,h,pr,window.devicePixelRatio,isCC2].join('|');
    if (this._bufferSize === bufferSize) return;
    this._bufferSize = bufferSize;
    this._redraw = true;
    const bufW = Math.max(2, Math.floor(w * pr));
    const bufH = Math.max(2, Math.floor(h * pr));
    this._bufW = bufW;
    this._bufH = bufH;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);

    if (this.composer && this.isWebGL) {
      // Pass exact integer buffer dimensions (EffectComposer does not Math.floor width*pixelRatio!)
      this.composer.setPixelRatio(1);
      this.composer.setSize(bufW, bufH);
      this.bloomPass?.setSize(bufW, bufH);
    }

    this.canvas.style.imageRendering = isCC2 ? 'pixelated' : 'auto';

    if (this.hudCanvas) {
      const hudDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.hudCanvas.width !== Math.round(w * hudDpr)) this.hudCanvas.width = Math.round(w * hudDpr);
      if (this.hudCanvas.height !== Math.round(h * hudDpr)) this.hudCanvas.height = Math.round(h * hudDpr);
    }

    this.perspCamera.aspect = w / h;
    this.perspCamera.updateProjectionMatrix();
    this._updateCameraTransform();
  }

  // ============================================================================
  // MAIN 60 FPS ANIMATION, VFX SIMULATION & RENDER LOOP
  // ============================================================================

  _canDeferFrame(deltaMs) {
    if (this._redraw || this._transportHover || this._deployPreview || this._modelSettles?.length > 0) return false;
    // The briefing covers the world. Render changes to streamed assets once
    // and animate only when the player opens the live bridge camera.
    if (this.inMenu) return !this.liveCamera || deltaMs < 65;
    // Paused battles keep a 1 Hz safety refresh for streamed textures.
    // Input, camera damping and live scenes always run at display speed.
    const quietBattle = this._latestState?.phase === 'battle' && !this.targetingMode;
    const idleLimit = this.timeScale === 0 ? (quietBattle ? 1000 : 100) : this._latestState?.done ? 50 : 0;
    if (deltaMs >= idleLimit) return false;
    if (this._keys.size || this._leftDrag || this._panDrag || this._rightDrag) return false;
    if (this.rosterHoverId !== this._lastRosterHover || this.followId !== this._lastFollow) return false;
    const yaw = this.renderStyle === 'cc2' ? 0 : this._desiredYaw;
    return Math.abs(this.camHeight - this._desiredCamHeight) < .001 &&
      Math.abs(lerpAngle(this.camYaw,yaw,1) - this.camYaw) < .00001 &&
      this.camTarget.distanceToSquared(this._desiredCamTarget) < .000001;
  }

  _loop() {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    if (this._contextLost || this.suspended) return;
    const now = performance.now();
    const delta = now - this._lastTime;
    if (this._canDeferFrame(delta)) {
      this._wasDeferred = true;
      // Order acknowledgements, plate layout and planned routes are drawn
      // on a separate canvas. Keep them current without submitting the scene.
      if (this.timeScale === 0 && !this.inMenu && !this.exploring &&
          now - this._lastHudPaint >= 100) {
        this._renderHudOverlay();
        this._lastHudPaint = now;
      }
      return;
    }
    // A new pan after an idle pause must not inherit the idle interval.
    const cameraDt = clamp(delta * .001, 0, this._wasDeferred && !this.inMenu ? 1/60 : .075);
    // Resuming a stationary pause should not advance effects by time spent frozen.
    const dt = (this._latestState?.done ? clamp(delta * .001, 0, .075) : cameraDt) * (this.timeScale ?? 1);
    this._redraw = this._wasDeferred = false;
    this._lastTime = now;
    this._lastRosterHover = this.rosterHoverId;
    this._lastFollow = this.followId;
    this._elapsed += dt;
    if (this.environment?.dynamic) this.environment.update(this._elapsed);
    const t = this._elapsed;
    if (this._millRotor) this._millRotor.rotation.z = .61 - .32 * t;
    if (this._waterWheel) this._waterWheel.rotation.z = -.31 * t;
    if (this._modelSettles?.length) this._updateModelSettles(now);

    // 1. Smooth WASD / Arrow-Key Camera Panning & Zoom Damping
    if (this._keys.size > 0) {
      let kx = 0;
      let kz = 0;
      if (this._keys.has('w') || this._keys.has('arrowup')) kz -= 1;
      if (this._keys.has('s') || this._keys.has('arrowdown')) kz += 1;
      if (this._keys.has('a') || this._keys.has('arrowleft')) kx -= 1;
      if (this._keys.has('d') || this._keys.has('arrowright')) kx += 1;
      if (kx !== 0 || kz !== 0) {
        const invLen = 1 / Math.hypot(kx, kz);
        const panSpeed = clamp(this.camHeight * 1.45, 15, 345) * cameraDt;
        this._nudgeCameraTarget(kx * invLen * panSpeed, kz * invLen * panSpeed);
      }
    }

    const follow = this._unitRecords.get(this.followId);
    if (follow && !follow.isDead && follow.root.visible && follow.faction === this.playerFaction) {
      this._frameFollow(follow,cameraDt);
    } else {
      this.followId = null;
      this._followRig = null;
    }
    const camLerp = this._panDrag ? 1 : 1 - Math.exp(-16 * cameraDt);
    this.camYaw = lerpAngle(this.camYaw, this.renderStyle === 'cc2' ? 0 : this._desiredYaw, camLerp);
    const trackLerp = this.followId ? 1-Math.exp(-4.4*cameraDt) : camLerp;
    this.camTarget.lerp(this._desiredCamTarget, trackLerp);
    this.camHeight += (this._desiredCamHeight - this.camHeight) * (this._followRig?.manual ? camLerp : trackLerp);
    if (worldScale(this) !== this._worldScale) this.resize();
    this._updateCameraTransform();

    if (this._pointer && !this._leftDrag && !this._rightDrag && !this._panDrag &&
        (this.targetingMode || now - (this._lastHover || 0) >= 65)) {
      this._lastHover = now;
      this.activeCamera.updateMatrixWorld();
      const { x, y } = this._pointer;
      const rect = this.canvas.getBoundingClientRect();
      this._updateHover(x, y, x - rect.left, y - rect.top);
    }

    // 2. Water shader time & strongest active blast reflection
    if (this._waterUniforms) {
      this._waterUniforms.uTime.value = t;
    }
    this._frameUbo?.update({
      elapsed: t,
      sunDir: this._sunDir,
      camHeight: this.camHeight,
      camPos: this.activeCamera?.position,
      zoom: this.activeCamera?.zoom ?? 1
    });

    // 3. Periodic Fog-of-War LOS map refresh (~10 Hz)
    this._fowAccum += dt;
    if (this._fowAccum >= 0.1) {
      this._fowAccum = 0;
      this._updateFogOfWarTexture();
    }

    const detailHeight = sceneryHeight(this);
    if (!this._propBatchHandle && this._supplyStacks && detailHeight!==this._lastDetailHeight) {
      for (const stack of this._supplyStacks) updatePropDetail(stack,detailHeight);
      this._lastDetailHeight=detailHeight;
    }

    // 4. Smoothly interpolate unit hull positions, turret traverse & drone spin
    const unitLerp = 1 - Math.exp(-15 * dt);
    const turretLerp = 1 - Math.exp(-12 * dt);
    for (const rec of this._unitRecords.values()) {
      if (!rec.root.visible) continue;
      if (rec.isVehicle) rec.root.position.lerp(rec.targetPos, unitLerp);
      else if (dt > 0) this._advanceInfantryAnchor(rec, dt);
      rec.visualHullYaw = lerpAngle(rec.visualHullYaw, rec.targetHullYaw, unitLerp);
      rec.visualTurretYaw = lerpAngle(rec.visualTurretYaw, rec.targetTurretYaw, turretLerp);
      if (!rec.isVehicle) this._animateFormation(rec, dt);

      if (rec.isVehicle) {
        rec.bodyGroup.rotation.y = rec.visualHullYaw;
        if (rec.turretObj && !rec.markedWreck) {
          rec.turretObj.rotation.y = rec.visualTurretYaw - rec.visualHullYaw;
        }
        if (rec.rig && !rec.markedWreck) {
          const p = rec.root.position;
          if (rec.rig.roof) trainRoof(rec.rig,rec.unitData.roofYaw,rec.visualTurretYaw);
          const distance = moveVehicle(rec.rig,p,rec.visualHullYaw,dt,rec.bodyGroup.scale.x);
          if (this._latestState?.phase === 'battle') ventEngine(rec.rig,dt,this._atmosphere);
          if (rec.rig.wheels) for (const wheel of rec.rig.wheels) wheel.rotation.x = rec.rig.travel.value / .593;
          if (this._wheelDust && this._latestState?.phase === 'battle' && rec.unitData.speed > 1.2) {
            rec.rig.dustDistance += Math.abs(distance);
            if (rec.rig.dustDistance > 1.06) {
              rec.rig.dustDistance %= 1.06;
              this._wheelDust.add(p,rec.visualHullYaw,distance,getTerrainKind(p.x,p.z),rec.bodyGroup.scale.x);
            }
          }
        }
        // Stamp persistent normal-mapped mud track-cleat ruts behind tanks, IFVs & BTRs moving off-road!
        if (!rec.markedWreck && this._latestState?.phase === 'battle' && rec.unitData.speed > 0.1) {
          this._maybeStampVehicleTrackRut(rec);
        }
      } else if (rec.droneObj) {
        // Spin & hover-bob "Drone_Body" above Command & Recon sections!
        rec.droneObj.rotation.y = t * 2.4;
        rec.droneObj.position.set(
          Math.cos(t * 0.9 + rec.root.position.x) * 1.1,
          2.85 + Math.sin(t * 2.6) * 0.22,
          Math.sin(t * 0.9 + rec.root.position.z) * 1.1
        );
      }
      this._updateUnitReadability(rec,dt);
    }

    this._parish?.update(t,this.camHeight);
    this._wheelDust?.update(dt);
    // Only highlight the capture radius while it affects an order or fight.
    for (const vl of this._vlRecords.values()) {
      vl.gem.visible = false;
      vl.beaconMat.visible = false;
      vl.fillMat.visible = false;
      vl.ringMat.opacity = vl.contested ? 0.52 + 0.25 * Math.sin(t * 6.5) : this.targetingMode ? 0.32 : 0.09;
    }

    for (const sm of this._smokeRecords.values()) {
      for (const pf of sm.puffs) {
        pf.mat.uniforms.uTime.value = t + pf.phase;
        pf.mat.uniforms.uRot.value += dt * 0.12;
      }
    }

    // 5. Persistent battle scars, drifting plumes and tactical radio share the simulation clock.
    if (!isAxle && this._latestState?.phase === 'preview' && this.isWebGL &&
        !this._atmosphere?.wrecks.has('preview_wreck')) {
      const wx = isLaurelGate ? -64 : -14.4;
      const wz = isLaurelGate ? -10 : 64;
      this._atmosphere?.registerWreck('preview_wreck', { x: wx, y: getSurfaceY(wx, wz), z: wz });
    }
    this._atmosphere?.update(dt, this.camTarget);
    this._radioChatter?.advance(dt);

    // 6. Update pooled dynamic blast PointLights (with combined energy cap so clustered HE blasts never whiteout terrain!)
    let strongestLight = null;
    let totalBlastIntensity = 0;
    for (const slot of this._blastLights) {
      if (!slot.active) continue;
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
        slot.light.intensity = 0;
        continue;
      }
      const a = slot.age;
      const primary = slot.peak * Math.exp(-a * 6.5);
      const pulseArg = (a - 0.34) / 0.15;
      const secondary = slot.peak * 0.32 * Math.exp(-pulseArg * pulseArg);
      const emberTail = slot.peak * 0.12 * Math.exp(-Math.max(0, a - 0.45) * 2.0);
      const flicker = 0.86 + 0.14 * Math.sin(t * 45) * Math.cos(t * 29);
      const rawI = Math.max(0, (primary + secondary + emberTail) * flicker);
      slot.light.intensity = rawI;
      totalBlastIntensity += rawI;
      slot.light.position.y = slot.basePos.y + 2.8 + Math.min(4.5, a * 2.4);
      slot.light.color.setHex(a < 0.09 ? 0xffd08c : a < 0.55 ? 0xff7b22 : 0xee450e);

      if (!strongestLight || slot.light.intensity > strongestLight.light.intensity) {
        strongestLight = slot;
      }
    }
    if (totalBlastIntensity > 165) {
      const norm = 165 / totalBlastIntensity;
      for (const slot of this._blastLights) {
        if (slot.active) slot.light.intensity *= norm;
      }
    }
    if (this._waterUniforms) {
      if (strongestLight && strongestLight.light.intensity > 1) {
        this._waterUniforms.uBlastPos.value.copy(strongestLight.light.position);
        this._waterUniforms.uBlastIntensity.value = Math.min(45, strongestLight.light.intensity * 0.45);
      } else {
        this._waterUniforms.uBlastIntensity.value = 0;
      }
    }

    if (!this._combatVfx) {
      if (this.muzzleLight.intensity > 0.1) {
        this.muzzleLight.intensity *= Math.pow(0.0004, dt);
      } else {
        this.muzzleLight.intensity = 0;
      }
    }

    // 7. Step all active custom GLSL combat VFX items
    this._stepVfxItems(dt, t);

    // 8. Concussive screen-plane camera shake (restored cleanly after render for zero drift!)
    let shook = false;
    if (dt > 0 && this.shakeIntensity > 0.01) {
      this.activeCamera.updateMatrixWorld();
      this._camRight.setFromMatrixColumn(this.activeCamera.matrixWorld, 0);
      this._camUp.setFromMatrixColumn(this.activeCamera.matrixWorld, 1);
      const sx = (Math.random() - 0.5) * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * this.shakeIntensity;
      this._shakeOffset.copy(this._camRight).multiplyScalar(sx).addScaledVector(this._camUp, sy);
      this.activeCamera.position.add(this._shakeOffset);
      shook = true;
      this.shakeIntensity *= Math.pow(0.012, dt);
    } else {
      this.shakeIntensity = 0;
    }

    // 9. Render 3D WebGL HDR Bloom Pipeline (unified PBR battle composer; bloomPass toggled on-demand so gunfire never switches color pipelines) + 2D Tactical HUD Overlay
    const useComposer = this.isWebGL && this.renderStyle !== 'cc2' && !this.inMenu;
    const needsBloom =
      useComposer &&
      (this._atmosphere?.hasActiveBloom?.() ||
        this._combatVfx?.hasActiveBloom?.() ||
        this.vfxItems.some(item => item.kind === 'flash' || item.kind === 'fireball'));
    if (useComposer) {
      this._ensurePostProcessing();
    }
    if (this.spectator) this.renderer.info.reset();
    const monitor = this._modelQuality;
    const timing = monitor?.begin(now, delta, !document.hidden && liveScenery(this));
    try {
      if (typeof __LIGHTING_LAB__ !== 'undefined' && __LIGHTING_LAB__) this._lightingLab?.update();
      if (useComposer && this.composer) {
        this._bloomIdleSec = 0;
        this.renderPass.camera = this.activeCamera;
        if (this.bloomPass) this.bloomPass.enabled = Boolean(needsBloom);
        this._groundCache?.prepare(this.renderer, this.activeCamera, this.composer.readBuffer);
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.activeCamera);
        if (this.composer) {
          this._bloomIdleSec += Math.min(delta * 0.001, 0.1);
          if (this.inMenu || this.renderStyle === 'cc2' || this._bloomIdleSec >= 4.0) {
            this._disposePostProcessing();
          }
        }
      }
    } finally {
      this._groundCache?.restore();
      this._village?.restore();
      this._bases?.restore();
      this._equipment?.restore();
      if (timing) monitor.end();
      if (this.spectator) this.callbacks.onFrame?.(now, this.renderer.info.render);
    }

    if (shook) {
      this.activeCamera.position.sub(this._shakeOffset);
    }

    if (!this.inMenu && !this.exploring) {
      this._renderHudOverlay();
      this._lastHudPaint = now;
    }
    this.callbacks.onView?.();
  }

  async whenReady() {
    let count;
    do {
      count = this._gltfPromises.size;
      await Promise.allSettled(this._gltfPromises.values());
      await new Promise(requestAnimationFrame);
    } while (!this._disposed && (this._modelSettles.length || count !== this._gltfPromises.size));
  }

  getDiagnostics() {
    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const { calls, triangles } = this.renderer.info.render;
    const diagnostics = { renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      error:gl.getError(), pixelRatio:this.renderer.getPixelRatio(), calls, triangles,
      width:this.canvas.width, height:this.canvas.height, tick:this._latestState?.tick };
    if (typeof __LIGHTING_LAB__ !== 'undefined' && __LIGHTING_LAB__ && this._lightingLab) {
      Object.assign(diagnostics, this._lightingLab.stats, this._groundCache?.stats);
    }
    return diagnostics;
  }

  _ensureTrackRutPool() {
    if (this._trackRutPool) return this._trackRutPool;
    if (!this._rutPlaneGeo) {
      this._rutPlaneGeo = new THREE.PlaneGeometry(3.8, 5.4);
      this._rutPlaneGeo.rotateX(-Math.PI / 2);
    }
    const pool = new THREE.InstancedMesh(this._rutPlaneGeo, this._trackRutMat, 160);
    pool.receiveShadow = true;
    pool.castShadow = false;
    pool.frustumCulled = false;
    pool.count = 0;
    pool.visible = false;
    this.destructibleGroup.add(pool);
    this._trackRutPool = pool;
    this._trackRutCursor = 0;
    this._trackRutCount = 0;
    return pool;
  }

  _maybeStampVehicleTrackRut(rec) {
    const px = rec.root.position.x;
    const pz = rec.root.position.z;
    if (!Number.isFinite(rec.lastRutX)) {
      rec.lastRutX = px;
      rec.lastRutZ = pz;
      return;
    }
    const dSq = (px - rec.lastRutX) ** 2 + (pz - rec.lastRutZ) ** 2;
    if (dSq < 18.0) return; // stamp every ~4.2m traveled

    rec.lastRutX = px;
    rec.lastRutZ = pz;
    const terr = getTerrainKind(px, pz);
    if (terr === 'bridge' || terr === 'asphalt' || terr === 'cobblestone' || terr === 'water') return;

    const pool = this._ensureTrackRutPool();
    const dummy = (this._poolDummy ??= new THREE.Object3D());
    dummy.position.set(px, this._surfaceY(px, pz) + 0.035, pz);
    dummy.rotation.set(0, rec.visualHullYaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const slot = this._trackRutCursor || 0;
    this._trackRutCursor = (slot + 1) % 160;
    this._trackRutCount = Math.min(160, (this._trackRutCount || 0) + 1);
    pool.setMatrixAt(slot, dummy.matrix);
    pool.count = this._trackRutCount;
    pool.visible = true;
    pool.instanceMatrix.needsUpdate = true;
  }

  _spawnWreckSmokePuff(pos, t) {
    if (this._combatVfx) {
      this._combatVfx.spawnWreckSmokePuff(pos);
      return;
    }
    const smokeMat = new THREE.ShaderMaterial({
      vertexShader: this.billboardVert,
      fragmentShader: this.smokePlumeFrag,
      uniforms: {
        uTime: { value: t },
        uAge: { value: 0 },
        uSeed: { value: Math.random() * 100 },
        uSize: { value: 2.2 },
        uRot: { value: Math.random() * Math.PI * 2 },
        uEmber: { value: 0.45 },
        uDensity: { value: 0.66 }
      },
      transparent: true,
      depthWrite: false
    });
    const puff = new THREE.Mesh(this._vfxGeos.plane, smokeMat);
    puff.position.set(pos.x + (Math.random() - 0.5) * 0.8, pos.y + 1.5, pos.z + (Math.random() - 0.5) * 0.8);
    puff.renderOrder = 5;
    this.vfxGroup.add(puff);
    this.vfxItems.push({
      kind: 'smoke',
      mesh: puff,
      mat: smokeMat,
      sharedGeo: true,
      baseY: pos.y,
      sc: 0.55,
      initialEmber: 0.45,
      baseScale: 2.1,
      growScale: 5.2,
      rotSpeed: (Math.random() - 0.5) * 0.5,
      vel: new THREE.Vector3(0.4, 3.4, -0.2),
      age: 0,
      maxAge: 3.6
    });
  }

  _stepVfxItems(dt, t) {
    if (this._combatVfx) {
      this._combatVfx.update(dt, t, this.activeCamera, this._viewW, this._viewH, (ex, ez, terrain, heavy) => {
        this._atmosphere?.recordStrike(ex, ez, terrain, heavy);
      });
      const wantBloom = this._combatVfx.hasActiveBloom();
      let sentinelIdx = -1;
      for (let i = 0; i < this.vfxItems.length; i++) {
        if (this.vfxItems[i]._combatVfxBloom) {
          sentinelIdx = i;
          break;
        }
      }
      if (wantBloom && sentinelIdx === -1) {
        this._combatVfxBloomSentinel ??= { kind: 'flash', age: 0, maxAge: 1, _combatVfxBloom: true };
        this.vfxItems.push(this._combatVfxBloomSentinel);
      } else if (!wantBloom && sentinelIdx !== -1) {
        this.vfxItems.splice(sentinelIdx, 1);
      }
    }
    for (let i = this.vfxItems.length - 1; i >= 0; i--) {
      const item = this.vfxItems[i];
      if (item._combatVfxBloom) continue;
      item.age += dt;
      if (item.age < 0) {
        item.mesh.visible = false;
        continue;
      }
      item.mesh.visible = true;
      const p = item.age / item.maxAge;
      if (p >= 1) {
        this._disposeVfxItem(item);
        this.vfxItems.splice(i, 1);
        continue;
      }

      if (item.kind === 'flash') {
        const sc = (3.4 + Math.pow(p, 0.35) * 6.8) * (item.sc || 1);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * 4.5;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'fireball') {
        item.mat.uniforms.uTime.value = t;
        item.mat.uniforms.uAge.value = p;
        const sc = item.baseScale + Math.pow(p, 0.44) * item.growScale;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * item.rotSpeed;
        item.mesh.scale.setScalar(sc);
        item.mesh.position.y += dt * item.riseSpeed;
      } else if (item.kind === 'shock') {
        item.mat.uniforms.uAge.value = p;
        const sc = (3.0 + Math.pow(p, 0.72) * 28.0) * (item.sc || 1);
        item.mesh.scale.set(sc, sc, 1);
      } else if (item.kind === 'dustRing') {
        item.mat.uniforms.uAge.value = p;
        const sc = (3.8 + Math.pow(p, 0.52) * 24.5) * (item.sc || 1);
        item.mesh.scale.set(sc, sc, 1);
      } else if (item.kind === 'smoke') {
        item.mat.uniforms.uTime.value = t;
        item.mat.uniforms.uAge.value = p;
        const hAbove = Math.max(0, item.mesh.position.y - item.baseY);
        const hCool = Math.max(0, 1.0 - hAbove / (10.0 * (item.sc || 1)));
        const tCool = Math.max(0, 1.0 - p * 1.75);
        item.mat.uniforms.uEmber.value = item.initialEmber * hCool * tCool * (0.85 + 0.15 * Math.sin(t * 22 + i));

        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.x *= Math.pow(0.55, dt);
        item.vel.z *= Math.pow(0.55, dt);
        item.vel.y = Math.max(2.0 * (item.sc || 1), item.vel.y * Math.pow(0.78, dt));
        item.mesh.position.x += (0.85 + Math.sin(t + i) * 0.25) * dt * (0.3 + p);

        const sc = item.baseScale + Math.pow(p, 0.72) * item.growScale;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * item.rotSpeed;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'ember') {
        item.theta += item.omega * dt;
        const h = Math.max(0, item.mesh.position.y - item.baseY);
        const swirlR = item.radius * (1.0 + h * 0.08);
        item.mesh.position.x = item.centerX + Math.cos(item.theta) * swirlR + p * 1.2;
        item.mesh.position.z = item.centerZ + Math.sin(item.theta) * swirlR - p * 0.5;
        item.mesh.position.y += item.riseSpeed * (1.0 - p * 0.35) * dt;
        item.mat.opacity = Math.max(0, (1.0 - Math.pow(p, 1.4)) * (0.55 + 0.45 * Math.sin(t * 28 + item.flickerPhase)));
      } else if (item.kind === 'spark') {
        item.vel.y -= 28.0 * dt;
        item.mesh.position.addScaledVector(item.vel, dt);
        const floorY = this._surfaceY(item.mesh.position.x, item.mesh.position.z) + 0.12;
        if (item.mesh.position.y < floorY) {
          item.mesh.position.y = floorY;
          item.vel.y *= -0.45;
          item.vel.x *= 0.72;
          item.vel.z *= 0.72;
        }
        const spd = item.vel.length();
        item.mesh.scale.set(1, 1, clamp(spd * 0.08, 0.4, 2.2));
        if (spd > 0.1) item.mesh.lookAt(this._tmpA.copy(item.mesh.position).add(item.vel));
        item.mat.opacity = 1.0 - Math.pow(p, 1.45);
      } else if (item.kind === 'groundDust' || item.kind === 'impactDust') {
        item.mesh.position.addScaledVector(item.vel, dt);
        item.vel.multiplyScalar(Math.pow(0.18, dt));
        item.vel.y += 0.6 * dt;
        const sc = item.baseScale * (1.0 + p * 1.85);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * item.rotSpeed;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'muzzleFlash') {
        const sc = item.baseSize * (0.85 + p * 0.9);
        item.mat.uniforms.uAge.value = p;
        item.mat.uniforms.uSize.value = sc;
        item.mat.uniforms.uRot.value += dt * 14;
        item.mesh.scale.setScalar(sc);
      } else if (item.kind === 'tracer') {
        const traveled = item.age * item.speed;
        if (traveled >= item.flightDist) {
          // Only the simulation can confirm a ricochet. A missed cannon
          // round landing in a field must never report a bounced shot.
          this._atmosphere?.recordStrike(item.end.x, item.end.z, getTerrainKind(item.end.x, item.end.z), item.heavy);
          this._disposeVfxItem(item);
          this.vfxItems.splice(i, 1);
          continue;
        }
        item.mesh.position.copy(item.start).addScaledVector(item.dir, traveled);
      } else if (item.kind === 'atgm') {
        const traveled = item.age * item.speed;
        if (traveled >= item.flightDist) {
          this._disposeVfxItem(item);
          this.vfxItems.splice(i, 1);
          continue;
        }
        // Subtle wire-guided spiral wobble + smoke contrail puffs every 3.5m!
        const wobbleX = Math.sin(item.age * 24) * 0.22;
        const wobbleY = Math.cos(item.age * 24) * 0.18;
        item.mesh.position.copy(item.start).addScaledVector(item.dir, traveled);
        item.mesh.position.x += wobbleX;
        item.mesh.position.y += wobbleY;
        if (traveled - item.lastTrailDist > 3.5) {
          item.lastTrailDist = traveled;
          this._spawnContrailPuff(item.mesh.position, 1.85);
        }
      }
    }
  }

  // ============================================================================
  // CLEAN GPU RESOURCE DISPOSAL
  // ============================================================================

  // These placeholders are built for exactly one use. GLB clones and
  // specialist kits, by contrast, retain shared geometry across matches.
  _privateModel(group) {
    group.traverse(obj => {
      if (obj.isMesh) obj.userData.privateModel = true;
    });
    return group;
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      this._disposeTree(child, true);
    }
  }

  _collectDisposable(root, keepSharedGltf, geos, mats, instanced = null, textures = null) {
    if (!root) return;
    const texSlots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'specularMap'];
    const addMat = (m, owned) => {
      if (!m) return;
      if (owned || m.userData?.clonedForInstance) {
        mats.add(m);
        if (!keepSharedGltf && textures) {
          for (const slot of texSlots) {
            const tex = m[slot];
            if (tex && tex.isTexture) textures.add(tex);
          }
        }
      }
    };
    root.traverse((obj) => {
      const owned = !keepSharedGltf || obj.userData?.privateModel;
      if (!keepSharedGltf && instanced && obj.isInstancedMesh && typeof obj.dispose === 'function') {
        instanced.add(obj);
      }
      if (owned && obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) addMat(m, owned);
      }
      if (!keepSharedGltf) {
        if (obj.customDepthMaterial) addMat(obj.customDepthMaterial, true);
        if (obj.customDistanceMaterial) addMat(obj.customDistanceMaterial, true);
      }
    });
  }

  _disposeTree(root, keepSharedGltf = true) {
    if (!root) return;
    const geos = new Set();
    const mats = new Set();
    const instanced = keepSharedGltf ? null : new Set();
    this._collectDisposable(root, keepSharedGltf, geos, mats, instanced);
    if (instanced) instanced.forEach((im) => im.dispose());
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._groundCache?.dispose();
    this._groundCache = null;
    disposeAircraft(this);
    this._village?.dispose();
    this._bases?.dispose();
    this._equipment?.dispose();
    this._unitLod?.dispose();
    this._modelQuality?.dispose();

    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
    if (this._ro) {
      this._ro.disconnect();
      this._ro = null;
    }

    if (this.canvas) {
      this.canvas.removeEventListener('contextmenu', this._onContextMenu);
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('dblclick', this._onDblClick);
      this.canvas.removeEventListener('wheel', this._onWheel);
      this.canvas.removeEventListener('pointercancel', this._onBlur);
      this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
      if (this._onContextLost) this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
      if (this._onContextRestored) this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this._onPointerMove);
      window.removeEventListener('pointerup', this._onPointerUp);
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
      if (this._onWindowResize) window.removeEventListener('resize', this._onWindowResize);
    }

    if (this.hudCanvas && this.hudCanvas.parentElement) {
      this.hudCanvas.parentElement.removeChild(this.hudCanvas);
    }
    this.hudCanvas = null;
    this.hudCtx = null;

    if (typeof __LIGHTING_LAB__ !== 'undefined' && __LIGHTING_LAB__) this._lightingLab?.dispose();
    if (this._shadowCache) {
      this._shadowCache.dispose();
      this._shadowCache = null;
    }
    const propBatchContainer = this._propBatchHandle?.container || null;
    if (this._propBatchHandle) {
      this._propBatchHandle.dispose();
      this._propBatchHandle = null;
      this._cullProps = null;
    }
    if (this._treeImpostors) {
      this._treeImpostors.dispose();
      this._treeImpostors = null;
    }
    if (this._frameUbo) {
      this._frameUbo.dispose();
      this._frameUbo = null;
    }

    while (this.vfxItems?.length) {
      this._disposeVfxItem(this.vfxItems.pop());
    }
    if (this._smokeRecords?.size) {
      this._syncTacticalSmokes({ smokes: [] });
    }
    if (this._projectileRecords?.size) {
      this._syncLiveProjectiles({ projectiles: [] });
    }
    for (const grp of this._simCraterRecords?.values() || []) {
      this.destructibleGroup?.remove(grp);
      grp.userData?.bowlGeo?.dispose();
    }
    this._simCraterRecords?.clear();
    this._craterGround = null;
    while (this._trackRutItems?.length) {
      this.destructibleGroup?.remove(this._trackRutItems.pop());
    }
    if (this._trackRutPool) {
      this.destructibleGroup?.remove(this._trackRutPool);
      this._trackRutPool.dispose();
      this._trackRutPool = null;
    }
    this._trackRutCursor = 0;
    this._trackRutCount = 0;
    if (this._craterClodHandles?.length) {
      for (const h of this._craterClodHandles) h.blockIdx = -1;
      this._craterClodHandles.length = 0;
    }
    if (this._craterClodPool) {
      this.destructibleGroup?.remove(this._craterClodPool);
      this._craterClodPool.dispose();
      this._craterClodPool = null;
    }
    this._syncUnits({ units: [] });
    this._wheelDust?.dispose();
    this._wheelDust = null;
    this._combatVfx?.dispose();
    this._combatVfx = null;
    this._atmosphere?.dispose();
    this._atmosphere = null;
    this._radioChatter?.reset();
    this._parish?.dispose();
    this._parish = null;

    // Collect every remaining scene-graph, detached record, template, and kit GPU resource
    // so each shared geometry, material, instanced buffer, and texture disposes strictly once
    // before WebGLRenderer.dispose() (firing all material dispose hooks & releasing WebGL programs).
    const geos = new Set();
    const mats = new Set();
    const instanced = new Set();
    const textures = new Set();

    if (this._buildingRecords) {
      for (const rec of this._buildingRecords.values()) {
        if (rec.fractures) restoreExterior(rec);
        if (rec.variants) {
          for (const v of Object.values(rec.variants)) {
            if (v && !v.parent) this._collectDisposable(v, false, geos, mats, instanced, textures);
          }
        }
        if (rec.damage && !rec.damage.parent) this._collectDisposable(rec.damage, false, geos, mats, instanced, textures);
        if (rec.rubbleApron && !rec.rubbleApron.parent) this._collectDisposable(rec.rubbleApron, false, geos, mats, instanced, textures);
      }
      this._buildingRecords.clear();
    }
    if (this._propRecords) {
      for (const grp of this._propRecords.values()) {
        if (grp && !grp.parent) this._collectDisposable(grp, false, geos, mats, instanced, textures);
      }
      this._propRecords.clear();
    }
    if (propBatchContainer) {
      this._collectDisposable(propBatchContainer, false, geos, mats, instanced, textures);
    }
    if (this.scene) {
      this._collectDisposable(this.scene, false, geos, mats, instanced, textures);
    }
    for (const grp of [
      this.worldGroup,
      this.bridgeGroup,
      this.destructibleGroup,
      this.buildingsGroup,
      this.forestsGroup,
      this.propsGroup,
      this.vlsGroup,
      this.unitsGroup,
      this.previewGroup,
      this.smokeScreenGroup,
      this.vfxGroup
    ]) {
      if (!grp) continue;
      this._collectDisposable(grp, false, geos, mats, instanced, textures);
      grp.clear();
    }
    if (this._soldierTemplates) {
      for (const tpl of this._soldierTemplates.values()) {
        if (tpl) this._collectDisposable(tpl, false, geos, mats, instanced, textures);
      }
      this._soldierTemplates.clear();
    }
    if (this._soldierRigTemplates) {
      for (const tpl of this._soldierRigTemplates.values()) {
        if (tpl?.root) this._collectDisposable(tpl.root, false, geos, mats, instanced, textures);
        else if (tpl?.skinnedMesh) this._collectDisposable(tpl.skinnedMesh, false, geos, mats, instanced, textures);
      }
      this._soldierRigTemplates.clear();
    }
    disposeRoleKitCache();
    for (const cache of [this._specialistKits, this._vehicleStores, this._propVariants]) {
      if (cache) {
        for (const kit of cache.values()) {
          if (kit) this._collectDisposable(kit, false, geos, mats, instanced, textures);
        }
        cache.clear();
      }
    }
    if (this._woodlandKit) {
      const kit = this._woodlandKit;
      for (const asset of [kit.birch, kit.pine, kit.hemlock, kit.maple, kit.snag]) {
        if (asset?.trunk) geos.add(asset.trunk);
        if (asset?.crown) geos.add(asset.crown);
        if (asset?.map) textures.add(asset.map);
      }
      if (kit.shrub) geos.add(kit.shrub);
      if (kit.scrub) geos.add(kit.scrub);
      if (kit.bark) {
        mats.add(kit.bark);
        if (kit.bark.map) textures.add(kit.bark.map);
      }
      this._woodlandKit = null;
    }

    if (this._rutPlaneGeo) geos.add(this._rutPlaneGeo);
    if (this._vfxGeos) {
      for (const g of Object.values(this._vfxGeos)) if (g) geos.add(g);
    }
    for (const m of [
      this._impactBowlMat,
      this._concreteSpillMat,
      this._rubbleCraterMat,
      this._forestApronMat,
      this._trackRutMat,
      this._craterClodMat
    ]) {
      if (m) mats.add(m);
    }
    if (this._terrainPbr) {
      if (this._terrainPbr.featherAlpha) textures.add(this._terrainPbr.featherAlpha);
      for (const k of ['asphalt', 'cobblestone', 'mudroad', 'forest', 'rubble', 'river']) {
        const s = this._terrainPbr[k];
        if (!s) continue;
        if (s.albedo) textures.add(s.albedo);
        if (s.normal) textures.add(s.normal);
        if (s.roughness) textures.add(s.roughness);
        if (s.normRough) textures.add(s.normRough);
      }
    }
    if (this._sharedTextureCache) {
      for (const tex of this._sharedTextureCache.values()) {
        if (tex) textures.add(tex);
      }
      this._sharedTextureCache.clear();
    }
    // Exclude textures disposed by dedicated hooks below so they fire strictly once
    if (this._fowTexture) textures.delete(this._fowTexture);
    if (this._envRT?.texture) textures.delete(this._envRT.texture);

    const alreadyDisposedTex = new Set();
    const markDisposedTex = (e) => alreadyDisposedTex.add(e.target);
    for (const tex of textures) tex.addEventListener?.('dispose', markDisposedTex);

    instanced.forEach((im) => im.dispose());
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());

    for (const tex of textures) {
      tex.removeEventListener?.('dispose', markDisposedTex);
      if (!alreadyDisposedTex.has(tex)) tex.dispose();
    }

    if (this._fowTexture) {
      this._fowTexture.dispose();
      this._fowTexture = null;
    }
    this._warDamage = null;
    if (this._forestRecords) this._forestRecords.clear();
    if (this._vlRecords) this._vlRecords.clear();
    if (this._woodlandScreens) this._woodlandScreens.length = 0;
    if (this._supplyStacks) this._supplyStacks.length = 0;
    if (this._plateHits) this._plateHits.length = 0;
    if (this._coverDotPool) this._coverDotPool.length = 0;
    if (this._modelSettles) this._modelSettles.length = 0;
    this._gltfPromises?.clear();
    this._assetPriority?.dispose?.();
    this._assetPriority = null;

    if (this.sun?.shadow?.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    if (this.sun?.shadow?.mapPass) {
      this.sun.shadow.mapPass.dispose();
      this.sun.shadow.mapPass = null;
    }
    this.hemiLight?.dispose?.();
    this.sun?.dispose?.();
    this.rimLight?.dispose?.();
    for (const slot of this._blastLights || []) {
      slot.light?.dispose?.();
    }
    if (this._blastLights) this._blastLights.length = 0;

    // UnrealBloomPass.dispose() omits materialHighPassFilter; dispose it explicitly so its program releases.
    this.bloomPass?.materialHighPassFilter?.dispose?.();
    this._disposeEnvironmentIBL();
    this._disposePostProcessing();
    this._modelDecoders?.dispose?.();
    this._modelDecoders = null;
    this.scene?.clear?.();
    this.renderer?.renderLists?.dispose?.();
    this.renderer?.dispose?.();
  }
}

function smoothstepLocal(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function isWaterSafe(x, z) {
  if (typeof MapData.isWaterAt === 'function') return MapData.isWaterAt(x, z);
  return getTerrainKind(x, z) === 'water';
}
