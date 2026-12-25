# Vision Board A — "Classic 3-Lane Gorge Throat (Autumn Dawn)"

> **Visual Presentation Board:** [`vision_board_a.png`](./vision_board_a.png)  
> **Concept Mandate:** Classic `960 × 640 m` West-to-East entrenched-breakthrough battle inspired by southern Gatlinburg & the Great Smoky Mountains National Park entrance — pairing unmistakable readability across three asymmetric combined-arms lanes with true Contact Front heightfield LOS, cliff-funneled gorge geometry, and crisp smoky Appalachian autumn dawn lighting.  
> **Engine Compliance:** 100% aligned with [`ENGINE_SPEC.md`](./ENGINE_SPEC.md) (`960 × 640 m`, **24 / 32** buildings, **4** Blender 4.5 LTS hero landmarks `≤ 5 MiB` each, wheeled road `halfWidth ≥ 6.5 m`, road grades `≤ 6%`, downhill polyline river + `CROSSINGS[]`, `'cliff'` slope impassability).

---

## 1. Original Map Name Candidates

Grounded, operational sector names that sit naturally alongside *Siversk Crossing*, *Orchard Vale*, and *Broken Axle*:

1. **`Cinder Gap`** *(Recommended Primary)* — Punchy, tactile, and immediately military. Evokes both the fiery amber-maple Appalachian ridge walls at dawn and the smoke-choked artillery breach of a narrow fortified mountain gap.
2. **`Laurel Gate`** — Anchored in Appalachian mountain-laurel/rhododendron ravines and the iconic stacked-stone National Park gateway threshold. Distinctive silhouette in the mission bar and briefing plates.
3. **`Hemlock Pass`** — Evokes the dark eastern hemlock canopy tunnel swallowing the highway at the park line, framing the granite double-arch bridge and rocky mountain gorge.

---

## 2. Battlefield Orientation & High-Level Flow

The `960 × 640 m` arena (`X ∈ [-480, +480]`, `Z ∈ [-320, +320]`; `-Z` = North, `+Z` = South) runs cleanly **West (`-X`) → East (`+X`)** along the `960 m` long axis:

- **West Third (`X ∈ [-480, -145]`): Mountain Town Edge (Attacker Staging & Contested Strip)**  
  Tight valley-floor resort town of alpine chalets, timber-and-stone strip motels, parking aprons, stone riverfront retaining walls, and a cambered steel-truss pedestrian arch footbridge spanning the boulder-choked West Prong river.
- **Center Throat (`X ∈ [-70, +185]`): The 140 m Fortified Park Gateway & Gorge Kill-Box**  
  Steep Ocoee sandstone canyon walls pinch the navigable valley floor to **~143 m wide** (`Z ≈ -75` to `+68`) right where US-441 passes beneath the stacked-stone **Park Gateway Arch** and crosses the **CCC Double-Arch Stone Bridge** into interlocking pillbox bunkers, zig-zag timber trenches, and a dug-in 100mm AT gun.
- **East Third (`X ∈ [+245, +480]`): Y-Merge Junction & Visitor Lodge Citadel (Entrenched Defender Rear)**  
  Where the elevated **North Bypass Ridge Road** plunges across the **Y-Merge Bridge** to rejoin US-441 directly in front of the rustic stone-and-log **Visitor Lodge Citadel** (Park HQ) and the defender's mobile reserve motor pool.

### The Three Crisp Asymmetric Lanes

| Lane | Corridor | Elevation & Cover | Intended Force & Counterplay |
| --- | --- | --- | --- |
| **1. North High Flank** | **Bypass Ridge Road** (`Z = -242` → `-188` → `-78`) | Climbs behind a concealed `+21 m` reverse-slope NW Spur Crest to a **`+19.5 m` Stone Overlook Terrace** (`> 8 m` above valley canopy!). `13 m` paved width, max grade `6.0%`. | **Mechanized-Light / Mounted Flanking:** BTR-V4, Kite Recon, or Marten IFV rush the forward ATGM/scout outpost on VL-2. Taking the Overlook grants true over-canopy LOS into the Park Gate rear (`~195 m`) and opens the Y-Merge Bridge directly behind the center bunkers. |
| **2. Center Highway Gorge** | **US-441 Parkway → Park Gateway → CCC Double-Arch Stone Bridge** (`Z ≈ +4..+12`) | Smooth valley asphalt (`+3.0` to `+6.8 m`, grade `< 2.5%`, `16 m` wide), zero lateral dispersion, crossfired by Bunkers #1, #2, #3 + 100mm AT Gun. | **Heavy Combined-Arms Breach:** Suicidal for raw armor. Demands **82mm/60mm Smoke** to blind Bunker #1 & AT Gun, **HE suppression** on the East Shoulder Knob, **O-72M MBT** direct HE, and **Thermobaric Breach Teams** (`-55%` bunker cover) storming through the Gateway & Boulder Ford. |
| **3. South Creek & Town-Park Flank** | **Town Riverfront → Arch Footbridge → Mynatt Park → Mynatt Ravine Trail** (`Z = +150..+230`) | Sunken creek bank (`+2.0` to `+8.5 m`) shielded by stacked stone retaining walls, park chalets, and dense hemlock/rhododendron dead ground below the East Knob cliff lip. Forest blocks wheeled vehicles (`0.0×`). | **Concealed Infantry & Recon Envelopment:** Pathfinder scouts, rifle squads, and breach teams cross the Steel Arch Footbridge (or dismount at Mynatt Trailhead) to infiltrate outside Bunker #3's `±72°` watch arc, roll up the East Shoulder Bastion from the south, and threaten the Visitor Lodge south lawn. |

---

## 3. Exact `960 × 640 m` Coordinate Tables

### 3.1 Road Network (`ROAD_SEGMENTS`, all wheeled routes clear of forests/props/earthworks)

| Road Name | Surface | `halfWidth` | Waypoints `(X, Z)` [Elevation `Y`] | Max Grade | Mobility |
| --- | --- | ---: | --- | ---: | --- |
| **US-441 Gorge Highway** (Center Lane) | `asphalt` | `8.0 m` (`16 m` clear) | `(-480, +8)[3.0]` → `(-335, +12)[3.2]` → `(-190, +10)[3.4]` → `(-28, +5)[3.6]` → `(+48, +4)[5.0 bridge]` → `(+155, +12)[4.2]` → `(+292, +12)[4.8]` → `(+365, +28)[6.0]` → `(+480, +32)[6.8]` | `2.4%` | All vehicles & infantry (`1.35×` wheeled / `1.15×` tracked) |
| **North Bypass Ridge Road** (Lane 1) | `asphalt` | `6.5 m` (`13 m` clear) | `(-385, -120)[4.2]` → `(-340, -225)[11.0]` → `(-200, -242)[17.5]` → `(-30, -215)[19.8]` → `(+35, -190)[19.5]` → `(+155, -165)[14.5]` → `(+250, -115)[8.5]` → `(+278, -78)[6.2 bridge]` → `(+292, +12)[4.8]` | `6.0%` | All vehicles & infantry; guarded by cliff drop-off on south edge |
| **Town Parkway North Connector** | `asphalt` | `6.5 m` (`13 m` clear) | `(-375, +10)[3.1]` → `(-385, -120)[4.2]` | `1.1%` | All (links Town Staging to Bypass Ramp) |
| **Town Riverfront Loop** | `cobblestone` | `6.0 m` (`12 m` clear) | `(-365, +12)[3.1]` → `(-365, +125)[2.6]` → `(-250, +102)[2.8]` → `(-188, +70)[3.1]` → `(-190, +10)[3.4]` | `1.6%` | All (stages armor & infantry along southern town lodges) |
| **Mynatt Park Access Spur** | `asphalt` | `6.0 m` (`12 m` clear) | `(-365, +125)[2.6]` → `(-365, +196)[3.4 bridge]` → `(-310, +228)[4.5]` → `(-215, +218)[5.2]` | `2.2%` | All up to Mynatt Trailhead bollards (`X = -205`) |
| **Mynatt Ravine Trail** (Lane 3) | `forest` / dirt path | `3.5 m` | `(-205, +216)[5.3]` → `(-110, +212)[6.2]` → `(+20, +214)[7.6]` → `(+135, +208)[8.8]` → `(+222, +176)[7.8]` → `(+285, +115)[6.4]` → `(+335, +78)[6.0]` | `4.5%` | **Infantry / Recon / Tracked-slow only** (`0.0×` wheeled due to forest/boulders) |

### 3.2 Downhill Polyline River & Multi-Crossing Array (`CROSSINGS[]`)

The **West Prong Boulder River** flows continuously downhill from the **NE mountain gorge** (`+4.8 m`) across the center throat under the CCC Double-Arch Stone Bridge (`+2.2 m`) and along the southern town edge to the **SW valley exit** (`+0.5 m`).

- **River Centerline Polyline `(X, Z, bedY, halfWidth)`:**
  `(+480, -118, 4.8, 12)` → `(+365, -96, 4.2, 12)` → `(+278, -78, 3.6, 13)` → `(+175, -48, 3.0, 14)` → `(+95, -18, 2.5, 15)` → `(+48, +4, 2.2, 16)` → `(-12, +46, 1.9, 15)` → `(-68, +88, 1.6, 16)` → `(-130, +128, 1.4, 15)` → `(-175, +152, 1.3, 14)` → `(-260, +176, 1.0, 14)` → `(-365, +196, 0.8, 13)` → `(-480, +216, 0.5, 13)`

| # | Crossing Name | Center `(X, Z)` | Dimensions (`L × W`) | `yaw` | `deckY` | `kind` | Traversability & Role |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| **C1** | **CCC Double-Arch Stone Bridge** *(Hero GLB #2)* | `(+48, +4)` | `36 × 15 m` | `0°` | `+5.0 m` | `bridge` | **All units.** Primary armored highway bottleneck immediately inside the Park Gate. |
| **C2** | **Bypass Y-Merge Bridge** | `(+278, -78)` | `30 × 13 m` | `82°` | `+6.2 m` | `bridge` | **All units.** Carries the North Bypass descent across the upper river into the Y-Merge behind the defender's center line. |
| **C3** | **Town River Rd Bridge** | `(-365, +196)` | `28 × 12 m` | `86°` | `+3.4 m` | `bridge` | **All units.** Attacker rear bridge letting transports drop infantry at Mynatt Park Trailhead. |
| **C4** | **West Prong Arch Footbridge** | `(-175, +152)` | `30 × 4.5 m` | `62°` | `+3.6 m` | `ford` *(inf-bridge)* | **Infantry only.** Iconic cambered dark-steel pedestrian truss arch linking southern town lodges straight into Mynatt Park. |
| **C5** | **Gorge Boulder Shoal Ford** | `(-68, +88)` | `28 × 14 m` | `55°` | `+1.6 m` | `ford` | **Infantry & Amphibious (`BMP-9`) only** (`0.0×` tanks/wheeled). Risky rocky shoal crossing directly beneath the Park Gate flanks. |

### 3.3 Key Elevation Benchmarks & `'cliff'` Escarpments

| Feature | Center `(X, Z)` | Peak `Y` | Relief vs. Throat (`+3.4 m`) | Tactical & LOS Impact |
| --- | --- | ---: | ---: | --- |
| **Town Valley Basin** | `(-350, +10)` | `+3.1 m` | `-0.3 m` | Flat urban staging bowl; flanked by rising north/south wooded walls. |
| **NW Reverse-Slope Spur Crest** | `(-215, -165)` | `+20.8 m` | **`+17.4 m`** | Blocks defender LOS (`RIDGE` `clearance ≤ 0`) while attackers climb the Bypass Road behind it at `Z = -235`. |
| **North Bypass Stone Overlook (VL-2)** | `(+30, -188)` | `+19.5 m` | **`+16.1 m`** | Clears `+8 m` valley tree canopies; direct plunging LOS onto Park Gate (`195 m`), CCC Bridge (`198 m`), and East Knob (`320 m`). |
| **North Gorge Cliff Escarpment** | `(-90..+160, -145..-80)` | `+18 → +4 m` | `|∇elev| = 0.48–0.68` | `'cliff'` terrain — impassable to vehicles, enforcing true canyon funneling. |
| **East Shoulder Bastion Knob (VL-4)** | `(+125, +118)` | `+16.0 m` | **`+12.6 m`** | Steep north face (`|∇elev| ≈ 0.52`, `'cliff'`) blocks direct US-441 armor climb; wooded south saddle (`+8.8 m`) invites Mynatt Ravine infantry envelopment. |
| **Visitor Lodge Citadel Terrace (VL-5)** | `(+362, +28)` | `+6.0 m` | `+2.6 m` | Gently raised stone-curbed flagstone plateau with clear interlocking fields over the Y-Merge Junction. |
| **Outer North & South Canyon Rim Walls** | `Z < -265` / `Z > +255` | `+28 to +36 m` | **`+25–33 m`** | Steep Appalachian granite/hemlock valley walls framing the battlefield (`'cliff'` boundary). |

### 3.4 Victory Locations (`INITIAL_VLS` — 5 Objectives, 120 Total Points)

| ID | Objective Name | `(X, Z)` | Radius | Points | Initial Owner (`capture`) | Tactical Function |
| --- | --- | --- | ---: | ---: | --- | --- |
| **VL-1** | **Riverfront Bridgehead** | `(-185, +58)` | `34 m` | `15` | **Neutral / Contested (`0`)** | Attacker forward town lodgment; controls Footbridge entry and urban fire-support rooftops overlooking the Park Gate. |
| **VL-2** | **Bypass Stone Overlook** | `(+30, -188)` | `32 m` | `20` | **Severia (`-100`)** | Decisive North High Flank terrace (`+19.5 m`). Seizing it flips over-canopy LOS and unlocks the Y-Merge Bridge into the rear. |
| **VL-3** | **Stone Park Gateway** | `(+12, +6)` | `38 m` | `30` | **Severia (`-100`)** | Signature center chokepoint (Gateway Arch + Gatehouse + Bunker #1 + Bridge West Approach). Primary breakthrough hinge. |
| **VL-4** | **East Shoulder Bastion** | `(+125, +118)` | `32 m` | `20` | **Severia (`-100`)** | Fortified `+16.0 m` south-gorge fire anchor (Bunker #3 + trenches). Turning it via Mynatt Ravine collapses the southern kill-box wall. |
| **VL-5** | **Visitor Lodge Citadel** | `(+358, +32)` | `40 m` | `35` | **Severia (`-100`)** | Defender inner HQ compound (`visitor_lodge.glb` + Bunker #4). Final breakthrough victory anchor. |

**Asymmetric Breakthrough Win Rule (`15 min` clock, `500` Attacker tickets / `420` Defender tickets):**
- Severia begins holding `4/5` VLs (`105 pts`), applying a light steady clock-pressure bleed (`-0.35` tickets/s while Severia holds ≥ 80 pts) so the attacker cannot stall passively.
- **Attacker Breakthrough Victory:** Capture & hold **both VL-3 (Stone Park Gateway) + VL-5 (Visitor Lodge Citadel)** for 45 seconds, OR hold `≥ 65 / 120` objective points until Severia's tickets reach `0` / defenders rout.
- **Defender Hold Victory:** Deny breakthrough until the `15:00` clock expires with Severia still holding VL-5 (or majority VL points), OR bleed Orelia's assault tickets to `0`.

### 3.5 Buildings Inventory (`INITIAL_BUILDINGS` — Exactly **24 / 32** Hard Limit)

| # | ID | `(X, Z)` | `W × D` | `kind` | Cover / HP | Tactical Role |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `town_motel_nw` | `(-395, -52)` | `22 × 12 m` | `apartment` | `0.85` / 340 | 3-story alpine lodge (attacker rear cover / staging) |
| 2 | `town_chalet_n1` | `(-340, -96)` | `14 × 10 m` | `house` | `0.74` / 220 | Timber chalet flanking Bypass approach ramp |
| 3 | `town_chalet_n2` | `(-275, -72)` | `13 × 9 m` | `house` | `0.74` / 220 | North town shop |
| 4 | `town_inn_center` | `(-310, +44)` | `20 × 11 m` | `apartment` | `0.85` / 340 | 2-story Parkway motor inn |
| 5 | `town_shop_w1` | `(-410, +58)` | `14 × 10 m` | `house` | `0.74` / 220 | West outfitter shop |
| 6 | `town_chalet_w2` | `(-348, +104)` | `13 × 9 m` | `house` | `0.74` / 220 | Riverfront cabin near Town Rd Bridge |
| 7 | `town_lodge_mid` | `(-250, -34)` | `18 × 11 m` | `apartment` | `0.85` / 340 | 3-story resort lodge — prime attacker MG/drone overwatch |
| 8 | `town_cabin_e1` | `(-215, +54)` | `13 × 9 m` | `house` | `0.74` / 220 | Contested VL-1 Riverfront Bridgehead chalet |
| 9 | `town_outfitter_e2` | `(-182, -26)` | `14 × 9 m` | `house` | `0.74` / 220 | Forwardmost town building facing Park Gate (`154 m`) |
| 10 | `town_river_inn` | `(-158, +88)` | `16 × 10 m` | `house` | `0.74` / 220 | Balconied inn overlooking Footbridge (initial Severian scout screen) |
| 11 | `mynatt_pavilion_w` | `(-285, +218)` | `13 × 9 m` | `house` | `0.74` / 220 | Mynatt Park creekside chalet |
| 12 | `mynatt_cabin_e` | `(-210, +208)` | `12 × 8 m` | `house` | `0.74` / 220 | Mynatt Ravine trailhead cabin |
| 13 | **`park_gateway_arch`** | `(-28, +5)` | `18 × 8 m` | `gateway` *(passable)* | Prop-pier | **Hero GLB #1:** `16 m` clear central span straddling US-441 |
| 14 | `park_gatehouse` | `(-26, -15)` | `9 × 7 m` | `house` | `0.78` / 260 | Fieldstone ranger gatehouse flanking north gateway pier |
| 15 | **`bunker_north_gate`** | `(+8, -44)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Hero GLB #3 (B1):** Watch yaw `200° ± 72°` (Gateway, Town Edge, Ford) |
| 16 | **`bunker_south_bridge`** | `(+88, +46)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Hero GLB #3 (B2):** Watch yaw `165° ± 72°` (CCC Bridge exit & Ford) |
| 17 | **`bunker_east_knob`** | `(+122, +116)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Hero GLB #3 (B3):** Watch yaw `195° ± 72°` (Gorge crossfire & Mynatt approach) |
| 18 | `bypass_overlook_post` | `(+42, -206)` | `10 × 8 m` | `house` | `0.78` / 260 | Stone scenic-overlook ranger shelter anchoring VL-2 |
| 19 | `gorge_tool_shed` | `(+175, +44)` | `11 × 8 m` | `house` | `0.74` / 220 | Park maintenance shed behind bridgehead trenches |
| 20 | `ravine_watch_cabin` | `(+212, +168)` | `11 × 8 m` | `house` | `0.74` / 220 | Wooded SE ravine exit cabin |
| 21 | **`bunker_lodge_gate`** | `(+302, +48)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Hero GLB #3 (B4):** Watch yaw `185° ± 72°` (Y-Merge & US-441 inner line) |
| 22 | **`visitor_lodge_hq`** | `(+362, +28)` | `26 × 16 m` | **`lodge`** | **`0.84` / 360** | **Hero GLB #4:** 2-story stone & log Park HQ Citadel (VL-5, full cutaway) |
| 23 | `hq_ranger_annex` | `(+398, -22)` | `15 × 10 m` | `house` | `0.76` / 240 | North HQ bunkhouse & supply annex |
| 24 | `hq_motor_pool` | `(+410, +82)` | `16 × 10 m` | `house` | `0.76` / 240 | South HQ garage & mobile reserve staging bay |

### 3.6 Entrenched Fortifications (`earthworks.js` + Cover Props)

- **12 Authored Zig-Zag Timber-Revetted Trenches (`cover: 0.78`, `rz: 1.65`, sculpted at `0.67 m` mesh detail):**
  - `T1` North Gate Berm `(-8, -28) → (+26, -34)` | `T2` South Gate Berm `(-12, +28) → (+18, +38)`
  - `T3` Bridgehead North `(+92, -24) → (+126, -18)` | `T4` Bridgehead South `(+106, +32) → (+142, +36)`
  - `T5` 100mm AT Gun Revetment `(+164, -10) → (+176, -6)` *(dug-in direct-fire kill-lane down US-441!)*
  - `T6` East Knob West Slope `(+96, +104) → (+112, +132)` | `T7` East Knob South Rim `(+130, +138) → (+162, +134)`
  - `T8` Bypass Overlook Terrace `(+12, -196) → (+46, -182)` | `T9` Bypass Descent Cut `(+145, -158) → (+175, -148)`
  - `T10` Y-Merge Blocking Trench `(+278, -24) → (+302, -14)`
  - `T11` Lodge North Lawn `(+330, -8) → (+352, +6)` | `T12` Lodge South Lawn `(+322, +66) → (+356, +72)`
- **Tactical Props (`54` total — well under 100 budget):** Sandbag parapets (`cover_sandbags.glb`) & jersey roadblock chicanes (`cover_jersey.glb`, spaced with ≥ 11 m navigable chicane gap) flanking the Park Gateway and Y-Merge; anti-armor Czech hedgehogs (`cover_hedgehog.glb`) lining road shoulders; `2×` knocked-out trucks (`wreck_truck.glb`) on the town approach for infantry cover; `6×` resupply ammo caches (`crates_ammo.glb`); `14×` shell craters (`cover: 0.60`) dotting the gorge floor.

---

## 4. Asymmetric Force Compositions (100% Real Contact Front Roster)

### Attacker — Republic of Orelia (Task Force *Kestrel* — Combined-Arms Breakthrough, `1,900 pts`)

| Unit (`simCore.js` ID) | Qty | Cost | Breakthrough Role |
| --- | ---: | ---: | --- |
| **OTF Officer + Recon Drone** (`otf_command`) | 1 | `130` | `55 m` morale aura + quad-drone spotting over valley canopy & ridge crests |
| **O-72M "Volk" 125mm MBT** (`otf_tank`) | 1 | `340` | Direct `125mm` HE bunker-buster & heavy armor duel on US-441 once AT gun is smoked/suppressed |
| **Marten Tracked IFV** (`otf_ifv`) | 1 | `215` | `30mm` autocannon + `2×` ATGM + carries 1 breach/rifle squad up Center or Bypass |
| **BTR-V4 "Korsar" 8×8 IFV** (`otf_btr`) | 1 | `185` | Fast `13.0 m/s` asphalt carrier for rapid mounted Bypass Ridge flank assault |
| **Kite Recon Carrier** (`otf_recon`) | 1 | `155` | `295 m` sensor mast + `3×` smoke — spearheads Bypass Ridge climb |
| **OTF Urban Breach Team** (`otf_breach`) | 2 | `240` | **3× Thermobaric** each (slashes `bunker` `0.90` cover by **55%**) + CQB bunker clearing |
| **OTF Rifle Squad** (`otf_rifle`) | 2 | `180` | Core line infantry for VL-1 town strip, Mynatt Ravine envelopment, and objective holds |
| **Pathfinder Patrol** (`otf_scout`) | 1 | `75` | `305 m` stealth spotters for Mynatt Ravine trail & Overlook recon |
| **82mm Medium Mortar Section** (`otf_mortar_medium`) | 1 | `140` | `420 m` indirect HE & **4× Smoke** to blind Bunker #1 / 100mm AT Gun and hammer East Knob |
| **Field Engineers** (`otf_engineer`) | 1 | `100` | Forward armor repair (`90` spare parts) + `3×` hand smoke |
| **Off-Map Support:** `82mm Smoke (+3)` + `82mm HE (+3)` | 1+1 | `140` | Emergency smoke wall across the CCC Stone Bridge + bunker/trench suppression |

### Entrenched Defender — Severian Federation (Garrison *Rook* — Fortified Gorge Battlegroup, `1,515 pts` + Fortifications)

| Sector / Position | Unit (`simCore.js` ID) | Cost | Initial Order & Watch Arc |
| --- | --- | ---: | --- |
| **Town Screen** (`town_river_inn`, `-158, +88`) | **Ranger Patrol** (`sga_scout`) | `75` | `holdFire` ambush spotting VL-1 & Footbridge; withdraws across Ford when pressured |
| **North Overlook (VL-2)** (`T8` & `bypass_overlook_post`) | **Rubezh Tandem ATGM** (`sga_atgm`) + **SGA Rifle** (`sga_rifle`) | `205` | `holdFire` ambush (`300 m` ATGM) covering Bypass crest & plunging into gorge floor |
| **Park Gate Bunker #1** (`+8, -44`) | **Anvil MG Section** (`sga_support`) | `110` | Garrisoned (`0.90` cover), `200° ± 72°` arc locking down Gateway Arch & Boulder Ford |
| **Bridgehead Bunker #2** (`+88, +46`) | **SGA Motor-Rifle** (`sga_rifle`) | `85` | Garrisoned (`0.90` cover), `165° ± 72°` arc enfilading CCC Bridge exit |
| **Gate Trenches** (`T1` / `T2`) | **SGA Motor-Rifle** (`sga_rifle`) | `85` | Entrenched (`0.78` cover), stops unscreened infantry rushes at the Gateway roadblock |
| **AT Gun Pit (`T5`, `+168, -8`)** | **100mm Anti-Tank Gun** (`sga_at_gun`) | `170` | Dug-in (`275 m`, `450 mm` pen) locked straight down US-441 across the CCC Stone Bridge |
| **East Knob Bunker #3** (`+122, +116`) | **Anvil MG Section** (`sga_support`) | `110` | Garrisoned (`0.90` cover), `195° ± 72°` plunging crossfire over Gate & Mynatt Ravine |
| **East Knob South (`T7`, `+144, +136`)** | **SGA Motor-Rifle** (`sga_rifle`) | `85` | Entrenched (`0.78` cover), rear-guard against Mynatt Ravine infiltration |
| **Lodge Gate Bunker #4** (`+302, +48`) | **SGA Motor-Rifle** (`sga_rifle`) | `85` | Garrisoned (`0.90` cover), `185° ± 72°` arc guarding Y-Merge & Bypass descent |
| **Visitor Lodge Citadel (VL-5)** (`+362, +28`) | **Guards Officer + Drone** (`sga_command`) + **82mm Mortar** (`sga_mortar_medium`, rear yard) | `270` | Command aura + indirect HE/smoke pre-registered on Park Gate (`380 m`) & Bypass Overlook (`415 m`) |
| **Mobile Reserve** (HQ Motor Pool, `+412, +74`) | **BMP-9 "Viper" IFV** (`sga_ifv`) carrying **Guards Breach** (`sga_breach`) | `335` | Staged mounted; `aiCommander.js` dispatches to whichever flank (VL-2 Bypass or VL-4 Knob) breaks first! |

---

## 5. Four Bespoke Blender 4.5 LTS Hero Landmarks (`tools/gen_park_gate.py`)

Every custom GLB obeys `ENGINE_SPEC.md` §3.B (`2.5–5.0 MiB`, `8k–22k` tris, Y-up, `minY = 0.0000`, 32-ray baked vertex AO, 1K JPEG PBR):

1. **`park_gateway_arch.glb`** (`~16k` tris, `≤ 4.2 MiB`) — Stacked Appalachian river-cobble stone piers (`3.2 m` thick), heavy dark-stained timber gable truss crossbeam, and gilded National Park entrance placard straddling US-441 at `(-28, +5)` with a `16 m × 6.5 m` passable roadway throat. Unmistakable centerpiece silhouette from every camera altitude.
2. **`stone_arch_bridge.glb`** (`~18k` tris, `≤ 4.8 MiB`) — Historic 1930s CCC dressed-sandstone double-arch masonry span with pointed river cutwater pier and low stone parapets carrying US-441 across the West Prong at `(+48, +4)`. Explicit `bridge-deck` node at `deckY = +5.0 m` with sloped stone abutments keyed cleanly into the riverbanks.
3. **`pillbox_bunker.glb`** (`~11k` tris, `≤ 3.2 MiB`) — Low-slung reinforced concrete & fieldstone-camouflaged mountain bunker (`10 × 8 × 3.4 m`) with recessed horizontal firing embrasures, timber-and-sandbagged roof apron, and concrete gun-room cutaway (`kind: 'bunker'`, `cover: 0.90`, `maxHp: 500`, instanced at `B1–B4`).
4. **`visitor_lodge.glb`** (`~20k` tris, `≤ 5.0 MiB`) — Sugarlands-inspired rustic NPS stone-and-log Park HQ (`26 × 16 m`, 2 stories) with massive river-stone chimney, dark cedar-shingle steep gable roof, heavy timber colonnade, and flagstone porch (`kind: 'lodge'`, `cover: 0.84`, `maxHp: 360`, full interior cutaway for final room-to-room assault at VL-5).

*(Zero-download procedural `<map>Landscape.js` supplies Appalachian granite boulder outcrops, whitewater creek riffles, stacked-stone town retaining walls, the cambered steel-truss pedestrian footbridge, split-rail cedar park fences, and autumn-amber maple + dark eastern hemlock groves.)*

---

## 6. Deployment Zones, Tactical Presets & Opening Orders

- **Attacker Setup Zone (`orelia`):** `X ∈ [-465, -245]`, `Z ∈ [-155, +245]` — Spans West Town Square, Bypass Ramp staging, US-441 Parkway staging, and Mynatt Park approach.
- **Defender Setup Zone (`severia`):** `X ∈ [-35, +455]`, `Z ∈ [-225, +225]` — Spans Park Gateway, CCC Bridgehead, Bypass Overlook Outpost, East Shoulder Knob, and Visitor Lodge Citadel *(plus forward `sga_scout` picket at `town_river_inn`)*.
- **Deployment Presets (`deploymentPresets.js`, X-axis adapted):**
  - **Default:** Balanced combined arms across all 3 lanes (Recon/BTR at Bypass ramp, MBT/IFV/Breach on US-441, Pathfinder/Rifle at Mynatt Park).
  - **Center (`Gateway Breach`):** Concentrates MBT, Marten IFV, both Breach Teams, and 82mm Mortar on US-441 + Riverfront Lodge strip for a smoke-screened frontal hammer.
  - **Left Flank (`Bypass Ridge Hook`):** Weights BTR-V4, Kite Recon, Marten IFV, and 1× Breach Team onto the North Bypass ramp to rapidly seize VL-2 Overlook and drop across the Y-Merge Bridge.
  - **Right Flank (`Mynatt Ravine Infiltration`):** Weights Pathfinders, both Rifle Squads, and 1× Breach Team across the Footbridge & Mynatt Trailhead to roll up the East Shoulder Bastion (`VL-4`) from behind.
  - **Ambush Line (Defender Playable Mode):** Locks infantry into Bunkers `B1–B4` & trenches `T1–T12` on `holdFire`, AT gun dug-in at `T5`, and BMP-9 reserve hulled behind HQ Motor Pool.
- **3 Map-Specific Opening Orders (`openingOrders.js`):**
  1. **`Smoke & Probe Gateway`** — Smoke-screen Bunker #1, seize VL-1 Riverfront Bridgehead, and prep thermobaric assault.
  2. **`Seize Bypass Overlook`** — Mounted BTR/Recon hook up the concealed North reverse slope to take VL-2 and dominate the gorge from `+19.5 m`.
  3. **`Turn the Ravine Flank`** — Cross the Steel Arch Footbridge into Mynatt Ravine to envelop the East Shoulder Knob outside its bunker watch arc.

---

## 7. Lighting, Atmosphere & Audio Direction ("Appalachian Autumn Dawn")

- **Sun & Sky:** Low-angle golden-apricot sunrise from the **East-Southeast** (`azimuth 112°`, `elevation 19°`, warm key light `#F0CCA0` casting long dramatic valley shadows westward across the gorge), countered by cool Blue Ridge hemisphere sky fill (`#6E849C`) and subtle exponential blue-slate valley mist (`FogExp2`, tint `#7B8FA1`, density `0.00046`) pooling along the West Prong riverbed.
- **Foliage & Material Palette:** High-contrast seasonal silhouette — deep dark evergreen **eastern hemlocks** (`#24382A`) framing fiery **amber sugar maples** (`#D48836`) and **burnt-sienna oaks** (`#9E4A26`), against weathered grey-buff **Ocoee fieldstone** (`#7D776E`), cool slate **US-441 asphalt** (`#4C5157`), and foaming whitewater creek boulders.
- **Procedural Audio (`combatAudio.js`):** Continuous proximity-attenuated **mountain rapids (`river`)** peaking near the CCC Stone Bridge & Footbridge, crisp high-altitude **ridge breeze** on the Bypass Overlook, and quiet dawn forest birdsong before the first mortar salvo breaks the stillness.
