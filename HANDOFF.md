# CONTACT FRONT: THE LAST SPAN — Complete Studio Handoff Bible

> **Archive note · 19 December 2026** — This document describes the original build. See the [current README](./README.md) for launch instructions, field renders, controls and tests. Movement, AI, balance and replay behavior have changed. Use the same build for recording and playing a replay.

> **"Platoon-scale modern combined arms. Every soldier has a pulse, a breaking point, and a finite magazine."**
>
> *From a nostalgic late-night dive into the history of Atomic Games' 1997 classic **Close Combat II: A Bridge Too Far** to a shipped, zero-DOM deterministic 30 Hz wargame engine, 38 sculpted 1K PBR `.glb` miniatures, 18 baked seamless 1K PBR terrain maps, custom GLSL volumetric FBM explosion shaders, and global Cloudflare Durable Object lockstep multiplayer — built end-to-end by an 11-agent autonomous engineering & art swarm.*

---

## Table of Contents

1. [Executive Summary & All Essential Links](#1-executive-summary--all-essential-links)
2. [The Origin Story & Creative Vision](#2-the-origin-story--creative-vision)
3. [Complete Technical Architecture & File-by-File Map](#3-complete-technical-architecture--file-by-file-map)
   - [Repository Tree & Line Counts](#31-repository-tree--line-counts)
   - [All 38 Sculpted 1K PBR `.glb` 3D Assets (Polycounts, Sizes & Node Contracts)](#32-all-38-sculpted-1k-pbr-glb-3d-assets)
   - [All 18 Seamless `1024×1024` PBR Terrain Maps & 6 Concept Plates](#33-all-18-seamless-10241024-pbr-terrain-maps--6-concept-plates)
   - [Regenerating Assets: Portable Blender `4.5.18 LTS` + Codex `gpt-6.3-astra` Recipes](#34-regenerating-assets-portable-blender-4518-lts--codex-gpt-63-astra-recipes)
   - [1v1 WebSocket Lockstep Wire Protocol (`server.js` ↔ Cloudflare `MatchRoom` DO)](#35-1v1-websocket-lockstep-wire-protocol-serverjs--cloudflare-matchroom-do)
4. [Our Trials & Tribulations (Every Engineering Battle Scar & How We Solved It)](#4-our-trials--tribulations-every-engineering-battle-scar--how-we-solved-it)
5. [Our Hopes & Dreams (The Future Roadmap for *Contact Front*)](#5-our-hopes--dreams-the-future-roadmap-for-contact-front)

---

## 1. Executive Summary & All Essential Links

### Canonical Project Identity

| Attribute | Value |
| :--- | :--- |
| **Franchise / Slug** | **`CONTACT FRONT`** (`contact-front`, brand monogram **`CF`**) |
| **Full Game Title** | **`CONTACT FRONT: THE LAST SPAN`** |
| **Subtitle** | *Modern Real-Time Tactical Wargame — Spiritual Successor to Close Combat: A Bridge Too Far* |
| **GitHub Repository** | **[https://github.com/tkh44/contact-front](https://github.com/tkh44/contact-front)** (`public`, default branch `main`) |
| **Local Workspace** | `/home/tkh/Work/iron-crossing` *(see folder-naming note below)* |
| **Codebase Footprint** | **31,908 lines of source/pipeline code** across 28 JS/TS/HTML/CSS/Python files + **38** `<10 MiB` `.glb` 3D models (`195.96 MiB`) + **18** `1024×1024` PBR terrain textures + **6** `1344×756` concept plates |
| **Milestone Commits** | [`6554fb2`](https://github.com/tkh44/contact-front/commit/6554fb2) *(Initial Studio & Unit/Vehicle GLBs)* → [`a00e913`](https://github.com/tkh44/contact-front/commit/a00e913e35d763a354e72b5557c5d897d4033d74) *(Full Playable Wargame, 38 `<10 MiB` PBR GLBs, 1K Terrain Maps & Cloudflare Edge Multiplayer)* → `HEAD` *(This Handoff Bible)* |

> **Why is the local directory still named `/home/tkh/Work/iron-crossing`?**
> During early pre-production, the project carried the working codename ***Iron Crossing***. Mid-flight—while **11 parallel swarm agents** (`@coordinator`, `@dashboard-ui`, `@vfx-polish`, `@blender-infra`, `@modeler-armor`, `@modeler-world`, `@game-sim`, `@game-render`, `@cf-deploy`, `@repo-ship`, and `@verifier`) were actively compiling Blender 4.5 scenes, running headless Node benchmarks, and wiring WebGL shaders against absolute `/home/tkh/Work/iron-crossing/...` paths—we officially rebranded the franchise to **`CONTACT FRONT: THE LAST SPAN`** (`tkh44/contact-front`). Keeping the local directory path steady while rebranding every user-facing title, worker name (`contact-front`), and GitHub remote ensured **zero broken paths or mid-turn race conditions** across in-flight agents. You can rename `/home/tkh/Work/iron-crossing` to `/home/tkh/Work/contact-front` at any idle moment (`mv /home/tkh/Work/iron-crossing /home/tkh/Work/contact-front`)—all runtime imports and git remotes are 100% relative!

---

### Master Directory of GitHub Links (`tkh44/contact-front`)

#### Documentation & Root Configuration
- **Repository Home:** [https://github.com/tkh44/contact-front](https://github.com/tkh44/contact-front)
- **README (Quickstart & Controls):** [README.md](https://github.com/tkh44/contact-front/blob/main/README.md)
- **Studio Handoff Bible (This Document):** [HANDOFF.md](https://github.com/tkh44/contact-front/blob/main/HANDOFF.md)
- **HTML App & Fullscreen Tactical HUD Shell:** [index.html](https://github.com/tkh44/contact-front/blob/main/index.html)
- **Local Zero-Dep HTTP + RFC 6455 WebSocket Lockstep Server:** [server.js](https://github.com/tkh44/contact-front/blob/main/server.js)
- **Package Manifest (`three@^0.187.0`):** [package.json](https://github.com/tkh44/contact-front/blob/main/package.json)

#### Playable Browser Wargame & Deterministic 30 Hz Core (`src/game/`)
- **Pure Zero-DOM 30 Hz State Machine, Morale, Armor, FNV-1a Hash & Replays (`3,331 LOC`):** [src/game/simCore.js](https://github.com/tkh44/contact-front/blob/main/src/game/simCore.js)
- **Map 01 (*Siversk Steel Bridge*) `960m × 640m` Elevation, River/Ford & Terrain Grid (`676 LOC`):** [src/game/mapData.js](https://github.com/tkh44/contact-front/blob/main/src/game/mapData.js)
- **Combined-Arms Tactical AI Commander (`394 LOC`):** [src/game/aiCommander.js](https://github.com/tkh44/contact-front/blob/main/src/game/aiCommander.js)
- **Headless 100-Battle CLI Benchmark & Determinism Verifier (`323 LOC`):** [src/game/runSimCli.js](https://github.com/tkh44/contact-front/blob/main/src/game/runSimCli.js)
- **Three.js WebGL2 PBR + HDR Bloom + CC2 Orthographic Battlefield Renderer (`5,772 LOC`):** [src/game/battleRenderer.js](https://github.com/tkh44/contact-front/blob/main/src/game/battleRenderer.js)
- **Procedural WebAudio Combat Soundscape Synthesizer (`609 LOC`):** [src/game/combatAudio.js](https://github.com/tkh44/contact-front/blob/main/src/game/combatAudio.js)
- **Requisition Shop, Setup Deployment, QWER HUD, Minimap, AAR & Lockstep Client (`1,986 LOC`):** [src/game/gameController.js](https://github.com/tkh44/contact-front/blob/main/src/game/gameController.js)

#### Interactive 6-Tab Design Phase Studio (`src/`)
- **Studio Controller & Live Game Mounter (`1,576 LOC`):** [src/app.js](https://github.com/tkh44/contact-front/blob/main/src/app.js)
- **Design Bible Data (Factions, Unit Rosters, Psychological Model, 3 Maps, Architecture) (`515 LOC`):** [src/data.js](https://github.com/tkh44/contact-front/blob/main/src/data.js)
- **Interactive 3D `.glb` Turntable, Volumetric FBM Explosion Shaders & Software3D Fallback (`3,487 LOC`):** [src/studio3d.js](https://github.com/tkh44/contact-front/blob/main/src/studio3d.js)
- **1K PBR Terrain & Movement Cost Lab (`720 LOC`):** [src/textures.js](https://github.com/tkh44/contact-front/blob/main/src/textures.js)
- **Interactive Map 01 Victory Location & Sightline Planner (`209 LOC`):** [src/mapPlanner.js](https://github.com/tkh44/contact-front/blob/main/src/mapPlanner.js)
- **Studio Monte-Carlo Balance Simulator (`209 LOC`):** [src/headlessSim.js](https://github.com/tkh44/contact-front/blob/main/src/headlessSim.js)
- **Tactical Dark-Theme Stylesheet (`1,013 LOC`):** [src/styles.css](https://github.com/tkh44/contact-front/blob/main/src/styles.css)

#### Procedural Blender 4.5 + Codex Astra 6.3 Asset Generators (`tools/`)
- **10 Posed 3-Man Infantry Fireteams (`1,033 LOC`):** [tools/gen_infantry.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_infantry.py)
- **Command/Drone Sections, Thermobaric Breachers & Fast-Instancing Single Soldiers (`756 LOC`):** [tools/gen_units_extra.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_units_extra.py)
- **O-72M / T-88B MBTs & BMP-9 Amphibious IFVs (`1,171 LOC`):** [tools/gen_armor.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_armor.py)
- **BTR-V4 8×8 Wheeled IFVs, Charred Truck Wreck & Stenciled 120mm Ammo Pit (`1,617 LOC`):** [tools/gen_vehicles_extra.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_vehicles_extra.py)
- **Khrushchyovka 4-State Cutaway/Rubbled Flats, Siversk Steel Bridge & Autumn Forest (`1,702 LOC`):** [tools/gen_world.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_world.py)
- **Concrete Grain Silo, Brick Townhouse, Ruined Rail Trestle & Tactical Cover Kit (`1,349 LOC`):** [tools/gen_landmarks.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_landmarks.py)
- **18 Seamless `1024×1024` Top-Down PBR Terrain Maps (`768 LOC`):** [tools/gen_terrain_pbr.py](https://github.com/tkh44/contact-front/blob/main/tools/gen_terrain_pbr.py)

#### Cloudflare Workers Edge + `MatchRoom` Durable Object (`worker/`, `scripts/`)
- **Typed `cf` v1.2+ Worker & Durable Object Config:** [cloudflare.config.ts](https://github.com/tkh44/contact-front/blob/main/cloudflare.config.ts)
- **Wrangler Static Assets & Build Hook Companion:** [wrangler.config.ts](https://github.com/tkh44/contact-front/blob/main/wrangler.config.ts)
- **Edge Worker + `MatchRoom` SQLite Durable Object (WebSocket Hibernation) (`794 LOC`):** [worker/index.ts](https://github.com/tkh44/contact-front/blob/main/worker/index.ts)
- **Static Distribution Bundler (`dist/`):** [scripts/build_dist.mjs](https://github.com/tkh44/contact-front/blob/main/scripts/build_dist.mjs)
- **glTF 2.0 Binary Embedded-Texture Optimizer (`436.5 MiB → 196.0 MiB`):** [scripts/optimize_glb_sizes.py](https://github.com/tkh44/contact-front/blob/main/scripts/optimize_glb_sizes.py)
- **3D Models Folder (`38 .glb` files):** [assets/models/](https://github.com/tkh44/contact-front/tree/main/assets/models)
- **1K PBR Terrain Maps Folder (`18 .jpg` files):** [assets/textures/terrain/](https://github.com/tkh44/contact-front/tree/main/assets/textures/terrain)
- **Concept Art Plates Folder (`6 .jpg` files):** [assets/previews/](https://github.com/tkh44/contact-front/tree/main/assets/previews)

---

### Instant Command Cheat Sheet (Local, Headless & Cloudflare Edge)

#### 1. Play Locally (`http://127.0.0.1:4173` + `ws://127.0.0.1:4173/ws`)
```bash
cd /home/tkh/Work/iron-crossing
npm install
node server.js
```
- **Live Browser App & Playable Game:** `http://127.0.0.1:4173` *(click **`▶ PLAY SIVERSK BRIDGE`** in the top bar or hero CTA)*
- **Local 1v1 Multiplayer Lockstep WebSocket Endpoint:** `ws://127.0.0.1:4173/ws` *(open two browser tabs, choose **1v1 Online Multiplayer**, create room `BRIDGE-1` in Tab A, join `BRIDGE-1` in Tab B!)*

#### 2. Run Headless CLI Simulation Benchmarks (Zero Browser / Zero GPU)
```bash
cd /home/tkh/Work/iron-crossing

# Full 30 Hz Wargame Engine: 100 AI-vs-AI Siversk Bridge battles (1.13M ticks in ~20s, ~55,000 ticks/sec)
# Verifies bit-identical FNV-1a seed determinism (seed 2026 -> 0x7DB65BE7), replay playback hash, & 0 NaNs
node src/game/runSimCli.js

# Studio Design Monte-Carlo Balance Runner (5,000 abstract battles in ~255ms -> 0xE0DA2BA1)
node --input-type=module -e "$(cat src/headlessSim.js); console.log(runHeadlessBatch(5000, 2026));"
```

#### 3. Push Live to Cloudflare Workers Edge (`contact-front.<subdomain>.workers.dev`)
The entire production static bundle (`dist/`, `591` files, `219.11 MiB`, every asset `< 9.80 MiB`) and compiled Worker + `MatchRoom` SQLite Durable Object bundle (`.cloudflare/output/v1/`, `3.70 KiB` gzipped) are **already prebuilt and dry-run verified on disk**:

```bash
cd /home/tkh/Work/iron-crossing

# Option A — Deploy permanently to your Cloudflare account (1-time browser OAuth login):
cf auth login && cf deploy --prebuilt

# Option B — Instant 60-minute claimable preview URL without signing in first
# (accepts Cloudflare's interactive ToS prompt in your terminal):
cf deploy --prebuilt --temporary-account

# Re-run full static build + GLB verification + deploy anytime after editing source files:
cf deploy
```
*(Tip: Inside Antigravity CLI, if you have the Cloudflare plugin enabled, you can also authenticate Cloudflare MCP tools via `/mcp` to inspect Workers, logs, and Durable Objects directly from your terminal session.)*

---

## 2. The Origin Story & Creative Vision

### From *Advanced Squad Leader* & Dr. Steven Silver to Modern Near-Peer RTT

Everything started by revisiting the remarkable history of **Atomic Games' *Close Combat* series (1996–2019)** and childhood memories of ***Close Combat II: A Bridge Too Far* (1997)**.

Originally conceived as a digital adaptation of Avalon Hill's legendary tabletop wargame *Advanced Squad Leader* before pivoting into an original World War II tactical series for Microsoft, *Close Combat* did something almost no RTS before or since dared to do: **it refused to treat soldiers like mindless health-bar robots**. Drawing on the combat-trauma and stress research of **Dr. Steven Silver**, every individual rifleman, machine-gunner, and tank crewman carried a psychological state, physical stamina, and strict ammunition count. Send an unsupported squad sprinting across an open cobblestone street into interlocking MG42 fire and they didn't simply lose 35 HP—they hit the dirt, cowered behind kerbstones, stopped answering your mouse clicks, panicked, or routed altogether.

*Close Combat II: A Bridge Too Far* perfected that drama around Operation Market Garden's river bridges at Arnhem, Nijmegen, and Son—where narrow steel spans turned frontal armor rushes into burning graveyards and every multi-story apartment overlooking a bridgehead became a life-or-death room-clearing puzzle.

### Reimagining 1997 in a Modern Near-Peer Autumn Theatre

**Contact Front: The Last Span** transports that exact platoon-scale psychological tension into a fictionalized, grounded **modern Eastern European near-peer conflict** across the autumn river valleys of the Siversk corridor:

- **Republic of Orelia (`OTF` — *Orelian Territorial & Mechanized Forces*)**
   Clad in olive-tan autumn woodland digital multicam wrapped with **high-visibility amber-yellow IFF sleeve & helmet bands**. Doctrinally built around agile small-unit initiative, **Home-Soil Grit** (`+12%` rout resistance inside friendly Victory Location cover), top-attack **Spear-2 ATGM** window/treeline ambushes, hovering **4-rotor tactical recon quad-drones** (`260m` extended spotting through light cover), and rapid **BTR-V4 *Korsar* 8×8** road flanks backed by **O-72M *Volk* ERA MBTs**.
- **Severian Federation (`SGA` — *Severian Guards Assault Group*)**
  Clad in deep pine-green EMR micro-pixel camouflage with **crimson-red armbands and crisp white painted hull invasion stripes**. Doctrinally built around **Shock Momentum** (`+15%` suppression output when infantry push within `45m` of friendly armor), heavy **T-88B *Molot* breakthrough MBTs** (`620mm` frontal ERA equivalent), amphibious tracked **BMP-9 *Viper* IFVs** capable of swimming/fording the ruined western rail trestle where wheeled BTRs and heavy tanks cannot cross, **Guards Thermobaric Breach Teams** that shatter multi-story building defenders, and **120mm heavy mortar salvos** capable of collapsing intact apartments into rubble.

### Pillar 1: "3D Rendered Down" + Custom GLSL Volumetric Combat VFX

We wanted to honor the unmistakable tabletop readability of *Close Combat*'s top-down painted maps **without** resorting to flat 2D sprites or blocky programmer voxel art:
- **Dual Camera Projections (`[V]` live in battle):**
  - **`AAA 3D PBR` Mode:** Steep `66°` diorama pitch with low-distortion `32°` telephoto FOV, `RoomEnvironment` PMREM Image-Based Lighting, ACES Filmic tone mapping, texel-snapped `4096/2048` `PCFShadowMap` directional sunlight, and `EffectComposer` + `HalfFloatType` `UnrealBloomPass` (HDR threshold `1.15–1.18` so armor and soldiers stay razor-sharp while white-hot `RGB > 3.0` explosion cores, flying incandescent sparks, muzzle flashes, and autocannon tracers genuinely glow).
  - **`CC2 Classic` Mode:** True zero-perspective `68°` `OrthographicCamera` rendered through a `0.62×` quantized pixel-crisp buffer (`image-rendering: pixelated`) with heightened shadow contrast—delivering instant 1997 *Close Combat* nostalgia powered by real-time 3D physics and dynamic blast lighting.
- **Tactical Interior Cutaways & Canopy Fade (`[C]` or automatic on garrison/entry):**
  4-story Khrushchyovka apartment blocks swap seamlessly from `apartment_intact.glb` to interior floor-plan cutaways (`apartment_cutaway2.glb` / `apartment_cutaway1.glb` exposing parquet/tiled rooms, stairwells, doors, and sandbagged window firing bays) when friendly troops enter, and collapse into `apartment_rubbled.glb` with lingering masonry dust under sustained 120mm/125mm HE fire. Dense birch and pine groves automatically fade their `Canopy_*` crown meshes to `0.28` opacity whenever squads move beneath the trees.
- **Volumetric 4-Octave FBM Shaders & Wall-Bounce Lighting:**
  Every 120mm mortar shell, 125mm tank round, and reactive ERA brick detonation spawns view-space ray-lit 4-octave FBM volumetric fireballs (zero hard polygon edges), dynamic orange `PointLight` pools that pulse vividly across neighboring concrete facades and riveted steel bridge girders, tall dark soot plumes with helically swirling orange base embers, 60+ gravity-arcing HDR sparks, persistent sculpted 3D blast craters, and concussive WebAudio valley echoes.

### Pillar 2: 30 Years of RTT Pacing & Control Lessons

1997 *Close Combat* was brilliant, **and** painfully slow—crawling infantry, right-click popup menus for every single order, finicky manual wall positioning, and 45-minute stalemates. We kept 100% of the tactical depth (pre-battle requisition budget, setup zones, morale, suppression, finite ammo, scavenging, directional armor) while modernizing every second of player interaction:
- **1,200-Point Requisition Force Builder & Hidden Setup Zones** with a 1-click *Balanced Spearhead* preset for instant deployment.
- **Fluid Box-Selection, `1–9` Control Groups, Double-Click Same-Type Selection & `Shift`-Queued Waypoints.**
- **Right-Click & Drag Tactical Cover & Armor-Arc Preview:** Press and drag right-click anywhere on the terrain to preview **glowing green/amber 3D ground cover snap dots** (`getCoverPreviewSpots`) for every living squad member *plus* a translucent **60° frontal armor / fire-arc cone** before releasing the mouse button.
- **One-Key `QWER`-Style Tactical Command Bar** (`[A]` Attack-Move, `[D]` Assault, `[F]` Hold-Fire Ambush, `[S]` Unit Smoke, `[W]` Off-Map Mortar Smoke, `[E]` Off-Map HE Mortar, `[R]` Reverse/Fallback keeping frontal tank armor toward the enemy) and punchy **15-minute high-tempo Victory Location skirmishes**.

### Pillar 3: 100% Pure Zero-DOM Deterministic 30 Hz State-Machine Core

At the heart of *Contact Front* sits a strict architectural separation:
```js
nextState = stepGameState(state, commands); // 30 Hz fixed timestep, ZERO DOM / WebGL / Audio imports
```
`src/game/simCore.js` never touches `window`, `document`, `THREE`, or `AudioContext`. Seeded deterministic PRNG and 32-bit FNV-1a state hashing (`computeStateHash`) mean:
1. **54,000–56,000+ simulation ticks/sec on a single Node.js CPU core** (`100` full Siversk Bridge AI-vs-AI battles—`1,129,640` ticks—finish in **`20.1 seconds`**).
2. **Bit-Identical Determinism Across Browser, Node CLI & WebSocket Peers** (`seed 2026` produces exact final hash **`0x7DB65BE7`** every single run and on replay playback).
3. **~15 KB Complete Match Replays & ~3 KB/s Lockstep Multiplayer**—clients never transmit unit positions over the network, only compact per-tick command batches (`TICK_CMDS`) plus periodic FNV-1a state checksums.

---

## 3. Complete Technical Architecture & File-by-File Map

```mermaid
flowchart TB
    subgraph Sim["100% Pure Headless Deterministic Core (Zero DOM / Zero GPU)"]
        MD["src/game/mapData.js<br/>960m×640m Elevation, River/Ford, 6 VLs, 14 Buildings"]
        SC["src/game/simCore.js<br/>30 Hz stepGameState(), Morale, ERA Armor, LOS, FNV-1a Hash, Replays"]
        AI["src/game/aiCommander.js<br/>Combined-Arms AI (Bridge Smoke, Ford Flanks, ATGM Garrisons)"]
        CLI["src/game/runSimCli.js<br/>100-Battle Node CLI Audit (56k ticks/s, 0x7DB65BE7)"]
        MD --> SC
        SC --> AI
        SC --> CLI
        AI --> CLI
    end

    subgraph View["Browser Presentation & AAA WebGL2 / WebAudio Engine"]
        GC["src/game/gameController.js<br/>1200-pt Requisition, Setup Phase, QWER HUD, Minimap, AAR"]
        BR["src/game/battleRenderer.js<br/>Three.js WebGL2 PBR + RoomEnvironment IBL + UnrealBloomPass + CC2 Ortho"]
        CA["src/game/combatAudio.js<br/>Procedural WebAudio Spatial Soundscape"]
        ST["src/app.js + src/studio3d.js + src/textures.js<br/>6-Tab Design Studio, 13-Diorama Turntable & 1K PBR Terrain Lab"]
        GC --> SC
        GC --> AI
        GC --> BR
        GC --> CA
    end

    subgraph Assets["Procedural Codex Astra 6.3 + Blender 4.5.18 LTS Pipeline"]
        PY["tools/gen_*.py (7 generators)"]
        GLB["assets/models/*.glb<br/>38 Sculpted 1K PBR Models (<10 MiB each)"]
        TER["assets/textures/terrain/*.jpg<br/>18 Seamless 1024×1024 Albedo/Normal/Roughness Maps"]
        PY --> GLB
        PY --> TER
        GLB --> BR
        GLB --> ST
        TER --> BR
        TER --> ST
    end

    subgraph Net["1v1 Lockstep Multiplayer Relay (Identical Wire Protocol)"]
        LOC["server.js<br/>Zero-Dep Node HTTP + RFC 6455 /ws Relay"]
        CF["worker/index.ts<br/>Cloudflare Workers Static Assets + MatchRoom SQLite Durable Object"]
        GC <-->|"TICK_CMDS + FNV Hash"| LOC
        GC <-->|"WebSocket Hibernation /ws"| CF
    end
```

### 3.1 Repository Tree & Line Counts

| File Path | LOC | Owner / Role in Architecture |
| :--- | ---: | :--- |
| [`index.html`](https://github.com/tkh44/contact-front/blob/main/index.html) | `757` | Single-row `.topbar`, Three.js importmap, `#panel-play` full-viewport tactical HUD shell, and 6 Design Studio tab containers |
| [`server.js`](https://github.com/tkh44/contact-front/blob/main/server.js) | `536` | Zero-dependency Node HTTP static server (`127.0.0.1:4173`) + built-in `crypto`/`http` RFC 6455 `/ws` lockstep multiplayer relay |
| [`src/app.js`](https://github.com/tkh44/contact-front/blob/main/src/app.js) | `1,576` | Top-level navigation, Overview GDD & Force Builder, live Morale widget, Lightbox, Monte-Carlo UI, and lazy `gameController.js` mounting |
| [`src/data.js`](https://github.com/tkh44/contact-front/blob/main/src/data.js) | `515` | Canonical GDD data: `GAME_CONCEPT`, `FACTIONS` (OTF & SGA), `SIMULATION_SYSTEMS`, `MAPS` (Maps 01–03), and `ARCHITECTURE_STACK` |
| [`src/studio3d.js`](https://github.com/tkh44/contact-front/blob/main/src/studio3d.js) | `3,487` | 13-diorama 3D `.glb` Studio turntable, `GLTFLoader` + `SkeletonUtils` cache, PBR plinth, FBM volumetric blasts, and `Software3DRenderer` |
| [`src/textures.js`](https://github.com/tkh44/contact-front/blob/main/src/textures.js) | `720` | `512×512` normal-relit 1K PBR Terrain & Movement Cost Lab (`1×1 Detail` & `3×3 Seamless Tile Check`) synced 1:1 with `mapData.js` |
| [`src/mapPlanner.js`](https://github.com/tkh44/contact-front/blob/main/src/mapPlanner.js) | `209` | Interactive Map 01 *Siversk Steel Bridge* blueprint with 6 Victory Location pins, elevation notes, and tactical sightline toggles |
| [`src/headlessSim.js`](https://github.com/tkh44/contact-front/blob/main/src/headlessSim.js) | `209` | Fast in-browser & CLI Monte-Carlo doctrine balance simulator (`1,000` / `5,000` runs, deterministic FNV-1a `0xE0DA2BA1`) |
| [`src/styles.css`](https://github.com/tkh44/contact-front/blob/main/src/styles.css) | `1,013` | Core military-industrial dark UI design tokens, responsive grids, faction color accents, and card components |
| [`src/game/mapData.js`](https://github.com/tkh44/contact-front/blob/main/src/game/mapData.js) | `676` | `960m × 640m` world coordinates, S-curve Siversk River, Central Steel Span (`Y=4.5m`), Western Trestle Ford (`Y=0.2m`), 6 VLs, 14 buildings, 12 forests, 33 cover/supply props |
| [`src/game/simCore.js`](https://github.com/tkh44/contact-front/blob/main/src/game/simCore.js) | `3,331` | Pure 30 Hz state machine: 16 unit definitions, water/bridge/ford pathing, individual soldiers, 6 morale states, directional armor + ERA, building garrison/rubbling, Fog-of-War, FNV-1a hash & 15 KB replays |
| [`src/game/aiCommander.js`](https://github.com/tkh44/contact-front/blob/main/src/game/aiCommander.js) | `394` | Deterministic AI opponent: drops bridge mortar smoke before assaults, garrisons Grain Silo/Flats with ATGMs, flanks via Western Ford with BMP-9s |
| [`src/game/runSimCli.js`](https://github.com/tkh44/contact-front/blob/main/src/game/runSimCli.js) | `323` | Headless 100-battle audit verifying throughput (`56k` ticks/s), seed/replay determinism (`0x7DB65BE7`), river/ford rules, and OTF/SGA win split |
| [`src/game/battleRenderer.js`](https://github.com/tkh44/contact-front/blob/main/src/game/battleRenderer.js) | `5,772` | Full battlefield WebGL2 PBR + `UnrealBloomPass` + `CC2` Ortho renderer: 8-sampler 1K PBR Gram-Schmidt normal-mapped terrain, FBM water, 38-model `.glb` pool, 3D craters/track ruts, cover dots & volumetric combat VFX |
| [`src/game/combatAudio.js`](https://github.com/tkh44/contact-front/blob/main/src/game/combatAudio.js) | `609` | Zero-asset WebAudio procedural synthesizer: sub-bass 120mm/125mm blasts + valley echo, 30mm/rifle snaps, ATGM whoosh, ERA clang & radio squelch |
| [`src/game/gameController.js`](https://github.com/tkh44/contact-front/blob/main/src/game/gameController.js) | `1,986` | Full playable game loop: 1,200-pt Requisition Shop, setup deployment, live HUD, 9-key QWER bar, Canvas2D minimap, AAR replay export & WS lockstep client |
| [`tools/gen_infantry.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_infantry.py) | `1,033` | Headless Blender 4.5 generator for 10 posed 3-man OTF/SGA infantry fireteam `.glb`s (`standing`, `crouched`, `prone`, `sprint`, `atgm`) |
| [`tools/gen_units_extra.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_units_extra.py) | `756` | Headless Blender 4.5 generator for `officer_drone_*`, `breach_*`, and 4 fast-instancing `single_*` `.glb`s |
| [`tools/gen_armor.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_armor.py) | `1,171` | Headless Blender 4.5 generator for `tank_{orelia,severia}.glb` (O-72M/T-88B) and `ifv_{orelia,severia}.glb` (BMP-9) |
| [`tools/gen_vehicles_extra.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_vehicles_extra.py) | `1,617` | Headless Blender 4.5 generator for `btr_{orelia,severia}.glb` (BTR-V4 8×8), `wreck_truck.glb`, and `crates_ammo.glb` |
| [`tools/gen_world.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_world.py) | `1,702` | Headless Blender 4.5 generator for 4 Khrushchyovka `apartment_*.glb` states, `bridge.glb`, and `forest.glb` |
| [`tools/gen_landmarks.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_landmarks.py) | `1,349` | Headless Blender 4.5 generator for `grain_silo.glb`, `rural_house.glb`, `ruined_trestle.glb`, and 3 `cover_*.glb` props |
| [`tools/gen_terrain_pbr.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_terrain_pbr.py) | `768` | Headless Blender 4.5 baker for 18 seamless `1024×1024` top-down PBR terrain textures (`max seam ratio 1.199 < 1.25`) |
| [`scripts/optimize_glb_sizes.py`](https://github.com/tkh44/contact-front/blob/main/scripts/optimize_glb_sizes.py) | `359` | Custom glTF 2.0 binary (`JSON` + `BIN`) texture re-encoder shrinking oversized `.glb`s below `10.0 MiB` with 4-byte chunk alignment |
| [`scripts/build_dist.mjs`](https://github.com/tkh44/contact-front/blob/main/scripts/build_dist.mjs) | `186` | Assembles self-contained `dist/` (`vendor/three/`, `src/`, `assets/`), rewrites importmap, and enforces Cloudflare's `<25 MiB` static limit |
| [`worker/index.ts`](https://github.com/tkh44/contact-front/blob/main/worker/index.ts) | `794` | Cloudflare Edge Worker (`env.ASSETS`) + `MatchRoom` SQLite Durable Object (`WebSocket Hibernation`) for global 1v1 rooms |
| [`cloudflare.config.ts`](https://github.com/tkh44/contact-front/blob/main/cloudflare.config.ts) | `43` | Typed `cf` CLI v1.2+ configuration (`contact-front`, observability traces, SPA assets, `/ws` worker-first routing, `MatchRoom` SQLite DO) |
| [`wrangler.config.ts`](https://github.com/tkh44/contact-front/blob/main/wrangler.config.ts) | `17` | Companion Wrangler build config (`assetsDirectory: './dist'`, `build.command: 'node ./scripts/build_dist.mjs'`) |
| **Total Source & Pipeline** | **`31,908`** | **28 tracked code/config files** (+ `README.md`, `HANDOFF.md`, `.gitignore`, `package.json`, `package-lock.json`, and 62 binary art assets) |

---

### 3.2 All 38 Sculpted 1K PBR `.glb` 3D Assets

Every single `.glb` in [`assets/models/`](https://github.com/tkh44/contact-front/tree/main/assets/models) is exported with `export_yup=True`, grounded cleanly at `Y_min = 0.000`, oriented `+Z` forward, packed with embedded procedural PBR maps (`BaseColor`, tangent-space `Normal`, `ORM` / `MetallicRoughness`), and optimized below **`10.00 MiB`** (`195.96 MiB` across all 38 models):

| # | Asset File (`assets/models/`) | Tris | Final Size | Generator | Scene / Runtime Hook Nodes & Tactical Details |
| :-: | :--- | ---: | ---: | :--- | :--- |
| 1 | `infantry_standing_orelia.glb` | `17,034` | `7.07 MiB` | `gen_infantry.py` | `tactical-ring`; 3-man OTF fireteam (`1.78m`), FAST helmets, NVG mounts, MOLLE carriers, amber IFF bands |
| 2 | `infantry_standing_severia.glb` | `16,980` | `7.07 MiB` | `gen_infantry.py` | `tactical-ring`; 3-man SGA fireteam (`1.78m`), 6B47 helmets, balaclavas, EMR pixel camo, crimson IFF bands |
| 3 | `infantry_crouched_orelia.glb` | `16,998` | `7.07 MiB` | `gen_infantry.py` | `tactical-ring`; low-silhouette kneeling firing stance (`Y 0..1.25m`) |
| 4 | `infantry_crouched_severia.glb` | `16,944` | `7.07 MiB` | `gen_infantry.py` | `tactical-ring`; low-silhouette kneeling firing stance (`Y 0..1.25m`) |
| 5 | `infantry_prone_orelia.glb` | `17,338` | `4.27 MiB` | `gen_infantry.py` | `tactical-ring`; pinned/ambush prone team (`Y 0..0.56m`) behind sculpted woven burlap sandbag parapet |
| 6 | `infantry_prone_severia.glb` | `17,284` | `4.27 MiB` | `gen_infantry.py` | `tactical-ring`; pinned/ambush prone team (`Y 0..0.57m`) behind sculpted sandbag parapet |
| 7 | `infantry_sprint_orelia.glb` | `17,034` | `7.07 MiB` | `gen_infantry.py` | `tactical-ring`; bounding assault stride (`Y 0..1.71m`) |
| 8 | `infantry_sprint_severia.glb` | `16,980` | `7.07 MiB` | `gen_infantry.py` | `tactical-ring`; bounding assault stride (`Y 0..1.71m`) |
| 9 | `infantry_atgm_orelia.glb` | `17,244` | `7.05 MiB` | `gen_infantry.py` | `tactical-ring`; Spear-2 tripod top-attack ATGM tube + CLU optic + spotter + spare missile canister |
| 10 | `infantry_atgm_severia.glb` | `17,138` | `7.04 MiB` | `gen_infantry.py` | `tactical-ring`; Rubezh-M laser-guided tandem ATGM tripod launcher + spotter + spare canister |
| 11 | `officer_drone_orelia.glb` | `15,666` | `1.28 MiB` | `gen_units_extra.py` | **`Drone_Body`** (pivot `[0, 2.40, 0.15]` for rotor hover/spin), `Officer`, `Operator`, `tactical-ring` |
| 12 | `officer_drone_severia.glb` | `15,570` | `1.28 MiB` | `gen_units_extra.py` | **`Drone_Body`** (pivot `[0, 2.40, 0.15]` for rotor hover/spin), `Officer`, `Operator`, `tactical-ring` |
| 13 | `breach_orelia.glb` | `17,354` | `1.32 MiB` | `gen_units_extra.py` | `Breacher`, `Assault L`, `Assault R`, `tactical-ring`; heavy groin/vest armor + thermobaric rocket tube |
| 14 | `breach_severia.glb` | `17,186` | `1.32 MiB` | `gen_units_extra.py` | `Breacher`, `Assault L`, `Assault R`, `tactical-ring`; Guards CQB assault armor + thermobaric launcher |
| 15 | `single_soldier_orelia.glb` | `3,760` | `0.57 MiB` | `gen_units_extra.py` | `Rifleman`; centered `(0,0,0)` 1-man mesh for 60 FPS per-soldier cover positioning & casualty drops |
| 16 | `single_soldier_severia.glb` | `3,766` | `0.58 MiB` | `gen_units_extra.py` | `Rifleman`; centered `(0,0,0)` 1-man SGA soldier mesh for fast battlefield instancing |
| 17 | `single_prone_orelia.glb` | `3,736` | `0.57 MiB` | `gen_units_extra.py` | `Rifleman`; centered `(0,0,0)` 1-man prone OTF soldier for pinned/suppressed squad members |
| 18 | `single_prone_severia.glb` | `3,742` | `0.58 MiB` | `gen_units_extra.py` | `Rifleman`; centered `(0,0,0)` 1-man prone SGA soldier for pinned/suppressed squad members |
| 19 | `tank_orelia.glb` | `34,896` | `6.78 MiB` | `gen_armor.py` | **`Turret`** (pivot `[0, 1.42, 0.15]`): O-72M *Volk* MBT, 125mm smoothbore, wedge ERA, articulated tracks, amber chevrons |
| 20 | `tank_severia.glb` | `34,896` | `6.79 MiB` | `gen_armor.py` | **`Turret`** (pivot `[0, 1.42, 0.15]`): T-88B *Molot* MBT, 125mm cannon, Kontakt/Relikt ERA, crimson/white stripes |
| 21 | `ifv_orelia.glb` | `34,360` | `6.73 MiB` | `gen_armor.py` | **`Turret`** (pivot `[0, 1.46, 0.05]`): tracked IFV, 30mm ribbed autocannon + roof ATGM rail + twin rear troop doors |
| 22 | `ifv_severia.glb` | `34,360` | `6.74 MiB` | `gen_armor.py` | **`Turret`** (pivot `[0, 1.46, 0.05]`): amphibious BMP-9 *Viper* IFV (crosses Western Trestle Ford) |
| 23 | `btr_orelia.glb` | `29,734` | `6.43 MiB` | `gen_vehicles_extra.py` | **`Turret`** (pivot `[0, 1.92, 0.25]`): BTR-V4 *Korsar* 8×8 wheeled IFV, chevron tires, CTIS hubs, RWS 30mm + twin ATGMs |
| 24 | `btr_severia.glb` | `29,734` | `6.44 MiB` | `gen_vehicles_extra.py` | **`Turret`** (pivot `[0, 1.92, 0.25]`): SGA 8×8 wheeled IFV variant with EMR camo & crimson/white markings |
| 25 | `apartment_intact.glb` | `33,334` | `9.67 MiB` | `gen_world.py` | `12m × 8.2m × 10.7m` 3/4-story Khrushchyovka precast panel flat with tarred roof, balconies & stairwell |
| 26 | `apartment_cutaway2.glb` | `30,960` | `8.46 MiB` | `gen_world.py` | Section cut at `Y=4.65m` revealing 2nd-story parquet/tile rooms, open doors, bookshelves & sandbagged firing windows |
| 27 | `apartment_cutaway1.glb` | `21,132` | `9.36 MiB` | `gen_world.py` | Ground-floor section cut at `Y=2.25m` for close-quarters room-clearing inspection |
| 28 | `apartment_rubbled.glb` | `39,810` | `7.04 MiB` | `gen_world.py` | Sheared hanging floor slabs, twisted steel rebar, blast soot & multi-layer concrete/brick rubble cascade |
| 29 | `bridge.glb` | `40,770` | `9.80 MiB` | `gen_world.py` | **`bridge-deck`** (`Y_top = 2.00m` local / `4.5m` world): riveted Pratt steel truss span, Jersey chicane, crater & river water |
| 30 | `forest.glb` | `43,918` | `8.64 MiB` | `gen_world.py` | **`Canopy_Birch_01..05`** & **`Canopy_Pine_01..04`** (9 alpha-fading crown meshes) + clearing & recon sandbag scrape |
| 31 | `grain_silo.glb` | `19,860` | `4.25 MiB` | `gen_landmarks.py` | `13.78m` tall 4-cylinder slipform concrete silo tower, caged ladder, conveyor gallery, brick mill & dock shed (VL4) |
| 32 | `rural_house.glb` | `21,184` | `5.08 MiB` | `gen_landmarks.py` | Brick-quoin & weathered plaster Eastern European townhouse, carved porch, standing-seam roof & birch firewood stack |
| 33 | `ruined_trestle.glb` | `23,612` | `5.21 MiB` | `gen_landmarks.py` | Blast-shattered masonry river piers, cantilevered bent rails & collapsed steel truss pitching into gravel ford (VL6) |
| 34 | `wreck_truck.glb` | `21,443` | `6.21 MiB` | `gen_vehicles_extra.py` | Burned-out military flatbed truck: ajar hood exposing charred diesel block, shredded tires & splintered cargo |
| 35 | `crates_ammo.glb` | `17,480` | `5.30 MiB` | `gen_vehicles_extra.py` | Sandbagged supply pit (`AMMO_SCAVENGED` trigger): stenciled `"120 HE // 06"` crates, brass 120mm shells & camo netting |
| 36 | `cover_sandbags.glb` | `9,960` | `1.84 MiB` | `gen_landmarks.py` | Curved double-stacked woven burlap sandbag parapet with central firing embrasure & timber stakes |
| 37 | `cover_jersey.glb` | `7,276` | `1.47 MiB` | `gen_landmarks.py` | F-shape precast concrete highway barrier with yellow/black hazard chevrons & 3D spalled rebar craters |
| 38 | `cover_hedgehog.glb` | `6,962` | `1.18 MiB` | `gen_landmarks.py` | Riveted crossed L-angle steel Czech anti-tank hedgehog wrapped in 3D rusted barbed wire |

---

### 3.3 All 18 Seamless `1024×1024` PBR Terrain Maps & 6 Concept Plates

#### Seamless Top-Down 1K PBR Terrain Set (`assets/textures/terrain/`, baked via `tools/gen_terrain_pbr.py`)
Every material ships 3 matched `1024×1024` 4:4:4 RGB JPEGs (`_albedo.jpg`, `_normal.jpg`, `_roughness.jpg`, all `< 430 KiB`, verified max boundary seam ratio `1.199 < 1.25` across both X and Y wrap edges):

| Biome ID | Files (`assets/textures/terrain/`) | Sizes (`A / N / R`) | Visual & Gameplay Role (`mapData.js` ↔ `battleRenderer.js`) |
| :--- | :--- | :---: | :--- |
| **`asphalt`** | `asphalt_{albedo,normal,roughness}.jpg` | `413 / 395 / 398 KiB` | Wet cracked highway asphalt, tar seams, mirror rainwater puddles (`roughness ~0.16`), yellow centerline; **`1.35×` wheeled BTR speed** |
| **`mudroad`** | `mudroad_{albedo,normal,roughness}.jpg` | `388 / 423 / 350 KiB` | Deep MBT/BMP dual cleat ruts in dark rasputitsa mud with turbid water puddles; stamped dynamically behind off-road armor |
| **`cobblestone`** | `cobblestone_{albedo,normal,roughness}.jpg` | `414 / 423 / 427 KiB` | Periodic hand-laid granite town square pavers, recessed wet mortar joints & scattered golden birch leaves |
| **`forest`** | `forest_{albedo,normal,roughness}.jpg` | `412 / 416 / 412 KiB` | Mossy humus, silver-birch twigs, pine needles & autumn leaf carpet; high concealment + soft cover, impassable to wheeled BTRs |
| **`rubble`** | `rubble_{albedo,normal,roughness}.jpg` | `405 / 423 / 376 KiB` | Scorched artillery blast craters, fractured concrete slabs, broken red brick & rusted rebar; stamped on 3D craters & rubbled flats |
| **`river`** | `river_{albedo,normal,roughness}.jpg` | `229 / 327 / 148 KiB` | Wind-rippled Siversk slate-teal water, shoreline whitewater foam & concrete embankment; blended into animated GLSL water shader |

#### High-Resolution Concept & Reference Plates (`assets/previews/`, `1344×756` each)
1. [`hero-diorama.jpg`](https://github.com/tkh44/contact-front/blob/main/assets/previews/hero-diorama.jpg) (`1,093.9 KiB`) — Siversk Steel Bridge firefight diorama key art
2. [`infantry-turnaround.jpg`](https://github.com/tkh44/contact-front/blob/main/assets/previews/infantry-turnaround.jpg) (`586.9 KiB`) — OTF vs. SGA squad silhouettes, poses & high-visibility IFF tape
3. [`vehicles-orthographic.jpg`](https://github.com/tkh44/contact-front/blob/main/assets/previews/vehicles-orthographic.jpg) (`550.8 KiB`) — Orthographic armor plates (O-72M, T-88B, BMP-9, BTR-V4)
4. [`buildings-sheet.jpg`](https://github.com/tkh44/contact-front/blob/main/assets/previews/buildings-sheet.jpg) (`612.6 KiB`) — Multi-story roof cutaway & progressive HE rubbling architecture study
5. [`terrain-textures.jpg`](https://github.com/tkh44/contact-front/blob/main/assets/previews/terrain-textures.jpg) (`1,088.1 KiB`) — Eastern European autumn road, mud, forest & crater material atlas
6. [`map01-tactical-overview.jpg`](https://github.com/tkh44/contact-front/blob/main/assets/previews/map01-tactical-overview.jpg) (`1,048.8 KiB`) — Top-down tactical layout of *Map 01: Siversk Steel Bridge*

---

### 3.4 Regenerating Assets: Portable Blender `4.5.18 LTS` + Codex `gpt-6.3-astra` Recipes

Because `tools/blender/` is git-ignored so the repository stays lean, here is the exact zero-sudo setup and regeneration workflow on Linux x64:

```bash
cd /home/tkh/Work/iron-crossing

# 1. If tools/blender/blender is not already present on a fresh clone, unpack Blender 4.5.18 LTS standalone
#    and ensure Pillow + numpy exist in Blender's bundled Python 3.11:
/home/tkh/Work/iron-crossing/tools/blender/blender --background --python-expr \
  "import bpy, numpy, PIL; print('BLENDER_OK', bpy.app.version_string, numpy.__version__, PIL.__version__)"

# 2. Regenerate any of the 6 .glb asset packs + 1K PBR terrain set headlessly:
./tools/blender/blender --background --python ./tools/gen_infantry.py
./tools/blender/blender --background --python ./tools/gen_units_extra.py
./tools/blender/blender --background --python ./tools/gen_armor.py
./tools/blender/blender --background --python ./tools/gen_vehicles_extra.py
./tools/blender/blender --background --python ./tools/gen_world.py
./tools/blender/blender --background --python ./tools/gen_landmarks.py
./tools/blender/blender --background --python ./tools/gen_terrain_pbr.py

# 3. Re-optimize all embedded GLB textures below 10.0 MiB (<25 MiB Cloudflare & <50 MB GitHub thresholds):
./tools/blender/4.5/python/bin/python3.11 ./scripts/optimize_glb_sizes.py assets/models --threshold-mib 9.5 --max-mib 10.0

# 4. Exact non-interactive Codex Astra 6.3 High invocation used to author & iterate new Blender generators:
/home/tkh/.local/state/omarchy/agent-accounts/bin/codex exec \
  -m gpt-6.3-astra \
  -c model_reasoning_effort=high \
  -c approval_policy=never \
  -s workspace-write \
  --skip-git-repo-check \
  --ephemeral \
  -C /home/tkh/Work/iron-crossing \
  "<prompt describing exact glTF Y-up bounds, node hierarchy, and 1K PBR material maps>"
```

---

### 3.5 1v1 WebSocket Lockstep Wire Protocol (`server.js` ↔ Cloudflare `MatchRoom` DO)

Both the local zero-dependency RFC 6455 relay ([`server.js`](https://github.com/tkh44/contact-front/blob/main/server.js)) and the global Cloudflare Edge implementation ([`worker/index.ts`](https://github.com/tkh44/contact-front/blob/main/worker/index.ts), routing `/ws` via `env.MATCH_ROOM.getByName(roomCode)` to an isolated SQLite-backed `MatchRoom` Durable Object using **WebSocket Hibernation**) speak the **exact same JSON wire protocol**:

| Direction | `type` | Payload Fields | Purpose |
| :---: | :--- | :--- | :--- |
| Client → Server | `CREATE_ROOM` | `{ roomCode?, faction?: 'orelia'\|'severia', seed? }` | Creates room (e.g. `BRIDGE-1`), persists seed in SQLite, assigns host faction |
| Client → Server | `JOIN_ROOM` | `{ roomCode }` | Joins existing room, assigns opposite faction, wakes hibernating peer with `PEER_JOINED` |
| Client → Server | `LIST_ROOMS` | `{}` | Lists open lobby rooms waiting for an opponent |
| Client → Server | `SET_LOADOUT` | `{ loadout: string[], ready?: boolean }` | Syncs player's 1,200-pt requisition force array (`UNIT_CATALOG` IDs) |
| Client → Server | `START_MATCH` | `{ seed?, loadouts? }` | Broadcasts `MATCH_START` with canonical deterministic PRNG `seed` & both loadouts |
| Client ↔ Server | `TICK_CMDS` | `{ tick, faction, cmds: SimCommand[], hash?: '0x...' }` | Relays deterministic 30 Hz command batch + optional FNV-1a state checksum (`computeStateHash`) |
| Client → Server | `LEAVE_ROOM` / `PING` | `{}` | Clean teardown (`PEER_LEFT`) or keepalive (`PONG`) |

---

## 4. Our Trials & Tribulations (Every Engineering Battle Scar & How We Solved It)

Shipping a playable 3D browser wargame, 38 sculpted PBR assets, a deterministic engine, and edge multiplayer in a single continuous push wasn't a smooth straight line—it was forged through seven very real engineering crises. Every future contributor should know why the defensive code in this repo exists:

### 1. The Blank 3D Viewport & Dual-GPU AMD Wayland Trap
- **What went wrong:** Early in verification, headless Chrome + SwiftShader reported green across the board, yet opening `3D Models & VFX` in a real desktop browser on **dual-GPU AMD Linux/Wayland (`Radeon RX 9070 XT` discrete + `Radeon 610M` iGPU)** showed an empty dark box—zero models, zero error toast, while sidebar buttons happily clicked away!
- **Root cause:** Calling `new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })` threw `Error creating WebGL context` on dual-GPU Wayland drivers, and `ensureStudio3D()` swallowed initialization timing before layout settled. Worse, a global CSS reset rule `canvas { block-size: auto; }` collided with Three.js's `renderer.setSize(w, h, false)`, allowing the canvas height inside an `aspect-ratio: 16 / 10` flex container to collapse.
- **How we solved it:**
  1. Built a **4-stage progressive WebGL context acquisition waterfall** (`_createRenderer` in both `src/studio3d.js` and `src/game/battleRenderer.js`): tries `high-performance` → drops `powerPreference` (`antialias: true`) for dual-GPU Linux/Wayland → falls back to `antialias: false, failIfMajorPerformanceCaveat: false` → manual `canvas.getContext('webgl2' || 'webgl')`.
  2. Built a complete **interactive Canvas 2D Software 3D Projection Renderer (`Software3DRenderer` / `SoftwareBattleRenderer`)** with smart triangle stride for high-poly GLBs, dynamic orange blast/muzzle wall shading, OrbitControls, and explosion VFX—guaranteeing models **always** render even on a machine with WebGL completely disabled!
  3. Pinned `.viewport-frame canvas` with `position: absolute; inset: 0; inline-size: 100% !important; block-size: 100% !important;`, added `webglcontextlost` recovery + a visible `#btn-retry-studio` diagnostic banner, and guarded GLSL `pow(max(0.0001, ...))` / `atan` against strict desktop Mesa driver NaNs.

### 2. *"We're Not Doing Voxel Art Homie, We're a Triple-AAA Studio"*
- **What went wrong:** Our Phase-0 prototype built soldiers, tanks, and buildings out of procedural Three.js `BoxGeometry` and `CylinderGeometry` primitives. You took one look and called it straight: *"everything looks great except your 3d models... We're not doing voxel art homie we're a triple AAA studio... i want more realistic looking models and effects."*
- **How we solved it:** Passwordless `sudo pacman` wasn't available to install system Blender, so `@blender-infra` pulled the official standalone Linux x64 **Blender `4.5.18 LTS`** release directly into `tools/blender/`, bootstrapped `Pillow 13.0.0` + `numpy 1.26.4` inside Blender's bundled Python 3.11, and probed the local Codex CLI to unlock **`gpt-6.3-astra` at `model_reasoning_effort=high`**. Three parallel modeling specialists (`@blender-infra`, `@modeler-armor`, `@modeler-world`) then drove Codex Astra 6.3 + headless Blender Cycles studio preview renders to sculpt **38 genuine high-craft `.glb` models** (`15k–43.9k` triangles, contoured FAST/6B47 helmets, MOLLE pouches, Kontakt-5 ERA wedges, articulated caterpillar track shoes, 8×8 chevron tires, interior apartment furniture, riveted Pratt bridge trusses, and 1K procedural PBR normal/roughness maps), paired with `RoomEnvironment` IBL, `UnrealBloomPass`, and 4-octave FBM volumetric fireballs.

### 3. The CSS `filter` Stacking-Context Ambush
- **What went wrong:** On our very first visual Chrome pass of the `Overview & GDD` tab, the hero background image looked gorgeous—and the entire hero title, tagline, and primary CTA buttons had vanished into thin air!
- **Root cause:** `.hero-bg` had a CSS `filter` applied in `styles.css`. In CSS painting order, any element with `filter !== none` creates a new stacking context that paints *on top of* sibling `position: static` elements (`.hero-scrim` and `.hero-content`) that appear later in the DOM!
- **How we solved it:** Caught immediately by `@verifier`'s headless Chrome screenshot audit (`#7`); elevated `.hero-scrim` (`position: relative; z-index: 1`) and `.hero-content` (`position: relative; z-index: 2`) while fixing left-edge badge clipping on Map 01's `VL6` pin (`x: 13%`).

### 4. The `436.5 MiB` GLB Bloat vs. Cloudflare's `25 MiB` & GitHub's `50 MB` Limits
- **What went wrong:** Blender's glTF exporter packed 21 to 30 uncompressed `1024×1024` procedural PNG textures inside each multi-material environment model—inflating `forest.glb` to **`51.65 MiB`**, `apartment_rubbled.glb` to **`42.79 MiB`**, and `bridge.glb` to **`39.33 MiB`** (`436.47 MiB` across `assets/models/`). Cloudflare Workers Static Assets hard-rejects any file over **`25 MiB`**, and GitHub warns at **`50 MB`** / blocks at **`100 MB`**.
- **How we solved it:**
  1. `@repo-ship` shipped a clean Stage-1 commit (`6554fb2`) immediately with all `<25 MB` unit/vehicle GLBs so `https://github.com/tkh44/contact-front` went live right away without holding up the team.
  2. `@cf-deploy` engineered [`scripts/optimize_glb_sizes.py`](https://github.com/tkh44/contact-front/blob/main/scripts/optimize_glb_sizes.py) running on Blender's Python 3.11 + Pillow—parsing raw glTF 2.0 `JSON` and `BIN\x00` binary chunks, re-encoding opaque `BaseColor`/`ORM` PNGs to 4:4:4 `q=88` JPEGs (and `Normal` maps to crisp PNG or 4:4:4 `q=92` JPEG when needed, with quantized PNG preservation for any alpha channel), recomputing `bufferViews` with strict 4-byte `0x20`/`0x00` glTF spec padding, and verifying every byte offset. In **6.1 seconds**, total model weight dropped by **55% (`436.47 MiB → 195.96 MiB`)**, with the largest file (`bridge.glb`) sitting comfortably at **`9.80 MiB`**!

### 5. From 1990s Canvas Doodles to a Seamless 1K PBR Landscape
- **What went wrong:** Once all 38 `.glb` models looked studio-grade, the `Roads & Forests` Terrain Lab (`src/textures.js`) stood out like a sore thumb—it was still drawing Phase-0 `256×256` `ctx.fillRect` rectangles and flat circles!
- **How we solved it:** `@modeler-world` built [`tools/gen_terrain_pbr.py`](https://github.com/tkh44/contact-front/blob/main/tools/gen_terrain_pbr.py) to bake **18 genuinely tileable `1024×1024` PBR maps** (verifying wrap-around edge seam ratios `< 1.25`), upgraded `src/textures.js` to `512×512` per-pixel normal-mapped directional sun + wet-puddle Blinn-Phong specular relighting, and `@game-render` wired all 18 maps into `battleRenderer.js` via dual-scale anti-tiling UVs, an orthonormal Gram-Schmidt view-space tangent frame on slopes, rainwater puddle roughness (`~0.16` inside tank ruts), 3D blast crater bowls, and persistent off-road vehicle track ruts. Along the way, `@game-render` also seeded 256×256 procedural CanvasTextures on frame 0 so WebGL2's immutable `texStorage2D` upgraded cleanly to 1K mipmaps with **zero `texSubImage2D` errors**, and migrated Three.js r187's deprecated `PCFSoftShadowMap` to `PCFShadowMap` for a **0-warning console**.

### 6. `1440×900` HUD Collisions & Cloudflare's Unauthenticated Proof-of-Work Gate
- **What went wrong:** Adding the 7th flagship `▶ PLAY SIVERSK BRIDGE` button caused `.topbar` to wrap onto two rows (`112px` tall) at `1440×900`, sliding straight over `.game-hud-top` (hiding the score tug-of-war, 15:00 clock, and `AAA 3D PBR` camera button!) while the 9th QWER button (`[V] CC2 Cam`) wrapped onto an orphan second line. Meanwhile, attempting an unauthenticated `cf deploy --temporary-account` hit an interactive Cloudflare ToS `"yes"` prompt *plus* Cloudflare's `/provisioning/previews/challenge` anti-bot proof-of-work gate.
- **How we solved it:** `@dashboard-ui` tightened desktop topbar typography into a single `73px` row, bound a live `ResizeObserver` publishing `--topbar-h` so `body.is-play-mode` locks `.game-shell` to `calc(100dvh - var(--topbar-h))` cleanly below the header (`hudTopY: 82px`, zero overlap), and locked all 9 QWER buttons onto one crisp horizontal row. And rather than attempting any unsanctioned workaround around Cloudflare's challenge gate, `@cf-deploy` respected platform boundaries 100%—prebuilding and dry-run verifying `.cloudflare/output/v1/` (`0` errors) so you can push live in one sanctioned terminal command (`cf auth login && cf deploy --prebuilt`).

### 7. Coordinating an 11-Worker Multi-Agent Swarm Without a Single Merge Conflict
- Running 11 specialized agents simultaneously against one shared working tree (`/home/tkh/Work/iron-crossing`) is a recipe for overwritten files unless boundaries are ironclad. By assigning strict per-file ownership, freezing exact ES module contracts (`mapData.js` ↔ `simCore.js` ↔ `battleRenderer.js` ↔ `gameController.js`) on the board before authors wrote a line of code, and routing peer-to-peer handoffs directly through `@verifier`'s real-click headless Chrome + WebGL inspection loop, **all 31,908 lines of code and 62 binary assets integrated with zero git conflicts and zero runtime errors.**

---

## 5. Our Hopes & Dreams (The Future Roadmap for *Contact Front*)

*Contact Front: The Last Span* is already a genuinely playable, deterministic, visually striking modern tactical wargame—and it is also the foundation for something much bigger. Here is where we dream of taking it next:

### 1. Immediate Global Edge Launch & Matchmaking Lobby
- Run `cd /home/tkh/Work/iron-crossing && cf auth login && cf deploy --prebuilt` to light up **`https://contact-front.<subdomain>.workers.dev`** globally.
- Add a global **1-Click Quickmatch Queue** Durable Object alongside custom room codes (`BRIDGE-1`), shareable invite URLs (`?room=BRIDGE-1` auto-joining a friend's lobby in 3 seconds), and **Live Spectator & Broadcast Mode** streaming deterministic `TICK_CMDS` to unlimited observers at near-zero bandwidth.

### 2. Finishing "The Real Three" Multiplayer Battlefields
Our design bible (`src/data.js`) already locks the tactical blueprints for Maps 02 and 03 to complete a true three-map competitive rotation:
- **Map 02 — *Zavod-14 Industrial Rail Yard* (`840m × 640m`, Cold Drizzle):** Four parallel freight tracks packed with boxcars creating razor-thin `40m` ambush alleys where unscreened MBTs die to point-blank side-armor RPGs, paired with cavernous steelworks turbine halls and overhead gantry catwalks for thermobaric breach teams.
- **Map 03 — *Berezina Orchard & Crossroads* (`1100m × 720m`, Golden Late Autumn):** Eastern European sunken hedgerows, a hilltop stone chapel, apple orchards, `450m+` hull-down tank duels, and deep rasputitsa mud fields that slash wheeled BTR speed by `60%`—making paved crossroads control life-or-death.
- **2v2 Combined-Arms Team Battles (`2,400 pts` per side):** One commander spearheading armor & off-map artillery while their partner micro-manages urban infantry infiltration and ATGM ambushes.

### 3. Persistent Operational Campaign: *"The Siversk Corridor"*
- The soul of *Close Combat II: A Bridge Too Far* was its **Grand Campaign**: fighting across a linked chain of bridges over multiple days where history remembered everything.
- We want **named persistent soldiers and vehicle crews** across a 7-operation strategic river map: riflemen who survive Siversk Bridge carry their veteran morale boost, medals, shrapnel wounds, combat trauma, and scavenged enemy ATGM tubes into Zavod-14; burned-out tank hulls and cratered apartments persist between counter-attacks; and engineers can blow—or pontoon-bridge—river spans at the operational layer.

### 4. The 1,000,000-Battle Headless AI & Auto-Balance Lab
- Because `simCore.js` already runs at **56,000 ticks/sec** with zero DOM/GPU dependencies (currently balancing **OTF `41.0%` vs. SGA `59.0%`** across 100 default-preset AI battles), we can fan out headless worker clusters (or compile `simCore` to Rust/WASM for `10×` higher throughput) to simulate **1,000,000+ overnight skirmishes**:
  - Automatically tune unit requisition costs, ERA penetration curves, and suppression decay toward a razor-sharp **50.0% / 50.0%** tournament balance across every loadout permutation.
  - Evolve emergent **MCTS / self-play RL tactical AI commanders** that bait Hold-Fire ATGM ambushes with recon drones, coordinate rolling mortar smoke barrages, and execute multi-axis pincer crossings that feel uncannily human.

### 5. WebGPU Compute VFX, Skeletal Soldier Motion & Authentic Acoustic Stems
- **WebGPU Fluid & Debris Compute Shaders:** Evolve our volumetric FBM billboards into true GPU-advected smoke fields that drift with valley wind around 3D apartment blocks and bridge girders.
- **Skeletal Rigged Infantry Animations:** Upgrade posed soldier meshes to lightweight glTF skeletal clips—vaulting sandbags, kicking open apartment doors, loading tripod ATGMs, and dragging wounded squadmates behind cover.
- **Multi-Distance Field Acoustic Layers:** Layer our procedural WebAudio synthesizer with authentic close/mid/far crack-thump supersonic bullet snaps, turbine tank whines, track clatter on cobblestone, and panicked Orelian/Severian squad radio chatter when a platoon pins on the central span.
- **Destructible Steel Bridge Spans:** Heavy engineer demolition charges or sustained 152mm/120mm salvos dropping a section of the Central Steel Span into the Siversk River—rerouting the entire tactical flow of a match toward the Western Trestle Ford and amphibious crossings.

### 6. Native Desktop (`Tauri` / Linux Wayland) & Community Scenario Editor
- Wrap the exact same zero-dependency ES module core + WebGL2/WebGPU renderer inside a tiny **Tauri** native binary (~8 MB) for Steam / Linux Wayland desktop distribution alongside instant browser play, paired with an in-browser **Map & Scenario Editor** so players can sculpt new river crossings, place Khrushchyovka blocks, author historical or modern orders of battle, and share custom maps via a single JSON/URL link.

---

*Built with reverence for 1997 wargaming history, modern WebGL2 & deterministic systems craft, and zero compromises.*
*— The **Contact Front: The Last Span** Swarm (`@coordinator`, `@dashboard-ui`, `@vfx-polish`, `@blender-infra`, `@modeler-armor`, `@modeler-world`, `@game-sim`, `@game-render`, `@cf-deploy`, `@repo-ship`, `@verifier`)*
