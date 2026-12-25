# Vision Board B — Diagonal Gorge & Highline Bypass Counter-Siege (Golden-Hour Dusk)

> **Visual Pitch Board:** [vision_board_b.png](./vision_board_b.png)  
> **Inspiration:** Southern Gatlinburg urban basin, US-441 Newfound Gap Road gorge throat, West Prong Little Pigeon River, Gatlinburg Bypass elevated switchback ridge, and Sugarlands Visitor Center (`RESEARCH.md`)  
> **Engine Compliance:** 100% aligned with `ENGINE_SPEC.md` (`960 × 640 m` fixed bounds, `25 ≤ 32` buildings, `4` Blender 4.5 LTS hero landmarks, `≥ 12 m` wheeled-vehicle corridors, `|∇elev|` cliff impassability, true 2 m heightfield LOS over `8 m` forest canopies)  
> **Mood & Lighting:** Dramatic Blue Ridge late-afternoon **Golden-Hour Dusk** — low warm amber shafts (`~14°` solar altitude from WSW) piercing brooding slate-indigo storm clouds, lighting wet river granite and timber lodges against deep canyon shadows.

---

## 1. Three Original Map Name Candidates

| Rank | Candidate Name | Rationale & Fit with Contact Front (*Siversk Crossing*, *Orchard Vale*, *Broken Axle*) |
| --- | --- | --- |
| **1 (Recommended)** | **Highline Gate** | Crisp two-word military cadence directly fusing the map's dual tactical identities: the **+22 m Highline Bypass Switchback Ridge** and the **Fortified Stone Park Gateway** below. Instant recall on the briefing board. |
| **2** | **Cinder Gorge** | Evocative of Golden-Hour Dusk embers burning across slate canyon walls AND the furnace-like diagonal kill-box where frontal armor pushes stall under interlocking bunkers and AT fire. |
| **3** | **Laurel Defile** | Grounded Appalachian geographical authenticity — rhododendron/mountain-laurel ravines framing a classical fortified mountain defile. Distinct, dignified staff-map tone. |

---

## 2. Core Concept & Bold Spatial Differentiation

Rather than a flat West-to-East 3-lane mirror, **Vision Board B** slices the **West Prong Boulder Gorge diagonally across the full `960 × 640 m` arena** from **SE (`+420, +320`) down to NW (`-395, -320`)**:

1. **Diagonal Urban-to-Canyon Seam (NW Basin → Center Waist):** The **Mountain Town Quarter** fills the NW valley floor (`+1.5 to +5.5 m`) with alpine chalets, 3-story riverfront motels, stacked stone retaining walls, and a **Steel Truss Pedestrian Footbridge**. Just south-east of town, the valley violently pinches into a `130 m`-wide stone gorge waist anchored by the **CCC Double-Arch Stone Bridge** and **Fortified Stone Park Gateway**.
2. **The +22 m Highline Bypass Switchback Ridge (West/South Cliff Rim):** Wrapping along the western and southern perimeter, a dramatic two-lane paved cliff road climbs via switchbacks to a **`+22.0 m` Overlook Hairpin** perched sheer above the canyon (`|∇elev| ≈ 0.55–0.78` cliff wall below, impassable to vehicles!). Because `terrainSight.js` only blocks `WOODS` below `+8 m` clearance, units holding the Overlook Hairpin fight a **true vertical overwatch duel** — firing over valley hemlock canopies directly into the rear of the Park Gate bunkers, across the Y-Merge Bridge, and onto the Visitor Lodge forecourt!
3. **Counter-Siege Dynamic:** Capturing either the **Highline Bypass Overlook (VL #3)** or the **Stone Park Gateway (VL #2)** immediately triggers the defender's **Mobile Counterattack Reserve** staged behind the **Visitor Lodge Citadel**, turning the late game into a ferocious counter-siege at the Y-Merge Junction (`+195, +115`) as the attacker's ridge column plunges downhill across Bridge #2 to link up with the gorge spearhead.

---

## 3. Master Coordinate Table (`960 × 640 m`, `X ∈ [-480, +480]`, `Z ∈ [-320, +320]`)

*Convention: `-Z` = North, `+Z` = South. All elevations relative to NW valley river exit datum (`0.0 m`).*

### A. Diagonal West Prong River Polyline & Crossings (`CROSSINGS[]`)
River width `22–28 m`, continuously downhill (`+6.8 m` SE → `+0.2 m` NW, `~0.63%` gradient) for authentic mountain-rapids water ribbon rendering.

| Feature / Node | Coordinates `(X, Z)` | Bed / Deck Elev | Width × Span | Mobility & Tactical Role |
| --- | --- | --- | --- | --- |
| River Entry (SE Gorge) | `(+420, +320)` | `+6.8 m` bed | `24 m` | High Smoky Mountain inflow behind Citadel |
| Upper Rapids Bend | `(+295, +235)` | `+5.6 m` bed | `24 m` | Boulder-choked rocky channel |
| **Bridge #2 — Y-Merge Box-Beam** | `(+175, +155)` | `+7.2 m` deck (`+4.4 m` bed) | `12 m × 32 m` (`yaw -50°`) | **All units.** Carries Bypass Descent NNE across river directly into Y-Merge rear |
| Gorge Mid-Channel | `(+95, +90)` | `+3.4 m` bed | `22 m` | Steep boulder banks (`0.0×` all) |
| **Bridge #1 — CCC Stone Arch** | `(-15, -15)` | `+5.5 m` deck (`+2.4 m` bed) | `14 m × 34 m` (`yaw +38°`) | **All units.** Hero Landmark #2 carrying US-441 into the Stone Park Gateway |
| **Boulder Shoal Ford** | `(-135, -105)` | `+1.6 m` shoal (`+1.5 m` bed) | `14 m × 26 m` (`yaw +38°`) | **Inf (`0.72×`) & Amphib BTR (`0.78×`) ONLY.** Tanks/wheeled trucks blocked (`0.0×`) |
| **Steel Truss Footbridge** | `(-265, -200)` | `+3.8 m` deck (`+0.9 m` bed) | `4.5 m × 28 m` (`yaw +42°`) | **Infantry-only** town riverfront seam linking SW Motels to NE Parkway |
| River Exit (NW Town) | `(-395, -320)` | `+0.2 m` bed | `26 m` | Exits town floor past stone retaining walls |

### B. Paved Roads, Switchback Heights & Trails (`ROAD_SEGMENTS`)

| Corridor | Surface & Half-Width | Key Waypoints `(X, Z, Elev)` | Max Grade | Tactical Clearance Notes |
| --- | --- | --- | --- | --- |
| **US-441 Diagonal Highway** | `asphalt`, `halfWidth: 7.5 m` (`15 m` clear) | `(-455,-255,+3.2m)` → `(-215,-95,+4.4m)` → `(-15,-15,+5.5m Bridge #1)` → `(+30,+12,+5.2m Gate)` → `(+195,+115,+6.8m Y-Merge)` → `(+300,+95,+9.0m Lodge)` → `(+465,+70,+10.5m)` | `3.2%` | Fast `1.35×` wheeled / `1.15×` tracked armor spine; zero trees/buildings on corridor |
| **Highline Bypass Switchback** | `asphalt`, `halfWidth: 6.0 m` (`12 m` clear) | `(-355,-185,+3.8m)` → `(-395,-95,+5.0m)` → `(-420,+65,+11.0m Hairpin 1)` → `(-260,+205,+19.2m Viaduct Terrace)` → **`(-110,+225,+22.0m Overlook Hairpin)`** → `(+45,+218,+20.0m East Spur)` → `(+145,+225,+14.2m Hairpin 2)` → `(+175,+155,+7.2m Bridge #2)` → `(+195,+115,+6.8m)` | `10.8%` | Fully wheeled-passable (`≥ 12 m` clear). Inner drop-off has `|∇elev| = 0.55–0.78` cliff scarp blocking off-road shortcuts |
| **Town Parkway North Strip** | `cobblestone` / `asphalt`, `halfWidth: 6.0 m` | `(-295,-305,+2.8m)` → `(-205,-245,+3.4m)` → `(-125,-185,+4.0m)` → `(-45,-155,+4.8m)` | `2.8%` | Urban-to-forest approach on NE river bank |
| **LeConte Creek & Rhododendron Ravine Trail** | `mudroad` / forest footpath, `halfWidth: 3.5 m` | `(-45,-155,+4.8m)` → `(+55,-215,+9.5m)` → `(+185,-205,+13.0m)` → `(+295,-120,+11.5m)` → `(+335,+25,+9.8m)` | `14.5%` | Concealed dense-canopy (`0.54` cover) infantry & tracked-scout bypass behind East Knob |

### C. Major Elevation Landforms & Impassable Cliff Scarps (`|∇elev|` Guardrails)

| Landform | Anchor `(X, Z)` | Peak Elev | Slope / Passability | Tactical Impact |
| --- | --- | --- | --- | --- |
| **Highline Overlook Crest** | `(-110, +225)` to `(+45, +218)` | **`+22.0 m`** | Playable road terrace (`≤ 11%`); inner north cliff `|∇elev| = 0.58–0.78` (**impassable**) | Commands `+16.5 m` over Bridge #1, `+14.8 m` over Bridge #2, `+12.5 m` over Citadel — shoots over `8 m` canopies |
| **East Gorge Shoulder Knob** | `(+150, -110)` | **`+17.5 m`** | SW gorge face `|∇elev| = 0.54` (**vehicle-impassable**); NE back-slope `15%` (infantry/light) | Forms crossfire V with Highline Ridge; vulnerable to mortar suppression & Ravine envelopment |
| **SW Cove Mountain Rim** | `(-460..-260, +265..+320)` | `+32–36 m` | Sheer wall `|∇elev| > 0.80` (**impassable to all**) | Natural southern visual frame & western reverse-slope silhouette |
| **NE Smoky Mountain Wall** | `(+240..+480, -320..-195)` | `+34–38 m` | Sheer wall `|∇elev| > 0.80` (**impassable to all**) | Boxes in the Rhododendron Ravine flank |
| **SE Sugarlands Backdrop** | `(+350..+480, +215..+320)` | `+28–34 m` | Steep granite ledges `|∇elev| > 0.75` | Protects Defender Citadel rear edge |

### D. Victory Locations (`INITIAL_VLS`, 5 Objectives)

| VL # | Name | Center `(X, Z)` | Radius | Starting Owner | Breakthrough Role & Counter-Siege Trigger |
| --- | --- | --- | --- | --- | --- |
| **VL 1** | **Riverfront Crossing** | `(-185, -145)` | `44 m` | **Neutral (`0`)** | Urban-to-river seam around Footbridge & Boulder Ford; contested in first 90 s |
| **VL 2** | **Stone Park Gateway** | `(+28, +10)` | `46 m` | **Defender (`-100`)** | Iconic gorge choke; capturing opens US-441 armor lane & **triggers Mobile Reserve** |
| **VL 3** | **Highline Overlook** | `(-105, +220)` | `44 m` | **Defender (`-100`)** | `+22 m` ridge hairpin; capturing flips valley LOS & **triggers Mobile Reserve** |
| **VL 4** | **East Knob Bastion** | `(+145, -110)` | `42 m` | **Defender (`-100`)** | Entrenched AT/trench knoll; capturing breaks the gorge crossfire V |
| **VL 5** | **Visitor Lodge Citadel** | `(+300, +95)` | `52 m` | **Defender (`-100`)** | Final Park HQ & Y-Merge citadel; seizing VL 5 + ≥ 3 total VLs achieves Breakthrough Victory |

### E. Buildings & Cover Budget (`25 / 32` Hard Limit — 7 Slots Headroom)

| Zone | IDs | Count | Engine `kind` & Asset | Key Coordinates `(X, Z)` | Cover / Role |
| --- | --- | --- | --- | --- | --- |
| **NW Town — Riverfront Motels** | `T1–T4` | `4` | `apartment` (`apartment_*.glb`) | `(-335,-145)`, `(-280,-115)`, `(-215,-225)`, `(-150,-170)` | `0.85` cover, 3-story rooftop/upper-floor recon sightlines |
| **NW Town — Chalets & Inns** | `T5–T14` | `10` | `house` (`rural_house.glb` + stone/timber styles) | `(-415,-225)`, `(-375,-245)`, `(-350,-110)`, `(-295,-175)`, `(-245,-145)`, `(-185,-115)`, `(-260,-275)`, `(-175,-265)`, `(-105,-215)`, `(-60,-170)` | `0.74` cover, tight urban-to-forest staging & alley CQB |
| **Bypass Base Cottages** | `T15–T16` | `2` | `house` (timber lodge style) | `(-425,-125)`, `(-365,-50)` | `0.74` cover, masks Bypass Switchback entry |
| **Park Gateway Gatehouse** | `G1` | `1` | `gateway` (**Hero #1** `park_gateway_arch.glb`) | `(+30, +12)` (arch spans road `≥ 14 m × 6 m`; solid stone ranger house wing on NE shoulder `(+42, -2)`) | `0.86` cover, garrisonable forward checkpoint |
| **Entrenched Pillbox Bunkers** | `B1–B4` | `4` | `bunker` (**Hero #3** `pillbox_bunker.glb`) | `B1 (+68,-28)`, `B2 (+25,+72)`, `B3 (-70,+210)`, `B4 (+140,-108)` | `0.90` cover, `500 HP`, `±72°` directional embrasure watch arcs |
| **Visitor Lodge Citadel** | `L1` | `1` | `lodge` (**Hero #4** `visitor_lodge.glb`) | `(+325, +88)` | `0.84` cover, `360 HP`, 2-story cutaway HQ |
| **Park HQ Outbuildings** | `L2–L4` | `3` | `house` (NPS rustic stone/timber style) | `L2 (+275,+42)`, `L3 (+355,+135)`, `L4 (+210,+145)` | `0.74` cover, Y-Merge toll cabin & HQ barns |
| **TOTAL BUILDINGS** | — | **`25`** | **Strictly `≤ 32` (`Uint32Array` safe)** | — | Plus `54` cover props (sandbags, jersey chicanes, hedgehogs, 3 truck wrecks, 6 ammo crates) & `28` hemlock/hardwood forest groves |

---

## 4. Entrenched Fortifications, Watch Arcs & Mobile Counterattack Reserve

### A. Interlocking Pillboxes, Trenches & Crew Weapons (`holdFire: true` Ambush Doctrine)

| Position | Coord `(X, Z, Elev)` | Garrison / Asset | Watch Bearing (`±72°` / `±45°`) | Dead-Angle / Counterplay |
| --- | --- | --- | --- | --- |
| **B1 — Gate North Pillbox** | `(+68, -28, +8.5m)` | `HMG Team` (`cover 0.90`) | `212°` (Bridge #1 exit + Boulder Ford) | Blind from Highline Overlook (`+22 m`) & East Ravine rear; breach with smoke + thermobaric |
| **B2 — Gorge South Pillbox** | `(+25, +72, +10.2m)` | `Rifle Squad` (`cover 0.90`) | `308°` (US-441 tarmac + Bridge #1 deck) | Blind from directly above on Highline cliff (`B2` sits below cliff toe!) |
| **B3 — Highline Overlook Pillbox** | `(-70, +210, +21.5m)` | `Rifle Squad` (`cover 0.90`) | `268°` (West Bypass climbing terrace) | Outflankable on foot via steep southern shoulder woods or suppressed by 120mm HE / MBT smoke push |
| **B4 — East Knob Pillbox** | `(+140, -108, +17.2m)` | `Command / Rifle` (`cover 0.90`) | `235°` (Gorge waist + NW Town edge) | Completely blind to NE Rhododendron Ravine infiltration (`045°` rear arc) |
| **AT-1 — Gateway 100mm AT** | `(+115, +55, +7.5m)` | `100mm AT Gun` (`275 m`, sandbag pit) | `302°` (`±45°`) straight up US-441 | Eliminated by smoke-screened bypass or plunging Overlook ATGM fire |
| **AT-2 — East Knob 100mm AT** | `(+122, -88, +15.8m)` | `100mm AT Gun` (`275 m`, dug-in) | `245°` (`±45°`) sweeping Bridge #1 & Town | Rolled up by infantry coming through LeConte Alley & Rhododendron Ravine |
| **ATGM-1 — Overlook Crest** | `(-45, +218, +21.8m)` | `Tandem ATGM` (`305 m`, Trench `TR5`) | `315°` (Dual: Bypass climb + Valley road) | Must be contested early in the Highline Ridge armor/recon duel |
| **TR1–TR12 — Zig-Zag Trenches** | 12 authored segments (`earthworks.js`, `0.78` cover) | Gate (`TR1–3`), Overlook (`TR4–5`), East Knob (`TR6–8`), Y-Merge (`TR9–10`), Citadel (`TR11–12`) | Interlocking local fields of fire | Sculpted into `0.67 m` subdivided terrain with timber revetments & sandbag parapets |
| **Mortar-1 — Citadel Battery** | `(+380, +35, +12.5m)` | `82mm Medium Mortar` | Indirect full-gorge coverage | Pre-registered on Bridge #1 & Overlook Hairpin; counter-battery or Ravine raid silences it |

### B. Mobile Counterattack Reserve (Counter-Siege Signature Mechanic)
- **Staging:** Concealed behind Visitor Lodge & Park HQ barns at `(+375, +145, +10.2 m)` (out of initial LOS from both town and Overlook).
- **Composition (Seeded Variety via `seed & 1`):**
  - *Seed Even ("Mechanized Counter-Push"):* `1× Marten/BMP Tracked IFV` + `1× Mounted Rifle Squad` + `1× Recon Car / Cavalry`.
  - *Seed Odd ("Heavy Counter-Armor"):* `1× Main Battle Tank (MBT)` + `1× Rifle Squad` + `1× Engineer Team`.
- **Trigger & AI Doctrine (`aiCommander.js` + `highlineMission.js`):**
  1. Remains in concealed `reserve` posture while Defender holds both VL #2 (Gateway) and VL #3 (Overlook).
  2. The moment **VL #3 (Overlook) OR VL #2 (Gateway) drops below `50%` Defender capture** (or `t = 420 s` if attacker crosses Y-Merge), the reserve commits under defensive smoke (`mortar_smoke` screening Y-Merge):
     - If **Overlook fell:** Reserve pushes across **Bridge #2 (`+175, +155`)** and up to the **East Ridge Spur (`+45, +218`)** to block the Bypass descent and counter-ambush attackers coming off the hairpin!
     - If **Gateway fell first:** Reserve counter-attacks down **US-441** into the Y-Merge & Gate rear while `B4` and `B3` maintain crossfire!

---

## 5. Asymmetric Force Rosters & Combined-Arms Counterplay

### Attacker Breakthrough Task Force (Orelia — Assault Clock: `15:00`, Start Tickets: `260`)
Designed to reward multi-axis synchronization (smoke + ridge duel + infantry infiltration + thermobaric breach):
- **Command & Fire Support:** `1× Command Squad` (Officer + Quad-Drone for spotting over canopies), `1× 120mm Off-Map HE Battery`, `2× Off-Map / Mortar Smoke Screens` (`mortar_smoke` + `mortar_light`).
- **Gorge Spearhead (Heavy + Breach):** `2× Modernized MBT`, `2× Breach / Thermobaric Assault Squads` (`thermobaric` cuts `0.90` bunker cover by 55%!), `1× Engineer Squad` (repairs armor in town cover).
- **Highline Bypass Task Group (Mobile Ridge Duelists):** `2× Tracked IFV` (or `1× IFV + 1× Wheeled BTR`), `1× Recon Car` (`295 m` sight, 30mm cannon, smoke), `1× Cavalry Scout Truck`, `2× Core Rifle Squads` (can pre-board transports in Deploy!).
- **LeConte Ravine Infiltrators:** `2× Scout Teams` (`305 m` sight, concealed), `1× ATGM Team` (for seizing Overlook Hairpin to snipe Citadel & Bridge #2!), `1× MG Team`.

### Entrenched Defender Garrison (Severia — Start Tickets: `220`, Pre-Owned VLs #2–#5)
- **Forward Screen (Town Seam):** `1× Scout Team` + `1× Cavalry` in NW Town Edge (`VL 1`) to delay and spot attacker main axis before withdrawing across Bridge #1 / Footbridge.
- **Fortified Strongpoints:** `4× Garrisoned Bunker/Trench Teams` (`1× Command`, `2× Rifle`, `2× HMG Teams`), `2× 100mm AT Guns`, `1× Tandem ATGM`, `1× 82mm Medium Mortar`.
- **Mobile Counterattack Reserve:** `1× IFV + 1× Rifle + 1× Recon/Cavalry` (or `MBT` variant on odd seeds).

---

## 6. Tactical Deployment Zones & Opening Presets

### Setup Zones
- **Attacker Setup Zone (NW Basin, Split-Bank Connected):**
  - *Primary Armor/Vehicle Box (SW Bank Town & Bypass Entry):* `X ∈ [-465, -210]`, `Z ∈ [-295, -55]`.
  - *Forward Foot/Recon Pocket (NE Bank Town Parkway):* `X ∈ [-275, -110]`, `Z ∈ [-305, -175]` (linked across river via Steel Truss Footbridge).
- **Defender Setup Zone (Diagonal Gorge to Citadel):**
  - *Main Fortified Belt:* All terrain SE of the diagonal line `(X + Z) ≥ -15` (`Gateway`, `Overlook`, `East Knob`, `Y-Merge`, `Visitor Lodge`), plus a forward recon picket box around `VL 1` (`X ∈ [-220, -100], Z ∈ [-185, -90]`).

### 3 Map-Specific Deployment Presets (`deploymentPresets.js`) & Opening Orders (`openingOrders.js`)
1. **`Highline Hook` (Recommended — Vertical Pincer):** Stages `IFVs + Recon + Cavalry + ATGM` pre-boarded at the western Switchback entry (`-395, -95`) to rush the `+22 m` Overlook Hairpin, while `MBTs + Smoke + Breachers` fix the Park Gateway frontally.
2. **`Gorge Hammer` (Smoke & Breach Direct Thrust):** Concentrates `2× MBT + 2× Breachers + Engineers + Command` along US-441 (`-285, -135`) behind double mortar smoke to crack Bridge #1 and `B1/B2` before the reserve reacts, with Scouts screening both flanks.
3. **`Double Envelopment` (Ravine + Ridge Squeeze):** Splits infantry/breachers across the NE Steel Truss Footbridge into LeConte Alley / Rhododendron Ravine to roll up `East Knob (VL 4)` simultaneously with a mechanized climb up the Highline Bypass (`VL 3`), starving the Park Gateway of both crossfire anchors.

---

## 7. Four Bespoke Blender 4.5 LTS Hero Landmarks (`tools/gen_park_gate.py`)

All 4 GLBs strictly adhere to `ENGINE_SPEC.md`: `2.5–5.0 MiB` each, `8k–22k` tris, Y-up, exact `minY = 0.0000`, 32-ray hemisphere baked vertex AO (`COLOR_0`), embedded 1K JPEG PBR textures, zero invalid UVs.

| # | Filename (`assets/models/`) | Poly / Size Budget | Architectural & Golden-Hour Visual Identity | Engine Integration Contract |
| --- | --- | --- | --- | --- |
| **1** | `park_gateway_arch.glb` | `14k–20k` tris, `≤ 4.5 MiB` | **Monumental Stacked-Fieldstone & Timber Park Gateway + Ranger Gatehouse:** Twin rough-coursed river-cobble piers, dark-stained cedar beam portal with weathered brass/gold park placard, attached stone-and-shingle ranger gatehouse, split-rail cedar wings. Warm golden-hour grazing light catches the stone mortar courses. | Clear central road aperture **`≥ 15 m` wide × `≥ 6.5 m` tall** over US-441; solid garrisonable gatehouse wing (`kind: 'gateway'`, `cover: 0.86`, `maxHp: 420`). |
| **2** | `stone_arch_bridge.glb` | `14k–22k` tris, `≤ 5.0 MiB` | **CCC Double-Arch Dressed-Granite Bridge:** Inspired directly by the HAER West Prong span (`refs/02`) — two heavy stone masonry arches, pointed river cutwater pier, low dressed-granite parapets with timber guardrails and mossy water-line staining. | Explicit `bridge-deck` node synced to `CROSSINGS[0].deckY (+5.5 m)`, `14 m` clear roadway width, `34 m` span with deep sloped bank abutments. |
| **3** | `pillbox_bunker.glb` | `8k–14k` tris, `≤ 3.5 MiB` | **Camouflaged Mountain Fieldstone & Concrete Pillbox:** Low-profile poured-concrete casemate clad in local Appalachian sandstone slabs, timber-log blast brow, recessed wide horizontal firing embrasure, and sandbagged roof apron (instanced at `B1–B4`). | `kind: 'bunker'`, `garrisonable: true`, `stories: 1`, `cover: 0.90`, `maxHp: 500`, footprint `10 × 8 × 3.4 m`; concrete gun-room interior cutaway via `buildingInterior.js`. |
| **4** | `visitor_lodge.glb` | `14k–22k` tris, `≤ 5.0 MiB` | **Sugarlands Rustic Stone & Log Park HQ Citadel:** Mission-66 / Appalachian park flagship (`refs/03`) — steep dark standing-seam gable roof, massive tapering river-stone chimney, heavy timber colonnade porch, warm amber interior window glow contrasting against dusk shadows. | `kind: 'lodge'`, `garrisonable: true`, `stories: 2`, `cover: 0.84`, `maxHp: 360`; full 2-story interior cutaway for room-to-room endgame assault. |

*Zero-MB Procedural Dressing (`highlineLandscape.js`):* Instanced wet river-boulder fields, whitewater riffle foam ribbons, stacked-stone town retaining walls, the **Steel Truss Pedestrian Footbridge** (dark weathered iron arch span), split-rail roadside fences, and Appalachian hemlock + golden-hour amber-tipped hardwood groves (`< 15` instanced draw calls total).

---

## 8. Golden-Hour Dusk Visual Direction & Atmospheric Rendering Spec

- **Solar Geometry (`battleRenderer.js`):** Low WSW sun (`azimuth ~252°`, `elevation ~14°`) slicing diagonally across the canyon walls, casting long cool-slate shadows from the Highline Cliff Rim across the valley floor while igniting the **Stone Park Gateway**, **East Shoulder Knob**, and **Visitor Lodge timber eaves** in glowing late-afternoon gold.
- **Atmosphere & Fog:** `FogExp2` (`density: 0.00046`) tinted **Storm-Slate Blue (`#3B4C5E`)** with subtle warm horizon scattering (`#D98A42` directional sun + `#4B5E73` cool sky / `#2C2A26` ground hemisphere fill).
- **Terrain Shader Upgrade:** Map-gated slope-altitude rock splatting (`smoothstep(0.42, 0.72, 1.0 - vNormalY)`) reveals wet **Ocoee Precambrian blue-grey granite** along the Highline Cliff Escarpment and gorge cuts, contrasting sharply against dark **Appalachian Hemlock (`#1E3328`)**, **Golden-Amber Ridge Foliage (`#C87A2A`)**, and **Warm Sandstone Masonry (`#8C7A65`)**.
- **WebAudio Soundscape (`combatAudio.js`):** Spatial rushing mountain-river rapids tied to the diagonal West Prong polyline, plus high-elevation ridge wind sweeping over the `+22 m` Overlook Hairpin.
