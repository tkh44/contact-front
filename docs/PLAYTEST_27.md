# Contact Front · 27 changes for the next playtest

The first test is a fight over the Junction. Can I get rifles across a dangerous road, understand who stopped them, recover, and tell when I need to change plans? Check both sides and both maps. Each numbered item describes what a player should be able to see, hear or do.

## 1–6 · Maneuver and recovery

1. Give a pinned platoon a way back into the fight. A command unit can Rally nearby infantry, with a cooldown and no healing or resurrection.
2. Give the commander's position a clear purpose. Show Rally reach, affected squads and readiness before committing it.
3. Let a player order infantry to Seek cover near a chosen point. Prefer real protection, preserve ordinary precise movement, and never drag vehicles along.
4. Explain where the squad will actually stop. Preview the chosen cover and its protection, including when no better spot exists.
5. Make a squad's own smoke land toward the visible threat when the player gives no direction. Preserve explicit smoke placement.
6. Keep a suppressed gun from pinning an advancing squad as effectively as a fresh one. Test the return fire in both directions.

## 7–13 · Graphics and model quality

7. Improve silhouettes and ground contact at the zoom levels where the player gives most orders.
8. Add recognizable vehicle field equipment and stowage to the actual battle models.
9. Give moving armor visible running gear motion tied to distance traveled, including reverse.
10. Make a tank shot move the gun and settle back into battery.
11. Distinguish infantry roles with modeled equipment at close range, including ordinary rifle squads.
12. Give moving vehicles a short terrain-sensitive dust or road wake that dies down after stopping.
13. Break the repetitive ground pattern at tactical zoom while keeping roads, field edges and protective terrain legible.

## 14–19 · Sound

14. Give rifles and machine guns different attack, cadence and mechanical detail.
15. Make the tank report distinct from the explosion at the point of impact.
16. Let nearby rounds passing across the camera produce a directional crack.
17. Separate tracked and wheeled engine character, including throttle changes and deceleration.
18. Give the two theaters their own quiet environmental ambience.
19. Keep orders and urgent signals intelligible in a dense firefight. Verify the busy mix and silence on pause.

## 20–27 · Command and consequences

20. Make an enemy attack on a held objective noticeable before the flag is gone. Let the player jump there.
21. Give each flag an understandable live status, including neutralization and a contested fight.
22. Show how long the losing side's tickets can last at the current rate, without pretending the forecast is certain.
23. Provide a shortcut that finds the next idle squad without stealing units from active orders.
24. Give a selected group a concise readiness summary and make it possible to select just its infantry or armor.
25. Name the right mission in the report and tell the player which position changed hands.
26. Reconstruct the decisive swings in control from the actual match and make the locations inspectable.
27. Let the player replay the lead-up to a turning point without sitting through the entire opening.

## First Light playtest

All 27 changes are implemented in the local build. To try the recovery orders, start **First Light** as Orelia and use **Secure two**. Keep the commander within 55 m of the rifles. When they get pinned, pause, select the commander and use **Y** to rally. Select the rifles, use **G** for smoke and **K** to pick a protected position. Watch the destination circles before clicking. Orange marks exposed ground.

In a Chrome playthrough, the rifles got pinned near the mill. Rally, smoke and a move to cover helped them rejoin the fight. Orelia held the Orchard and Junction and won 160–0 at 03:14. Watching the Junction capture from the report reproduced the result at tick 5,839. This is one match. In the [scripted map study](./MAP_STUDY.md), Orelia still struggled on Siversk when the player gave no follow-up orders.

- [Recovery in play](./field-review/first-light-recovery.jpeg) and [the original report](./field-review/first-light-report.jpeg) were captured before the final control layout adjustments.
- [Tank and carrier](./field-review/tank.png) and [infantry patrol](./field-review/patrol.png) show the live WebGL models with the HUD hidden and a closer camera than normal play.
- [Listen to the 16-second stereo mix](./field-review/first-light-mix.mp3). The game sound engine rendered a scripted sequence for comparison. Chrome audio tests checked peak levels under load and silence on pause. Listening on speakers and headphones remains a playtest task.
