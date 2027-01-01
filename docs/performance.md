# Mission guide, replay performance and hosting

## Entry points

Open `/guide/` to see the four missions without downloading Three.js, battlefield models, or the replay worker. The field manual and map previews run locally. For direct links use `/guide/#orchard`, `/guide/#axle`, `/guide/#siversk` or `/guide/#laurelgate`. The Play button loads `/?map=…` on the same origin, preserving existing game links and local saves. The game still loads its 3D preview on the game route.

Both hosted builds copy [guide/](../guide/) verbatim. Its cold load has a 1 MiB regression test including fonts. In a browser, check the Network tab with the cache disabled on each direct link. Expect zero requests for GLBs or files under `/runtime/` until Play.

## Where the work runs

- Packaged battles run Three.js scene preparation, animations, WebGL2 submission and the tactical canvas overlay in a [scene worker](../src/game/sceneWorker.js) using OffscreenCanvas. The page owns the DOM, native input capture, sound and campaign controls. The [scene client](../src/game/sceneClient.js) mirrors the camera projection and forwards the same validated simulation changes the page receives. New states, replay jumps and gaps get a full snapshot. Solo simulation has its own worker, including campaign missions and replay takeovers. The renderer trims offscreen ends of the terrain index buffer per camera and updates bounds when unit markers move. It restores the full range after each draw.
- [The controller](../src/game/gameController.js) controls the 30 Hz clock and allows a single numbered tick in flight. The [battle worker](../src/game/liveWorker.js) runs the opposing commander and simulation. The [client](../src/game/liveSimulation.js) applies changed fields to stable entities, then the controller records the orders for that tick, plays events and checks victory. An order issued during a step remains queued for the next step. Pausing during a step cancels the unpublished result and leaves the original orders editable.
- A blocked worker, invalid response, 1.5-second startup timeout or one-second tick timeout switches that battle to local stepping from the last accepted state. The game keeps the order queue. No server session or shared-memory permissions are required.
- Imported recording verification and long timeline jumps use a dedicated browser worker. Requests include the map and use the same command interpreter as live play. A newer seek supersedes old callbacks. Cancelling a session releases the worker. A blocked worker, invalid reply or 15 seconds without progress triggers the local reconstruction path. See [replay takeover](replay-takeover.md).
- Hosted worker bundles include [sight.wasm](../blood/sight.wasm). The module receives the current height and forest grids once per worker. The Blood kernel calculates two sample positions per SIMD instruction using double precision, then checks raster cells in order so odd tails and early hits preserve line of sight. It returns the signed fraction of the first blocking sample. Positive means a ridge, negative means trees, and zero means clear. Custom woodland, legacy elevation data and out-of-map rays retain JS behavior. A browser that blocks Wasm compilation can still run the worker in JS.
- Local unbundled development uses a JS worker. The offline build runs cooperative JS on the main thread, without fetching worker code or Wasm. Preserve these paths when testing changes.

### Rebuild the terrain module

The checked-in binary lets normal builds use npm alone. To edit [sight.blood](../blood/sight.blood), use Blood 0.0.25 with Clang and wasm-ld on PATH, or set `BLOOD_BIN` to the compiler executable. From the repository root run

```sh
npm run build:sight
node --test src/game/bloodSight.test.cjs src/game/replayWorker.test.cjs
npm run check:solo
```

The compiler script runs tests, check and lint before rebuilding for wasm32-unknown-unknown. Commit the source and binary together. The JS parity tests compare obstruction type and precise impact fraction on all maps. If you change the grid, geometry rules or replay version, revisit the dispatch guard in [terrainSight.js](../src/game/terrainSight.js) and keep past recordings reproducible.

### Measure and test live execution

Run `node scripts/qa/live-simulation.cjs http://127.0.0.1:4173/play/` with Playwright and Chrome against the staged site. The disposable Siversk and Laurel Gate sessions count actual worker messages, interrupt one order with pause, inject a messaging failure on the next order, save and resume, then verify the restored game starts a fresh worker. Also run `node scripts/qa/persistentWar.cjs http://127.0.0.1:4173` for five campaign chapters in parallel.

For a sight-only comparison, save the previous compiled module outside the checkout and run `node scripts/bench_blood.cjs --rays /path/to/previous.wasm`. Compare the timing of the same terrain queries separately from whole-battle times. A faster sight test alone does not predict frame rate.

### Verify the packaged game

Run `npm run preview:solo`. Load a mission through the guide and import a completed replay on that map. Watch the fingerprinted worker request with the same map query. Scrub quickly, rewind, choose **Play from here** and return to the original. Repeat on a different map, then with worker requests blocked. Use the same saved commands and seed when comparing performance. Measure frame times separately from draw counts and replay duration.

## Cloudflare

Static files go through [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). The solo build has no dynamic backend. Keep the `/ws`, `/ws/*` and `/api/*` exceptions narrow in [multiplayer configuration](../cloudflare.config.ts). Sample observability at 5% with traces at 1%. Check the account's actual ingestion and storage after a load test. `npm run cf:build` prepares the assets directory before Wrangler validates it and runs the configured build. It does not deploy.

The client opens `/ws?room=CODE` directly on a hibernatable SQLite MatchRoom. Both relays check the named room against creation and join messages. Older clients can still use `/ws`. Peers send one packet each per simulation tick and compare hashes captured two ticks before the target tick. A mismatch ends the session instead of letting the players continue divergent battles.

A 15-minute two-player match at 30 Hz sends 54,000 incoming gameplay messages. With the [20-to-1 Durable Objects accounting rule](https://developers.cloudflare.com/durable-objects/platform/pricing/), that is about 2,700 request equivalents plus upgrades, lobby traffic and alarms. Direct routing removes the outer forwarding step. It does not change this message count. Waiting for three ticks per packet could reduce the count by two thirds but would consume the two-tick input lead. Retain 30 Hz until testing latency, jitter and confirmed empty command ranges. Measure active room duration and the account's other usage before budgeting. No account spending limits are set by this project.

## Checking paused rendering

Run `node scripts/qa/render-cadence.cjs http://127.0.0.1:4173/play/` with Playwright and Chrome as in [the playtest workflow](agent-playtest.md). Use a quiet GPU. This diagnostic observes a disposable Siversk battle at 1280×720 and counts full scene submissions, HUD paints, simulation ticks and camera travel over three two-second windows. It drives pause, pan and resume with normal browser input. It wraps render methods in that page only.

The paused HUD can show planned orders independently. A still battle refreshes the 3D scene once per second for late textures. Camera motion, aiming, model updates and resume should wake the scene immediately. The counts measure work submitted to the renderer. Use GPU profiling for frame cost.

The design draws on [Claymation's separate handling of visual changes and playback](https://github.com/samccone/claymation/blob/5939e7923dcd41c88f7044374a3e390cf9f4d903/sketch/app.js#L107-L139). Its stop-motion cadence would be unsuitable for live unit movement or animated water.

## Orchard Vale battle benchmark

[Run the benchmark](https://contact-front-solo.tkh.workers.dev/play/?map=orchard&stress=1) or open `/play/?map=orchard&stress=1` on the packaged preview. It starts after the models settle. Each army has 17 units. The two lines together include 232 soldiers and 10 vehicles. The camera spends ten simulation seconds on each of three views. **Loop** repeats after a three-second results screen. **Download JSON** saves the most recent completed run.

Both sides use scripted orders and normal unit reactions. The observer sees both sides without the command HUD. No live match, campaign save or replay slot is required. This measures battle simulation and rendering under sustained fire. It leaves out commander planning, player HUD costs and audio unless enabled.

For a repeatable comparison, leave the camera alone, keep the tab visible and match the viewport, build settings and sound. Run twice and compare first runs separately from warmed repeats. To isolate full scenery detail, append `&quality=full`. For automated runs with Playwright and Chrome, replace the URL with the preview server address as needed.

```sh
node scripts/qa/orchard-stress.cjs http://127.0.0.1:4173/play/ 2 > orchard.jsonl
```

Check for 900 worker ticks, no interruptions, and matching final state hashes first. At seed 2026 the current baseline ends at `0x799AF72E` with 1,257 tracers and 76 explosions. The crew of `severia_2` bails out at tick 457. Without crew recovery the run ends at `0xA7AB5D5E`. The first difference from v4 occurs at tick 202, when jet splash leaves the windmill at 176 HP instead of 185. Headless tests also verify the v4 hashes with crew recovery (`0x6479CB20`) and without it (`0x73CB6390`). Changes to gameplay can require a new baseline. Verify any difference against the headless scenario before updating the tests.

FPS and 95th-percentile frame intervals measure intervals between world render submissions. Draws and triangles are average Three.js submissions including active shadow and post-processing passes. They can vary with hardware, animation and camera position. Inspect simulation ticks per active wall second separately. A smooth-looking run below 30 ticks per second has lost simulation time.

Append `--1080p` to the automation command for a 1920×1080 run. The default stays at 1440×900. Add `--uncapped` to ask Chrome to disable VSync and its frame limit for a separate throughput run. This is useful for measuring headroom on a 60 Hz display. Report it separately from runs with ordinary browser settings. Compare `p99ms` and `framesOver25ms` in the JSON as well as the mean. At 60 Hz a single long pause can be easy to miss in a 30-second average.

The battle renderer keeps three unit detail levels. Screen size chooses the geometry beyond 120 m. Zooming closer or selecting a unit restores its original meshes. Nearby shadows refresh on every frame. Distant soldiers share GPU draws while retaining individual poses. Static scenery is culled by cell, with extra margin for shadow casters.

Frame cadence and GPU timers are independent. A sustained GPU slowdown paired with late frames can reduce world resolution in a distant battle to 90% or 80% per axis. The HUD keeps its own resolution. Zooming in to 130 m restores the normal drawing buffer. The `quality=full` switch disables adaptive changes and keeps the ordinary projected-size tiers.

For a slower CPU comparison, run `node scripts/qa/orchard-stress.cjs http://127.0.0.1:4173/play/ 2 --1080p --cpu=3`. The first run enables Chrome CPU throttling at tick three, after loading. Subsequent runs keep it enabled. Record the CPU factor, resolution and frame limit with the measurements. This simulates a busy main thread on your hardware. It does not predict a particular laptop GPU, memory bandwidth or the browser's scheduling of workers.

## Checking the scene worker

Use `?map=orchard&stress=1&quality=full` on the packaged game to lock full resolution. Repeat with `&renderWorker=0` for an inline comparison. The benchmark samples completed render submissions in the scene thread. The JSON includes `renderWorker` and `maxLagTicks`, the largest difference between the latest accepted tick and the submitted frame when the page received its message. The latter includes delivery time. Use `await window.__ironCrossingGame.getRenderer().getDiagnostics()` for the current context's WebGL error, renderer, buffer dimensions, draw counts and synchronized tick.

The local source server, offline build, Map Explorer and browsers without transferable canvas support retain the inline renderer. A scene worker failure recreates the renderer on the original input canvas from the latest accepted state. Transient effects can restart. Run `node scripts/qa/scene-worker.cjs http://127.0.0.1:4173/play/` to test startup refusal, an interrupted battle and live resize. Use `node scripts/qa/order-startup.cjs http://127.0.0.1:4173/play/` to hold back the simulation bundle while issuing a paused order.

Chrome's CPU emulation can leave dedicated workers at normal speed. On Linux, run the same command under `taskset -c 0,1` on two distinct physical cores to test contention across all Chrome processes. This limits parallelism and still uses the host's actual single-core speed. Report the two tests separately.

For the live HUD, run `node scripts/qa/field-cadence.cjs http://127.0.0.1:4173/play/ --cpu=3`. This keeps a commander selected while the camera moves between open ground and three occupied views, checks the simulation and graphics context, and issues a planned move. The spectator benchmark omits these overlays. Projected circles and lines must be clipped before Canvas expands their dashes, especially when a radius crosses behind the camera.

### Stationary terrain

The renderer evaluates the ground material once after five consecutive frames with the same view and projection. It reuses color, roughness, normal perturbation and pavement coverage at the exact composer resolution. The camera, field texture, road mask, material textures and render size must still match. The regular pass continues to apply crater holes, deployment markings, fog of war, lighting and shadows. Panning, zooming and explosion shake immediately use direct shading.

Two RGBA16F targets and depth cost roughly 18 MiB at 720p or 40 MiB at 1080p. The cache skips multisampling, targets above 2,073,600 pixels, missing float attachment support and incomplete framebuffers. The renderer releases the extra GPU targets with its post-processing resources.

Check the two render paths in the same frame on all four maps with Chrome and Playwright. The test uses 12 fixed poses and reports per-channel peak and RMS differences in 8-bit display values. It fails if the cache never activates, the graphics context reports an error, a channel differs by more than two steps, or RMS reaches 0.2.

```sh
node scripts/qa/lighting-lab.cjs --url=http://127.0.0.1:4173/play/ --check-ground
```

For timings, build the [local lab](lighting-lab.md) and run the same 900-tick Orchard battle twice with the shipping light guard. Run each command separately on an idle GPU. Compare the junction with the quieter views, since frequent shake shortens reuse. The lab reports groundBuilds and groundHits in the graphics diagnostics.

```sh
node scripts/qa/lighting-lab.cjs --url=http://127.0.0.1:4763/ --modes=skip --720p --direct-ground
node scripts/qa/lighting-lab.cjs --url=http://127.0.0.1:4763/ --modes=skip --720p
```

To isolate a cost in that lab, append one of `--omit=terrain`, `--omit=foliage` or `--omit=shadows` to a direct run. The foliage switch hides the forest group only. Each omission also affects occlusion, so the differences do not add up to a frame budget. Production builds omit these diagnostic switches.
