# Two Bells

## Tactical campaign

The public [Two Bells campaign](https://contact-front-solo.tkh.workers.dev/two-bells/) uses the shared 3D battle renderer and simulation with a campaign-specific overhead camera, orders and HUD. Run `npm run build:site` to include it in the solo site. Serve `site/dist/assets` at the web root and open `/two-bells/`. The site includes the generated HTML, WebGL bundle and mission plates.

Run `node src/mapLab/release-check.cjs http://127.0.0.1:4761` against the assembled site to exercise all ten dossiers, live 3D targeting, mission completion and browser save recovery. For a terrain change, run the private review below, then `BASE=http://127.0.0.1:4761 node src/mapLab/plate-capture.cjs /path/to/review` against the new build. The capture uses the actual WebGL scene with a vertical camera and hides combat units. Check the generated WebPs and site coordinates against the plans before rebuilding. AGY drew the first Harvest Plain and Siversk overlays. All plans are illustrations and issue no orders.

Both routes have ten missions. File a victory from its report to keep the result and carry decisions into later missions. Reloading restarts the current mission. Restarting an earlier chapter replaces subsequent results on that route after confirmation. Practice has no effect on the log. The browser stores each route separately in local storage under `contact-front.two-bells.v1` and `contact-front.two-bells.v1.long`. Clearing site data removes this progress. The 3D campaign has its own saves.

## Run the private review

From the repository root, run `node src/mapLab/review-check.cjs` with dependencies installed and Chrome available. Set `CHROME_BIN` to override the Linux Chrome path. The command builds fresh files in a temporary directory, prints the directory path, runs the simulation and browser checks, and returns a failing status if any check fails. Open the generated `index.html#campaign`, `index.html#long`, or `index.html#wheel.24` there. The desk checks use emulated browser sizes. The six scripted journeys exercise the bundled simulator. They do not measure human difficulty or 3D rendering.

The review build is isolated from shipping saves. Its two routes use separate tab logs. Refresh starts the current mission again, keeping filed chapters when browser storage is available. An interrupted restart must keep the previous results. Keep generated receipts, screenshots and logs out of Git and public builds.


This workbench is an independent top-down client of the Contact Front simulation. It lives outside the game entry points. Completed missions can be kept in a separate tab log for review. The workbench has no access to production campaign saves, timeline changes, economy or replay export. Switching fields creates a new simulation and navigation cache. A development build needs the repo's normal Node dependencies.

From the worktree root, choose an output folder outside the checkout.

```sh
OUT="$HOME/Work/contact-front-story/current-trials"
node src/mapLab/build.mjs "$OUT"
node src/mapLab/verify.cjs "$OUT"
node src/mapLab/browser.cjs "$OUT"
```

Open the generated index.html directly. All scripts and art are embedded. The adjacent sim.cjs and journey.cjs are for automated trials only. For the full sequence open index.html#campaign, or use the Two Bells button. The sealed link takes the suffix .campaign. See the [campaign guide](#two-bells--linked-campaign) for practice, restarts and the route through all ten missions. The browser harness uses installed Chrome, configurable via CHROME_BIN. For the studio’s sealed review, set LAB_URL to the full private address in your environment. Keep that address out of board posts and test output.

## Play

Select a formation, choose a destination by name or tap open ground, then start. Issue orders while paused to launch several groups together. A second order to the same team replaces the first. Pick an individual team to leave someone behind. Advance engages contacts en route. Move favors movement. Fire aims from the current position. Smoke spends a support call. Drag a magnified map to pan. The 1× control cycles through double, quadruple and eightfold speed.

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

## Company trials · second build

The original Harvest results below predate the racecourse and reserve changes. See Open Country for the current comparison.

Choose the original roster or equal strengths of 14, 18, or 24 teams per side on Harvest and Veyra. The extra forces deploy on the map at the start. They commit on sightings, objective contact or a timed dispatch. A formation is a selection shortcut. Its teams still move and fight individually. The lab uses its own rosters, separate from the campaign's service record.

To try the wheel, leave Screen at B and pull Line there. Select Armor. Tap B, turn on Add waypoint, then tap C and D. Zoom in to check the individual paths. Switching formations ends waypoint mode. Undo order withdraws one pending instruction while paused. After a simulation step the order is committed. The briefing includes a collapsible comparison chart. Its selector only changes the chart.

```sh
node src/mapLab/company.cjs "$OUT"
node src/mapLab/measure.cjs "$OUT"
node src/mapLab/trials.cjs "$OUT" veyra 24 turn 8
node src/mapLab/trials.cjs "$OUT" plain 24 split 8
```

Run trials.cjs with field, size (0 for original), plan, sample count and optional duration in seconds. It writes one JSON record per battle. For the 400-second experiment use turn and stand on Veyra, split and hook on Harvest for all four sizes, then cover and sweep on Veyra for the three equal sizes. For the 500-second follow-up use turn and pincer on Veyra at 18 and 24. All use the same eight seeds, 2026 through 2033. Each plan is a fixed timed order list. Crossed counts the teams that made it south of the west arcade midpoint by 142 seconds. Blocked samples stable surviving teams with orders still north at 140 seconds. Held records sites visited under friendly control at one-second samples. End is the final set.

| Script | Original | 14 each | 18 each | 24 each |
| --- | ---: | ---: | ---: | ---: |
| Harvest split | 8 | 6 | 8 | 8 |
| Harvest east hook | 8 | 7 | 8 | 3 |
| Veyra wheel | 8 | 8 | 2 | 2 |
| Veyra stand | 7 | 6 | 2 | 4 |
| Veyra smoke | — | 5 | 0 | 3 |
| Veyra early sweep | — | 6 | 0 | 2 |

Entries are objectives completed out of eight by 400 seconds. Veyra stand and sweep each had one withdrawal at 24. All other incomplete trials were unresolved. At 500 seconds the wheel finished 2/8 at 18 and 3/8 at 24. The coordinated return with the guns finished 3/8 and 2/8 respectively. The extra time changes little. A human commander could respond to contact and switch plans. The browser uses a fixed 2026 seed.

All 144 Veyra cases including the longer follow-up stayed within the estate and outside the keep in every sampled tick. With both sides holding fire, the last of the nine withdrawing teams crossed the midpoint at 40.9 seconds at all three sizes. Some teams never crossed under fire. Retain the original fort for first play. Try 24 on Harvest. Before making a large fort the default, give players a clearer way to recognize and break a deadlock in the court.

The simulated step medians in the 24 per side tests were 0.40–0.54 ms across the original 400-second plans with four concurrent Node workers. The separate renderer probe runs 12 seconds at 4× and issues twelve formation selections in headless Chrome on a desktop. It measures animation callbacks and click dispatch to the second callback. Results depend on the host, scheduling and browser. These checks exclude input hardware, real display latency, a physical phone and the production 3D renderer.

## The Wheel · 1,440 m estate

Choose Fort Veyra, then **Estate**. The compact map is still available. Four 720 m quadrants share one continuous battle. A–D on the camera bar jump to a sector without issuing orders. The destination buttons and map labels issue orders. Fit restores the whole estate.

Start at the original strength. **Plot the retreat** sets up editable orders and pauses the drill when the switchboard calls the escort back. Try 4× or 8×. During the pause, choose who can take A while somebody stays at D. Manual play skips that pause. Keep a team at the stables. The route closes after 60 continuous seconds of enemy-only occupation there. Hold D for 15 continuous seconds to trigger a real return order to the escort. Take A, B and D together to win. The fort has no time limit in the trial UI.

The move that pays off at 24 is expensive at 18. The larger enemy has a second armored group. You can spot it moving toward the west side. Leave Reserve at B to meet it. When the second group is absent, that same reserve can help take the arsenal. Scouts, smoke and a choice of direct or sheltered avenues remain available. The northern road is faster but crosses two anti-armor positions.

### Checks

The first estate study below predates the three additional vehicles. Its win counts are historical. Use The recovery section at the end for the current orders and results.

```sh
node src/mapLab/estate-check.cjs "$OUT"
node src/mapLab/estate-play.cjs "$OUT"
node src/mapLab/estate-trial.cjs "$OUT" 24 guard 8 2026 900
```

The check samples all four boundary lines at 1 m, samples the keep, and follows 468 legal start/destination combinations for rifle, tank and IFV at 0.5 m or finer. In a separate no-fire drill the two tanks reached B in 87 and 94 seconds and completed the lap in 401 and 422 seconds. The attached engineer needed 1,348 seconds to complete it. Movement is independent. Select individual teams to keep the engineer behind. The drill uses the lab's victory override since the underlying skirmish clock can end an unattended movement test prematurely. The checks also interrupt and resume the two mission clocks. estate-play.cjs plays a complete original-strength battle with the controls at desktop and two emulated mobile sizes.

estate-trial.cjs accepts size, plan, run count, starting seed and cutoff. Eight runs per table cell use seeds 2026–33, a 900-second cutoff, and the same simulation as the browser. Wheel sends Reserve with the flanking force. Guard detaches it to B. Stand holds A and sends armor straight across the gallery. The scripts make follow-up orders based on time, presence and the recall. Plot the retreat supplies opening orders only. The user decides how to finish.

| Objectives completed by 15:00 | 14 vs 13 | 14 each | 18 each | 24 each |
| --- | ---: | ---: | ---: | ---: |
| Wheel | 8 | 6 | 4 | 1 |
| Guard | — | — | 2 | 8 |
| Stand | 5 | 5 | 2 | 0 |

Of 80 battles, seven ended in withdrawal, all in the 24-team wheel with no extra guard. Other unfinished games remained live at cutoff. At 24 the median casualty count fell from 54.5 to 28 with the guard. On the original roster the median successful direct assault took 196 seconds, against 377 seconds for the wheel. The design supports either approach. These are stress tests and a basis for human review.

### Engine boundaries

world.js replaces only the lab bundle's imports of mapData from game modules. It supplies the estate’s symmetric limits and clamps. The ordinary game module still owns the other four fields and the terrain functions. The estate uses exactly 32 buildings including 16 keep segments and four corner ruins. One extra building would exceed the simulation’s 32-bit mask. A production port must address that limit, verify setup zones, placement, collision, visibility and camera behavior, and remeasure the enlarged route cache in the 3D client. The illustrated breaches sit over impassable terrain. Paving, troughs, garden beds and fences are landmarks. Buildings and designated groves govern collision and cover.

The call to the escort depends on uncontested presence at D. A separate switchboard building, route-specific road closure and campaign saves remain production work. The updated trial passes the tractor return to Laurel Gate in memory. The east patrol reacts to contact and timing. There is no dedicated tower observer. The first prototype’s target duration of 25–35 minutes needs re-evaluation with people. Avoid lengthening the mission by slowing the tanks.

## Bell Yard twice · Upper Ward and the Night Shift

Choose **Bell Yard → 05 · Day shift**. Read the shift roll. Leave Brake at the brake house, send Line to L and start. The line works both ways. A single survivor can set L then return to H. Decide whether to wait for Watch to wedge the parcel gate at P. Dispatch the six patients when both bells sound. Read the receipt, then return at dusk. The car is gone. The crew who sent it are still up the hill.

At night try sending one pair to W, adding T and S as waypoints. Play to the first arrival, call in the guard and inspect or amend the queued orders before resuming. Alternatively see how far everyone gets through P. The door is a physical obstacle when shut. The searchlight sweeps on a 36-second cycle. The counter describes the gate, so a dark gate does not guarantee a dark approach. A patrol follows the last sighting for 26 seconds. Read the tickets at the bus. Retry night restores the departure roll. Starting a fresh day or reloading the page clears it.

The short trial remains available. The linked version transfers the six identities, injuries, health, ammunition and wedge through a receipt held in the page. The pairs regroup and recover morale between visits. The game’s sight and combat still run under the lamp. The lit area controls pursuit and fire discipline. The painted night overlay is a visual aid. Production needs a lighting and stealth pass, two intervening missions, a campaign handoff, and decisions on how much of the patrol clock a player can see.

### Reproduce the checks

```sh
node src/mapLab/shift-check.cjs "$OUT" --all
node src/mapLab/shift-trial.cjs "$OUT"
node src/mapLab/shift-play.cjs "$OUT"
```

The first check exercises solo operation, invalid receipts, a routed straggler, collision through the gate or round the end of the wall, then all 63 nonempty survivor sets with both gate states. It verifies the drainage walk with injuries, the fare-box ending and retry. The second compares fixed orders on seeds 2026–33 after a real day dispatch with the gate open. The last uses visible browser controls, reads the roll, receipt and tickets, and retries from the receipt at 320, 390 and 1440 px. The narrowest run uses reduced motion.

| Night plan | Six home in eight runs | Patrol alerted | Median seconds to finish |
| --- | ---: | ---: | ---: |
| Straight to S | 3 | 8 | 134 |
| Wait 30 seconds, P then S | 8 | 8 | 159.5 |
| Line draws the patrol | 7 | 8 | 156.5 |
| W, T, S | 8 | 0 | 232 |

These scripts measure one fixed patrol pattern. A memorized delay can beat it. Human review should test whether first-time players can read the gate, reason about coverage and recognize the value of waiting for Watch before the car goes.

## Last Post · return to Orchard Vale

Choose **Orchard Vale → 10 · Last Post**. The camera pulls back from the street in First Light to the full 960 × 640 m valley. The same low wall allows the driver to see the bend. To see a specific railway shift in the ending, finish the linked night and use **Read the tickets → Take these tickets to 10**. A standalone visit leaves the passenger count unspecified.

**Try it in five minutes.** Choose a road. Plot the screen, go to 8× and start. A track hit pauses for a decision. Send engineers to repair under fire or leave them in place and resume. Use smoke to protect a repair. When the road is clear, send both ambulances. When the bus arrives, wave Six through. Once she is in, find the farthest guard and bring them in. Read the ending.

**Try it again with a different departure.** Before giving the first order, open Departure roll. The last guard at the pass becomes the first team on the road home. Choose whether Pine and Saw walk ahead or accompany the bus. Two locals, those two escorts, two valley teams and the eighteen returning teams form three commands of eight. A missing unit leaves its slot empty. The combat roster and the passenger roll never share slots.

**Make your own screen.** Gate guards the wall. Orchard can take the mill for early warning or work round the side. Road screens the chosen route. Set destinations for incoming teams separately. Without an opening plan the main column musters at A. Use individual orders to split the commands. Changing the traffic lane leaves existing combat orders alone. Keeping a team at W counts as covering the receiving yard. A lone team can secure the road and then move to the wall. A hostile return cancels that clearance.

**Let go.** Once Six is through, the objectives disappear except for P. Recall orders survive momentary panic. Explicit individual orders replace the recall. Engineers already back in the yard can go back out to a damaged vehicle. The trial ends on the last living guard, an uncontested loss of the receiving yard for 25 seconds before Six gets in, elimination or a full rout. An immobilized crew with no surviving engineer outside or in the yard can also lose the attempt. Retry from column linkup or bus arrival. Each checkpoint replays the actual decisions up to that point into a new battle, in memory.

### Checks

```sh
node src/mapLab/last-check.cjs "$OUT" --all
node src/mapLab/last-play.cjs "$OUT"
node src/mapLab/shift-play.cjs "$OUT" --through
node src/mapLab/last-trial.cjs "$OUT" Rcover 8 2026 1 650
```

last-check exercises wheel clearance, 0–2 early escorts, reversed departures, absent units, interrupted closure, a lone survivor, a panicked guard, a full rout and a split dispatch. The 385 m and 671 m marked roads plus the 46 m queue pass a 6 m wide sample every 25 cm with a 50 cm transverse step. Along the nearby foot cut at z 62 the wheeled multiplier is zero from x 53 to 95. In 176 staggered convoy tests Ward 7 arrived ahead of Ward 4 in 45. The bus follows the second arrival. The same test checks a real combat victory, arrival identities, separation, the contents of both retries and the integrity of the previous attempt.

last-play uses Chrome with visible controls and optional width arguments. At 390 it drives the rear route and retries linkup. At 1440 it drives the Junction and retries the bus. The 320 run uses reduced motion. The linked run starts at Bell Yard, carries three names marked missing to the post office, and checks the closing scene. These checks are separate from human playtesting.

last-trial accepts plan, count, first seed, early escort count and cutoff. Here are eight runs per row on seeds 2026–33. Every script uses Plot the screen, sends engineers as needed, signals when clear and recalls after Six. The cover variant also orders the Orchard teams back to W at 02:32. A finish is a victory within 650 simulated seconds. Casualties are the engine counter across all runs. Time is the median over wins.

| Road | Early walkers | Orchard returns to W | Finished | Lost | Still live | Median casualties | Median seconds |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| J | 0 | No | 5 | 2 | 1 | 28.5 | 510 |
| J | 1 | No | 6 | 2 | 0 | 15 | 397 |
| J | 2 | No | 5 | 3 | 0 | 14.5 | 350 |
| J | 1 | Yes | 7 | 1 | 0 | 15.5 | 375 |
| R | 1 | No | 2 | 2 | 4 | 14 | 443.5 |
| R | 0 | Yes | 2 | 6 | 0 | 19.5 | 440 |
| R | 1 | Yes | 7 | 1 | 0 | 13 | 428 |
| R | 2 | Yes | 7 | 1 | 0 | 13.5 | 389 |

At seed 2029 the Junction cover plan got all 24 teams in. The rear road is sensitive to the timing of the withdrawal and how many walkers were sent early. The extra distance can buy an opportunity to regroup or cost the player the wall. The scripts do not adapt to an unexpected blockage.

### Limits before production

Departure roll stands in for mission 09. Incoming units have trial equipment and health. The escort choice still needs the cost of removing those people from Laurel Gate. Contact Front simulates the battle. Civil traffic follows fixed safe legs and checks the next road at a shelter. Units do not physically collide with the ambulances and enemy fire cannot damage the patients. Final traffic, passenger history, handling an abandoned hull, replay compatibility, the 3D camera, controller and physical phone tests need work. The current duration is far below the proposed 25–35 minute chapter. Time human runs including decisions and compare them with the 09 withdrawal before expanding this map.

## 01 · First Light

Choose **Orchard Vale → 01 · First Light**. Move Lark to W and start. The camera follows events until you move it. Use Follow action to rejoin. There is no lesson break or scene reset. Lark keeps every spent round, injury and order. The first wall is also the lookout for District Six at the end of the campaign.

* **Two teams.** Put Rook and Lark by the apple tree, or have Rook smoke the window. Watch the quiet interval. Losing sight, breaking or pinning the crew for four seconds opens the lane. Killing the gun crew, forcing abandonment or exhausting its ammunition also works.
* **Four teams.** Send Finch to the ditch. Move Bison to H, then use Add waypoint for S. A screen can also get the wagon through, leaving a gun in play.
* **Six teams.** Signal as soon as the bend is clear. Kestrel and Ember join immediately, giving you twelve seconds of free command before the surveyors put the sign up and the enemy reserve comes in. Contest the approaches or put smoke on J. Hold the Junction for twenty continuous seconds. Read the dispatch slip. Try the fight again from White sheets or The Junction. Each retry reconstructs the actual roll and state from orders in this tab.

### Checks

Run after building the lab. The play check uses installed Chrome, visible controls and real elapsed time. Set LAB_URL to the private base review link to check a hosted build. Keep that link off the board. A withdrawal exercises the direct retry and reports a failed run.

```sh
node src/mapLab/light-check.cjs "$OUT"
node src/mapLab/light-play.cjs "$OUT" 390 320 1440
node src/mapLab/light-trial.cjs "$OUT" scoutcoverpush 64 2026 450 vary
node src/mapLab/light-trial.cjs "$OUT" mistpush 64 2026 450 vary
```

light-check covers 15 routes, road clearance, both sightlines, interrupted timers, incapacitation, duplicate signals, last-tick contest, elimination, the continuity of unit references and two exact retries. It compares health, ammunition, suppression, waypoints, terrain damage, smoke and battle statistics.

Both scripts below send Bison through the hives. They order the first five teams to J at dispatch plus a reading delay and repeat every 45 seconds. Each run varies the four decision delays over 0–15 seconds independently of combat randomness. Seeds 2026–2089, cutoff 450 simulated seconds. The first plan also scouts the ditch and smokes J two seconds into the assault. The second uses smoke at the mill. Casualty medians include every run. Other medians include wins alone. The last column measures the fraction of each win from dispatch to the end, including any subsequent losses.

| Plan | Won | Withdrew | Still live | Seconds | Casualties | Seconds after dispatch | Share after dispatch |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Apple tree and scout | 54 | 8 | 2 | 156 | 3.5 | 78 | 51.4% |
| Smoke at M | 57 | 4 | 3 | 116 | 0 | 45 | 40.2% |

### Before production

Moving the final two teams up to wagon dispatch gave more time for free command. The script can still finish in two minutes. Check first-time player decisions and the value of smoke before sizing a 13–18 minute chapter. The bus, survey wagon and exit tankers are staged traffic. They do not take damage. The Junction fight uses live simulation. Test the camera on a physical phone, keyboard, controller and Safari. Checkpoints and the dispatch slip are temporary. There is no change to campaign saves.

## 02 · The Fuel Run

Choose **Saint Anne**. The church clock is upside down in the lead driver's mirror. He can see the depot roof from the ditch. The two other trucks are at the Fork. All three are live, unarmed fuel vehicles using the existing Broken Axle roads, damage, driving and pump logic. The altered starting positions, escort, patrol, recovery and end conditions belong to this trial.

**Follow the branch from the book.** At rest, choose Recover tanker. Send Lark to West Depot. Send Finch to the Cottage under the white sheets, then Otter and Kestrel to East Silos. Give Two the east road. Start. If Spanner falls back, order recovery again when the crew steadies. Let Lark get close before releasing One at about 01:30. If you lose a load, dispatch Three along the safer route. Try each quartermaster decision on a separate run.

**Take a different risk.** Send Finch to the Cottage, the other three escorts east and both mobile trucks after them. Can you break the patrol before the flares? Or send Lark to the bend, everyone else except Spanner to West Depot, and wait until about 01:25 before dispatching Two and Three west. You can pass the first tanker. The driver's entry in the closing report will say whether he still needs a tow.

**Watch the road.** A blue objective stays yours until threatened. Drivers wait for the Fork and the bend, then commit. Hold stops a driver. Before commitment you can send them the other way. Use Road report to see which stop is closed. The red line is an estimate from the last patrol sighting. At x 221 a steady patrol can signal a carrier from the east. Both travel across the map. Pause to reorganize. An 18-second pump keeps partial progress under attack. The second receipt buys a carrier at Siversk or scouts and a generator for the mountain service. If the rest of the convoy is irrecoverable, a single receipt forces a foot crossing. No remaining delivery and no receipt means withdrawal.

### Checks

```sh
node src/mapLab/anne-check.cjs "$OUT"
node src/mapLab/anne-play.cjs "$OUT" 390 1440 320
for plan in east split cover west west85
do
  node src/mapLab/anne-trial.cjs "$OUT" "$plan" 24 2026 0 420
done
for delay in 30 60 135
do
  node src/mapLab/anne-trial.cjs "$OUT" east 24 2026 "$delay" 420
done
```

anne-check tests 25 escort destinations and all five truck centerlines at intervals up to 25 cm with 1.7 m building clearance. One has 258 m left. Two and Three drive 458 / 480 m west or 443 / 465 m east. It tests a suppressed repair, a panicked retreat followed by a fresh order, staging and changing roads, 32 combinations of road control with no escort, a closed pump at 60 ticks, release at 540, handover, one-load and dry endings, both spending decisions, the patrol signal, its interception and a replay from approach with the original battle intact. The browser check uses the visible controls for the three different roads and retries. To target the private review, set LAB_URL to its base link without a map suffix. Keep it private.

### Timing comparison

Each row uses seeds 2026–2049 and a 420-second cutoff. A live run still has a possible delivery. Fixed scripts do not adapt when the original plan stalls. Medians include both full and one-load finishes. The two split plans divert Three to an open western bend or east after a loss. The other plans leave One in the ditch even if their two drivers are lost. Intact means no destroyed hull at a two-load finish.

| Plan | Two | One | Still live | Intact | Median seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| east · immediate | 24 | 0 | 0 | 24 | 124 |
| east · wait 30 s | 3 | 0 | 21 | 3 | 153 |
| east · wait 60 s | 13 | 0 | 11 | 13 | 184 |
| east · wait 135 s | 15 | 0 | 9 | 15 | 258 |
| west · together | 3 | 0 | 21 | 3 | 193 |
| west85 · escort leads by 85 s | 24 | 0 | 0 | 24 | 233 |
| split · Kestrel west, send One upon repair | 19 | 5 | 0 | 6 | 165.5 |
| cover · Kestrel east, One waits until 90 s | 21 | 0 | 3 | 13 | 164 |

Of the tested east runs, the 30-second delay was the riskiest. A much later assault can engage the defenders before the trucks arrive. The early east rush is very reliable and the 30-second penalty is steep. Test whether first-time players can read the danger in time. The short run times still fall below the proposed 10–15 minutes. The signed choice changes the river assignment and the receiving shelter in this tab. A retained objective can support a driver after the last guard falls. The trial does not predict future losses, clear a physical wreck or tow an armored escort. Test field readability, hardware controls and Safari before production.

## 07 · Break the Line

Choose **Laurel Gate**. Before giving an order, open **View from dawn**. First you go east. Tomorrow you have to drive through the same rubble going west. The paired surveys show the actual battlefield with its current craters and buildings. The visitor lodge is the long roof in the Citadel. Preserve at least 180 of its 360 points for an aid station. Everyone waiting below the platform remains sheltered either way.

**Try the two flanks first.** This optional plan leaves Gate under the arch, sends Highline around the north via Y bridge and brings Mynatt up past the old mill. Reserve takes the carriage road toward the Citadel. Both opening plans include smoke west of the arch and one air strike against the road gun. All five commands can be changed or split into individual teams. Use the second strike with care. Guard A and C together for 45 continuous seconds. A single contest resets the clock.

**Try the main road next.** Highline goes to the arch. Mynatt cuts in via the shoulder. On the default seed, the road push blows the roof off the lodge. Read Orr’s correction at the end of the battle. Retry the arch or, if the second gun got far enough, go back to its journey through the pass.

**Change the briefing.** Field orders lets you replace Crane’s mortar with a breach team. Crane then moves toward the arch while Post brings anti-armor weapons to the inn. The practice selector is available before the first estate victory. Afterward, Field orders uses the actual Veyra return and offers an explicit practice override. With none disabled, a second gun leaves the Citadel on first contact. With one disabled it waits for the column to reach the stone bridge. With two or three disabled it stays behind the lodge. A hit on the moving tractor can take the gun out of the battle. The moving gun uses an unarmed recon vehicle for the tractor. The gun itself leaves the active roster until deployment and cannot fire or take a separate hit in transit.

### Evidence

```sh
node src/mapLab/gate-check.cjs "$OUT" --all
node src/mapLab/gate-play.cjs "$OUT" 390 1440 320
for axis in wings road
do
  for disabled in 0 1 2
  do
    node src/mapLab/gate-trial.cjs "$OUT" "$axis" 8 2026 "$disabled" mortar 600
  done
  node src/mapLab/gate-trial.cjs "$OUT" "$axis" 8 2026 1 breach 600
done
```

The lab imports the game's real park terrain, navigable grades, crossings, fieldworks and six starting garrisons. pass-rules.js replaces the skirmish victory and reserve script only in this isolated build. The defenders on Highline cover the eastern slope. Movement orders aim outside the occupied lodge and shoulder bunker, inside their objective circles. Strike orders keep the original target. The automated checks project 320 approaches across two rosters, check each attachment, the half-health boundary, interruption on the last tick, elimination, all four tractor counts, gun deployment and interception. Three full battles replay the first uncontested arch and compare the resulting dawn record. One also restores the moving gun before unlimbering.

For each row the opening orders run once without further intervention. Seeds 2026–2033. The cutoff is 600 simulated seconds. Unfinished runs were still live. Aid counts are victories with a lodge at half strength or better. Time and remaining team medians use victories. Casualty medians include all eight attempts.

| Plan | Disabled | Crane | Wins | Aid | Median seconds | Casualties | Teams left |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| Road | 0 | Mortar | 5 | 1 | 205 | 15.5 | 16 |
| Road | 1 | Mortar | 4 | 1 | 216 | 17.5 | 18 |
| Road | 2 | Mortar | 4 | 0 | 209 | 16.5 | 18 |
| Road | 1 | Breach | 4 | 1 | 216 | 19 | 18 |
| Flanks | 0 | Mortar | 5 | 3 | 188 | 2.5 | 19 |
| Flanks | 1 | Mortar | 6 | 4 | 210 | 1 | 19 |
| Flanks | 2 | Mortar | 5 | 4 | 213 | 12 | 19 |
| Flanks | 1 | Breach | 7 | 5 | 220 | 1 | 19 |

The two flanks preserve the lodge in 16 of 32 attempts. The road does so in 3 of 32. Both plans make the opening very short relative to a 20–30 minute first play. Try human attempts without either plot, measure how much control the two plans leave the player, and check if the main road needs a stronger advantage. The Citadel gun can also make the closing fight harder when the tractor stays behind.

### Handoff to 09

The successful assault snapshots all buildings, posts, shell holes, eighteen named teams and the enemy infantry shortfall. Crane and Post return to district command. The snapshot stays in the tab. The defense removes stale garrison occupants before deploying. No production save, replay, live campaign or controller change. Hardware phone and controller checks remain.

## 09 · Right of Way

Open Laurel Gate → Right of Way for a fresh defense, or finish Break the Line, read Orr’s correction and keep that ground. A Bell Yard return can happen in between. In practice this is a chain within one open page. Reloading clears practice and restores the campaign log if present.

The lodge is now on the left and the road runs west. Yellow marks the mail cut and blue continues to the trunk exit. Picks leave real gaps. Choose two foot teams and send either, both or neither early. A late escort fights until the two ambulance plates are in and can be lost. Plot defense sends Bridge to the arch and Town to the stripe. Edit orders before starting. Send Ward 4 and Ward 7 together, release any late escort, then send District Six. Drivers wait together under cover if the line closes. The first ambulance past the stripe puts the western group on the road.

Once Six calls in, pick a guard for the last lorry at L and recall everyone else to X. Or walk everyone out and see who gets there last. An explicit move takes a team off recall. Engineers can come back from X or the lorry to repair a hull. The driver waits for all the others. Try it again from either plate call.

**A useful comparison**. Plot both flanks in 07, keep Pine and Saw as the two early walkers in 09, put Heath on the last lorry and try Junction with Hold the wall in 10. Then repeat with Reed and Tern as the escorts, only Tern sent early. Try the rear road with Hold the wall. Tern covers the orchard and Reed arrives with the bus. The choices change the strength and timing of all three wings. No extra units appear to replace a loss.

### Checks

Run from this directory with a separate output folder. The browser runner uses an installed Chrome. Width 390 starts at dawn and tests the retry. Widths 320 and 1440 play three battles, from the pass assault to the final sorting room.

```sh
node build.mjs "$OUT"
node right-check.cjs "$OUT" --all
node right-play.cjs "$OUT" 390 1440 320
node right-trial.cjs "$OUT" wall 8 2026 2 wings 660
```

The checks sample 1,265 points on the two roads with four metres of clearance around solid footprints. The gateway roof is passable. They also exercise 20 × 8 team routes, all 480 team and timing combinations, shelter release, 24 m vehicle spacing, arch loss on tick 750, returning an engineer from the lorry, two exact checkpoint restores per column and three linked victories. A choice check covers acceptance and the opening roster. It does not imply a victory.

### Balance notes

Each row uses eight dawn seeds from 2026 through 2033, the first available signal, Heath on the lorry, immediate recall and engineering help when available. For linked starts the approach is fixed at seed 2026. No further player orders. A live battle after 660 seconds is recorded as open. Losses are median personnel casualties across all eight runs in 09.

| Approach | Defense | Early walkers | Won | Lost | Open | Losses |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Fresh | Stay put | Pine | 3 | 0 | 5 | 27.5 |
| Fresh | Reinforce | Pine | 8 | 0 | 0 | 3 |
| Fresh | Reinforce | Pine, Saw | 8 | 0 | 0 | 3 |
| Fresh | Reinforce | Reed, Tern | 8 | 0 | 0 | 4.5 |
| Flanks | Reinforce | Pine, Saw | 8 | 0 | 0 | 6 |
| Flanks | Reinforce | Reed, Tern | 8 | 0 | 0 | 5.5 |
| Road | Reinforce | Pine, Saw | 5 | 1 | 2 | 6 |
| Road | Reinforce | Reed, Tern | 7 | 0 | 1 | 6 |

The road start exposes two different problems. At 2027 the arch was empty. Someone must go back. At 2031 two tracked vehicles needed help and the last team got out at 745 s. One is a decision, the other a delay. Time the wait with players before shortening either.

### Carry into Last Post

On 2026, with Pine and Saw early, the flanks left 22 teams for the finale including locals. The road left 20. The mill screen brought 21 and 14 home respectively on Junction. Hold the wall brought all 22 and all 20 home. The Tern-only early run lost the yard on both default screens. The rear road with Hold the wall brought 19 of 21 home. The opposing force and its arrival times are identical across the opening plans for a given route until the first ambulance triggers the riders.

07 contributes actual buildings, field posts, craters, troop losses and wounded team members. Night crews replenish ammunition. Two enemy personnel per lost enemy foot team are deducted from the fresh western column, down to two per team. 09 passes surviving soldiers, HP and ammunition to 10, in actual departure order reversed. The practice roll remains available. Disabled components, suppression and other transient states do not carry. Passenger traffic is scripted and protected. Physical phone testing, extreme depletion, player timings, persistent campaign conversion and the production map renderer remain open.

## 04 · Across the River

Choose **Siversk** for a separate trial. Open **Field orders** to try either branch. To bring a signed receipt, finish Saint Anne, make the fuel decision and inspect the crossing. The practice selector keeps a copy of the original assignment while the tab stays open.

| Saint Anne order | Assigned site | East wing | Receiving room |
| --- | --- | --- | --- |
| Second carrier | Steel Span | Two carriers and two rifle teams | Hand lamp |
| Scouts and generator | Rail Trestle | One carrier, two rifles and a scout | Lit windows |
| One load | Rail Trestle | One carrier and two rifles | Hand lamp |

**First call.** Play Crossing first. One wing stops on the crossing and the others approach the Flats. At the first capture the telephone rings through to one site and the simulation pauses. Study the market order. The opposing reserve has to cross the intervening ground. Dust at the bakery means someone actually reached the turn. Keep the crossing or meet the reserve there. If you leave it open the enemy can cut your line. Only the control markers tell you what is secure. A dashed red route is a report of orders, with no extra spotting or targeting privileges.

**Try it in reverse.** Choose Flats first. On the armor order the two vehicle wings bypass the center on the pontoon and the western wing climbs out of the ford. When Sava calls, click Center → S to send the center back to the span. On the rail order hold Rail at the farm until Sava calls. Give Rail → T, resume and see how long the reserve takes to turn. Both buttons issue ordinary editable orders. Retry call restores the actual first capture, including any pending enemy orders. Listen to Exchange after victory, then answer Bell Yard. If you sent the generator, look at the receiving shelter on both visits. It lights the room but cannot mend the winding gear.

### Checks

```sh
node src/mapLab/river-check.cjs "$OUT" --all
node src/mapLab/river-play.cjs "$OUT" 320 390 1440
node src/mapLab/river-trial.cjs "$OUT" lamp flats 8 2026 525
node --test src/game/campaignRelief.test.cjs
```

The review uses the original Siversk geometry, crossing restrictions, seven capture areas, buildings, earthworks and control rules. The active test is the existing relief condition. One team may move off a captured site and take the other. A single enemy on a blue site blocks victory, including infantry in qualifying cover. The pontoon, ramp, grain yard and optional farm never replace the assignment. Older campaign objectives and saves remain untouched.

The simulation checks cover 308 legal team-to-location route previews across three orders, both capture sequences with exact retries, hostiles in friendly territory, victory on the first qualifying tick, one survivor, rout, farm and a real counterattack at tick 2,289. The browser test takes a signed carrier or generator order through the visible controls, tries the one-load branch, restores the signed order, reaches Exchange and confirms the light at Bell Yard by day and at night.

### First-pass balance

Eight seeds per row (2026–33). The two plans run at default simulation speed in simulation time. At a Flats-first call the script sends Center to S or Rail to T. No other intervention. A fight still active at 525 s is recorded as open. Loss medians include all eight starts and time medians include wins only.

| Order | First capture | Wins | Open | First site interrupted | Personnel lost | Vehicles lost | Seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Carrier | Span | 8 | 0 | 0 | 4.5 | 1 | 174 |
| Carrier | Flats | 8 | 0 | 0 | 6 | 2 | 215.5 |
| Generator | Trestle | 4 | 4 | 5 | 23 | 1 | 127.5 |
| Generator | Flats | 8 | 0 | 0 | 7 | 1 | 181 |
| One load | Trestle | 5 | 3 | 3 | 4 | 1 | 119 |
| One load | Flats | 7 | 1 | 1 | 6.5 | 0.5 | 177 |

The printed run sends the generator uphill. Try the Flats first, then repeat with the rail attack. Check whether the bakery route is legible and whether the player can recover the trestle after sending a wing away. The small sample is a tuning signal. A close check on 2029 found the enemy reaching the captured rail crossing. Test how long a human needs, especially on the slower flanks. Scripted completion times are well under the book’s 16–22 minute budget. The farm is an end-of-battle report only. The driver waits for vehicle clearance in the story. No separate bus simulation or cross-battle logistics for this section yet. The shelter has a visual and narrative change only. Physical phone testing remains.

## Open Country · 03 at Harvest Plain

Take two uncontested circles at once. Try Battle plans → Once round and inspect the white rail on the far side of the grandstand. Infantry go straight in. Armor gets its own four waypoints. Posts fall where vehicles hit them. The racecourse is scenery over the existing ground, with no speed bonus or collision penalty. A, B, C and D only appear on the later fort map. Here W, N and E are the assembly areas. R, K, Q and G are optional landmarks.

Before plotting orders use Deploy wings to move a whole formation into the blue strip. The nine stakes help with touch placement. An order that would put one team on occupied ground, on an obstacle or outside the strip moves nobody. Undo position reverses moves in order. After giving orders, undo those first.

For the feint, draw the enemy to W. The battle pauses on their first order. Read where the dust is headed and choose Turn east. West drops smoke if available. Center leaves through the copse. The other wings make for N and E. You can also continue west, issue replacement orders or retry from the first signal. A second reserve answers the next incursion at 18 teams. A third covers the remaining objective at 24. Arrival requires physical movement.

Victory writes the district roll and shows the back of the race card. Continue to Siversk with the signed tanker allocation if present. Opening Last Post in the same tab now takes Finch and Wick from the farm track with the personnel they had on departure. Ammunition is replenished. A missing team is relieved by Linnet or Sedge. The roll survives map changes in the tab until replaced by another victory or the page is closed. The game save stays separate.

### Reproduce the field tests

From src/mapLab with OUT set to a directory outside the tree, run

```sh
node build.mjs "$OUT"
node harvest-check.cjs "$OUT"
node harvest-play.cjs "$OUT" 320 390 1440
for n in 0 14 18 24; do
  for plan in split ends ride draw forward; do
    node harvest-trial.cjs "$OUT" "$plan" 8 2026 "$n" 440
  done
done
```

Victories by 440 seconds. Each cell uses eight fixed starts, seeds 2026 through 2033. Every unfinished trial counts against the plan. Forward moves Center to the first stake before executing the feint.

| Opening | 12 | 14 | 18 | 24 |
| --- | ---: | ---: | ---: | ---: |
| Split the line | 8 | 6 | 2 | 8 |
| Leave the highway empty | 4 | 4 | 4 | 7 |
| Once round | 7 | 7 | 8 | 8 |
| Draw them west | 3 | 0 | 3 | 4 |
| Forward | 1 | 3 | 2 | 4 |

At 18 the ride won all eight but took a median 215 seconds with median losses of 23.5 people. At 24 the two feints both won four. Starting forward cut median winning time from 222 to 193 seconds. Median personnel losses across all eight rose from 20.5 to 32.5. Keep forward deployment optional. Try a human-controlled feint at 14 before tuning the reserve or teaching it as the recommended opening. An early probe without armor stalled outside the circle. The default uses two wings.

The six retry checks cover both feints on the review seed and the racecourse at every strength. They compare positions, personnel, ammo, contacts, orders, broken rails and final control, then read the muster at Last Post. Browser checks use the visible controls including a failed placement, undo, retry, the race card and the farm roll. Remaining work includes human timings, signaling the cost of a feint and a full campaign sequence through the intervening missions.

## The recovery section · 06 into 07

Recommended first visit at 18 per side. Open Fort Veyra → Estate → Battle plans. Choose the three report pauses. Plot the retreat. Try 4× or 8× and use the A–D camera controls to follow the withdrawing line and the first engine. At the recall, try **Include Reserve**. Line, Reserve and any Mobile wing push for the court. Screen holds B and Armor keeps D. **Line to A** leaves Reserve behind. At 24 teams Mobile also returns from the east. You can edit the orders or choose teams yourself. The switchboard pause occurs on any plotted opening. Free play runs without automatic stops. Retry can return to the first withdrawing formation at B, the arsenal alarm or the recall. Replaying orders is local to this tab.

A rubbing of the hoof answers the question at the racecourse. Read orders at victory to see the return and open Laurel Gate with it. Field orders can change attachments without discarding the tractor record. A practice count is available for comparisons. Restore Veyra return switches back.

### Contact and escape

Three unarmed vehicles join the defenders in addition to the fighting strength. They use the same wheeled vehicle class as the recovery tractor in 07. They have no ammunition, hold fire and cannot hold an objective for either side. The stolen carbon copy shows their initial bays. The map stops tracking a moving vehicle once sight is lost. The status strip gives the intercepted dispatch reports.

* An approach within 305 m of the arsenal center, an explosion within 330 m or damage to a tractor sounds the alarm. The first leaves immediately. The other two depart 45 and 90 seconds after the alarm. A strike on bay one risks warning the rest.
* Routes converge at a covered service ramp inside the east wall. A tractor must come within 12 m of the mouth to escape. No unit crosses the perimeter. A wreck, abandoned vehicle, immobilized axle or routed crew counts as stopped.
* The switchboard stops only parked tractors. The last moving driver must reach the ramp or be stopped. Guard all three yards until the issue is settled. A player never has to visit C. The direct northern attack is legal.
* Each serial, departure tick, resolution tick, health and outcome travels to 07. The first surviving vehicle takes the tow, with the same hull health. Zero stopped sends it on contact. One stopped delays it until the bridge. Two or three keep the second gun at the Citadel. The crew, visibility and component state are reset at the new field. The second gun still fights when stationary.

### Current evidence

From src/mapLab with OUT set to an external directory, run

```sh
node build.mjs "$OUT"
node estate-check.cjs "$OUT"
node wheel-check.cjs "$OUT"
node estate-play.cjs "$OUT"
node wheel-play.cjs "$OUT" 390 1440 320
for n in 0 14 18 24; do
  for p in relay north; do node estate-trial.cjs "$OUT" "$n" "$p" 8 2026 900; done
done
for n in 18 24; do
  for p in leave simple; do node estate-trial.cjs "$OUT" "$n" "$p" 8 2026 900; done
done
for n in 0 18; do
  for p in relay_1 relay_23; do node estate-trial.cjs "$OUT" "$n" "$p" 8 2026 900; done
done
```

Each cell counts completed objectives at 900 seconds or sooner in eight fixed trials, seeds 2026–33. The scripts call the same opening and return actions as the interface. The four openings and returns below produced 52 wins, 9 withdrawals and 35 active battles at cutoff across 96 runs. Every living unit was checked against the outer walls and keep at every tick.

| Plan | 14 vs 13 | 14 each | 18 each | 24 each |
| --- | ---: | ---: | ---: | ---: |
| north · hold A, armor directly to D | 5 | 3 | 2 | 0 |
| simple · Reserve to D through C | — | — | 3 | 0 |
| leave · Reserve remains at B | — | — | 2 | 7 |
| relay · Reserve at B, then to A on recall | 8 | 8 | 8 | 6 |

Relay with no Reserve sends only Line back. At 18 the median personnel loss fell from 11.5 to 1.5 compared with leaving Reserve in the stables. At 24 it rose from 23 to 29. The extra enemy armor is visible on the western approach when spotted. These are scripted outcomes. They do not establish human difficulty.

The last 32 runs use the relay plan with air support. All finished the mission. At both strengths, one opening strike on bay one stopped the lead driver four times, with the other two escaping every time. Strikes on bays two and three eight seconds apart stopped both in four runs per strength. A raid can cost the chance to capture a parked vehicle. Keep it optional.

Remaining production issues include bespoke recovery models and weapons data, timing with human commanders, the 32-building collision limit, complete component persistence and the readability of the east ramp at low zoom. These checks exercise the overhead trial only.

## Two Bells · linked campaign

Open index.html#campaign. Seven pins on the district survey carry ten missions. Tap a place a second time to see the return visit. Blue underlined numbers have reports. Inspect one to read the actual result. The gold button at the foot always follows the campaign. Practice opens the selected field with the earlier reports available. To try the descent at Bell Yard before the line is ready, first play the day shift and send the car.

**Keeping a run.** Finish a battle, read its report and choose the next chapter. That files a copy of the consequences. Opening the campaign map simply pauses the field. Leaving for practice discards any unfinished orders after a prompt. Return through Two Bells to resume at the start of the open chapter. Restart here discards the selected chapter and all later results on confirmation. After Last Post choose Close the roll to file the last report. Review any of the ten, start a new run or replay from an earlier decision.

The sole storage key is contact-front.review.two-bells.1 in sessionStorage on the review origin. A refresh in campaign mode restores completed reports and creates a fresh battlefield for the open chapter. Browser sessions can be restored or duplicated by the browser. Use Begin a new run to clear the record intentionally. When storage is unavailable the log lives in memory. Battle retries still use the current page only. No accounts, network sync, production saves or changes to the live campaign.

### Try one complete route

Use pauses for orders and change speed for travel. The field trials are compressed. Time below refers to the on-screen clock, independent of speed.

1. **First Light.** Lark to W. Rook smokes the window. Bison goes via the hives to the sheets. Signal the surveyors. Move the arriving teams up to the Junction. File the dispatch.
2. **The Fuel Run.** Fix One. Lark covers West Depot, Finch takes the cottage, Otter and Kestrel go east. Send Two east. At 01:30 send One west. Sign the spare fuel to Mountain service.
3. **Open Country.** Draw them west. Swing the armor when the dust reveals their reserve. Read the district roll. At the default strength the feint can cost Finch a place at the wall.
4. **Across the River.** Take the Flats first. When the telephone rings, go to the assigned crossing. The generator will light the receiving room. Spending fuel at Siversk changes both the wing and the assignment.
5. **Two Bells.** Line to L, leave Brake at H. Dispatch as soon as the brake releases. Leave the gate shut on this run.
6. **The Wheel.** Start at 18. Plot the retreat. At the recall send Reserve back up to the court. Check how many tractors got away.
7. **Break the Line.** Attack both sides. Check the lodge and the gun order. The next time you come through the pass, you will have to defend the ground you just shelled.
8. **The Walking Shift.** Line via W, T and S. Recall the others when the first pair is down. Count the tickets. On another run wedge the gate in 05 and compare the exposed shortcut.
9. **Right of Way.** Pine and Saw take the early cut. Cover the arch and stripe. Release both ambulances and then Six. Take Heath on the tailboard. Bring the rest home and attend to disabled vehicles.
10. **Last Post.** Check the actual march order and post the screen on the Junction road. Send engineers to stopped vehicles. Send the ambulances. As Six calls, pull Orchard to W while Road covers the bus. The pullback button queues an ordinary editable move. Wave Six through, recall the guards and close the roll. A broken last guard outside the gate costs the attempt. Retry from the bus.

### Reproduce

From src/mapLab after building to an external OUT directory, run

```sh
node journey-check.cjs "$OUT"
node journey-check.cjs "$OUT" --alternate
node atlas-check.cjs "$OUT"
node journey-play.cjs "$OUT" 390
node journey-play.cjs "$OUT" 1440
```

The simulation scripts take different branches with the same seed. Both serialize the reports after every chapter, check the pass damage, escort order and night return, and exercise invalid logs, quota failure and blocked storage. The alternate spends on armor, rides the racecourse, wedges the parcel gate and calls in an air raid at the fort. One route brings six workers to the bus and 20 of 21 teams home. The other brings three workers and all 22 teams home. These are reproducible examples, not odds.

The browser scripts use visible commands. They reload between chapters, inspect the final roll and cancel and accept a rollback to 05. The desktop script differs from the alternate simulation by omitting the air raid. The map test exercises all entries, mixed orientation and a cancelled switch into practice. The tests check a review flow. They cannot measure player comprehension, pace or performance on physical devices.

Two local Chromium runs filed all ten reports and returned to 05 with the first four intact. The 390 px route took 43:44 on the field clocks, including a 06:52 descent. The 1440 px route took 37:39, with a 02:14 descent. Both stopped two tractors and brought 20 teams home. Orders made by screen controls can differ by several ticks. In particular the tutorial changes when the order to retake the Junction lands. A comparison by screen width cannot isolate this effect. Both were paced by a script with advance knowledge.

This is a link between prototypes. It carries specific decisions and people. It does not yet propagate a single army, ammunition or economy through every chapter. Early fight casualties are a report, the mission clocks do not drive the timetable, the generator changes the shelter scene, and this version treats the convoy as protected traffic.

## The fare box · after Last Post

To read two recorded endings without playing through the district, open index.html#fare. Use .fare with the sealed review link. Switch between Switchback and Parcel gate, look at the individual tickets, read the guard roll, then ask for another driver. The preview uses two actual simulation outcomes and never files a report. The night route is one of several differences between these runs. Neither outcome is mandatory.

In play choose Read the ending after victory at Orchard. The inspector has thirty seated patients on the bus. Six came down by cable car. The others are from the receiving shelter. Ward 4 and Ward 7 carry stretcher cases separately. The clerk counts each fighting team once at the red gate. The list distinguishes those already missing at the pass, district substitutes and teams lost in the last fight. An independent Last Post practice with no shift record leaves the page open.

After Close the roll, select 10 on the campaign map to read the filed ending again. The three pictures are original canvas drawings. The pull cord is silent and the text describes both bells. Older complete logs without an arrival list retain the summary. Replay the final chapter to file the illustrated ending. A refresh during a battle restarts that battle.

### Reproduce

```sh
node journey-check.cjs "$OUT" --record
node journey-check.cjs "$OUT" --alternate --record
node fare-check.cjs "$OUT"
node fare-play.cjs "$OUT"
node last-play.cjs "$OUT" 320 1440
```

The two --record calls place test fixtures in the external output directory. The check compares all preview rows, including arrival order and time, against these two fresh runs and exercises the 64 possible ticket patterns as a display check. A zero-survivor draw is a data test. The descent still requires a survivor. Malformed names, duplicates, unknown statuses and incomplete arrival rolls are rejected. The browser check uses disposable tabs at 320, 390, 844 landscape, 1280 and 1440 widths. It reads the samples, switches the cast, opens both real logs across the set of tabs, reads every note and checks that the stored reports are unchanged. The ten-battle browser script reaches the same ending without loading any fixtures.

## Drawing a front · Harvest Plain and Fort Veyra Estate

Select a wing and choose Draw a front. A right drag on desktop goes directly to planning. Time stops. Pick more wings, choose one or two ranks and either draw a line across open ground or tap both ends. The named locations find a nearby line when the center is obstructed. You can still move that line before you commit. Squares mark vehicles. The arrows indicate facing on arrival. Turn about changes facing while keeping teams in their places.

Move prioritizes the destination. Advance permits engagement on the way. Add leg extends the current orders. Queue the front and issue another, undo the whole last front with one press, or start the clock. Changing a single wing’s destination breaks the gold line. Escape or Cancel drops an uncommitted sketch. No time passes while you draw.

Try two opposite decisions.

* At 18 per side on Harvest Plain, select West, Draw a front, add Center and switch to One rank. Choose Terraces and queue the ten teams. Select East and repeat with Mobile at the Racecourse for eight more. Resume when the first reserve turns, or call one wing off and take the empty road.
* At Fort Veyra start the retreat and wait for the arsenal signal. Keep Screen in the stables. Try Line and Reserve across North Court at 18. At 24 leave Reserve behind and send Line and Mobile. The assault starts from both sides of the keep. You still need teams at D and B.

### What the command guarantees

The tool sets positions and facing at the destination. Route selection and all travel, contact, morale and suppression belong to the simulation. Teams may arrive at different times, break or stop to engage. There is no formation lock or synchronized march. Panicked and immobilized teams stay behind and appear on the panel. At least two maneuverable teams are required. Original wings remain selectable after a combined move.

Before committing, preview the ordinary commands against the pending queue. Reject a frontage across the keep, a blocked rank, a slot that loses its facing or a projected destination over five metres away. A two-rank front places the rows 20 metres apart. The minimum spacing within a rank is 14 metres. A named location uses 18 metres and tests each axis at offsets up to 48 metres. On uneven ground this can leave outer teams outside a capture circle.

### Reproduce

```sh
node front-check.cjs "$OUT"
node front-play.cjs "$OUT"
for n in 18 24
do
  node front-trial.cjs "$OUT" plain 8 "$n" 2026 point,line,rank,screen
  node front-trial.cjs "$OUT" estate 8 "$n" 2026 point,line,rank
done
```

The geometry check samples 1,780 accepted paths on the plain and 1,960 on the estate at intervals of half a metre or less. It tests eight bearings and rank combinations per location at four force settings, plus reversed headings, the keep, outer wall, queued moves, support, undo, shaken and disabled teams, first-tick destinations and exact checkpoint reconstruction on both fields. The screen check covers pointer and touch input at five sizes, including a pause during play.

### 112 comparisons

Eight scripts per row, seeds 2026 through 2033. A win is completion before the observation stops at 440 seconds on Harvest Plain and 810 seconds at Fort Veyra. Neither limit is a player deadline. Time is the median in seconds over wins. Casualties and vehicles are engine counters summed across all eight attempts.

| Map | Teams | Order | Wins | Time | Casualties | Vehicles |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Plain | 18 | Point | 4 | 111 | 80 | 17 |
| Plain | 18 | One rank | 8 | 107 | 15 | 9 |
| Plain | 18 | Two ranks | 3 | 131 | 99 | 11 |
| Plain | 18 | Screen | 2 | 101.5 | 72 | 21 |
| Plain | 24 | Point | 7 | 81 | 44 | 33 |
| Plain | 24 | One rank | 5 | 74 | 160 | 27 |
| Plain | 24 | Two ranks | 6 | 81 | 82 | 44 |
| Plain | 24 | Screen | 7 | 86 | 58 | 31 |
| Veyra | 18 | Point | 8 | 440 | 43 | 3 |
| Veyra | 18 | One rank | 8 | 436 | 69 | 4 |
| Veyra | 18 | Two ranks | 8 | 463 | 42 | 2 |
| Veyra | 24 | Point | 7 | 368 | 206 | 23 |
| Veyra | 24 | One rank | 6 | 364 | 208 | 23 |
| Veyra | 24 | Two ranks | 7 | 363 | 209 | 23 |

Point sends independent wings to the objective center. One and two ranks use the named line placement with the same forces. On the plain each plan aims at the outer two sites. Screen adds a 600 m staging line in the field before the final push. At the estate every run uses the same retreat, changing only the final march to A. At 18 Reserve goes back with Line. At 24 Mobile goes instead. A redirection or intervention after first contact could change any of these results.

I would teach the 18-team flank on the plain. Let players discover the limits of that approach with a larger army. At the fort give them a choice between the faster single rank at 18 and the more compact two ranks. On seed 2030 a panicked rifle team blocked the entire draft in an early build. The current planner names it and orders the remaining teams. At 24 the single rank still failed to finish by the cutoff. The compact formation succeeded at 647 seconds. On 2033 none of the three scripts finished within the observation window. A useful human test is whether a commander recognizes the need to send help from B.

## Watch the Wheel · a battle you can take over

Open index.html#wheel, then press Watch. The private review links use .wheel or .wheel.24. Switch between 18 and 24 at the foot of the viewer. From a fresh standalone 18 or 24 Estate use Watch the maneuver. The demonstration is separate from the campaign map and writes no reports. It runs the current simulation at seed 2026 with ordinary player orders. The controls start at 8× speed. The speed is a target and busy devices may run slower.

* Gold arrows show intent. The short trails follow the actual last fifteen seconds of motion. Route hides both. Both sides includes the enemy for review. Toggle to Field view to see only contacts in sight. Take command immediately restores the regular spotting rules.
* Jump to any chapter or move the time slider. Reconstruct the requested tick in another battle, swapping it in only when ready. Cancel keeps the previous position. On slower devices the longest jump takes several seconds.
* Return takes you to the instant the arsenal switchboard falls. No counterattack has been ordered. Take command pauses at 1×. You have the actual surviving teams and may issue independent orders, draw a front, use the line buttons or retry from a report. Once you take over, all future demonstration orders stop. To watch again restart the exercise.

### The circuit

The original retreat put tanks through B, C and D and returned infantry to A from B. The demonstration follows one of the original tanks back to A as well. Each tank records entry into the four objective circles in order. A tank starts in the northwestern sector, just outside A. The opposing guns can prevent a return. The case on the back of the rubbing is only printed when a vehicle actually comes all the way round.

| Teams | Switchboard | Tank 2 at B | C | D | Back at A | Plan after the bell |
| ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 18 | 05:24 | 01:27 | 03:15 | 05:00 | 06:59 | Screen the gallery and send the two tanks west from D. Line and Reserve come north. |
| 24 | 04:43 | 01:27 | 03:15 | 06:51 | 08:38 | The mobile wing reached the switchboard first. Keep the tanks on their route through D. Call Line and Mobile at 06:03. |

The buttons issue ordinary commands. At 18, Close the wheel sends eligible original tanks that are inside the arsenal. It spends a smoke call if one is ready. At 24 it adds a leg for original tanks still bound for D or already inside, then pauses for a second decision after eighty seconds. The player can call the return earlier. A plan that arrives sooner can leave a wing behind. At 24, sending Line and Mobile immediately won in 06:03 with three vehicles lost. Completing the tank circuit took 08:38 and cost four. No distinction or victory condition depends on the circuit.

### Reproduce

```sh
node watch-check.cjs "$OUT"
node watch-play.cjs "$OUT" 390 320
node watch-play.cjs "$OUT" 1440 844
node watch-trial.cjs "$OUT" 18 8
node watch-trial.cjs "$OUT" 24 8
```

The reference test compares thirteen points with uninterrupted play, including the road marks, unit positions, health, morale, ammo, individual soldiers, damage to the field, queued fire and the tank record. It also tests cancellation, takeover, a replay from the switchboard and a different return order. Timings in watch.js are specific to these two plays. Rerun the checks after any change to engine, seed, map or orders. The browser check watches both battles, takes over at the switchboard and follows the orders above. The smaller screens test jumps, cancellation, field controls and exit.

For seeds 2026–2033 each Close the wheel script won six of eight by 810 seconds. All sixteen could issue the tank order. At 18, four runs completed a tank circuit and two of those won. At 24, six completed a circuit and four of those won. All four unfinished battles had a complete circuit. Keep the objective on the road. Making the tour compulsory would punish commanders who take the court early. Treat the terrain choice, the 80-second interval and the 24-team losses as playtest questions. The eight 24-team simulations accumulated 242 casualties and 28 lost vehicles, compared with 33 casualties and five vehicles at 18. These are different opposing forces and plans. A single scripted comparison does not isolate the effect of scale.

## First Light · Two roads

Open **Orchard Vale → 01 · Two roads**. This is a candidate replacement for the short Junction fight. The ten-chapter route still uses **01 · First Light** for comparison. Both use the same street, forces, simulation and first three tasks. Two roads adds a third retry point. No restart at the survey wagon.

* Watch Ada in the mirror. Give Lark one order at the low wall. Put smoke on the mill with Rook or put the two sections under the apple tree. Move Bison to the hives. Add the sheets as a waypoint. Wave the survey wagon through when its driver signals.
* Keep somebody at J. Send Bison up the asphalt to N **or** send Kestrel around to the east at P and keep the tank in the village. N is a shorter road. The armored car checks it before coming down the hill. The east route goes between the houses, past the depot and around by the grain platform.
* The corporal counts twenty unbroken seconds of clear control at J. The first truck also needs a signal from the hill. Occupy one exit with a fit team and keep the enemy out. Any order works. If the far team is driven off before the twentieth second you can send another, even to the opposite road. An enemy in J or the loss of the last fit friendly team there breaks the count. With both exits free and guarded the column takes the shorter one. One remaining team cannot deliver both signals.
* **Assign guard** pauses the field. Select a team and an exit. The resulting move goes in the ordinary order queue. You can undo it. The picker keeps the last team at J in place. You can still move it with the ordinary controls. **Change guard** names the assignment in trouble. A pinned team or disabled tank can be replaced without removing its orders. If you were late sending help, use **Retry a crossing → Before the wagon**. You keep the field just as the bend cleared. Wave the wagon through again.
* The guards and Junction are live. The three trucks are staged after victory. They always arrive at the start of Saint Anne. Check the blue mirror on the dispatch slip at the end and in the next briefing. The closing shot skips on reduced motion.

The new order tests whether a player can give one team a different job and keep the rest together. The camera pulls back from Ada’s seat as the force grows. The street becomes the point from which the player sends people away. This is our second pass on the change of task in the opening RTS references above. The returning army eventually has to give the same street up.

### Road tests

Run from this directory after the build. For a hosted review, set LAB_URL to the private base without a suffix. Never paste a key on the board.

```sh
node through-check.cjs "$OUT"
node through-play.cjs "$OUT" 390 320
node through-play.cjs "$OUT" 1440 844
for plan in base mass north platform northleader platformleader northadapt platformadapt applebase applenorthleader appleplatformleader
do
  node through-trial.cjs "$OUT" "$plan" 64 2026 450 vary
done
```

The rule check sampled truck routes at 2,051 positions with a four-metre margin and checked 24 orders for the six teams. It tests separate challenges at the hill and the Junction, losing the signal, the twenty-second cap, a tie at both exits and the last team. Two untouched battles on seed 2026 reproduce the first variable-delay trial on each road. Each restores all three crossings including soldiers, casualties, ammunition and pending orders. Bison signaled from N at tick 3,199 and Kestrel from P at 6,436. The browser check issues orders through the visible controls, opens the dispatch slip and tries either continuing to 02 or retrying the sign.

| Plan | Wins | Withdrawals | Still live at 450 s | Seconds | Seconds after wagon | Share after wagon |
|---|---:|---:|---:|---:|---:|---:|
| base · short chapter | 57 | 4 | 3 | 116 | 45 | 40% |
| mass · all five to J | 0 | 0 | 64 | — | — | — |
| north · Bison | 45 | 0 | 19 | 113 | 48 | 42% |
| platform · Bison | 53 | 0 | 11 | 130 | 64 | 49% |
| northleader · Kestrel | 40 | 0 | 24 | 182.5 | 114.5 | 64% |
| platformleader · Kestrel | 54 | 3 | 7 | 200 | 130.5 | 66% |
| northadapt · replace guard | 53 | 1 | 10 | 115 | 49 | 44% |
| platformadapt · replace guard | 55 | 0 | 9 | 130 | 64 | 49% |
| applebase · short chapter | 52 | 9 | 3 | 141.5 | 64 | 46% |
| applenorthleader | 19 | 6 | 39 | 193 | 117 | 61% |
| appleplatformleader | 39 | 8 | 17 | 216 | 135 | 65% |

Each row uses seeds 2026–2089, a common four-decision delay sequence of 0–15 seconds for each seed and the 450-second cutoff. The first eight rows use smoke at Mill House. The last three send both teams to the apple tree and Finch to the ditch. Everyone sends Bison through the hives. After dispatch the five mobile teams move at once. Ember remains back. Repeat orders every 45 seconds. The adaptive plans keep a surviving guard already in the circle, otherwise try to replace Bison with the next available team. The time columns are independent medians among wins only. They exclude all menu time and the closing shot.

The long order is worth a human test. The player has a reason to split up. In 61 of 64 mass runs the player cleared J with nobody on the hill and the drivers stayed put. But losing Bison early can still strand a script at the sheets. A held Junction can mean a long wait for Kestrel, and some scripts keep ordering a lost guard to advance. Compare real recovery rates before changing the campaign route. Check if a newcomer can read the hill markers, spot broken teams, use a different guard and keep the tank working while infantry take the long road. A scripted three minutes on the clock gives no estimate of a novice’s play time.

### When the guard stops

Use the same trial syntax and substitute these plans. This checks the public guard roster every 45 simulated seconds. It tries a fresh team if none is still on the way or posted. It also leaves the team at J alone if J is already held. The limit is 450 seconds. A win change reflects both adjustments.

| First guard | Repeat same orders | Replace on same road | Change road for relief |
| --- | ---: | ---: | ---: |
| Bison north | 45 | 57 | 57 |
| Bison to platform | 53 | 59 | — |
| Kestrel north | 40 | 57 | — |
| Kestrel to platform | 54 | 56 | 57 |

Each count is out of 64. Use northrelief, platformrelief, northleaderrelief, platformleaderrelief, northreliefswitch and platformleaderreliefswitch. Across the four same-road plans, 37 of 256 results changed from incomplete or lost to won, none went the other way. Same-road relief lost two battles outright, both in the third row. Other unfinished trials remained live. No statistical or human difficulty claim follows.

Timing matters. In browser trials an order issued after the survey sign went up sometimes left a succession of guards stopped even after thirteen minutes. The report checks movement over fifteen seconds in a three-metre circle. It can flag a voluntary stop. It cannot diagnose the reason for every stop or guarantee a move will finish. A fresh order, smoke or a different approach can help. The first four-team checkpoint and the new bend checkpoint give the player a way out. The regular browser script sends the guard before the sign. Set LATE=1 to stress a delayed order. Test the late approach and recovery with human players before making it the campaign default.

## The field and the order book

The clock, camera, pause and time controls stay on screen while the orders scroll. The field is on the left on desktop and landscape phones. Hold a phone upright to put the map above the orders. Tap **Mission**, **Forces**, **Targets** or **Teams** to jump within the order book. Teams opens the individual roster. Targets repeats the selected formation and current order. When the driver needs a decision, **Signal** takes you to the waiting order. A jump by itself never gives an order or advances the clock. The replay and line-drawing tools occupy the order book while in use.

At very small CSS sizes the page returns to ordinary scrolling. The split layout requires at least 500 pixels of height or a 550 × 300 rectangle. HTML dialogs remain separate, with their own scrolling. Neither this layout nor the jump buttons write to the trial's chapter receipts.

```sh
node desk-check.cjs "$OUT"
node desk-check.cjs "$OUT" 390x844 844x390 1440x960
node atlas-check.cjs "$OUT"
node front-play.cjs "$OUT"
node watch-play.cjs "$OUT" 320 844
```

The default layout check exercises 14 viewports from 320 × 568 and 568 × 320 to 1920 × 1080. It compares the camera rectangle before and after orders, checks overflow and button clipping, selects an individual, clicks through both drawing tools, enters every region from the header and opens the campaign. On desktop it also issues and undoes an order from the keyboard. Three widths send the Bell Yard car through the Signal shortcut. An optional LAB_URL environment variable tests the private deployment. CAPTURE=1 captures extra screens for visual inspection.

The browser trials emulate touch in Chromium. Check actual Safari toolbars, notches, OS text sizes and mobile GPU load before adoption. Extremely short screens still show only a portion of the orders at a time. A pending signal takes priority over the mission shortcut. It does not auto-pause play.

## The Walking Shift · three seconds at the parcel gate

Open `#lamp` for a rehearsal of 08. In the afternoon Line goes to the box, Watch wedges the gate, Brake sends the six patients at 01:23. These orders actually run. The receipt starts the night on the same ground. `#lamp.23` sets the second interval initially. `#lamp.1` opens a different afternoon where the gate stayed shut. Practice leaves your chapter log alone. In a campaign you get your own receipt instead.

Slide the clock to see the lamp over the next 36 seconds. Yellow marks when the middle of the parcel landing is lit. The label samples the chosen tick. A pair near the patrol can still give away its position in the dark. The preview leaves the people and the clock still. Press **Watch first**, then **Start**. At the automatic pause, tap **Send Brake and Line via P** or issue your own orders. Start again. **Read tickets** prints the arrival times and the people at the bus. Try the same night again with a different gap. The slower **Drain walk** uses the west end of the wall instead. You can edit all the moves before starting.

On the default rehearsal, a 20-second interval loses Petar at 01:53, 13 ticks before Tavi and Eda reach the stop. Jan boards alone. At 23 seconds Jan and Petar arrive first, both alive. The last two climb aboard three seconds later than in the first run. The station illustration lights one window for each actual arrival. Only one of the two readings has Jan holding both time cards.

### Does waiting help?

Each row repeats the same orders at seeds 2026–2073. All 240 attempts got at least one person home within 400 seconds. Times start when night play starts.

| Route | All six home | Patrol alerted | People lost across 48 runs | Median time |
|---|---:|---:|---:|---:|
| All straight to S | 9 | 48 | 85 | 133.9 s |
| Watch first, 20 seconds | 16 | 48 | 56 | 144.1 s |
| Watch first, 23 seconds | 28 | 48 | 30 | 147.0 s |
| West drain, steps open | 48 | 0 | 0 | 232.4 s |
| West drain, steps shut | 48 | 0 | 0 | 232.4 s |

At 23 seconds, 24 paired runs brought more home, 17 tied and seven brought fewer. These two demonstration gaps were picked after exploring the timings. This is a story beat you can reproduce, with no promise of safety. The drain currently dominates if you only care about the passengers. Test whether the extra wait feels worth it and whether a player can learn the crossing without using the two suggested gaps. In particular, how many can tell when a guard has seen them, and can they recover by splitting the group?

```sh
node build.mjs "$OUT"
node lantern-check.cjs "$OUT"
node lantern-play.cjs "$OUT" 390 1440 320 844
for plan in rush 20 23 drain shut; do
  node lantern-trial.cjs "$OUT" "$plan" 48 2026 >"$OUT/$plan.jsonl"
done
node shift-check.cjs "$OUT" --all
node shift-play.cjs "$OUT"
```

## Reading Fort Veyra from above

Use **Fort Veyra → Estate** at 18 or 24. Try the four letters in order, then **Fit**. These buttons move the camera. The named sites on the ground still take orders.

- **A · North Court** has the broken compass rose and the horse shoe at its center. The shells left the two arcades standing down the west side.
- **B · Stables** has the watering troughs and the clay oval where the horses were worked. The black doors mark the turn east.
- **C · Gardens** has a dry avenue between clipped limes. The fountain sits beside the parallel path at the foot of the curtain wall.
- **D · Arsenal** has gray tin roofs, black tracks across the lime flags and three tractor stands. Follow the pale track to the ramp.

The keep fell through five floors. Roof ribs protrude from the fallen stone. Beyond each break in the walls the dry ditch continues uninterrupted. Only the fort’s twelve usable buildings redraw with damage. The paving, garden beds, old blast scars, wall shadows and ditch are a fixed print. Decorative tracks and rubble add no cover or obstacles. Actual shell holes, smoke and orders draw above it. The field simulation bundle is identical to the one before this print.

```sh
node build.mjs "$OUT"
node survey-play.cjs "$OUT"
node estate-check.cjs "$OUT"
node wheel-check.cjs "$OUT"
node front-check.cjs "$OUT"
node watch-check.cjs "$OUT"
node front-play.cjs "$OUT"
node watch-play.cjs "$OUT" 390 1440 844 320
```

The camera check captures the four unique views and compares the field canvas on return with the opening pixels. Clock and undo must remain untouched. This tests that you can look around without accidentally giving orders. A player still needs to judge whether the main carriage road reads clearly through smoke and whether the blocked edges are obvious at phone size.

## The District Ride · a longer Open Country

`#farm` starts an 18-a-side practice. `#farm.24` puts 24 teams on each side. The regular campaign still uses the short Open Country. To try a longer fight, choose **Open on the flanks**, then Start. Watch who reacts to your first capture. Resume at the first signal. The next stop is exactly where the usual battle finishes. Orr has two bicycles at the farm and needs two sections going back to Orchard.

Finch is a scout team in West. Wick is a rifle team in East. At the farm call you still own both. Protect F while you bring them back. **Cover F** pulls the nearest available vehicle and foot team, possibly from a position you need. **Both to F** gives the district teams direct orders. **Farm lanes** takes the long way to the bottom corners before turning in. Tap a single name to give just that team a direct order. If a team is shaken, send the other first. A wing order can recall them to the fight. A stopped team calls for instructions after recovering. You can pause to change orders at any time.

The free position sends its garrison and any reserve committed to it after the bicycles. No troops spawn. An uninterrupted 45 seconds of enemy-only occupation at F cuts the track. One surviving section can carry the order if the other is lost. Every surviving district team has to leave, F has to be clear of enemy troops and you have to possess two assembly areas at the finish. You can switch which two. Retry at the farm call or when the reserve first moved. Read the race card to take the survivors into Last Post.

### What the extra decision costs

Each entry below gives **victories / victories with both sections away** out of eight attempts, seeds 2026–33. The second column shows how many actually reached the farm order by the 12:10 cutoff. The original opening is identical across the five responses in each row. Check before tuning that an unfinished run was already on the second order. A once-through script will never recover a lost control point unless another team happens to move in.

| Opening | Farm order | Straight, alone | Cover + straight | Cover + lanes | Cover + smoke | Cover + counter |
|---|---:|---:|---:|---:|---:|---:|
| Flanks · 18 | 4 | 0 / 0 | 4 / 4 | 4 / 4 | 4 / 4 | 4 / 4 |
| Flanks · 24 | 7 | 0 / 0 | 2 / 2 | 3 / 3 | 1 / 1 | 2 / 2 |
| Racecourse · 18 | 8 | 0 / 0 | 7 / 0 | 7 / 4 | 7 / 0 | 7 / 4 |
| Racecourse · 24 | 8 | 7 / 7 | 8 / 8 | 8 / 8 | 8 / 8 | 8 / 8 |

The last two scripts use the direct route. Smoke lands 73 m north of F. Counter sends Center to the enemy’s departure point after assigning cover. This can pull part of the guard back off F. Every script tries to recall stopped survivors at five-second intervals. In the seven 18-team racecourse victories with cover and a direct run, Wick got through with 7–11 people. Finch never came through in those wins. On the eighth attempt Finch made the road and the rest of the field was still live at cutoff. Sending Center forward or choosing the wide lanes got both sections away four times. In contrast, the same opening at 24 made the ride almost free. Test whether an experienced player who can read the dust would deliberately leave the highway empty again.

The first trial is the more dramatic 18-team flank order. It works at the default seed. Unescorted, the track closes at 05:33. Retry, cover the junction and take the long lanes to get three scouts and eleven rifle troops through at 05:52 with no stop for new orders. The direct route needs another call to Wick and finishes at 05:01. At 24, Finch starts the second phase shaken. Test the other plans before promoting a long variant to the campaign. A replacement district team draws a new name in Last Post. Soldiers who actually made the crossing keep their injuries and receive fresh ammunition.

```sh
node build.mjs "$OUT"
node district-check.cjs "$OUT"
node district-play.cjs "$OUT" 1440 844
LOSE=1 node district-play.cjs "$OUT" 390
RETRY=1 node district-play.cjs "$OUT" 320
for plan in ride ends; do
  for size in 18 24; do
    for order in alone cover wide smoke chase; do
      node district-trial.cjs "$OUT" "$plan" "$size" "$order" 8 2026
    done
  done
done
```

The automated checks compare the first engagement with the original battle, undo a friendly order without cancelling the enemy push, compare three restored farm calls and final states, check road closure and retry, and inspect health, counts and the substitute assigned in Last Post. The evidence covers this private simulation. It still needs first-time players, device tests and the shipping renderer.

## Reading the battle · illustrated road book

Open `#book` or **Two Bells → Read story**. A numbered link such as `#book.6` goes to a particular page. Each is a scene, an original printed view of the ground, and a field report from a completed battle. The clock in the report counts active simulation time. The time above the title belongs to the story. Switch runs at the top. **Practice** goes to a fresh attempt. The additional buttons on 01, 03, 06, 08 and 10 open the extended fights, the films, the railway clock and the ticket comparison.

1. **The late one** is the central story. Repair a fuel truck, light the receiving room, go round the racecourse, wedge the gate and stop two tractors. Send Watch to the bus, wait twenty seconds and send Brake and Line via P. Only Petar’s ticket remains.
2. **The long walk** draws the reserve west. Finch is lost on the plain. Leave the gate shut. Use the drain and call the others down when the first pair reaches the bus. All six tickets get punched.
3. **The rush** sends the fuel to the second carrier. One tractor is stopped. All three railway pairs go directly to the stop through the open gate. Only Tavi, Jan and Petar make the bus. Swift closes the gate at Orchard.

Each example comes from a different series of orders. These are three possible stories. Use the timed crossing exercise to isolate one decision. Dialogue is dramatized. The examples store only the details needed to print the pages. Their practice buttons open separate attempts with standard starting rosters, including a fresh pass for 09. The gate and the river assignment follow the selected example. No example writes to a campaign.

Once a chapter is filed, **Your run** prints only completed chapters, from the current tab. Its practice fields use your earlier reports. Cancel a switch to return to the same waiting orders. The desk stores nothing additional. Page illustrations reuse the palette of the fare box. The bridge, broken lodge and six windows of the bus respond to the reports.

```sh
node build.mjs "$OUT"
node journey-check.cjs "$OUT" --middle --record
node journey-check.cjs "$OUT" --record
node journey-check.cjs "$OUT" --alternate --record
node folio-check.cjs "$OUT"
node folio-play.cjs "$OUT" 390 1440 320 844
node journey-play.cjs "$OUT" 390 --read
node journey-play.cjs "$OUT" 1440 --read
```

The checks compare all 30 printed reports against fresh simulations and all 63 nonempty ticket combinations against the passenger dialogue. The two complete browser runs use different orders. Reading a partial log must preserve the chapter count, the report contents and the ability to restart at 05.

## The long route · a second set of orders

Select **Long route** on the Two Bells map or open `#long`. Standard remains the original ten chapters. Both routes use the same seven places and the same departure and victory rules from 07 onward. The long route makes three changes.

1. **01 · Two Roads.** At the wagon call the whole street comes under your command. Send a team to N or P while holding the Junction. The driver takes down the guard’s name and the road. Try Bison on the straight. If a team stops or breaks, send a replacement and leave someone at J.
2. **03 · The District Ride.** Eighteen teams. Take two assembly areas. Stay in command as the enemy moves on F. Send cover, then use the two farm lanes. The individual records of Finch and Wick follow you into the final battle. There is no shortcut to Orchard in a campaign.
3. **06 · Fort Veyra.** Twenty-four teams and a mobile wing. The quick return wins on the default seed with Reserve at the front. To see a complete lap instead, plot the retreat, wait for the board, choose Close the wheel, then send Line and Mobile at the next call. The story gets the tank number only if a tank passes through B, C, D and A in order.

Read your own reports on the campaign map. The first signal, the order in which the two teams got to F and the tank tracks change the illustrated pages. At the very end of a long journey check the paper inside the rubbing. Practice uses the selected route and any completed chapter’s starting strength. A practice win cannot replace that chapter.

**Two separate logs.** The second log uses `contact-front.review.two-bells.1.long` in tab session storage. Switching editions changes the URL and starts the next unfiled mission of the selected route. Finish filing the current battle first to keep it. You can cancel a switch away from pending orders or an unfiled victory. With storage disabled, keep the page open. Reloading never resumes a fight midway. Neither route writes a live game save.

### Reproduce from src/mapLab

```sh
node build.mjs "$OUT"
node journey-check.cjs "$OUT" --middle --record
node journey-check.cjs "$OUT" --record
node journey-check.cjs "$OUT" --alternate --record
node journey-check.cjs "$OUT" --long --middle --record
node journey-check.cjs "$OUT" --long --north
node journey-check.cjs "$OUT" --long --north --middle --circuit --record
node route-pair.cjs "$OUT"
node folio-check.cjs "$OUT"
node fare-check.cjs "$OUT"
node atlas-check.cjs "$OUT"
node journey-play.cjs "$OUT" 390 --long --read --circuit
node journey-play.cjs "$OUT" 1440 --long --read
```

The paired check tests every combination of filed chapter counts, rejects a log from the other route and checks memory fallback. The long simulation at seed 2026 reached the hill with Bison at tick 2793. A platform attempt issuing the same movement every 45 seconds lost Kestrel and was still waiting at 450 seconds. The relief plan checks the guards, leaves one at J and posts Lark at tick 7711. Both district teams reached F by tick 10574. The fast return ended at 10872, while tank 2 closed the circuit at 15546 in the other run. These times describe specific scripted orders. A new player still has to spot a stopped guard, recognize a threatened farm and notice the moment to send the second wave.

## The first tanker calls

In Two roads or the long campaign, send everyone to J. Five seconds after twenty clear seconds the first driver wants to know which road to take. Choose a team and a post. The clock stays paused until Start. Keep waiting resumes immediately. You can mute these interruptions under Assign guard for this attempt.

The driver checks once per second. A guard lost, immobilized or without a crew triggers a call as soon as J is clear. If the only guards are pinned, falling back, idle, stopped or contested, the driver waits thirty seconds. A second guard making progress prevents a call. Each set of guard orders can interrupt only once. If the previously cleared junction falls and neither post is held for thirty seconds, one separate call offers a camera jump back to J. No radio action scouts the map, moves a team automatically or enters the campaign log.

### Repeat the test

```sh
node through-check.cjs "$OUT"
RADIO=1 node through-play.cjs "$OUT" 390 1440
RADIO=dark node through-play.cjs "$OUT" 375
LATE=1 node through-play.cjs "$OUT" 844 1280
for delay in 0 16 45
do
  for plan in wait north platform
  do
    node radio-trial.cjs "$OUT" 2026 32 "$delay" "$plan"
  done
done
```

The script sends Kestrel directly to P and four teams to J after the indicated delay from waving through the wagon. It checks orders every 45 seconds. Relief orders use only the roster, with Lark first in line. It can send more than one replacement. The limit is 450 seconds from the red gate. It makes no adjustment for a lost junction call.

| Response to the driver | Finished out of 96 | Median clock among wins |
| --- | ---: | ---: |
| Keep waiting | 86 | 184.5 s |
| Send a fresh team north | 89 | 185 s |
| Send a fresh team to the platform | 89 | 185 s |

A twelve-second grace period flagged 15 of 86 eventual wins. At thirty seconds that fell to seven. Both settings reached six of the ten failures. One other attack failed before clearing J. Three runs are the same opening loss of Bison at seed 2040 before the delayed orders could begin. These are paired script tests across 32 seeds. The differences are small. In particular there is no reason to force either road. Ask first-time players whether they can tell a lost guard from a lost junction and whether the interruption helps. Recheck with manual stops, the other camera and earlier smoke.

The older relief table above was rerun after adding fallback and lost-order recognition. Its scripts check at forty-five second intervals with different delays and issue different orders. Keep the two comparisons separate.

## Survey · Harvest Plain

Open #walk or #walk.24 to inspect the District Ride before deploying. The same Survey button beside Fit works in both Harvest Plain battles. The clean print shows no teams. Pick any patch of the print for the nearest landmark, or use the four names underneath. On a fresh field, Plot this plan lays down an editable opening and keeps the clock paused. Mid-battle, surveying pauses the clock and leaves existing orders in place.

Read the west by its stepped vines and the dry cut. Follow the paved road to the four grain bins. The red stand and white rail mark the long tank turn. Look for the bicycle under the flag before reading the owner's card. Two faint wheel marks at the southern junction become the district exit. Only the existing groves and buildings provide cover. The striping, storage bins, wheel marks and flagpoles are illustrative. The damaged roofs and missing rail sections reflect the current battle. The simulation bundle matches the previous build byte for byte.

Try this with a new player. Before touching the map, have them point out a covered approach, a wide route for armor and where someone might leave the field. Then plot Once round from the racecourse and watch where the rail breaks. Can the player find the road back to the farm after the first reserve arrives?

```sh
node walk-play.cjs "$OUT" 390x844 1440x960 320x568 844x390 768x1024 568x320 1280x720
node harvest-check.cjs "$OUT"
node district-check.cjs "$OUT"
node harvest-play.cjs "$OUT" 390 1440 320
node district-play.cjs "$OUT" 390 1440
```

The walkthrough checks all four map taps, keyboard isolation, both ways to plot the opening, a second inspection after giving orders and a third after starting. The route back leaves twelve orders at 18 teams and thirteen at 24. A layout test cannot tell us which landmark a new player recognizes.

## Fort Veyra · The fountain walk

Open #turn for the eighteen-team estate survey or #turn.24 for twenty-four. From the unmarked print select Stables for the arcade retreat or Gardens for the fountain walk. The dotted line is the first tank’s projected route to D on a separate fresh field. The return waits for your order at the switchboard. Select Plot this plan, check the blue lines, then Start. You can also reach the new opening in Battle plans. The short drill, film and default campaign opening stay on the avenue.

The outside approach takes Armor from B through C, then up the eastern path at (518, 319) and (518, −266) before entering D. Guns use the avenue. Mobile does too at 24. Reserve guards B. The player can change all of this. No extra units, defenses or triggers. The outer wall, keep and ramp are unchanged. Survey pauses a live field. Once orders are in, it only shows the ground.

### Paired runs

Use seeds 2026 through 2037 and a 960-second limit. Each trial ends at victory, withdrawal or the cap. A line return sends Line and Reserve at 18 and Line and Mobile at 24. A circuit attempt uses Close the wheel instead, sending Line and Mobile at the 80-second mark at 24. The tanks can be stopped short or finish the circuit without winning the battle. Times below are medians in simulated seconds among victories only. The last column counts wins where all three recovery tractors were stopped.

| Teams | Approach | Return | Won of 12 | Alarm | Recall | End | All three |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 18 | Avenue | Line | 11 | 239 | 326 | 434 | 0 |
| 18 | Fountain | Line | 12 | 298 | 425 | 565.5 | 12 |
| 18 | Avenue | Circuit | 8 | 239 | 326 | 423 | 0 |
| 18 | Fountain | Circuit | 6 | 298 | 418 | 590.5 | 6 |
| 24 | Avenue | Line | 10 | 129 | 282.5 | 367.5 | 0 |
| 24 | Fountain | Line | 9 | 129 | 284 | 367 | 0 |
| 24 | Avenue | Circuit | 9 | 129 | 284 | 518 | 0 |
| 24 | Fountain | Circuit | 10 | 129 | 282.5 | 580.5 | 0 |

One of the 24-team fountain circuit trials ended in withdrawal. Other non-wins were unresolved at cutoff. At 18 the eastern path can catch the last tractor on the ramp. At 24 the separate mobile wing raises the alarm early on either plan. Both two and three stopped keep the second gun at the Citadel in 07. There is no extra material reward for the third. For the clearest demonstration of a full circuit keep the existing film. For a player decision at the stables try the fountain walk at 18. The small paired sample and a repeatable enemy script leave human difficulty open.

```sh
node fountain-check.cjs "$OUT" 0 18 24
node estate-check.cjs "$OUT"
node watch-check.cjs "$OUT"
node fountain-play.cjs "$OUT" 390x844 1440x960 320x568 844x390 1280x720
FULL=1 node fountain-play.cjs "$OUT" 390x844 1440x960
for count in 18 24
do
  for way in guard fountain
  do
    for back in line lap
    do
      node fountain-trial.cjs "$OUT" "$count" "$way" "$back" 2026 12
    done
  done
done
```

On seed 2026 both original tanks pass through the eastern channel in the 14, 18 and 24 checks. Every living center stays outside the central square and inside the perimeter on every tick. The two larger checks restore the first regroup, alarm and recall to matching state including orders and damage. The original films still resolve at ticks 12,575 and 15,546. This is a map-lab proof. Keep testing vehicle clearance and collision against the production meshes before integration.
