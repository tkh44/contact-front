# The Relief Column · Field trials

This workbench is an independent top-down client of the Contact Front simulation. It lives outside the game entry points. It supports no campaign saves, timeline changes, economy or replay export. Switching fields creates a new simulation and navigation cache. A development build needs the repo's normal Node dependencies.

From the worktree root, choose an output folder outside the checkout.

```sh
OUT="$HOME/Work/contact-front-story/current-trials"
node src/mapLab/build.mjs "$OUT"
node src/mapLab/verify.cjs "$OUT"
node src/mapLab/browser.cjs "$OUT"
```

Open the generated index.html directly. All scripts and art are embedded. The adjacent sim.cjs is for automated trials only. The browser harness uses installed Chrome, configurable via CHROME_BIN. For the studio’s sealed review, set LAB_URL to the full private address in your environment. Keep that address out of board posts and test output.

## Play

Select a formation, choose a destination by name or tap open ground, then start. Issue orders while paused to launch several groups together. A second order to the same team replaces the first. Pick an individual team to leave someone behind. Advance engages contacts en route. Move favors movement. Fire aims from the current position. Smoke spends a support call. Drag a magnified map to pan. The 1× control cycles through double and quadruple speed.

| Field | First test | Look for |
| --- | --- | --- |
| Orchard Vale | Lark to the wall. Bring Rook to the window. Scout the bend. Send the wagon. Hold the Junction for twenty clear seconds. | The first three lessons share a clock and grow from one team to six. |
| Harvest Plain | Take any two assembly areas simultaneously. Send a probe to attract the mobile reserve. | A player can choose which two fronts deserve the armor. |
| Bell Yard | Send Line to L, Watch to P, leave Brake at H. Send the car after the latch opens. Get the crew to S. | Going straight to dispatch without P requires a pair to reach T before evacuation. |
| Fort Veyra | Pull Line and Armor to B. Turn Armor and Guns through C into D. Leave Guns in D. Return Armor west as Line pushes up from B. | Hold A, B and D with friendly presence and no opposing teams. Losing B uncontested for 25 seconds ends the trial. |

## Scope

The research questions come from the studio's Two Bells design notes. A single controllable unit grows into independent groups as in [Marching and Fighting](https://standardof.net/age-of-empires-ii-hd/william-wallace-01-marching-and-fighting/). The opening changes the job on the same ground, informed by [Omaha Beach](https://www.gamepressure.com/companyofheroes/omaha-beach/zb5ae). The railway reuses a practiced dispatch decision with different stakes, informed by the [early salvage missions](https://www.gamesradar.com/homeworld-walkthrough/). The change of rhythm in [Outbreak](https://liquipedia.net/starcraft2/Campaign/Outbreak) informs the shift from quiet rail work to an active withdrawal. All layouts, objectives and stories here are original. No external game assets are required.

The esbuild alias applies only to this lab. It supplies local scenario and inland data to the existing movement, combat and spotting implementation. Lab code owns the objectives and scripted enemy responses. The worker, 3D client, skirmish AI and campaign outcomes remain outside this build. Ordinary victory by tickets or elimination is ignored. The movement cache uses the all-mobility blocking class for the broken perimeter and solid tiles for the center, since smoothing also checks building footprints. Keep each footprint inside the engine's broad phase and the count below 32. Fixed tiles are terrain proxies.

The fort tests a 640 m square inside the current map grid. Its dimensions are provisional. The larger estate will need new world limits, path and camera measurements. The railway compresses the two visits into one test, with a dispatch trigger and a patrol. The shortcut is represented by the required waypoint. District vehicles are visual cues. The court, stables and arsenal together stand in for continuous road control. Timing and enemy strength are playtest variables.

## What the checks establish

verify.cjs samples complete projected routes at one metre or less, checks zero speed along all four perimeter axes for representative rifle, tank and IFV teams, checks fort positions through a scripted run, and plays a winning sequence on each field with seed 2026. browser.cjs uses visible commands to check briefing, zoom, invalid keep clicks, queued movement, speed, the arrival of Rook and restart on desktop and emulated phone screens. These tests do not measure physical phone performance, long-session stability or human difficulty.
