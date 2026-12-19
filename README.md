# CONTACT FRONT: THE LAST SPAN

> **Modern Real-Time Tactical Wargame & 3D Design Studio — Spiritual Successor to *Close Combat: A Bridge Too Far***
>
> 📖 **[Read the Complete Studio Handoff Bible (`HANDOFF.md`)](./HANDOFF.md)** — *All GitHub/local/Cloudflare links, full 38-model & 18-texture technical inventory, our engineering trials & tribulations, and the future roadmap.*

![Contact Front Diorama](./assets/previews/hero-diorama.jpg)

**Contact Front: The Last Span** reimagines Atomic Games' 1997 classic *Close Combat II: A Bridge Too Far* as a high-tempo, near-peer modern combined-arms real-time tactical (RTT) wargame. Command platoon-scale mechanized task forces across contested Eastern European river crossings where every individual soldier tracks morale, suppression, stamina, wounds, and finite magazines — rendered in an atmospheric Three.js WebGL2 diorama engine with both **AAA Physically-Based HDR Bloom** and a quantized **CC2 Classic Rendered-Down Orthographic** mode.

---

## Highlights & Design Pillars

- **Individual Soldier Psychology & Finite Logistics** — Built on a 6-state psychological trauma and suppression model (`Stable → Cowering → Pinned → Panicked → Routed / Berserk`). Fire discipline, officer command auras (`55m`), recon quad-drones, smoke screens, and battlefield ammo scavenging decide firefights.
- **Fast Modern RTT Controls & Tempo** — Retains *Close Combat*'s pre-battle requisition point force builder, hidden setup zones, multi-story building cutaways, and directional armor penetration while replacing slow 1997 popup menus with fluid box-selection, right-click-and-drag tactical cover & facing previews, and instant `Q/W/E/R` combat abilities.
- **Dual Visual Modes (AAA 3D PBR + CC2 Classic)** — Steep diorama perspective with `RoomEnvironment` IBL, ACES Filmic tone mapping, `UnrealBloomPass` HDR fireballs/tracers, dynamic blast wall-bounce lighting, and 4-octave FBM volumetric smoke — or toggle `[V]` into quantized orthographic pixel-crisp *Close Combat* mode at any moment.
- **100% Pure Headless Deterministic Simulation** — Zero-DOM 30 Hz fixed-timestep state machine (`nextState = stepGameState(state, commands)`) with seeded PRNG and 32-bit FNV-1a state hashing (`computeStateHash`), enabling high-speed headless Monte-Carlo AI/balance runs, ~15 KB deterministic match replays, and low-bandwidth 1v1 WebSocket lockstep multiplayer.
- **Integrated Design Phase Studio** — Ships alongside a 6-tab interactive Pre-Production & Technical Design Dashboard featuring faction dossiers, unit rosters, interactive 3D `.glb` model & shader VFX turntable, Map 01 tactical Victory Location planner, and in-browser headless simulation telemetry.

---

## Factions: Near-Peer Combined Arms

| Faction | Tag | Doctrine & Signature Trait | Core Roster |
| :--- | :---: | :--- | :--- |
| **Republic of Orelia** *(Orelian Territorial & Mechanized Forces)* | `OTF` | Flexible urban defense, top-attack ATGM ambushes, recon quad-drone spotting, and rapid wheeled flanking.<br>**Home-Soil Grit:** `+12%` rout resistance in friendly VL cover. | OTF Rifle Squad (7-man), Spear-2 ATGM Team, Command & Recon Drone Section, Urban Breach Team, BTR-V4 *Korsar* 8×8 IFV, O-72M *Volk* MBT (ERA), 82mm Off-Map Mortar |
| **Severian Federation** *(Severian Guards Assault Group)* | `SGA` | Heavy armored spearheads, amphibious tracked IFVs, thermobaric urban breaching, and 120mm rubbling barrages.<br>**Shock Momentum:** `+15%` suppression output advancing near friendly armor. | SGA Motor-Rifle Squad (8-man), Rubezh-M Tandem ATGM, Command & Recon Drone Section, Guards Thermobaric Breach Team, BMP-9 *Viper* Amphibious IFV, T-88B *Molot* Heavy MBT, 120mm Heavy Mortar |

---

## Vertical Slice Battlefield: Map 01 — *Siversk Steel Bridge*

`960m × 640m` overcast autumn river crossing inspired by Arnhem and Nijmegen:

- **Central Steel Span (`+25 pts`)** — Riveted two-lane Pratt truss road bridge spanning the Siversk River; suicidal to rush head-on without off-map mortar smoke and hull-down tank overwatch.
- **North Bank Urban Anchor** — **North Bridgehead Intersection (`+20 pts`)** and **Town Square Khrushchyovka Flats (`+20 pts`)** with dynamic 4-story roof cutaways and destructible rubble states.
- **South Bank Industrial & Wooded Flanks** — **Riverside Grain Silo Complex (`+20 pts`)** commanding river sightlines, **Northeast Pine & Birch Ridge (`+15 pts`)** for long-range hull-down duels, and the **Ruined Rail Trestle Ford (`+15 pts`)** allowing infantry and amphibious BMP-9 flanking maneuvers across shallow water.

---

## Architecture

```text
contact-front/
├── index.html                  # Studio Dashboard + Playable Siversk Bridge Wargame UI shell
├── server.js                   # Zero-dependency Node HTTP server + RFC 6455 WebSocket lockstep relay (/ws)
├── src/
│   ├── app.js                  # Dashboard navigation, faction/map views & live game mounting
│   ├── data.js                 # Design bible: factions, rosters, psychological systems & map specs
│   ├── studio3d.js             # Interactive 3D Asset & Volumetric FBM Shader VFX Studio (Three.js WebGL2)
│   ├── mapPlanner.js           # Interactive Map 01 Siversk Steel Bridge tactical planner & LOS overlays
│   ├── headlessSim.js          # Studio headless Monte-Carlo balance runner
│   └── game/
│       ├── mapData.js          # 960m × 640m elevation, river/ford geometry, terrain speed grid & VLs
│       ├── simCore.js          # Pure Zero-DOM 30 Hz deterministic RTT state machine, FNV-1a hash & replays
│       ├── aiCommander.js      # Combined-arms tactical AI (smoke screens, flank fording, ATGM garrisoning)
│       ├── runSimCli.js        # Node CLI headless benchmark (100+ AI-vs-AI battles & determinism check)
│       ├── battleRenderer.js   # Full battlefield WebGL2 PBR + HDR Bloom + CC2 Orthographic renderer
│       ├── combatAudio.js      # Pure WebAudio procedural combat soundscape synthesizer
│       └── gameController.js   # Requisition shop, deployment phase, QWER hotkeys, minimap & lockstep client
├── assets/
│   ├── models/                 # 38 procedural 1K PBR .glb assets (<10 MiB each: infantry, armor, bridge, flats, landmarks)
│   ├── textures/terrain/       # 18 seamless 1024×1024 top-down PBR maps (asphalt, mudroad, cobblestone, forest, rubble, river)
│   └── previews/               # Concept & orthographic reference sheets
├── tools/
│   └── gen_*.py                # Codex Astra 6.3 + headless Blender 4.5 procedural 1K PBR .glb & terrain generators
├── scripts/                    # Static distribution bundler & GLB embedded-texture size optimizer (<10 MiB)
├── worker/                     # Cloudflare Worker + MatchRoom SQLite Durable Object (WebSocket Hibernation)
├── cloudflare.config.ts        # Cloudflare Workers Static Assets + Durable Objects deployment configuration
└── wrangler.config.ts          # Wrangler static asset bundle & build hook configuration
```

### Key Subsystems

1. **Pure Deterministic Simulation (`src/game/simCore.js`)**
   Zero imports from Three.js, WebGL, Audio, or DOM. Simulates individual squad members, directional hull/turret armor (`Front 60° / Side 120° / Rear 60°`) with reactive `ERA` brick detonations, multi-story building garrisoning & progressive HE rubbling (`intact → cutaway2 → rubbled`), fog-of-war line-of-sight blocked by dynamic smoke clouds, and compact command-log replay serialization.
2. **WebGL2 PBR + Custom GLSL Combat Shaders (`src/game/battleRenderer.js`, `src/studio3d.js`)**
   Combines `GLTFLoader` asynchronous model pooling across all 38 `.glb` assets, 18 baked 1K seamless multi-biome PBR terrain textures (`asphalt`, `mudroad`, `cobblestone`, `forest`, `rubble`, `river`), sculpted 3D blast craters & persistent vehicle track ruts, `PMREMGenerator` + `RoomEnvironment` image-based lighting, camera-tracking `PCFShadowMap` sun shadows, `EffectComposer` + `UnrealBloomPass` HDR emissive transients, view-space 4-octave FBM volumetric fireballs and billowing soot plumes, dynamic point-light wall bounce, automatic roof cutaways, and forest `Canopy_*` alpha fading.
3. **Procedural Blender 4.5 PBR Asset Pipeline (`tools/gen_*.py`)**
   Headless Python scripts driving Blender 4.5 LTS (`export_yup=True`, ground contact `Y = 0`) generating 38 `.glb` tactical models (10 posed infantry fireteams, 4 fast-instancing single soldiers, 2 command & recon quad-drone sections with `"Drone_Body"` rotors, 2 thermobaric breach teams, 6 armored vehicles [`tank_*`, `ifv_*`, `btr_*`] with articulated `"Turret"` nodes, 4 Khrushchyovka apartment cutaway/rubble states, Siversk `"bridge-deck"` Pratt truss bridge, `"Canopy_*"` birch/pine forest, concrete grain silo, brick townhouse, collapsed rail trestle, and 5 roadblock/cover props) plus 18 baked top-down 1K PBR terrain maps.
4. **Cloudflare Edge & Local Lockstep Multiplayer (`server.js`, `worker/`)**
   Identical JSON room & deterministic tick-command relay (`CREATE_ROOM`, `JOIN_ROOM`, `TICK_CMDS` + FNV-1a state checksums) supported locally via Node's built-in `http` upgrade socket and globally on Cloudflare Workers Static Assets + `MatchRoom` Durable Objects with WebSocket Hibernation.

---

## Quickstart

### 1. Run Locally (Studio Dashboard + Playable Wargame + WebSocket Relay)

Requires **Node.js 20+**:

```bash
npm install
node server.js
```

Open **`http://127.0.0.1:4173`** in a WebGL2-capable browser to launch **Play Siversk Bridge** or explore the 6 Design Phase Studio tabs.

### 2. Run the Headless Deterministic Simulation Benchmark

Execute batch AI-vs-AI battles directly in Node.js with zero browser/GPU dependencies and verify bit-identical seed determinism:

```bash
node src/game/runSimCli.js
```

*(Runs 100 full AI-vs-AI Map 01 battles at ~54,000+ ticks/sec in Node.js, verifying bit-identical FNV-1a state & replay determinism [`seed 2026 -> 0x7DB65BE7`] and zero terrain/water pathing violations.)*

### 3. Build & Deploy to Cloudflare Workers

Bundle the static distribution (`dist/`), optimize `.glb` assets under Cloudflare's 25 MiB static asset threshold, and deploy Workers Static Assets + `MatchRoom` Durable Object:

```bash
node scripts/build_dist.mjs
cf deploy
```

---

## Tactical Controls Reference

| Input | Action |
| :--- | :--- |
| **Left-Click / Drag** | Select unit / Box-select friendly squads (`Shift` to add, Double-Click for same type) |
| **Right-Click & Drag** | Move / Orient tactical cover snap dots & frontal armor arc (`Shift` to queue waypoints) |
| **`WASD` / Arrows / Scroll** | Pan tactical camera / Zoom from street-level firefight (`28m`) to bridge overview (`240m`) |
| **`[A]` / `[D]`** | **Attack-Move** / **Assault** (high-aggression close-quarters advance) |
| **`[F]`** | **Hold-Fire Ambush** (conceal position & conserve ATGM/MG ammo until decisive range) |
| **`[S]`** | **Pop Unit Smoke** (deploy local vehicle/infantry smoke screen) |
| **`[W]` / `[E]`** | **Off-Map Mortar Smoke** / **Off-Map Mortar HE Barrage** |
| **`[R]`** | **Reverse / Tactical Fallback** (keep frontal tank armor facing threat while retreating) |
| **`[C]` / `[V]` / `[M]`** | Toggle **Building Roof Cutaways** / Toggle **CC2 Classic Mode** / **Mute Audio** |
