# Siversk playability review

20 December 2026 · Desktop mouse and keyboard · Solo, replay and room handoff

## Map art review

The briefing uses an illustrated aerial reference. These [before](./docs/field-review/before.jpeg) and [after](./docs/field-review/after.jpeg) captures use the same camera over the live WebGL terrain. The [harvest detail](./docs/field-review/harvest.jpeg) shows individual field rows, props and broken hedge lines. The [guided battle](./docs/field-review/solo.jpeg) shows platoon visibility with the new scenery.

The live map now uses 32 farm parcels, 265 farm props, 198 settlement assemblies, mixed woodland and new riverbank geometry. The decorative objects are batched and reuse assets. They have no new collision, garrison or scoring rules. In future map passes, test tactical cover separately from visual dressing.

## Mission and interface review

| Player question | Change | How to check |
| --- | --- | --- |
| Why are we here? | A stalled fuel convoy links the two sides’ orders to the crossing. The result determines the final dispatch. | Switch banks and compare the brief, three priorities and route arrows. Finish the match and read the report. |
| Where should I send my units? | Six selectable map positions offer field intelligence. Gold numbers match each side’s briefing and command map. | Press O, compare the numbers, then open the brief in the pause menu to check who controls each site. |
| What can I afford? | The deployment list puts costs, roles and quantity controls together with a running point total. | Remove a vehicle, add another unit and compare the budget. A force with only off-map support cannot deploy. |
| How do I read the battle? | The roster and inspector share tactical symbols. The clock distinguishes real time, pause and playback speed. | Follow a moving vehicle and issue an opening plan on a 1280 × 720 screen. Check alerts against the controls. |
| Where do I learn the game? | The Field Manual combines a quick start, unit catalog, map and actual game captures. | Open a unit in the model viewer, switch back and start a custom deployment. |

## Priority 1 — Make orders trustworthy

| Issue observed | Change | Acceptance check |
| --- | --- | --- |
| Anti-armor orders can send a squad with no usable weapon toward a tank. A queued attack can change its current fire discipline. | Validate the engagement, respect queued intent and explain refusals. | Send scouts and an AT team against armor, then queue a second target. |
| The simulation has a fast move, but the player cannot choose it. | Expose Rush with a dedicated key and explain the stamina cost. | Issue an ordinary move, then Rush, to the same ground. |
| Pause queues duplicate smoke and two identical ambush toggles. One building order can require two undos. | Show projected ammo, fire discipline and order counts. Undo one player decision at a time. | Press F twice, G twice, then undo and resume. Test infantry and armor together. |
| Fire support shows an approximate circle with no arrival time. | Share the simulation’s strike profile, show the danger area and warn about friendlies. | Check both mortar calibers, smoke and camera motion. |
| Menus retain an armed target. Replays can show setup controls or offer an unrelated match for export. A lost peer leaves the match waiting. | Clear targeting, isolate replay controls and restore a playable exit after disconnect. | Switch modes, replay a deployment, inspect the field and leave a disconnected room. |

## Priority 2 — Help the player make decisions

| Issue observed | Change | Acceptance check |
| --- | --- | --- |
| Ten dispersed squads are hard to direct on a small minimap. | Add an expandable command map with unit numbers, selected routes, capture areas and targeting. | Order a flanking maneuver without scrolling the 3D camera. |
| The ticket counter gives no clear explanation of the current disadvantage. | Show territory held, which side is losing tickets and objective capture progress. | Capture a location, neutralize it and compare the display with simulation scores. |
| Important radio calls vanish before the player can find the fight. | Make alerts actionable and let the player return to the most recent incident. | Select a distant squad, then jump to a new contact without losing that selection. |
| The first fight assumes familiarity with tactical pause and orders. | Offer an optional guided opening using a real match, with a way to leave the guide at any time. | Complete the opening on either side and continue with the same force. |
| The debrief lists explosions but offers little help understanding defeat. | Show the winning condition and actual losses, allow review and a direct solo rematch. | Inspect a finished match, reopen its report and restart with the original force. |

## Release checks

Run the controller smoke tests, both build targets and the seeded battle audit. Before shipping, playtest on additional hardware, review speaker and headphone playback and play a full match between two real network clients.

## Implementation and results

All ten changes above are implemented in the local build. The field manual and [controls](./README.md#tactical-controls) cover the new actions.

- 51 tests passed across the simulation, command planning, audio, targeting, unit labels and scenery.
- Eight controller scenarios passed in jsdom with native Canvas and a simulated WebSocket peer. They cover deployment through rematch, including invalid replay recovery and returning to the field from a radio call.
- In a full solo battle, playback reproduced the ending tick, outcome, unit health and remaining Orelia tickets.
- Across 100 seeded AI battles, Orelia won 44 and Severia won 56. Average duration was 4 minutes 16 seconds. The audit found no numerical errors or illegal water or ford crossings. The reference replay matched its recorded state.
- Both local and distribution builds succeeded. The offline fixture loaded 14 model files and 18 terrain maps.

## Chrome playtest and follow-up

- **Opening traffic.** The parked carrier blocked the Orelian tank. Staggering road lanes raised the lead tank’s first 12 seconds of progress from 11.7 m to 88.3 m. Both sides now have solo and platoon departure tests.
- **First orders.** The original guide sent two units forward with the other eight idle. Opening plans can now direct all unassigned units in a single reversible action. Reviewed the guide, command map, actual movement, capture and combat in Chrome WebGL.
- **Visibility.** The roster shows engagements, the inspector shows hull strength and ammunition, and moving callsigns retain the selected target through mouse release. Spotted units remain visible under canopies. The map hides guide text that overlapped it on smaller fields.
- **Continuity.** The battle menu separates resuming a session from starting another. The local save restored the Chrome match at tick 812, paused with the tank selected. A playback mismatch now appears in the report.
- **Runtime and delivery.** In one local Chrome test, the renderer issued 10 draws in a settled paused second and 527 frames in 2.2 seconds of live play. These samples describe one machine. Packaging shares model textures, bundles browser modules and losslessly compresses disk models. The production directory fell from 224.2 MiB to about 166 MiB including two new gameplay captures.
- **Remaining checks.** The AI results are a baseline for human testing. Check sustained frame pacing on a lower-end GPU, listen for masking during heavy fire, and disconnect and reconnect two real clients. The local test environment denied binding the server port.
