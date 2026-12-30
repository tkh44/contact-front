# Contact Front validation

Run commands from the game checkout with dependencies installed. The baseline is `npm test`. It runs the game tests with Node, then the five-battle deterministic audit. Keep using it for integration.

## Local Clot checks

Put the locally built Clot executable on PATH with its native directory beside it. Tested with Clot 70a56f3 and Node 26.15.1. No registry package is required.

```sh
clot --help
npm run test:clot
```

The full command runs the same `src/game/*.test.cjs` selection in fresh Node processes and starts the five-battle audit only if the tests succeed. For focused work, skip the audit and pass a relative path substring or test name filter to the file runner.

```sh
npm run test:clot:files -- laurelGateRouting
clot list --include 'src/game/*.test.cjs' --json
npm run --silent test:clot:files -- armor --json
```

Check the exit status before accepting a result. Status 1 means a failure and 2 includes empty selections and runner errors. In Node reports, `failed` counts jobs. Check `tests` and `skipped` separately. Bare `clot` and `clot --reuse` expect the Clot test API. The game imports `node:test`.

## Cross-worktree pilot

Pulse 1381b57 can share passing results across local Git worktrees. This experiment covers four game files, 41 cases per checkout. It runs Node directly. Clot provides the independent comparison. Neither the rest of the game suite nor the simulation audit is cached by this pilot.

Use trusted checkouts with the same immutable node_modules installation. Keep the socket and reports private. Create a private session directory with `mktemp -d` and save the following as `pilot.json` inside it. Replace the roots with absolute checkout paths. The six-client trial used six roots.

```json
{
  "roots": ["/work/game-a", "/work/game-b"],
  "slots": 6,
  "suite": {
    "scope": ["src", "scripts"],
    "patterns": [
      "src/game/laurelGateRouting.test.cjs",
      "src/game/laurelGateTerrain.test.cjs",
      "src/game/armor.test.cjs",
      "src/game/ammunition.test.cjs"
    ],
    "reuse": true,
    "extra": {
      "src/game/runSimCli.js": {
        "sha256": "3eaef789cedd863e500f732440a37b369d17f0d4cbecf4bec4cb42dcd193f00c",
        "inputs": [
          "src/game/mapData.js",
          "src/game/scenario.js",
          "src/game/simCore.js",
          "src/game/aiCommander.js"
        ]
      }
    }
  }
}
```

The reviewed loader at 43ac30c installs a local JS loader and uses computed imports for these four modules. Pulse falls back to broader tracking when the loader changes. Review the loader and its inputs again before updating the digest. Remove `extra` to use conservative discovery. File reads, environment changes and external state can escape dependency tracking. Restart after dependency or environment changes.

With the Pulse binary on PATH, set the same private socket in each terminal. Run the server in one terminal.

```sh
export PULSE_SOCKET=/path/to/private/session/pulse.sock
pulse serve /path/to/private/session/pilot.json
```

From each registered checkout, export the same PULSE_SOCKET and run the clients concurrently.

```sh
pulse run --json
pulse run --fresh --json
```

Compare each row’s name, cases, skips and outcome. Inspect `mode` and `source` for provenance. Use `pulse stop` when the group is finished. A mismatch requires a clean run and investigation before relying on reuse again.

### Pilot results

Six concurrent clients requested 24 file runs per batch on game revision 43ac30c. Each worktree had a sparse checkout of src/game and scripts. Timings are individual wall-clock observations with the server running.

| Scenario | Files executed | Batch time |
| --- | ---: | ---: |
| Six independent Clot commands, one slot each | 24 | 1.425 s |
| Pulse, identical inputs and empty cache | 4 | 0.675 s |
| Pulse, unchanged repeat | 0 | 0.019 s |
| Pulse, six distinct test-file edits, empty cache | 10 | 0.975 s |
| Pulse, one routing test edit after priming | 1 | 0.424 s |
| Pulse, one armor.js edit after priming | 4 | 0.457 s |
| Pulse, unrelated jetAudio.test.cjs edit after priming | 0 | 0.016 s |

The edits appended distinct comments. Without the reviewed loader inputs, six different edits required all 24 file executions. Separate failure probes added a failing routing test and made simCore.js throw in one disposable checkout. Only that checkout failed. All four selected files caught the simulation dependency failure. These checks cover a small deterministic subset and do not establish full-suite safety.

## Five concurrent browser battles

Serve a packaged solo build and run the following with Playwright and Vulkan Chrome available. The final directory is optional and receives screenshots.

```sh
node scripts/qa/five-battles.cjs http://127.0.0.1:4173/play/ /tmp/five-battles
```

Each independent browser context must reach the same 900-tick Orchard hash. Three desktop and two phone views exercise pausing, sound, looping and the report download. Run this separately from performance measurements. These tabs share a GPU and contend for CPU time.
