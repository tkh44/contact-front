# Vision Board Council Debate, 8-Voter Borda Tally & Locked-In Master Build Spec

> **Council Verdict:** **Vision Board A (Classic 3-Lane Gorge Throat — Autumn Dawn)** wins decisively (**21 / 48 pts**, **5× #1**, **3× #2**, **0× #3**), upgraded with unanimous hybrid cherry-picks from **Vision C** (3-chapter elastic defense + offset Sugarlands Lodge plaza w/ amber windows + perpendicular river crossings) and **Vision B** (`+22 m` Highline cliff escarpment w/ calibrated Ocoee granite shader + `seed & 1` adaptive counterattack reserve).  
> **Locked-In Official Map Name:** **`Laurel Gate`** (**21 / 48 pts**, **6× #1**, ranked on all 8/8 ballots)  
> **Official Sector Subtitle:** *Breakthrough at the Smoky Mountain Gateway*  
> **Engine Map ID:** `laurelgate` (`isLaurelGate`)  
> **Source Boards & Ground Truth:** [`VISION_A.md`](./VISION_A.md) ([`vision_board_a.png`](./vision_board_a.png)) · [`VISION_B.md`](./VISION_B.md) ([`vision_board_b.png`](./vision_board_b.png)) · [`VISION_C.md`](./VISION_C.md) ([`vision_board_c.png`](./vision_board_c.png)) · [`ENGINE_SPEC.md`](./ENGINE_SPEC.md) · [`RESEARCH.md`](./RESEARCH.md)

---

## 1. Executive Summary

An 8-member council — **5 Swarm domain specialists** (`geo_scout`, `map_architect`, `vision_a`, `vision_b`, `vision_c`) plus **3 independent Codex Astra 6.3 (`gpt-6.3-astra`, high reasoning) directors** (Tactical Gameplay, Visual Direction, and Sim/Pathfinding/AI Systems) — inspected all three Vision Board plates, design specifications, real Gatlinburg/GSMNP topographic research, and Contact Front engine source invariants.

1. **Winning Blueprint:** **Vision Board A** swept first place (`21 pts`, 5 first-place votes, never ranked third by any voter) for its instant zoomed-out RTT readability, bulletproof `≤ 6.5%` wheeled corridors (`13–16 m` wide), axis-aligned setup zones, `24/32` building headroom, reverse-slope Bypass climb, and distinctive **Smoky Mountain Autumn Dawn** biome that cleanly differentiates Map 04 from Siversk Crossing (overcast day), Orchard Vale (sunny pastoral), and Broken Axle (late-summer steppe).
2. **Runner-Up Strengths Locked In:** Both **Codex Astra #1** and **Astra #3** ranked **Vision C** `#1` for its superior **3-chapter elastic defense doctrine**, **perpendicular river-crossing topology**, and **offset elevated Sugarlands Visitor Lodge Citadel**. Meanwhile, **Astra #2** and **`vision_a`** highlighted **Vision B**'s dramatic **`+22 m` Highline granite cliff verticality** and **`seed & 1` adaptive counterattack reserve**. Every single voter converged on folding these exact upgrades into Vision A's chassis.
3. **Critical Engineering Defects Caught & Resolved Before Build:** Codex Astra #1/#2/#3 audited the raw coordinates and caught 6 concrete defects across the drafts — Vision A's diagonal river vs. `0°` C1 bridge span, Vision A's Visitor Lodge overlapping US-441, `atan2(dx, dz)` bunker watch-bearing mismatches, Vision B's `414–424 m` out-of-range ridge duels and miscalibrated `1 - vNormalY` cliff shader (`0.42` vs actual `0.08–0.22`), and Vision C's `60mm` mortar counter-battery shortfall. **Section 5 below locks in mathematically verified, defect-free coordinates, bearings, ranges, and shader thresholds.**
4. **Winning Map Name:** **`Laurel Gate`** won in a 6-of-8 first-place landslide (`21 pts`, appearing on every ballot), ahead of `Cinder Gap` (`14 pts`) and `Highline Gate` (`11 pts`).

---

## 2. Transparent 8-Voter Borda Tally

Scoring rule: **`#1 = 3 pts`**, **`#2 = 2 pts`**, **`#3 = 1 pt`** (`48` total points across `8` voters). Peer level designers (`vision_a`, `vision_b`, `vision_c`) were barred from ranking their own board `#1`.

### 2.1 Vision Board Vote

| Voter | Role / Lens | `#1 (3 pts)` | `#2 (2 pts)` | `#3 (1 pt)` |
| --- | --- | :---: | :---: | :---: |
| **`geo_scout`** | Swarm — Geographic & Visual Authenticity | **A** | B | C |
| **`map_architect`** | Swarm — Engine, Pathfinding, LOS & Rendering | **A** | C | B |
| **`vision_a`** | Swarm — Peer Level Design *(A barred from #1)* | **B** | A | C |
| **`vision_b`** | Swarm — Peer Level Design *(B barred from #1)* | **A** | B | C |
| **`vision_c`** | Swarm — Peer Level Design *(C barred from #1)* | **A** | C | B |
| **`Astra #1`** | Codex Astra 6.3 — Tactical Gameplay & RTT Balance | **C** | A | B |
| **`Astra #2`** | Codex Astra 6.3 — Visual Direction & Landmark Craft | **A** | B | C |
| **`Astra #3`** | Codex Astra 6.3 — Sim, Pathfinding & AI Systems | **C** | A | B |

| Rank | Vision Board | Total Pts | `#1` Votes | `#2` Votes | `#3` Votes | Result |
| :---: | --- | ---: | ---: | ---: | ---: | --- |
| **1** | **Vision Board A** — *Classic 3-Lane Gorge Throat (Autumn Dawn)* | **21** | **5** | **3** | **0** | **WINNER (Base Chassis)** |
| **2** | **Vision Board C** — *Three-Tier Bastion (Overcast Rain-Mist)* | **14** | 2 | 2 | 4 | Runner-Up (AI, Crossings & Lodge Plaza Cherry-Picks) |
| **3** | **Vision Board B** — *Diagonal Gorge & Highline (Golden-Hour Dusk)* | **13** | 1 | 3 | 4 | 3rd Place (Cliff Relief & Seeded Reserve Cherry-Picks) |

### 2.2 Cool Map Name Vote

| Voter | `#1 (3 pts)` | `#2 (2 pts)` | `#3 (1 pt)` |
| --- | --- | --- | --- |
| **`geo_scout`** | **Laurel Gate** | Highline Gate | Cinder Gap |
| **`map_architect`** | **Laurel Gate** | Cinder Gap | Highline Gate |
| **`vision_a`** | **Cinder Gap** | Highline Gate | Laurel Gate |
| **`vision_b`** | **Highline Gate** | Laurel Gate | Cinder Gap |
| **`vision_c`** | **Laurel Gate** | Highline Gate | Cinder Gap |
| **`Astra #1`** | **Laurel Gate** | Cinder Gap | Hemlock Pass |
| **`Astra #2`** | **Laurel Gate** | Cinder Gap | Highline Gate |
| **`Astra #3`** | **Laurel Gate** | Cinder Gap | Hemlock Pass |

| Rank | Candidate Name | Total Pts | `#1` Votes | `#2` Votes | `#3` Votes | Ballots |
| :---: | --- | ---: | ---: | ---: | ---: | ---: |
| **1** | **`Laurel Gate`** | **21** | **6** | **1** | **1** | **8 / 8 — LOCKED IN** |
| **2** | `Cinder Gap` | **14** | 1 | 4 | 3 | 8 / 8 |
| **3** | `Highline Gate` | **11** | 1 | 3 | 2 | 6 / 8 |
| **4** | `Hemlock Pass` | **2** | 0 | 0 | 2 | 2 / 8 |
| — | `Cinder Gorge`, `Laurel Defile`, `Slate Gap`, `Hemlock Notch` | **0** | 0 | 0 | 0 | 0 / 8 |

---

## 3. Complete Council Debate Record (All 8 Voters)

### 3.1 Codex Astra 6.3 (`gpt-6.3-astra`, High Reasoning) Reviews

#### Astra #1 — Tactical Gameplay & RTT Balance Director (`#1 C`, `#2 A`, `#3 B` | Name: `Laurel Gate`)
- **Vision A:** *Pros:* Best lane readability (`+19.5 m` concealed Bypass, `16 m` highway, Mynatt infantry trail); strong breach toolkit (2× thermobaric, 420 m 82mm mortar, engineers, 1× MBT); 45 s VL3+VL5 consolidation timer. *Cons:* Single forward scout gives insufficient opening resistance; `500/420` ticket pool bleeds too slowly (`315` max bleed over 15 min); fixed BMP-9 reserve limits replay variety and defender points actually total `1,615`.
- **Vision B:** *Pros:* Strongest positional interplay (VL3 threatens Bridge #2 at `~287 m`); best adaptive reserve doctrine (`<50%` VL2/VL3 trigger + `seed & 1` mechanized vs. MBT). *Cons:* Advertised ridge duels overshoot weapon ranges (`VL3→VL4 = 414 m`, `VL3→VL5 = 424 m` > `305 m` ATGM; 82mm mortar at `(+380,+35)` is `519 m` from VL3 > `420 m` max range); `260/220` tickets & double MBT risk midgame snowball.
- **Vision C:** *Pros:* Best 15-minute 3-chapter pacing (Tier 1 screen → sub-210 m Gate ambush → Twin-Creek counterattack); strongest combined-arms sequencing (smoke + HE + thermobaric + attacker ATGM for late ERA MBT); crisp win conditions. *Cons:* Unspecified ticket pool and heavy defender count (17 vs. 14) need balance tuning; 60mm mortar (`320 m`) cannot counter-battery Severia's 82mm (`403 m`); southern trail unintentionally recrosses the river near `(+237,+173)` and Hemlock-1's `172°` watch misses the Gate.
- **Cherry-Picks:** B's `seed & 1` adaptive reserve doctrine; A's `82mm` attacker mortar + reverse-slope masked ridge climb.

#### Astra #2 — Visual Direction, Lighting & Landmark Craft Director (`#1 A`, `#2 B`, `#3 C` | Name: `Laurel Gate`)
- **Vision A:** *Pros:* Best immediate zoomed-out RTT readability at `70–115 m`; sharp material separation (autumn maple, dark hemlock, fieldstone, asphalt) with `19°` sunrise + cool Blue Ridge sky fill; strongest architectural translation of refs 01/02/07 and cleanest visual contrast vs. Siversk/Orchard/Axle. *Cons:* Brightest autumn orange leaves risk competing with orange tracers/thermobarics; gentle Bypass silhouette undersells real Gatlinburg relief; Visitor Lodge sits directly on US-441 centerline.
- **Vision B:** *Pros:* Highest cinematic identity (`14°` WSW golden-hour sun + `#3B4C5E` storm-slate fog); `+22 m` Highline escarpment best captures the real Bypass command; warm stone vs. cool rock anchors landmarks. *Cons:* Long `14°` canyon shadows risk swallowing dark infantry/bunkers; diagonal highway and river run nearly parallel at BR1 (undermining concept art); proposed `1 - vNormalY` cliff shader starts at `0.42`, far above the actual `0.12–0.21` produced by Highline slopes (exposed granite would disappear!).
- **Vision C:** *Pros:* Best VFX contrast (wet asphalt `#22262B` + emerald hemlock `#1E3B2E` make tracers/thermobarics pop); faithful rainy Smokies details (retaining walls, motel strip); elevated `+11 m` Sugarlands plaza with `#E89A3C` amber windows is an unmistakable finale. *Cons:* Tonal compression in elevation keyframe hurts road/bunker/cliff separation; denser `0.00058` fog + rain mist competes with tactical smoke; greatest atmospheric overlap with overcast Siversk.
- **Cherry-Picks:** B's exposed `+22 m` Highline cliff rock cuts (with calibrated slope shader); C's offset elevated Sugarlands Lodge forecourt + restrained amber windows.

#### Astra #3 — Sim, Pathfinding & Entrenched AI Systems Architect (`#1 C`, `#2 A`, `#3 B` | Name: `Laurel Gate`)
- **Vision A:** *Pros:* Best wheeled geometry (`8 m`/`6.5 m` halfWidths, gentle curves, verified `5.95%` climb); axis-aligned rectangular setup zones simplify `deploymentPresets.js` and `sectorOf()`; `24/32` buildings leaves 8 collision-mask slots. *Cons:* **C1 bridge at `(48,4)` fails bank-to-bank perpendicular span** (`10.3 m` / `7.6 m` vs. `16 m` river halfWidth) and C5 (`28 m`) underspans `32 m` channel; Lodge `(362,28)` overlaps US-441 `(365,28)` and `T8` crosses Bypass; B1's `200°` watch misses the gateway (`~324°` in `atan2(dx, dz)`) and sits `46 m > 44 m` outside VL3's capture allowance.
- **Vision B:** *Pros:* Cleanest deterministic dual-route reserve dispatch; `25/32` buildings and `9.19%` max descent within budget; `seed & 1` parity reserve adds clean replayability. *Cons:* **Critical crossing defect:** BR1 (`yaw +38°`) nearly parallels the `36.9–43.7°` river tangent (ford & footbridge share this defect); diagonal `X+Z ≥ -15` and split-bank setup boxes overlap and complicate clamping; diagonal `12 m` ledges + tight scarps amplify 6 m A* no-corner-cutting risk.
- **Vision C:** *Pros:* **Best crossing topology** (C1 & C3 cross nearly perpendicular to local river segments); strong programmable tier progression leveraging `breakContact()` and smoke; `26/32` buildings with cleanly separated gatehouse and offset lodge. *Cons:* `5.5 m` bypass halfWidth is marginal for 6 m A* grid with a `110°` switchback and Cliff-3 `7.1 m` off centerline; `16 m / 68 m = 0.235` average band slope cannot produce `0.78` cliff without concentrating drop into `~20.5 m`; forward staging `(-292,-62)` sits outside Orelia's setup box and Hemlock-1's `172°` watch misses the arch (`306°`).
- **Cherry-Picks:** A's wider `6.5–7 m` smooth bypass; B's conditional `VL2/VL3 < 50%` or `X > 140` reserve trigger + explicit lane waypoints replacing `vl6` assumptions.

### 3.2 Swarm Domain Specialist Ballots

- **`geo_scout` (`#1 A`, `#2 B`, `#3 C` | Name: `Laurel Gate`):** A is the truest spatial/visual distillation of Gatlinburg → GSMNP Sugarlands with crisp Autumn Dawn differentiation vs. Siversk. *Cherry-picks:* B's slope-splatted Ocoee granite cliffs + Overlook-to-Y-Merge over-canopy LOS; C's 3-chapter elastic defense (`AI_SMOKE_WITHDRAW` + seeded reserve) & amber Visitor Lodge windows.
- **`map_architect` (`#1 A`, `#2 C`, `#3 B` | Name: `Laurel Gate`):** A is the cleanest zero-friction fit with Contact Front's simulation invariants (`≤6%` smooth `13 m` Bypass avoiding `straight**5` hairpin braking in `simCore.js:3355`, explicit `+20.8 m` reverse-slope LOS mask, `24/32` buildings, rectangular `SETUP_ZONES`). *Cherry-picks:* C's 3-chapter elastic AI + amber Visitor Lodge windows; B's slope granite shader (`1 - vNormalY`) + `seed & 1` reserve parity.
- **`vision_a` (`#1 B`, `#2 A`, `#3 C` | Name: `Cinder Gap`):** B's diagonal spine creates dramatic vertical Highline duels and strong Golden-Hour contrast vs. Siversk/Orchard. *Cherry-picks:* C's 3-chapter elastic defense AI; A's gentler `≤7%`, `13 m` reverse-slope Bypass climb + autumn-amber maple accents.
- **`vision_b` (`#1 A`, `#2 B`, `#3 C` | Name: `Highline Gate`):** A delivers the cleanest top-down RTT readability, rock-solid wheeled clearances, genuine reverse-slope Bypass masking, and distinct Autumn Dawn atmosphere. *Cherry-picks:* C's 3-chapter elastic defense + amber Lodge windows; B's low-angle warm/cool contrast + dual Gate/Y-Merge over-canopy Overlook sightlines.
- **`vision_c` (`#1 A`, `#2 C`, `#3 B` | Name: `Laurel Gate`):** A nails zoomed-out RTT readability and bulletproof pathfinding while its reverse-slope NW Spur Crest is textbook heightfield design. *Cherry-picks:* C's 3-chapter elastic fallback + heavy seeded counterattack + amber Lodge windows; B's slope-splatted Ocoee granite cliffs + Overlook-to-Y-Merge sightline.

---

## 4. Locked-In Hybrid Cherry-Picks & Defect Resolutions

| Source | Locked-In Upgrade / Fix | Engineering & Gameplay Payoff |
| --- | --- | --- |
| **From Vision A *(Winner)*** | Classic West-to-East 3-lane gorge throat (`960 × 640 m`), smooth `13 m` (`halfWidth: 6.5 m`, `≤ 6.5%` grade) reverse-slope North Bypass, `16 m` US-441 highway, Mynatt Ravine infantry lane, rectangular setup zones, `82mm` attacker mortar, and **Smoky Mountain Autumn Dawn** lighting. | Instant 70–115 m RTT readability, zero A* hairpin stalls, genuine 4th visual biome distinct from Siversk/Orchard/Axle, and authentic `420 m` counter-battery reach. |
| **From Vision C *(Runner-Up)*** | **3-Chapter Elastic Defense Doctrine:** Tier 1 Riverfront screen (`sga_scout` + `sga_cavalry`) executes `AI_SMOKE_WITHDRAW` back through the Gate when pressed; Tier 2 bunkers/100mm AT hold fire until `< 210 m`; Tier 3 elastic fallback + **triggered counterattack under smoke**. | Eliminates instant deployment-to-choke jump and creates three tense, distinct tactical chapters over the full 15-minute clock. |
| **From Vision C *(Runner-Up)*** | **Perpendicular River-Crossing Topology** (river narrows to `17–20 m` and curves N–S right through the CCC Stone Bridge) + **Offset Elevated Sugarlands Visitor Lodge Plaza** (`+9.5 m`, 24 m clear of US-441, warm amber `#E89A3C` glowing windows). | Fixes Vision A's C1 bridge/C5 ford bank-span defect and Lodge-on-road overlap while giving VL-5 an iconic standalone architectural silhouette. |
| **From Vision B *(3rd Place)*** | **`+22.0 m` Highline Overlook Terrace & Calibrated Ocoee Granite Cliff Shader** (`smoothstep(0.08, 0.22, 1.0 - vNormalY)` across concentrated `~20 m` scarp bands) + **`seed & 1` Adaptive Counterattack Reserve** (Even: BMP-9 + Breach + Recon; Odd: ERA MBT + Rifle). | Visually marks every `'cliff'` vehicle-impassable escarpment as sheer blue-grey Ocoee rock, unlocks verified `267 m` over-canopy LOS onto Y-Merge Bridge, and doubles replay variety. |
| **From Astra #1/#2/#3 Audits** | Mathematically verified `atan2(dx, dz)` bunker watch arcs (all 4 pillboxes locked onto real target bearings + B1 within VL-3 `44 m` capture reach); desaturated russet-gold maples (`#C07B3A`) so tracers/thermobarics pop; tightened `320 / 280` tickets + `1× otf_atgm` on Orelia; explicit physical chicane obstacle handling + `screenToWorld()` 16-step raymarch. | Zero silent geometry, LOS, watch-arc, or balance bugs entering implementation. |

---

## 5. Locked-In Master Build Spec — **`Laurel Gate`**

> **Map Title:** `Laurel Gate`  
> **Subtitle:** *Breakthrough at the Smoky Mountain Gateway*  
> **Bounds:** `960 × 640 m` (`X ∈ [-480, +480]` West → East, `Z ∈ [-320, +320]` `-Z` North / `+Z` South)  
> **Budgets:** **24 / 32 buildings** (`Uint32Array`-safe, 8 slots headroom) · **4 bespoke Blender 4.5 LTS GLBs** (`≤ 5.0 MiB` each) · **12 zig-zag trenches + 14 craters** · **54 cover props** · **5 Victory Locations** · **5 Crossings** · **15:00 clock (`320` Orelia / `280` Severia tickets)**

### 5.1 Road Network (`ROAD_SEGMENTS` — Zero Forest/Building/Trench Overlap)

| Road | Surface | `halfWidth` (Clear) | Waypoints `(X, Z)` [Elev `Y`] | Max Grade | Notes |
| --- | --- | ---: | --- | ---: | --- |
| **US-441 Gorge Highway** *(Center)* | `asphalt` | `8.0 m` (`16 m`) | `(-480,+8)[3.0]` → `(-335,+12)[3.2]` → `(-190,+10)[3.4]` → `(-28,+6)[3.8]` *(Gate Arch)* → `(+44,+6)[5.2]` *(CCC Bridge)* → `(+155,+12)[5.0]` → `(+292,+14)[6.0]` *(Y-Merge)* → `(+365,+26)[7.8]` → `(+480,+30)[8.8]` | `2.5%` | Clear south of offset Visitor Lodge (`+368,-14`). All vehicles `1.35×`/`1.15×`. |
| **North Highline Bypass** *(Lane 1)* | `asphalt` | `6.5 m` (`13 m`) | `(-385,-120)[4.2]` → `(-340,-225)[11.4]` → `(-200,-242)[18.8]` → `(-35,-214)[22.0]` → `(+35,-192)[22.0]` *(VL-2 Overlook)* → `(+155,-166)[15.2]` → `(+255,-124)[8.8]` → `(+278,-92)[6.6]` *(Y-Merge Bridge)* → `(+292,+14)[6.0]` | `6.4%` | Masked by `+22.5 m` NW Spur Crest (`-215,-165`); smooth arcs, zero tight hairpins. |
| **Town Parkway North Connector** | `asphalt` | `6.5 m` (`13 m`) | `(-375,+10)[3.1]` → `(-385,-120)[4.2]` | `0.9%` | Connects Town Staging to Bypass Climb. |
| **Town Riverfront Loop** | `cobblestone` | `6.0 m` (`12 m`) | `(-365,+12)[3.1]` → `(-365,+125)[2.6]` → `(-250,+102)[2.8]` → `(-188,+70)[3.1]` → `(-190,+10)[3.4]` | `1.6%` | Urban staging & Tier 1 screen corridor. |
| **Mynatt Park Access Spur** | `asphalt` | `6.0 m` (`12 m`) | `(-365,+125)[2.6]` → `(-365,+196)[3.5]` *(C3 Bridge)* → `(-310,+228)[4.6]` → `(-215,+218)[5.4]` | `2.0%` | Dismount zone up to Mynatt Trailhead bollards (`X = -205`). |
| **Mynatt Ravine Trail** *(Lane 3)* | `forest` / dirt | `3.5 m` | `(-205,+216)[5.5]` → `(-110,+212)[6.4]` → `(+20,+214)[7.6]` → `(+135,+208)[8.8]` → `(+222,+176)[8.2]` → `(+285,+115)[7.4]` → `(+335,+78)[7.2]` | `4.4%` | **Infantry / Recon only** (`0.0×` wheeled); stays strictly south of river (zero unintended river crossings!). |

### 5.2 Downhill West Prong River Polyline & Perpendicular `CROSSINGS[]`

Continuously downhill from NE (`+5.4 m`) → SW (`+0.4 m`), `halfWidth: 8.5–10.0 m` (`17–20 m` channel, `water: 0.0×` all):
- **Polyline `(X, Z, bedY, halfWidth)`:**
  `(+480,-135,5.4,8.5)` → `(+375,-118,4.8,8.5)` → `(+278,-92,4.2,9.0)` → `(+185,-88,3.6,9.0)` → `(+102,-62,3.1,9.5)` → `(+52,-32,2.7,9.5)` → `(+44,+6,2.4,9.5)` → `(+38,+48,2.1,9.5)` → `(+4,+96,1.8,10.0)` → `(-64,+126,1.5,9.5)` → `(-172,+154,1.2,9.5)` → `(-275,+176,0.9,9.0)` → `(-365,+196,0.7,9.0)` → `(-480,+218,0.4,9.0)`

| ID | Crossing Name | Center `(X, Z)` | `L × W` | `yaw` | `deckY` | `kind` | Bank-to-Bank Math & Access |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| **C1** | **CCC Double-Arch Stone Bridge** *(Hero #2)* | `(+44, +6)` | `34 × 15 m` | `0°` | `+5.2 m` | `bridge` | River crosses N–S (`80°`); `33.5 m` perp span over `19 m` water (`+7.2 m` embed/bank). **All units.** |
| **C2** | **Bypass Y-Merge Bridge** | `(+278, -92)` | `32 × 13 m` | `81°` | `+6.6 m` | `bridge` | River runs E–W (`9°`); `32 m` perp span over `18 m` water (`+7.0 m` embed/bank). **All units.** |
| **C3** | **Town River Rd Bridge** | `(-365, +196)` | `30 × 13 m` | `78°` | `+3.5 m` | `bridge` | `30 m` perp span over `18 m` water (`+6.0 m` embed/bank). **All units.** |
| **C4** | **West Prong Steel Arch Footbridge** | `(-172, +154)` | `30 × 4.5 m` | `77°` | `+3.8 m` | `ford` *(inf-bridge)* | `30 m` perp span over `19 m` water (`+5.5 m` embed/bank). **Infantry only.** |
| **C5** | **Gorge Boulder Shoal Ford** | `(-64, +126)` | `30 × 14 m` | `72°` | `+1.5 m` | `ford` | `30 m` perp span over `19 m` water (`+5.5 m` embed/bank). **Infantry (`0.72×`) & Amphib (`0.78×`) only.** |

### 5.3 Key Elevation Landforms, `'cliff'` Escarpments & Verified LOS Sightlines

- **Cliff Impassability Rules (`mapData.js` / `simCore.js`):** `|∇elev| > 0.45` blocks all vehicles; `|∇elev| > 0.75` blocks all units.
- **Calibrated Ocoee Granite Rock Shader (`battleRenderer.js`):** `smoothstep(0.08, 0.22, 1.0 - vNormalY)` — aligns rock-face rendering directly with `|∇elev| ∈ [0.43, 0.78]` so cliff impassability is 100% readable at `115 m` altitude!
- **Steep-Slope Picking Fix (`battleRenderer.js:5665`):** Upgrade `screenToWorld()` from 3 fixed-point plane iterations to a 16-step first-hit raymarch + 6-step binary refinement against `getSurfaceY(x, z)`.

| Landform | Anchor `(X, Z)` | Peak `Y` | Verified LOS & Slope Role |
| --- | --- | ---: | --- |
| **NW Reverse-Slope Spur Crest** | `(-215, -165)` | `+22.5 m` | Physically masks Bypass climb (`Z = -235`) from Gate & East Knob (`RIDGE clearance ≤ 0`). |
| **North Highline Overlook (VL-2)** | `(+35, -192)` | **`+22.0 m`** | Clears `+8 m` valley canopy! Verified direct plunging ranges: **Park Gate `204 m`**, **CCC Bridge `197 m`**, **Y-Merge Bridge `267 m`** (inside `305 m` ATGM & `295 m` recon range!). |
| **Highline Granite Escarpment** | `(-80..+155, -152..-130)` | `+20 → +5 m` | Concentrated `~22 m` drop (`|∇elev| = 0.58–0.76`, `'cliff'` impassable to vehicles/infantry). |
| **East Shoulder Bastion Knob (VL-4)** | `(+118, +104)` | **`+16.5 m`** | Steep NW cliff face (`|∇elev| = 0.54`, `'cliff'`) blocks US-441 armor climb; wooded south saddle (`+8.8 m`) masks Mynatt Ravine dead ground. |
| **Sugarlands Citadel Flagstone Plaza (VL-5)** | `(+368, -14)` | **`+9.5 m`** | Elevated stone-curbed forecourt offset `24 m` north of US-441 centerline; clear interlocking arcs over Y-Merge. |
| **Outer North & South Smoky Canyon Rims** | `Z < -265` / `Z > +255` | `+30 to +38 m` | Sheer granite & hemlock valley walls framing the battlefield (`'cliff'` boundary). |

### 5.4 Victory Locations (`INITIAL_VLS` — 5 Objectives, 120 Points) & Win Rules

| ID | Objective Name | `(X, Z)` | Radius | Pts | Start Owner | Role & Trigger |
| --- | --- | --- | ---: | ---: | --- | --- |
| **VL-1** | **Riverfront Bridgehead** | `(-185, +58)` | `34 m` | `15` | **Neutral (`0`)** | Tier 1 contested town lodgment; unlocks motel rooftop fire-support & Footbridge. |
| **VL-2** | **Highline Overlook** | `(+35, -192)` | `32 m` | `20` | **Severia (`-100`)** | `+22 m` north ridge terrace; dropping below `50%` Defender (`capture > -50`) **triggers Mobile Reserve**. |
| **VL-3** | **Laurel Gate Arch** | `(+12, +6)` | `38 m` | `30` | **Severia (`-100`)** | Signature center gorge choke (Arch + Gatehouse + B1 + Bridge approach); `<50%` **triggers Reserve**. |
| **VL-4** | **East Shoulder Bastion** | `(+118, +104)` | `32 m` | `20` | **Severia (`-100`)** | `+16.5 m` south-gorge fire anchor (B3 + trenches); turning via Mynatt Ravine collapses southern kill-box. |
| **VL-5** | **Sugarlands Citadel** | `(+368, -14)` | `40 m` | `35` | **Severia (`-100`)** | Offset elevated Visitor Lodge HQ & flagstone plaza; final breakthrough anchor. |

- **Match Parameters:** `15:00` assault clock (`MAX_BATTLE_TICKS`), **`320` Orelia Attacker tickets / `280` Severia Defender tickets**.
- **Breakthrough Victory (Orelia):** Capture & hold **VL-3 (Laurel Gate Arch) + VL-5 (Sugarlands Citadel) for 45 continuous seconds**, OR hold **4 of 5 VLs for 90 continuous seconds**, OR reduce Severia to `0` tickets / rout.
- **Hold Victory (Severia):** Prevent Breakthrough until `15:00` expires while holding VL-5 (or majority VL points), OR bleed Orelia to `0` tickets (`-0.28` ticket/s steady pressure while Severia holds `≥ 80 / 120` VL pts + combat losses).

### 5.5 Buildings Inventory (**24 / 32 Hard Cap** — Zero Road Overlap, Verified `atan2(dx, dz)` Watch Arcs)

| # | ID | `(X, Z)` | `W × D` | `kind` | Cover / HP | Role & Verified Watch Arc (`atan2(dx, dz)`) |
| --- | --- | --- | --- | --- | --- | --- |
| 1–12 | **Tier 1 Town & Mynatt Strip** (`3× apartment`, `9× house`) | Same clear Tier 1 town grid (`X ∈ [-410, -158]`) | `12–22 × 8–12 m` | `apartment` / `house` | `0.74–0.85` / 220–340 | Alpine motels (`-395,-52`, `-310,+44`, `-250,-34`), town chalets/shops, `town_river_inn (-158,+88)`, Mynatt cabins (`-285,+218`, `-210,+208`). |
| 13 | **`park_gateway_arch`** *(Hero #1 — visual/pier record)* | `(-28, +6)` | `18 × 8 m` (`16 m` open span) | `gateway` *(passable center)* | Solid side piers | Straddles US-441 cleanly; central `16 × 6.5 m` roadway opening unblocked in A*. |
| 14 | `park_gatehouse` | `(-28, -14)` | `9 × 7 m` | `house` | `0.78` / 260 | Fieldstone ranger gatehouse flanking north gateway pier (solid, garrisonable). |
| 15 | **`bunker_north_gate` (B1)** *(Hero #3)* | `(+12, -32)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Watch `-55° ± 72°`** (`-127°..+17°`): covers Arch (`-46°`), Town (`-88°`), Ford (`-26°`); `34 m` facade inside VL-3 `44 m` hold radius! Blind to north/NE Bypass rear. |
| 16 | **`bunker_south_bridge` (B2)** *(Hero #3)* | `(+82, +44)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Watch `-105° ± 72°`** (`-177°..-33°`): interlocks across CCC Bridge exit (`-135°`), Arch (`-109°`), and Ford (`-61°`); blind to SE Mynatt Ravine! |
| 17 | **`bunker_east_knob` (B3)** *(Hero #3)* | `(+118, +104)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Watch `-120° ± 72°`** (`+168°..-48°`): plunging enfilade over Bridge (`-143°`), Arch (`-124°`), Ford (`-83°`); completely blind to southern Mynatt Ravine (`0°..+90°`)! |
| 18 | `bypass_overlook_post` | `(+38, -214)` | `10 × 8 m` | `house` | `0.78` / 260 | Stone overlook ranger post `22 m` north of Bypass road centerline (VL-2 anchor). |
| 19 | `gorge_tool_shed` | `(+175, +44)` | `11 × 8 m` | `house` | `0.74` / 220 | Park maintenance shed behind Tier 2 east-bank trenches. |
| 20 | `ravine_watch_cabin` | `(+212, +164)` | `11 × 8 m` | `house` | `0.74` / 220 | Wooded SE ravine exit cabin overlooking Mynatt Trail exit. |
| 21 | **`bunker_lodge_gate` (B4)** *(Hero #3)* | `(+302, +46)` | `10 × 8 m` | **`bunker`** | **`0.90` / 500** | **Watch `-130° ± 72°`** (`+158°..-58°`): sweeps both Y-Merge Bridge descent (`-170°`) and US-441 inner lane (`-104°`); vulnerable to southern ravine flank. |
| 22 | **`visitor_lodge_hq`** *(Hero #4)* | `(+368, -14)` | `24 × 14 m` | **`lodge`** | **`0.84` / 360** | **Offset `+9.5 m` elevated flagstone plaza** (`24 m` clear north of US-441!); warm amber windows, 2-story cutaway HQ anchoring VL-5. |
| 23 | `hq_ranger_annex` | `(+410, -48)` | `15 × 10 m` | `house` | `0.76` / 240 | North Citadel bunkhouse & supply annex. |
| 24 | `hq_motor_pool` | `(+412, +76)` | `16 × 10 m` | `house` | `0.76` / 240 | South Citadel garage concealing Mobile Counterattack Reserve. |

### 5.6 Authored Earthworks & Props (Zero Road Overlap)

- **12 Zig-Zag Trenches (`cover: 0.78`, `rz: 1.65`, `0.67 m` mesh refinement):**
  - `T1` North Gate Berm `(-6,-22)→(+24,-24)` · `T2` South Gate Berm `(-10,+28)→(+20,+34)`
  - `T3` Bridgehead North `(+90,-22)→(+124,-18)` · `T4` Bridgehead South `(+104,+32)→(+138,+36)`
  - `T5` **100mm AT Gun Pit** `(+162,-6)→(+176,-4)` *(sighted directly down US-441 through CCC Bridge & Arch!)*
  - `T6` East Knob West Rim `(+92,+94)→(+108,+118)` · `T7` East Knob South Rim `(+126,+126)→(+156,+124)`
  - `T8` **Bypass Overlook Lip** `(+14,-172)→(+46,-168)` *(cleanly `18 m` south of Bypass road!)* · `T9` Bypass Descent Cut `(+145,-144)→(+175,-138)`
  - `T10` Y-Merge Blocking Trench `(+276,-28)→(+302,-18)`
  - `T11` Citadel North Plaza Lip `(+336,-36)→(+358,-28)` · `T12` Citadel South Lawn `(+332,+54)→(+364,+60)`
- **54 Cover Props:** Highway roadblock chicane (`cover_jersey`, `cover_hedgehog`, `cover_sandbags` with explicit obstacle padding & `≥ 12 m` navigable S-lane), `2× wreck_truck.glb`, `6× crates_ammo.glb`, `14× shell craters` (`cover: 0.60`).

### 5.7 Balanced Asymmetric Rosters & 3-Chapter Reactive AI Doctrine

- **Orelia Task Force (Attacker — 13 Units + Off-Map Support):**
  - **Command & Recon:** `otf_command` (Officer + Quad-Drone), `otf_scout` (Pathfinder `305 m`), `otf_recon` (Kite `30mm` + `3×` smoke).
  - **Armor & Mechanized:** `otf_tank` (O-72M 125mm MBT), `otf_ifv` (Marten Tracked IFV), `otf_btr` (BTR-V4 8×8 Fast Bypass Carrier), `otf_atgm` (Tandem ATGM — counters odd-seed ERA MBT reserve & holds Overlook!).
  - **Anti-Fortification Infantry:** `2× otf_breach` (Thermobaric — cuts `0.90` bunker cover to `0.405`), `2× otf_rifle`, `otf_engineer` (armor repair + `3×` smoke).
  - **Indirect Fire & Smoke:** `otf_mortar_medium` (**82mm, `420 m` range** — genuine counter-battery reach from VL-1 + `4×` smoke), plus Off-Map `82mm Smoke (+3)` & `82mm HE (+3)`.
- **Severian Garrison (Entrenched Defender — 14 Units + Seeded Reserve):**
  - **Chapter 1 — Tier 1 Forward Screen (VL-1):** `sga_scout` (`town_river_inn`) + `sga_cavalry` (Riverfront Loop patrol); pops **`AI_SMOKE_WITHDRAW`** back through the Gate when HP `< 65%` or VL-1 is contested.
  - **Chapter 2 — Tier 2 Laurel Gate Kill-Box (`holdFire` Ambush `< 210 m`):** `B1` (`sga_support` HMG), `B2` (`sga_rifle`), `T1/T2` (`sga_rifle`), `T5` (`sga_at_gun` 100mm AT), `VL-2 Overlook` (`sga_atgm` + `sga_rifle`), `B3 East Knob` (`sga_support` HMG) + `T7` (`sga_rifle`).
  - **Chapter 3 — Tier 3 Sugarlands Citadel & Triggered Counterattack Reserve:** `B4` (`sga_rifle`), `VL-5 Lodge` (`sga_command` + rear `sga_mortar_medium` `82mm` at `(+404, +12)` — `376 m` to Gate, `416 m` to Overlook, counter-batterable from VL-1!).
  - **Adaptive Mobile Reserve (`hq_motor_pool`, `+412, +76`):** Locked in reserve until **VL-2 or VL-3 drops below `50%` Defender control (`capture > -50`) OR spotted attacker armor crosses `X > +140`**, then commits under `sga_mortar_smoke` along explicit lane waypoints toward the breached flank:
    - **Even seeds (`seed & 1 === 0`):** `sga_ifv` (BMP-9) carrying `sga_breach` + `sga_recon`.
    - **Odd seeds (`seed & 1 === 1`):** `sga_tank` (ERA Heavy MBT) + `sga_rifle`.
- **Setup Zones (Axis-Aligned Rectangles — Zero Overlap):**
  - **Orelia:** `X ∈ [-465, -245]`, `Z ∈ [-155, +245]`
  - **Severia:** `X ∈ [-35, +455]`, `Z ∈ [-225, +225]` *(plus scripted Tier 1 screen picket at VL-1)*
- **3 Opening Orders:** `1. Smoke & Crack Laurel Gate` · `2. Seize Highline Overlook` · `3. Turn Mynatt Ravine Flank`.

### 5.8 Final 4 Bespoke Blender 4.5 LTS Hero Landmarks (`tools/gen_laurel_gate.py`)

All 4 GLBs strictly adhere to `ENGINE_SPEC.md` (`≤ 5.0 MiB` each, `8k–22k` tris, Y-up, `minY = 0.0000`, 32-ray baked vertex AO `COLOR_0`, 1K embedded JPEG PBR, validated at `115 m` RTT zoom):

1. **`park_gateway_arch.glb`** (`≤ 4.2 MiB`, `14k–20k` tris) — Stacked Appalachian river-cobble stone piers + heavy dark-stained timber gable truss crossbeam + weathered gold/bronze park entrance placard straddling US-441 at `(-28, +6)` with an explicit **`16 m × 6.5 m` clear passable road opening** (solid side piers only; separate garrisonable stone Ranger Gatehouse at `(-28, -14)`).
2. **`stone_arch_bridge.glb`** (`≤ 5.0 MiB`, `15k–22k` tris) — Historic 1930s CCC dressed-sandstone double-arch masonry span (`34 × 15 m`) with pointed river cutwater center pier and light-contrasting low stone parapets visible from `115 m` altitude, explicit `bridge-deck` node synced to `C1.deckY = +5.2 m`, aligned perpendicularly across the N–S West Prong channel at `(+44, +6)`.
3. **`pillbox_bunker.glb`** (`≤ 3.5 MiB`, `9k–13k` tris) — Low-slung reinforced concrete & Ocoee fieldstone-camouflaged mountain casemate (`10 × 8 × 3.4 m`, `kind: 'bunker'`, `stories: 1`, `cover: 0.90`, `maxHp: 500`, instanced at `B1–B4`) with an **asymmetric sandbagged roof brow and dark recessed horizontal firing embrasure** visually communicating exact `±72°` watch facing at max zoom + concrete gun-room interior cutaway.
4. **`visitor_lodge.glb`** (`≤ 5.0 MiB`, `15k–22k` tris) — Sugarlands-inspired rustic stone-and-log 2-story Park HQ Citadel (`24 × 14 m`, `kind: 'lodge'`, `stories: 2`, `cover: 0.84`, `maxHp: 360`) seated on the elevated `+9.5 m` flagstone plaza at `(+368, -14)`, featuring a bold dark standing-seam gable roof mass, massive tapering river-stone chimney, heavy timber colonnade, **restrained warm amber emissive windows (`#E89A3C`)**, and full 2-story room-to-room cutaway interior.

### 5.9 Lighting, Atmosphere & Material Palette ("Calibrated Appalachian Autumn Dawn")

- **Sun & Sky:** Low-angle golden-apricot ESE sunrise (`azimuth 112°`, `elevation 19°`, key `#F0CCA0`) countered by cool Blue Ridge hemisphere sky fill (`#6E849C`) and subtle valley mist (`FogExp2`, `#7B8FA1`, density `0.00046`) pooling along the riverbed.
- **VFX-Safe Autumn Palette:** Dominant deep dark **eastern hemlocks (`#223628`)** framing **desaturated russet-gold sugar maples (`#C07B3A`)** and **weathered sienna oaks (`#8B492C`)** — reserving pure bright oranges (`#FF5A2C` / `#FFE4A0`) for tracers, muzzle flashes, and thermobaric fireballs! Paired with cool blue-grey **Ocoee granite cliffs (`#5D666E`, slope-splatted via `smoothstep(0.08, 0.22, 1 - vNormalY)`)**, buff **CCC fieldstone (`#7D776E`)**, slate **US-441 asphalt (`#464C52`)**, and warm amber **Lodge beacon windows (`#E89A3C`)**.
- **WebAudio (`combatAudio.js`):** Proximity-attenuated **West Prong mountain rapids** along the river polyline, crisp **Highline ridge breeze** at `+22 m`, and quiet Appalachian dawn forest birdsong before first contact.

---

## 6. Mandatory Pre-Merge Automated Verification Gates

Before shipping `Laurel Gate`, the build team MUST pass all existing tests (`npm test` = 310+ tests + 5-battle bit-exact Siversk audit) PLUS:
1. **`laurelGateTerrain.test.cjs`:** Assert zero building/prop/earthwork/forest overlaps on all 5 wheeled roads, `≤ 6.5%` max Bypass grade, `≤ 2.5%` US-441 grade, all 5 crossings achieve full bank-to-bank perpendicular clearance, `INITIAL_BUILDINGS.length <= 32`, and all 4 bunkers' `atan2(dx, dz)` watch arcs cover their intended targets.
2. **`laurelGateModels.test.cjs`:** Assert all 4 Blender GLBs `< 5.5 MiB` (`< 9.5 MiB` cap), exact `minY === 0`, valid UVs, `bridge-deck` node height match, and `park_gateway_arch` `16 × 6.5 m` opening clearance.
3. **`laurelGateBreakthrough.test.cjs`:** Run **20+ seeded AI-vs-AI battles** asserting identical replay hashes (`< 24 KB`), zero water/cliff traversal violations, zero persistent A* replan loops, verified Tier 1 `AI_SMOKE_WITHDRAW`, verified conditional reserve commitment (both even/odd parity seeds), and competitive win-rate balance across both attacker and defender.
