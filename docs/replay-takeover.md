# Rewind a replay and play from here

**Replay controls and practice battles (#243).** Open a completed battle, drag to the moment before an order went wrong, then choose **Play from here**. The game pauses with the recorded side under your control. Give new orders and press Space. The opposing commander reacts to the new battle. **Return to original** takes you back to the same moment in the recording.

## Implementation

- [replayTimeline.js](../src/game/replayTimeline.js) owns the accessible slider, tick readout and event list. [gameController.js](../src/game/gameController.js) switches between viewer and solo practice. Seeking to the end stays paused, with **Back 5 s** in the timeline. Letting the recording finish opens the report, which also has **Back 5 s**.
- [replaySession.js](../src/game/replaySession.js) shares one reconstruction algorithm between the [browser worker](../src/game/replayWorker.js) and the local fallback. Each newer request supersedes the previous job. The worker keeps up to 24 checkpoints, yields after about 40 ms, and reports progress. Disk builds and browsers without worker support use five-millisecond batches. The replay format stays the same.
- [replayLibrary.js](../src/game/replayLibrary.js) checks completed files up to 8 MiB, verifies the outcome and reconstructs changes of control before opening the viewer. A mismatch leaves the viewer closed with an error. Resuming or rewatching a stored attempt checks the embedded original at both the fork and terminal tick, then verifies the attempt itself. A late-game restore may take several seconds. The progress indicator runs while the menu remains responsive.
- Each attempt has its own browser storage key and embeds the source recording. The normal solo save and last completed regular match are independent. On a failed write, a running practice battle stays open. A completed attempt can still be downloaded from its report. Downloaded recordings use the existing v1 format and can be played independently of browser history.
- Run `node --test src/game/replaySession.test.cjs src/game/replayWorker.test.cjs` and `npm run test:controller`. The latter needs the optional dependencies documented in [controller_smoke.cjs](../scripts/controller_smoke.cjs). It exercises branch handoff, the saved original, corrupt storage, report return and replay controls.

The remainder records the original design rationale, future profiling targets and the #233 feasibility study.

## What the player sees

- In **Watch replay**, imported replays and the report’s **Watch** highlights, replace the disabled order buttons with one timeline. Show elapsed and total time, pause, ±5 seconds and **Play from here**. Use the same row under the expanded map. Keep the existing speed controls. Mark changes of control from [battleHistory.js](../src/game/battleHistory.js). Selecting a marker seeks ten seconds before it, just like Watch.
- Use an accessible range input with one step per simulation tick. Arrow keys step one tick, Page Up/Down jump five seconds, Home/End jump to the bounds. Show the exact tick when stepping. While focused, consume those keys before camera and group shortcuts. Space toggles playback. Dragging pauses, updates the requested time immediately and settles paused on release. Show “Seeking…” and the last rendered time until the new frame is ready. Esc cancels outstanding work.
- **Play from here** acts on the displayed, settled tick. If playing, first freeze at that tick. Show the side and “Practice branch · Original preserved” in the normal pause strip. Restore the ordinary command bar immediately. Esc and Backspace keep their battle meanings. Offer **Return to original** through the battle menu and branch report with save, discard or cancel for unsaved play.
- Allow takeover at any tick with `phase === 'battle' && !done`. Auto-start permits tick zero. Manual placement has no advancing clock, so offer **Jump to battle start** during deployment. At the final frame offer **Back 5 s** and the timeline alongside the report. Keep the source report accessible even after a branch ends.

## One precise boundary

[simCore.js](../src/game/simCore.js) runs at 30 Hz. `stepGameState` mutates its state. A frame labelled *T* contains the commands applied on the step **ending** at *T*. A takeover at 00:30.000 owns the result of tick 900. Keep every original frame through 900. Both armies’ first newly computed inputs belong to 901.

Use [gameController.js](../src/game/gameController.js) for session transitions and a small DOM-free replay module for reconstruction and branching. Keep three owners.

| Owner | Contents | Lifetime |
| --- | --- | --- |
| Source | Validated, private copy of the v1 recording, original report and immutable branch ID | Until deliberately removed |
| Viewer | Current tick, camera, selection, playback speed, seek generation and disposable checkpoints | While reviewing a source |
| Practice battle | Independently owned state, recorder, pending plan, groups, commitment set and parent bookmark | Until saved, discarded or completed |

Conceptual implementation after validation and pause uses a checkpoint from this source at or before T.

```js
const working = checkpoint ? structuredClone(checkpoint) : null;
const state = stepReplayPlayback(source, T, working);
if (state.tick !== T || state.done || state.phase !== 'battle') {
  throw new Error('Choose a live battle tick');
}
const recorder = createReplayRecorder(structuredClone(source.initialOpts));
recorder.frames = structuredClone(source.frames.filter(([tick]) => tick <= T));
```

Run this on private state. Never pass the displayed object or cached checkpoint directly. The recorder’s `toJSON()` shares its frames array. Copy before appending. Preserve order and duplicate tick entries, including tick-zero commands and multiple tick-one deployment batches. `stepReplayPlayback` already handles these, synthesizes a missing start when needed and rebuilds on backward seeks. Its non-enumerable `_frameMap` belongs to one frame list. Give the viewer its own indexed copy and each branch a fresh recorder. Freezing an unindexed replay prevents memoization.

### Handoff to the live game

1. Save the source ID, tick, camera, speed and report destination. Pause the frame loop, invalidate outstanding seeks and build the new state before switching modes. On error leave the original displayed. Extract the reset and bind operations from `startNewMatch`. Avoid its automatic camera framing, starting roster selection and highlight return logic.
2. Keep simulation state intact, including RNG, fog and spotting, waypoints, queued strikes, projectiles, reloads, casualties, terrain damage, convoy progress, tactics and control history. Clear unexecuted UI orders, targeting, proposals, guide state, contact alerts, follow targets, network queues, report flags and frame accumulator. Start with a fresh `CommandPlan`. Recover opening-plan commitments by scanning the executed player orders as the solo loop does, excluding deployment. Keep only valid, living friendly selections. V1 lacks historical groups and paused click boundaries, so begin with empty groups.
3. Set the original player faction, `mode = 'ai'`, `activeReplay = null`, the new recorder and paused state. Remove the highlight’s `returnReport` shortcut. Rebuild the roster, sync the renderer with a **new object identity**, redraw maps and HUD, then allow input. No tick elapses during this operation.
4. On resume use the existing solo loop unchanged. Compute `computeAiCommands(state, enemy)` from the pre-step state, concatenate local commands first, record at `state.tick + 1` and step once. During playback and seeking consume recorded commands for **both** sides, including tactic updates. Never run fresh AI there. After takeover discard both sides’ future frames. Prior AI orders already in progress continue until changed. [aiCommander.js](../src/game/aiCommander.js) uses the current tick, faction tactics and spotted contacts. Preserve its decision cadence.

## Seeking without blocking input

Keep v1 command history as the durable representation. Cache full `structuredClone` snapshots in memory. JSON cloning a live state breaks shared references between `support`, `offmap` and faction inventories. Key snapshots by recording identity and tick. Start with one every five simulation seconds, retaining at most 24 recent entries and an estimated 4 MiB per viewer. Evict least recently used entries, retain the current working state separately and rebuild misses from the nearest earlier snapshot or seed. Release the cache when leaving the viewer. Measure actual browser heap before raising the cap.

Use one cancellable job for indexing, seeking and source verification. Advance in small batches through `stepReplayPlayback`, yielding after roughly 4 ms on the main thread. Coalesce drag requests and check a generation ID before publishing. Prioritize the final release, cancel on source changes and ignore stale completions. Jumping to the end can take seconds. Keep the last settled state visible and show progress. Target under 100 ms for nearby seeks on supported desktop hardware, including rendering. Profile before claiming that target.

[The worker client](../src/game/replayWorkerClient.js) supplies the map in the script URL so [scenario.js](../src/game/scenario.js) selects it before simulation modules load. The viewer sends its recording once, then requests target ticks. The worker returns one state per completed seek. [Hosted builds](performance.md) include a Blood terrain kernel in the worker. The [offline classic-script build](../scripts/build_offline.mjs) retains the cooperative path.

Skip controller events, sound and effects while reconstructing. Publish once through `syncRendererFull`. [battleRenderer.js](../src/game/battleRenderer.js) resets transient visuals on state identity change and restores persistent smoke, projectiles, craters and fog. Clear lingering audio, radio, minimap flashes and pointer hits. Resume event consumption on the following step. Verify that destroyed buildings and broken fences can become intact again.

## Protect the original

- Store each branch as a standalone v1 replay with its full prefix plus new suffix. Keep lineage in a separate local record with ID, parent ID, fork tick, fork hash, faction, label and creation time. A child should still play if its parent is deleted or absent on another computer. Imported files can start new roots. Multiple attempts from one tick are siblings.
- Replace reliance on the single `lastFinishedReplay` pointer with an explicit selected recording and source bookmark. Branch completion finalizes only its own recorder and report. Keep **Original**, **Attempts** and separate downloads available. Preserve the source JSON and never export runtime caches.
- Reuse [soloSave.js](../src/game/soloSave.js) history, tick, hash, plan and selection validation for interrupted attempts. Give branch saves their own keys and index, separate from the existing per-map solo slot. Write and verify the payload before linking it into history. Handle storage denial or quota failure in place and offer a download. Never discard the running branch on a failed save.
- Treat every takeover as offline practice. Disable the feature in live lockstep. Disconnect any room before entering practice. V1 lacks reliable solo versus multiplayer provenance. A completed compatible recording can support offline practice against AI, even if the earlier opponent was human. Never send branch commands or results to a peer. Restrict control to the recorded side, respecting scenario restrictions such as Broken Axle’s escort role.
- The current replay minimap bypasses enemy spotting. Default to the recorded side’s fog for takeover-capable viewing. Audit expanded map markers, world labels, hover details, audio and radio. On handoff redraw under live visibility before input and remove future timeline markers. A player can remember future events, so the practice label remains even with fog enabled.

## Compatibility and release gates

Centralize the existing import checks. Require matching map, ruleset and Broken Axle version. Preserve resolved loadouts, seed, auto-start and legacy ford, combat, garrison and relay semantics. Check file size before parsing, bound frame and command counts, validate finite coordinates, command shapes and safe integer ticks in range, and ignore supplied caches. Use the actual terminal tick, never the last sparse command. For imports verify the declared terminal tick, winner and final hash in the background before enabling takeover. A missing or mismatched result remains unverified and read-only. The existing state hash samples and rounds fields. It detects many divergences but cannot authenticate files or prove full state equality.

1. **Reconstruction.** Add cold versus cached seek tests at 0, 1, repeated ticks, adjacent orders, backward jumps, terminal ticks and mixed deployment batches. Compare full simulation fields, aliases, RNG, control history and next-step events. Exercise old rulesets, malformed files and stale requests.
2. **Viewer.** Route Watch and highlight entry through one viewer. Test pause, keyboard focus, rapid drag cancellation, returning to the report, narrow layouts, offline builds, audio silence and fog restoration. Measure cold and warm latency, peak heap and repeated seek memory growth.
3. **Practice.** Add the one-click handoff and independent histories. Verify a repeated human input stream regenerates the original AI frames on a matching build. Test a changed command, a second-generation branch, save/reload, failed writes and source download equality. Include boarding, mortar flight, support cooldown, capture, collapse, convoy and both factions where supported. Require zero network sends.
4. **Optimize if measured.** Add worker execution only after browser profiling and cross-map parity tests. Keep the same session and replay contracts.

## Feasibility check

A throwaway Node 26.15.0 harness exercised the unmodified modules at `e043ede`. Each map ran in its own process with `CONTACT_FRONT_MAP` set before loading the simulation. Seed 2026, default forces, Orelia, auto-start. Give `orelia_2` an attack-move to (0, 0) at frame 1 and another to (−65, 145) at frame 901. Compute Severian AI every step using the normal solo order. Record until the match ends and round-trip the recording through JSON.

Seek to the end, then backward to tick 900. Independently clone a tick-750 state and advance to 900. Both reconstructions were deeply equal on every map and shared the correct support inventory aliases. Fork twice at 900, regenerating enemy AI. Repeating the attack-move reproduced the entire original frame list and final hash. Substituting Halt at 901 produced the following new outcomes. Each branch replayed from JSON to a deeply equal simulation state, and the original recording remained byte-for-byte unchanged when serialized again.

| Map | Tick 900 hash | Original and repeated attempt, end tick / hash | Halt attempt, end tick / hash |
| --- | --- | --- | --- |
| Orchard Vale | `0x5176BA17` | 5,074 / `0x94DF4CB2` | 5,068 / `0x5C9E1CCB` |
| Siversk | `0x4ED6FBC7` | 5,710 / `0xFF8110C8` | 5,578 / `0xC0F3D684` |
| Broken Axle | `0x41499F07` | 14,400 / `0x9686B99E` | 14,400 / `0xA64A9598` |
| Laurel Gate | `0xBFAEC55C` | 27,000 / `0x3FF489A2` | 27,000 / `0x1AC96EF9` |

Rebuilding from zero to the actual end took 263–3,250 ms in these runs. Cloning and advancing 150 ticks took 8–28 ms across per-map medians of five trials. Tick-750 snapshots occupied 53–115 kB under V8 serialization. These are headless, lightly commanded samples. Browser heap, renderer cost, sustained combat and mobile latency still need measurement. A different order can also converge on the same outcome. The decisive check is whether each branch reproduces its own result.

## Replay camera

Use the camera selector beside the playback buttons. **Free camera** keeps the opening view under your control. **Follow unit** tracks your selected friendly unit and frames visible opponents. **Director** chooses a friendly unit engaged in an assault or exchange of fire, then moving troops or vehicles when fighting subsides. It holds shots for at least six seconds of replay time unless the subject is lost or you seek to another moment. The number beside the camera mode identifies the unit in frame. Tracking leaves your roster selection intact. A manual pan releases tracking. Wheel zoom adjusts the current shot.

Every recording opens in Free camera. Seeking in Director chooses a shot for the new moment. Practice keeps the displayed camera position and returns control to you.
