# Contact Front

**[Play the single-player game](https://contact-front-solo.tkh.workers.dev/)** · [Game guide](docs/GAME_GUIDE.md) · [Watch the trailer](docs/media/contact-front-trailer.mp4) · [Trailer credits](docs/media/CREDITS.md) · [Media library](docs/media-index.md)

Contact Front is a real-time tactics game for desktop browsers. Command a platoon on either side of a river crossing, escort three fuel trucks through an ambush, or fight for a mountain pass. Pause to give orders, then watch your squads carry them out together.

[![An Orelian tank follows its carrier into smoke on the Siversk steel bridge, with the unit roster, objectives, fire support and minimap visible](docs/images/battles/siversk-crossing.webp)](https://contact-front-solo.tkh.workers.dev/?map=siversk)

*The Last Span, 29 seconds into battle. The carrier has reached the smoke. The tank is still exposed on the bridge.*

## The Relief Column

[Start the five-chapter campaign](https://contact-front-solo.tkh.workers.dev/?map=orchard&campaign=hq) · [Orders, roster and saves](docs/campaign.md)

Lead the same platoon from Orchard Vale to Laurel Gate. Deliveries at Broken Axle decide which crossing you need at Siversk. Take the pass, then defend it from the other direction using the buildings you left standing. Spend requisition points on survivors or fresh teams and retry a mission before deciding whether to replace your result. Progress saves in this browser.

## Your first five minutes in skirmish

Open [First Light](https://contact-front-solo.tkh.workers.dev/?map=orchard) with a mouse and keyboard. Choose **Orelia**, check **Coach me through the opening** and press **Play**. In **Tactical Deployment**, keep the Junction formation and click **Start battle**. You have six teams, three flags and eight minutes.

1. **Scout the lane.** Start with your scouts selected. Press **Q**, then click **Orchard** in the objective bar. Press **Space** to run the clock.
2. **Get across the road.** When the shooting starts, pause. Choose **Mortar smoke** on the command bar and click between the enemy and the crossing. Wait for the cloud to form before sending the rifles across. Smoke also blocks your view.
3. **Hold the Junction.** Right-click the objective with infantry selected to find nearby cover, or send a squad straight into the Old Post Office. Keep the tank where it can cover the approach. Holding two flags drains enemy tickets.

After the battle, open **Watch replay**, drag the timeline back before your crossing and choose **Play from here**. Try the other flank. The original recording stays intact. Saves and replays live in the current browser on that site.

## Explore the maps

[Orchard Vale](https://contact-front-solo.tkh.workers.dev/play/?map=orchard&explore=1) · [Broken Axle](https://contact-front-solo.tkh.workers.dev/play/?map=axle&explore=1) · [Siversk](https://contact-front-solo.tkh.workers.dev/play/?map=siversk&explore=1) · [Laurel Gate](https://contact-front-solo.tkh.workers.dev/play/?map=laurelgate&explore=1)

Choose **Explore map** before a battle for a free camera with no HUD, objectives or troops. Drag or use WASD to pan, scroll to zoom, and right-drag or press **[** / **]** to rotate. **Home** restores the opening angle. **Esc** opens the mission briefing.

On touchscreens, drag with one finger in Explore. Pinch to zoom, twist to rotate and slide two fingers to pan. Tap the map for **Maps**, **Reset**, **Copy view** or **Briefing**. Copy view makes a link that opens the same camera position on another device.

For automated inspection, add `&x=35&z=-192&height=92&yaw=-0.8` to the Laurel Gate link for the Highline. Coordinates are in metres from the map centre, positive east and south. Height accepts 9–1250 and yaw is in radians. Wait for `canvas[data-explorer="ready"]` before capturing. To move in the same page, run `await window.__ironCrossingGame.explore({x: 368, z: -14, height: 75, yaw: 0})` in the browser and capture the next view. The explorer runs without a battle clock or save.

## Four battlefields

The gallery pairs a close view of each battlefield with a link to its full command interface. All ten captures here come from the game running in Chrome with WebGL2. The four close views use a lower camera angle with the interface hidden.

| [First Light · Orchard Vale](https://contact-front-solo.tkh.workers.dev/?map=orchard) | [Broken Axle · Saint Anne](https://contact-front-solo.tkh.workers.dev/?map=axle) |
| --- | --- |
| [![The windmill and farmhouse beside the road at Orchard Vale](docs/images/battles/orchard-windmill.webp)](docs/images/battles/orchard-windmill.webp) | [![St. Anne’s church stands between a rifle team and a burning wreck at the Fork](docs/images/battles/axle-church.webp)](docs/images/battles/axle-church.webp) |
| The mill checkpoint has gone silent. Take the Junction or slip through the trees to the far flag. [See the opening patrol](docs/images/battles/orchard-patrol.webp) | Deliver two of three fuel trucks. Clear a bend and choose a road before the trucks leave the Fork. [See the convoy controls](docs/images/battles/axle-escort.webp) |
| **[The Last Span · Siversk](https://contact-front-solo.tkh.workers.dev/?map=siversk)** | **[Laurel Gate · Smokies](https://contact-front-solo.tkh.workers.dev/?map=laurelgate)** |
| [![Armor and dismounted infantry at the crossroads on the south bank](docs/images/battles/siversk-column.webp)](docs/images/battles/siversk-column.webp) | [![The red gristmill, waterwheel and steel footbridge on the West Prong](docs/images/battles/laurel-gristmill.webp)](docs/images/battles/laurel-gristmill.webp) |
| Commit armor to the steel span, send infantry through the western ford or take the long way round on the eastern pontoon. [See the crossing](docs/images/battles/siversk-crossing.webp) | Lead Orelia through the gorge or command Severia’s defense. The ridge and ravine offer ways around the guns at the gate. [See the approach](docs/images/battles/laurel-approach.webp) |

[Mission briefing](docs/images/battles/laurel-briefing.webp) · [Tactical Deployment](docs/images/battles/siversk-deployment.webp) · [Infantry models](docs/images/field-teams.jpg) · [Crew weapons](docs/images/crew-weapons.jpg) · [Listen to First Light](docs/field-review/first-light-mix.mp3) · [All captures, concept art and game assets](docs/media-index.md)

## Browser playtesting

Run `npm run playtest -- orchard --show` after installing dependencies to open a fresh solo game. [Drive it through normal player controls](docs/agent-playtest.md), inspect screenshots, or reproduce a bug from a recorded command file.

[Author and test starting formations](docs/deployment-authoring.md) · [Run an overnight review](docs/nightly.md) to compare matching map views, test five campaign chapters and check battle replays.

## Tactical controls

| Input | Action |
| --- | --- |
| Click or drag a box · Shift to add | Select units |
| Right-click · Shift + right-click | Move or queue another waypoint |
| Right-click a building or flag | Occupy the building or take cover near the objective |
| Q · J · U | Advance and engage, rush or sneak. Give two rifle squads the same **Q** ground order to alternate covering fire when they engage the same infantry. |
| F then click · X then click | Fire from your position or close in for an assault |
| K then click · H | Find cover nearby or halt |
| N · Shift + N | Board or dismount, or turn the camera north |
| Shift + E · Shift + B | Aim mortar HE or mortar smoke from an available crew |
| E · B | Call an off-map barrage or smoke screen |
| O · Shift + L | Open the command map or reduce friendly labels |
| Space · Backspace while paused | Pause or resume solo play, or undo the latest planned order |

The [game guide](docs/GAME_GUIDE.md) covers tactics and systems. Open **Field manual** from the mission board for the in-game reference.

## Quickstart

Use Node.js 22.19 or later and npm. Node.js 24 or later also runs the optional controller tests.

```sh
npm ci
npm start
```

Open the [mission guide](http://127.0.0.1:4173/guide/) for a lightweight preview of all four battles, or [go straight to the game](http://127.0.0.1:4173/). Each image marker opens a short field manual. Share a particular briefing with a link like [Laurel Gate](http://127.0.0.1:4173/guide/#laurelgate).

The local server includes a WebSocket lobby. Two players can connect to the same server and join the same room. The public single-player site and offline build omit the lobby. The 3D view requires WebGL2, with a tactical map fallback.

| Task | Command | Result |
| --- | --- | --- |
| Play offline | `npm run build:offline` | Open `playtest/index.html` directly and keep the folder together. |
| Build static assets | `npm run build:dist` | Writes the standard distribution to `dist/`. |
| Build single-player | `npm run build:solo` | Writes the standalone game and fallback guide to `dist-solo/`. |
| Build the Blood website | `npm run build:site` | Renders the homepage, mission guide, terrain viewer and Worker with the game at `/play/`. |
| Build multiplayer | `npm run cf:build` | Builds the Cloudflare Worker and static assets without publishing. |
| Preview single-player | `npm run preview:solo` | Runs the local Workers preview. Stop it before rebuilding. |

The browser runs replay verification and long seeks in a Web Worker. Hosted builds include the checked-in Blood WebAssembly terrain module. Local source and offline play work without a Blood compiler. See [performance and hosting](docs/performance.md) for the build, fallback paths and cost tradeoffs.

### Tests and distribution

```sh
npm test
npm run test:laurel
node src/game/runSimCli.js 100
node scripts/field_trials.cjs 12 siversk
node scripts/combat_trials.cjs 16 --fixed
node scripts/render_audio.cjs battlefield.wav
```

The simulation audit checks seeded replays, crossing rules and numerical errors. The field and combat trials exercise different force compositions. The audio command renders a 16-second stereo sample. Add `--stress` for overlapping fire.

To run the [controller tests](scripts/controller_smoke.cjs) across all four maps, install the optional canvas and DOM dependencies separately. This example uses a POSIX shell and a temporary directory.

```sh
test_dir="$(mktemp -d)"
npm install --prefix "$test_dir" jsdom@31 @napi-rs/canvas@0.1
NODE_PATH="$test_dir/node_modules" npm run test:controller
```

### Publish the solo release

Follow the [Blood website setup](site/README.md) for Blood, Thermite and Cloudflare authentication. Run `npm run check:solo` for a dry run. To publish the reviewed site, run `npm run deploy:solo`. The separate `npm run cf:deploy` command targets multiplayer.

Check the [public site](https://contact-front-solo.tkh.workers.dev/). Start a guided battle, issue a smoke order and test replay playback. Verify that `/ws` returns 404 and the homepage returns the `X-Robots-Tag` header. The site is public. Its noindex directive asks search engines to skip it, and anyone with the link can play.

## Architecture

| Area | Where to start |
| --- | --- |
| Simulation | [30 Hz battle logic](src/game/simCore.js), [AI commander](src/game/aiCommander.js), [replay takeover](docs/replay-takeover.md) |
| Maps | [Scenario selection](src/game/scenario.js), [Orchard Vale](src/game/orchardData.js), [Saint Anne](src/game/axleData.js), [Siversk](src/game/mapData.js), [Laurel Gate](src/game/laurelGateData.js) |
| Presentation | [Controller and orders](src/game/gameController.js), [Three.js battlefield](src/game/battleRenderer.js), [tactical map](src/game/fieldMap.js), [combat audio](src/game/combatAudio.js) |
| Art | [Model library](docs/model-library.md), [skins](docs/model-skins.md), [Blender pipeline](docs/MODEL_PIPELINE.md), [visual review](docs/art-watch.md) |
| Match hosting | [Local relay](server.js), [multiplayer Worker](worker/), [distribution builder](scripts/build_dist.mjs) |
| Design studies | [Map room concepts](docs/MAP_ROOM.md), [crossing study](docs/MAP_STUDY.md), [Broken Axle](docs/BROKEN_AXLE.md), [Laurel Gate research](docs/park-gate-research/RESEARCH.md), [playtest notes](docs/PLAYTEST_27.md) |
