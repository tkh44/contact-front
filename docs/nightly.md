# Night watch

Run a bounded regression pass against a local Contact Front build. The report pairs fixed camera views across builds, links back to the same locations in Explore and records the outcome and replay hash of each simulated battle. No account, player profile, cloud data or deployment credentials are used by the runner.

## Run once

Use a clean, isolated worktree on Linux with Node 24+, Python 3, the site's build tools and Chrome with Vulkan WebGL2. Install the game's dependencies in that worktree. Supply Playwright and `@napi-rs/canvas` as in [art watch](art-watch.md) and set `CHROME_BIN` if Chrome lives outside `/usr/bin/google-chrome-stable`. Choose a free loopback port. The source and site must come from the same revision and stay unchanged during the run.

In one terminal, build and serve the solo site.

```bash
npm run build:site && python3 -m http.server 4173 --bind 127.0.0.1 -d site/dist/assets
```

In a second terminal in the same checkout, run the checks. The first pass establishes a reference. Use a new directory for each run.

```bash
export NODE_PATH="/tmp/cf-qa/node_modules:$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
node --test scripts/qa/mapReview.test.cjs
mkdir -p "$HOME/contact-front-reviews"
base="$HOME/contact-front-reviews/$(date +%Y%m%d-%H%M%S)-reference"
node scripts/qa/nightly.cjs http://127.0.0.1:4173 "$base" --seeds 1
```

Inspect `$base/index.html` in a browser. Once you accept that reference, use its absolute path as `--baseline` on subsequent builds. For an overnight pass at the next 02:15 local time, leave both terminals running and keep the computer awake.

```bash
next="$HOME/contact-front-reviews/$(date +%Y%m%d-%H%M%S)-candidate"
node scripts/qa/nightly.cjs http://127.0.0.1:4173 "$next" --baseline "$base" --at 02:15
```

Omit `--at` for an immediate pass. This is one run and installs no recurring task. The runner refuses an existing output directory and a baseline without a passing status. Stop the server with Ctrl+C when done inspecting. Camera links need that server, while saved images work offline.

## Read the results

- Five concurrent Chrome sessions exercise the campaign through the opening of each battle using synthetic progress. The browser checks require visible, advancing games, working Vulkan rendering and clean console, page and network checks. These are short sessions. Full battle outcomes come from the separate simulation pass.
- Explore checks four maps in Chrome, including navigation and camera input. The runner discovers maps from the scenario selector and reports missing screenshots if a new map lacks coverage in `scripts/qa/explore.cjs`. Both the approach and detail capture are centered near the map's origin. For complete terrain sweeps and model inspection use [art watch](art-watch.md).
- Compare images at the same viewport and on the same hardware. A mismatch in resolution, missing capture, or luminance standard deviation below 5 fails review. On a 192 × 108 sample grid, changes over 32 in any RGB channel count toward an 8% area threshold. Exceeding it fails the run and sorts the frame first. Inspect the full images to distinguish intended art changes, lighting variation and regressions. Small defects can slip through.
- Simulations play AI against AI on each map, starting with seed 2026. The default is eight seeds per map. Use `--seeds 1` to smoke test or up to 128 for a longer batch. Every battle checks finite unit state, completion and a JSON replay that must reproduce its final tick and hash. A hash change from a shared seed in the reference also fails the run. A dash indicates a seed without prior results. Review intended simulation changes before creating a new reference.
- Browser steps each have a three-minute deadline and individual battles get two minutes. The batch stops after eight hours of work. Check the exit code, `report.json`, and individual step logs. A failed step returns a nonzero exit after the other checks finish. Preserve failing evidence for triage and keep machine logs private.
