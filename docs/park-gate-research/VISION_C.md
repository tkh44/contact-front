# Vision Board C — Three-Tier Defense-in-Depth Bastion (Overcast Smoky Rain-Mist)

> **Concept Board Plate:** [`vision_board_c.png`](./vision_board_c.png)  
> **Inspiration:** Southern Gatlinburg urban-to-forest threshold & Great Smoky Mountains National Park US-441 / West Prong / Bypass / Sugarlands corridor (distilled for Contact Front's `960 × 640 m` scale — NOT a literal replica)  
> **Theme & Lighting:** Moody overcast Blue Ridge rain-mist — wet dark asphalt, slate canyon fog, deep emerald hemlocks, warm amber lodge windows, razor-sharp tracer & thermobaric contrast  
> **Gameplay Identity:** Ruthless, progressive **3-chapter asymmetric breakthrough** (Orelia Task Force attacking vs. Severian Guard Army entrenched defense-in-depth with elastic smoke fallback and a triggered Twin-Creek armored counterattack)

---

## 1. Map Name Candidates (Original & Grounded)

1. **Laurel Gate** *(Primary Recommendation)* — Grounded in the wet Appalachian mountain-laurel/rhododendron ravines and the monumental stacked-stone Park Gate choke. Clean, memorable, and sits naturally beside *Siversk Crossing*, *Orchard Vale*, and *Broken Axle*.
2. **Slate Gap** — Evokes both the dark rain-slick Ocoee slate/sandstone canyon walls and the narrow mountain pass geometry; reads like an authentic military map sheet name.
3. **Hemlock Notch** — Captures the towering wet eastern hemlock canopy tunnel and the classic Appalachian "notch" pass choke point.

---

## 2. Strategic Concept & 3-Tier Progressive Chapter Flow

Oriented along the full **`960 m` West-to-East axis** (`X ∈ [-480, +480]`, `Z ∈ [-320, +320]`; `-Z` = North, `+Z` = South), **Laurel Gate** spaces its three defensive echelons **290–350 m apart** so each tier fights as a distinct tactical chapter matching Contact Front's real weapon ranges (rifles `140–150 m`, HMGs `244 m`, 100mm AT `275 m`, ATGMs `270–305 m`).

### Tier 1 — Contested Creekside Town Strip (`X ∈ [-480, -165]`, Elev `+1.5 to +5.0 m`)
- **Setting:** Compressed alpine-gabled riverfront motels, wet-asphalt US-441 Parkway, stacked-stone LeConte retaining walls, a 2-lane **Riverfront Parkway Road Bridge**, and a cambered **Steel Truss Arch Footbridge** spanning the boulder-choked West Prong River.
- **Tactical Chapter:** A Severian forward security screen (Ranger Patrol, Anvil MG, Jackal Light Cavalry) delays the attacker's approach from the motel rooftops and stone walls, attempting to bleed reconnaissance and force early smoke use.
- **Payoff:** Clearing **VL1 (Creekside Strip)** unlocks multi-story motel rooftop fire-support positions (`~210–250 m` from the Park Gate), secures the **Parkway Road Bridge** (gateway to the north Cliff-Cut Bypass ramp), and opens the **Steel Footbridge** for infantry infiltration along the north bank. Once pressed, surviving screen units pop smoke (`AI_SMOKE_WITHDRAW`) and pull back through the Gate to reinforce Tier 2.

### Tier 2 — The Park Gate Kill-Box & Twin High-Risk Flanks (`X ∈ [-165, +195]`, Elev `+3.5 to +22.0 m`)
- **Center Meat-Grinder (`Z ∈ [-70, +70]`):** US-441 narrows into a shadowed `125 m` hemlock canyon throat straddled by the **Stacked-Stone Park Gate Arch** (`X = -34, Z = 0`), a jersey/hedgehog chicane roadblock, and immediately behind it the **CCC Double-Arch Stone Bridge** (`X = +14, Z = +4`). Two camouflaged concrete-and-fieldstone pillboxes — **Hemlock-1** (`+42, -56`, `+9.5 m`) and **Laurel-2** (`+54, +58`, `+11.0 m`) — interlock their `±72°` embrasure watch arcs directly across the Arch and Bridge, backed by terrain-carved zig-zag trenches (`cover: 0.78`) and a dug-in **100mm AT Gun** (`+74, +14`, `275 m` range). Frontal armor rushing US-441 dies in seconds unless you **blind the pillboxes with mortar/vehicle smoke, suppress the east bank with HE, and push Thermobaric Breach Teams (`cover × 0.45`) into assault range**.
- **North High-Risk Armor Gamble — Cliff-Cut Bypass Viaduct Road (`Z ∈ [-245, -165]`, Elev `+15.5 to +22.0 m`):** Climbing from the Parkway Bridge via a sunken stone switchback (`≤ 6.1%` grade), a tight `11 m`-wide (`halfWidth 5.5 m`) ledge road hugs the north granite rim with a sheer `+18 m` impassable cliff drop-off (`|∇elev| > 0.75`) on its gorge side. Guarded head-on by **Cliff-3 Pillbox** (`+95, -212`) and an ATGM team at **VL3 (Viaduct Overlook)**, an armored push here cannot disperse or easily reverse — but cracking it hands you **true heightfield over-canopy LOS** (`+17 m` above valley trees!) into the Park Gate rear AND a fast downhill road to the **Y-Merge** behind Tier 2.
- **South Concealed Infantry Flank — Mynatt Orchard Ravine & Boulder Ford (`Z ∈ [+145, +245]`, Elev `+4.5 to +11.5 m`):** Shielded in dead ground behind the **East Gorge Shoulder Knob** (`+62, +115`, `+16.5 m`), a wet rhododendron/hemlock cove winds down to the **Mynatt Boulder Ford** (`+118, +196`, `kind: 'ford'`). Because `forest` (`0.0×` wheeled) and `ford` (`0.0×` wheeled/tracked) plus steep ravine cheeks lock out all armor, this is a pure **dismounted infantry / scout / breach infiltration lane**. Seizing **VL4 (Orchard Ford)** lets squads creep up behind `Laurel-2` Pillbox's blind rear arc (`outside ±72°`) and threaten Tier 3 from the south.

### Tier 3 — Sugarlands Visitor Lodge Citadel & Twin-Creek Reserve Ridge (`X ∈ [+195, +480]`, Elev `+8.5 to +19.5 m`)
- **Setting:** The canyon widens slightly into a misty stone-curbed flagstone plaza crowned by the **Sugarlands Visitor Lodge Citadel** (`+336, -18`, `+11.0 m`, warm amber interior glow piercing slate rain-mist), overlooked by **Ridge-4 Pillbox** (`+265, -108`, `+15.5 m`) and backed by the forested **Twin-Creek Reserve Ridge** (`+330..+455, +55..+195`, `+13 to +19.5 m`) above the headwater river bend.
- **Elastic Fallback & Counterattack Climax:** The moment **VL2 (Park Gate Arch)** or **VL3 (Viaduct Overlook)** falls — or attacker armor crosses `X > +140` — surviving Tier 2 infantry pop smoke and fall back into Tier 3's prepared citadel trenches, while Severia's **Twin-Creek Mobile Counterattack Reserve** (Heavy Breakthrough MBT w/ ERA + Tracked IFV + Guards Breach Squad concealed behind the Park Service Garage & Reserve Ridge) surges forward under a 120mm HE/smoke fire mission. Overextended attackers who raced past the Gate without consolidated AT/smoke get shattered; disciplined combined-arms commanders catch the counterattack in crossfire from the Viaduct Y-Merge and Orchard Ridge and storm the Lodge room-to-room.

---

## 3. Master `960 × 640 m` Coordinate Table (Engine-Verified)

*Bounds: `X ∈ [-480, +480]` (West→East), `Z ∈ [-320, +320]` (North `-Z` → South `+Z`). All grades, road clearances (`halfWidth ≥ 5.5 m`), river slopes, and `≤ 32` building limits comply with `ENGINE_SPEC.md`.*

### 3.1 Elevation & Topographic Anchors

| Zone / Feature | Center `(X, Z)` | Footprint / Extent | Elevation (m) | Terrain / LOS Role |
|---|---:|---|---:|---|
| **NW River Outflow & Town Basin** | `(-420, -40)` | `X ∈ [-480, -165], Z ∈ [-60, +160]` | `+1.5 to +4.5 m` | Flat urban staging & asphalt approaches |
| **North Outer Mountain Wall** | `(-50, -295)` | `Z ∈ [-320, -255]` | `+26.0 to +38.0 m` | Impassable steep granite/hemlock canyon rim (`cliff`) |
| **Cliff-Cut Bypass Viaduct Ledge** | `(-20, -224)` | `X ∈ [-275, +165], Z ∈ [-238, -210]` | `+15.5 to +22.0 m` | Narrow `11 m` armor gamble; `+18 m` cliff drop on south edge |
| **Bypass Gorge Escarpment (Cliff Band)** | `(0, -172)` | `X ∈ [-230, +155], Z ∈ [-206, -138]` | `+20.0 → +4.0 m` | `|∇elev| ≈ 0.78` (`cliff`: impassable to all units; funnels armor) |
| **Park Gate Gorge Floor** | `(0, 0)` | `X ∈ [-145, +175], Z ∈ [-65, +65]` | `+3.5 to +6.5 m` | `~125 m` narrow defile kill-box (`< 2.5%` road grade) |
| **East Gorge Shoulder Knob** | `(+62, +115)` | Radius `58 m` | `+16.5 m` | Wooded rocky knoll masking Mynatt Ravine from Bypass/Gate LOS |
| **Mynatt Orchard Ravine** | `(+60, +205)` | `X ∈ [-140, +240], Z ∈ [+165, +245]` | `+4.5 to +8.5 m` | Wet hemlock/rhododendron infantry-only dead ground |
| **South Outer Mountain Wall** | `(+50, +295)` | `Z ∈ [+255, +320]` | `+24.0 to +36.0 m` | Impassable southern Smoky ridge wall (`cliff`) |
| **Sugarlands Citadel Plaza** | `(+332, -14)` | `X ∈ [+255, +410], Z ∈ [-85, +45]` | `+9.5 to +11.5 m` | Flagstone plaza & rustic stone Visitor Lodge HQ |
| **Twin-Creek Reserve Ridge** | `(+390, +115)` | `X ∈ [+305, +470], Z ∈ [+55, +210]` | `+13.5 to +19.5 m` | Reverse-slope reserve staging & overlooking fallback crest |

### 3.2 Roads & Maneuver Corridors (Zero Building/Forest Overlap)

| Corridor | Surface | Half-Width (Total) | Max Grade | Waypoint Polyline `(X, Z)` [Elev] |
|---|---|---:|---:|---|
| **US-441 Main Highway** | `asphalt` (`1.35×`/`1.15×`) | `8.0 m` (`16 m`) | `2.4%` | `(-480,+38)[+2.2]` → `(-340,+32)[+2.6]` → `(-220,+18)[+3.1]` → `(-120,+6)[+3.8]` → `(-34,0)[+4.5]` *(Gate Arch)* → `(+14,+4)[+5.8]` *(CCC Bridge)* → `(+115,+6)[+6.4]` → `(+195,-8)[+7.8]` → `(+258,-24)[+9.2]` *(Y-Merge)* → `(+340,-44)[+10.8]` → `(+480,-34)[+11.5]` |
| **River Road (Tier 1 Spur)** | `asphalt` | `6.0 m` (`12 m`) | `2.0%` | `(-435,+118)[+3.2]` → `(-320,+102)[+3.4]` → `(-215,+84)[+3.8]` → `(-145,+26)[+4.0]` *(merges US-441)* |
| **Cliff-Cut Bypass Viaduct** | `asphalt` / `cobblestone` | `5.5 m` (`11 m`) | `6.1%` | `(-298,+26)[+2.8]` → `(-292,-62)[+3.0]` *(Parkway Bridge)* → `(-285,-138)[+6.5]` → `(-345,-182)[+11.0]` *(Switchback)* → `(-275,-228)[+15.5]` → `(-170,-234)[+18.5]` → `(-40,-226)[+20.5]` → `(+65,-218)[+21.5]` *(Overlook)* → `(+165,-172)[+17.0]` → `(+222,-98)[+12.5]` → `(+258,-24)[+9.2]` *(Y-Merge)* |
| **Mynatt Ravine Trail (Infantry)** | `forest` / `mudroad` | `3.5 m` *(infantry)* | `14%` | `(-210,+132)[+4.5]` → `(-110,+198)[+6.5]` → `(+20,+218)[+5.8]` → `(+118,+196)[+4.9]` *(Boulder Ford)* → `(+195,+216)[+8.5]` → `(+252,+158)[+11.5]` → `(+320,+92)[+12.8]` |

### 3.3 Downhill Polyline River (`West Prong`) & `CROSSINGS[]`

- **Centerline (East → West, flowing downhill):** `(+480,+125)[+7.4m]` → `(+340,+140)[+6.6m]` → `(+210,+182)[+5.6m]` → `(+118,+196)[+4.9m]` → `(+48,+128)[+4.2m]` → `(+24,+58)[+3.8m]` → `(+14,+4)[+3.5m]` → `(-6,-68)[+2.7m]` → `(-105,-92)[+2.1m]` → `(-188,-86)[+1.7m]` → `(-292,-62)[+1.0m]` → `(-390,-82)[+0.4m]` → `(-480,-104)[+0.0m]`. Channel half-width `7.5–9.5 m` (`water: 0.0×` all units).

| ID | Crossing Name | Center `(X, Z)` | Kind | Width × Length | Deck Y | Access Rules |
|---|---|---:|---|---:|---:|---|
| `C1` | **Riverfront Parkway Road Bridge** | `(-292, -62)` | `bridge` | `12 m × 26 m` | `+3.0 m` | All vehicles & infantry; connects Town Strip to Bypass ramp |
| `C2` | **Steel Truss Arch Footbridge** | `(-188, -86)` | `bridge` *(inf)* | `4.5 m × 24 m` | `+3.4 m` | Infantry-only (bollard-narrowed); bypasses Parkway Bridge onto north trail |
| `C3` | **CCC Double-Arch Stone Bridge** | `(+14, +4)` | `bridge` | `14 m × 30 m` | `+5.8 m` | Hero landmark (`stone_arch_bridge.glb`); sole center US-441 armor span |
| `C4` | **Mynatt Boulder Ford** | `(+118, +196)` | `ford` | `10 m × 20 m` | `+4.9 m` | **Infantry `0.72×` / Amphib `0.78×`; Wheeled & Tracked `0.0×` (blocked)** |

### 3.4 Victory Locations (`INITIAL_VLS`, 5 Objectives)

| ID | Objective Name | Tier | Center `(X, Z)` | Radius | Start Owner / Cap | Tactical Value |
|---|---|---|---:|---:|---|---|
| `VL1` | **Creekside Strip** | Tier 1 | `(-215, +28)` | `32 m` | Neutral (`0`) *(screened)* | Secures motel rooftops, town ammo caches, and Parkway Bridgehead |
| `VL2` | **Park Gate Arch** | Tier 2 (Center) | `(-8, +4)` | `30 m` | Severia (`-100`) | Primary choke; capture triggers Tier 3 elastic fallback & counterattack |
| `VL3` | **Viaduct Overlook** | Tier 2 (North) | `(+55, -216)` | `26 m` | Severia (`-100`) | `+21.5 m` over-canopy LOS into Gate rear; opens Y-Merge descent |
| `VL4` | **Orchard Ford** | Tier 2 (South) | `(+115, +172)` | `28 m` | Severia (`-100`) | Concealed infantry bridgehead to roll up `Laurel-2` & Twin-Creek flank |
| `VL5` | **Sugarlands Citadel** | Tier 3 (HQ) | `(+332, -14)` | `36 m` | Severia (`-100`) | Decisive Breakthrough VP; Visitor Lodge compound & Flagstone Plaza |

> **Breakthrough Victory Condition (`laurelGateMission.js`):** 15-minute assault clock (`MAX_BATTLE_TICKS`). Orelia wins immediately by capturing **VL5 (Sugarlands Citadel)** while holding at least **2 other VLs**, OR by holding **4 of 5 VLs** for 90 continuous seconds, OR by routing Severia. Severia wins by holding out until time expires or exhausting Orelia's assault tickets.

### 3.5 Buildings Inventory (`26 / 32` Hard Cap — 6 Slots Headroom)

| Tier | IDs | Count | Building Type / Model | Exact Coordinates `(X, Z)` & Roles |
|---|---|---:|---|---|
| **Tier 1 Town Strip** | `B01–B04` | 4 | Riverfront Motels (`apartment_*`, 3-story, `cover: 0.85`) | `(-372,-12)`, `(-248,-24)`, `(-222,+58)`, `(-168,-26)` — multi-story fire-support & CQB hubs |
| **Tier 1 Town Strip** | `B05–B12` | 8 | Alpine Chalets / Lodges (`rural_house` stone/timber styles, `cover: 0.74`) | `(-410,+82)`, `(-355,+74)`, `(-322,+136)`, `(-275,+66)`, `(-262,+124)`, `(-192,+112)`, `(-164,+48)`, `(-335,-118)` |
| **Tier 1 Town Strip** | `B13–B14` | 2 | Creekside Stone Pump & Retaining Sheds (`rural_house`, `cover: 0.74`) | `(-238,-126)` (north bank ambush house), `(-148,+128)` (Mynatt trailhead entry) |
| **Tier 2 Kill-Box** | `B15` | 1 | **Park Gate Ranger Gatehouse** (`park_gateway_arch.glb` N-wing, `cover: 0.84`) | `(-34, -22)` — flanks the `16 m`-wide passable stacked-stone Park Gate Arch at `(-34, 0)` |
| **Tier 2 Kill-Box** | `B16` | 1 | **Pillbox "Hemlock-1"** (`pillbox_bunker.glb`, `kind:'bunker'`, `cover: 0.90`, `500 HP`) | `(+42, -56)` elev `+9.5 m`, watch yaw `172°` (`±72°` arc sweeps Gate Arch & CCC Bridge) |
| **Tier 2 Kill-Box** | `B17` | 1 | **Pillbox "Laurel-2"** (`pillbox_bunker.glb`, `kind:'bunker'`, `cover: 0.90`, `500 HP`) | `(+54, +58)` elev `+11.0 m`, watch yaw `-162°` (`±72°` arc crossfires Gate Arch & Bridge; **blind to south rear!**) |
| **Tier 2 Kill-Box** | `B18` | 1 | **Pillbox "Cliff-3"** (`pillbox_bunker.glb`, `kind:'bunker'`, `cover: 0.90`, `500 HP`) | `(+95, -212)` elev `+21.5 m`, watch yaw `175°` (locks down Cliff-Cut Bypass Viaduct ledge) |
| **Tier 2 Kill-Box** | `B19–B20` | 2 | **Knob Watch Cabin** & **Gorge Maintenance Shed** (`rural_house`, `cover: 0.74`) | `(+112, +124)` (overlooks Mynatt Ravine rim), `(+118, -28)` (east-bank trench rally shed) |
| **Tier 3 Citadel** | `B21` | 1 | **Sugarlands Visitor Lodge Citadel** (`visitor_lodge.glb`, `kind:'lodge'`, `2-story`, `cover: 0.84`, `360 HP`) | `(+336, -18)` elev `+11.0 m` (`24×14 m`), room-to-room cutaway interior anchoring `VL5` |
| **Tier 3 Citadel** | `B22` | 1 | **Pillbox "Ridge-4"** (`pillbox_bunker.glb`, `kind:'bunker'`, `cover: 0.90`, `500 HP`) | `(+265, -108)` elev `+15.5 m`, watch yaw `155°` (covers Bypass Y-Merge descent & Citadel N lawn) |
| **Tier 3 Citadel** | `B23–B26` | 4 | **Citadel Compound Support** (Park Service Garage `apartment` low + 3 stone annexes `rural_house`) | `(+392, -74)` *(Garage hiding counterattack armor)*, `(+365, +68)` *(Twin-Creek HQ)*, `(+315, +42)` *(Naturalist Annex)*, `(+252, +158)` *(South Trailhead Cabin)* |

---

## 4. Entrenched Fortifications, Watch Arcs & Reactive AI Doctrine

### 4.1 Authored Earthworks (`earthworks.js`: 12 Zig-Zag Trenches + 14 Shell Craters)
- **Tier 2 East-Bank Trench Line (`T1–T5`, `cover: 0.78`):** `(+46, -24)`, `(+60, +18)` *(100mm AT Gun revetment)*, `(+84, -36)`, `(+86, +40)`, `(+74, +96)` *(East Shoulder Knob rim)*.
- **Tier 2 Flank Trenches (`T6–T7`):** `(+42, -228)` *(Bypass Overlook parapet)*, `(+148, +176)` *(Mynatt Boulder Ford ambush trench)*.
- **Tier 3 Citadel Fallback Line (`T8–T12`):** `(+258, -56)` *(Y-Merge blocker)*, `(+272, +12)` *(US-441 Citadel gate trench)*, `(+295, +82)` *(Twin-Creek lip)*, `(+358, -86)` *(North plaza lip)*, `(+382, +28)` *(Reserve Ridge crest)*.
- **Tactical Cover Props (~54 total):** Highway chicane at Park Gate (`(-38, +2)` & `(-18, -3)` — `cover_jersey`, `cover_hedgehog`, `wreck_truck`, `cover_sandbags`, spaced to slow armor while maintaining `≥ 12 m` navigable S-lane after clearing/smoke), creekside stone retaining walls, and **7 scavengeable `crates_ammo.glb`** dumps (2 in Tier 1 Town, 3 behind Tier 2 bunkers/trenches, 2 in Tier 3 Citadel).

### 4.2 Severian Guard Army (Entrenched Defender) — Force Disposition & Doctrine
- **Tier 1 Forward Screen (Delay & Smoke-Withdraw):** `sga_scout` (Ranger Patrol in `B04` Motel), `sga_support` (Anvil MG in `B03`), `sga_cavalry` (Jackal Light Cavalry patrolling River Rd).
- **Tier 2 Kill-Box Bastion (`holdFire` Ambush until `< 210 m`):**
  - `B16` ("Hemlock-1"): `sga_support` (Anvil MG Section, watch `172° ± 72°`).
  - `B17` ("Laurel-2"): `sga_rifle` (Rifle Squad, watch `-162° ± 72°`).
  - `T2` (`+74, +14`): **`sga_at_gun` (100mm AT Gun, `275 m` range, `450 mm` pen)** sighted straight through the Park Gate Arch & CCC Bridge!
  - `B18` ("Cliff-3") & `T6`: `sga_atgm` (Long-Range Tandem ATGM, `305 m` range) + `sga_scout` spotter holding the Viaduct Overlook.
  - `T7` (`+148, +176`) & `B19`: `sga_rifle` (Rifle Squad) guarding the Mynatt Boulder Ford.
  - Gorge Rear (`+188, +32`): `sga_mortar_medium` (82mm Mortar) pre-ranged on the Park Gate Arch & CCC Bridge.
- **Tier 3 Citadel Garrison & Triggered Twin-Creek Counterattack Reserve:**
  - `B21` (Sugarlands Lodge) & `B22` ("Ridge-4"): `sga_command` (Officer Aura + Drone), `sga_support` (Anvil MG), `sga_engineer` (Guards Sappers repairing armor / holding Plaza).
  - **Mobile Counterattack Reserve (Staged Concealed at `B24` Garage & Twin-Creek Ridge):** **`sga_tank` (Heavy Breakthrough MBT + ERA)** + **`sga_ifv` (Tracked Amphib IFV)** pre-loaded with **`sga_breach` (Guards Thermobaric Assault Squad)** + off-map **`sga_mortar_he` (120mm HE)** & **`sga_mortar_smoke` (120mm Smoke)**.
  - **Seed Variation (`seed & 1`):** Even seeds reinforce Viaduct Overlook with an extra dug-in Recon Carrier (`sga_recon`) patrolling the Bypass descent; odd seeds shift `sga_recon` to Twin-Creek Ridge covering the Mynatt Ford exit.

### 4.3 Orelia Task Force (Combined-Arms Breakthrough Attacker) — Roster & Counterplay
Designed to reward every Contact Front counter-fortification tool without overpowering the bastion:
- **Command & Recon:** `otf_command` (Officer + Quad-Drone), `otf_scout` (Pathfinder Patrol, `305 m` sight — vital for Mynatt Ravine & spotting pillboxes), `otf_recon` (Kite 30mm Recon Carrier).
- **Anti-Fortification Assault Core:** `2× otf_breach` (**Thermobaric Breach Teams** — cuts `0.90` pillbox cover by 55%!), `2× otf_rifle` (7-man Rifle Squads), `otf_support` (Bastion MG Section for motel-rooftop overwatch), `otf_engineer` (Field Engineers w/ 3× smoke & armor repair).
- **Armor & Mechanized Flankers:** `otf_tank` (Modernized MBT — punches pillboxes/AT guns once smoked, anchors against Tier 3 counterattack), `otf_ifv` (Marten Tracked IFV — tough enough to lead the Cliff-Cut Bypass Viaduct gamble), `otf_btr` (Wheeled Carrier — fast town & Bypass shuttle; stays off forest/ford!), `otf_atgm` (Anti-Armor Ambush — critical for stopping the Tier 3 Twin-Creek MBT counterattack!).
- **Indirect Fire & Smoke Enablers:** `otf_mortar_light` (60mm on-map mortar), `2× otf_mortar_smoke` (Off-Map Bridge/Gate Smoke Screens — mandatory for cracking Tier 2!), `otf_mortar_he` (Off-Map HE for suppressing `T2` AT Gun & `Cliff-3`).

---

## 5. Tactical Deployment Zones & Opening Presets

- **Orelia Attacker Setup Zone:** `X ∈ [-468, -325], Z ∈ [-35, +210]` (West Creekside Town Strip & River Road staging apron, shielded behind `B01`, `B05–B07` from Tier 2 LOS).
- **Severia Defender Setup Zone (when player-controlled):** `X ∈ [-240, +445], Z ∈ [-245, +235]` (pre-garrisoned across Tiers 1–3 with locked forward bunker/trench anchors).
- **3 Opening Order / Deployment Presets (`openingOrders.js` & `deploymentPresets.js`):**
  1. **Smoke & Crack the Gate (Center Combined Arms):** Stacks MBT + Breach Teams + 60mm Mortar on US-441 behind `B02/B04`, ready to drop wide smoke across the Park Gate Arch and breach `Hemlock-1` / `Laurel-2`.
  2. **Viaduct High-Line Gamble (North Mechanized Hook):** Pre-boards Breach & Rifle squads into the Marten IFV + BTR + Kite Recon directly south of the Parkway Bridge (`-292, -62`) for an immediate armored sprint up the Cliff-Cut Bypass Viaduct.
  3. **Mynatt Ravine Envelopment (South Stealth Push):** Leads with Pathfinder Scouts + Breach Team + Rifle Squad along River Road into the LeConte stone retaining-wall alley toward the Mynatt Boulder Ford while MBT/MG fix Tier 1 & Tier 2 frontally.

---

## 6. Four Bespoke Blender 4.5 LTS Hero Landmarks (`tools/gen_park_gate.py`)

All 4 GLBs follow `ENGINE_SPEC.md` budgets (`≤ 5.0 MiB`, `8k–22k` tris, `minY = 0.0000`, 32-ray baked vertex AO, 1K embedded JPEG PBR, wet rain-darkened stone & dark hemlock-stained timber):

1. **`park_gateway_arch.glb` (`≤ 4.5 MiB`, `14k–20k` tris):** Stacked wet Appalachian river-cobble stone piers, heavy dark-timber crossbeam entrance arch (`16 m` wide × `6.5 m` tall clear road span), NPS-inspired dark bronze-and-gold national-park gateway plaque, flanked by a compact stone ranger gatehouse (`B15`) and rain-slick cedar split-rail wings.
2. **`stone_arch_bridge.glb` (`≤ 5.0 MiB`, `15k–22k` tris):** Historic 1930s CCC rough-coursed granite double-arch highway bridge (`14 m × 30 m`) with pointed stone cutwater center pier, low wet-stone parapets, rain-sheened asphalt deck (`bridge-deck` node at `Y = +5.8 m`), and mossy abutments keyed into the gorge banks.
3. **`pillbox_bunker.glb` (`≤ 3.5 MiB`, `9k–13k` tris):** Low-profile rain-streaked reinforced concrete & fieldstone-clad mountain pillbox (`10×8×3.4 m`, `kind: 'bunker'`, `cover: 0.90`, `500 HP`) with deeply recessed steel-shuttered firing embrasures (`±72°` arc visually readable from above!), sandbagged roof drainage lip, and interior concrete gun-room cutaway. Instanced at `B16`, `B17`, `B18`, and `B22`.
4. **`visitor_lodge.glb` (`≤ 5.0 MiB`, `15k–22k` tris):** Sugarlands-inspired Appalachian stone-and-log National Park Visitor Lodge (`24×14 m`, `2 stories`, `kind: 'lodge'`, `cover: 0.84`, `360 HP`) with steep wet dark-slate gable roofs, massive rough-coursed sandstone chimney, timber colonnade portico, flagstone steps, and **warm amber emissive interior windows** glowing through the overcast rain-mist!

*Zero-MB Procedural Dressing (`laurelGateLandscape.js`):* Instanced wet granite cliff-face outcrops, boulder-choked West Prong whitewater riffles, stacked-stone LeConte retaining walls, dark-steel truss pedestrian footbridge (`C2`), rustic split-rail fences, rain-mist valley drift ribbons, and dark wet emerald eastern hemlock / rhododendron groves.

---

## 7. Lighting, Atmosphere & Material Palette (Overcast Smoky Rain-Mist)

- **Sky & Fog (`battleRenderer.js`):** Overcast slate-blue zenith (`#4C5D6C`) fading into thick Blue Ridge valley mist (`FogExp2` color `#7C8E9B`, density `0.00058` — subtly denser than Siversk's `0.00041` so distant ridges layer into atmospheric silhouettes without obscuring tactical readability).
- **Lighting:** Soft diffused overcast key light (`#BFD0DC`, low contrast shadows) paired with cool-slate hemisphere fill (`#6E8292` sky / `#262E28` wet forest floor) — engineered so **warm amber lodge windows (`#E89A3C`), muzzle flashes, tracers, and thermobaric fireballs pop with razor-sharp tactical clarity**!
- **Surface Roughness Shift:** Wet dark asphalt (`#22262B`, low roughness sheen), damp Ocoee river-cobble stone (`#5A6165`), deep wet emerald hemlock foliage (`#1E3B2E`), muted autumn-soaked rhododendron/leaf litter (`#4A3F32`), foaming cold mountain whitewater (`#B4C6CF`).
- **Audio Bed (`combatAudio.js`):** Continuous rushing mountain rapids proximity bed along the West Prong polyline, soft steady highland rain-drizzle + canyon wind gusts on the Bypass ridge, muted distant thunder rumble on battle start, and crisp echoing gunfire across the stone gorge walls.
