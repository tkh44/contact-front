# B1 — One battlefield for several game modes

Orchard Vale, Broken Axle, Siversk Steel Bridge and Laurel Gate each have one source of geometry. A skirmish, a campaign chapter and a local two-player room can all use that geometry. A crater, a captured flag or an occupied building belongs to the match that created it.

## Where to put a change

| Change | Owner |
| --- | --- |
| Battlefield identity and public name | [Catalog](../src/game/battlefieldCatalog.mjs) shared by the selector, build, local relay and audits |
| Roads, crossings, building footprints, elevations and cover | [Map data](../src/game/mapData.js) and the selected map's authored data |
| Visual tracks, water profile, sunlight, fog and tactical lighting | [Source adapter](../src/game/battlefieldSource.js) and [lighting](../src/game/battlefieldLighting.js) |
| Portable surface plan and validation | [Battlefield runtime](../src/game/battlefieldRuntime.js) |
| Texture bytes | [Road rasterizer](../src/game/roadSurface.js) and [house plots](../src/game/housePlots.js) |
| GPU resource creation and disposal | [Battle renderer](../src/game/battleRenderer.js) |
| Forces, ownership, damage, scoring, missions and AI | [Simulation](../src/game/simCore.js), campaign and commander |

A document selects one map at module load. The scene worker receives the same ID in its URL. The CLI uses `CONTACT_FRONT_MAP` and isolates each map in a new process. A browser without a saved preference starts on Orchard. Older replays and clients without a map ID retain their Siversk default.

## Surface contract

`battlefieldSource(mapId, data)` checks the selected module's identity. Map Lab can use a separate landscape ID to reuse the right tracks and lighting. An explicit null landscape keeps custom inland geometry free of borrowed trails.

`compileBattlefield(source)` projects a detached, deeply frozen plan with a schema version, ID, bounds, ordered roads, decorative tracks, building footprints, water and lighting. `readBattlefield(plan, expectedId)` checks identity, schema, dimensions, finite fields, footprint uniqueness and the 32-building limit before use. The schema version is independent of gameplay rules and replay versions.

`paintBattlefield(plan)` produces RGBA bytes. Asphalt, cobbles and dirt occupy RGB. House plots occupy alpha. Keep the authored order because each intersection blends against an earlier byte. Only simulation roads guide doorsteps. Adding a decorative trail must leave movement, sight and replay outcomes unchanged.

The build checks each catalog entry and its JSON round trip before replacing the previous build. The game compiles the selected plan locally, including offline and in the scene worker. This avoids another request for a 2,457,600-byte uncompressed mask per 960 × 640 map. B1 makes no frame-rate claim.

## Local multiplayer

Run `npm start` and open the same `?map=` in two browser profiles. Create a room in one and join it in the other. The relay checks the resolved map before assigning a seat. The joining player receives the required map on mismatch. New matches use the same current movement and battlefield rules. Saved battles keep their recorded rules.

Broken Axle keeps its fixed forces. Orelia dispatches trucks and Severia stops deliveries. Laurel Gate resolves the default reserve from the shared seed. These are functional checks. Competitive balance needs separate playtesting. The public single-player and offline builds have no room controls. The local relay assumes trusted clients running the same revision.

## Adding a battlefield

1. Register the ID once and connect its authored data and landscape profile. Add its briefing and selector links. Reuse an existing landscape when only the mission changes.
2. Define objectives, deployments, allowed forces and victory rules for each supported mode. Keep campaign progress and mutable garrisons out of the source. A bespoke campaign terrain needs its own playable match setup before joining the room catalog.
3. Run `npm run compile:maps`. Inspect `node scripts/compileBattlefields.mjs --json` for the plans and full SHA-256 digests.
4. Check the masks against reviewed fixtures with `npm run test:maps`. Extend the mode isolation and replay tests. Run `npm test` and `npm run test:controller`.
5. Run `npm run test:rooms` with Chrome or Playwright Chromium installed. The test creates a loopback relay, opens opposing clients on each catalog entry, compares hashes and tick order, and exercises the convoy. Check the solo site with `node scripts/qa/player-smoke.cjs <play-url>` and the offline build via `file://`.

**Remaining work.** Scene decoration, shaders, deployment and AI still have map-specific branches. Hot switching maps, remote map packages, public matchmaking and a general mission compiler remain outside this milestone.
