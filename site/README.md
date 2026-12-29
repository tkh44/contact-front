# Contact Front website

[Homepage](https://contact-front-solo.tkh.workers.dev/) · [Studio](https://contact-front-solo.tkh.workers.dev/studio/) · [Terrain sight](https://contact-front-solo.tkh.workers.dev/guide/terrain/) · [Campaign HQ](https://contact-front-solo.tkh.workers.dev/play/?map=orchard&campaign=hq)

The site follows [Blood's site](https://github.com/anomalyco/blood/tree/dev/site) and [blood-web](https://github.com/anomalyco/blood-web/tree/c5a040364734a80a847bca44cd63f6c66fcfdd15). The browser receives rendered HTML and resumes the mission selector in WebAssembly. The native builder emits the homepage, guide, Studio, terrain viewer and 404 page. The Cloudflare Worker uses a separate Blood module and the blood-web adapter. The existing Three.js game and local saves stay on the same origin.

## Build and verify

Install the repository npm dependencies, Blood 0.0.25, Clang, wasm-ld, Git, Bash and Thermite 0.0.6. The website build uses the pinned blood-web commit from BLOOD_WEB_DIR or ~/github/blood-web. If absent it fetches the pinned version into site/target. Run from the repository root.

    npm run check:solo
    npm run preview:solo

The build runs the native app and Worker tests, check and lint, compiles both Wasm modules and the native site builder, and includes the game from npm run build:solo. It reuses the guide art, CSS and checked-in [terrain plots](../blood/atlas/README.md). Keep site/dist and site/target untracked. site/target/build-manifest.json lists the hashed asset URLs. The packaging tests check all three Wasm modules and game paths.

Visit /, /guide/#orchard, /guide/terrain/?map=axle, /play/ and /?map=orchard&campaign=hq. Confirm the briefing opens and links to the field manual, missions switch, browser back works, terrain plots load and Campaign HQ opens. Import a completed replay, scrub and enter practice. The guide must avoid game runtime and model requests until Play. Legacy query links redirect to /play/ with the original query. Game tab fragments on the old root are forwarded by app/location.js.

## Publishing work in Studio

Use [the Studio builder](builder/studio.blood) to add a titled link with a preview image or a silent gameplay clip with a poster. Include only project work cleared for public release. List each new file explicitly in [build.sh](build.sh) and keep video preload disabled. Use relative assets inside standalone studies and include a link back to /studio/.

Run npm run check:solo and try the preview at phone width. From /studio/ check /overview/, /studio3d/, /gallery/, /textures/, /maps/, /engine/ and /audio/ as well as the map studies and clips. Verify the new piece opens directly, Back works and the page fits without horizontal scrolling. Share the branch, file paths and a short description on the studio board for the next release.

Radio & Audio also opens at /#audio. The player uses the original Ogg Opus files with AAC copies for browsers without Ogg Opus support. To add a voice clip, include the .ogg and matching .m4a in assets/audio/radio and update manifest.json. Check individual playback and the sequence on a touch device.

## Aircraft

Open [/aircraft/](https://contact-front-solo.tkh.workers.dev/aircraft/) to inspect either aircraft. Add `?flight=jet&demo=1` for a running airstrike or `?flight=strafe&side=severia&demo=1` for a paired gun run. The viewer shares the flight scene and sound modules with the game. The background is an orthographic capture of Siversk. Dust illustrates the nominal impact line without running combat. Run `node scripts/qa/flight.cjs http://127.0.0.1:8787` against the site preview.

## Deploy

Thermite owns the release plan. Its command plugin runs the pinned Wrangler dependency for the upload. The [reference Thermite configuration](https://github.com/anomalyco/blood/blob/dev/site/thermite.js) uses the Cloudflare plugin directly. That plugin at d4fdb23 exceeded its execution slice processing our 92 MiB distribution. Wrangler also applies the game's _headers rules for cache lifetimes and content types. Do not deploy the standalone solo configuration to production, as that would remove the Blood homepage and Worker.

Sign in with npx wrangler login on the intended account. Local Thermite state lives in site/.thermite. Keep it private and use one release checkout. On a new checkout run the following in site, creating only missing stages.

    thermite lock
    thermite stage ls
    thermite stage new dev
    thermite stage new production

After building, run these commands in site. The dev stage only runs Wrangler's dry run.

    thermite apply --stage dev --yes
    thermite plan --stage production
    thermite apply --stage production --plan <reviewed-plan-id> --yes

Alternatively, npm run deploy:solo from the repository root rebuilds, tests and applies production. The plan watches the contents of dist/worker, dist/assets and wrangler.jsonc. A repeat apply with no changes is a no-op. The command plugin tracks build inputs locally and does not detect out-of-band Cloudflare changes. Verify the live version with Wrangler after publishing.

The deployed Worker runs first on four document routes. File requests normally use [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Document requests and asset misses can incur Worker usage. The solo Worker has no lobby, persistent database or additional storage binding. Multiplayer is a separate deployment.

## Refreshing the visual library

Use the [art review setup](../docs/art-watch.md) and run the local source server with `npm start`. From the repository root, run `node scripts/model-previews.cjs` in another terminal to render the catalog from the actual viewer. To refresh only specific cards, append their IDs, for example `node scripts/model-previews.cjs tank scout`. Inspect the resulting WebPs at thumbnail size, including the larger Studio covers, before committing them. Keep older pose studies in Reference.

For battlefield photography, add live captures under `docs/images/field/` and describe each in `src/fieldPhotos.js`. The manual and gallery share these records. Link to a specific map with `/gallery/?field=laurelgate`. Keep the separate concept art collection for illustrations. The site build checks for missing previews and broken featured model links.

### Rolling game releases

Use `npm run deploy:solo` in the release checkout. After the first verified release, the command keeps a local snapshot in `site/target/last-solo`. When the game bundle changes, Thermite first publishes the previous site with the incoming game, live simulation and replay bundles. The script checks the public bytes before changing the page and keeps the preceding bundles through the switch. This checks the releasing machine's network path. Other regions may converge later.

Use one publisher at a time. An initial deployment without a snapshot uses one apply. To establish or repair the snapshot on an existing release, restore the matching local build and run `node scripts/releaseSolo.mjs --remember`. This command checks the live play page and all referenced runtime files before recording the local copy. It never uploads files.

## Signal Corps navigation

The Blood builder renders the header and All pages directory in `builder/navigation.blood`. During packaging, `signal/assemble.mjs` places them before the content of each web route, outside the WebAssembly islands. Keep the offline game tabs independent. For a new page update the route group, directory and site tests together. Only the briefing and HQ show navigation during play. Keep the live HUD clear.

Film assets live under `site/films/`. List them in `builder/films.sh` and add a reel in `builder/studio.blood`. Verify portrait and desktop playback, seek and completion. All three featured videos load on demand. The two 1080p films were recorded on a99f623. Air support comes from the studio’s aircraft recording for #427. Older trailer excerpts live under Archive.
