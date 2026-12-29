# The Relief Column

[Open campaign headquarters](https://contact-front-solo.tkh.workers.dev/?map=orchard&campaign=hq)

Sugarlands has one night of fuel left. Lead an Orelian column through the orchard, deliver fuel and bring the wounded home. You can inspect all five chapters before committing your first team. Choose **Campaign** from any battlefield to return.

## Orders

| Chapter | What ends the mission | What follows you |
| --- | --- | --- |
| 01 · First light | Guard the Junction for 20 uninterrupted seconds. | The survivors escort the tankers. Engineers arrive with your choice of a tracked carrier or rifle squad. |
| 02 · The fuel run | Unload two trucks. Secure the Fork, clear a bend and hold its depot through unloading. A single delivery counts if both other trucks are lost or the remaining convoy is stranded. | Two loads unlock a choice between an armored bridge crossing and a scout detachment at the trestle. One sends you to the western trestle. With no delivery and no way through, retry the mission. |
| 03 · Across the river | Guard the Steel Span and North Bridgehead together for 25 seconds. With one allocated load, guard the Ruined Rail Trestle and Grain Silo instead. | Your column receives an anti-armor team and a choice of a medium mortar or breach team. |
| 04 · Break the line | Guard Laurel Gate and the Citadel together for 45 seconds. | The next battle uses the same buildings with their remaining structural health. Destroying cover now can make the return harder. |
| 05 · The road home | Stop the attack from the west. Guard the Gate for 90 seconds from contact. Once no attackers remain, a 10-second hold suffices. If Severia controls the Gate uncontested with troops for 25 seconds, the column is cut off. | Review the surviving teams and the cost of the operation. |

The field clock shows elapsed time. Tickets and the regular skirmish deadline cannot award campaign victories. The marked flags need a friendly presence. Contested ground interrupts the hold. Select infantry and right-click an objective to use nearby cover. Press **P** on the return to preview **Dig in**, **Foot screen** or **Keep reserve**. Check the proposed positions before committing. Mortars keep their posts.

## Between battles

Pick **Field orders** at the top of the roster before missions 02–04. Switch freely before departure. Only the new detachment changes, and your choice saves immediately. If two or more tankers deliver fuel, choose the Steel Span to bring an extra carrier or divert fuel to Sugarlands and follow the scouts across the trestle. The operation map and objectives update with your decision. With a single delivery, the trestle is your only route.

- Team names, missions served, surviving personnel, vehicle hull health, primary ammunition and anti-armor rounds travel with the column. Time served is a record of service. Combat stats stay the same.
- Surviving personnel recover between missions. Main ammunition is topped up to at least 40%. Scheduled attachments and relief teams give a badly depleted force a way back. Building damage and up to 96 surviving shell holes carry into the return mission. Both sides can use these craters as cover. Smoke and wreck positions reset.
- Earn four requisition points per win, plus one if every team survives or two for a full convoy delivery. You can bank eight. A supply drop costs one. Four replacement personnel or a workshop visit cost two. A rifle reserve costs four. An IFV costs five, discounted to four on the return if no armor survived. Purchases save immediately. Available slots vary by chapter.

## Saves and retries

This release keeps an active timeline, one optional alternate timeline and one field checkpoint in the current browser profile on this site. Use **Menu → Save & exit to HQ** before leaving. The field also saves periodically during battle and when the page hides. Deployment starts over if you leave before starting. The skirmish save is separate. Clearing site data removes local progress. No cloud account or sync is required or connected.

Choose a cleared chapter to retry it with its original roster. Winning that retry lets you keep the original or confirm replacement. Replacing it removes later progress and purchases. Rewards cannot be collected twice. A failed attempt leaves accepted results intact. Starting a different attempt replaces the active field checkpoint after confirmation. Replay downloads and practice forks are separate from campaign progress.

To try different orders without risking your accepted progress, select a cleared mission and choose **Rewind here**. At the final mission, select **Review final mission** first. Confirm to return to its original starting roster, purchases, remaining points and battlefield damage. **Switch timeline** takes you back, keeping both runs. Progress on one never pays out in the other. A second rewind replaces the spare timeline after a warning. Finish or abandon any active field checkpoint before rewinding or switching.

## Workflow for a future battlefield

1. Write a mission card with the location inspiration, entry force, mandatory terrain, alternative route, loss condition, and a visible consequence in the following chapter. Test the premise on existing terrain first.
2. Draw the crossings and cover at gameplay scale. Check foot, wheeled, tracked and crew paths, both directions, deployment zones, populated objectives and camera alignment. Keep durable site IDs stable. If using the existing map format, stay within the 32-building mask.
3. Pick reusable assets in the model library. Capture matching approach, tactical, overhead and damaged views. Verify scale, grounding, LOD transitions, collision and sight lines in WebGL. Keep experimental Blender review tooling outside the shipping build.
4. Register the map in scenario selection, deployment, AI, briefing, map geometry, guide, replay worker and offline assets. Add the chapter definition, roster limits, resupply, headquarters art, objective rules, carryover and return behavior. Version saves before changing old chapter indices or replay semantics.
5. Exercise the weakest legal force and a fully equipped force. Test both outcomes, interrupted holds, save and resume, old and new replays, and an earlier retry with later chapters cleared. Publish route traces and matched screenshots to the local studio board before release.
