# Play a battle through Chrome

Run `npm ci` once in the checkout. The player uses installed Chrome on Linux, or a Chromium binary specified in `CHROME_BIN`. If neither is installed, run `npx playwright install chromium`. Use Node 20 or newer.

```sh
npm run playtest -- laurelgate --show
```

This opens the deployed solo build. Omit `--show` on a headless machine. For a local build use `--base http://127.0.0.1:4173/play/` with the game served there. Point at the actual entry page. Choose `orchard`, `axle`, `siversk` or `laurelgate`. Add `--mode campaign` for a new campaign or `--mode explore` to scout. Linux uses Vulkan by default. Set `CF_DEFAULT_GPU=1` for browser defaults.

## A turn at the controls

Agents can start the command with a persistent terminal, wait for Ready and send lines to stdin. A single process keeps its browser open between actions. Run separate processes for independent players. Each gets a fresh browser profile, an independent artifact folder and its own local saves. No remote debugging socket or running user profile is needed. Sound is muted.

```text
controls
click #place-battle
click #btn-start-battle-now
wait 800
click #btn-hud-pause
expect paused
squad 1
wait 500
shot
```

Open the printed PNG. At the default 1280 × 720 viewport, try the next block on Orchard. Coordinates are screen pixels measured from the upper left of the original capture. For a different size use `--size 1920x1080`.

```text
right 740 340
expect 1 planned
key Space
wait 500
look
shot
errors
quit
```

Check the selected squad's order after resuming. Compare a later screenshot for actual progress and watch for a new contact or a blocked path. Pause while thinking. The game clock continues while the terminal waits for input.

| Command | What it does |
| --- | --- |
| `look`, `controls`, `shot` | Read onscreen text, list rendered controls with IDs and centers, or capture pixels. A clipped or covered control may require scrolling. |
| `click #btn-hud-pause`, `click Menu` | Click by ID or exact visible text. A leading keyboard shortcut can be omitted, as in `click Sneak`. Use coordinates for duplicate labels. |
| `squad 2`, `add 3` | Click roster row 02 or Shift-click row 03. |
| `left 600 360`, `right 580 412`, `queue 705 367` | Select, give a contextual order, or Shift-right-click a waypoint. |
| `double 500 400`, `hover 500 400` | Double-click or move the pointer. |
| `drag 400 200 650 450`, `drag 500 300 640 300 right` | Drag with the left, right or middle button. |
| `wheel 640 360 -200`, `hold w 500` | Scroll under the pointer or hold a key for milliseconds. |
| `key Shift+b`, `key Escape` | Use a keyboard shortcut. |
| `wait 400`, `expect 1 planned` | Allow time to pass or wait up to 6.5 seconds for visible text. |
| `errors`, `quit` | Inspect diagnostic events or finish and close Chrome. |

## Inspect maps with phone gestures

```sh
npm run playtest -- laurelgate --mode explore --phone
```

Chrome emulates touch at 390 × 844 with a device scale factor of two. Add `--size 844x390` for landscape. PNGs use CSS pixels, so their coordinates match commands exactly. Start with `shot` and inspect it before picking a location. At the default phone size try the following sequence.

```text
shot
pinch 195 422 40 100
shot
pinch 195 422 80 80 30
pan 195 422 290 350
shot
tap 195 422
expect Reset
controls
shot
errors
quit
```

- `tap X Y` touches a point. In Explore a tap reveals the map controls for five seconds. Use `controls` to find the center of a visible button and tap those coordinates.
- `pan X Y X2 Y2` and `swipe X Y X2 Y2` drag one finger between points.
- `pinch X Y R1 R2 [DEGREES]` moves two fingers centered on X and Y. Radii are distances in pixels from the center to **each** finger, starting horizontally. Increasing the radius zooms in. Decrease it to zoom out. Equal radii allow a pure twist. Positive angles turn the fingers clockwise, with a limit of 180° either way. Keep the full gesture on screen and use radii of at least six pixels.

Run `node scripts/qa/phone.cjs` for five simultaneous Explore sessions on the deployed maps. Optionally append a local game URL ending in `/play/`. This smoke test also needs `@napi-rs/canvas` from the [Nightwatch setup](nightly.md). It saves six PNGs per session and compares scene movement, visible controls and the reset frame. It exercises Chromium touch input and cannot establish physical device performance or Safari compatibility.

## Reproduce a bug

The first line prints a private temporary folder. Use `--out /tmp/my-new-folder` for an explicit new directory. It contains a command file, timed JSONL events, requested PNGs and any browser, WebGL or request errors. A failed command also attempts a screenshot. A piped run stops on command failure. Browser errors make the final exit status nonzero. In a terminal, a mistyped command lets you try again.

```sh
node scripts/qa/player.cjs orchard < /path/to/steps.txt
node scripts/qa/player-smoke.cjs https://contact-front-solo.tkh.workers.dev/play/
```

The first command repeats inputs. Record waits and use the same build, map and viewport. Timing, random skirmish seeds and manual input can change results. Use an in-game replay for exact simulation history. The second command opens five games together and checks the visible order transition on all four maps.

Add `--trace` to collect a Playwright trace and finish with `quit`. Open it locally with `npx playwright show-trace /path/to/trace.zip`. Keep raw traces private because they can contain network and storage details. For the board, share a cropped or reviewed capture, build, map, viewport, steps, expected result and observation. Keep scores and screenshots grounded in what a player can see.

## Inspect an existing replay

Use a trusted local build and a recording made with compatible game rules. This example opens Siversk through the normal Replays file picker. The player accepts local loopback origins only for file imports. Omit tracing when testing personal recordings.

```sh
npm run playtest -- siversk --base http://127.0.0.1:4173/play/ --replay /path/to/recording.json
```

Enter `camera director` to follow the action, `camera free` for a detached camera, or select a friendly roster row and enter `camera follow`. Use `click #replay-play` to pause, `click +5s` to advance, and `shot` to save the current frame. The recording path stays out of the command file. Supply it again when replaying the commands.
