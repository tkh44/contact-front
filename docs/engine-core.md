# RTS engine · B3

The live worker, foreground fallback, replay playback and headless simulation share a fixed-step runtime. The local two-player relay exchanges commands. Each client executes the same systems in the same order. New matches and restored JSON enter through the existing `createGameState` and `stepGameState` exports in [simCore](../src/game/simCore.js).

## What owns what

| Module | Responsibility |
|---|---|
| [Runtime](../src/game/engine/runtime.js) | Seed stream, initial clock, command barrier, deployment, terminal ticks, ordered world and entity passes |
| [Entity queries](../src/game/engine/queries.js) and [spatial index](../src/game/engine/spatial.js) | Match-local identity lookup, Float64 position columns, small roster scan and ordered grid queries |
| [Navigation](../src/game/engine/search.js) | A* cost and priority storage, stable tie handling, revisioned neighbor connectivity, explicit bridge link |
| [Objectives](../src/game/engine/objectives.js) | Ordered presence accumulation, contested progress and ownership thresholds |
| [Battle systems](../src/game/battleSystems.js) | Contact Front system order, eligibility, combined arms and version gates |
| [Contacts](../src/game/battleContacts.js) | Command radius, observers, entrance contacts, visible wrecks and last-known positions |
| [Mission outcomes](../src/game/missionOutcome.js) | Presence weights, scoring, campaign hooks, convoy and skirmish outcomes |

Keep game imports outside `src/game/engine/`. The runtime test runs an independent ruleset with no map, factions, renderer or browser. The game adapter still supplies map geometry, unit records, orders, morale, weapons, movement rules and AI. The existing WebGL2 renderer consumes those records. Each game document and worker still selects one landscape when the modules load. Different landscapes need separate contexts.

## Tick contract

1. Process commands before binding unit slots. Deployment can replace a roster at tick zero. A confirmed resignation consumes its own tick and ends the match without processing a shot.
2. Run leadership before strikes. Rebuild spatial data on demand for covering fire after strikes, since a strike can eject a garrison.
3. Resolve movement in roster order. Check vehicle ramps after movement and synchronize passengers before spotting. Resolve cover for everyone before the first shot.
4. Process weapons and projectiles, then medical aid, surrender, fences and tactics. Query a fresh position index for objectives. Finish with presentation fields, including on the winning tick.

An entity pass gets the identity map. Only explicitly stationary world passes receive position queries. A query result is borrowed until the next query. Always apply the exact distance and eligibility rules to candidates. The commander builds a separate index from visible contacts. Never use the omniscient world index to infer enemy positions.

Array order is part of the replay and live worker protocols. The index drains bits in ascending slot order. The movement graph caches neighbors by mobility, clearance and active building mask. A changed mask invalidates connectivity, including when rewinding or entering a building. Slope costs, bridge links and path goals are evaluated per search. Search scratch is synchronous and reused on one landscape.

## Acceptance

From a clean candidate checkout, pass the prior release checkout as the baseline. Each side runs the same scenario in a separate process for each map.

```sh
node scripts/qa/engine-parity.cjs /path/to/prior-release --seeds 2025,2026 --ticks 900
node scripts/qa/engine-parity.cjs /path/to/prior-release --seeds 2026 --ticks 30000
npm test
npm run test:controller
npm run test:maps
npm run test:rooms
```

The short trace deliberately resigns on the last tick. The longer trace allows the normal win conditions to resolve. Compare every tick's hash, commands and events, the final result, playback, and serialized state checkpoints every 120 ticks. The checkpoints catch fields omitted or rounded by the gameplay hash.

Keep the [B1 map checks](engine-battlefields.md) and [B2 visual checks](engine-renderer.md) in the release gate. Simulation parity alone cannot establish visual quality or frame rate.
