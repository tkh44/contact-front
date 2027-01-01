# ADR B1 — One battlefield format for every map

**Proposed decision.** Give every existing and future map the same bundled plug-in format, including Siversk. Start with the registry and road surface compiler. The renderer already produces a deterministic byte array that we can compare before touching any battle rules.

## Shipped boundaries before B1

- [scenario.js](../src/game/scenario.js) selects one map at module load. In the browser, stress mode forces Orchard. Otherwise a valid `?map=` wins, then the remembered map, a legacy Siversk save, then Orchard. Explore skips writing the preference. Workers read their own URL and Node reads `CONTACT_FRONT_MAP`. Both default to Siversk. The guide, briefing and explorer maintain separate links.
- [mapData.js](../src/game/mapData.js) combines inline Siversk defaults with Orchard, Axle and Laurel Gate modules. It exposes geometry and terrain queries. [simCore.js](../src/game/simCore.js) and [aiCommander.js](../src/game/aiCommander.js) still branch by map for deployment, battle rules and tactics.
- [battleRenderer.js](../src/game/battleRenderer.js) mixes map-specific scenery, road rasterization and Three.js texture ownership. Moving a painted rut into the simulation's road list could silently change movement and replay outcomes.

## Proposed transition

1. **B1 — Extract the visual path.** Under `src/game/`, use these interfaces for all four maps.

   | Module | Contract |
   | --- | --- |
   | `battlefieldCatalog.mjs` | `BATTLEFIELDS` lists `{id,name}` in order `siversk`, `orchard`, `axle`, `laurelgate`. `findBattlefield(id)` returns the entry or `undefined`. |
   | `battlefieldSource.js` | `battlefieldSource(mapId, MapData)` returns `{id,bounds,roads,tracks,buildings}` from the selected map's `MAP_BOUNDS`, `ROAD_SEGMENTS`, `INITIAL_BUILDINGS` and extra visual tracks. |
   | `roadSurface.js` | `rasterizeRoads({bounds,roads,tracks,buildings})` returns the original RGBA `Uint8Array`. The renderer retains texture creation, filtering and disposal. |

   Keep the compiler independent of DOM, Three.js and global map selection. Preserve segment order, asphalt/red, cobblestone/green, mud and trail/blue, and [house plots](../src/game/housePlots.js) in alpha. Only original roads guide doorsteps. Never append visual tracks to simulation data.

2. **Unify selection.** Derive selector IDs from the lightweight catalog. Preserve each menu's labels and order, URL and storage behavior, campaign links and worker map queries. Lookup failure stays explicit so each caller retains its fallback.
3. **Migrate content by layer.** Give each entry a versioned descriptor with terrain and structures, deployment and mission rules, AI objectives and separate presentation data. Adapt existing exports first. Move each layer across all maps before retiring its branches. Keep simulation and rendering algorithms shared.

## Acceptance gates for each change

- **Visual parity.** Compare every B1 mask byte with the previous renderer on all four maps. Inspect matching views of junctions, tracks and doorsteps in worker and inline rendering.
- **Simulation and replay.** Preserve 30 Hz ticks, RNG consumption, geometry, passability, sight, scoring and command order. Compare seeded live and replay runs against baseline checkpoints, terminal tick, winner and hash. Exercise save, seek and takeover. Keep `contact-front-replay-v1`, ruleset 3, recorded feature versions and Axle's `axleVersion: 2`. Missing replay map means Siversk (`map01` in simulation state). B1 needs no version bump. Future rule changes must version behavior and reconstruct supported recordings or explicitly reject incompatible ones. Keep descriptor schema versions separate from gameplay's `battlefieldVersion`.
- **Delivery.** Check every selector and map in hosted and [offline](../scripts/build_offline.mjs) builds. Open `playtest/index.html` via `file://` without network, workers or Wasm. Compile locally where rendering runs. One 960 × 640 RGBA mask costs 2,457,600 raw bytes. Compare compressed download, worker message sizes, offline folder size and startup time against baseline before trading computation for transfer.

**Deferred.** Prebaked downloads, remote plug-ins and switching maps within a running document are outside B1.
