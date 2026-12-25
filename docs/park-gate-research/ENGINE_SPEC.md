# Contact Front — 4th Playable Map Engineering Spec (`ENGINE_SPEC.md`)

> **Purpose:** Complete, codebase-verified architecture brief for building a 4th playable battle map (**entrenched-breakthrough mountain town → national park gateway**, alongside Siversk Crossing, Orchard Vale, and Broken Axle) in `/home/tkh/Work/iron-crossing`. Every vision board built against these bounds, budgets, and mechanics is 100% implementable and pushes the engine to its strengths without breaking determinism, WebGL performance, or existing tests.

---

## 1. Coordinate System, Terrain Resolution & Hard Engine Limits

| Parameter | Exact Value / Formula | Source & Impact |
| --- | --- | --- |
| **Playable Bounds** | `960 m × 640 m` (`X ∈ [-480, +480]`, `Z ∈ [-320, +320]`) | `src/game/mapData.js:11` (`MAP_BOUNDS`). `-Z` = North, `+Z` = South. **Keep fixed at 960×640** — `terrainSight.js`, `uRoadMask`, `uFieldMap`, `operationsMap.js` (`width/960`), and `battleRenderer.js` all assume this grid. |
| **Terrain Mesh Grid** | `240 × 160` cells (**4.0 m** spacing), subdivided **6× (`0.67 m`)** under earthworks | `src/game/battleRenderer.js:1175`, `src/game/earthworkModels.js:8` (`refineEarthworks`). |
| **LOS Heightfield Grid** | **2.0 m** cell raster (`481 × 321`) baked once at load from `getElevationAt(x, z)` | `src/game/terrainSight.js:5-15`. `RIDGE` blocks at `clearance ≤ 0`; `WOODS` blocks after **22 m** inside forest where `clearance ≤ 8 m`. |
| **Pathfinding Grid** | A* grid over `MAP_BOUNDS` with cached `Uint32Array` building collision bitmask | `src/game/simCore.js:1316-1483`. |
| **HARD LIMIT: Building Count** | **`≤ 32` entries in `INITIAL_BUILDINGS`** (32-bit bitmask `1 << j`) | `src/game/simCore.js:1318,1325`. Broken Axle sits at exactly 32. Exceeding 32 corrupts collision bitmasks unless `buildingMasks` is upgraded to `BigUint64Array` (6-line change). |
| **Recommended Elevation Range** | Valley floor `0–3 m`; town terraces `2–8 m`; playable ridge/bypass road `+14 to +24 m`; steep outer mountain walls `+28 to +42 m` | Existing max is `+16 m` (Siversk NE Ridge). Camera (`far = 1100`, `camHeight ∈ [9, 550]`) and directional shadow frustum (`near = 20, far = 1100`, texel-snapped) easily handle `+42 m` relief. |
| **Slope & Picking Guardrail** | Keep **playable** slopes `≤ 25–28°` (≤50% grade), OR upgrade `screenToWorld()` | `src/game/battleRenderer.js:5665` uses 3 fixed-point horizontal plane iterations (`getSurfaceY`). On slopes `> 30°`, fixed-point iteration can oscillate; a 15-line damped binary-search raymarch in `screenToWorld()` eliminates this completely. |
| **Terrain Shader Elevation Band** | `aBiomeB.z = clamp((wy - 5.2) / 15, 0, 0.65)` | `src/game/battleRenderer.js:1194`. Currently saturates at `15 m`. For a mountain pass, add a map-gated slope/altitude expression (`1.0 - vNormalY` + higher elevation band) to paint exposed Appalachian granite rock faces on steep cuts. |
| **Terrain Speed Multipliers** | `asphalt` (`1.35×` wheeled / `1.15×` tracked), `cobblestone` (`1.35×`/`1.10×`), `urban` (`0.96×` inf), `field` (`0.55×` wheeled), `forest` (**`0.0×` wheeled**, `0.54×` tracked, `0.76×` inf), `ford` (**`0.0×` wheeled/tracked**, `0.72×` inf, `0.78×` amphib), `water` (`0.0×` all) | `src/game/mapData.js:54-64`. Wheeled carriers (`BTR`, `Cavalry`, `Recon`) CANNOT enter forests or cross fords; tracked tanks CANNOT cross fords! |
| **Terrain & Prop Cover** | `field: 0.12`, `urban: 0.34`, `forest: 0.54`, `sandbags: 0.60`, `jersey: 0.62`, `wreck_truck: 0.65`, `crater: 0.60`, `house: 0.74`, `trench: 0.78`, `apartment: 0.85`, `silo: 0.88` (proposed `bunker: 0.90`) | `src/game/mapData.js:66-76`, `earthworks.js:5-6`, `simCore.js:3460` (`coverReduction = 0.78 * (1 - cover * 0.93)`). |
| **Fog, Lighting & Audio** | `FogExp2` (`0.00041`), directional sun + hemisphere light + PCF shadows + UnrealBloom; procedural WebAudio beds (`breeze`, `river`, `orchard`, `lark`) | `src/game/battleRenderer.js:308,584-594`, `src/game/combatAudio.js:723-733`. Perfect for adding subtle Smoky Mountain blue-grey haze + rushing mountain river + ridge wind! |

---

## 2. Complete Touchpoint Checklist (Adding a 4th Playable Map)

Adding Broken Axle (`commit 5d11f59`) touched 40 files; `scenario.js` is imported by **22 runtime/test modules**. Every touchpoint for Map 04 (e.g., `mapId = 'parkgate'` or `'smokies'`, flag `isParkGate`):

### A. Core Scenario Registration & Map Data
1. **`src/game/scenario.js`** — Register new `mapId` in `initialMap()` (both `process.env.CONTACT_FRONT_MAP` and `?map=` query param / `localStorage`), export `isParkGate` and `mapName`.
2. **`src/game/<map>Data.js` (NEW)** — Pure zero-DOM module exporting `setupZones`, `objectives`, `roads`, `buildings`, `forests`, `props`, `isCourtyard(x, z)`, `elevation(x, z)`, plus creek/river polyline & crossings array (see §5).
3. **`src/game/mapData.js`** — Wire new map module into `inland`/map dispatch for `SETUP_ZONES`, `CROSSINGS`, `INITIAL_VLS`, `INITIAL_BUILDINGS`, `INITIAL_FORESTS`, `INITIAL_PROPS`, `ROAD_SEGMENTS`, `getTerrainTypeAt`, `getGroundElevationAt`, and river/bridge/ford queries.
4. **`src/game/earthworks.js`** — Add authored zig-zag `trench`es (`cover: 0.78`, `rz: 1.65`, automatically terrain-sculpted & timber/sandbag-dressed by `earthworkModels.js`) and `crater`s (`cover: 0.60`) into `workList`.
5. **`src/game/farmland.js` & `src/game/farmProps.js`** — Supply empty `[]` (or minimal meadow clearings/park fence strips) so Eastern European tractor furrows, sunflowers, and hay bales do NOT spawn on an Appalachian mountain corridor!

### B. 3D Rendering, World Dressing & Landmarks
6. **`src/game/battleRenderer.js`** —
   - Lighting/sun direction & blue-ridge atmospheric fog tint (`_initLighting`, `setRenderStyle`).
   - Terrain shader (`_buildTerrainAndRiver`): creek/riverbed & steep granite cliff rock splatting, mountain forest floor tint, disable Siversk yellow-centerline assumption on curved roads (or keep dashed lines on US-441!).
   - Water ribbon mesh & mountain rapids shader (for curved/N-S creek; see §5.1).
   - Landmark building `kind` hooks in `_createBuildingRecord` (`'bunker'`, `'gateway'`, `'lodge'`) + prop `urlMap` hooks in `_createPropRecord` (e.g. boulders, timber barricades, stone retaining walls).
   - Mount bespoke `<map>Landscape.js` (boulders, river rocks, retaining walls, park fencing, distant mist/stream spray).
7. **`src/game/worldModels.js`** —
   - Tree species & palette in `makeTree` / `buildWoodland` / `buildWorldDressing`: shift from pale birch/steppe to **Appalachian hemlock/spruce (pine) + rich green/autumn-touched mountain hardwoods**; configure scenic roadside clusters, power poles, and supply dumps (skip farm paddocks!).
8. **`src/game/village.js` & `src/game/buildingInterior.js`** — Add 2–3 mountain town architectural styles (stone-base timber lodge, sloped-roof motel/chalet, dark metal seam roof) reusing `rural_house.glb` PBR textures for **zero extra GLB download**, plus interior cutaway support for `bunker` / `lodge`.
9. **`src/game/<map>Models.js` & `src/game/<map>Landscape.js` (NEW)** — Procedural Three.js detail (granite boulder fields, stone retaining walls, creek riffles, split-rail park fences, bunker cutaway interior) complementing the 3–4 Blender `.glb` hero landmarks.
10. **`src/game/riparian.js`** — Adapt bank shingle/boulder scatter to follow the generalized river polyline (not just horizontal `z = getRiverZCenter(x)`).

### C. Simulation, Asymmetric Breakthrough Mechanics, Deployment & AI
11. **`src/game/simCore.js`** —
    - Scenario duration (`MAX_BATTLE_TICKS`: e.g. 12 or 15 min) & `START_TICKETS`.
    - Asymmetric `PRESET_LOADOUTS` + default/entrenched deploy slots (`createUnitInstance`, `applyLoadoutToFaction`).
    - Pre-owned defender VLs (`owner: 'severia'`, `capture: -100` at start) & breakthrough win condition hook (`stepVictoryLocationsAndWinConditions`).
    - Pathfinding & movement (`routeAroundObstacles`, `canTraverseRiver`, `buildTacticalWaypoints`, crossing guardrails) for generalized creek/bridges + impassable steep mountain cliffs (see §5.1–§5.2).
    - `sectorOf(state, point)` sector boundaries (`west` = Bypass Ridge, `center` = US-441 Gorge / Park Gate, `east` = Creek / Town-East Trail).
12. **`src/game/<map>Mission.js` or `breakthrough.js` (NEW)** — Clean, isolated scenario module (mirroring `src/game/convoy.js`!) owning asymmetric rosters, seeded alternate defender dispositions (`seed & 1` shifts AT gun / ambush emphasis), initial bunker garrisons, and breakthrough victory / reserve-trigger logic.
13. **`src/game/deploymentPresets.js`** — Update `lane` width and preset anchors for the new setup zone geometry (and ensure `Ambush Line` works for entrenched defenders if both sides are playable).
14. **`src/game/aiCommander.js`** — Add entrenched-defender & combined-arms attacker breakthrough doctrine (see §4).
15. **`src/game/openingOrders.js`** — 3 map-specific opening order buttons (e.g., *Probe Gateway*, *Bypass Ridge Flank*, *Creek & Town Push*).
16. **`src/game/microCover.js` & `src/game/objectiveDefense.js`** — Ensure `crossingAt()` supports all bridges/fords in `CROSSINGS` and `bunker` (`garrisonable: true`, `stories: 1`) registers cleanly as an objective-controlling strongpoint.

### D. Briefing UI, HUD, Audio, Saves & Documentation
17. **`src/game/mission.js`** — Mission briefing text, objectives, `sites` array (1600×900 briefing plate anchor coords), and victory/defeat dispatches.
18. **`src/game/briefingBoard.js` & `src/game/briefing.css`** — Add 4th link in `<nav class="missions">`, briefing SVG approach `lanes`, camera toggle label (*"Gateway camera"*), and `.brief-board[data-map="..."] .recon-print` background image (`assets/previews/<map>.webp`).
19. **`src/game/commandPlan.js`** — `objectiveNames` array for tactical map & order confirmations.
20. **`src/game/gameController.js`, `src/game/operationsMap.js`, `src/game/fieldMap.js`** — 2D canvas fallback rendering of mountain contours/creek/bridges (`fieldMap.js`), HUD labels/objective progress bar (`gameController.js`), and operations map overlays (`operationsMap.js`).
21. **`src/game/combatAudio.js`** — Enable mountain creek `river` proximity bed + valley breeze (and optionally sparse forest birds when quiet!).
22. **`src/game/soloSave.js`** — Save key versioning (`contact-front.${mapId}.solo.1`).
23. **`src/app.js`, `src/mapPlanner.js`, `src/data.js`, `src/textures.js`, `src/studio3d.js`, `index.html`** — Field manual view (`FIELD_VIEWS`), Map Planner tab layers/preview image, Studio3D showcase entries for new Blender landmarks, and footer/title strings.
24. **`assets/previews/<map>.webp`** — Top-down reconnaissance briefing plate (1600×900, `< 1 MiB` WebP).

### E. Verification, Tests & Build Pipeline
25. **`scripts/controller_smoke.cjs` & `package.json`** — Add `--<map>` flag and chain into `npm run test:controller`.
26. **New Automated Tests** —
    - `src/game/<map>Terrain.test.cjs` (modeled on `axleTerrain.test.cjs`: verify all roads are clear of buildings/props/earthworks, grade limits hold on US-441 & Bypass road, every VL has cover/buildings/trenches, zero cliff-trapped units).
    - `src/game/<map>Models.test.cjs` (verify GLB sizes `< 9.5 MiB`, grounding `minY === 0`, valid UVs, node contracts).
    - `src/game/<map>Breakthrough.test.cjs` (verify asymmetric win conditions, pre-owned VLs, deterministic hash & `< 24 KB` replay playback, AI flank/smoke behavior, zero water/cliff violations across 20+ seeds).
27. **Existing Tests to Keep 100% Green (`npm test` = 310+ tests + 5-battle Siversk audit)** — `src/game/runSimCli.js` defaults to `siversk` and MUST remain bit-exact; `combatAudio.test.cjs`, `aiCommander.test.cjs`, `deployment.test.cjs`, and `terrainSight.test.cjs` should not regress.

---

## 3. Existing 3D Assets & Bespoke Blender 4.5 Landmark Plan

Bundled Blender is **`/home/tkh/Work/iron-crossing/tools/blender/blender`** (**Blender 4.5.18 LTS** with embedded `numpy` + `PIL`). `scripts/build_dist.mjs` runs `optimize_glb_sizes.py` (`--threshold-mib 9.5 --max-mib 10.0`), deduplicates shared `>= 512 KiB` textures into `assets/models/shared/`, hashes every GLB into `__MODEL_VERSIONS__`, and enforces `< 24 MiB` per file for Cloudflare Workers.

### A. Existing Assets to Reuse Directly (Zero Extra Load Budget)
- **Combat Units (100% ready):** `field_{orelia,severia}.glb` (1-draw-call sculpted infantry, 16 roles), `tank_*`, `ifv_*`, `btr_*`, `cavalry_*`, plus procedural `crewWeaponModels.js` (60mm/82mm mortars, **100mm AT gun**, **122mm field gun**, tripod HMG — ideal for entrenched defenders!).
- **Fortifications & Tactical Cover (100% ready):**
  - `cover_sandbags.glb` (1.9 MiB, `cover: 0.60`) — roadblocks & firing parapets.
  - `cover_jersey.glb` (1.7 MiB, `cover: 0.62`) — highway chicane / bridge barricades.
  - `cover_hedgehog.glb` (1.2 MiB, `cover: 0.32`) — anti-armor pass obstacles.
  - `wreck_truck.glb` (6.9 MiB, `cover: 0.65`) — knocked-out convoy/civilian hulks blocking lanes.
  - `crates_ammo.glb` (5.6 MiB, `cover: 0.45`, 300 ammo scavenge) — entrenched supply dumps & town caches.
  - Procedural `earthworks.js` / `earthworkModels.js` — **zig-zag timber-revetted trenches** (`cover: 0.78`) and **shell craters** (`cover: 0.60`), cut directly into `0.67 m` subdivided terrain!
- **Town Structures (100% ready):**
  - `apartment_{intact,cutaway1,cutaway2,rubbled}.glb` (5.8–8.8 MiB) — scaled as 3–4 story riverfront town lodges/motels with full roof cutaways!
  - `rural_house.glb` (5.1 MiB) + `villageHouse(b)` — 2-story chalets, ranger cottages, riverfront shops, & cabins (with new timber/stone style entries in `village.js`, zero extra GLBs).
  - `bridge.glb` (7.2 MiB) — reusable if a secondary town steel bridge is desired; or replace main gorge bridge with bespoke stone arch bridge.
- **Terrain Textures (`assets/textures/terrain/` — 6.7 MiB total):** 1K `asphalt`, `cobblestone`, `mudroad`, `forest`, `rubble`, `river` (albedo/normal/roughness) all hot-upgrade automatically!

### B. Recommended 3–4 Bespoke Blender 4.5 LTS Landmarks (`tools/gen_park_gate.py`)
Keep every new GLB **`2.0–5.5 MiB`**, **`8k–24k` tris**, Y-up (`export_yup=True`), exact **`minY = 0.0000`**, baked 32-ray hemisphere vertex AO (`COLOR_0`), embedded 1K JPEG PBR maps, and zero bad UVs (following `tools/gen_landmarks.py` `LIMITS` + `verify()` pattern):

| # | Asset (`assets/models/`) | Poly / Size Budget | Tactical & Visual Role | Engine Contract |
| --- | --- | --- | --- | --- |
| **1** | `park_gateway_arch.glb` | `12k–20k` tris, `≤ 4.5 MiB` | **Signature Hero Landmark:** Stacked Appalachian fieldstone piers + heavy timber crossbeam park entrance portal & stone ranger gatehouse straddling US-441 at the gorge throat. | Central roadway clearance `≥ 14 m` wide × `≥ 6 m` tall (`passable` arch or split flanking solid piers/gatehouse); instant silhouette recognition from altitude. |
| **2** | `stone_arch_bridge.glb` | `14k–22k` tris, `≤ 5.0 MiB` | **WPA/CCC Granite Arch Bridge:** Rough-cut stone masonry span with low stone parapets carrying US-441 over the West Prong mountain river gorge. | Explicit `bridge-deck` node matching `CROSSINGS[i].deckY` & exact span length/width; grounded abutments into sloped gorge banks. |
| **3** | `pillbox_bunker.glb` | `8k–14k` tris, `≤ 3.5 MiB` | **Entrenched Mountain Pillbox:** Reinforced concrete & timber/fieldstone camouflaged bunker with recessed firing embrasures and sandbagged roof apron (instanced at 3–4 pass/ridge strongpoints). | `kind: 'bunker'`, `garrisonable: true`, `stories: 1`, `cover: 0.90`, `maxHp: 500`, `width: 10, depth: 8, height: 3.4`; cutaway uses `buildingInterior.js` concrete gun-room + `masonryDebris` when rubbled. |
| **4** | `visitor_lodge.glb` | `14k–22k` tris, `≤ 5.0 MiB` | **Sugarlands-Style Stone & Log Visitor Center / Park HQ:** Steep pitched roof, massive stone chimney, timber colonnade anchoring the southern Park HQ victory objective. | `kind: 'lodge'`, `garrisonable: true`, `stories: 2`, `cover: 0.84`, `maxHp: 360`; roof cutaway via `buildingInterior.js` so clearing squads fight room-to-room inside. |

> **Procedural Zero-MB Bonus Dressing (`<map>Landscape.js`):** Instanced Appalachian granite boulder outcrops, river-worn creek boulders + whitewater riffle foam, stacked-stone town retaining walls, wooden pedestrian footbridges, and rustic split-rail park fencing — all zero-download instanced geometry (`< 15` draw calls total).

---

## 4. Asymmetric Entrenched-Breakthrough Mechanics (`simCore.js` & `aiCommander.js`)

The engine already has every tactical counter needed for a deeply satisfying **Attacker vs. Entrenched Defender** breakthrough battle, AND `convoy.js` proves how cleanly a custom asymmetric scenario hooks into `simCore.js` and `aiCommander.js`:

### What Already Works Out of the Box
- **True Heightfield LOS (`terrainSight.js`):** A `+16–22 m` Bypass Ridge genuinely masks flanking units on its reverse slope while allowing ridge-crest observers/ATGMs to fire OVER valley tree canopies (`clearance > 8 m`).
- **Interlocking Defensive Fires (`crewWeapons.js`, `garrison.js`):**
  - **100mm AT Gun (`275 m` range, `450 mm` pen)** & **ATGM (`305 m` top-attack)** lock down the narrow US-441 valley road.
  - **HMG (`support`)** & **Rifle squads** in `bunker`s (`0.90` cover) and `trench`es (`0.78` cover) hold VLs from overlooking positions (`objectiveDefense.js`: buildings within `vl.radius + 6 m`, trenches within `vl.radius + 23 m`) with a `+0.45` settled-defender capture weight bonus (`simCore.js:4641`).
  - **Directional Embrasure Arc (`garrison.js:4`):** Garrisoned squads automatically watch a `±72°` (`WATCH_HALF_ANGLE = 0.4π`) window sector — **flanking behind a bunker or AT gun genuinely catches it outside its watch arc!**
- **Anti-Fortification Counterplay (`simCore.js`):**
  - **Smoke (`mortar_light`, `mortar_medium`, `mortar_smoke`, unit hand/vehicle smoke)** breaks bunker/AT-gun LOS completely.
  - **Breach Teams (`thermobaric`, `simCore.js:3752`)** slash indoor/bunker cover by **55%** (`u.cover *= 0.45`) and clear bunkers with `ASSAULT (X)`.
  - **122mm Field Gun / 120mm Off-Map HE / 125mm MBT HE** suppress, damage, and rubble fortifications.
  - **Mounted Flanking (`RIDE` / pre-boarding in Deploy):** BTR/IFV/Cavalry carry assault squads rapidly up the Bypass Ridge road or along town streets, dismounting into forest cover.

### Small Engine Enhancements Needed (High Leverage, Low Risk)
1. **Generalized Polyline River/Creek + Multi-Crossing Array (`mapData.js`, `simCore.js`, `battleRenderer.js`, `microCover.js`):**
   - *Why:* Siversk hardcodes an East-West river (`z = getRiverZCenter(x)`) and a single `BRIDGE_BOUNDS` / `FORD_BOUNDS`. A mountain town → park gate corridor needs a winding **North-South or S-curve mountain river/creek** running beside US-441 and curving under a stone bridge at the gorge throat, plus 2–3 crossings (stone highway bridge + town road bridge + rocky infantry/amphib ford).
   - *Scope:* ~100 lines total. Keep Siversk's exact functions untouched when `!isParkGate` (100% bit-exact determinism preserved!). For `isParkGate`, evaluate signed distance to a piecewise-linear creek centerline, check against an array of `CROSSINGS` (each with oriented box `{x, z, width, length, yaw, deckY, kind: 'bridge'|'ford'}`), and render a terrain-hugging water ribbon mesh (`waterY = creekBedY + depth`) so the mountain stream actually flows **downhill** along the gorge!
2. **Steep Cliff / Escarpment Impassability (`mapData.js`, `simCore.js`):**
   - *Why:* `simCore.js` currently lets tanks drive straight up any slope gradient because `TERRAIN_SPEED_MULTIPLIERS` only checks terrain type. Without cliff impassability, tanks would climb the steep mountain walls straight over the gorge!
   - *Scope:* ~25 lines. Add a `'cliff'` terrain type (or slope-gradient check `|∇elev| > 0.45` impassable to vehicles, `> 0.75` impassable to all) checked inside `getTerrainTypeAt` / `routeAroundObstacles`. Vision boards can then sculpt genuine mountain gorge walls, switchback Bypass roads, and narrow infantry goat-trails that armor cannot bypass!
3. **Bunker Building Kind (`battleRenderer.js`, `simCore.js`, `garrison.js`, `buildingInterior.js`):**
   - *Why:* Gives entrenched defenders unmistakable reinforced pillboxes (`cover: 0.90`, `maxHp: 500`, `stories: 1`, `garrisonable: true`, `GARRISON_CAPACITY: 1` optional for compact pillboxes) that look and fight differently from wooden village houses.
   - *Scope:* ~35 lines across `battleRenderer.js`, `buildingInterior.js`, and `garrison.js`.
4. **Pre-Owned Defender Objectives & Breakthrough Victory Rules (`simCore.js` + `<map>Mission.js`):**
   - *Why:* In `createInitialMapObjects()`, all VLs start neutral (`owner: null, capture: 0`). In an entrenched breakthrough, the **defender starts owning the Park Gateway, Gorge/Ridge Fortifications, and Park HQ** (`initialOwner: 'severia'`, `capture: -100`), with defender teams already garrisoned in bunkers/trenches (`holdFire: true` ambush!).
   - *Victory Rule:* Attacker starts with a finite assault clock (12–15 min) and ticket pool; defender's VLs bleed attacker tickets only modestly while defender holds majority, OR **Capture-to-Breakthrough**: Attacker wins by seizing & holding the Park Gateway + Park HQ (or majority VL points) / routing defenders before time/tickets expire.
5. **Entrenched-Defender & Flank-Breach AI Doctrine (`aiCommander.js`):**
   - *Defender AI:* Holds bunkers/trenches/AT-gun arcs without abandoning them (`available()` locks garrisoned/entrenched strongpoint teams while intact); triggers defensive mortar HE/smoke on stalled pass pushes; dispatches a **mobile reserve** (IFV + rifle squad staged behind the Park HQ) toward whichever flank (`west` Bypass Ridge vs `east` Creek Trail) shows confirmed attacker pressure.
   - *Attacker AI (for Defender-side play & headless tests):* Stages combined-arms spearhead with smoke screen on the Park Gate killzone while dispatching a flanking task group up the Bypass Ridge or wooded creek flank.
6. **Steep-Terrain `screenToWorld()` Raymarch Fix (`battleRenderer.js:5665`):**
   - Replace the 3-step plane loop with a 16-step raymarch + 6-step binary refinement against `getSurfaceY(x, z)` so clicking order waypoints or checking LOS previews on `+25–35 m` mountain slopes is pixel-accurate at every zoom and yaw angle.

---

## 5. Performance, Playability & Asset Budgets Summary

| Category | Hard Ceiling | Target for Map 04 |
| --- | --- | --- |
| **Map Footprint** | `960 m × 640 m` | `960 m × 640 m` (fixed) |
| **Garrisonable/Solid Buildings** | `≤ 32` (`Uint32Array` mask) | `18–26` (town strip + 3–4 bunkers + gatehouse + Visitor Lodge) |
| **Tactical Cover Props** | ~100 (perf) | `45–65` (sandbags, jersey barriers, hedgehogs, wrecks, 6–8 ammo crates) |
| **Authored Earthworks** | ~65 (subdivision verts) | `10–14` zig-zag trenches + `12–18` shell craters |
| **Forest Groves (`INITIAL_FORESTS`)** | ~40 (instanced draw calls) | `22–34` groves (dense mountain walls + creek treeline, clear roads!) |
| **Victory Locations (`INITIAL_VLS`)** | `3–6` (HUD bar fit) | `4–5` (e.g., Town Bridgehead, Park Gateway, West Bypass Overlook, East Creek Trail / Park HQ) |
| **New Blender GLBs** | `< 9.5 MiB` each (`< 24 MiB` CF cap) | **3–4 landmarks** (`2.5–5.0 MiB` each, `8k–22k` tris, 1K JPEG PBR) |
| **Road Grade (Driveable Lanes)** | Playable slopes `≤ 28°` | Main US-441 highway `≤ 4%`; Bypass Ridge switchback `≤ 12%` |
| **Road Clearance** | `halfWidth ≥ 6–8 m` for armor | `≥ 14–16 m` total clear width on US-441; `≥ 10–12 m` on Bypass Ridge (clear of buildings/props/earthworks/forest trees for wheeled carriers!) |
| **Replay Size** | `< 32 KB` (`< 24 KB` Siversk test) | `< 24 KB` JSON, 100% bit-exact deterministic playback |

---

## 6. Top 5 Architectural Opportunities & Guardrails for Vision Boards

1. **Opportunity — True Mountain Heightfield LOS & Ridge-Over-Canopy Sightlines:** `terrainSight.js` casts 2 m rays where `RIDGE` blocks at `≤ 0 m` and `WOODS` only blocks below `+8 m` clearance. A `+16–22 m` Western Bypass Ridge physically hides flanking vehicles on its reverse slope AND lets ridge-top observers/ATGMs shoot over valley trees into the Park Gate rear!
2. **Opportunity — Real Mountain Gorge Funneling via Cliff Impassability + Downhill Creek:** Adding a ~25-line `'cliff'` slope-impassability rule and ~100-line polyline creek + `CROSSINGS[]` generalization turns steep canyon walls and the rushing West Prong river into authentic tactical bottlenecks (US-441 Stone Arch Bridge + Gateway throat vs. Bypass Ridge switchback vs. wooded Creek Ford) without touching Siversk's determinism.
3. **Opportunity — Built-In Combined-Arms Breakthrough Rock-Paper-Scissors:** Pair `kind: 'bunker'` pillboxes (`cover: 0.90`, `±72°` embrasure arcs) + terrain-carved zig-zag trenches (`cover: 0.78`) + 100mm AT guns & HMGs against attacker **Smoke + Breach Teams (`thermobaric` ignores 55% bunker cover) + Mortars + Mechanized Bypass Flanking**.
4. **Guardrail — Hard 32-Building Limit & Clear Wheeled-Vehicle Corridors:** Keep `INITIAL_BUILDINGS.length ≤ 32` (32-bit `buildingMasks` in `simCore.js`), keep every paved/bypass road `halfWidth ≥ 5.5–8 m` free of buildings/props/earthworks/forest overlap (wheeled BTRs/Cavalry have `0.0×` speed in forests!), and keep playable slopes `≤ 25–28°` (with raymarched `screenToWorld()`).
5. **Guardrail — Lean 3–4 Bespoke Blender Landmarks + Zero-Download Procedural Dressing:** Invest Blender 4.5 budget strictly in the 4 unmistakable silhouettes (`park_gateway_arch.glb`, `stone_arch_bridge.glb`, `pillbox_bunker.glb`, `visitor_lodge.glb`, each `≤ 5 MiB`), and reuse `apartment_*`, `rural_house`/`village.js` (new timber/stone styles), `cover_*`, `earthworks`, and instanced procedural boulders/retaining walls/hemlocks for the rest of the town & park!
