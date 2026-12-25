# Laurel Gate playtest checklist

Preserve the 960 × 640 m battlefield and make more of it worth visiting. Keep the successful town-to-lodge advance viable. Check each route from the normal play camera.

## 1. Open the ridge

- [x] Add occupiable stops at the timber office, watch station, mill and packhouse.
- [x] Give vehicles a second ascent from the valley.
- [x] Add at least two separated infantry routes through the rock band.
- [x] Draw the new paths on the ground, map and briefing.
- [x] Test uphill and downhill movement, wheeled clearance and terrain picking.

## 2. Make the battle visible

- [x] Cut long traversed trenches into the slope and valley floor.
- [x] Let squads use cover anywhere along those runs.
- [x] Group shell holes in staggered strings that lead to the next position.
- [x] Preserve exposed gaps between cover, especially at the main crossing.
- [x] Check soil, timber, lip shadows and rubble at play height.

## 3. Give the flanks destinations

- [x] Scatter field posts between existing objectives.
- [x] Give each a distinct plan, open entrances and an identifiable supply point.
- [x] Seat wire baskets, earth fill, sandbags and canopies on local terrain.
- [x] Use the same cover data for the models, infantry and targeting.

## 4. Make loading readable

- [x] Walk the team up to the hull for both pickup and boarding orders.
- [x] Board soldiers in sequence while the carrier waits.
- [x] Handle interruption, cancellation and AI reassignment.
- [x] Check the original bridge battle and replay determinism.

## 5. Improve the last few metres

- [x] Give maneuver teams a limited grenade for nearby threats and occupied buildings.
- [x] Respect sight, friendly positions, suppression, surprise and time to react.
- [x] Show the throw, impact and a readable combat cue.
- [x] Pair assaulting units with a covering element on either side.
- [x] Alternate movement and shooting using actual weapons and ammunition.
- [x] Respect player commands and release support when contact ends.

## 6. Clear the view and qualify the release

- [x] Shrink idle and crowded unit plates. Keep selection, hover detail and warnings clear.
- [x] Compare combat and deployment frames at 1280 × 720 and 1920 × 1080.
- [x] Run four strategies across eight matched seeds, controller tests and the full suite.
- [x] Check the deployed bundle against the tested build and refresh the local review.

## Try it in a battle

- Follow Timber Grade by vehicle. Compare it with a squad taking Logger’s Trace, Gate Steps or River Cut. A move order between elevations takes travel time and slope into account.
- Use **K** to seek nearby cover or click a specific trench bay. Both sides can use the five field posts and draw from their finite supply cases. The shelter at the aid post is scenery and does not restore casualties.
- Select two infantry teams, press **X** and click a defended building. The covering team stops to fire. The advancing team can take over when it is 10 m ahead and has acquired its target. A solo team can draw support from an eligible idle squad within 90 m.
- Try **U** to approach a crew from behind. Stop within 9–18 m with a frag remaining. A safe, visible target can trigger a throw. Smoke, suppression, friendly troops and hold fire can prevent it.
- Order a pickup during battle. Watch the last rider get aboard before the carrier moves. Initial placement in Tactical Deployment stays instant.
- Press **Shift+L** for fewer friendly labels. Hover or select to see details. **L** still jumps to the latest alert.

## Release observations

The fieldworks build at `1d4216d` added 13 long trenches and 99 shell holes, bringing the totals to 25 and 113. The settlement pass at `94081ee` brought the building count to 31. The deployed solo bundle matched the local build byte for byte.

| Computer attack plan | Wins across seeds 2026–2033 |
| --- | --- |
| Frontal charge | 0/8 |
| Smoke and breach | 7/8 |
| Highline Bypass | 8/8 |
| Double envelopment | 8/8 |

All 346 tests and the four controller scenarios passed. Siversk retained `0x6376E502` for seed 2026. Chrome Vulkan checks covered 1280 × 720 and 1920 × 1080. Across 3,762 route samples the maximum terrain picking error was under 0.013 m.

The two flanking plans won every automated match. Human playtests should check whether the defensive reserve responds quickly enough to a committed flank and whether the shelf is easy to read from the valley. Timing changes can alter playback of older recordings.
