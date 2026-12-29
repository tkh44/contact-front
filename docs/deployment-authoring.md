# Author a Tactical Deployment

Players should be able to inspect the map, understand the recommended opening and start immediately. Each alternative should visibly change the approach. A plan places units and sets their facing. Movement still requires an order.

## 1. Define what each side can reach

1. Register the map in `scenario.js` and its data in `mapData.js`. Keep the browser selector and the CLI map loader in sync. Verify the audit actually lists the new map.
2. In map coordinates, mark the first objective each lane serves. Walk the route as infantry, then drive it as a wheeled vehicle and a tracked vehicle. A unit may defend a crossing from the bank if the position actually counts toward control. A line to a flag alone proves little.
3. Define both setup rectangles, any chapter-specific change in `setupZoneFor(faction, chapter)`, and the direction of advance. Keep them inside the 960 × 640 m bounds. Keep buildings within the 32-slot collision mask. Include real roads, covered approaches and enough room for duplicate units. Keep convoy exits clear.
4. Create distinct opening choices in `deploymentPlans.js`. Register three lanes per side in the order used by `laneFor`. Choose the recommended plan first. Give each a stable ID, an opening order key, a short label and a description that explains who is leading and where. Keep old IDs and layouts available for replay.

Each lane needs an objective ID from the live map and three anchors in metres, with X first and Z second. This Orchard example stages rifles beside the road, a vehicle on it and an officer behind the lead.

```js
lane('Junction', 'vl1', [-16, 189], [0, 203], [-26, 221])
```

Author the opposing side separately. Laurel Gate advances along X, and its final campaign mission reverses the advance. The return starts east of the Gate in a smaller setup rectangle. Choose anchors that still work after structures collapse.

## 2. Fit and explain the force

- Use `deploymentAssignment(unit, planId, chapter, state)` to resolve roles, duplicate units and passengers consistently. Pass the state so a second squad receives its own assignment. Keep the reason short enough for the roster.
- Use `computeDeployPresetLayout` in `deploymentPresets.js` for deterministic placement. Search close to the anchors using terrain, buildings, physical cover and friendly reservations. Hidden opponent locations must never guide the choice. Preserve fixed units, fuel trucks and loaded carriers.
- Check that the command team's actual radius reaches the main group. Leave room for supporting weapons. A field gun needs an approach to watch. A mortar needs a safe setup site. An engineer needs a short path to the vehicle it supports.
- Keep preview and application identical. Send `APPLY_DEPLOY_PRESET` before `START_BATTLE` and record both in order. Choosing a different plan, editing the force or boarding a vehicle must leave the battle clock at zero.

## 3. Run the release checks

From the repository root with dependencies installed, use the full table for review and JSON for individual route estimates.

```sh
npm run audit:deployment
node scripts/qa/deployment-audit.cjs --map laurelgate --json > /tmp/laurel-plans.json
node scripts/qa/deployment-audit.cjs --legacy
node --test src/game/deploymentAudit.test.cjs src/game/deploymentPlans.test.cjs
npm run test:controller
```

The audit loads each scenario in a clean process. A failure names the map, faction, roster and plan where applicable. It checks two seed parities, all force presets, a lone scout, full-budget scout and tank formations and a reordered mixed force. Broken Axle uses its fixed roster. Its unselectable Severian side is a simulation check. Campaign fixtures advance synthetic victories through the real reinforcement code, including one-load and two-load outcomes and a return with every building ruined. No browser saves are accessed.

The table shows balanced and campaign cases. The totals also include custom forces. Use `--legacy` to compare with the old Default skirmish preset. The legacy comparison excludes campaign and route checks because the old preset has no lane assignments.

| Column | Interpretation |
| --- | --- |
| HQ | Non-officer units within a friendly command radius |
| Cover | Units at medium or high cover at placement |
| Roads | Vehicles starting on asphalt, cobbles or mud road out of all placed vehicles |
| Lanes | Distinct named approaches receiving a team |
| Routes | One eligible foot and one vehicle sample where present per assigned lane |
| LongestM | Longest sampled movement distance in metres |

For balanced and campaign plans the route test uses the movement preview a player gets by clicking the assigned flag. A sample must start in control or end at a position accepted by `controlsObjective`, including valid garrisons and prepared positions outside the ring. The replay check starts from recorded commands and compares hashes at battle start, including a pre-boarded formation change where possible. Projected travel time excludes combat. Routes do not establish tactical safety, sustained traffic flow or win rates.

## 4. Inspect the opening in Chrome

Use the [player CLI](agent-playtest.md) against a matching local build. Check all plans from each playable side at 1280 × 720 and 1920 × 1080. Capture the overview and one close view before and after each edit. Inspect unit overlap, labels, the first vehicle turn, a forward infantry path and whether the plan description matches what you see. Use the alternate campaign approach and switch plans with a passenger aboard. Watch the first minute after issuing orders. Record blocked exits, dangerous exposure, missing support and misleading assignments separately from the automated checks.

Run the deployment framing check against a local browser build with the debug controller exposed. The optional second argument is the output directory.

```sh
node scripts/qa/deployment-views.cjs http://127.0.0.1:4956/ "$HOME/.local/share/contact-front-ops/persistent-war/plan-views"
```

The script opens each selectable skirmish side in Chrome, captures the initial formation, then clicks both alternatives. It writes full-size JPEGs and `views.json` with the GPU, visible panel rectangles, projected unit centers and label hitboxes. Missing views, hidden or obstructed unit centers and browser errors fail the run. Missing or obstructed labels are warnings. Inspect the images for clutter and overlap with map annotations. This check covers the default rosters and skips convoy trucks and embarked passengers. It does not test campaign or custom-force camera framing.
