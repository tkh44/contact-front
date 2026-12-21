# First Light and The Last Span · map study

**Start with Orchard Vale and the Secure two plan.** The scouts can claim a flag before the platoon even sees an opponent. The player then has one clear decision at the windmill. Should the tank press on alone, or wait for the rifles and machine gun? Save Siversk for the next battle, when the player knows how to redirect an advancing unit.

The main comparison covers **816 scripted battles and 150 individual routes**. Separate tests measure smoke timing and cover. This run includes the reduction in return fire from suppressed squads. The opening tests issue no Rally or Seek cover orders, so those actions remain available to a human player. The [route and opening tables](#all-routes-and-openings) give the full results by faction.

![Orchard Vale from the in-game camera, with the orchard on the left, the windmill in the middle and the depot on the right](../assets/previews/orchard-vale.jpg)

## Can the units actually get there?

These are seconds from the starting position to the edge of the capture circle, one unit moving at a time with both sides holding fire. Each pair gives **Orelia / Severia**. A unit still needs time and local control to raise the flag.

| Unit and destination | Orchard Vale | Siversk |
| --- | ---: | ---: |
| Scouts to near flag | 21.3 / 21.3 | 149.3 / 59.9 |
| Rifle squad to near flag | 41.8 / 41.8 | 63.1 / 23.3 |
| Tank to center | 21.5 / 22.3 | 26.0 / 26.9 |
| Rifle squad to center | 54.3 / 54.3 | 69.4 / 66.8 |
| Machine gun to center | 68.7 / 68.7 | 87.4 / 85.4 |

The near flag is Orchard for Orelia and Depot for Severia. On Siversk the comparison uses Grain Silo and Town Square Flats respectively. The center is Junction or Central Steel Span.

- **Orchard Vale** allows all 30 unit-to-flag routes. The median takes 59.7 seconds, and the slowest takes 121.6. A tank sent straight to Junction can arrive over half a minute ahead of its rifles. Watch that gap on the approach.
- **Siversk** allows 115 of 120 routes. The median accepted route takes 80.5 seconds. Fourteen take longer than three minutes, including every Orelian foot unit sent to Pine Ridge. Every accepted route completes within five minutes. The remaining five are explicit refusals at the ruined trestle for both tanks, both recon cars and Orelia's wheeled carrier.
- **Crossing choice matters.** Severia's amphibious vehicle can enter the trestle circle in 27.7 seconds. Orelia's nearest scouts take 59.8. Orelia's missile team starts close to Grain Silo and can arrive in 30.1 seconds. Assigning the western scouts that job instead costs almost two minutes. Severia's rifles can reach Flats in 23.3 seconds and its tank can enter North Bridgehead in 17.1. Those two flags together are worth 40 points against the span's 25.

## What changes under fire?

Each row uses 24 identical seeds per faction against the actual solo computer opponent. Pairs are **Orelia / Severia**. Contact and loss are median seconds to the first enemy spotted and the first friendly soldier or vehicle lost. Counts are out of 24 for each faction.

| Map and opening | Contact | Loss | Captured any flag by 60s | Leading on points at 60s | Wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| Siversk · all to center | 12.8 / 12.8 | 15.5 / 15.3 | 24 / 24 | 0 / 23 | 5 / 1 |
| Orchard · all to center | 21.1 / 21.8 | 37 / 33.2 | 24 / 24 | 24 / 24 | 9 / 8 |
| Siversk · split | 12.8 / 12.8 | 15.5 / 15.3 | 24 / 24 | 0 / 24 | 0 / 1 |
| Orchard · split | 22.3 / 23.1 | 38.2 / 34.3 | 24 / 24 | 24 / 24 | 8 / 5 |
| Siversk · wait 15s then split | 26.5 / 26.7 | 30.5 / 30.3 | 24 / 24 | 0 / 23 | 3 / 5 |
| Orchard · wait 15s then split | 33.9 / 34.6 | 50.2 / 46.2 | 24 / 24 | 17 / 14 | 10 / 9 |
| Siversk · Take the span | 24.5 / 25.6 | 49.2 / 65.1 | 24 / 24 | 21 / 24 | 4 / 14 |
| Orchard · Secure two | 32.2 / 32.8 | 81.3 / 80.7 | 24 / 24 | 24 / 24 | 21 / 17 |

**Siversk still needs a second decision.** The staged opponent took no flag in the first 25 seconds of any of the 336 trials. Take the span holds Orelia’s wheeled carrier back on the approach. The tank goes forward and the recon car supports the silo. Orelia led at one minute in 21 of 24 trials, yet won only four games without follow-up orders. Severia won 14 of 24 with the same plan. Watch the western crossing as the bridge fight starts. Severia took the ford in all 24 Western flank trials by two minutes. Orelia took it in none. Across both factions, Western flank and Hold the bank lost all 96 games when left to run without another order. Both plans need a prompt for a second move, especially for a player who sees an early lead and assumes the battle is under control.

**Smoke buys time at the bridge.** In 24 additional Orelia games, Take the span was followed by a single smoke call on the north ramp at 40 seconds. Median first loss moved from 49.2 to 60.2 seconds, and the median number of vehicles lost by one minute fell from one to zero. The extra time alone did not win the crossing. The smoke trial won two games, compared with four in the baseline. Those small counts make it hard to judge the effect on victory. Use that pause to bring the foot units up and check the ford. The exact second was chosen after trying several timings and will vary in live play.

**Orchard gives players time to change their minds.** All 48 delayed splits still capture a flag within a minute. Sending everyone to the windmill gets the center by 90 seconds in all 48 games, but wins only 17. Junction is worth 20 and the two farms together are worth 30. Keep scouts on the near flag. If the center is blocked, a second farm can still put you ahead.

## Changes tested in Orchard Vale

| Decision | Trial | Result across the two factions |
| --- | --- | --- |
| Which vehicle belongs in the first mission? | Secure two with the original wheeled carrier versus amphibious vehicle pairing, then with one tank each | Wins shifted from 0 / 24 to 21 / 17. Both versions led in all 48 games at 60 seconds. Early captures alone concealed the imbalance. |
| Does Wide flank actually work? | Send the same rifle and tank group directly to the far flag, then repeat with a turn behind the trees at (175, 155) for Orelia or (−175, −155) for Severia | The number of games in which the force took the far flag by 120 seconds rose from 7/48 to 18/48. Wins rose from 7/48 to 19/48. This approach remains the harder option. |
| What should follow Hold close? | Stay at the near flag, then repeat with a second Advance at 70 seconds from everyone except the scouts to Junction | Staying won 0/48. The follow-up won 43/48. The 70-second mark is a test case. In play, watch for an opening once the flag is yours. |

The new map combines five units, three flags, dry roads and an eight-minute clock. Its opponent first sends the scouts and gun team toward home, then the rifle and command squads toward Junction, then the tank. The earliest orders for those groups are at 12, 32 and 60 seconds. This spacing lets the first capture teach the scoring rule before the armored counterattack. **Secure two** is the simplest starting plan. **Hold close** gives players more time to learn how to select a group and issue a second order.

## Can the enemy shoot through the trees?

Before the cover changes, a squad standing among trees gained protection but trees between two squads in open fields had no effect. A firing unit and a scout could also combine their ranges to pick out distant targets. The revised simulation checks the intervening terrain and limits aimed fire at infantry. Smoke, buildings, terrain and wooded depth all matter. Use the edge for a firing position and move farther back to break sight in both directions.

The table shows mean percentage of squad health lost in 12 seconds over 24 seeds in Orchard Vale. Each pair is **before → after**. A zero means the target took no damage in these trials.

| Stationary rifle squad | Rifle fire | Machine gun | Tank |
| --- | ---: | ---: | ---: |
| Open, 150 m | 19.9 → 8.0 | 36.3 → 16.3 | 22.9 → 15.7 |
| Across 66 m of trees, 150 m | 19.9 → 0 | 36.3 → 0 | 22.9 → 0 |
| Open, 75 m | 31.6 → 22.0 | 48.5 → 33.1 | 23.1 → 16.8 |
| Forest edge, 75 m | 19.6 → 0 | 29.6 → 15.0 | 18.0 → 10.8 |
| Forest center, 75 m | 19.6 → 0 | 29.6 → 0 | 18.0 → 0 |
| Garrison, 75 m | 16.5 → 7.8 | 27.3 → 12.9 | 30.0 → 7.9 |

- **Detection and protection are separate.** At the edge, a silent rifle squad went undetected by the opposing rifles at 75 m. The machine gun and tank could spot it. At 150 m, a nearby scout helped all three weapons fire at the edge, but none could fire through the entire stand. Even a recent muzzle flash in the center failed to give a clear shot through the trees.
- **Range still matters on open roads.** With an allied scout observing the target, the maximum tested range for targeting infantry fell from 175 to 155 m for rifles, 240 to 180 m for the machine gun and 285 to 170 m for the tank. These are 5 m samples. With an allied scout, all three units took 1.73 seconds to open fire automatically at 150 m on the open lane. Area fire aimed at ground and weapons targeting vehicles have separate limits.
- **Orchard under fire.** Across 48 Secure two games, incoming bursts from beyond 150 m fell from 3,256 of 4,571 (71.2%) to 2,323 of 8,287 (28.0%). The total number of bursts increased. First losses moved from 49.7 / 47.2 seconds to 81.3 / 80.7. Scouts still captured the near flag in 26.5 seconds. That gives a new player roughly 54 seconds from the first capture to a typical first loss.
- **Siversk under fire.** With Take the span, the share of incoming bursts from beyond 150 m dropped from 3,141 of 8,577 (36.6%) to 363 of 13,488 (2.7%). Median first loss shifted from 19.0 / 42.2 seconds to 49.2 / 65.1. Orelia lost a median of one vehicle by the first minute, down from three. This comparison includes changed movement orders for both the AI and Orelia’s carrier alongside the cover and targeting changes.

## What can a player do when pinned?

Keep the command squad within 55 m of the group crossing exposed ground. **Y** rallies nearby infantry under pressure once per minute. **G** screens a visible threat with the squad’s smoke. **K** seeks cover within 18 m of a click, preserving separate positions for different squads. The [maneuver tests](../src/game/maneuver.test.cjs) reproduce a rifle squad pinned by a machine gun on Siversk, then check that it can move after Rally, smoke and a cover order. The same sequence runs through replay. This test checks whether a response is possible, without estimating how often it will win a battle.

## Reproduce the study

Run from the repository root in a Node version that supports the game's simulation loader. Use a fresh process for each map.

```sh
CONTACT_FRONT_MAP=siversk node scripts/study_maps.cjs
CONTACT_FRONT_MAP=orchard node scripts/study_maps.cjs
CONTACT_FRONT_MAP=orchard node scripts/study_maps.cjs --carriers
CONTACT_FRONT_MAP=siversk node scripts/study_maps.cjs --smoke
node scripts/study_cover.cjs
```

- The default 24 seeds are `2026 + 7919 × i` for i from 0 to 23. Supply a positive integer after the filename to change the sample size. Each game starts in battle with the preset forces. The carrier comparison changes only the two tank slots.
- Route probes use seed 2026. Each probe sends a single Advance to an objective with both teams holding fire and no AI orders. It ends on entry, order rejection or a six-minute cutoff. Group formation, suppression and engagement stops can change actual battle timings.
- The center test advances everyone together. Split sends the scouts and machine gun to the near flag and everyone else to the center. Reinforce redirects that detachment to the center when the near flag turns friendly. The other plans use the game's opening orders, with the two additional controls for Wide flank and Hold close described above. In the main comparison, only Reinforce and the Hold close follow-up issue additional player orders. The supplemental smoke test uses the north ramp at (0, −32). The opposing AI continues to act until victory, rout or the time limit.
- Event medians exclude runs where the event never happened. The `enemyCap25` field counts battles where the computer captured at least one flag by 25 seconds. The 60-second snapshot uses the final state if the fight ended earlier. The outer objective is the trestle on Siversk and the far farm on Orchard. Timings use the simulation clock.
- The cover test uses Orelian shooters and one stationary Severian rifle squad holding fire on three east-west lanes at the Outer Windbreak and East Croft. It measures the actual health removed, including any retreat or loss of sight, with no observing allies in the damage trials. The separate range tests put a scout 20 m beyond the target. The before figures record the build immediately preceding the cover, targeting and staging changes. The current comparison also includes weaker return fire when suppressed. Running the commands above measures the current implementation.
- Incoming bursts count enemy tracer events with a foot unit as the shooter's automatic target. Range is center to center at firing time. Each event counts once regardless of the rounds or hits in it. Indirect fire and missiles without tracer events are excluded.
- These are scripted tests of whole scenarios. The maps also differ in forces, AI, ticket pools and clocks. The waypoint and follow-up were selected after testing several variants on these seeds. The results describe these runs and cannot predict human win rates. A useful next check is to watch new players try both factions without coaching and record whether they can identify the second flag and redirect the tank before it outruns support.

## All routes and openings

Travel times are in seconds. **Blocked** means the simulation refused the order because the vehicle cannot use the ford. The starting position matters as much as the unit's speed.

### Orchard Vale

| Faction | Unit | Junction | Orchard | Depot |
| --- | --- | ---: | ---: | ---: |
| Orelia | Command | 64.2 | 59.7 | 115.6 |
| Orelia | Rifles | 54.3 | 41.8 | 106 |
| Orelia | Scouts | 58.5 | 21.3 | 111.7 |
| Orelia | Machine gun | 68.7 | 70.5 | 121.6 |
| Orelia | Tank | 21.5 | 32.8 | 47.5 |
| Severia | Command | 64.2 | 115.6 | 59.7 |
| Severia | Rifles | 54.3 | 106 | 41.8 |
| Severia | Scouts | 58.5 | 111.7 | 21.3 |
| Severia | Machine gun | 68.7 | 121.6 | 70.5 |
| Severia | Tank | 22.3 | 49.4 | 33.7 |

The capture columns count games in which the player took that flag at least once by the cutoff. Each row covers 24 games. Duration is the median match length in seconds.

| Faction | Opening | Center by 90s | Far flag by 120s | Wins | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| Orelia | All to center | 24 | 0 | 9 | 191.1 |
| Orelia | Split | 24 | 0 | 8 | 271.5 |
| Orelia | Delayed split | 17 | 0 | 10 | 260.9 |
| Orelia | Reinforce | 24 | 0 | 8 | 190.4 |
| Orelia | Secure two | 24 | 0 | 21 | 194.6 |
| Orelia | Wide flank | 24 | 5 | 5 | 279 |
| Orelia | Hold close | 0 | 0 | 0 | 265 |
| Orelia | Hold then advance | 0 | 0 | 20 | 274.1 |
| Orelia | Direct flank | 24 | 4 | 4 | 274.2 |
| Severia | All to center | 24 | 0 | 8 | 229.6 |
| Severia | Split | 24 | 0 | 5 | 270.1 |
| Severia | Delayed split | 14 | 0 | 9 | 259.9 |
| Severia | Reinforce | 24 | 0 | 5 | 196.2 |
| Severia | Secure two | 24 | 0 | 17 | 195.1 |
| Severia | Wide flank | 24 | 13 | 14 | 113.3 |
| Severia | Hold close | 0 | 0 | 0 | 262.4 |
| Severia | Hold then advance | 0 | 0 | 23 | 274.4 |
| Severia | Direct flank | 24 | 3 | 3 | 277 |

### Siversk Steel Bridge

| Faction | Unit | Span | Bridgehead | Flats | Silo | Ridge | Ford |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Orelia | Command | 73 | 103.5 | 149.4 | 64 | 243.7 | 152.1 |
| Orelia | Rifles | 69.4 | 97.8 | 143.9 | 63.1 | 239.7 | 145.3 |
| Orelia | Breach | 62.7 | 89 | 130.2 | 47 | 222.5 | 149.2 |
| Orelia | Missile team | 106.3 | 141.4 | 192.7 | 30.1 | 296.2 | 239.6 |
| Orelia | BTR | 17.7 | 23.5 | 41.4 | 30 | 79.7 | Blocked |
| Orelia | Tank | 26 | 34.9 | 53.4 | 30.4 | 80.6 | Blocked |
| Orelia | Scouts | 127.3 | 154.8 | 177.5 | 149.3 | 278.4 | 59.8 |
| Orelia | Machine gun | 87.4 | 124.1 | 176.1 | 57 | 287.5 | 195.8 |
| Orelia | Engineers | 80.6 | 113.3 | 161.5 | 68.8 | 255.5 | 160.6 |
| Orelia | Recon car | 14.3 | 19.4 | 35.9 | 20.6 | 68.6 | Blocked |
| Severia | Command | 71.2 | 42.6 | 27.7 | 161.2 | 121.5 | 159.7 |
| Severia | Rifles | 66.8 | 38.4 | 23.3 | 156.1 | 128.6 | 150 |
| Severia | Breach | 70.9 | 44.6 | 14.7 | 159.2 | 147.7 | 118.2 |
| Severia | Missile team | 76.5 | 45 | 21.1 | 178.5 | 159 | 156 |
| Severia | BMP | 56.9 | 47.6 | 28.9 | 83.3 | 80.5 | 27.7 |
| Severia | Tank | 26.9 | 17.1 | 15.7 | 57 | 46.1 | Blocked |
| Severia | Scouts | 128 | 94.9 | 59.9 | 208.3 | 211.7 | 66.6 |
| Severia | Machine gun | 85.4 | 52 | 45.2 | 192.6 | 120.7 | 211 |
| Severia | Engineers | 79.9 | 50.5 | 35.3 | 173.1 | 128 | 163.7 |
| Severia | Recon car | 14.3 | 9.1 | 9.5 | 41.6 | 46.4 | Blocked |

The capture columns count games in which the player took that flag at least once by the cutoff. Each row covers 24 games. Duration is the median match length in seconds.

| Faction | Opening | Center by 90s | Ford by 120s | Wins | Duration |
| --- | --- | ---: | ---: | ---: | ---: |
| Orelia | All to center | 24 | 0 | 5 | 205.1 |
| Orelia | Split | 24 | 0 | 0 | 261.5 |
| Orelia | Delayed split | 24 | 0 | 3 | 267.8 |
| Orelia | Reinforce | 24 | 0 | 1 | 211.4 |
| Orelia | Take the span | 22 | 0 | 4 | 252.5 |
| Orelia | Western flank | 0 | 0 | 0 | 234.8 |
| Orelia | Hold the bank | 0 | 0 | 0 | 245.1 |
| Severia | All to center | 24 | 0 | 1 | 247.7 |
| Severia | Split | 24 | 0 | 1 | 308.8 |
| Severia | Delayed split | 23 | 0 | 5 | 305.4 |
| Severia | Reinforce | 24 | 0 | 0 | 221.8 |
| Severia | Take the span | 20 | 24 | 14 | 339.3 |
| Severia | Western flank | 0 | 24 | 0 | 360.9 |
| Severia | Hold the bank | 0 | 0 | 0 | 303.3 |
